"""
Service for handling external API communications.
"""

import requests
from flask import Request
from typing import Tuple, Dict, Any

from config import api_config
from exceptions import PASSERAPIError


class ExternalAPIService:
    """Service for communicating with external APIs like PASSer."""
    
    def __init__(self):
        """Initialize the external API service."""
        self.passer_url = api_config.PASSER_API_URL
        self.passer_timeout = api_config.PASSER_TIMEOUT
        self.max_retries = api_config.MAX_RETRIES
        self.retry_delay = api_config.RETRY_DELAY
    
    def forward_to_passer(self, flask_request: Request) -> Tuple[bytes, int, list]:
        """
        Forward a Flask request to the PASSer API.
        
        Args:
            flask_request: Original Flask request object
            
        Returns:
            Tuple of (response_content, status_code, headers)
            
        Raises:
            PASSERAPIError: If PASSer API call fails
        """
        try:
            # Reconstruct request data and files
            data = {}
            files = {}
            
            # Copy form data
            for key in flask_request.form:
                data[key] = flask_request.form[key]
            
            # Copy file data if present
            if 'pdbFile' in flask_request.files:
                pdb_file = flask_request.files['pdbFile']
                # Reset file pointer to beginning
                pdb_file.seek(0)
                files['pdbFile'] = pdb_file
            
            # Make request to PASSer API
            response = self._make_passer_request(data, files)
            
            return (
                response.content,
                response.status_code,
                list(response.headers.items())
            )
            
        except requests.exceptions.RequestException as e:
            raise PASSERAPIError(f"Failed to communicate with PASSer API: {str(e)}")
        except Exception as e:
            raise PASSERAPIError(f"Unexpected error forwarding to PASSer: {str(e)}")
    
    def _make_passer_request(self, data: Dict[str, Any], files: Dict[str, Any]) -> requests.Response:
        """
        Make HTTP request to PASSer API with retry logic.
        
        Args:
            data: Form data to send
            files: Files to upload
            
        Returns:
            Response object from PASSer API
            
        Raises:
            PASSERAPIError: If all retry attempts fail
        """
        last_exception = None
        
        for attempt in range(self.max_retries):
            try:
                response = requests.post(
                    self.passer_url,
                    data=data,
                    files=files,
                    timeout=self.passer_timeout
                )
                
                # PASSer API might return error status codes that we should pass through
                # Only retry on actual network/server errors
                if response.status_code < 500:
                    return response
                
                # Server error - might be worth retrying
                if attempt == self.max_retries - 1:
                    raise PASSERAPIError(
                        f"PASSer API returned server error (HTTP {response.status_code})",
                        status_code=response.status_code,
                        response_text=response.text[:500]  # Limit response text length
                    )
                
            except requests.exceptions.Timeout as e:
                last_exception = e
                if attempt == self.max_retries - 1:
                    raise PASSERAPIError(
                        f"PASSer API timeout after {self.passer_timeout} seconds"
                    )
            
            except requests.exceptions.ConnectionError as e:
                last_exception = e  
                if attempt == self.max_retries - 1:
                    raise PASSERAPIError(
                        f"Failed to connect to PASSer API: {str(e)}"
                    )
            
            except requests.exceptions.RequestException as e:
                last_exception = e
                if attempt == self.max_retries - 1:
                    raise PASSERAPIError(
                        f"Request to PASSer API failed: {str(e)}"
                    )
            
            # Wait before retrying (except on last attempt)
            if attempt < self.max_retries - 1:
                import time
                time.sleep(self.retry_delay)
        
        # This should not be reached, but just in case
        raise PASSERAPIError(
            f"All {self.max_retries} attempts to contact PASSer API failed",
            response_text=str(last_exception) if last_exception else None
        )
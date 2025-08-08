"""
Exceptions related to external API calls.
"""

from typing import Optional, Dict, Any
from .base import ProteinPredictionError


class ExternalAPIError(ProteinPredictionError):
    """Base exception for external API-related errors."""
    
    def __init__(self, message: str, api_name: Optional[str] = None, status_code: Optional[int] = None, **kwargs):
        """
        Initialize external API error.
        
        Args:
            message: Error message
            api_name: Name of the external API
            status_code: HTTP status code from the API response
            **kwargs: Additional details
        """
        details = kwargs.copy()
        if api_name:
            details['api'] = api_name
        if status_code:
            details['status_code'] = status_code
            
        super().__init__(message, details)
        self.api_name = api_name
        self.status_code = status_code


class PASSERAPIError(ExternalAPIError):
    """Exception specific to PASSer API operations."""
    
    def __init__(self, message: str, status_code: Optional[int] = None, response_text: Optional[str] = None):
        """
        Initialize PASSer API error.
        
        Args:
            message: Error message
            status_code: HTTP status code from PASSer API
            response_text: Response text from PASSer API
        """
        details = {}
        if response_text:
            details['response_text'] = response_text
            
        super().__init__(message, "PASSer", status_code, **details)


class RCSBAPIError(ExternalAPIError):
    """Exception specific to RCSB PDB API operations."""
    
    def __init__(self, message: str, pdb_id: Optional[str] = None, status_code: Optional[int] = None):
        """
        Initialize RCSB API error.
        
        Args:
            message: Error message
            pdb_id: PDB ID that caused the error
            status_code: HTTP status code from RCSB API
        """
        details = {}
        if pdb_id:
            details['pdb_id'] = pdb_id
            
        super().__init__(message, "RCSB", status_code, **details)
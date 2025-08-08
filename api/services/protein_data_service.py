"""
Service for handling protein structure data operations.
"""

import requests
from typing import Optional

from models import ProteinData
from config import api_config
from exceptions import PDBNotFoundError, RCSBAPIError, PDBFileError


class ProteinDataService:
    """Service for fetching and managing protein structure data."""
    
    def __init__(self):
        """Initialize the protein data service."""
        self.rcsb_base_url = api_config.RCSB_PDB_URL
        self.timeout = api_config.RCSB_TIMEOUT
        self.max_retries = api_config.MAX_RETRIES
    
    def get_protein_data(self, pdb_id: Optional[str] = None, pdb_file_data: Optional[bytes] = None, 
                        chain: Optional[str] = None) -> ProteinData:
        """
        Get protein data from PDB ID or uploaded file.
        
        Args:
            pdb_id: PDB ID to fetch from RCSB
            pdb_file_data: Uploaded PDB file data
            chain: Chain identifier (optional)
            
        Returns:
            ProteinData object containing the structure data
            
        Raises:
            PDBNotFoundError: If PDB ID cannot be found
            RCSBAPIError: If RCSB API call fails
            PDBFileError: If file data is invalid
            ValueError: If neither pdb_id nor pdb_file_data provided
        """
        if pdb_file_data:
            return self._create_from_upload(pdb_file_data, chain)
        elif pdb_id:
            return self._fetch_from_rcsb(pdb_id, chain)
        else:
            raise ValueError("Either pdb_id or pdb_file_data must be provided")
    
    def _create_from_upload(self, file_data: bytes, chain: Optional[str] = None) -> ProteinData:
        """
        Create ProteinData from uploaded file.
        
        Args:
            file_data: Raw PDB file data
            chain: Chain identifier
            
        Returns:
            ProteinData object
            
        Raises:
            PDBFileError: If file data is invalid
        """
        if not file_data:
            raise PDBFileError("Uploaded file is empty")
        
        try:
            # Basic validation - check if it looks like PDB format
            content_str = file_data.decode('utf-8')
            if not any(line.startswith(('ATOM', 'HETATM', 'HEADER')) for line in content_str.split('\n')[:10]):
                raise PDBFileError("File does not appear to be in PDB format")
                
            return ProteinData.from_upload(file_data, chain)
            
        except UnicodeDecodeError:
            raise PDBFileError("File contains invalid characters - must be text format")
        except Exception as e:
            raise PDBFileError(f"Failed to process uploaded file: {str(e)}")
    
    def _fetch_from_rcsb(self, pdb_id: str, chain: Optional[str] = None) -> ProteinData:
        """
        Fetch protein data from RCSB PDB.
        
        Args:
            pdb_id: PDB ID to fetch
            chain: Chain identifier
            
        Returns:
            ProteinData object
            
        Raises:
            PDBNotFoundError: If PDB ID not found
            RCSBAPIError: If API call fails
        """
        if len(pdb_id) != 4:
            raise ValueError("PDB ID must be exactly 4 characters")
        
        pdb_id = pdb_id.upper()
        url = f"{self.rcsb_base_url}/{pdb_id}.pdb"
        
        for attempt in range(self.max_retries):
            try:
                response = requests.get(url, timeout=self.timeout)
                
                if response.status_code == 404:
                    raise PDBNotFoundError(pdb_id, "RCSB")
                
                if response.status_code != 200:
                    raise RCSBAPIError(
                        f"Failed to fetch PDB {pdb_id} (HTTP {response.status_code})",
                        pdb_id=pdb_id,
                        status_code=response.status_code
                    )
                
                # Validate response content
                if not response.content:
                    raise RCSBAPIError(f"Empty response for PDB {pdb_id}", pdb_id=pdb_id)
                
                return ProteinData.from_rcsb(pdb_id, response.content, chain)
                
            except requests.exceptions.Timeout:
                if attempt == self.max_retries - 1:
                    raise RCSBAPIError(f"Timeout fetching PDB {pdb_id} after {self.max_retries} attempts", pdb_id=pdb_id)
                continue
                
            except requests.exceptions.RequestException as e:
                if attempt == self.max_retries - 1:
                    raise RCSBAPIError(f"Network error fetching PDB {pdb_id}: {str(e)}", pdb_id=pdb_id)
                continue
    
    def validate_pdb_id(self, pdb_id: str) -> str:
        """
        Validate and normalize PDB ID format.
        
        Args:
            pdb_id: PDB ID to validate
            
        Returns:
            Normalized PDB ID (uppercase)
            
        Raises:
            ValueError: If PDB ID format is invalid
        """
        if not pdb_id or not isinstance(pdb_id, str):
            raise ValueError("PDB ID must be a non-empty string")
        
        pdb_id = pdb_id.strip().upper()
        
        if len(pdb_id) != 4:
            raise ValueError("PDB ID must be exactly 4 characters")
        
        if not pdb_id.isalnum():
            raise ValueError("PDB ID must contain only alphanumeric characters")
        
        return pdb_id
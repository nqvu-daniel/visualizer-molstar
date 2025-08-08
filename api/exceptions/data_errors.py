"""
Exceptions related to protein data handling.
"""

from typing import Optional, Dict, Any
from .base import ProteinPredictionError


class ProteinDataError(ProteinPredictionError):
    """Base exception for protein data-related errors."""
    
    def __init__(self, message: str, pdb_id: Optional[str] = None, **kwargs):
        """
        Initialize protein data error.
        
        Args:
            message: Error message
            pdb_id: PDB ID associated with the error
            **kwargs: Additional details
        """
        details = kwargs.copy()
        if pdb_id:
            details['pdb_id'] = pdb_id
            
        super().__init__(message, details)
        self.pdb_id = pdb_id


class PDBFileError(ProteinDataError):
    """Exception raised for PDB file-related errors."""
    
    def __init__(self, message: str, pdb_id: Optional[str] = None, file_path: Optional[str] = None):
        """
        Initialize PDB file error.
        
        Args:
            message: Error message
            pdb_id: PDB ID if applicable
            file_path: Path to the problematic PDB file
        """
        details = {}
        if file_path:
            details['file_path'] = file_path
            
        super().__init__(message, pdb_id, **details)
        self.file_path = file_path


class PDBNotFoundError(ProteinDataError):
    """Exception raised when a PDB structure cannot be found."""
    
    def __init__(self, pdb_id: str, source: str = "RCSB"):
        """
        Initialize PDB not found error.
        
        Args:
            pdb_id: PDB ID that was not found
            source: Source where the PDB was searched (e.g., "RCSB", "local")
        """
        message = f"PDB structure '{pdb_id}' not found in {source}"
        details = {'source': source}
        
        super().__init__(message, pdb_id, **details)
        self.source = source


class ChainNotFoundError(ProteinDataError):
    """Exception raised when a requested chain is not found in the PDB structure."""
    
    def __init__(self, pdb_id: str, chain: str, available_chains: Optional[list] = None):
        """
        Initialize chain not found error.
        
        Args:
            pdb_id: PDB ID containing the structure
            chain: Chain identifier that was not found
            available_chains: List of available chain identifiers
        """
        message = f"Chain '{chain}' not found in PDB structure '{pdb_id}'"
        details = {'requested_chain': chain}
        
        if available_chains:
            details['available_chains'] = available_chains
            message += f". Available chains: {', '.join(available_chains)}"
            
        super().__init__(message, pdb_id, **details)
        self.chain = chain
        self.available_chains = available_chains
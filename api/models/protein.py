"""
Models for protein structure data.
"""

from dataclasses import dataclass
from typing import Optional


@dataclass
class ProteinData:
    """Container for protein structure data."""
    
    pdb_id: Optional[str]
    pdb_content: bytes
    chain: Optional[str] = None
    source: str = "unknown"  # "rcsb", "upload", etc.
    
    def __post_init__(self):
        """Validate protein data after initialization."""
        if not self.pdb_content:
            raise ValueError("PDB content cannot be empty")
        
        if self.pdb_id:
            self.pdb_id = self.pdb_id.upper()
            if len(self.pdb_id) != 4:
                raise ValueError("PDB ID must be exactly 4 characters")

    @property
    def content_as_string(self) -> str:
        """Get PDB content as string."""
        if isinstance(self.pdb_content, bytes):
            return self.pdb_content.decode('utf-8')
        return str(self.pdb_content)

    @property
    def filename(self) -> str:
        """Get appropriate filename for this protein."""
        if self.pdb_id:
            return f"{self.pdb_id.lower()}.pdb"
        return "protein.pdb"

    @classmethod
    def from_upload(cls, file_data: bytes, chain: Optional[str] = None) -> 'ProteinData':
        """Create ProteinData from uploaded file."""
        return cls(
            pdb_id=None,
            pdb_content=file_data,
            chain=chain,
            source="upload"
        )

    @classmethod
    def from_rcsb(cls, pdb_id: str, pdb_content: bytes, chain: Optional[str] = None) -> 'ProteinData':
        """Create ProteinData from RCSB PDB."""
        return cls(
            pdb_id=pdb_id,
            pdb_content=pdb_content,
            chain=chain,
            source="rcsb"
        )
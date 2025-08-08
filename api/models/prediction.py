"""
Models for prediction requests and results.
"""

from dataclasses import dataclass
from typing import List, Optional, Dict, Any
from enum import Enum


class PredictorModel(Enum):
    """Available prediction models."""
    ENSEMBLE = "ensemble"
    AUTOML = "automl"
    RANK = "rank"
    DEEPALLO = "deepallo"
    FPOCKET = "fpocket"


class OutputFormat(Enum):
    """Available output formats."""
    JSON = "json"
    ZIP = "zip"


@dataclass
class PredictionRequest:
    """Request data for protein allosteric site prediction."""
    
    pdb_id: Optional[str] = None
    chain: Optional[str] = None
    model: PredictorModel = PredictorModel.ENSEMBLE
    output_format: OutputFormat = OutputFormat.JSON
    pdb_file_data: Optional[bytes] = None
    
    def __post_init__(self):
        """Validate request after initialization."""
        if not self.pdb_id and not self.pdb_file_data:
            raise ValueError("Either pdb_id or pdb_file_data must be provided")
        
        if self.pdb_id:
            self.pdb_id = self.pdb_id.upper()


@dataclass
class PocketResult:
    """Result for a single predicted pocket."""
    
    probability: float
    residues: str
    rank: int = 1
    
    def __post_init__(self):
        """Validate pocket result after initialization."""
        if not 0.0 <= self.probability <= 1.0:
            raise ValueError("Probability must be between 0.0 and 1.0")
        
        if self.rank < 1:
            raise ValueError("Rank must be positive integer")

    @property
    def probability_percentage(self) -> str:
        """Get probability as formatted percentage string."""
        return f"{self.probability * 100:.2f}%"


@dataclass
class PredictionResult:
    """Complete prediction result containing multiple pockets."""
    
    pockets: List[PocketResult]
    pdb_id: Optional[str] = None
    chain: Optional[str] = None
    model_used: Optional[str] = None
    
    def __post_init__(self):
        """Validate and sort pockets after initialization."""
        if not self.pockets:
            raise ValueError("At least one pocket must be provided")
        
        # Sort pockets by probability (highest first)
        self.pockets.sort(key=lambda p: p.probability, reverse=True)
        
        # Update ranks based on sorted order
        for i, pocket in enumerate(self.pockets, 1):
            pocket.rank = i

    def to_passer_format(self, max_pockets: int = 3) -> Dict[str, Dict[str, str]]:
        """
        Convert to PASSer API compatible format.
        
        Args:
            max_pockets: Maximum number of pockets to include
            
        Returns:
            Dictionary matching PASSer output format
        """
        result = {}
        for i, pocket in enumerate(self.pockets[:max_pockets], 1):
            result[str(i)] = {
                "prob": pocket.probability_percentage,
                "residues": pocket.residues
            }
        return result

    def get_top_pocket(self) -> Optional[PocketResult]:
        """Get the highest probability pocket."""
        return self.pockets[0] if self.pockets else None
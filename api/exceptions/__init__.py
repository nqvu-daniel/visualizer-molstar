"""
Custom exceptions for the protein prediction API.
"""

from .base import (
    ProteinPredictionError, 
    ValidationError,
    ConfigurationError
)

from .prediction_errors import (
    PredictorError,
    PredictorNotFoundError,
    PredictorTimeoutError,
    FPocketError,
    DeepAlloError
)

from .data_errors import (
    ProteinDataError,
    PDBFileError,
    PDBNotFoundError,
    ChainNotFoundError
)

from .api_errors import (
    ExternalAPIError,
    PASSERAPIError,
    RCSBAPIError
)

__all__ = [
    # Base exceptions
    'ProteinPredictionError',
    'ValidationError', 
    'ConfigurationError',
    
    # Prediction exceptions
    'PredictorError',
    'PredictorNotFoundError',
    'PredictorTimeoutError',
    'FPocketError',
    'DeepAlloError',
    
    # Data exceptions
    'ProteinDataError',
    'PDBFileError', 
    'PDBNotFoundError',
    'ChainNotFoundError',
    
    # API exceptions
    'ExternalAPIError',
    'PASSERAPIError',
    'RCSBAPIError'
]
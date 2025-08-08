"""
Exceptions specific to prediction operations.
"""

from typing import Optional, Dict, Any
from .base import ProteinPredictionError


class PredictorError(ProteinPredictionError):
    """Base exception for predictor-related errors."""
    
    def __init__(self, message: str, predictor_name: Optional[str] = None, **kwargs):
        """
        Initialize predictor error.
        
        Args:
            message: Error message
            predictor_name: Name of the predictor that failed
            **kwargs: Additional details
        """
        details = kwargs.copy()
        if predictor_name:
            details['predictor'] = predictor_name
            
        super().__init__(message, details)
        self.predictor_name = predictor_name


class PredictorNotFoundError(PredictorError):
    """Exception raised when a requested predictor is not available."""
    
    def __init__(self, predictor_name: str, available_predictors: Optional[list] = None):
        """
        Initialize predictor not found error.
        
        Args:
            predictor_name: Name of the unavailable predictor
            available_predictors: List of available predictor names
        """
        message = f"Predictor '{predictor_name}' is not available"
        details = {'requested_predictor': predictor_name}
        
        if available_predictors:
            details['available_predictors'] = available_predictors
            message += f". Available predictors: {', '.join(available_predictors)}"
            
        super().__init__(message, predictor_name, **details)


class PredictorTimeoutError(PredictorError):
    """Exception raised when a predictor operation times out."""
    
    def __init__(self, predictor_name: str, timeout_seconds: int, operation: str = "prediction"):
        """
        Initialize predictor timeout error.
        
        Args:
            predictor_name: Name of the predictor that timed out
            timeout_seconds: Timeout duration in seconds
            operation: Description of the operation that timed out
        """
        message = f"{predictor_name} {operation} timed out after {timeout_seconds} seconds"
        details = {
            'timeout_seconds': timeout_seconds,
            'operation': operation
        }
        
        super().__init__(message, predictor_name, **details)


class FPocketError(PredictorError):
    """Exception specific to FPocket predictor operations."""
    
    def __init__(self, message: str, command: Optional[str] = None, return_code: Optional[int] = None, stderr: Optional[str] = None):
        """
        Initialize FPocket error.
        
        Args:
            message: Error message
            command: FPocket command that failed
            return_code: Process return code
            stderr: Standard error output from FPocket
        """
        details = {}
        if command:
            details['command'] = command
        if return_code is not None:
            details['return_code'] = return_code  
        if stderr:
            details['stderr'] = stderr
            
        super().__init__(message, "fpocket", **details)


class DeepAlloError(PredictorError):
    """Exception specific to DeepAllo predictor operations."""
    
    def __init__(self, message: str, model_path: Optional[str] = None):
        """
        Initialize DeepAllo error.
        
        Args:
            message: Error message
            model_path: Path to the DeepAllo model that failed
        """
        details = {}
        if model_path:
            details['model_path'] = model_path
            
        super().__init__(message, "deepallo", **details)
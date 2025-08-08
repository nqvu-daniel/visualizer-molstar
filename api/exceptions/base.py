"""
Base exception classes for the protein prediction API.
"""

from typing import Optional, Dict, Any


class ProteinPredictionError(Exception):
    """Base exception for all protein prediction errors."""
    
    def __init__(self, message: str, details: Optional[Dict[str, Any]] = None):
        """
        Initialize base exception.
        
        Args:
            message: Human-readable error message
            details: Optional dictionary with additional error context
        """
        super().__init__(message)
        self.message = message
        self.details = details or {}

    def to_dict(self) -> Dict[str, Any]:
        """Convert exception to dictionary for JSON serialization."""
        result = {
            'error': self.message,
            'error_type': self.__class__.__name__
        }
        if self.details:
            result['details'] = self.details
        return result


class ValidationError(ProteinPredictionError):
    """Exception raised for input validation errors."""
    
    def __init__(self, message: str, field: Optional[str] = None, value: Optional[Any] = None):
        """
        Initialize validation error.
        
        Args:
            message: Validation error message
            field: Name of the field that failed validation
            value: The invalid value that caused the error
        """
        details = {}
        if field:
            details['field'] = field
        if value is not None:
            details['invalid_value'] = str(value)
            
        super().__init__(message, details)
        self.field = field
        self.value = value


class ConfigurationError(ProteinPredictionError):
    """Exception raised for configuration-related errors."""
    
    def __init__(self, message: str, config_key: Optional[str] = None):
        """
        Initialize configuration error.
        
        Args:
            message: Configuration error message
            config_key: Name of the problematic configuration key
        """
        details = {}
        if config_key:
            details['config_key'] = config_key
            
        super().__init__(message, details)
        self.config_key = config_key
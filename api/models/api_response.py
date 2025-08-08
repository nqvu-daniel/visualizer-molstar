"""
Models for API responses and error handling.
"""

from dataclasses import dataclass
from typing import Dict, Any, Optional
from enum import Enum


class ErrorType(Enum):
    """Types of errors that can occur."""
    VALIDATION_ERROR = "validation_error"
    PREDICTION_ERROR = "prediction_error"
    NETWORK_ERROR = "network_error"
    FILE_ERROR = "file_error"
    UNKNOWN_ERROR = "unknown_error"


@dataclass
class APIResponse:
    """Base response wrapper for API calls."""
    
    success: bool
    data: Optional[Dict[str, Any]] = None
    message: Optional[str] = None
    
    @classmethod
    def success_response(cls, data: Dict[str, Any], message: str = "Success") -> 'APIResponse':
        """Create successful response."""
        return cls(success=True, data=data, message=message)
    
    @classmethod
    def error_response(cls, message: str, data: Optional[Dict[str, Any]] = None) -> 'APIResponse':
        """Create error response."""
        return cls(success=False, data=data, message=message)


@dataclass
class ErrorResponse:
    """Detailed error response with type information."""
    
    error: str
    error_type: ErrorType
    details: Optional[Dict[str, Any]] = None
    
    def to_dict(self) -> Dict[str, Any]:
        """Convert to dictionary for JSON serialization."""
        result = {
            "error": self.error,
            "error_type": self.error_type.value
        }
        if self.details:
            result["details"] = self.details
        return result
    
    @classmethod
    def validation_error(cls, message: str, details: Optional[Dict[str, Any]] = None) -> 'ErrorResponse':
        """Create validation error response."""
        return cls(error=message, error_type=ErrorType.VALIDATION_ERROR, details=details)
    
    @classmethod
    def prediction_error(cls, message: str, details: Optional[Dict[str, Any]] = None) -> 'ErrorResponse':
        """Create prediction error response."""
        return cls(error=message, error_type=ErrorType.PREDICTION_ERROR, details=details)
    
    @classmethod
    def network_error(cls, message: str, details: Optional[Dict[str, Any]] = None) -> 'ErrorResponse':
        """Create network error response."""
        return cls(error=message, error_type=ErrorType.NETWORK_ERROR, details=details)
    
    @classmethod
    def file_error(cls, message: str, details: Optional[Dict[str, Any]] = None) -> 'ErrorResponse':
        """Create file error response."""
        return cls(error=message, error_type=ErrorType.FILE_ERROR, details=details)
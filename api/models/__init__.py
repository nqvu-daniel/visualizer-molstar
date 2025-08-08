"""
Data models for the protein prediction API.
"""

from .prediction import PredictionRequest, PredictionResult, PocketResult
from .protein import ProteinData
from .api_response import APIResponse, ErrorResponse

__all__ = [
    'PredictionRequest',
    'PredictionResult', 
    'PocketResult',
    'ProteinData',
    'APIResponse',
    'ErrorResponse'
]
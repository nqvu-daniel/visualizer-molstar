"""
Configuration management for the protein prediction API.
"""

from .settings import AppConfig, PredictorConfig, APIConfig

# Create global config instance
app_config = AppConfig()
predictor_config = PredictorConfig()
api_config = APIConfig()

__all__ = [
    'AppConfig',
    'PredictorConfig', 
    'APIConfig',
    'app_config',
    'predictor_config',
    'api_config'
]
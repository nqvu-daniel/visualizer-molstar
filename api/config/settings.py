"""
Application configuration settings.
"""

import os
from dataclasses import dataclass
from typing import Dict, Any


@dataclass
class AppConfig:
    """General application configuration."""
    
    # Flask settings
    DEBUG: bool = os.getenv('DEBUG', 'False').lower() == 'true'
    HOST: str = os.getenv('HOST', '127.0.0.1')
    PORT: int = int(os.getenv('PORT', 5527))
    
    # CORS settings
    CORS_ORIGINS: str = os.getenv('CORS_ORIGINS', '*')
    
    # Temp file settings
    TEMP_FILE_CLEANUP_HOURS: int = int(os.getenv('TEMP_FILE_CLEANUP_HOURS', 1))
    MAX_UPLOAD_SIZE: int = int(os.getenv('MAX_UPLOAD_SIZE', 50 * 1024 * 1024))  # 50MB
    
    # Logging
    LOG_LEVEL: str = os.getenv('LOG_LEVEL', 'INFO')


@dataclass  
class PredictorConfig:
    """Configuration for prediction models."""
    
    # Available predictors mapping
    PREDICTORS: Dict[str, str] = None
    
    # FPocket settings
    FPOCKET_TIMEOUT: int = int(os.getenv('FPOCKET_TIMEOUT', 300))  # 5 minutes
    FPOCKET_MAX_POCKETS: int = int(os.getenv('FPOCKET_MAX_POCKETS', 10))
    
    # DeepAllo settings (placeholder)
    DEEPALLO_MODEL_PATH: str = os.getenv('DEEPALLO_MODEL_PATH', '')
    
    # Default settings
    DEFAULT_MODEL: str = os.getenv('DEFAULT_MODEL', 'ensemble')
    DEFAULT_OUTPUT_FORMAT: str = os.getenv('DEFAULT_OUTPUT_FORMAT', 'json')
    MAX_RESULTS_RETURNED: int = int(os.getenv('MAX_RESULTS_RETURNED', 3))
    
    def __post_init__(self):
        """Initialize predictor mapping after dataclass creation."""
        if self.PREDICTORS is None:
            # Delay importing predictors to avoid circular imports
            self.PREDICTORS = {
                'ensemble': 'passer',
                'automl': 'passer',
                'rank': 'passer', 
                'deepallo': None,  # Will be loaded lazily
                'fpocket': None   # Will be loaded lazily
            }
    
    def get_predictor(self, model_name: str):
        """
        Get predictor instance, loading it lazily if needed.
        
        Args:
            model_name: Name of the prediction model
            
        Returns:
            Predictor instance or 'passer' string
        """
        if model_name not in self.PREDICTORS:
            return None
            
        predictor = self.PREDICTORS[model_name]
        
        # If already loaded or is 'passer', return as-is
        if predictor is not None and predictor != 'passer':
            return predictor
        elif predictor == 'passer':
            return 'passer'
        
        # Lazy load the predictor
        if model_name == 'deepallo':
            from predictors import DeepAlloPredictor
            self.PREDICTORS[model_name] = DeepAlloPredictor()
        elif model_name == 'fpocket':
            from predictors import FPocketPredictor
            self.PREDICTORS[model_name] = FPocketPredictor()
        
        return self.PREDICTORS[model_name]


@dataclass
class APIConfig:
    """External API configuration."""
    
    # PASSer API
    PASSER_API_URL: str = os.getenv('PASSER_API_URL', 'https://passer.smu.edu/api')
    PASSER_TIMEOUT: int = int(os.getenv('PASSER_TIMEOUT', 300))  # 5 minutes
    
    # RCSB PDB API
    RCSB_PDB_URL: str = os.getenv('RCSB_PDB_URL', 'https://files.rcsb.org/download')
    RCSB_TIMEOUT: int = int(os.getenv('RCSB_TIMEOUT', 30))
    
    # Request settings
    MAX_RETRIES: int = int(os.getenv('MAX_RETRIES', 3))
    RETRY_DELAY: float = float(os.getenv('RETRY_DELAY', 1.0))


# Environment-specific configurations
class DevelopmentConfig(AppConfig):
    """Development environment configuration."""
    DEBUG: bool = True
    LOG_LEVEL: str = 'DEBUG'


class ProductionConfig(AppConfig):
    """Production environment configuration."""
    DEBUG: bool = False
    LOG_LEVEL: str = 'WARNING'


class TestingConfig(AppConfig):
    """Testing environment configuration."""
    DEBUG: bool = True
    LOG_LEVEL: str = 'DEBUG'
    # Use mock services for testing


def get_config() -> AppConfig:
    """Get configuration based on environment variable."""
    env = os.getenv('FLASK_ENV', 'development').lower()
    
    config_map = {
        'development': DevelopmentConfig,
        'production': ProductionConfig,
        'testing': TestingConfig
    }
    
    config_class = config_map.get(env, DevelopmentConfig)
    return config_class()
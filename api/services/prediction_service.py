"""
Core service for managing protein allosteric site predictions.
"""

from typing import Dict, Any, Optional, Union
from flask import Request, Response

from models import PredictionRequest, PredictionResult, PocketResult, ProteinData
from models.prediction import PredictorModel, OutputFormat
from config import predictor_config
from exceptions import (
    PredictorNotFoundError, PredictorError, ValidationError,
    ProteinPredictionError
)
from .protein_data_service import ProteinDataService
from .external_api_service import ExternalAPIService
from .response_formatter_service import ResponseFormatterService


class PredictionService:
    """Main service for orchestrating protein allosteric site predictions."""
    
    def __init__(self):
        """Initialize the prediction service with dependencies."""
        self.protein_service = ProteinDataService()
        self.api_service = ExternalAPIService()
        self.formatter_service = ResponseFormatterService()
        
        # Predictor config for lazy loading
        self.predictor_config = predictor_config
        self.passer_models = ['ensemble', 'automl', 'rank']
    
    def predict(self, flask_request: Request) -> Response:
        """
        Process a prediction request and return formatted response.
        
        Args:
            flask_request: Flask request object containing form data and files
            
        Returns:
            Flask Response object with prediction results
            
        Raises:
            ValidationError: If request validation fails
            PredictorNotFoundError: If requested predictor is unavailable
            ProteinPredictionError: If prediction fails
        """
        try:
            # Parse and validate request
            prediction_request = self._parse_request(flask_request)
            
            # Route to appropriate predictor
            if prediction_request.model.value in self.passer_models:
                return self._handle_passer_prediction(flask_request)
            else:
                return self._handle_local_prediction(prediction_request)
                
        except (ValidationError, PredictorNotFoundError, ProteinPredictionError):
            # Re-raise our custom exceptions
            raise
        except Exception as e:
            # Wrap unexpected errors
            raise ProteinPredictionError(f"Unexpected error during prediction: {str(e)}")
    
    def _parse_request(self, flask_request: Request) -> PredictionRequest:
        """
        Parse Flask request into PredictionRequest model.
        
        Args:
            flask_request: Flask request object
            
        Returns:
            Validated PredictionRequest object
            
        Raises:
            ValidationError: If request validation fails
        """
        try:
            # Extract form parameters
            pdb_id = flask_request.form.get('pdb', '').strip()
            if pdb_id:
                pdb_id = self.protein_service.validate_pdb_id(pdb_id)
            
            chain = flask_request.form.get('chain', '').strip() or None
            model_name = flask_request.form.get('model', predictor_config.DEFAULT_MODEL).strip()
            format_name = flask_request.form.get('format', predictor_config.DEFAULT_OUTPUT_FORMAT).strip()
            
            # Extract file data
            pdb_file_data = None
            if 'pdbFile' in flask_request.files:
                pdb_file = flask_request.files['pdbFile']
                if pdb_file.filename:  # File was actually uploaded
                    pdb_file_data = pdb_file.read()
            
            # Validate predictor model
            try:
                model_enum = PredictorModel(model_name)
            except ValueError:
                available_models = [m.value for m in PredictorModel]
                raise ValidationError(
                    f"Invalid model '{model_name}'",
                    field="model",
                    value=model_name
                )
            
            # Validate output format
            try:
                format_enum = OutputFormat(format_name)
            except ValueError:
                available_formats = [f.value for f in OutputFormat]
                raise ValidationError(
                    f"Invalid format '{format_name}'. Available formats: {available_formats}",
                    field="format",
                    value=format_name
                )
            
            # Create request object (will validate that either pdb_id or pdb_file_data is provided)
            return PredictionRequest(
                pdb_id=pdb_id or None,
                chain=chain,
                model=model_enum,
                output_format=format_enum,
                pdb_file_data=pdb_file_data
            )
            
        except ValueError as e:
            raise ValidationError(str(e))
        except Exception as e:
            raise ValidationError(f"Failed to parse request: {str(e)}")
    
    def _handle_passer_prediction(self, flask_request: Request) -> Response:
        """
        Handle prediction requests that should be forwarded to PASSer API.
        
        Args:
            flask_request: Original Flask request
            
        Returns:
            Response from PASSer API
        """
        try:
            content, status_code, headers = self.api_service.forward_to_passer(flask_request)
            
            # Create Flask response with PASSer's content and headers
            response = Response(content, status=status_code)
            for header_name, header_value in headers:
                # Skip headers that Flask handles automatically
                if header_name.lower() not in ['content-length', 'connection', 'transfer-encoding']:
                    response.headers[header_name] = header_value
            
            return response
            
        except Exception as e:
            return self.formatter_service.format_error_response(e, 500)
    
    def _handle_local_prediction(self, request: PredictionRequest) -> Response:
        """
        Handle prediction requests using local predictors.
        
        Args:
            request: Validated prediction request
            
        Returns:
            Formatted prediction response
        """
        try:
            # Get predictor instance
            predictor = self._get_predictor(request.model)
            
            # Get protein data
            protein_data = self.protein_service.get_protein_data(
                pdb_id=request.pdb_id,
                pdb_file_data=request.pdb_file_data,
                chain=request.chain
            )
            
            # Run prediction
            prediction_result = self._run_prediction(predictor, protein_data, request.model.value)
            
            # Format and return response
            return self.formatter_service.format_prediction_result(
                prediction_result,
                request.output_format,
                protein_data.pdb_id
            )
            
        except (ValidationError, PredictorNotFoundError, ProteinPredictionError):
            raise
        except Exception as e:
            raise PredictorError(f"Local prediction failed: {str(e)}", request.model.value)
    
    def _get_predictor(self, model: PredictorModel):
        """
        Get predictor instance for the given model.
        
        Args:
            model: Predictor model enum
            
        Returns:
            Predictor instance
            
        Raises:
            PredictorNotFoundError: If predictor is not available
        """
        predictor = self.predictor_config.get_predictor(model.value)
        
        if predictor is None:
            available_models = list(self.predictor_config.PREDICTORS.keys())
            raise PredictorNotFoundError(model.value, available_models)
        
        if predictor == 'passer':
            available_models = list(self.predictor_config.PREDICTORS.keys())
            raise PredictorNotFoundError(model.value, available_models)
        
        return predictor
    
    def _run_prediction(self, predictor, protein_data: ProteinData, model_name: str) -> PredictionResult:
        """
        Run prediction using the given predictor.
        
        Args:
            predictor: Predictor instance
            protein_data: Protein structure data
            model_name: Name of the prediction model
            
        Returns:
            PredictionResult object
            
        Raises:
            PredictorError: If prediction fails
        """
        try:
            # Prepare parameters for predictor
            predict_kwargs = {
                'pdb_data': protein_data.pdb_content,
                'chain': protein_data.chain
            }
            
            # Add pdb_id if the predictor supports it
            if hasattr(predictor, 'predict') and 'pdb_id' in predictor.predict.__code__.co_varnames:
                predict_kwargs['pdb_id'] = protein_data.pdb_id
            
            # Run prediction
            raw_results = predictor.predict(**predict_kwargs)
            
            # Convert raw results to our data model
            return self._convert_raw_results(raw_results, protein_data, model_name)
            
        except Exception as e:
            raise PredictorError(
                f"Prediction failed with {model_name}: {str(e)}",
                predictor_name=model_name
            )
    
    def _convert_raw_results(self, raw_results: Dict[str, Any], protein_data: ProteinData, 
                           model_name: str) -> PredictionResult:
        """
        Convert raw predictor results to PredictionResult model.
        
        Args:
            raw_results: Raw results from predictor
            protein_data: Original protein data
            model_name: Name of the prediction model
            
        Returns:
            PredictionResult object
            
        Raises:
            ValidationError: If raw results are invalid
        """
        try:
            if 'pockets' not in raw_results:
                raise ValidationError("Predictor results missing 'pockets' key")
            
            pocket_results = []
            for i, pocket_data in enumerate(raw_results['pockets']):
                if not isinstance(pocket_data, dict):
                    raise ValidationError(f"Pocket {i} data is not a dictionary")
                
                if 'probability' not in pocket_data or 'residues' not in pocket_data:
                    raise ValidationError(f"Pocket {i} missing required keys (probability, residues)")
                
                pocket = PocketResult(
                    probability=float(pocket_data['probability']),
                    residues=str(pocket_data['residues']),
                    rank=i + 1
                )
                pocket_results.append(pocket)
            
            return PredictionResult(
                pockets=pocket_results,
                pdb_id=protein_data.pdb_id,
                chain=protein_data.chain,
                model_used=model_name
            )
            
        except (KeyError, TypeError, ValueError) as e:
            raise ValidationError(f"Failed to parse predictor results: {str(e)}")
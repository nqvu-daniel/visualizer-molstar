"""
Refactored Flask gateway using the new service layer architecture.
"""

from flask import Flask, request
from flask_cors import CORS

from config import app_config
from services import PredictionService, ResponseFormatterService
from exceptions import ProteinPredictionError, ValidationError


# Initialize Flask app
app = Flask(__name__)
CORS(app, origins=app_config.CORS_ORIGINS)

# Initialize services
prediction_service = PredictionService()
formatter_service = ResponseFormatterService()


@app.route('/api', methods=['POST'])
def predict():
    """
    Main prediction endpoint using the refactored service layer.
    
    Handles both PASSer API forwarding and local predictor execution
    with proper error handling and response formatting.
    """
    try:
        # Use the prediction service to handle the request
        response = prediction_service.predict(request)
        return response
        
    except ValidationError as e:
        # Handle validation errors (400 Bad Request)
        return formatter_service.format_error_response(e, 400)
        
    except ProteinPredictionError as e:
        # Handle prediction-specific errors (400 Bad Request)
        return formatter_service.format_error_response(e, 400)
        
    except Exception as e:
        # Handle unexpected errors (500 Internal Server Error)
        error_response = {
            "error": f"Internal server error: {str(e)}",
            "error_type": "InternalServerError"
        }
        return formatter_service.format_error_response(e, 500)


@app.route('/health', methods=['GET'])
def health_check():
    """Simple health check endpoint."""
    return {
        "status": "healthy",
        "service": "protein-prediction-api",
        "version": "2.0.0-refactored"
    }


@app.route('/predictors', methods=['GET'])
def list_predictors():
    """List available prediction models."""
    from config import predictor_config
    
    available_predictors = list(predictor_config.PREDICTORS.keys())
    return {
        "predictors": available_predictors,
        "default": predictor_config.DEFAULT_MODEL
    }


@app.errorhandler(404)
def not_found(error):
    """Handle 404 errors."""
    return {
        "error": "Endpoint not found",
        "error_type": "NotFoundError",
        "available_endpoints": ["/api", "/health", "/predictors"]
    }, 404


@app.errorhandler(405)
def method_not_allowed(error):
    """Handle 405 errors."""
    return {
        "error": "Method not allowed",
        "error_type": "MethodNotAllowedError"
    }, 405


if __name__ == '__main__':
    app.run(
        debug=app_config.DEBUG,
        host=app_config.HOST,
        port=app_config.PORT
    )
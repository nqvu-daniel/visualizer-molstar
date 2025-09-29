"""
Service for formatting API responses in various formats.
"""

import json
import tempfile
import zipfile
import os
import shutil
from typing import Dict, Any, Optional
from flask import jsonify, send_file, Response, after_this_request

from models import PredictionResult
from models.prediction import OutputFormat
from config import predictor_config
from exceptions import ValidationError


class ResponseFormatterService:
    """Service for formatting prediction results into various output formats."""
    
    def __init__(self):
        """Initialize the response formatter service."""
        self.max_results = predictor_config.MAX_RESULTS_RETURNED
    
    def format_prediction_result(self, result: PredictionResult, output_format: OutputFormat, 
                               pdb_id: Optional[str] = None) -> Response:
        """
        Format prediction result into the requested output format.
        
        Args:
            result: Prediction result to format
            output_format: Desired output format (JSON or ZIP)
            pdb_id: PDB ID for file naming (optional)
            
        Returns:
            Flask Response object
            
        Raises:
            ValidationError: If output format is invalid
        """
        if output_format == OutputFormat.JSON:
            return self._format_json_response(result)
        elif output_format == OutputFormat.ZIP:
            return self._format_zip_response(result, pdb_id)
        else:
            raise ValidationError(f"Unsupported output format: {output_format}")
    
    def _format_json_response(self, result: PredictionResult) -> Response:
        """
        Format result as JSON response matching PASSer API format.
        
        Args:
            result: Prediction result to format
            
        Returns:
            JSON response
        """
        formatted_data = result.to_passer_format(max_pockets=self.max_results)
        return jsonify(formatted_data)
    
    def _format_zip_response(self, result: PredictionResult, pdb_id: Optional[str] = None) -> Response:
        """
        Format result as ZIP file response similar to PASSer API.
        
        Args:
            result: Prediction result to format
            pdb_id: PDB ID for file naming
            
        Returns:
            ZIP file response
        """
        # Use PDB ID from result if not provided
        if not pdb_id:
            pdb_id = result.pdb_id or "protein"
        
        pdb_id = pdb_id.lower()
        
        # Create temporary directory for ZIP creation
        temp_dir = tempfile.mkdtemp()
        zip_path = os.path.join(temp_dir, f"{pdb_id}_results.zip")
        
        try:
            with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as zf:
                # Add JSON results file
                json_data = result.to_passer_format(max_pockets=self.max_results)
                json_content = json.dumps(json_data, indent=2)
                zf.writestr(f"{pdb_id}_pockets.json", json_content)
                
                # Add human-readable summary
                summary_content = self._generate_summary_text(result, pdb_id)
                zf.writestr(f"{pdb_id}_summary.txt", summary_content)
                
                # Add detailed results (all pockets, not just top 3)
                detailed_data = self._generate_detailed_results(result)
                detailed_json = json.dumps(detailed_data, indent=2)
                zf.writestr(f"{pdb_id}_detailed.json", detailed_json)
            
            # Ensure temporary artifacts are cleaned up after the response is sent
            @after_this_request
            def cleanup_temp_files(response):
                try:
                    if os.path.exists(zip_path):
                        os.remove(zip_path)
                finally:
                    shutil.rmtree(temp_dir, ignore_errors=True)
                return response

            # Return ZIP file
            download_name = f"{pdb_id}_allosteric_sites.zip"
            return send_file(
                zip_path, 
                as_attachment=True, 
                download_name=download_name,
                mimetype='application/zip'
            )
            
        except Exception as e:
            # Clean up temp file if something goes wrong
            if os.path.exists(zip_path):
                os.remove(zip_path)
            shutil.rmtree(temp_dir, ignore_errors=True)
            raise ValidationError(f"Failed to create ZIP response: {str(e)}")
    
    def _generate_summary_text(self, result: PredictionResult, pdb_id: str) -> str:
        """
        Generate human-readable summary text.
        
        Args:
            result: Prediction result
            pdb_id: PDB identifier
            
        Returns:
            Summary text content
        """
        lines = [
            f"Allosteric Site Prediction Results for {pdb_id.upper()}",
            "=" * 50,
            f"Model used: {result.model_used or 'Unknown'}",
            f"Chain: {result.chain or 'All chains'}",
            f"Total pockets found: {len(result.pockets)}",
            "",
            "Top Predicted Allosteric Sites:",
            "-" * 30
        ]
        
        for i, pocket in enumerate(result.pockets[:self.max_results], 1):
            lines.extend([
                f"Pocket {i}:",
                f"  Probability: {pocket.probability_percentage}",
                f"  Residues: {pocket.residues}",
                ""
            ])
        
        if len(result.pockets) > self.max_results:
            lines.append(f"Note: {len(result.pockets) - self.max_results} additional pockets found. See detailed.json for complete results.")
        
        lines.extend([
            "",
            "Generated by Protein Allosteric Site Predictor",
            f"Results limited to top {self.max_results} pockets for compatibility with downstream tools."
        ])
        
        return "\n".join(lines)
    
    def _generate_detailed_results(self, result: PredictionResult) -> Dict[str, Any]:
        """
        Generate detailed results with all pockets and metadata.
        
        Args:
            result: Prediction result
            
        Returns:
            Detailed results dictionary
        """
        return {
            "metadata": {
                "pdb_id": result.pdb_id,
                "chain": result.chain,
                "model_used": result.model_used,
                "total_pockets": len(result.pockets),
                "results_returned": min(len(result.pockets), self.max_results)
            },
            "pockets": [
                {
                    "rank": pocket.rank,
                    "probability": pocket.probability,
                    "probability_percentage": pocket.probability_percentage,
                    "residues": pocket.residues
                }
                for pocket in result.pockets
            ]
        }
    
    def format_error_response(self, error: Exception, status_code: int = 400) -> Response:
        """
        Format error as JSON response.
        
        Args:
            error: Exception that occurred
            status_code: HTTP status code to return
            
        Returns:
            JSON error response
        """
        if hasattr(error, 'to_dict'):
            # Custom exception with structured data
            error_data = error.to_dict()
        else:
            # Generic exception
            error_data = {
                "error": str(error),
                "error_type": type(error).__name__
            }
        
        return jsonify(error_data), status_code

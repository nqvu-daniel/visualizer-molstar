from flask import Flask, request, jsonify, send_file
from flask_cors import CORS
import requests
from predictors import DeepAlloPredictor, FPocketPredictor
import json
import tempfile
import zipfile
import os

app = Flask(__name__)
CORS(app)

# Map model names to predictors
PREDICTORS = {
    'ensemble': 'passer',
    'automl': 'passer', 
    'rank': 'passer',
    'deepallo': DeepAlloPredictor(),
    'fpocket': FPocketPredictor()
}

@app.route('/api', methods=['POST'])
def predict():
    # Get parameters matching PASSer API
    pdb = request.form.get('pdb', '').upper()
    chain = request.form.get('chain', '')
    model = request.form.get('model', 'ensemble')
    format_type = request.form.get('format', 'json')
    pdb_file = request.files.get('pdbFile')
    
    # Route to appropriate predictor
    predictor = PREDICTORS.get(model)
    
    if predictor == 'passer':
        # Forward to actual PASSer API
        return forward_to_passer(request)
    elif predictor:
        # Use local predictor
        return run_local_predictor(predictor, pdb, chain, pdb_file, format_type)
    else:
        return jsonify({"error": "Unknown model"}), 400

def forward_to_passer(request):
    """Forward request to actual PASSer API"""
    files = {}
    data = {}
    
    # Reconstruct the request
    for key in request.form:
        data[key] = request.form[key]
    
    if 'pdbFile' in request.files:
        files['pdbFile'] = request.files['pdbFile']
    
    # Forward to PASSer
    response = requests.post('https://passer.smu.edu/api', 
                           data=data, 
                           files=files)
    
    # Return PASSer's response
    return response.content, response.status_code, response.headers.items()

def run_local_predictor(predictor, pdb, chain, pdb_file, format_type):
    """Run local predictor and format response like PASSer"""
    
    try:
        # Get PDB data
        if pdb_file:
            pdb_data = pdb_file.read()
        else:
            # Fetch from RCSB
            pdb_data = fetch_pdb(pdb)
        
        # Run prediction
        # Pass PDB ID for better file naming if available
        if hasattr(predictor, 'predict') and 'pdb_id' in predictor.predict.__code__.co_varnames:
            results = predictor.predict(pdb_data, chain, pdb_id=pdb if not pdb_file else None)
        else:
            results = predictor.predict(pdb_data, chain)
        
        # Format results to match PASSer output
        formatted_results = {}
        for i, pocket in enumerate(results['pockets'][:3], 1):
            formatted_results[str(i)] = {
                "prob": f"{pocket['probability']*100:.2f}%",
                "residues": pocket['residues']
            }
        
        if format_type == 'json':
            return jsonify(formatted_results)
        else:
            # Create zip file like PASSer
            return create_zip_response(pdb, formatted_results)
            
    except Exception as e:
        # Handle predictor errors (e.g., DeepAllo placeholder)
        return jsonify({"error": str(e)}), 400

def fetch_pdb(pdb_id):
    """Fetch PDB from RCSB"""
    url = f"https://files.rcsb.org/download/{pdb_id}.pdb"
    response = requests.get(url)
    return response.content

def create_zip_response(pdb_id, results):
    """Create zip file response similar to PASSer"""
    temp_dir = tempfile.mkdtemp()
    zip_path = os.path.join(temp_dir, f"{pdb_id}_results.zip")
    
    with zipfile.ZipFile(zip_path, 'w') as zf:
        # Add results JSON
        results_json = json.dumps(results, indent=2)
        zf.writestr(f"{pdb_id}_pockets.json", results_json)
        
        # Add a simple summary text file
        summary_lines = []
        for rank, pocket in results.items():
            summary_lines.append(f"Pocket {rank}: {pocket['prob']}")
            summary_lines.append(f"Residues: {pocket['residues']}")
            summary_lines.append("")
        
        zf.writestr(f"{pdb_id}_summary.txt", "\n".join(summary_lines))
    
    return send_file(zip_path, as_attachment=True, download_name=f"{pdb_id}_results.zip")

if __name__ == '__main__':
    app.run(debug=True, port=5527)
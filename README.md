# AlloViz Framework - Unified Allosteric Site Prediction & Visualization Platform

A modular, extensible framework for integrating multiple allosteric site prediction models with real-time 3D molecular visualization. Designed as a plug-and-play system for researchers to easily integrate and compare different prediction algorithms including DeepAllo, PASSer, FPocket, and custom models.

## 🎯 Purpose

This framework provides a unified platform for:
- **Model Integration**: Seamlessly plug in various allosteric site prediction models
- **Comparative Analysis**: Run multiple predictors on the same protein structure
- **Visual Exploration**: Interactive 3D visualization of predicted allosteric sites
- **Research Acceleration**: Standardized API for quick model deployment and testing

## 🧬 Supported Models

### Currently Integrated
- **PASSer** (Tian et al., 2023) - Allosteric site prediction via API
  - `ensemble` - Ensemble model (recommended)
  - `automl` - AutoML variant
  - `rank` - Ranking model
- **FPocket** - Geometry-based pocket detection (**Note:** Only identifies pockets, no allosteric prediction)

### Ready for Integration
- **DeepAllo** - Deep learning-based predictor (implementation pending)
- **PMHT** (research_papers/) - Protein dynamics & machine learning approach
- **PASSer 2.0** - Enhanced version with improved accuracy
- **Custom Models** - Easy adapter system for new algorithms

## 🏗️ Architecture

```
┌─────────────────────────────────────────────┐
│         Web Interface (React + Mol*)         │
│    Interactive 3D Visualization & Controls   │
└─────────────────────────────────────────────┘
                        ↓
┌─────────────────────────────────────────────┐
│         Gateway API (Flask)                  │
│    Unified Interface for All Predictors      │
└─────────────────────────────────────────────┘
                        ↓
┌─────────────────────────────────────────────┐
│           Predictor Adapter Layer            │
├──────────────┬──────────────┬───────────────┤
│   PASSer     │   DeepAllo   │   FPocket     │
│   Adapter    │   Adapter    │   Adapter     │
├──────────────┼──────────────┼───────────────┤
│ External API │ Local Model  │ Local Binary  │
└──────────────┴──────────────┴───────────────┘
```

## 🚀 Quick Start

### Prerequisites
- Python 3.8+
- Node.js 16+
- npm or yarn
- (Optional) Conda for FPocket installation

### Installation

```bash
# Clone and setup
git clone <repository-url>
cd visualizer-molstar
./setup.sh

# Optional: Install FPocket for cavity detection
conda install -c conda-forge fpocket
# or with mamba
mamba install -c conda-forge fpocket

# Start everything
./start.sh
```

The framework will be available at:
- **Frontend**: http://localhost:3000 (Interactive UI)
- **API**: http://localhost:5527 (Direct API access)

### Stop Services

```bash
./kill.sh
```

## 💻 API Reference

### Unified Prediction Endpoint

```
POST /api
```

#### Parameters
| Parameter | Type | Description | Example |
|-----------|------|-------------|---------|
| `pdb` | string | PDB ID (case insensitive) | `"5DKK"` |
| `chain` | string | Chain ID (optional) | `"A"` |
| `model` | string | Predictor model | `"ensemble"`, `"deepallo"`, `"fpocket"` |
| `format` | string | Output format | `"json"` or `"zip"` |
| `pdbFile` | file | Custom PDB file upload | `structure.pdb` |

#### Response Format
```json
{
    "1": {
        "prob": "89.65%",
        "residues": "chain A and resid 333 329 303 346 290"
    },
    "2": {
        "prob": "20.22%",
        "residues": "chain A and resid 270 321 352 269 250"
    }
}
```

### Example Usage

#### Python
```python
import requests

# Using PASSer
response = requests.post('http://localhost:5527/api', 
                        data={'pdb': '5DKK', 'model': 'ensemble'})

# Using DeepAllo (when implemented)
response = requests.post('http://localhost:5527/api',
                        data={'pdb': '5DKK', 'model': 'deepallo'})

# Upload custom structure
with open('my_protein.pdb', 'rb') as f:
    response = requests.post('http://localhost:5527/api',
                            files={'pdbFile': f},
                            data={'model': 'fpocket'})
```

#### Command Line
```bash
# PASSer prediction
curl -X POST -d pdb=5dkk -d model=ensemble http://localhost:5527/api

# FPocket with custom file
curl -X POST -F pdbFile=@structure.pdb -F model=fpocket http://localhost:5527/api
```

## 🔧 Adding New Prediction Models

### Step 1: Create Predictor Adapter

Create a new file `api/predictors/your_model.py`:

```python
from .base import BasePredictor
import your_model_library

class YourModelPredictor(BasePredictor):
    def __init__(self):
        super().__init__()
        # Initialize your model here
        self.model = your_model_library.load_model()
    
    def predict(self, pdb_data, chain=None):
        """
        Args:
            pdb_data: String containing PDB file content
            chain: Optional chain identifier
        
        Returns:
            Dictionary with pocket predictions
        """
        # Your prediction logic here
        predictions = self.model.predict(pdb_data)
        
        # Format results
        pockets = []
        for pocket in predictions:
            pockets.append({
                'probability': pocket.score,
                'residues': self.format_residues(pocket.residues)
            })
        
        return {'pockets': pockets}
    
    def format_residues(self, residue_list):
        """Convert to Mol* selection format"""
        return f"chain A and resid {' '.join(map(str, residue_list))}"
```

### Step 2: Register in Gateway

Add to `api/gateway.py`:

```python
from predictors.your_model import YourModelPredictor

PREDICTORS = {
    # ... existing predictors
    'yourmodel': YourModelPredictor()
}
```

### Step 3: Add to Frontend (Optional)

Update the model dropdown in `frontend/src/App.tsx`:

```typescript
<option value="yourmodel">Your Model Name</option>
```

## 📊 Model Comparison

| Model | Method | Speed | Accuracy | Allosteric Prediction | Requirements |
|-------|--------|-------|----------|----------------------|--------------|
| PASSer Ensemble | ML Ensemble | Fast | High | ✓ Yes | API access |
| PASSer AutoML | AutoML | Fast | Medium | ✓ Yes | API access |
| PASSer Rank | Ranking | Fast | Medium | ✓ Yes | API access |
| DeepAllo | Deep Learning | Medium | High | ✓ Yes | GPU recommended |
| FPocket | Geometry | Very Fast | N/A | ✗ **No** (pockets only) | None |
| Custom | Varies | Varies | Varies | Varies | User-defined |

## 🗂️ Project Structure

```
visualizer-molstar/
├── api/                      # Backend server
│   ├── gateway.py           # Main API gateway & router
│   ├── requirements.txt     # Python dependencies
│   ├── README.md           # Backend documentation
│   └── predictors/          # Model adapter plugins
│       ├── base.py         # Base predictor interface
│       ├── passer.py       # PASSer API adapter
│       ├── deepallo.py     # DeepAllo adapter (template)
│       └── fpocket.py      # FPocket local adapter
├── frontend/                # React web interface
│   ├── src/
│   │   ├── App.tsx        # Main application component
│   │   └── components/    # UI components
│   ├── package.json       # Node dependencies
│   └── README.md          # Frontend documentation
├── research_papers/         # Reference papers for models
│   ├── DeepAllo.pdf
│   ├── PASSer*.pdf
│   └── PMHT*.pdf
├── scripts/                 # Utility scripts
│   ├── start.sh           # Launch all services
│   ├── kill.sh            # Stop all services
│   └── setup.sh           # Initial setup
└── README.md               # This file
```

## 🔬 Research Applications

This framework is designed for:

1. **Algorithm Development**: Test new prediction methods against established baselines
2. **Comparative Studies**: Evaluate multiple predictors on the same dataset
3. **Drug Discovery**: Identify potential allosteric drug binding sites
4. **Structure-Function Studies**: Explore relationships between structure and allostery
5. **Educational Tools**: Teach concepts of protein allostery and prediction methods

## 📚 Citations

When using this framework in research, please cite the relevant prediction methods:

- **PASSer**: Tian, H., et al. (2023). PASSer: fast and accurate prediction of protein allosteric sites. *Nucleic Acids Research*, 51(W1), W427-W431.
- **DeepAllo**: [Citation pending implementation]
- **FPocket**: Le Guilloux, V., et al. (2009). Fpocket: An open source platform for ligand pocket detection. *BMC Bioinformatics*, 10(1), 168.
- **Mol* Viewer**: Sehnal, D., et al. (2021). Mol* Viewer: modern web app for 3D visualization and analysis of large biomolecular structures. *Nucleic Acids Research*, 49(W1), W431-W437.

## 🤝 Contributing

We welcome contributions! To add a new predictor:

1. Fork the repository
2. Create a feature branch (`git checkout -b add-new-predictor`)
3. Implement your predictor adapter following the template
4. Add tests and documentation
5. Submit a pull request

## 📄 License

[Specify your license here]

## 💬 Support

- **Issues**: Report bugs via GitHub Issues
- **Discussions**: Use GitHub Discussions for questions and ideas
- **Documentation**: Check individual README files in `/api` and `/frontend` for detailed guides

## 🚦 Status

- ✅ PASSer integration (fully functional)
- ✅ FPocket integration (fully functional - installed via conda)
- 🚧 DeepAllo integration (in progress)
- 📋 PMHT integration (planned)
- 📋 PASSer 2.0 integration (planned)

---

**Note**: This framework is actively maintained and designed for extensibility. We encourage researchers to contribute their prediction models to create a comprehensive allosteric site prediction platform.
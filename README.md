# PASSer-Mol* - Allosteric Site Prediction with 3D Visualization

A modular architecture for allosteric site prediction that integrates PASSer API with Mol* 3D visualization. Built with Flask backend and React frontend.

## Features

- **PASSer API Compatibility**: 100% compatible with existing PASSer API
- **Multiple Predictors**: Support for PASSer (ensemble, automl, rank), DeepAllo (placeholder), and FPocket
- **3D Visualization**: Interactive Mol* viewer for protein structure visualization
- **Pocket Toggle**: Show/hide individual predicted pockets similar to PASSer web interface
- **Real-time Selection**: Click pockets to highlight corresponding residues in 3D structure

## Architecture

```
Frontend (React + Mol*)
    ↓
Flask Gateway API (PASSer-compatible)
    ↓
Predictor Adapters
    ├── PASSer (via API)
    ├── DeepAllo (placeholder)
    └── FPocket (local)
```

## Quick Start

### Prerequisites

- Python 3.8+
- Node.js 16+
- npm or yarn

### Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd visualizer-molstar
```

2. Run setup script:
```bash
./setup.sh
```

### Start Everything (Recommended)

```bash
./start.sh
```

This single command will:
- Start the Flask backend on http://localhost:5527
- Start the React frontend on http://localhost:3000
- Install dependencies automatically
- Handle process management
- Show colored status messages
- Create log files (`backend.log` and `frontend.log`)

### Stop Everything

```bash
./kill.sh
```

This will cleanly stop all processes and clean up log files.

### Manual Start (Alternative)

If you prefer to run servers manually:

3. Start the backend:
```bash
cd api
python gateway.py
```

4. Start the frontend (in a new terminal):
```bash
cd frontend
npm start
```

5. Open http://localhost:3000 in your browser

## API Usage

The gateway API mirrors PASSer's API exactly:

### Endpoint
```
POST /api
```

### Parameters
- `pdb`: PDB ID (case insensitive)
- `chain`: Chain ID (optional, default all chains)
- `model`: Model name (optional):
  - `ensemble` → PASSer ensemble (default)
  - `automl` → PASSer automl
  - `rank` → PASSer rank
  - `deepallo` → DeepAllo predictor (placeholder)
  - `fpocket` → FPocket predictor
- `format`: Result format (optional): `json` (default) or `zip`
- `pdbFile`: User uploaded PDB file

### Response Format
```json
{
    "1": {
        "prob": "89.65%",
        "residues": "chain A and resid 333 329 303 346 290"
    },
    "2": {
        "prob": "20.22%",
        "residues": "chain A and resid 270 321 352 269 250"
    },
    "3": {
        "prob": "16.83%",
        "residues": "chain A and resid 302 298 297 313 369"
    }
}
```

## Examples

### Python
```python
import requests

url = 'http://localhost:5000/api'

# Use PASSer
data = {"pdb": "5DKK", "chain": "A"}
results = requests.post(url, data=data)

# Use DeepAllo (placeholder)
data = {"pdb": "5DKK", "chain": "A", "model": "deepallo"}
results = requests.post(url, data=data)
```

### Terminal
```bash
# PASSer ensemble (default)
curl -X POST -d pdb=5dkk -d chain=A http://localhost:5000/api

# DeepAllo
curl -X POST -d pdb=5dkk -d chain=A -d model=deepallo http://localhost:5000/api

# Upload custom file with FPocket
curl -X POST \
  -F pdbFile=@my_structure.pdb \
  -F model=fpocket \
  http://localhost:5000/api
```

## Project Structure

```
visualizer-molstar/
├── api/                    # Flask backend
│   ├── gateway.py         # Main API gateway
│   ├── requirements.txt   # Python dependencies
│   └── predictors/        # Predictor adapters
│       ├── __init__.py
│       ├── base.py       # Base predictor class
│       ├── deepallo.py   # DeepAllo adapter (placeholder)
│       └── fpocket.py    # FPocket adapter
├── frontend/              # React frontend
│   ├── public/
│   │   └── index.html
│   ├── src/
│   │   ├── App.tsx       # Main React component
│   │   ├── App.css       # Styling
│   │   ├── index.tsx     # React entry point
│   │   └── index.css     # Global styles
│   ├── package.json      # Node dependencies
│   └── tsconfig.json     # TypeScript config
├── start.sh              # Start both backend and frontend
├── kill.sh               # Stop all processes and cleanup
├── setup.sh              # Setup script
└── README.md             # This file
```

## Features Details

### PASSer Integration
- Forwards requests to actual PASSer API at https://passer.smu.edu/api
- Maintains full compatibility with existing PASSer workflows
- Supports all PASSer models (ensemble, automl, rank)

### Mol* Visualization
- Interactive 3D protein structure viewer
- Automatic PDB structure loading
- Residue selection and highlighting
- Camera focus on selected pockets

### Pocket Visibility Toggle
- Individual pocket show/hide controls
- Multiple pockets can be displayed simultaneously
- Visual indicators for active selections
- Matches PASSer web interface functionality

### Predictor Support
- **PASSer**: Production-ready via API forwarding
- **DeepAllo**: Placeholder implementation (returns error as requested)
- **FPocket**: Local execution with dummy fallback

## Development

### Adding New Predictors

1. Create new predictor class in `api/predictors/`:
```python
from .base import BasePredictor

class MyPredictor(BasePredictor):
    def predict(self, pdb_data, chain=None):
        # Implementation here
        return {
            'pockets': [
                {
                    'probability': 0.85,
                    'residues': 'chain A and resid 100 101 102'
                }
            ]
        }
```

2. Add to predictor mapping in `gateway.py`:
```python
PREDICTORS = {
    # existing predictors...
    'mypredictor': MyPredictor()
}
```

3. Add option to frontend dropdown in `App.tsx`

### Customizing Visualization

Mol* styling can be customized in `frontend/src/App.css`. The application uses Mol*'s light theme by default.

## Dependencies

### Backend (Python)
- Flask 3.0.0 - Web framework
- requests 2.31.0 - HTTP client for PASSer API
- flask-cors 4.0.0 - Cross-origin resource sharing

### Frontend (Node.js)
- React 18.2.0 - UI framework
- molstar 4.1.0 - 3D molecular viewer
- axios 1.6.0 - HTTP client
- TypeScript 4.9.0 - Type checking

## License

[Add your license here]

## Contributing

[Add contributing guidelines here]

## Citation

If you use PASSer-Mol* in your research, please cite:

- PASSer: Tian, H., Xiao, S., Jiang, X., & Tao, P. (2023). PASSer: fast and accurate prediction of protein allosteric sites. Nucleic acids research, 51(W1), W427-W431.
- Mol*: Sehnal, D., et al. (2021). Mol* Viewer: modern web app for 3D visualization and analysis of large biomolecular structures. Nucleic acids research, 49(W1), W431-W437.

## Support

For issues and questions:
1. Check existing issues on GitHub
2. Create a new issue with detailed description
3. Include error messages and steps to reproduce
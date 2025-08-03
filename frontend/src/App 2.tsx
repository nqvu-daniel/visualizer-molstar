import React, { useState, useRef, useEffect } from 'react';
import axios from 'axios';
import { PluginUIContext } from 'molstar/lib/mol-plugin-ui/context';
import { DefaultPluginUISpec } from 'molstar/lib/mol-plugin-ui/spec';
import { Plugin } from 'molstar/lib/mol-plugin-ui/plugin';
import { createRoot } from 'react-dom/client';
import { Script } from 'molstar/lib/mol-script/script';
import { StructureSelection } from 'molstar/lib/mol-model/structure/query';
import './App.css';

interface PocketResult {
  prob: string;
  residues: string;
}

interface Results {
  [key: string]: PocketResult;
}

function App() {
  const [model, setModel] = useState('ensemble');
  const [results, setResults] = useState<Results | null>(null);
  const [pdbId, setPdbId] = useState('5DKK');
  const [chain, setChain] = useState('A');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [plugin, setPlugin] = useState<PluginUIContext | null>(null);
  const [visiblePockets, setVisiblePockets] = useState<Set<string>>(new Set());
  const molstarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    initMolstar();
  }, []);

  const initMolstar = async () => {
    if (!molstarRef.current) return;

    try {
      const spec = DefaultPluginUISpec();
      const pluginContext = new PluginUIContext(spec);
      await pluginContext.init();

      const root = createRoot(molstarRef.current);
      root.render(<Plugin plugin={pluginContext} />);

      setPlugin(pluginContext);
    } catch (err) {
      console.error('Failed to initialize Mol*:', err);
      setError('Failed to initialize Mol* viewer');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    
    const formData = new FormData();
    formData.append('pdb', pdbId);
    formData.append('chain', chain);
    formData.append('model', model);
    
    try {
      const response = await axios.post('/api', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      
      setResults(response.data);
      
      // Load structure in Mol*
      if (plugin) {
        await loadStructure(pdbId);
        
        // Clear previous selections
        plugin.managers.interactivity.lociSelects.deselectAll();
        setVisiblePockets(new Set());
      }
    } catch (err: any) {
      console.error('Prediction failed:', err);
      if (err.response?.data?.error) {
        setError(err.response.data.error);
      } else {
        setError('Prediction failed. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };
  
  const loadStructure = async (pdbId: string) => {
    if (!plugin) return;
    
    try {
      const data = await plugin.builders.data.download({
        url: `https://files.rcsb.org/download/${pdbId}.pdb`,
        isBinary: false
      });
      
      const trajectory = await plugin.builders.structure.parseTrajectory(data, 'pdb');
      await plugin.builders.structure.hierarchy.applyPreset(trajectory, 'default');
    } catch (err) {
      console.error('Failed to load structure:', err);
      setError(`Failed to load PDB structure: ${pdbId}`);
    }
  };
  
  const togglePocketVisibility = (pocketRank: string, residueSelection: string) => {
    if (!plugin) return;

    const newVisiblePockets = new Set(visiblePockets);
    
    if (visiblePockets.has(pocketRank)) {
      // Hide pocket
      newVisiblePockets.delete(pocketRank);
      plugin.managers.interactivity.lociSelects.deselectAll();
      
      // Re-select other visible pockets
      newVisiblePockets.forEach(rank => {
        if (results?.[rank]) {
          selectResidues(results[rank].residues);
        }
      });
    } else {
      // Show pocket
      newVisiblePockets.add(pocketRank);
      selectResidues(residueSelection);
    }
    
    setVisiblePockets(newVisiblePockets);
  };

  const selectResidues = (selectionString: string) => {
    if (!plugin) return;

    try {
      // Get the current structure
      const structures = plugin.managers.structure.hierarchy.current.structures;
      if (structures.length === 0) return;
      
      const structure = structures[0]?.cell.obj?.data;
      if (!structure) return;

      // Parse VMD selection string (e.g., "chain A and resid 333 329 303 346 290")
      const parts = selectionString.split(' and ');
      const chainPart = parts.find(p => p.includes('chain'));
      const residPart = parts.find(p => p.includes('resid'));
      
      if (!chainPart || !residPart) return;
      
      const chainId = chainPart.replace('chain ', '').trim();
      const resids = residPart.replace('resid ', '').trim().split(' ');
      
      // Create MolScript selection
      const selection = Script.getStructureSelection(Q => Q.struct.generator.atomGroups({
        'chain-test': Q.core.rel.eq([Q.struct.atomProperty.macromolecular.auth_asym_id(), chainId]),
        'residue-test': Q.core.set.has([
          Q.set(...resids.map(id => parseInt(id))),
          Q.struct.atomProperty.macromolecular.auth_seq_id()
        ])
      }), structure);
      
      const loci = StructureSelection.toLociWithSourceUnits(selection);
      
      // Apply selection
      plugin.managers.interactivity.lociSelects.select({ loci });
      plugin.managers.camera.focusLoci(loci);
      
    } catch (err) {
      console.error('Failed to select residues:', err);
    }
  };

  return (
    <div className="app">
      <div className="sidebar">
        <h1>PASSer-Mol*</h1>
        <p className="subtitle">Allosteric Site Prediction with 3D Visualization</p>
        
        <form onSubmit={handleSubmit} className="prediction-form">
          <div className="form-group">
            <label htmlFor="pdb-input">PDB ID:</label>
            <input
              id="pdb-input"
              type="text"
              placeholder="e.g., 5DKK"
              value={pdbId}
              onChange={(e) => setPdbId(e.target.value.toUpperCase())}
              required
              disabled={loading}
            />
          </div>
          
          <div className="form-group">
            <label htmlFor="chain-input">Chain (optional):</label>
            <input
              id="chain-input"
              type="text"
              placeholder="e.g., A"
              value={chain}
              onChange={(e) => setChain(e.target.value.toUpperCase())}
              disabled={loading}
            />
          </div>
          
          <div className="form-group">
            <label htmlFor="model-select">Predictor:</label>
            <select 
              id="model-select"
              value={model} 
              onChange={(e) => setModel(e.target.value)}
              disabled={loading}
            >
              <option value="ensemble">PASSer Ensemble</option>
              <option value="automl">PASSer AutoML</option>
              <option value="rank">PASSer Rank</option>
              <option value="deepallo">DeepAllo (placeholder)</option>
              <option value="fpocket">FPocket</option>
            </select>
          </div>
          
          <button type="submit" disabled={loading} className="predict-btn">
            {loading ? 'Running...' : 'Predict Allosteric Sites'}
          </button>
        </form>
        
        {error && (
          <div className="error-message">
            <strong>Error:</strong> {error}
          </div>
        )}
        
        {results && !error && (
          <div className="results">
            <h3>Predicted Allosteric Sites:</h3>
            <div className="pockets-list">
              {Object.entries(results).map(([rank, data]) => (
                <div 
                  key={rank} 
                  className={`pocket ${visiblePockets.has(rank) ? 'visible' : ''}`}
                >
                  <div className="pocket-header">
                    <span className="pocket-title">
                      <strong>Pocket {rank}</strong>
                    </span>
                    <span className="pocket-prob">{data.prob}</span>
                  </div>
                  
                  <button 
                    className="toggle-btn"
                    onClick={() => togglePocketVisibility(rank, data.residues)}
                  >
                    {visiblePockets.has(rank) ? 'Hide' : 'Show'}
                  </button>
                  
                  <div className="pocket-details">
                    <small className="residues-text">{data.residues}</small>
                  </div>
                </div>
              ))}
            </div>
            
            <div className="results-note">
              <small>
                Click "Show" to visualize pocket residues in the 3D structure. 
                Multiple pockets can be displayed simultaneously.
              </small>
            </div>
          </div>
        )}
      </div>
      
      <div className="viewer">
        <div ref={molstarRef} className="molstar-container" />
        {!plugin && (
          <div className="viewer-loading">
            <p>Initializing Mol* viewer...</p>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
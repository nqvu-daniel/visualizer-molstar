import React, { useState, useRef, useEffect, createRef } from 'react';
import axios from 'axios';
import { createPluginUI } from 'molstar/lib/mol-plugin-ui';
import { renderReact18 } from 'molstar/lib/mol-plugin-ui/react18';
import { PluginUIContext } from 'molstar/lib/mol-plugin-ui/context';
import { DefaultPluginUISpec } from 'molstar/lib/mol-plugin-ui/spec';
import { Script } from 'molstar/lib/mol-script/script';
import { StructureSelection } from 'molstar/lib/mol-model/structure/query';
import 'molstar/lib/mol-plugin-ui/skin/light.scss';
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
  const [chain, setChain] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [plugin, setPlugin] = useState<PluginUIContext | null>(null);
  const [visiblePockets, setVisiblePockets] = useState<Set<string>>(new Set());
  const [logs, setLogs] = useState<string[]>([]);
  
  // Save/restore plugin state
  const saveSettings = () => {
    if (plugin) {
      const snapshot = plugin.state.getSnapshot({ 
        canvas3d: true, 
        camera: true,
        behavior: true 
      });
      localStorage.setItem('molstar-settings', JSON.stringify(snapshot));
    }
  };
  
  const loadSettings = () => {
    const saved = localStorage.getItem('molstar-settings');
    if (saved && plugin) {
      try {
        const snapshot = JSON.parse(saved);
        plugin.state.setSnapshot(snapshot);
      } catch (err) {
        console.error('Failed to restore settings:', err);
      }
    }
  };

  // Logging functions
  const addLog = (message: string, type: 'info' | 'error' | 'success' = 'info') => {
    const timestamp = new Date().toLocaleTimeString();
    const logMessage = `[${timestamp}] ${type.toUpperCase()}: ${message}`;
    setLogs(prev => [...prev.slice(-49), logMessage]); // Keep last 50 logs
  };

  const clearLogs = () => setLogs([]);
  const molstarRef = createRef<HTMLDivElement>();

  useEffect(() => {
    async function init() {
      if (!molstarRef.current) return;

      try {
        const molstarPlugin = await createPluginUI({
          target: molstarRef.current,
          render: renderReact18,
          spec: {
            ...DefaultPluginUISpec(),
            layout: {
              initial: {
                isExpanded: false,
                showControls: true,
                regionState: {
                  left: 'full',
                  top: 'hidden',
                  right: 'hidden', 
                  bottom: 'hidden'
                }
              }
            },
            components: {
              remoteState: 'default'
            }
          }
        });

        setPlugin(molstarPlugin);
        addLog('Mol* viewer initialized successfully', 'success');
        
      } catch (err) {
        console.error('Failed to initialize Mol*:', err);
        addLog('Failed to initialize Mol* viewer', 'error');
        setError('Failed to initialize Mol* viewer');
      }
    }
    
    init();
    
    return () => {
      if (plugin) {
        plugin.dispose();
      }
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    addLog('=== FORM SUBMISSION EVENT ===', 'info');
    addLog(`Form submitted by user interaction`, 'info');
    setLoading(true);
    setError(null);
    
    const formData = new FormData();
    formData.append('pdb', pdbId);
    formData.append('chain', chain);
    formData.append('model', model);
    
    addLog('=== API REQUEST PREPARATION ===', 'info');
    addLog(`FormData contents: pdb=${pdbId}, chain=${chain}, model=${model}`, 'info');
    addLog(`Request URL: /api`, 'info');
    addLog(`Request method: POST`, 'info');
    addLog(`Content-Type: multipart/form-data`, 'info');
    
    try {
      addLog(`Starting prediction for PDB: ${pdbId}, Chain: ${chain}, Model: ${model}`, 'info');
      addLog('=== SENDING API REQUEST ===', 'info');
      
      const response = await axios.post('/api', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      
      addLog('=== API RESPONSE RECEIVED ===', 'success');
      addLog(`Response status: ${response.status}`, 'info');
      addLog(`Response headers: ${JSON.stringify(response.headers)}`, 'info');
      addLog(`Response data type: ${typeof response.data}`, 'info');
      addLog(`Response data keys: [${Object.keys(response.data).join(', ')}]`, 'info');
      addLog(`Raw response data: ${JSON.stringify(response.data)}`, 'info');
      
      // Check if response contains error
      if (response.data.error || response.data.original_error) {
        addLog('API returned error response', 'error');
        const errorMsg = response.data.error || response.data.original_error || 'Unknown error from PASSer API';
        setError(errorMsg);
        addLog(`Error: ${errorMsg}`, 'error');
        return;
      }
      
      setResults(response.data);
      addLog(`Prediction completed. Found ${Object.keys(response.data).length} pockets`, 'success');
      
      addLog('=== PARSING API RESPONSE ===', 'info');
      Object.entries(response.data).forEach(([rank, data]: [string, any]) => {
        addLog(`Pocket ${rank}: probability=${data.prob}, residues="${data.residues}"`, 'info');
        addLog(`Pocket ${rank} residue format: VMD selection syntax`, 'info');
      });
      
      // Load structure in Mol*
      if (plugin) {
        addLog(`Loading structure: ${pdbId}`, 'info');
        await loadStructure(pdbId);
        
        // Clear previous selections
        plugin.managers.interactivity.lociSelects.deselectAll();
        setVisiblePockets(new Set());
        
        // Try to restore camera settings after loading
        setTimeout(() => loadSettings(), 1000);
      }
    } catch (err: any) {
      console.error('Prediction failed:', err);
      addLog('Prediction failed', 'error');
      if (err.response?.data?.error) {
        setError(err.response.data.error);
        addLog(`Error: ${err.response.data.error}`, 'error');
      } else {
        setError('Prediction failed. Please try again.');
        addLog('Unknown prediction error', 'error');
      }
    } finally {
      setLoading(false);
    }
  };
  
  const loadStructure = async (pdbId: string) => {
    if (!plugin) return;
    
    try {
      addLog('=== STRUCTURE LOADING PROCESS ===', 'info');
      addLog(`Clearing existing structures from plugin`, 'info');
      await plugin.clear();
      
      const structureUrl = `https://files.rcsb.org/download/${pdbId}.pdb`;
      addLog(`Downloading structure from: ${structureUrl}`, 'info');
      addLog(`File format: PDB`, 'info');
      addLog(`Binary mode: false`, 'info');
      
      const data = await plugin.builders.data.download({
        url: structureUrl,
        isBinary: false
      }, { state: { isGhost: true } });
      
      addLog(`Structure data downloaded successfully`, 'success');
      addLog(`Data size: ${data.data ? 'present' : 'missing'}`, 'info');
      addLog(`Data state: isGhost=true (not visible in state tree)`, 'info');
      
      addLog('=== PARSING TRAJECTORY ===', 'info');
      const trajectory = await plugin.builders.structure.parseTrajectory(data, 'pdb');
      addLog(`Trajectory parsed from PDB format`, 'success');
      addLog(`Trajectory object created for structure hierarchy`, 'info');
      
      addLog('=== APPLYING VISUAL REPRESENTATION ===', 'info');
      addLog(`Applying preset: 'all-models' to ensure all chains are loaded`, 'info');
      await plugin.builders.structure.hierarchy.applyPreset(trajectory, 'all-models');
      addLog(`All-models preset applied - all models and chains should be visible`, 'success');
      
      // Log what was actually created and available chain/residue info
      const structures = plugin.managers.structure.hierarchy.current.structures;
      addLog(`Created ${structures.length} structure(s) in hierarchy`, 'info');
      structures.forEach((struct, index) => {
        const structData = struct.cell.obj?.data;
        if (structData) {
          const labelChains = new Set();
          const authChains = new Set();
          const residueRanges = new Map();
          
          structData.units.forEach(unit => {
            // Get both label and auth chain IDs
            const labelChain = unit.model.atomicHierarchy.chains.label_asym_id.value(unit.elements[0]);
            const authChain = unit.model.atomicHierarchy.chains.auth_asym_id.value(unit.elements[0]);
            
            // Only add valid chain IDs (not empty or containing header text)
            if (labelChain && labelChain.length <= 4 && !labelChain.includes('HEADER')) {
              labelChains.add(labelChain);
            }
            if (authChain && authChain.length <= 4 && !authChain.includes('HEADER')) {
              authChains.add(authChain);
            }
            
            // Get residue range for this unit (only if it has valid chain)
            if (labelChain && labelChain.length <= 4 && !labelChain.includes('HEADER')) {
              const residues = [];
              for (let i = 0; i < Math.min(10, unit.elements.length); i++) { // Sample first 10 residues
                const labelSeq = unit.model.atomicHierarchy.residues.label_seq_id.value(unit.elements[i]);
                const authSeq = unit.model.atomicHierarchy.residues.auth_seq_id.value(unit.elements[i]);
                if (labelSeq !== undefined && authSeq !== undefined) {
                  residues.push(`${labelSeq}(${authSeq})`);
                }
              }
              if (residues.length > 0) {
                residueRanges.set(labelChain, residues);
              }
            }
          });
          
          addLog(`Structure ${index}: ${structData.units.length} units`, 'info');
          addLog(`  Label chains: [${Array.from(labelChains).join(', ')}]`, 'info');
          addLog(`  Auth chains: [${Array.from(authChains).join(', ')}]`, 'info');
          Array.from(residueRanges.entries()).forEach(([chain, residues]) => {
            addLog(`  Chain ${chain} sample residues: ${residues.slice(0, 5).join(', ')}...`, 'info');
          });
        }
      });
      
      console.log('Structure loaded successfully:', pdbId);
      addLog(`Structure ${pdbId} loaded successfully`, 'success');
    } catch (err) {
      console.error('Failed to load structure:', err);
      addLog(`Failed to load structure: ${pdbId}`, 'error');
      addLog(`Error details: ${err}`, 'error');
      setError(`Failed to load PDB structure: ${pdbId}`);
    }
  };
  
  const togglePocketVisibility = (pocketRank: string, residueSelection: string) => {
    if (!plugin) return;

    addLog('=== POCKET VISIBILITY TOGGLE ===', 'info');
    addLog(`User clicked on pocket ${pocketRank}`, 'info');
    addLog(`Current visible pockets: [${Array.from(visiblePockets).join(', ')}]`, 'info');
    addLog(`Target residue selection: "${residueSelection}"`, 'info');

    const newVisiblePockets = new Set(visiblePockets);
    
    if (visiblePockets.has(pocketRank)) {
      addLog(`=== HIDING POCKET ${pocketRank} ===`, 'info');
      newVisiblePockets.delete(pocketRank);
      addLog(`Calling plugin.managers.interactivity.lociSelects.deselectAll()`, 'info');
      plugin.managers.interactivity.lociSelects.deselectAll();
      addLog(`All selections cleared from 3D viewer`, 'info');
      addLog(`Hidden pocket ${pocketRank}`, 'success');
      
      // Re-select other visible pockets
      addLog(`Re-selecting remaining visible pockets: [${Array.from(newVisiblePockets).join(', ')}]`, 'info');
      newVisiblePockets.forEach(rank => {
        if (results?.[rank]) {
          addLog(`Re-selecting pocket ${rank} residues: "${results[rank].residues}"`, 'info');
          selectResidues(results[rank].residues);
        }
      });
    } else {
      addLog(`=== SHOWING POCKET ${pocketRank} ===`, 'info');
      newVisiblePockets.add(pocketRank);
      addLog(`Calling selectResidues() for: "${residueSelection}"`, 'info');
      selectResidues(residueSelection);
      addLog(`Showing pocket ${pocketRank}`, 'success');
    }
    
    addLog(`Updated visible pockets: [${Array.from(newVisiblePockets).join(', ')}]`, 'info');
    setVisiblePockets(newVisiblePockets);
  };

  const selectResidues = (selectionString: string) => {
    if (!plugin) return;

    try {
      addLog('=== RESIDUE SELECTION PROCESS ===', 'info');
      addLog(`Input selection string: "${selectionString}"`, 'info');
      
      // Get the current structure
      const structures = plugin.managers.structure.hierarchy.current.structures;
      addLog(`Available structures count: ${structures.length}`, 'info');
      if (structures.length === 0) {
        addLog(`No structures available for selection`, 'error');
        return;
      }
      
      const structure = structures[0]?.cell.obj?.data;
      if (!structure) {
        addLog(`Structure data not available`, 'error');
        return;
      }
      addLog(`Using structure[0] for selection`, 'info');

      // Handle complex OR selections like "(chain A and resid ...) or (chain B and resid ...)"
      addLog('=== PARSING VMD SELECTION STRING ===', 'info');
      
      let selections = [];
      
      if (selectionString.includes(' or ')) {
        // Handle OR logic - split by " or " and parse each part
        const orParts = selectionString.split(' or ');
        addLog(`Found OR selection with ${orParts.length} parts`, 'info');
        
        for (const part of orParts) {
          const cleanPart = part.replace(/[()]/g, '').trim(); // Remove parentheses
          addLog(`Processing OR part: "${cleanPart}"`, 'info');
          const parsedSelection = parseSimpleSelection(cleanPart);
          if (parsedSelection) {
            selections.push(parsedSelection);
          }
        }
      } else {
        // Simple selection
        const parsedSelection = parseSimpleSelection(selectionString);
        if (parsedSelection) {
          selections.push(parsedSelection);
        }
      }
      
      if (selections.length === 0) {
        addLog(`No valid selections parsed`, 'error');
        return;
      }
      
      // Create MolScript selections
      addLog('=== CREATING MOLSCRIPT SELECTIONS ===', 'info');
      const molScriptSelections = selections.map(sel => {
        addLog(`Creating selection for chain ${sel.chainId} with ${sel.resids.length} residues`, 'info');
        
        // Try different combinations and use the one that finds residues
        const combinations = [
          { chainType: 'label_asym_id', residueType: 'label_seq_id' },
          { chainType: 'label_asym_id', residueType: 'auth_seq_id' },
          { chainType: 'auth_asym_id', residueType: 'label_seq_id' },
          { chainType: 'auth_asym_id', residueType: 'auth_seq_id' }
        ];
        
        for (const combo of combinations) {
          const selection = Script.getStructureSelection(Q => {
            // Build chain test based on type
            const chainTest = combo.chainType === 'label_asym_id' 
              ? Q.core.rel.eq([Q.struct.atomProperty.macromolecular.label_asym_id(), sel.chainId])
              : Q.core.rel.eq([Q.struct.atomProperty.macromolecular.auth_asym_id(), sel.chainId]);
            
            // Build residue test based on type
            const residueTest = combo.residueType === 'label_seq_id'
              ? Q.core.set.has([
                  Q.set(...sel.resids.map(id => parseInt(id))),
                  Q.struct.atomProperty.macromolecular.label_seq_id()
                ])
              : Q.core.set.has([
                  Q.set(...sel.resids.map(id => parseInt(id))),
                  Q.struct.atomProperty.macromolecular.auth_seq_id()
                ]);
            
            return Q.struct.generator.atomGroups({
              'chain-test': chainTest,
              'residue-test': residueTest
            });
          }, structure);
          
          const loci = StructureSelection.toLociWithSourceUnits(selection);
          if (loci.elements && loci.elements.length > 0) {
            addLog(`Found ${loci.elements.length} elements using ${combo.chainType}/${combo.residueType}`, 'success');
            return selection;
          }
        }
        
        addLog(`No residues found for chain ${sel.chainId} with any naming scheme`, 'error');
        // Return empty selection as fallback
        return Script.getStructureSelection(Q => Q.struct.generator.empty(), structure);
      });
      
      // Filter out empty selections
      const validSelections = molScriptSelections.filter(sel => {
        const loci = StructureSelection.toLociWithSourceUnits(sel);
        return loci.elements && loci.elements.length > 0;
      });
      
      if (validSelections.length === 0) {
        addLog(`No valid residues found for selection`, 'error');
        return;
      }
      
      addLog(`Found ${validSelections.length} valid selections out of ${molScriptSelections.length}`, 'info');
      
      // Combine all valid selections
      let combinedLoci;
      if (validSelections.length === 1) {
        combinedLoci = StructureSelection.toLociWithSourceUnits(validSelections[0]);
      } else {
        // For multiple selections, convert each to loci and apply them
        const allLoci = validSelections.map(sel => StructureSelection.toLociWithSourceUnits(sel));
        allLoci.forEach((loci, index) => {
          addLog(`Applying selection ${index + 1}: ${loci.elements?.length || 0} elements`, 'info');
          plugin.managers.interactivity.lociSelects.select({ loci });
        });
        // Use the first non-empty loci for camera focus
        combinedLoci = allLoci.find(loci => loci.elements && loci.elements.length > 0) || allLoci[0];
      }
      
      addLog(`Combined loci contains ${combinedLoci.elements?.length || 0} element groups`, 'info');
      
      // Apply selection (if single selection, apply it here)
      addLog('=== APPLYING VISUAL SELECTION ===', 'info');
      if (validSelections.length === 1) {
        plugin.managers.interactivity.lociSelects.select({ loci: combinedLoci });
        addLog(`Single selection applied to 3D viewer`, 'success');
      } else {
        addLog(`Multiple selections already applied to 3D viewer`, 'success');
      }
      
      // Focus camera with better error handling
      try {
        if (combinedLoci.elements && combinedLoci.elements.length > 0) {
          addLog(`Focusing camera on ${combinedLoci.elements.length} element groups`, 'info');
          plugin.managers.camera.focusLoci(combinedLoci);
          addLog(`Camera focused successfully`, 'success');
        } else {
          addLog(`No elements to focus camera on`, 'error');
        }
      } catch (cameraError) {
        addLog(`Camera focus failed: ${cameraError}`, 'error');
        // Try to at least reset to a decent view
        plugin.managers.camera.reset();
        addLog(`Camera reset to default view`, 'info');
      }
      
    } catch (err) {
      console.error('Failed to select residues:', err);
      addLog(`Failed to select residues: ${err}`, 'error');
    }
  };

  const parseSimpleSelection = (selectionString: string) => {
    const parts = selectionString.split(' and ');
    const chainPart = parts.find(p => p.includes('chain'));
    const residPart = parts.find(p => p.includes('resid'));
    
    if (!chainPart || !residPart) {
      addLog(`Invalid selection format in "${selectionString}" - missing chain or resid`, 'error');
      return null;
    }
    
    // Clean up chain ID - remove parentheses and extra whitespace
    let chainId = chainPart.replace('chain ', '').trim();
    chainId = chainId.replace(/[()]/g, '').trim(); // Remove parentheses
    
    const resids = residPart.replace('resid ', '').trim().split(' ');
    
    addLog(`Parsed: chain="${chainId}", residues=[${resids.join(', ')}]`, 'info');
    
    return { chainId, resids };
  };

  return (
    <div className="app">
      <div className="sidebar">
        <div className="sidebar-header">
          <h1>Visualizer</h1>
          <p className="subtitle">for pocket visualization purpose - for allofold</p>
        </div>
        
        <div className="sidebar-content">
          <form onSubmit={handleSubmit} className="prediction-form">
          <div className="form-group">
            <label htmlFor="pdb-input">PDB ID:</label>
            <input
              id="pdb-input"
              type="text"
              placeholder="e.g., 5DKK"
              value={pdbId}
              onChange={(e) => {
                addLog(`PDB ID changed to: ${e.target.value.toUpperCase()}`, 'info');
                setPdbId(e.target.value.toUpperCase());
              }}
              required
              disabled={loading}
            />
          </div>
          
          <div className="form-group">
            <label htmlFor="chain-input">Chain (optional):</label>
            <input
              id="chain-input"
              type="text"
              placeholder="Leave empty for all chains"
              value={chain}
              onChange={(e) => {
                addLog(`Chain changed to: ${e.target.value.toUpperCase()}`, 'info');
                setChain(e.target.value.toUpperCase());
              }}
              disabled={loading}
            />
            <small style={{ fontSize: '10px', color: 'var(--color-gray-600)', marginTop: '4px' }}>
              Leave empty for multi-chain proteins like 5DKK
            </small>
          </div>
          
          <div className="form-group">
            <label htmlFor="model-select">Predictor:</label>
            <select 
              id="model-select"
              value={model} 
              onChange={(e) => {
                addLog(`Model/Predictor changed to: ${e.target.value}`, 'info');
                setModel(e.target.value);
              }}
              disabled={loading}
            >
              <option value="ensemble">Ensemble</option>
              <option value="automl">AutoML</option>
              <option value="rank">Rank</option>
              <option value="deepallo">DeepAllo (placeholder)</option>
              <option value="fpocket">FPocket</option>
            </select>
          </div>
          
          <button type="submit" disabled={loading} className="predict-btn">
            {loading ? 'Running...' : 'Predict Allosteric Sites'}
          </button>
        </form>
        
        {error && (
          <div className="error-message">{error}</div>
        )}
        
        {results && !error && (
          <div className="results">
            <h3>Predicted Allosteric Sites:</h3>
            <div className="pockets-list">
              {Object.entries(results).map(([rank, data]) => (
                <div 
                  key={rank} 
                  className={`pocket ${visiblePockets.has(rank) ? 'visible' : ''}`}
                  onClick={() => togglePocketVisibility(rank, data.residues)}
                >
                  <div className="pocket-header">
                    <span className="pocket-title">Pocket {rank}</span>
                    <span className="pocket-prob">{data.prob}</span>
                  </div>
                  
                  <div className="pocket-details">
                    <div className="residues-label">Residues:</div>
                    <div className="residues-text">{data.residues}</div>
                  </div>
                </div>
              ))}
            </div>
            
            <div className="results-note">
              <small>
                Click on any pocket to visualize residues in the 3D structure. 
                Multiple pockets can be displayed simultaneously.
              </small>
            </div>
          </div>
        )}
        </div>
      </div>
      
      <div className="viewer">
        <div ref={molstarRef} className="molstar-container" style={{ width: '100%', height: '100%' }} />
        {!plugin && (
          <div className="viewer-loading">
            <p>Initializing Mol* viewer...</p>
          </div>
        )}
        
        {/* Logging Terminal */}
        <div className="logging-terminal">
          <div className="terminal-header">
            <span>Terminal</span>
            <button onClick={clearLogs} className="clear-btn">Clear</button>
          </div>
          <div className="terminal-content">
            {logs.length === 0 ? (
              <div className="terminal-empty">No logs yet...</div>
            ) : (
              logs.map((log, index) => (
                <div key={index} className={`terminal-line ${log.includes('ERROR') ? 'error' : log.includes('SUCCESS') ? 'success' : 'info'}`}>
                  {log}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
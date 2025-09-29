import React, { useState, useCallback } from 'react';
import { Script } from 'molstar/lib/mol-script/script';
import { StructureSelection } from 'molstar/lib/mol-model/structure/query';
import 'molstar/lib/mol-plugin-ui/skin/light.scss';
import './App.css';

// Components
import PredictionForm from './components/forms/PredictionForm';
import PocketResults from './components/results/PocketResults';
import LoggingTerminal from './components/terminal/LoggingTerminal';

// Hooks
import { useMolstar } from './hooks/useMolstar';

// Services
import { predictionService } from './services/PredictionService';

// Types
import { PredictionResults, PredictionFormData } from './types/prediction';

function App() {
  // State
  const [results, setResults] = useState<PredictionResults | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [visiblePockets, setVisiblePockets] = useState<Set<string>>(new Set());
  const [logs, setLogs] = useState<string[]>([]);
  const [currentModel, setCurrentModel] = useState<string | undefined>(undefined);
  
  // Logging function - memoized to prevent re-renders
  const addLog = useCallback((message: string, type: 'info' | 'error' | 'success' = 'info') => {
    const timestamp = new Date().toLocaleTimeString();
    const logMessage = `[${timestamp}] ${type.toUpperCase()}: ${message}`;
    setLogs(prev => [...prev.slice(-49), logMessage]); // Keep last 50 logs
  }, []);
  
  const clearLogs = useCallback(() => setLogs([]), []);
  
  // Initialize Molstar
  const { plugin, molstarRef, isInitialized, loadStructure, saveSettings, loadSettings } = useMolstar({ onLog: addLog });
  
  // Handle form submission - memoized
  const handleFormSubmit = useCallback(async (formData: PredictionFormData) => {
    addLog('=== FORM SUBMISSION EVENT ===', 'info');
    setLoading(true);
    setError(null);
    setCurrentModel(formData.model);

    addLog(`Starting prediction for PDB: ${formData.pdbId}, Chain: ${formData.chain}, Model: ${formData.model}`, 'info');
    
    try {
      const response = await predictionService.predict(formData);

      if (!predictionService.validateResults(response)) {
        throw new Error('Prediction results were returned in an unexpected format.');
      }

      const normalizedResults = predictionService.normalizeResults(response);

      setResults(normalizedResults);
      const pocketsFound = Object.keys(normalizedResults).length;
      addLog(`Prediction completed. Found ${pocketsFound} pockets`, 'success');

      const statistics = predictionService.getStatistics(normalizedResults);
      if (statistics) {
        addLog(
          `Pocket probabilities → avg: ${statistics.averageProbability.toFixed(2)}, max: ${statistics.maxProbability.toFixed(2)}, min: ${statistics.minProbability.toFixed(2)}`,
          'info'
        );
      }
      
      // Load structure in Mol*
      if (plugin) {
        await loadStructure(formData.pdbId);
        
        // Clear previous selections
        plugin.managers.interactivity.lociSelects.deselectAll();
        setVisiblePockets(new Set());
        
        // Try to restore camera settings after loading
        setTimeout(() => loadSettings(), 1000);
      }
    } catch (err: any) {
      console.error('Prediction failed:', err);
      addLog('Prediction failed', 'error');
      const errorMessage = err.message || 'Prediction failed. Please try again.';
      setError(errorMessage);
      addLog(`Error: ${errorMessage}`, 'error');
    } finally {
      setLoading(false);
    }
  }, [plugin, loadStructure, loadSettings, addLog]);

  // Parse VMD selection string - memoized
  const parseSimpleSelection = useCallback((selectionString: string) => {
    const parts = selectionString.split(' and ');
    const chainPart = parts.find(p => p.includes('chain'));
    const residPart = parts.find(p => p.includes('resid'));
    
    if (!chainPart || !residPart) {
      addLog(`Invalid selection format: ${selectionString}`, 'error');
      return null;
    }
    
    const chainId = chainPart.replace('chain ', '').trim().replace(/[()]/g, '');
    const resids = residPart.replace('resid ', '').trim().split(' ');
    
    return { chainId, resids };
  }, [addLog]);

  // Select residues in Mol* - memoized
  const selectResidues = useCallback((selectionString: string) => {
    if (!plugin) return;

    try {
      addLog(`Selecting residues: ${selectionString}`, 'info');
      
      const structures = plugin.managers.structure.hierarchy.current.structures;
      if (structures.length === 0) {
        addLog(`No structures available for selection`, 'error');
        return;
      }
      
      const structure = structures[0]?.cell.obj?.data;
      if (!structure) {
        addLog(`Structure data not available`, 'error');
        return;
      }

      // Parse VMD-style selection
      const selection = parseSimpleSelection(selectionString);
      if (!selection) return;

      // Create MolScript selection
      const molScriptSelection = Script.getStructureSelection(Q => {
        const chainTest = Q.core.rel.eq([Q.struct.atomProperty.macromolecular.label_asym_id(), selection.chainId]);
        const residueTest = Q.core.set.has([
          Q.set(...selection.resids.map(id => parseInt(id))),
          Q.struct.atomProperty.macromolecular.label_seq_id()
        ]);
        
        return Q.struct.generator.atomGroups({
          'chain-test': chainTest,
          'residue-test': residueTest
        });
      }, structure);

      const loci = StructureSelection.toLociWithSourceUnits(molScriptSelection);
      
      if (loci.elements && loci.elements.length > 0) {
        plugin.managers.interactivity.lociSelects.select({ loci });
        plugin.managers.camera.focusLoci(loci);
        addLog(`Selected ${loci.elements.length} element groups`, 'success');
      } else {
        addLog(`No residues found for selection`, 'error');
      }
      
    } catch (err) {
      console.error('Failed to select residues:', err);
      addLog(`Failed to select residues: ${err}`, 'error');
    }
  }, [plugin, addLog, parseSimpleSelection]);

  // Handle pocket visibility toggle - memoized
  const togglePocketVisibility = useCallback((pocketRank: string, residueSelection: string) => {
    if (!plugin) return;

    addLog('=== POCKET VISIBILITY TOGGLE ===', 'info');
    addLog(`User clicked on pocket ${pocketRank}`, 'info');

    const newVisiblePockets = new Set(visiblePockets);
    
    if (visiblePockets.has(pocketRank)) {
      addLog(`=== HIDING POCKET ${pocketRank} ===`, 'info');
      newVisiblePockets.delete(pocketRank);
      plugin.managers.interactivity.lociSelects.deselectAll();
      
      // Re-select other visible pockets
      newVisiblePockets.forEach(rank => {
        if (results?.[rank]) {
          selectResidues(results[rank].residues);
        }
      });
    } else {
      addLog(`=== SHOWING POCKET ${pocketRank} ===`, 'info');
      newVisiblePockets.add(pocketRank);
      selectResidues(residueSelection);
    }
    
    setVisiblePockets(newVisiblePockets);
  }, [plugin, visiblePockets, results, addLog, selectResidues]);

  return (
    <div className="app">
      <div className="sidebar">
        <div className="sidebar-header">
          <h1>Visualizer</h1>
          <p className="subtitle">for pocket visualization purpose - for allofold</p>
        </div>
        
        <div className="sidebar-content">
          <PredictionForm 
            onSubmit={handleFormSubmit}
            loading={loading}
            onLog={addLog}
          />
        
          {error && (
            <div className="error-message">{error}</div>
          )}
        
          {results && !error && (
            <PocketResults
              results={results}
              visiblePockets={visiblePockets}
              onTogglePocketVisibility={togglePocketVisibility}
              onLog={addLog}
              model={currentModel}
            />
          )}
        </div>
      </div>
      
      <div className="viewer">
        <div ref={molstarRef} className="molstar-container" style={{ width: '100%', height: '100%' }} />
        {!isInitialized && (
          <div className="viewer-loading">
            <p>Initializing Mol* viewer...</p>
          </div>
        )}
        
        <LoggingTerminal 
          logs={logs}
          onClear={clearLogs}
        />
      </div>
    </div>
  );
}

export default App;

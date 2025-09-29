import React, { useState } from 'react';
import './PredictionForm.css';
import { PredictionFormData, PredictorModel } from '../../../types/prediction';

interface PredictionFormProps {
  onSubmit: (formData: PredictionFormData) => void;
  loading: boolean;
  onLog: (message: string, type: 'info' | 'error' | 'success') => void;
}

const PredictionForm: React.FC<PredictionFormProps> = ({ onSubmit, loading, onLog }) => {
  const [pdbId, setPdbId] = useState('5DKK');
  const [chain, setChain] = useState('');
  const [model, setModel] = useState<PredictorModel>('ensemble');
  const [file, setFile] = useState<File | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onLog(`Form submitted by user interaction`, 'info');
    const submission: PredictionFormData = {
      pdbId,
      chain,
      model,
      file: file ?? undefined
    };

    onSubmit(submission);
  };

  return (
    <form onSubmit={handleSubmit} className="prediction-form">
      <div className="form-group">
        <label htmlFor="pdb-input">PDB ID:</label>
        <input
          id="pdb-input"
          type="text"
          placeholder="e.g., 5DKK"
          value={pdbId}
          onChange={(e) => {
            onLog(`PDB ID changed to: ${e.target.value.toUpperCase()}`, 'info');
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
            onLog(`Chain changed to: ${e.target.value.toUpperCase()}`, 'info');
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
            onLog(`Model/Predictor changed to: ${e.target.value}`, 'info');
            setModel(e.target.value as PredictorModel);
          }}
          disabled={loading}
        >
          <optgroup label="PASSer - Allosteric Prediction">
            <option value="ensemble">PASSer Ensemble (recommended)</option>
            <option value="automl">PASSer AutoML</option>
            <option value="rank">PASSer Rank</option>
          </optgroup>
          <optgroup label="Other Methods">
            <option value="deepallo">DeepAllo</option>
            <option value="fpocket">FPocket (pockets only, no allosteric meaning)</option>
          </optgroup>
        </select>
        {model === 'fpocket' && (
          <small style={{ fontSize: '10px', color: 'var(--color-warning, #f59e0b)', marginTop: '4px', display: 'block' }}>
            ⚠️ FPocket only detects pockets geometrically, it does not predict allosteric function
          </small>
        )}
      </div>

      <div className="form-group">
        <label htmlFor="pdb-file">Upload PDB (optional):</label>
        <input
          id="pdb-file"
          type="file"
          accept=".pdb,.ent,text/plain"
          onChange={(event) => {
            const selectedFile = event.target.files?.[0] ?? null;
            if (selectedFile) {
              onLog(`Selected local PDB file: ${selectedFile.name}`, 'info');
            } else {
              onLog('Cleared local PDB file selection', 'info');
            }
            setFile(selectedFile);
          }}
          disabled={loading}
        />
        {file && (
          <button
            type="button"
            className="clear-btn"
            onClick={() => {
              setFile(null);
              onLog('Removed uploaded PDB file', 'info');
            }}
            disabled={loading}
            style={{ marginTop: '6px' }}
          >
            Remove file
          </button>
        )}
        <small style={{ fontSize: '10px', color: 'var(--color-gray-600)', marginTop: '4px' }}>
          Uploaded files take precedence over remote downloads.
        </small>
      </div>
      
      <button type="submit" disabled={loading} className="predict-btn">
        {loading ? 'Running...' : (model === 'fpocket' ? 'Detect Pockets' : 'Predict Allosteric Sites')}
      </button>
    </form>
  );
};

export default PredictionForm;

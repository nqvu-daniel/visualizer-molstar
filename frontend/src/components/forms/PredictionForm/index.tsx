import React, { useState } from 'react';
import './PredictionForm.css';

interface PredictionFormProps {
  onSubmit: (formData: {
    pdbId: string;
    chain: string;
    model: string;
  }) => void;
  loading: boolean;
  onLog: (message: string, type: 'info' | 'error' | 'success') => void;
}

const PredictionForm: React.FC<PredictionFormProps> = ({ onSubmit, loading, onLog }) => {
  const [pdbId, setPdbId] = useState('5DKK');
  const [chain, setChain] = useState('');
  const [model, setModel] = useState('ensemble');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onLog(`Form submitted by user interaction`, 'info');
    onSubmit({ pdbId, chain, model });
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
  );
};

export default PredictionForm;
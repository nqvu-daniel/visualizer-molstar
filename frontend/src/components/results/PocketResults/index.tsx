import React from 'react';
import './PocketResults.css';

interface PocketData {
  prob: string;
  residues: string;
}

interface Results {
  [key: string]: PocketData;
}

interface PocketResultsProps {
  results: Results;
  visiblePockets: Set<string>;
  onTogglePocketVisibility: (pocketRank: string, residues: string) => void;
  onLog: (message: string, type: 'info' | 'error' | 'success') => void;
  model?: string;
}

const PocketResults: React.FC<PocketResultsProps> = ({
  results,
  visiblePockets,
  onTogglePocketVisibility,
  onLog,
  model
}) => {
  const isFpocket = model === 'fpocket';
  const isPasser = model === 'ensemble' || model === 'automl' || model === 'rank';

  const getTitle = () => {
    if (isFpocket) return 'Detected Pockets:';
    return 'Predicted Allosteric Sites:';
  };

  const getProbabilityLabel = () => {
    if (isFpocket) return 'Score';
    if (isPasser) return 'Allosteric Probability';
    return 'Probability';
  };
  const handlePocketClick = (rank: string, data: PocketData) => {
    onLog(`User clicked on pocket ${rank}`, 'info');
    onTogglePocketVisibility(rank, data.residues);
  };

  return (
    <div className="results">
      <h3>{getTitle()}</h3>
      {isFpocket && (
        <div style={{
          background: 'var(--color-warning-bg, #fef3c7)',
          border: '1px solid var(--color-warning, #f59e0b)',
          padding: '8px 12px',
          borderRadius: '4px',
          marginBottom: '12px',
          fontSize: '12px'
        }}>
          ⚠️ FPocket only detects pockets geometrically, not allosteric function
        </div>
      )}
      <div className="pockets-list">
        {Object.entries(results).map(([rank, data]) => (
          <div
            key={rank}
            className={`pocket ${visiblePockets.has(rank) ? 'visible' : ''}`}
            onClick={() => handlePocketClick(rank, data)}
          >
            <div className="pocket-header">
              <span className="pocket-title">Pocket {rank}</span>
              <span className="pocket-prob" title={getProbabilityLabel()}>{data.prob}</span>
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
  );
};

export default PocketResults;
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
}

const PocketResults: React.FC<PocketResultsProps> = ({
  results,
  visiblePockets,
  onTogglePocketVisibility,
  onLog
}) => {
  const handlePocketClick = (rank: string, data: PocketData) => {
    onLog(`User clicked on pocket ${rank}`, 'info');
    onTogglePocketVisibility(rank, data.residues);
  };

  return (
    <div className="results">
      <h3>Predicted Allosteric Sites:</h3>
      <div className="pockets-list">
        {Object.entries(results).map(([rank, data]) => (
          <div 
            key={rank} 
            className={`pocket ${visiblePockets.has(rank) ? 'visible' : ''}`}
            onClick={() => handlePocketClick(rank, data)}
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
  );
};

export default PocketResults;
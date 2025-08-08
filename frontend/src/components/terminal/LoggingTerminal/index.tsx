import React, { useEffect, useRef } from 'react';
import './LoggingTerminal.css';

interface LoggingTerminalProps {
  logs: string[];
  onClear: () => void;
}

const LoggingTerminal: React.FC<LoggingTerminalProps> = ({ logs, onClear }) => {
  const terminalRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when new logs are added
  useEffect(() => {
    if (terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
    }
  }, [logs]);

  const getLogType = (log: string): 'error' | 'success' | 'info' => {
    if (log.includes('ERROR')) return 'error';
    if (log.includes('SUCCESS')) return 'success';
    return 'info';
  };

  return (
    <div className="logging-terminal">
      <div className="terminal-header">
        <span>Terminal</span>
        <button onClick={onClear} className="clear-btn">Clear</button>
      </div>
      <div className="terminal-content" ref={terminalRef}>
        {logs.length === 0 ? (
          <div className="terminal-empty">No logs yet...</div>
        ) : (
          logs.map((log, index) => (
            <div key={index} className={`terminal-line ${getLogType(log)}`}>
              {log}
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default LoggingTerminal;
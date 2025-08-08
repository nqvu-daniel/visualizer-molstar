export interface PocketResult {
  prob: string;
  residues: string;
}

export interface PredictionResults {
  [key: string]: PocketResult;
}

export interface PredictionFormData {
  pdbId: string;
  chain: string;
  model: string;
}

export type LogLevel = 'info' | 'error' | 'success';

export interface LogEntry {
  timestamp: string;
  level: LogLevel;
  message: string;
}

export interface MolstarSelection {
  chainId: string;
  resids: string[];
}

export interface AppState {
  model: string;
  results: PredictionResults | null;
  pdbId: string;
  chain: string;
  loading: boolean;
  error: string | null;
  visiblePockets: Set<string>;
  logs: string[];
}

export interface PluginConfig {
  target: HTMLDivElement;
  layout: {
    initial: {
      isExpanded: boolean;
      showControls: boolean;
      regionState: {
        left: string;
        top: string;
        right: string;
        bottom: string;
      };
    };
  };
  components: {
    remoteState: string;
  };
}
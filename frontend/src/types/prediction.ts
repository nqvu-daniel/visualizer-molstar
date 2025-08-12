/**
 * Types for protein allosteric site predictions
 */

export type PredictorModel = 'ensemble' | 'automl' | 'rank' | 'deepallo' | 'fpocket';

export type OutputFormat = 'json' | 'zip';

export interface PocketResult {
  prob: string;
  residues: string;
}

export interface PredictionResults {
  [key: string]: PocketResult;
}

export interface PredictionRequest {
  pdbId: string;
  chain?: string;
  model: PredictorModel;
  format?: OutputFormat;
}

export interface PredictionFormData {
  pdbId: string;
  chain: string;
  model: PredictorModel;
  file?: File;
}

export type PredictionResponse = PredictionResults | PredictionError;

export interface PredictionError {
  error: string;
  error_type?: string;
  original_error?: string;
  details?: Record<string, any>;
}

export interface ChainInfo {
  labelChains: Set<string>;
  authChains: Set<string>;
  residueRanges: Map<string, string[]>;
  totalResidues: number;
}

export interface StructureMetadata {
  pdbId: string;
  chains: ChainInfo;
  loadedAt: Date;
  source: 'rcsb' | 'upload';
  format?: 'pdb' | 'mmcif';
}
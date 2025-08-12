/**
 * Types for API communication
 */

import { PredictionResults, PredictionError, PredictorModel } from './prediction';

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  error_type?: string;
}

export interface ApiError extends Error {
  status?: number;
  response?: any;
  code?: string;
}

export interface PredictionApiRequest {
  pdb: string;
  chain?: string;
  model: PredictorModel;
  format?: 'json' | 'zip';
  pdbFile?: File;
}

export interface PredictionApiResponse extends ApiResponse<PredictionResults> {
  // Successful response contains prediction results
}

export interface HealthCheckResponse {
  status: 'healthy' | 'unhealthy';
  service: string;
  version: string;
  timestamp?: string;
}

export interface PredictorsListResponse {
  predictors: string[];
  default: string;
}

export interface ApiClientConfig {
  baseURL: string;
  timeout: number;
  retries: number;
  headers?: Record<string, string>;
}

export interface RequestConfig {
  timeout?: number;
  retries?: number;
  onProgress?: (progress: number) => void;
  signal?: AbortSignal;
}
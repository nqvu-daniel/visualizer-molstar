/**
 * Service for handling prediction API calls and business logic
 */

import axios, { AxiosError, AxiosInstance } from 'axios';
import { 
  PredictionResults, 
  PredictionFormData, 
  PredictionError,
  PredictionRequest,
  PredictionResponse 
} from '../types/prediction';

export interface PredictionServiceConfig {
  baseURL?: string;
  timeout?: number;
  retryAttempts?: number;
  retryDelay?: number;
}

export class PredictionService {
  private client: AxiosInstance;
  private config: Required<PredictionServiceConfig>;

  constructor(config: PredictionServiceConfig = {}) {
    this.config = {
      baseURL: config.baseURL || '',
      timeout: config.timeout || 300000, // 5 minutes
      retryAttempts: config.retryAttempts || 0,
      retryDelay: config.retryDelay || 1000
    };

    this.client = axios.create({
      baseURL: this.config.baseURL,
      timeout: this.config.timeout,
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    });

    this.setupInterceptors();
  }

  private setupInterceptors(): void {
    // Request interceptor for logging
    this.client.interceptors.request.use(
      (config) => {
        console.log('API Request:', config.method?.toUpperCase(), config.url);
        return config;
      },
      (error) => {
        console.error('Request error:', error);
        return Promise.reject(error);
      }
    );

    // Response interceptor for error handling
    this.client.interceptors.response.use(
      (response) => {
        console.log('API Response:', response.status, response.config.url);
        return response;
      },
      async (error) => {
        if (this.shouldRetry(error)) {
          return this.retryRequest(error.config);
        }
        return Promise.reject(error);
      }
    );
  }

  private shouldRetry(error: AxiosError): boolean {
    if (!error.config || !this.config.retryAttempts) {
      return false;
    }

    const retryCount = (error.config as any).__retryCount || 0;
    
    // Only retry on network errors or 5xx server errors
    const isRetryableError = !error.response || 
      (error.response.status >= 500 && error.response.status < 600);

    return isRetryableError && retryCount < this.config.retryAttempts;
  }

  private async retryRequest(config: any): Promise<any> {
    config.__retryCount = (config.__retryCount || 0) + 1;
    
    await new Promise(resolve => 
      setTimeout(resolve, this.config.retryDelay * config.__retryCount)
    );

    return this.client.request(config);
  }

  /**
   * Submit a prediction request to the API
   */
  async predict(formData: PredictionFormData): Promise<PredictionResults> {
    const requestData = new FormData();
    requestData.append('pdb', formData.pdbId);
    requestData.append('chain', formData.chain);
    requestData.append('model', formData.model);

    if (formData.file) {
      requestData.append('file', formData.file);
    }

    try {
      const response = await this.client.post<PredictionResponse>('/api', requestData);

      // Check for error in response data
      const responseData = response.data as any;
      if (responseData.error || responseData.original_error) {
        const errorMsg = responseData.error || responseData.original_error || 'Unknown error from API';
        throw new Error(errorMsg);
      }

      return response.data as PredictionResults;

    } catch (error) {
      throw this.handleError(error);
    }
  }

  /**
   * Validate prediction results
   */
  validateResults(results: PredictionResults): boolean {
    if (!results || typeof results !== 'object') {
      return false;
    }

    // Check if all pockets have required fields
    return Object.values(results).every(pocket => 
      pocket.prob !== undefined && 
      pocket.residues !== undefined &&
      typeof pocket.prob === 'string' &&
      typeof pocket.residues === 'string'
    );
  }

  /**
   * Parse and normalize prediction results
   */
  normalizeResults(results: PredictionResults): PredictionResults {
    const normalized: PredictionResults = {};

    Object.entries(results).forEach(([key, value]) => {
      // Ensure pocket key is properly formatted
      const pocketKey = key.startsWith('Pocket') ? key : `Pocket ${key}`;
      
      normalized[pocketKey] = {
        prob: value.prob,
        residues: value.residues,
        // Add any additional normalization here
      };
    });

    return normalized;
  }

  /**
   * Get prediction statistics from results
   */
  getStatistics(results: PredictionResults) {
    const pockets = Object.values(results);
    
    if (pockets.length === 0) {
      return null;
    }

    const probabilities = pockets
      .map(p => parseFloat(p.prob))
      .filter(p => !isNaN(p));

    return {
      totalPockets: pockets.length,
      averageProbability: probabilities.length > 0 
        ? probabilities.reduce((a, b) => a + b, 0) / probabilities.length 
        : 0,
      maxProbability: probabilities.length > 0 
        ? Math.max(...probabilities) 
        : 0,
      minProbability: probabilities.length > 0 
        ? Math.min(...probabilities) 
        : 0
    };
  }

  /**
   * Handle and format errors
   */
  private handleError(error: any): Error {
    if (axios.isAxiosError(error)) {
      const axiosError = error as AxiosError<PredictionError>;
      
      if (axiosError.response?.data?.error) {
        return new Error(axiosError.response.data.error);
      }
      
      if (axiosError.message) {
        return new Error(axiosError.message);
      }
    }

    if (error instanceof Error) {
      return error;
    }

    return new Error('An unexpected error occurred');
  }

  /**
   * Cancel all pending requests
   */
  cancelPendingRequests(): void {
    // Implementation would require AbortController setup
    console.log('Cancelling pending requests...');
  }
}

// Export singleton instance
export const predictionService = new PredictionService();
import axios from 'axios';

export interface PredictionRequest {
  pdbId: string;
  chain?: string;
  model: string;
}

export interface PocketResult {
  prob: string;
  residues: string;
}

export interface PredictionResults {
  [key: string]: PocketResult;
}

export class ApiService {
  private baseURL: string;

  constructor() {
    // Use the same origin for the API
    this.baseURL = window.location.origin;
  }

  async predict(request: PredictionRequest): Promise<PredictionResults> {
    const formData = new FormData();
    formData.append('pdb', request.pdbId);
    formData.append('chain', request.chain || '');
    formData.append('model', request.model);

    const response = await axios.post(`${this.baseURL}/api`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });

    // Check if response contains error
    if (response.data.error || response.data.original_error) {
      const errorMsg = response.data.error || response.data.original_error || 'Unknown error from API';
      throw new Error(errorMsg);
    }

    return response.data;
  }

  async predictWithFile(file: File, model: string, chain?: string): Promise<PredictionResults> {
    const formData = new FormData();
    formData.append('pdbFile', file);
    formData.append('model', model);
    if (chain) {
      formData.append('chain', chain);
    }

    const response = await axios.post(`${this.baseURL}/api`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });

    // Check if response contains error
    if (response.data.error || response.data.original_error) {
      const errorMsg = response.data.error || response.data.original_error || 'Unknown error from API';
      throw new Error(errorMsg);
    }

    return response.data;
  }

  async getAvailablePredictors(): Promise<{ predictors: string[]; default: string }> {
    const response = await axios.get(`${this.baseURL}/predictors`);
    return response.data;
  }

  async healthCheck(): Promise<{ status: string; service: string; version: string }> {
    const response = await axios.get(`${this.baseURL}/health`);
    return response.data;
  }
}

// Create singleton instance
export const apiService = new ApiService();
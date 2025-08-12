/**
 * Types for UI components and interactions
 */

import React from 'react';
import { PredictionFormData, PredictionResults, PocketResult } from './prediction';
import { LogEntry } from './logging';

export interface PredictionFormProps {
  onSubmit: (formData: PredictionFormData) => Promise<void>;
  loading?: boolean;
  error?: string | null;
  initialValues?: Partial<PredictionFormData>;
  className?: string;
}

export interface PocketResultsProps {
  results: PredictionResults;
  visiblePockets: Set<string>;
  onTogglePocket: (pocketId: string) => void;
  loading?: boolean;
  className?: string;
}

export interface PocketItemProps {
  pocketId: string;
  pocket: PocketResult;
  isVisible: boolean;
  onToggle: (pocketId: string) => void;
  className?: string;
}

export interface ErrorMessageProps {
  message: string;
  type?: 'error' | 'warning' | 'info';
  onDismiss?: () => void;
  className?: string;
}

export interface LoadingSpinnerProps {
  size?: 'small' | 'medium' | 'large';
  message?: string;
  className?: string;
}

export interface MolstarViewerContainerProps {
  onPluginReady: (plugin: any) => void;
  onError?: (error: Error) => void;
  className?: string;
}

export interface TerminalProps {
  logs: LogEntry[];
  onClear?: () => void;
  maxHeight?: number;
  autoScroll?: boolean;
  className?: string;
}

export interface FormFieldProps {
  label: string;
  error?: string;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  error?: string;
  className?: string;
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'outline';
  size?: 'small' | 'medium' | 'large';
  loading?: boolean;
  icon?: React.ReactNode;
}

export interface AppState {
  isLoading: boolean;
  error: string | null;
  results: PredictionResults | null;
  structureLoaded: boolean;
}
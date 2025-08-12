/**
 * Types for application logging
 */

export type LogLevel = 'info' | 'warn' | 'error' | 'success' | 'debug';

export interface LogEntry {
  id: string;
  message: string;
  level: LogLevel;
  timestamp: Date;
  module?: string;
  details?: Record<string, any>;
}

export interface LoggingConfig {
  maxEntries: number;
  enableTimestamps: boolean;
  enableModuleNames: boolean;
  logLevel: LogLevel;
}

export interface LoggingTerminalProps {
  logs: LogEntry[];
  onClear?: () => void;
  config?: Partial<LoggingConfig>;
  className?: string;
}

export interface UseLoggingOptions {
  maxEntries?: number;
  persistLogs?: boolean;
  storageKey?: string;
}

export interface LoggingHookReturn {
  logs: LogEntry[];
  addLog: (message: string, level?: LogLevel, module?: string, details?: Record<string, any>) => void;
  clearLogs: () => void;
  filterLogs: (level?: LogLevel, module?: string) => LogEntry[];
  exportLogs: () => string;
}
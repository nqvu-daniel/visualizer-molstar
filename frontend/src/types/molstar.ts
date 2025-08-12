/**
 * Types for Mol* plugin integration
 */

import { PluginUIContext } from 'molstar/lib/mol-plugin-ui/context';

export interface MolstarConfig {
  target: HTMLDivElement;
  layoutConfig: {
    isExpanded: boolean;
    showControls: boolean;
    regionState: any; // RegionState from Mol*
  };
}

export interface PluginSettings {
  canvas3d?: boolean;
  camera?: boolean;
  behavior?: boolean;
}

export interface MolstarViewerProps {
  onPluginReady?: (plugin: PluginUIContext) => void;
  onError?: (error: Error) => void;
  config?: Partial<MolstarConfig>;
}

export interface StructureLoadOptions {
  url?: string;
  data?: string;
  format?: 'pdb' | 'cif' | 'bcif';
  isBinary?: boolean;
}

export interface ResidueSelectionData {
  chainId: string;
  residueNumbers: number[];
  selectionString: string;
}

export interface PocketVisibilityState {
  pocketId: string;
  visible: boolean;
  color?: string;
  opacity?: number;
}

export interface MolstarPluginState {
  plugin: PluginUIContext | null;
  isInitialized: boolean;
  error: Error | null;
  settings: PluginSettings;
}

export interface SelectionResult {
  success: boolean;
  selectedCount: number;
  error?: string;
}
/**
 * Service for managing protein structure operations
 */

import { PluginUIContext } from 'molstar/lib/mol-plugin-ui/context';
import { Script } from 'molstar/lib/mol-script/script';
import { StructureSelection } from 'molstar/lib/mol-model/structure/query';
import { ChainInfo, StructureMetadata } from '../types/prediction';

export interface StructureServiceConfig {
  rcsBaseUrl?: string;
  pdbBaseUrl?: string;
  defaultPreset?: string;
}

export class StructureService {
  private config: Required<StructureServiceConfig>;
  private currentStructure: StructureMetadata | null = null;

  constructor(config: StructureServiceConfig = {}) {
    this.config = {
      rcsBaseUrl: config.rcsBaseUrl || 'https://files.rcsb.org/download',
      pdbBaseUrl: config.pdbBaseUrl || 'https://www.ebi.ac.uk/pdbe/entry-files/download',
      defaultPreset: config.defaultPreset || 'all-models'
    };
  }

  /**
   * Load a protein structure into the Mol* plugin
   */
  async loadStructure(
    plugin: PluginUIContext, 
    pdbId: string,
    options: {
      format?: 'pdb' | 'mmcif';
      preset?: string;
      onProgress?: (message: string) => void;
    } = {}
  ): Promise<StructureMetadata> {
    const { 
      format = 'pdb', 
      preset = this.config.defaultPreset,
      onProgress 
    } = options;

    try {
      onProgress?.('Clearing existing structures...');
      await plugin.clear();

      const url = this.getStructureUrl(pdbId, format);
      onProgress?.(`Downloading structure from ${url}...`);

      const data = await plugin.builders.data.download({
        url,
        isBinary: format === 'mmcif'
      });

      onProgress?.('Parsing structure data...');
      const trajectory = await plugin.builders.structure.parseTrajectory(data, format as any);

      onProgress?.(`Applying ${preset} preset...`);
      await plugin.builders.structure.hierarchy.applyPreset(trajectory, preset as any);

      // Extract chain information
      const chainInfo = this.extractChainInfo(plugin);
      
      this.currentStructure = {
        pdbId: pdbId.toUpperCase(),
        chains: chainInfo,
        loadedAt: new Date(),
        source: 'rcsb',
        format
      };

      onProgress?.(`Structure ${pdbId} loaded successfully`);
      return this.currentStructure;

    } catch (error) {
      throw new Error(`Failed to load structure ${pdbId}: ${error}`);
    }
  }

  /**
   * Get the URL for downloading a structure
   */
  private getStructureUrl(pdbId: string, format: 'pdb' | 'mmcif'): string {
    const id = pdbId.toLowerCase();
    const extension = format === 'mmcif' ? 'cif' : 'pdb';
    return `${this.config.rcsBaseUrl}/${id}.${extension}`;
  }

  /**
   * Extract chain information from loaded structure
   */
  extractChainInfo(plugin: PluginUIContext): ChainInfo {
    const structures = plugin.managers.structure.hierarchy.current.structures;
    
    const labelChains = new Set<string>();
    const authChains = new Set<string>();
    const residueRanges = new Map<string, string[]>();
    let totalResidues = 0;

    structures.forEach(struct => {
      const structData = struct.cell.obj?.data;
      if (!structData) return;

      structData.units.forEach(unit => {
        const labelChain = unit.model.atomicHierarchy.chains.label_asym_id.value(unit.elements[0]);
        const authChain = unit.model.atomicHierarchy.chains.auth_asym_id.value(unit.elements[0]);

        // Filter valid chain IDs
        if (this.isValidChainId(labelChain)) {
          labelChains.add(labelChain);
        }
        if (this.isValidChainId(authChain)) {
          authChains.add(authChain);
        }

        // Extract residue ranges
        if (this.isValidChainId(labelChain)) {
          try {
            const residueIt = unit.model.atomicHierarchy.residues;
            const firstIndex = unit.elements[0];
            const lastIndex = unit.elements[unit.elements.length - 1];

            const firstResidue = residueIt.label_seq_id.value(firstIndex);
            const lastResidue = residueIt.label_seq_id.value(lastIndex);

            if (firstResidue && lastResidue) {
              const range = `${firstResidue}-${lastResidue}`;
              if (!residueRanges.has(labelChain)) {
                residueRanges.set(labelChain, []);
              }
              residueRanges.get(labelChain)!.push(range);
              totalResidues += unit.elements.length;
            }
          } catch (err) {
            console.warn(`Failed to get residue range for chain ${labelChain}:`, err);
          }
        }
      });
    });

    return {
      labelChains,
      authChains,
      residueRanges,
      totalResidues
    };
  }

  /**
   * Check if a chain ID is valid
   */
  private isValidChainId(chainId: string | undefined): boolean {
    return !!chainId && 
           chainId.length <= 4 && 
           !chainId.includes('HEADER') &&
           chainId.trim().length > 0;
  }

  /**
   * Get information about available chains
   */
  getAvailableChains(): string[] {
    if (!this.currentStructure) {
      return [];
    }

    // Prefer label chains, fallback to auth chains
    const chains = this.currentStructure.chains.labelChains.size > 0
      ? Array.from(this.currentStructure.chains.labelChains)
      : Array.from(this.currentStructure.chains.authChains);

    return chains.sort();
  }

  /**
   * Check if a specific chain exists in the current structure
   */
  hasChain(chainId: string): boolean {
    if (!this.currentStructure) {
      return false;
    }

    return this.currentStructure.chains.labelChains.has(chainId) ||
           this.currentStructure.chains.authChains.has(chainId);
  }

  /**
   * Get residue range for a specific chain
   */
  getChainResidueRange(chainId: string): string[] {
    if (!this.currentStructure) {
      return [];
    }

    return this.currentStructure.chains.residueRanges.get(chainId) || [];
  }

  /**
   * Clear the current structure
   */
  async clearStructure(plugin: PluginUIContext): Promise<void> {
    await plugin.clear();
    this.currentStructure = null;
  }

  /**
   * Get current structure metadata
   */
  getCurrentStructure(): StructureMetadata | null {
    return this.currentStructure;
  }

  /**
   * Export structure information as JSON
   */
  exportStructureInfo(): object | null {
    if (!this.currentStructure) {
      return null;
    }

    return {
      pdbId: this.currentStructure.pdbId,
      loadedAt: this.currentStructure.loadedAt.toISOString(),
      source: this.currentStructure.source,
      format: this.currentStructure.format,
      chains: {
        label: Array.from(this.currentStructure.chains.labelChains),
        auth: Array.from(this.currentStructure.chains.authChains),
        totalResidues: this.currentStructure.chains.totalResidues,
        ranges: Object.fromEntries(this.currentStructure.chains.residueRanges)
      }
    };
  }
}

// Export singleton instance
export const structureService = new StructureService();
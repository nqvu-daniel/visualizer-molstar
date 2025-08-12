/**
 * Service for managing 3D visualization and pocket selection
 */

import { PluginUIContext } from 'molstar/lib/mol-plugin-ui/context';
import { Script } from 'molstar/lib/mol-script/script';
import { StructureSelection } from 'molstar/lib/mol-model/structure/query';
import { PocketResult } from '../types/prediction';
import { SelectionResult } from '../types/molstar';

export interface SelectionOptions {
  focusCamera?: boolean;
  clearPrevious?: boolean;
  highlightColor?: string;
  opacity?: number;
}

export interface PocketVisualization {
  pocketId: string;
  residues: string;
  visible: boolean;
  color?: string;
  opacity?: number;
}

export class VisualizationService {
  private visiblePockets: Map<string, PocketVisualization> = new Map();
  private plugin: PluginUIContext | null = null;

  /**
   * Initialize the service with a plugin instance
   */
  setPlugin(plugin: PluginUIContext): void {
    this.plugin = plugin;
  }

  /**
   * Parse VMD-style selection string
   */
  private parseVMDSelection(selectionString: string): Array<{chainId: string, resids: string[]}> {
    const selections = [];
    
    if (selectionString.includes(' or ')) {
      // Handle OR logic
      const orParts = selectionString.split(' or ');
      
      for (const part of orParts) {
        const cleanPart = part.replace(/[()]/g, '').trim();
        const parsed = this.parseSimpleSelection(cleanPart);
        if (parsed) {
          selections.push(parsed);
        }
      }
    } else {
      // Simple selection
      const parsed = this.parseSimpleSelection(selectionString);
      if (parsed) {
        selections.push(parsed);
      }
    }
    
    return selections;
  }

  /**
   * Parse a simple selection string (chain X and resid Y Z)
   */
  private parseSimpleSelection(selectionString: string): {chainId: string, resids: string[]} | null {
    const chainMatch = selectionString.match(/chain\s+([A-Za-z0-9]+)/);
    const residueMatch = selectionString.match(/resid\s+([\d\s]+)/);

    if (!chainMatch || !residueMatch) {
      return null;
    }

    const chainId = chainMatch[1];
    const resids = residueMatch[1].trim().split(/\s+/).filter(id => id.length > 0);

    return { chainId, resids };
  }

  /**
   * Create MolScript selection from parsed data
   */
  private createMolScriptSelection(
    chainId: string, 
    resids: string[], 
    structure: any
  ): any {
    const combinations = [
      { chainType: 'label_asym_id', residueType: 'label_seq_id' },
      { chainType: 'label_asym_id', residueType: 'auth_seq_id' },
      { chainType: 'auth_asym_id', residueType: 'label_seq_id' },
      { chainType: 'auth_asym_id', residueType: 'auth_seq_id' }
    ];

    for (const combo of combinations) {
      try {
        const selection = Script.getStructureSelection(Q => {
          const chainTest = combo.chainType === 'label_asym_id'
            ? Q.core.rel.eq([Q.struct.atomProperty.macromolecular.label_asym_id(), chainId])
            : Q.core.rel.eq([Q.struct.atomProperty.macromolecular.auth_asym_id(), chainId]);

          const residueTest = combo.residueType === 'label_seq_id'
            ? Q.core.set.has([
                Q.set(...resids.map(id => parseInt(id))),
                Q.struct.atomProperty.macromolecular.label_seq_id()
              ])
            : Q.core.set.has([
                Q.set(...resids.map(id => parseInt(id))),
                Q.struct.atomProperty.macromolecular.auth_seq_id()
              ]);

          return Q.struct.generator.atomGroups({
            'chain-test': chainTest,
            'residue-test': residueTest
          });
        }, structure);

        // Test if selection finds elements
        const loci = StructureSelection.toLociWithSourceUnits(selection);
        if (loci.elements && loci.elements.length > 0) {
          return selection;
        }
      } catch (error) {
        continue;
      }
    }

    // Return empty selection if nothing found
    return Script.getStructureSelection(Q => Q.struct.generator.empty(), structure);
  }

  /**
   * Select residues in the 3D viewer
   */
  selectResidues(
    selectionString: string, 
    options: SelectionOptions = {}
  ): SelectionResult {
    if (!this.plugin) {
      return { 
        success: false, 
        selectedCount: 0, 
        error: 'Plugin not initialized' 
      };
    }

    const { 
      focusCamera = true, 
      clearPrevious = false 
    } = options;

    try {
      // Get current structure
      const structures = this.plugin.managers.structure.hierarchy.current.structures;
      if (structures.length === 0) {
        return { 
          success: false, 
          selectedCount: 0, 
          error: 'No structures available' 
        };
      }

      const structure = structures[0]?.cell.obj?.data;
      if (!structure) {
        return { 
          success: false, 
          selectedCount: 0, 
          error: 'Structure data not available' 
        };
      }

      // Clear previous selections if requested
      if (clearPrevious) {
        this.plugin.managers.interactivity.lociSelects.deselectAll();
      }

      // Parse and create selections
      const parsedSelections = this.parseVMDSelection(selectionString);
      const molScriptSelections = [];

      for (const sel of parsedSelections) {
        const molScriptSel = this.createMolScriptSelection(
          sel.chainId, 
          sel.resids, 
          structure
        );
        molScriptSelections.push(molScriptSel);
      }

      // Filter valid selections
      const validSelections = molScriptSelections.filter(sel => {
        const loci = StructureSelection.toLociWithSourceUnits(sel);
        return loci.elements && loci.elements.length > 0;
      });

      if (validSelections.length === 0) {
        return { 
          success: false, 
          selectedCount: 0, 
          error: 'No valid residues found' 
        };
      }

      // Apply selections
      let totalSelected = 0;
      let firstLoci = null;

      for (const sel of validSelections) {
        const loci = StructureSelection.toLociWithSourceUnits(sel);
        this.plugin.managers.interactivity.lociSelects.select({ loci });
        totalSelected += loci.elements?.length || 0;
        
        if (!firstLoci && loci.elements && loci.elements.length > 0) {
          firstLoci = loci;
        }
      }

      // Focus camera if requested
      if (focusCamera && firstLoci) {
        try {
          this.plugin.managers.camera.focusLoci(firstLoci);
        } catch (error) {
          console.warn('Failed to focus camera:', error);
          this.plugin.managers.camera.reset();
        }
      }

      return { 
        success: true, 
        selectedCount: totalSelected 
      };

    } catch (error) {
      return { 
        success: false, 
        selectedCount: 0, 
        error: error instanceof Error ? error.message : 'Selection failed' 
      };
    }
  }

  /**
   * Toggle pocket visibility
   */
  togglePocket(
    pocketId: string, 
    residues: string,
    options: SelectionOptions = {}
  ): boolean {
    if (!this.plugin) {
      return false;
    }

    const isVisible = this.visiblePockets.has(pocketId);

    if (isVisible) {
      // Hide pocket
      this.hidePocket(pocketId);
    } else {
      // Show pocket
      this.showPocket(pocketId, residues, options);
    }

    return !isVisible;
  }

  /**
   * Show a specific pocket
   */
  showPocket(
    pocketId: string, 
    residues: string,
    options: SelectionOptions = {}
  ): SelectionResult {
    const result = this.selectResidues(residues, {
      ...options,
      clearPrevious: false
    });

    if (result.success) {
      this.visiblePockets.set(pocketId, {
        pocketId,
        residues,
        visible: true,
        color: options.highlightColor,
        opacity: options.opacity
      });
    }

    return result;
  }

  /**
   * Hide a specific pocket
   */
  hidePocket(pocketId: string): void {
    if (!this.plugin) return;

    this.visiblePockets.delete(pocketId);
    
    // Clear all selections and re-apply visible ones
    this.plugin.managers.interactivity.lociSelects.deselectAll();
    
    // Re-select remaining visible pockets
    Array.from(this.visiblePockets.values()).forEach(pocket => {
      this.selectResidues(pocket.residues, {
        clearPrevious: false,
        focusCamera: false
      });
    });
  }

  /**
   * Show multiple pockets
   */
  showMultiplePockets(
    pockets: Array<{id: string, residues: string}>,
    options: SelectionOptions = {}
  ): Map<string, SelectionResult> {
    const results = new Map<string, SelectionResult>();

    // Clear previous if requested
    if (options.clearPrevious) {
      this.clearAllSelections();
    }

    for (const pocket of pockets) {
      const result = this.showPocket(pocket.id, pocket.residues, {
        ...options,
        clearPrevious: false,
        focusCamera: false
      });
      results.set(pocket.id, result);
    }

    // Focus on first successful selection if requested
    if (options.focusCamera && this.plugin) {
      this.plugin.managers.camera.reset();
    }

    return results;
  }

  /**
   * Clear all selections
   */
  clearAllSelections(): void {
    if (!this.plugin) return;

    this.plugin.managers.interactivity.lociSelects.deselectAll();
    this.visiblePockets.clear();
  }

  /**
   * Get currently visible pockets
   */
  getVisiblePockets(): PocketVisualization[] {
    return Array.from(this.visiblePockets.values());
  }

  /**
   * Check if a pocket is visible
   */
  isPocketVisible(pocketId: string): boolean {
    return this.visiblePockets.has(pocketId);
  }

  /**
   * Get visualization statistics
   */
  getStatistics() {
    return {
      totalPockets: this.visiblePockets.size,
      visiblePockets: Array.from(this.visiblePockets.keys()),
      hasPlugin: this.plugin !== null
    };
  }

  /**
   * Save camera state
   */
  saveCameraState(): any {
    if (!this.plugin) return null;

    try {
      return this.plugin.state.getSnapshot({
        camera: true,
        canvas3d: true
      });
    } catch (error) {
      console.error('Failed to save camera state:', error);
      return null;
    }
  }

  /**
   * Restore camera state
   */
  restoreCameraState(state: any): void {
    if (!this.plugin || !state) return;

    try {
      this.plugin.state.setSnapshot(state);
    } catch (error) {
      console.error('Failed to restore camera state:', error);
    }
  }

  /**
   * Reset camera to default view
   */
  resetCamera(): void {
    if (!this.plugin) return;
    this.plugin.managers.camera.reset();
  }
}

// Export singleton instance
export const visualizationService = new VisualizationService();
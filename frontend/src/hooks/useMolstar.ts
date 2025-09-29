import { useEffect, useState, useRef, useCallback } from 'react';
import { createPluginUI } from 'molstar/lib/mol-plugin-ui';
import { renderReact18 } from 'molstar/lib/mol-plugin-ui/react18';
import { PluginUIContext } from 'molstar/lib/mol-plugin-ui/context';
import { DefaultPluginUISpec } from 'molstar/lib/mol-plugin-ui/spec';

interface UseMolstarProps {
  onLog: (message: string, type: 'info' | 'error' | 'success') => void;
}

export const useMolstar = ({ onLog }: UseMolstarProps) => {
  const [plugin, setPlugin] = useState<PluginUIContext | null>(null);
  const [isInitialized, setIsInitialized] = useState(false);
  const molstarRef = useRef<HTMLDivElement>(null);
  const initializingRef = useRef(false);
  const pluginRef = useRef<PluginUIContext | null>(null);

  useEffect(() => {
    let isMounted = true;

    const initializeMolstar = async () => {
      if (!molstarRef.current || initializingRef.current || pluginRef.current) return;

      initializingRef.current = true;

      try {
        onLog('Initializing Mol* viewer...', 'info');

        const molstarPlugin = await createPluginUI({
          target: molstarRef.current,
          render: renderReact18,
          spec: {
            ...DefaultPluginUISpec(),
            layout: {
              initial: {
                isExpanded: false,
                showControls: true,
                regionState: {
                  left: 'full',
                  top: 'hidden',
                  right: 'hidden',
                  bottom: 'hidden'
                }
              }
            },
            components: {
              remoteState: 'default'
            }
          }
        });

        if (!isMounted) {
          molstarPlugin.dispose();
          return;
        }

        pluginRef.current = molstarPlugin;
        setPlugin(molstarPlugin);
        setIsInitialized(true);
        onLog('Mol* viewer initialized successfully', 'success');

      } catch (err) {
        console.error('Failed to initialize Mol*:', err);
        onLog('Failed to initialize Mol* viewer', 'error');
      } finally {
        initializingRef.current = false;
      }
    };

    initializeMolstar();

    return () => {
      isMounted = false;
      initializingRef.current = false;

      if (pluginRef.current) {
        pluginRef.current.dispose();
        pluginRef.current = null;
      }
    };
  }, [onLog]);

  const loadStructure = useCallback(async (pdbId: string): Promise<boolean> => {
    if (!plugin) {
      onLog('Plugin not initialized', 'error');
      return false;
    }
    
    try {
      onLog(`Loading structure: ${pdbId}`, 'info');
      await plugin.clear();
      
      const structureUrl = `https://files.rcsb.org/download/${pdbId}.pdb`;
      onLog(`Downloading structure from: ${structureUrl}`, 'info');
      
      const data = await plugin.builders.data.download({
        url: structureUrl,
        isBinary: false
      }, { state: { isGhost: true } });

      const trajectory = await plugin.builders.structure.parseTrajectory(data, 'pdb');

      const trajectoryData = trajectory?.obj?.data as { frameCount?: number } | undefined;
      const frameCount = trajectoryData?.frameCount ?? 1;
      const preset = frameCount > 1 ? 'all-models' : 'default';

      onLog(`Applying Mol* preset '${preset}' for trajectory with ${frameCount} model${frameCount === 1 ? '' : 's'}`, 'info');

      await plugin.builders.structure.hierarchy.applyPreset(trajectory, preset);
      
      onLog(`Structure ${pdbId} loaded successfully`, 'success');
      return true;
    } catch (err) {
      console.error('Failed to load structure:', err);
      onLog(`Failed to load structure: ${pdbId}`, 'error');
      return false;
    }
  }, [plugin, onLog]);

  const saveSettings = useCallback(() => {
    if (plugin) {
      const snapshot = plugin.state.getSnapshot({ 
        canvas3d: true, 
        camera: true,
        behavior: true 
      });
      localStorage.setItem('molstar-settings', JSON.stringify(snapshot));
    }
  }, [plugin]);
  
  const loadSettings = useCallback(() => {
    const saved = localStorage.getItem('molstar-settings');
    if (saved && plugin) {
      try {
        const snapshot = JSON.parse(saved);
        plugin.state.setSnapshot(snapshot);
      } catch (err) {
        console.error('Failed to restore settings:', err);
      }
    }
  }, [plugin]);

  return {
    plugin,
    molstarRef,
    isInitialized,
    loadStructure,
    saveSettings,
    loadSettings
  };
};

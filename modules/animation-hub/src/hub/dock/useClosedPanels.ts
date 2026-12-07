import { useMemo } from 'react';
import { useDock } from './DockProvider';
import { SLOT_IDS } from './dockTypes';
import { useRegisteredPanels, type PanelDef } from '../panels/registry';

/** Registered panels that no dock slot currently shows — the "Add panel" choices. */
export function useClosedPanels(): PanelDef[] {
  const { dock } = useDock();
  const panels = useRegisteredPanels();
  return useMemo(() => {
    const open = new Set(SLOT_IDS.flatMap((id) => dock.slots[id].panels));
    return panels.filter((panel) => !open.has(panel.id));
  }, [dock.slots, panels]);
}

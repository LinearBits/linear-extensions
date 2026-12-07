import { useSyncExternalStore, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

/**
 * The extensibility seam. A panel is a self-contained tool that reads app
 * state from context and renders itself. Register one here and it becomes
 * available to every dock slot, the command palette, and the "add panel"
 * menu — no other wiring required.
 */
export interface PanelDef {
  id: string;
  title: string;
  icon: LucideIcon;
  render: () => ReactNode;
  /** Shown in the add-panel menu and command palette. */
  description?: string;
}

const registry = new Map<string, PanelDef>();
const order: string[] = [];
const listeners = new Set<() => void>();
let snapshot: PanelDef[] = [];

export function registerPanel(def: PanelDef): void {
  if (!registry.has(def.id)) order.push(def.id);
  registry.set(def.id, def);
  snapshot = order.flatMap((id) => registry.get(id) ?? []);
  listeners.forEach((notify) => notify());
}

export function getPanel(id: string): PanelDef | undefined {
  return registry.get(id);
}

function subscribe(notify: () => void): () => void {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

function allPanels(): PanelDef[] {
  return snapshot;
}

/** Every registered panel in registration order; re-renders when one registers after mount. */
export function useRegisteredPanels(): PanelDef[] {
  return useSyncExternalStore(subscribe, allPanels, allPanels);
}

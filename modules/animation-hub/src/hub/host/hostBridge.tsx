import { createContext, useContext, useMemo, type ReactNode } from 'react';

export interface HubLocationAdapter {
  subscribe(listener: () => void): () => void;
  getSearch(): string;
  replaceUrl(url: string): void;
}

export interface HubCrashContextInfo {
  readonly where: string;
  readonly tags?: Record<string, string>;
  readonly extra?: Record<string, string>;
}

export type HubCrashHandler = (error: Error, context: HubCrashContextInfo) => void;
export type HubStaleChunkHandler = (error: Error) => boolean;

export interface HubHostValue {
  readonly location: HubLocationAdapter;
  readonly onCrash?: HubCrashHandler | undefined;
  readonly onStaleChunkError: HubStaleChunkHandler;
}

const STALE_CHUNK_PATTERNS = [
  /ChunkLoadError/i,
  /Loading chunk [^ ]+ failed/i,
  /Failed to fetch dynamically imported module/i,
  /Importing a module script failed/i,
  /error loading dynamically imported module/i,
  /Unable to preload CSS for/i,
];

const RELOAD_GUARD_KEY = 'linearbits:animation-hub:stale-chunk-reload';

function subscribeWindowLocation(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('popstate', listener);
  window.addEventListener('hashchange', listener);
  return () => {
    window.removeEventListener('popstate', listener);
    window.removeEventListener('hashchange', listener);
  };
}

function readWindowSearch(): string {
  return typeof location === 'undefined' ? '' : location.search;
}

function replaceWindowUrl(url: string): void {
  if (typeof history === 'undefined' || typeof location === 'undefined') return;
  const href = `${location.pathname}${location.search}${location.hash}`;
  if (href === url) return;
  history.replaceState(history.state ?? null, '', url);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('popstate'));
  }
}

export const DEFAULT_HUB_LOCATION: HubLocationAdapter = {
  subscribe: subscribeWindowLocation,
  getSearch: readWindowSearch,
  replaceUrl: replaceWindowUrl,
};

export function defaultStaleChunkHandler(error: Error): boolean {
  const message = `${error.name}: ${error.message}`;
  if (!STALE_CHUNK_PATTERNS.some((pattern) => pattern.test(message))) return false;
  if (typeof window === 'undefined' || typeof sessionStorage === 'undefined') return false;
  try {
    const key = `${window.location.pathname}${window.location.search}`;
    if (sessionStorage.getItem(RELOAD_GUARD_KEY) === key) return false;
    sessionStorage.setItem(RELOAD_GUARD_KEY, key);
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}

const DEFAULT_HOST: HubHostValue = {
  location: DEFAULT_HUB_LOCATION,
  onStaleChunkError: defaultStaleChunkHandler,
};

export const HubHostContext = createContext<HubHostValue>(DEFAULT_HOST);

export interface HubHostProps {
  readonly location?: HubLocationAdapter | undefined;
  readonly onCrash?: HubCrashHandler | undefined;
  readonly onStaleChunkError?: HubStaleChunkHandler | undefined;
  readonly children: ReactNode;
}

export function HubHostProvider({
  location,
  onCrash,
  onStaleChunkError,
  children,
}: HubHostProps) {
  const value = useMemo<HubHostValue>(
    () => ({
      location: location ?? DEFAULT_HUB_LOCATION,
      onCrash,
      onStaleChunkError: onStaleChunkError ?? defaultStaleChunkHandler,
    }),
    [location, onCrash, onStaleChunkError],
  );
  return <HubHostContext.Provider value={value}>{children}</HubHostContext.Provider>;
}

export function useHubHost(): HubHostValue {
  return useContext(HubHostContext);
}

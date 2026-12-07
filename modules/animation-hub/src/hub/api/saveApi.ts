import type { AnimationMeta, ProblemMeta } from '@linear-anim/runtime';

const jsonHeaders = { 'Content-Type': 'application/json' };

function saveAuthHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return { ...jsonHeaders, ...extra };
}

export async function openAuthoringSession(base: string): Promise<void> {
  const res = await fetch(`${base}/api/authoring/health`, {
    credentials: 'include',
    headers: jsonHeaders,
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
}

export type ManifestResponse = {
  version?: number;
  count?: number;
  animations: AnimationMeta[];
  problems?: ProblemMeta[];
};

export async function addProblemAnimation(
  base: string,
  problemId: string,
  animationId: string,
  label: string,
) {
  const res = await fetch(
    `${base}/api/authoring/problems/${encodeURIComponent(problemId)}/animations`,
    {
      method: 'POST',
      credentials: 'include',
      headers: saveAuthHeaders(),
      body: JSON.stringify({ animationId, label }),
    },
  );
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    path?: string;
  };
  if (!res.ok || data.ok === false) {
    throw new Error(data.error ? `${res.status}: ${data.error}` : `HTTP ${res.status}`);
  }
  return data as { ok: boolean; path: string };
}

export async function fetchAnimations(base: string): Promise<ManifestResponse> {
  const res = await fetch(`${base}/api/authoring/animations`, {
    credentials: 'include',
    headers: saveAuthHeaders(),
  });
  if (!res.ok) throw new Error(`${res.status}`);
  return res.json();
}

export async function fetchAnimationSource(base: string, id: string, signal?: AbortSignal) {
  const res = await fetch(`${base}/api/authoring/animations/${encodeURIComponent(id)}`, {
    credentials: 'include',
    headers: saveAuthHeaders(),
    signal: signal ?? null,
  });
  if (!res.ok) throw new Error(`${res.status}`);
  return res.json() as Promise<{
    meta: unknown;
    path: string | null;
    source: string | null;
    revision: string;
  }>;
}

export async function saveAnimationSource(
  base: string,
  id: string,
  source: string,
  revision: string | null,
) {
  const res = await fetch(`${base}/api/authoring/animations/${encodeURIComponent(id)}`, {
    method: 'PUT',
    credentials: 'include',
    headers: saveAuthHeaders(revision ? { 'If-Match': revision } : {}),
    body: JSON.stringify({ source }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    path?: string;
    revision?: string;
    error?: string;
  };
  if (!res.ok) throw new Error(data.error ? `${res.status}: ${data.error}` : `${res.status}`);
  return data as { ok: boolean; path: string; revision: string };
}

export interface BuildResult {
  ok: boolean;
  target: 'manifest';
  output: string;
  durationMs?: number;
  code?: number;
}

/**
 * Rebuild the animation catalog (`manifest.json`) on the save-server — the
 * only build it runs since the animation CDN was retired. Resolves even on a
 * non-2xx so the caller can surface build output; a refused session has no
 * build output and rejects instead, like every other authoring call.
 */
export async function runBuild(base: string): Promise<BuildResult> {
  const res = await fetch(`${base}/api/authoring/build`, {
    method: 'POST',
    credentials: 'include',
    headers: saveAuthHeaders(),
    body: JSON.stringify({ target: 'manifest' }),
  });
  if (res.status === 401 || res.status === 403) throw new Error(`${res.status}`);
  const data = (await res.json().catch(() => ({}))) as Partial<BuildResult>;
  return {
    ok: data.ok ?? res.ok,
    target: 'manifest',
    output: data.output ?? (res.ok ? '' : `HTTP ${res.status}`),
    ...(data.durationMs !== undefined ? { durationMs: data.durationMs } : {}),
    ...(data.code !== undefined ? { code: data.code } : {}),
  };
}

/** Vite-bundled catalog used when the save-server is offline. */
export async function loadLocalManifest(): Promise<ManifestResponse> {
  const mod = await import('@linear-anim/animations/manifest.json');
  const data =
    (mod as unknown as { default?: ManifestResponse }).default ??
    (mod as unknown as ManifestResponse);
  return data;
}

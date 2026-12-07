import type { ServerStatus } from './types';

export function isAuthFailure(message: string): boolean {
  return /\b401\b|\b403\b|unauthorized|authoring/i.test(message);
}

/**
 * A save the server answered and refused — a 409 for a busy writer or a stale
 * revision, a 413 — leaves it online, so Save and Rebuild stay usable for the retry.
 */
export function saveFailureStatus(message: string): ServerStatus | null {
  const status = /^(?:Error: )?(\d{3})\b/.exec(message)?.[1];
  if (status === '401' || status === '403') return 'error';
  if (status?.startsWith('4')) return null;
  return isAuthFailure(message) ? 'error' : 'offline';
}

/**
 * A save refused because the file moved on since this buffer's revision (409),
 * or because the buffer has no revision to send (428) — not a busy writer.
 */
export function isStaleSave(message: string): boolean {
  return /^(?:Error: )?(?:409: source changed|428\b)/.test(message);
}

/** The id a new variant of `problemId` gets from its human label. */
export function variantId(problemId: string, label: string): string {
  const slug =
    label
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'variant';
  return `${problemId}-${slug}`;
}

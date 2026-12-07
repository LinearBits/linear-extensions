export type SourceBuffer = {
  source: string;
  saved: string;
  path: string | null;
  revision: string | null;
};

const MAX_CLEAN_SOURCES = 8;

export function getCachedSource(
  cache: Map<string, SourceBuffer>,
  id: string,
): SourceBuffer | undefined {
  const buffer = cache.get(id);
  if (buffer) {
    cache.delete(id);
    cache.set(id, buffer);
  }
  return buffer;
}

export function setCachedSource(
  cache: Map<string, SourceBuffer>,
  id: string,
  buffer: SourceBuffer,
): void {
  cache.delete(id);
  cache.set(id, buffer);
  const cleanIds = Array.from(cache, ([key, value]) =>
    value.source === value.saved ? key : null,
  ).filter((key): key is string => key !== null);
  for (const key of cleanIds.slice(0, -MAX_CLEAN_SOURCES)) cache.delete(key);
}

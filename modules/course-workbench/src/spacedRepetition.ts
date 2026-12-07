/** Card id → [Leitner box, UTC due day, review timestamp for new entries]. */
type ReviewEntry = readonly [number, number, number?];
export type ReviewLog = Readonly<Record<string, ReviewEntry>>;

export type Grade = 'again' | 'good' | 'easy';

/** Days until the next review for each box; "again" drops a card back to box 0. */
export const BOX_INTERVAL_DAYS = [0, 1, 3, 7, 14, 30] as const;

const NEW_CARDS_PER_SESSION = 20;

const LAST_BOX = BOX_INTERVAL_DAYS.length - 1;
const DAY_MS = 86_400_000;
const REVIEW_TIMES_SCHEMA = 'course-review-times-v1';
const TIMESTAMP_DIGITS = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_';

function snapshotKey(entries: readonly (readonly [string, ReviewEntry])[]): string {
  let hash = 0xcbf29ce484222325n;
  const snapshot = JSON.stringify(entries.map(([id, [box, due]]) => [id, box, due]));
  for (let i = 0; i < snapshot.length; i++) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(snapshot.charCodeAt(i))) * 0x100000001b3n);
  }
  return hash.toString(36);
}

function encodeTimestamp(value: number | undefined): string {
  if (value === undefined) return '';
  let encoded = '';
  do {
    encoded = TIMESTAMP_DIGITS[value % 64]! + encoded;
    value = Math.floor(value / 64);
  } while (value > 0);
  return encoded;
}

function decodeTimestamp(encoded: string): number | undefined {
  if (!encoded || encoded.length > 9) return undefined;
  let value = 0;
  for (const digit of encoded) {
    const index = TIMESTAMP_DIGITS.indexOf(digit);
    if (index < 0) return undefined;
    value = value * 64 + index;
  }
  return Number.isSafeInteger(value) ? value : undefined;
}

export const dayNumber = (now: number = Date.now()) => Math.floor(now / DAY_MS);

export function schedule(
  entry: ReviewEntry | undefined,
  grade: Grade,
  day: number,
  reviewedAt?: number,
): ReviewEntry {
  const box =
    grade === 'again' ? 0 : Math.min(LAST_BOX, (entry?.[0] ?? 0) + (grade === 'easy' ? 2 : 1));
  const due = day + BOX_INTERVAL_DAYS[box]!;
  return reviewedAt === undefined
    ? [box, due]
    : [box, due, Math.max(reviewedAt, (entry?.[2] ?? -1) + 1)];
}

/** Due cards, most overdue first, then up to `newLimit` unseen cards in deck order. */
export function buildQueue(
  ids: readonly string[],
  log: ReviewLog,
  day: number,
  newLimit: number = NEW_CARDS_PER_SESSION,
): string[] {
  const due = ids
    .filter((id) => (log[id]?.[1] ?? Infinity) <= day)
    .sort((a, b) => log[a]![1] - log[b]![1] || log[a]![0] - log[b]![0]);
  const fresh = ids.filter((id) => !log[id]).slice(0, newLimit);
  return [...due, ...fresh];
}

/** A stored log, keeping only well-formed entries. */
export function readLog(value: unknown): ReviewLog {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const log: Record<string, ReviewEntry> = {};
  for (const [id, entry] of Object.entries(value)) {
    if (!Array.isArray(entry) || (entry.length !== 2 && entry.length !== 3)) continue;
    const [box, due, reviewedAt] = entry as unknown[];
    if (
      Number.isInteger(box) &&
      Number.isInteger(due) &&
      Number(box) >= 0 &&
      Number(box) <= LAST_BOX &&
      (entry.length === 2 || (Number.isSafeInteger(reviewedAt) && Number(reviewedAt) >= 0))
    ) {
      log[id] =
        entry.length === 2
          ? [Number(box), Number(due)]
          : [Number(box), Number(due), Number(reviewedAt)];
    }
  }
  for (const metadata of Object.values(value)) {
    if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) continue;
    const { schema, snapshot, times } = metadata as {
      schema?: unknown;
      snapshot?: unknown;
      times?: unknown;
    };
    if (schema !== REVIEW_TIMES_SCHEMA || typeof times !== 'string') continue;
    const entries = Object.entries(log).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    const timestamps = times.split('.');
    if (timestamps.length !== entries.length || snapshot !== snapshotKey(entries)) continue;
    for (const [i, [id, entry]] of entries.entries()) {
      const reviewedAt = decodeTimestamp(timestamps[i]!);
      if (reviewedAt !== undefined) log[id] = [entry[0], entry[1], reviewedAt];
    }
  }
  return log;
}

export function serializeLog(log: ReviewLog): Readonly<Record<string, unknown>> {
  const stored: Record<string, unknown> = Object.fromEntries(
    Object.entries(log).map(([id, [box, due]]) => [id, [box, due]]),
  );
  const entries = Object.entries(log).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  if (entries.some(([, entry]) => entry[2] !== undefined)) {
    let key = '$reviewTimes';
    while (Object.hasOwn(stored, key)) key += '$';
    // Old readers keep the pairs. Compact times fit the cloud cap; the snapshot
    // prevents assigning them to a different card or schedule after a legacy edit.
    stored[key] = {
      schema: REVIEW_TIMES_SCHEMA,
      snapshot: snapshotKey(entries),
      times: entries.map(([, entry]) => encodeTimestamp(entry[2])).join('.'),
    };
  }
  return stored;
}

function lastReviewAt(entry: ReviewEntry): number {
  return entry[2] ?? (entry[1] - BOX_INTERVAL_DAYS[entry[0]]!) * DAY_MS;
}

/** Legacy entries encode their review day as due day minus the box interval. */
export function mergeLogs(local: ReviewLog, remote: ReviewLog): ReviewLog {
  const merged: Record<string, ReviewEntry> = { ...local };
  for (const [id, entry] of Object.entries(remote)) {
    const mine = merged[id];
    if (
      !mine ||
      lastReviewAt(entry) > lastReviewAt(mine) ||
      (lastReviewAt(entry) === lastReviewAt(mine) &&
        (entry[1] > mine[1] || (entry[1] === mine[1] && entry[0] > mine[0])))
    ) {
      merged[id] = entry;
    }
  }
  return merged;
}

/** True when both logs hold the same cards on the same schedules. */
export function sameLog(a: ReviewLog, b: ReviewLog): boolean {
  const ids = Object.keys(a);
  return (
    ids.length === Object.keys(b).length &&
    ids.every((id) => {
      const other = Object.hasOwn(b, id) ? b[id] : undefined;
      return (
        other !== undefined &&
        other[0] === a[id]![0] &&
        other[1] === a[id]![1] &&
        other[2] === a[id]![2]
      );
    })
  );
}

/** The log restricted to cards still in the deck. */
export function pruneLog(log: ReviewLog, ids: ReadonlySet<string>): ReviewLog {
  return Object.fromEntries(Object.entries(log).filter(([id]) => ids.has(id)));
}

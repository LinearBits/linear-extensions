import type { CourseStudyEncyclopediaEntry, CourseStudyGlossaryTerm } from '@linearbits/sdk';

export const normalizeName = (name: string) => name.trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * Encyclopedia entries by normalized name; the first entry to claim a name keeps it.
 * Aliases stay out: many are concept words ("sliding window" on Rate Limiting,
 * "consistent hashing" on Load Balancing) that a course glossary uses in another sense.
 */
export function indexEntries(
  entries: readonly CourseStudyEncyclopediaEntry[],
): ReadonlyMap<string, CourseStudyEncyclopediaEntry> {
  const index = new Map<string, CourseStudyEncyclopediaEntry>();
  for (const entry of entries) {
    const key = normalizeName(entry.name);
    if (key && !index.has(key)) index.set(key, entry);
  }
  return index;
}

/** The terms whose name, summary, lesson, topic or examples contain `query`, any case. */
export function filterTerms(
  terms: readonly CourseStudyGlossaryTerm[],
  query: string,
): readonly CourseStudyGlossaryTerm[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return terms;
  return terms.filter((term) =>
    [term.term, term.summary, term.lessonTitle, term.topicTitle, ...term.examples].some((text) =>
      text.toLowerCase().includes(needle),
    ),
  );
}

interface TopicGroup {
  readonly topicId: string;
  readonly topicTitle: string;
  readonly terms: readonly CourseStudyGlossaryTerm[];
}

/** Terms by topic, topics in the order they first appear. */
export function groupByTopic(terms: readonly CourseStudyGlossaryTerm[]): readonly TopicGroup[] {
  const groups = new Map<string, { topicTitle: string; terms: CourseStudyGlossaryTerm[] }>();
  for (const term of terms) {
    const group = groups.get(term.topicId);
    if (group) group.terms.push(term);
    else groups.set(term.topicId, { topicTitle: term.topicTitle, terms: [term] });
  }
  return [...groups].map(([topicId, group]) => ({ topicId, ...group }));
}

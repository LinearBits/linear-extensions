import { describe, expect, it } from 'vitest';
import type { CourseStudyEncyclopediaEntry, CourseStudyGlossaryTerm } from '@linearbits/sdk';
import { filterTerms, groupByTopic, indexEntries, normalizeName } from './glossaryTerms';

const term = (
  id: string,
  topicId: string,
  extra: Partial<CourseStudyGlossaryTerm> = {},
): CourseStudyGlossaryTerm => ({
  id,
  term: id.toUpperCase(),
  summary: `${id} summary`,
  examples: [],
  lessonId: `lesson-${id}`,
  lessonTitle: `Lesson ${id}`,
  topicId,
  topicTitle: `Topic ${topicId}`,
  ...extra,
});

const terms = [
  term('channel', 'concurrency', { examples: ['ch <- v'] }),
  term('builder', 'strings'),
  term('mutex', 'concurrency'),
];

describe('glossary terms', () => {
  it('finds terms by name, summary, lesson, topic or example, ignoring case and padding', () => {
    expect(filterTerms(terms, '  ')).toBe(terms);
    expect(filterTerms(terms, 'CH <-').map((entry) => entry.id)).toEqual(['channel']);
    expect(filterTerms(terms, 'topic concurrency').map((entry) => entry.id)).toEqual([
      'channel',
      'mutex',
    ]);
    expect(filterTerms(terms, 'lesson builder').map((entry) => entry.id)).toEqual(['builder']);
    expect(filterTerms(terms, 'heap')).toEqual([]);
  });

  it('groups terms by topic in first-seen order', () => {
    expect(
      groupByTopic(terms).map((group) => [group.topicTitle, group.terms.map((entry) => entry.id)]),
    ).toEqual([
      ['Topic concurrency', ['channel', 'mutex']],
      ['Topic strings', ['builder']],
    ]);
  });

  it('indexes encyclopedia entries by normalized name, first entry wins, aliases ignored', () => {
    const entry = (
      id: string,
      name: string,
      aliases: readonly string[] = [],
    ): CourseStudyEncyclopediaEntry => ({ id, name, aliases, path: `/learn/tech/${id}` });
    const index = indexEntries([
      entry('lb', '  Load   Balancing ', ['consistent hashing']),
      entry('lb-2', 'load balancing'),
      entry('blank', '   '),
    ]);
    expect(normalizeName(' Load\tBalancing ')).toBe('load balancing');
    expect(index.get('load balancing')?.id).toBe('lb');
    expect(index.has('consistent hashing')).toBe(false);
    expect(index.size).toBe(1);
  });
});

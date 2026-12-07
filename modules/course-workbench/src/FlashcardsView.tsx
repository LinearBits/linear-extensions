import { useCallback, useId, useState } from 'react';
import { Layers } from 'lucide-react';
import {
  usePlatformHost,
  type CourseStudyEncyclopediaCard,
  type CourseStudyFlashcard,
  type CourseStudyKitInfo,
} from '@linearbits/sdk';
import { Badge, Button, Card, cn, EmptyState, Select, useModuleScreen } from '@linearbits/sdk/ui';
import { PrefSwitch } from './controls';
import { countOf } from './format';
import { ITEM_GAP, PANEL_PAD, Toolbar, useHeadingLevel, usePref } from './layout';
import { ReviewSession, type StudyCard } from './ReviewSession';
import { NotReady } from './studyUi';
import { useLoad } from './useLoad';

type DeckChoice = 'course' | 'encyclopedia';

const SESSION_STATS_KEY = 'pref.session-stats';

const fromCourse = (cards: readonly CourseStudyFlashcard[]): readonly StudyCard[] =>
  cards.map((card) => ({
    id: card.id,
    front: card.front,
    back: card.back,
    hint: card.hint,
    tags: [card.topicTitle, card.category],
  }));

const fromEncyclopedia = (cards: readonly CourseStudyEncyclopediaCard[]): readonly StudyCard[] =>
  cards.map((card) => ({
    id: card.id,
    front: card.front,
    back: card.back,
    tags: [card.entryName, card.cardType],
    link: { path: card.path, label: `${card.entryName} in the Tech Encyclopedia` },
  }));

export function FlashcardsView({ kit }: { readonly kit: CourseStudyKitInfo }) {
  const { courseStudy } = usePlatformHost();
  const onModulePage = useModuleScreen() !== null;
  const headingLevel = useHeadingLevel(3);
  const [deck, setDeck] = useState<DeckChoice>('course');
  const [showStats, setShowStats] = usePref(SESSION_STATS_KEY, true);
  const deckId = useId();
  const loadCourse = useCallback(
    () => courseStudy.load(kit.id, 'flashcards').then(fromCourse),
    [courseStudy, kit.id],
  );
  const loadEncyclopedia = useCallback(
    () => courseStudy.loadEncyclopediaDeck().then(fromEncyclopedia),
    [courseStudy],
  );
  const [cards, retry] = useLoad(deck === 'course' ? loadCourse : loadEncyclopedia);

  return (
    <Card
      className={PANEL_PAD}
      title="Flashcards"
      headingLevel={headingLevel}
      subtitle="Spaced repetition: a card you know comes back after a longer gap each time, up to a month; a card you miss comes back this session."
      actions={
        cards.status === 'ready' ? (
          <Badge className="tabular-nums">{countOf(cards.data.length, 'card')}</Badge>
        ) : null
      }
    >
      <div className={cn('flex flex-col', ITEM_GAP)}>
        <Toolbar
          label="Flashcard options"
          start={
            <div className="w-full @md:w-72">
              <Select
                id={deckId}
                label="Deck"
                value={deck}
                options={[
                  { value: 'course', label: `${kit.title} flashcards` },
                  { value: 'encyclopedia', label: 'Tech Encyclopedia flashcards' },
                ]}
                onChange={(event) =>
                  setDeck(event.target.value === 'encyclopedia' ? 'encyclopedia' : 'course')
                }
              />
            </div>
          }
          end={<PrefSwitch label="Session stats" checked={showStats} onChange={setShowStats} />}
        />
        {cards.status !== 'ready' ? (
          <NotReady loaded={cards} what="flashcards" onRetry={retry} />
        ) : cards.data.length === 0 ? (
          <EmptyState
            icon={<Layers />}
            title="This deck has no cards"
            hint={
              deck === 'course'
                ? 'This course pack exports no flashcards yet. Try the Tech Encyclopedia deck.'
                : 'The Tech Encyclopedia has no flashcards yet. Try the course deck.'
            }
            action={
              <Button
                size="sm"
                onClick={() => {
                  setDeck(deck === 'course' ? 'encyclopedia' : 'course');
                  document.getElementById(deckId)?.focus();
                }}
              >
                {deck === 'course' ? 'Open the Tech Encyclopedia deck' : 'Open the course deck'}
              </Button>
            }
          />
        ) : (
          <ReviewSession
            key={deck}
            storageKey={deck === 'course' ? `srs.kit.${kit.id}` : 'srs.encyclopedia'}
            cards={cards.data}
            showStats={showStats}
            keys={onModulePage}
          />
        )}
      </div>
    </Card>
  );
}

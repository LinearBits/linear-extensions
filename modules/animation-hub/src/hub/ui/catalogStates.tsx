import { RotateCcw, SearchX, TriangleAlert } from 'lucide-react';
import { Button, EmptyState } from './primitives';

/** Neither the save-server nor the bundled manifest answered; the same card wherever the catalog shows. */
export function CatalogLoadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <EmptyState
      icon={TriangleAlert}
      title="Could not load the catalog"
      hint="The save-server did not answer and no bundled manifest was found."
    >
      <Button size="sm" variant="outline" icon={RotateCcw} onClick={onRetry}>
        Try again
      </Button>
    </EmptyState>
  );
}

/** The search or filters hide every animation; Clear resets both. */
export function NoMatches({
  query,
  hint,
  onClear,
}: {
  query: string;
  hint: string;
  onClear: () => void;
}) {
  const q = query.trim();
  return (
    <EmptyState
      icon={SearchX}
      title={q ? `No animations match “${q}”` : 'No animations match'}
      hint={hint}
    >
      <Button size="sm" variant="outline" onClick={onClear} className="mt-1">
        Clear filters
      </Button>
    </EmptyState>
  );
}

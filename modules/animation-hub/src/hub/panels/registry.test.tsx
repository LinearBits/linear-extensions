/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { Film } from 'lucide-react';
import { getPanel, registerPanel, useRegisteredPanels } from './registry';

afterEach(cleanup);

function PanelList({ prefix }: { prefix: string }) {
  const panels = useRegisteredPanels();
  const ids = panels.map((panel) => panel.id).filter((id) => id.startsWith(prefix));
  return <p>{ids.join(',')}</p>;
}

describe('panel registry', () => {
  it('shows a panel registered after mount without waiting for a dock change', () => {
    registerPanel({ id: 'mount:first', title: 'First', icon: Film, render: () => null });
    render(<PanelList prefix="mount:" />);
    expect(screen.getByText('mount:first')).toBeTruthy();

    act(() => {
      registerPanel({ id: 'mount:late', title: 'Late', icon: Film, render: () => null });
    });
    expect(screen.getByText('mount:first,mount:late')).toBeTruthy();
  });

  it('replaces a re-registered panel in place, keeping its order', () => {
    registerPanel({ id: 'order:first', title: 'First', icon: Film, render: () => null });
    registerPanel({ id: 'order:second', title: 'Second', icon: Film, render: () => null });
    registerPanel({ id: 'order:first', title: 'Renamed', icon: Film, render: () => null });
    render(<PanelList prefix="order:" />);
    expect(screen.getByText('order:first,order:second')).toBeTruthy();
    expect(getPanel('order:first')?.title).toBe('Renamed');
  });
});

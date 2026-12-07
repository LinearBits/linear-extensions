/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ActivityEntry } from '../model/types';

const hub = vi.hoisted(() => ({ activity: [] as ActivityEntry[] }));

vi.mock('../model/HubProvider', () => ({ useHub: () => ({ activity: hub.activity }) }));

import { ConsolePanel } from './ConsolePanel';

const entry = (id: number, level: ActivityEntry['level'], msg: string): ActivityEntry => ({
  id,
  time: 0,
  level,
  msg,
});

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('ConsolePanel', () => {
  it('narrows the log to warnings and failures and remembers the choice', () => {
    hub.activity = [
      entry(1, 'info', 'Loaded 2 animations'),
      entry(2, 'warn', 'Save-server offline'),
      entry(3, 'bad', 'Save failed'),
    ];
    const first = render(<ConsolePanel />);
    expect(screen.getByText('3 events')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Issues 2' }));
    expect(screen.queryByText('Loaded 2 animations')).toBeNull();
    expect(screen.getByText('Save failed')).toBeTruthy();
    first.unmount();

    render(<ConsolePanel />);
    expect(screen.getByRole('button', { name: 'Issues 2' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('offers the full log back when nothing went wrong', () => {
    hub.activity = [entry(1, 'good', 'Saved a.ts')];
    const { container } = render(<ConsolePanel />);
    expect(screen.getByText('1 event')).toBeTruthy();
    const time = container.querySelector('time');
    expect(time?.getAttribute('datetime')).toBe(new Date(0).toISOString());
    expect(time?.textContent).toBe(
      new Intl.DateTimeFormat(undefined, { timeStyle: 'medium' }).format(0),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Issues 0' }));
    expect(screen.getByText('No warnings or failures')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show all events' }));
    expect(screen.getByText('Saved a.ts')).toBeTruthy();
  });
});

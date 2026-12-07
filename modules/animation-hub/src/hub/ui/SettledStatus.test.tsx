/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { SettledStatus } from './SettledStatus';

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('SettledStatus', () => {
  it('stays silent for the first value and speaks only the value typing settled on', () => {
    const { rerender } = render(<SettledStatus text="130 of 130" />);
    const status = screen.getByRole('status');
    act(() => vi.advanceTimersByTime(2000));
    expect(status.textContent).toBe('');

    rerender(<SettledStatus text="40 of 130" />);
    act(() => vi.advanceTimersByTime(300));
    rerender(<SettledStatus text="12 of 130" />);
    act(() => vi.advanceTimersByTime(300));
    expect(status.textContent).toBe('');

    act(() => vi.advanceTimersByTime(600));
    expect(status.textContent).toBe('12 of 130');
  });

  it('announces a return to the first value once something changed', () => {
    const { rerender } = render(<SettledStatus text="130 of 130" />);
    rerender(<SettledStatus text="12 of 130" />);
    act(() => vi.advanceTimersByTime(600));
    rerender(<SettledStatus text="130 of 130" />);
    act(() => vi.advanceTimersByTime(600));
    expect(screen.getByRole('status').textContent).toBe('130 of 130');
  });
});

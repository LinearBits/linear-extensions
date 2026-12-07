/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

const crash = vi.hoisted(() => vi.fn());

import { PanelBoundary } from './PanelBoundary';

let broken = true;
function Flaky({ step = 0 }: { step?: number }) {
  if (broken) throw new Error('boom');
  return <button type="button">panel body {step}</button>;
}

beforeEach(() => {
  broken = true;
  crash.mockClear();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('PanelBoundary', () => {
  it('contains a crash with a plain-language notice, reports it, and retries', () => {
    render(
      <div>
        <p>sibling panel</p>
        <PanelBoundary what="the gallery panel" onCrash={crash}>
          <Flaky />
        </PanelBoundary>
      </div>,
    );
    expect(screen.getByText('sibling panel')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('Could not show the gallery panel.');
    expect(crash).toHaveBeenCalledWith(
      expect.any(Error),
      expect.objectContaining({ where: 'animation-hub', tags: { panel: 'the gallery panel' } }),
    );

    broken = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('panel body 0')).toBeTruthy();
  });

  it('catches focus that a crash took with it', () => {
    broken = false;
    const { rerender } = render(
      <PanelBoundary what="the editor panel">
        <Flaky />
      </PanelBoundary>,
    );
    screen.getByRole('button', { name: 'panel body 0' }).focus();

    broken = true;
    rerender(
      <PanelBoundary what="the editor panel">
        <Flaky step={1} />
      </PanelBoundary>,
    );
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Try again' }));
  });

  it('leaves focus where it was when the crash did not take it', () => {
    broken = false;
    const { rerender } = render(
      <PanelBoundary what="the preview panel">
        <Flaky />
      </PanelBoundary>,
    );
    expect(document.activeElement).toBe(document.body);

    broken = true;
    rerender(
      <PanelBoundary what="the preview panel">
        <Flaky step={1} />
      </PanelBoundary>,
    );
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(document.activeElement).toBe(document.body);
  });

  it('puts focus back in the region after Try again', () => {
    broken = false;
    const { rerender } = render(
      <PanelBoundary what="the console panel">
        <Flaky />
      </PanelBoundary>,
    );
    screen.getByRole('button', { name: 'panel body 0' }).focus();
    broken = true;
    rerender(
      <PanelBoundary what="the console panel">
        <Flaky step={1} />
      </PanelBoundary>,
    );
    const retry = screen.getByRole('button', { name: 'Try again' });
    expect(document.activeElement).toBe(retry);

    broken = false;
    fireEvent.click(retry);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'panel body 1' }));
  });

  it("moves focus into a drawn fallback's first button when the crash took it", () => {
    broken = false;
    const drawn = (retry: () => void) => (
      <div role="alert">
        <button type="button">Show state</button>
        <button type="button" onClick={retry}>
          Try again
        </button>
      </div>
    );
    const { rerender } = render(
      <PanelBoundary what="the inspector" fallback={drawn}>
        <Flaky />
      </PanelBoundary>,
    );
    screen.getByRole('button', { name: 'panel body 0' }).focus();

    broken = true;
    rerender(
      <PanelBoundary what="the inspector" fallback={drawn}>
        <Flaky step={1} />
      </PanelBoundary>,
    );
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Show state' }));
  });

  it('clears itself when a reset key changes', () => {
    const { rerender } = render(
      <PanelBoundary what="the details panel" resetKeys={['a']}>
        <Flaky />
      </PanelBoundary>,
    );
    expect(screen.getByRole('alert')).toBeTruthy();

    broken = false;
    rerender(
      <PanelBoundary what="the details panel" resetKeys={['b']}>
        <Flaky />
      </PanelBoundary>,
    );
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('panel body 0')).toBeTruthy();
  });

  it('draws a custom fallback, which may be nothing at all', () => {
    const { container } = render(
      <PanelBoundary what="a card preview" fallback={() => null}>
        <Flaky />
      </PanelBoundary>,
    );
    expect(container.innerHTML).toBe('');
  });
});

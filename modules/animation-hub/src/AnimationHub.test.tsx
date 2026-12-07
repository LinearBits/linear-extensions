/** @vitest-environment happy-dom */
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

const renders = vi.hoisted(() => ({ shell: 0 }));

vi.mock('./hub/panels', () => ({}));
vi.mock('./hub/chrome/HubShell', () => ({
  HubShell: () => {
    renders.shell += 1;
    return <p>hub shell</p>;
  },
}));
vi.mock('./hub/model/useTheme', () => ({
  ThemeProvider: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('./hub/dock/DockProvider', () => ({
  DockProvider: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('./hub/model/HubProvider', () => ({
  HubProvider: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('./hub/preview/PreviewProvider', () => ({
  PreviewProvider: ({ children }: { children: ReactNode }) => children,
}));

import { AnimationHub } from './AnimationHub';

function Route({ search }: { search: string }) {
  return (
    <>
      <output>{search}</output>
      <AnimationHub />
    </>
  );
}

afterEach(() => {
  cleanup();
  renders.shell = 0;
});

describe('AnimationHub', () => {
  it('is not redrawn when its route re-renders for an address change', () => {
    const { rerender } = render(<Route search="" />);
    expect(screen.getByRole('heading', { level: 1, name: 'Animation Hub' })).toBeTruthy();
    expect(renders.shell).toBe(1);

    rerender(<Route search="?q=h" />);
    rerender(<Route search="?q=he" />);
    expect(screen.getByRole('status').textContent).toBe('?q=he');
    expect(renders.shell).toBe(1);
  });
});

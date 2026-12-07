/** @vitest-environment happy-dom */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { HubSection } from './Section';

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('HubSection', () => {
  it('names the active filter on the heading only while the section is folded', () => {
    render(
      <HubSection title="Collections" prefKey="test.collections" marker="Curated">
        <p>Tier rows</p>
      </HubSection>,
    );
    const toggle = screen.getByRole('button', { name: /Collections/ });
    expect(screen.getByRole('heading', { name: /Collections/ }).contains(toggle)).toBe(true);
    expect(toggle.textContent).not.toContain('Curated');

    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.textContent).toContain('Curated');
    expect(screen.getByText('Tier rows').closest('[hidden]')).not.toBeNull();
  });
});

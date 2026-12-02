// @vitest-environment happy-dom

import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect, it, vi } from 'vitest';

it('keeps keyboard focus inside the open drawer and contains Escape', () => {
  const document = window.document.implementation.createHTMLDocument();
  const onPageKeydown = vi.fn();
  document.addEventListener('keydown', onPageKeydown);
  const page = {
    location: new URL('https://leetcode.com/problems/two-sum/description/'),
    addEventListener: vi.fn(),
  };
  const realm = { document, window: page, URLSearchParams, MutationObserver };
  for (const script of ['roomCatalog.js', 'content.js']) {
    runInNewContext(readFileSync(new URL(script, import.meta.url), 'utf8'), realm);
  }
  document.dispatchEvent(new Event('DOMContentLoaded'));

  const shadow = document.getElementById('linearbits-extension-host')?.shadowRoot;
  if (!shadow) throw new Error('Expected the extension drawer');
  const trigger = shadow.querySelector<HTMLButtonElement>('#lb-open-btn')!;
  const drawer = shadow.querySelector<HTMLDivElement>('#lb-drawer')!;
  expect(drawer.hasAttribute('inert')).toBe(true);
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  trigger.click();
  const close = shadow.querySelector<HTMLButtonElement>('#lb-close-btn')!;
  const room = shadow.querySelector<HTMLAnchorElement>('.lb-cta-btn')!;
  expect(shadow.activeElement).toBe(close);
  expect(drawer.hasAttribute('inert')).toBe(false);
  expect(trigger.getAttribute('aria-expanded')).toBe('true');

  const backward = new KeyboardEvent('keydown', {
    key: 'Tab',
    shiftKey: true,
    bubbles: true,
    composed: true,
    cancelable: true,
  });
  close.dispatchEvent(backward);
  expect(backward.defaultPrevented).toBe(true);
  expect(shadow.activeElement).toBe(room);

  const forward = new KeyboardEvent('keydown', {
    key: 'Tab',
    bubbles: true,
    composed: true,
    cancelable: true,
  });
  room.dispatchEvent(forward);
  expect(forward.defaultPrevented).toBe(true);
  expect(shadow.activeElement).toBe(close);

  const escape = new KeyboardEvent('keydown', {
    key: 'Escape',
    bubbles: true,
    composed: true,
    cancelable: true,
  });
  close.dispatchEvent(escape);
  expect(escape.defaultPrevented).toBe(true);
  expect(shadow.activeElement).toBe(trigger);
  expect(drawer.hasAttribute('inert')).toBe(true);
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  expect(onPageKeydown).not.toHaveBeenCalled();
});

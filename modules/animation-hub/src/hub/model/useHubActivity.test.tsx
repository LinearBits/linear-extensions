/** @vitest-environment happy-dom */
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';
import { useHubActivity } from './useHubActivity';

describe('useHubActivity', () => {
  it('bounds retained build output across repeated log entries', () => {
    let latest: ReturnType<typeof useHubActivity> | null = null;
    function Probe() {
      latest = useHubActivity();
      return null;
    }

    const host = document.createElement('div');
    const root = createRoot(host);
    act(() => root.render(createElement(Probe)));
    act(() => {
      for (let i = 0; i < 55; i++)
        latest!.pushLog(`build ${i}`, 'bad', 'x'.repeat(20_000) + `end ${i}`);
    });

    expect(latest!.activity).toHaveLength(50);
    expect(latest!.activity[0]?.msg).toBe('build 5');
    expect(latest!.activity[49]?.detail).toMatch(/end 54$/);
    expect(latest!.activity.every((entry) => (entry.detail?.length ?? 0) <= 8_192)).toBe(true);

    act(() => root.unmount());
  });
});

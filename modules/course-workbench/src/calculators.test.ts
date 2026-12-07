import { describe, expect, it } from 'vitest';
import { evaluateCalculator } from './calculators';
import { formatNumber } from './format';

const metric = (preset: string, values: Record<string, number | string>, label: string) =>
  evaluateCalculator(preset, values).metrics.find((entry) => entry.label === label)?.value;

describe('toolkit calculator presets', () => {
  it('grades complexity classes against an operations budget', () => {
    const { metrics } = evaluateCalculator('complexity-budget', { logN: 5, opsPerSec: 1e8 });
    expect(metrics.find((entry) => entry.label === 'O(N log N)')?.value).toBe('Fits (<1s)');
    expect(metrics.find((entry) => entry.label === 'O(N^2)')?.value).toBe('Too slow');
  });

  it('follows Go append growth and serial availability', () => {
    expect(metric('go-slice-growth', { appends: 20, initialCap: 0 }, 'Final slice header')).toBe(
      'len=20, cap=32',
    );
    expect(metric('sla-availability', { syncHops: 4, serviceNines: '99.9' }, 'Composite SLA')).toBe(
      '99.6006%',
    );
  });

  it('computes the remaining presets from their inputs', () => {
    expect(
      metric(
        'ds-operations',
        { elements: 1024, loadFactor: 75, heapNode: 3 },
        'Hash buckets (pow2)',
      ),
    ).toBe(formatNumber(2048));
    expect(
      metric(
        'system-capacity',
        { dauMillions: 10, readsPerDay: 25, writesPerDay: 4, payloadKb: 4 },
        'Avg write QPS',
      ),
    ).toBe('463 writes/s');
    expect(
      metric(
        'java-memory-layout',
        { count: 10_000, container: 'linked-list' },
        'Overhead vs int[]',
      ),
    ).toBe('10.0x memory');
    expect(
      metric(
        'math-calculus-plotter',
        { fn: 'x2', x0: 1, h: 0.5, riemannN: 8 },
        "Exact derivative f'(x₀)",
      ),
    ).toBe('2.0000');
    expect(
      metric(
        'python-container-cost',
        { items: 5000, frontPops: 1000, lookups: 2000 },
        'Algorithmic speedup',
      ),
    ).toBe('2,500x faster');
  });

  it('agrees counted nouns with their counts', () => {
    const slice = evaluateCalculator('go-slice-growth', { appends: 1, initialCap: 0 }).metrics;
    expect(slice.find((entry) => entry.label === 'Backing reallocations')?.value).toBe('1 alloc');
    const grown = evaluateCalculator('go-slice-growth', { appends: 2, initialCap: 0 }).metrics;
    expect(grown.find((entry) => entry.label === 'Backing reallocations')?.sub).toBe(
      '1 element copied',
    );
    const sla = evaluateCalculator('sla-availability', { syncHops: 1, serviceNines: '99.9' });
    expect(sla.metrics.find((entry) => entry.label === 'Composite SLA')?.sub).toBe(
      '1 serial critical dependency',
    );
    const layout = evaluateCalculator('java-memory-layout', { count: 1, container: 'int-array' });
    expect(layout.metrics.find((entry) => entry.label === 'Total heap footprint')?.sub).toMatch(
      / bytes for 1 int$/,
    );
    const python = evaluateCalculator('python-container-cost', {
      items: 2,
      frontPops: 1,
      lookups: 0,
    }).metrics;
    expect(python.find((entry) => entry.label === 'list.pop(0) + `x in list`')?.value).toBe('1 op');
    expect(python.find((entry) => entry.label === 'deque.popleft() + `x in set`')?.value).toBe(
      '1 op',
    );
  });

  it('groups the digits of large figures in the viewer’s locale', () => {
    const capacity = evaluateCalculator('system-capacity', {
      dauMillions: 1000,
      readsPerDay: 20,
      writesPerDay: 10,
      payloadKb: 100,
    }).metrics;
    expect(capacity.find((entry) => entry.label === '20% hot cache RAM')?.value).toBe(
      `${formatNumber(190_735)} GB`,
    );
    const ds = evaluateCalculator('ds-operations', { elements: 5000, loadFactor: 75, heapNode: 3 });
    expect(ds.metrics.find((entry) => entry.label === 'Balanced BST levels')?.sub).toBe(
      `Worst skewed list: ${formatNumber(5000)}`,
    );
    const growth = evaluateCalculator('go-slice-growth', { appends: 1025, initialCap: 0 });
    expect(growth.metrics.find((entry) => entry.label === 'Final slice header')?.sub).toBe(
      `Slack slots: ${formatNumber(255)}`,
    );
  });

  it('returns no figures for a preset it does not know', () => {
    expect(evaluateCalculator('quantum-annealer', {})).toEqual({ metrics: [], bars: [] });
  });
});

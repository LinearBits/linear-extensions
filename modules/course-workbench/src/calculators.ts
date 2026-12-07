import { countOf, formatFixed, formatNumber } from './format';

interface CalculatorMetric {
  readonly label: string;
  readonly value: string;
  readonly sub: string;
}

interface CalculatorBar {
  readonly label: string;
  readonly ratio: number;
  readonly ok: boolean;
}

interface CalculatorResult {
  readonly metrics: readonly CalculatorMetric[];
  readonly bars: readonly CalculatorBar[];
}

type CalculatorValues = Readonly<Record<string, number | string>>;

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/**
 * Live figures for a toolkit calculator preset; the inputs come from the
 * calculator's schema. The formulas match the course packs' own study-suite
 * workbench, so a pack reads the same in LinearBits and in its local pages.
 */
export function evaluateCalculator(preset: string, values: CalculatorValues): CalculatorResult {
  const num = (key: string, fallback: number) => {
    const value = Number(values[key] ?? fallback);
    return Number.isFinite(value) ? value : fallback;
  };
  const str = (key: string, fallback: string) => String(values[key] ?? fallback);

  switch (preset) {
    case 'complexity-budget': {
      const n = Math.round(10 ** num('logN', 5));
      const limit = num('opsPerSec', 1e8);
      const classes: readonly (readonly [string, number])[] = [
        ['O(1)', 1],
        ['O(log N)', Math.max(1, Math.log2(n))],
        ['O(sqrt N)', Math.sqrt(n)],
        ['O(N)', n],
        ['O(N log N)', n * Math.max(1, Math.log2(n))],
        ['O(N^2)', n * n],
        ['O(2^N)', n <= 40 ? 2 ** n : Infinity],
      ];
      return {
        metrics: classes.map(([label, ops]) => ({
          label,
          value: ops <= limit ? 'Fits (<1s)' : ops <= limit * 5 ? 'Borderline' : 'Too slow',
          sub: Number.isFinite(ops) ? `${ops.toExponential(2)} ops` : 'astronomical',
        })),
        bars: classes.slice(0, 6).map(([label, ops]) => ({
          label,
          ratio: clamp01(Math.log10(Math.max(1, ops)) / Math.log10(limit * 10)),
          ok: ops <= limit,
        })),
      };
    }
    case 'ds-operations': {
      const count = Math.max(1, num('elements', 1024));
      const load = num('loadFactor', 75);
      const buckets = Math.max(16, 2 ** Math.ceil(Math.log2(count / (load / 100))));
      const alpha = count / buckets;
      const probes = 0.5 * (1 + 1 / Math.max(0.05, 1 - alpha));
      const heap = Math.min(count - 1, num('heapNode', 3));
      return {
        metrics: [
          {
            label: 'Hash buckets (pow2)',
            value: formatNumber(buckets),
            sub: `Load α = ${formatFixed(alpha, 2)}`,
          },
          {
            label: 'Linear-probe avg lookups',
            value: `${formatFixed(probes, 2)} probes`,
            sub: alpha > 0.8 ? 'High clustering risk' : 'Healthy cache-line probe',
          },
          {
            label: `Heap node [${heap}] family`,
            value: `L=${2 * heap + 1}, R=${2 * heap + 2}`,
            sub: heap > 0 ? `Parent=${Math.floor((heap - 1) / 2)}` : 'Root node (no parent)',
          },
          {
            label: 'Balanced BST levels',
            value: formatNumber(Math.ceil(Math.log2(count + 1))),
            sub: `Worst skewed list: ${formatNumber(count)}`,
          },
        ],
        bars: [
          { label: 'Array index O(1)', ratio: 0.08, ok: true },
          { label: 'Hash lookup', ratio: clamp01(probes / 10), ok: alpha <= 0.78 },
          { label: 'BST / heap O(log N)', ratio: clamp01(Math.log2(count + 1) / 24), ok: true },
          { label: 'Linked scan O(N)', ratio: 0.95, ok: false },
        ],
      };
    }
    case 'system-capacity': {
      const dau = num('dauMillions', 10) * 1_000_000;
      const reads = num('readsPerDay', 20);
      const writes = num('writesPerDay', 3);
      const readQps = Math.round((dau * reads) / 86_400);
      const peakReadQps = readQps * 3;
      const writeQps = Math.round((dau * writes) / 86_400);
      const dailyTb = (dau * writes * num('payloadKb', 4)) / 1024 ** 3;
      const yearlyTb = dailyTb * 365;
      return {
        metrics: [
          {
            label: 'Avg / peak read QPS',
            value: `${formatNumber(readQps)} / ${formatNumber(peakReadQps)}`,
            sub: `Read:write = ${Math.round(reads / Math.max(1, writes))}:1`,
          },
          {
            label: 'Avg write QPS',
            value: `${formatNumber(writeQps)} writes/s`,
            sub: writeQps > 5000 ? 'Partition or shard writes' : 'Single primary viable',
          },
          {
            label: 'New storage / year',
            value: `${formatFixed(yearlyTb, 1)} TB/yr`,
            sub: `${formatFixed(dailyTb, 2)} TB/day raw`,
          },
          {
            label: '20% hot cache RAM',
            value: `${formatNumber(Math.max(1, Math.round(dailyTb * 1024 * 0.2)))} GB`,
            sub: '80/20 working set',
          },
        ],
        bars: [
          {
            label: 'Read QPS load',
            ratio: clamp01(peakReadQps / 200_000),
            ok: peakReadQps < 80_000,
          },
          { label: 'Write QPS load', ratio: clamp01(writeQps / 30_000), ok: writeQps < 10_000 },
          { label: 'Annual storage', ratio: clamp01(yearlyTb / 500), ok: yearlyTb < 200 },
        ],
      };
    }
    case 'sla-availability': {
      const hops = num('syncHops', 4);
      const perService = num('serviceNines', 99.9) / 100;
      const redundancy = str('redundancy', 'none');
      const hop = redundancy === 'active-active' ? 1 - (1 - perService) ** 2 : perService;
      const composite = hop ** hops;
      const downMinutes = (1 - composite) * 525_600;
      return {
        metrics: [
          {
            label: 'Composite SLA',
            value: `${formatFixed(composite * 100, 4)}%`,
            sub: countOf(hops, 'serial critical dependency', 'serial critical dependencies'),
          },
          {
            label: 'Allowed downtime / year',
            value: `${formatFixed(downMinutes, 1)} min/yr`,
            sub: `${formatFixed(downMinutes / 12, 1)} min/month`,
          },
          {
            label: 'Topology',
            value: redundancy,
            sub:
              redundancy === 'active-active'
                ? 'Quadratic failure reduction'
                : 'Every hop multiplies risk',
          },
        ],
        bars: [
          {
            label: 'Availability',
            ratio: clamp01(Math.max(0.05, (composite - 0.98) / 0.02)),
            ok: composite >= 0.999,
          },
          {
            label: 'Error budget burn',
            ratio: clamp01(downMinutes / 600),
            ok: downMinutes <= 52.6,
          },
        ],
      };
    }
    case 'go-slice-growth': {
      const appends = num('appends', 20);
      let cap = num('initialCap', 0);
      let len = 0;
      let allocs = 0;
      let copied = 0;
      for (let i = 0; i < appends; i += 1) {
        if (len + 1 > cap) {
          copied += len;
          cap = cap === 0 ? 1 : cap < 1024 ? cap * 2 : Math.floor(cap * 1.25);
          allocs += 1;
        }
        len += 1;
      }
      return {
        metrics: [
          {
            label: 'Final slice header',
            value: `len=${len}, cap=${cap}`,
            sub: `Slack slots: ${formatNumber(cap - len)}`,
          },
          {
            label: 'Backing reallocations',
            value: countOf(allocs, 'alloc'),
            sub: copied === 0 ? 'No elements copied' : `${countOf(copied, 'element')} copied`,
          },
          {
            label: 'Slice aliasing risk',
            value: cap > len ? 'High (shared spare cap)' : 'Safe (next append allocates)',
            sub: 'Use s[:len:len] to isolate',
          },
        ],
        bars: [
          { label: 'Capacity utilization', ratio: cap ? clamp01(len / cap) : 0, ok: true },
          { label: 'Realloc overhead', ratio: clamp01(allocs / 8), ok: allocs <= 2 },
        ],
      };
    }
    case 'java-memory-layout': {
      const count = num('count', 10_000);
      const container = str('container', 'int-array');
      const bytes: Readonly<Record<string, number>> = {
        'int-array': 16 + count * 4,
        'integer-list': 24 + count * (4 + 16),
        'linked-list': 24 + count * (24 + 16),
        'array-deque': 24 + 2 ** Math.ceil(Math.log2(Math.max(16, count))) * 4 + count * 16,
      };
      const base = bytes['int-array']!;
      const chosen = bytes[container] ?? base;
      return {
        metrics: [
          {
            label: 'Total heap footprint',
            value: `${formatFixed(chosen / 1024, 1)} KB`,
            sub: `${formatNumber(chosen)} bytes for ${countOf(count, 'int')}`,
          },
          {
            label: 'Overhead vs int[]',
            value: `${formatFixed(chosen / base, 1)}x memory`,
            sub:
              container === 'int-array'
                ? 'Contiguous unboxed primitives'
                : 'Includes 12–16 B object headers and references',
          },
          {
            label: 'Integer cache [-128..127]',
            value: container === 'int-array' ? 'N/A (unboxed)' : 'Only via valueOf',
            sub: 'Compare boxed values with .equals()',
          },
        ],
        bars: Object.entries(bytes).map(([label, size]) => ({
          label,
          ratio: clamp01(size / bytes['linked-list']!),
          ok: size <= bytes['integer-list']!,
        })),
      };
    }
    case 'math-calculus-plotter': {
      const functions: Readonly<
        Record<string, { readonly f: (x: number) => number; readonly df: (x: number) => number }>
      > = {
        x2: { f: (x) => x * x, df: (x) => 2 * x },
        sin: { f: (x) => Math.sin(x) * 2, df: (x) => Math.cos(x) * 2 },
        cubic: { f: (x) => 0.25 * x ** 3 - x, df: (x) => 0.75 * x * x - 1 },
      };
      const chosen = functions[str('fn', 'x2')] ?? functions.x2!;
      const x0 = num('x0', 1);
      const h = num('h', 0.5);
      const bars = Math.max(2, Math.round(num('riemannN', 8)));
      const secant = (chosen.f(x0 + h) - chosen.f(x0)) / (h || 0.0001);
      const exact = chosen.df(x0);
      const dx = 2 / bars;
      let riemann = 0;
      for (let i = 0; i < bars; i += 1) riemann += chosen.f((i + 0.5) * dx) * dx;
      return {
        metrics: [
          { label: 'Secant slope Δy/Δx', value: formatFixed(secant, 4), sub: `h = ${h}` },
          {
            label: "Exact derivative f'(x₀)",
            value: formatFixed(exact, 4),
            sub: `|error| = ${formatFixed(Math.abs(secant - exact), 4)}`,
          },
          {
            label: `Midpoint Riemann sum on [0, 2] (${countOf(bars, 'bar')})`,
            value: formatFixed(riemann, 4),
            sub: `Δx = ${formatFixed(dx, 3)}`,
          },
        ],
        bars: [],
      };
    }
    case 'python-container-cost': {
      const n = num('items', 5000);
      const pops = num('frontPops', 1000);
      const lookups = num('lookups', 2000);
      const listSteps = pops * (n / 2) + lookups * (n / 2);
      const dequeSetSteps = pops + lookups;
      const speedup = Math.max(1, Math.round(listSteps / Math.max(1, dequeSetSteps)));
      return {
        metrics: [
          {
            label: 'list.pop(0) + `x in list`',
            value: countOf(Math.round(listSteps), 'op'),
            sub: 'O(N) pointer memmove + linear scan',
          },
          {
            label: 'deque.popleft() + `x in set`',
            value: countOf(dequeSetSteps, 'op'),
            sub: 'O(1) block deque + hash table',
          },
          {
            label: 'Algorithmic speedup',
            value: `${formatNumber(speedup)}x faster`,
            sub: speedup > 50 ? 'Critical bottleneck removed' : 'Small-N regime',
          },
        ],
        bars: [
          { label: 'deque + set O(1)', ratio: 0.08, ok: true },
          {
            label: 'list O(N) shifts/scans',
            ratio: clamp01(Math.log10(listSteps + 1) / 8),
            ok: speedup < 20,
          },
        ],
      };
    }
    default:
      return { metrics: [], bars: [] };
  }
}

import type { ReactElement } from 'react';

/**
 * Abstract algorithm "cover art". Each motif is a compact, seeded SVG drawn
 * faintly over a poster gradient so every card reads as a distinct illustration
 * without needing real photography. Add a kind here + a rule in posterArt.ts.
 */
export type MotifKind =
  | 'bars'
  | 'graph'
  | 'tree'
  | 'grid'
  | 'string'
  | 'stack'
  | 'queue'
  | 'hash'
  | 'list'
  | 'heap'
  | 'math'
  | 'flow'
  | 'pointer'
  | 'waveform';

/** Deterministic PRNG so a given seed always draws the same art. */
function rng(seed: number): () => number {
  let t = seed + 0x6d2b79f5;
  return () => {
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const VB = { w: 100, h: 60 };

function Bars({ r }: { r: () => number }) {
  const bars = Array.from({ length: 9 }, (_, i) => {
    const h = 8 + Math.round(r() * 38);
    return <rect key={i} x={8 + i * 10} y={52 - h} width={6} height={h} rx={1.5} />;
  });
  return <g fill="currentColor">{bars}</g>;
}

function Graph({ r }: { r: () => number }) {
  const pts = Array.from({ length: 6 }, () => ({ x: 12 + r() * 76, y: 10 + r() * 40 }));
  const edges: [number, number][] = [
    [0, 1],
    [1, 2],
    [2, 3],
    [0, 4],
    [4, 5],
    [1, 5],
  ];
  return (
    <g fill="none" stroke="currentColor" strokeWidth={1.4}>
      {edges.map(([a, b], i) => {
        const from = pts[a];
        const to = pts[b];
        return from && to ? (
          <line key={i} x1={from.x} y1={from.y} x2={to.x} y2={to.y} opacity={0.7} />
        ) : null;
      })}
      {pts.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r={3.4} fill="currentColor" />
      ))}
    </g>
  );
}

function Tree() {
  const edges = [
    [50, 10, 28, 32],
    [50, 10, 72, 32],
    [28, 32, 16, 52],
    [28, 32, 40, 52],
    [72, 32, 60, 52],
    [72, 32, 84, 52],
  ];
  const nodes = [
    [50, 10],
    [28, 32],
    [72, 32],
    [16, 52],
    [40, 52],
    [60, 52],
    [84, 52],
  ];
  return (
    <g stroke="currentColor" strokeWidth={1.4} fill="currentColor">
      {edges.map(([x1, y1, x2, y2], i) => (
        <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} opacity={0.7} />
      ))}
      {nodes.map(([cx, cy], i) => (
        <circle key={i} cx={cx} cy={cy} r={3} />
      ))}
    </g>
  );
}

function Grid({ r }: { r: () => number }) {
  const cells = [];
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 7; x++) {
      cells.push(
        <rect
          key={`${x}-${y}`}
          x={10 + x * 12}
          y={6 + y * 12}
          width={9}
          height={9}
          rx={1.5}
          opacity={0.25 + r() * 0.6}
        />,
      );
    }
  }
  return <g fill="currentColor">{cells}</g>;
}

function StringMotif() {
  const chars = 'ABCA'.split('');
  return (
    <g>
      {chars.map((c, i) => (
        <g key={i}>
          <rect
            x={10 + i * 21}
            y={20}
            width={18}
            height={20}
            rx={2}
            fill="currentColor"
            opacity={0.18}
          />
          <text
            x={19 + i * 21}
            y={34}
            textAnchor="middle"
            fontSize={11}
            fontFamily="ui-monospace, monospace"
            fill="currentColor"
          >
            {c}
          </text>
        </g>
      ))}
    </g>
  );
}

function Stack() {
  return (
    <g fill="currentColor">
      {[0, 1, 2, 3].map((i) => (
        <rect key={i} x={28} y={12 + i * 10} width={44} height={7} rx={2} opacity={1 - i * 0.18} />
      ))}
    </g>
  );
}

function Queue() {
  return (
    <g fill="currentColor">
      {[0, 1, 2, 3].map((i) => (
        <rect key={i} x={8 + i * 20} y={22} width={15} height={15} rx={2} opacity={1 - i * 0.16} />
      ))}
      <path d="M90 29 l6 0 m-3 -3 l3 3 l-3 3" stroke="currentColor" strokeWidth={1.4} fill="none" />
    </g>
  );
}

function Hash({ r }: { r: () => number }) {
  return (
    <g fill="currentColor">
      {[0, 1, 2, 3, 4].map((i) => (
        <g key={i}>
          <rect x={10 + i * 17} y={40} width={12} height={12} rx={2} opacity={0.35} />
          {Array.from({ length: 1 + Math.round(r() * 2) }, (_, j) => (
            <circle key={j} cx={16 + i * 17} cy={30 - j * 9} r={2.6} />
          ))}
        </g>
      ))}
    </g>
  );
}

function ListMotif() {
  return (
    <g stroke="currentColor" strokeWidth={1.4} fill="none">
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <rect
            x={8 + i * 23}
            y={22}
            width={15}
            height={15}
            rx={7.5}
            fill="currentColor"
            opacity={0.85}
          />
          {i < 3 && <path d={`M${23 + i * 23} 29 h8 m-3 -3 l3 3 l-3 3`} />}
        </g>
      ))}
    </g>
  );
}

function Heap() {
  const nodes = [
    [50, 12],
    [34, 30],
    [66, 30],
    [24, 48],
    [44, 48],
    [56, 48],
    [76, 48],
  ];
  return (
    <g fill="currentColor" stroke="currentColor" strokeWidth={1.2}>
      <path d="M50 12 L20 52 L80 52 Z" fill="currentColor" opacity={0.1} stroke="none" />
      {nodes.map(([cx, cy], i) => (
        <circle key={i} cx={cx} cy={cy} r={2.8} stroke="none" />
      ))}
    </g>
  );
}

function MathMotif() {
  return (
    <g fill="currentColor" fontFamily="ui-serif, Georgia, serif">
      <text x={50} y={42} textAnchor="middle" fontSize={40} opacity={0.9}>
        Σ
      </text>
    </g>
  );
}

function Flow() {
  return (
    <g stroke="currentColor" fill="currentColor">
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <rect
            x={8 + i * 32}
            y={22}
            width={22}
            height={15}
            rx={3}
            opacity={0.22}
            strokeWidth={0}
          />
          {i < 2 && (
            <path d={`M${30 + i * 32} 29 h10 m-4 -3 l4 3 l-4 3`} strokeWidth={1.4} fill="none" />
          )}
        </g>
      ))}
    </g>
  );
}

function Pointer() {
  return (
    <g stroke="currentColor" fill="currentColor">
      <rect x={10} y={26} width={80} height={8} rx={2} opacity={0.2} strokeWidth={0} />
      <path d="M24 20 l5 -8 l5 8 Z" />
      <path d="M66 40 l5 8 l5 -8 Z" />
    </g>
  );
}

function Waveform({ r }: { r: () => number }) {
  let d = 'M4 30';
  for (let x = 4; x <= 96; x += 8) {
    d += ` Q ${x + 4} ${8 + r() * 44}, ${x + 8} 30`;
  }
  return <path d={d} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" />;
}

const RENDERERS: Record<MotifKind, (r: () => number) => ReactElement> = {
  bars: (r) => <Bars r={r} />,
  graph: (r) => <Graph r={r} />,
  tree: () => <Tree />,
  grid: (r) => <Grid r={r} />,
  string: () => <StringMotif />,
  stack: () => <Stack />,
  queue: () => <Queue />,
  hash: (r) => <Hash r={r} />,
  list: () => <ListMotif />,
  heap: () => <Heap />,
  math: () => <MathMotif />,
  flow: () => <Flow />,
  pointer: () => <Pointer />,
  waveform: (r) => <Waveform r={r} />,
};

export function Motif({
  kind,
  seed,
  className,
}: {
  kind: MotifKind;
  seed: number;
  className?: string;
}) {
  const r = rng(seed);
  return (
    <svg
      viewBox={`0 0 ${VB.w} ${VB.h}`}
      className={className}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden
    >
      {RENDERERS[kind](r)}
    </svg>
  );
}

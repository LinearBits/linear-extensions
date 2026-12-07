import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useNodesState,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Network } from 'lucide-react';
import { useHubBrowse } from '../model/HubProvider';
import { tierMeta } from '../model/tierMeta';
import { formatCount } from '../model/format';
import { EmptyState, Spinner } from '../ui/primitives';
import { CatalogLoadFailed, NoMatches } from '../ui/catalogStates';
import { cn } from '../ui/cn';
import { buildMapLayout, MAP_CARD_H, MAP_CARD_W } from './mapLayout';

const MAP_LIMIT = 240;

type MapAnimData = { title: string; tier: string; difficulty: string; selected: boolean };
type MapIslandData = { label: string; width: number };

const MapAnimNode = memo(function MapAnimNode({ data }: NodeProps) {
  const d = data as MapAnimData;
  const tier = tierMeta(d.tier);
  return (
    <div
      style={{ width: MAP_CARD_W, height: MAP_CARD_H }}
      className={cn(
        'flex flex-col justify-between rounded-lg border bg-panel px-2.5 py-2 shadow-theme-sm',
        d.selected ? 'border-accent ring-2 ring-accent/40' : 'border-edge hover:border-edge2',
      )}
    >
      <div className="truncate text-xs font-semibold text-ink">{d.title}</div>
      <div className="flex items-center gap-1.5">
        <span className="h-2 w-2 rounded-full" style={{ background: `rgb(${tier.rgb})` }} />
        <span className="truncate text-[10px] text-ink3">
          {tier.label} · {d.difficulty || '—'}
        </span>
      </div>
    </div>
  );
});

const MapIslandNode = memo(function MapIslandNode({ data }: NodeProps) {
  const d = data as MapIslandData;
  return (
    <div style={{ width: d.width }} className="pointer-events-none px-1">
      <div className="text-xs font-semibold uppercase tracking-wider text-ink3">{d.label}</div>
    </div>
  );
});

const nodeTypes = { mapAnim: MapAnimNode, mapIsland: MapIslandNode };

function animDataEqual(a: MapAnimData, b: MapAnimData): boolean {
  return (
    a.title === b.title &&
    a.tier === b.tier &&
    a.difficulty === b.difficulty &&
    a.selected === b.selected
  );
}

function MapInner() {
  const {
    animations,
    visible,
    byId,
    selectedId,
    select,
    loading,
    loadFailed,
    reload,
    filters,
    filtersActive,
    clearFilters,
  } = useHubBrowse();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [sized, setSized] = useState(false);
  const empty = visible.length === 0;

  // The canvas mounts only once there is something to map, so measure again then.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const sync = () => {
      const { width, height } = el.getBoundingClientRect();
      setSized(width > 0 && height > 0);
    };
    sync();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, [empty]);

  const capped = useMemo(() => visible.slice(0, MAP_LIMIT), [visible]);
  const layout = useMemo(() => buildMapLayout(capped), [capped]);

  // Desired graph (selection folded in). Diffed into React Flow state below.
  const desiredNodes = useMemo<Node[]>(() => {
    const islands: Node[] = layout.islands.map((n) => ({
      id: n.id,
      type: n.type,
      position: n.position,
      data: { label: n.label, width: n.width },
      draggable: false,
      selectable: false,
    }));
    const anims: Node[] = layout.anims.map((n) => {
      const meta = byId.get(n.animationId);
      return {
        id: n.id,
        type: n.type,
        position: n.position,
        data: {
          title: meta?.title ?? n.animationId,
          tier: meta?.tier ?? '',
          difficulty: meta?.difficulty ?? '',
          selected: n.animationId === selectedId,
        } satisfies MapAnimData,
        draggable: false,
      };
    });
    return [...islands, ...anims];
  }, [layout, byId, selectedId]);

  const [nodes, setNodes, onNodesChange] = useNodesState(desiredNodes);

  useEffect(() => {
    setNodes((prev) => {
      const prevById = new Map(prev.map((n) => [n.id, n]));
      let changed = prev.length !== desiredNodes.length;
      const next = desiredNodes.map((n) => {
        const old = prevById.get(n.id);
        if (!old) {
          changed = true;
          return n;
        }
        const posSame = old.position.x === n.position.x && old.position.y === n.position.y;
        if (n.type === 'mapAnim') {
          if (posSame && animDataEqual(old.data as MapAnimData, n.data as MapAnimData)) return old;
        } else {
          const o = old.data as MapIslandData;
          const d = n.data as MapIslandData;
          if (posSame && o.label === d.label && o.width === d.width) return old;
        }
        changed = true;
        return { ...old, position: n.position, data: n.data };
      });
      return changed ? next : prev;
    });
  }, [desiredNodes, setNodes]);

  if (empty) {
    if (loading) {
      return (
        <div className="absolute inset-0 grid place-items-center">
          <Spinner label="Loading map…" />
        </div>
      );
    }
    if (animations.length === 0 && loadFailed) {
      return <CatalogLoadFailed onRetry={() => void reload()} />;
    }
    if (filtersActive) {
      return (
        <NoMatches
          query={filters.query}
          hint="Loosen the search or filters to bring clusters back."
          onClear={clearFilters}
        />
      );
    }
    return (
      <EmptyState
        icon={Network}
        title="Nothing to map yet"
        hint="Animations appear here, grouped by cluster, once the catalog loads."
      />
    );
  }

  return (
    <div ref={wrapRef} className="absolute inset-0">
      {sized && (
        <ReactFlow
          nodes={nodes}
          onNodesChange={onNodesChange}
          nodeTypes={nodeTypes}
          fitView
          minZoom={0.15}
          maxZoom={1.5}
          proOptions={{ hideAttribution: true }}
          onNodeClick={(_e, node) => {
            if (node.type === 'mapAnim') select(String(node.id));
          }}
        >
          <Background gap={22} size={1} color="var(--border)" />
          <Controls showInteractive={false} />
          <MiniMap
            pannable
            zoomable
            nodeColor="var(--border-strong)"
            maskColor="color-mix(in srgb, var(--bg) 60%, transparent)"
          />
        </ReactFlow>
      )}
      {visible.length > MAP_LIMIT && (
        <div className="pointer-events-none absolute bottom-3 start-3 z-10 rounded-md bg-panel/85 px-2 py-1 text-[10px] tabular-nums text-ink3 backdrop-blur">
          Showing first {formatCount(MAP_LIMIT)} of {formatCount(visible.length)} — narrow filters
          to focus
        </div>
      )}
    </div>
  );
}

export function MapPanel() {
  return (
    <div className="relative h-full min-h-0">
      <ReactFlowProvider>
        <MapInner />
      </ReactFlowProvider>
    </div>
  );
}

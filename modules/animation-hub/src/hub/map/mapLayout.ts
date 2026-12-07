/**
 * Pure spatial layout for the map panel. Animations cluster into tier/category
 * islands on one canvas. (Ported from the original hub canvas layout.)
 */
import type { AnimationMeta } from '@linear-anim/runtime';

export const MAP_CARD_W = 190;
export const MAP_CARD_H = 74;
const MAP_LABEL_H = 40;

const CARD_GAP_X = 18;
const CARD_GAP_Y = 18;
const CLUSTER_GAP_X = 72;
const CLUSTER_GAP_Y = 96;
const CLUSTERS_PER_ROW = 3;

interface MapAnimNodeSpec {
  id: string;
  type: 'mapAnim';
  position: { x: number; y: number };
  animationId: string;
}

interface MapIslandNodeSpec {
  id: string;
  type: 'mapIsland';
  position: { x: number; y: number };
  label: string;
  width: number;
}

export interface MapLayout {
  anims: MapAnimNodeSpec[];
  islands: MapIslandNodeSpec[];
}

function clusterCols(count: number): number {
  if (count <= 6) return 3;
  if (count <= 20) return 4;
  return 5;
}

function clusterSize(count: number): { width: number; height: number } {
  const cols = clusterCols(count);
  const rows = Math.ceil(count / cols);
  return {
    width: cols * MAP_CARD_W + (cols - 1) * CARD_GAP_X,
    height: rows * MAP_CARD_H + (rows - 1) * CARD_GAP_Y,
  };
}

export function buildMapLayout(animations: AnimationMeta[]): MapLayout {
  const byKey = new Map<string, AnimationMeta[]>();
  for (const a of animations) {
    const key = `${a.tier}:${a.category ?? a.tier}`;
    const arr = byKey.get(key) ?? [];
    arr.push(a);
    byKey.set(key, arr);
  }

  const keys = [...byKey.keys()].sort();
  const anims: MapAnimNodeSpec[] = [];
  const islands: MapIslandNodeSpec[] = [];

  keys.forEach((key, clusterIdx) => {
    const list = byKey.get(key)!;
    const cols = clusterCols(list.length);
    const size = clusterSize(list.length);
    const row = Math.floor(clusterIdx / CLUSTERS_PER_ROW);
    const col = clusterIdx % CLUSTERS_PER_ROW;

    let x = 40;
    for (let c = 0; c < col; c++) {
      const prevKey = keys[row * CLUSTERS_PER_ROW + c];
      if (!prevKey) continue;
      x += clusterSize(byKey.get(prevKey)!.length).width + CLUSTER_GAP_X;
    }
    let y = 40;
    for (let r = 0; r < row; r++) {
      let rowH = 0;
      for (let c = 0; c < CLUSTERS_PER_ROW; c++) {
        const k = keys[r * CLUSTERS_PER_ROW + c];
        if (!k) continue;
        rowH = Math.max(rowH, clusterSize(byKey.get(k)!.length).height + MAP_LABEL_H);
      }
      y += rowH + CLUSTER_GAP_Y;
    }

    islands.push({
      id: `island-${key}`,
      type: 'mapIsland',
      position: { x, y },
      label: key,
      width: size.width,
    });

    list.forEach((anim, i) => {
      const cx = x + (i % cols) * (MAP_CARD_W + CARD_GAP_X);
      const cy = y + MAP_LABEL_H + Math.floor(i / cols) * (MAP_CARD_H + CARD_GAP_Y);
      anims.push({
        id: anim.id,
        type: 'mapAnim',
        position: { x: cx, y: cy },
        animationId: anim.id,
      });
    });
  });

  return { anims, islands };
}

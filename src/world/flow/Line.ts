/**
 * THE LINE — the one good way round a level, and what stands on it. Worked out by tools/flow (see its README): `route.py` finds the loop
 * through the bare building that carries speed best, `dress.py` puts things on it at the beat they are ridden at, and `tools/flow.mjs`
 * rides the result in the real game. The plans are generated; this file is what the game does with one.
 */
import { PLANS } from './plans';

export type P3 = [number, number, number];
/** One thing on the line. Points run the way the line does, on the ground. */
export type FlowItem =
  | { kind: 'rail' | 'ledge'; pts: P3[]; h: number }
  | { kind: 'gap'; at: P3; yaw: number; w: number; /** Lip to lip. */ span: number; h: number }
  | { kind: 'table'; at: P3; yaw: number; w: number; top: number; h: number };
export interface FlowPlan { level: string; loop: P3[]; items: FlowItem[]; letters: P3[]; smash: P3[]; papers: P3[]; /** Where he starts, and which way he faces: on the line, looking down it. */ spawn?: [number, number, number, number]; /** Named gaps over the line's ramps, and the old ones that went with what stood there. */ gaps?: { id: string; name: string; bonus: number; from: P3; to: P3; radius: number }[]; gone?: string[] }

/** A level's line by the level's id: the office is skated as two levels. */
export const LINE_OF: Record<string, string> = { ch1_office: 'office', story_1_office: 'office', ch1_garage: 'garage', ch2_downtown: 'plaza', story_3_lobby: 'lobby', story_4_highway: 'highway', story_5_home: 'home', story_6_forest: 'forest', story_7_trainyard: 'trainyard', story_8_rooftops: 'rooftops', story_9_finale: 'pier' };
export const planOf = (levelId: string): FlowPlan | undefined => PLANS[LINE_OF[levelId] ?? ''];
// The tools try plans on by writing them here and loading the level again.
(globalThis as { __flowPlans?: unknown }).__flowPlans = PLANS;

/** Half the width of the lane kept clear either side of the line, metres. */
export const LANE = 2.6;
const bare = (): boolean => !!(globalThis as { __flowBare?: boolean }).__flowBare;

/** The line, and the run on to and off every piece beside it. */
const laned = new WeakMap<FlowPlan, P3[]>();
function lanes(plan: FlowPlan): P3[] {
  let P = laned.get(plan); if (P) return P; P = [...plan.loop];
  for (const it of plan.items) if ('pts' in it) { const a = it.pts[0], b = it.pts[it.pts.length - 1], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1; for (let d = -4; d <= l + 5; d++) P.push([a[0] + ((b[0] - a[0]) * d) / l, a[1], a[2] + ((b[2] - a[2]) * d) / l]); }
  laned.set(plan, P); return P;
}

/** May something free-standing be put here? Not across the lane; along it is welcome, since that is a thing to ride. */
export function lineClear(level: string, x: number, z: number, yaw: number, w: number, l: number, y = 0): boolean {
  if (bare()) return false; const plan = PLANS[level]; if (!plan) return true; const P = lanes(plan), c = Math.cos(yaw), s = Math.sin(yaw);
  for (let i = 0; i < P.length; i++) {
    const a = P[i]; if (Math.abs(a[1] - y) > 2.2) continue; const dx = a[0] - x, dz = a[2] - z, across = Math.abs(dx * c - dz * s) - w / 2, along = Math.abs(dx * s + dz * c) - l / 2;
    if (Math.max(across, 0) ** 2 + Math.max(along, 0) ** 2 < LANE * LANE) return false;
  }
  return true;
}

/**
 * What stands on a level's line, in that level's own materials. Three rules, all of them about never being stopped: every ramp goes down as
 * well as up, so there is no back of one to ride into; rails are only rails, and the chair goes through their legs; ledges are low enough
 * to roll over. A rail on a bend is bent with it, so grinding it is the way round the corner.
 */
import * as THREE from 'three';
import { PlaceKit, plain, mat, type P2 } from '../PlaceKit';
import type { OfficeInterior } from '../OfficeLevel';
import { boards, decking, bark, marble } from '../../materials/GroundSurfaces';
import { PLANS } from './plans';
import type { FlowItem, P3 } from './Line';

interface Skin { /** Rails and ramp lips. */ rail: THREE.Material; r: number; leg: THREE.Material; /** Ledges: body and top. */ body: THREE.Material; cap: THREE.Material; /** Ramps. */ deck: THREE.Material; side: THREE.Material }
const steel = () => plain(0x9aa1a8, 0.34, 0.78);
const SKINS: Record<string, () => Skin> = {
  office: () => ({ rail: plain(0xd8dde2, 0.3, 0.8), r: 0.05, leg: steel(), body: plain(0xf0ece2, 0.7), cap: mat('deskLaminate', 0xb9a283, [1, 1], { roughness: 0.5 }), deck: mat('deskLaminate', 0xc9b590, [1, 1], { roughness: 0.5 }), side: plain(0xd9dde0, 0.6) }),
  garage: () => ({ rail: plain(0xe2b21e, 0.45, 0.4), r: 0.055, leg: plain(0xe2b21e, 0.45, 0.4), body: mat('concreteFloor', 0xb9b5ab, [0.8, 0.8]), cap: mat('concreteFloor', 0xcfcabd, [0.8, 0.8]), deck: mat('concreteFloor', 0xc2bdb0, [0.8, 0.8]), side: plain(0xe2b21e, 0.6) }),
  plaza: () => ({ rail: steel(), r: 0.05, leg: steel(), body: mat('concreteFloor', 0xcfc8ba, [0.6, 0.6]), cap: plain(0x4a4d52, 0.4), deck: mat('concreteFloor', 0xd6cfc0, [0.6, 0.6]), side: plain(0x4a4d52, 0.5) }),
  lobby: () => { const brass = plain(0xc79a4b, 0.28, 0.85), w = marble({ base: 0xe9e4da, vein: 0x8f8a82, gold: 0xb08a4c, seed: 3, repeat: [0.5, 0.5] }); return { rail: brass, r: 0.05, leg: brass, body: marble({ base: 0x2c4238, vein: 0xa9bfae, gold: 0xb99a5c, seed: 9, repeat: [0.5, 0.5] }), cap: w, deck: w, side: brass }; },
  highway: () => ({ rail: steel(), r: 0.055, leg: plain(0xe8641c, 0.55), body: mat('concreteFloor', 0xc4c0b4, [0.6, 0.6]), cap: plain(0xe8641c, 0.55), deck: mat('deskLaminate', 0xb9a283, [1, 1], { roughness: 0.6 }), side: plain(0xe8641c, 0.55) }),
  home: () => ({ rail: plain(0xf2efe6, 0.5), r: 0.055, leg: plain(0xf2efe6, 0.5), body: boards(0xe6dcc2, 0.18, { wear: 0.08 }), cap: boards(0x9a6b44, 0.18), deck: boards(0xa9784e, 0.16), side: plain(0xf2efe6, 0.6) }),
  forest: () => ({ rail: bark(0x8a6a4c), r: 0.13, leg: bark(0x6f543c), body: bark(0x7a5c40), cap: decking(0x9a7a54), deck: decking(0xa5835a), side: bark(0x7a5c40) }),
  trainyard: () => ({ rail: plain(0x7a4a32, 0.6, 0.5), r: 0.06, leg: plain(0x4a3c30, 0.9), body: boards(0x5a4634, 0.25, { wear: 0.3 }), cap: plain(0x8a8f94, 0.4, 0.7), deck: boards(0x94734e, 0.2), side: plain(0xd8a11e, 0.6) }),
  rooftops: () => ({ rail: plain(0xb8bcc0, 0.4, 0.7), r: 0.06, leg: steel(), body: mat('concreteFloor', 0xa86f54, [0.8, 0.8]), cap: mat('concreteFloor', 0xcfc4b0, [0.8, 0.8]), deck: boards(0xb58e5f, 0.2), side: plain(0x8a9096, 0.5, 0.5) }),
  pier: () => ({ rail: plain(0xb7351f, 0.45, 0.3), r: 0.055, leg: plain(0x2a2d31, 0.5, 0.5), body: boards(0x6b5138, 0.2), cap: decking(0xb89a72), deck: decking(0xb89a72), side: plain(0xe9e4d6, 0.5) }),
};

/** Ride-up length of every ramp for its height: about twenty degrees, which at cruise is three quarters of a second in the air. */
export const RUN = (h: number) => h * 2.75;

/** Put the line's things into a finished building. */
export function dressLine(level: string, into: OfficeInterior): OfficeInterior {
  const plan = PLANS[level], skin = SKINS[level]; if (!plan?.items.length || !skin || (globalThis as { __flowBare?: boolean }).__flowBare) return into;
  const k = new PlaceKit('line'), S = skin(); for (const it of plan.items) lay(k, S, it);
  const out = k.done({ width: 1, depth: 1, height: 1 }, 0); into.root.add(out.root); into.colliders.push(...out.colliders); into.rails.push(...out.rails); into.triangles += out.triangles; into.ramps = [...(into.ramps ?? []), ...k.ramps]; into.lips = [...(into.lips ?? []), ...lipsOf(plan.items)]; return into;
}
/** How hard a ramp throws: enough to come down on the far side of its pair, or a good hop off the end of a table. */
const UP = { gap: 9.2, table: 8 };
function lipsOf(items: FlowItem[]): NonNullable<OfficeInterior['lips']> {
  return items.flatMap((it) => { if (it.kind !== 'gap' && it.kind !== 'table') return []; const half = it.kind === 'gap' ? it.span / 2 : 0, top = (it.kind === 'gap' ? 0.35 : it.top) / 2;
    return (it.kind === 'gap' ? [-1, 1] : [0]).flatMap((c) => [0, Math.PI].map((f) => { const s = f ? -1 : 1, [x, z] = PlaceKit.at(it.at[0], it.at[2], it.yaw, c * half + s * top); return { x, y: it.at[1] + it.h, z, yaw: it.yaw + f, w: it.w, up: UP[it.kind] }; })); });
}
function lay(k: PlaceKit, S: Skin, it: FlowItem): void {
  if (it.kind === 'gap') { for (const s of [-1, 1]) { const [x, z] = PlaceKit.at(it.at[0], it.at[2], it.yaw, (s * it.span) / 2) as P2; roller(k, S, x, it.at[1], z, it.yaw, it.w, 0.35, it.h); } return; }
  if (it.kind === 'table') { roller(k, S, it.at[0], it.at[1], it.at[2], it.yaw, it.w, it.top, it.h); return; }
  const P = it.pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])), n = P.length;
  if (it.kind === 'rail') {
    const top = P.map((p) => p.clone().setY(p.y + it.h)); const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(top), n * 5, S.r, 10, false), S.rail); tube.geometry.setAttribute('uv1', tube.geometry.getAttribute('uv')); tube.castShadow = tube.receiveShadow = true; k.add(tube);
    for (const e of [0, n - 1]) { const g = new THREE.SphereGeometry(S.r * 1.02, 10, 8); g.setAttribute('uv1', g.getAttribute('uv')); k.mesh(g, S.rail, top[e].x, top[e].y, top[e].z, { cast: true }); }
    let run = 9; P.forEach((p, i) => { if (i) run += p.distanceTo(P[i - 1]); if (run < 2.1 && i < n - 1) return; run = 0; const q = i === 0 ? P[0].clone().lerp(P[1], 0.18) : i === n - 1 ? P[n - 1].clone().lerp(P[n - 2], 0.18) : p; k.tube(S.leg, [q.x, q.y - 0.05, q.z], [q.x, q.y + it.h, q.z], S.r * 0.7); k.mesh(new THREE.CylinderGeometry(S.r * 2.2, S.r * 2.4, 0.03, 10), S.leg, q.x, q.y + 0.015, q.z); });
    for (let i = 0; i < n - 1; i++) { k.rail([top[i].x, top[i].y + S.r, top[i].z], [top[i + 1].x, top[i + 1].y + S.r, top[i + 1].z]); mark(k, P[i], P[i + 1]); }
    return;
  }
  for (let i = 0; i < n - 1; i++) {      // a ledge: blocks laid end to end, a hand's breadth into each other on a bend
    const a = P[i], b = P[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z), yaw = Math.atan2(b.x - a.x, b.z - a.z), x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, y = Math.min(a.y, b.y), w = 0.56, L = l + (n > 2 ? 0.06 : 0);
    k.block(S.body, x, z, w - 0.08, it.h - 0.07, L, { y, yaw, collide: false }); k.block(S.cap, x, z, w, 0.07, L, { y: y + it.h - 0.07 - i * 0.0006, yaw, collide: false }); k.box(x, y + it.h / 2, z, w / 2, it.h / 2, L / 2, yaw); k.rail([a.x, a.y + it.h + 0.03, a.z], [b.x, b.y + it.h + 0.03, b.z]); mark(k, a, b);
  }
}
function mark(k: PlaceKit, a: THREE.Vector3, b: THREE.Vector3): void { k.foot.push({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, w: Math.max(0.5, Math.abs(a.x - b.x)), d: Math.max(0.5, Math.abs(a.z - b.z)), rail: true }); }
function roller(k: PlaceKit, S: Skin, x: number, y: number, z: number, yaw: number, w: number, top: number, h: number): void {
  const run = RUN(h); k.hump(S.deck, x, z, yaw, w, top, run, h, { y }); for (const s of [-1, 1]) { const p = PlaceKit.at(x, z, yaw, 0, s * (w / 2 + 0.015)) as P2; k.prism(S.side, [[-top / 2 - run, 0], [-top / 2, h - 0.03], [top / 2, h - 0.03], [top / 2 + run, 0]], 0.03, p[0], p[1], yaw, { y, collide: false, map: false }); }
}
export const lineFootprints = (level: string) => { const k = new PlaceKit('line'), plan = PLANS[level]; return plan ? plan.items.flatMap((it) => it.kind === 'gap' ? [-1, 1].map((s) => { const [x, z] = PlaceKit.at(it.at[0], it.at[2], it.yaw, (s * it.span) / 2); return { x, z, w: 3, d: 3, rail: false }; }) : it.kind === 'table' ? [{ x: it.at[0], z: it.at[2], w: 3.2, d: 3.2, rail: false }] : it.pts.slice(1).map((b: P3, i) => { const a = it.pts[i]; return { x: (a[0] + b[0]) / 2, z: (a[2] + b[2]) / 2, w: Math.max(0.5, Math.abs(a[0] - b[0])), d: Math.max(0.5, Math.abs(a[2] - b[2])), rail: true }; })).concat(k.foot) : []; };

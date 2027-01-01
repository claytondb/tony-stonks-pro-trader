/**
 * PLACE KIT — LevelKit with the pieces the story's places are made of: anything with a side view (kerbs, kickers, barriers,
 * cars) as one solid, ledges and rails that know how they are ground, decks, painted floors, lamps, signs, parked vehicles.
 * Everything is in metres, UVs included (one unit = 2 m), and leaves its outline on the minimap by itself.
 */
import { lineClear } from './flow/Line';
import * as THREE from 'three';
import { LevelKit, canvasTex, type V3 } from './LevelKit';
import { MaterialLibrary } from '../materials/MaterialLibrary';
import { parkFleet, VEHICLE_PROFILE, VEHICLE_SIZE, type Parked } from './Fleet';
import type { Footprint } from './LevelRegistry';
import type { OfficeInterior } from './OfficeLevel';

export type P2 = [number, number];
type Mat = THREE.Material;
export interface SolidOpts { y?: number; yaw?: number; collide?: boolean; cast?: boolean; map?: boolean; rail?: boolean }

export function metreBox(sx: number, sy: number, sz: number, uv = 2): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(sx, sy, sz), u = g.getAttribute('uv') as THREE.BufferAttribute, s: P2[] = [[sz, sy], [sz, sy], [sx, sz], [sx, sz], [sx, sy], [sx, sy]];
  for (let i = 0; i < u.count; i++) { const [a, b] = s[Math.floor(i / 4)]; u.setXY(i, (u.getX(i) * a) / uv, (u.getY(i) * b) / uv); }
  g.setAttribute('uv1', u); return g;
}
export function metrePlane(w: number, d: number, uv = 2): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(w, d), u = g.getAttribute('uv') as THREE.BufferAttribute; for (let i = 0; i < u.count; i++) u.setXY(i, (u.getX(i) * w) / uv, (u.getY(i) * d) / uv); g.setAttribute('uv1', u); return g;
}
/** A shape seen from the side, (along, up), pushed out sideways: `along` runs down local +z. Flat-shaded; closed. */
export function prismGeo(profile: P2[], width: number, uv = 2): THREE.BufferGeometry {
  let area = 0; profile.forEach((p, i) => { const q = profile[(i + 1) % profile.length]; area += p[0] * q[1] - q[0] * p[1]; }); const pr = area > 0 ? profile : [...profile].reverse();     // so that every face looks out
  const pos: number[] = [], tex: number[] = [], h = width / 2; let run = 0;
  pr.forEach((a, i) => { const b = pr[(i + 1) % pr.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const v: [number, number, number][] = [[h, a[1], a[0]], [h, b[1], b[0]], [-h, b[1], b[0]], [-h, a[1], a[0]]], t: P2[] = [[width / uv, run / uv], [width / uv, (run + l) / uv], [0, (run + l) / uv], [0, run / uv]]; run += l;
    for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...v[k]); tex.push(...t[k]); } });
  const tri = THREE.ShapeUtils.triangulateShape(pr.map((p) => new THREE.Vector2(p[0], p[1])), []);
  for (const s of [1, -1]) for (const f of tri) { const ks = [...f]; const [A, B, C] = ks.map((k) => pr[k]); const cw = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) < 0; if (cw === (s < 0)) ks.reverse(); for (const k of ks) { pos.push(s * h, pr[k][1], pr[k][0]); tex.push(pr[k][0] / uv, pr[k][1] / uv); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(tex, 2)); g.setAttribute('uv1', g.getAttribute('uv')); g.computeVertexNormals(); return g;
}
/** A rectangle with round corners, on the ground plan. */
export const rounded = (x0: number, x1: number, z0: number, z1: number, r: number) => { const s = new THREE.Shape(); s.moveTo(x0 + r, z0); s.lineTo(x1 - r, z0); s.absarc(x1 - r, z0 + r, r, -Math.PI / 2, 0, false); s.lineTo(x1, z1 - r); s.absarc(x1 - r, z1 - r, r, 0, Math.PI / 2, false); s.lineTo(x0 + r, z1); s.absarc(x0 + r, z1 - r, r, Math.PI / 2, Math.PI, false); s.lineTo(x0, z0 + r); s.absarc(x0 + r, z0 + r, r, Math.PI, 1.5 * Math.PI, false); return s; };
/** A flat shape lying at height y, its UVs in metres. */
export function flat(s: THREE.Shape, y: number): THREE.BufferGeometry { const g = new THREE.ShapeGeometry(s, 14); g.rotateX(Math.PI / 2); const p = g.getAttribute('position') as THREE.BufferAttribute, u = g.getAttribute('uv') as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { u.setXY(i, p.getX(i) / 2, p.getZ(i) / 2); p.setY(i, y); } const ix = g.index!; for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, a); } g.computeVertexNormals(); g.setAttribute('uv1', u); return g; }
/** A quarter pipe's side view: floor edge at 0, coping at `d`, a deck behind it. */
export const quarterProfile = (h: number, d: number, deck: number, n = 12): P2[] => [...Array.from({ length: n + 1 }, (_, i): P2 => { const t = (i / n) * Math.PI / 2; return [d * Math.sin(t), h * (1 - Math.cos(t))]; }), [d + deck, h], [d + deck, 0]];

export interface Ramp { x: number; y: number; z: number; yaw: number; w: number; h: number; kind: 'kicker' | 'hump' | 'quarter' }
export class PlaceKit extends LevelKit {
  readonly foot: Footprint[] = [];
  readonly vehicles: Parked[] = [];
  /** Every ramp put down, for tools/flow.mjs: where its foot is, the way it is ridden, and whether it is ridden both ways. */
  readonly ramps: Ramp[] = [];
  /** Edges that throw him (Game.throwOffLip). */
  readonly lips: NonNullable<OfficeInterior['lips']> = [];
  readonly steel = new THREE.MeshStandardMaterial({ color: 0x9aa1a8, metalness: 0.78, roughness: 0.34 });
  private ticks: ((t: number, dt: number) => void)[] = [];

  /** Is this thing to be built? Nothing free-standing stands across the level's line (src/world/flow), and the tools can ask for the bare building. */
  wanted(x: number, z: number, yaw: number, w: number, l: number, y = 0): boolean { return lineClear(this.root.name, x, z, yaw, w, l, y); }
  onTick(f: (t: number, dt: number) => void): void { this.ticks.push(f); }
  private mark(x: number, z: number, w: number, d: number, yaw: number, rail = false): void { const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw)); this.foot.push({ x, z, w: w * c + d * s, d: w * s + d * c, rail }); }

  /** A box standing on `y`. */
  block(mat: Mat, x: number, z: number, sx: number, sy: number, sz: number, o: SolidOpts = {}): THREE.Mesh {
    const y = o.y ?? 0, yaw = o.yaw ?? 0, m = this.mesh(metreBox(sx, sy, sz), mat, x, y + sy / 2, z, { ry: yaw, cast: o.cast ?? true });
    if (o.collide ?? true) { this.box(x, y + sy / 2, z, sx / 2, sy / 2, sz / 2, yaw); if (o.map ?? (sy > 0.3 && y < 1)) this.mark(x, z, sx, sz, yaw); }
    return m;
  }
  /** Floor or deck: top at `y`. With `thick` it is solid. */
  floor(mat: Mat, x0: number, x1: number, z0: number, z1: number, y = 0, thick = 0): void {
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    if (thick) { this.block(mat, cx, cz, x1 - x0, thick, z1 - z0, { y: y - thick, map: false }); return; }
    const m = new THREE.Mesh(metrePlane(x1 - x0, z1 - z0), mat); m.rotation.x = -Math.PI / 2; m.position.set(cx, y + 0.002, cz); m.receiveShadow = true; this.add(m);
  }
  /** Any solid with a side view, facing `yaw`. */
  prism(mat: Mat, profile: P2[], width: number, x: number, z: number, yaw = 0, o: SolidOpts = {}): THREE.Mesh {
    const g = prismGeo(profile, width), m = this.mesh(g, mat, x, o.y ?? 0, z, { ry: yaw, cast: o.cast ?? true });
    if (o.collide ?? true) { const w = g.clone().applyMatrix4(new THREE.Matrix4().makeRotationY(yaw).setPosition(x, o.y ?? 0, z)), v = w.getAttribute('position').array as Float32Array; this.trimesh({ vertices: v, indices: new Uint32Array(v.length / 3).map((_, i) => i) }); w.dispose();
      const a = profile.map((p) => p[0]), lo = Math.min(...a), hi = Math.max(...a), c = (lo + hi) / 2; if (o.map ?? true) this.mark(x + Math.sin(yaw) * c, z + Math.cos(yaw) * c, width, hi - lo, yaw); }
    return m;
  }
  /** Point `along` metres down a heading, `side` metres to its left. */
  static at(x: number, z: number, yaw: number, along: number, side = 0): P2 { return [x + Math.sin(yaw) * along + Math.cos(yaw) * side, z + Math.cos(yaw) * along - Math.sin(yaw) * side]; }

  tube(mat: Mat, a: V3, b: V3, r = 0.045, seg = 8): THREE.Mesh {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), l = A.distanceTo(B), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, l, seg), mat);
    m.position.copy(A).add(B).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize()); m.castShadow = true; m.receiveShadow = true; this.add(m); return m;
  }
  bend(mat: Mat, pts: V3[], r = 0.045, seg = 8, n = 0): THREE.Mesh { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.3), n || pts.length * 5, r, seg, false), mat); m.castShadow = true; m.receiveShadow = true; this.add(m); return m; }

  /** A round rail on posts, ground on top. Heights are the rail's own; posts go down to `ground`. */
  grindRail(mat: Mat, a: V3, b: V3, o: { ground?: number | ((x: number, z: number) => number); every?: number; r?: number; mid?: boolean } = {}): void {
    if (!this.wanted((a[0] + b[0]) / 2, (a[2] + b[2]) / 2, Math.atan2(b[0] - a[0], b[2] - a[2]), 0.2, Math.hypot(b[0] - a[0], b[2] - a[2]), (a[1] + b[1]) / 2 - 0.7)) return;
    const r = o.r ?? 0.05, A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), l = A.distanceTo(B), n = Math.max(1, Math.round(l / (o.every ?? 2.6))), gy = typeof o.ground === 'function' ? o.ground : () => (o.ground as number) ?? 0;
    this.tube(mat, a, b, r, 10);
    for (let i = 0; i <= n; i++) { const t = l > 1.2 ? 0.25 / l + (1 - 0.5 / l) * (i / n) : i / n, p = A.clone().lerp(B, t), g = gy(p.x, p.z); this.tube(mat, [p.x, g, p.z], [p.x, p.y, p.z], r * 0.72); this.mesh(new THREE.CylinderGeometry(r * 2.1, r * 2.3, 0.03, 10), mat, p.x, g + 0.015, p.z); }
    if (o.mid) this.tube(mat, [a[0], a[1] - 0.45, a[2]], [b[0], b[1] - 0.45, b[2]], r * 0.6);
    this.rail([a[0], a[1] + r, a[2]], [b[0], b[1] + r, b[2]]); this.foot.push({ x: (a[0] + b[0]) / 2, z: (a[2] + b[2]) / 2, w: Math.max(0.3, Math.abs(a[0] - b[0])), d: Math.max(0.3, Math.abs(a[2] - b[2])), rail: true });
  }
  /** A ledge from a to b: solid, a steel angle on the edges you grind, both long edges ground (one line down the middle if it is narrow). */
  ledge(mat: Mat, a: P2, b: P2, w: number, h: number, o: { y?: number; edge?: Mat | null; cap?: Mat; capH?: number } = {}): void {
    const y = o.y ?? 0, l = Math.hypot(b[0] - a[0], b[1] - a[1]), yaw = Math.atan2(b[0] - a[0], b[1] - a[1]), cx = (a[0] + b[0]) / 2, cz = (a[1] + b[1]) / 2, ch = o.cap ? o.capH ?? 0.08 : 0;
    this.block(mat, cx, cz, w - (o.cap ? 0.08 : 0), h - ch, l - (o.cap ? 0.08 : 0), { y, yaw, collide: false }); if (o.cap) this.block(o.cap, cx, cz, w, ch, l, { y: y + h - ch, yaw, collide: false });
    this.box(cx, y + h / 2, cz, w / 2, h / 2, l / 2, yaw); this.mark(cx, cz, w, l, yaw, true);
    const lines = w < 0.7 ? [0] : [-w / 2, w / 2], e = o.edge === null ? null : o.edge ?? this.steel;
    for (const s of lines) { const p = PlaceKit.at(cx, cz, yaw, -l / 2 + 0.03, s), q = PlaceKit.at(cx, cz, yaw, l / 2 - 0.03, s); this.rail([p[0], y + h + 0.03, p[1]], [q[0], y + h + 0.03, q[1]]); if (e && w >= 0.7) this.block(e, ...(PlaceKit.at(cx, cz, yaw, 0, s * 0.997) as P2), 0.05, 0.05, l - 0.02, { y: y + h - 0.042, yaw, collide: false }); }
    if (e && w < 0.7) for (const s of [-w / 2, w / 2]) this.block(e, ...(PlaceKit.at(cx, cz, yaw, 0, s) as P2), 0.03, 0.05, l - 0.02, { y: y + h - 0.044, yaw, collide: false });
  }
  /** Kicker rising along `yaw`, with a back to roll down: a wall there stopped everybody who came the other way. */
  kicker(mat: Mat, x: number, z: number, yaw: number, w: number, run: number, h: number, o: SolidOpts & { lip?: Mat } = {}): void {
    if (!this.wanted(x, z, yaw, w, run, o.y)) return; const y = o.y ?? 0; this.ramps.push({ x: x - Math.sin(yaw) * run / 2, y, z: z - Math.cos(yaw) * run / 2, yaw, w, h, kind: 'kicker' }); this.prism(mat, [[-run / 2, 0], [run / 2, h], [run / 2 + h * 1.5, 0]], w, x, z, yaw, o); { const e = PlaceKit.at(x, z, yaw, run / 2); this.lips.push({ x: e[0], y: y + h, z: e[1], yaw, w, up: 7.6 + 1.8 * h }); } const p = PlaceKit.at(x, z, yaw, run / 2 - 0.03, -w / 2), q = PlaceKit.at(x, z, yaw, run / 2 - 0.03, w / 2);
    this.tube(o.lip ?? this.steel, [p[0], y + h, p[1]], [q[0], y + h, q[1]], 0.03); if (o.rail ?? h > 0.5) this.rail([p[0], y + h + 0.05, p[1]], [q[0], y + h + 0.05, q[1]]);
  }
  /** Up, over and down: banks either side of a table. */
  hump(mat: Mat, x: number, z: number, yaw: number, w: number, top: number, run: number, h: number, o: SolidOpts & { edges?: boolean } = {}): void {
    if (!this.wanted(x, z, yaw, w, top + 2 * run, o.y)) return; const t = top / 2; for (const s of [0, Math.PI]) this.lips.push({ x: x + Math.sin(yaw + s) * t, y: (o.y ?? 0) + h, z: z + Math.cos(yaw + s) * t, yaw: yaw + s, w, up: 7.2 + h }); for (const s of [0, Math.PI]) this.ramps.push({ x: x - Math.sin(yaw + s) * (t + run), y: o.y ?? 0, z: z - Math.cos(yaw + s) * (t + run), yaw: yaw + s, w, h, kind: 'hump' }); this.prism(mat, [[-t - run, 0], [-t, h], [t, h], [t + run, 0]], w, x, z, yaw, o); const y = o.y ?? 0;
    if (o.edges ?? true) for (const s of [-t, t]) { const p = PlaceKit.at(x, z, yaw, s, -w / 2), q = PlaceKit.at(x, z, yaw, s, w / 2); this.tube(this.steel, [p[0], y + h, p[1]], [q[0], y + h, q[1]], 0.03); }
  }
  /** Free-standing quarter pipe: ride along `yaw` and up. (x, z) is the foot of the curve. */
  quarter(mat: Mat, x: number, z: number, yaw: number, w: number, h: number, d: number, deck = 1.2, o: SolidOpts & { coping?: Mat } = {}): void {
    const y = o.y ?? 0; this.ramps.push({ x, y, z, yaw, w, h, kind: 'quarter' }); const g = prismGeo(quarterProfile(h, d, deck), w); g.dispose(); const m = this.prism(mat, quarterProfile(h, d, deck), w, x, z, yaw, o); smoothCurve(m.geometry, h);
    const p = PlaceKit.at(x, z, yaw, d, -w / 2), q = PlaceKit.at(x, z, yaw, d, w / 2); this.tube(o.coping ?? this.steel, [p[0], y + h + 0.02, p[1]], [q[0], y + h + 0.02, q[1]], 0.05, 10); this.rail([p[0], y + h + 0.07, p[1]], [q[0], y + h + 0.07, q[1]]);
  }
  /** Walls nobody sees. */
  fence(x0: number, x1: number, z0: number, z1: number, h = 14): void { const t = 0.5, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; this.box(x0 - t, h / 2, cz, t, h / 2, (z1 - z0) / 2 + 1); this.box(x1 + t, h / 2, cz, t, h / 2, (z1 - z0) / 2 + 1); this.box(cx, h / 2, z0 - t, (x1 - x0) / 2 + 1, h / 2, t); this.box(cx, h / 2, z1 + t, (x1 - x0) / 2 + 1, h / 2, t); }

  /** Paint on the ground: `draw` works in metres, x to the right, z down the canvas from z0. */
  paint(x0: number, x1: number, z0: number, z1: number, ppm: number, draw: (g: CanvasRenderingContext2D) => void, o: { y?: number; opacity?: number; rough?: number } = {}): void {
    const w = x1 - x0, d = z1 - z0, t = canvasTex(Math.round(w * ppm), Math.round(d * ppm), (g) => { g.scale(ppm, ppm); g.translate(-x0, -z0); draw(g); }); t.anisotropy = 8;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ map: t, transparent: true, opacity: o.opacity ?? 1, roughness: o.rough ?? 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.geometry.setAttribute('uv1', m.geometry.getAttribute('uv')); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, (o.y ?? 0) + 0.008, (z0 + z1) / 2); m.receiveShadow = true; m.renderOrder = 1; this.addLoose(m);
  }
  /** A board with something painted on it, facing `yaw`. */
  board(w: number, h: number, x: number, y: number, z: number, yaw: number, ppm: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, o: { glow?: number; back?: boolean; rough?: number; alpha?: boolean } = {}): THREE.Mesh {
    const t = canvasTex(Math.round(w * ppm), Math.round(h * ppm), (g) => { g.scale(ppm, ppm); draw(g, w, h); }); t.anisotropy = 8;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: o.rough ?? 0.6, ...(o.glow ? { emissive: 0xffffff, emissiveMap: t, emissiveIntensity: o.glow } : {}), ...(o.alpha ? { transparent: true, depthWrite: false } : {}), side: o.back ? THREE.DoubleSide : THREE.FrontSide }));
    m.geometry.setAttribute('uv1', m.geometry.getAttribute('uv')); m.position.set(x, y, z); m.rotation.y = yaw; m.receiveShadow = true; this.addLoose(m); return m;
  }
  /** Something that shines without lighting anything itself. */
  glow(color: number, power: number, sx: number, sy: number, sz: number, x: number, y: number, z: number, yaw = 0): void { const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), glowMat(color, power)); m.position.set(x, y, z); m.rotation.y = yaw; this.add(m); }
  /** A lamp post with an arm, its light included. */
  lampPost(x: number, z: number, yaw: number, o: { h?: number; arm?: number; color?: number; power?: number; reach?: number; mat?: Mat; twin?: boolean; y?: number } = {}): void {
    const h = o.h ?? 7.5, y = o.y ?? 0, mat = o.mat ?? POST(), c = o.color ?? 0xffd9a0;
    this.mesh(new THREE.CylinderGeometry(0.06, 0.11, h, 10), mat, x, y + h / 2, z, { cast: true }); this.mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.5, 10), mat, x, y + 0.25, z, { cast: true }); this.box(x, y + h / 2, z, 0.14, h / 2, 0.14);
    for (const s of o.twin ? [0, Math.PI] : [0]) { const a = o.arm ?? 1.6, [ex, ez] = PlaceKit.at(x, z, yaw + s, a), [mx, mz] = PlaceKit.at(x, z, yaw + s, a * 0.45); this.bend(mat, [[x, y + h - 0.35, z], [mx, y + h + 0.12, mz], [ex, y + h + 0.18, ez]], 0.045);
      this.mesh(metreBox(0.34, 0.1, 0.78), mat, ex, y + h + 0.17, ez, { ry: yaw + s, cast: true }); const g = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.03, 0.62), glowMat(c, 5)); g.position.set(ex, y + h + 0.11, ez); g.rotation.y = yaw + s; this.add(g); this.light(ex, y + h - 0.15, ez, c, o.power ?? 26, o.reach ?? 20); }
  }

  /** Park something, and give it a shape to be ridden over. */
  park(p: Parked, o: { collide?: boolean; grind?: boolean } = {}): void {
    if (!this.wanted(p.x, p.z, p.yaw ?? 0, 2, 4.8, p.y)) return; this.vehicles.push(p); const pr = VEHICLE_PROFILE[p.kind as 'sedan']; if (!pr || o.collide === false) return;
    const [, w, h] = VEHICLE_SIZE[p.kind as 'sedan'], yaw = p.yaw ?? 0, y = p.y ?? 0, g = prismGeo(pr, w - 0.08).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(p.x, y, p.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(p.pitch ?? 0, yaw, 0, 'YXZ')), new THREE.Vector3(1, 1, 1))), v = g.getAttribute('position').array as Float32Array;
    this.trimesh({ vertices: v, indices: new Uint32Array(v.length / 3).map((_, i) => i) }); g.dispose(); this.mark(p.x, p.z, w, pr[0][0] * 2, yaw);
    if (o.grind ?? !p.pitch) { const roof = pr.filter((q) => q[1] > h - 0.12).map((q) => q[0]); for (const s of [-w / 2 + 0.16, w / 2 - 0.16]) { const a = PlaceKit.at(p.x, p.z, yaw, Math.max(...roof), s), b = PlaceKit.at(p.x, p.z, yaw, Math.min(...roof), s); if (h < 2.0) this.rail([a[0], y + h - 0.02, a[1]], [b[0], y + h - 0.02, b[1]]); } }
  }

  graft(from: PlaceKit, x: number, y: number, z: number, yaw: number): void {
    super.graft(from, x, y, z, yaw); const at = (a: number, b: number): P2 => [x + Math.cos(yaw) * a + Math.sin(yaw) * b, z - Math.sin(yaw) * a + Math.cos(yaw) * b];
    for (const v of from.vehicles) { const [a, b] = at(v.x, v.z); this.vehicles.push({ ...v, x: a, z: b, y: (v.y ?? 0) + y, yaw: (v.yaw ?? 0) + yaw }); }
    for (const f of from.foot) { const [a, b] = at(f.x, f.z), c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw)); this.foot.push({ x: a, z: b, w: f.w * c + f.d * s, d: f.w * s + f.d * c, rail: f.rail }); }
    this.ticks.push(...from.ticks);
  }

  done(size: { width: number; depth: number; height: number }, groundHalf: number, ceilingCutY = Infinity): OfficeInterior {
    if (this.vehicles.length) this.addLoose(parkFleet(this.vehicles));
    const out = this.finish(size, groundHalf, ceilingCutY); if (this.ticks.length) { const f = this.ticks; let was = 0; out.tick = (t) => { const dt = Math.min(0.1, Math.max(0, t - was)); was = t; for (const g of f) g(t, dt); }; } out.ramps = this.ramps; out.lips = this.lips; return out;
  }
}
/** Normals of a quarter pipe's curve, worked out from the curve and not from its facets. */
function smoothCurve(g: THREE.BufferGeometry, h: number): void {
  const p = g.getAttribute('position') as THREE.BufferAttribute, n = g.getAttribute('normal') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { if (Math.abs(n.getX(i)) > 0.5 || n.getY(i) > 0.9999 && p.getY(i) > h - 1e-4 || n.getZ(i) > 0.5 || n.getY(i) < -0.5) continue; const c = 1 - p.getY(i) / h, s = Math.sqrt(Math.max(0, 1 - c * c)); n.setXYZ(i, 0, c, -s); }
}
const glows = new Map<string, THREE.MeshStandardMaterial>();
export function glowMat(color: number, power: number): THREE.MeshStandardMaterial { const k = `${color}|${power}`; let m = glows.get(k); if (!m) glows.set(k, (m = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: color, emissiveIntensity: power, roughness: 0.5 }))); return m; }
let post: THREE.MeshStandardMaterial | null = null;
const POST = () => (post ??= new THREE.MeshStandardMaterial({ color: 0x4b5157, metalness: 0.55, roughness: 0.5 }));
export const mat = (id: Parameters<typeof MaterialLibrary.get>[0], color: number, repeat: P2 = [1, 1], o: { roughness?: number; metalness?: number } = {}) => MaterialLibrary.get(id, { repeat, color, ...o });
export const plain = (color: number, roughness = 0.7, metalness = 0) => { const k = `p${color}|${roughness}|${metalness}`; let m = glows.get(k); if (!m) glows.set(k, (m = new THREE.MeshStandardMaterial({ color, roughness, metalness }))); return m; };

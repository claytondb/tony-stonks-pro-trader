/**
 * ROOFTOP RUN (story chapter 8): one city block, seen from on top of it, as the lights come on. Heights in metres:
 *
 *   z=+42   garden 3.0          │ north court │     HELIPAD 2.0 (+0.8)
 *           x -38..-16          │ 0.35        │     x 10..38
 *   z=+14  ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~ east court 0.5 ~~
 *           laundry 1.6         ~   plant 2.4 (skylights, chillers)     ~ printers 2.4
 *           x -38..-20          ~   x -12..14                           ~ x 20..38
 *   z=-20  ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~
 *   z=-42                       start 3.0, x -16..15
 *
 * The flat roofs are islands; ~ is the seamed skin stretched between them, so there is no edge to fall off and no wall to meet.
 * Parapets are ledges, ducts are ledges, the glass pyramids are ramps. The street is a hundred and fifty feet down and out of reach.
 */
import * as THREE from 'three';
import { layTerrain, type Height } from './Terrain';
import { PlaceKit, plain, mat, glowMat, metreBox, type P2 } from './PlaceKit';
import { roofFelt, decking, boards } from '../materials/GroundSurfaces';
import { galvanised } from '../materials/FloorSurfaces';
import { painted } from './Railway';
import { Greenery } from './Foliage';
import { helicopter } from './Fleet';
import { cityRing, towers } from './Skyline';
import { mulberry32, type V3 } from './LevelKit';
import type { Footprint } from './LevelRegistry';
import type { OfficeInterior } from './OfficeLevel';

const HX = 38, HZ = 42, A = 3.0, B = 1.6, C = 2.4, D = 2.4, E = 3.0, F = 2.0, PAD: P2 = [24.5, 31];
export const ROOFS = {
  spawn: { position: [-3, A + 0.7, -37] as V3, rotationDeg: 0 },
  letters: [[-2, A + 0.7, -17], [-18, 2.6, -25], [1, C + 1.6, 0], [29, D + 1.6, -17], [-27, E + 0.9, 31], [17.4, F + 1.0, 22]] as V3[],
  hidden: [-35.4, E + 2.2, 39.4] as V3,
  plants: [[-20.6, E, 18], [-30.6, E, 18.4], [-20.4, E, 36], [-33.6, E, 27], [-27, E, 38.4], [-36, B, -26]] as V3[],
  exit: { center: [PAD[0] - 4.4, F + 1.6, PAD[1] - 1] as V3, radius: 3.0, height: 6 },
  gaps: [
    { id: 'leap_west', name: 'Buying LEAPS', bonus: 400, from: [-15, A + 0.7, -25] as V3, to: [-22, B + 0.7, -25] as V3, radius: 3.8 },
    { id: 'leap_east', name: 'Golden Cross', bonus: 450, from: [14, A + 0.7, -27] as V3, to: [21.6, D + 0.7, -27] as V3, radius: 3.8 },
    { id: 'alley_gap', name: 'Mind The Spread', bonus: 400, from: [6, A + 0.7, -21] as V3, to: [6, C + 0.7, -12.4] as V3, radius: 3.6 },
    { id: 'pyramid_gap', name: 'New All-Time High', bonus: 500, from: [1, C + 1.6, -5.4] as V3, to: [1, C + 1.6, 5.4] as V3, radius: 4.4 },
  ],
  beats: [[[-24, B, -8], [-24, B, -26]], [[4, C, 9], [-8, C, 9]], [[26, D, -8], [34, D, -28]], [[-3, 0.35, 24], [-3, 0.35, 31]], [[14, F, 24], [14, F, 38]]] as [V3, V3][],
};
/** The flat roofs: x0, x1, z0, z1, height. */
const FLATS: [number, number, number, number, number][] = [[-16, 15, -HZ, -20, A], [-HX, -20, -HZ, 4, B], [-12, 14, -14, 12, C], [20, HX, -HZ, -2, D], [-HX, -16, 14, HZ, E], [10, HX, 18, HZ, F]];
/** The two courts between them: x, z, radius, height. */
const COURTS: [number, number, number, number][] = [[-3, 27, 5.5, 0.35], [26.5, 8, 3.2, 0.5]];
/**
 * Between the flat roofs there used to be an alley three metres down: come off a roof and that was the run over. Now one seamed skin is
 * stretched from every edge to every other, dished in two places, and the whole block is somewhere to ride. Worked out by letting each
 * point settle to the average of its neighbours, which is what a stretched skin does.
 */
const skin: Height = (() => {
  const S = 1, nx = 2 * HX / S + 1, nz = 2 * HZ / S + 1, h = new Float32Array(nx * nz).fill(1.6), fixed = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = -HX + i * S, z = -HZ + j * S, f = FLATS.find((q) => x >= q[0] && x <= q[1] && z >= q[2] && z <= q[3]), c = COURTS.find((q) => Math.hypot(x - q[0], z - q[1]) <= q[2]), v = f ? f[4] : c ? c[3] : null; if (v !== null) { h[j * nx + i] = v; fixed[j * nx + i] = 1; } }
  for (let n = 0; n < 500; n++) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const q = j * nx + i; if (fixed[q]) continue; const a = i ? q - 1 : q + 1, b = i < nx - 1 ? q + 1 : q - 1, c = j ? q - nx : q + nx, d = j < nz - 1 ? q + nx : q - nx; h[q] += 1.5 * ((h[a] + h[b] + h[c] + h[d]) / 4 - h[q]); }
  return (x, z) => { const u = Math.min(nx - 1.001, Math.max(0, (x + HX) / S)), v = Math.min(nz - 1.001, Math.max(0, (z + HZ) / S)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, q = j * nx + i; return (h[q] * (1 - a) + h[q + 1] * a) * (1 - b) + (h[q + nx] * (1 - a) + h[q + nx + 1] * a) * b; };
})();
let foot: Footprint[] = [];
export const roofFootprints = () => foot;

export function buildRooftops(): OfficeInterior {
  const k = new PlaceKit('rooftops'), g = new Greenery(808), r = mulberry32(31);
  const felt = roofFelt(0x92908c), felt2 = roofFelt(0xa39c8e), felt3 = roofFelt(0x85888c), brick = mat('brick', 0xa06a54, [0.9, 0.9]), pale = mat('concreteFloor', 0xb9b2a2, [0.6, 0.6]), cap = mat('concreteFloor', 0xd2cbbb, [0.8, 0.8]), duct = galvanised(), dark = plain(0x25282d, 0.65, 0.3), steel = k.steel, wood = decking(0xa07c58), green = plain(0x4f7a6a, 0.6, 0.3), white = plain(0xe8e4d8, 0.6);

  // ---- the low roof, and the building under it ------------------------------------------------------------------------------
  layTerrain(k, felt3 as THREE.MeshStandardMaterial, (x, z) => skin(x, z) - (FLATS.some((q) => x > q[0] + 0.4 && x < q[1] - 0.4 && z > q[2] + 0.4 && z < q[3] - 0.4) ? 0.12 : 0.015), -HX, HX, -HZ, HZ, 1, (x, z, y, sl) => { const d = 0.92 + 0.08 * Math.sin(x * 2.1) * Math.sin(z * 1.7) - 0.22 * Math.min(1, sl) + 0.03 * y; return [d * 1.04, d, d * 0.95]; }); towers(k, [{ x: 0, z: 0, w: 2 * HX + 1.2, d: 2 * HZ + 1.2, h: 46, y: -46.05, kind: 2, bare: true }], { lit: 0.45, glow: 1.2 });
  const roof = (x0: number, x1: number, z0: number, z1: number, y: number, top: THREE.Material, side: THREE.Material) => { const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; k.block(side, cx, cz, x1 - x0, y - 0.04, z1 - z0, { collide: false }); k.block(top, cx, cz, x1 - x0 + 0.06, 0.05, z1 - z0 + 0.06, { y: y - 0.05, collide: false }); k.box(cx, y / 2, cz, (x1 - x0) / 2, y / 2, (z1 - z0) / 2); k.foot.push({ x: cx, z: cz, w: x1 - x0, d: z1 - z0, rail: false }); for (const [a, b, c, d] of [[x0, z0, x1, z0], [x0, z1, x1, z1], [x0, z0, x0, z1], [x1, z0, x1, z1]]) k.block(steel, (a + c) / 2, (b + d) / 2, Math.abs(c - a) + 0.1, 0.1, Math.abs(d - b) + 0.1, { y: y - 0.12, collide: false }); };
  FLATS.forEach(([x0, x1, z0, z1, y], i) => roof(x0, x1, z0, z1, y, [felt, felt2, felt, felt2, wood, felt][i], [brick, pale, pale, brick, brick, pale][i]));
  // Parapets: every one a ledge.
  const wall = (a: P2, b: P2, y: number, h = 0.45) => k.ledge(brick, a, b, 0.42, h, { y, cap, capH: 0.1, edge: null }); const S = 0.21;
  wall([-15.4, -HZ + S], [-7, -HZ + S], A); wall([1, -HZ + S], [14.6, -HZ + S], A); wall([-HX + S, -29.6], [-HX + S, -17], B); wall([-HX + S, -15.4], [-HX + S, 3.6], B); wall([HX - S, -33.6], [HX - S, -19], D); wall([HX - S, -17], [HX - S, -2.4], D);
  wall([-HX + S, 14.4], [-HX + S, 28], E); wall([-37.6, HZ - S], [-24, HZ - S], E); wall([-22.4, HZ - S], [-16.4, HZ - S], E); wall([HX - S, 18.4], [HX - S, 41.6], F); wall([10.4, HZ - S], [37.6, HZ - S], F);
  for (const [a, b] of [[[-HX + S, -41.6], [-32, -41.6]], [[-22, -41.6], [-20.6, -41.6]], [[-HX + S, -41.4], [-HX + S, -30.4]], [[20.4, -HZ + S], [37.6, -HZ + S]], [[HX - S, -41.4], [HX - S, -34.4]], [[HX - S, -1.6], [HX - S, 7.6]], [[HX - S, 8.4], [HX - S, 17.6]], [[-15.6, HZ - S], [-9, HZ - S]], [[3, HZ - S], [9.6, HZ - S]], [[-HX + S, 4.4], [-HX + S, 13.6]]] as [P2, P2][]) wall(a, b, Math.min(skin(...a), skin(...b)) - 0.05, 0.5 + Math.abs(skin(...a) - skin(...b)));
  k.fence(-HX, HX, -HZ, HZ, 20); // a rail above the parapets, for the look of the thing
  for (const s of [-1, 1]) { k.tube(steel, [s * (HX - 0.1), 4.1, -HZ], [s * (HX - 0.1), 4.1, HZ], 0.02, 5); }

  // ---- things to turn on, against the outside walls ------------------------------------------------------------------------------
  const ply = mat('deskLaminate', 0xb9a283, [1, 1]); k.quarter(ply, -3, HZ - 3.4, 0, 11, 1.7, 2.4, 0.9, { y: skin(-3, HZ - 3) - 0.1 }); k.quarter(ply, -27, -HZ + 3.6, Math.PI, 9, 1.6, 2.3, 0.9, { y: B });
  k.quarter(ply, HX - 3.6, -18, Math.PI / 2, 9, 1.5, 2.2, 0.9, { y: D });

  // ---- skylights, ducts, chillers --------------------------------------------------------------------------------------------------
  const pyramid = (x: number, z: number, y: number, R: number, h: number) => { const c = new THREE.ConeGeometry(R * 1.414, h, 4, 1, true); c.rotateY(Math.PI / 4); const s = c.toNonIndexed(); s.computeVertexNormals(); s.setAttribute('uv1', s.getAttribute('uv')); k.mesh(s, new THREE.MeshStandardMaterial({ color: 0x2a3a3c, emissive: 0xffa84a, emissiveIntensity: 0.42, roughness: 0.12, metalness: 0 }), x, y + h / 2 + 0.12, z); const p = (a: number, b: number, t: number): V3 => [x + a * R * (1 - t), y + 0.13 + h * t, z + b * R * (1 - t)]; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.tube(dark, p(a, b, 0), p(a, b, 1), 0.05, 6); for (const t of [0, 0.34, 0.67]) for (const [a, b, c2, d] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) k.tube(dark, p(a, b, t), p(c2, d, t), t ? 0.03 : 0.06, 6); for (const q of [-0.4, 0, 0.4]) for (const [a, b, m, n] of [[q, -1, q, 0], [q, 1, q, 0], [-1, q, 0, q], [1, q, 0, q]]) { const u = 1 - Math.abs(q); void m; void n; k.tube(dark, p(a, b, 0), [x + (Math.abs(a) === 1 ? a * R * (1 - u) : a * R), y + 0.13 + h * u, z + (Math.abs(b) === 1 ? b * R * (1 - u) : b * R)], 0.022, 5); } k.block(pale, x, z, R * 2 + 0.3, 0.13, R * 2 + 0.3, { y, collide: false }); const v = new Float32Array([x - R - .15, y, z - R - .15, x + R + .15, y, z - R - .15, x + R + .15, y, z + R + .15, x - R - .15, y, z + R + .15, x, y + h + 0.14, z]); k.trimesh({ vertices: v, indices: new Uint32Array([0, 4, 1, 1, 4, 2, 2, 4, 3, 3, 4, 0]) }); k.foot.push({ x, z, w: 2 * R, d: 2 * R, rail: false }); k.light(x, y + h + 1.2, z, 0xffb45e, 3, 10); };
  pyramid(1, -5, C, 2.9, 1.15); pyramid(1, 5, C, 2.9, 1.15); pyramid(-29, -20, B, 2.6, 1.05); pyramid(28, -26.6, D, 2.4, 1.0);
  const run = (a: P2, b: P2, y: number, h = 0.72, w = 0.8) => { k.ledge(duct, a, b, w, h - 0.12, { y: y + 0.12, edge: null }); const l = Math.hypot(b[0] - a[0], b[1] - a[1]), yaw = Math.atan2(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 1.5); for (let i = 0; i <= n; i++) { const p = PlaceKit.at(a[0], a[1], yaw, (i / n) * l); k.block(steel, p[0], p[1], w + 0.06, h - 0.1, 0.05, { y: y + 0.11, yaw, collide: false }); if (i % 2) k.block(dark, p[0], p[1], w + 0.1, 0.13, 0.08, { y, yaw, collide: false }); } };
  run([-8.6, -11], [-8.6, -1], C); run([8.6, -8.4], [8.6, 3.4], C); run([-10, -38], [-10, -29], A); run([6.4, -39], [6.4, -31], A); run([-24, -12], [-24, 0], B); run([25, -20], [25, -8], D); run([14.4, 38.6], [21, 38.6], F, 0.6);
  const chiller = (x: number, z: number, y: number, yaw = 0) => { const m = plain(0xb6b9b6, 0.55, 0.35); k.block(m, x, z, 2.4, 1.5, 3.4, { y: y + 0.15, yaw }); k.block(dark, x, z, 2.2, 0.15, 3.2, { y, yaw, collide: false }); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) k.block(dark, ...(PlaceKit.at(x, z, yaw, 0, s * 1.205) as P2), 0.02, 0.07, 3.0, { y: y + 0.45 + i * 0.2, yaw, collide: false }); for (const q of [-0.85, 0.85]) { const p = PlaceKit.at(x, z, yaw, q), f = new THREE.Group(); k.mesh(new THREE.CylinderGeometry(0.66, 0.66, 0.2, 22, 1, true), dark, p[0], y + 1.74, p[1], { cast: true }); k.mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.02, 22), plain(0x121416, 0.9), p[0], y + 1.66, p[1]); for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(metreBox(0.16, 0.02, 0.58), steel); b.position.set(Math.sin(i * 1.571) * 0.3, 0, Math.cos(i * 1.571) * 0.3); b.rotation.set(0.0, i * 1.571, 0.32); f.add(b); } f.position.set(p[0], y + 1.76, p[1]); k.addLoose(f); const v = 5 + r() * 3; k.onTick((t) => { f.rotation.y = t * v; }); } };
  chiller(-6, 8.4, C, 1.571); chiller(10.6, -11, C, 1.571); chiller(35.6, -6.4, D); chiller(-35.6, -8, B); chiller(11.4, -38.6, A, 1.571);

  // ---- stairheads, tanks, masts, washing --------------------------------------------------------------------------------------------------
  const head = (x: number, z: number, y: number, yaw: number) => { k.block(brick, x, z, 2.8, 2.5, 3.4, { y, yaw }); k.block(cap, x, z, 3.1, 0.14, 3.7, { y: y + 2.5, yaw, collide: false }); const p = PlaceKit.at(x, z, yaw, 1.72); k.block(plain(0x4a5a64, 0.5, 0.3), p[0], p[1], 1.0, 2.05, 0.06, { y, yaw, collide: false }); const q = PlaceKit.at(x, z, yaw, 1.8); k.glow(0xffdca0, 6, 0.3, 0.14, 0.12, q[0], y + 2.28, q[1], yaw); const l = PlaceKit.at(x, z, yaw, 2.8); k.light(l[0], y + 2.2, l[1], 0xffd79a, 6, 11); }; head(-3, -40, A, 0); head(-36, -1, B, Math.PI / 2); head(33.6, -31.4, D, -Math.PI / 2); head(-18, 40, E, Math.PI);
  const tank = (x: number, z: number, y: number, h = 3.4, R = 1.7) => { const w = boards(0x8a6a4a, 0.2, { fence: true, wear: 0.5 }); for (const a of [0.785, 2.356, 3.927, 5.498]) { k.tube(dark, [x + Math.cos(a) * R * 0.85, y, z + Math.sin(a) * R * 0.85], [x + Math.cos(a) * R * 0.8, y + h, z + Math.sin(a) * R * 0.8], 0.09); k.box(x + Math.cos(a) * R * 0.85, y + 1, z + Math.sin(a) * R * 0.85, 0.12, 1, 0.12); k.tube(dark, [x + Math.cos(a) * R * 0.85, y + 0.4, z + Math.sin(a) * R * 0.85], [x + Math.cos(a + 1.571) * R * 0.82, y + h - 0.3, z + Math.sin(a + 1.571) * R * 0.82], 0.035, 5); } const g2 = new THREE.CylinderGeometry(R, R, 3.2, 26); (g2.getAttribute('uv') as THREE.BufferAttribute).array.forEach((v, i, a) => { a[i] = v * (i % 2 ? 1.6 : 5); }); g2.setAttribute('uv1', g2.getAttribute('uv')); k.mesh(g2, w, x, y + h + 1.6, z, { cast: true }); for (const q of [0.4, 1.2, 2.0, 2.8]) { const t = new THREE.TorusGeometry(R + 0.01, 0.025, 5, 30); t.rotateX(Math.PI / 2); t.setAttribute('uv1', t.getAttribute('uv')); k.mesh(t, dark, x, y + h + q, z); } const c = new THREE.ConeGeometry(R + 0.2, 1.3, 26); c.setAttribute('uv1', c.getAttribute('uv')); k.mesh(c, plain(0x5b5148, 0.8), x, y + h + 3.85, z, { cast: true }); }; tank(-12.4, -36.6, A); tank(23.6, -30.4, D, 3.0); tank(-34.4, 36.4, E, 2.8, 1.6);
  for (const [x, z, y, h] of [[13, 9.4, C, 9], [36.6, 39.6, F, 11]]) { k.tube(steel, [x, y, z], [x, y + h, z], 0.05); for (const q of [0.4, 0.6, 0.8]) k.tube(steel, [x - 0.6, y + h * q, z], [x + 0.6, y + h * q, z], 0.02, 5); k.box(x, y + 1.2, z, 0.1, 1.2, 0.1); const m = new THREE.MeshStandardMaterial({ color: 0x300000, emissive: 0xff2010 }); const b = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), m); b.position.set(x, y + h + 0.1, z); k.addLoose(b); k.onTick((t) => { m.emissiveIntensity = (t * 0.7 + x) % 1 < 0.35 ? 9 : 0.3; }); }
  { const y = B, C2 = ['#d8d4c8', '#7a94b0', '#c25a4a', '#e8dca8', '#6a8a6a']; for (const z of [-15, -12.6]) { for (const x of [-35, -27]) { k.tube(white, [x, y, z], [x, y + 2.1, z], 0.04); k.box(x, y + 1, z, 0.07, 1, 0.07); } k.tube(white, [-35, y + 2.02, z], [-27, y + 2.02, z], 0.008, 4); for (let i = 0; i < 6; i++) { const w = 0.7 + r() * 0.5, h = 0.8 + r() * 0.5, m = k.block(plain(parseInt(C2[Math.floor(r() * 5)].slice(1), 16), 0.95), -34.2 + i * 1.25, z, w, h, 0.02, { y: y + 2.0 - h, collide: false }); m.rotation.x = (r() - 0.5) * 0.2; } } }

  // ---- the garden ------------------------------------------------------------------------------------------------------------------------------
  { const y = E; for (const [a, b] of [[[-36, 20], [-36, 26]], [[-32, 16], [-23, 16]], [[-24, 39.4], [-33, 39.4]]] as [P2, P2][]) { k.ledge(boards(0x7a5a3e, 0.2), a, b, 1.1, 0.55, { y, cap: wood, edge: null }); const n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.95); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; g.hedge(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 0.9, 0.6 + r() * 0.35, 0.75, { y: y + 0.42, round: 1, tint: r() < 0.3 ? 0xffd0c0 : 0xffffff }); } } for (const [x, z] of [[-20, 21], [-34, 31.6]]) { k.block(boards(0x7a5a3e, 0.2), x, z, 1.3, 0.8, 1.3, { y }); g.tree(x, z, 4.6, { y: y + 0.75, spread: 1.7, clear: 0.3 }); } k.ledge(wood, [-27, 28], [-27, 34], 1.0, 0.72, { y, edge: null }); for (const s of [-1, 1]) k.ledge(wood, [-27 + s * 1.1, 28.4], [-27 + s * 1.1, 33.6], 0.36, 0.42, { y, edge: null });
    const posts: V3[] = [[-37, y + 3, 15], [-26, y + 3, 15], [-17, y + 3, 15], [-17, y + 3, 28], [-17, y + 3, 41], [-28, y + 3, 41], [-37, y + 3, 41], [-37, y + 3, 28]]; for (const p of posts) { k.tube(dark, [p[0], y, p[2]], p, 0.035); k.box(p[0], y + 1.2, p[2], 0.08, 1.2, 0.08); } const bulb = glowMat(0xffd08a, 6), string = (a: V3, b: V3) => { const n = 11, pts: V3[] = []; for (let i = 0; i <= n; i++) { const t = i / n; pts.push([a[0] + (b[0] - a[0]) * t, a[1] - 1.0 * 4 * t * (1 - t) * 0.55, a[2] + (b[2] - a[2]) * t]); } k.bend(dark, pts, 0.008, 4, 22); for (let i = 1; i < n; i++) k.mesh(new THREE.SphereGeometry(0.055, 8, 6), bulb, pts[i][0], pts[i][1] - 0.07, pts[i][2]); }; string(posts[0], posts[3]); string(posts[7], posts[1]); string(posts[7], posts[5]); string(posts[3], posts[5]); string(posts[6], posts[3]); string(posts[1], posts[3]); string(posts[7], posts[4]); k.light(-27, y + 2.8, 22, 0xffc880, 6, 13); k.light(-27, y + 2.8, 34, 0xffc880, 6, 13); }

  // ---- the pad, and what is on it -------------------------------------------------------------------------------------------------------------------
  { const [x, z] = PAD, y = F, h = 0.8, c = new THREE.CylinderGeometry(6.6, 9.0, h, 8), top = new THREE.CircleGeometry(6.6, 8); c.rotateY(Math.PI / 8); const f = c.toNonIndexed(); f.computeVertexNormals(); f.setAttribute('uv1', f.getAttribute('uv')); k.mesh(f, pale, x, y + h / 2, z); const p = f.getAttribute('position'), v = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) v.set([p.getX(i) + x, p.getY(i) + y + h / 2, p.getZ(i) + z], i * 3); k.trimesh({ vertices: v, indices: new Uint32Array(p.count).map((_, i) => i) }); k.foot.push({ x, z, w: 15, d: 15, rail: false }); void top;
    k.paint(x - 6.4, x + 6.4, z - 6.4, z + 6.4, 60, (q) => { q.translate(x, z); q.beginPath(); for (let i = 0; i < 8; i++) { const a = i * 0.7854 + 0.3927; q[i ? 'lineTo' : 'moveTo'](Math.cos(a) * 6.35, Math.sin(a) * 6.35); } q.closePath(); q.fillStyle = '#3d5a50'; q.fill(); q.strokeStyle = '#f0ead8'; q.lineWidth = 0.22; q.beginPath(); q.arc(0, 0, 4.9, 0, 7); q.stroke(); q.strokeStyle = '#f2c230'; q.beginPath(); q.arc(0, 0, 5.6, 0, 7); q.stroke(); q.fillStyle = '#f0ead8'; q.fillRect(-1.9, -2.4, 0.7, 4.8); q.fillRect(1.2, -2.4, 0.7, 4.8); q.fillRect(-1.9, -0.35, 3.8, 0.7); }, { y: y + h, rough: 0.75 });
    for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; k.mesh(new THREE.SphereGeometry(0.09, 10, 6), glowMat(i % 4 ? 0x46ff8a : 0xffd23e, 6), x + Math.cos(a) * 6.0, y + h + 0.04, z + Math.sin(a) * 6.0); } const h2 = helicopter(0xc23b2b), yaw = -0.6; h2.group.position.set(x, y + h, z); h2.group.rotation.y = yaw; k.addLoose(h2.group); k.onTick((t) => h2.spin(t, 0.85)); k.box(x, y + h + 1.2, z, 0.95, 1.2, 1.9, yaw); { const t = PlaceKit.at(x, z, yaw, -3.6); k.box(t[0], y + h + 2.0, t[1], 0.25, 0.4, 1.9, yaw); } k.light(x - 3, y + 4.5, z - 3, 0xffe2b0, 10, 14); k.light(x + 4, y + 3.2, z + 3, 0x66ffaa, 4, 10);
    for (const [a, b] of [[14.6, 21.6], [35, 21.6]]) { k.block(dark, a, b, 0.5, 0.4, 0.5, { y, collide: false }); k.block(glowMat(0xfff0d0, 7), a, b, 0.36, 0.05, 0.36, { y: y + 0.4, collide: false }); } }

  // ---- signs, and the town ------------------------------------------------------------------------------------------------------------------------------
  const neon = (x: number, z: number, y: number, yaw: number, w: number, h: number, t: string, c: string, bg: string) => { for (const s of [-w / 2 + 0.6, 0, w / 2 - 0.6]) { const p = PlaceKit.at(x, z, yaw, -0.5, s), q = PlaceKit.at(x, z, yaw, -2.0, s); k.tube(dark, [p[0], y - 3, p[1]], [p[0], y + h, p[1]], 0.07); k.tube(dark, [q[0], y - 3, q[1]], [p[0], y + h * 0.8, p[1]], 0.05); } k.block(dark, ...(PlaceKit.at(x, z, yaw, -0.2) as P2), w + 0.3, h + 0.3, 0.2, { y: y - 0.15, yaw, collide: false }); k.board(w, h, x, y + h / 2, z, yaw, 60, (g2, a, b) => { g2.fillStyle = bg; g2.fillRect(0, 0, a, b); g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.font = `italic 800 ${b * 0.62}px 'Kanit','Arial Black',sans-serif`; g2.shadowColor = c; g2.shadowBlur = 40; g2.fillStyle = c; g2.fillText(t, a / 2, b * 0.54, a * 0.92); g2.shadowBlur = 0; g2.strokeStyle = '#fff'; g2.lineWidth = b * 0.012; g2.strokeText(t, a / 2, b * 0.54, a * 0.92); }, { glow: 1.6 }); const l = PlaceKit.at(x, z, yaw, 4); k.light(l[0], y + 1, l[1], new THREE.Color(c).getHex(), 7, 16); };
  neon(-HX - 1.6, -14, 5.4, Math.PI / 2, 13, 3.4, 'STONKS', '#46ff8a', '#08130e'); neon(HX + 1.6, 6, 4.4, -Math.PI / 2, 12, 3.2, 'HOTEL  EXTRADITION', '#ff5a78', '#16080e'); neon(-3, HZ + 1.6, 4.6, Math.PI, 14, 3.2, 'SELL  IN  MAY', '#ffb23e', '#140d04');
  cityRing(k, -HX - 8, HX + 8, -HZ - 8, HZ + 8, { y: -46, seed: 23, lit: 0.5, glow: 1.3, min: 36, max: 96, gap: 12, rows: 2 }); k.floor(plain(0x15161c, 0.95), -140, 140, -140, 140, -46); void green; void painted; void white;
  k.addLoose(g.build()); const out = k.done({ width: 2 * HX, depth: 2 * HZ, height: 20 }, 60); foot = k.foot; return out;
}

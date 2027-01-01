/**
 * HIGHWAY HAVOC (story chapter 4): a hundred and fifty metres of jammed expressway, at night, in the wet. +z is out of town.
 *
 *   z=-75  bend, banked wall ── queue of tail lights ── bridge ── roadworks (trench, spoil heap, girders) ──
 *          ── low-loader with its ramps down ── roadblock ── bend; and on the right the slip road, exit 42, z=+75
 *
 * Out-of-town lanes are on the right (x < 0), into-town on the left, a concrete barrier between them. The retaining wall is
 * banked all the way round, so a lap is one shoulder out, the bend, and the other shoulder back. Cars are ramps with roofs.
 */
import * as THREE from 'three';
import { PlaceKit, glowMat, plain, mat, metreBox, type P2 } from './PlaceKit';
import { pathArc, pathStraight } from './WrapTransition';
import { forestFloor, decking } from '../materials/GroundSurfaces';
import { MaterialLibrary } from '../materials/MaterialLibrary';
import { makeReflective } from '../rendering/PlanarReflections';
import { addWear } from '../materials/MaterialPatch';
import { CAR_PAINTS, parkFleet, type Parked } from './Fleet';
import { cityRing } from './Skyline';
import { hazardTex, mulberry32, type V3 } from './LevelKit';
import { Traffic } from './Traffic';
import type { Footprint } from './LevelRegistry';
import type { OfficeInterior } from './OfficeLevel';

const HW = 21.4, HZ = 74.4, RC = 4.2, BH = 1.7, BD = 2.5, BRIDGE = -28;
export const HIGHWAY = {
  spawn: { position: [-16, 0.6, -64] as V3, rotationDeg: 0 },
  letters: [[-0.0, 1.0, -58], [-7.4, 1.6, -52], [20.2, 1.8, -28], [-7.4, 1.6, 0.4], [-7.4, 1.9, 37], [18.6, 1.9, 70.8]] as V3[],
  hidden: [11.2, 3.3, 34] as V3,
  cones: [[-3.4, 0, -14.6], [-6.2, 0, -13.2], [-9.2, 0, -11.8], [-12.2, 0, -10.4], [-3.0, 0, 7.6], [-4.0, 0, 11.6], [-12.4, 0, 21.4], [-9.6, 0, 22.4]] as V3[],
  exit: { center: [-16, 1, 78] as V3, radius: 3.8, height: 6 },
  gaps: [
    { id: 'traffic_gap', name: 'Traffic Jam Gap', bonus: 300, from: [-7.4, 1.4, -53] as V3, to: [-7.4, 0.7, -45] as V3, radius: 4 },
    { id: 'median_gap', name: 'Lane Discipline', bonus: 300, from: [-3, 0.7, 24] as V3, to: [3.4, 0.7, 24] as V3, radius: 4 },
    { id: 'trench_gap', name: 'Mind The Trench', bonus: 450, from: [-7.4, 1.5, -4.2] as V3, to: [-7.4, 1.2, 4.8] as V3, radius: 3.6 },
    { id: 'loader_gap', name: 'Abnormal Load', bonus: 500, from: [-7.4, 1.8, 41] as V3, to: [-7.4, 0.7, 50] as V3, radius: 4.5 },
  ],
  beats: [[[-17, 0, -40], [-17, 0, -20]], [[16, 0, -20], [16, 0, 4]], [[-17, 0, 26], [-17, 0, 50]], [[0, 0, 60], [10, 0, 60]], [[15, 0, 40], [15, 0, 56]]] as [V3, V3][],
};
let foot: Footprint[] = [];
let traffic: Traffic | null = null;
export const highwayFootprints = () => foot;
const JERSEY: P2[] = [[-0.3, 0], [0.3, 0], [0.3, 0.08], [0.17, 0.33], [0.08, 0.81], [-0.08, 0.81], [-0.17, 0.33], [-0.3, 0.08]];
/** Concrete barrier from a to b, ground along the top. */
export function jersey(k: PlaceKit, m: THREE.Material, a: P2, b: P2): void { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), yaw = Math.atan2(b[0] - a[0], b[1] - a[1]) + Math.PI / 2; k.prism(m, JERSEY, l, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, yaw); k.rail([a[0], 0.84, a[1]], [b[0], 0.84, b[1]]); const n = Math.floor(l / 3); for (let i = 1; i < n; i++) { const t = i / n; k.block(plain(0x2a2a2a, 1), a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, 0.625, 0.8, 0.02, { yaw: yaw - Math.PI / 2, collide: false, cast: false }); } }
/** Steel crash barrier on posts. */
export function armco(k: PlaceKit, a: P2, b: P2, face = 1): void { const m = k.steel, l = Math.hypot(b[0] - a[0], b[1] - a[1]), yaw = Math.atan2(b[0] - a[0], b[1] - a[1]); for (const [y, r] of [[0.68, 0.075], [0.5, 0.075]]) k.tube(m, [a[0], y, a[1]], [b[0], y, b[1]], r, 8); k.block(m, ...(PlaceKit.at((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, yaw, 0, -0.04 * face) as P2), 0.04, 0.24, l, { y: 0.46, yaw, collide: false }); const n = Math.round(l / 2.2); for (let i = 0; i <= n; i++) { const p = PlaceKit.at(a[0], a[1], yaw, 0.15 + (i / n) * (l - 0.3), -0.12 * face); k.block(plain(0x6f757b, 0.6, 0.4), p[0], p[1], 0.09, 0.72, 0.12, { yaw, collide: false }); }
  k.box((a[0] + b[0]) / 2, 0.36, (a[1] + b[1]) / 2, 0.09, 0.36, l / 2, yaw); k.rail([a[0], 0.78, a[1]], [b[0], 0.78, b[1]]); k.foot.push({ x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, w: Math.abs(a[0] - b[0]) + 0.3, d: Math.abs(a[1] - b[1]) + 0.3, rail: true }); }
/** Wheels for things the sculptor did not make. */
export function axle(k: PlaceKit, x: number, z: number, yaw: number, w: number, r = 0.46): void { for (const s of [-1, 1]) { const p = PlaceKit.at(x, z, yaw, 0, s * (w / 2 - 0.16)); const g = new THREE.CylinderGeometry(r, r, 0.3, 20); g.rotateZ(Math.PI / 2); g.setAttribute('uv1', g.getAttribute('uv')); k.mesh(g, plain(0x17181a, 0.85), p[0], r, p[1], { ry: yaw, cast: true }); const h = new THREE.CylinderGeometry(r * 0.55, r * 0.55, 0.31, 14); h.rotateZ(Math.PI / 2); h.setAttribute('uv1', h.getAttribute('uv')); k.mesh(h, plain(0x8f959b, 0.45, 0.6), p[0], r, p[1], { ry: yaw }); } }
/** A box lorry: the sculpted cab with a body behind. `name` is on its side. */
export function boxTruck(k: PlaceKit, x: number, z: number, yaw: number, cab: number, body: number, name: string, lit = true): void {
  k.vehicles.push({ kind: 'cab', x, z, yaw, color: cab, lit }); const at = (a: number, s = 0) => PlaceKit.at(x, z, yaw, a, s) as P2, L = 6.4; k.block(plain(0x202225, 0.8), ...at(-2.7), 1.0, 0.24, L + 0.6, { y: 0.72, yaw, collide: false }); k.block(plain(body, 0.55), ...at(-L / 2 + 0.3), 2.3, 2.45, L, { y: 0.98, yaw, collide: false });
  for (const s of [-1, 1]) { for (const y of [0.98, 3.4]) k.block(plain(0xb8bcc0, 0.4, 0.6), ...at(-L / 2 + 0.3, s * 1.15), 0.05, 0.08, L + 0.04, { y, yaw, collide: false }); const p = at(-L / 2 + 0.3, s * 1.162); k.board(L - 0.6, 1.5, p[0], 2.3, p[1], yaw + s * Math.PI / 2, 70, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(20,30,50,.92)'; g.font = "italic 800 0.82px 'Kanit','Arial Black',sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, w / 2, h * 0.42, w - 0.2); g.fillStyle = '#c23b2b'; g.fillRect(0.5, h * 0.8, w - 1, 0.1); }, { alpha: true }); const t = at(-L + 0.28, s * 0.95); k.block(glowMat(0xff1a10, lit ? 3 : 0.4), t[0], t[1], 0.26, 0.12, 0.06, { y: 0.8, yaw, collide: false, cast: false }); }
  axle(k, ...at(-4.4), yaw, 2.2); const c = at(-L / 2 + 0.3), d = at(1.9); k.box(c[0], 1.72, c[1], 1.15, 1.72, L / 2, yaw); k.box(d[0], 1.25, d[1], 1.1, 1.25, 1.4, yaw); k.foot.push({ x, z: z - Math.cos(yaw) * 1.4, w: 2.3, d: 9.6, rail: false });
}
/** Light lying on the road before and behind everything with its lamps on. */
export function roadGlow(k: PlaceKit, cars: Parked[]): void {
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d')!, im = g.createImageData(S, S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const v = 1 - y / S, w = 0.16 + 0.34 * v, u = Math.abs(x / S - 0.5) / w, a = Math.max(0, 1 - u * u) * Math.pow(1 - v, 1.4) * Math.min(1, v * 9), i = (y * S + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = Math.round(255 * a); im.data[i + 3] = 255; } g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c);
  const pos: number[] = [], uv: number[] = [], col: number[] = []; for (const p of cars) { if (!p.lit) continue; const yaw = p.yaw ?? 0, y = (p.y ?? 0) + 0.014; for (const [a0, a1, w, C] of [[2.2, 10.5, 5.2, [0.55, 0.50, 0.40]], [-2.2, -5.4, 3.4, [0.42, 0.02, 0.012]]] as [number, number, number, number[]][]) { const q = [[a0, -w / 2, 0, 0], [a0, w / 2, 1, 0], [a1, w / 2, 1, 1], [a0, -w / 2, 0, 0], [a1, w / 2, 1, 1], [a1, -w / 2, 0, 1]]; for (const [a, s, u, v] of q) { const [X, Z] = PlaceKit.at(p.x, p.z, yaw, a, s); pos.push(X, y, Z); uv.push(u, v); col.push(...C); } } }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: t, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, fog: false })); m.name = 'roadGlow'; m.renderOrder = 2; k.addLoose(m);
}
/** Red and blue, turn about. Returns the two materials' owner so more bars can share it. */
export function lightBars(k: PlaceKit, list: { x: number; y: number; z: number; yaw: number }[], reach = 16, power = 7): void {
  const red = new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff1408 }), blue = new THREE.MeshStandardMaterial({ color: 0x000022, emissive: 0x1040ff }), lamps: THREE.PointLight[] = [];
  list.forEach((b, i) => { for (const s of [-1, 1]) { const p = PlaceKit.at(b.x, b.z, b.yaw, 0, s * 0.36); const m = new THREE.Mesh(metreBox(0.62, 0.12, 0.26), s < 0 ? red : blue); m.position.set(p[0], b.y + 0.07, p[1]); m.rotation.y = b.yaw; k.add(m); } if (i % 2 === 0) lamps.push(k.light(b.x, b.y + 0.7, b.z, 0xff2010, power, reach)); });
  k.onTick((t) => { const f = (t * 2.4) % 1, r = f < 0.5, on = (f * 2) % 1, q = on < 0.24 || (on > 0.34 && on < 0.56) ? 1 : 0.08; red.emissiveIntensity = r ? 7 * q : 0.25; blue.emissiveIntensity = r ? 0.25 : 9 * q; lamps.forEach((l, i) => { l.color.setHex(r === (i % 2 === 0) ? 0xff2412 : 0x2450ff); l.intensity = power * (0.25 + 0.75 * q); }); });
}

export function buildHighway(): OfficeInterior {
  const k = new PlaceKit('highway'), r = mulberry32(42);
  const road = MaterialLibrary.get('asphalt', { repeat: [1.1, 1.1], color: 0xd4d2ce }).clone(); road.name = 'wetRoad'; road.color.setRGB(2.1, 2.0, 1.84); road.roughness = 0.62; addWear(road, { albedo: 0.24, rough: 0.3, scale: 0.05 }); makeReflective(road, { strength: 0.5, ripple: 0.05, blur: 5, puddles: 0.5 });
  const conc = mat('concreteFloor', 0xa7a398, [0.6, 0.6]), wall = mat('concreteFloor', 0x8f8b82, [0.5, 0.5]), pale = mat('concreteFloor', 0xc4c0b4, [0.6, 0.6]), haz = new THREE.MeshStandardMaterial({ map: hazardTex(), roughness: 0.6 }), rust = mat('concreteFloor', 0x8a4a2c, [0.8, 0.8], { roughness: 0.75, metalness: 0.2 }), orange = plain(0xe8641c, 0.55), white = plain(0xe8e6de, 0.6), dark = plain(0x25282c, 0.6, 0.4), steel = k.steel;

  // ---- road ------------------------------------------------------------------------------------------------------------
  k.floor(road, -HW - 1, HW + 1, -HZ - 1, 92);
  k.paint(-20, 20, -72, 72, 22, (g) => {
    const L = 'rgba(232,230,218,.82)', Y = 'rgba(240,186,60,.85)';
    // Tyre marks, patches, sealed cracks: the road first, then its paint.
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${r() < 0.6 ? '12,12,14' : '96,94,90'},${0.16 + r() * 0.2})`; const x = [-11.2, -7.4, -3.6, 3.6, 7.4, 11.2][Math.floor(r() * 6)] - 1.7; g.fillRect(x + r() * 0.6, -70 + r() * 134, 1.4 + r() * 1.8, 1.6 + r() * 6); }
    g.strokeStyle = 'rgba(8,8,10,.5)'; g.lineWidth = 0.06; for (let i = 0; i < 34; i++) { let x = -19 + r() * 38, z = -72 + r() * 140; g.beginPath(); g.moveTo(x, z); for (let q = 0; q < 9; q++) { x += (r() - 0.5) * 1.1; z += r() * 1.4; g.lineTo(x, z); } g.stroke(); }
    g.strokeStyle = 'rgba(6,6,8,.42)'; g.lineWidth = 0.22; for (const [x, z, a] of [[-3.6, -44, 0.1], [7.4, 38, -0.14], [-11.2, 26, 0.05], [3.6, 6, 0.2]]) for (const s of [-0.75, 0.75]) { g.beginPath(); g.moveTo(x + s, z); g.quadraticCurveTo(x + s + a * 4, z - 5, x + s + a * 22, z - 12); g.stroke(); }
    for (const s of [-1, 1]) { g.fillStyle = L; g.fillRect(s * 13.3 - 0.08, -72, 0.16, 144); g.fillStyle = Y; g.fillRect(s * 1.55 - 0.08, -72, 0.16, 144); g.fillStyle = L; for (const x of [5.5, 9.3]) for (let z = -72; z < 72; z += 9) g.fillRect(s * x - 0.07, z, 0.14, 3.6); for (let z = -70; z < 70; z += 7) { g.save(); g.translate(s * 13.3, z); g.transform(1, 0, s * 0.5, 1, 0, 0); g.restore(); } }
    // The slip road peels off to the right.
    g.fillStyle = L; for (let i = 0; i < 9; i++) g.fillRect(-13.38, 44 + i * 1.9, 0.3, 1.1); g.save(); g.translate(-16.4, 55); g.rotate(Math.PI); g.font = 'bold 2.1px Arial'; g.textAlign = 'center'; g.scale(0.8, 1.9); g.fillText('EXIT', 0, 0); g.restore();
    for (const [x, z, up] of [[-3.6, -47, 1], [-7.4, -41, 1], [-11.2, 52, 1], [3.6, 40, 0], [7.4, -46, 0]] as number[][]) { g.save(); g.translate(x, z); if (up) g.rotate(Math.PI); g.fillRect(-0.12, -0.4, 0.24, 2.6); g.beginPath(); g.moveTo(-0.5, -0.3); g.lineTo(0, -1.8); g.lineTo(0.5, -0.3); g.fill(); g.restore(); }
  }, { rough: 0.55 });

  // ---- the wall round it all, banked -----------------------------------------------------------------------------------
  const a = HW - RC, b = HZ - RC, T0 = 0.8, T1 = 10.2;      // T0 to T1: the two tunnel mouths, where the traffic comes from and goes
  const runs = [pathStraight(-11.2, HZ, T0, HZ, 0, -1, 7), [...pathStraight(T1, HZ, a, HZ, 0, -1, 5), ...pathArc(a, b, RC, Math.PI / 2, 0, 12), ...pathStraight(HW, b, HW, -b, -1, 0, 48, true), ...pathArc(a, -b, RC, 0, -Math.PI / 2, 12), ...pathStraight(a, -HZ, T1, -HZ, 0, 1, 5, true)], [...pathStraight(T0, -HZ, -a, -HZ, 0, 1, 9), ...pathArc(-a, -b, RC, -Math.PI / 2, -Math.PI, 12), ...pathStraight(-HW, -b, -HW, 57, 1, 0, 44, true)]];
  const lip: V3[] = [], y = BH + 0.08; for (let z = -b + 1; z < b - 12; z += 15) { lip.push([HW, y, z], [HW, y, z + 13]); if (z + 13 < 50) lip.push([-HW, y, z], [-HW, y, z + 13]); } for (const [x0, x1, z] of [[-a + 1, T0 - 3, -HZ], [T1 + 1.5, a - 1, -HZ], [-8, T0 - 3, HZ], [T1 + 1.5, a - 1, HZ]]) lip.push([x0, y, z], [x1, y, z]);
  runs.forEach((path, i) => k.bank(path, { height: BH, depth: BD, taperStart: 3, taperEnd: 3, deck: () => 0.8, uvScale: 2 }, conc, steel, i ? [] : lip)); k.foot.push({ x: HW - 0.6, z: 0, w: 1.6, d: 2 * HZ, rail: false }, { x: -HW + 0.6, z: -8, w: 1.6, d: 130, rail: false }, { x: 0, z: -HZ + 0.6, w: 2 * HW, d: 1.6, rail: false }, { x: 5, z: HZ - 0.6, w: 32, d: 1.6, rail: false });
  const panel = plain(0x59676b, 0.4, 0.1); for (const s of [-1, 1]) { k.block(wall, s * (HW + 1.0), 0, 0.4, 3.0, 2 * HZ + 3, { map: false }); for (let z = -72; z < 76; z += 4) { k.block(dark, s * (HW + 1.0), z, 0.22, 1.7, 0.22, { y: 3.0, collide: false }); k.block(panel, s * (HW + 1.0), z + 2, 0.08, 1.5, 3.8, { y: 3.05, collide: false, cast: false }); } }
  k.block(wall, (T0 - HW - 1.2) / 2 + 0.3, -HZ - 1.0, HW + 1.8 + T0, 3.0, 0.4, { map: false }); k.block(wall, (T0 - 11) / 2 + 0.3, HZ + 1.0, 11.6 + T0, 3.0, 0.4, { map: false }); for (const s of [-1, 1]) k.block(wall, (T1 + HW + 1.2) / 2 - 0.3, s * (HZ + 1.0), HW + 1.8 - T1, 3.0, 0.4, { map: false }); tunnel(k, T0 + 0.5, T1 - 0.5, -1, conc, haz); tunnel(k, T0 + 0.5, T1 - 0.5, 1, conc, haz); k.block(wall, -11.6, HZ + 8.6, 0.5, 2.2, 15.6); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) k.board(2.2, 1.7, (s < 0 ? -14 + i * 5.4 : -6 + i * 4.6), 3.9, s * (HZ + 0.78), s < 0 ? 0 : Math.PI, 40, (g, w, h) => { g.fillStyle = '#f2c230'; g.fillRect(0, 0, w, h); g.fillStyle = '#15161a'; g.beginPath(); const d = s; const X = (v: number) => (d < 0 ? w - v : v); g.moveTo(X(0.3), 0.15); g.lineTo(X(1.0), 0.15); g.lineTo(X(1.9), h / 2); g.lineTo(X(1.0), h - 0.15); g.lineTo(X(0.3), h - 0.15); g.lineTo(X(1.2), h / 2); g.fill(); }, { glow: 0.5 });
  k.fence(-HW - 1.4, HW + 1.4, -HZ - 1.4, 84, 16);

  // ---- the middle barrier, open at the roadworks -----------------------------------------------------------------------
  for (const [z0, z1] of [[-66, -52], [-48, -34.5], [-21.5, -12], [28, 42], [46, 58]]) jersey(k, pale, [0, z0], [0, z1]);
  for (const [x, z0, z1, f] of [[-14.4, -58, -46, 1], [-14.4, 28, 40, 1], [14.4, -64, -52, -1], [14.4, -14, -2, -1], [14.4, 44, 58, -1]]) armco(k, [x, z0], [x, z1], f);

  // ---- the bridge -------------------------------------------------------------------------------------------------------
  k.block(wall, 0, BRIDGE, 90, 1.1, 10, { y: 5.6, collide: false }); for (const s of [-1, 1]) { k.block(conc, 0, BRIDGE + s * 5.0, 90.1, 1.7, 0.35, { y: 5.4, collide: false }); k.tube(steel, [-45, 7.6, BRIDGE + s * 5.0], [45, 7.6, BRIDGE + s * 5.0], 0.05); k.block(wall, s * (HW + 3.2), BRIDGE, 4.6, 5.8, 10.4, { collide: false }); for (const x of [-13.8, 13.8]) k.box(x, 3, BRIDGE + s * 2.6, 0.55, 3, 0.55); for (const x of [-13.8, 0, 13.8]) k.mesh(new THREE.CylinderGeometry(0.62, 0.62, 5.7, 20), conc, x, 2.85, BRIDGE + s * 2.6, { cast: true }); k.box(0, 3, BRIDGE + s * 2.6, 0.55, 3, 0.55); for (const x of [-8, 8]) { k.block(glowMat(0xffa850, 5), x, BRIDGE + s * 2.6, 0.9, 0.06, 0.18, { y: 5.5, collide: false, cast: false }); k.light(x, 5.1, BRIDGE + s * 2.6, 0xffa24a, 11, 15); } }
  for (const x of [-13.8, 0, 13.8]) k.block(conc, x, BRIDGE, 1.3, 0.7, 7.2, { y: 4.95, collide: false });
  k.board(7, 0.9, -7.6, 6.3, BRIDGE - 5.2, Math.PI, 60, (g, w) => { g.fillStyle = '#0c0e0f'; g.fillRect(0, 0, w, 0.9); g.fillStyle = '#ffb02e'; g.font = 'bold 0.52px monospace'; g.textAlign = 'center'; g.fillText('CHAIR ON ROADWAY', w / 2, 0.62); }, { glow: 2.2 });
  // Traffic goes on over the top.
  const over: [THREE.Group, number, number][] = [[-1, 9, 0], [1, 8, 21], [-1, 9, 40], [1, 8, 60]].map(([d, v, o], i) => { const g = parkFleet([{ kind: i === 1 ? 'van' : 'sedan', x: 0, z: 0, yaw: d * Math.PI / 2, color: CAR_PAINTS[(i * 5) % 12], lit: true }]); g.position.set(0, 6.72, BRIDGE - d * 2.1); g.traverse((q) => { q.castShadow = false; }); k.addLoose(g); return [g, d * v, o]; }); k.onTick((t) => { for (const [g, v, o] of over) g.position.x = (((v * t + o) % 88) + 132) % 88 - 44; });

  // ---- roadworks on the out-of-town side ---------------------------------------------------------------------------------
  const plate = mat('deskLaminate', 0xb9a283, [1, 1], { roughness: 0.6 }), dirt = forestFloor(0xd8c0a4);
  k.kicker(plate, -7.4, -5.2, 0, 4.4, 3.2, 1.0, { lip: steel }); k.kicker(plate, -7.4, 5.4, Math.PI, 4.4, 3.4, 0.9, { lip: steel });
  k.paint(-10.2, -4.6, -3.4, 3.6, 40, (g) => { const G = g.createLinearGradient(-10, 0, -4.6, 0); G.addColorStop(0, '#120d09'); G.addColorStop(0.5, '#1d150e'); G.addColorStop(1, '#0b0806'); g.fillStyle = G; g.beginPath(); g.moveTo(-9.8, -2.6); g.lineTo(-8, -3.1); g.lineTo(-5.4, -2.8); g.lineTo(-4.9, 0.2); g.lineTo(-5.2, 3.0); g.lineTo(-7.6, 3.3); g.lineTo(-9.6, 2.8); g.closePath(); g.fill(); g.strokeStyle = '#5b4632'; g.lineWidth = 0.16; g.stroke(); g.strokeStyle = '#7d7468'; g.lineWidth = 0.32; g.beginPath(); g.moveTo(-9.4, 1.6); g.lineTo(-5.2, 1.2); g.stroke(); });
  for (const [x, z] of [[-9.95, -0.2], [-4.85, -0.2]]) { k.block(orange, x, z, 0.09, 0.22, 4.6, { y: 0.85, collide: false }); k.block(white, x, z, 0.1, 0.1, 4.6, { y: 0.55, collide: false }); for (const q of [-1.9, 1.9]) k.block(dark, x, z + q, 0.5, 1.05, 0.06, { collide: false }); k.box(x, 0.55, z, 0.1, 0.55, 2.3); k.rail([x, 1.1, z - 2.3], [x, 1.1, z + 2.3]); k.foot.push({ x, z, w: 0.3, d: 4.6, rail: true }); }
  k.hump(dirt, -13.4, 15.6, 0, 5.0, 1.6, 3.2, 1.25, { edges: false }); for (const [x, z, s] of [[-16.8, 13.8, 1.0], [-16.5, 17.2, 0.8], [-10.4, 17.6, 0.6]]) { const g = new THREE.IcosahedronGeometry(s, 1); g.scale(1.2, 0.6, 1); g.setAttribute('uv1', g.getAttribute('uv')); k.mesh(g, dirt, x, 0.15, z, { cast: true, ry: s * 9 }); }
  for (const [x, z0, z1, h] of [[-13.6, -9, 3, 0.5], [-3.0, -9.5, 1.5, 0.45]]) { for (const [o2, yy] of [[-0.24, 0], [0.24, 0], [0, h / 2]]) { for (const q of [0.02, h / 2 - 0.05]) k.block(rust, x + o2, (z0 + z1) / 2, 0.42, 0.035, z1 - z0, { y: yy + q, collide: false }); k.block(rust, x + o2, (z0 + z1) / 2, 0.05, h / 2 - 0.02, z1 - z0, { y: yy + 0.01, collide: false }); } k.box(x, h / 2, (z0 + z1) / 2, 0.42, h / 2, (z1 - z0) / 2); k.rail([x, h + 0.03, z0 + 0.1], [x, h + 0.03, z1 - 0.1]); k.foot.push({ x, z: (z0 + z1) / 2, w: 0.9, d: z1 - z0, rail: true }); }
  const barrel = (x: number, z: number) => { k.mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.95, 14), orange, x, 0.475, z, { cast: true }); for (const q of [0.36, 0.68]) k.mesh(new THREE.CylinderGeometry(0.262 - q * 0.01, 0.272 - q * 0.01, 0.13, 14), white, x, q, z); k.box(x, 0.48, z, 0.24, 0.48, 0.24); };
  for (const [x, z] of [[-2.2, -16.4], [-15.4, -8.4], [-15.8, 6.4], [-2.4, 14.4], [-2.4, 18.4], [-15.6, 22.6], [-5.6, 23.4]]) barrel(x, z);
  arrowBoard(k, -7.6, -17.6, Math.PI, haz); lightTower(k, -17.4, 8.6, haz); pipes(k, conc);

  // ---- the low-loader, ramps down ------------------------------------------------------------------------------------------
  { const X = -7.4, h = 1.05, z0 = 31, z1 = 42.4, w = 2.9; k.block(decking(0x9a8468), X, (z0 + z1) / 2, w, 0.14, z1 - z0, { y: h - 0.14, collide: false }); k.block(orange, X, (z0 + z1) / 2, w - 0.2, 0.3, z1 - z0, { y: h - 0.44, collide: false }); k.box(X, h / 2, (z0 + z1) / 2, w / 2, h / 2, (z1 - z0) / 2); k.foot.push({ x: X, z: 36, w, d: 16, rail: true });
    k.prism(plate, [[-4.6, 0], [0, h], [0, h - 0.16], [-3.6, 0]], w, X, z0, 0); for (const s of [-1, 1]) { k.grindRail(steel, [X + s * (w / 2 - 0.05), h + 0.5, z0 + 0.4], [X + s * (w / 2 - 0.05), h + 0.5, z1 - 0.3], { ground: h, every: 2.4, r: 0.04 }); k.block(haz, X + s * (w / 2 + 0.01), (z0 + z1) / 2, 0.03, 0.135, z1 - z0, { y: h - 0.14, collide: false }); }
    for (const z of [33, 34.3, 35.6]) axle(k, X, z, 0, w, 0.4); k.vehicles.push({ kind: 'cab', x: X, z: 42.2, yaw: 0, color: 0xb7351f, lit: true, scale: 1.0 }); k.box(X, 0.75, 44.2, 1.1, 0.75, 1.35); k.block(plate, X, 42.7, 2.3, 0.1, 0.7, { y: h - 0.105, collide: false }); axle(k, X, 40.8, 0, 2.3); k.prism(plate, [[42.3, h], [43.1, 1.66], [44.1, 2.55], [44.1, 1.0], [42.3, 0.9]], 0.02, X, 0, 0, { collide: false }); }

  // ---- traffic ----------------------------------------------------------------------------------------------------------------
  const Q: [number, number[], string?][] = [[-3.6, [-68.5, -61.8, -55, -40.6, -34, 30.5, 37, 60.4]], [-7.4, [-66, -54.4, -38, 61.6]], [-11.2, [-69.6, -58.6, -51.4, -42, 34, 43]], [11.2, [52.6, 23, 9.4, -4.4, -17.4, -45, -51.8, -66]]]; let n = 0;
  for (const [x, zs] of Q) for (const z of zs) { const q = r(), kind = q < 0.62 ? 'sedan' : q < 0.88 ? 'suv' : 'van', j = (r() - 0.5) * 0.5; k.park({ kind, x: x + j, z, yaw: (x < 0 ? 0 : Math.PI) + (r() - 0.5) * 0.09, color: CAR_PAINTS[(n * 7 + 3) % CAR_PAINTS.length], lit: true }); n++; }
  traffic = new Traffic(k, [{ x: 3.6, v: 16, count: 6 }, { x: 7.4, v: 13, count: 5 }], 82, -82); boxTruck(k, -11.2, -28.2, 0, 0xc9a12b, 0xd9d4c6, 'BAGHOLDERS BAGELS'); bus(k, 11.2, 34, Math.PI);

  // ---- roadblock, and the way out ----------------------------------------------------------------------------------------------
  const block: Parked[] = [{ kind: 'suv', x: -5.2, z: 67.4, yaw: 1.35, color: 0x0f1113 }, { kind: 'suv', x: -0.3, z: 67.8, yaw: 1.75, color: 0x0f1113 }, { kind: 'suv', x: 12.4, z: 66.4, yaw: 1.4, color: 0x0f1113 }]; for (const c of block) k.park({ ...c, lit: true }); lightBars(k, block.map((c) => ({ x: c.x - Math.sin(c.yaw!) * 0.2, y: 1.88, z: c.z - Math.cos(c.yaw!) * 0.2, yaw: c.yaw! })), 20, 16);
  jersey(k, pale, [-10.6, 63.6], [-10.6, 73.6]);
  gantry(k, -8, [[-7.4, 7.4, 'DOWNTOWN', '↑', 'I-420  NORTH'], [-15.6, 5.6, 'SUBURBIA', '↗', 'EXIT 42   ½ MILE'], [7.4, 9.0, 'FINANCIAL DISTRICT', '↑', 'YOU JUST LEFT']]); gantry(k, 50, [[-15.6, 6.4, 'SUBURBIA', '↗', 'EXIT 42   ONLY'], [-5.2, 7.4, 'ELSEWHERE', '↑', 'I-420  NORTH']]);
  for (const s of [-1, 1]) k.block(conc, -16.1 + s * 5.2, 81, 0.5, 1.1, 14, { collide: false });

  k.board(9, 2.2, -16.2, 5.0, 87.5, Math.PI, 60, (g, w, h) => { g.fillStyle = '#efe6cf'; g.fillRect(0, 0, w, h); g.strokeStyle = '#3c6b3a'; g.lineWidth = 0.14; g.strokeRect(0.15, 0.15, w - 0.3, h - 0.3); g.fillStyle = '#3c6b3a'; g.textAlign = 'center'; g.font = 'italic bold 0.95px Georgia'; g.fillText('Welcome to Suburbia', w / 2, 1.15); g.font = '0.46px Arial'; g.fillText('NO SOLICITING  ·  NO SKATING  ·  NO CHAIRS', w / 2, 1.75); }, { glow: 0.7 }); for (const q of [-3.8, 3.8]) k.block(dark, -16.2 + q, 87.7, 0.2, 6, 0.2, { collide: false });

  // ---- lamps: sodium, over the wall, turn about ----------------------------------------------------------------------------------
  for (let z = -66, i = 0; z <= 74; z += 20, i++) for (const s of i % 2 ? [1] : [-1]) k.lampPost(s * (HW + 0.9), z, -s * Math.PI / 2, { h: 8.6, arm: 4.2, color: 0xffb260, power: 60, reach: 34 }); for (const [x, z] of [[HW + 0.9, -46], [-HW - 0.9, -6], [HW + 0.9, 34]]) k.lampPost(x, z, x > 0 ? -Math.PI / 2 : Math.PI / 2, { h: 8.6, arm: 4.2, color: 0xffb260, power: 60, reach: 34 }); k.lampPost(-21.6, 80, Math.PI / 2, { h: 7, color: 0xffd8a0, power: 40, reach: 24 });
  roadGlow(k, k.vehicles);
  // The town, forty feet below, and what it wants to sell you.
  cityRing(k, -HW - 6, HW + 6, -HZ - 6, 96, { y: -14, seed: 17, lit: 0.42, glow: 1.5, min: 20, max: 52, gap: 6 });
  for (const [x, z, yw, t1, t2, c1, c2] of [[HW + 5, 6, -Math.PI / 2, 'BUY THE DIP', 'JUST THIS ONCE', '#7a1fa0', '#ffd23e'], [-HW - 5, -44, Math.PI / 2, 'CHAIRS! CHAIRS! CHAIRS!', 'EXIT 42', '#0d5a7a', '#ff7a3e'], [HW + 5, 56, -Math.PI / 2, 'BAIL BONDS', '24 HRS  555-0142', '#8c1c1c', '#ffe9b0']] as [number, number, number, string, string, string, string][]) { for (const q of [-3.5, 3.5]) k.block(dark, ...(PlaceKit.at(x, z, yw, -0.4, q) as P2), 0.4, 22, 0.4, { y: -14, collide: false }); k.block(dark, ...(PlaceKit.at(x, z, yw, -0.2) as P2), 11.4, 5.4, 0.3, { y: 5.8, yaw: yw, collide: false }); k.board(11, 5, x, 8.5, z, yw, 50, (g, w, h) => { const G = g.createLinearGradient(0, 0, w, h); G.addColorStop(0, c1); G.addColorStop(1, '#0a0a14'); g.fillStyle = G; g.fillRect(0, 0, w, h); g.textAlign = 'center'; g.fillStyle = c2; g.font = "italic 800 1.7px 'Kanit','Arial Black',sans-serif"; g.fillText(t1, w / 2, 2.5, w - 0.8); g.fillStyle = '#fff'; g.font = 'bold 0.8px Arial'; g.fillText(t2, w / 2, 4.0); }, { glow: 1.3 }); const lp = PlaceKit.at(x, z, yw, 6); k.light(lp[0], 6, lp[1], new THREE.Color(c2).getHex(), 5, 18); }

  const out = k.done({ width: 2 * HW + 2, depth: 2 * HZ + 2, height: 16 }, 100); foot = k.foot; out.traffic = traffic ?? undefined; out.floors = [{ y: 0.004, x0: -HW - 1, x1: HW + 1, z0: -HZ - 1, z1: 92 }]; return out;
}
/** A tunnel mouth in the end wall, x0 to x1. Cars go through; the dark a stride inside is as far as he can. */
function tunnel(k: PlaceKit, x0: number, x1: number, s: number, conc: THREE.Material, haz: THREE.Material): void {
  const c = (x0 + x1) / 2, w = x1 - x0, z = s * (HZ + 1), black = new THREE.MeshBasicMaterial({ color: 0x050506 }), lamp = glowMat(0xffa64a, 2.6);
  k.block(conc, c, z, w + 1.6, 1.5, 1.0, { y: 3.1, collide: false }); for (const x of [x0 - 0.4, x1 + 0.4]) k.block(conc, x, z, 0.9, 3.4, 1.2, { map: false }); k.block(haz, c, z - s * 0.52, w, 0.28, 0.04, { y: 3.12, collide: false, cast: false });
  for (const x of [x0 - 0.1, x1 + 0.1]) k.block(black, x, z + s * 5, 0.1, 3.2, 9, { collide: false, cast: false }); k.block(black, c, z + s * 5, w + 0.3, 0.1, 9, { y: 3.12, collide: false, cast: false }); k.block(black, c, z + s * 9.4, w + 0.3, 3.2, 0.1, { collide: false, cast: false });
  for (const d of [1.6, 3.6, 5.6]) for (const x of [x0 + 0.05, x1 - 0.05]) k.block(lamp, x, z + s * d, 0.06, 0.1, 0.8, { y: 2.5, collide: false, cast: false }); for (const q of [-1, 1]) k.box(c + q * w / 4, 2, z - s * 1.1, 0.15, 2, w / 4 / Math.cos(0.5) + 0.1, Math.PI / 2 - q * s * 0.5);      // what turns him back is set like a ship's bow: he glances off it, one side or the other
}
/** A steel truss across the road with signs on it: x, width, big word, arrow, small print. */
function gantry(k: PlaceKit, z: number, signs: [number, number, string, string, string][]): void {
  const m = plain(0x767d84, 0.5, 0.6), x = HW + 0.9; for (const s of [-1, 1]) { k.block(m, s * x, z, 0.4, 7.4, 0.4, { collide: false }); } for (const [y, d] of [[6.0, 0.4], [7.1, 0.4], [6.0, -0.4], [7.1, -0.4]]) k.tube(m, [-x, y, z + d], [x, y, z + d], 0.06); for (let i = 0; i < 24; i++) { const a = -x + (i / 24) * 2 * x, b = a + (2 * x) / 24; for (const d of [-0.4, 0.4]) k.tube(m, [a, i % 2 ? 6.0 : 7.1, z + d], [b, i % 2 ? 7.1 : 6.0, z + d], 0.03, 5); }
  for (const [sx, w, t, ar, sub] of signs) { const out = sx < 0, yaw = out ? Math.PI : 0, zz = z + (out ? -0.55 : 0.55); k.block(m, sx, z + (out ? -0.48 : 0.48), w, 2.5, 0.08, { y: 5.4, collide: false }); k.board(w, 2.5, sx, 6.65, zz, yaw, 70, (g, W, h) => { g.fillStyle = '#0b5c3b'; g.fillRect(0, 0, W, h); g.strokeStyle = '#e9efe9'; g.lineWidth = 0.07; g.strokeRect(0.1, 0.1, W - 0.2, h - 0.2); g.fillStyle = '#f2f6f2'; g.textAlign = 'center'; g.font = 'bold 0.95px Arial'; g.fillText(t, W / 2 - 0.4, 1.1, W - 1.9); g.font = 'bold 1.2px Arial'; g.fillText(ar, W - 0.75, 1.3); g.font = 'bold 0.56px Arial'; g.fillText(sub, W / 2, 2.05, W - 0.8); }, { glow: 0.55 }); }
}
function arrowBoard(k: PlaceKit, x: number, z: number, yaw: number, haz: THREE.Material): void {
  const dark = plain(0x16181b, 0.7); k.block(haz, x, z, 2.5, 0.3, 0.7, { y: 0.45, yaw, collide: false }); axle(k, x, z, yaw, 2.4, 0.32); k.block(dark, x, z, 0.14, 1.2, 0.14, { y: 0.7, collide: false }); k.block(dark, x, z, 2.6, 1.3, 0.12, { y: 1.6, yaw, collide: false }); k.box(x, 1.4, z, 1.25, 1.4, 0.35, yaw); k.foot.push({ x, z, w: 2.5, d: 0.7, rail: false });
  const mats = [0, 1, 2].map(() => new THREE.MeshStandardMaterial({ color: 0x221400, emissive: 0xffa820, emissiveIntensity: 4 })); const dot = (a: number, b: number, i: number) => { const p = PlaceKit.at(x, z, yaw, 0.08, a), m = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), mats[i]); m.position.set(p[0], 2.25 + b, p[1]); k.add(m); }; [0, 1, 2].forEach((c) => { for (const [a, b] of [[0, 0], [-0.17, 0.17], [-0.17, -0.17], [-0.34, 0.34], [-0.34, -0.34]]) dot(-0.55 + c * 0.7 + a, b, c); }); k.onTick((t) => mats.forEach((m, i) => { m.emissiveIntensity = Math.floor(t * 3) % 4 > i ? 5 : 0.15; }));
}
function lightTower(k: PlaceKit, x: number, z: number, haz: THREE.Material): void {
  const m = plain(0x8a9096, 0.5, 0.5); k.block(plain(0xd8a11e, 0.5), x, z, 1.3, 0.9, 1.9, { y: 0.3 }); axle(k, x, z, 0, 1.6, 0.3); k.block(haz, x, z, 1.34, 0.12, 1.94, { y: 0.5, collide: false }); k.tube(m, [x, 1.2, z], [x, 7.2, z], 0.07); for (const [a, y] of [[-0.55, 7.1], [0.55, 7.1], [-0.55, 6.6], [0.55, 6.6]]) { k.block(plain(0x24272b), x + 0.1, z + a, 0.2, 0.42, 0.56, { y, collide: false }); k.block(glowMat(0xf4f7ff, 9), x + 0.22, z + a, 0.03, 0.34, 0.48, { y: y + 0.04, collide: false, cast: false }); } k.tube(m, [x, 6.9, z - 0.8], [x, 6.9, z + 0.8], 0.04); k.light(x + 1.6, 6.6, z, 0xeaf1ff, 46, 26);
}
function pipes(k: PlaceKit, conc: THREE.Material): void { for (const [y, z] of [[0.45, 23.4], [0.45, 24.3], [1.23, 23.85]]) { const s = new THREE.Shape(); s.absarc(0, 0, 0.45, 0, 6.2832); const h = new THREE.Path(); h.absarc(0, 0, 0.35, 0, 6.2832, true); s.holes.push(h); const g = new THREE.ExtrudeGeometry(s, { depth: 3.4, bevelEnabled: false, curveSegments: 18 }); g.translate(0, 0, -1.7); g.rotateY(Math.PI / 2); g.setAttribute('uv1', g.getAttribute('uv')); k.mesh(g, conc, -17.0, y, z, { cast: true }); } k.box(-17, 0.8, 23.85, 1.7, 0.8, 0.95); k.foot.push({ x: -17, z: 23.85, w: 3.4, d: 1.9, rail: false }); }
/** The number 42, going nowhere: a city bus with its lights on. You can stand on it. */
function bus(k: PlaceKit, x: number, z: number, yaw: number): void {
  const L = 11, W = 2.5, H = 2.95, body = plain(0xc8452e, 0.4), lo = plain(0xe9e4d6, 0.45), dark = plain(0x15181b, 0.5), at = (a: number, s = 0) => PlaceKit.at(x, z, yaw, a, s) as P2; k.block(body, ...at(0), W, 1.0, L, { y: 0.32, yaw, collide: false }); k.block(lo, ...at(0), W, 0.45, L, { y: H - 0.45, yaw, collide: false }); k.block(plain(0x6b6f73, 0.7), ...at(-1), W - 0.8, 0.22, 4, { y: H, yaw, collide: false }); for (const a of [-3.2, 3.5]) axle(k, ...at(a), yaw, W + 0.04, 0.46);
  for (const s of [-1, 1]) { const p = at(0, s * (W / 2 - 0.02)); k.board(L - 0.1, 1.22, p[0], 1.92, p[1], yaw + s * Math.PI / 2, 70, (g, w, h) => { g.fillStyle = '#ffdf9c'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(40,24,10,.8)'; for (let i = 0; i < 12; i++) { if (i % 3 === 1) continue; const q = 0.6 + i * 0.88; g.beginPath(); g.arc(q, 0.62, 0.17, 0, 7); g.fill(); g.fillRect(q - 0.27, 0.78, 0.54, 0.5); } g.fillStyle = '#15181b'; for (let i = 0; i <= 8; i++) g.fillRect(i * (w - 0.12) / 8, 0, 0.12, h); g.fillRect(0, 0, w, 0.06); g.fillRect(0, h - 0.06, w, 0.06); }, { glow: 1.1 }); }
  for (const [a, t] of [[L / 2 + 0.01, 1], [-L / 2 - 0.01, 0]]) { const p = at(a); k.board(W - 0.12, 2.3, p[0], 1.72, p[1], yaw + (t ? 0 : Math.PI), 90, (g, w, h) => { g.fillStyle = '#c8452e'; g.fillRect(0, 0, w, h); g.fillStyle = t ? '#22303a' : '#1a2026'; g.fillRect(0.15, 0.42, w - 0.3, 1.0); g.fillStyle = '#0b0c0d'; g.fillRect(0.4, 0.05, w - 0.8, 0.32); g.fillStyle = '#ffb02e'; g.font = 'bold 0.26px monospace'; g.textAlign = 'center'; g.fillText(t ? '42 NOWHERE' : '42', w / 2, 0.3); g.fillStyle = t ? '#fff3d0' : '#ff2a18'; for (const q of [0.12, w - 0.42]) g.fillRect(q, 1.72, 0.3, 0.2); }, { glow: 0.9 }); } k.block(dark, ...at(0), W + 0.02, 0.1, L + 0.04, { y: 0.28, yaw, collide: false });
  k.box(x, H / 2, z, W / 2, H / 2, L / 2, yaw); k.foot.push({ x, z, w: W, d: L, rail: false }); for (const s of [-1, 1]) { const a = at(-L / 2, s * (W / 2 - 0.08)), b = at(L / 2, s * (W / 2 - 0.08)); k.rail([a[0], H + 0.03, a[1]], [b[0], H + 0.03, b[1]]); }
}

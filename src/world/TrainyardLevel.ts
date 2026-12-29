/**
 * TRAIN YARD TAKEOFF (story chapter 7): a freight yard on a wet grey morning. The train in road 7 is about to leave.
 *
 *        x=+34 dock │ 22   14 │  5   -5 │ -14  -23 │ -32 the departing train
 *   z=-44  the forest gate ─ buffer stops ─ heaps of ballast between the roads
 *   z=-20  dock ramp   boxcars   FLAT WAGONS (up, along, off the end)   gondola   dead diesel
 *   z= +8  ................ gantry crane overhead, a box hanging from it ................   ramp up to the last flat: out
 *   z=+44  containers, three high, behind the bank
 *
 * Every running rail is ground. The yard's edge is a ballast bank all the way round; the ground is Terrain.ts.
 */
import * as THREE from 'three';
import { PlaceKit, plain, mat, glowMat, metreBox, type P2 } from './PlaceKit';
import { layTerrain, type Height } from './Terrain';
import { ballast, decking, shingles } from '../materials/GroundSurfaces';
import { boxcar, container, flatcar, gondola, locomotive, movingTrain, painted, PAINTS, tanker, track, DECK_H } from './Railway';
import { Greenery } from './Foliage';
import { towers } from './Skyline';
import { chainLink } from './ForestLevel';
import { boxTruck } from './HighwayLevel';
import { makeReflective } from '../rendering/PlanarReflections';
import { mulberry32, type V3 } from './LevelKit';
import type { Footprint } from './LevelRegistry';
import type { OfficeInterior } from './OfficeLevel';

const HX = 39, HZ = 45, Y = 0.35, D = Y + DECK_H + 0.08;
const HEAPS: [number, number, number, number][] = [[0, -21, 5.0, 1.55], [0.3, 7, 5.2, 1.75], [9.4, 22, 4.4, 1.35], [-18.4, 33, 4.8, 1.5], [-9.6, -34, 4.4, 1.3], [18.2, -33, 4.4, 1.35]];
export const yardHeight: Height = (x, z) => {
  let y = Y; const q = Math.pow(Math.pow(Math.abs(x) / HX, 8) + Math.pow(Math.abs(z) / HZ, 8), 1 / 8), e = (1 - q) * HX; y += 2.3 * Math.pow(Math.max(0, 1 - Math.max(e, -1) / 5.4), 2) + (e < -1 ? 0.2 : 0);
  for (const [hx, hz, r, h] of HEAPS) { const d = Math.hypot(x - hx, (z - hz) * 0.86) / r; if (d < 1) y += h * 0.5 * (1 + Math.cos(Math.PI * d)); } return y;
};
export const YARD = {
  spawn: { position: [4.6, Y + 0.7, -38] as V3, rotationDeg: 0 },
  letters: [[5, D + 0.6, -16], [0, Y + 2.0, 7], [33, D + 0.6, -4], [-5.75, 0.8, 24], [-14, Y + 2.6, -20], [-23, 2.6, 9]] as V3[],
  hidden: [22, D + 0.7, 9] as V3,
  crates: [[31, D - 0.05, -18], [35, D - 0.05, -10], [31.4, D - 0.05, 2], [10.4, Y, -6], [-9.4, Y, 2], [-18.6, Y, -30], [18.6, Y, 30], [-27.6, Y, 20]] as V3[],
  cash: [[33, D, 6.4], [-5, Y + 0.1, -31], [5, D + 0.1, -1]] as V3[],
  exit: { center: [-32, D + 1, 15] as V3, radius: 3.4, height: 6 },
  gaps: [
    { id: 'flatbed_gap', name: 'Rolling Stock', bonus: 350, from: [5, D + 0.7, -13.5] as V3, to: [5, D + 0.7, -8.5] as V3, radius: 3.0 },
    { id: 'dock_gap', name: 'Mind The Dock', bonus: 400, from: [29.6, D + 0.7, 7] as V3, to: [22, D + 0.7, 7] as V3, radius: 3.8 },
    { id: 'heap_gap', name: 'Slag Hop', bonus: 300, from: [0, Y + 2.0, -21] as V3, to: [0, Y + 0.7, -12.5] as V3, radius: 3.8 },
    { id: 'end_of_line', name: 'End Of The Line', bonus: 450, from: [5, D + 0.7, 2] as V3, to: [5, Y + 0.7, 9] as V3, radius: 4 },
  ],
  beats: [[[9.6, Y, -24], [9.6, Y, 6]], [[-9.6, Y, 14], [-9.6, Y, -16]], [[-27.6, Y, -20], [-27.6, Y, 6]], [[18, Y, 24], [2, Y, 34]], [[33, D - 0.05, 4], [33, D - 0.05, -20]]] as [V3, V3][],
};
let foot: Footprint[] = [];
export const yardFootprints = () => foot;

export function buildTrainyard(): OfficeInterior {
  const k = new PlaceKit('trainyard'), g = new Greenery(71), r = mulberry32(12);
  const conc = mat('concreteFloor', 0xb6b1a5, [0.6, 0.6]), brick = mat('brick', 0xa8705a, [0.9, 0.9]), dark = plain(0x26282a, 0.7, 0.2), steel = k.steel, yellow = plain(0xd8a11e, 0.55), rust = plain(0x7a4a30, 0.8, 0.2), wood = decking(0x9a8468);

  // ---- ground --------------------------------------------------------------------------------------------------------------
  const wetness = (x: number, z: number) => Math.max(0, Math.sin(x * 0.33 + 1.3) * Math.sin(z * 0.21 + 0.6 * Math.sin(x * 0.2)) - 0.55) * 2.2;
  layTerrain(k, ballast(), yardHeight, -56, 56, -62, 62, 1, (x, z, y, s) => { const road = [22, 14, 5, -5, -14, -23, -32].reduce((m, t) => Math.min(m, Math.abs(x - t)), 9), path = Math.max(0, 1 - Math.abs(Math.abs(road - 4.6)) / 1.6), n = 0.5 + 0.5 * Math.sin(x * 1.1 + Math.sin(z * 0.6)) * Math.sin(z * 0.45), w = wetness(x, z) * (y < Y + 0.1 ? 1 : 0), c = 0.86 + 0.12 * n + 0.14 * path - 0.3 * w + 0.05 * s; return [c * 1.0, c * (0.97 - 0.05 * (1 - path)), c * (0.92 - 0.08 * (1 - path))]; }, { solid: [-HX - 3, HX + 3, -HZ - 3, HZ + 3] });
  k.fence(-HX + 0.2, HX - 0.2, -HZ + 0.2, HZ - 0.2, 18);
  // Puddles, which show the sky.
  { const wet = new THREE.MeshStandardMaterial({ color: 0x4a4a48, roughness: 0.05, metalness: 0, transparent: true, opacity: 0.78, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }); makeReflective(wet, { strength: 0.9, ripple: 0.02, blur: 1.5 }); for (const [x, z, a, b] of [[9.6, -27, 1.5, 3.4], [-9.4, -9, 1.3, 4], [-0.4, -9, 1.6, 2.6], [18, 14, 1.2, 3.2], [-27.4, -8, 1.4, 4.4], [9.8, 6, 1.1, 2.4], [-18.6, 12, 1.3, 3.8], [26.4, 28, 2.0, 2.6], [-9.6, 32, 1.4, 2.4]]) { const s = new THREE.Shape(); for (let i = 0; i <= 28; i++) { const t = (i / 28) * 6.2832, q = 1 + 0.16 * Math.sin(t * 3 + x) + 0.1 * Math.sin(t * 5 + z); const px = Math.cos(t) * a * q, pz = Math.sin(t) * b * q; if (i) s.lineTo(px, pz); else s.moveTo(px, pz); } const m = new THREE.Mesh(new THREE.ShapeGeometry(s), wet); m.geometry.setAttribute('uv1', m.geometry.getAttribute('uv')); m.rotation.x = -Math.PI / 2; m.position.set(x, Y + 0.012, z); m.renderOrder = 1; m.receiveShadow = true; k.addLoose(m); } }

  // ---- seven roads -------------------------------------------------------------------------------------------------------------
  track(k, 22, -36, 38, Y, { skip: [[-29, 15]] }); track(k, 14, -36, 38, Y, { skip: [[15, 30]] }); track(k, 5, -33, 38, Y, { skip: [[-32, 6]] }); track(k, -5, -38, 38, Y); track(k, -14, -36, 38, Y, { skip: [[-27, -13], [5, 33]] }); track(k, -23, -36, 38, Y, { skip: [[-28, 3]] }); track(k, -32, -60, 60, Y, { grind: false });
  for (const x of [22, 14, -14, -23]) { k.block(rust, x, -37, 0.2, 1.1, 0.3, { y: Y, collide: false }); k.block(plain(0xa8281c, 0.6), x, -36.6, 2.4, 0.5, 0.3, { y: Y + 0.75, collide: false }); for (const s of [-1, 1]) k.tube(rust, [x + s * 0.75, Y + 0.1, -38.4], [x + s * 0.75, Y + 1.0, -36.8], 0.07); k.box(x, Y + 0.6, -37, 1.2, 0.65, 0.5); k.rail([x - 1.2, Y + 1.28, -36.6], [x + 1.2, Y + 1.28, -36.6]); k.glow(0xff2010, 4, 0.16, 0.16, 0.05, x, Y + 1.0, -36.43); }
  boxcar(k, 22, -22.4, Y, PAINTS[0], 'STONKS & SOUTHERN'); boxcar(k, 22, -9.2, Y, PAINTS[1], 'HODL LINE', { open: true }); flatcar(k, 22, 7.4, Y, { L: 13, ramps: [false, true], stakes: false });
  tanker(k, 14, 22.6, Y, 0x2b2d2f); flatcar(k, 5, -20, Y, { L: 12, ramps: [true, false] }); flatcar(k, 5, -4.4, Y, { L: 12.4, ramps: [false, true], run: 4.6 });
  gondola(k, -14, -20, Y, PAINTS[2], ballast(0xd8cfc0)); flatcar(k, -14, 12, Y, { L: 12.6, stakes: false }); container(k, -14, 15.1, D - 0.02, PAINTS[3], { name: 'DIP BUYER' }); boxcar(k, -14, 26, Y, PAINTS[5], 'BEAR & SONS');
  locomotive(k, -23, -5, Y, 0x5f5a50, 0x8a4a2c, { no: '1929' }); boxcar(k, -23, -20.4, Y, PAINTS[6], '');
  // Road 7: brakes off, engine running.
  for (const [z, c, n] of [[-44, 3, ''], [-30.6, 7, 'STONKS & SOUTHERN'], [-17.2, 1, ''], [-3.8, 4, 'HODL LINE']] as [number, number, string][]) boxcar(k, -32, z, Y, PAINTS[c], n); flatcar(k, -32, 14, Y, { L: 13, stakes: false }); k.prism(plain(0xb08a4a, 0.62, 0.15), [[-4.4, 0], [0, DECK_H + 0.08], [0, DECK_H - 0.1], [-4.0, 0]], 3.4, -30.55, 14, -Math.PI / 2, { y: Y }); k.block(yellow, -30.6, 12.2, 0.5, 0.03, 0.1, { y: D, collide: false }); boxcar(k, -32, 27.6, Y, PAINTS[0], 'WESTBOUND'); locomotive(k, -32, 42.4, Y, 0x2a4a6c, 0xd8a11e, { lit: true, no: '0420' });
  smoke(k, -32, Y + 4.2, 41.6);

  // ---- the dock --------------------------------------------------------------------------------------------------------------------
  { const x0 = 29, x1 = 37.4, z0 = -22, z1 = 8, h = D - 0.05; k.block(conc, (x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, h, z1 - z0, { map: false }); k.foot.push({ x: x0 + 0.3, z: (z0 + z1) / 2, w: 0.6, d: z1 - z0, rail: true }); for (const [z, yaw] of [[z0, 0], [z1, Math.PI]] as P2[]) k.prism(conc, [[-6.4, Y - 0.05], [0, h], [0, 0], [-6.4, 0]], x1 - x0 + 0.6, (x0 + x1) / 2 + 0.3, z, yaw); k.block(yellow, x0 + 0.03, (z0 + z1) / 2, 0.1, 0.16, z1 - z0, { y: h - 0.15, collide: false }); for (const [a, b] of [[z0 + 0.4, z0 + 14], [z0 + 16, z1 - 0.4]]) k.rail([x0 + 0.02, h + 0.04, a], [x0 + 0.02, h + 0.04, b]);
    k.block(brick, x1 + 1.4, (z0 + z1) / 2, 2.6, 6.4, z1 - z0 + 4, { y: 0, map: false }); for (let z = z0 + 3.4; z < z1; z += 7) { k.block(painted(0x5a6a70), x1 + 0.06, z, 0.12, 3.0, 3.6, { y: h, collide: false }); k.block(dark, x1 + 0.08, z, 0.14, 0.3, 4.0, { y: h + 3.0, collide: false }); k.glow(0xffd8a0, 4, 0.14, 0.12, 0.7, x1 - 0.1, h + 3.55, z); }
    for (const z of [-19, -11, -3, 5]) { k.block(steel, 30.8, z, 0.2, 4.0, 0.2, { y: h }); } k.prism(painted(0x7a8588), [[-4.4, -0.3], [4.4, 0.5], [4.4, 0.36], [-4.4, -0.44]], z1 - z0 + 1.4, (x0 + x1) / 2 + 0.2, (z0 + z1) / 2, Math.PI / 2, { y: h + 4.3, collide: false, map: false }); for (const z of [-15, 1]) k.light(33, h + 3.6, z, 0xffd6a0, 9, 14); k.board(9, 1.1, x1 + 0.08, h + 5.1, -7, -Math.PI / 2, 60, (c, w, hh) => { c.fillStyle = '#e8dfc8'; c.fillRect(0, 0, w, hh); c.fillStyle = '#2a3a44'; c.font = 'bold 0.72px Arial'; c.textAlign = 'center'; c.fillText('STONKS & SOUTHERN FREIGHT', w / 2, 0.82, w - 0.4); });
    k.ledge(wood, [34.6, -16], [34.6, -8], 1.2, 0.5, { y: h, edge: null }); k.ledge(wood, [34.6, -2], [34.6, 4], 1.2, 0.5, { y: h, edge: null }); }

  // ---- things that lie about ------------------------------------------------------------------------------------------------------------
  const sleepers = (x: number, z0: number, z1: number, h: number) => { for (let i = 0; i * 0.16 < h; i++) k.block(plain([0x4a3c30, 0x54443a, 0x43372c][i % 3], 0.95), x, (z0 + z1) / 2, 1.0 - (i % 2) * 0.05, 0.15, z1 - z0 - (i % 2) * 0.1, { y: Y + i * 0.16, collide: false }); k.box(x, Y + h / 2, (z0 + z1) / 2, 0.5, h / 2, (z1 - z0) / 2); for (const s of [-0.46, 0.46]) k.rail([x + s, Y + h + 0.03, z0 + 0.1], [x + s, Y + h + 0.03, z1 - 0.1]); k.foot.push({ x, z: (z0 + z1) / 2, w: 1, d: z1 - z0, rail: true }); };
  sleepers(-9.6, -27, -19, 0.48); sleepers(9.6, 9.4, 16.4, 0.48); sleepers(-18.4, 16.6, 25, 0.64); sleepers(18.2, -20, -11, 0.48); sleepers(-27.6, -30, -23, 0.48);
  for (const [x, z, a] of [[9.6, -14.8, 0], [-9.6, 21, 0], [26.4, 21, 0.4], [-18.6, -8, 0]]) { const s = 0.95; for (const q of [-0.42, 0.42]) { const c = new THREE.CylinderGeometry(s, s, 0.09, 26); c.rotateZ(Math.PI / 2); c.setAttribute('uv1', c.getAttribute('uv')); const p = PlaceKit.at(x, z, a, 0, q); k.mesh(c, wood, p[0], Y + s, p[1], { ry: a, cast: true }); } const c = new THREE.CylinderGeometry(0.55, 0.55, 0.8, 20); c.rotateZ(Math.PI / 2); c.setAttribute('uv1', c.getAttribute('uv')); k.mesh(c, dark, x, Y + s, z, { ry: a, cast: true }); k.box(x, Y + s * 0.72, z, 0.48, s * 0.72, s * 0.92, a); k.foot.push({ x, z, w: 1, d: 1.9, rail: false }); }
  k.quarter(wood, 26.6, 33, 0, 9, 1.7, 2.4, 1.0, { y: Y }); k.quarter(wood, -9.6, 36.0, 0, 5, 1.6, 2.3, 0.8, { y: Y }); k.kicker(wood, -27.6, 28, Math.PI, 3.4, 2.8, 0.95, { y: Y }); boxTruck(k, 27.2, -30.6, 0.5, 0x3c6a54, 0xe2dccb, 'BAGHOLDERS BAGELS', false);

  // ---- overhead ---------------------------------------------------------------------------------------------------------------------------
  crane(k, 14, yellow, dark); signalBox(k, 33.4, 24, Y); waterTower(k, 33.2, -36.5, Y, rust); for (const [x, z, a] of [[18.2, -4, -1.2], [-18.4, -34, 0.6], [-9.6, 10, 2.4], [18.4, 36, -2.4]]) mast(k, x, z, a);
  for (const [x, z, s] of [[-7.4, -32, 1], [16.4, 34, 0], [-25.4, 32, 0]] as [number, number, number][]) { k.tube(dark, [x, Y, z], [x, Y + 4.6, z], 0.07); k.block(dark, x, z, 0.42, 1.3, 0.16, { y: Y + 3.5, collide: false }); for (const [q, c, on] of [[4.45, 0xff2a18, !s], [4.12, 0xffb020, false], [3.79, 0x30e070, !!s]] as [number, number, boolean][]) k.mesh(new THREE.SphereGeometry(0.1, 10, 8), glowMat(c, on ? 7 : 0.12), x, Y + q, z - 0.08); k.box(x, Y + 2, z, 0.1, 2, 0.1); }

  // ---- behind the bank ---------------------------------------------------------------------------------------------------------------------------
  { let i = 0; for (let x = -27; x < 36; x += 6.5) { const n = 1 + Math.floor(r() * 3); for (let q = 0; q < n; q++) container(k, x, 49.6, 2.4 + q * 2.6, PAINTS[(i++ * 3 + 2) % 8], { yaw: Math.PI / 2, collide: false, name: r() < 0.4 ? ['HODL LINE', 'DIP BUYER', 'YOLO', 'MARGIN'][Math.floor(r() * 4)] : '' }); } for (let z = -30; z < 40; z += 6.6) if (z > 12) { const n = 1 + Math.floor(r() * 3); for (let q = 0; q < n; q++) container(k, 43.4, z, 2.4 + q * 2.6, PAINTS[(i++ * 5 + 1) % 8], { collide: false }); } }
  { const mesh = chainLink(), z = -47; for (let x = -56; x < 56; x += 3) { if (x > 1.6 && x < 7) continue; const y = yardHeight(x + 1.5, z) - 0.1, m = new THREE.Mesh(new THREE.PlaneGeometry(3, 2.6), mesh); (m.geometry.getAttribute('uv') as THREE.BufferAttribute).array.forEach((v, q, a) => { a[q] = v * (q % 2 ? 5.7 : 6.6); }); m.position.set(x + 1.5, y + 1.3, z); k.addLoose(m); k.tube(steel, [x, y - 0.5, z], [x, y + 2.7, z], 0.04); } }
  for (let i = 0; i < 60; i++) { const x = -70 + r() * 140, z = -52 - r() * 34; g.fir(x, z, 12 + r() * 10, { y: 1.8, bare: 0.08 }); } for (let i = 0; i < 130; i++) { const a = r() * 6.283, x = Math.cos(a) * (HX - 1.5) * (0.96 + r() * 0.1), z = Math.sin(a) * (HZ - 1) * (0.96 + r() * 0.1); g.tuft(x, z, 0.3 + r() * 0.5, { y: yardHeight(x, z) - 0.03, tint: 0xa89c64 }); } for (let i = 0; i < 90; i++) { const t = [22, 14, 5, -5, -14, -23][Math.floor(r() * 6)], x = t + (r() - 0.5) * 2.4, z = -36 + r() * 72; g.tuft(x, z, 0.14 + r() * 0.2, { y: yardHeight(x, z), tint: 0x9a9458 }); } k.addLoose(g.build());
  towers(k, [[-92, 60, 22, 30], [-74, 84, 18, 22], [-40, 104, 26, 26], [-8, 112, 22, 40], [22, 106, 24, 30], [52, 96, 20, 46], [84, 70, 24, 34], [104, 30, 20, 26], [112, -10, 24, 38], [-108, 20, 22, 24]].map(([x, z, w, h]) => ({ x, z, w, d: 18, h, y: -2 })), { lit: 0.22, glow: 0.7, seed: 6 });
  // The main line, over the road-7 side: something long going somewhere.
  const far = -50; k.floor(ballast(0xc8c0b4), far - 4, far + 4, -140, 140, 1.9); track(k, far, -140, 140, 1.9, { grind: false }); const train = movingTrain(11); train.position.set(far, 1.9, 0); train.traverse((o) => { o.castShadow = false; }); k.addLoose(train); k.onTick((t) => { train.position.z = ((t * 13 + 60) % 430) - 215; });

  const out = k.done({ width: 2 * HX, depth: 2 * HZ, height: 20 }, 80); foot = k.foot; out.floors = [{ y: Y + 0.012, x0: -HX, x1: HX, z0: -HZ, z1: HZ }]; void shingles; return out;
}
/** Grey puffs from the stack, going up and away. */
function smoke(k: PlaceKit, x: number, y: number, z: number): void { const S = 64, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d')!, G = g.createRadialGradient(32, 32, 2, 32, 32, 31); G.addColorStop(0, 'rgba(70,72,76,.55)'); G.addColorStop(0.6, 'rgba(86,88,92,.22)'); G.addColorStop(1, 'rgba(90,92,96,0)'); g.fillStyle = G; g.fillRect(0, 0, S, S); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const N = 9, puffs = Array.from({ length: N }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.name = 'smoke'; k.addLoose(s); return s; }); k.onTick((time) => puffs.forEach((s, i) => { const f = (time * 0.24 + i / N) % 1; s.position.set(x + f * 1.6 + Math.sin(i * 9 + f * 4) * 0.25, y + f * 5.6, z - f * 4.2); s.scale.setScalar(0.7 + f * 3.2); s.material.opacity = 0.75 * Math.min(1, f * 8) * (1 - f); s.material.rotation = i + f; })); }
function crane(k: PlaceKit, z: number, m: THREE.Material, dark: THREE.Material): void {
  const x = 18.3, H = 11; for (const s of [-1, 1]) { const X = s * x; for (const q of [-2.2, 2.2]) { k.tube(m, [X, Y + 0.3, z + q], [X - s * 0.5, Y + H, z + q * 0.35], 0.2, 10); k.box(X, Y + 1.5, z + q, 0.26, 1.6, 0.26); k.block(dark, X, z + q, 0.7, 0.45, 1.1, { y: Y, collide: false }); } k.tube(m, [X, Y + 3.4, z - 1.7], [X, Y + 3.4, z + 1.7], 0.12); k.tube(m, [X, Y + 3.4, z - 1.7], [X - s * 0.3, Y + 7.4, z + 1.2], 0.08); k.tube(m, [X - s * 0.3, Y + 7.4, z - 1.2], [X, Y + 3.4, z + 1.7], 0.08); }
  for (const q of [-0.8, 0.8]) k.block(m, 0, z + q, 2 * x + 5, 0.9, 0.35, { y: Y + H - 0.2, collide: false }); for (let i = -5; i <= 5; i++) k.block(m, i * 3.6, z, 0.2, 0.3, 1.6, { y: Y + H, collide: false }); k.block(dark, 9.5, z, 2.2, 0.8, 2.4, { y: Y + H + 0.7, collide: false }); k.block(plain(0xe9e2cc, 0.5), 11.9, z, 1.5, 1.8, 1.7, { y: Y + H - 2.4, collide: false }); k.block(plain(0x24323c, 0.12), 11.9, z - 0.87, 1.3, 1.0, 0.04, { y: Y + H - 1.8, collide: false }); for (const a of [-1.1, 1.1]) for (const b of [-0.9, 0.9]) k.tube(dark, [9.5 + a, Y + H + 0.7, z + b], [9.5 + a, Y + 7.3, z + b], 0.025, 5); k.block(m, 9.5, z, 2.5, 0.25, 6.1, { y: Y + 7.1, collide: false }); container(k, 9.5, z, Y + 4.5, PAINTS[1], { name: 'TO THE MOON', collide: false }); k.board(8, 0.9, 0, Y + H + 0.25, z - 1.0, Math.PI, 60, (c, w) => { c.clearRect(0, 0, 20, 2); c.fillStyle = '#2a2a2a'; c.font = 'bold 0.66px Arial'; c.textAlign = 'center'; c.fillText('SWL  40 T', w / 2, 0.68); }, { alpha: true });
}
function signalBox(k: PlaceKit, x: number, z: number, y: number): void { const b = mat('brick', 0xa8705a, [0.9, 0.9]), w = plain(0xe8e0c8, 0.6), t = plain(0x355a44, 0.6); k.block(b, x, z, 4.4, 2.6, 6.6, { y }); k.block(w, x, z, 4.6, 2.4, 6.8, { y: y + 2.6 }); for (const s of [-1, 1]) { k.board(6.4, 1.3, x + s * 2.32, y + 3.95, z, s * Math.PI / 2, 60, pane, { glow: 0.7 }); k.board(4.2, 1.3, x, y + 3.95, z + s * 3.42, s > 0 ? 0 : Math.PI, 60, pane, { glow: 0.7 }); } k.prism(shingles(0x4d5258), [[-4.0, 0], [0, 1.5], [4.0, 0], [4.0, -0.2], [0, 1.26], [-4.0, -0.2]], 5.6, x, z, 0, { y: y + 5.1, collide: false, map: false }); k.board(2.6, 0.5, x - 2.34, y + 2.9, z, -Math.PI / 2, 90, (c, a, h) => { c.fillStyle = '#2a3a5a'; c.fillRect(0, 0, a, h); c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = 'bold 0.3px Arial'; c.fillText('YARD  NORTH', a / 2, 0.36); }); for (let i = 0; i < 9; i++) k.block(t, x - 2.7, z + 3.0 - i * 0.32, 0.9, 0.06, 0.34, { y: y + 0.28 * (i + 1), collide: false }); }
const pane = (c: CanvasRenderingContext2D, a: number, h: number) => { const G = c.createLinearGradient(0, 0, 0, h); G.addColorStop(0, '#ffe2ac'); G.addColorStop(1, '#b9844a'); c.fillStyle = G; c.fillRect(0, 0, a, h); c.fillStyle = '#e8e0c8'; for (let i = 0; i <= 6; i++) c.fillRect((i / 6) * (a - 0.08), 0, 0.08, h); c.fillRect(0, h * 0.5, a, 0.05); };
function waterTower(k: PlaceKit, x: number, z: number, y: number, m: THREE.Material): void { const T = 7.6; for (const a of [0.785, 2.356, 3.927, 5.498]) { const c = Math.cos(a), s = Math.sin(a); k.tube(m, [x + c * 2.3, y, z + s * 2.3], [x + c * 1.7, y + T, z + s * 1.7], 0.12); k.box(x + c * 2.25, y + 1.5, z + s * 2.25, 0.16, 1.5, 0.16); for (const [p, q] of [[0.1, 0.5], [0.5, 0.95]]) { const n = a + 1.571, L = (f: number) => 2.3 - 0.6 * f; k.tube(m, [x + c * L(p), y + T * p, z + s * L(p)], [x + Math.cos(n) * L(q), y + T * q, z + Math.sin(n) * L(q)], 0.035, 5); } } const g = new THREE.CylinderGeometry(2.5, 2.5, 3.6, 30); (g.getAttribute('uv') as THREE.BufferAttribute).array.forEach((v, i, a) => { a[i] = v * (i % 2 ? 1.8 : 6); }); g.setAttribute('uv1', g.getAttribute('uv')); k.mesh(g, painted(0xa89c88), x, y + T + 1.8, z, { cast: true }); const c = new THREE.ConeGeometry(2.7, 1.3, 30); c.setAttribute('uv1', c.getAttribute('uv')); k.mesh(c, m, x, y + T + 4.2, z, { cast: true }); k.tube(m, [x, y, z], [x, y + T, z], 0.16); void metreBox; }
function mast(k: PlaceKit, x: number, z: number, a: number): void { const m = plain(0x767d84, 0.5, 0.5), y = yardHeight(x, z), H = 10.5; k.mesh(new THREE.CylinderGeometry(0.09, 0.17, H, 10), m, x, y + H / 2, z, { cast: true }); k.box(x, y + 2, z, 0.17, 2, 0.17); k.tube(m, [...(PlaceKit.at(x, z, a, 0, -1) as P2)].flatMap((v, i) => (i ? [y + H, v] : [v])) as V3, [...(PlaceKit.at(x, z, a, 0, 1) as P2)].flatMap((v, i) => (i ? [y + H, v] : [v])) as V3, 0.05); for (const s of [-0.8, 0, 0.8]) { const p = PlaceKit.at(x, z, a, 0.1, s); const b = k.block(plain(0x2a2d30), p[0], p[1], 0.5, 0.42, 0.2, { y: y + H - 0.1, yaw: a, collide: false }); b.rotation.order = 'YXZ'; b.rotation.x = 0.5; const q = PlaceKit.at(x, z, a, 0.22, s), l = k.block(glowMat(0xffe0b0, 7), q[0], q[1], 0.42, 0.32, 0.03, { y: y + H - 0.12, yaw: a, collide: false, cast: false }); l.rotation.order = 'YXZ'; l.rotation.x = 0.5; } const p = PlaceKit.at(x, z, a, 2.2); k.light(p[0], y + H - 0.8, p[1], 0xffd8a4, 34, 24); }

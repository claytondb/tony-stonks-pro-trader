/**
 * STREET SMART (free skate): Exchange Square, a financial district plaza at lunchtime. Three levels, 1.4 m apart, and a way back up.
 *
 *   z=-38  THE STONK EXCHANGE: colonnade, ticker ─────────────┐
 *   z=-28  upper terrace, y 2.8: ledges, a wave at each end   │ y 2.8
 *   z=-20  banks ══ steps and handrail ══ banks               │ Broker Street,
 *   z=  0  the square, y 1.4: tower whose wall curves out of  │ sloping down;
 *          the ground │ drained fountain, bronze chair │ trees│ a kinked ledge
 *   z= 18  banks ══ long steps, hubbas, rails ══ banks ═══════╯ all the way
 *   z= 24  pavement, taxis, roadworks                           y 0
 *   z= 38  the metro viaduct: one curved wall, round the corner and up the side
 *
 * The lap: terrace, steps, fountain, steps, viaduct, and either back up the banks or round the corner and up Broker Street.
 * Everything curved is a building or a wall that could be there; nothing is a ramp.
 */
import * as THREE from 'three';
import { flat, PlaceKit, plain, mat, glowMat, type P2 } from './PlaceKit';
import { pathArc, pathStraight, type CopingPt } from './WrapTransition';
import { cutStone } from '../materials/GroundSurfaces';
import { glazedTile } from '../materials/FloorSurfaces';
import { MaterialLibrary } from '../materials/MaterialLibrary';
import { addWear } from '../materials/MaterialPatch';
import { buildOfficeChair, dressChair } from './ChairModel';
import { loadSculpture, type Sculpture } from '../player/Sculpture';
import { Greenery } from './Foliage';
import { CAR_PAINTS } from './Fleet';
import { jersey } from './HighwayLevel';
import { towers, cityRing, type Tower } from './Skyline';
import { canvasTex, mulberry32, type V3 } from './LevelKit';
import type { Footprint } from './LevelRegistry';
import type { OfficeInterior } from './OfficeLevel';

const P = 1.4, T = 2.8, X = 32, ZS = 38, E = 22.3, RAMP: P2 = [5, -20], F = { x: -5, z: 1.4, r: 8.3, d: 2.4 }, STEPS: P2 = [-12.4, 2.4];
/** Broker Street's height at z. */
const street = (z: number) => T * Math.min(1, Math.max(0, (RAMP[0] - z) / (RAMP[0] - RAMP[1])));
export const PLAZA = {
  spawn: { position: [0, T + 0.7, -31] as V3, rotationDeg: 0 },
  letters: [[0, 3.6, -17.6], [0.2, 0.9, 4.6], [11.9, P + 1.3, -3.4], [-30.6, 4.7, 2], [-1, 2.0, 20.4], [22, 2.7, -3]] as V3[],
  hidden: [-12.4, T + 0.9, -36.9] as V3,
  bins: [[-17, P, -12.4], [8.6, P, -12.8], [19.6, P, 16.2], [-27.4, P, 16.4], [-15, 0, 25.6], [20.4, 0, 25.4], [-20, T, -34.2], [20, T, -34.2]] as V3[],
  gaps: [
    { id: 'opening_bell', name: 'Opening Bell', bonus: 400, from: [0, T + 0.7, -20.6] as V3, to: [0, P + 0.7, -13.2] as V3, radius: 4.2 },
    { id: 'nine_to_five', name: 'Nine To Five', bonus: 500, from: [-5, P + 0.7, 17.4] as V3, to: [-5, 0.7, 25.4] as V3, radius: 5 },
    { id: 'glass_ceiling', name: 'Bear Raid', bonus: 350, from: [13, P + 0.8, 8.4] as V3, to: [13, P + 0.7, 15.4] as V3, radius: 3.6 },
    { id: 'hail_a_cab', name: 'Hail A Cab', bonus: 550, from: [6.8, 1.7, 30.6] as V3, to: [15.4, 0.7, 30.6] as V3, radius: 3.4 },
    { id: 'short_sale', name: 'Short Sale', bonus: 300, from: [21.4, P + 0.7, 12] as V3, to: [27.6, 0.7, 12] as V3, radius: 3.8 },
  ],
  beats: [[[-16, T, -24], [16, T, -24]], [[-22, P, -8], [-22, P, 10]], [[8, P, -10], [8, P, 14]], [[-20, 0, 25], [8, 0, 25]], [[28, 0, 14], [28, 0, 30]]] as [V3, V3][],
};
let foot: Footprint[] = [];
export const plazaFootprints = () => foot;
let chair: Sculpture | null = null;
/** The statue is the player's own chair. */
export async function readyStatue(): Promise<void> { chair ??= await loadSculpture('chair'); }

export function buildPlaza(): OfficeInterior {
  const k = new PlaceKit('plaza'), g = new Greenery(41), r = mulberry32(77);
  const slab = cutStone(0x9d9384, { slabs: [2, 4], vary: 0.13 }), light = cutStone(0xaba090, { slabs: [2, 2], vary: 0.06 }), stone = cutStone(0x8f877b, { vary: 0 }), dark = cutStone(0x4d4a49, { vary: 0, polish: 0.36, fleck: 0.8 }), lime = cutStone(0xcbbd9f, { slabs: [1, 2], vary: 0.04, fleck: 0.35, polish: 0.8 }), conc = mat('concreteFloor', 0xb4b0a6, [0.6, 0.6]), steel = k.steel, iron = plain(0x2c3136, 0.45, 0.6), brass = plain(0xb08a3c, 0.32, 0.85);
  const road = MaterialLibrary.get('asphalt', { repeat: [1, 1], color: 0xffffff }).clone(); road.color.setRGB(1.7, 1.62, 1.5);
  const pave = mat('sidewalk', 0xb9b4a8, [1, 1]);

  // ---- the ground: street, square with a round hole in it, terrace, and the street that climbs from one to the other ---------------
  k.floor(pave, -X - 1, X + 1, 18, 26.4); k.floor(road, -X - 1, X + 1, 26.4, ZS + 1); k.floor(road, E, X + 1, 5, 18);
  for (const z of [26.42]) k.block(light, 0, z, 2 * X + 2, 0.03, 0.26, { collide: false });
  const plate = new THREE.Shape([[-X - 1, RAMP[1]], [E - 0.6, RAMP[1]], [E - 0.6, RAMP[0] - 0.1], [E, RAMP[0] - 0.1], [E, 18], [-X - 1, 18]].map(([x, z]) => new THREE.Vector2(x, z))), hole = new THREE.Path(); hole.absarc(F.x, F.z, F.r, 0, Math.PI * 2, false); plate.holes.push(hole);
  const shape = plate.extractPoints(48), closed = new THREE.Shape(shape.shape); closed.holes.push(new THREE.Path(shape.holes[0])); const pg = flat(closed, P); k.mesh(pg, slab, 0, 0, 0); k.trimesh({ vertices: Float32Array.from(pg.getAttribute('position').array as Float32Array), indices: Uint32Array.from(pg.index!.array) });
  k.floor(slab, -X - 1, X + 1, -40, RAMP[1], T, 0.6);
  k.prism(road, [[0, 0], [RAMP[0] - RAMP[1], T], [RAMP[0] - RAMP[1], 0]], X + 1 - E + 0.2, (X + 1 + E - 0.2) / 2, RAMP[0], Math.PI, { map: false, cast: false });
  // Banks: terrace to square, square to street, square to Broker Street; round off the two corners.
  const bank = (x0: number, x1: number, z1: number, run: number, y0: number, y1: number) => { k.prism(light, [[0, 0], [run, y1 - y0], [run, 0]], x1 - x0, (x0 + x1) / 2, z1, Math.PI, { y: y0, cast: false }); k.block(dark, (x0 + x1) / 2, z1 - run - 0.17, x1 - x0, 0.02, 0.34, { y: y1, collide: false, cast: false }); };
  bank(-X - 1, -6.9, -15.2, 4.8, P, T); bank(6.9, E - 0.6, -15.2, 4.8, P, T); bank(-X - 1, STEPS[0] - 0.5, 22.6, 4.6, 0, P); bank(STEPS[1] + 0.5, E, 22.6, 4.6, 0, P);
  k.prism(light, [[0, 0], [4.6, P], [4.6, 0]], 18 - RAMP[0] + 0.1, E + 4.6, (18 + RAMP[0] - 0.1) / 2, -Math.PI / 2, { cast: false }); k.block(dark, E - 0.17, (18 + RAMP[0]) / 2, 0.34, 0.02, 18 - RAMP[0], { y: P, collide: false, cast: false });
  corner(k, light, E, 18, 0); corner(k, light, E, RAMP[0] - 0.1, Math.PI / 2);

  // ---- steps, with something to grind either side and down the middle ---------------------------------------------------------------
  flight(k, stone, light, -6.4, 6.4, RAMP[1], T, 4.8, P, 8); flight(k, stone, light, STEPS[0], STEPS[1], 18, P, 4.6, 0, 8);
  for (const s of [-6.65, 6.65]) hubba(k, dark, steel, s, RAMP[1], T, 4.8, P); for (const s of [STEPS[0] - 0.25, STEPS[1] + 0.25]) hubba(k, dark, steel, s, 18, P, 4.6, 0);
  handrail(k, steel, 0, RAMP[1], T, 4.8, P); for (const x of [-8.6, -1.4]) handrail(k, steel, x, 18, P, 4.6, 0);

  // ---- the kinked wall between the square and Broker Street ----------------------------------------------------------------------------
  { const zk = -7.5, top = P + 0.45, hi = T + 0.45, z0 = RAMP[1], z1 = RAMP[0] - 0.1, x = E - 0.3; k.prism(dark, [[z0, 0], [z1, 0], [z1, top], [zk, top], [z0, hi]], 0.6, x, 0, 0, { map: false }); k.rail([x, hi + 0.03, z0 + 0.05], [x, top + 0.03, zk]); k.rail([x, top + 0.03, zk], [x, top + 0.03, z1 - 0.05]);
    for (const s of [-0.29, 0.29]) { k.tube(steel, [x + s, hi, z0], [x + s, top, zk], 0.025); k.tube(steel, [x + s, top, zk], [x + s, top, z1], 0.025); } k.foot.push({ x, z: (z0 + z1) / 2, w: 0.6, d: z1 - z0, rail: true }); }

  // ---- the fountain: drained for cleaning since the crash ----------------------------------------------------------------------------------
  { const n = 48, path = pathArc(F.x, F.z, F.r, 0, Math.PI * 2, n, false), y = P + 0.07, seg: V3[] = []; for (let i = 0; i < 16; i++) { const a = path[i * 3], b = path[(i + 1) * 3]; seg.push([a.x, y, a.z], [b.x, y, b.z]); } const basin = glazedTile({ tile: 0x5fa39c, grout: 0xb9b7a8, n: 16, vary: 0.2, gloss: 0.22, crazed: 0.4, repeat: [1, 1] });
    k.bank(path, { height: P, depth: F.d, uvScale: 2 }, basin, steel, seg); const c = new THREE.Shape(); c.absarc(F.x, F.z, F.r - F.d + 0.05, 0, Math.PI * 2, false); k.mesh(flat(new THREE.Shape(c.getPoints(48)), 0.012), basin, 0, 0, 0);
    const band = new THREE.Shape(); band.absarc(F.x, F.z, F.r + 0.55, 0, Math.PI * 2, false); const bandS = new THREE.Shape(band.getPoints(48)); bandS.holes.push(new THREE.Path(new THREE.Path().absarc(F.x, F.z, F.r + 0.01, 0, Math.PI * 2, false).getPoints(48))); k.mesh(flat(bandS, P + 0.014), dark, 0, 0, 0); k.foot.push({ x: F.x, z: F.z, w: 2 * F.r, d: 2 * F.r, rail: true });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832 + 0.26, q = 4.4; k.mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.1, 12), brass, F.x + Math.cos(a) * q, 0.05, F.z + Math.sin(a) * q); k.mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.02, 16), iron, F.x + Math.cos(a) * q, 0.02, F.z + Math.sin(a) * q); }
    k.paint(F.x - 6.2, F.x + 6.2, F.z - 6.2, F.z + 6.2, 48, (c2) => { for (let i = 0; i < 90; i++) { const a = r() * 6.28, q = 1.8 + r() * 4; c2.fillStyle = r() < 0.7 ? 'rgba(206,150,70,.95)' : 'rgba(200,204,208,.95)'; c2.beginPath(); c2.arc(F.x + Math.cos(a) * q, F.z + Math.sin(a) * q, 0.035, 0, 7); c2.fill(); } c2.strokeStyle = 'rgba(70,92,84,.35)'; for (const q of [5.75, 5.6, 5.3]) { c2.lineWidth = 0.05 + r() * 0.1; c2.beginPath(); c2.arc(F.x, F.z, q, r() * 3, 3.4 + r() * 3); c2.stroke(); } }, { opacity: 0.9 });
    statue(k, stone, dark, brass); }

  // ---- the tower whose wall comes out of the ground, and the viaduct ------------------------------------------------------------------------------
  const wave = cutStone(0x8b8176, { slabs: [1, 3], vary: 0.07, polish: 0.4 }), y1 = P + 2.5;
  k.bank(pathStraight(-X, 15, -X, -12.6, 1, 0, 14), { height: 2.5, depth: 3.0, taperStart: 3, taperEnd: 3, deck: () => 0.7, y: P, uvScale: 3 }, wave, steel, [[-X, y1 + 0.07, 11.6], [-X, y1 + 0.07, 1.2], [-X, y1 + 0.07, 1.2], [-X, y1 + 0.07, -9.4]]);
  const R = 5.5, via: CopingPt[] = [...pathStraight(-27, ZS, X - R, ZS, 0, -1, 16), ...pathArc(X - R, ZS - R, R, Math.PI / 2, 0, 12), ...pathStraight(X, ZS - R, X, 7, -1, 0, 10, true)], vy = 2.27, arc = pathArc(X - R, ZS - R, R, Math.PI / 2, 0, 4, false), curve: V3[] = [];
  for (let i = 0; i < 4; i++) curve.push([arc[i].x, vy, arc[i].z], [arc[i + 1].x, vy, arc[i + 1].z]);
  k.bank(via, { height: 2.2, depth: 2.8, taperStart: 3, taperEnd: 3.4, deck: () => 0.7, uvScale: 3 }, conc, steel, [[-23.4, vy, ZS], [0, vy, ZS], [0, vy, ZS], [X - R, vy, ZS], ...curve, [X, vy, ZS - R], [X, vy, 11]]);
  viaduct(k, conc, iron, light); shopfronts(k, lime, dark, iron, brass);

  // ---- on the square ----------------------------------------------------------------------------------------------------------------------------------
  const planter = (x: number, z0: number, z1: number, y: number, trees: number[], w = 2.2) => {
    k.ledge(light, [x, z0], [x, z1], w, 0.5, { y, cap: dark, capH: 0.09 }); k.block(plain(0x43362a, 1), x, (z0 + z1) / 2, w - 0.7, 0.04, z1 - z0 - 0.7, { y: y + 0.5, collide: false }); g.hedge(x, (z0 + z1) / 2, w - 1.0, 0.34, z1 - z0 - 1.1, { y: y + 0.5, tint: 0xdfeccd });
    for (const t of trees) { g.tree(x, t, 6.6 + r() * 1.2, { y: y + 0.45, spread: 2.3, clear: 0.36 }); k.box(x, y + 1.9, t, 0.16, 1.5, 0.16); }
  };
  planter(13, -11, 4.6, P, [-8.4, -3.2, 2]); planter(-20.4, -11.4, -2, P, [-9, -4.4]);
  k.ledge(light, [-20.4, 4.4], [-20.4, 13], 1.05, 0.44, { y: P, cap: dark, capH: 0.08 }); for (const x of [STEPS[0] - 0.25, STEPS[1] + 0.25]) k.ledge(light, [x, 11], [x, 15], 0.8, 0.42, { y: P, cap: dark, capH: 0.08 });
  k.grindRail(steel, [7.4, P + 0.46, -9.6], [7.4, P + 0.46, 2.2], { ground: P, every: 2.4, r: 0.045 });
  skylight(k, dark, steel, 13, 11.5);
  cafe(k, g, 17.8, r); cart(k, 17.6, -11.4); kiosk(k, 19.4, 9.6);
  for (const s of [-1, 1]) { k.ledge(light, [s * 21, -27.4], [s * 9.4, -27.4], 1.0, 0.46, { y: T, cap: dark, capH: 0.08 }); const x = s * 14.6, z = -23.4; k.mesh(new THREE.CylinderGeometry(1.15, 1.0, 0.56, 28), light, x, T + 0.28, z, { cast: true }); k.box(x, T + 0.28, z, 0.85, 0.28, 0.85); g.hedge(x, z, 1.7, 0.6, 1.7, { y: T + 0.5, round: 1 }); g.tree(x, z, 5.6, { y: T + 0.5, spread: 1.9, clear: 0.4 }); k.box(x, T + 1.8, z, 0.15, 1.4, 0.15); }
  k.quarter(wave, -28.9, -28.2, -Math.PI / 2, 13, 1.9, 2.6, 0.5, { y: T }); k.quarter(wave, 28.9, -28.2, Math.PI / 2, 13, 1.9, 2.6, 0.5, { y: T });

  // ---- the street: taxis, a hole in the road, somebody's lunch ----------------------------------------------------------------------------------------------
  const cab = (x: number, z: number, yaw: number, grind = true) => { k.park({ kind: 'sedan', x, z, yaw, color: 0xe9a90f }, { grind }); const [sx, sz] = PlaceKit.at(x, z, yaw, -0.25); k.block(plain(0x1b1c1e, 0.6), sx, sz, 0.2, 0.05, 0.62, { y: 1.43, yaw: yaw + Math.PI / 2, collide: false }); k.glow(0xfff0c0, 1.6, 0.16, 0.17, 0.56, sx, 1.55, sz, yaw + Math.PI / 2); };
  cab(-20.6, 28.3, Math.PI / 2); cab(-14.4, 28.5, Math.PI / 2); cab(11.3, 30.6, Math.PI / 2, false); k.park({ kind: 'van', x: -26.6, z: 28.4, yaw: Math.PI / 2, color: 0xe6e2d6 }); k.park({ kind: 'sedan', x: 29.4, z: -9, yaw: 0, y: street(-9) - 0.02, pitch: Math.atan(T / 25), color: CAR_PAINTS[4] }, { collide: true }); k.park({ kind: 'suv', x: 29.3, z: -2.6, yaw: 0, y: street(-2.6) - 0.02, pitch: Math.atan(T / 25), color: CAR_PAINTS[1] }, { collide: true });
  k.kicker(plain(0x6d6a64, 0.55, 0.7), 5.2, 30.6, Math.PI / 2, 3.4, 3.2, 1.0, { lip: iron }); for (const s of [-1.5, 1.5]) for (const q of [0.4, 1.4]) k.block(plain(0x7a5c3a, 0.9), 5.2 + q, 30.6 + s, 0.14, 0.42 + q * 0.32, 0.14, { collide: false });
  jersey(k, conc, [3.4, 34.0], [8.6, 34.0]); jersey(k, conc, [-X + 1.2, 26.6], [-X + 1.2, 35.6]);
  k.paint(-X, X, 22.8, ZS - 0.4, 22, (c) => { c.fillStyle = 'rgba(204,198,184,.8)'; for (let i = 0; i < 9; i++) c.fillRect(STEPS[0] + 0.6 + i * 1.62, 27.1, 0.8, 8); c.fillStyle = 'rgba(236,184,52,.8)'; for (let x = -30; x < 30; x += 5) if (x < -13.5 || x > 3) { c.fillRect(x, 31.4, 3, 0.12); } c.fillStyle = 'rgba(20,20,22,.35)'; for (let i = 0; i < 22; i++) { c.beginPath(); c.ellipse(-30 + r() * 60, 27.5 + r() * 8, 0.2 + r() * 0.7, 0.08 + r() * 0.25, r() * 3, 0, 7); c.fill(); }
    c.fillStyle = 'rgba(60,58,54,.45)'; for (let i = 0; i < 90; i++) { c.beginPath(); c.arc(-30 + r() * 60, 22.9 + r() * 3.2, 0.025 + r() * 0.03, 0, 7); c.fill(); } c.strokeStyle = 'rgba(16,16,18,.55)'; c.lineWidth = 0.18; for (const [x, z] of [[8, 29.2], [18, 32.6]]) for (const q of [0, 1.5]) { c.beginPath(); c.moveTo(x, z + q); c.quadraticCurveTo(x + 4, z + q, x + 8, z + q + 1.4); c.stroke(); } });
  k.paint(-30, 21, -14.6, 17.6, 20, (c) => { c.strokeStyle = 'rgba(52,48,45,.55)'; for (const q of [10.6, 13.6]) { c.lineWidth = q > 12 ? 0.5 : 0.24; c.beginPath(); c.arc(F.x, F.z, q, 0, 7); c.stroke(); } c.fillStyle = 'rgba(52,48,45,.42)'; for (let x = -29; x < 21; x += 7.2) c.fillRect(x, -14.6, 0.3, 32.2); for (let z = -12; z < 17; z += 7.2) c.fillRect(-30, z, 51, 0.3);
    for (let i = 0; i < 160; i++) { c.fillStyle = `rgba(52,50,48,${0.15 + r() * 0.3})`; c.beginPath(); c.arc(-29 + r() * 49, -14 + r() * 31, 0.02 + r() * 0.03, 0, 7); c.fill(); } const L = ['#8a8a3a', '#a48a3a', '#6d7a34', '#b0903a']; for (let i = 0; i < 120; i++) { const a = r() < 0.6 ? 13 + (r() - 0.5) * 6 : -20.4 + (r() - 0.5) * 6; c.fillStyle = L[Math.floor(r() * 4)]; c.beginPath(); c.ellipse(a, -11 + r() * 16, 0.06, 0.03, r() * 3, 0, 7); c.fill(); } }, { y: P });
  for (const [x, z, yaw] of [[STEPS[0] - 0.8, 26.0, 0], [STEPS[1] + 0.8, 26.0, 0]]) signal(k, iron, x, z, yaw);
  k.mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.62, 12), plain(0xb8322a, 0.5), 16.4, 0.31, 25.7, { cast: true }); k.mesh(new THREE.SphereGeometry(0.14, 12, 8), plain(0xb8322a, 0.5), 16.4, 0.64, 25.7); k.box(16.4, 0.35, 25.7, 0.15, 0.35, 0.15);
  // Lamps: round the square and down the street. Off at this hour.
  for (const [x, z, y] of [[-25.6, -13.4, P], [8.8, 16.4, P], [-25.6, 16.8, P], [-10.6, -22, T], [10.6, -22, T], [-22.6, 26.0, 0], [23.6, 26.0, 0]] as V3[]) lamp(k, iron, x, y, z);

  k.fence(-X - 0.2, X + 0.2, -39.4, ZS + 0.4, 18);

  // ---- the city --------------------------------------------------------------------------------------------------------------------------------------------------
  const list: Tower[] = [{ x: -41.2, z: 1.4, w: 16.4, d: 33, h: 58, y: y1, kind: 1 }, { x: -20.5, z: -58, w: 22, d: 18, h: 44, kind: 0 }, { x: 24, z: -58, w: 26, d: 18, h: 62, kind: 1 }, { x: 1, z: -72, w: 22, d: 18, h: 72, kind: 2 }, { x: 45, z: -28, w: 18, d: 22, h: 30, kind: 0 }, { x: 46, z: -2, w: 18, d: 24, h: 46, kind: 2 }, { x: 47, z: 24, w: 18, d: 22, h: 20, kind: 0 }, { x: -46, z: -30, w: 20, d: 24, h: 34, kind: 0 }];
  for (const [x, h, kind] of [[-64, 40, 1], [-43, 17, 0], [-22, 24, 2], [2, 13, 0], [24, 19, 0], [44, 34, 1], [66, 26, 2]] as [number, number, 0 | 1 | 2][]) list.push({ x, z: 68, w: 17.4, d: 18, h, kind }); towers(k, list, { lit: 0, glow: 0.1, seed: 21 });
  cityRing(k, -76, 76, -92, 86, { min: 14, max: 86, rows: 2, lit: 0, glow: 0.1, seed: 17, gap: 26 }); k.floor(road, -160, -X - 1, -140, 160, -0.02); k.floor(road, X + 1, 160, -140, 160, -0.02); k.floor(road, -X - 1, X + 1, 46, 160, -0.02);
  for (const [z, c] of [[24.6, 0], [29.0, 3], [33.4, 6]] as P2[]) for (let i = 0; i < 3; i++) k.vehicles.push({ kind: i % 2 ? 'suv' : 'sedan', x: -38 - i * 6.4 - (z % 3), z, yaw: Math.PI / 2, color: i === 1 ? 0xe9a90f : CAR_PAINTS[(c + i * 5) % CAR_PAINTS.length] });
  board(k, lime, -X - 1.6, 30.4);

  k.addLoose(g.build());
  const out = k.done({ width: 2 * X + 0.6, depth: 78, height: 16 }, 75); foot = k.foot; return out;
}

/** A quarter of a cone: where two banks meet round an outside corner. `a0` 0 runs from +x round to +z, 90 degrees from +x round to -z. */
function corner(k: PlaceKit, m: THREE.Material, x: number, z: number, a0: number): void {
  const n = 14, R = 4.6, pos: number[] = [], tex: number[] = [], s = a0 ? -1 : 1, at = (i: number): P2 => { const a = (i / n) * Math.PI / 2; return [x + Math.cos(a) * R, z + s * Math.sin(a) * R]; };
  for (let i = 0; i < n; i++) { const a = at(i), b = at(i + 1), [p, q] = s > 0 ? [b, a] : [a, b]; for (const v of [[x, P, z], [p[0], 0, p[1]], [q[0], 0, q[1]]]) { pos.push(...v); tex.push(v[0] / 2, v[2] / 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(tex, 2)); g.setAttribute('uv1', g.getAttribute('uv')); g.computeVertexNormals(); k.mesh(g, m, 0, 0, 0); k.trimesh({ vertices: new Float32Array(pos), indices: new Uint32Array(pos.length / 3).map((_, i) => i) });
}
/** Steps down towards +z. The wheels run on their noses. */
export function flight(k: PlaceKit, m: THREE.Material, nose: THREE.Material, x0: number, x1: number, z: number, y: number, run: number, y0: number, n: number): void {
  const w = x1 - x0, x = (x0 + x1) / 2, h = (y - y0) / n, d = run / n; for (let i = 0; i < n; i++) { const top = y - (i + 1) * h; if (top > y0 + 0.001) k.block(m, x, z + (i + 0.5) * d + d / 2, w, top - y0 - 0.03, d * 2, { y: y0, collide: false, cast: false }); k.block(nose, x, z + (i + 0.5) * d + 0.02, w, 0.05, d + 0.04, { y: top - 0.05 + h, collide: false, cast: false }); }
  k.box(x, y0 - 0.2, z + run / 2, 0.01, 0.01, 0.01); const t = [x0, y, z, x1, y, z, x1, y0, z + run, x0, y0, z + run]; k.trimesh({ vertices: new Float32Array(t), indices: new Uint32Array([0, 2, 1, 0, 3, 2]) }); k.foot.push({ x, z: z + run / 2, w, d: run, rail: false });
}
/** The low wall beside a flight: flat, down with the steps, flat again. */
export function hubba(k: PlaceKit, m: THREE.Material, edge: THREE.Material, x: number, z: number, y: number, run: number, y0: number): void {
  const h = 0.52, a = 1.1, b = 0.8; k.prism(m, [[z - a, y0], [z - a, y + h], [z + 0.1, y + h], [z + run + 0.1, y0 + h], [z + run + b, y0 + h], [z + run + b, y0]], 0.5, x, 0, 0, { map: false }); const p: P2[] = [[y + h, z - a], [y + h, z + 0.1], [y0 + h, z + run + 0.1], [y0 + h, z + run + b]];
  for (let i = 0; i < 3; i++) { k.rail([x, p[i][0] + 0.03, p[i][1]], [x, p[i + 1][0] + 0.03, p[i + 1][1]]); for (const s of [-0.24, 0.24]) k.tube(edge, [x + s, p[i][0], p[i][1]], [x + s, p[i + 1][0], p[i + 1][1]], 0.022); } k.foot.push({ x, z: z + run / 2, w: 0.5, d: run + a + b, rail: true });
}
export function handrail(k: PlaceKit, m: THREE.Material, x: number, z: number, y: number, run: number, y0: number): void {
  const h = 0.72, a = 0.5, on = (q: number) => (q < z ? y : q > z + run ? y0 : y - ((q - z) / run) * (y - y0)), p: V3[] = [[x, y + h, z - a], [x, y + h, z], [x, y0 + h, z + run], [x, y0 + h, z + run + a]]; k.bend(m, [[x, y + 0.2, z - a - 0.12], [x, y + h - 0.06, z - a - 0.1], p[0]], 0.045); k.bend(m, [p[3], [x, y0 + h - 0.06, z + run + a + 0.1], [x, y0 + 0.2, z + run + a + 0.12]], 0.045);
  for (let i = 0; i < 3; i++) { k.tube(m, p[i], p[i + 1], 0.045, 10); k.rail([p[i][0], p[i][1] + 0.045, p[i][2]], [p[i + 1][0], p[i + 1][1] + 0.045, p[i + 1][2]]); } for (let i = 0; i <= 3; i++) { const q = z + (i / 3) * run; k.tube(m, [x, on(q) - 0.1, q], [x, on(q) + h, q], 0.032); } k.foot.push({ x, z: z + run / 2, w: 0.3, d: run + 1, rail: true });
}
/** THE CHARGING CHAIR. Bronze, polished where people rub it for luck. */
function statue(k: PlaceKit, stone: THREE.Material, cap: THREE.Material, brass: THREE.Material): void {
  k.mesh(new THREE.CylinderGeometry(1.35, 1.5, 0.75, 32), stone, F.x, 0.375, F.z, { cast: true }); k.mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.12, 32), cap, F.x, 0.81, F.z, { cast: true }); k.box(F.x, 0.44, F.z, 1.06, 0.44, 1.06); k.box(F.x, 0.44, F.z, 1.06, 0.44, 1.06, Math.PI / 4); k.box(F.x, 1.9, F.z, 0.6, 1.1, 0.6);
  const parts = buildOfficeChair({ tier: 1, seed: 4 }); if (chair) dressChair(parts, chair); const bronze = new THREE.MeshStandardMaterial({ name: 'bronze', color: 0x8a5a2c, metalness: 0.82, roughness: 0.4 }); addWear(bronze, { albedo: 0.3, rough: 0.25, scale: 1.3 });
  const root = parts.root; root.scale.setScalar(2.75); root.rotation.set(-0.13, 0.5, 0); root.position.set(F.x, 0.92, F.z); root.updateMatrixWorld(true); const bronzeBox = new THREE.Box3().setFromObject(root); root.position.y += 0.85 - bronzeBox.min.y; root.updateMatrixWorld(true);
  root.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh || (m.material as THREE.Material).transparent) return; const q = m.geometry.clone().applyMatrix4(m.matrixWorld); for (const a of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(a)) q.deleteAttribute(a); if (!q.getAttribute('uv')) q.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(q.getAttribute('position').count * 2), 2)); q.setAttribute('uv1', q.getAttribute('uv')); const n = q.index ? q.toNonIndexed() : q; k.mesh(n, bronze, 0, 0, 0, { cast: true }); });
  for (const a of [0.5, 2.6, 4.7]) { const [x, z] = PlaceKit.at(F.x, F.z, a, 1.462); k.board(1.1, 0.34, x, 0.46, z, a, 220, (g, w, h) => { g.fillStyle = '#8a6a2c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#e8cf8a'; g.lineWidth = 0.012; g.strokeRect(0.02, 0.02, w - 0.04, h - 0.04); g.fillStyle = '#f4e2ac'; g.textAlign = 'center'; g.font = "700 0.088px 'Kanit',sans-serif"; g.fillText('THE CHARGING CHAIR', w / 2, 0.15, w - 0.12); g.font = "500 0.066px 'Kanit',sans-serif"; g.fillText('PLEASE DO NOT SIT', w / 2, 0.26); }, { rough: 0.35 }); } void brass;
}
/** Glass roof of the station below: four slopes and a flat top, lit from underneath. */
function skylight(k: PlaceKit, curb: THREE.Material, rib: THREE.Material, x: number, z: number): void {
  const a = 3.4, b = 1.4, h = 0.85, y = P, C = [[-1, -1], [1, -1], [1, 1], [-1, 1]], lo = C.map(([p, q]): V3 => [x + p * a, y + 0.02, z + q * a]), hi = C.map(([p, q]): V3 => [x + p * b, y + h, z + q * b]), pos: number[] = [], tex: number[] = [], quad = (v: V3[], t: P2[]) => { for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...v[i]); tex.push(...t[i]); } };
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad([lo[j], lo[i], hi[i], hi[j]], [[0, 0], [1, 0], [0.79, 0.62], [0.21, 0.62]]); } quad([hi[0], hi[3], hi[2], hi[1]], [[0.21, 0.6], [0.79, 0.6], [0.79, 1], [0.21, 1]]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(tex, 2)); g.setAttribute('uv1', g.getAttribute('uv')); g.computeVertexNormals(); const pane = canvasTex(256, 256, (c) => { const q = c.createLinearGradient(0, 0, 0, 256); q.addColorStop(0, '#6f8a88'); q.addColorStop(1, '#37504f'); c.fillStyle = q; c.fillRect(0, 0, 256, 256); c.fillStyle = 'rgba(255,226,170,.5)'; for (let i = 0; i < 5; i++) c.fillRect(20 + i * 48, 60 + (i % 3) * 40, 22, 8); });
  k.mesh(g, new THREE.MeshStandardMaterial({ name: 'skylight', map: pane, roughness: 0.14, metalness: 0, envMapIntensity: 0.55, emissive: 0xffffff, emissiveMap: pane, emissiveIntensity: 0.12 }), 0, 0, 0); k.trimesh({ vertices: new Float32Array(pos), indices: new Uint32Array(pos.length / 3).map((_, i) => i) });
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; k.tube(rib, lo[i], hi[i], 0.04); k.tube(rib, hi[i], hi[j], 0.045); for (const t of [0.25, 0.5, 0.75]) { const m = (p: V3, q: V3): V3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t + 0.005, p[2] + (q[2] - p[2]) * t]; k.tube(rib, m(lo[i], lo[j]), m(hi[i], hi[j]), 0.02, 6); } k.block(curb, (lo[i][0] + lo[j][0]) / 2, (lo[i][2] + lo[j][2]) / 2, i % 2 ? 0.3 : 2 * a + 0.3, 0.03, i % 2 ? 2 * a + 0.3 : 0.3, { y, collide: false }); k.rail([hi[i][0], hi[i][1] + 0.05, hi[i][2]], [hi[j][0], hi[j][1] + 0.05, hi[j][2]]); } k.foot.push({ x, z, w: 2 * a, d: 2 * a, rail: false });
}
/** The exchange along the north side, and its neighbours. */
function shopfronts(k: PlaceKit, lime: THREE.Material, dark: THREE.Material, iron: THREE.Material, brass: THREE.Material): void {
  const H = 8.6, W = 15.4, zc = -34.9, zw = -38.6; k.block(lime, 0, zw - 5, 2 * W, H + 3.4, 10, { y: T }); // its front wall is behind the columns
  for (let i = 0; i < 8; i++) { const x = -13.3 + i * 3.8; for (const [rad, y, h] of [[0.86, 0, 0.32], [0.74, 0.32, 0.22]] as [number, number, number][]) k.mesh(new THREE.CylinderGeometry(rad, rad, h, 24), lime, x, T + y + h / 2, zc, { cast: true }); const c = new THREE.CylinderGeometry(0.52, 0.62, H - 1.3, 40), p = c.getAttribute('position') as THREE.BufferAttribute; for (let q = 0; q < p.count; q++) { const a = Math.atan2(p.getZ(q), p.getX(q)), f = 1 - 0.05 * Math.pow(Math.abs(Math.sin(a * 10)), 0.5); p.setX(q, p.getX(q) * f); p.setZ(q, p.getZ(q) * f); } c.computeVertexNormals(); c.setAttribute('uv1', c.getAttribute('uv')); k.mesh(c, lime, x, T + 0.54 + (H - 1.3) / 2, zc, { cast: true }); k.mesh(new THREE.CylinderGeometry(0.82, 0.54, 0.42, 24), lime, x, T + H - 0.55, zc, { cast: true }); k.block(lime, x, zc, 1.7, 0.34, 1.7, { y: T + H - 0.34, collide: false }); k.box(x, T + 4, zc, 0.6, 4, 0.6); k.foot.push({ x, z: zc, w: 1.3, d: 1.3, rail: false }); }
  k.block(lime, 0, (zc + zw) / 2 - 0.2, 2 * W + 0.4, 1.9, zc - zw + 2.4, { y: T + H, collide: false }); k.block(lime, 0, (zc + zw) / 2 - 0.1, 2 * W + 1.4, 0.36, zc - zw + 3.4, { y: T + H + 1.9, collide: false }); const ped: P2[] = [[-W - 0.7, 0], [0, 3.6], [W + 0.7, 0]]; k.prism(lime, ped, 4.4, 0, (zc + zw) / 2, Math.PI / 2, { y: T + H + 2.26, collide: false, map: false }); k.prism(plain(0x8f8672, 0.9), [[-W + 1.4, 0.34], [0, 3.0], [W - 1.4, 0.34]], 0.05, 0, zc + 0.37, Math.PI / 2, { y: T + H + 2.26, collide: false, map: false });
  // What the pediment is about: a line that goes up.
  { const p: V3[] = [[-6.4, 0.8, 0], [-3.6, 1.3, 0], [-1.8, 0.95, 0], [0.8, 1.9, 0], [2.2, 1.55, 0], [4.4, 2.05, 0]].map(([a, b]): V3 => [a, T + H + 2.26 + b * 0.92, zc + 0.5]); for (let i = 0; i < p.length - 1; i++) k.tube(brass, p[i], p[i + 1], 0.09, 10); const e = p[p.length - 1]; k.mesh(new THREE.ConeGeometry(0.3, 0.6, 16), brass, e[0] + 0.2, e[1] + 0.05, e[2], { rz: -1.36 }); }
  const front = zc + 1.02; k.board(17, 1.05, 0, T + H + 1.36, front + 0.02, 0, 60, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#2c2416'; g.font = "700 0.92px 'Georgia','Times New Roman',serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.translate(w / 2, h / 2); g.fillText('T H E   S T O N K   E X C H A N G E', 0, 0.03, w - 0.4); g.restore(); }, { alpha: true });
  // The ticker, going round all day.
  { const t = canvasTex(4096, 64, (g) => { g.fillStyle = '#07090c'; g.fillRect(0, 0, 4096, 64); g.font = "700 44px 'Kanit','Arial',sans-serif"; g.textBaseline = 'middle'; let x = 20; for (const [s, v, up] of [['STNK', '420.69', 1], ['CHAIR', '88.10', 1], ['SEC', '3.02', 0], ['MOON', '1,969.00', 1], ['CUBE', '9.41', 0], ['HODL', '777.77', 1], ['PAPR', '0.12', 0], ['WHEEL', '54.20', 1], ['BNNA', '12.75', 1], ['MGMT', '0.01', 0], ['COFE', '31.50', 1], ['TIE', '7.07', 0]] as [string, string, number][]) { g.fillStyle = '#ffd27a'; g.fillText(s, x, 34); x += g.measureText(s).width + 16; g.fillStyle = up ? '#49f09a' : '#ff5a4a'; g.fillText(`${up ? '▲' : '▼'} ${v}`, x, 34); x += g.measureText(`▲ ${v}`).width + 52; if (x > 3900) break; } }); t.wrapS = THREE.RepeatWrapping; t.repeat.set(0.62, 1);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * W, 0.72), new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.5, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 2.2 })); m.geometry.setAttribute('uv1', m.geometry.getAttribute('uv')); m.position.set(0, T + H + 0.42, front + 0.12); k.block(plain(0x1a1c1f, 0.6), 0, front + 0.03, 2 * W + 0.1, 0.86, 0.14, { y: T + H - 0.01, collide: false }); k.addLoose(m); k.onTick((q) => { t.offset.x = (q * 0.028) % 1; }); }
  // Doors and tall windows behind the columns, lit.
  for (let i = 0; i < 7; i++) { const x = -11.4 + i * 3.8, door = i % 3 === 0; k.block(plain(0x5a4526, 0.5, 0.5), x, zw + 0.06, 2.3, door ? 5.2 : 4.6, 0.12, { y: T + (door ? 0 : 0.9), collide: false }); k.block(plain(0x2c3a40, 0.12, 0.25), x, zw + 0.14, 2.0, door ? 2.0 : 4.3, 0.05, { y: T + (door ? 3.0 : 1.05), collide: false }); if (!door) { k.glow(0xffcf8a, 0.5, 0.5, 0.5, 0.02, x - 0.5, T + 4.3, zw + 0.17); k.glow(0xffcf8a, 0.5, 0.5, 0.5, 0.02, x + 0.5, T + 4.3, zw + 0.17); } for (const s of [-0.33, 0.33]) k.block(plain(0x3c2e18, 0.5, 0.4), x + s, zw + 0.18, 0.05, door ? 5.1 : 4.3, 0.05, { y: T + (door ? 0 : 1.05), collide: false }); if (door) for (const s of [-0.5, 0.5]) { k.block(brass, x + s * 1.02, zw + 0.17, 0.92, 2.8, 0.05, { y: T + 0.1, collide: false }); k.tube(iron, [x + s * 0.3, T + 1, zw + 0.3], [x + s * 0.3, T + 1.8, zw + 0.3], 0.025); } }
  for (const x of [-8, 0, 8]) k.light(x, T + 6.2, zc - 1.6, 0xffd9a0, 5, 9);
  // Either side of it: a bank that has been here for ever, and one that has not.
  for (const s of [-1, 1]) { const x = s * 24.4; k.block(s < 0 ? mat('brick', 0xa8735a, [0.9, 0.9]) : lime, x, -42.6, 17.4, 15, 8, { y: T }); k.block(lime, x, -38.5, 17.6, 0.5, 0.5, { y: T + 5, collide: false }); k.block(lime, x, -38.4, 17.8, 0.9, 0.7, { y: T + 14.4, collide: false }); for (let i = 0; i < 5; i++) { const q = x - 6.8 + i * 3.4; k.block(plain(0x2b3944, 0.16, 0.3), q, -38.55, 2.5, 3.5, 0.1, { y: T + 0.9, collide: false }); k.block(iron, q, -38.52, 2.7, 0.1, 0.14, { y: T + 0.8, collide: false }); for (const f of [6.4, 10.4]) { k.block(plain(0x25313b, 0.2, 0.3), q, -38.56, 1.5, 2.5, 0.08, { y: T + f, collide: false }); k.block(lime, q, -38.5, 1.9, 0.18, 0.3, { y: T + f - 0.2, collide: false }); } }
    k.block(dark, x, -38.5, 15, 0.8, 0.24, { y: T + 4.2, collide: false }); k.board(14, 0.62, x, T + 4.6, -38.36, 0, 60, (g, w, h) => { g.fillStyle = s < 0 ? '#173a2c' : '#1c2f55'; g.fillRect(0, 0, w, h); g.fillStyle = '#f2e6c4'; g.font = "700 0.42px 'Kanit',sans-serif"; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s < 0 ? 'FIRST  LAST  &  ONLY  BANK' : 'DIAMOND  HANDS  WEALTH  MANAGEMENT', w / 2, h / 2 + 0.03, w - 0.6); }); }
  // Two long banners between the outer columns.
  for (const [x, a, b, ink] of [[-9.5, 'BUY', 'HIGH', '#0E8F57'], [9.5, 'NEVER', 'SELL', '#b8322a']] as [number, string, string, string][]) k.board(2.0, 5.4, x, T + 5.0, zc + 0.1, 0, 90, (g, w, h) => { g.fillStyle = ink; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(255,230,170,.9)'; g.lineWidth = 0.05; g.strokeRect(0.12, 0.12, w - 0.24, h - 0.24); g.save(); g.translate(w / 2, h / 2); g.rotate(-Math.PI / 2); g.fillStyle = '#fff4d6'; g.textAlign = 'center'; g.font = "italic 900 0.98px 'Kanit',sans-serif"; g.fillText(a, 0, -0.08, 4.6); g.fillText(b, 0, 0.8, 4.6); g.restore(); }, { rough: 0.9, back: true });
}
/** The wall behind the curve, the arches over it, and what runs along the top. */
function viaduct(k: PlaceKit, conc: THREE.Material, iron: THREE.Material, light: THREE.Material): void {
  const z = ZS + 4.4, top = 8.2; k.block(conc, 0, ZS + 1.1, 2 * X + 2, 5.4, 0.5, { collide: false }); k.block(conc, X + 1.1, 20.6, 0.5, 5.4, 36, { collide: false }); k.block(light, 0, ZS + 1.1, 2 * X + 2.4, 0.22, 0.8, { y: 5.4, collide: false }); k.block(light, X + 1.1, 20.6, 0.8, 0.22, 36.4, { y: 5.4, collide: false });
  for (let x = -66; x <= 66; x += 11) { k.block(conc, x, z, 1.3, top - 1.0, 1.7, { collide: false }); k.block(conc, x, z, 1.7, 0.7, 6.6, { y: top - 1.4, collide: false }); } k.block(conc, 0, z, 340, 0.9, 7.2, { y: top - 0.8, collide: false }); for (const s of [-1, 1]) { k.block(iron, 0, z + s * 3.55, 340, 0.08, 0.08, { y: top + 1.05, collide: false }); k.block(conc, 0, z + s * 3.5, 340, 0.55, 0.16, { y: top, collide: false }); }
  // The mural: it goes up and to the right the whole way along, and then round the corner.
  k.board(50, 2.7, 0, 3.9, ZS + 0.83, Math.PI, 40, (g, w, h) => { const c = g.createLinearGradient(0, 0, w, 0); c.addColorStop(0, '#123b4a'); c.addColorStop(0.5, '#0E8F57'); c.addColorStop(1, '#f0b52a'); g.fillStyle = c; g.fillRect(0, 0, w, h); const r = mulberry32(5); for (let x = 0; x < w; x += 0.9) { const t = x / w, y = h * (0.8 - 0.55 * t) + (r() - 0.5) * 0.4, b = 0.2 + r() * 0.5, up = r() < 0.66; if (x < 14.5 || x > w - 20.5) continue; g.fillStyle = up ? 'rgba(240,255,244,.85)' : 'rgba(20,30,34,.7)'; g.fillRect(x + 0.2, y - b / 2, 0.42, b); g.fillRect(x + 0.39, y - b, 0.04, b * 2); } g.fillStyle = 'rgba(255,255,255,.94)'; g.font = "italic 900 1.9px 'Kanit',sans-serif"; g.textAlign = 'left'; g.fillText('TO THE MOON', 1.6, 2.02); g.textAlign = 'right'; g.fillText('THIS IS NOT ADVICE', w - 1.6, 2.02); });
  // A train every half minute.
  const t = new PlaceKit('metro'), body = plain(0xb9c0c6, 0.28, 0.75), glass = plain(0x141b22, 0.12, 0.2), green = plain(0x0e8f57, 0.45), CAR = 15.6; for (let i = 0; i < 5; i++) { const x = (i - 2) * (CAR + 0.5); t.block(body, x, 0, CAR, 2.5, 2.8, { y: 0.55, collide: false }); t.block(plain(0x8d949a, 0.4, 0.6), x, 0, CAR - 0.3, 0.24, 2.5, { y: 3.05, collide: false }); t.block(iron, x, 0, CAR - 1.4, 0.5, 2.3, { y: 0.05, collide: false }); for (const s of [-1, 1]) { t.block(green, x, s * 1.41, CAR, 0.2, 0.02, { y: 1.1, collide: false, cast: false }); for (let q = 0; q < 6; q++) t.block(glass, x - 6.2 + q * 2.48, s * 1.41, 1.5, 0.95, 0.03, { y: 1.55, collide: false, cast: false }); } }
  const root = t.finish({ width: 1, depth: 1, height: 1 }, 1).root; root.name = 'metroTrain'; root.position.set(-300, top + 0.05, z); k.addLoose(root); k.onTick((q) => { const s = (q + 22) % 32; root.position.x = -190 + s * 21; root.visible = s < 18.2; });
}
function cafe(k: PlaceKit, g: Greenery, x: number, r: () => number): void {
  const top = plain(0xe9e4d8, 0.35), leg = plain(0x2c3136, 0.5, 0.6); for (const [dx, z, c] of [[0.6, -6.6, 0x0e8f57], [-0.6, -3.0, 0xf0b52a], [0.7, 0.6, 0x0e8f57], [-0.5, 4.0, 0xb8322a]]) { const tx = x + dx; k.mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.04, 24), top, tx, P + 0.74, z, { cast: true }); k.mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.5, 8), leg, tx, P + 1.25, z, { cast: true }); k.mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.06, 16), leg, tx, P + 0.03, z); k.box(tx, P + 0.4, z, 0.36, 0.4, 0.36); k.foot.push({ x: tx, z, w: 0.9, d: 0.9, rail: false });
    const u = new THREE.ConeGeometry(1.45, 0.62, 8, 1, true).toNonIndexed(); u.computeVertexNormals(); u.setAttribute('uv1', u.getAttribute('uv')); k.mesh(u, canvas(c), tx, P + 2.55, z, { cast: true, ry: 0.3 }); for (let i = 0; i < 3; i++) { const a = r() * 6 + i * 2.1, cx = tx + Math.cos(a) * 0.86, cz = z + Math.sin(a) * 0.86; k.block(leg, cx, cz, 0.4, 0.04, 0.4, { y: P + 0.44, yaw: a, collide: false }); for (const [p, q] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) k.tube(leg, [cx + p, P, cz + q], [cx + p, P + 0.44, cz + q], 0.013, 5); const b = PlaceKit.at(cx, cz, Math.PI / 2 - a, 0.19); k.block(leg, b[0], b[1], 0.4, 0.42, 0.03, { y: P + 0.46, yaw: Math.PI / 2 - a, collide: false }); } } void g;
}
const cloths = new Map<number, THREE.MeshStandardMaterial>();
const canvas = (c: number) => { let m = cloths.get(c); if (!m) cloths.set(c, (m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, side: THREE.DoubleSide }))); return m; };
function cart(k: PlaceKit, x: number, z: number): void {
  const m = plain(0xc8ccd0, 0.3, 0.7), red = plain(0xb8322a, 0.5); k.block(m, x, z, 1.1, 0.75, 2.0, { y: P + 0.35 }); k.block(red, x, z, 1.14, 0.3, 2.04, { y: P + 0.5, collide: false }); for (const s of [-0.7, 0.7]) for (const q of [-0.5, 0.5]) { const w = new THREE.CylinderGeometry(0.3, 0.3, 0.07, 20); w.rotateZ(Math.PI / 2); w.setAttribute('uv1', w.getAttribute('uv')); k.mesh(w, plain(0x1b1c1e, 0.9), x + q, P + 0.3, z + s, { cast: true }); } k.box(x, P + 0.2, z, 0.5, 0.2, 0.95); k.tube(plain(0x8d949a, 0.3, 0.8), [x, P + 1.1, z], [x, P + 2.6, z], 0.025); k.rail([x - 0.52, P + 1.13, z - 0.96], [x - 0.52, P + 1.13, z + 0.96]);
  const N = 10, u = new THREE.ConeGeometry(1.3, 0.55, N, 1, true).toNonIndexed(), col = new Float32Array(u.getAttribute('position').count * 3), A = new THREE.Color(0xf0b52a), B = new THREE.Color(0xf4ead2); for (let i = 0; i < col.length / 3; i++) { const c = Math.floor(i / 6) % 2 ? A : B; col.set([c.r, c.g, c.b], i * 3); } u.computeVertexNormals(); u.setAttribute('color', new THREE.BufferAttribute(col, 3)); const mesh = new THREE.Mesh(u, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide })); mesh.position.set(x, P + 2.75, z); mesh.castShadow = true; k.addLoose(mesh);
  for (const s of [-1, 1]) k.board(1.7, 0.26, x + s * 0.575, P + 0.65, z, s * Math.PI / 2, 160, (g, w, h) => { g.fillStyle = '#b8322a'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffe9b0'; g.textAlign = 'center'; g.font = "italic 900 0.2px 'Kanit',sans-serif"; g.fillText('HOT TIPS', w / 2, 0.2); });
}
function kiosk(k: PlaceKit, x: number, z: number): void {
  const green = plain(0x1f4a3a, 0.5), roof = plain(0x16342a, 0.5); k.block(green, x, z, 2.0, 2.5, 2.6, { y: P }); k.block(roof, x, z, 2.5, 0.16, 3.1, { y: P + 2.5, collide: false }); k.block(roof, x, z, 1.5, 0.35, 2.0, { y: P + 2.66, collide: false });
  k.board(2.3, 1.25, x - 1.012, P + 1.45, z, -Math.PI / 2, 130, (g, w, h) => { g.fillStyle = '#0d1f18'; g.fillRect(0, 0, w, h); const heads = ['STONKS', 'CHAIR MAN', 'SEC: OOPS', 'UP UP UP', 'HODL', 'IS IT OVER?']; for (let i = 0; i < 6; i++) { const a = 0.08 + (i % 3) * 0.74, b = 0.06 + Math.floor(i / 3) * 0.6; g.fillStyle = ['#f2ecdc', '#f0b52a', '#e9e4f0', '#d8efe2', '#f6d9d2', '#e8e8e2'][i]; g.fillRect(a, b, 0.66, 0.54); g.fillStyle = '#16181c'; g.font = "900 0.115px 'Kanit',sans-serif"; g.fillText(heads[i], a + 0.04, b + 0.14, 0.58); g.fillStyle = '#7b8790'; g.fillRect(a + 0.04, b + 0.19, 0.34, 0.24); for (let q = 0; q < 4; q++) g.fillRect(a + 0.42, b + 0.2 + q * 0.06, 0.18, 0.02); } });
  k.board(2.4, 0.3, x - 1.26, P + 2.34, z, -Math.PI / 2, 130, (g, w, h) => { g.fillStyle = '#f0b52a'; g.fillRect(0, 0, w, h); g.fillStyle = '#16342a'; g.textAlign = 'center'; g.font = "900 0.24px 'Kanit',sans-serif"; g.fillText('MARGIN CALL NEWS', w / 2, 0.235); });
}
function lamp(k: PlaceKit, m: THREE.Material, x: number, y: number, z: number): void {
  k.mesh(new THREE.CylinderGeometry(0.055, 0.1, 4.6, 12), m, x, y + 2.3, z, { cast: true }); k.mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.55, 12), m, x, y + 0.27, z, { cast: true }); k.mesh(new THREE.SphereGeometry(0.27, 18, 12), glowMat(0xf6f2e6, 0.35), x, y + 4.82, z, { cast: true }); k.mesh(new THREE.CylinderGeometry(0.14, 0.09, 0.14, 12), m, x, y + 4.58, z); k.box(x, y + 2.3, z, 0.15, 2.3, 0.15);
}
function signal(k: PlaceKit, m: THREE.Material, x: number, z: number, yaw: number): void {
  k.mesh(new THREE.CylinderGeometry(0.07, 0.09, 4.4, 12), m, x, 2.2, z, { cast: true }); k.box(x, 2.2, z, 0.12, 2.2, 0.12); for (const [y, c, p] of [[4.15, 0xff3a24, 3], [3.86, 0x3a2a08, 0.1], [3.57, 0x08301a, 0.1]]) { k.block(plain(0xd8a11e, 0.5), x, z + 0.16, 0.3, 0.29, 0.22, { y: y - 0.145, yaw, collide: false }); k.mesh(new THREE.SphereGeometry(0.095, 14, 8), glowMat(c, p), x, y, z + 0.27); }
}
/** Where the street stops: the only reason nobody drives into the picture. */
function board(k: PlaceKit, m: THREE.Material, x: number, z: number): void {
  void m; k.board(5.2, 1.3, x + 0.9, 1.75, z, Math.PI / 2, 90, (g, w, h) => { g.fillStyle = '#e8781e'; g.fillRect(0, 0, w, h); g.strokeStyle = '#16181c'; g.lineWidth = 0.05; g.strokeRect(0.07, 0.07, w - 0.14, h - 0.14); g.fillStyle = '#16181c'; g.textAlign = 'center'; g.font = "900 0.5px 'Kanit',sans-serif"; g.fillText('ROAD CLOSED', w / 2, 0.56); g.font = "700 0.34px 'Kanit',sans-serif"; g.fillText('CHAIR IN PROGRESS', w / 2, 1.02); }, { back: true }); for (const s of [-2.2, 2.2]) k.tube(k.steel, [x + 0.86, 0, z + s], [x + 0.86, 2.3, z + s], 0.035);
}

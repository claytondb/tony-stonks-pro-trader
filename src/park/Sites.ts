/**
 * SITES — the empty places a floor can be planned in. Each is a finished room or roof with its own light, already baked, and nothing on it.
 * Walls face inwards only, so the planner's camera can stand outside and look in.
 */
import * as THREE from 'three';
import { flat, metrePlane, PlaceKit, plain, mat, glowMat, type P2 } from '../world/PlaceKit';
import { cutStone, roofFelt } from '../materials/GroundSurfaces';
import { galvanised } from '../materials/FloorSurfaces';
import { plankCeiling } from '../world/Ceilings';
import { buildWindowRun, sunBlock, WINDOW_SUN } from '../world/WindowWall';
import { cityRing, towers, type Tower } from '../world/Skyline';
import { Greenery } from '../world/Foliage';
import { mulberry32 } from '../world/LevelKit';
import type { OfficeInterior } from '../world/OfficeLevel';

export type SiteId = 'floor' | 'roof' | 'square';
export interface Site {
  id: SiteId; name: string; about: string;
  /** Half its width and depth: pieces stay inside. */
  half: P2;
  /** Nothing may be set down higher than this. */
  tall: number;
  /** Where he starts if nobody says otherwise: x, z, and degrees. */
  start: [number, number, number];
  build(k: PlaceKit): void;
  finish(k: PlaceKit): OfficeInterior;
}
export const levelOf = (id: SiteId): string => `park_${id}`;

/** A wall seen from inside only, with something solid behind it. */
function wall(k: PlaceKit, m: THREE.Material, a: P2, b: P2, h: number, y = 0, solid = true): void {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), yaw = Math.atan2(-(b[1] - a[1]), b[0] - a[0]), g = metrePlane(l, h), q = k.mesh(g, m, (a[0] + b[0]) / 2, y + h / 2, (a[1] + b[1]) / 2, { ry: yaw }); void q;
  if (solid) { const nx = Math.sin(yaw), nz = Math.cos(yaw); k.box((a[0] + b[0]) / 2 - nx * 0.5, y + h / 2, (a[1] + b[1]) / 2 - nz * 0.5, l / 2 + 0.5, h / 2, 0.5, yaw); }
}

// ---- a floor to let --------------------------------------------------------------------------------------------------------------
const FX = 24, FZ = 24, FH = 8.4, SILL = 2.9, HEAD = 7.5, EDGE = 1.6;
function vacantFloor(k: PlaceKit): void {
  const r = mulberry32(17), screed = mat('concreteFloor', 0xb9b3a6, [0.5, 0.5]), plaster = mat('drywall', 0xe9e3d6, [0.8, 0.8]), brick = mat('brick', 0xb07a62, [0.9, 0.9]), skirt = plain(0x2c4038, 0.55), iron = plain(0x3a4148, 0.5, 0.5), steel = plain(0x9aa1a8, 0.4, 0.7);
  k.floor(screed, -FX, FX, -FZ, FZ);
  // What the last tenant left on the floor: where the walls were, where the desks stood, tape, and one enormous coffee.
  k.paint(-FX, FX, -FZ, FZ, 26, (g) => {
    g.strokeStyle = 'rgba(236,230,214,.34)'; g.lineWidth = 0.12; for (const [x, z, w, d] of [[-19, -20, 11, 8], [-19, -12, 11, 8], [8, -20, 12, 10], [-20, 9, 9, 11]]) g.strokeRect(x, z, w, d);
    g.fillStyle = 'rgba(70,66,60,.10)'; for (let i = 0; i < 26; i++) { const x = -20 + r() * 38, z = -20 + r() * 38; g.save(); g.translate(x, z); g.rotate(Math.round(r() * 4) * 0.785 + (r() - 0.5) * 0.1); g.fillRect(-0.8, -0.4, 1.6, 0.8); g.restore(); }
    for (let i = 0; i < 40; i++) { const x = -22 + r() * 44, z = -22 + r() * 44, q = 0.4 + r() * 1.6, c = g.createRadialGradient(x, z, 0, x, z, q); c.addColorStop(0, `rgba(58,54,48,${0.05 + r() * 0.09})`); c.addColorStop(1, 'rgba(58,54,48,0)'); g.fillStyle = c; g.fillRect(x - q, z - q, 2 * q, 2 * q); }
    g.strokeStyle = 'rgba(232,170,40,.55)'; g.lineWidth = 0.05; g.setLineDash([0.5, 0.22]); g.strokeRect(-22.4, -22.4, 44.8, 44.8); g.setLineDash([]);
    g.strokeStyle = 'rgba(96,62,34,.34)'; g.lineWidth = 0.1; g.beginPath(); g.arc(14.4, 15.2, 0.7, 0, 6); g.stroke(); g.lineWidth = 0.04; g.beginPath(); g.arc(14.5, 15.3, 0.8, 1, 5); g.stroke();
  });
  // Walls: plaster, with the brick showing on the two sides that have no windows.
  wall(k, plaster, [-FX, -FZ], [FX, -FZ], FH); wall(k, plaster, [FX, -FZ], [FX, FZ], FH); wall(k, plaster, [FX, FZ], [-FX, FZ], FH); wall(k, brick, [-FX, FZ], [-FX, -FZ], FH);
  for (const [a, b] of [[[-FX, -FZ + 0.02], [FX, -FZ + 0.02]], [[FX - 0.02, -FZ], [FX - 0.02, FZ]], [[FX, FZ - 0.02], [-FX, FZ - 0.02]], [[-FX + 0.02, FZ], [-FX + 0.02, -FZ]]] as [P2, P2][]) wall(k, skirt, a, b, 0.34, 0, false);
  // Steel posts against the walls, and the beams they carry.
  for (const x of [-16, -8, 0, 8, 16]) { for (const s of [-1, 1]) wall(k, iron, [s < 0 ? x - 0.22 : x + 0.22, s * (FZ - 0.1)], [s < 0 ? x + 0.22 : x - 0.22, s * (FZ - 0.1)], FH, 0, false); k.mesh(new THREE.BoxGeometry(0.3, 0.5, 2 * FZ), iron, x, FH - 0.27, 0, { ceil: true }); }
  for (const z of [-12, 0, 12]) { k.mesh(new THREE.BoxGeometry(2 * FX, 0.3, 0.22), iron, 0, FH - 0.7, z, { ceil: true }); const d = new THREE.CylinderGeometry(0.32, 0.32, 2 * FX - 3, 18); d.rotateZ(Math.PI / 2); k.mesh(d, galvanised(), 0, FH - 1.25, z + 4.6, { ceil: true }); }
  const c = metrePlane(2 * FX, 2 * FZ); c.rotateX(Math.PI / 2); k.mesh(c, plankCeiling(2 * FX, 2 * FZ, 0xd9d6ce), 0, FH, 0, { ceil: true });
  // Strip lights, hung low enough to be worth hanging.
  for (const x of [-12, -4, 4, 12]) for (const z of [-16, -5.4, 5.4, 16]) { k.mesh(new THREE.BoxGeometry(0.34, 0.1, 4.4), steel, x, FH - 1.95, z, { ceil: true }); k.mesh(new THREE.BoxGeometry(0.24, 0.03, 4.2), glowMat(0xffeed2, 2.6), x, FH - 2.02, z, { ceil: true }); for (const s of [-1.8, 1.8]) k.mesh(new THREE.BoxGeometry(0.015, 1.9, 0.015), steel, x, FH - 1, z + s, { ceil: true }); }
  for (const [x, z] of [[-12, -16], [4, -16], [-4, -5.4], [12, -5.4], [-12, 5.4], [4, 5.4], [-4, 16], [12, 16]] as P2[]) k.light(x, FH - 2.1, z, 0xffe9c8, 1.3, 18);
  // To let.
  k.board(13, 3.1, 0, 5.0, -FZ + 0.05, 0, 70, (g, w, h) => { g.fillStyle = '#0E8F57'; g.fillRect(0, 0, w, h); g.fillStyle = '#FFC01E'; g.fillRect(w - 0.22, 0, 0.22, h); g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = "italic 900 1.9px 'Kanit',sans-serif"; g.fillText('THIS FLOOR TO LET', 0.6, 1.95, w - 1.3); g.font = "600 0.56px 'Kanit',sans-serif"; g.fillStyle = 'rgba(255,255,255,.86)'; g.fillText('48 by 48 metres. Previous tenant left in a hurry.', 0.66, 2.7); }, { rough: 0.7 });
  k.board(1.2, 2.5, -FX + 0.06, 1.45, -17, Math.PI / 2, 120, (g, w, h) => { g.fillStyle = '#5b6a62'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 0.03; g.strokeRect(0.05, 0.05, w - 0.1, h - 0.1); g.fillStyle = '#c9ccc8'; g.fillRect(w - 0.22, 1.2, 0.1, 0.24); }, { rough: 0.5 }); k.board(1.0, 0.32, -FX + 0.07, 3.0, -17, Math.PI / 2, 140, (g, w, h) => { g.fillStyle = '#0d6b3a'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = 'bold 0.22px Arial'; g.textAlign = 'center'; g.fillText('STAIRS', w / 2, 0.24); }, { glow: 0.9 });
}
function vacantFinish(k: PlaceKit): OfficeInterior {
  const runs = [buildWindowRun({ x: FX, z: 0, rotY: -Math.PI / 2, u0: -FZ + EDGE, u1: FZ - EDGE, y0: SILL, y1: HEAD }), buildWindowRun({ x: 0, z: FZ, rotY: Math.PI, u0: -FX + EDGE, u1: FX - EDGE, y0: SILL, y1: HEAD })]; for (const q of runs) k.addLoose(q.group);
  const out = k.done({ width: 2 * FX, depth: 2 * FZ, height: FH }, 40, FH - 0.3), blk = new THREE.Group(), T = 0.3; blk.name = 'sunBlockers'; blk.visible = false; for (const q of runs) blk.add(...q.blockers);
  blk.add(sunBlock(FX - T / 2, FX + T / 2, -1, SILL, -FZ, FZ), sunBlock(FX - T / 2, FX + T / 2, HEAD, FH + 1, -FZ, FZ), sunBlock(FX - T / 2, FX + T / 2, -1, FH + 1, -FZ - 1, -FZ + EDGE), sunBlock(FX - T / 2, FX + T / 2, -1, FH + 1, FZ - EDGE, FZ + 1),
    sunBlock(-FX, FX, -1, SILL, FZ - T / 2, FZ + T / 2), sunBlock(-FX, FX, HEAD, FH + 1, FZ - T / 2, FZ + T / 2), sunBlock(-FX - 1, -FX + EDGE, -1, FH + 1, FZ - T / 2, FZ + T / 2), sunBlock(FX - EDGE, FX + 1, -1, FH + 1, FZ - T / 2, FZ + T / 2),
    sunBlock(-FX - 1, FX + 1, FH, FH + T, -FZ - 1, FZ + 1), sunBlock(-FX - T, -FX, -1, FH, -FZ, FZ), sunBlock(-FX, FX, -1, FH, -FZ - T, -FZ));
  out.root.add(blk); out.sun = { dir: WINDOW_SUN, color: 0xffd6a0, intensity: 6.4, air: 0.012, bounds: new THREE.Box3(new THREE.Vector3(-FX - 0.5, -0.2, -FZ - 0.5), new THREE.Vector3(FX + 0.5, FH + 0.5, FZ + 0.5)), blockers: blk }; return out;
}

// ---- a roof at dusk -----------------------------------------------------------------------------------------------------------------
const RX = 25, RZ = 25;
function roof(k: PlaceKit): void {
  const felt = roofFelt(0x9a9690, 0.3), brick = mat('brick', 0xa06a54, [0.9, 0.9]), cap = mat('concreteFloor', 0xd2cbbb, [0.8, 0.8]), duct = galvanised(), dark = plain(0x25282d, 0.65, 0.3), r = mulberry32(8);
  k.floor(felt, -RX - 0.6, RX + 0.6, -RZ - 0.6, RZ + 0.6); towers(k, [{ x: 0, z: 0, w: 2 * RX + 1.2, d: 2 * RZ + 1.2, h: 46, y: -46.05, kind: 2, bare: true }], { lit: 0.45, glow: 1.2 });
  k.paint(-RX, RX, -RZ, RZ, 20, (g) => { for (let i = 0; i < 34; i++) { const x = -23 + r() * 46, z = -23 + r() * 46, q = 0.5 + r() * 2, c = g.createRadialGradient(x, z, 0, x, z, q); c.addColorStop(0, `rgba(30,28,30,${0.08 + r() * 0.12})`); c.addColorStop(1, 'rgba(30,28,30,0)'); g.fillStyle = c; g.fillRect(x - q, z - q, 2 * q, 2 * q); } g.strokeStyle = 'rgba(236,196,70,.5)'; g.lineWidth = 0.14; g.beginPath(); g.arc(0, 0, 6, 0, 7); g.stroke(); });
  // The parapet is a ledge all the way round.
  const e = 0.21; for (const [a, b] of [[[-RX, -RZ - e], [RX, -RZ - e]], [[RX + e, -RZ], [RX + e, RZ]], [[RX, RZ + e], [-RX, RZ + e]], [[-RX - e, RZ], [-RX - e, -RZ]]] as [P2, P2][]) k.ledge(brick, a, b, 0.42, 0.62, { cap, capH: 0.1, edge: null }); k.fence(-RX - 0.4, RX + 0.4, -RZ - 0.4, RZ + 0.4, 16);
  // Things on the roofs next door, so there is a next door.
  const list: Tower[] = [{ x: -52, z: -20, w: 40, d: 50, h: 40, y: -46, kind: 0 }, { x: 54, z: 16, w: 42, d: 60, h: 34, y: -46, kind: 1 }, { x: 6, z: -58, w: 60, d: 36, h: 37, y: -46, kind: 2 }, { x: -18, z: 60, w: 44, d: 38, h: 44, y: -46, kind: 0 }]; towers(k, list, { lit: 0.4, glow: 1.2, seed: 5 });
  cityRing(k, -84, 84, -84, 84, { y: -46, min: 40, max: 120, rows: 2, lit: 0.42, glow: 1.25, seed: 23, gap: 10 });
  for (const [x, z, h] of [[-27.4, -27.2, 7], [27.4, 27.2, 9]] as [number, number, number][]) { k.tube(dark, [x, -1, z], [x, h, z], 0.05); k.mesh(new THREE.SphereGeometry(0.1, 12, 8), glowMat(0xff3020, 6), x, h + 0.1, z); } void duct;
  for (const [x, z] of [[-23, -23], [23, -23], [-23, 23], [23, 23]] as P2[]) { k.tube(dark, [x + Math.sign(x) * 1.9, 0.6, z + Math.sign(z) * 1.9], [x + Math.sign(x) * 1.9, 4.2, z + Math.sign(z) * 1.9], 0.045); k.mesh(new THREE.SphereGeometry(0.16, 14, 10), glowMat(0xffd9a0, 5), x + Math.sign(x) * 1.9, 4.3, z + Math.sign(z) * 1.9); k.light(x, 4.2, z, 0xffcf90, 9, 17); }
}

// ---- a square at midday ---------------------------------------------------------------------------------------------------------------
const SX = 26, SZ = 26;
function square(k: PlaceKit): void {
  const slab = cutStone(0x9d9384, { slabs: [2, 4], vary: 0.13 }), light = cutStone(0xaba090, { slabs: [2, 2], vary: 0.06 }), dark = cutStone(0x4d4a49, { vary: 0, polish: 0.36, fleck: 0.8 }), pave = mat('sidewalk', 0xb9b4a8, [1, 1]), road = mat('asphalt', 0xffffff, [1, 1]), g = new Greenery(66), r = mulberry32(12);
  k.floor(slab, -SX, SX, -SZ, SZ); { const out = new THREE.Shape([[-48, -48], [48, -48], [48, 48], [-48, 48]].map(([x, z]) => new THREE.Vector2(x, z))); out.holes.push(new THREE.Path([[-SX, -SZ], [-SX, SZ], [SX, SZ], [SX, -SZ]].map(([x, z]) => new THREE.Vector2(x, z)))); k.mesh(flat(out, -0.004), pave, 0, 0, 0); } k.floor(road, -150, 150, -150, 150, -0.05);
  k.paint(-SX, SX, -SZ, SZ, 20, (c) => { c.fillStyle = 'rgba(52,48,45,.42)'; for (let q = -19.5; q <= 20; q += 13) { c.fillRect(q - 0.15, -SZ, 0.3, 2 * SZ); c.fillRect(-SX, q - 0.15, 2 * SX, 0.3); } for (let i = 0; i < 180; i++) { c.fillStyle = `rgba(52,50,48,${0.12 + r() * 0.3})`; c.beginPath(); c.arc(-25 + r() * 50, -25 + r() * 50, 0.02 + r() * 0.03, 0, 7); c.fill(); } });
  // A low wall round it, grindable, with trees behind.
  for (const s of [-1, 1]) { k.ledge(light, [-SX + 1, s * (SZ + 0.33)], [SX - 1, s * (SZ + 0.33)], 0.66, 0.55, { cap: dark, capH: 0.09 }); k.ledge(light, [s * (SX + 0.33), -SZ + 1], [s * (SX + 0.33), SZ - 1], 0.66, 0.55, { cap: dark, capH: 0.09 }); for (let q = -20; q <= 20; q += 8) { g.tree(q + r(), s * (SZ + 3.4), 7 + r() * 1.6, { spread: 2.5, clear: 0.36 }); g.tree(s * (SX + 3.4), q + r(), 7 + r() * 1.6, { spread: 2.5, clear: 0.36 }); } }
  k.fence(-SX - 0.7, SX + 0.7, -SZ - 0.7, SZ + 0.7, 16);
  const list: Tower[] = []; for (const [x, z, w, d, h, kind] of [[-30, -62, 34, 22, 30, 0], [6, -64, 30, 22, 52, 1], [38, -62, 26, 22, 24, 2], [62, -20, 22, 36, 40, 1], [62, 22, 22, 40, 22, 0], [-62, -22, 22, 38, 48, 2], [-62, 24, 22, 38, 18, 0], [-26, 64, 40, 22, 16, 0], [20, 64, 40, 22, 26, 2]]) list.push({ x, z, w, d, h, kind: kind as 0 | 1 | 2 }); towers(k, list, { lit: 0, glow: 0.1, seed: 9 }); cityRing(k, -84, 84, -84, 84, { min: 20, max: 96, rows: 2, lit: 0, glow: 0.1, seed: 31, gap: 20 });
  k.addLoose(g.build());
}

export const SITES: Site[] = [
  { id: 'floor', name: 'Empty floor', about: 'Level 40. Windows on two sides, a flat floor, and nobody to complain.', half: [FX, FZ], tall: 4.5, start: [0, 17, 180], build: vacantFloor, finish: vacantFinish },
  { id: 'roof', name: 'Rooftop', about: 'Sundown, with a ledge all the way round and a long way down.', half: [RX, RZ], tall: 10, start: [0, 18, 180], build: roof, finish: (k) => k.done({ width: 2 * RX, depth: 2 * RZ, height: 16 }, 60) },
  { id: 'square', name: 'City square', about: 'Granite, trees and midday sun, a short walk from the Exchange.', half: [SX, SZ], tall: 10, start: [0, 19, 180], build: square, finish: (k) => k.done({ width: 2 * SX, depth: 2 * SZ, height: 16 }, 75) },
];
export const siteById = (id: string): Site => SITES.find((s) => s.id === id) ?? SITES[0];

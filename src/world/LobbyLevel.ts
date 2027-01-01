/**
 * LOBBY SHOWDOWN (story chapter 3): the ground floor of the tower, between Tony and the street.
 *
 *   z=-32 ╔═ lifts ══ stair door (start) ══ lifts ═╗      UPPER LOBBY, 2.4 m up
 *         ║ bank      seats          seats    bank ║
 *   z=-14 ╟ travelator ╮ quarter ╮ GRAND ╭ quarter ╭ travelator ╢   ride down any of five ways, back up either travelator
 *   z=  0 ║            brass   RECEPTION   brass           ║
 *         ║ marble     rail      ISLAND    rail     marble ║
 *   z= 17 ║  bank   ═ gates ═          ═ gates ═      bank ║   ledge over the ticket gates
 *         ║          planter    bench    planter          ║
 *   z= 32 ╚══ bank ══ glass ══ FRONT DOORS ══ glass ══ bank ╝   the street, and out
 *
 * One line runs from the stair rail over the island to the doors; the marble banks down both walls turn round the front
 * corners, so a lap is stairs, hall, bank, travelator, stairs. +z is the street. The low sun is outside it.
 */
import * as THREE from 'three';
import { PlaceKit, metreBox, glowMat, plain, mat, type P2 } from './PlaceKit';
import { pathArc, pathStraight } from './WrapTransition';
import { marble, veneer } from '../materials/GroundSurfaces';
import { terrazzo } from '../materials/FloorSurfaces';
import { makeReflective } from '../rendering/PlanarReflections';
import { GOLDEN_HOUR, windowMaterial } from '../rendering/HDRSky';
import { makeStairFlight, makeElevatorDoors, makeCouch, makeArmchair, makeLoungeTable, makePottedPlant, makeMonitor } from './OfficeProps';
import { Greenery } from './Foliage';
import { CAR_PAINTS } from './Fleet';
import { sunBlock } from './WindowWall';
import type { V3 } from './LevelKit';
import type { Footprint } from './LevelRegistry';
import type { OfficeInterior } from './OfficeLevel';

const X = 22, Z0 = -32, Z1 = 32, H = 10.5, UP = 2.4, ZU = -14, STAIR_RUN = 10, QD = 3.0;
export const LOBBY = {
  spawn: { position: [0, UP + 0.6, -27] as V3, rotationDeg: 0 },
  letters: [[0, 1.9, -9.5], [-2.6, 0.8, 7], [-20.6, 1.7, 14], [7, 0.7, 17], [20.3, 2.0, 28.8], [0, 1.3, 26.2]] as V3[],
  hidden: [20.8, UP + 2.1, -23] as V3,
  plants: [[-5.6, UP, -15.6], [5.6, UP, -15.6], [-12, 0, 6.6], [12, 0, 6.6], [-12, 0, 17.6], [12, 0, 17.6], [-15.2, 0, -10.4], [15.2, 0, -10.4]] as V3[],
  cash: [[0, 1.2, 3.4], [-18.2, 1.4, -7], [18.2, 1.4, -7]] as V3[],
  exit: { center: [0, 1, 35.5] as V3, radius: 3.6, height: 6 },
  gaps: [
    { id: 'executive_drop', name: 'Executive Drop', bonus: 400, from: [0, UP + 0.7, -13.5] as V3, to: [0, 0.7, -1.5] as V3, radius: 4 },
    { id: 'golden_parachute', name: 'Golden Parachute', bonus: 300, from: [-10, UP + 0.7, -15] as V3, to: [-10, 0.7, -7.5] as V3, radius: 4 },
    { id: 'no_badge', name: 'No Badge', bonus: 250, from: [7, 0.7, 14.4] as V3, to: [7, 0.7, 19.8] as V3, radius: 3.2 },
    { id: 'front_door', name: 'Out The Front Door', bonus: 750, from: [0, 1.6, 23] as V3, to: [0, 0.7, 32] as V3, radius: 4.2 },
  ],
  beats: [[[-14, 0, -2], [-14, 0, 14]], [[14, 0, 14], [14, 0, -2]], [[-6, 0, 21], [6, 0, 21]], [[-15, UP, -20], [-15, UP, -28]], [[4.5, 0, 14], [15, 0, 21]]] as [V3, V3][],
};
let foot: Footprint[] = [];
export const lobbyFootprints = () => foot;

export function buildLobby(): OfficeInterior {
  const k = new PlaceKit('lobby');
  const floorMat = terrazzo({ base: 0xc9bda8, chips: [0xe6dcc8, 0xb7a58a, 0x8f8270, 0xd8cdb8, 0x9d8a72, 0xf0e8d8], repeat: [0.5, 0.5], polish: 0.2, seed: 21, color: 0xb3a797 }); makeReflective(floorMat, { strength: 0.5, ripple: 0.02, blur: 3.5 });
  const white = marble({ base: 0xe9e4da, vein: 0x8f8a82, gold: 0xb08a4c, seed: 3, repeat: [0.5, 0.5] }), green = marble({ base: 0x2c4238, vein: 0xa9bfae, gold: 0xb99a5c, seed: 9, repeat: [0.5, 0.5], polish: 0.14 }), black = marble({ base: 0x2b2a2a, vein: 0xb9b2a4, gold: 0xb28d50, seed: 14, repeat: [0.5, 0.5], polish: 0.14 });
  const walnut = veneer(0x80573a), brass = plain(0xc79a4b, 0.28, 0.85), dark = plain(0x24272b, 0.5, 0.4), plaster = mat('drywall', 0xe6dfd2, [1, 1]), rubber = plain(0x2a2c30, 0.85), steel = k.steel;
  const glass = new THREE.MeshStandardMaterial({ color: 0xcfe2e4, transparent: true, opacity: 0.16, roughness: 0.05, metalness: 0, envMapIntensity: 1.6, depthWrite: false, side: THREE.DoubleSide });
  const pane = (sx: number, sy: number, sz: number, x: number, y: number, z: number, yaw = 0) => { const m = new THREE.Mesh(metreBox(sx, sy, sz), glass); m.position.set(x, y, z); m.rotation.y = yaw; m.renderOrder = 2; panes.push(m); };
  const panes: THREE.Mesh[] = [];

  // ---- floors -------------------------------------------------------------------------------------------------------
  k.floor(floorMat, -X, X, ZU - 0.1, Z1 + 0.2);
  k.floor(floorMat, -X, X, Z0, ZU, UP); k.box(0, UP / 2, (Z0 + ZU) / 2, X, UP / 2, (ZU - Z0) / 2);
  // Inlay: a green border, and the way out drawn on the floor in brass.
  const stripe = (m: THREE.Material, x0: number, x1: number, z0: number, z1: number, y = 0) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), m); q.geometry.setAttribute('uv1', q.geometry.getAttribute('uv')); q.rotation.x = -Math.PI / 2; q.position.set((x0 + x1) / 2, y + 0.006, (z0 + z1) / 2); q.receiveShadow = true; k.add(q); };
  const inlay = plain(0x2f4a3e, 0.24), line = plain(0xb08a48, 0.3, 0.7);
  for (const s of [-1, 1]) { stripe(inlay, s * 14.2 - 0.35, s * 14.2 + 0.35, 1.5, 29.4); stripe(line, s * 13.7 - 0.05, s * 13.7 + 0.05, 1.5, 29.4); stripe(line, s * 14.7 - 0.05, s * 14.7 + 0.05, 1.5, 29.4); }
  stripe(inlay, -14.55, 14.55, 28.9, 29.6); stripe(inlay, -14.55, 14.55, 1.2, 1.9);
  k.paint(-6.5, 6.5, 13.6, 22.4 - 3.2, 60, (g) => { g.save(); g.translate(0, 16.4); g.rotate(Math.PI); for (const [r, c] of [[2.5, '#2f4a3e'], [2.3, '#b08a48'], [2.22, '#e6dcc8']] as [number, string][]) { g.fillStyle = c; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); } g.strokeStyle = '#2f4a3e'; g.lineWidth = 0.34; g.lineJoin = 'miter'; g.beginPath(); g.moveTo(-1.5, 0.9); g.lineTo(-0.5, -0.1); g.lineTo(0.15, 0.5); g.lineTo(1.2, -0.85); g.stroke(); g.fillStyle = '#2f4a3e'; g.beginPath(); g.moveTo(1.7, -1.5); g.lineTo(0.7, -1.15); g.lineTo(1.5, -0.45); g.fill(); g.restore(); }, { rough: 0.25 });

  // ---- shell --------------------------------------------------------------------------------------------------------
  for (const s of [-1, 1]) {
    k.block(plaster, s * (X + 0.2), 0, 0.4, H, Z1 - Z0 + 0.8, { map: true });
    // Walnut panels with brass between, stone below, over the plaster.
    const pw = 4.0; for (let z = Z0 + pw / 2; z < Z1 - 0.5; z += pw) { const up = z < ZU, y0 = up ? UP + 0.25 : 0.4; k.block(walnut, s * (X - 0.04), z, 0.1, 5.7 - (up ? UP : 0), pw - 0.07, { y: y0, collide: false, cast: false }); k.block(brass, s * (X - 0.05), z + pw / 2, 0.08, H - y0, 0.07, { y: y0, collide: false, cast: false }); }
    k.block(black, s * (X - 0.05), ZU / 2 + Z1 / 2, 0.12, 0.4, Z1 - ZU, { collide: false, cast: false }); k.block(brass, s * (X - 0.06), 0, 0.12, 0.06, Z1 - Z0, { y: 6.14, collide: false, cast: false });
    // A picture lit from above in every other panel above the bank.
    for (const [z, seed] of [[6, 1], [14, 2], [22, 3]]) { k.block(brass, s * (X - 0.12), z, 0.08, 2.5, 3.3, { y: 3.1, collide: false, cast: false }); k.board(3.1, 2.3, s * (X - 0.17), 4.35, z, -s * Math.PI / 2, 60, (g, w, h) => chart(g, w, h, seed + (s > 0 ? 3 : 0))); k.glow(0xffe2b0, 3, 0.1, 0.05, 1.6, s * (X - 0.34), 5.85, z); }
  }
  k.block(plaster, 0, Z0 - 0.2, 2 * X + 0.8, H, 0.4); k.block(green, 0, Z0 + 0.06, 2 * X, 6.2, 0.16, { y: UP, collide: false, cast: false });
  k.block(brass, 0, Z0 + 0.1, 2 * X, 0.07, 0.2, { y: UP + 6.2, collide: false, cast: false });
  // Lifts either side of the stair door he comes out of.
  for (const x of [-16, -11.2, 11.2, 16]) { k.placeProp(makeElevatorDoors({ seed: 40 + x }), x, UP, Z0 + 0.2, 0, false, false); k.board(0.9, 0.3, x, UP + 3.0, Z0 + 0.24, 0, 200, (g, w, h) => { g.fillStyle = '#0c0f12'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffb14a'; g.font = '0.2px monospace'; g.textAlign = 'center'; g.fillText(x < 0 ? '▲ 41' : '▼ L', w / 2, 0.22); }, { glow: 1.4 }); }
  k.block(dark, 0, Z0 + 0.16, 2.5, 2.7, 0.12, { y: UP, collide: false }); k.block(plain(0x5b6a62, 0.5), 0, Z0 + 0.24, 2.1, 2.45, 0.08, { y: UP, collide: false }); k.board(1.5, 0.42, 0, UP + 3.02, Z0 + 0.25, 0, 160, (g, w, h) => { g.fillStyle = '#0d6b3a'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = 'bold 0.26px Arial'; g.textAlign = 'center'; g.fillText('STAIRS', w / 2, 0.31); }, { glow: 0.9 });
  // The name over everything.
  k.board(17, 2.3, 0, UP + 5.0, Z0 + 0.16, 0, 60, (g, w, h) => { g.clearRect(0, 0, w, h); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = "800 1.75px 'Kanit','Arial Black',sans-serif"; g.fillStyle = 'rgba(0,0,0,.45)'; g.fillText('STONKS CAPITAL', w / 2 + 0.06, h / 2 + 0.1); g.fillStyle = '#d9b36a'; g.fillText('STONKS CAPITAL', w / 2, h / 2); }, { alpha: true, glow: 0.8, rough: 0.35 });
  for (const [i, c] of ['NEW YORK', 'LONDON', 'TOKYO', 'CAYMAN'].entries()) { const x = [-6.7, -4.0, 4.0, 6.7][i], hr = [4.1, 9.1, 18.1, 4.1][i]; k.board(1.5, 1.9, x, UP + 2.0, Z0 + 0.16, 0, 110, (g, w) => { g.clearRect(0, 0, 9, 9); const cx = w / 2; g.fillStyle = '#c79a4b'; g.beginPath(); g.arc(cx, 0.75, 0.7, 0, 7); g.fill(); g.fillStyle = '#f4efe2'; g.beginPath(); g.arc(cx, 0.75, 0.63, 0, 7); g.fill(); g.strokeStyle = '#26221c'; for (let t = 0; t < 12; t++) { const a = t * Math.PI / 6; g.lineWidth = 0.035; g.beginPath(); g.moveTo(cx + Math.sin(a) * 0.5, 0.75 - Math.cos(a) * 0.5); g.lineTo(cx + Math.sin(a) * 0.58, 0.75 - Math.cos(a) * 0.58); g.stroke(); } for (const [a, l, q] of [[hr * Math.PI / 6, 0.34, 0.06], [0.7, 0.5, 0.04]]) { g.lineWidth = q; g.beginPath(); g.moveTo(cx, 0.75); g.lineTo(cx + Math.sin(a) * l, 0.75 - Math.cos(a) * l); g.stroke(); } g.fillStyle = '#e8dcc0'; g.font = 'bold 0.24px Arial'; g.textAlign = 'center'; g.fillText(c, cx, 1.76); }, { alpha: true, glow: 0.25 }); }

  // ---- the edge of the upper lobby: stairs in the middle, a quarter pipe each side, a travelator against each wall ---------
  const stairs = makeStairFlight({ steps: 14, width: 8, rise: UP, run: STAIR_RUN, centreRail: true, seed: 1201 }); k.placeProp(stairs, 0, 0, ZU + STAIR_RUN / 2, Math.PI, true, true); k.foot.push({ x: 0, z: ZU + STAIR_RUN / 2, w: 8, d: STAIR_RUN, rail: false });
  for (const s of [-1, 1]) {
    k.quarter(white, s * 10, ZU + QD, Math.PI, 10, UP, QD, 0.35, { coping: brass });
    for (const x of [4.5, 15.5]) { k.block(green, s * x, ZU + 0.75, 1, UP, 2.1, { map: true }); k.block(brass, s * x, ZU + 0.75, 1.06, 0.06, 2.16, { y: UP, collide: false }); }
    // Travelator.
    const x0 = 16.0, x1 = 20.6, zb = 0.4, cx = s * (x0 + x1) / 2; const belt = rubber.clone(); belt.side = THREE.DoubleSide; k.slab(belt, (s > 0 ? x0 : -x1) + 0.012, (s > 0 ? x1 : -x0) - 0.012, ZU, UP, zb, 0, 0.3);      // clear of the marble each side
   
    for (let i = 1; i < 30; i++) { const t = i / 30, m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0 - 0.3, 0.012, 0.05), i % 10 === 0 ? plain(0xd8b23a, 0.6) : plain(0x4a4d52, 0.5, 0.4)); m.position.set(cx, UP * (1 - t) + 0.012, ZU + (zb - ZU) * t); m.rotation.x = Math.atan2(UP, zb - ZU); k.add(m); }
    for (const x of [s * x0, s * x1]) { k.railing(steel, x, ZU + 0.2, UP, zb - 0.2, 0.05, 0.95, true, true); const len = Math.hypot(zb - ZU, UP); const g = new THREE.Mesh(metreBox(0.02, 0.72, len - 0.6), glass); g.position.set(x, UP / 2 + 0.5, (ZU + zb) / 2); g.rotation.x = Math.atan2(UP, zb - ZU); panes.push(g); }
    k.prism(green, [[ZU, 0], [zb - 1.6, 0], [ZU, UP - 0.28]], x1 - x0 - 0.04, cx, 0, 0, { map: false });
    k.block(plaster, s * ((x1 + X) / 2), (ZU + zb) / 2, X - x1, 1.0, zb - ZU, { y: 0, map: false });
    // Glass balustrade between the quarter pipes and the stair.
    for (const x of [4.5, 15.5]) { pane(1, 0.95, 0.03, s * x, UP + 0.5, ZU + 1.7); k.block(brass, s * x, ZU + 1.7, 1.04, 0.06, 0.08, { y: UP + 0.96, collide: false }); k.box(s * x, UP + 0.5, ZU + 1.7, 0.5, 0.5, 0.05); }
    // Banks to turn on, upstairs.
    k.quarter(white, s * (X - 0.8 - 2.2), (Z0 + ZU) / 2 + 0.2, s * Math.PI / 2, ZU - Z0 - 0.5, 1.6, 2.2, 0.8, { y: UP, coping: brass });
    // Seats round a low table.
    k.placeProp(makeCouch({ seed: 60 + s, length: 3.4, tint: 0x6e4a3a }), s * 10.4, UP, -26.6, 0); k.placeProp(makeLoungeTable({ width: 2.6, depth: 1.2, height: 0.34, seed: 8 + s }), s * 10.4, UP, -24.6, 0); k.placeProp(makeArmchair({ seed: 71 + s, tint: 0x3d5a52 }), s * 7.6, UP, -24.8, s > 0 ? Math.PI / 2 : -Math.PI / 2);
  }

  // ---- reception: an island you can grind all the way round ------------------------------------------------------------
  const ix = 2.7, iz0 = 2.6, iz1 = 11.4, ih = 0.95, ring: P2[] = [[-ix, iz0 + 1.2], [-ix, iz1 - 1.2], [-ix + 1.3, iz1], [ix - 1.3, iz1], [ix, iz1 - 1.2], [ix, iz0 + 1.2], [ix - 1.3, iz0], [-ix + 1.3, iz0]];
  const shape = new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x, z))), body = new THREE.ExtrudeGeometry(shape, { depth: ih - 0.07, bevelEnabled: false }); body.rotateX(Math.PI / 2); body.translate(0, ih - 0.07, 0); scaleUv(body, 0.5); k.mesh(body, green, 0, 0, 0, { cast: true });
  const top = new THREE.ExtrudeGeometry(new THREE.Shape(ring.map(([x, z]) => new THREE.Vector2(x * 1.03, (z - 7) * 1.02 + 7))), { depth: 0.07, bevelEnabled: false }); top.rotateX(Math.PI / 2); top.translate(0, ih, 0); scaleUv(top, 0.5); k.mesh(top, white, 0, 0, 0, { cast: true });
  { const v: number[] = [], t: number[] = []; ring.forEach(([x, z]) => v.push(x, 0, z, x, ih, z)); const n = ring.length; for (let i = 0; i < n; i++) { const a = i * 2, b = ((i + 1) % n) * 2; t.push(a, a + 1, b, b, a + 1, b + 1); if (i > 0 && i < n - 1) t.push(1, i * 2 + 1, i * 2 + 3); } k.trimesh({ vertices: new Float32Array(v), indices: new Uint32Array(t) }); }
  ring.forEach(([x, z], i) => { const [x2, z2] = ring[(i + 1) % ring.length]; k.rail([x * 1.02, ih + 0.04, z], [x2 * 1.02, ih + 0.04, z2]); k.tube(brass, [x * 1.032, ih - 0.02, z], [x2 * 1.032, ih - 0.02, z2], 0.022); k.tube(brass, [x * 1.004, 0.1, z], [x2 * 1.004, 0.1, z2], 0.03); }); k.foot.push({ x: 0, z: 7, w: ix * 2, d: iz1 - iz0, rail: true });
  k.glow(0xffe0a8, 2.2, ix * 2 - 0.1, 0.03, 0.02, 0, ih - 0.1, iz1 + 0.06);
  for (const [x, z, y] of [[-1.7, 9.4, 0.4], [1.7, 9.4, -0.4], [-1.8, 4.6, 0.8]] as P3[]) k.placeProp(makeMonitor({ seed: 5 + Math.round(z) }), x, ih, z, y, false, false);
  arrow(k, brass, black);

  // ---- the hall ---------------------------------------------------------------------------------------------------------
  for (const s of [-1, 1]) {
    k.grindRail(brass, [s * 7.2, 0.8, 0.5], [s * 7.2, 0.8, 11.5], { every: 2.2, r: 0.045 });
    // Ticket gates: six cabinets with glass between, one brass rail over the lot.
    const gx0 = 3.7, gx1 = 10.3; for (let i = 0; i <= 5; i++) { const x = s * (gx0 + 0.15 + (i / 5) * (gx1 - gx0 - 0.3)); k.block(steel, x, 17, 0.26, 0.92, 1.5, { collide: false }); k.block(black, x, 17, 0.3, 0.05, 1.56, { y: 0.92, collide: false }); k.glow(i % 2 ? 0x37d67a : 0xff4a3a, 3, 0.16, 0.012, 0.2, x, 0.976, 16.5); if (i < 5) pane((gx1 - gx0 - 0.3) / 5 - 0.3, 0.6, 0.02, x + s * (gx1 - gx0 - 0.3) / 10, 0.52, 17); }
    k.box(s * (gx0 + gx1) / 2, 0.485, 17, (gx1 - gx0) / 2, 0.485, 0.75); for (const z of [16.3, 17.7]) { k.tube(brass, [s * gx0, 0.985, z], [s * gx1, 0.985, z], 0.03); k.rail([s * gx0, 1.02, z], [s * gx1, 1.02, z]); } k.foot.push({ x: s * (gx0 + gx1) / 2, z: 17, w: gx1 - gx0, d: 1.5, rail: true });
    // Planters with a tree in each, by the doors.
    k.ledge(white, [s * 9.4, 21.6], [s * 9.4, 28], 2.2, 0.55, { edge: brass }); k.block(plain(0x2d2118, 1), s * 9.4, 24.8, 1.7, 0.02, 5.9, { y: 0.55, collide: false });
    // The marble bank: down the wall, round the corner, out along the glass.
    const xa = s * (X - 0.6), rc = 3, zc = Z1 - 0.7; const path = [...pathStraight(xa, 3, xa, zc - rc, -s, 0, 14), ...pathArc(xa - s * rc, zc - rc, rc, s > 0 ? 0 : Math.PI, Math.PI / 2, 12), ...pathStraight(xa - s * rc, zc, s * 8.6, zc, 0, -1, 6, true)];
    k.bank(path, { height: 1.9, depth: 2.7, taperStart: 3, taperEnd: 3, deck: () => 0.6, uvScale: 2 }, white, brass, [[xa, 1.98, 6], [xa, 1.98, 16], [xa, 1.98, 16.4], [xa, 1.98, zc - rc - 0.2], [xa - s * rc, 1.98, zc], [s * 12, 1.98, zc]]); k.foot.push({ x: s * (X - 1.6), z: 15, w: 2.4, d: 24, rail: false });
    // Columns.
    for (const z of [6, 17, -20]) { const y = z < ZU ? UP : 0, x = s * 12, r = 0.5, g = new THREE.CylinderGeometry(r, r, H - y - 0.3, 28, 1, false); scaleUv(g, 1.5, (H - y) / 2); if (z !== 17 && z !== 6) k.mesh(g, white, x, y + (H - y) / 2, z, { cast: true }); else k.mesh(g, white, x, y + (H - y) / 2, z - 1, { cast: true }); const zz = z === -20 ? z : z - 1; for (const [yy, hh] of [[y, 0.22], [H - 0.42, 0.42]]) k.mesh(new THREE.CylinderGeometry(r + 0.08, r + 0.12, hh, 28), brass, x, yy + hh / 2, zz, { cast: true }); k.box(x, y + (H - y) / 2, zz, r * 0.92, (H - y) / 2, r * 0.92); k.foot.push({ x, z: zz, w: 1.1, d: 1.1, rail: false }); }
    // Ticker down each side, always moving.
    const tick = ticker(26, 0.62, s); tick.position.set(s * (X - 0.2), 7.0, 9); tick.rotation.y = -s * Math.PI / 2; k.addLoose(tick); k.block(dark, s * (X - 0.1), 9, 0.12, 0.8, 26.2, { y: 6.6, collide: false, cast: false }); const tex = (tick.material as THREE.MeshStandardMaterial).map!; k.onTick((t) => { tex.offset.x = (t * 0.035) % 1; });
  }
  k.hump(white, 0, 23.2, 0, 4.6, 2.2, 2.4, 0.85); for (const s of [-1, 1]) k.block(green, s * 2.34, 23.2, 0.12, 0.85, 2.3, { collide: false });
  const g = new Greenery(33); for (const s of [-1, 1]) { g.tree(s * 9.4, 24.8, 6.2, { y: 0.5, spread: 2.1, clear: 0.36 }); for (const z of [22.4, 27.2]) g.hedge(s * 9.4, z, 1.3, 0.75, 1.2, { y: 0.5, round: 1 }); }
  for (const [x, z] of [[-13.4, Z0 + 1], [13.4, Z0 + 1]]) k.placeProp(makePottedPlant({ seed: 90 + x, variant: 2 }), x, UP, z, 0.4, false, false);

  // ---- the glass front, and the street through it ---------------------------------------------------------------------
  const top2 = 8.6, bay = 2.2; for (let x = -X; x <= X + 0.01; x += bay) { if (Math.abs(x) < 3.5) continue; k.block(dark, x, Z1, 0.12, top2, 0.28, { collide: false }); }
  for (const s of [-1, 1]) { k.block(dark, s * 4.4, Z1, 0.3, top2, 0.4, { collide: false }); k.box(s * (4.4 + X) / 2, H / 2, Z1 + 0.1, (X - 4.4) / 2, H / 2, 0.2); for (const y of [0.05, 3.3, 5.95, top2]) k.block(dark, s * (4.4 + X) / 2, Z1, X - 4.4, 0.1, 0.24, { y: y - 0.05, collide: false }); pane(X - 4.4, top2 - 0.1, 0.03, s * (4.4 + X) / 2, top2 / 2, Z1); }
  for (const y of [3.3, 5.95, top2]) k.block(dark, 0, Z1, 8.8, 0.12, 0.24, { y: y - 0.05, collide: false }); pane(8.6, top2 - 3.4, 0.03, 0, 3.4 + (top2 - 3.4) / 2, Z1); k.box(0, 3.3 + (H - 3.3) / 2, Z1 + 0.1, 4.4, (H - 3.3) / 2, 0.2);
  for (const s of [-1, 1]) for (const [x, z] of [[3.55, Z1 - 0.18], [2.9, Z1 + 0.18]]) { pane(1.7, 3.0, 0.03, s * x, 1.6, z); k.block(dark, s * (x - 0.85), z, 0.06, 3.1, 0.07, { collide: false }); }
  k.block(plaster, 0, Z1, 2 * X + 0.8, H - top2, 0.5, { y: top2, collide: false }); k.board(4.6, 0.62, 0, 3.72, Z1 - 0.16, Math.PI, 100, (g, w, h) => { g.fillStyle = '#0d6b3a'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = 'bold 0.42px Arial'; g.textAlign = 'center'; g.fillText('EXIT  TO  STREET', w / 2, 0.46); }, { glow: 1.3 });
  street(k, g);
  k.addLoose(g.build());

  // ---- ceiling, lamps -----------------------------------------------------------------------------------------------------
  const soffit = plain(0xf0ebe0, 0.9); const c = new THREE.Mesh(metrePlaneDown(2 * X, Z1 - Z0), soffit); c.position.set(0, H, 0); k.addCeil(c);
  for (let z = Z0 + 4; z < Z1; z += 8) { k.mesh(metreBox(2 * X, 0.5, 0.5), walnut, 0, H - 0.25, z, { ceil: true }); }
  for (const x of [-14.6, 14.6]) k.mesh(metreBox(0.5, 0.5, Z1 - Z0), walnut, x, H - 0.25, 0, { ceil: true });
  for (let z = Z0 + 8; z < Z1; z += 8) for (const x of [-18.3, 18.3]) { k.mesh(new THREE.BoxGeometry(4.6, 0.04, 1.1), glowMat(0xffe9c8, 1.7), x, H - 0.03, z, { ceil: true }); }
  for (const [z, r] of [[-22, 3.0], [-6, 2.4], [7, 3.4], [22, 2.8]]) { ringLamp(k, brass, z, r); }
  for (const [x, y, z, p] of [[0, 7.0, -22, 2.4], [-3.2, 7.0, 7, 1.6], [3.2, 7.0, 7, 1.6], [0, 7.0, 22, 1.8], [-15, 7.6, -23, 1.5], [15, 7.6, -23, 1.5], [-17, 6.5, 4, 1.4], [17, 6.5, 4, 1.4], [-17, 6.5, 16, 1.2], [17, 6.5, 16, 1.2], [0, 7, -6, 1.8]]) k.light(x, y, z, 0xffe3b8, p, 20);

  // Nobody leaves except by the doors: a short glazed porch.
  for (const s of [-1, 1]) k.box(s * 4.9, 3, 37, 0.3, 3, 5); k.box(0, 3, 41, 5, 3, 0.4);
  for (const m of panes) k.addLoose(m);

  const out = k.done({ width: 2 * X, depth: Z1 - Z0, height: H }, 60); foot = k.foot;
  out.floors = [{ y: 0.004, x0: -X, x1: X, z0: ZU, z1: Z1 }, { y: UP + 0.004, x0: -X, x1: X, z0: Z0, z1: ZU }];
  // The sun is low over the street, and the only way in is the glass.
  const blk = new THREE.Group(); const bar = (x0: number, x1: number, y0: number, y1: number) => blk.add(sunBlock(x0, x1, y0, y1, Z1 - 0.1, Z1 + 0.1)); for (let x = -X; x <= X + 0.01; x += bay) if (Math.abs(x) >= 3.5) bar(x - 0.07, x + 0.07, 0, top2); for (const y of [3.3, 5.95]) bar(-X, X, y - 0.06, y + 0.06); bar(-X, X, top2, H + 1); bar(-X - 2, -X, -1, H + 1); bar(X, X + 2, -1, H + 1);
  blk.add(sunBlock(-X - 1, X + 1, H, H + 0.2, Z0 - 1, Z1 + 0.2), sunBlock(-X - 0.2, -X, -1, H + 1, Z0, Z1), sunBlock(X, X + 0.2, -1, H + 1, Z0, Z1), sunBlock(-X, X, -1, UP, Z0, ZU), sunBlock(-ix, ix, 0, ih, iz0, iz1)); for (const s of [-1, 1]) for (const z of [5, 16]) blk.add(sunBlock(s * 12 - 0.5, s * 12 + 0.5, 0, H, z - 0.5, z + 0.5)); blk.visible = true; out.root.add(blk);
  out.sun = { dir: SUN, color: 0xffd9a8, intensity: 5.2, air: 0.008, bounds: new THREE.Box3(new THREE.Vector3(-X - 0.5, -0.2, Z0 - 0.5), new THREE.Vector3(X + 0.5, H + 0.5, Z1 + 0.5)), blockers: blk };
  return out;
}
type P3 = [number, number, number];
const SUN = new THREE.Vector3(0.34, 0.42, 0.84).normalize();
function metrePlaneDown(w: number, d: number): THREE.BufferGeometry { const g = new THREE.PlaneGeometry(w, d); g.rotateX(Math.PI / 2); g.setAttribute('uv1', g.getAttribute('uv')); return g; }
function scaleUv(g: THREE.BufferGeometry, a: number, b = a): void { const u = g.getAttribute('uv') as THREE.BufferAttribute; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * a, u.getY(i) * b); g.setAttribute('uv1', u); }

/** What the founder put on the reception desk: an arrow, going up, nine metres of it. */
function arrow(k: PlaceKit, gold: THREE.Material, stone: THREE.Material): void {
  k.block(stone, 0, 7, 2.2, 0.35, 4.4, { y: 0.95 }); const pts: P2[] = [[-2.0, 1.3], [-0.7, 3.4], [0.2, 2.6], [1.75, 5.5]], w = 0.42;
  // A ribbon through the points, in the plane x = 0 as seen from the side doors, square in section.
  const seg = (a: P2, b: P2) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), m = k.mesh(metreBox(0.5, w, l + w * 0.6), gold, 0, (a[1] + b[1]) / 2, 7 + (a[0] + b[0]) / 2, { cast: true, rx: -Math.atan2(b[1] - a[1], b[0] - a[0]) }); return m; };
  for (let i = 0; i < 3; i++) seg(pts[i], pts[i + 1]); const h = new THREE.Shape([new THREE.Vector2(0, 1.25), new THREE.Vector2(0.85, -0.25), new THREE.Vector2(-0.85, -0.25)]), hg = new THREE.ExtrudeGeometry(h, { depth: 0.56, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 }); hg.translate(0, 0, -0.28); hg.rotateY(Math.PI / 2); const a = Math.atan2(5.5 - 2.6, 1.55); hg.rotateX(Math.PI / 2 - a); k.mesh(hg, gold, 0, 5.45, 7 + 1.72, { cast: true }); k.box(0, 2.4, 7, 0.4, 1.1, 1.4);
}
function ringLamp(k: PlaceKit, metal: THREE.Material, z: number, r: number): void {
  const y = H - 2.3; for (const [R, t, m] of [[r, 0.075, metal], [r - 0.1, 0.055, glowMat(0xffe0b0, 3)], [r * 0.62, 0.05, metal], [r * 0.62 - 0.08, 0.045, glowMat(0xffe0b0, 3)]] as [number, number, THREE.Material][]) { const g = new THREE.TorusGeometry(R, t, 8, 56); g.rotateX(Math.PI / 2); g.setAttribute('uv1', g.getAttribute('uv')); k.mesh(g, m, 0, y - (R < r * 0.7 ? 0.45 : 0), z, { ceil: true }); }
  for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.283 + 0.4, m = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 2.3, 5), metal); m.position.set(Math.cos(a) * r, y + 1.15, z + Math.sin(a) * r); k.addCeil(m); }
}
function chart(g: CanvasRenderingContext2D, w: number, h: number, seed: number): void {      // modern art, of a kind
  const C = [['#1f3a44', '#d4553a', '#e9dfc8', '#e0a03a'], ['#e9dfc8', '#1f2f49', '#c23b2b', '#7f9a8a'], ['#22372d', '#d9b36a', '#efe8d8', '#8c3b2e']][seed % 3]; g.fillStyle = C[0]; g.fillRect(0, 0, w, h); let s = seed * 977; const r = () => ((s = (s * 16807 + 11) % 2147483647) / 2147483647);
  for (let i = 0; i < 9; i++) { g.fillStyle = C[1 + Math.floor(r() * 3)]; g.globalAlpha = 0.55 + r() * 0.45; const x = r() * w, y = r() * h; if (r() < 0.45) { g.beginPath(); g.arc(x, y, 0.15 + r() * 0.6, 0, r() < 0.5 ? 7 : 3.14); g.fill(); } else { g.save(); g.translate(x, y); g.rotate((r() - 0.5) * 1.2); g.fillRect(0, 0, 0.2 + r() * 1.4, 0.06 + r() * 0.35); g.restore(); } } g.globalAlpha = 1;
  g.strokeStyle = C[2]; g.lineWidth = 0.05; g.beginPath(); let y = h * 0.8; for (let x = 0; x <= w; x += w / 12) { g.lineTo(x, y); y -= (r() - 0.32) * 0.36; } g.stroke();
}
const LINE = 'TSLR 214.20 ▲ 3.1    GAIN 88.41 ▲ 12.4    BEAR 9.02 ▼ 0.7    STNK 420.69 ▲ 69.0    HODL 61.80 ▲ 6.1    PAPR 1.13 ▼ 8.8    DMND 902.50 ▲ 4.4    CHAIR 77.77 ▲ 7.7    ';
function ticker(w: number, h: number, _s: number): THREE.Mesh {
  const c = document.createElement('canvas'); c.width = 4096; c.height = 64; const g = c.getContext('2d')!; g.fillStyle = '#060809'; g.fillRect(0, 0, 4096, 64); g.font = 'bold 44px monospace'; g.textBaseline = 'middle'; const words = LINE.split(/(?<=\d) {4}/); const k = 4096 / g.measureText(LINE).width; g.scale(k, 1); let x = 0; for (const t of words) { const s = t + '    '; g.fillStyle = s.includes('▼') ? '#ff5a4a' : s.includes('▲') ? '#4be38a' : '#ffc45a'; g.fillText(s, x, 34); x += g.measureText(s).width; }
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = 'rgba(0,0,0,.35)'; for (let y = 0; y < 64; y += 4) g.fillRect(0, y, 4096, 1); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; t.repeat.set(w / 42, 1);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 1.5, roughness: 0.4 })); m.geometry.setAttribute('uv1', m.geometry.getAttribute('uv')); m.name = 'ticker'; return m;
}
/** Across the road: pavement, kerb, parked cars, the SEC, shopfronts and the evening behind them. Scenery; nobody gets there. */
function street(k: PlaceKit, g: Greenery): void {
  const pave = mat('sidewalk', 0xa8a49a, [1, 1]), road = mat('asphalt', 0xffffff, [1, 1]), kerb = plain(0xb5b1a6, 0.85); k.floor(pave, -34, 34, Z1 + 0.2, 45, -0.004); k.floor(road, -44, 44, 45, 58, -0.06); k.block(kerb, 0, 45, 88, 0.14, 0.3, { y: -0.12, collide: false }); k.floor(pave, -44, 44, 58, 66, -0.004);
  const line = plain(0xe9e4d4, 0.8); for (let x = -40; x < 42; x += 5) { const m = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.01, 0.14), line); m.position.set(x, -0.05, 51.5); k.add(m); }
  for (const [x, z, yaw, c, kind] of [[-20, 47, 1.57, 0x121417, 'suv'], [-13.5, 47.2, 1.5, 0x121417, 'suv'], [9, 47, 1.57, CAR_PAINTS[4], 'sedan'], [15.4, 47, 1.57, CAR_PAINTS[0], 'sedan'], [24, 47.1, 1.57, CAR_PAINTS[10], 'van'], [-27, 56.2, -1.57, CAR_PAINTS[6], 'sedan'], [-4, 56.2, -1.57, CAR_PAINTS[5], 'sedan'], [3.5, 56.3, -1.57, CAR_PAINTS[7], 'suv'], [18, 56.2, -1.57, CAR_PAINTS[1], 'sedan']] as [number, number, number, number, 'sedan'][]) k.vehicles.push({ kind, x, y: -0.06, z, yaw, color: c });
  for (const x of [-17, 17]) g.tree(x, 42.6, 6.8, { spread: 2.4 });
  const seeds = [0x8a5f4a, 0xb7a68c, 0x6f7a80, 0x9c7c5a, 0xa9a49a, 0x7b4a3e]; let x = -46; seeds.forEach((c, i) => { const w = [16, 13, 18, 14, 17, 16][i], h = [19, 27, 16, 33, 22, 17][i]; frontage(k, x + w / 2, 66, w, h, c, i); x += w; });
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(260, 110), windowMaterial(GOLDEN_HOUR, SUN)); sky.rotation.y = Math.PI; sky.position.set(0, 40, 118); sky.name = 'streetSky'; k.addLoose(sky);
}
/** One building across a road, facing -z: shop below, windows above, some lit. */
export function frontage(k: PlaceKit, x: number, z: number, w: number, h: number, color: number, seed: number, yaw = Math.PI): void {
  let s = seed * 7919 + 13; const r = () => ((s = (s * 16807 + 7) % 2147483647) / 2147483647), hex = (c: number, f: number) => '#' + new THREE.Color().setHex(c).multiplyScalar(f).getHexString();
  k.block(plain(new THREE.Color().setHex(color).multiplyScalar(0.7).getHex(), 0.9), ...(PlaceKit.at(x, z, yaw, -5.1) as P2), w, h, 10, { yaw, collide: false });
  const lit: [number, number, number, number, string][] = []; const draw = (g: CanvasRenderingContext2D) => {
    g.fillStyle = hex(color, 1); g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.10)'; for (let y = 0; y < h; y += 0.32) g.fillRect(0, y, w, 0.03); const bx = 2.4, n = Math.floor(w / bx), off = (w - n * bx) / 2;
    for (let f = 0; f * 3.3 + 5 < h; f++) { const y = h - 4.6 - (f + 1) * 3.3 + 0.6; g.fillStyle = hex(color, 0.78); g.fillRect(0, y + 2.35, w, 0.14); for (let i = 0; i < n; i++) { const X0 = off + i * bx + 0.5; g.fillStyle = hex(color, 1.25); g.fillRect(X0 - 0.12, y - 0.12, 1.64, 2.24); const on = r() < 0.32, c = on ? ['#ffd58a', '#ffe6b8', '#cfe2ff'][Math.floor(r() * 3)] : ['#33424e', '#2a3742', '#3d4c56'][Math.floor(r() * 3)]; g.fillStyle = c; g.fillRect(X0, y, 1.4, 2.0); if (on) lit.push([X0, y, 1.4, 2.0, c]); g.fillStyle = 'rgba(20,20,22,.75)'; g.fillRect(X0 + 0.67, y, 0.06, 2.0); g.fillRect(X0, y + 0.95, 1.4, 0.06); if (!on) { g.fillStyle = 'rgba(255,255,255,.10)'; g.beginPath(); g.moveTo(X0, y); g.lineTo(X0 + 0.9, y); g.lineTo(X0, y + 1.5); g.fill(); } } }
    const sy = h - 4.2, names = ['BAGELS', 'PAWN & LOAN', 'NOODLES', 'DRY CLEAN', 'BOOKS', 'COFFEE']; g.fillStyle = hex(color, 0.45); g.fillRect(0, sy, w, 4.2); g.fillStyle = ['#7a2424', '#23445c', '#2c5a3c', '#6b4a1e', '#3a2f55', '#55371f'][seed % 6]; g.fillRect(0.4, sy + 0.2, w - 0.8, 0.95); g.fillStyle = '#f4ead0'; g.font = 'bold 0.68px Arial'; g.textAlign = 'center'; g.fillText(names[seed % 6], w / 2, sy + 0.92); lit.push([0.4, sy + 0.2, w - 0.8, 0.95, '']);
    const m = Math.floor(w / 3.6); for (let i = 0; i < m; i++) { const X0 = (w / m) * i + 0.45, ww = w / m - 0.9; g.fillStyle = i === 1 ? '#ffdf9f' : '#e8c98a'; g.fillRect(X0, sy + 1.4, ww, 2.6); lit.push([X0, sy + 1.4, ww, 2.6, '#e8c98a']); g.fillStyle = 'rgba(60,40,24,.65)'; for (let q = 0; q < 5; q++) g.fillRect(X0 + r() * ww * 0.8, sy + 2.6 + r() * 0.8, 0.3 + r() * 0.5, 1.4); g.fillStyle = '#26211c'; g.fillRect(X0 + ww / 2 - 0.03, sy + 1.4, 0.06, 2.6); }
  };
  const [fx, fz] = [x, z]; const board = k.board(w, h, fx, h / 2, fz, yaw, 26, draw); const em = document.createElement('canvas'); const map = (board.material as THREE.MeshStandardMaterial).map!; em.width = (map.image as HTMLCanvasElement).width; em.height = (map.image as HTMLCanvasElement).height; const e = em.getContext('2d')!; e.fillStyle = '#000'; e.fillRect(0, 0, em.width, em.height); for (const [a, b, c, d] of lit) e.drawImage(map.image as HTMLCanvasElement, a * 26, b * 26, c * 26, d * 26, a * 26, b * 26, c * 26, d * 26); const et = new THREE.CanvasTexture(em); et.colorSpace = THREE.SRGBColorSpace; const m = board.material as THREE.MeshStandardMaterial; m.emissive.setHex(0xffffff); m.emissiveMap = et; m.emissiveIntensity = 0.8; m.needsUpdate = true;
}

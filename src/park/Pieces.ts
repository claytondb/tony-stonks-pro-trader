/**
 * THE CATALOGUE — everything the floor planner can put down, built from the same kit as the game's own levels, in the same materials.
 *
 * Each piece is built once at the origin, facing +z, and grafted wherever it is wanted (Park.ts). A ramp's origin is its coping, not its
 * middle: two ramps on one line, or a ramp and a corner, meet exactly on the half-metre grid whatever their depth. `id` goes into share
 * codes and saves: never reuse one, never renumber.
 */
import * as THREE from 'three';
import { PlaceKit, plain, mat, prismGeo, quarterProfile, type P2 } from '../world/PlaceKit';
import { pathArc } from '../world/WrapTransition';
import { cutStone, boards } from '../materials/GroundSurfaces';
import { flight, hubba, handrail } from '../world/PlazaLevel';
import { jersey } from '../world/HighwayLevel';
import { container, PAINTS } from '../world/Railway';
import { Greenery } from '../world/Foliage';
import { CAR_PAINTS } from '../world/Fleet';
import { PickupKit } from '../world/Pickups';
import {
  makeBoardTable, makeCardboardBox, makeConeStack, makeCouch, makeCubiclePod, makeCubicleWall, makeDesk, makeKitchenCounter, makeLoungeTable, makePlanterLedge, makePoolTable,
  makePottedPlant, makeScreenQuarterPipe, makeServerRack, makeTrashCan, makeVendingMachine, makeWaterCooler, makeWhiteboardKicker,
} from '../world/OfficeProps';

export const GROUPS = ['Ramps', 'Rails and ledges', 'Steps', 'Office', 'Street', 'Extras'] as const;
export type Group = (typeof GROUPS)[number];
export interface Piece {
  id: number; key: string; name: string; group: Group;
  /** Its outline on the floor, from the origin: x0, x1, z0, z1. */
  foot: [number, number, number, number];
  /** What it is for, in a few words. */
  note: string;
  build(k: PlaceKit): void;
  /** Handled by the game, not built into the floor: where he starts, a letter, something to knock over, a guard. */
  kind?: 'start' | 'letter' | 'smash' | 'guard';
  /** What GoalSystem calls the thing to knock over. */
  smash?: string;
  /** No more than this many on a floor. */
  most?: number;
}

const ply = () => mat('deskLaminate', 0xc0a27c, [1, 1]), stone = () => cutStone(0xaba090, { slabs: [2, 2], vary: 0.06 }), dark = () => cutStone(0x4d4a49, { vary: 0, polish: 0.36, fleck: 0.8 });
const steel = () => plain(0x9aa1a8, 0.34, 0.78), iron = () => plain(0x2c3136, 0.45, 0.6), conc = () => mat('concreteFloor', 0xb4b0a6, [0.6, 0.6]);

const quarter = (k: PlaceKit, w: number, h: number, d: number, deck: number) => k.quarter(ply(), 0, -d, 0, w, h, d, deck);
/** Turns a quarter pipe through ninety degrees. Coping on x = 0 and z = 0, round a 3 m radius. */
function corner(k: PlaceKit, h: number, d: number, deck: number): void {
  const R = 3, path = pathArc(-R, -R, R, 0, Math.PI / 2, 14, false), m = ply();
  k.bank(path, { height: h, depth: d, uvScale: 2, deck: (p) => Math.min(p.nx < -1e-3 ? (deck - p.x) / -p.nx : 1e9, p.nz < -1e-3 ? (deck - p.z) / -p.nz : 1e9) }, m, k.steel, path.slice(0, -1).filter((_, i) => i % 2 === 0).flatMap((p, i) => { const q = path[Math.min(path.length - 1, i * 2 + 2)]; return [[p.x, h + 0.07, p.z], [q.x, h + 0.07, q.z]] as [number, number, number][]; }));
  // Its back and its two ends, which stand against a wall in the levels and in the open here.
  k.block(m, deck - 0.02, (deck - R) / 2, 0.04, h, R + deck, { collide: false }); k.block(m, (deck - R) / 2, deck - 0.02, R + deck, h, 0.04, { collide: false });
  const end = prismGeo(quarterProfile(h, d, deck), 0.04); const a = k.mesh(end, m, -R + 0.02, 0, -d, { cast: true }); a.rotation.y = 0; const b = k.mesh(end.clone(), m, -d, 0, -R + 0.02, { cast: true }); b.rotation.y = Math.PI / 2;
  k.foot.push({ x: (deck - R) / 2, z: (deck - R) / 2, w: R + deck, d: R + deck, rail: false });
}
/** A bank up, a landing, and steps down the far side. The top step is at the origin. */
function steps(k: PlaceKit, w: number, h: number, up: number, land: number, run: number, n: number): void {
  const s = stone(), x = w / 2; k.prism(s, [[-land - up, 0], [-land, h], [0, h], [0, 0]], w, 0, 0, 0); flight(k, cutStone(0x8f877b, { vary: 0 }), s, -x + 0.47, x, 0, h, run, 0, n);
  // The ledge stands a finger proud of the bank it runs into, or the two faces fight.
  hubba(k, dark(), k.steel, -x + 0.236, 0, h, run, 0); handrail(k, steel(), w > 6.5 ? 0.9 : 0.6, 0, h, run, 0); if (w > 6.5) k.rail([-x + 0.5, h + 0.04, 0], [x, h + 0.04, 0]);
}
/** A round rail through any number of points, on posts. */
function railThrough(k: PlaceKit, p: [number, number, number][], every = 1): void {
  const m = steel(); for (let i = 0; i + 1 < p.length; i++) { k.tube(m, p[i], p[i + 1], 0.05, 10); k.rail([p[i][0], p[i][1] + 0.05, p[i][2]], [p[i + 1][0], p[i + 1][1] + 0.05, p[i + 1][2]]); }
  p.forEach((q, i) => { if (i % every && i !== p.length - 1) return; const e = i === 0 ? 0.12 : i === p.length - 1 ? -0.12 : 0, n = p[i === 0 ? 1 : i === p.length - 1 ? i - 1 : i], l = Math.hypot(n[0] - q[0], n[2] - q[2]) || 1, x = q[0] + ((n[0] - q[0]) / l) * Math.abs(e), z = q[2] + ((n[2] - q[2]) / l) * Math.abs(e); k.tube(m, [x, 0, z], [x, q[1], z], 0.034); k.mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.012, 14), m, x, 0.006, z); });
  const xs = p.map((q) => q[0]), zs = p.map((q) => q[2]), lo = (a: number[]) => Math.min(...a), hi = (a: number[]) => Math.max(...a); k.foot.push({ x: (lo(xs) + hi(xs)) / 2, z: (lo(zs) + hi(zs)) / 2, w: Math.max(0.3, hi(xs) - lo(xs)), d: Math.max(0.3, hi(zs) - lo(zs)), rail: true });
}
const prop = (k: PlaceKit, o: THREE.Object3D, x = 0, z = 0, yaw = 0, y = 0) => k.placeProp(o, x, y, z, yaw);
const car = (kind: 'sedan' | 'suv' | 'van', color: number) => (k: PlaceKit) => k.park({ kind, x: 0, z: 0, color });
const pickups = new PickupKit();

export const PIECES: Piece[] = [
  // ---- ramps ----------------------------------------------------------------------------------------------------------------
  { id: 1, key: 'kicker', name: 'Kicker', group: 'Ramps', foot: [-1.6, 1.6, -2.6, 0], note: 'A small push into the air', build: (k) => k.kicker(ply(), 0, -1.3, 0, 3.2, 2.6, 0.9) },
  { id: 2, key: 'kickerBig', name: 'Big kicker', group: 'Ramps', foot: [-2, 2, -4.5, 0], note: 'For clearing something', build: (k) => k.kicker(ply(), 0, -2.25, 0, 4, 4.5, 1.6) },
  { id: 3, key: 'quarter', name: 'Quarter pipe', group: 'Ramps', foot: [-3, 3, -2.6, 1], note: 'Up, turn, and back the way you came', build: (k) => quarter(k, 6, 1.9, 2.6, 1) },
  { id: 4, key: 'quarterWide', name: 'Wide quarter', group: 'Ramps', foot: [-6, 6, -2.6, 1], note: 'Room to move along the coping', build: (k) => quarter(k, 12, 1.9, 2.6, 1) },
  { id: 5, key: 'quarterCorner', name: 'Quarter corner', group: 'Ramps', foot: [-3, 1, -3, 1], note: 'Joins two quarter pipes round a corner', build: (k) => corner(k, 1.9, 2.6, 1) },
  { id: 6, key: 'vert', name: 'Vert ramp', group: 'Ramps', foot: [-4, 4, -3.4, 1.5], note: 'Bring speed', build: (k) => quarter(k, 8, 3.1, 3.4, 1.5) },
  { id: 7, key: 'spine', name: 'Spine', group: 'Ramps', foot: [-3, 3, -2.4, 2.4], note: 'Up one side, down the other', build: (k) => { k.quarter(ply(), 0, -2.4, 0, 6, 1.7, 2.34, 0.06); k.quarter(ply(), 0, 2.4, Math.PI, 6, 1.7, 2.34, 0.06); } },
  { id: 8, key: 'funbox', name: 'Funbox', group: 'Ramps', foot: [-2, 2, -4.5, 4.5], note: 'Up, over and down', build: (k) => k.hump(ply(), 0, 0, 0, 4, 3, 3, 0.95) },
  { id: 9, key: 'bank', name: 'Bank', group: 'Ramps', foot: [-3, 3, -3.5, 1], note: 'A slope to turn on', build: (k) => { k.prism(conc(), [[-3.5, 0], [0, 1.4], [1, 1.4], [1, 0]], 6, 0, 0, 0); k.tube(k.steel, [-3, 1.41, 0], [3, 1.41, 0], 0.035); k.rail([-3, 1.46, 0], [3, 1.46, 0]); } },
  { id: 10, key: 'rollin', name: 'Drop-in', group: 'Ramps', foot: [-2, 2, -3, 6], note: 'Start here with speed in hand', build: (k) => { k.prism(ply(), [[-3, 0], [-3, 2.4], [0, 2.4], [6, 0]], 4, 0, 0, 0); for (const s of [-1.95, 1.95]) { k.tube(k.steel, [s, 3.3, -2.95], [s, 3.3, 0], 0.035); for (const z of [-2.95, -1.5, 0]) k.tube(k.steel, [s, 2.4, z], [s, 3.3, z], 0.028); } k.tube(k.steel, [-1.95, 3.3, -2.95], [1.95, 3.3, -2.95], 0.035); k.box(0, 2.85, -2.95, 2, 0.45, 0.05); } },
  // ---- rails and ledges --------------------------------------------------------------------------------------------------------
  { id: 20, key: 'rail', name: 'Flat rail', group: 'Rails and ledges', foot: [-0.25, 0.25, -2.5, 2.5], note: 'Five metres, knee high', build: (k) => railThrough(k, [[0, 0.5, -2.5], [0, 0.5, 0], [0, 0.5, 2.5]]) },
  { id: 21, key: 'railLong', name: 'Long rail', group: 'Rails and ledges', foot: [-0.25, 0.25, -5, 5], note: 'Ten metres. Mind your balance', build: (k) => railThrough(k, [[0, 0.5, -5], [0, 0.5, -2.5], [0, 0.5, 0], [0, 0.5, 2.5], [0, 0.5, 5]]) },
  { id: 22, key: 'railKink', name: 'Kinked rail', group: 'Rails and ledges', foot: [-0.25, 0.25, -4, 4], note: 'High, down, low', build: (k) => railThrough(k, [[0, 1.15, -4], [0, 1.15, -1.8], [0, 0.45, 1.8], [0, 0.45, 4]]) },
  { id: 23, key: 'railCurve', name: 'Curved rail', group: 'Rails and ledges', foot: [-5, 0.25, -0.25, 5], note: 'A quarter turn', build: (k) => railThrough(k, Array.from({ length: 10 }, (_, i): [number, number, number] => { const a = (i / 9) * Math.PI / 2; return [-5 + 5 * Math.cos(a), 0.55, 5 * Math.sin(a)]; }), 3) },
  { id: 24, key: 'ledge', name: 'Ledge', group: 'Rails and ledges', foot: [-0.5, 0.5, -2.5, 2.5], note: 'Granite, steel on both edges', build: (k) => k.ledge(stone(), [0, -2.5], [0, 2.5], 1, 0.46, { cap: dark(), capH: 0.08 }) },
  { id: 25, key: 'ledgeLong', name: 'Long ledge', group: 'Rails and ledges', foot: [-0.5, 0.5, -5, 5], note: 'Ten metres of it', build: (k) => k.ledge(stone(), [0, -5], [0, 5], 1, 0.46, { cap: dark(), capH: 0.08 }) },
  { id: 26, key: 'pad', name: 'Manual pad', group: 'Rails and ledges', foot: [-1.5, 1.5, -3, 3], note: 'Low and wide. Up, Down on it', build: (k) => k.ledge(stone(), [0, -3], [0, 3], 3, 0.24, { cap: dark(), capH: 0.06 }) },
  { id: 27, key: 'barrier', name: 'Barrier', group: 'Rails and ledges', foot: [-0.3, 0.3, -2, 2], note: 'Grinds, and stops guards', build: (k) => jersey(k, conc(), [0, -2], [0, 2]) },
  { id: 28, key: 'planter', name: 'Planter', group: 'Rails and ledges', foot: [-0.8, 0.8, -2.5, 2.5], note: 'A ledge with a hedge in it', build: (k) => { const g = new Greenery(12); k.ledge(stone(), [0, -2.5], [0, 2.5], 1.6, 0.5, { cap: dark(), capH: 0.08 }); k.block(plain(0x43362a, 1), 0, 0, 1.05, 0.03, 4.4, { y: 0.5, collide: false }); g.hedge(0, 0, 0.85, 0.42, 4.2, { y: 0.5, tint: 0xdfeccd }); k.addLoose(g.build()); } },
  { id: 29, key: 'bench', name: 'Bench', group: 'Rails and ledges', foot: [-0.35, 0.35, -1.2, 1.2], note: 'Short, and just the right height', build: (k) => { const w = boards(0xa9805a, 0.2, { fence: true, wear: 0.2 }); for (const x of [-0.2, 0, 0.2]) k.block(w, x, 0, 0.17, 0.05, 2.4, { y: 0.43, collide: false }); for (const z of [-0.9, 0.9]) k.block(iron(), 0, z, 0.56, 0.43, 0.08, { collide: false }); k.box(0, 0.24, 0, 0.3, 0.24, 1.2); k.rail([0, 0.5, -1.2], [0, 0.5, 1.2]); k.foot.push({ x: 0, z: 0, w: 0.6, d: 2.4, rail: true }); } },
  // ---- steps ----------------------------------------------------------------------------------------------------------------------
  { id: 40, key: 'steps', name: 'Seven steps', group: 'Steps', foot: [-3, 3, -6.2, 3.6], note: 'A bank up, a handrail down', build: (k) => steps(k, 6, 1.05, 3.4, 2.8, 2.8, 6) },
  { id: 41, key: 'stepsBig', name: 'Twelve steps', group: 'Steps', foot: [-4, 4, -9, 5.6], note: 'The one people film', build: (k) => steps(k, 8, 1.95, 5.6, 3.4, 4.8, 11) },
  { id: 42, key: 'platform', name: 'Platform', group: 'Steps', foot: [-3, 3, -3, 3], note: 'A metre up. Grinds all round', build: (k) => { k.block(ply(), 0, 0, 6, 1, 6); for (const [a, b] of [[[-3, -3], [3, -3]], [[3, -3], [3, 3]], [[3, 3], [-3, 3]], [[-3, 3], [-3, -3]]] as [P2, P2][]) { k.tube(k.steel, [a[0], 1, a[1]], [b[0], 1, b[1]], 0.035); k.rail([a[0], 1.05, a[1]], [b[0], 1.05, b[1]]); } } },
  { id: 43, key: 'wedge', name: 'Platform ramp', group: 'Steps', foot: [-3, 3, -4, 0], note: 'Meets the platform', build: (k) => k.prism(ply(), [[-4, 0], [0, 1], [0, 0]], 6, 0, 0, 0) },
  { id: 44, key: 'wedgeHalf', name: 'Narrow ramp', group: 'Steps', foot: [-1.5, 1.5, -4, 0], note: 'Leaves room for a rail beside it', build: (k) => k.prism(ply(), [[-4, 0], [0, 1], [0, 0]], 3, 0, 0, 0) },
  // ---- office ------------------------------------------------------------------------------------------------------------------------
  { id: 60, key: 'whiteboard', name: 'Whiteboard', group: 'Office', foot: [-1.7, 1.7, -0.9, 0.9], note: 'Synergy, at an angle', build: (k) => prop(k, makeWhiteboardKicker({ seed: 3 })) },
  { id: 61, key: 'screen', name: 'Town hall screen', group: 'Office', foot: [-3.5, 3.5, -1.4, 1.4], note: 'A quarter pipe with the numbers on it', build: (k) => prop(k, makeScreenQuarterPipe({ width: 7, height: 1.9, depth: 2.6, seed: 5, show: 'bullRun' } as never)) },
  { id: 62, key: 'cubicles', name: 'Cubicles', group: 'Office', foot: [-2, 2, -2, 2], note: 'Four desks and their walls', build: (k) => prop(k, makeCubiclePod({ seed: 21 })) },
  { id: 63, key: 'partition', name: 'Partition', group: 'Office', foot: [-2, 2, -0.1, 0.1], note: 'The top edge grinds', build: (k) => prop(k, makeCubicleWall(4, { seed: 4 } as never)) },
  { id: 64, key: 'desk', name: 'Desk', group: 'Office', foot: [-0.9, 0.9, -0.5, 0.5], note: 'Somebody else’s', build: (k) => prop(k, makeDesk({ seed: 9 })) },
  { id: 65, key: 'board', name: 'Board table', group: 'Office', foot: [-4.5, 4.5, -1, 1], note: 'Nine metres of veneer', build: (k) => prop(k, makeBoardTable({ seed: 2 })) },
  { id: 66, key: 'coffee', name: 'Coffee table', group: 'Office', foot: [-2.2, 2.2, -1, 1], note: 'A manual pad with coasters', build: (k) => prop(k, makeLoungeTable({ width: 4.4, depth: 2, height: 0.34, seed: 4 })) },
  { id: 67, key: 'counter', name: 'Kitchen counter', group: 'Office', foot: [-2, 2, -0.35, 0.35], note: 'Mind the kettle', build: (k) => prop(k, makeKitchenCounter({ length: 4, seed: 6 })) },
  { id: 68, key: 'couch', name: 'Couch', group: 'Office', foot: [-1.4, 1.4, -0.5, 0.5], note: 'A soft ledge', build: (k) => prop(k, makeCouch({ length: 2.8, seed: 7 })) },
  { id: 69, key: 'poolTable', name: 'Pool table', group: 'Office', foot: [-1.3, 1.3, -0.75, 0.75], note: 'Two rails and six pockets', build: (k) => prop(k, makePoolTable({ seed: 8 })) },
  { id: 70, key: 'servers', name: 'Server racks', group: 'Office', foot: [-1.3, 1.3, -0.5, 0.5], note: 'Tall. Wallride them', build: (k) => { for (const x of [-0.9, 0, 0.9]) prop(k, makeServerRack({ seed: 30 + x * 10 }), x); } },
  { id: 71, key: 'vending', name: 'Vending machine', group: 'Office', foot: [-0.5, 0.5, -0.45, 0.45], note: 'Out of everything good', build: (k) => prop(k, makeVendingMachine({ seed: 3 })) },
  { id: 72, key: 'officePlanter', name: 'Lobby planter', group: 'Office', foot: [-2, 2, -0.4, 0.4], note: 'A timber ledge, with ferns', build: (k) => prop(k, makePlanterLedge({ width: 4, seed: 5 })) },
  // ---- street --------------------------------------------------------------------------------------------------------------------------
  { id: 80, key: 'taxi', name: 'Taxi', group: 'Street', foot: [-1, 1, -2.4, 2.4], note: 'Up the bonnet, over the roof', build: (k) => { k.park({ kind: 'sedan', x: 0, z: 0, color: 0xe9a90f }); k.block(plain(0x1b1c1e, 0.6), 0, -0.25, 0.62, 0.05, 0.2, { y: 1.43, collide: false }); k.glow(0xfff0c0, 1.6, 0.56, 0.17, 0.16, 0, 1.55, -0.25); } },
  { id: 81, key: 'sedan', name: 'Company car', group: 'Street', foot: [-1, 1, -2.4, 2.4], note: 'Leased', build: car('sedan', CAR_PAINTS[4]) },
  { id: 82, key: 'suv', name: 'Black SUV', group: 'Street', foot: [-1, 1, -2.5, 2.5], note: 'They are not here for you. Probably', build: car('suv', 0x101214) },
  { id: 83, key: 'van', name: 'Van', group: 'Street', foot: [-1.1, 1.1, -2.9, 2.9], note: 'Tall. Use a big kicker', build: car('van', 0xe6e2d6) },
  { id: 84, key: 'container', name: 'Container', group: 'Street', foot: [-1.25, 1.25, -3.05, 3.05], note: 'Wallride it, or get on top', build: (k) => container(k, 0, 0, 0, PAINTS[1], { name: 'HODL LINE' }) },
  { id: 85, key: 'crates', name: 'Crates', group: 'Street', foot: [-1.4, 1.4, -0.75, 0.75], note: 'Two up, one across', build: (k) => { const m = boards(0xb08a5a, 0.25), e = plain(0x7a5c3a, 0.9), crate = (x: number, z: number, y: number, s: number, yaw: number) => { k.block(m, x, z, s, s * 0.9, s, { y, yaw }); for (const a of [-1, 1]) for (const b of [-1, 1]) k.block(e, ...(PlaceKit.at(x, z, yaw, a * s * 0.47, b * s * 0.47) as P2), 0.1, s * 0.92, 0.1, { y, yaw, collide: false }); }; crate(-0.66, 0, 0, 1.25, 0.04); crate(0.7, 0.05, 0, 1.15, -0.06); crate(-0.5, 0, 1.13, 0.95, 0.3); } },
  { id: 86, key: 'tree', name: 'Tree', group: 'Street', foot: [-0.7, 0.7, -0.7, 0.7], note: 'Shade, in a stone box', build: (k) => { const g = new Greenery(31); k.block(stone(), 0, 0, 1.4, 0.45, 1.4); k.block(plain(0x43362a, 1), 0, 0, 1.1, 0.03, 1.1, { y: 0.44, collide: false }); g.tree(0, 0, 6.4, { y: 0.4, spread: 2.1, clear: 0.38 }); k.box(0, 1.9, 0, 0.15, 1.5, 0.15); k.addLoose(g.build()); } },
  { id: 87, key: 'lamp', name: 'Lamp post', group: 'Street', foot: [-0.3, 0.3, -0.3, 1.9], note: 'Lights the ground around it', most: 8, build: (k) => k.lampPost(0, 0, 0, { h: 5.4, power: 14, reach: 14, color: 0xffd9a0 }) },
  // ---- extras ---------------------------------------------------------------------------------------------------------------------------
  { id: 100, key: 'start', name: 'Start', group: 'Extras', foot: [-0.6, 0.6, -0.6, 0.6], note: 'Where he sets off, and which way', kind: 'start', most: 1, build: () => undefined },
  { id: 101, key: 'letter', name: 'STONKS letter', group: 'Extras', foot: [-0.6, 0.6, -0.6, 0.6], note: 'Place all six and it is a goal', kind: 'letter', most: 6, build: (k) => { const m = pickups.letter('S'); m.position.y = 1.1; k.addLoose(m); } },
  { id: 102, key: 'bin', name: 'Litter bin', group: 'Extras', foot: [-0.3, 0.3, -0.3, 0.3], note: 'Knock it over', kind: 'smash', smash: 'Trash Can', most: 24, build: (k) => prop(k, makeTrashCan({ seed: 2 })) },
  { id: 103, key: 'cooler', name: 'Water cooler', group: 'Extras', foot: [-0.3, 0.3, -0.3, 0.3], note: 'Knock it over, get wet', kind: 'smash', smash: 'Water Cooler', most: 24, build: (k) => prop(k, makeWaterCooler({ seed: 2 })) },
  { id: 104, key: 'plant', name: 'Pot plant', group: 'Extras', foot: [-0.35, 0.35, -0.35, 0.35], note: 'Knock it over. Shame', kind: 'smash', smash: 'Potted Plant', most: 24, build: (k) => prop(k, makePottedPlant({ seed: 2, variant: 2 })) },
  { id: 105, key: 'box', name: 'Cardboard box', group: 'Extras', foot: [-0.35, 0.35, -0.35, 0.35], note: 'Knock it over', kind: 'smash', smash: 'Cardboard Box', most: 24, build: (k) => prop(k, makeCardboardBox({ seed: 2 })) },
  { id: 106, key: 'cone', name: 'Cones', group: 'Extras', foot: [-0.35, 0.35, -0.35, 0.35], note: 'Knock them over', kind: 'smash', smash: 'Cone', most: 24, build: (k) => prop(k, makeConeStack({ seed: 2 })) },
  { id: 107, key: 'guard', name: 'Security guard', group: 'Extras', foot: [-0.5, 0.5, -0.5, 0.5], note: 'Walks up and down the way he faces', kind: 'guard', most: 6, build: (k) => { for (const s of [0, Math.PI]) k.board(0.95, 1.9, 0, 0.96, s ? -0.012 : 0.012, s, 200, (g, w, h) => cutout(g, w, h), { alpha: true, rough: 0.85 }); k.block(iron(), 0, 0, 0.5, 0.05, 0.4, { collide: false }); } },
];
/** A guard, in cardboard, to show where a real one will stand. */
function cutout(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.clearRect(0, 0, w, h); g.translate(w / 2, 0); g.lineJoin = 'round'; g.lineWidth = 0.07; g.strokeStyle = '#f4ead2'; const body = () => { g.beginPath(); g.moveTo(-0.2, 1.88); g.lineTo(-0.2, 1.05); g.lineTo(-0.36, 1.0); g.lineTo(-0.34, 0.52); g.quadraticCurveTo(-0.3, 0.42, -0.1, 0.4); g.lineTo(0.1, 0.4); g.quadraticCurveTo(0.3, 0.42, 0.34, 0.52); g.lineTo(0.36, 1.0); g.lineTo(0.2, 1.05); g.lineTo(0.2, 1.88); g.closePath(); }, head = () => { g.beginPath(); g.ellipse(0, 0.25, 0.12, 0.155, 0, 0, 7); }, cap = () => { g.beginPath(); g.moveTo(-0.15, 0.17); g.lineTo(-0.13, 0.06); g.quadraticCurveTo(0, 0.02, 0.13, 0.06); g.lineTo(0.15, 0.17); g.lineTo(0.2, 0.2); g.lineTo(-0.2, 0.2); g.closePath(); };
  for (const p of [body, head, cap]) { p(); g.stroke(); } body(); g.fillStyle = '#24407a'; g.fill(); head(); g.fillStyle = '#b57b52'; g.fill(); cap(); g.fillStyle = '#16284e'; g.fill(); g.fillStyle = '#16181c'; g.fillRect(-0.2, 1.06, 0.4, 0.07); g.fillStyle = '#1a2c54'; g.fillRect(-0.2, 1.13, 0.4, 0.75); g.fillStyle = '#122040'; g.fillRect(-0.012, 1.2, 0.024, 0.68); g.fillStyle = '#f0b52a'; g.beginPath(); g.arc(0.13, 0.62, 0.05, 0, 7); g.fill(); g.fillStyle = '#101318'; g.fillRect(-0.03, 0.44, 0.06, 0.34);
}

/** The planner shows each letter as the one it will be. */
export function letterLook(ch: string): THREE.Object3D { const g = new THREE.Group(), m = pickups.letter(ch); m.position.y = 1.1; g.add(m); return g; }

const byId = new Map(PIECES.map((p) => [p.id, p])), byKey = new Map(PIECES.map((p) => [p.key, p]));
export const pieceById = (id: number): Piece | undefined => byId.get(id);
export const piece = (key: string): Piece => { const p = byKey.get(key); if (!p) throw new Error(`No such piece: ${key}`); return p; };

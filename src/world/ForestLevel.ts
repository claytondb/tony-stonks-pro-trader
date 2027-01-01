/**
 * FOREST CHASE (story chapter 6): a wooded valley, a hundred metres of it, three metres lower at the far end.
 *
 *   z=-50  the hole in Tony's fence ── first logs ── tabletop ── fire tower ──
 *   z=  0  ~~~~ the creek: a dry bed 1.8 m deep, side to side, crossed by a boardwalk and one enormous fallen tree ~~~~
 *   z=+50  ── ranger's cabin ── picnic place ── rock slabs ── the railway's fence, with its gate open
 *
 * The valley's sides curl up all round like the lip of a bowl, so there is no edge to hit. The ground is one height function
 * (Terrain.ts); logs, tables and boards stand on it wherever they are put. The trail is the fast line to the gate.
 */
import * as THREE from 'three';
import { PlaceKit, plain, metreBox, type P2 } from './PlaceKit';
import { layTerrain, withPads, toPath, type Pad } from './Terrain';
import { forestFloor, granite, bark, heartwood, boards, decking, shingles } from '../materials/GroundSurfaces';
import { Greenery } from './Foliage';
import { movingTrain } from './Railway';
import { mulberry32, type V3 } from './LevelKit';
import type { Footprint } from './LevelRegistry';
import type { OfficeInterior } from './OfficeLevel';

const HX = 34, HZ = 50, TRAIL: P2[] = [[0, -54], [-3, -42], [-13, -30], [-12, -16], [-8, -7], [-8, 8], [-2, 20], [10, 28], [8, 40], [0, 48], [0, 62]], LOOP: P2[] = [[-13, -30], [2, -26], [16, -30], [26, -16], [21, 0], [23, 16], [10, 28]], WEST: P2[] = [[-8, 8], [-19, 9], [-26, 20], [-18, 34], [-2, 38], [8, 40]];
const creek = (x: number) => 3.2 * Math.sin(x * 0.085 + 0.4);
const PADS: Pad[] = [{ x: -22.5, z: 20, r: 5.2 }, { x: 19, z: -19, r: 4.2 }, { x: 1.5, z: -35, r: 5 }, { x: 10, z: 34, r: 4.6 }, { x: -8, z: -7.2, r: 1.6, soft: 2.4 }, { x: -8, z: 8.6, r: 1.6, soft: 2.4 }, { x: 25, z: 26, r: 4.6 }, { x: -24, z: -22, r: 4 }];
function raw(x: number, z: number): number {
  let y = 2.2 + (3.0 * (50 - z)) / 100 + 0.42 * Math.sin(x * 0.12 + 1) * Math.cos(z * 0.1) + 0.2 * Math.sin(x * 0.27 + z * 0.19);
  const d = Math.min(1, Math.abs(z - creek(x)) / 5.2); y -= 1.85 * 0.5 * (1 + Math.cos(Math.PI * d));
  const q = Math.pow(Math.pow(Math.abs(x) / HX, 7) + Math.pow(Math.abs(z) / HZ, 7), 1 / 7), e = (1 - q) * HX, gate = z > 0 ? Math.min(1, Math.max(0, (Math.abs(x) - 3.6) / 2.6)) : 1; y += (3.0 * Math.pow(Math.max(0, 1 - Math.max(e, -1) / 6.4), 2)) * gate + (e < -1 ? Math.min(7, (-1 - e) * 0.32) * gate : 0); return y;
}
export const forestHeight = withPads(raw, PADS);
const H = forestHeight, up = (x: number, z: number, y: number): V3 => [x, H(x, z) + y, z];
/** Fallen timber: ends, radius. Every one is ground. */
const LOGS: [number, number, number, number, number][] = [[-9.5, -39, -15.5, -31, 0.42], [-17, -26.5, -16.2, -15, 0.45], [6, -29.5, 16.5, -33.5, 0.44], [27.5, -10, 25, 2.5, 0.42], [-4.6, 13, 0.6, 23.5, 0.44], [15, 14, 15.6, 25, 0.42], [-15, 27.5, -5.4, 33.6, 0.44], [2, 44, -8.6, 42.6, 0.4], [-27.5, -6, -25, 5, 0.42], [6, -14, 5, -6.4, 0.38]];
export const FOREST = {
  spawn: { position: [0, H(0, -45) + 0.7, -45] as V3, rotationDeg: -20 },
  letters: [up(-12.5, -35, 1.0), [-8, H(-8, 8.6) + 1.0, 0.6], up(-24, creek(-24), 0.6), [12.4, H(12.4, 9) + 1.0, 1.4], up(1.5, -34.6, 2.2), up(29.6, 30, 0.7)] as V3[],
  hidden: up(-30.6, 38, 0.9),
  plants: [up(-17.6, 16.6, 0), up(-17.4, 23.4, 0), up(6.6, 30.6, 0), up(13.6, 30.4, 0), up(3.6, -21, 0), up(-22, -14.6, 0)] as V3[],
  exit: { center: [0, H(0, 53) + 1, 53] as V3, radius: 3.8, height: 6 },
  gaps: [
    { id: 'creek_gap', name: 'Up The Creek', bonus: 400, from: up(2, creek(2) - 5.4, 0.7), to: up(2, creek(2) + 5.0, 0.7), radius: 4 },
    { id: 'tabletop', name: 'Forest Floor', bonus: 300, from: up(1.5, -38.4, 1.6), to: up(1.5, -30.6, 0.8), radius: 3.6 },
    { id: 'porch_gap', name: 'Ranger Danger', bonus: 350, from: up(-20.4, 17.4, 1.2), to: up(-20.4, 11, 0.7), radius: 3.4 },
    { id: 'slab_gap', name: 'Between A Rock', bonus: 350, from: up(25, 22.4, 1.6), to: up(25, 31, 1.2), radius: 3.6 },
  ],
  beats: [[up(-14, -24, 0), up(-6, -14, 0)], [up(16, -26, 0), up(26, -12, 0)], [up(-4, 16, 0), up(8, 26, 0)], [up(-20, 32, 0), up(-6, 38, 0)]] as [V3, V3][],
};
let foot: Footprint[] = [];
export const forestFootprints = () => foot;

export function buildForest(): OfficeInterior {
  const k = new PlaceKit('forest'), g = new Greenery(601), r = mulberry32(88);
  const plank = decking(0xb09a78), beam = plain(0x5d4a38, 0.85), rock = granite(), trunk = bark(), red = plain(0xa8342a, 0.5), cream = plain(0xe8ddc0, 0.6);

  // ---- the ground ------------------------------------------------------------------------------------------------------------
  const paths = [TRAIL, LOOP, WEST]; layTerrain(k, forestFloor(), H, -64, 64, -78, 80, 1, (x, z, _y, s) => {
    const t = Math.min(...paths.map((p) => toPath(p, x, z))), n = 0.5 + 0.5 * Math.sin(x * 0.7 + 2.1 * Math.sin(z * 0.31)) * Math.cos(z * 0.53), on = Math.max(0, 1 - Math.max(0, t - 1.1 - n * 0.7) / 1.5), wet = Math.max(0, 1 - Math.abs(z - creek(x)) / 2.6), moss = Math.min(1, 0.35 + 0.65 * n + s * 0.4);
    const off: [number, number, number] = [0.62 + 0.1 * n - 0.16 * moss, 0.66 + 0.12 * moss, 0.40 + 0.05 * n], tr: [number, number, number] = [1.16, 1.0, 0.8]; return [0, 1, 2].map((i) => (off[i] + (tr[i] - off[i]) * on) * (1 - 0.45 * wet)) as [number, number, number];
  }, { solid: [-HX - 3, HX + 3, -HZ - 3, 62] });
  k.fence(-HX + 0.2, HX - 0.2, -HZ + 0.2, 60, 18); for (const s of [-1, 1]) k.box(s * (HX / 2 + 2.4), 5, HZ + 5, HX / 2 - 1, 9, 5);
  // What water there is.
  { const p: number[] = [], u: number[] = [], ix: number[] = []; for (let i = 0; i <= 90; i++) { const x = -45 + i, z = creek(x), y = H(x, z) + 0.05, w = 0.9 + 0.5 * Math.sin(i * 0.9) * Math.sin(i * 0.37); p.push(x, y, z - w, x, y, z + w); u.push(i / 3, 0, i / 3, 1); if (i < 90) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } } const w = new THREE.BufferGeometry(); w.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); w.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); w.setIndex(ix); w.computeVertexNormals(); const m = new THREE.Mesh(w, new THREE.MeshStandardMaterial({ color: 0x3d5248, roughness: 0.07, metalness: 0, transparent: true, opacity: 0.72, envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false })); m.receiveShadow = true; m.renderOrder = 1; k.addLoose(m); }

  // ---- timber --------------------------------------------------------------------------------------------------------------------
  const log = (a: V3, b: V3, rad: number, stubs = 3) => { g.log([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.02, (a[2] + b[2]) / 2], b], rad, rad * 0.86, 12, trunk); const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A).normalize(); for (const [P, q, s] of [[A, d.clone().negate(), rad], [B, d, rad * 0.86]] as [THREE.Vector3, THREE.Vector3, number][]) { const c = new THREE.CircleGeometry(s, 14); c.setAttribute('uv1', c.getAttribute('uv')); const m = new THREE.Mesh(c, heartwood()); m.position.copy(P).addScaledVector(q, 0.005); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), q); k.add(m); }
    // The collider: the same log, eight-sided.
    const sd = new THREE.Vector3(-d.z, 0, d.x).normalize(), u = new THREE.Vector3().crossVectors(sd, d).multiplyScalar(-1).normalize(), v: number[] = [], t: number[] = []; for (const [P, s] of [[A, rad], [B, rad * 0.86]] as [THREE.Vector3, number][]) for (let i = 0; i < 8; i++) { const w = i * Math.PI / 4 + Math.PI / 8, p = P.clone().addScaledVector(sd, Math.cos(w) * s).addScaledVector(u, Math.sin(w) * s); v.push(p.x, p.y, p.z); } for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; t.push(i, j, i + 8, j, j + 8, i + 8); if (i > 0 && i < 7) t.push(0, i, i + 1, 8, i + 9, i + 8); } k.trimesh({ vertices: new Float32Array(v), indices: new Uint32Array(t) });
    k.rail([a[0], a[1] + rad + 0.03, a[2]], [b[0], b[1] + rad * 0.86 + 0.03, b[2]]); k.foot.push({ x: (a[0] + b[0]) / 2, z: (a[2] + b[2]) / 2, w: Math.abs(a[0] - b[0]) + 0.8, d: Math.abs(a[2] - b[2]) + 0.8, rail: true });
    for (let i = 0; i < stubs; i++) { const f = 0.2 + 0.6 * r(), p = A.clone().lerp(B, f), s = i % 2 ? 1 : -1, o = sd.clone().multiplyScalar(s).add(new THREE.Vector3(0, -0.1 + 0.3 * r(), 0)); g.log([[p.x, p.y, p.z], [p.x + o.x * (rad + 0.35), p.y + o.y * 0.4, p.z + o.z * (rad + 0.35)]], rad * 0.24, rad * 0.14, 6, trunk); } };
  for (const [x0, z0, x1, z1, rad] of LOGS) { log([x0, H(x0, z0) + rad * 0.86, z0], [x1, H(x1, z1) + rad * 0.76, z1], rad); for (let i = 0; i < 5; i++) { const f = r(), s = r() < 0.5 ? -0.8 : 0.8; g.tuft(x0 + (x1 - x0) * f + s, z0 + (z1 - z0) * f + s * 0.4, 0.55 + r() * 0.3, { y: H(x0 + (x1 - x0) * f + s, z0 + (z1 - z0) * f + s * 0.4) - 0.02, kind: 'fern' }); } }
  // The big one, over the creek, roots and all.
  { const a: V3 = [12.6, H(12.6, -7.6) + 0.55, -7.6], b: V3 = [12.2, H(12.2, 10.6) + 0.4, 10.6]; log(a, b, 0.72, 5); for (let i = 0; i < 9; i++) { const w = (i / 9) * 6.283, L = 1.1 + r() * 0.8; g.log([[a[0], a[1], a[2] - 0.05], [a[0] + Math.cos(w) * L * 0.6, a[1] + Math.sin(w) * L * 0.6, a[2] - 0.5], [a[0] + Math.cos(w) * L * 1.15, a[1] + Math.sin(w) * L * 1.1, a[2] - 0.5 - r() * 0.7]], 0.17, 0.03, 6, trunk); } }
  // Stumps.
  for (const [x, z] of [[-6, -26], [9, -20], [-20, 0.5], [18, 9.5], [4, 33], [-12, 41], [28, -24]]) { const y = H(x, z); g.log([[x, y - 0.1, z], [x, y + 0.42, z]], 0.42, 0.36, 12, trunk); const c = new THREE.CircleGeometry(0.36, 14); c.rotateX(-Math.PI / 2); c.setAttribute('uv1', c.getAttribute('uv')); k.mesh(c, heartwood(), x, y + 0.425, z); k.box(x, y + 0.2, z, 0.3, 0.22, 0.3); }

  // ---- the boardwalk ----------------------------------------------------------------------------------------------------------------
  { const X = -8, za = -7.4, zb = 8.8, ya = H(X, za) + 0.06, yb = H(X, zb) + 0.06, w = 3.0, wood = plank.clone(); wood.side = THREE.DoubleSide; k.slab(wood, X - w / 2, X + w / 2, za, ya, zb, yb, 0.16); const yAt = (z: number) => ya + ((yb - ya) * (z - za)) / (zb - za); for (const s of [-1, 1]) { k.block(beam, X + s * (w / 2 - 0.1), (za + zb) / 2, 0.16, 0.26, zb - za, { y: Math.min(ya, yb) - 0.42, collide: false }); k.railing(beam, X + s * (w / 2 - 0.05), za + 0.6, yAt(za + 0.6), zb - 0.6, yAt(zb - 0.6), 0.9, true, true); for (const z of [-4.6, -1.4, 1.8, 5.2]) k.tube(beam, [X + s * (w / 2 - 0.1), H(X, z) - 0.2, z], [X + s * (w / 2 - 0.1), yAt(z), z], 0.09); } k.foot.push({ x: X, z: 0.7, w, d: zb - za, rail: true }); }

  // ---- dirt, rock, and the ranger ------------------------------------------------------------------------------------------------------
  { const y = H(1.5, -35) - 0.04; k.hump(forestFloor(0xf0d8b8), 1.5, -34.8, 0, 4.6, 2.2, 3.4, 1.25, { y, edges: false }); for (const s of [-1, 1]) g.log([[1.5 + s * 2.35, y + 1.1, -36], [1.5 + s * 2.35, y + 1.1, -33.6]], 0.14, 0.14, 8, trunk); }
  boulder(k, rock, 6.4, -37.6, 0.9, 1); boulder(k, rock, 7.6, -31.2, 0.7, 2);
  { const y = H(25, 26) - 0.05; k.prism(rock, [[-3.2, 0], [-0.4, 1.15], [0.5, 1.25], [0.9, 0]], 3.8, 25, 24.4, 0, { y }); k.prism(rock, [[-0.9, 0], [-0.5, 0.95], [0.4, 0.9], [3.4, 0]], 3.4, 25.2, 29.6, 0, { y }); k.rail([23.2, y + 1.28, 24.9], [26.8, y + 1.28, 24.9]); for (const [x, z, s] of [[22.4, 25.8, 1.0], [27.9, 23.2, 1.2], [28.2, 29.4, 0.9], [22.6, 30.8, 0.7]]) boulder(k, rock, x, z, s, x * 3); }
  for (const [x, z, s] of [[-30, -34, 1.7], [30, -36, 1.5], [-29.6, 8, 1.3], [30, 8, 1.4], [-20.4, creek(-20) + 2.6, 0.7], [-1.4, creek(-1) - 2.2, 0.6], [6.4, creek(6) + 2.4, 0.8], [26, creek(26) - 2.0, 0.7], [-27, 43, 1.6], [22, 44, 1.5], [15.8, -14.4, 0.8], [-24.6, -30, 1.0]]) boulder(k, rock, x, z, s, x * 7 + z);
  { const y = H(-24, -22) - 0.04; k.kicker(plank, -24, -23.4, 0, 3.4, 2.8, 0.95, { y }); k.kicker(plank, -24, -16.8, Math.PI, 3.4, 2.8, 0.8, { y: H(-24, -16.8) - 0.03 }); }
  cabin(k, -22.5, 20, H(-22.5, 20), plank, beam); tower(k, 19, -19, H(19, -19), beam, plank);
  for (const [x, z, a] of [[8.4, 33, 0.2], [12.2, 35.6, -0.35], [7.4, 37.2, 1.2]]) picnic(k, plank, beam, x, z, a, H(x, z));
  { const x = 11, z = 31, y = H(x, z); for (let i = 0; i < 8; i++) { const a = i * 0.785; const q = new THREE.IcosahedronGeometry(0.17, 0); q.setAttribute('uv1', q.getAttribute('uv')); k.mesh(q, rock, x + Math.cos(a) * 0.55, y + 0.08, z + Math.sin(a) * 0.55, { cast: true }); } g.log([[x - 0.35, y + 0.1, z - 0.1], [x + 0.35, y + 0.18, z + 0.12]], 0.06, 0.05, 6); g.log([[x + 0.1, y + 0.1, z - 0.35], [x - 0.08, y + 0.2, z + 0.32]], 0.06, 0.05, 6); }
  for (const [x, z, yaw, t] of [[-5.6, -40, 0.4 + Math.PI, 'CREEK TRAIL'], [-4.6, 11.6, 0.5 + Math.PI, 'RAIL YARD  1/4']] as [number, number, number, string][]) { const y = H(x, z); k.block(beam, x, z, 0.12, 1.7, 0.12, { y, collide: false }); k.board(1.5, 0.42, ...(PlaceKit.at(x, z, yaw, 0.08) as P2).flatMap((v, i) => (i ? [y + 1.42, v] : [v])) as [number, number, number], yaw, 110, (c, w, h) => { c.fillStyle = '#5a3d24'; c.fillRect(0, 0, w, h); c.fillStyle = '#f0dfa8'; c.font = 'bold 0.19px Arial'; c.textAlign = 'center'; c.fillText(t, w / 2, 0.28); }, { back: true }); }

  // ---- the way out: the railway's fence ----------------------------------------------------------------------------------------------------
  { const z = 51, mesh = chainLink(), post = k.steel; for (const s of [-1, 1]) for (let i = 0; i < 12; i++) { const x = s * (2.8 + i * 3), x2 = s * (2.8 + (i + 1) * 3), y = Math.min(H(x, z), H(x2, z)); const m = new THREE.Mesh(new THREE.PlaneGeometry(3, 2.6), mesh); (m.geometry.getAttribute('uv') as THREE.BufferAttribute).array.forEach((v, q, a) => { a[q] = v * (q % 2 ? 2.6 : 3) * 2.2; }); m.position.set((x + x2) / 2, y + 1.3, z); k.addLoose(m); k.tube(post, [x, y - 1, z], [x, y + 2.7, z], 0.04); k.tube(post, [x, y + 2.6, z], [x2, y + 2.6, z], 0.025); }
    for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.5), mesh); (m.geometry.getAttribute('uv') as THREE.BufferAttribute).array.forEach((v, q, a) => { a[q] = v * 5.6; }); const p = PlaceKit.at(s * 2.8, z, 0, 1.35, 0); m.position.set(p[0] + s * 0.3, H(2.8, z) + 1.3, p[1]); m.rotation.y = s * 1.35 + Math.PI / 2 - Math.PI / 2; k.addLoose(m); }
    k.board(1.5, 1.0, -4.4, H(-4, z) + 1.6, z - 0.05, Math.PI, 110, (c, w, h) => { c.fillStyle = '#f2ead6'; c.fillRect(0, 0, w, h); c.fillStyle = '#c4281c'; c.fillRect(0, 0, w, 0.34); c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = 'bold 0.26px Arial'; c.fillText('DANGER', w / 2, 0.26); c.fillStyle = '#222'; c.font = 'bold 0.16px Arial'; c.fillText('RAILWAY PROPERTY', w / 2, 0.56); c.fillText('NO CHAIRS', w / 2, 0.8); }); }
  // And behind him, his own back fence with the hole in it.
  for (let x = -20; x < 20; x += 2.4) if (Math.abs(x + 1.2) > 2.6) k.block(boards(0x9a7350, 0.16, { fence: true, wear: 0.6 }), x + 1.2, -HZ - 1.6, 2.36, 2.1, 0.08, { y: H(x + 1.2, -HZ - 1.6) - 0.1, collide: false });

  // ---- the wood ----------------------------------------------------------------------------------------------------------------------------------
  const clear = (x: number, z: number) => Math.min(...paths.map((p) => toPath(p, x, z))) > 3.0 && PADS.every((p) => Math.hypot(x - p.x, z - p.z) > p.r + 1.6) && LOGS.every((l) => toPath([[l[0], l[1]], [l[2], l[3]]], x, z) > 2.6) && toPath([[12.6, -9], [12.2, 12]], x, z) > 3 && Math.abs(z - creek(x)) > 5.4;
  let n = 0; for (let i = 0; i < 900 && n < 34; i++) { const x = (r() * 2 - 1) * (HX - 7), z = (r() * 2 - 1) * (HZ - 7); if (!clear(x, z) || !k.wanted(x, z, 0, 0.8, 0.8, H(x, z)) || TREES.some((t) => Math.hypot(t[0] - x, t[1] - z) < 5)) continue; TREES.push([x, z]); const y = H(x, z); if (r() < 0.7) g.fir(x, z, 11 + r() * 8, { y, bare: 0.26, tint: 0xf4ffe8 }); else g.tree(x, z, 9 + r() * 4, { y, clear: 0.42, tint: 0xfff2cc }); k.box(x, y + 2, z, 0.26, 2.4, 0.26); k.foot.push({ x, z, w: 0.7, d: 0.7, rail: false }); n++; }
  TREES.length = 0; for (let i = 0; i < 190; i++) { const a = r() * 6.283, m = 1 + r() * 0.62, c = Math.cos(a), s = Math.sin(a), q = 1 / Math.pow(Math.pow(Math.abs(c), 7) + Math.pow(Math.abs(s), 7), 1 / 7), x = c * q * HX * m + c * 0.6, z = s * q * HZ * (1 + (m - 1) * 0.7) + s; if (Math.abs(x) < 6.5 && z > 30) continue; const y = H(x, z) - 0.2; if (r() < 0.78) g.fir(x, z, 12 + r() * 11, { y, bare: 0.08 + r() * 0.12 }); else g.tree(x, z, 10 + r() * 6, { y, tint: 0xf6ecc4 }); }
  for (let i = 0; i < 330; i++) { const x = (r() * 2 - 1) * (HX + 1), z = (r() * 2 - 1) * (HZ + 1); if (Math.min(...paths.map((p) => toPath(p, x, z))) < 1.9 || Math.abs(z - creek(x)) < 2.2) continue; g.tuft(x, z, 0.5 + r() * 0.5, { y: H(x, z) - 0.03, kind: 'fern', tint: 0xc4d4a4 }); }
  for (let i = 0; i < 620; i++) { const x = (r() * 2 - 1) * (HX + 1), z = (r() * 2 - 1) * (HZ + 1), t = Math.min(...paths.map((p) => toPath(p, x, z))); if (t < 1.5) continue; g.tuft(x, z, 0.2 + r() * 0.4, { y: H(x, z) - 0.02, tint: r() < 0.5 ? 0xa8ac74 : 0x8f9c62 }); }
  // Beyond the gate, what he is running to: freight, standing.
  { const t = movingTrain(4, 5); t.rotation.y = Math.PI / 2; t.position.set(6, H(0, 70) - 0.1, 71); t.traverse((o) => { o.castShadow = false; }); k.addLoose(t); }
  void metreBox; void red; void cream; k.addLoose(g.build()); const out = k.done({ width: 2 * HX, depth: 2 * HZ, height: 22 }, 90); foot = k.foot; return out;
}
const TREES: P2[] = [];
function boulder(k: PlaceKit, m: THREE.Material, x: number, z: number, s: number, seed: number): void {
  const g = new THREE.IcosahedronGeometry(1, 4), p = g.getAttribute('position') as THREE.BufferAttribute, v = new THREE.Vector3(), u = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = Math.sin(v.x * 2.3 + seed) * Math.sin(v.y * 2.9 + seed * 1.7) * Math.sin(v.z * 2.1 + seed * 0.6), f = Math.max(0.72, Math.min(1.1, 1 + 0.34 * n + 0.07 * Math.sin(v.x * 9 + seed) * Math.sin(v.z * 8))); u[i * 2] = (v.x * 1.3 + v.y * 0.4) * s * 0.5; u[i * 2 + 1] = (v.z + v.y * 0.7) * s * 0.5; p.setXYZ(i, v.x * f * 1.25 * s, Math.max(-0.3, v.y * f * 0.86) * s, v.z * f * s); }
  g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); g.setAttribute('uv1', g.getAttribute('uv')); const w = smoothNormals(g); const y = H(x, z); k.mesh(w, m, x, y + 0.12 * s, z, { cast: true, ry: seed }); k.box(x, y + 0.42 * s, z, 0.86 * s, 0.44 * s, 0.74 * s, seed); k.box(x, y + 0.42 * s, z, 0.6 * s, 0.5 * s, 0.9 * s, seed); k.foot.push({ x, z, w: 2 * s, d: 1.8 * s, rail: false });
}
/** Normals shared by points that share a place. */
function smoothNormals(g: THREE.BufferGeometry): THREE.BufferGeometry { g.computeVertexNormals(); const p = g.getAttribute('position'), n = g.getAttribute('normal') as THREE.BufferAttribute, at = new Map<string, THREE.Vector3>(), key = (i: number) => `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`; for (let i = 0; i < p.count; i++) { const q = key(i), v = at.get(q) ?? new THREE.Vector3(); v.x += n.getX(i); v.y += n.getY(i); v.z += n.getZ(i); at.set(q, v); } for (let i = 0; i < p.count; i++) { const v = at.get(key(i))!, l = v.length() || 1; n.setXYZ(i, v.x / l, v.y / l, v.z / l); } return g; }
function picnic(k: PlaceKit, top: THREE.Material, leg: THREE.Material, x: number, z: number, yaw: number, y: number): void {
  const at = (a: number, s = 0) => PlaceKit.at(x, z, yaw, a, s) as P2; k.block(top, ...at(0), 0.8, 0.07, 2.3, { y: y + 0.7, yaw, collide: false }); for (const s of [-1, 1]) { k.block(top, ...at(0, s * 0.72), 0.3, 0.06, 2.3, { y: y + 0.42, yaw, collide: false }); for (const a of [-0.8, 0.8]) { const p = at(a, s * 0.72), q = at(a, s * 0.22); k.tube(leg, [p[0], y, p[1]], [q[0], y + 0.72, q[1]], 0.05); } } for (const a of [-0.8, 0.8]) { const p = at(a, -0.8), q = at(a, 0.8); k.tube(leg, [p[0], y + 0.38, p[1]], [q[0], y + 0.38, q[1]], 0.045); }
  k.box(x, y + 0.38, z, 0.4, 0.38, 1.15, yaw); k.box(x, y + 0.23, z, 0.87, 0.23, 1.15, yaw); const a = at(-1.12), b = at(1.12); k.rail([a[0], y + 0.8, a[1]], [b[0], y + 0.8, b[1]]); k.foot.push({ x, z, w: 1.6, d: 2.3, rail: true });
}
function cabin(k: PlaceKit, x: number, z: number, y: number, deck: THREE.Material, beam: THREE.Material): void {
  const w = boards(0x7a5a3a, 0.25, { wear: 0.3 }), roof = shingles(0x4c5a48), trim = plain(0x2f5a3c, 0.6), X = x - 1.8; k.block(w, X, z, 5.0, 2.9, 6.4, { y }); k.block(deck, x + 2.3, z, 3.2, 0.35, 6.4, { y, map: false }); k.rail([x + 3.88, y + 0.38, z - 3.1], [x + 3.88, y + 0.38, z + 3.1]); for (const s of [-1, 1]) { k.kicker(deck, x + 2.3, z + s * 4.0, s < 0 ? 0 : Math.PI, 2.8, 1.6, 0.35, { y, rail: false }); }
  k.prism(roof, [[-3.9, -0.2], [0, 1.9], [3.9, -0.2], [3.9, -0.42], [0, 1.66], [-3.9, -0.42]], 9.2, x + 0.1, z, 0, { y: y + 2.95, collide: false, map: false }); k.prism(w, [[-3.2, 0], [0, 1.7], [3.2, 0]], 0.12, X + 2.44, z, 0, { y: y + 2.9, collide: false, map: false }); k.box(x, y + 3.8, z, 4.4, 0.8, 1.6); for (const s of [-1, 1]) { k.block(beam, x + 3.7, z + s * 3.0, 0.18, 2.6, 0.18, { y: y + 0.35 }); }
  k.block(trim, X + 2.52, z, 0.08, 2.1, 1.0, { y: y + 0.35, collide: false }); for (const s of [-1, 1]) k.board(1.1, 0.95, X + 2.52, y + 1.85, z + s * 1.9, Math.PI / 2, 70, (c, a, b) => { const G = c.createLinearGradient(0, 0, 0, b); G.addColorStop(0, '#ffe2a0'); G.addColorStop(1, '#d08a3c'); c.fillStyle = G; c.fillRect(0, 0, a, b); c.fillStyle = '#2f5a3c'; for (const q of [0, a / 2 - 0.03, a - 0.06]) c.fillRect(q, 0, 0.06, b); for (const q of [0, b / 2 - 0.03, b - 0.06]) c.fillRect(0, q, a, 0.06); }, { glow: 0.9 });
  k.board(2.2, 0.5, x + 3.82, y + 2.72, z, Math.PI / 2, 90, (c, a, b) => { c.fillStyle = '#4a2f1a'; c.fillRect(0, 0, a, b); c.fillStyle = '#f0dfa8'; c.textAlign = 'center'; c.font = 'bold 0.28px Arial'; c.fillText('RANGER', a / 2, 0.35); }, { glow: 0.2 }); k.block(plain(0x5a5e62, 0.6, 0.4), X - 1, z + 1.4, 0.4, 2.0, 0.4, { y: y + 3.9, collide: false });
}
function tower(k: PlaceKit, x: number, z: number, y: number, beam: THREE.Material, deck: THREE.Material): void {
  const T = 12.5, b = 2.6, t = 1.7, at = (sx: number, sz: number, f: number): V3 => [x + sx * (b + (t - b) * f), y + T * f, z + sz * (b + (t - b) * f)]; for (const sx of [-1, 1]) for (const sz of [-1, 1]) { k.tube(beam, at(sx, sz, 0), at(sx, sz, 1), 0.15); k.box(x + sx * b, y + 1.6, z + sz * b, 0.17, 1.7, 0.17); } for (let i = 0; i < 4; i++) { const f0 = i / 4, f1 = (i + 1) / 4; for (const [p, q] of [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]] as [P2, P2][]) { if (i > 0) { k.tube(beam, at(p[0], p[1], f0), at(q[0], q[1], f1), 0.05, 5); k.tube(beam, at(q[0], q[1], f0), at(p[0], p[1], f1), 0.05, 5); } k.tube(beam, at(p[0], p[1], f1), at(q[0], q[1], f1), 0.08, 6); } }
  k.block(deck, x, z, 5.4, 0.2, 5.4, { y: y + T, collide: false }); k.block(boards(0x7a5a3a, 0.25, { wear: 0.3 }), x, z, 3.4, 1.0, 3.4, { y: y + T + 0.2, collide: false }); k.glow(0xffdf9a, 1.2, 3.3, 1.1, 3.3, x, y + T + 1.75, z); for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.block(beam, x + sx * 1.65, z + sz * 1.65, 0.16, 1.3, 0.16, { y: y + T + 1.1, collide: false }); for (const s of [-1, 1]) { k.tube(beam, [x - 2.7, y + T + 1.1, z + s * 2.7], [x + 2.7, y + T + 1.1, z + s * 2.7], 0.04); k.tube(beam, [x + s * 2.7, y + T + 1.1, z - 2.7], [x + s * 2.7, y + T + 1.1, z + 2.7], 0.04); } const g = new THREE.ConeGeometry(3.6, 1.6, 4); g.rotateY(Math.PI / 4); g.setAttribute('uv1', g.getAttribute('uv')); k.mesh(g, shingles(0x4c5a48), x, y + T + 3.2, z, { cast: true });
}
let link: THREE.MeshStandardMaterial | null = null;
/** Chain link: wire, and the holes in it. One UV unit = five diamonds. */
export function chainLink(): THREE.MeshStandardMaterial { if (link) return link; const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d')!; g.strokeStyle = '#aab0b6'; g.lineWidth = 5; const n = 5, q = S / n; for (let i = -n; i <= 2 * n; i++) { g.beginPath(); g.moveTo(i * q, 0); g.lineTo(i * q + S, S); g.stroke(); g.beginPath(); g.moveTo(i * q, 0); g.lineTo(i * q - S, S); g.stroke(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return (link = new THREE.MeshStandardMaterial({ name: 'chainLink', map: t, alphaTest: 0.3, side: THREE.DoubleSide, metalness: 0.4, roughness: 0.5, alphaToCoverage: true })); }

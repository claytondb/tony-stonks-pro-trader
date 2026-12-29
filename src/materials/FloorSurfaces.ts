/**
 * FLOOR AND WALL SURFACES for the parts of the building that were plain coloured planes: the polished
 * concourse and upper floor, the pool's glazed tile, the deck, the server room's raised floor and its
 * ductwork. Each is generated once as a matched set (colour, normal, and occlusion + roughness packed
 * together) from one height field, so a grout line is darker, lower, rougher and more shadowed in the
 * same place.
 */
import * as THREE from 'three';
import { bytesToTexture, fbm, heightToNormalBytes, ormToTexture, ridged, worleyCells } from './ProceduralTextures';
import { makeReflective } from '../rendering/PlanarReflections';
import { addWear } from './MaterialPatch';

export type RGB = [number, number, number];
const rgb = (h: number): RGB => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (x: number, y: number, s = 0) => { let h = (Math.imul(x + 17, 374761393) + Math.imul(y + 31, 668265263) + Math.imul(s + 7, 1274126177)) | 0; h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };

interface Texel { c: RGB; h: number; r: number; ao: number; m?: number }

export function bake(size: number, strength: number, at: (u: number, v: number, i: number) => Texel): { map: THREE.Texture; normalMap: THREE.Texture; orm: THREE.Texture } {
  const n = size * size, a = new Uint8ClampedArray(n * 4), h = new Float32Array(n), r = new Float32Array(n), ao = new Float32Array(n), me = new Float32Array(n);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, t = at((x + 0.5) / size, (y + 0.5) / size, i);
    a[i * 4] = t.c[0]; a[i * 4 + 1] = t.c[1]; a[i * 4 + 2] = t.c[2]; a[i * 4 + 3] = 255;
    h[i] = t.h; r[i] = t.r; ao[i] = t.ao; me[i] = t.m ?? 0;
  }
  return { map: bytesToTexture(a, size, true), normalMap: bytesToTexture(heightToNormalBytes(h, size, strength), size, false), orm: ormToTexture(size, r, ao, me) };
}

export function material(name: string, t: ReturnType<typeof bake>, o: THREE.MeshStandardMaterialParameters & { repeat?: [number, number]; relief?: number }): THREE.MeshStandardMaterial {
  const { repeat, relief = 1, ...p } = o;
  if (repeat) for (const x of [t.map, t.normalMap, t.orm]) x.repeat.set(...repeat);
  const m = new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughnessMap: t.orm, aoMap: t.orm, roughness: 1, metalness: 0, ...p });
  if (p.metalness) m.metalnessMap = t.orm;
  m.normalScale.setScalar(relief); m.name = name;
  return m;
}

/** Distance to the nearest cell edge (0 at the joint) and which cell, for a grid of n x n. */
function grid(u: number, v: number, n: number): { e: number; i: number; j: number; fu: number; fv: number } {
  const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), fu = x - i, fv = y - j;
  return { e: Math.min(fu, 1 - fu, fv, 1 - fv), i, j, fu, fv };
}

/** Polished terrazzo: marble chips ground flush in a tinted matrix, brass strips on a slab grid. One tile = one slab. */
export function terrazzo(o: { base: number; chips: number[]; brass?: number; repeat?: [number, number]; polish?: number; color?: number; seed?: number }): THREE.MeshStandardMaterial {
  const S = 1024, seed = o.seed ?? 5, base = rgb(o.base), chips = o.chips.map(rgb), polish = o.polish ?? 0.2;
  const big = worleyCells(S, 30, seed, 0.95), small = worleyCells(S, 78, seed + 1, 0.95), cloud = fbm(S, 3, 3, 4, 0.5, seed + 2), scratch = ridged(S, 5, 9, 4, 0.55, seed + 3);
  const brass = rgb(o.brass ?? 0xb98f45);
  return material('terrazzo', bake(S, 1.2, (u, v, i) => {
    const e = Math.min(u, 1 - u, v, 1 - v);
    if (e < 0.0042) return { c: brass, h: 0.5, r: 0.3, ao: 1, m: 1 };
    const inBig = big.idA[i] > 0.45 && big.dist[i] < 0.30 + 0.12 * big.idB[i], inSmall = !inBig && small.idA[i] > 0.4 && small.dist[i] < 0.34;
    const id = inBig ? big.idB[i] : small.idB[i], chip = chips[Math.floor(id * chips.length * 0.999)];
    const k = 1 + (cloud[i] - 0.5) * 0.14, shade = inBig || inSmall ? 0.94 + 0.12 * id : 1, c = inBig || inSmall ? chip : base;
    return { c: [c[0] * k * shade, c[1] * k * shade, c[2] * k * shade], h: 0.5 - (e < 0.006 ? 0.08 : 0), r: polish + (inBig || inSmall ? 0 : 0.05) + 0.16 * Math.pow(scratch[i], 6) + (cloud[i] - 0.5) * 0.10, ao: 1 };
  }), { repeat: o.repeat, relief: 0.5, color: o.color ?? 0xffffff, metalness: 1 });
}

/** Glazed square tile, slightly pillowed, set in recessed grout. `n` tiles across the texture. */
export function glazedTile(o: { tile: number; grout: number; n: number; joint?: number; vary?: number; gloss?: number; relief?: number; stripe?: number; repeat?: [number, number]; color?: number; crazed?: number; seed?: number }): THREE.MeshStandardMaterial {
  const S = 512, seed = o.seed ?? 9, tile = rgb(o.tile), grout = rgb(o.grout), stripe = o.stripe === undefined ? null : rgb(o.stripe);
  const joint = o.joint ?? 0.05, vary = o.vary ?? 0.10, gloss = o.gloss ?? 0.14, dirt = fbm(S, 6, 6, 4, 0.55, seed), glaze = fbm(S, o.n * 2, o.n * 2, 2, 0.5, seed + 1), craze = ridged(S, o.n * 3, o.n * 3, 3, 0.5, seed + 2);
  return material('glazedTile', bake(S, 2.4, (u, v, i) => {
    const g = grid(u, v, o.n), t = ss(joint * 0.6, joint * 1.5, g.e), id = hash(g.i, g.j, seed), tone = 1 + (id - 0.5) * 2 * vary + (glaze[i] - 0.5) * 0.06;
    const body = stripe && Math.abs(u - 0.5) < 0.5 / o.n ? stripe : tile;
    // The pillow: flat in the middle, turning over in the last fifth of the tile.
    const dome = ss(0, 0.24, g.e - joint);
    const cr = (o.crazed ?? 0) * ss(0.93, 0.985, craze[i]) * t;
    const c = [0, 1, 2].map((k) => lerp(grout[k] * (0.72 + 0.5 * dirt[i]), body[k] * tone * (1 - cr * 0.4), t)) as RGB;
    return { c, h: t * (0.55 + 0.20 * dome) + (glaze[i] - 0.5) * 0.035 + (hash(g.i, g.j, seed + 1) - 0.5) * 0.05 * t, r: lerp(0.92, gloss + id * 0.07 + (dirt[i] - 0.5) * 0.14, t), ao: lerp(0.45, 1, ss(0, joint * 2.4, g.e)) };
  }), { repeat: o.repeat, relief: o.relief ?? 1, color: o.color ?? 0xffffff });
}

/** Raised access floor: 600 mm steel-edged panels, one in five perforated. Four panels across the texture. */
export function raisedFloor(repeat: [number, number]): THREE.MeshStandardMaterial {
  const S = 512, N = 4, fleck = fbm(S, 90, 90, 2, 0.5, 21), scuff = ridged(S, 4, 7, 4, 0.55, 22), broad = fbm(S, 3, 3, 3, 0.5, 23);
  return material('raisedFloor', bake(S, 2.0, (u, v, i) => {
    const g = grid(u, v, N), panel = ss(0.010, 0.020, g.e), rim = 1 - ss(0.030, 0.042, g.e), id = hash(g.i, g.j, 2), vent = hash(g.i, g.j, 5) < 0.2;
    let c = lerp(74, 92, id) * (0.93 + 0.14 * fleck[i]), h = 0.7, r = 0.34 + 0.14 * broad[i] + 0.22 * Math.pow(scuff[i], 7), ao = 1, m = 0;
    if (vent && g.e > 0.10) {
      const a = ((g.fu * 14) % 1) - 0.5, b = ((g.fv * 14) % 1) - 0.5, hole = 1 - ss(0.25, 0.34, Math.hypot(a, b));
      c = lerp(c * 1.12, 10, hole); h -= 0.55 * hole; ao = lerp(1, 0.25, hole); r = lerp(r, 0.95, hole);
    }
    if (rim) { c = lerp(c, 128, rim * 0.8); r = lerp(r, 0.30, rim); m = rim * 0.8; }
    c *= lerp(0.16, 1, panel); h = lerp(0, h + rim * 0.04, panel);
    return { c: [c * 0.95, c, c * 1.07], h, r: lerp(0.95, r, panel), ao: ao * lerp(0.3, 1, ss(0, 0.05, g.e)), m };
  }), { repeat, relief: 0.9, metalness: 1 });
}

/** Spiral-wound galvanised duct: zinc spangle, a rolled seam and a row of rivets every metre or so. */
export function galvanised(): THREE.MeshStandardMaterial {
  const S = 512, sp = worleyCells(S, 22, 31, 1), brushed = fbm(S, 4, 120, 3, 0.5, 32), dents = fbm(S, 4, 4, 3, 0.5, 33);
  return material('galvanised', bake(S, 2.2, (u, v, i) => {
    const seam = Math.exp(-Math.pow((u - 0.03) / 0.012, 2)), rx = (u - 0.075) * 40, ry = (((v * 12) % 1) - 0.5) * 3.3, rivet = 1 - ss(0.35, 0.6, Math.hypot(rx, ry));
    const g = 150 + 34 * (sp.idA[i] - 0.5) + 20 * (brushed[i] - 0.5) + 28 * seam + 26 * rivet;
    return { c: [g * 0.97, g, g * 1.05], h: 0.4 + 0.08 * dents[i] + 0.35 * seam + 0.3 * rivet, r: 0.30 + 0.18 * sp.idB[i] + 0.10 * brushed[i], ao: 1 - 0.35 * Math.exp(-Math.pow((u - 0.055) / 0.01, 2)), m: 1 };
  }), { relief: 0.8, metalness: 0.85, color: 0xc4ccd6 });
}

/** Rolled-paint plaster in panels, for the wings' walls (which had no surface at all). */
export function paintedPanel(o: { color: number; repeat: [number, number]; joint?: number; rough?: number; grime?: number; grimeY?: number }): THREE.MeshStandardMaterial {
  const S = 512, peel = fbm(S, 64, 64, 3, 0.55, 41), broad = fbm(S, 4, 4, 4, 0.5, 42), joint = o.joint ?? 0.004;
  const m = material('paintedPanel', bake(S, 1.4, (u, v, i) => {
    const e = Math.min(u, 1 - u, v, 1 - v), t = joint ? ss(joint * 0.5, joint * 1.4, e) : 1, c = 244 + (broad[i] - 0.5) * 16;
    return { c: [c * lerp(0.5, 1, t), c * lerp(0.5, 1, t), c * lerp(0.5, 1, t)], h: 0.5 * t + 0.10 * peel[i], r: (o.rough ?? 0.8) + (peel[i] - 0.5) * 0.14 + (broad[i] - 0.5) * 0.12, ao: lerp(0.5, 1, ss(0, joint * 4 + 1e-4, e)) };
  }), { repeat: o.repeat, relief: 0.75, color: o.color });
  addWear(m, { albedo: 0.10, rough: 0.12, scale: 0.09, grime: o.grime ?? 0.28, grimeY: o.grimeY ?? 0 });
  return m;
}

let stone: THREE.MeshStandardMaterial | null = null;
/** The dark polished stone that runs from the server room, across the atrium, to the pool. One UV unit = 4 m. */
export function concourseStone(): THREE.MeshStandardMaterial {
  if (stone) return stone;
  stone = terrazzo({ base: 0x51483f, chips: [0x403932, 0x6a5a49, 0x766957, 0x474a50, 0x5c4b3d, 0x7f7362], repeat: [2, 2], polish: 0.26, color: 0xd8d2ca, seed: 11 });
  addWear(stone, { albedo: 0.08, rough: 0.07, scale: 0.05 });
  makeReflective(stone, { strength: 0.62, ripple: 0.03, blur: 4.0 });
  return stone;
}

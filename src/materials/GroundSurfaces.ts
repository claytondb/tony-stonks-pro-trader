/** Ground and bark for the places outside the building: each one height field, so colour, relief, gloss and shade agree. One UV unit = 2 m unless it says otherwise. */
import * as THREE from 'three';
import { fbm, ridged, worleyCells } from './ProceduralTextures';
import { bake, material, type RGB } from './FloorSurfaces';
import { addWear } from './MaterialPatch';
import { makeReflective } from '../rendering/PlanarReflections';
const lerp = (a: number, b: number, t: number) => a + (b - a) * t, mix = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)], rgb = (h: number): RGB => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const made = new Map<string, THREE.MeshStandardMaterial>();
const once = (k: string, f: () => THREE.MeshStandardMaterial) => { let m = made.get(k); if (!m) { m = f(); made.set(k, m); } return m; };

/** Polished slabs, one a UV unit, veins running through. `mirror` makes it one of the floors that reflect the room. */
export function marble(o: { base: number; vein: number; gold?: number; polish?: number; joint?: number; repeat?: [number, number]; seed?: number; mirror?: number }): THREE.MeshStandardMaterial {
  return once(`marble${JSON.stringify(o)}`, () => {
    const S = 1024, sd = o.seed ?? 3, big = ridged(S, 2, 3, 5, 0.5, sd), fine = ridged(S, 5, 7, 5, 0.55, sd + 1), cloud = fbm(S, 3, 2, 5, 0.55, sd + 2), warp = fbm(S, 4, 4, 3, 0.5, sd + 3), base = rgb(o.base), vein = rgb(o.vein), gold = rgb(o.gold ?? o.vein), j = o.joint ?? 0.0022;
    const m = material('marble', bake(S, 0.6, (u, v, i) => {
      const e = Math.min(u, 1 - u, v, 1 - v), v1 = Math.pow(big[i], 15) * (0.4 + warp[i]), v2 = Math.pow(fine[i], 16) * 0.6; let c = mix(base, vein, Math.min(1, v1 * 1.1 + v2 * 0.7)); c = mix(c, gold, Math.min(0.5, v2 * warp[i] * 1.3)); const k = 0.93 + 0.13 * cloud[i];
      if (e < j) return { c: mix(vein, [60, 58, 55], 0.5), h: 0.3, r: 0.7, ao: 0.8 }; return { c: [c[0] * k, c[1] * k, c[2] * k], h: 0.5, r: (o.polish ?? 0.16) + 0.08 * cloud[i], ao: 1 };
    }), { repeat: o.repeat, relief: 0.4 }); addWear(m, { albedo: 0.05, rough: 0.06, scale: 0.05 }); if (o.mirror) makeReflective(m, { strength: o.mirror, ripple: 0.02, blur: 3 }); return m;
  });
}
/** A mown lawn; `wild` lets it go. */
export const lawn = (wild = 0, tint = 0xffffff) => once(`lawn${wild}${tint}`, () => {
  const S = 1024, blade = ridged(S, 90, 34, 3, 0.6, 71), b2 = ridged(S, 38, 96, 3, 0.6, 72), patch = fbm(S, 4, 4, 5, 0.55, 73), dry = fbm(S, 9, 9, 4, 0.5, 74), A = rgb(0x47692a), B = rgb(0x6d8a3a), C = rgb(0x9a8c52), D = rgb(0x4a3b28);
  const m = material('lawn', bake(S, 3.2, (_u, _v, i) => { const t = Math.max(blade[i], b2[i]), h = Math.pow(t, 2.2), bare = ss(0.62, 0.8, dry[i]) * wild; let c = mix(A, B, h * 0.8 + 0.3 * patch[i]); c = mix(c, C, ss(0.55, 0.85, dry[i]) * (0.25 + 0.35 * wild)); c = mix(c, D, bare); const k = 0.55 + 0.7 * h; return { c: [c[0] * k, c[1] * k, c[2] * k], h: h * (1 - bare * 0.7), r: 0.93, ao: 0.45 + 0.55 * h }; }), { relief: 1.1, color: tint }); addWear(m, { albedo: 0.22, rough: 0.02, scale: 0.06 }); return m;
});
/** Trodden earth, needles, stones and last year's leaves. */
export const forestFloor = (tint = 0xffffff) => once(`forest${tint}`, () => {
  const S = 1024, clod = fbm(S, 6, 6, 6, 0.6, 81), leaf = worleyCells(S, 34, 82, 1), stone = worleyCells(S, 13, 83, 1), needle = ridged(S, 60, 22, 3, 0.6, 84), n2 = ridged(S, 24, 64, 3, 0.6, 85), damp = fbm(S, 3, 3, 4, 0.5, 86), E = rgb(0x5b4530), F = rgb(0x7d6242), L: RGB[] = [rgb(0x8a5a2a), rgb(0x6d4a26), rgb(0x9a7a3c), rgb(0x57512c)], St = rgb(0x8b8578);
  const m = material('forestFloor', bake(S, 3.4, (_u, _v, i) => { let c = mix(E, F, clod[i]), h = 0.35 * clod[i], r = 0.95; const nd = Math.pow(Math.max(needle[i], n2[i]), 5); c = mix(c, rgb(0xa07a4a), nd * 0.55); h += nd * 0.12; if (leaf.idA[i] > 0.62 && leaf.dist[i] < 0.40) { c = mix(c, L[Math.floor(leaf.idB[i] * 3.99)], 0.85); h += 0.16 * (1 - leaf.dist[i]); } if (stone.idA[i] > 0.80 && stone.dist[i] < 0.26 + 0.1 * stone.idB[i]) { const s = 1 - stone.dist[i] / 0.36; c = mix(St, [120, 116, 104], stone.idB[i]); h = 0.45 + 0.45 * Math.sqrt(Math.max(0, s)); r = 0.8; } const k = 0.72 + 0.42 * damp[i]; return { c: [c[0] * k, c[1] * k, c[2] * k], h, r, ao: 0.55 + 0.45 * Math.min(1, h * 1.8) }; }), { relief: 1.2, color: tint }); addWear(m, { albedo: 0.2, rough: 0.05, scale: 0.05 }); return m;
});
/** Railway ballast: broken stone, stained brown. */
export const ballast = (tint = 0xffffff) => once(`ballast${tint}`, () => {
  const S = 1024, a = worleyCells(S, 30, 91, 1), b = worleyCells(S, 54, 92, 1), rust = fbm(S, 5, 5, 4, 0.5, 93), oil = fbm(S, 3, 3, 4, 0.5, 94);
  const m = material('ballast', bake(S, 5.0, (_u, _v, i) => { const top = a.idA[i] > 0.25, w = top ? a : b, d = w.dist[i], g = lerp(92, 176, w.idB[i]), h = Math.pow(Math.max(0, 1 - d * 1.5), 0.6) * (top ? 1 : 0.6), st = ss(0.35, 0.8, rust[i]) * 0.5; let c: RGB = [g, g * 0.985, g * 0.96]; c = mix(c, [g * 0.86, g * 0.66, g * 0.5], st); const k = (0.62 + 0.5 * h) * lerp(1, 0.68, ss(0.6, 0.85, oil[i])); return { c: [c[0] * k, c[1] * k, c[2] * k], h, r: 0.94, ao: 0.55 + 0.45 * h }; }), { relief: 1.0, color: tint }); addWear(m, { albedo: 0.18, rough: 0.03, scale: 0.05 }); return m;
});
/** Bark, running up v. */
export const bark = (color = 0x6a5442, light = 0x9a8266) => once(`bark${color}${light}`, () => {
  const S = 512, r1 = ridged(S, 11, 3, 5, 0.55, 101), r2 = ridged(S, 26, 9, 3, 0.5, 102), moss = fbm(S, 3, 5, 4, 0.5, 103), A = rgb(color), B = rgb(light);
  return material('bark', bake(S, 4.5, (_u, _v, i) => { const h = 1 - Math.pow(r1[i], 1.6) * 0.75 - 0.2 * r2[i], c0 = mix(A, B, h * 0.9), c = mix(c0, [86, 98, 52], ss(0.62, 0.8, moss[i]) * 0.5), k = 0.45 + 0.7 * h; return { c: [c[0] * k, c[1] * k, c[2] * k], h, r: 0.92, ao: 0.4 + 0.6 * h }; }), { relief: 1.2 });
});
/** Flat roof: mineral felt in one-metre rolls, seams bitumened down, puddled dirt. Less dirt where there is a lot of roof, or the repeat shows. */
export const roofFelt = (color = 0x8d8a86, dirty = 1) => once(`felt${color}${dirty}`, () => {
  const S = 1024, grit = fbm(S, 150, 150, 2, 0.6, 111), dirt = fbm(S, 4, 4, 5, 0.55, 112), tar = fbm(S, 3, 40, 3, 0.5, 113), cr = ridged(S, 6, 6, 5, 0.5, 114), A = rgb(color);
  const m = material('roofFelt', bake(S, 1.8, (u, _v, i) => { const s = Math.abs(((u * 2) % 1) - 0.5) * 2, w = 0.93 + 0.03 * tar[i], seam = ss(w - 0.01, w + 0.012, s), k = (0.72 + 0.34 * grit[i]) * lerp(1.06, 1.06 - 0.3 * dirty, ss(0.45, 0.8, dirt[i])) * (1 - 0.10 * Math.pow(cr[i], 16)); let c: RGB = [A[0] * k, A[1] * k, A[2] * k]; c = mix(c, [58, 57, 56], seam * 0.55); return { c, h: 0.4 + 0.25 * grit[i] + 0.3 * seam, r: lerp(0.92, 0.55, seam), ao: 1 - 0.25 * seam }; }), { relief: 0.9 }); addWear(m, { albedo: 0.2, rough: 0.16, scale: 0.05 }); return m;
});
/** Painted corrugated steel (containers, wagons, sheds): ribs across u, ten to the UV unit. */
export const corrugated = (color: number, rust = 0.5, ribs = 8) => once(`corr${color}${rust}${ribs}`, () => {
  const S = 512, blot = fbm(S, 5, 5, 5, 0.55, 121), run = fbm(S, 26, 3, 4, 0.55, 122), scr = ridged(S, 7, 4, 4, 0.5, 123), A = rgb(color);
  return material('corrugated', bake(S, 5.0, (u, _v, i) => { const p = (u * ribs) % 1, h = ss(0.08, 0.24, p) * (1 - ss(0.52, 0.68, p)), t = ss(0.66, 0.84, blot[i] * 0.6 + run[i] * 0.45) * rust, k = 0.80 + 0.22 * h + 0.10 * (blot[i] - 0.5) + 0.25 * Math.pow(scr[i], 14); let c: RGB = [A[0] * k, A[1] * k, A[2] * k]; c = mix(c, [116, 66, 38], t); return { c, h, r: lerp(0.5, 0.92, t) + 0.1 * (run[i] - 0.5), ao: 0.7 + 0.3 * h, m: 0 }; }), { relief: 1.0 });
});
/** Matched veneer: straight grain up v, a leaf half a UV unit wide, every other one turned over. */
export const veneer = (color: number, rough = 0.42) => once(`veneer${color}${rough}`, () => {
  const S = 1024, big = fbm(S, 7, 2, 4, 0.5, 131), fine = fbm(S, 150, 5, 3, 0.55, 132), fig = ridged(S, 9, 2, 3, 0.5, 133), A = rgb(color);
  return material('veneer', bake(S, 0.7, (u, v, i) => { const leaf = Math.floor(u * 2), mu = leaf % 2 ? 1 - ((u * 2) % 1) : (u * 2) % 1, j = Math.floor(v * S) * S + Math.floor((mu * 0.5) * S), e = Math.min((u * 2) % 1, 1 - ((u * 2) % 1)); const k = 0.72 + 0.34 * big[j] + 0.26 * (fine[i] - 0.5) - 0.22 * Math.pow(fig[j], 6), d = e < 0.006 ? 0.45 : 1; return { c: [A[0] * k * d, A[1] * k * d, A[2] * k * d], h: 0.5 + 0.1 * fine[i] - (e < 0.006 ? 0.3 : 0), r: rough + 0.12 * (fine[i] - 0.5), ao: d < 1 ? 0.6 : 1 }; }), { relief: 0.35 });
});
/** Painted boards. `lap` is their height in metres; along v. Gaps for a fence, laps for a house. */
export const boards = (color: number, lap = 0.2, o: { fence?: boolean; wear?: number } = {}) => once(`boards${color}${lap}${JSON.stringify(o)}`, () => {
  const S = 512, n = Math.max(1, Math.round(2 / lap)), grain = fbm(S, o.fence ? 60 : 4, o.fence ? 3 : 60, 3, 0.55, 141), tone = fbm(S, 3, 3, 4, 0.5, 142), chip = ridged(S, 9, 9, 4, 0.55, 143), A = rgb(color), W = rgb(0x8a7a66), wear = o.wear ?? 0.4;
  return material('boards', bake(S, 2.6, (u, v, i) => { const t = o.fence ? u : v, f = (t * n) % 1, id = Math.floor(t * n), h = o.fence ? (f < 0.05 || f > 0.95 ? 0 : 0.8) : 0.35 + 0.6 * f, w = ss(0.78, 0.92, chip[i]) * wear, k = (0.88 + 0.16 * tone[i] + 0.10 * (grain[i] - 0.5) + 0.05 * Math.sin(id * 12.9)) * (f < 0.06 ? 0.42 : 1); const c = mix(A, W, w); return { c: [c[0] * k, c[1] * k, c[2] * k], h: h + 0.06 * grain[i], r: 0.72 + 0.15 * w, ao: f < 0.08 ? 0.5 : 1 }; }), { relief: 0.9 });
});
/** Roof shingles in courses, running across u. */
export const shingles = (color: number) => once(`shingle${color}`, () => {
  const S = 512, N = 9, M = 7, grit = fbm(S, 100, 100, 2, 0.6, 151), moss = fbm(S, 4, 4, 4, 0.5, 152), A = rgb(color);
  return material('shingles', bake(S, 3.2, (u, v, i) => { const y = v * N, r = Math.floor(y), fy = y - r, x = u * M + (r % 2) * 0.5, c0 = Math.floor(x), fx = x - c0, id = Math.abs(Math.sin((r * 37.1 + (c0 % M) * 91.7) * 12.9898) * 43758.5) % 1, edge = Math.min(fx, 1 - fx) < 0.03 || fy < 0.05, k = (0.7 + 0.32 * id + 0.25 * (grit[i] - 0.5)) * (edge ? 0.4 : 1) * (0.86 + 0.14 * (1 - fy)); let c: RGB = [A[0] * k, A[1] * k, A[2] * k]; c = mix(c, [92, 104, 62], ss(0.68, 0.85, moss[i]) * 0.35); return { c, h: edge ? 0.1 : 0.4 + 0.5 * (1 - fy) + 0.08 * grit[i], r: 0.92, ao: edge ? 0.5 : 1 }; }), { relief: 1.0 });
});
/** Garden slabs laid in courses, with moss in the joints. */
export const pavers = (color: number, n = 3) => once(`pave${color}${n}`, () => {
  const S = 512, spot = fbm(S, 40, 40, 3, 0.55, 161), st = fbm(S, 4, 4, 4, 0.5, 162), A = rgb(color);
  return material('pavers', bake(S, 2.4, (u, v, i) => { const y = v * n, r = Math.floor(y), x = u * n + (r % 2) * 0.5, c0 = Math.floor(x) % n, e = Math.min(x % 1, 1 - (x % 1), y % 1, 1 - (y % 1)), id = Math.abs(Math.sin((r * 17.3 + c0 * 71.9 + 3) * 12.9898) * 43758.5) % 1, j = ss(0.015, 0.04, e), k = 0.82 + 0.2 * id + 0.2 * (spot[i] - 0.5) + 0.12 * (st[i] - 0.5); const c = mix([74, 78, 52], [A[0] * k, A[1] * k, A[2] * k], j); return { c, h: 0.6 * j + 0.1 * spot[i], r: 0.85, ao: 0.5 + 0.5 * j }; }), { relief: 0.9 });
});
/** Weathered granite with moss where the rain sits. */
export const granite = (color = 0x8d8a82, moss = 0.6) => once(`granite${color}${moss}`, () => {
  const S = 1024, big = fbm(S, 4, 4, 6, 0.58, 171), cr = ridged(S, 5, 5, 5, 0.55, 172), fleck = fbm(S, 120, 120, 2, 0.6, 173), ms = fbm(S, 6, 6, 5, 0.55, 174), A = rgb(color);
  return material('granite', bake(S, 4.2, (_u, _v, i) => { const c0 = Math.pow(cr[i], 7), h = 0.65 * big[i] + 0.35 * (1 - c0), k = 0.62 + 0.42 * big[i] + 0.22 * (fleck[i] - 0.5) - 0.3 * c0, m = ss(0.55, 0.72, ms[i]) * moss; let c: RGB = [A[0] * k, A[1] * k, A[2] * k * 0.98]; c = mix(c, [88 * (0.7 + 0.5 * fleck[i]), 104 * (0.7 + 0.5 * fleck[i]), 48], m); return { c, h: h + 0.08 * m, r: 0.88, ao: 0.55 + 0.45 * h }; }), { relief: 1.3 });
});
/** The sawn end of a log. */
export const heartwood = () => once('heartwood', () => { const S = 256, w = fbm(S, 5, 5, 4, 0.5, 181); return material('heartwood', bake(S, 1.6, (u, v, i) => { const d = Math.hypot(u - 0.5, v - 0.5) * 2, q = Math.sin((d + 0.05 * w[i]) * 60), k = 0.78 + 0.12 * q + 0.1 * w[i], b = ss(0.86, 0.92, d); return { c: mix([206 * k, 164 * k, 112 * k], [84, 66, 50], b), h: 0.5 + 0.2 * q, r: 0.85, ao: 1 }; }), { relief: 0.6 }); });
/** Outdoor planks, silvered: ten to the UV unit, running along v. */
export const decking = (color = 0xa08a6c) => boards(color, 0.2, { fence: true, wear: 0.75 });
/** Sawn granite: an even fleck, each block a shade of its own, tight joints. `slabs` across and along one UV unit, in running bond; none for a solid piece. */
export const cutStone = (color: number, o: { slabs?: [number, number]; polish?: number; vary?: number; fleck?: number } = {}) => once(`cut${color}${JSON.stringify(o)}`, () => {
  const S = 1024, f1 = fbm(S, 150, 150, 2, 0.6, 191), f2 = fbm(S, 210, 210, 1, 0.5, 192), cloud = fbm(S, 3, 3, 4, 0.5, 193), A = rgb(color), [nx, ny] = o.slabs ?? [0, 0], vary = o.vary ?? 0.1, fl = o.fleck ?? 1, rough = o.polish ?? 0.62;
  return material('cutStone', bake(S, 1.1, (u, v, i) => {
    let j = 1, id = 0.5; if (nx) { const y = v * ny, r = Math.floor(y), x = u * nx + (r % 2) * 0.5, c0 = Math.floor(x) % nx, e = Math.min(Math.min(x % 1, 1 - (x % 1)) / nx, Math.min(y % 1, 1 - (y % 1)) / ny); j = ss(0.0018, 0.0042, e); id = Math.abs(Math.sin((r * 17.3 + c0 * 71.9 + 3) * 12.9898) * 43758.5) % 1; }
    const spot = (f1[i] - 0.5) * 0.36 * fl - Math.max(0, f2[i] - 0.66) * 1.1 * fl, k = (1 + (id - 0.5) * 2 * vary) * (0.95 + 0.1 * cloud[i]) + spot, c = 0.42 + 0.58 * j; return { c: [A[0] * k * c, A[1] * k * c, A[2] * k * c], h: 0.4 * j + 0.12 * f1[i], r: Math.min(1, rough + 0.12 * (cloud[i] - 0.5) + 0.1 * (1 - j) + 0.06 * (id - 0.5)), ao: 0.7 + 0.3 * j };
  }), { relief: 0.6 });
});

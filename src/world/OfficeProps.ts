/**
 * OfficeProps — the set-dressing library for the office levels.
 *
 * Everything here is authored to the same rules, derived from refs/scene-office2.png and
 * refs/scene-office3.png:
 *
 *  1. CHUNKY LOW-POLY, BUT NEVER A RAW BOX. Every silhouette-forming volume goes through
 *     `chamferBox()`, which produces a 44-triangle box with all 12 edges and 8 corners
 *     chamfered. That chamfer is what catches the key light and draws the bright edge line
 *     you see on every surface in the refs. Unbevelled `BoxGeometry` is used ONLY for parts
 *     that are too small or too occluded for the chamfer to read (drawer fronts, handles,
 *     desk legs, seams) — there it would just be wasted triangles.
 *
 *  2. FACETED SHADING FROM GEOMETRY, NOT FROM THE MATERIAL. All geometry is de-indexed with
 *     per-face normals (`finalize()`), so props render faceted even though MaterialLibrary
 *     hands out shared smooth materials. This means we never need a per-prop `flatShading`
 *     material variant, which would fragment the material cache and cost draw calls.
 *
 *  3. NO INLINE MATERIALS. Every surface comes from `MaterialLibrary.get()`. Where a prop
 *     needs a colour the library does not name (beige filing cabinet, navy lamp shade), it
 *     is expressed as a TINT over a light-albedo library surface — tinting DOWN from a light
 *     map is safe, tinting UP from a dark map (e.g. `darkPlastic`, base 0x25282c) is not and
 *     is never done here.
 *
 *  4. ONE MESH PER MATERIAL. Composite props are merged by material before being returned
 *     (`mergeGroup`), so a 60-mesh cubicle pod ships as ~12 meshes. See the note on
 *     `mergePropsByMaterial()` below — the integration agent MUST use it, or 30 pods will
 *     cost ~360 draw calls on their own.
 *
 * ---------------------------------------------------------------------------------------
 * ADDITIONS TO THE AGREED CONTRACT (all backward compatible — nothing was removed):
 *   - `PropOptions.merge?: boolean` (default true) — opt out of the internal per-material merge.
 *   - `chamferBox()` and `mergePropsByMaterial()` and `disposePropCache()` are exported.
 *     `mergePropsByMaterial()` is NOT optional for the office level: read its docstring.
 *   - Extra `userData` keys: `colliders`, `grindEdges`, `lightHints`, `mount`, `triangles`,
 *     `colliderOffset`, and (on desks) `deskSurface`.
 *   - ORIGIN EXCEPTION: `makeCeilingTileGrid`, `makeFluorescentPanel` and `makePendantLamp`
 *     have their origin at the CEILING plane and hang downward (negative Y); `makeWallClock`,
 *     `makeCorkBoard` and `makeExitSign` are centred on their mounting face and face +Z.
 *     Everything else follows the contract: centred on x/z, base at y = 0.
 *     `userData.mount` is 'floor' | 'wall' | 'ceiling' so this is queryable at runtime.
 * ---------------------------------------------------------------------------------------
 *
 * Conventions every builder honours:
 *   - centred on x/z, base at y = 0 (except the wall/ceiling props above), +Z is the front
 *   - `castShadow` on anything off the floor, `receiveShadow` on horizontal surfaces
 *   - `userData.collider = { type, size }`  (the contract)
 *   - `userData.colliders: PropCollider[]`  (additive: precise per-part boxes in local space)
 *   - `userData.grindEdges: GrindEdge[]`    (additive: where a chair can grind this prop)
 *   - `userData.lightHints: LightHint[]`    (additive: where a light belongs, if the caller wants one)
 *   - `userData.triangles: number`          (additive: measured triangle count)
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MaterialLibrary, type MaterialId, type MaterialOptions } from '../materials/MaterialLibrary';

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export interface PropOptions {
  /** Uniform scale applied to the returned root (colliders/grind edges are scaled to match). */
  scale?: number;
  /** Deterministic variation seed. Same seed ⇒ byte-identical prop. */
  seed?: number;
  /** 0 = hero detail (default), 1 = mid, 2 = far LOD. Also selects styling variants. */
  variant?: number;
  /**
   * ADDITIVE (not in the original contract): set false to keep the raw per-part mesh
   * hierarchy instead of merging by material. Only needed if you want to animate a sub-part.
   */
  merge?: boolean;
  /**
   * ADDITIVE: force this prop onto a saturated accent body colour instead of office beige.
   * Used at roughly 1-in-6 density along the skate line so every frame carries one high-chroma
   * note, which is what the refs have and the neutral-only build did not.
   */
  accent?: boolean;
}

/** A single physics box in prop-local space (base at y=0, centred on x/z). */
export interface PropCollider {
  /**
   * 'box' — a cuboid of `size` centred at `offset`.
   * 'transition' — a quarter-pipe curve (see transitionShell): `size` is [width, height,
   * depth], flat at local -Z, vertical at +Z, `offset` is the prop-local origin.
   */
  type: 'box' | 'transition' | 'wedge';
  size: [number, number, number];
  offset: [number, number, number];
  /** Yaw in radians, applied about the collider centre. Absent ⇒ 0. */
  rotationY?: number;
}

/** A grindable edge in prop-local space. Feed straight into `grindSystem.addRail()`. */
export interface GrindEdge {
  start: [number, number, number];
  end: [number, number, number];
}

/** Where a prop wants a light, if the caller has budget for one. Props never create lights. */
export interface LightHint {
  kind: 'point';
  offset: [number, number, number];
  color: number;
  intensity: number;
  distance: number;
}

// ---------------------------------------------------------------------------
// Deterministic RNG
// ---------------------------------------------------------------------------

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Rng {
  (): number;
  range(min: number, max: number): number;
  int(min: number, max: number): number;
  pick<T>(arr: readonly T[]): T;
  chance(p: number): boolean;
}

function rngFrom(seed: number | undefined, salt: number): Rng {
  const base = mulberry32(((seed ?? 1) * 2654435761 + salt) >>> 0);
  const r = (() => base()) as Rng;
  r.range = (min, max) => min + base() * (max - min);
  r.int = (min, max) => Math.floor(min + base() * (max - min + 1));
  r.pick = <T,>(arr: readonly T[]) => arr[Math.floor(base() * arr.length) % arr.length];
  r.chance = (p) => base() < p;
  return r;
}

// ---------------------------------------------------------------------------
// Geometry core
// ---------------------------------------------------------------------------

const geoCache = new Map<string, THREE.BufferGeometry>();

function cached(key: string, build: () => THREE.BufferGeometry): THREE.BufferGeometry {
  const hit = geoCache.get(key);
  if (hit) return hit;
  const g = build();
  geoCache.set(key, g);
  return g;
}

/**
 * De-index, give every triangle a hard face normal, guarantee a `uv` and a `uv1`.
 *
 * `uv1` matters: three r152+ samples `aoMap` from the second UV set, and several
 * MaterialLibrary surfaces ship a packed ORM with an aoMap bound. Geometry without `uv1`
 * would sample AO at a constant texel and darken the whole prop by a flat amount.
 */
function finalize(geo: THREE.BufferGeometry, smooth = false): THREE.BufferGeometry {
  let g = geo;
  if (g.index) {
    const nonIndexed = g.toNonIndexed();
    g.dispose();
    g = nonIndexed;
  }
  if (!smooth) g.computeVertexNormals();
  if (!g.getAttribute('uv')) {
    const count = g.getAttribute('position').count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  g.setAttribute('uv1', g.getAttribute('uv'));
  g.computeBoundingSphere();
  return g;
}

/**
 * Scale a geometry's UVs in place.
 *
 * TILING DENSITY BELONGS IN THE UVs, NOT IN A MATERIAL FORK. Asking MaterialLibrary for the
 * same surface at a different `repeat` forks the texture set, which forks the merge bucket,
 * which costs a draw call in every batch that prop appears in — forever. Scaling the vertices'
 * UVs costs nothing and merges.
 *
 * `finalize()` aliases uv1 to the SAME BufferAttribute as uv, so scale each attribute object at
 * most once or the second pass squares the factor.
 */
function scaleUV(g: THREE.BufferGeometry, su: number, sv: number): THREE.BufferGeometry {
  const seen = new Set<unknown>();
  for (const name of ['uv', 'uv1']) {
    const a = g.getAttribute(name);
    if (!a || seen.has(a)) continue;
    seen.add(a);
    for (let i = 0; i < a.count; i++) a.setXY(i, a.getX(i) * su, a.getY(i) * sv);
    a.needsUpdate = true;
  }
  return g;
}

/**
 * Ramp decks are built with ExtrudeGeometry, whose default UV generator emits METRES. The deck
 * laminate used to buy its own material (repeat 0.55 x 0.42) to compensate; this factor moves
 * that same density onto the geometry so the deck can be drawn with the level's one desk
 * laminate. 0.55/3 and 0.42/2 against the library's [3, 2] repeat = the tiling that shipped.
 */
const RAMP_UV: [number, number] = [0.55 / 3, 0.42 / 2];

/**
 * Emit one convex, planar polygon as a triangle fan with a hard face normal and a planar
 * UV projection. Winding is derived, not assumed: the polygon normal is computed with
 * Newell's method and flipped if it points at the origin, which is correct for every
 * origin-centred convex hull (which is exactly what `chamferBox` builds).
 */
function addPoly(
  pos: number[],
  nor: number[],
  uvs: number[],
  pts: readonly (readonly number[])[],
  half: readonly [number, number, number],
  size: readonly [number, number, number],
  uvScale: readonly [number, number],
): void {
  let nx = 0;
  let ny = 0;
  let nz = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    nx += (p[1] - q[1]) * (p[2] + q[2]);
    ny += (p[2] - q[2]) * (p[0] + q[0]);
    nz += (p[0] - q[0]) * (p[1] + q[1]);
  }
  const len = Math.hypot(nx, ny, nz) || 1;
  nx /= len;
  ny /= len;
  nz /= len;

  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (const p of pts) {
    cx += p[0];
    cy += p[1];
    cz += p[2];
  }
  cx /= pts.length;
  cy /= pts.length;
  cz /= pts.length;

  let ordered = pts;
  if (nx * cx + ny * cy + nz * cz < 0) {
    ordered = pts.slice().reverse();
    nx = -nx;
    ny = -ny;
    nz = -nz;
  }

  // Planar UV projection off the dominant normal axis.
  const ax = Math.abs(nx);
  const ay = Math.abs(ny);
  const az = Math.abs(nz);
  let i0 = 0;
  let i1 = 1;
  if (ax >= ay && ax >= az) {
    i0 = 2;
    i1 = 1;
  } else if (ay >= ax && ay >= az) {
    i0 = 0;
    i1 = 2;
  }

  for (let t = 1; t < ordered.length - 1; t++) {
    const tri = [ordered[0], ordered[t], ordered[t + 1]];
    for (const p of tri) {
      pos.push(p[0], p[1], p[2]);
      nor.push(nx, ny, nz);
      uvs.push(
        ((p[i0] + half[i0]) / size[i0]) * uvScale[0],
        ((p[i1] + half[i1]) / size[i1]) * uvScale[1],
      );
    }
  }
}

/**
 * A box with every edge and corner chamfered: 26 faces, 44 triangles, 132 vertices.
 *
 * This is THE workhorse of the library. The chamfer is small (1–3 cm on a desk-sized part)
 * but it is the difference between "programmer art cube" and "modelled prop": it puts a
 * bright specular sliver along every edge and stops the silhouette from aliasing into a
 * hard black line.
 *
 * @param chamfer chamfer width in metres, clamped to 45% of the smallest dimension
 * @param uvScale multiplier over the per-face normalised (0..1) UVs, for elongated parts
 */
export function chamferBox(
  w: number,
  h: number,
  d: number,
  chamfer = 0.015,
  uvScale: readonly [number, number] = [1, 1],
): THREE.BufferGeometry {
  const hw = w / 2;
  const hh = h / 2;
  const hd = d / 2;
  const c = Math.max(0, Math.min(chamfer, Math.min(w, h, d) * 0.45));

  if (c < 1e-4) {
    return finalize(new THREE.BoxGeometry(w, h, d));
  }

  const half: [number, number, number] = [hw, hh, hd];
  const size: [number, number, number] = [w, h, d];
  const ix = hw - c;
  const iy = hh - c;
  const iz = hd - c;

  // Three families of vertices: the one with the full extent on X, on Y, on Z.
  const X = (sx: number, sy: number, sz: number) => [sx * hw, sy * iy, sz * iz];
  const Y = (sx: number, sy: number, sz: number) => [sx * ix, sy * hh, sz * iz];
  const Z = (sx: number, sy: number, sz: number) => [sx * ix, sy * iy, sz * hd];

  const pos: number[] = [];
  const nor: number[] = [];
  const uvs: number[] = [];
  const poly = (pts: number[][]) => addPoly(pos, nor, uvs, pts, half, size, uvScale);

  const S = [-1, 1];

  // 6 main faces
  for (const s of S) {
    poly([X(s, -1, -1), X(s, 1, -1), X(s, 1, 1), X(s, -1, 1)]);
    poly([Y(-1, s, -1), Y(1, s, -1), Y(1, s, 1), Y(-1, s, 1)]);
    poly([Z(-1, -1, s), Z(1, -1, s), Z(1, 1, s), Z(-1, 1, s)]);
  }

  // 12 edge chamfers
  for (const a of S) {
    for (const b of S) {
      poly([X(a, b, -1), X(a, b, 1), Y(a, b, 1), Y(a, b, -1)]); // edges along Z
      poly([X(a, -1, b), X(a, 1, b), Z(a, 1, b), Z(a, -1, b)]); // edges along Y
      poly([Y(-1, a, b), Y(1, a, b), Z(1, a, b), Z(-1, a, b)]); // edges along X
    }
  }

  // 8 corner triangles
  for (const sx of S) {
    for (const sy of S) {
      for (const sz of S) {
        poly([X(sx, sy, sz), Y(sx, sy, sz), Z(sx, sy, sz)]);
      }
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setAttribute('uv1', g.getAttribute('uv'));
  g.computeBoundingSphere();
  return g;
}

/** Cached chamfered box. 44 tris. */
function cbox(w: number, h: number, d: number, ch = 0.015, uvScale?: [number, number]): THREE.BufferGeometry {
  const k = `cb|${w}|${h}|${d}|${ch}|${uvScale?.[0] ?? 1}|${uvScale?.[1] ?? 1}`;
  return cached(k, () => chamferBox(w, h, d, ch, uvScale ?? [1, 1]));
}

/** Plain box. 12 tris. Only for parts too small for a chamfer to read. */
function sbox(w: number, h: number, d: number): THREE.BufferGeometry {
  return cached(`sb|${w}|${h}|${d}`, () => finalize(new THREE.BoxGeometry(w, h, d)));
}

/**
 * Plain box whose UVs are pre-multiplied, so texture tiling is a property of the GEOMETRY
 * rather than of the material.
 *
 * This is the cheap half of the draw-call story. Asking MaterialLibrary for a different
 * `repeat` forks the texture set and therefore the merge bucket; scaling uv here composes with
 * whatever repeat the shared material already carries and merges into it. Anything that wants
 * "the same steel, tiled to suit my length" uses this.
 */
function sboxUV(w: number, h: number, d: number, su: number, sv = 1): THREE.BufferGeometry {
  return cached(`sbu|${w}|${h}|${d}|${su}|${sv}`, () => {
    const g = finalize(new THREE.BoxGeometry(w, h, d));
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
    uv.needsUpdate = true;
    g.setAttribute('uv1', uv);
    return g;
  });
}

/** Faceted cylinder / cone / drum. `seg*2 + caps` tris. */
function cyl(rTop: number, rBot: number, h: number, seg = 10, open = false): THREE.BufferGeometry {
  return cached(`cy|${rTop}|${rBot}|${h}|${seg}|${open}`, () =>
    finalize(new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, open)),
  );
}

/**
 * Open cone/cylinder turned inside out — the INSIDE is the front face.
 *
 * You cannot see the interior of an open cone by rotating it: rotation never flips winding.
 * Mirroring on X does, and `finalize()`'s `computeVertexNormals()` then derives inward
 * normals to match. This is how the pendant lamp gets a glowing interior without needing a
 * DoubleSide material (which MaterialLibrary, correctly, does not hand out).
 */
function cylInner(rTop: number, rBot: number, h: number, seg = 10): THREE.BufferGeometry {
  return cached(`ci|${rTop}|${rBot}|${h}|${seg}`, () => {
    const g = new THREE.CylinderGeometry(rTop, rBot, h, seg, 1, true);
    g.scale(-1, 1, 1);
    return finalize(g);
  });
}

/** Flat disc facing +Y. `seg` tris. */
function disc(r: number, seg = 10): THREE.BufferGeometry {
  return cached(`dc|${r}|${seg}`, () => {
    const g = new THREE.CircleGeometry(r, seg);
    g.rotateX(-Math.PI / 2);
    return finalize(g);
  });
}

/** Flat quad facing +Z. 2 tris. */
function quad(w: number, h: number): THREE.BufferGeometry {
  return cached(`qd|${w}|${h}`, () => finalize(new THREE.PlaneGeometry(w, h)));
}

/** Faceted low-poly blob — foliage, crumpled paper. 20 tris at detail 0. */
function blob(r: number, detail = 0): THREE.BufferGeometry {
  return cached(`bl|${r}|${detail}`, () => finalize(new THREE.IcosahedronGeometry(r, detail)));
}

/**
 * A clipped shrub: folded leaves set round a ball, each a little off true, over a dark heart. The bare icosahedron it
 * replaces read as a green football. `n` leaves, two triangles each.
 */
function leafBall(r: number, n: number, seed: number): THREE.BufferGeometry {
  return cached(`lf|${r}|${n}|${seed}`, () => {
    const pos: number[] = [], uv: number[] = [];
    const N = new THREE.Vector3(), T = new THREE.Vector3(), B = new THREE.Vector3(), p = new THREE.Vector3();
    const h = (i: number, k: number) => { const s = Math.sin((i + 1) * 12.9898 + k * 78.233 + seed * 3.71) * 43758.5453; return s - Math.floor(s); };
    const put = (a: number, b: number, c: number, u: number, v: number) => { p.copy(N).multiplyScalar(c).addScaledVector(T, a).addScaledVector(B, b); pos.push(p.x, p.y, p.z); uv.push(u, v); };
    for (let i = 0; i < n; i++) {
      const y = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996 + h(i, 1) * 0.7, s = Math.sqrt(1 - y * y);
      N.set(Math.cos(a) * s, y * 0.92, Math.sin(a) * s).normalize();
      T.set(h(i, 2) - 0.5, h(i, 3) * 0.9, h(i, 4) - 0.5).addScaledVector(N, -T.dot(N)).normalize(); B.crossVectors(N, T);
      const L = r * (0.36 + 0.22 * h(i, 5)), W = L * 0.42, lift = r * (0.14 + 0.24 * h(i, 6)), in0 = r * 0.84;
      const tip = () => put(L, 0, in0 + lift, 0.5, 1), root = () => put(-L * 0.55, 0, in0 - r * 0.05, 0.5, 0), mid = in0 + lift * 0.45;
      root(); put(0, -W, mid + r * 0.05, 0, 0.5); tip(); root(); tip(); put(0, W, mid + r * 0.05, 1, 0.5);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return finalize(g);
  });
}

/** Low-poly torus — mug handles. `rSeg*tSeg*2` tris. */
function ring(r: number, tube: number, rSeg = 5, tSeg = 8): THREE.BufferGeometry {
  return cached(`rg|${r}|${tube}|${rSeg}|${tSeg}`, () =>
    finalize(new THREE.TorusGeometry(r, tube, rSeg, tSeg)),
  );
}

// ---------------------------------------------------------------------------
// Material shorthands
//
// Every entry is a MaterialLibrary id plus, where needed, a tint. Tints only ever go
// DOWNWARD from a light-albedo surface (`ceilingGrid`'s map is 0xdfdedb painted metal,
// `drywall`'s and `paper`'s are near-white). Tinting a dark map upward produces mud.
// ---------------------------------------------------------------------------

/**
 * Painted sheet metal / moulded office beige — filing cabinets, printers, coolers, pedestals,
 * chair shells, accents.
 *
 * THE ROUGHNESS IS DELIBERATELY FIXED. Every painted-metal object in the office used to pick
 * its own roughness (0.34 … 0.60), which meant thirteen tints became THIRTEEN DISTINCT
 * MATERIALS and therefore thirteen draw calls that no merge could ever collapse. The visual
 * difference between semi-gloss 0.42 and semi-gloss 0.55 on a 30 cm prop is nil; the cost is
 * a quarter of the draw-call budget. One roughness means one family, and `mergeGroup` folds
 * all thirteen tints into a single vertex-coloured mesh. Colour variety is free; material
 * variety is not.
 */
const PAINT_ROUGHNESS = 0.48;
const PAINT = (color: number): [MaterialId, MaterialOptions] => [
  'ceilingGrid',
  { color, roughness: PAINT_ROUGHNESS },
];

/** Paper stock — sticky notes, folders, forms. Same fixed-roughness rule as PAINT. */
const PAPER_ROUGHNESS = 0.95; // = the library spec, so MAT.paper joins the same family
const PAPER = (color: number): [MaterialId, MaterialOptions] => ['paper', { color, roughness: PAPER_ROUGHNESS }];

/**
 * THE ONE STEEL FAMILY.
 *
 * `familyKey()` buckets two materials together when they differ ONLY in `.color` — a colour
 * difference becomes a vertex attribute and costs nothing. Anything else (a different `repeat`,
 * a different `roughness`, a different `envMapIntensity`) forks the texture set, forks the
 * bucket, and buys a draw call FOREVER — in the office batch, and again in every grind rail,
 * kicker and water cooler the level data places, and again in every destructible spawned from
 * an OfficeProps builder.
 *
 * There used to be FIVE metal families here: `brushedMetal` default (repeat 2x2, rough 0.38),
 * `brushedMetal` at rough 0.42 for desk frames, `chrome` (no map, rough 0.06), `grindMetal`
 * (repeat 8x1, rough 0.22) and a 0.11-roughness "polished" fork of it. Five shaders and five
 * draw calls for what the eye reads as one material: office steel. They are now one spec, and
 * the visual difference between them is carried by albedo, which is free.
 *
 * Anisotropic tiling (8x1) is the right default for all of it: brushed steel IS directional,
 * and every part that uses it — desk legs, rail shafts, coping, cooler trim — is a long thin
 * extrusion whose UVs run along its length.
 */
const STEEL_OPTS = { repeat: [8, 1] as [number, number] };
const STEEL = (color?: number): [MaterialId, MaterialOptions] => [
  'grindMetal',
  color === undefined ? STEEL_OPTS : { ...STEEL_OPTS, color },
];

const MAT = {
  deskTop: ['deskLaminate', undefined] as [MaterialId, MaterialOptions | undefined],
  deskFrame: STEEL(0xa9aeb5),
  pedestal: PAINT(0xb4b9bf),
  panelFabric: ['cubicleFabric', undefined] as [MaterialId, MaterialOptions | undefined],
  /**
   * THE GRIND SURFACE — the primary skate line in the level. Left on the library default on
   * purpose: `cubicleTrim` binds a dedicated `grindCap` surface whose map already carries the
   * caster-polished stripe down the centre of V, at roughness ~0.14 against ~0.52 shoulders.
   * Authoring that stripe as geometry here as well would double it and fight the UVs.
   */
  panelCap: ['cubicleTrim', undefined] as [MaterialId, MaterialOptions | undefined],
  plastic: ['darkPlastic', undefined] as [MaterialId, MaterialOptions | undefined],
  plasticLight: ['darkPlastic', { color: 0xb9c0c8 }] as [MaterialId, MaterialOptions],
  metal: STEEL(),
  /** Bright steel trim. Same family as every other metal in the level — see STEEL above. */
  chrome: STEEL(0xf1f3f6),
  cabinetBeige: PAINT(0xd6ccb4),
  cabinetGrey: PAINT(0xc3c7cb),
  applianceGrey: PAINT(0xdedbd4),
  lampShade: PAINT(0x2c3646),
  binDark: PAINT(0x4a5059),
  /**
   * Glazed ceramic — mugs, whiteboard faces, clock bezels. The roughness override that used to
   * live here (0.18 against the library's 0.10) forked the whiteboard family in three, for a
   * gloss difference nothing in the level is close enough to the camera to resolve.
   */
  ceramic: ['whiteboard', { color: 0xf2f0ec }] as [MaterialId, MaterialOptions],
  paper: ['paper', undefined] as [MaterialId, MaterialOptions | undefined],
  cork: ['cardboard', { color: 0xa89070 }] as [MaterialId, MaterialOptions],
  cardboard: ['cardboard', undefined] as [MaterialId, MaterialOptions | undefined],
  glass: ['glass', undefined] as [MaterialId, MaterialOptions | undefined],
  plant: ['plantGreen', undefined] as [MaterialId, MaterialOptions | undefined],
  /**
   * Terracotta. Drawn on the `plantGreen` spec — both are untextured flat-shaded dielectrics
   * that differ only in albedo, and albedo is the one thing the family merge carries for free.
   * A dedicated `terracotta` material bought a second draw call in the office batch and a
   * second one inside every potted plant the level and the destructible system spawn.
   */
  pot: ['plantGreen', { color: 0x7d3f20 }] as [MaterialId, MaterialOptions],
  /**
   * Dark timber — conference tables, manager desks. Was its OWN `woodFloor` surface for one
   * table top; a tinted desk laminate is indistinguishable at gameplay distance and joins the
   * family every desk in the level is already drawn in.
   */
  wood: ['deskLaminate', { color: 0x7d6042 }] as [MaterialId, MaterialOptions],
  /**
   * Ramp deck. Office laminate, not floorboard: the ramps in this game are improvised out of
   * office furniture, and — more practically — ExtrudeGeometry emits UVs in METRES, so the
   * library's woodFloor plank map tiled across a 3 m wedge as a saturated orange
   * chequerboard.
   *
   * The `repeat`/`roughness` overrides that used to live here forked the desk-laminate family
   * for the sake of one prop type. Tiling density belongs in the geometry's UVs, not in the
   * material (same doctrine as the grind steel below) — `wedge()` and `transition()` scale
   * their own UVs by RAMP_UV so the deck grain lands at the same density it always did.
   */
  // Ramp decks are bare ply, scuffed by wheels. With the desks' lacquer they threw the lamps back as one white sheet.
  plywood: ['deskLaminate', { color: 0xd8c49a, roughness: 0.64 }] as [MaterialId, MaterialOptions],
  /**
   * Rail steel. POWDER-COATED, not bare metal: a metalness-1 shaft in a dim interior has
   * nothing but a dark IBL to reflect, so bare-metal rails render as black bars. The polished
   * caster strip on top is the only true metal on the prop, and it is the brighter for it.
   */
  railSteel: PAINT(0xc6ccd2),

  // ---- SATURATED ACCENT FAMILY ---------------------------------------------
  // The refs get their production value from a handful of high-chroma notes against the
  // neutral office (navy uniforms, red tie, orange sparks, gold coins). The greige office
  // supplies the neutral; these supply the note. Used sparsely and on purpose — roughly one
  // accent object every 8 m of skate line — never as a field colour.
  accentRed: PAINT(0xc0392b),
  accentOrange: PAINT(0xe8722a),
  accentTeal: PAINT(0x2f6f7d),
  accentNavy: PAINT(0x2a3c68),
  accentYellow: PAINT(0xe7b428),

  // ---- task chairs / plaza architecture -------------------------------------
  /** Moulded nylon chair shell, base and column. Near-black: the refs stage every chair as a
   *  dark silhouette against the light panels, and the level had no true darks at all. */
  chairShell: PAINT(0x24272d),
  /** Chair seat/back mesh. cubicleFabric with a deep tint — same weave as the panels, read
   *  three stops down, which is what glues the chairs into the set. */
  chairMesh: ['cubicleFabric', { color: 0x4e5a72 }] as [MaterialId, MaterialOptions],
  /** Precast plaza ledge. Cooler and lighter than the carpet so ledges read as architecture. */
  ledgeStone: ['concreteFloor', { color: 0xb6b2aa, roughness: 0.72, repeat: [2, 1] }] as [MaterialId, MaterialOptions],
  /** Planter soil. */
  soil: ['cardboard', { color: 0x4b3a2a }] as [MaterialId, MaterialOptions],

  // ---- CANONICAL GRIND STEEL ------------------------------------------------
  // THERE IS EXACTLY ONE OF THESE AND THERE MUST NEVER BE A SECOND.
  //
  // Every angle iron, coping lip and caster strip in the level used to ask MaterialLibrary for
  // `grindMetal` with a `repeat` derived from the piece's own length — [10,1] on a kicker,
  // [5,1] / [4,1] / [3,1] on the three ledge widths, [16,1] on a rail. A `repeat` change forks
  // the texture set, a forked texture set forks the material family, and a forked family is an
  // extra draw call FOREVER, for a 35 mm strip of steel that occupies four pixels. Four widths
  // of ledge bought four draw calls and nothing else.
  //
  // Tiling density that actually needs to vary is baked into the geometry UVs instead (see
  // `sboxUV`), which costs nothing and merges.
  grindSteel: STEEL(),
  /**
   * The caster-polished contact strip. Was a 0.11-roughness fork of the line above — one extra
   * draw call in the office batch, in all six level rails, in all four kickers and in every
   * quarter pipe, to make a 35 mm strip 0.11 gloss instead of 0.22. It is now the same steel
   * with a brighter albedo, which reads as polish from every distance the player is ever at.
   */
  grindPolish: STEEL(0xf6f8fa),
} as const;

/** Accent tints applied to the odd filing cabinet / bin / box so the aisle has colour rhythm. */
const ACCENT_BODIES: readonly MatRef[] = [
  MAT.accentRed,
  MAT.accentOrange,
  MAT.accentTeal,
  MAT.accentNavy,
];

/**
 * Per-POD fabric variation (never per panel — a pod is a unit, and mixing panel colours
 * inside one pod reads as an error rather than as variety).
 *
 * These are TINTS OVER AN ALREADY-COOL MAP: MaterialLibrary's cubicleFabric surface is
 * authored as a genuine blue-slate weave, so the job here is to vary VALUE and WARMTH, not to
 * add more blue. Tinting cool over cool is what turns a slate office into a denim one.
 */
export const POD_FABRIC_TINTS: readonly number[] = [
  0x9db0d2, // the house NAVY — the map is a blue-slate weave, so a blue tint saturates it
  0x93a7cb,
  0x8296bd,
  0x6f82a8, // the deep run, two stops down — this is what supplies the darks
  0x93b1ab, // the teal run somebody ordered by mistake in 1998
  0xc7a882, // the warm ochre run — the temperature break that stops the field reading flat
  0xb08b6d,
];

type MatRef = readonly [MaterialId, MaterialOptions | undefined];

function mat(ref: MatRef): THREE.MeshStandardMaterial {
  return MaterialLibrary.get(ref[0], ref[1]);
}

/**
 * Screen tints seen in the refs: cool blue and terminal green.
 *
 * TWO, not four. `emissive` is part of `familyKey()` — it has to be, because it changes the
 * shading result and cannot ride on a vertex colour — so every screen tint is a permanent draw
 * call in the office batch AND in every prop batch that contains a monitor. Four tints bought
 * two extra draw calls for a colour difference on a 12 cm quad. Blue and green are the two the
 * refs actually show; the amber and cyan were decoration on decoration.
 */
const SCREEN_TINTS: readonly number[] = [0x4f9ee8, 0x3fcf78];
const STICKY_TINTS: readonly number[] = [0xffd34d, 0xff9a52, 0x7fd4f0, 0xf28fb0, 0xbfe986];

// ---------------------------------------------------------------------------
// Mesh / group plumbing
// ---------------------------------------------------------------------------

interface MeshOpts {
  cast?: boolean;
  receive?: boolean;
  pos?: [number, number, number];
  rot?: [number, number, number];
}

function mesh(geo: THREE.BufferGeometry, m: MatRef | THREE.MeshStandardMaterial, o?: MeshOpts): THREE.Mesh {
  const material = m instanceof THREE.Material ? m : mat(m as MatRef);
  const me = new THREE.Mesh(geo, material);
  me.castShadow = o?.cast ?? true;
  me.receiveShadow = o?.receive ?? true;
  if (o?.pos) me.position.set(o.pos[0], o.pos[1], o.pos[2]);
  if (o?.rot) me.rotation.set(o.rot[0], o.rot[1], o.rot[2]);
  return me;
}

function countTriangles(root: THREE.Object3D): number {
  let n = 0;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.geometry) return;
    const g = m.geometry;
    const tris = g.index ? g.index.count / 3 : g.getAttribute('position').count / 3;
    const inst = (m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1;
    n += tris * inst;
  });
  return n;
}

// ---------------------------------------------------------------------------
// MATERIAL FAMILY CONSOLIDATION
//
// The office is dressed almost entirely in TINTS of a handful of library surfaces: thirteen
// painted-metal colours, seven cubicle fabrics, five sticky-note colours. Merging by material
// identity therefore bottoms out at one draw call per TINT, which is how a fully-merged
// floorplate still cost ~40 of them. Colour variety was buying itself with the draw-call
// budget, which is exactly backwards — the level needs MORE colour variety, not less.
//
// Two materials that differ only in `.color` are the same shader. So: bucket them together,
// bake each source material's colour into a vertex-colour attribute, and draw the whole family
// with ONE white vertex-coloured clone. Thirteen painted tints become one mesh, and every new
// accent colour after that is free.
//
// SAFETY: the family key covers every property that changes the shader or the shading result,
// so anything that is not purely a tint stays in its own bucket. Materials carrying an
// `onBeforeCompile` (the light-pooled floors) are excluded outright — `Material.clone()` does
// not carry the hook. And because MaterialLibrary hands out its cached materials and later
// mutates their `envMap` from `setEnvironment()`, the clone re-syncs its envMap from its
// source in `onBeforeRender`; without that, consolidated props would silently lose their IBL
// whenever the environment is (re)built after the level.
// ---------------------------------------------------------------------------

const familyCache = new Map<string, THREE.MeshStandardMaterial>();

function familyKey(m: THREE.Material): string | null {
  if (m.onBeforeCompile && m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return null;
  const s = m as THREE.MeshPhysicalMaterial;
  if (!(s as unknown as { isMeshStandardMaterial?: boolean }).isMeshStandardMaterial) return null;
  return [
    m.type,
    s.map?.uuid ?? '-', s.normalMap?.uuid ?? '-', s.roughnessMap?.uuid ?? '-',
    s.aoMap?.uuid ?? '-', s.metalnessMap?.uuid ?? '-', s.alphaMap?.uuid ?? '-',
    s.emissiveMap?.uuid ?? '-', s.lightMap?.uuid ?? '-',
    s.roughness, s.metalness, s.flatShading, s.side, s.transparent, s.opacity, s.depthWrite,
    s.emissive?.getHexString() ?? '-', s.emissiveIntensity,
    s.envMapIntensity, s.aoMapIntensity, s.normalScale?.x,
    s.clearcoat ?? '-', s.clearcoatRoughness ?? '-', s.ior ?? '-',
    s.sheen ?? '-', s.sheenRoughness ?? '-', s.transmission ?? '-', s.specularIntensity ?? '-',
  ].join('|');
}

function familyMaterial(key: string, src: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  const hit = familyCache.get(key);
  if (hit) return hit;
  const m = src.clone();
  m.name = `${src.name || src.type}~family`;
  m.vertexColors = true;
  m.color.setRGB(1, 1, 1);
  m.envMap = src.envMap;
  m.envMapIntensity = src.envMapIntensity;
  m.userData.familySource = src;
  familyCache.set(key, m);
  return m;
}

function isFamilyClone(m: THREE.Material): boolean {
  return !!(m.userData && m.userData.familySource);
}

/** Keep a consolidated clone in step with MaterialLibrary.setEnvironment(). */
function syncFamilyEnv(m: THREE.MeshStandardMaterial): void {
  const src = m.userData.familySource as THREE.MeshStandardMaterial | undefined;
  if (!src || m.envMap === src.envMap) return;
  const had = m.envMap !== null;
  m.envMap = src.envMap;
  m.envMapIntensity = src.envMapIntensity;
  if (had !== (src.envMap !== null)) m.needsUpdate = true;
}

/** Paint every vertex of `g` with `c`. Required for a geometry entering a family bucket. */
function bakeVertexColor(g: THREE.BufferGeometry, c: THREE.Color): void {
  const n = g.getAttribute('position').count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
}

/**
 * `mergeGeometries` refuses a batch whose members disagree about which attributes exist or
 * about whether they are indexed, and the old fallback then drew that whole bucket unmerged —
 * nine separate meshes for the office's paper, every one of them costing three draw calls a
 * frame. Nothing about the disagreement is meaningful: a missing `uv` is (0,0), a missing
 * `color` is white, and a non-indexed geometry is trivially indexed 0..n-1 at no extra
 * vertices. So reconcile the bucket instead of giving up on it.
 *
 * Only attributes the standard material actually reads are synthesised; anything more exotic
 * still falls through to the unmerged path, which is correct but slow, and still warns.
 */
const MERGE_DEFAULTS: Record<string, { size: number; fill: number }> = {
  uv: { size: 2, fill: 0 },
  uv1: { size: 2, fill: 0 },
  uv2: { size: 2, fill: 0 },
  color: { size: 3, fill: 1 },
};

function reconcileAttributes(geos: THREE.BufferGeometry[]): void {
  const names = new Set<string>();
  let anyIndexed = false;
  let allIndexed = true;
  for (const g of geos) {
    for (const n of Object.keys(g.attributes)) names.add(n);
    if (g.index) anyIndexed = true;
    else allIndexed = false;
  }

  for (const g of geos) {
    for (const n of names) {
      if (g.getAttribute(n)) continue;
      const spec = MERGE_DEFAULTS[n];
      if (n === 'normal') {
        g.computeVertexNormals();
        continue;
      }
      if (!spec) continue; // unknown attribute: leave it, the merge will fall back and warn
      const count = g.getAttribute('position').count;
      const arr = new Float32Array(count * spec.size);
      if (spec.fill !== 0) arr.fill(spec.fill);
      g.setAttribute(n, new THREE.BufferAttribute(arr, spec.size));
    }
    if (anyIndexed && !allIndexed && !g.index) {
      const count = g.getAttribute('position').count;
      const idx = count > 65535 ? new Uint32Array(count) : new Uint16Array(count);
      for (let i = 0; i < count; i++) idx[i] = i;
      g.setIndex(new THREE.BufferAttribute(idx, 1));
    }
  }
}

interface MergeBucket {
  geos: THREE.BufferGeometry[];
  mats: THREE.Material[];
  /** Index of the top-level source object each geometry came from. Only filled when tracking. */
  owners: number[];
  cast: boolean;
  receive: boolean;
  family: string | null;
}

/**
 * Where one source object's triangles ended up inside a consolidated mesh. `start`/`count`
 * are VERTEX indices into the merged geometry's position attribute, so a caller that needs
 * to make one source object vanish from the batch can collapse exactly its own vertices
 * without rebuilding anything. See `mergePropsByMaterialTracked`.
 */
export interface MergeRange {
  mesh: THREE.Mesh;
  start: number;
  count: number;
}

interface MergeTracker {
  /** Top-level source index for a mesh, or -1 if it should not be tracked. */
  ownerOf: (o: THREE.Object3D) => number;
  /** ranges[sourceIndex] is filled in with every span that source contributed. */
  ranges: MergeRange[][];
}

/**
 * Collapse a hierarchy into one mesh per material FAMILY, baking local transforms into the
 * vertices and per-material tints into vertex colours. InstancedMeshes are re-parented
 * untouched (they are already one draw call).
 */
function mergeGroup(root: THREE.Group, track?: MergeTracker): THREE.Group {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();

  const buckets = new Map<string, MergeBucket>();
  const keep: { obj: THREE.Object3D; rel: THREE.Matrix4 }[] = [];

  root.traverse((o) => {
    if (o === root) return;
    const m = o as THREE.Mesh;
    if ((m as THREE.InstancedMesh).isInstancedMesh) {
      keep.push({ obj: o, rel: new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld) });
      return;
    }
    if (!m.isMesh || Array.isArray(m.material) || !m.geometry) return;
    const material = m.material as THREE.Material;
    const family = familyKey(material);
    const key = family ?? `id:${material.uuid}`;
    const g = m.geometry.clone();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { geos: [], mats: [], owners: [], cast: false, receive: false, family };
      buckets.set(key, bucket);
    }
    bucket.geos.push(g);
    bucket.mats.push(material);
    bucket.owners.push(track ? track.ownerOf(o) : -1);
    bucket.cast = bucket.cast || m.castShadow;
    bucket.receive = bucket.receive || m.receiveShadow;
  });

  const out = new THREE.Group();
  out.name = root.name;
  out.userData = root.userData;

  const WHITE = new THREE.Color(1, 1, 1);
  for (const [key, bucket] of buckets) {
    // One tint in the family? Draw it with the original material and skip the attribute.
    // Note the second condition: mergeGroup runs TWICE on everything (once inside each prop,
    // once over the whole floorplate), so a bucket may already contain consolidated geometry
    // whose tints live in a colour attribute. Those must never be re-baked.
    let material: THREE.Material = bucket.mats[0];
    const alreadyFamily = isFamilyClone(bucket.mats[0]);
    const needsVC =
      bucket.family !== null && (alreadyFamily || bucket.mats.some((x) => x !== bucket.mats[0]));

    if (needsVC) {
      const rep = bucket.mats.find((x) => !isFamilyClone(x)) ?? bucket.mats[0];
      const src = (isFamilyClone(rep)
        ? (rep.userData.familySource as THREE.MeshStandardMaterial)
        : (rep as THREE.MeshStandardMaterial));
      bucket.geos.forEach((g, i) => {
        const m = bucket.mats[i];
        if (isFamilyClone(m)) {
          if (!g.getAttribute('color')) bakeVertexColor(g, WHITE);
        } else {
          bakeVertexColor(g, (m as THREE.MeshStandardMaterial).color);
        }
      });
      material = familyMaterial(key, src);
    }

    if (bucket.geos.length > 1) reconcileAttributes(bucket.geos);

    // Vertex counts must be read BEFORE the sources are disposed below.
    const vertCounts = track ? bucket.geos.map((g) => g.getAttribute('position').count) : null;

    const merged = bucket.geos.length === 1 ? bucket.geos[0] : mergeGeometries(bucket.geos, false);
    if (!merged) {
      // mergeGeometries returns null and logs a one-line complaint that names an ARRAY INDEX
      // and nothing else, and the old code then `continue`d — silently dropping every triangle
      // in the bucket. A whole material's worth of the level disappearing without a word is not
      // an acceptable failure mode, so: say which bucket, say exactly which attribute sets
      // disagreed, and fall back to drawing the pieces unmerged rather than not at all.
      if (typeof console !== 'undefined') {
        const sig = (g: THREE.BufferGeometry) =>
          `${g.index ? 'idx+' : ''}${Object.keys(g.attributes).sort().join(',')}`;
        const counts = new Map<string, number>();
        for (const g of bucket.geos) counts.set(sig(g), (counts.get(sig(g)) ?? 0) + 1);
        console.warn(
          `[OfficeProps] merge failed for "${key}" (${bucket.geos.length} geometries); ` +
          `attribute sets present: ${[...counts].map(([s, n]) => `${s} x${n}`).join(' | ')}`,
        );
      }
      bucket.geos.forEach((g, i) => {
        const solo = new THREE.Mesh(g, material);
        solo.castShadow = bucket.cast;
        solo.receiveShadow = bucket.receive;
        out.add(solo);
        const owner = bucket.owners[i];
        if (track && owner >= 0 && vertCounts) {
          (track.ranges[owner] ??= []).push({ mesh: solo, start: 0, count: vertCounts[i] });
        }
      });
      continue;
    }
    if (bucket.geos.length > 1) for (const g of bucket.geos) g.dispose();
    merged.computeBoundingSphere();
    const me = new THREE.Mesh(merged, material);
    if (needsVC) {
      const fam = material as THREE.MeshStandardMaterial;
      me.onBeforeRender = () => syncFamilyEnv(fam);
    }
    me.name = material.name || 'merged';
    me.castShadow = bucket.cast;
    me.receiveShadow = bucket.receive;
    out.add(me);

    if (track && vertCounts) {
      // mergeGeometries concatenates in array order, so the span each source occupies is
      // simply the running sum of the vertex counts ahead of it.
      let cursor = 0;
      for (let i = 0; i < vertCounts.length; i++) {
        const owner = bucket.owners[i];
        if (owner >= 0) (track.ranges[owner] ??= []).push({ mesh: me, start: cursor, count: vertCounts[i] });
        cursor += vertCounts[i];
      }
    }
  }

  for (const k of keep) {
    k.obj.removeFromParent();
    k.rel.decompose(k.obj.position, k.obj.quaternion, k.obj.scale);
    out.add(k.obj);
  }

  return out;
}

/**
 * ADDITIVE, AND THE INTEGRATION AGENT NEEDS THIS.
 *
 * Merge a whole batch of already-placed props into one mesh per material. A single cubicle
 * pod is ~12 draw calls after its internal merge; thirty of them placed individually is
 * ~360 draw calls, which is the entire frame budget. Run every static prop in a level
 * through this once at load and the whole office costs ~15 draw calls.
 *
 * Inputs must already be positioned/rotated/scaled in world space. The returned Group sits
 * at the origin; the sources are consumed (detached from their parents).
 */
export function mergePropsByMaterial(objects: readonly THREE.Object3D[]): THREE.Group {
  const holder = new THREE.Group();
  for (const o of objects) {
    o.updateMatrixWorld(true);
    holder.add(o);
  }
  holder.updateMatrixWorld(true);
  const merged = mergeGroup(holder);
  merged.name = 'mergedProps';
  merged.userData = {};
  return merged;
}

/**
 * `mergePropsByMaterial`, but it also reports WHERE each source object's vertices landed.
 *
 * This exists for props that are static *most* of the time but not *all* of the time — the
 * destructibles. Batching thirty-odd knockable props into a handful of meshes is worth ~125
 * draw calls, but a prop that gets kicked has to leave the batch instantly. With the ranges
 * in hand the caller can collapse exactly that prop's vertices to a point (zero-area, so it
 * draws nothing) and show its own mesh instead, without rebuilding the batch mid-frame.
 *
 * `ranges[i]` corresponds to `objects[i]`. An entry is absent only if that object contributed
 * no mergeable mesh at all, so callers must treat a missing entry as "not batchable".
 */
export function mergePropsByMaterialTracked(
  objects: readonly THREE.Object3D[],
): { group: THREE.Group; ranges: MergeRange[][] } {
  const holder = new THREE.Group();
  const index = new Map<THREE.Object3D, number>();
  objects.forEach((o, i) => {
    o.updateMatrixWorld(true);
    holder.add(o);
    index.set(o, i);
  });
  holder.updateMatrixWorld(true);
  const ranges: MergeRange[][] = objects.map(() => []);
  const merged = mergeGroup(holder, {
    ownerOf: (o) => {
      for (let p: THREE.Object3D | null = o; p; p = p.parent) {
        const hit = index.get(p);
        if (hit !== undefined) return hit;
      }
      return -1;
    },
    ranges,
  });
  merged.name = 'mergedProps';
  merged.userData = {};
  return { group: merged, ranges };
}

/**
 * ADDITIVE. BATCHING FOR ALREADY-PLACED LEVEL FURNITURE.
 *
 * `mergePropsByMaterial` is written for props the office builder owns and can hand over
 * wholesale. The level-data path is different: the integrator builds rails, kickers, quarter
 * pipes, fun boxes and street furniture one at a time, adds each straight to the scene, and
 * keeps the individual objects for the minimap and for teardown. Measured on ch1_office that
 * is 28 visible meshes — six grind rails at two materials each, four kickers at two each, and
 * a scatter of small concrete and steel pieces — and every visible mesh is drawn three times
 * a frame (shadow map, GTAO depth/normal prepass, main pass). ~84 draw calls for ten props.
 *
 * So: take the objects out of the scene, merge them per material family, put ONE batch back.
 * The sources are left intact and still `visible`, merely detached — `mergeGroup` clones the
 * geometry before it bakes, so nothing the caller holds is mutated and `Box3.setFromObject`
 * on a source still reports the same world-space footprint. That is what lets the caller go
 * on using its own array for the minimap and for `clearLevelObjects` without knowing anything
 * about the batch beyond "remove this one extra node too".
 *
 * WHAT IT REFUSES TO TOUCH, and why this is not the same as `mergePropsByMaterial`:
 * `mergeGroup` silently drops anything it cannot bucket — multi-material meshes, skinned
 * meshes, lines, sprites, lights. That is acceptable for procedural props that only ever
 * contain plain meshes; it is NOT acceptable for level furniture, where some types come out
 * of a GLB cache and a dropped mesh means a ramp the player can still hit but can no longer
 * see. So every candidate is vetted first and anything questionable — including anything with
 * a hidden descendant, since merging would make it visible — is left in the scene, drawn
 * exactly as before. The batch is an optimisation, never a filter.
 */
export function batchStaticLevelObjects(
  objects: readonly THREE.Object3D[],
  parent: THREE.Object3D,
): THREE.Group | null {
  const safe: THREE.Object3D[] = [];
  for (const o of objects) {
    if (!o || o.parent !== parent || !o.visible) continue;
    if (isMergeSafe(o)) safe.push(o);
  }
  // One object merges into itself: all cost, no saving.
  if (safe.length < 2) return null;

  for (const o of safe) parent.remove(o);
  const batch = mergePropsByMaterial(safe);
  batch.name = 'levelFurnitureBatch';
  parent.add(batch);
  return batch;
}

/** Can `mergeGroup` consume this subtree without losing anything the player can see? */
function isMergeSafe(root: THREE.Object3D): boolean {
  let ok = true;
  root.traverse((o) => {
    if (!ok) return;
    // A hidden descendant would come back visible on the other side of the merge.
    if (o !== root && !o.visible) { ok = false; return; }
    const anyO = o as unknown as Record<string, boolean>;
    if (anyO.isLight || anyO.isCamera || anyO.isSprite || anyO.isLine || anyO.isPoints ||
        anyO.isSkinnedMesh || anyO.isBone) { ok = false; return; }
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;                                  // plain Group/Object3D: fine
    if ((m as THREE.InstancedMesh).isInstancedMesh) return; // re-parented untouched: fine
    if (!m.geometry || Array.isArray(m.material) || !m.material) { ok = false; return; }
    if (m.morphTargetInfluences?.length) ok = false;
  });
  return ok;
}

/** Free every cached geometry. Call alongside `MaterialLibrary.disposeAll()`. */
export function disposePropCache(): void {
  for (const g of geoCache.values()) g.dispose();
  geoCache.clear();
  // The consolidated family clones are ours, not MaterialLibrary's, so nothing else frees them.
  for (const m of familyCache.values()) m.dispose();
  familyCache.clear();
}

// ---------------------------------------------------------------------------
// Build context — collects colliders/grind edges while a prop is assembled
// ---------------------------------------------------------------------------

interface Ctx {
  root: THREE.Group;
  colliders: PropCollider[];
  grinds: GrindEdge[];
  lights: LightHint[];
  rng: Rng;
  variant: number;
}

function begin(name: string, o: PropOptions | undefined, salt: number): Ctx {
  const root = new THREE.Group();
  root.name = name;
  return {
    root,
    colliders: [],
    grinds: [],
    lights: [],
    rng: rngFrom(o?.seed, salt),
    variant: o?.variant ?? 0,
  };
}

function collide(ctx: Ctx, size: [number, number, number], offset: [number, number, number], rotationY?: number): void {
  const c: PropCollider = { type: 'box', size, offset };
  if (rotationY) c.rotationY = rotationY;
  ctx.colliders.push(c);
}

function finish(ctx: Ctx, o: PropOptions | undefined, fallback: { size: [number, number, number]; offset: [number, number, number] }): THREE.Group {
  const s = o?.scale ?? 1;
  let root = ctx.root;
  if ((o?.merge ?? true) && root.children.length > 1) root = mergeGroup(root);

  const scaleTriple = (t: [number, number, number]): [number, number, number] => [t[0] * s, t[1] * s, t[2] * s];

  const colliders = ctx.colliders.length
    ? ctx.colliders.map((c) => ({ ...c, size: scaleTriple(c.size), offset: scaleTriple(c.offset) }))
    : [{ type: 'box' as const, size: scaleTriple(fallback.size), offset: scaleTriple(fallback.offset) }];

  root.userData.collider = {
    type: fallback.size[0] > 0 ? ('box' as const) : ('none' as const),
    size: scaleTriple(fallback.size),
  };
  root.userData.colliderOffset = scaleTriple(fallback.offset);
  root.userData.colliders = colliders;
  root.userData.grindEdges = ctx.grinds.map((g) => ({
    start: scaleTriple(g.start as [number, number, number]),
    end: scaleTriple(g.end as [number, number, number]),
  }));
  root.userData.lightHints = ctx.lights.map((l) => ({ ...l, offset: scaleTriple(l.offset) }));
  root.userData.triangles = countTriangles(root);
  if (!root.userData.mount) root.userData.mount = 'floor';

  if (s !== 1) root.scale.setScalar(s);
  return root;
}

// ---------------------------------------------------------------------------
// DESK  —  L-shaped laminate top, steel frame, drawer pedestal, modesty panel
// variant 0: 288 tris · variant 1: 116 tris · variant 2: 56 tris
// ---------------------------------------------------------------------------

const DESK_TOP_Y = 0.76; // working surface height, metres. Everything desk-borne uses this.

export function makeDesk(o?: PropOptions): THREE.Group {
  const ctx = begin('desk', o, 11);
  const g = new THREE.Group();
  ctx.root.add(g);

  // Natural (uncentred) layout: main run along X, return leg at the +X end running to +Z.
  const mainW = 1.4;
  const mainD = 0.68;
  const retW = 0.62;
  const retD = 1.38;
  const retX = 1.01;
  const retZ = 0.35;
  const topT = 0.045;
  const topY = DESK_TOP_Y - topT / 2;

  const bboxMinX = -mainW / 2;
  const bboxMaxX = retX + retW / 2;
  const bboxMinZ = -mainD / 2;
  const bboxMaxZ = retZ + retD / 2;
  const cx = (bboxMinX + bboxMaxX) / 2;
  const cz = (bboxMinZ + bboxMaxZ) / 2;
  g.position.set(-cx, 0, -cz);

  const W = bboxMaxX - bboxMinX;
  const D = bboxMaxZ - bboxMinZ;

  if (ctx.variant >= 2) {
    g.add(mesh(cbox(mainW, topT, mainD, 0.01), MAT.deskTop, { pos: [0, topY, 0] }));
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        g.add(mesh(sbox(0.05, DESK_TOP_Y - topT, 0.05), MAT.deskFrame, {
          pos: [sx * 0.63, (DESK_TOP_Y - topT) / 2, sz * 0.26],
          cast: true,
          receive: false,
        }));
      }
    }
    collide(ctx, [mainW, DESK_TOP_Y, mainD], [0 - cx, DESK_TOP_Y / 2, 0 - cz]);
    return finish(ctx, o, { size: [W, DESK_TOP_Y, D], offset: [0, DESK_TOP_Y / 2, 0] });
  }

  // --- tops -----------------------------------------------------------------
  g.add(mesh(cbox(mainW, topT, mainD, 0.012, [2, 1]), MAT.deskTop, { pos: [0, topY, 0] }));
  if (ctx.variant === 0) {
    g.add(mesh(cbox(retW, topT, retD, 0.012, [1, 2]), MAT.deskTop, { pos: [retX, topY, retZ] }));
  } else {
    g.add(mesh(sbox(retW, topT, retD), MAT.deskTop, { pos: [retX, topY, retZ] }));
  }

  // --- legs -----------------------------------------------------------------
  const legH = DESK_TOP_Y - topT;
  const legGeo = sbox(0.05, legH, 0.05);
  const legPositions: [number, number][] = [
    [-0.63, -0.26],
    [-0.63, 0.26],
    [0.63, -0.26],
    [0.63, 0.26],
    [retX - 0.24, retZ + retD / 2 - 0.08],
    [retX + 0.24, retZ + retD / 2 - 0.08],
  ];
  for (const [lx, lz] of legPositions) {
    g.add(mesh(legGeo, MAT.deskFrame, { pos: [lx, legH / 2, lz], receive: false }));
  }

  // --- modesty panel (the grey sheet the refs show under every desk front) ---
  g.add(mesh(sbox(mainW - 0.06, 0.34, 0.022), MAT.pedestal, { pos: [0, 0.50, -mainD / 2 + 0.05] }));

  // --- drawer pedestal ------------------------------------------------------
  if (ctx.variant === 0) {
    const pw = 0.4;
    const ph = 0.62;
    const pd = 0.58;
    const px = -0.42;
    const pz = 0.02;
    g.add(mesh(cbox(pw, ph, pd, 0.014), MAT.pedestal, { pos: [px, ph / 2, pz] }));
    for (let i = 0; i < 3; i++) {
      const y = 0.13 + i * 0.19;
      g.add(mesh(sbox(pw - 0.05, 0.15, 0.018), MAT.pedestal, { pos: [px, y, pz + pd / 2 + 0.004] }));
      g.add(mesh(sbox(0.15, 0.018, 0.02), MAT.chrome, { pos: [px, y + 0.05, pz + pd / 2 + 0.018] }));
    }
    collide(ctx, [pw, ph, pd], [px - cx, ph / 2, pz - cz]);
  }

  // Desk body collider: the top slab plus the volume under it (you can't ride through it).
  collide(ctx, [mainW, DESK_TOP_Y, mainD], [0 - cx, DESK_TOP_Y / 2, 0 - cz]);
  if (ctx.variant === 0) collide(ctx, [retW, DESK_TOP_Y, retD], [retX - cx, DESK_TOP_Y / 2, retZ - cz]);

  // Where you may legally put a mug. Local, post-centring, so callers never have to
  // rediscover the L-shape's offset. The user sits at +Z looking down -Z.
  ctx.root.userData.deskSurface = {
    y: DESK_TOP_Y,
    main: { minX: -mainW / 2 - cx, maxX: mainW / 2 - cx, minZ: -mainD / 2 - cz, maxZ: mainD / 2 - cz },
    return: { minX: retX - retW / 2 - cx, maxX: retX + retW / 2 - cx, minZ: retZ - retD / 2 - cz, maxZ: retZ + retD / 2 - cz },
  };

  return finish(ctx, o, { size: [W, DESK_TOP_Y, D], offset: [0, DESK_TOP_Y / 2, 0] });
}

// ---------------------------------------------------------------------------
// CUBICLE WALL  —  fabric panel, light laminate cap rail (this is the grind edge)
// variant 0: 200 tris · variant 1: 112 tris · variant 2: 44 tris
// ---------------------------------------------------------------------------

const CUBE_WALL_H = 1.32;   // default fabric panel height
const CUBE_CAP_H = 0.08;    // cap rail thickness
const CUBE_WALL_T = 0.075;  // panel thickness
export const CUBE_TOP = CUBE_WALL_H + CUBE_CAP_H; // 1.40 — default grind height

/** The three panel heights a real office floorplate mixes. Varying these is what stops the
 *  cubicle field reading as a machine-regular lattice from the establishing shot. */
export const PANEL_HEIGHTS: readonly number[] = [1.02, 1.32, 1.32, 1.60];

export interface CubicleWallOptions extends PropOptions {
  /** Fabric panel height. Grind edge lands at height + CUBE_CAP_H. */
  height?: number;
  /** Per-pod fabric tint (see POD_FABRIC_TINTS). Applied to the fabric only, never the cap. */
  fabricTint?: number;
}

export function makeCubicleWall(lengthMetres: number, o?: CubicleWallOptions): THREE.Group {
  const ctx = begin('cubicleWall', o, 23);
  const L = Math.max(0.3, lengthMetres);
  const uv: [number, number] = [Math.max(1, Math.round(L / 1.6)), 1];
  const wallH = o?.height ?? CUBE_WALL_H;
  const top = wallH + CUBE_CAP_H;
  const fabric: MatRef = o?.fabricTint ? ['cubicleFabric', { color: o.fabricTint }] : MAT.panelFabric;

  // Fabric panel
  ctx.root.add(
    mesh(cbox(L, wallH, CUBE_WALL_T, 0.012, uv), fabric, {
      pos: [0, wallH / 2, 0],
    }),
  );

  // Cap rail — deliberately wider than the panel so it overhangs and reads as a lip, and
  // deliberately a low-roughness laminate so the grind sparks have something to bounce off.
  ctx.root.add(
    mesh(cbox(L + 0.02, CUBE_CAP_H, CUBE_WALL_T + 0.05, 0.02, uv), MAT.panelCap, {
      pos: [0, wallH + CUBE_CAP_H / 2, 0],
    }),
  );

  if (ctx.variant === 0) {
    // End posts + feet: what stops the wall reading as a floating slab.
    for (const s of [-1, 1]) {
      ctx.root.add(
        mesh(cbox(0.055, wallH, CUBE_WALL_T + 0.03, 0.012), MAT.pedestal, {
          pos: [s * (L / 2 - 0.028), wallH / 2, 0],
        }),
      );
      ctx.root.add(
        mesh(sbox(0.09, 0.035, 0.34), MAT.deskFrame, {
          pos: [s * (L / 2 - 0.09), 0.0175, 0],
        }),
      );
    }
  } else if (ctx.variant === 1) {
    for (const s of [-1, 1]) {
      ctx.root.add(mesh(sbox(0.055, wallH, CUBE_WALL_T + 0.03), MAT.pedestal, {
        pos: [s * (L / 2 - 0.028), wallH / 2, 0],
      }));
    }
  }

  ctx.grinds.push({ start: [-L / 2, top, 0], end: [L / 2, top, 0] });
  collide(ctx, [L, top, CUBE_WALL_T + 0.05], [0, top / 2, 0]);

  return finish(ctx, o, { size: [L, top, CUBE_WALL_T + 0.05], offset: [0, top / 2, 0] });
}

// ---------------------------------------------------------------------------
// MONITOR  —  chunky bezel, glowing screen, stalk + foot
// variant 0: 146 tris · variant 1: 102 tris · variant 2: 46 tris
// ---------------------------------------------------------------------------

export function makeMonitor(o?: PropOptions): THREE.Group {
  const ctx = begin('monitor', o, 31);
  const r = ctx.rng;

  const w = 0.52;
  const h = 0.36;
  const tilt = -0.13;
  const baseH = 0.028;
  const stalkH = 0.17;
  const screenY = baseH + stalkH + h / 2;

  const head = new THREE.Group();
  head.position.set(0, screenY, 0);
  head.rotation.x = tilt;
  ctx.root.add(head);

  // Screen tint is picked from a fixed palette and the intensity is FIXED, not randomised:
  // every randomised material parameter is a new cache entry and therefore a new draw call.
  // Four tints across the whole level is four draw calls; four tints times a random
  // intensity would be one draw call per monitor.
  const screenMat = MaterialLibrary.get('screenOn', {
    emissive: SCREEN_TINTS[r.int(0, SCREEN_TINTS.length - 1)],
  });

  if (ctx.variant >= 2) {
    head.add(mesh(sbox(w, h, 0.05), MAT.plastic));
    head.add(mesh(quad(w - 0.05, h - 0.05), screenMat, { pos: [0, 0, 0.026], cast: false }));
  } else {
    head.add(mesh(cbox(w, h, 0.045, 0.01), MAT.plastic));
    head.add(mesh(quad(w - 0.055, h - 0.055), screenMat, { pos: [0, 0, 0.024], cast: false }));
    if (ctx.variant === 0) {
      // Shallow CRT-ish rear bulge — the refs' monitors are deep, not thin panels.
      head.add(mesh(cbox(w - 0.12, h - 0.1, 0.13, 0.02), MAT.plastic, { pos: [0, -0.01, -0.086] }));
    }
  }

  // stalk + foot
  ctx.root.add(mesh(sbox(0.055, stalkH, 0.05), MAT.plastic, { pos: [0, baseH + stalkH / 2, -0.02] }));
  ctx.root.add(
    mesh(ctx.variant === 0 ? cbox(0.24, baseH, 0.17, 0.008) : sbox(0.24, baseH, 0.17), MAT.plastic, {
      pos: [0, baseH / 2, -0.01],
    }),
  );

  const totalH = baseH + stalkH + h;
  collide(ctx, [w, totalH, 0.2], [0, totalH / 2, 0]);
  return finish(ctx, o, { size: [w, totalH, 0.22], offset: [0, totalH / 2, 0] });
}

// ---------------------------------------------------------------------------
// KEYBOARD + MOUSE
// variant 0: 148 tris · variant 1+: 68 tris
// ---------------------------------------------------------------------------

export function makeKeyboardMouse(o?: PropOptions): THREE.Group {
  const ctx = begin('keyboardMouse', o, 43);

  const kw = 0.44;
  const kd = 0.15;
  const kh = 0.022;

  ctx.root.add(
    mesh(ctx.variant === 0 ? cbox(kw, kh, kd, 0.006) : sbox(kw, kh, kd), MAT.plastic, {
      pos: [0, kh / 2, 0],
      rot: [-0.05, 0, 0],
    }),
  );

  // Key field: suggested with a recessed slab plus row bars rather than 100 key boxes.
  ctx.root.add(mesh(sbox(kw - 0.03, 0.006, kd - 0.03), MAT.plasticLight, { pos: [0, kh, 0], rot: [-0.05, 0, 0] }));
  if (ctx.variant === 0) {
    for (let i = 0; i < 4; i++) {
      const z = -kd / 2 + 0.032 + i * 0.028;
      ctx.root.add(
        mesh(sbox(kw - 0.05, 0.007, 0.018), MAT.plastic, { pos: [0, kh + 0.004, z], rot: [-0.05, 0, 0], receive: false }),
      );
    }
  }

  // Mouse
  ctx.root.add(
    mesh(ctx.variant === 0 ? cbox(0.062, 0.03, 0.105, 0.014) : sbox(0.062, 0.03, 0.105), MAT.plastic, {
      pos: [kw / 2 + 0.09, 0.015, 0.01],
    }),
  );

  return finish(ctx, o, { size: [kw + 0.24, 0.05, kd], offset: [0.06, 0.025, 0] });
}

// ---------------------------------------------------------------------------
// MUG  —  ceramic body, coffee surface, handle
// 98 tris (variant 0), 50 tris (variant 1+)
// ---------------------------------------------------------------------------

const MUG_TINTS: readonly number[] = [0xf2f0ec, 0xd8574a, 0x4f79b5, 0xe8dcc0];

export function makeMug(o?: PropOptions): THREE.Group {
  const ctx = begin('mug', o, 57);
  const r = ctx.rng;
  // Colour ONLY — `familyKey()` folds a pure tint into a vertex attribute, so four mug colours
  // are free. The roughness override that used to sit here was not: it forked the glazed-ceramic
  // family and cost a draw call in the office batch and in every smashable mug.
  const body = MaterialLibrary.get('whiteboard', {
    color: MUG_TINTS[r.int(0, MUG_TINTS.length - 1)],
  });

  const rad = 0.042;
  const h = 0.095;
  ctx.root.add(mesh(cyl(rad, rad * 0.92, h, 10), body, { pos: [0, h / 2, 0] }));
  ctx.root.add(
    mesh(disc(rad - 0.006, 10), mat(['darkPlastic', { color: 0x7a5334 }]), {
      pos: [0, h - 0.012, 0],
      cast: false,
    }),
  );
  if (ctx.variant === 0) {
    ctx.root.add(mesh(ring(0.028, 0.008, 3, 6), body, { pos: [rad + 0.014, h * 0.58, 0], rot: [0, Math.PI / 2, 0] }));
  }

  return finish(ctx, o, { size: [rad * 2.4, h, rad * 2], offset: [0, h / 2, 0] });
}

// ---------------------------------------------------------------------------
// POTTED PLANT  —  terracotta pot, soil, faceted succulent blobs
// variant 0: ~128 tris · variant 1+: ~68 tris
// ---------------------------------------------------------------------------

export function makePottedPlant(o?: PropOptions): THREE.Group {
  const ctx = begin('pottedPlant', o, 61);
  const r = ctx.rng;

  const big = ctx.variant === 0 && r.chance(0.35);
  const s = big ? 1.9 : 1.0;
  const potH = 0.13 * s;
  const potR = 0.105 * s;

  ctx.root.add(mesh(cyl(potR, potR * 0.74, potH, 8), MAT.pot, { pos: [0, potH / 2, 0] }));
  if (ctx.variant === 0) {
    ctx.root.add(mesh(cyl(potR * 1.06, potR * 1.06, 0.022 * s, 8), MAT.pot, { pos: [0, potH - 0.011 * s, 0] }));
  }
  ctx.root.add(
    mesh(disc(potR * 0.92, 8), MaterialLibrary.get('darkPlastic', { color: 0x6b5340 }), {
      pos: [0, potH - 0.03 * s, 0],
      cast: false,
    }),
  );

  const leaves = ctx.variant === 0 ? (big ? 5 : 4) : 2;
  for (let i = 0; i < leaves; i++) {
    const a = (i / leaves) * Math.PI * 2 + r.range(-0.3, 0.3);
    const rad = r.range(0.035, 0.062) * s;
    const dist = i === 0 ? 0 : r.range(0.03, 0.062) * s;
    const m = mesh(blob(rad), MAT.plant, {
      pos: [Math.cos(a) * dist, potH + r.range(0.02, 0.075) * s, Math.sin(a) * dist],
      receive: false,
    });
    m.scale.set(1, r.range(1.15, 1.7), 1);
    m.rotation.set(r.range(-0.4, 0.4), a, r.range(-0.4, 0.4));
    ctx.root.add(m);
  }

  const totalH = potH + 0.18 * s;
  return finish(ctx, o, { size: [potR * 2.2, totalH, potR * 2.2], offset: [0, totalH / 2, 0] });
}

// ---------------------------------------------------------------------------
// FILING CABINET  —  beige four-drawer, chrome pulls, label holders
// variant 0: 198 tris · variant 1: 92 tris · variant 2: 44 tris
// ---------------------------------------------------------------------------

export function makeFilingCabinet(o?: PropOptions): THREE.Group {
  const ctx = begin('filingCabinet', o, 71);
  const r = ctx.rng;

  const w = 0.46;
  const d = 0.62;
  const drawers = ctx.variant === 0 ? r.int(3, 4) : 3;
  const drawerH = 0.32;
  const h = drawers * drawerH + 0.1;

  const body: MatRef = o?.accent
    ? ACCENT_BODIES[r.int(0, ACCENT_BODIES.length - 1)]
    : r.chance(0.55)
      ? MAT.cabinetBeige
      : MAT.cabinetGrey;
  ctx.root.add(mesh(cbox(w, h, d, 0.014), body, { pos: [0, h / 2, 0] }));

  if (ctx.variant < 2) {
    for (let i = 0; i < drawers; i++) {
      const y = 0.06 + drawerH / 2 + i * drawerH;
      ctx.root.add(mesh(sbox(w - 0.04, drawerH - 0.02, 0.016), body, { pos: [0, y, d / 2 + 0.004] }));
      ctx.root.add(mesh(sbox(0.17, 0.022, 0.024), MAT.chrome, { pos: [0, y + 0.075, d / 2 + 0.018] }));
      if (ctx.variant === 0) {
        ctx.root.add(mesh(sbox(0.11, 0.035, 0.008), MAT.paper, { pos: [0, y - 0.055, d / 2 + 0.014], cast: false }));
      }
    }
    // toe kick
    ctx.root.add(mesh(sbox(w - 0.06, 0.055, d - 0.04), MAT.pedestal, { pos: [0, 0.028, -0.01] }));
  }

  collide(ctx, [w, h, d], [0, h / 2, 0]);
  return finish(ctx, o, { size: [w, h, d], offset: [0, h / 2, 0] });
}

// ---------------------------------------------------------------------------
// CARDBOARD BOX  —  closed with tape, or open with splayed flaps
// variant 0: ~92 tris · variant 1+: 46 tris
// ---------------------------------------------------------------------------

export function makeCardboardBox(o?: PropOptions): THREE.Group {
  const ctx = begin('cardboardBox', o, 83);
  const r = ctx.rng;

  const w = r.range(0.42, 0.58);
  const d = r.range(0.38, 0.5);
  const h = r.range(0.3, 0.46);
  const open = ctx.variant === 0 && r.chance(0.45);

  ctx.root.add(mesh(cbox(w, h, d, 0.012), MAT.cardboard, { pos: [0, h / 2, 0] }));

  if (open) {
    // Four flaps folded outward — reads instantly as "someone is moving out".
    const fl = 0.19;
    const tilt = 0.95;
    ctx.root.add(mesh(sbox(w, 0.012, fl), MAT.cardboard, { pos: [0, h + 0.07, d / 2 + 0.05], rot: [-tilt, 0, 0] }));
    ctx.root.add(mesh(sbox(w, 0.012, fl), MAT.cardboard, { pos: [0, h + 0.07, -d / 2 - 0.05], rot: [tilt, 0, 0] }));
    ctx.root.add(mesh(sbox(fl, 0.012, d), MAT.cardboard, { pos: [w / 2 + 0.05, h + 0.07, 0], rot: [0, 0, tilt] }));
    ctx.root.add(mesh(sbox(fl, 0.012, d), MAT.cardboard, { pos: [-w / 2 - 0.05, h + 0.07, 0], rot: [0, 0, -tilt] }));
    ctx.root.add(mesh(quad(w - 0.06, d - 0.06), MAT.paper, { pos: [0, h - 0.01, 0], rot: [-Math.PI / 2, 0, 0], cast: false }));
  } else {
    // Packing tape down the seam.
    ctx.root.add(
      mesh(quad(0.075, d - 0.02), mat(PAPER(0xd9c69b)), {
        pos: [0, h + 0.002, 0],
        rot: [-Math.PI / 2, 0, 0],
        cast: false,
      }),
    );
  }

  collide(ctx, [w, h, d], [0, h / 2, 0]);
  return finish(ctx, o, { size: [w, h + (open ? 0.16 : 0), d], offset: [0, h / 2, 0] });
}

// ---------------------------------------------------------------------------
// WATER COOLER  —  moulded body, inverted glass jug, taps, drip tray
// variant 0: ~168 tris
// ---------------------------------------------------------------------------

export function makeWaterCooler(o?: PropOptions): THREE.Group {
  const ctx = begin('waterCooler', o, 97);

  const bw = 0.34;
  const bh = 0.98;
  const bd = 0.34;

  ctx.root.add(mesh(cbox(bw, bh, bd, 0.018), MAT.applianceGrey, { pos: [0, bh / 2, 0] }));
  // recessed dispensing alcove
  ctx.root.add(mesh(sbox(bw - 0.12, 0.24, 0.05), MAT.plastic, { pos: [0, 0.6, bd / 2 - 0.02] }));
  for (const s of [-1, 1]) {
    ctx.root.add(mesh(sbox(0.05, 0.05, 0.08), s < 0 ? MAT.plastic : MAT.plasticLight, { pos: [s * 0.07, 0.72, bd / 2 + 0.005] }));
  }
  ctx.root.add(mesh(sbox(bw - 0.1, 0.02, 0.09), MAT.chrome, { pos: [0, 0.5, bd / 2 + 0.01] }));

  if (ctx.variant < 2) {
    const jugH = 0.42;
    // No roughness override: the library glass is already 0.05, and a 0.06 fork bought a
    // whole extra draw call in every water cooler in the level.
    const water = MaterialLibrary.get('glass', { color: 0x9fd2e2 });
    const jug = mesh(cyl(0.155, 0.105, jugH, 10), water, { pos: [0, bh + jugH / 2 - 0.04, 0], receive: false });
    jug.renderOrder = 1;
    ctx.root.add(jug);
    ctx.root.add(mesh(cyl(0.062, 0.062, 0.06, 8), water, { pos: [0, bh - 0.05, 0], receive: false }));
    ctx.root.add(mesh(cyl(0.09, 0.09, 0.03, 8), MAT.plasticLight, { pos: [0, bh + 0.005, 0] }));
  }

  const total = bh + 0.42;
  collide(ctx, [bw, bh, bd], [0, bh / 2, 0]);
  return finish(ctx, o, { size: [0.34, total, 0.34], offset: [0, total / 2, 0] });
}

// ---------------------------------------------------------------------------
// PRINTER  —  the big shared workgroup unit from the refs
// variant 0: ~160 tris
// ---------------------------------------------------------------------------

export function makePrinter(o?: PropOptions): THREE.Group {
  const ctx = begin('printer', o, 103);

  const w = 0.62;
  const h = 0.44;
  const d = 0.54;

  ctx.root.add(mesh(cbox(w, h, d, 0.016), MAT.applianceGrey, { pos: [0, h / 2, 0] }));
  ctx.root.add(mesh(cbox(w - 0.06, 0.07, d - 0.08, 0.014), MAT.plastic, { pos: [0, h + 0.035, -0.01] }));
  // output slot + a half-printed sheet
  ctx.root.add(mesh(sbox(w - 0.14, 0.03, 0.05), MAT.plastic, { pos: [0, h - 0.09, d / 2 + 0.002] }));
  ctx.root.add(mesh(quad(0.21, 0.16), MAT.paper, { pos: [0, h - 0.075, d / 2 + 0.09], rot: [-1.25, 0, 0], cast: false }));

  if (ctx.variant === 0) {
    // paper drawer + control panel with a live LCD
    ctx.root.add(mesh(sbox(w - 0.08, 0.09, 0.02), MAT.plasticLight, { pos: [0, 0.13, d / 2 + 0.006] }));
    ctx.root.add(mesh(sbox(0.2, 0.014, 0.02), MAT.chrome, { pos: [0, 0.175, d / 2 + 0.014] }));
    ctx.root.add(mesh(sbox(0.2, 0.02, 0.13), MAT.plastic, { pos: [0.16, h + 0.075, d / 2 - 0.13], rot: [-0.35, 0, 0] }));
    ctx.root.add(
      mesh(quad(0.12, 0.055), MaterialLibrary.get('screenOn', { emissive: SCREEN_TINTS[1] }), {
        pos: [0.16, h + 0.09, d / 2 - 0.115],
        rot: [-1.92, 0, 0],
        cast: false,
      }),
    );
    // stack of paper on top
    ctx.root.add(mesh(sbox(0.21, 0.03, 0.29), MAT.paper, { pos: [-0.16, h + 0.085, 0.05], rot: [0, 0.14, 0] }));
  }

  const total = h + 0.11;
  collide(ctx, [w, total, d], [0, total / 2, 0]);
  return finish(ctx, o, { size: [w, total, d], offset: [0, total / 2, 0] });
}

// ---------------------------------------------------------------------------
// CEILING TILE GRID  —  one plane of tiles + two instanced T-bar runs
// tris: 2 + 12 * (bars). A 40×40 m ceiling is 3 draw calls, ~800 tris.
// NOTE: this is the ONLY builder whose origin is the ceiling plane itself (y = 0),
// so place it at the ceiling height. Everything else has its base at y = 0.
// ---------------------------------------------------------------------------

const TILE = 1.22; // 4-foot ceiling module, the real-world dimension

export function makeCeilingTileGrid(width: number, depth: number, o?: PropOptions): THREE.Group {
  const ctx = begin('ceilingTileGrid', o, 109);
  ctx.root.userData.mount = 'ceiling';
  const nx = Math.max(1, Math.round(width / TILE));
  const nz = Math.max(1, Math.round(depth / TILE));

  const tiles = mesh(quad(width, depth), MaterialLibrary.get('ceilingTile', { repeat: [nx, nz] }), {
    rot: [Math.PI / 2, 0, 0],
    cast: false,
  });
  tiles.position.y = -0.02;
  ctx.root.add(tiles);

  if (ctx.variant < 2) {
    // MAIN RUNNERS ONLY, on a 2-tile pitch.
    //
    // A 4 cm bar on every 1.22 m module converges into sub-pixel 1 px dark lines toward the
    // vanishing point and shimmers — that moire was the single worst aliasing artifact in the
    // gameplay camera. The cross-tee pattern belongs in the ceilingTile map (which carries it);
    // what needs to exist as geometry is the primary runner grid, which is half as dense and
    // deep enough to hold a shaded face. Halving the count also halves the instance cost.
    const step = 2;
    const barsX = Math.floor(nx / step);
    const barsZ = Math.floor(nz / step);
    // ONE InstancedMesh FOR BOTH AXES. A run along X and a run along Z are the same bar seen
    // from two directions, so they share a unit-length bar geometry and differ only by an
    // instance matrix (scale along the run, quarter-turn for the cross runners). Two instanced
    // meshes were two draw calls in the ceiling batch and again in the depth prepass; this is
    // one, for the whole suspended grid of a 46 m plate.
    const barMat = mat(['ceilingGrid', { repeat: [4, 1] }]);
    const bars = new THREE.InstancedMesh(sbox(1, 0.05, 0.055), barMat, barsX + barsZ + 2);
    bars.castShadow = false;
    bars.receiveShadow = true;

    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const sc = new THREE.Vector3();
    const acrossZ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);
    let k = 0;
    for (let i = 0; i <= barsX; i++) {
      p.set(-width / 2 + (i * width) / barsX, 0, 0);
      sc.set(depth, 1, 1);
      m.compose(p, acrossZ, sc);
      bars.setMatrixAt(k++, m);
    }
    q.identity();
    for (let i = 0; i <= barsZ; i++) {
      p.set(0, 0, -depth / 2 + (i * depth) / barsZ);
      sc.set(width, 1, 1);
      m.compose(p, q, sc);
      bars.setMatrixAt(k++, m);
    }
    bars.instanceMatrix.needsUpdate = true;
    bars.computeBoundingSphere();
    ctx.root.add(bars);
  }

  return finish(ctx, o, { size: [width, 0.06, depth], offset: [0, 0, 0] });
}

// ---------------------------------------------------------------------------
// FLUORESCENT PANEL  —  recessed troffer. Origin at the ceiling plane, hangs down.
// 100 tris. Emits nothing by itself: see userData.lightHints.
// ---------------------------------------------------------------------------

export function makeFluorescentPanel(o?: PropOptions): THREE.Group {
  const ctx = begin('fluorescentPanel', o, 113);
  ctx.root.userData.mount = 'ceiling';

  const w = TILE - 0.05;
  const d = TILE / 2 - 0.05;

  ctx.root.add(mesh(cbox(w, 0.1, d, 0.012), MAT.applianceGrey, { pos: [0, -0.05, 0], cast: false }));
  // The diffuser sits proud of the housing so bloom sees a clean, unoccluded emissive slab.
  ctx.root.add(
    mesh(cbox(w - 0.07, 0.035, d - 0.07, 0.01), ['fluorescentDiffuser', undefined], {
      pos: [0, -0.098, 0],
      cast: false,
      receive: false,
    }),
  );
  if (ctx.variant === 0) {
    for (const s of [-1, 1]) {
      ctx.root.add(mesh(sbox(w - 0.07, 0.012, 0.02), MAT.chrome, { pos: [0, -0.078, s * (d / 2 - 0.05)], cast: false }));
    }
  }

  ctx.lights.push({ kind: 'point', offset: [0, -0.16, 0], color: 0xffeedd, intensity: 1.6, distance: 9 });
  return finish(ctx, o, { size: [w, 0.12, d], offset: [0, -0.06, 0] });
}

// ---------------------------------------------------------------------------
// PENDANT LAMP  —  the dark navy cones over the walkways in the refs.
// Origin at the ceiling plane, hangs down by `cordLength`.
// ~110 tris
// ---------------------------------------------------------------------------

export function makePendantLamp(o?: PropOptions): THREE.Group {
  const ctx = begin('pendantLamp', o, 127);
  ctx.root.userData.mount = 'ceiling';
  const r = ctx.rng;

  const cord = ctx.variant === 0 ? r.range(0.55, 1.0) : 0.7;
  const shadeH = 0.3;
  const shadeR = 0.24;

  // Canopy and cord in the SHADE's painted metal, not dark plastic. They are painted steel on
  // a real pendant, and it keeps the ceiling batch from carrying a `darkPlastic` bucket that
  // exists solely for two centimetres of cord — one draw call, every frame, forever.
  ctx.root.add(mesh(sbox(0.09, 0.03, 0.09), MAT.lampShade, { pos: [0, -0.015, 0], cast: false }));
  ctx.root.add(mesh(cyl(0.009, 0.009, cord, 4, true), MAT.lampShade, { pos: [0, -0.03 - cord / 2, 0], receive: false }));

  const topY = -0.03 - cord;
  // Outer shade
  ctx.root.add(mesh(cyl(0.055, shadeR, shadeH, 12, true), MAT.lampShade, { pos: [0, topY - shadeH / 2, 0] }));
  ctx.root.add(mesh(disc(0.055, 12), MAT.lampShade, { pos: [0, topY - 0.001, 0], cast: false }));
  // Inner reflector — warm and slightly emissive so the cone interior glows like the refs
  ctx.root.add(
    // Shade interior and bulb share ONE emissive intensity so they share one merge bucket:
    // two intensities on the same surface is two draw calls in the ceiling batch, and nothing
    // in the frame resolves the difference between a 0.55 and a 0.9 bounce inside a shade.
    mesh(cylInner(0.05, shadeR - 0.012, shadeH - 0.02, 12), ['fluorescentDiffuser', { emissiveIntensity: 0.9 }], {
      pos: [0, topY - shadeH / 2, 0],
      cast: false,
      receive: false,
    }),
  );
  // Bulb.
  //
  // This used to be emissiveIntensity 3.0 sitting at the open bottom rim of the shade, which
  // put a single unclamped white blob at a completely different exposure to every other
  // fixture in the room and gave it a huge bloom skirt in any wide shot. It is now (a) dimmer
  // than the reflector cone it sits in and (b) recessed well up inside the shade, so it only
  // reads from directly underneath — which is the only place a bulb in a shade should read.
  ctx.root.add(
    mesh(blob(0.046), ['fluorescentDiffuser', { emissiveIntensity: 0.9 }], {
      pos: [0, topY - shadeH * 0.52, 0],
      cast: false,
      receive: false,
    }),
  );

  ctx.lights.push({ kind: 'point', offset: [0, topY - shadeH - 0.05, 0], color: 0xffdaa8, intensity: 2.2, distance: 8 });
  const total = 0.03 + cord + shadeH;
  return finish(ctx, o, { size: [shadeR * 2, total, shadeR * 2], offset: [0, -total / 2, 0] });
}

// ---------------------------------------------------------------------------
// WALL CLOCK  —  faces +Z, mount it flush to a wall. ~120 tris
// ---------------------------------------------------------------------------

export function makeWallClock(o?: PropOptions): THREE.Group {
  const ctx = begin('wallClock', o, 131);
  ctx.root.userData.mount = 'wall';
  const r = ctx.rng;

  const rad = 0.17;
  const g = new THREE.Group();
  g.rotation.x = Math.PI / 2; // build in the XZ plane, stand it up
  ctx.root.add(g);

  g.add(mesh(cyl(rad, rad, 0.05, 14), MAT.plastic, { pos: [0, -0.025, 0] }));
  g.add(mesh(disc(rad - 0.018, 14), MAT.ceramic, { pos: [0, 0.001, 0], cast: false }));

  if (ctx.variant < 2) {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      g.add(
        mesh(sbox(0.016, 0.006, 0.032), MAT.plastic, {
          pos: [Math.sin(a) * (rad - 0.038), 0.006, Math.cos(a) * (rad - 0.038)],
          rot: [0, a, 0],
          cast: false,
        }),
      );
    }
    const t = r.range(0, Math.PI * 2);
    const hour = mesh(sbox(0.014, 0.006, 0.085), MAT.plastic, { pos: [0, 0.011, 0], cast: false });
    hour.rotation.y = t;
    hour.position.set(Math.sin(t) * 0.042, 0.011, Math.cos(t) * 0.042);
    g.add(hour);
    const t2 = r.range(0, Math.PI * 2);
    const min = mesh(sbox(0.011, 0.006, 0.125), MAT.plastic, { pos: [0, 0.016, 0], cast: false });
    min.rotation.y = t2;
    min.position.set(Math.sin(t2) * 0.062, 0.016, Math.cos(t2) * 0.062);
    g.add(min);
  }

  return finish(ctx, o, { size: [rad * 2, rad * 2, 0.06], offset: [0, 0, 0.03] });
}

// ---------------------------------------------------------------------------
// CORK BOARD  —  faces +Z. Frame, cork, pinned memos and sticky notes. ~120 tris
// ---------------------------------------------------------------------------

export function makeCorkBoard(o?: PropOptions): THREE.Group {
  const ctx = begin('corkBoard', o, 137);
  ctx.root.userData.mount = 'wall';
  const r = ctx.rng;

  const w = 1.15;
  const h = 0.85;

  ctx.root.add(mesh(cbox(w, h, 0.05, 0.012), MAT.wood, { pos: [0, 0, 0] }));
  ctx.root.add(mesh(sbox(w - 0.09, h - 0.09, 0.02), MAT.cork, { pos: [0, 0, 0.021], cast: false }));

  if (ctx.variant < 2) {
    const sheets = ctx.variant === 0 ? 7 : 3;
    for (let i = 0; i < sheets; i++) {
      const sticky = r.chance(0.45);
      const sw = sticky ? r.range(0.09, 0.12) : r.range(0.13, 0.18);
      const sh = sticky ? sw : sw * 1.35;
      const m = sticky
        ? mat(PAPER(STICKY_TINTS[r.int(0, STICKY_TINTS.length - 1)]))
        : mat(MAT.paper);
      ctx.root.add(
        mesh(quad(sw, sh), m, {
          pos: [r.range(-w / 2 + 0.14, w / 2 - 0.14), r.range(-h / 2 + 0.14, h / 2 - 0.14), 0.033],
          rot: [0, 0, r.range(-0.14, 0.14)],
          cast: false,
        }),
      );
    }
  }

  return finish(ctx, o, { size: [w, h, 0.06], offset: [0, 0, 0.03] });
}

// ---------------------------------------------------------------------------
// EXIT SIGN  —  double-sided emissive green. Ceiling- or wall-mounted. ~62 tris
// ---------------------------------------------------------------------------

export function makeExitSign(o?: PropOptions): THREE.Group {
  const ctx = begin('exitSign', o, 149);
  ctx.root.userData.mount = 'wall';

  const w = 0.42;
  const h = 0.2;
  const face = MaterialLibrary.get('fluorescentDiffuser', {
    color: 0x0e2a18,
    emissive: 0x35e07a,
    emissiveIntensity: 2.6,
  });

  ctx.root.add(mesh(cbox(w, h, 0.07, 0.012), MAT.plastic, { pos: [0, 0, 0], cast: false }));
  for (const s of [-1, 1]) {
    ctx.root.add(
      mesh(quad(w - 0.06, h - 0.05), face, {
        pos: [0, 0, s * 0.037],
        rot: [0, s > 0 ? 0 : Math.PI, 0],
        cast: false,
        receive: false,
      }),
    );
  }
  if (ctx.variant === 0) {
    ctx.root.add(mesh(sbox(0.05, 0.1, 0.03), MAT.chrome, { pos: [0, h / 2 + 0.05, 0], cast: false }));
  }

  ctx.lights.push({ kind: 'point', offset: [0, -0.06, 0], color: 0x35e07a, intensity: 0.8, distance: 4 });
  return finish(ctx, o, { size: [w, h, 0.08], offset: [0, 0, 0] });
}

// ---------------------------------------------------------------------------
// TRASH CAN  —  tapered bin, rim, crumpled paper. ~92 tris
// ---------------------------------------------------------------------------

export function makeTrashCan(o?: PropOptions): THREE.Group {
  const ctx = begin('trashCan', o, 151);
  const r = ctx.rng;

  const h = 0.4;
  const shell: MatRef = o?.accent ? MAT.accentTeal : MAT.binDark;
  ctx.root.add(mesh(cyl(0.155, 0.115, h, 10, true), shell, { pos: [0, h / 2, 0] }));
  ctx.root.add(mesh(disc(0.115, 10), shell, { pos: [0, 0.004, 0], cast: false }));
  ctx.root.add(mesh(cyl(0.165, 0.165, 0.035, 10), shell, { pos: [0, h - 0.017, 0] }));

  if (ctx.variant === 0) {
    for (let i = 0; i < 2; i++) {
      const m = mesh(blob(r.range(0.045, 0.065)), MAT.paper, {
        pos: [r.range(-0.05, 0.05), h - r.range(0.03, 0.09), r.range(-0.05, 0.05)],
        receive: false,
      });
      m.rotation.set(r.range(0, 3), r.range(0, 3), r.range(0, 3));
      ctx.root.add(m);
    }
  }

  collide(ctx, [0.32, h, 0.32], [0, h / 2, 0]);
  return finish(ctx, o, { size: [0.33, h, 0.33], offset: [0, h / 2, 0] });
}

// ---------------------------------------------------------------------------
// SCATTER PAPER  —  a single InstancedMesh of A4 quads. 2 tris each, 1 draw call.
// Returns an InstancedMesh (an Object3D), per the contract.
// ---------------------------------------------------------------------------

export interface ScatterPaperOptions extends PropOptions {
  /**
   * Cluster seeds in world space. Paper does not fall uniformly across a 50 m floorplate —
   * it piles where it was dropped: at the base of a cubicle run, at an aisle corner, at the
   * foot of a ramp. Supply seeds and the sheets are drawn in a 1.2 m disc around each.
   * Omit and the old uniform scatter is used (kept for other levels).
   */
  clusters?: readonly { x: number; z: number; radius?: number }[];
}

/**
 * A single sheet of A4 with a shallow S-bend baked into it.
 *
 * A flat 2-triangle quad lit by a near-vertical key is a constant-value white rectangle with
 * no contact shadow — which is exactly why 220 of them read as broken projected light decals
 * rather than as paperwork. The bend gives every sheet two tonal values and a lifted corner
 * that catches the key differently, and the geometry is thick enough in Z to throw a real
 * contact shadow.
 */
function paperSheet(): THREE.BufferGeometry {
  return cached('paperSheet', () => {
    const g = new THREE.PlaneGeometry(0.21, 0.297, 3, 3);
    const pos = g.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      // ±8 mm of curl: one axis sine, the other a lifted-corner tilt.
      pos.setZ(i, Math.sin((y / 0.297) * Math.PI * 1.15) * 0.008 + (x / 0.21) * (y / 0.297) * 0.010);
    }
    pos.needsUpdate = true;
    return finalize(g, true);
  });
}

export function makeScatterPaper(
  count: number,
  areaX: number,
  areaZ: number,
  o?: ScatterPaperOptions,
): THREE.Object3D {
  const r = rngFrom(o?.seed, 163);
  const n = Math.max(0, Math.floor(count));
  const s = o?.scale ?? 1;
  const clusters = o?.clusters ?? [];

  const geo = paperSheet();
  // Tinted DOWN from the library's near-white. A sheet of copier paper on a mid-brown carpet
  // under a 3.6-intensity key clips to 255 white and out-reads the ceiling troffers; this
  // lands it a stop and a half below the cap rails, which is where paper belongs.
  const paperMat = mat(PAPER(0xc7c1b1));
  const im = new THREE.InstancedMesh(geo, paperMat, Math.max(1, n));
  im.name = 'scatterPaper';
  // A sheet with a visible contact shadow stops reading as a decal. This is the single
  // cheapest fix for the loudest artifact in the gameplay camera.
  im.castShadow = true;
  im.receiveShadow = true;
  im.frustumCulled = true;

  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const sc = new THREE.Vector3();

  for (let i = 0; i < n; i++) {
    // Mostly flat on the floor, with a couple of degrees of curl so they don't read as decals.
    //
    // ORDER MATTERS. three's default 'XYZ' Euler composes as RX·RY·RZ, so the LAST angle is
    // applied to the vector FIRST. The in-plane spin therefore has to go in Z (spin the quad
    // in its own plane) and the lay-flat in X. Putting the spin in Y stands every sheet on
    // its edge — which is exactly what the first version of this function did.
    e.set(-Math.PI / 2 + r.range(-0.10, 0.10), r.range(-0.10, 0.10), r.range(0, Math.PI * 2), 'XYZ');
    q.setFromEuler(e);

    if (clusters.length) {
      const c = clusters[i % clusters.length];
      const rad = (c.radius ?? 1.2) * Math.sqrt(r());
      const a = r.range(0, Math.PI * 2);
      p.set(c.x + Math.cos(a) * rad, 0.005 + r.range(0, 0.008), c.z + Math.sin(a) * rad);
    } else {
      p.set(r.range(-areaX / 2, areaX / 2), 0.005 + r.range(0, 0.008), r.range(-areaZ / 2, areaZ / 2));
    }

    sc.setScalar(r.range(0.85, 1.15) * s);
    m.compose(p, q, sc);
    im.setMatrixAt(i, m);
  }
  if (n === 0) im.count = 0;
  im.instanceMatrix.needsUpdate = true;
  im.computeBoundingSphere();

  im.userData.collider = { type: 'none', size: [0, 0, 0] };
  im.userData.triangles = 18 * n;
  return im;
}

// ---------------------------------------------------------------------------
// PHONE  —  small but it is the detail that sells a desk. ~80 tris
// (internal: shipped as part of the pod rather than as its own contract entry)
// ---------------------------------------------------------------------------

function makeDeskPhone(): THREE.Group {
  const g = new THREE.Group();
  g.add(mesh(cbox(0.19, 0.045, 0.21, 0.01), MAT.plastic, { pos: [0, 0.022, 0], rot: [-0.12, 0, 0] }));
  g.add(mesh(sbox(0.055, 0.04, 0.2), MAT.plastic, { pos: [-0.08, 0.062, 0] }));
  g.add(mesh(sbox(0.05, 0.032, 0.062), MAT.plastic, { pos: [-0.08, 0.088, 0.07] }));
  g.add(mesh(sbox(0.05, 0.032, 0.062), MAT.plastic, { pos: [-0.08, 0.088, -0.07] }));
  g.add(mesh(sbox(0.09, 0.006, 0.075), MAT.plasticLight, { pos: [0.035, 0.048, 0.02], cast: false }));
  return g;
}

// ---------------------------------------------------------------------------
// TASK CHAIR  —  THE PROP THE BUILD WAS MISSING ENTIRELY.
//
// Every office reference is wall-to-wall task chairs: they are the darkest objects in the
// room, they break the horizontal of the desk line, and a KNOCKED-OVER one is the single
// cheapest way to say "something just happened here" — which is the entire premise of a game
// about escaping the SEC on an office chair. A floorplate of desks with no chairs reads as a
// furniture showroom before delivery, which is precisely what the panel said.
//
// variant 0: ~230 tris (hero) · variant 1: ~140 · variant 2: ~50 (silhouette)
// ---------------------------------------------------------------------------

export interface DeskChairOptions extends PropOptions {
  /** Lying on its side with the casters out. Staged in aisles and in chaotic pods. */
  knocked?: boolean;
  /** Seat/back mesh tint. Defaults to the house charcoal-navy. */
  tint?: number;
  /** Yaw of the seat relative to the base — a chair nobody pushed in. */
  swivel?: number;
}

export function makeDeskChair(o?: DeskChairOptions): THREE.Group {
  const ctx = begin('deskChair', o, 211);
  const r = ctx.rng;
  const lod = ctx.variant;
  const seatY = 0.46;

  // Everything hangs off `body` so the knocked-over pose is one transform, not a re-author.
  const body = new THREE.Group();
  ctx.root.add(body);

  const meshMat: MatRef = o?.tint ? ['cubicleFabric', { color: o.tint }] : MAT.chairMesh;

  // --- five-star base -------------------------------------------------------
  const spokes = lod >= 2 ? 0 : 5;
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2 + 0.35;
    body.add(
      mesh(cbox(0.32, 0.05, 0.08, 0.012), MAT.chairShell, {
        pos: [Math.cos(a) * 0.17, 0.085, Math.sin(a) * 0.17],
        rot: [0, -a, 0],
      }),
    );
    if (lod === 0) {
      body.add(
        mesh(blob(0.036), MAT.plastic, {
          pos: [Math.cos(a) * 0.315, 0.04, Math.sin(a) * 0.315],
          cast: false,
        }),
      );
    }
  }

  // --- gas lift -------------------------------------------------------------
  body.add(mesh(cyl(0.036, 0.055, seatY - 0.11, 8), MAT.chairShell, { pos: [0, 0.11 + (seatY - 0.11) / 2, 0] }));
  if (lod === 0) body.add(mesh(cyl(0.046, 0.046, 0.06, 8), MAT.chrome, { pos: [0, seatY - 0.10, 0], cast: false }));

  // --- seat + back ----------------------------------------------------------
  // A sub-group so `swivel` turns the seat without turning the base, which is what a chair
  // somebody stood up out of actually looks like.
  const top = new THREE.Group();
  top.rotation.y = o?.swivel ?? r.range(-0.6, 0.6);
  top.position.y = seatY;
  body.add(top);

  top.add(mesh(cbox(0.47, 0.055, 0.45, 0.022), MAT.chairShell, { pos: [0, -0.03, 0] }));
  top.add(mesh(cbox(0.44, 0.075, 0.42, 0.03), meshMat, { pos: [0, 0.03, 0] }));

  const back = new THREE.Group();
  back.position.set(0, 0.06, -0.20);
  back.rotation.x = -0.20;
  top.add(back);
  back.add(mesh(cbox(0.075, 0.24, 0.075, 0.02), MAT.chairShell, { pos: [0, 0.11, 0.01] }));
  back.add(mesh(cbox(0.43, 0.46, 0.07, 0.03), meshMat, { pos: [0, 0.42, -0.005] }));
  if (lod === 0) {
    // Lumbar bar: the one bit of a task chair that reads at 10 m.
    back.add(mesh(cbox(0.45, 0.05, 0.09, 0.018), MAT.chairShell, { pos: [0, 0.24, -0.01], cast: false }));
  }

  // --- armrests -------------------------------------------------------------
  if (lod === 0) {
    for (const s of [-1, 1]) {
      top.add(mesh(cbox(0.05, 0.19, 0.05, 0.014), MAT.chairShell, { pos: [s * 0.255, 0.14, -0.06] }));
      top.add(mesh(cbox(0.07, 0.045, 0.26, 0.018), MAT.plastic, { pos: [s * 0.255, 0.25, 0.0] }));
    }
  }

  // --- knocked over ---------------------------------------------------------
  if (o?.knocked) {
    const dir = r.chance(0.5) ? 1 : -1;
    body.rotation.set(0, r.range(0, Math.PI * 2), dir * (Math.PI / 2 + r.range(-0.22, 0.22)), 'YXZ');
    body.position.y = 0.29;
    collide(ctx, [0.72, 0.5, 0.72], [0, 0.25, 0]);
    return finish(ctx, o, { size: [0.72, 0.5, 0.72], offset: [0, 0.25, 0] });
  }

  collide(ctx, [0.5, 0.44, 0.5], [0, 0.24, 0]);
  collide(ctx, [0.5, 0.5, 0.16], [0, 0.72, -0.19]);
  return finish(ctx, o, { size: [0.62, 1.05, 0.62], offset: [0, 0.52, 0] });
}

// ---------------------------------------------------------------------------
// DESK PAPERWORK  —  stacked trays, a leaning manila pile, an open drawer.
// Small props, but they are what separates "a desk" from "somebody's desk".
// ---------------------------------------------------------------------------

const FOLDER_TINTS: readonly number[] = [0xd8b878, 0xcfa96a, 0xdcc79a, 0xc98f57];

/** Two stacking letter trays with paper in them. ~70 tris. */
export function makePaperTray(o?: PropOptions): THREE.Group {
  const ctx = begin('paperTray', o, 223);
  const r = ctx.rng;
  const tiers = r.int(1, 3);
  for (let i = 0; i < tiers; i++) {
    const y = i * 0.075;
    ctx.root.add(mesh(sbox(0.30, 0.012, 0.24), MAT.plasticLight, { pos: [0, y + 0.006, 0] }));
    for (const s of [-1, 1]) {
      ctx.root.add(mesh(sbox(0.012, 0.062, 0.24), MAT.plasticLight, { pos: [s * 0.145, y + 0.037, 0], cast: false }));
    }
    if (r.chance(0.75)) {
      ctx.root.add(
        mesh(sbox(0.26, 0.022, 0.2), MAT.paper, { pos: [r.range(-0.012, 0.012), y + 0.023, r.range(-0.01, 0.01)], cast: false }),
      );
    }
  }
  const h = tiers * 0.075 + 0.02;
  collide(ctx, [0.3, h, 0.24], [0, h / 2, 0]);
  return finish(ctx, o, { size: [0.3, h, 0.24], offset: [0, h / 2, 0] });
}

/** A leaning stack of manila folders. Warm chroma on a cool desk. ~40 tris. */
export function makeFolderStack(o?: PropOptions): THREE.Group {
  const ctx = begin('folderStack', o, 227);
  const r = ctx.rng;
  const n = r.int(3, 7);
  let y = 0;
  for (let i = 0; i < n; i++) {
    const t = 0.016 + r.range(0, 0.01);
    ctx.root.add(
      mesh(sbox(0.235, t, 0.31), PAPER(FOLDER_TINTS[r.int(0, FOLDER_TINTS.length - 1)]), {
        pos: [r.range(-0.022, 0.022), y + t / 2, r.range(-0.02, 0.02)],
        rot: [0, r.range(-0.14, 0.14), 0],
        cast: i === n - 1,
      }),
    );
    y += t;
  }
  collide(ctx, [0.25, y, 0.32], [0, y / 2, 0]);
  return finish(ctx, o, { size: [0.25, y, 0.32], offset: [0, y / 2, 0] });
}

/** A pedestal drawer left hanging open with files in it. Reads instantly as "ransacked". */
function makeOpenDrawer(seed: number): THREE.Group {
  const g = new THREE.Group();
  const r = rngFrom(seed, 229);
  const out = r.range(0.14, 0.24);
  g.add(mesh(cbox(0.36, 0.19, 0.42, 0.012), MAT.pedestal, { pos: [0, 0, out] }));
  g.add(mesh(sbox(0.32, 0.13, 0.36), PAPER(0xd3b986), { pos: [0, 0.02, out], cast: false }));
  g.add(mesh(sbox(0.14, 0.016, 0.018), MAT.chrome, { pos: [0, 0.05, out + 0.22], cast: false }));
  return g;
}

// ===========================================================================
// PLAZA ARCHITECTURE  —  the skateable furniture that fills the dead middle.
//
// A Tony Hawk plaza is not an empty floor with ramps around the edges; it is a dense island
// chain of ledges, banks and planters that you can link without ever touching flat ground.
// These are the pieces that turn the office's central intersection from a car park into a
// designed line. Both are box-collided and grind-edged, so they are honest to the physics.
// ===========================================================================

export interface LedgeOptions extends PropOptions {
  width?: number;
  depth?: number;
  height?: number;
  /** Saturated stripe down the long face. This is a chroma note, use it sparingly. */
  stripe?: number;
}

/**
 * LEDGE / MANUAL PAD — a precast plaza block with steel angle-iron on both top edges.
 * Grindable down both long sides, rideable across the top. ~120 tris.
 */
export function makeLedgeBlock(o?: LedgeOptions): THREE.Group {
  const w = o?.width ?? 3.6;
  const d = o?.depth ?? 0.9;
  const h = o?.height ?? 0.42;
  const ctx = begin('ledgeBlock', o, 233);

  ctx.root.add(mesh(cbox(w, h, d, 0.02, [Math.max(1, Math.round(w / 2)), 1]), MAT.ledgeStone, { pos: [0, h / 2, 0] }));
  // Angle iron — the grind surface, and the only bright specular on the prop.
  for (const s of [-1, 1]) {
    ctx.root.add(
      mesh(sboxUV(w + 0.02, 0.035, 0.075, Math.max(2, Math.round(w)) / 8), MAT.grindSteel, {
        pos: [0, h - 0.016, s * (d / 2 - 0.03)],
        cast: false,
      }),
    );
  }
  if (o?.stripe !== undefined) {
    for (const s of [-1, 1]) {
      ctx.root.add(mesh(quad(w - 0.1, 0.11), PAINT(o.stripe), {
        pos: [0, h * 0.42, s * (d / 2 + 0.004)],
        rot: [0, s > 0 ? 0 : Math.PI, 0],
        cast: false,
      }));
    }
  }
  // Base shadow gap: a ledge sitting flush on carpet reads as a decal.
  ctx.root.add(mesh(sbox(w - 0.12, 0.05, d - 0.12), MAT.plastic, { pos: [0, 0.025, 0], cast: false }));

  ctx.grinds.push({ start: [-w / 2, h + 0.02, d / 2 - 0.03], end: [w / 2, h + 0.02, d / 2 - 0.03] });
  ctx.grinds.push({ start: [-w / 2, h + 0.02, -d / 2 + 0.03], end: [w / 2, h + 0.02, -d / 2 + 0.03] });
  collide(ctx, [w, h, d], [0, h / 2, 0]);
  return finish(ctx, o, { size: [w, h, d], offset: [0, h / 2, 0] });
}

export interface PlanterOptions extends PropOptions {
  width?: number;
  depth?: number;
  height?: number;
}

/**
 * Oiled timber, not the desks' lacquered laminate: skated at eye level under the key light, the
 * lacquer threw a white flare off the cap of every planter in the room. (The soil below it was also
 * exactly level with the cap, and the two fought for the same pixels in a screen-door pattern.)
 */
const PLANTER_CAP: [MaterialId, MaterialOptions] = ['cardboard', { color: 0xd9b184 }];

/**
 * PLANTER LEDGE — the office-lobby planter every real plaza gets waxed. Painted body, timber
 * cap rail (grindable), soil and three low-poly shrub masses. This is the only piece of the
 * floorplate that carries real green, which is why it is worth its triangles. ~260 tris.
 */
const PLANT_HEART: [MaterialId, MaterialOptions] = ['plantGreen', { color: 0x2c4a22 }];
const PLANT_LEAF: [MaterialId, MaterialOptions][] = [['plantGreen', { color: 0x5d8c3a }], ['plantGreen', { color: 0x4a7a34 }], ['plantGreen', { color: 0x789a40 }]];

export function makePlanterLedge(o?: PlanterOptions): THREE.Group {
  const w = o?.width ?? 3.2;
  const d = o?.depth ?? 1.0;
  const h = o?.height ?? 0.5;
  const ctx = begin('planterLedge', o, 239);
  const r = ctx.rng;

  ctx.root.add(mesh(cbox(w, h, d, 0.02, [Math.max(1, Math.round(w / 1.6)), 1]), MAT.wood, { pos: [0, h / 2, 0] }));
  // Timber cap — reads warm against the navy panels and is the grind edge.
  ctx.root.add(mesh(cbox(w + 0.08, 0.07, d + 0.08, 0.014, [Math.max(2, Math.round(w)), 1]), PLANTER_CAP, { pos: [0, h + 0.035, 0] }));
  ctx.root.add(mesh(sbox(w - 0.16, 0.04, d - 0.16), MAT.soil, { pos: [0, h + 0.062, 0], cast: false }));

  const shrubs = ctx.variant >= 1 ? 2 : Math.max(2, Math.round(w / 1.1));
  for (let i = 0; i < shrubs; i++) {
    const px = -w / 2 + 0.42 + (i * (w - 0.84)) / Math.max(1, shrubs - 1);
    const rad = r.range(0.24, 0.36);
    // Three greens and three shapes, turned and sized at random, so no two in a row are the same bush.
    const bush = (R: number, x: number, y: number, z: number, cast: boolean) => {
      const at: [number, number, number] = [x, y, z], spin: [number, number, number] = [0, r.range(0, 6.28), 0];
      const heart = mesh(blob(0.3), PLANT_HEART, { pos: at, rot: spin, cast }); heart.scale.setScalar(R / 0.3 * 0.86); ctx.root.add(heart);
      const leaves = mesh(leafBall(0.3, ctx.variant >= 1 ? 26 : 64, Math.floor(r.range(0, 3))), PLANT_LEAF[Math.floor(r.range(0, PLANT_LEAF.length))], { pos: at, rot: spin, cast: false });
      leaves.scale.setScalar(R / 0.3); ctx.root.add(leaves);
    };
    bush(rad, px + r.range(-0.06, 0.06), h + 0.06 + rad * 0.62, r.range(-0.08, 0.08), true);
    if (ctx.variant === 0 && r.chance(0.6)) bush(rad * 0.62, px + r.range(-0.2, 0.2), h + 0.06 + rad * 1.1, r.range(-0.12, 0.12), false);
  }

  const top = h + 0.07;
  ctx.grinds.push({ start: [-w / 2 - 0.04, top + 0.01, d / 2 + 0.01], end: [w / 2 + 0.04, top + 0.01, d / 2 + 0.01] });
  ctx.grinds.push({ start: [-w / 2 - 0.04, top + 0.01, -d / 2 - 0.01], end: [w / 2 + 0.04, top + 0.01, -d / 2 - 0.01] });
  collide(ctx, [w + 0.08, top, d + 0.08], [0, top / 2, 0]);
  return finish(ctx, o, { size: [w + 0.08, top, d + 0.08], offset: [0, top / 2, 0] });
}

// ---------------------------------------------------------------------------
// CUBICLE POD  —  THE HERO PROP. Four workstations, back-to-back around a cross of
// panels, with a perimeter wall on two sides. 4.4 × 4.4 m footprint, grind edges on
// every panel top at y = 1.40.
//
// variant 0: ~2870 tris, ~12 draw calls after the internal merge
// variant 1: ~1350 tris
// variant 2: ~420 tris (far LOD)
// ---------------------------------------------------------------------------

const POD_HALF = 2.2;

export interface CubiclePodOptions extends PropOptions {
  /** Fabric panel height for THIS pod. Mixing these across the floorplate is what gives the
   *  cubicle field a skyline instead of a machine-regular lattice. Default 1.32. */
  panelHeight?: number;
  /** Per-pod cool-slate / teal / rust tint. See POD_FABRIC_TINTS. */
  fabricTint?: number;
  /** This pod has been cleared out: panels and boxes, no desks. ~1-in-20 in the real world. */
  cleared?: boolean;
  /**
   * 0 = showroom tidy, 1 = the desk of somebody who stopped caring in 2019.
   *
   * THIS IS THE VARIATION AXIS THE FLOORPLATE WAS MISSING. Every pod used to roll the same
   * dressing from the same distribution, so thirty pods averaged out to thirty identical
   * pods. Driving paper count, mug count, tray/folder/box presence, monitor skew, sticky-note
   * density and whether a chair is on its side off ONE per-pod scalar is what makes some pods
   * read as tidy and others as ransacked — which is the difference between a stamped grid and
   * an office. Default 0.45.
   */
  mess?: number;
  /** Put task chairs at the workstations. The single biggest silhouette win in the pod. */
  chairs?: boolean;
}

export function makeCubiclePod(o?: CubiclePodOptions): THREE.Group {
  const ctx = begin('cubiclePod', o, 173);
  const r = ctx.rng;
  const v = ctx.variant;
  const seed = o?.seed ?? 1;
  const mess = Math.max(0, Math.min(1, o?.mess ?? 0.45));
  const wantChairs = o?.chairs ?? true;
  const panelH = o?.panelHeight ?? CUBE_WALL_H;
  const podTop = panelH + CUBE_CAP_H;

  // --- panels ---------------------------------------------------------------
  // A cross (spine + divider) plus two perimeter runs, leaving the ±X sides open as aisles.
  const wallVariant = 2; // in-pod walls skip the end posts and feet: they are fully occluded
  const wallSpecs: { len: number; pos: [number, number, number]; rotY: number }[] = [
    { len: POD_HALF * 2, pos: [0, 0, 0], rotY: 0 },                     // spine, desks back onto it
    { len: POD_HALF * 2, pos: [0, 0, 0], rotY: Math.PI / 2 },           // divider
    { len: POD_HALF * 2, pos: [0, 0, POD_HALF], rotY: 0 },              // perimeter +Z
    { len: POD_HALF * 2, pos: [0, 0, -POD_HALF], rotY: 0 },             // perimeter -Z
    // Side returns with an 0.8 m doorway in the middle of each: this is what turns four
    // desks in a field into four CUBICLES, and it doubles the number of grind lines.
    { len: 1.8, pos: [POD_HALF, 0, 1.3], rotY: Math.PI / 2 },
    { len: 1.8, pos: [POD_HALF, 0, -1.3], rotY: Math.PI / 2 },
    { len: 1.8, pos: [-POD_HALF, 0, 1.3], rotY: Math.PI / 2 },
    { len: 1.8, pos: [-POD_HALF, 0, -1.3], rotY: Math.PI / 2 },
  ];
  if (v >= 2) wallSpecs.length = 4; // far LOD keeps the cross and the perimeter only

  for (const w of wallSpecs) {
    const wall = makeCubicleWall(w.len, {
      variant: wallVariant,
      seed,
      merge: false,
      height: panelH,
      fabricTint: o?.fabricTint,
    });
    wall.position.set(w.pos[0], w.pos[1], w.pos[2]);
    wall.rotation.y = w.rotY;
    ctx.root.add(wall);

    const c = Math.cos(w.rotY);
    const s = Math.sin(w.rotY);
    const hx = (w.len / 2) * c;
    const hz = -(w.len / 2) * s;
    ctx.grinds.push({
      start: [w.pos[0] - hx, podTop, w.pos[2] - hz],
      end: [w.pos[0] + hx, podTop, w.pos[2] + hz],
    });
    collide(
      ctx,
      [w.len, podTop, CUBE_WALL_T + 0.05],
      [w.pos[0], podTop / 2, w.pos[2]],
      w.rotY || undefined,
    );
  }

  // A cleared-out pod: the panels are still up, the desks are gone, the contents are in
  // boxes on the floor. One in twenty pods, and it is the single cheapest thing that stops
  // the floorplate reading as a procedurally generated lattice.
  if (o?.cleared) {
    const stack = makeBoxStack({ seed: seed * 37, merge: false });
    stack.position.set(r.range(-0.7, 0.7), 0, r.range(-0.7, 0.7));
    ctx.root.add(stack);
    for (const c of stack.userData.colliders as PropCollider[]) {
      collide(ctx, c.size, [stack.position.x + c.offset[0], c.offset[1], stack.position.z + c.offset[2]]);
    }
    if (r.chance(0.7)) {
      const bin = makeTrashCan({ variant: 1, seed: seed * 41, merge: false });
      bin.position.set(r.range(-1.6, 1.6), 0, r.range(-1.6, 1.6));
      ctx.root.add(bin);
    }
    // The chairs are the last thing out of a cleared pod, so one is always still lying in it.
    if (wantChairs) {
      const dumped = makeDeskChair({ variant: v >= 2 ? 2 : 1, seed: seed * 43, knocked: r.chance(0.55), merge: false });
      dumped.position.set(r.range(-1.5, 1.5), 0, r.range(-1.5, 1.5));
      dumped.rotation.y = r.range(0, Math.PI * 2);
      ctx.root.add(dumped);
    }
    return finish(ctx, o, { size: [POD_HALF * 2, podTop, POD_HALF * 2], offset: [0, podTop / 2, 0] });
  }

  if (v >= 2) {
    // Far LOD: panels plus four desk-sized slabs, four monitor blocks and four chair
    // silhouettes. The chairs matter even here — they are the dark note that stops the far
    // field reading as an empty grid of beige slabs.
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        ctx.root.add(mesh(sbox(1.9, 0.05, 1.3), MAT.deskTop, { pos: [sx * 1.1, DESK_TOP_Y, sz * 1.05] }));
        ctx.root.add(mesh(sbox(0.5, 0.34, 0.16), MAT.plastic, { pos: [sx * 1.1, DESK_TOP_Y + 0.2, sz * 0.55] }));
        if (wantChairs && r.chance(0.8)) {
          const chair = makeDeskChair({ variant: 2, seed: seed * 47 + sx * 3 + sz, merge: false });
          chair.position.set(sx * (1.1 + r.range(-0.25, 0.25)), 0, sz * r.range(0.2, 0.5));
          chair.rotation.y = sz > 0 ? r.range(-0.7, 0.7) : Math.PI + r.range(-0.7, 0.7);
          ctx.root.add(chair);
        }
      }
    }
    return finish(ctx, o, { size: [POD_HALF * 2, podTop, POD_HALF * 2], offset: [0, podTop / 2, 0] });
  }

  // --- four workstations ----------------------------------------------------
  // Desk local frame: user sits at +Z, monitors at -Z against the spine wall.
  // Desk local frame after centring: main run spans x[-1.01..0.39], z[-0.69..-0.01]; the
  // return wraps to x[0.39..1.01], z[-0.69..0.69]. Back edge z = -0.69, so a station at
  // |z| = 0.75 parks the desk 6 cm off the spine panel.
  const stations: { pos: [number, number, number]; rotY: number }[] = [
    { pos: [-1.08, 0, 0.75], rotY: 0 },
    { pos: [1.08, 0, 0.75], rotY: 0 },
    { pos: [-1.08, 0, -0.75], rotY: Math.PI },
    { pos: [1.08, 0, -0.75], rotY: Math.PI },
  ];

  const deskVariant = v === 0 ? 0 : 1;
  const monitorVariant = v === 0 ? 1 : 2;

  // Hard caps, not just probabilities: the pod is instanced ~30 times and the triangle
  // budget has to hold for the WORST seed, not the average one.
  let mugs = 0;
  let plants = 0;
  let phones = 0;

  stations.forEach((st, i) => {
    const station = new THREE.Group();
    station.position.set(st.pos[0], st.pos[1], st.pos[2]);
    station.rotation.y = st.rotY;
    ctx.root.add(station);

    const desk = makeDesk({ variant: deskVariant, seed: seed + i, merge: false });
    station.add(desk);
    for (const c of desk.userData.colliders as PropCollider[]) {
      const cs = Math.cos(st.rotY);
      const sn = Math.sin(st.rotY);
      collide(
        ctx,
        c.size,
        [
          st.pos[0] + c.offset[0] * cs + c.offset[2] * sn,
          c.offset[1],
          st.pos[2] - c.offset[0] * sn + c.offset[2] * cs,
        ],
        st.rotY || undefined,
      );
    }

    // monitor at the back of the main run, facing the user at +Z.
    // Skew scales with mess: a tidy desk is square to the panel, a chaotic one is not, and the
    // refs are full of monitors sitting at fifteen degrees to everything around them.
    const skew = 0.06 + mess * 0.55;
    const monitor = makeMonitor({ variant: monitorVariant, seed: seed * 7 + i, merge: false });
    monitor.position.set(-0.31 + r.range(-0.14, 0.14), DESK_TOP_Y, -0.5);
    monitor.rotation.y = r.range(-skew, skew);
    station.add(monitor);

    // Second screen on the busier desks — the trading-floor read, and it doubles the number of
    // emissive notes in the pod.
    if (v === 0 && r.chance(0.18 + mess * 0.4)) {
      const second = makeMonitor({ variant: 2, seed: seed * 71 + i, merge: false });
      second.position.set(0.55 + r.range(-0.06, 0.06), DESK_TOP_Y, -0.42);
      second.rotation.y = -0.5 + r.range(-skew, skew);
      station.add(second);
    }

    const kbd = makeKeyboardMouse({ variant: 1, seed: seed * 11 + i, merge: false });
    kbd.position.set(-0.34, DESK_TOP_Y, -0.22);
    kbd.rotation.y = r.range(-0.1 - mess * 0.35, 0.1 + mess * 0.35);
    station.add(kbd);

    // --- task chair -------------------------------------------------------
    // No collider: chairs live inside the cubicle, behind the desk collider the player can
    // already never pass. They are silhouette, not physics.
    if (wantChairs && r.chance(0.94)) {
      const knocked = mess > 0.62 && r.chance(0.22);
      const chair = makeDeskChair({
        variant: v === 0 ? 0 : 1,
        seed: seed * 53 + i,
        knocked,
        merge: false,
        swivel: r.range(-0.9, 0.9),
      });
      // Pushed in on a tidy desk, shoved back and turned on a messy one.
      const out = knocked ? r.range(0.62, 0.95) : 0.30 + mess * r.range(0.1, 0.55);
      chair.position.set(-0.34 + r.range(-0.22, 0.22), 0, out);
      chair.rotation.y = knocked ? r.range(0, Math.PI * 2) : Math.PI + r.range(-0.5, 0.5);
      station.add(chair);
    }

    if (v === 0) {
      if (mugs < 3 && r.chance(0.55 + mess * 0.45)) {
        mugs++;
        const mug = makeMug({ seed: seed * 13 + i, merge: false });
        mug.position.set(r.range(0.05, 0.28), DESK_TOP_Y, r.range(-0.5, -0.2));
        station.add(mug);
      }
      // A tidy desk gets the plant; a wrecked one has killed it.
      if (plants < 2 && r.chance(0.85 - mess * 0.55)) {
        plants++;
        const plant = makePottedPlant({ variant: 1, seed: seed * 17 + i, merge: false });
        plant.position.set(r.range(0.55, 0.85), DESK_TOP_Y, r.range(0.05, 0.5));
        station.add(plant);
      }
      if (phones < 2 && r.chance(0.6)) {
        phones++;
        const phone = makeDeskPhone();
        phone.position.set(-0.86, DESK_TOP_Y, -0.42);
        phone.rotation.y = r.range(0.1, 0.5);
        station.add(phone);
      }
      // Letter trays and manila stacks: the paperwork VOLUME the refs have and the build
      // did not. Loose sheets alone read as litter; stacks read as a job.
      if (r.chance(0.30 + mess * 0.45)) {
        const tray = makePaperTray({ seed: seed * 59 + i, merge: false });
        tray.position.set(r.range(0.5, 0.86), DESK_TOP_Y, r.range(-0.55, -0.25));
        tray.rotation.y = r.range(-0.35, 0.35);
        station.add(tray);
      }
      if (r.chance(0.22 + mess * 0.5)) {
        const folders = makeFolderStack({ seed: seed * 61 + i, merge: false });
        folders.position.set(r.range(-0.95, -0.6), DESK_TOP_Y, r.range(-0.5, 0.1));
        folders.rotation.y = r.range(-0.5, 0.5);
        station.add(folders);
      }
      // A drawer left hanging open — pure "somebody left in a hurry".
      if (mess > 0.5 && r.chance(0.35)) {
        // Pedestal sits at desk-local (-0.73, ·, -0.33); its front face is at z = -0.04.
        const drawer = makeOpenDrawer(seed * 67 + i);
        drawer.position.set(-0.73, 0.42, -0.04);
        station.add(drawer);
      }
      // Sticky notes stuck to the panel beside the monitor. Highest chroma-per-triangle
      // object in the level.
      const stickies = Math.round(r.range(0, 1.2 + mess * 4));
      for (let s = 0; s < stickies; s++) {
        station.add(
          mesh(quad(0.076, 0.076), PAPER(STICKY_TINTS[r.int(0, STICKY_TINTS.length - 1)]), {
            pos: [r.range(-0.95, 0.2), 0.95 + r.range(0, 0.34), -0.712],
            rot: [0, 0, r.range(-0.32, 0.32)],
            cast: false,
          }),
        );
      }
      // Loose paperwork. Spin in Z (in-plane) and lay flat in X — see makeScatterPaper.
      const sheets = Math.round(r.range(mess < 0.25 ? 0 : 1, 2 + mess * 5));
      for (let s = 0; s < sheets; s++) {
        station.add(
          mesh(quad(0.21, 0.297), MAT.paper, {
            pos: [r.range(-0.95, -0.45), DESK_TOP_Y + 0.002 + s * 0.0015, r.range(-0.55, -0.05)],
            rot: [-Math.PI / 2, 0, r.range(0, Math.PI)],
            cast: false,
          }),
        );
      }
    }
  });

  if (v === 0) {
    // Pod-edge clutter: boxes somebody never unpacked, and a bin. Count scales with mess.
    const boxes = Math.round(r.range(0, 0.6 + mess * 2.4));
    for (let b = 0; b < boxes; b++) {
      const box = makeCardboardBox({ variant: 1, seed: seed * 19 + b * 5, merge: false });
      box.position.set(r.range(-1.7, 1.7), b === 1 ? 0.34 : 0, (POD_HALF - 0.45) * (r.chance(0.5) ? 1 : -1));
      box.rotation.y = r.range(0, Math.PI);
      ctx.root.add(box);
    }
    if (r.chance(0.6)) {
      // In the aisle behind a desk, never under one.
      const bin = makeTrashCan({ variant: 1, seed: seed * 23, merge: false });
      bin.position.set(r.range(1.5, 2.0) * (r.chance(0.5) ? 1 : -1), 0, r.range(1.6, 2.0) * (r.chance(0.5) ? 1 : -1));
      ctx.root.add(bin);
    }
    // Paper on the floor INSIDE the pod. The refs put paper everywhere, including where
    // nobody skates — that ambient litter is a large part of why they read as lived-in.
    const floorSheets = Math.round(r.range(0, mess * 7));
    for (let s = 0; s < floorSheets; s++) {
      ctx.root.add(
        mesh(quad(0.21, 0.297), MAT.paper, {
          pos: [r.range(-1.9, 1.9), 0.006 + r.range(0, 0.004), r.range(-1.9, 1.9)],
          rot: [-Math.PI / 2, 0, r.range(0, Math.PI)],
          cast: false,
        }),
      );
    }
  }

  return finish(ctx, o, { size: [POD_HALF * 2, podTop, POD_HALF * 2], offset: [0, podTop / 2, 0] });
}

// ===========================================================================
// SKATE FURNITURE
//
// These are the objects the player stares at for the whole duration of a trick, so they get
// the most authoring attention in the library. The previous versions — a bare ExtrudeGeometry
// wedge with 90-degree corners and a grey cylinder on two pins — were the most obviously
// prototype-grade geometry in the level.
// ===========================================================================

/** A beveled triangular prism: flat edge at -Z, full height at +Z. */
function wedge(w: number, d: number, h: number, bevel = 0.02): THREE.BufferGeometry {
  return cached(`wg|${w}|${d}|${h}|${bevel}`, () => {
    const shape = new THREE.Shape();
    shape.moveTo(-d / 2 + bevel, bevel);
    shape.lineTo(d / 2 - bevel, bevel);
    shape.lineTo(d / 2 - bevel, h - bevel);
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: w - bevel * 2,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 1,
      steps: 1,
    });
    // ExtrudeGeometry builds the profile in XY and extrudes along +Z, so we have
    //   X = ramp depth, Y = height, Z = ramp width
    // and we want X = width, Z = depth (rising toward +Z).
    //
    // rotateY(-90) maps old Z -> -X and old X -> +Z, which gets the axes right AND keeps the
    // tall end of the profile at +Z. The bevel puts the extrusion range at [-bevel, w-bevel]
    // on the new X axis, so the recentring translation is along X, by +(w/2 - bevel).
    // (Translating along Z instead — which is what this did originally — leaves the deck
    // offset by half its width in BOTH axes, and the parts bolted to it with chamferBox,
    // which is correctly centred, come off in a different direction. The ramp comes apart.)
    g.rotateY(-Math.PI / 2);
    g.translate(w / 2 - bevel, 0, 0);
    return scaleUV(finalize(g), RAMP_UV[0], RAMP_UV[1]);
  });
}

export interface KickerOptions extends PropOptions {
  width?: number;
  depth?: number;
  height?: number;
}

/**
 * KICKER RAMP — plywood deck, steel coping lip, transition plate, ribs and bolts.
 * Grind edge along the coping. ~420 tris at variant 0.
 */
export function makeKickerRamp(o?: KickerOptions): THREE.Group {
  const ctx = begin('kickerRamp', o, 181);
  const w = o?.width ?? 3.4;
  const d = o?.depth ?? 1.8;
  const h = o?.height ?? 0.85;
  const slope = Math.atan2(h, d);
  const surfaceY = (z: number) => (h * (z + d / 2)) / d;

  // Deck
  ctx.root.add(mesh(wedge(w, d, h, 0.022), MAT.plywood, { pos: [0, 0, 0] }));

  // Side cheek plates, proud of the deck by 8 mm so the silhouette gets a stepped edge
  // instead of a single unbroken triangle.
  for (const s of [-1, 1]) {
    const cheek = new THREE.Mesh(wedge(0.03, d - 0.08, h - 0.05, 0.008), mat(MAT.deskFrame));
    cheek.position.set(s * (w / 2 + 0.006), 0.02, 0);
    cheek.castShadow = true;
    cheek.receiveShadow = true;
    ctx.root.add(cheek);
  }

  // Transverse deck battens: the seams between plywood sheets, laid on the ride surface.
  if (ctx.variant === 0) {
    for (let i = 1; i <= 2; i++) {
      const z = -d / 2 + (i * d) / 3;
      ctx.root.add(
        mesh(sbox(w - 0.1, 0.012, 0.035), MAT.deskFrame, {
          pos: [0, surfaceY(z) + 0.008, z],
          rot: [-slope, 0, 0],
          cast: false,
        }),
      );
    }
    // Bolt heads along the coping.
    for (let i = 0; i < 5; i++) {
      ctx.root.add(
        mesh(cyl(0.014, 0.014, 0.01, 6), MAT.chrome, {
          pos: [-w / 2 + 0.28 + (i * (w - 0.56)) / 4, h + 0.012, d / 2 - 0.10],
          cast: false,
        }),
      );
    }
  }

  // Steel coping lip along the top edge — this is what the chair actually hits.
  ctx.root.add(
    mesh(cbox(w + 0.05, 0.055, 0.13, 0.018, [Math.max(2, Math.round(w)) / 8, 1]), MAT.grindSteel, {
      pos: [0, h - 0.012, d / 2 - 0.055],
    }),
  );

  // Transition plate at the floor: a kicker with a hard 90-degree bottom edge reads as a
  // block someone dropped, not as something you can ride onto.
  ctx.root.add(
    mesh(sbox(w, 0.012, 0.16), MAT.deskFrame, {
      pos: [0, 0.006, -d / 2 - 0.07],
      cast: false,
    }),
  );

  ctx.grinds.push({ start: [-w / 2, h + 0.02, d / 2 - 0.055], end: [w / 2, h + 0.02, d / 2 - 0.055] });
  // THE COLLIDER IS THE WEDGE ITSELF. It used to be an UNPITCHED slab 0.18 m thick hovering
  // at half height (PropCollider can only yaw), so every kicker built from this prop was a
  // 0.5 m step you hit, never a ramp you launched off. A closed trimesh wedge (wedgeShell) is
  // the ramp you see.
  ctx.colliders.push({ type: 'wedge', size: [w, h, d], offset: [0, 0, 0] });
  return finish(ctx, o, { size: [w, h, d], offset: [0, h / 2, 0] });
}

/** Quarter-pipe transition profile: flat at -Z, vertical at +Z, extruded along X. */
function transition(w: number, d: number, h: number, seg = 7): THREE.BufferGeometry {
  return cached(`tr|${w}|${d}|${h}|${seg}`, () => {
    const shape = new THREE.Shape();
    shape.moveTo(-d / 2, 0);
    for (let i = 1; i <= seg; i++) {
      const th = (i / seg) * (Math.PI / 2);
      shape.lineTo(-d / 2 + d * Math.sin(th), h * (1 - Math.cos(th)));
    }
    shape.lineTo(d / 2, 0);
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false, steps: 1 });
    // Same axis correction as `wedge`: profile is authored in XY and extruded along +Z.
    g.rotateY(-Math.PI / 2);
    g.translate(w / 2, 0, 0);
    return scaleUV(finalize(g), RAMP_UV[0], RAMP_UV[1]);
  });
}

export interface QuarterPipeOptions extends PropOptions {
  width?: number;
  depth?: number;
  height?: number;
}

/**
 * QUARTER PIPE — the piece of vocabulary the floorplate did not have.
 *
 * Every skateable object in the level so far was a straight line at one of two heights: cap
 * rails at 1.32 m and ledges at 0.4 m. A park made only of straight lines is a park you can
 * only travel along, and the establishing shot of it reads as a floor plan with handrails.
 * A transition is the one primitive that sends the player UP and turns them AROUND, which is
 * what makes the open middle of a plate a place you circulate through rather than cross.
 *
 * Built as improvised office kit — plywood sheeting over a steel frame, coping welded from
 * the same stock as the desk rails — because in this game somebody built it out of the fit-out
 * contractor's leftovers at 3 a.m.
 *
 * The collider is a STAIRCASE of axis-aligned boxes hugging the underside of the transition:
 * the physics layer here only accepts boxes with a Y rotation, so a genuine curved collider is
 * not expressible. Six bands puts the worst-case step at ~2 cm of the ride surface, which is
 * under the caster radius and therefore invisible to the player.
 * ~420 tris.
 */
export function makeQuarterPipe(o?: QuarterPipeOptions): THREE.Group {
  const ctx = begin('quarterPipe', o, 251);
  const w = o?.width ?? 4.2;
  const d = o?.depth ?? 1.9;
  const h = o?.height ?? 1.5;

  ctx.root.add(mesh(transition(w, d, h, ctx.variant === 0 ? 8 : 5), MAT.plywood));

  // Steel cheek plates proud of the sheeting, so the curve reads as a silhouette edge and not
  // as a gradient. This is the whole reason a real ramp is legible from thirty metres.
  for (const s of [-1, 1]) {
    const cheek = new THREE.Mesh(transition(0.035, d - 0.05, h - 0.03, 5), mat(MAT.deskFrame));
    cheek.position.set(s * (w / 2 + 0.005), 0.015, 0);
    cheek.castShadow = true;
    cheek.receiveShadow = true;
    ctx.root.add(cheek);
  }

  // Coping: a full-width tube at the lip. The grind line, and the brightest specular note on
  // the prop, which is what tells the player at a glance that the top edge is live.
  ctx.root.add(
    mesh(cyl(0.05, 0.05, w + 0.08, 8), MAT.grindPolish, {
      pos: [0, h + 0.012, d / 2 - 0.045],
      rot: [0, 0, Math.PI / 2],
    }),
  );

  // Vertical back panel + kickplate, so the ramp is a built object from behind as well.
  ctx.root.add(mesh(sboxUV(w, h, 0.06, w / 3, h / 3), MAT.deskFrame, { pos: [0, h / 2, d / 2 + 0.03] }));
  ctx.root.add(mesh(sbox(w, 0.014, 0.18), MAT.deskFrame, { pos: [0, 0.007, -d / 2 - 0.08], cast: false }));

  if (ctx.variant === 0) {
    // Frame ribs showing through under the lip — free structural read.
    for (let i = 0; i < 4; i++) {
      const x = -w / 2 + 0.4 + (i * (w - 0.8)) / 3;
      ctx.root.add(mesh(sbox(0.05, 0.05, d - 0.2), MAT.deskFrame, { pos: [x, h * 0.16, 0.02], cast: false }));
    }
  }

  ctx.grinds.push({ start: [-w / 2, h + 0.06, d / 2 - 0.045], end: [w / 2, h + 0.06, d / 2 - 0.045] });

  // A REAL CURVE, NOT A STAIRCASE. This used to be six stacked boxes, and a staircase is
  // exactly what the chair treated it as: it stepped up the bands or stopped dead against
  // them, never saw a ramp normal, never rotated up the wall and never launched. Owner:
  // "halfpipes don't work how halfpipes should". The collider is now the same curve the
  // sheeting is drawn on, as a closed trimesh shell (see transitionShell).
  ctx.colliders.push({ type: 'transition', size: [w, h, d], offset: [0, 0, 0] });

  return finish(ctx, o, { size: [w, h, d + 0.12], offset: [0, h / 2, 0] });
}

/**
 * Closed triangle shell for a kicker wedge: width `w` (X), rising from 0 at z = -d/2 to `h`
 * at z = +d/2, vertical back. Same profile as `wedge()`.
 */
export function wedgeShell(w: number, h: number, d: number): { vertices: Float32Array; indices: Uint32Array } {
  const prof: Array<[number, number]> = [[-d / 2, 0], [d / 2, h], [d / 2, 0]];
  const v: number[] = [];
  for (const x of [-w / 2, w / 2]) for (const [z, y] of prof) v.push(x, y, z);
  const idx: number[] = [];
  for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; idx.push(i, j, 3 + j, i, 3 + j, 3 + i); }
  idx.push(0, 2, 1, 3, 4, 5);
  return { vertices: new Float32Array(v), indices: new Uint32Array(idx) };
}

/**
 * Closed triangle shell for a quarter-pipe transition of width `w` (X), height `h`, depth
 * `d`: flat at z = -d/2, vertical at z = +d/2, backed by a 6 cm slab, same profile as the
 * visual sheeting (y = h(1 - cos t), z = -d/2 + d sin t). Closed, because a Rapier trimesh
 * has no inside and an open sheet can be ridden from behind.
 */
export function transitionShell(w: number, h: number, d: number, seg = 16): { vertices: Float32Array; indices: Uint32Array } {
  const prof: Array<[number, number]> = [];             // (z, y), curve then back corners
  for (let i = 0; i <= seg; i++) {
    const t = (i / seg) * Math.PI / 2;
    prof.push([-d / 2 + d * Math.sin(t), h * (1 - Math.cos(t))]);
  }
  const zBack = d / 2 + 0.06;
  prof.push([zBack, h], [zBack, 0]);
  const n = prof.length;
  const v: number[] = [];
  for (const x of [-w / 2, w / 2]) for (const [z, y] of prof) v.push(x, y, z);
  const idx: number[] = [];
  // Sides: quads between consecutive profile points (closed loop).
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    idx.push(i, j, n + j, i, n + j, n + i);
  }
  // End caps: fan from the bottom-back corner, which sees the whole profile.
  const c = n - 1;
  for (let i = 0; i < n - 2; i++) {
    idx.push(c, i + 1, i);
    idx.push(n + c, n + i, n + i + 1);
  }
  return { vertices: new Float32Array(v), indices: new Uint32Array(idx) };
}

/**
 * GRIND RAIL — round steel shaft with a polished contact strip, welded base plates and a
 * mid-brace. `length` metres along X, top of the shaft at y = 0.80.
 * ~340 tris.
 */
export function makeGrindRail(length: number, o?: PropOptions): THREE.Group {
  const ctx = begin('grindRail', o, 191);
  const L = Math.max(1, length);
  const topY = 0.80;
  const rad = 0.045;
  const shaftY = topY - rad;

  // Shaft: a duller steel than the contact strip, so the strip reads as worn.
  const shaft = mesh(cyl(rad, rad, L, 10), MAT.railSteel, {
    pos: [0, shaftY, 0],
    rot: [0, 0, Math.PI / 2],
  });
  ctx.root.add(shaft);

  // The strip the casters have polished mirror-bright. Free storytelling, and it is the only
  // thing in the frame that tells the player this cylinder is a rail and not a pipe.
  ctx.root.add(
    mesh(sboxUV(L - 0.02, 0.004, 0.032, L / 4), MAT.grindPolish, {
      pos: [0, topY + 0.001, 0],
      cast: false,
    }),
  );

  // End caps so the shaft is not an open tube in the silhouette.
  for (const s of [-1, 1]) {
    ctx.root.add(mesh(disc(rad, 10), MAT.chrome, { pos: [s * L / 2, shaftY, 0], rot: [0, 0, s * Math.PI / 2], cast: false }));
  }

  // Legs + welded base plates. A rail on bare pins looks like it is floating; the plate is
  // what plants it on the carpet.
  const legs = L > 9 ? 3 : 2;
  for (let i = 0; i < legs; i++) {
    const lx = -L / 2 + 0.35 + (i * (L - 0.7)) / (legs - 1);
    ctx.root.add(mesh(cyl(0.026, 0.032, shaftY, 8), MAT.railSteel, { pos: [lx, shaftY / 2, 0] }));
    ctx.root.add(mesh(cbox(0.15, 0.022, 0.15, 0.006), MAT.deskFrame, { pos: [lx, 0.011, 0] }));
    // Weld collar.
    ctx.root.add(mesh(cyl(0.042, 0.05, 0.03, 8), MAT.railSteel, { pos: [lx, 0.036, 0], cast: false }));
  }
  if (legs > 2) {
    ctx.root.add(mesh(sbox(L - 0.7, 0.03, 0.03), MAT.railSteel, { pos: [0, 0.22, 0] }));
  }

  ctx.grinds.push({ start: [-L / 2, topY, 0], end: [L / 2, topY, 0] });
  collide(ctx, [L, 0.09, 0.12], [0, topY - 0.045, 0]);
  return finish(ctx, o, { size: [L, topY, 0.2], offset: [0, topY / 2, 0] });
}

// ===========================================================================
// SATURATED SET DRESSING
// The refs carry navy, red and orange against the neutral office. These are the objects that
// put a high-chroma note in frame, and they are placed at roughly one per 8 m of skate line.
// ===========================================================================

/** FIRE EXTINGUISHER — the cheapest pure-red note in an office. ~150 tris. */
export function makeFireExtinguisher(o?: PropOptions): THREE.Group {
  const ctx = begin('fireExtinguisher', o, 197);
  const bodyH = 0.42;
  const rad = 0.072;

  ctx.root.add(mesh(cyl(rad, rad, bodyH, 10), MAT.accentRed, { pos: [0, 0.03 + bodyH / 2, 0] }));
  ctx.root.add(mesh(cyl(rad * 0.96, rad * 0.5, 0.08, 10), MAT.accentRed, { pos: [0, 0.03 + bodyH + 0.04, 0] }));
  ctx.root.add(mesh(cyl(rad, rad * 0.86, 0.035, 10), MAT.accentRed, { pos: [0, 0.016, 0], cast: false }));
  // valve + handle + gauge
  ctx.root.add(mesh(cyl(0.022, 0.022, 0.055, 6), MAT.metal, { pos: [0, 0.03 + bodyH + 0.10, 0] }));
  ctx.root.add(mesh(sbox(0.03, 0.016, 0.11), MAT.plastic, { pos: [0, 0.03 + bodyH + 0.13, 0.03] }));
  ctx.root.add(mesh(cyl(0.021, 0.021, 0.012, 8), MAT.chrome, { pos: [0.03, 0.03 + bodyH + 0.10, 0.035], rot: [Math.PI / 2, 0, 0], cast: false }));
  // hose
  ctx.root.add(mesh(cyl(0.009, 0.009, 0.26, 5), MAT.plastic, { pos: [rad + 0.012, 0.03 + bodyH * 0.55, 0.03], rot: [0.15, 0, 0.25] }));
  // label
  ctx.root.add(mesh(quad(0.085, 0.11), MAT.paper, { pos: [0, 0.03 + bodyH * 0.55, rad + 0.002], cast: false }));

  const total = 0.03 + bodyH + 0.16;
  collide(ctx, [rad * 2, total, rad * 2], [0, total / 2, 0]);
  return finish(ctx, o, { size: [rad * 2.2, total, rad * 2.2], offset: [0, total / 2, 0] });
}

/**
 * VENDING MACHINE — a 1.9 m landmark with a big saturated emissive front. Reads from across
 * the floorplate, which is exactly what a level full of identical cubicles needs.
 * ~380 tris.
 */
export function makeVendingMachine(o?: PropOptions): THREE.Group {
  const ctx = begin('vendingMachine', o, 199);
  const r = ctx.rng;
  const w = 0.94;
  const h = 1.9;
  const d = 0.78;
  const cold = r.chance(0.5);
  const body: MatRef = cold ? MAT.accentNavy : MAT.accentRed;

  ctx.root.add(mesh(cbox(w, h, d, 0.02), body, { pos: [0, h / 2, 0] }));
  // Illuminated product window. Low emissive intensity on purpose — this is a lit panel in
  // the room, not a light source, and it must not compete with the ceiling troffers.
  ctx.root.add(
    mesh(quad(w - 0.16, h - 0.62), ['screenOn', { emissive: cold ? SCREEN_TINTS[0] : SCREEN_TINTS[1] }], {
      pos: [0, h * 0.60, d / 2 + 0.006],
      cast: false,
      receive: false,
    }),
  );
  // Shelf bars across the window so it is not a flat glowing rectangle.
  for (let i = 0; i < 4; i++) {
    ctx.root.add(
      mesh(sbox(w - 0.18, 0.02, 0.02), MAT.plastic, {
        pos: [0, h * 0.60 - (h - 0.62) / 2 + 0.1 + i * ((h - 0.82) / 4), d / 2 + 0.012],
        cast: false,
      }),
    );
  }
  ctx.root.add(mesh(cbox(w - 0.16, 0.32, 0.06, 0.012), MAT.plastic, { pos: [0, 0.30, d / 2 + 0.008] }));
  ctx.root.add(mesh(sbox(0.16, 0.5, 0.05), MAT.plastic, { pos: [w / 2 - 0.16, h * 0.62, d / 2 + 0.02] }));
  ctx.root.add(mesh(sbox(w - 0.14, 0.06, d - 0.08), MAT.plastic, { pos: [0, 0.03, 0], cast: false }));

  ctx.lights.push({ kind: 'point', offset: [0, h * 0.6, d / 2 + 0.45], color: cold ? 0x6fb4ee : 0xffb24a, intensity: 0.9, distance: 4.5 });
  collide(ctx, [w, h, d], [0, h / 2, 0]);
  return finish(ctx, o, { size: [w, h, d], offset: [0, h / 2, 0] });
}

/**
 * COPIER — the big shared multifunction unit. Placed in threes as a landmark "copier bank".
 * ~300 tris.
 */
export function makeCopier(o?: PropOptions): THREE.Group {
  const ctx = begin('copier', o, 211);
  const w = 0.82;
  const h = 1.02;
  const d = 0.72;

  ctx.root.add(mesh(cbox(w, h * 0.62, d, 0.018), MAT.applianceGrey, { pos: [0, h * 0.31, 0] }));
  ctx.root.add(mesh(cbox(w - 0.04, h * 0.30, d - 0.06, 0.018), MAT.plastic, { pos: [0, h * 0.62 + h * 0.15, -0.01] }));
  // document feeder lid
  ctx.root.add(mesh(cbox(w - 0.10, 0.08, d - 0.16, 0.014), MAT.applianceGrey, { pos: [0, h - 0.03, -0.02] }));
  // output tray with a fanned stack
  ctx.root.add(mesh(sbox(w - 0.18, 0.02, 0.24), MAT.plastic, { pos: [0, h * 0.62 + 0.02, d / 2 - 0.07] }));
  ctx.root.add(mesh(sbox(0.21, 0.022, 0.29), MAT.paper, { pos: [0, h * 0.62 + 0.04, d / 2 - 0.09], rot: [0, 0.06, 0], cast: false }));
  // paper drawers
  for (let i = 0; i < 3; i++) {
    ctx.root.add(mesh(sbox(w - 0.06, 0.15, 0.02), MAT.applianceGrey, { pos: [0, 0.10 + i * 0.18, d / 2 + 0.006] }));
    ctx.root.add(mesh(sbox(0.24, 0.018, 0.022), MAT.chrome, { pos: [0, 0.16 + i * 0.18, d / 2 + 0.016], cast: false }));
  }
  // control panel, angled, with a live screen
  ctx.root.add(mesh(cbox(0.30, 0.03, 0.20, 0.008), MAT.plastic, { pos: [0.20, h * 0.62 + 0.10, d / 2 - 0.20], rot: [-0.45, 0, 0] }));
  ctx.root.add(
    mesh(quad(0.20, 0.11), ['screenOn', { emissive: SCREEN_TINTS[1] }], {
      pos: [0.20, h * 0.62 + 0.125, d / 2 - 0.175],
      rot: [-2.02, 0, 0],
      cast: false,
    }),
  );

  collide(ctx, [w, h, d], [0, h / 2, 0]);
  return finish(ctx, o, { size: [w, h, d], offset: [0, h / 2, 0] });
}

/**
 * BOX STACK — the "this pod got cleared out" dressing. 4-7 cardboard boxes on a ~2 m
 * footprint, stacked two high. ~350 tris.
 */
export function makeBoxStack(o?: PropOptions): THREE.Group {
  const ctx = begin('boxStack', o, 223);
  const r = ctx.rng;
  const n = r.int(4, 7);
  for (let i = 0; i < n; i++) {
    const b = makeCardboardBox({ variant: 1, seed: (o?.seed ?? 1) * 31 + i, merge: false });
    const second = i >= 3 && r.chance(0.55);
    const x = r.range(-0.75, 0.75);
    const z = r.range(-0.75, 0.75);
    b.position.set(x, second ? 0.40 : 0, z);
    b.rotation.y = r.range(0, Math.PI);
    ctx.root.add(b);
    if (!second) collide(ctx, [0.5, 0.4, 0.45], [x, 0.2, z]);
  }
  return finish(ctx, o, { size: [2.0, 0.8, 2.0], offset: [0, 0.4, 0] });
}

/**
 * WHITEBOARD — wall prop, faces +Z. Frame, gloss board, marker tray, and a few saturated
 * marker strokes so it is not a blank white rectangle. ~120 tris.
 */
export function makeWhiteboard(o?: PropOptions): THREE.Group {
  const ctx = begin('whiteboard', o, 227);
  ctx.root.userData.mount = 'wall';
  const r = ctx.rng;
  const w = 1.8;
  const h = 1.05;

  ctx.root.add(mesh(cbox(w, h, 0.05, 0.012), MAT.metal, { pos: [0, 0, 0] }));
  ctx.root.add(mesh(quad(w - 0.08, h - 0.08), ['whiteboard', { color: 0xf6f7f8 }], { pos: [0, 0, 0.027], cast: false }));
  ctx.root.add(mesh(sbox(w - 0.2, 0.03, 0.07), MAT.metal, { pos: [0, -h / 2 + 0.04, 0.05] }));

  const inkTints: readonly number[] = [0xc0392b, 0x2a55a8, 0x2f8a4a];
  for (let i = 0; i < 7; i++) {
    const ink = mat(['darkPlastic', { color: inkTints[r.int(0, 2)] }]);
    ctx.root.add(
      mesh(quad(r.range(0.14, 0.55), 0.018), ink, {
        pos: [r.range(-w / 2 + 0.35, w / 2 - 0.35), r.range(-h / 2 + 0.25, h / 2 - 0.16), 0.03],
        rot: [0, 0, r.range(-0.06, 0.06)],
        cast: false,
      }),
    );
  }
  // markers on the tray
  for (let i = 0; i < 3; i++) {
    const ink = mat(['darkPlastic', { color: inkTints[i] }]);
    ctx.root.add(mesh(cyl(0.011, 0.011, 0.12, 6), ink, { pos: [-0.4 + i * 0.16, -h / 2 + 0.062, 0.062], rot: [0, 0, Math.PI / 2], cast: false }));
  }

  return finish(ctx, o, { size: [w, h, 0.09], offset: [0, 0, 0.045] });
}

/**
 * CONFERENCE BOX — a glazed meeting room. THE landmark prop: it is the only transparent
 * volume on the floorplate, so it reads instantly from any distance and gives the player
 * something to navigate by. The 0.95 m solid base wall is grindable all the way round.
 * ~1400 tris.
 */
export function makeConferenceBox(width = 5.2, depth = 4.2, o?: PropOptions): THREE.Group {
  const ctx = begin('conferenceBox', o, 229);
  const W = width;
  const D = depth;
  const baseH = 0.95;
  const capH = 0.07;
  const glassTop = 2.45;
  const doorW = 1.1;

  const sides: { len: number; cx: number; cz: number; rotY: number; door: boolean }[] = [
    { len: W, cx: 0, cz: -D / 2, rotY: 0, door: false },
    { len: W, cx: 0, cz: D / 2, rotY: 0, door: true },
    { len: D, cx: -W / 2, cz: 0, rotY: Math.PI / 2, door: false },
    { len: D, cx: W / 2, cz: 0, rotY: Math.PI / 2, door: false },
  ];

  for (const s of sides) {
    // A doorway splits the run into two shorter segments.
    const runs: { len: number; off: number }[] = s.door
      ? [
          { len: (s.len - doorW) / 2, off: -(s.len + doorW) / 4 },
          { len: (s.len - doorW) / 2, off: (s.len + doorW) / 4 },
        ]
      : [{ len: s.len, off: 0 }];

    for (const run of runs) {
      const c = Math.cos(s.rotY);
      const sn = Math.sin(s.rotY);
      const px = s.cx + run.off * c;
      const pz = s.cz - run.off * sn;

      // Solid base + cap (the grind line)
      const base = mesh(cbox(run.len, baseH, 0.09, 0.014, [Math.max(1, Math.round(run.len / 1.6)), 1]), MAT.panelFabric);
      base.position.set(px, baseH / 2, pz);
      base.rotation.y = s.rotY;
      ctx.root.add(base);

      const cap = mesh(cbox(run.len + 0.02, capH, 0.14, 0.018), MAT.panelCap);
      cap.position.set(px, baseH + capH / 2, pz);
      cap.rotation.y = s.rotY;
      ctx.root.add(cap);

      // Glazing above
      const glass = mesh(cbox(run.len - 0.06, glassTop - baseH - capH, 0.02, 0.006), MAT.glass, {
        cast: false,
        receive: false,
      });
      glass.position.set(px, (baseH + capH + glassTop) / 2, pz);
      glass.rotation.y = s.rotY;
      glass.renderOrder = 2;
      ctx.root.add(glass);

      const hx = (run.len / 2) * c;
      const hz = -(run.len / 2) * sn;
      ctx.grinds.push({
        start: [px - hx, baseH + capH, pz - hz],
        end: [px + hx, baseH + capH, pz + hz],
      });
      collide(ctx, [run.len, glassTop, 0.14], [px, glassTop / 2, pz], s.rotY || undefined);
    }
  }

  // Mullions at the corners and the head rail: what stops the glass reading as a floating pane.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      ctx.root.add(mesh(cbox(0.07, glassTop, 0.07, 0.01), MAT.metal, { pos: [sx * W / 2, glassTop / 2, sz * D / 2] }));
    }
  }
  ctx.root.add(mesh(sbox(W + 0.07, 0.06, 0.07), MAT.metal, { pos: [0, glassTop, -D / 2] }));
  ctx.root.add(mesh(sbox(W + 0.07, 0.06, 0.07), MAT.metal, { pos: [0, glassTop, D / 2] }));
  ctx.root.add(mesh(sbox(0.07, 0.06, D), MAT.metal, { pos: [-W / 2, glassTop, 0] }));
  ctx.root.add(mesh(sbox(0.07, 0.06, D), MAT.metal, { pos: [W / 2, glassTop, 0] }));

  if (ctx.variant === 0) {
    // Boardroom table + chairs, visible through the glazing.
    const tw = Math.min(W - 1.6, 3.0);
    const td = Math.min(D - 1.8, 1.3);
    ctx.root.add(mesh(cbox(tw, 0.05, td, 0.012, [2, 1]), MAT.deskTop, { pos: [0, 0.735, 0] }));
    ctx.root.add(mesh(cbox(0.5, 0.71, 0.5, 0.02), MAT.plastic, { pos: [0, 0.355, 0] }));
    ctx.root.add(mesh(cyl(0.34, 0.36, 0.03, 10), MAT.metal, { pos: [0, 0.015, 0], cast: false }));
    for (let i = 0; i < 6; i++) {
      const side = i < 3 ? -1 : 1;
      const cx = -tw / 2 + 0.45 + (i % 3) * (tw - 0.9) / 2;
      const cz = side * (td / 2 + 0.42);
      ctx.root.add(mesh(cbox(0.42, 0.05, 0.42, 0.012), MAT.plastic, { pos: [cx, 0.45, cz] }));
      ctx.root.add(mesh(cbox(0.40, 0.42, 0.05, 0.012), MAT.panelFabric, { pos: [cx, 0.69, cz + side * 0.19] }));
      ctx.root.add(mesh(cyl(0.03, 0.03, 0.42, 6), MAT.metal, { pos: [cx, 0.21, cz], cast: false }));
      ctx.root.add(mesh(cyl(0.19, 0.19, 0.02, 8), MAT.metal, { pos: [cx, 0.01, cz], cast: false }));
    }
    // A projector screen / whiteboard on the far wall of the box.
    ctx.root.add(mesh(quad(Math.min(W - 1.4, 2.4), 1.0), ['whiteboard', { color: 0xf6f7f8 }], {
      pos: [0, 1.55, -D / 2 + 0.06],
      cast: false,
    }));
  }

  return finish(ctx, o, { size: [W, glassTop, D], offset: [0, glassTop / 2, 0] });
}

/**
 * MANAGER OFFICE — a double-footprint hard-walled room dropped into the cubicle grid.
 *
 * Real offices are accreted, not generated: somebody got promoted and two pods became one
 * room with a door. This is the prop that breaks the lattice. Walls are 1.98 m (well above
 * the 1.40 m grind line, so it reads as a solid mass in the skyline) with a glazed clerestory
 * strip, and it carries the only wood-topped desk on the floor.
 * ~1600 tris.
 */
export function makeManagerOffice(width = 9.4, depth = 4.4, o?: PropOptions): THREE.Group {
  const ctx = begin('managerOffice', o, 233);
  const r = ctx.rng;
  const W = width;
  const D = depth;
  const wallH = 1.98;
  const glazeH = 0.52;
  const doorW = 1.0;
  const t = 0.11;

  const runs: { len: number; cx: number; cz: number; rotY: number }[] = [];
  const addSide = (len: number, cx: number, cz: number, rotY: number, door: boolean) => {
    if (!door) {
      runs.push({ len, cx, cz, rotY });
      return;
    }
    const c = Math.cos(rotY);
    const s = Math.sin(rotY);
    const seg = (len - doorW) / 2;
    for (const off of [-(len + doorW) / 4, (len + doorW) / 4]) {
      runs.push({ len: seg, cx: cx + off * c, cz: cz - off * s, rotY });
    }
  };
  addSide(W, 0, -D / 2, 0, false);
  addSide(W, 0, D / 2, 0, true);          // door faces the aisle
  addSide(D, -W / 2, 0, Math.PI / 2, false);
  addSide(D, W / 2, 0, Math.PI / 2, false);

  for (const run of runs) {
    const uv: [number, number] = [Math.max(1, Math.round(run.len / 2.2)), 1];
    const wall = mesh(cbox(run.len, wallH, t, 0.016, uv), ['drywall', { repeat: [3, 2] }]);
    wall.position.set(run.cx, wallH / 2, run.cz);
    wall.rotation.y = run.rotY;
    ctx.root.add(wall);

    // Clerestory glazing strip + head trim: this is what stops a 2 m drywall box reading as
    // a shipping container.
    const glaze = mesh(cbox(run.len - 0.08, glazeH, 0.02, 0.006), MAT.glass, { cast: false, receive: false });
    glaze.position.set(run.cx, wallH + glazeH / 2, run.cz);
    glaze.rotation.y = run.rotY;
    glaze.renderOrder = 2;
    ctx.root.add(glaze);

    const trim = mesh(cbox(run.len + 0.03, 0.07, t + 0.05, 0.014), MAT.panelCap);
    trim.position.set(run.cx, wallH + glazeH + 0.035, run.cz);
    trim.rotation.y = run.rotY;
    ctx.root.add(trim);

    const skirt = mesh(sbox(run.len, 0.13, t + 0.04), MAT.panelCap);
    skirt.position.set(run.cx, 0.065, run.cz);
    skirt.rotation.y = run.rotY;
    ctx.root.add(skirt);

    collide(ctx, [run.len, wallH + glazeH, t + 0.06], [run.cx, (wallH + glazeH) / 2, run.cz], run.rotY || undefined);
  }

  if (ctx.variant === 0) {
    // Contents, readable through the clerestory and the doorway.
    const desk = makeDesk({ variant: 0, seed: (o?.seed ?? 1) * 7, merge: false });
    desk.position.set(-W / 4, 0, -0.5);
    desk.rotation.y = Math.PI;
    ctx.root.add(desk);

    const monitor = makeMonitor({ variant: 1, seed: (o?.seed ?? 1) * 11, merge: false });
    monitor.position.set(-W / 4 + 0.2, DESK_TOP_Y, -0.1);
    monitor.rotation.y = Math.PI + r.range(-0.2, 0.2);
    ctx.root.add(monitor);

    const cab = makeFilingCabinet({ variant: 1, seed: (o?.seed ?? 1) * 13, merge: false });
    cab.position.set(W / 2 - 0.7, 0, -D / 2 + 0.5);
    ctx.root.add(cab);

    const plant = makePottedPlant({ variant: 0, seed: (o?.seed ?? 1) * 17, merge: false });
    plant.position.set(W / 2 - 0.6, 0, D / 2 - 0.8);
    ctx.root.add(plant);

    const board = makeWhiteboard({ seed: (o?.seed ?? 1) * 19, merge: false });
    board.position.set(W / 4, 1.35, -D / 2 + 0.09);
    ctx.root.add(board);
  }

  return finish(ctx, o, { size: [W, wallH + glazeH, D], offset: [0, (wallH + glazeH) / 2, 0] });
}

// ===========================================================================
// FLOOR-PLAN PROPS
//
// The owner played the cross-corridor build and asked, in his own words, for
// "some hallways in that level, a break room with a pool table and some chairs
// and a couch and vending machines, some stairs, an elevator to go between two
// floors, conference rooms, corner offices, a server room."
//
// That is a request for an OFFICE BUILDING FLOOR, not for more cubicles, and
// every prop below exists to make one of those rooms nameable from thirty
// metres away. They follow the same rules as everything above: chamfered
// silhouettes, no inline materials, tints inside existing material families so
// the whole floorplate still merges into a few dozen draw calls.
//
// THE ONE RULE THEY ALL SHARE: NOTHING HERE CAN TRAP THE PLAYER.
// Every collider a room prop publishes is either
//   * under Game.STEP_HEIGHT (0.42 m), so the chair rolls straight over it, or
//   * a single convex slab you can ollie or grind, never a pocket, and
//   * never a ring of geometry with an inside.
// The couch, the pool table and the counter are deliberately AUTHORED AT OR
// JUST OVER step height for the same reason a park kerb is: they are furniture
// you ride, not furniture you crash into.
// ===========================================================================

export interface PoolTableOptions extends PropOptions {
  length?: number;
  width?: number;
}

/**
 * POOL TABLE — the break room's centrepiece and, mechanically, a manual pad with
 * grind edges down both long rails.
 *
 * Slate bed at 0.80 m with a 0.06 m cushion rail on top, which puts the grind line at
 * 0.87 m: an ollie from flat, or a straight roll-on from the couch back behind it.
 * ~430 tris.
 */
export function makePoolTable(o?: PoolTableOptions): THREE.Group {
  const ctx = begin('poolTable', o, 401);
  const r = ctx.rng;
  const L = o?.length ?? 2.84;
  const W = o?.width ?? 1.62;
  const bedY = 0.80;
  const railH = 0.07;
  const top = bedY + railH;

  // Cabinet and slate box.
  ctx.root.add(mesh(cbox(L - 0.18, 0.30, W - 0.18, 0.02, [Math.round(L), 1]), MAT.wood, { pos: [0, bedY - 0.15, 0] }));
  // Legs — chunky pedestals at the quarter points, inset so the silhouette reads as a table.
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      ctx.root.add(mesh(cbox(0.20, bedY - 0.30, 0.20, 0.015), MAT.wood, {
        pos: [sx * (L / 2 - 0.36), (bedY - 0.30) / 2, sz * (W / 2 - 0.30)],
      }));
    }
  }
  // Baize. The only true green in the level, which is exactly why the room reads.
  ctx.root.add(mesh(quad(L - 0.30, W - 0.30), ['cubicleFabric', { color: 0x2f7d52 }], {
    pos: [0, bedY + 0.005, 0], rot: [-Math.PI / 2, 0, 0], cast: false,
  }));
  // Cushion rails: the grind line, and the bright timber edge that draws the silhouette.
  for (const sz of [-1, 1]) {
    ctx.root.add(mesh(cbox(L, railH, 0.15, 0.014, [Math.round(L * 2), 1]), MAT.deskTop, {
      pos: [0, bedY + railH / 2, sz * (W / 2 - 0.075)],
    }));
  }
  for (const sx of [-1, 1]) {
    ctx.root.add(mesh(cbox(0.15, railH, W - 0.30, 0.014), MAT.deskTop, {
      pos: [sx * (L / 2 - 0.075), bedY + railH / 2, 0],
    }));
  }
  // Pockets — six dark discs, which is all it takes to say "pool table" from range.
  for (const sx of [-1, 0, 1]) {
    for (const sz of [-1, 1]) {
      ctx.root.add(mesh(disc(0.075, 8), MAT.plastic, {
        pos: [sx * (L / 2 - 0.14), bedY + 0.012, sz * (W / 2 - 0.14)], cast: false,
      }));
    }
  }
  if (ctx.variant === 0) {
    // A rack of balls and the cue somebody left across the baize.
    for (let i = 0; i < 7; i++) {
      ctx.root.add(mesh(blob(0.028, 0), i % 3 === 0 ? MAT.accentRed : i % 3 === 1 ? MAT.accentYellow : MAT.plastic, {
        pos: [r.range(-L / 3, L / 3), bedY + 0.032, r.range(-W / 3, W / 3)], cast: false,
      }));
    }
    ctx.root.add(mesh(cyl(0.012, 0.02, 1.35, 6), MAT.wood, {
      pos: [r.range(-0.3, 0.3), bedY + 0.025, r.range(-0.2, 0.2)],
      rot: [0, r.range(0, 3.1), Math.PI / 2], cast: false,
    }));
  }

  const gz = W / 2 - 0.075;
  ctx.grinds.push({ start: [-L / 2 + 0.12, top + 0.02, gz], end: [L / 2 - 0.12, top + 0.02, gz] });
  ctx.grinds.push({ start: [-L / 2 + 0.12, top + 0.02, -gz], end: [L / 2 - 0.12, top + 0.02, -gz] });
  collide(ctx, [L, top, W], [0, top / 2, 0]);
  return finish(ctx, o, { size: [L, top, W], offset: [0, top / 2, 0] });
}

export interface CouchOptions extends PropOptions {
  length?: number;
  /** Tint for the upholstery. Stays inside the cubicleFabric family, so it is free. */
  tint?: number;
}

/**
 * COUCH — "a kicker if you hit it right".
 *
 * The seat is authored at EXACTLY Game.STEP_HEIGHT (0.42 m) so the chair rolls onto it
 * instead of stopping on it, and the back stands 0.44 m proud of the seat: roll on, hit the
 * back, and it kicks. The back's top rail is a grind at 0.88 m. Two colliders, both convex,
 * no pocket. ~380 tris.
 */
export function makeCouch(o?: CouchOptions): THREE.Group {
  const ctx = begin('couch', o, 403);
  const L = o?.length ?? 2.24;
  const D = 0.92;
  const seatH = 0.42;
  const backH = 0.46;
  const backT = 0.22;
  const top = seatH + backH;
  const fabric: MatRef = o?.tint ? ['cubicleFabric', { color: o.tint }] : ['cubicleFabric', { color: 0x8f6f58 }];

  // Plinth + seat slab. One volume: a couch you can ride over has no gap under it.
  ctx.root.add(mesh(cbox(L, 0.16, D, 0.014, [Math.round(L), 1]), MAT.plastic, { pos: [0, 0.08, 0] }));
  ctx.root.add(mesh(cbox(L - 0.04, seatH - 0.16, D - 0.04, 0.03, [Math.round(L), 1]), fabric, { pos: [0, 0.16 + (seatH - 0.16) / 2, 0] }));
  // Seat cushion seams.
  const cushions = Math.max(2, Math.round(L / 1.05));
  for (let i = 0; i < cushions; i++) {
    const x = -L / 2 + (L / cushions) * (i + 0.5);
    ctx.root.add(mesh(cbox(L / cushions - 0.06, 0.06, D - 0.28, 0.02), fabric, { pos: [x, seatH - 0.01, 0.06], cast: false }));
  }
  // Back — raked slightly, which is what stops it reading as a wall.
  ctx.root.add(mesh(cbox(L, backH, backT, 0.02, [Math.round(L), 1]), fabric, {
    pos: [0, seatH + backH / 2 - 0.02, -(D / 2 - backT / 2)], rot: [-0.10, 0, 0],
  }));
  // Back cap: the grind rail, in laminate so it catches a specular line like every other
  // grind surface in the level.
  ctx.root.add(mesh(cbox(L + 0.03, 0.05, backT + 0.04, 0.014, [Math.round(L * 1.5), 1]), MAT.panelCap, {
    pos: [0, top, -(D / 2 - backT / 2) + 0.02],
  }));
  // Arms.
  for (const s of [-1, 1]) {
    ctx.root.add(mesh(cbox(0.20, 0.24, D - 0.06, 0.024), fabric, { pos: [s * (L / 2 - 0.10), seatH + 0.12, 0.02] }));
  }
  // Feet.
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    ctx.root.add(mesh(sbox(0.07, 0.08, 0.07), MAT.deskFrame, { pos: [sx * (L / 2 - 0.16), 0.04, sz * (D / 2 - 0.16)], cast: false }));
  }

  ctx.grinds.push({
    start: [-L / 2 + 0.15, top + 0.03, -(D / 2 - backT / 2) + 0.02],
    end: [L / 2 - 0.15, top + 0.03, -(D / 2 - backT / 2) + 0.02],
  });
  // Seat: at step height, so it is ridden. Back: the kicker, and the only thing that stops you.
  collide(ctx, [L, seatH, D], [0, seatH / 2, 0]);
  collide(ctx, [L, backH + 0.05, backT + 0.04], [0, seatH + (backH + 0.05) / 2, -(D / 2 - backT / 2)]);
  return finish(ctx, o, { size: [L, top, D], offset: [0, top / 2, 0] });
}

/**
 * ARMCHAIR / TUB CHAIR — break-room seating. Small enough that it is always placed
 * non-colliding: dressing you skate past. ~220 tris.
 */
export function makeArmchair(o?: CouchOptions): THREE.Group {
  const ctx = begin('armchair', o, 405);
  const W = 0.86;
  const D = 0.84;
  const seatH = 0.42;
  const fabric: MatRef = o?.tint ? ['cubicleFabric', { color: o.tint }] : ['cubicleFabric', { color: 0x6f82a8 }];

  ctx.root.add(mesh(cbox(W, 0.14, D, 0.014), MAT.plastic, { pos: [0, 0.07, 0] }));
  ctx.root.add(mesh(cbox(W - 0.04, seatH - 0.14, D - 0.04, 0.03), fabric, { pos: [0, 0.14 + (seatH - 0.14) / 2, 0] }));
  ctx.root.add(mesh(cbox(W, 0.42, 0.20, 0.024), fabric, { pos: [0, seatH + 0.19, -(D / 2 - 0.10)], rot: [-0.12, 0, 0] }));
  for (const s of [-1, 1]) {
    ctx.root.add(mesh(cbox(0.16, 0.22, D - 0.08, 0.022), fabric, { pos: [s * (W / 2 - 0.08), seatH + 0.11, 0.02] }));
  }
  collide(ctx, [W, seatH, D], [0, seatH / 2, 0]);
  return finish(ctx, o, { size: [W, seatH + 0.42, D], offset: [0, (seatH + 0.42) / 2, 0] });
}

export interface CounterOptions extends PropOptions {
  length?: number;
  /** Sink, kettle and coffee machine on top. Off for a plain run of units. */
  kitchen?: boolean;
}

/**
 * KITCHEN COUNTER — the break room's back wall: a run of base units with a laminate top at
 * 0.92 m, which is a grind line you approach along the wall. Cupboard doors, a sink, a
 * coffee machine. ~400 tris for a 4 m run.
 */
export function makeKitchenCounter(o?: CounterOptions): THREE.Group {
  const ctx = begin('kitchenCounter', o, 407);
  const L = o?.length ?? 4.0;
  const D = 0.66;
  const H = 0.86;
  const topT = 0.06;
  const top = H + topT;
  const uv: [number, number] = [Math.max(1, Math.round(L / 1.2)), 1];

  ctx.root.add(mesh(cbox(L, H, D, 0.016, uv), MAT.cabinetBeige, { pos: [0, H / 2, 0] }));
  ctx.root.add(mesh(cbox(L + 0.04, topT, D + 0.04, 0.012, uv), MAT.deskTop, { pos: [0, H + topT / 2, 0] }));
  // Doors and handles — the read that says "units", not "block".
  const doors = Math.max(2, Math.round(L / 0.62));
  for (let i = 0; i < doors; i++) {
    const x = -L / 2 + (L / doors) * (i + 0.5);
    ctx.root.add(mesh(sbox(L / doors - 0.05, H - 0.22, 0.02), MAT.cabinetGrey, { pos: [x, H / 2 - 0.02, D / 2 + 0.008], cast: false }));
    ctx.root.add(mesh(sbox(L / doors - 0.24, 0.022, 0.024), MAT.chrome, { pos: [x, H - 0.18, D / 2 + 0.024], cast: false }));
  }
  ctx.root.add(mesh(sbox(L, 0.10, 0.04), MAT.plastic, { pos: [0, 0.05, D / 2 - 0.03], cast: false }));

  if (o?.kitchen ?? true) {
    // Sink: a recessed steel pan and a mixer tap.
    ctx.root.add(mesh(sbox(0.52, 0.02, 0.40), MAT.chrome, { pos: [-L / 4, top - 0.01, 0], cast: false }));
    ctx.root.add(mesh(cyl(0.018, 0.018, 0.26, 6), MAT.chrome, { pos: [-L / 4, top + 0.13, -0.20] }));
    // Coffee machine and a kettle: the two things anybody in this building actually uses.
    ctx.root.add(mesh(cbox(0.30, 0.38, 0.28, 0.016), MAT.plastic, { pos: [L / 4, top + 0.19, -0.04] }));
    ctx.root.add(mesh(quad(0.16, 0.07), ['screenOn', { emissive: SCREEN_TINTS[0] }], { pos: [L / 4, top + 0.30, 0.101], cast: false }));
    ctx.root.add(mesh(cyl(0.09, 0.10, 0.24, 8), MAT.chrome, { pos: [L / 4 - 0.42, top + 0.12, 0.0] }));
    ctx.root.add(mesh(cyl(0.055, 0.06, 0.11, 8), MAT.ceramic, { pos: [L / 4 + 0.30, top + 0.055, 0.10], cast: false }));
  }

  ctx.grinds.push({ start: [-L / 2 + 0.2, top + 0.02, D / 2 + 0.01], end: [L / 2 - 0.2, top + 0.02, D / 2 + 0.01] });
  collide(ctx, [L + 0.04, top, D + 0.04], [0, top / 2, 0]);
  return finish(ctx, o, { size: [L + 0.04, top, D + 0.04], offset: [0, top / 2, 0] });
}

export interface BoardTableOptions extends PropOptions {
  length?: number;
  width?: number;
}

/**
 * BOARDROOM TABLE — the hero feature of the level.
 *
 * A 9 m veneered slab at 0.74 m with a steel edge trim down both long sides. Both trims are
 * registered as single unbroken grinds, and the top is rideable: land on it off the kicker at
 * the room's south end, manual the length of it, and drop out of the far doorway. That is the
 * longest single-feature line in the building and it is deliberately the thing you can see
 * through the glazing from the hallway.
 *
 * ONE collider for the whole slab, and the trestles are inside its footprint, so there is no
 * hole under the table to get stuck in. ~520 tris at 9 m.
 */
export function makeBoardTable(o?: BoardTableOptions): THREE.Group {
  const ctx = begin('boardTable', o, 409);
  const L = o?.length ?? 9.0;
  const W = o?.width ?? 1.85;
  const H = 0.74;
  const topT = 0.075;
  const uv: [number, number] = [Math.max(2, Math.round(L / 1.4)), 1];

  // The slab.
  ctx.root.add(mesh(cbox(L, topT, W, 0.016, uv), MAT.wood, { pos: [0, H - topT / 2, 0] }));
  // Steel edge trim: the grind surface, and the specular line that makes a 9 m plank read.
  for (const s of [-1, 1]) {
    ctx.root.add(mesh(sboxUV(L + 0.02, 0.035, 0.07, Math.round(L), 1), MAT.grindSteel, {
      pos: [0, H - 0.018, s * (W / 2 - 0.03)], cast: false,
    }));
  }
  // Trestle bases, well inside the slab footprint.
  const trestles = Math.max(2, Math.round(L / 3.2));
  for (let i = 0; i < trestles; i++) {
    const x = -L / 2 + (L / trestles) * (i + 0.5);
    ctx.root.add(mesh(cbox(0.14, H - topT, W - 0.7, 0.014), MAT.deskFrame, { pos: [x, (H - topT) / 2, 0] }));
    ctx.root.add(mesh(sbox(0.34, 0.05, W - 0.5), MAT.deskFrame, { pos: [x, 0.025, 0], cast: false }));
  }
  // Cable spine down the centre, plus the row of grommet caps.
  ctx.root.add(mesh(sbox(L - 1.2, 0.05, 0.22), MAT.plastic, { pos: [0, H - 0.28, 0], cast: false }));
  if (ctx.variant === 0) {
    const ports = Math.max(2, Math.round(L / 1.6));
    for (let i = 0; i < ports; i++) {
      ctx.root.add(mesh(disc(0.055, 8), MAT.chrome, {
        pos: [-L / 2 + (L / ports) * (i + 0.5), H + 0.003, 0], cast: false,
      }));
    }
  }

  const gz = W / 2 - 0.03;
  ctx.grinds.push({ start: [-L / 2 + 0.3, H + 0.02, gz], end: [L / 2 - 0.3, H + 0.02, gz] });
  ctx.grinds.push({ start: [-L / 2 + 0.3, H + 0.02, -gz], end: [L / 2 - 0.3, H + 0.02, -gz] });
  collide(ctx, [L, H, W], [0, H / 2, 0]);
  return finish(ctx, o, { size: [L, H, W], offset: [0, H / 2, 0] });
}

/**
 * SERVER RACK — a 42U cabinet, perforated door, blue status LEDs and a cable comb overhead.
 *
 * Racks are placed in ROWS with a skateable aisle between them, which is what makes the
 * server room the level's technical section: a slalom you take at speed with a hard cold
 * light on it, not a room you get stuck in. ~330 tris.
 */
export function makeServerRack(o?: PropOptions): THREE.Group {
  const ctx = begin('serverRack', o, 411);
  const r = ctx.rng;
  const W = 0.62;
  const D = 1.02;
  const H = 2.0;

  ctx.root.add(mesh(cbox(W, H, D, 0.018, [1, 3]), MAT.chairShell, { pos: [0, H / 2, 0] }));
  // Perforated front door, set back so the frame reads.
  ctx.root.add(mesh(sbox(W - 0.08, H - 0.14, 0.02), MAT.plastic, { pos: [0, H / 2, D / 2 + 0.005], cast: false }));
  // The kit inside: 1U slabs with status LEDs. Two emissive rows, not twenty — the LEDs are
  // one emissive quad per band, which is what keeps the room inside its draw-call budget.
  const bands = ctx.variant === 0 ? 7 : 4;
  for (let i = 0; i < bands; i++) {
    const y = 0.28 + i * ((H - 0.5) / bands);
    ctx.root.add(mesh(sbox(W - 0.14, 0.055, 0.02), MAT.cabinetGrey, { pos: [0, y, D / 2 + 0.018], cast: false }));
    if (r.chance(0.75)) {
      ctx.root.add(mesh(quad(W - 0.30, 0.018), ['screenOn', { emissive: SCREEN_TINTS[r.chance(0.75) ? 0 : 1] }], {
        pos: [0, y, D / 2 + 0.032], cast: false, receive: false,
      }));
    }
  }
  // Plinth and the overhead cable comb.
  ctx.root.add(mesh(sbox(W + 0.04, 0.06, D + 0.04), MAT.deskFrame, { pos: [0, 0.03, 0], cast: false }));
  ctx.root.add(mesh(sbox(W + 0.10, 0.05, 0.16), MAT.deskFrame, { pos: [0, H + 0.06, 0], cast: false }));

  ctx.lights.push({ kind: 'point', offset: [0, H * 0.55, D / 2 + 0.5], color: 0x5aa2e8, intensity: 0.7, distance: 4.0 });
  collide(ctx, [W, H, D], [0, H / 2, 0]);
  return finish(ctx, o, { size: [W, H, D], offset: [0, H / 2, 0] });
}

export interface StairFlightOptions extends PropOptions {
  /** Number of treads. */
  steps?: number;
  /** Clear width of the flight, metres. */
  width?: number;
  /** Total rise, metres. Riser height must stay under Game.STEP_HEIGHT — see below. */
  rise?: number;
  /** Total run along +Z, metres. The flight climbs toward +Z. */
  run?: number;
  /** Handrail down the middle of the flight as well as both sides. */
  centreRail?: boolean;
}

/**
 * STAIR FLIGHT — a classic Tony Hawk stair set, and this level's way upstairs.
 *
 * THE RISER HEIGHT IS THE WHOLE DESIGN. Game.STEP_HEIGHT is 0.42 m: anything shorter than
 * that the casters roll straight up instead of stopping on. So a flight whose risers are
 * 0.30 m is RIDEABLE IN BOTH DIRECTIONS with no special-case physics anywhere — you can push
 * up it, and you can bomb down it and take the whole set as a gap. A flight with 0.45 m
 * risers would be a wall with a texture on it.
 *
 * Each step is modelled and collided as a SOLID BLOCK from the floor up, not as a tread on
 * stringers, so there is no cavity under the stair for the chair to end up inside.
 *
 * The handrails are the real prize: three unbroken sloped grinds the length of the flight,
 * which is the single most-recognisable trick line in the genre. ~700 tris at 14 steps.
 */
export function makeStairFlight(o?: StairFlightOptions): THREE.Group {
  const ctx = begin('stairFlight', o, 413);
  const n = Math.max(2, Math.round(o?.steps ?? 14));
  const W = o?.width ?? 5.4;
  const rise = o?.rise ?? 4.2;
  const run = o?.run ?? 10.0;
  const r = rise / n;
  const g = run / n;
  const uv: [number, number] = [Math.max(1, Math.round(W / 1.4)), 1];

  for (let i = 0; i < n; i++) {
    const h = (i + 1) * r;
    const z = -run / 2 + g * (i + 0.5);
    ctx.root.add(mesh(cbox(W, h, g, 0.012, uv), MAT.ledgeStone, { pos: [0, h / 2, z] }));
    // Steel nosing on every tread: the bright line that makes a stair set legible, and the
    // thing the casters actually clatter over.
    ctx.root.add(mesh(sboxUV(W, 0.022, 0.05, Math.round(W), 1), MAT.grindSteel, {
      pos: [0, h + 0.01, z - g / 2 + 0.025], cast: false,
    }));
    collide(ctx, [W, h, g], [0, h / 2, z]);
  }

  // ---- handrails: sloped grinds the full length of the flight ----
  const slope = Math.atan2(rise, run);
  const railLen = Math.hypot(rise, run);
  const railY = (z: number) => ((z + run / 2) / run) * rise;
  const RAIL_UP = 0.92;
  const xs: number[] = [-(W / 2 - 0.16), W / 2 - 0.16];
  if (o?.centreRail ?? true) xs.push(0);

  for (const x of xs) {
    ctx.root.add(mesh(cyl(0.035, 0.035, railLen, 8), MAT.railSteel, {
      pos: [x, rise / 2 + RAIL_UP, 0], rot: [Math.PI / 2 - slope, 0, 0],
    }));
    const posts = Math.max(2, Math.round(run / 2.0));
    for (let i = 0; i <= posts; i++) {
      const z = -run / 2 + (run / posts) * i;
      const base = railY(z);
      ctx.root.add(mesh(sbox(0.05, RAIL_UP, 0.05), MAT.railSteel, { pos: [x, base + RAIL_UP / 2, z], cast: false }));
    }
    ctx.grinds.push({
      start: [x, RAIL_UP + 0.04, -run / 2 + 0.4],
      end: [x, rise + RAIL_UP + 0.04, run / 2 - 0.4],
    });
  }

  return finish(ctx, o, { size: [W, rise, run], offset: [0, rise / 2, 0] });
}

export interface ElevatorCarOptions extends PropOptions {
  width?: number;
  depth?: number;
  height?: number;
}

/**
 * ELEVATOR CAR — the platform half of the level's working lift.
 *
 * ONLY THE FLOOR PAN COLLIDES, and it is 0.12 m thick with its top surface at the car's
 * origin. The three walls and the ceiling are geometry only. That is not laziness: a car with
 * solid walls is a 2 x 2 m box the player can be carried up inside and cannot leave, which is
 * the exact defect this whole pass exists to remove. With open walls the lift is a moving
 * platform you can ride, ollie off, or fall off — and never a cell.
 *
 * The caller owns the motion (see OfficeInterior.movers). ~300 tris.
 */
export function makeElevatorCar(o?: ElevatorCarOptions): THREE.Group {
  const ctx = begin('elevatorCar', o, 415);
  const W = o?.width ?? 3.4;
  const D = o?.depth ?? 3.4;
  const H = o?.height ?? 2.5;
  const uv: [number, number] = [Math.round(W), 1];

  // Floor pan — the only collider.
  ctx.root.add(mesh(cbox(W, 0.12, D, 0.012, uv), MAT.chrome, { pos: [0, -0.06, 0] }));
  ctx.root.add(mesh(quad(W - 0.1, D - 0.1), MAT.plastic, { pos: [0, 0.005, 0], rot: [-Math.PI / 2, 0, 0], cast: false }));
  // Three brushed-steel walls, NON-COLLIDING. Open side faces +Z.
  const panels: [number, number, number, number][] = [
    [0, -(D / 2 - 0.03), W, 0],
    [-(W / 2 - 0.03), 0, D, Math.PI / 2],
    [W / 2 - 0.03, 0, D, Math.PI / 2],
  ];
  for (const [px, pz, len, rot] of panels) {
    // Painted steel: bare metal shows only what it reflects, and from the floor that is the dark under the balcony.
    ctx.root.add(mesh(cbox(len, H, 0.06, 0.01, [Math.round(len), 2]), ['ceilingGrid', { color: 0x9aa7b3, roughness: 0.42 }], {
      pos: [px, H / 2, pz], rot: [0, rot, 0], cast: false,
    }));
    ctx.root.add(mesh(cbox(len - 0.1, 0.05, 0.09, 0.01), MAT.railSteel, {
      pos: [px, 0.98, pz], rot: [0, rot, 0], cast: false,
    }));
  }
  // Lit ceiling raft and the floor-indicator strip: the two things that read as a lift.
  ctx.root.add(mesh(cbox(W - 0.2, 0.08, D - 0.2, 0.01), MAT.plastic, { pos: [0, H - 0.04, 0], cast: false }));
  ctx.root.add(mesh(quad(W - 0.36, D - 0.36), ['screenOn', { emissive: 0xfff0d0 }], {
    pos: [0, H - 0.09, 0], rot: [Math.PI / 2, 0, 0], cast: false, receive: false,
  }));
  ctx.root.add(mesh(quad(0.44, 0.14), ['screenOn', { emissive: SCREEN_TINTS[0] }], {
    pos: [0, 1.9, -(D / 2 - 0.07)], cast: false, receive: false,
  }));

  ctx.lights.push({ kind: 'point', offset: [0, H - 0.35, 0], color: 0xffd9a0, intensity: 1.1, distance: 6.0 });
  collide(ctx, [W, 0.12, D], [0, -0.06, 0]);
  return finish(ctx, o, { size: [W, 0.12, D], offset: [0, -0.06, 0] });
}

/**
 * ELEVATOR DOOR SET — the wall dressing that tells the player where the lift is, from range.
 * Brushed-steel leaves, an architrave, a call panel and a lit floor indicator. Never collides:
 * it is a facing on a wall the level has already built. ~160 tris.
 */
export function makeElevatorDoors(o?: PropOptions): THREE.Group {
  const ctx = begin('elevatorDoors', o, 417);
  ctx.root.userData.mount = 'wall';
  const W = 2.2;
  const H = 2.5;

  ctx.root.add(mesh(cbox(W + 0.3, H + 0.22, 0.09, 0.014, [2, 2]), MAT.railSteel, { pos: [0, (H + 0.22) / 2, 0], cast: false }));
  for (const s of [-1, 1]) {
    ctx.root.add(mesh(cbox(W / 2 - 0.02, H, 0.06, 0.01, [1, 3]), MAT.chrome, { pos: [s * (W / 4), H / 2, 0.05], cast: false }));
  }
  ctx.root.add(mesh(quad(0.5, 0.16), ['screenOn', { emissive: SCREEN_TINTS[1] }], { pos: [0, H + 0.16, 0.075], cast: false, receive: false }));
  ctx.root.add(mesh(cbox(0.16, 0.30, 0.05, 0.01), MAT.plastic, { pos: [W / 2 + 0.28, 1.15, 0.03], cast: false }));
  ctx.root.add(mesh(quad(0.07, 0.07), ['screenOn', { emissive: 0xffb24a }], { pos: [W / 2 + 0.28, 1.20, 0.062], cast: false, receive: false }));
  return finish(ctx, o, { size: [0, 0, 0], offset: [0, 0, 0] });
}

export interface GlazedScreenOptions extends PropOptions {
  /** Height of the solid/glazed screen. Grind edge lands at height + 0.08. */
  height?: number;
}

/**
 * GLAZED SCREEN — the partition every conference room and corner office in this level is
 * walled with: an aluminium-framed glass panel on a low solid base, with a laminate cap rail.
 *
 * IT IS DELIBERATELY NO TALLER THAN A CUBICLE PANEL. Full-height glazing looks better in a
 * still and is a trap in motion: a room walled to the ceiling has exactly as many ways out as
 * it has doorways, and a player who lands inside it at speed has to find one. At 1.32 m the
 * screen is a grind rail on the way past and an ollie on the way out, so every glazed room in
 * the building is escapable from any point inside it, in any direction. You can still see
 * straight through it, which is the whole reason the glass is there. ~90 tris per 5 m.
 */
export function makeGlazedScreen(lengthMetres: number, o?: GlazedScreenOptions): THREE.Group {
  const ctx = begin('glazedScreen', o, 419);
  const L = Math.max(0.4, lengthMetres);
  const H = o?.height ?? 1.32;
  const capH = 0.08;
  const top = H + capH;
  const baseH = 0.30;
  const uv: [number, number] = [Math.max(1, Math.round(L / 1.4)), 1];

  ctx.root.add(mesh(cbox(L, baseH, 0.09, 0.012, uv), MAT.cabinetGrey, { pos: [0, baseH / 2, 0] }));
  ctx.root.add(mesh(cbox(L - 0.06, H - baseH - 0.02, 0.035, 0.006, uv), MAT.glass, { pos: [0, baseH + (H - baseH) / 2, 0], cast: false }));
  // Mullions every ~1.6 m, so the glazing has a frame instead of being an invisible slab.
  const mull = Math.max(1, Math.round(L / 1.6));
  for (let i = 0; i <= mull; i++) {
    ctx.root.add(mesh(sbox(0.05, H - baseH, 0.075), MAT.railSteel, {
      pos: [-L / 2 + (L / mull) * i, baseH + (H - baseH) / 2, 0], cast: false,
    }));
  }
  ctx.root.add(mesh(cbox(L + 0.02, capH, 0.14, 0.018, uv), MAT.panelCap, { pos: [0, H + capH / 2, 0] }));

  ctx.grinds.push({ start: [-L / 2, top, 0], end: [L / 2, top, 0] });
  collide(ctx, [L, top, 0.14], [0, top / 2, 0]);
  return finish(ctx, o, { size: [L, top, 0.14], offset: [0, top / 2, 0] });
}

// ===========================================================================
// OFFICE-THEMED SKATE FEATURES
//
// Owner: "The items in this office don't really make sense, why would there be a ramp and a
// rail and a funbox in an office?" So every skate feature on the Cubicle Chaos floor is now
// something an office actually has, pressed into service after hours:
//   kicker        -> a whiteboard laid over stacked copier-paper boxes
//   quarter pipe  -> the curved town-hall projection screen, showing the STONKS chart
//   ledge         -> the lobby planter run
//   manual pad    -> a low lounge coffee table on a rug
//   rail          -> the reception queue barrier (steel rail on posts)
// Same footprints, heights and colliders as the plain features levelsim scored.
// ===========================================================================

const SCREEN_MATS = new Map<ScreenShow, THREE.MeshStandardMaterial>();
let WHITEBOARD_DOODLE_MAT: THREE.MeshStandardMaterial | null = null;

function canvasMat(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, emissive = false): THREE.MeshStandardMaterial {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d')!;
  draw(g);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: emissive ? 0.35 : 0.6, metalness: 0.0 });
  if (emissive) { m.emissive = new THREE.Color(0xffffff); m.emissiveMap = tex; m.emissiveIntensity = 0.55; }
  return m;
}

/**
 * What a town-hall screen is showing. The three screens along the atrium's south wall used to run
 * the same chart with the same number, which in one glance made the room's biggest props read as
 * copy-paste. Each now has its own meeting, and the gap over it is named after what is on it.
 */
export type ScreenShow = 'bullRun' | 'earnings' | 'allHands';
export const SCREEN_SHOWS: readonly ScreenShow[] = ['bullRun', 'earnings', 'allHands'];

function screenGround(g: CanvasRenderingContext2D, W: number, H: number, top: string, bottom: string, grid: string): void {
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, top); grad.addColorStop(1, bottom);
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  g.strokeStyle = grid; g.lineWidth = 2;
  for (let x = 0; x <= W; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  for (let y = 0; y <= H; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
}

/** v runs up the ramp (row 0 = the lip), so "up" on the canvas is up the wall. */
const SCREEN_ART: Record<ScreenShow, (g: CanvasRenderingContext2D, W: number, H: number) => void> = {
  // The stock, going to the moon: candles and a line.
  bullRun(g, W, H) {
    screenGround(g, W, H, '#0b1a2e', '#10263f', 'rgba(120,170,220,0.18)');
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    let y = H * 0.84;
    const pts: [number, number][] = [];
    for (let x = 40; x < W - 30; x += 34) {
      const ny = Math.max(46, y - (rnd() * 34 - 12));
      g.fillStyle = ny < y ? '#27d17f' : '#e2504c';
      g.fillRect(x - 8, Math.min(y, ny), 16, Math.max(6, Math.abs(ny - y)));
      g.fillRect(x - 1, Math.min(y, ny) - 12, 2, Math.abs(ny - y) + 24);
      pts.push([x, ny]); y = ny;
    }
    g.strokeStyle = '#6dffb0'; g.lineWidth = 6; g.beginPath();
    pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py))); g.stroke();
    g.fillStyle = '#ffffff'; g.font = 'bold 84px Arial'; g.fillText('STONKS', 52, 116);
    g.fillStyle = '#6dffb0'; g.font = 'bold 62px Arial'; g.fillText('▲ +420.69%', 52, 192);
    g.fillStyle = 'rgba(255,255,255,0.6)'; g.font = '28px Arial'; g.fillText('TSP  •  INTRADAY  •  DELAYED 15 MINUTES', 52, H - 24);
  },
  // The quarterly numbers: bars that only go one way, and the guidance line.
  earnings(g, W, H) {
    screenGround(g, W, H, '#2a1430', '#3b1a2c', 'rgba(255,190,120,0.12)');
    const bars = [0.18, 0.24, 0.22, 0.34, 0.41, 0.4, 0.58, 0.82];
    const x0 = W * 0.42, bw = 70, gap = 34, base = H - 74;
    bars.forEach((v, i) => {
      const x = x0 + i * (bw + gap), h = v * (H - 150);
      g.fillStyle = i === bars.length - 1 ? '#ffd23f' : '#e8743b'; g.fillRect(x, base - h, bw, h);
      g.fillStyle = 'rgba(255,255,255,0.65)'; g.font = '26px Arial'; g.fillText(`Q${(i % 4) + 1}`, x + 18, base + 36);
    });
    g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 4; g.beginPath(); g.moveTo(x0 - 20, base); g.lineTo(W - 40, base); g.stroke();
    g.fillStyle = '#ffffff'; g.font = 'bold 74px Arial'; g.fillText('EARNINGS', 52, 112); g.fillText('CALL', 52, 190);
    g.fillStyle = '#ffd23f'; g.font = 'bold 46px Arial'; g.fillText('BEAT BY 1¢', 52, 270);
    g.fillStyle = 'rgba(255,255,255,0.7)'; g.font = '30px Arial'; g.fillText('Guidance: raised', 52, 330); g.fillText('Questions: none', 52, 372);
  },
  // The whole company on one call.
  allHands(g, W, H) {
    screenGround(g, W, H, '#13343a', '#0d262b', 'rgba(160,230,220,0.08)');
    const cols = 5, tw = 176, th = 164, gx = 18, x0 = W - cols * (tw + gx) - 26, y0 = 62;
    const who = [['TS', '#e8743b'], ['HR', '#c0498b'], ['CFO', '#3f7fd0'], ['IT', '#46a06a'], ['LEGAL', '#8a6bd1'], ['OPS', '#d1a23a'], ['CEO', '#d14b45'], ['PR', '#4aa7b8'], ['R&D', '#7f9a3c'], ['+412', '#5c6b73']];
    who.forEach(([name, color], i) => {
      const x = x0 + (i % cols) * (tw + gx), y = y0 + Math.floor(i / cols) * (th + 22);
      g.fillStyle = '#1f4a52'; g.fillRect(x, y, tw, th);
      g.fillStyle = color; g.beginPath(); g.arc(x + tw / 2, y + th / 2 - 8, 50, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffffff'; g.font = `bold ${name.length > 3 ? 26 : 36}px Arial`; g.textAlign = 'center'; g.fillText(name, x + tw / 2, y + th / 2 + 4); g.textAlign = 'left';
      if (i === 0) { g.strokeStyle = '#6dffb0'; g.lineWidth = 7; g.strokeRect(x, y, tw, th); }
    });
    g.fillStyle = '#ffffff'; g.font = 'bold 78px Arial'; g.fillText('ALL', 52, 118); g.fillText('HANDS', 52, 198);
    g.fillStyle = '#ff5a4c'; g.beginPath(); g.arc(68, 262, 14, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff'; g.font = 'bold 36px Arial'; g.fillText('LIVE', 94, 275);
    g.fillStyle = 'rgba(255,255,255,0.7)'; g.font = '30px Arial'; g.fillText('You are on mute', 52, 332);
  },
};

function screenMaterial(show: ScreenShow): THREE.MeshStandardMaterial {
  const cached = SCREEN_MATS.get(show);
  if (cached) return cached;
  // 3:1, the unrolled shape of the ramps they cover, so nothing on them is stretched.
  const m = canvasMat(1536, 512, (g) => SCREEN_ART[show](g, 1536, 512), true);
  // A screen lights itself. Shiny and room-lit, it carried a hot white glare the size of a car
  // right where the coping is; matte, it glows evenly and the picture survives.
  m.roughness = 0.82; m.color.setHex(0x8c8c8c); m.emissiveIntensity = 0.75;
  SCREEN_MATS.set(show, m);
  return m;
}

/** A whiteboard someone has been very enthusiastic on. */
function whiteboardDoodleMaterial(): THREE.MeshStandardMaterial {
  if (WHITEBOARD_DOODLE_MAT) return WHITEBOARD_DOODLE_MAT;
  WHITEBOARD_DOODLE_MAT = canvasMat(512, 512, (g) => {
    g.fillStyle = '#d9dee2'; g.fillRect(0, 0, 512, 512);   // not paper-white: under 60 fluorescents that blooms to a blank slab
    g.translate(512, 512); g.scale(-1, -1);   // the board's face UVs are upside down seen from the run-up
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.strokeStyle = '#2a55a8'; g.lineWidth = 6;
    g.beginPath(); g.moveTo(40, 470); g.lineTo(40, 60); g.moveTo(40, 470); g.lineTo(470, 470); g.stroke();
    g.strokeStyle = '#2f8a4a'; g.lineWidth = 9;
    g.beginPath(); g.moveTo(60, 420); g.lineTo(160, 380); g.lineTo(230, 400); g.lineTo(330, 250); g.lineTo(440, 90); g.stroke();
    g.beginPath(); g.moveTo(400, 95); g.lineTo(445, 85); g.lineTo(440, 132); g.stroke();
    g.fillStyle = '#c0392b'; g.font = 'bold 54px Comic Sans MS, Arial';
    g.fillText('SYNERGY!', 110, 150);
    g.fillStyle = '#2a55a8'; g.font = 'bold 38px Comic Sans MS, Arial';
    g.fillText('Q3 GOALS', 250, 330);
    g.strokeStyle = '#c0392b'; g.lineWidth = 5;
    g.beginPath(); g.ellipse(335, 318, 110, 38, -0.1, 0, Math.PI * 2); g.stroke();
  });
  // A kicker face is tilted up at the ceiling: on the mezzanine, 3.8 m nearer the troffers, it
  // bloomed to a white slab. Matte and a shade down keeps the doodles readable on both floors.
  WHITEBOARD_DOODLE_MAT.roughness = 0.85;
  WHITEBOARD_DOODLE_MAT.color.setHex(0xc2c6ca);
  return WHITEBOARD_DOODLE_MAT;
}

/**
 * KICKER: a whiteboard laid over stacked copier-paper boxes. The board is the ride surface,
 * its aluminium tray edge is the lip (and a grind), the boxes show at the sides and back.
 * Collider: the true wedge (see wedgeShell).
 */
export function makeWhiteboardKicker(o?: { width?: number; depth?: number; height?: number; seed?: number }): THREE.Group {
  const w = o?.width ?? 3.4, d = o?.depth ?? 1.8, h = o?.height ?? 0.85;
  const ctx = begin('whiteboardKicker', o, 4601);
  const r = ctx.rng;
  // Box stacks: columns across the width, rising toward the back, following the slope.
  const bw = 0.43, bd = 0.3, bh = 0.27;
  const cols = Math.max(2, Math.round(w / bw));
  const rows = Math.max(2, Math.floor(d / bd));
  for (let c = 0; c < cols; c++) {
    const x = -w / 2 + (c + 0.5) * (w / cols);
    for (let k = 0; k < rows; k++) {
      const z = -d / 2 + (k + 0.5) * (d / rows);
      const slopeY = h * ((z + d / 2) / d);
      const n = Math.floor(slopeY / bh);
      for (let s = 0; s < n; s++) {
        ctx.root.add(mesh(cbox(w / cols - 0.03, bh - 0.01, d / rows - 0.02, 0.01), MAT.cardboard,
          { pos: [x + r.range(-0.01, 0.01), bh * s + bh / 2, z], rot: [0, r.range(-0.03, 0.03), 0] }));
      }
    }
  }
  // The board itself, on the slope.
  const len = Math.hypot(d, h);
  const tilt = Math.atan2(h, d);
  const board = new THREE.Group();
  board.position.set(0, h / 2, 0);
  board.rotation.x = -tilt;
  board.add(mesh(cbox(w, 0.035, len, 0.008), MAT.metal, { pos: [0, -0.02, 0] }));
  const face = mesh(quad(w - 0.08, len - 0.08), whiteboardDoodleMaterial(), { pos: [0, 0.0, 0], rot: [-Math.PI / 2, 0, 0], cast: false });
  board.add(face);
  ctx.root.add(board);
  // Marker tray = the lip.
  ctx.root.add(mesh(sbox(w, 0.035, 0.07), MAT.chrome, { pos: [0, h + 0.005, d / 2 - 0.04] }));
  ctx.grinds.push({ start: [-w / 2, h + 0.02, d / 2 - 0.055], end: [w / 2, h + 0.02, d / 2 - 0.055] });
  ctx.colliders.push({ type: 'wedge', size: [w, h, d], offset: [0, 0, 0] });
  return finish(ctx, o as PropOptions, { size: [w, h, d], offset: [0, h / 2, 0] });
}

/**
 * QUARTER PIPE: the curved town-hall projection screen. The plywood transition underneath,
 * with the STONKS chart projected on the ride face.
 */
/** The plywood and coping steel every quarter pipe is built from, for swept transitions. */
export function rampMaterials(): { plywood: THREE.MeshStandardMaterial; coping: THREE.MeshStandardMaterial } {
  // Smooth-shaded copies: the library's flatShading reads as authored planes on a box, but on a
  // surface curved both ways it turns every quad of the sweep into a visible tile.
  const smooth = (m: THREE.MeshStandardMaterial) => { const c = m.clone(); c.flatShading = false; return c; };
  return { plywood: smooth(mat(MAT.plywood)), coping: smooth(mat(MAT.grindPolish)) };
}

export function makeScreenQuarterPipe(o?: QuarterPipeOptions & { show?: ScreenShow }): THREE.Group {
  const g = makeQuarterPipe(o);
  const w = o?.width ?? 4.2, d = o?.depth ?? 1.9, h = o?.height ?? 1.5;
  // A curved strip following the transition profile, 6 mm proud of it, with its own UVs so
  // the chart reads the right way up: u across the width, v up the wall.
  const seg = 16;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const t = (i / seg) * Math.PI / 2;
    const z = -d / 2 + d * Math.sin(t), y = h * (1 - Math.cos(t));
    // Normal of the profile (pointing out of the ramp, toward -z / +y).
    const nz = -h * Math.sin(t), ny = d * Math.cos(t); const nl = Math.hypot(nz, ny) || 1;
    for (const s of [-1, 1]) {
      // 4 cm proud: the plywood under it is a FACETED arc (5-8 segments) and anything closer
      // z-fights with the facets in horizontal bands.
      pos.push(s * (w / 2 - 0.06), y + (ny / nl) * 0.04, z + (nz / nl) * 0.04);
      uv.push(s < 0 ? 1 : 0, i / seg);   // viewed from the room (-z), +x is screen-left
    }
  }
  for (let i = 0; i < seg; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();
  const screen = new THREE.Mesh(geo, screenMaterial(o?.show ?? 'bullRun'));
  screen.receiveShadow = true;
  g.add(screen);
  return g;
}

/** MANUAL PAD: a low lounge coffee table on a rug. Top at `height`; rolled onto, manualled across. */
export function makeLoungeTable(o?: { width?: number; depth?: number; height?: number; seed?: number }): THREE.Group {
  const w = o?.width ?? 3.0, d = o?.depth ?? 2.0, h = o?.height ?? 0.3;
  const ctx = begin('loungeTable', o, 4603);
  const r = ctx.rng;
  ctx.root.add(mesh(sbox(w + 1.2, 0.01, d + 1.0), ['cubicleFabric', { color: 0x7a4a3a }], { pos: [0, 0.005, 0], cast: false }));
  ctx.root.add(mesh(cbox(w, 0.06, d, 0.015), MAT.deskTop, { pos: [0, h - 0.03, 0] }));
  ctx.root.add(mesh(cbox(w - 0.2, h - 0.08, d - 0.2, 0.01), MAT.deskFrame, { pos: [0, (h - 0.06) / 2, 0] }));
  // Magazines and a mug, flat enough never to matter.
  for (let i = 0; i < 3; i++) {
    ctx.root.add(mesh(sbox(0.3, 0.012, 0.22), ['darkPlastic', { color: [0xc0392b, 0x2a55a8, 0xe7b428][i] }],
      { pos: [r.range(-w / 3, w / 3), h + 0.006 + i * 0.012, r.range(-d / 4, d / 4)], rot: [0, r.range(0, 3), 0], cast: false }));
  }
  collide(ctx, [w, h, d], [0, h / 2, 0]);
  return finish(ctx, o as PropOptions, { size: [w, h, d], offset: [0, h / 2, 0] });
}

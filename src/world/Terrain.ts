/**
 * GROUND THAT IS NOT FLAT. One height function gives the mesh, the collider and where everything stands, so nothing floats.
 * Colour is painted per point (trail, moss, wet ground) over a tiling surface.
 */
import * as THREE from 'three';
import { clonePatched } from '../materials/MaterialPatch';
import type { PlaceKit } from './PlaceKit';

export type Height = (x: number, z: number) => number;
export interface Pad { x: number; z: number; r: number; soft?: number; h?: number }
const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** The same land with level places in it: each pad takes the height of its own middle. */
export function withPads(raw: Height, pads: Pad[]): Height {
  const hs = pads.map((p) => p.h ?? raw(p.x, p.z)); return (x, z) => { let y = raw(x, z); pads.forEach((p, i) => { const w = 1 - ss(p.r, p.r + (p.soft ?? 4), Math.hypot(x - p.x, z - p.z)); if (w > 0) y += (hs[i] - y) * w; }); return y; };
}
export function layTerrain(k: PlaceKit, mat: THREE.MeshStandardMaterial, h: Height, x0: number, x1: number, z0: number, z1: number, cell: number, tint: (x: number, z: number, y: number, slope: number) => [number, number, number], o: { solid?: [number, number, number, number] } = {}): THREE.Mesh {
  const nx = Math.round((x1 - x0) / cell), nz = Math.round((z1 - z0) / cell), pos = new Float32Array((nx + 1) * (nz + 1) * 3), nor = new Float32Array(pos.length), uv = new Float32Array((nx + 1) * (nz + 1) * 2), col = new Float32Array(pos.length), idx: number[] = [], solid: number[] = [], S = o.solid ?? [x0, x1, z0, z1], e = 0.35;
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const q = j * (nx + 1) + i, x = x0 + ((x1 - x0) * i) / nx, z = z0 + ((z1 - z0) * j) / nz, y = h(x, z), dx = (h(x + e, z) - h(x - e, z)) / (2 * e), dz = (h(x, z + e) - h(x, z - e)) / (2 * e), l = Math.hypot(dx, 1, dz); pos.set([x, y, z], q * 3); nor.set([-dx / l, 1 / l, -dz / l], q * 3); uv.set([x / 2.6, z / 2.6], q * 2); col.set(tint(x, z, y, Math.hypot(dx, dz)), q * 3);
    if (i < nx && j < nz) { const a = q, b = q + 1, c = q + nx + 1, d = c + 1, f = (i + j) % 2 ? [a, c, b, b, c, d] : [a, c, d, a, d, b]; idx.push(...f); if (x >= S[0] - cell && x <= S[1] && z >= S[2] - cell && z <= S[3]) solid.push(...f); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('uv1', g.getAttribute('uv')); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
  const m = clonePatched(mat); m.vertexColors = true; const mesh = new THREE.Mesh(g, m); mesh.name = 'terrain'; mesh.receiveShadow = true; k.addLoose(mesh); k.trimesh({ vertices: pos, indices: Uint32Array.from(solid) }); return mesh;
}
/** Shortest way from a point to a path of points. */
export function toPath(pts: [number, number][], x: number, z: number): number { let best = 1e9; for (let i = 0; i + 1 < pts.length; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], ux = bx - ax, uz = bz - az, t = Math.min(1, Math.max(0, ((x - ax) * ux + (z - az) * uz) / (ux * ux + uz * uz))); best = Math.min(best, Math.hypot(x - ax - ux * t, z - az - uz * t)); } return best; }

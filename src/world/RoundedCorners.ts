/**
 * RoundedCorners — corners you can ride past.
 *
 * Two shapes a wall-hugging line meets at full speed, and what each should do to it:
 *
 *   DOOR JAMB (convex)   A square one stops a chair dead. The first fix stood a post turned 45 degrees
 *                        on it, which also stuck 0.75 m out of a flush wall into both rooms: the swerve
 *                        harness hit those posts more than anything else on the level. A radius takes
 *                        material AWAY instead, so nothing protrudes anywhere.
 *   ROW END (convex)     The same idea for the end of a free-standing run: a bullnose.
 *
 * Collision is the visible surface, as a sheet trimesh, like the ramps.
 */
import * as THREE from 'three';

export interface CurvedPanel {
  geometry: THREE.BufferGeometry;
  trimesh: { vertices: Float32Array; indices: Uint32Array };
}

/** A vertical sheet through `pts` (x, z, outward nx, nz), from y0 to y1, facing along the normals. */
export function verticalSheet(pts: { x: number; z: number; nx: number; nz: number }[], y0: number, y1: number, uvScale = 0.4): CurvedPanel {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], idx: number[] = [];
  let run = 0;
  pts.forEach((p, i) => {
    if (i > 0) run += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z);
    pos.push(p.x, y0, p.z, p.x, y1, p.z);
    nor.push(p.nx, 0, p.nz, p.nx, 0, p.nz);
    uv.push(run * uvScale, y0 * uvScale, run * uvScale, y1 * uvScale);
  });
  // Wind every quad so its front is the side the normal is on.
  const a = pts[0], b = pts[1];
  const flip = (b.x - a.x) * a.nz - (b.z - a.z) * a.nx < 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const p = 2 * i, q = p + 1, r = p + 2, s = p + 3;
    if (flip) idx.push(p, q, r, r, q, s); else idx.push(p, r, q, r, s, q);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute('uv1', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(idx);
  return { geometry, trimesh: { vertices: new Float32Array(pos), indices: new Uint32Array(idx) } };
}

/**
 * The radius between a room wall and the side wall of a corridor that opens through it.
 *
 * @param x  the room wall's plane   @param z  the corridor side wall's plane
 * @param sx +1/-1: from the room wall INTO the wall, i.e. down the corridor
 * @param sz +1/-1: from the opening INTO the wall
 */
export function jambCurve(x: number, z: number, sx: number, sz: number, r: number, segments = 10): { x: number; z: number; nx: number; nz: number }[] {
  const cx = x + sx * r, cz = z + sz * r;
  return Array.from({ length: segments + 1 }, (_, i) => {
    const t = (i / segments) * Math.PI / 2;
    const nx = -sx * Math.cos(t), nz = -sz * Math.sin(t);
    return { x: cx + nx * r, z: cz + nz * r, nx, nz };
  });
}

/**
 * The collider for a convex curve: a fan of overlapping boxes behind it, one per segment, each flush
 * with the visible surface. SOLID, not a sheet. A chair at 19 m/s covers 0.3 m a step, so it was
 * regularly halfway through a sheet by the time the solver saw it, and then met the square end of the
 * wall behind: a dead stop on a corner that had been rounded precisely to avoid one.
 */
export function curveColliders(
  curve: { x: number; z: number; nx: number; nz: number }[], y0: number, y1: number, depth = 0.42,
): { position: THREE.Vector3; halfExtents: THREE.Vector3; rotationY: number }[] {
  const out: { position: THREE.Vector3; halfExtents: THREE.Vector3; rotationY: number }[] = [];
  for (let i = 0; i < curve.length - 1; i++) {
    const a = curve[i], b = curve[i + 1];
    const nl = Math.hypot(a.nx + b.nx, a.nz + b.nz) || 1, nx = (a.nx + b.nx) / nl, nz = (a.nz + b.nz) / nl;
    const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, half = Math.hypot(b.x - a.x, b.z - a.z) / 2;
    out.push({
      position: new THREE.Vector3(mx - nx * depth, (y0 + y1) / 2, mz - nz * depth),
      halfExtents: new THREE.Vector3(half, (y1 - y0) / 2, depth), rotationY: Math.atan2(nx, nz),
    });
  }
  return out;
}

/** The r x r square of floor (or ceiling) that rounding a jamb uncovers. Faces up, or down. */
export function jambPatch(x: number, z: number, sx: number, sz: number, r: number, y: number, down = false): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(r, r);
  g.rotateX(down ? Math.PI / 2 : -Math.PI / 2);
  g.translate(x + sx * r / 2, y, z + sz * r / 2);
  g.setAttribute('uv1', g.getAttribute('uv'));
  return g;
}

/** Half a cylinder closing off the end of a run of width 2r at (x, z), bulging along sz. */
export function bullnoseCurve(x: number, z: number, sz: number, r: number, segments = 12): { x: number; z: number; nx: number; nz: number }[] {
  return Array.from({ length: segments + 1 }, (_, i) => {
    const t = (i / segments) * Math.PI;
    const nx = -Math.cos(t), nz = sz * Math.sin(t);
    return { x: x + nx * r, z: z + nz * r, nx, nz };
  });
}

/** Radius of every corridor door jamb. */
export const JAMB_R = 1.0;

/**
 * The atrium's wall panelling carried down a corridor: a navy dado, a timber rail and a skirting on the
 * wall z = const, following the floor as it climbs. `floor` lists [x, y] along the run; `face` is +1 if
 * the wall looks toward +z.
 */
export function wainscot(floor: [number, number][], z: number, face: number, mats: { dado: THREE.Material; rail: THREE.Material; skirt: THREE.Material }): THREE.Mesh[] {
  const band = (y0: number, y1: number, out: number, mat: THREE.Material, uvScale: number) => {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    const push = (p: number[], t: number[]) => { pos.push(...p); uv.push(...t); return pos.length / 3 - 1; };
    for (let i = 0; i + 1 < floor.length; i++) {
      const [xa, ya] = floor[i], [xb, yb] = floor[i + 1], zf = z + face * out;
      const quad = (a: number[], b: number[], c: number[], d: number[], h: number) => {
        const i0 = push(a, [xa * uvScale, 0]), i1 = push(b, [xb * uvScale, 0]), i2 = push(c, [xb * uvScale, h * uvScale]), i3 = push(d, [xa * uvScale, h * uvScale]);
        if (face > 0) idx.push(i0, i1, i2, i0, i2, i3); else idx.push(i0, i2, i1, i0, i3, i2);
      };
      quad([xa, ya + y0, zf], [xb, yb + y0, zf], [xb, yb + y1, zf], [xa, ya + y1, zf], y1 - y0);
      quad([xa, ya + y1, zf], [xb, yb + y1, zf], [xb, yb + y1, z], [xa, ya + y1, z], out);       // top edge
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    g.computeVertexNormals(); g.setAttribute('uv1', g.getAttribute('uv'));
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m;
  };
  return [band(0, 1.15, 0.025, mats.dado, 0.4), band(1.15, 1.235, 0.06, mats.rail, 0.5), band(0, 0.14, 0.05, mats.skirt, 0.5)];
}

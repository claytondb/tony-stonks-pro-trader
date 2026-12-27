/**
 * WINDOWS — a run of tall glazing high on a wall, and the hole it makes for the sun.
 *
 * The glass is a pane in front of the plaster whose shader draws the sky (HDRSky.ts), so nothing is
 * cut out of the wall and no collider changes: the building the player skates is exactly the one it
 * was. What IS cut is the wall's double in the sun's shadow map: `blockers` are solid boxes with real
 * openings where the panes are, so each mullion lays its own bar across the patch of sun on the floor.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GOLDEN_HOUR, windowMaterial } from '../rendering/HDRSky';
import { MaterialLibrary } from '../materials/MaterialLibrary';

/** Late afternoon, low over the south-east corner: same compass bearing as the ceiling key, so the two sets of shadows agree. */
export const WINDOW_SUN = new THREE.Vector3(0.801, 0.407, 0.439).normalize();

export interface WindowRun {
  /** A point on the wall plane, and the way the wall faces (rotation of a +z plane). */
  x: number; z: number; rotY: number;
  /** Extent along the wall either side of that point, and the glass's sill and head. */
  u0: number; u1: number; y0: number; y1: number;
  /** Bay width, roughly; it is adjusted to fit. */
  bay?: number;
}

let glass: THREE.ShaderMaterial | null = null;
const glassMaterial = () => (glass ??= windowMaterial(GOLDEN_HOUR, WINDOW_SUN));

const PIER = 0.34, FRAME = 0.07;

export function buildWindowRun(r: WindowRun): { group: THREE.Group; blockers: THREE.Mesh[] } {
  const len = r.u1 - r.u0, n = Math.max(1, Math.round(len / (r.bay ?? 3.4))), pitch = len / n;
  const panes: THREE.BufferGeometry[] = [], steel: THREE.BufferGeometry[] = [], blockers: THREE.Mesh[] = [];
  const group = new THREE.Group(); group.name = 'windowRun';
  group.position.set(r.x, 0, r.z); group.rotation.y = r.rotY;
  const box = (list: THREE.BufferGeometry[], u: number, y: number, d: number, w: number, h: number, t: number) => {
    const g = new THREE.BoxGeometry(w, h, t); g.translate(u, y, d); list.push(g);
  };
  const h = r.y1 - r.y0, transom = r.y0 + h * 0.7;
  for (let i = 0; i < n; i++) {
    const a = r.u0 + i * pitch + PIER / 2, b = r.u0 + (i + 1) * pitch - PIER / 2, c = (a + b) / 2, w = b - a;
    const g = new THREE.PlaneGeometry(w, h); g.translate(c, (r.y0 + r.y1) / 2, 0.02); panes.push(g);
    // Frame, two mullions and a transom.
    for (const u of [a, b]) box(steel, u, (r.y0 + r.y1) / 2, 0.05, FRAME, h + FRAME, 0.1);
    for (const y of [r.y0, r.y1]) box(steel, c, y, 0.05, w, FRAME, 0.1);
    for (const u of [a + w / 3, a + (2 * w) / 3]) box(steel, u, (r.y0 + r.y1) / 2, 0.045, 0.045, h, 0.07);
    box(steel, c, transom, 0.045, w, 0.045, 0.07);
    // A sill deep enough to catch the light.
    box(steel, c, r.y0 - 0.06, 0.11, w + 0.16, 0.05, 0.22);
  }
  const frameMat = MaterialLibrary.get('darkPlastic', { color: 0x59626e, roughness: 0.42 });
  const add = (list: THREE.BufferGeometry[], mat: THREE.Material, name: string) => {
    const m = new THREE.Mesh(mergeGeometries(list, false)!, mat); list.forEach((g) => g.dispose());
    m.name = name; m.castShadow = false; m.receiveShadow = mat !== glass; group.add(m);
  };
  add(panes, glassMaterial(), 'windowGlass');
  add(steel, frameMat, 'windowFrames');
  group.updateMatrixWorld(true);

  // The sun's version of the same wall: piers and bars solid, glass open.
  const solid = (u0: number, u1: number, y0: number, y1: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(u1 - u0, y1 - y0, 0.12), BLOCK);
    m.position.set((u0 + u1) / 2, (y0 + y1) / 2, 0).applyMatrix4(group.matrixWorld); m.rotation.y = r.rotY;
    m.castShadow = true; blockers.push(m);
  };
  for (let i = 0; i <= n; i++) solid(r.u0 + i * pitch - PIER / 2, r.u0 + i * pitch + PIER / 2, r.y0, r.y1);
  for (let i = 0; i < n; i++) {
    const a = r.u0 + i * pitch + PIER / 2, w = pitch - PIER;
    for (const f of [1 / 3, 2 / 3]) solid(a + w * f - 0.035, a + w * f + 0.035, r.y0, r.y1);
    solid(a, a + w, transom - 0.035, transom + 0.035);
  }
  return { group, blockers };
}

const BLOCK = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });

/** A plain solid wall or slab for the sun's shadow map, by its world extents. */
export function sunBlock(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.1, x1 - x0), Math.max(0.1, y1 - y0), Math.max(0.1, z1 - z0)), BLOCK);
  m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); m.castShadow = true;
  return m;
}

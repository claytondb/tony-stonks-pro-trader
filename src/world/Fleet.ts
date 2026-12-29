/**
 * EVERYTHING WITH AN ENGINE. `tools/sculpt/fleet.py` makes the shapes (public/rig/fleet.bin); this paints them and parks them.
 * However many are parked, a level's vehicles are one mesh per surface: paint, glass, trim, rims, lamps.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { loadSculpture, sculptureGeometry, type Sculpture } from '../player/Sculpture';

export type VehicleKind = 'sedan' | 'suv' | 'van' | 'cab' | 'heli' | 'rotor' | 'tailrotor';
export interface Parked { kind: VehicleKind; x: number; y?: number; z: number; yaw?: number; pitch?: number; color?: number; /** Lamps on. */ lit?: boolean; rim?: number; scale?: number }
/** Colours real cars come in, in about the shares they come in. */
export const CAR_PAINTS = [0xd8d9d6, 0x2b2e33, 0x8d9398, 0x1c2f55, 0x7e1f22, 0xe4e2db, 0x4a5157, 0x31503f, 0xa9a08c, 0x5a2226, 0x3d6a8f, 0xb8bcc0];
/** Length, width and height, metres. */
export const VEHICLE_SIZE: Record<'sedan' | 'suv' | 'van' | 'cab', [number, number, number]> = { sedan: [4.6, 1.81, 1.435], suv: [4.84, 1.97, 1.88], van: [5.65, 2.02, 2.42], cab: [2.8, 2.26, 2.56] };

let fleet: Sculpture | null = null;
export async function readyFleet(): Promise<void> { fleet ??= await loadSculpture('fleet'); }

let mats: Record<string, THREE.Material> | null = null;
function materials(): Record<string, THREE.Material> {
  const S = (name: string, roughness: number, metalness: number, env = 1) => new THREE.MeshStandardMaterial({ name, vertexColors: true, roughness, metalness, envMapIntensity: env });
  return (mats ??= { paint: S('carPaint', 0.3, 0.3, 0.9), glass: S('carGlass', 0.08, 0, 1.2), trim: S('carTrim', 0.72, 0, 0.6), rim: S('carRim', 0.36, 0.75), lamp: S('carLamp', 0.16, 0, 1),
    lampOn: new THREE.MeshBasicMaterial({ name: 'carLampOn', vertexColors: true }) });
}
const palette = (p: Parked) => ({ body: p.color ?? CAR_PAINTS[0], glass: 0x1a2126, trim: 0x1b1c1e, head: 0xdfe5ea, tail: 0x8c1014, chrome: 0xc6cace, tyre: 0x17181a, rim: p.rim ?? 0xa6abb0, under: 0x0c0d0e, blade: 0x23262a });

/** Merge a car park. Add the result with `kit.addLoose` (it is already as few meshes as it can be). */
export function parkFleet(list: Parked[]): THREE.Group {
  const root = new THREE.Group(), M = materials(), bucket = new Map<string, THREE.BufferGeometry[]>(); root.name = 'fleet';
  const put = (k: string, g: THREE.BufferGeometry) => { const b = bucket.get(k); if (b) b.push(g); else bucket.set(k, [g]); };
  const at = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ');
  for (const p of list) {
    at.compose(new THREE.Vector3(p.x, p.y ?? 0, p.z), q.setFromEuler(e.set(p.pitch ?? 0, p.yaw ?? 0, 0)), new THREE.Vector3().setScalar(p.scale ?? 1));
    const cell = `${Math.floor(p.x / 45)},${Math.floor(p.z / 45)}`;      // forty-five metres of car park at a time, so what is behind you is not drawn
    const groups = fleet?.head.groups.filter((g) => g.joint === p.kind) ?? [];
    for (const g of groups) {
      const geo = sculptureGeometry(fleet!, g, palette(p), 0.18, false); geo.applyMatrix4(at);
      const on = g.surf === 'lamp' && p.lit;
      if (on) { const c = geo.getAttribute('color') as THREE.BufferAttribute; for (let i = 0; i < c.count; i++) { const front = c.getX(i) < c.getZ(i) * 1.6; c.setXYZ(i, front ? 3.4 : 2.6, front ? 3.1 : 0.10, front ? 2.5 : 0.06); } }
      put(`${on ? 'lampOn' : g.surf}|${cell}`, geo);
    }
    if (!groups.length && p.kind !== 'rotor' && p.kind !== 'tailrotor') {      // the file never arrived: something solid still stands there
      const [l, w, h] = VEHICLE_SIZE[p.kind as 'sedan'] ?? [6, 1.6, 2.2]; const geo = new THREE.BoxGeometry(w, h * 0.8, l); geo.translate(0, h * 0.5, 0); geo.applyMatrix4(at);
      const c = new THREE.Color().setHex(p.color ?? 0x888888), n = geo.getAttribute('position').count; geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => [c.r, c.g, c.b][i % 3]), 3)); put(`paint|${cell}`, geo);
    }
  }
  for (const [key, geos] of bucket) {
    const k = key.split('|')[0], m = new THREE.Mesh(mergeGeometries(geos, false)!, M[k]); geos.forEach((g) => g.dispose());
    m.name = `fleet:${k}`; m.castShadow = k === 'paint' || k === 'glass' || k === 'trim'; m.receiveShadow = true; root.add(m);
  }
  return root;
}

/**
 * What a chair meets: the car's own side view, from the front bumper over the bonnet, up the screen, along the roof and
 * down the back. So a car is a pair of banks with a table between them, which is how anybody on wheels sees one.
 * Profile points are (along, up), nose first.
 */
export const VEHICLE_PROFILE: Record<'sedan' | 'suv' | 'van', [number, number][]> = {
  sedan: [[2.28, 0], [2.28, 0.60], [2.02, 0.76], [1.05, 0.93], [0.24, 1.42], [-0.98, 1.41], [-1.76, 0.98], [-2.22, 0.94], [-2.30, 0.80], [-2.30, 0]],
  suv: [[2.40, 0], [2.40, 0.86], [2.18, 1.03], [1.22, 1.13], [0.46, 1.86], [-2.16, 1.84], [-2.38, 1.12], [-2.42, 0]],
  van: [[2.75, 0], [2.75, 0.80], [2.45, 1.07], [1.95, 1.27], [1.0, 2.36], [0.2, 2.42], [-2.76, 2.40], [-2.90, 1.2], [-2.90, 0]],
};

/** The helicopter with its rotors on. Turn it with the function it comes with. */
export function helicopter(color: number, lit = true): { group: THREE.Group; spin: (t: number, speed: number) => void } {
  const group = parkFleet([{ kind: 'heli', x: 0, z: 0, color, lit }]), main = parkFleet([{ kind: 'rotor', x: 0, z: 0 }]), tail = parkFleet([{ kind: 'tailrotor', x: 0, z: 0 }]); main.position.set(0, 2.74, 0.15); tail.position.set(-0.16, 2.14, -5.1); group.add(main, tail);
  // At speed the blades are a grey disc.
  const disc = new THREE.Mesh(new THREE.CircleGeometry(4.4, 40), new THREE.MeshBasicMaterial({ color: 0x20242a, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })); disc.rotation.x = -Math.PI / 2; disc.position.set(0, 2.78, 0.15); group.add(disc);
  return { group, spin: (t, v) => { main.rotation.y = t * 21 * v; tail.rotation.x = t * 47 * v; (disc.material as THREE.MeshBasicMaterial).opacity = 0.26 * v; } };
}

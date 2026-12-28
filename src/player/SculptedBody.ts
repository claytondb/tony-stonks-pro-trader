/**
 * SculptedBody — a sculpture (tools/sculpt) over a rig of plain joints that something else poses.
 *
 * The rig has a joint at each bend and nothing between. Here every bone of the sculpture gets its place in the world from those,
 * just before it is drawn: the joints as they are, half-way joints so a limb folded to 140 degrees does not pinch flat, and
 * whatever else the figure has. Nothing here is in the scene graph; three.js reads only each bone's world matrix.
 */
import * as THREE from 'three';
import { sculptureGeometry, type Sculpture } from './Sculpture';

/** One bone: where it is now, and where it was in the sculpture. */
export interface Part { p: THREE.Vector3; q: THREE.Quaternion; bp: THREE.Vector3; bq: THREE.Quaternion; m: THREE.Matrix4 }
export const RAD = Math.PI / 180, X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), ONE = new THREE.Quaternion();
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), _q = Q(), _q2 = Q(), _q3 = Q(), _r = Q(), _v = V(), _s = V();
export const about = (axis: THREE.Vector3, deg: number, out = new THREE.Quaternion()) => out.setFromAxisAngle(axis, deg * RAD);
/** `q`, but never turned further than `deg`. */
export function limited(q: THREE.Quaternion, deg: number): THREE.Quaternion {
  if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); const a = 2 * Math.acos(Math.max(-1, Math.min(1, q.w))) / RAD; return a > deg ? q.slerp(ONE, 1 - deg / a) : q;
}

export abstract class SculptedBody {
  readonly root = new THREE.Group();
  protected readonly parts = new Map<string, Part>(); protected readonly list: Part[] = []; protected scale = 1;
  private readonly skeleton: THREE.Skeleton; private readonly last = new Float32Array(16);
  /** Set when the pose has changed; between that and the next change the sums are done once, however many times he is drawn. */
  protected stale = true;

  constructor(protected readonly data: Sculpture, private readonly joints: Map<string, THREE.Object3D>, private readonly anchor: string) {
    for (const [name, m] of data.head.bones) { const part: Part = { p: V(), q: Q(), bp: V(), bq: Q(), m: new THREE.Matrix4() }; new THREE.Matrix4().fromArray(m).decompose(part.bp, part.bq, _s); this.parts.set(name, part); this.list.push(part); }
    const bones = this.list.map((p) => { const b = new THREE.Bone(); b.matrixWorld = p.m; return b; }), inverse = this.list.map((p) => new THREE.Matrix4().compose(p.bp, p.bq, _s.set(1, 1, 1)).invert());
    this.skeleton = new THREE.Skeleton(bones, inverse); const send = this.skeleton.update.bind(this.skeleton), at = joints.get(anchor)!;
    this.skeleton.update = () => { const e = at.matrixWorld.elements; if (!this.stale && e.every((x, i) => Math.fround(x) === this.last[i])) return; this.last.set(e); this.stale = false; this.settle(); send(); };
  }
  protected wear(materials: Record<string, THREE.Material>, palette: Record<string, number>, dark: Record<string, number>, bounds?: THREE.Sphere, shared?: Map<string, THREE.BufferGeometry>): void {
    for (const g of this.data.head.groups) {
      const geo = shared?.get(g.surf) ?? sculptureGeometry(this.data, g, palette, dark[g.surf] ?? 0.5, true); shared?.set(g.surf, geo);
      const mesh = new THREE.SkinnedMesh(geo, materials[g.surf]); mesh.name = `${this.root.name}_${g.surf}`; mesh.castShadow = mesh.receiveShadow = true; mesh.bind(this.skeleton, new THREE.Matrix4()); if (bounds) mesh.boundingSphere = bounds.clone(); else mesh.frustumCulled = false; this.root.add(mesh);
    }
  }
  protected part(n: string): Part { return this.parts.get(n)!; }
  /** Put `out` where it would be if it had never moved against `parent`, then turn it by `q` about itself. */
  protected follow(out: Part, parent: Part, q?: THREE.Quaternion): void {
    _q.copy(parent.bq).invert(); _v.copy(out.bp).sub(parent.bp).applyQuaternion(_q).multiplyScalar(this.scale).applyQuaternion(parent.q); out.p.copy(parent.p).add(_v);
    out.q.copy(parent.q).multiply(_q.multiply(out.bq)); if (q) out.q.multiply(q);
  }
  /** Turned half as far as `child` has turned against `parent`, and in the same place. */
  protected half(out: Part, parent: Part, child: Part): void {
    _q.copy(parent.bq).invert().multiply(child.bq); _q2.copy(parent.q).invert().multiply(child.q); _q3.copy(_q).invert(); _r.copy(_q2).multiply(_q3); if (_r.w < 0) _r.set(-_r.x, -_r.y, -_r.z, -_r.w); _r.slerp(ONE, 0.5);
    out.q.copy(parent.q).multiply(_r).multiply(_q); out.p.copy(child.p);
  }
  /** Joints first, then `solve`, then the matrices. */
  protected settle(): void {
    for (const [k, o] of this.joints) { const p = this.part(k); o.matrixWorld.decompose(p.p, p.q, _s); if (k === this.anchor) this.scale = _s.x; }
    this.solve(); _s.setScalar(this.scale); for (const p of this.list) p.m.compose(p.p, p.q, _s);
  }
  protected abstract solve(): void;
  dispose(): void { this.root.removeFromParent(); this.skeleton.dispose(); }
}

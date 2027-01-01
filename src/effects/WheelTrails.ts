/**
 * WHEEL TRAILS — two thin streaks of light laid on the floor behind the casters, longer the faster he goes and not there at all at a
 * push-around speed. They stay where they were laid, so the eye reads them as ground going past. One mesh, no allocation per frame.
 */
import * as THREE from 'three';

const N = 26, SIDE = 0.24, WIDTH = 0.032, FROM = 9, FULL = 17;

export class WheelTrails {
  private readonly mesh: THREE.Mesh; private readonly pos: THREE.BufferAttribute; private readonly col: THREE.BufferAttribute;
  /** Newest first: where each wheel was, the way across, and how bright it was laid. */
  private readonly at = Array.from({ length: N }, () => ({ p: new THREE.Vector3(), r: new THREE.Vector3(1, 0, 0), a: 0 })); private readonly r = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    const geo = new THREE.BufferGeometry(), idx: number[] = []; this.pos = new THREE.BufferAttribute(new Float32Array(N * 4 * 3), 3); this.col = new THREE.BufferAttribute(new Float32Array(N * 4 * 3), 3);
    geo.setAttribute('position', this.pos); geo.setAttribute('color', this.col);
    for (let i = 0; i < N - 1; i++) for (const w of [0, 2]) { const a = i * 4 + w, b = a + 4; idx.push(a, a + 1, b, a + 1, b + 1, b); } geo.setIndex(idx);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    this.mesh.name = 'wheelTrails'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; scene.add(this.mesh);
  }

  /** `speed` is 0 when he is off the ground: what is laid stays and fades. */
  update(dt: number, chair: THREE.Object3D, speed: number, up: THREE.Vector3): void {
    const h = this.at.pop()!; this.at.unshift(h); this.r.set(1, 0, 0).applyQuaternion(chair.quaternion).addScaledVector(up, -this.r.dot(up)).normalize();
    h.p.copy(chair.position).addScaledVector(up, -0.68); h.r.copy(this.r); h.a = speed > 0 ? Math.min(1, Math.max(0, (speed - FROM) / (FULL - FROM))) : 0;
    // Put somewhere else (a restart, a checkpoint): nothing joins the two places.
    if (h.p.distanceToSquared(this.at[1].p) > 4) for (const q of this.at) { q.p.copy(h.p); q.a = 0; }
    const fade = Math.exp(-2.2 * dt);
    for (let i = 0; i < N; i++) {
      const q = this.at[i]; if (i) q.a *= fade; const u = 1 - i / (N - 1), k = q.a * u * u * 0.15;
      for (let s = 0; s < 2; s++) for (let e = 0; e < 2; e++) { const o = i * 4 + s * 2 + e, x = (s ? 1 : -1) * SIDE + (e ? 1 : -1) * WIDTH * u; this.pos.setXYZ(o, q.p.x + q.r.x * x, q.p.y + q.r.y * x, q.p.z + q.r.z * x); this.col.setXYZ(o, k, k * 0.92, k * 0.74); }
    }
    this.pos.needsUpdate = this.col.needsUpdate = true;
  }
}

/**
 * RenderInterpolator — draws the 60 Hz simulation at whatever rate the display runs.
 *
 * The game steps physics at a fixed 1/60 s and used to draw whatever the last step left behind. On a
 * 144 Hz monitor that is 58% of frames in which nothing moves at all, and on a 60 Hz one a beat every
 * time the two clocks slip past each other (tools/clock.mjs measures both). This keeps the transform of
 * a few objects from the last two steps and, for the duration of the draw only, places them where
 * they are BETWEEN those steps.
 *
 * Only what the eye locks onto is tracked: the chair, its tilt, the camera and the officers. The
 * simulation never sees an interpolated value: restore() puts the stepped transforms back.
 */
import * as THREE from 'three';

interface Track {
  obj: THREE.Object3D;
  p0: THREE.Vector3; p1: THREE.Vector3;
  q0: THREE.Quaternion; q1: THREE.Quaternion;
  fov0: number; fov1: number;
  seen: boolean;
}

/** Farther than this in one step is a respawn or a camera cut, not motion. 20 m/s is 0.33 m. */
const TELEPORT = 1.2;

export class RenderInterpolator {
  private tracks = new Map<THREE.Object3D, Track>();
  private applied = false;

  track(obj: THREE.Object3D): void {
    if (this.tracks.has(obj)) return;
    this.tracks.set(obj, {
      obj, p0: new THREE.Vector3(), p1: new THREE.Vector3(),
      q0: new THREE.Quaternion(), q1: new THREE.Quaternion(), fov0: 0, fov1: 0, seen: false,
    });
  }

  untrack(obj: THREE.Object3D): void { this.tracks.delete(obj); }

  /** Call immediately before every fixed step. */
  beforeStep(): void {
    for (const t of this.tracks.values()) {
      t.p0.copy(t.obj.position); t.q0.copy(t.obj.quaternion);
      t.fov0 = (t.obj as THREE.PerspectiveCamera).isPerspectiveCamera ? (t.obj as THREE.PerspectiveCamera).fov : 0;
      t.seen = true;
    }
  }

  /** Place everything `alpha` of the way from the previous step to the latest one. */
  apply(alpha: number): void {
    if (this.applied) return;
    this.applied = true;
    const a = Math.max(0, Math.min(1, alpha));
    for (const t of this.tracks.values()) {
      const cam = (t.obj as THREE.PerspectiveCamera).isPerspectiveCamera ? t.obj as THREE.PerspectiveCamera : null;
      t.p1.copy(t.obj.position); t.q1.copy(t.obj.quaternion); if (cam) t.fov1 = cam.fov;
      if (!t.seen || t.p0.distanceToSquared(t.p1) > TELEPORT * TELEPORT) continue;
      t.obj.position.lerpVectors(t.p0, t.p1, a);
      t.obj.quaternion.slerpQuaternions(t.q0, t.q1, a);
      if (cam && Math.abs(t.fov1 - t.fov0) > 1e-4) { cam.fov = t.fov0 + (t.fov1 - t.fov0) * a; cam.updateProjectionMatrix(); }
    }
  }

  /** Put the simulated transforms back. Always pairs with apply(). */
  restore(): void {
    if (!this.applied) return;
    this.applied = false;
    for (const t of this.tracks.values()) {
      t.obj.position.copy(t.p1); t.obj.quaternion.copy(t.q1);
      const cam = (t.obj as THREE.PerspectiveCamera).isPerspectiveCamera ? t.obj as THREE.PerspectiveCamera : null;
      if (cam && cam.fov !== t.fov1) { cam.fov = t.fov1; cam.updateProjectionMatrix(); }
    }
  }
}

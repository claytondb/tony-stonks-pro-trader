/**
 * THE TRAIL — coins along the line, so that the way round can be seen without being told. They sit a wheel's height off the floor, lie along
 * the top of a rail, and hang where the flight off a ramp goes: following them is riding the line, and jumping for them is the jump.
 * What he takes comes back half a lap later. One mesh, one draw.
 */
import * as THREE from 'three';
import type { FlowPlan, P3 } from './Line';

const EVERY = 2.6, REACH = 1.5, BACK = 22, FIRST = 1;

/** Where the coins hang: every couple of metres of the line, raised to wherever the rider will be there. */
export function trailOf(plan: FlowPlan, clear: (x: number, z: number) => boolean = () => true): P3[] {
  const L = plan.loop, out: P3[] = []; let run = EVERY;
  for (let i = FIRST; i < L.length - 2; i++) {
    run += Math.hypot(L[i][0] - L[i - 1][0], L[i][2] - L[i - 1][2]); if (run < EVERY || !clear(L[i][0], L[i][2])) continue; run = 0; const [x, y, z] = L[i]; let up = 0.62;
    for (const it of plan.items) {
      if (it.kind === 'gap' || it.kind === 'table') {
        const dx = x - it.at[0], dz = z - it.at[2], o = dx * Math.sin(it.yaw) + dz * Math.cos(it.yaw), a = Math.abs(dx * Math.cos(it.yaw) - dz * Math.sin(it.yaw)); if (a > 2) continue;
        if (it.kind === 'gap') { const lip = -it.span / 2, u = (o - lip - 5.6) / 5.6; if (o >= lip && u <= 1) up = Math.max(up, 0.75 + 2.2 * (1 - u * u)); else if (o < lip && o > lip - 2) up = Math.max(up, 0.62 + it.h * (1 + (o - lip) / 2)); }
        else if (Math.abs(o) < it.top / 2 + 0.6) up = Math.max(up, it.h + 0.62);
      } else for (let k = 0; k + 1 < it.pts.length; k++) { const p = it.pts[k], q = it.pts[k + 1], ux = q[0] - p[0], uz = q[2] - p[2], t = Math.min(1, Math.max(0, ((x - p[0]) * ux + (z - p[2]) * uz) / (ux * ux + uz * uz))); if (Math.hypot(x - p[0] - ux * t, z - p[2] - uz * t) < 0.8) up = Math.max(up, it.h + 0.75); }
    }
    out.push([x, y + up, z]);
  }
  return out;
}

export class Trail {
  readonly mesh: THREE.InstancedMesh; private readonly gone: Float32Array; private t = 0; private streak = 0; private last = -9; private readonly m = new THREE.Matrix4(); private readonly q = new THREE.Quaternion(); private readonly s = new THREE.Vector3(); private readonly v = new THREE.Vector3(); private readonly Y = new THREE.Vector3(0, 1, 0);
  constructor(readonly at: P3[]) {
    const g = new THREE.CylinderGeometry(0.2, 0.2, 0.05, 18); g.rotateX(Math.PI / 2); this.mesh = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ color: 0xffc62e, metalness: 0.55, roughness: 0.28, emissive: 0xffa400, emissiveIntensity: 0.55 }), Math.max(1, at.length)); this.mesh.name = 'trail'; this.mesh.count = at.length; this.mesh.frustumCulled = false; this.mesh.castShadow = false; this.gone = new Float32Array(at.length); this.update(0, null);
  }
  /** Returns how many he has just taken; `combo` is how many in a row, for the pitch of the chime. */
  update(dt: number, rider: THREE.Vector3 | null): { took: number; combo: number } {
    this.t += dt; let took = 0;
    for (let i = 0; i < this.at.length; i++) {
      const [x, y, z] = this.at[i]; if (this.gone[i] > 0) this.gone[i] = Math.max(0, this.gone[i] - dt); else if (rider && Math.abs(rider.x - x) < REACH && Math.abs(rider.z - z) < REACH && Math.abs(rider.y - y) < 1.5) { this.gone[i] = BACK; took++; }
      const k = this.gone[i] > 0 ? (BACK - this.gone[i] < 0.12 ? 1.5 : 0) : 1; this.m.compose(this.v.set(x, y + 0.05 * Math.sin(this.t * 3 + i * 0.6), z), this.q.setFromAxisAngle(this.Y, this.t * 2.6 + i * 0.35), this.s.setScalar(k || 1e-5)); this.mesh.setMatrixAt(i, this.m);
    }
    this.mesh.instanceMatrix.needsUpdate = true; if (took) { this.streak = this.t - this.last < 0.9 ? this.streak + took : took; this.last = this.t; } return { took, combo: this.streak };
  }
  dispose(): void { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); this.mesh.dispose(); }
}

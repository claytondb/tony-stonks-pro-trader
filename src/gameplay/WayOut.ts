/**
 * THE WAY OUT — which way to go NOW, not which way the exit is. From the exit outward it works out, a little each step, every place on
 * the floor he could get there from: along the flat, down off an edge, up a ramp or a hop, never through a wall. Then the arrow points
 * a few metres along the shortest of those, round the corner and up the right ramp.
 */
import * as THREE from 'three';
import type { PhysicsWorld } from '../physics/PhysicsWorld';

const CELL = 1.3, HOP = 1.0, FALL = 7, MOST = 9000, DOWN = { x: 0, y: -1, z: 0 };
interface Node { x: number; y: number; z: number; next: Node | null; cost: number; done: boolean }

export class WayOut {
  private readonly nodes = new Map<string, Node>(); private readonly queue: Node[][] = [[]]; private at = 0; private readonly goal = new THREE.Vector3();
  constructor(private readonly physics: PhysicsWorld, exit: THREE.Vector3) { this.goal.copy(exit); const n: Node = { x: exit.x, y: exit.y, z: exit.z, next: null, cost: 0, done: false }; this.nodes.set(this.key(n.x, n.y, n.z), n); this.queue[0].push(n); }
  private key(x: number, y: number, z: number): string { return `${Math.round(x / CELL)},${Math.round(y / 1.2)},${Math.round(z / CELL)}`; }
  private floor(x: number, from: number, z: number, reach: number): number | null { const h = this.physics.castRayNormal({ x, y: from, z }, DOWN, reach, undefined, true); return h && h.toi > 0.02 && h.normal.y > 0.25 ? from - h.toi : null; }

  /** Work out a few more. Returns true when there is nothing left to do. */
  grow(count = 24): boolean {
    while (count > 0) {
      while (this.at < this.queue.length && !this.queue[this.at]?.length) this.at++;
      if (this.at >= this.queue.length || this.nodes.size > MOST) return true;
      const b = this.queue[this.at].pop()!; if (b.done || b.cost !== this.at) continue; b.done = true; count--;
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        if (!dx && !dz) continue; const x = b.x + dx * CELL, z = b.z + dz * CELL, step = dx && dz ? 14 : 10;
        const level = this.floor(x, b.y + 1.5, z, 1.5 + HOP + 0.4), above = this.floor(x, b.y + FALL, z, FALL - 1.5);
        if (level !== null) this.join(b, x, level, z, step + (b.y - level > 0.45 ? 14 : 0)); if (above !== null) this.join(b, x, above, z, step + 6);
      }
    }
    return false;
  }
  private join(b: Node, x: number, y: number, z: number, extra: number): void {
    const cost = b.cost + extra, k = this.key(x, y, z), old = this.nodes.get(k); if (old && old.cost <= cost) return;
    const h = Math.max(y, b.y) + 0.55, dx = b.x - x, dz = b.z - z, l = Math.hypot(dx, dz); if (this.physics.castRayNormal({ x, y: h, z }, { x: dx / l, y: 0, z: dz / l }, l, undefined, true)) return;
    if (y - b.y > 0.5 && this.physics.castRayNormal({ x: b.x, y: h, z: b.z }, DOWN, h - b.y - 0.3, undefined, true)) return;      // the floor above is not a way down through it
    const n: Node = old && !old.done ? Object.assign(old, { x, y, z, next: b, cost }) : { x, y, z, next: b, cost, done: false }; this.nodes.set(k, n); (this.queue[cost] ??= []).push(n);
  }
  /** Where to point from here: `ahead` metres along the way, or the exit itself if this spot is not on it. */
  from(p: THREE.Vector3, ahead: number, out: THREE.Vector3): THREE.Vector3 {
    const best = this.near(p);
    if (!best) return out.copy(this.goal); let left = ahead, n: Node = best; while (n.next && left > 0) { left -= Math.hypot(n.next.x - n.x, n.next.z - n.z); n = n.next; } return out.set(n.x, n.y, n.z);
  }
  /** The place on the way from `start` that is `metres` short of the exit, or null while that is not worked out yet. */
  before(start: THREE.Vector3, metres: number): { x: number; z: number } | null { let n = this.near(start); if (!n) return null; while (n.next && (n.cost / 10) * CELL > metres) n = n.next; return n; }
  private near(p: THREE.Vector3): Node | null {
    let best: Node | null = null, d0 = Infinity; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) for (let k = -2; k <= 1; k++) { const n = this.nodes.get(this.key(p.x + i * CELL, p.y - 0.6 + k * 1.2, p.z + j * CELL)); if (!n) continue; const d = Math.hypot(n.x - p.x, (n.y - p.y + 0.7) * 2, n.z - p.z); if (d < d0) { d0 = d; best = n; } }
    return best;
  }
  /** Metres to go along the way, or -1 if this spot is not on it. */
  metres(p: THREE.Vector3): number { const n = this.near(p); return n ? (n.cost / 10) * CELL : -1; }
  get size(): number { return this.nodes.size; }
}

/** The arrow itself, over his head and in front of everything. */
export class GuideArrow {
  readonly mesh: THREE.Mesh; private yaw = 0; private pitch = 0; private shown = 0; private readonly tip = new THREE.Quaternion(); private readonly right = new THREE.Vector3(); private t = 0;
  constructor() {
    const s = new THREE.Shape([[-0.13, -0.5], [0.13, -0.5], [0.13, 0.08], [0.38, 0.08], [0, 0.56], [-0.38, 0.08], [-0.13, 0.08]].map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 }); g.translate(0, 0, -0.07); g.rotateX(Math.PI / 2);      // pointing along +z, lying flat
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x0fb552, depthTest: false, transparent: true, fog: false, toneMapped: false })); this.mesh.name = 'guideArrow'; this.mesh.renderOrder = 60; this.mesh.frustumCulled = false; this.mesh.scale.setScalar(1e-4);
  }
  update(dt: number, on: boolean, rider: THREE.Vector3, to: THREE.Vector3, camera: THREE.Camera): void {
    this.t += dt; this.shown += ((on ? 1 : 0) - this.shown) * (1 - Math.exp(-7 * dt)); const dx = to.x - rider.x, dz = to.z - rider.z, l = Math.hypot(dx, dz); if (l > 0.5) { const w = Math.atan2(dx, dz); let d = w - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw += d * (1 - Math.exp(-8 * dt)); } this.pitch += (Math.max(-0.7, Math.min(0.7, Math.atan2(to.y + 0.7 - rider.y, Math.max(3, l)))) - this.pitch) * (1 - Math.exp(-6 * dt));
    const push = 0.14 * Math.max(0, Math.sin(this.t * 7)); this.mesh.position.set(rider.x + Math.sin(this.yaw) * push, rider.y + 2.0, rider.z + Math.cos(this.yaw) * push); this.mesh.rotation.set(-this.pitch, this.yaw, 0, 'YXZ'); this.mesh.quaternion.premultiply(this.tip.setFromAxisAngle(this.right.set(1, 0, 0).applyQuaternion(camera.quaternion).setY(0).normalize(), 0.8));      // tipped up to face the lens: lying flat, an arrow pointing away is a line
    this.mesh.scale.setScalar(Math.max(1e-4, this.shown * 1.05));
  }
}

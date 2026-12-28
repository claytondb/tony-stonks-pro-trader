/**
 * CHAIR STUNTS — what the chair itself does in a trick. In THPS the board is the trick: it leaves the feet, turns over
 * in plain sight and is caught again. Ours never moved, so every flip looked like the same small kick. Here:
 *
 *   FLIPS   the chair drops out from under him, turns over the way the trick says, and comes back to be sat on.
 *   GRABS   rider and chair tip together, a different way for each, and stay there for as long as it is held.
 *   BAILS   the chair topples and spins to a stop; he goes over the front, rolls once and slides out on his face.
 *
 * The rider's own pose (arms, legs) stays TrickAnimator's. It has to place him on an untouched chair, so call
 * before() ahead of it and after() behind it.
 */
import * as THREE from 'three';

/** Whole turns over the trick: roll about the way he is going, yaw about the pole, pitch end over end. */
type Turns = { roll?: number; yaw?: number; pitch?: number };
const FLIPS: Record<string, Turns> = {
  kickflip: { roll: 1 }, heelflip: { roll: -1 }, pop_shove: { yaw: 1 }, impossible: { pitch: 1 },
  hardflip: { roll: 1, pitch: 1 }, swivel_flip: { roll: -1, yaw: 1 }, varial_flip: { roll: 1, yaw: 1 }, varial_heel: { roll: -1, yaw: -1 },
  double_kick: { roll: 2 }, double_heel: { roll: -2 }, fs_shove: { yaw: 2 }, double_impossible: { pitch: 2 },
  caster_kick: { roll: 2, pitch: 1 }, armrest_spin: { roll: -2, yaw: 1 }, '360_flip': { roll: 2, yaw: 2 },
  quarterly_report: { pitch: 2, yaw: 2 }, hostile_takeover: { roll: 3, yaw: 1 },
};
/** Degrees the pair tip while a grab is held (nose up, lean, twist), and how far he lets the chair hang away, metres. */
const GRABS: Record<string, [number, number, number, number]> = {
  // Twisted side-on to the camera behind him, or the chair hides the hand that has hold of it.
  indy: [-14, 38, 42, 0.1], melon: [-14, -38, -42, 0.1], nosegrab: [34, 10, 36, 0.06], tailgrab: [-40, -10, -36, 0.06],
  coffee_mug: [-14, -18, 24, 0], madonna: [-8, 34, -28, 0.10], benihana: [-26, -30, 0, 0.30], airwalk: [16, 22, 34, 0.26],
  keyboard_clutch: [-24, -34, -20, 0], monitor_hug: [-20, 38, 22, 0], golden_parachute: [-40, 0, 0, 0.34], pink_slip: [20, -40, 30, 0.2],
};
const RAD = Math.PI / 180, TAU = Math.PI * 2;
const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k); };
/** Chair body centre (0.7) to the middle of the chair, and that to its casters. */
const MID = -0.2, FOOT = 0.5, SEAT = 0.56;

export class ChairStunts {
  /** Holds the chair, turning about its middle. */
  readonly pivot = new THREE.Group();
  /** Added to the visual lean of rider and chair together, radians. */
  readonly tilt = new THREE.Vector3();
  private flip: { turns: Turns; t: number; dur: number; from: number } | null = null;
  private grab: [number, number, number, number] | null = null;
  private hang = 0;
  private down: { t: number; side: number } | null = null;
  private pop = 0;
  private reach = 2;
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private hip = new THREE.Vector3();
  private v = new THREE.Vector3();

  constructor(chairRoot: THREE.Object3D, private show: (scale: number) => void) {
    this.pivot.name = 'chairPivot';
    this.pivot.position.y = MID;
    chairRoot.position.y = -FOOT;
    this.pivot.add(chairRoot);
  }

  /** `seconds` until he is back on it. A bigger version of the same flip carries on from wherever the chair has got to. */
  /** Clear floor ahead of the chair, metres: a falling man stops short of whatever is there instead of ending up inside it. */
  room = 9;
  /** How much higher the floor is where he comes down: a low table, a kerb. */
  step = 0;
  /** How far ahead of the chair that is, metres. */
  get throw(): number { return this.reach; }

  startFlip(id: string, seconds: number): void {
    const turns = FLIPS[id];
    if (!turns) return;
    const size = (t: Turns) => Math.max(Math.abs(t.roll ?? 0), Math.abs(t.yaw ?? 0), Math.abs(t.pitch ?? 0));
    const from = this.flip ? Math.min(0.6, this.progress() * size(this.flip.turns) / size(turns)) : 0;
    this.flip = { turns, t: 0, dur: Math.max(0.12, seconds), from };
  }
  setGrab(id: string | null): void { this.grab = id ? GRABS[id] ?? [-12, 20, 0, 0] : null; }
  startBail(side: number): void { this.flip = null; this.grab = null; this.down = { t: 0, side: side < 0 ? -1 : 1 }; this.reach = 2; this.show(1); }
  /** Back in the chair: the pair spring up from nothing, so the jump from the floor reads as meant. */
  getUp(): void { if (!this.down) return; this.down = null; this.pop = 0.3; }
  reset(): void { this.flip = null; this.grab = null; this.down = null; this.pop = 0; this.hang = 0; this.tilt.set(0, 0, 0); this.before(); this.show(1); }

  private progress(): number { const f = this.flip!; const k = Math.min(1, f.t / f.dur); return f.from + (1 - f.from) * (k * 0.65 + ease(k) * 0.35); }

  before(): void { this.pivot.position.set(0, MID, 0); this.pivot.quaternion.identity(); this.pivot.scale.y = 1; this.pivot.updateMatrixWorld(true); }

  /** `weight`: how far down he is (TrickAnimator.weight). On the floor the seat gives under it, as a gas lift does. */
  after(dt: number, rider: THREE.Object3D | null, hipHeight: number, weight = 0, grounded = false): void {
    const g = this.grab, k = 1 - Math.exp(-15 * dt);
    this.tilt.x += ((g ? g[0] * RAD : 0) - this.tilt.x) * k;
    this.tilt.z += ((g ? g[1] * RAD : 0) - this.tilt.z) * k;
    this.tilt.y += ((g ? g[2] * RAD : 0) - this.tilt.y) * k;
    this.hang += ((g ? g[3] : 0) - this.hang) * k;
    let apart = this.hang;

    if (this.flip) {
      this.flip.t += dt;
      const p = this.progress(), { roll = 0, yaw = 0, pitch = 0 } = this.flip.turns;
      this.pivot.quaternion.setFromEuler(this.e.set(pitch * p * TAU, yaw * p * TAU, roll * p * TAU, 'YZX'));
      apart = Math.max(apart, 0.40 * Math.sin(Math.PI * Math.min(1, this.flip.t / this.flip.dur)) ** 0.7);
      if (this.flip.t >= this.flip.dur) this.flip = null;
    }
    // He hangs in the air above it; most of the gap is the chair dropping, so his head stays where the camera has it.
    this.pivot.position.y = MID - apart * 0.62;
    if (rider) rider.position.y += apart * 0.62;

    if (grounded && !this.down && !this.flip && weight > 0) {
      const sink = 0.30 * Math.min(1.1, weight);
      this.pivot.scale.y = 1 - sink; this.pivot.position.y -= FOOT * sink;   // the casters stay where they are
      if (rider) rider.position.y -= SEAT * sink;
    }

    if (this.down) this.tumble(dt, rider, hipHeight);
    if (this.pop > 0) { this.pop -= dt; const t = 1 - Math.max(0, this.pop) / 0.3; this.show(t >= 1 ? 1 : 0.35 + 0.65 * t + 0.22 * Math.sin(Math.PI * t)); }
  }

  private tumble(dt: number, rider: THREE.Object3D | null, hipHeight: number): void {
    const d = this.down!; d.t += dt; const t = d.t, s = d.side;
    // The chair: over on its side in a quarter of a second, one bounce, spinning down as it slides.
    const over = ease(t / 0.24) + 0.16 * Math.sin(Math.min(1, Math.max(0, (t - 0.24) / 0.3)) * Math.PI);
    const spin = 1.4 * TAU * (1 - Math.exp(-2.6 * t));
    this.pivot.quaternion.setFromEuler(this.e.set(0, s * spin, s * -1.5 * Math.min(1.08, over), 'YXZ'));
    const near = 1 - this.reach / 2;       // no room for him to fly: the chair shoots out from under him instead
    this.pivot.position.set(s * (0.35 + 0.75 * near) * ease(t / 0.4), MID - 0.24 * ease(t / 0.24) + 0.18 * Math.sin(Math.min(1, t / 0.4) * Math.PI), -(0.5 + 0.6 * near) * ease(t / 0.5));
    if (!rider) return;
    // The man: up and over the front, one roll and a quarter, then out flat and sliding.
    this.hip.set(0, hipHeight, 0).applyQuaternion(rider.quaternion).add(rider.position);
    this.reach = Math.min(this.reach, Math.max(0.15, this.room - 1.0));
    this.hip.z += this.reach * (1 - Math.exp(-3.2 * t));
    const fall = ease(t / 0.42), floor = -0.7 + 0.17 + this.step;
    this.hip.y = this.hip.y + (floor - this.hip.y) * fall + 0.42 * Math.sin(Math.min(1, t / 0.46) * Math.PI) + 0.12 * Math.sin(Math.min(1, Math.max(0, (t - 0.46) / 0.28)) * Math.PI);
    const roll = (TAU + Math.PI / 2) * (1 - (1 - Math.min(1, t / 0.74)) ** 1.7);
    this.q.setFromAxisAngle(this.v.set(1, 0, 0), roll);
    rider.quaternion.multiply(this.q);
    rider.position.copy(this.v.set(0, -hipHeight, 0).applyQuaternion(rider.quaternion)).add(this.hip);
  }
}

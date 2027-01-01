/**
 * RiderBody — the rider you see: one sculpted figure over the joints that TrickAnimator poses.
 *
 * `tools/sculpt/tony.py` makes the shape and writes `public/rig/rider.bin`. The animator knows sixteen joints and nothing
 * else; everything between them is worked out here (see SculptedBody), from where those sixteen are:
 *   - half-way joints at the shoulders, elbows, hips, knees and neck, so a limb folded to 140 degrees does not pinch flat;
 *   - hands that close round the chair's back when they hold it and open when they let go, in line with the forearm;
 *   - eyes, lids, brows and jaw;
 *   - tie, shirt tail, badge and two hairs, which hang, swing and stream behind him.
 * `rig.py` does the same sums for the pictures the sculptor looks at. Change one, change the other.
 */
import * as THREE from 'three';
import { addSubsurface } from '../materials/Subsurface';
import { applyRimLight } from './LowPolyKit';
import type { Sculpture } from './Sculpture';
import { SculptedBody, about, limited, X, Y, Z, type Part } from './SculptedBody';

export interface RiderMood {
  /** For each hand (left, right): how much it is on the chair's back, and how much it is holding some other part of the chair. 0..1 */
  rail: [number, number]; held: [number, number];
  speed: number; turn: number; airTime: number; airborne: boolean; grinding: boolean; bailing: boolean; crouch: number;
}
/** A face pulled on purpose, over whatever he would be feeling. Mouth, wide and brows as the mood has them; the rest in degrees. */
export interface Face { mouth: number; wide: number; browL: number; browR: number; lidL: number; lidR: number; cross: number; eyeX: number; eyeY: number; jaw: number; tilt: number; nod: number; turn: number; tongue: number; /** Look at this place, whatever his body is doing. */ aim?: THREE.Vector3 }
export const CALM: RiderMood = { rail: [1, 1], held: [0, 0], speed: 0, turn: 0, airTime: 0, airborne: false, grinding: false, bailing: false, crouch: 0 };

const JOINTS: Record<string, string[]> = {
  Hips: ['Hips', 'hips'], Spine: ['Spine', 'torso'], Chest: ['Chest', 'chest'], Head: ['Head', 'head'],
  LArm: ['LeftArm', 'shoulderL'], RArm: ['RightArm', 'shoulderR'], LForeArm: ['LeftForeArm', 'elbowL'], RForeArm: ['RightForeArm', 'elbowR'], LHand: ['LeftHand', 'wristL'], RHand: ['RightHand', 'wristR'],
  LUpLeg: ['LeftUpLeg', 'hipL'], RUpLeg: ['RightUpLeg', 'hipR'], LLeg: ['LeftLeg', 'kneeL'], RLeg: ['RightLeg', 'kneeR'], LFoot: ['LeftFoot', 'ankleL'], RFoot: ['RightFoot', 'ankleR'],
};
const SIDES = ['L', 'R'] as const, lerp = THREE.MathUtils.lerp, clamp = THREE.MathUtils.clamp, V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
interface Hanging { parts: Part[]; frame: Part; at: THREE.Vector3[]; was: THREE.Vector3[]; long: number[]; drag: number; keep: (local: THREE.Vector3, i: number) => void; rest: THREE.Vector3[]; stiff: number }
const _look = new THREE.Matrix4(), _q = Q(), _q2 = Q(), _q3 = Q(), _v = V(), _w = V(), _s = V();

export class RiderBody extends SculptedBody {
  readonly materials: Record<string, THREE.MeshStandardMaterial> = {};
  private hanging: Hanging[] = [];
  /** Everything about him that eases rather than jumps. */
  private now = { rail: [1, 1], held: [0, 0], mouth: 0, wide: 0, brow: 0, turn: 0, down: 0, lid: 0, loose: 0 };
  face: Face | null = null; private readonly tongue: THREE.Mesh;
  private blink = 1.4; private clock = 0; private daze = 0;

  constructor(data: Sculpture, private rig: THREE.Object3D, palette: Record<string, number>, rim: number) {
    const joints = new Map<string, THREE.Object3D>(); rig.traverse((o) => { for (const k in JOINTS) if (JOINTS[k].includes(o.name)) joints.set(k, o); });
    super(data, joints, 'Hips'); this.root.name = 'rider_body';
    for (const [k, roughness, edge] of [['skin', 0.52, 0.12], ['cloth', 0.82, 0.09], ['hair', 0.60, 0.10], ['gloss', 0.26, 0.05]] as const) {
      const m = this.materials[k] = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness }); m.name = `rider_${k}`; applyRimLight(m, { color: rim, power: 3.0, strength: edge });
    }
    addSubsurface(this.materials.skin, { color: 0xff7a4a, wrap: 0.28, through: 0.25 });
    this.wear(this.materials, palette, { skin: 0.70, cloth: 0.66, hair: 0.34, gloss: 0.5 }); this.hang();
    const t = new THREE.SphereGeometry(1, 18, 12); t.scale(0.0155, 0.0055, 0.031); t.translate(0, 0, -0.020); this.tongue = new THREE.Mesh(t, new THREE.MeshStandardMaterial({ color: 0xc8424e, roughness: 0.42 })); this.tongue.name = 'rider_tongue'; this.tongue.matrixAutoUpdate = this.tongue.matrixWorldAutoUpdate = false; this.tongue.frustumCulled = false; this.tongue.matrixWorld.makeScale(0, 0, 0); this.root.add(this.tongue);
  }

  protected solve(): void {
    const P = (n: string) => this.part(n), n = this.now;
    const hips = P('Hips'), chest = P('Chest'), head = P('Head'), fc = this.face;
    // The animator keeps his face to the horizon by the neck alone, which has him looking at the ceiling. Eyes on the line instead.
    head.q.multiply(about(X, -13 - 7 * n.down, _q)).multiply(about(Y, n.turn * 9, _q));
    if (fc?.aim) {
      _look.lookAt(head.p, fc.aim, _v.set(0, 1, 0)); const chest0 = _q3.copy(chest.bq).invert().premultiply(chest.q), turn = _q.setFromRotationMatrix(_look); turn.premultiply(chest0.clone().invert()); limited(turn, 80); head.q.copy(chest0).multiply(turn).multiply(head.bq);
    }
    if (fc) head.q.multiply(about(Y, fc.turn, _q)).multiply(about(X, fc.nod, _q)).multiply(about(Z, fc.tilt, _q));
    this.half(P('NeckHalf'), chest, head);
    SIDES.forEach((s, i) => {
      const sg = i ? 1 : -1, arm = P(s + 'Arm'), fore = P(s + 'ForeArm'), wrist = P(s + 'Hand'), up = P(s + 'UpLeg'), leg = P(s + 'Leg'), foot = P(s + 'Foot'), palm = P(s + 'Palm');
      this.half(P(s + 'ShoulderHalf'), chest, arm); this.half(P(s + 'ElbowHalf'), arm, fore); this.half(P(s + 'HipHalf'), hips, up); this.half(P(s + 'KneeHalf'), up, leg);
      foot.q.premultiply(_q.copy(leg.q).invert()); limited(foot.q, 48).premultiply(leg.q);
      // The wrist: along the rail when he holds it, otherwise the way the arm points, give or take.
      const free = Q().copy(fore.q).invert().multiply(wrist.q), on = Q().copy(free).multiply(about(X, 74, _q)), rail = n.rail[i], c = Math.max(rail, n.held[i] * 1.05);
      limited(free, 38).slerp(on, rail); palm.q.copy(fore.q).multiply(free); palm.p.copy(wrist.p);
      for (let f = 0; f < 4; f++) {
        const a = P(`${s}F${f}a`), b = P(`${s}F${f}b`); about(Z, -sg * (f - 1.5) * lerp(-7, -1, c), _q2).multiply(about(X, -lerp(12 + f * 3, 62, c), _q3)); this.follow(a, palm, _q2); this.follow(b, a, about(X, -lerp(16 + f * 3, 58, c), _q2));
      }
      const a = P(s + 'T0'), b = P(s + 'T1'); about(Y, sg * lerp(8, 34, c), _q2).multiply(about(X, -lerp(4, 26, c), _q3)).multiply(about(Z, sg * lerp(0, 10, c), _q3)); this.follow(a, palm, _q2); this.follow(b, a, about(X, -lerp(4, 22, c), _q2));
      this.follow(P(s + 'Eye'), head, about(Y, fc ? fc.eyeX + sg * fc.cross : n.turn * 16, _q2).multiply(about(X, fc ? fc.eyeY : -6 * n.down, _q3)));
      const up1 = fc ? (i ? fc.browR : fc.browL) : n.brow; const brow = P(s + 'Brow'); this.follow(brow, head, about(Z, sg * (up1 < 0 ? 9 * -up1 : -5 * up1), _q2)); brow.p.add(_v.set(0, (up1 > 0 ? 0.0085 : 0.0045) * up1 * this.scale, 0).applyQuaternion(head.q));
      this.follow(P(s + 'Lid'), head, about(X, fc ? 27 * fc.wide * Math.max(0, 1 - (i ? fc.lidR : fc.lidL)) - 52 * (i ? fc.lidR : fc.lidL) : 27 * n.wide - 52 * n.lid, _q2));
    });
    const jaw = P('Jaw'); this.follow(jaw, head, about(X, -17 * (fc ? fc.mouth : n.mouth), _q2)); if (fc?.jaw) jaw.p.add(_v.set(fc.jaw * 0.0011 * this.scale, 0, 0).applyQuaternion(head.q));
    // His tongue: along the floor of the mouth and out over the lip.
    if (fc && fc.tongue > 0) { _v.set(0.002, 0.7875 - jaw.bp.y, -0.0905 - jaw.bp.z).multiplyScalar(this.scale).applyQuaternion(jaw.q).add(jaw.p); _q2.copy(jaw.q).multiply(about(X, -34 * fc.tongue, _q3)); this.tongue.matrixWorld.compose(_v, _q2, _s.setScalar(this.scale * (0.72 + 0.32 * fc.tongue))); } else this.tongue.matrixWorld.makeScale(0, 0, 0);
    for (const h of this.hanging) this.drape(h);
  }

  // ---- things that hang
  private hang(): void {
    const P = (n: string) => this.part(n);
    const chain = (names: string[], frame: string, end: [number, number, number], drag: number, stiff: number, keep: Hanging['keep']) => {
      const parts = names.map(P), rest = [...parts.map((p) => p.bp.clone()), new THREE.Vector3(...end)];
      this.hanging.push({ parts, frame: P(frame), rest, at: rest.map(V), was: rest.map(V), long: rest.slice(1).map((r, i) => r.distanceTo(rest[i])), drag, stiff, keep });
    };
    // In the sculpture's own space: the tie stays outside his chest, the shirt tail outside his trousers, the badge off his hip.
    chain(['Tie0', 'Tie1', 'Tie2', 'Tie3'], 'Chest', [0.003, 0.216, -0.125], 0.9, 0.065, (l, i) => { const r = this.hanging[0].rest[i]; l.z = Math.min(l.z, r.z + 0.004 - Math.max(0, r.y - l.y) * 0.02); const k = this.now.loose, side = 0.05 + 0.02 * i + 0.12 * k; l.x = clamp(l.x, -side, side); l.y = Math.min(l.y, r.y + 0.022 * i * i * (1 - k) + 0.9 * k); });      // it may only fly up when he does
    chain(['Tail0', 'Tail1'], 'Hips', [-0.050, 0.024, 0.142], 2.2, 0.14, (l, i) => { const r = this.hanging[1].rest[i]; l.z = Math.max(l.z, r.z - 0.002); l.x = clamp(l.x, -0.12, 0.02); });
    chain(['Badge'], 'Hips', [0.158, 0.058, -0.040], 1.2, 0, (l) => { l.x = Math.max(l.x, 0.160); });
    chain(['Tuft'], 'Head', [0.026, 1.110, 0.118], 0.8, 0.55, () => {});
  }
  private toWorld(h: Hanging, r: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 { return out.copy(r).sub(h.frame.bp).multiplyScalar(this.scale).applyQuaternion(h.frame.q).add(h.frame.p); }
  private toLocal(h: Hanging, w: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 { return out.copy(w).sub(h.frame.p).applyQuaternion(_q3.copy(h.frame.q).invert()).divideScalar(this.scale).add(h.frame.bp); }
  private swing(h: Hanging, dt: number): void {
    const n = h.at.length; this.toWorld(h, h.rest[0], _w); const jumped = h.at[0].distanceToSquared(_w) > 1.2 || !Number.isFinite(h.at[1].x);
    for (let i = 0; i < n; i++) if (jumped) { this.toWorld(h, h.rest[i], h.at[i]); h.was[i].copy(h.at[i]); }
    h.was[0].copy(h.at[0]); h.at[0].copy(_w);
    for (let i = 1; i < n; i++) {
      const a = h.at[i], v = _v.copy(a).sub(h.was[i]).divideScalar(dt), flap = Math.sin(this.clock * 23 + i * 1.9) * Math.min(1, v.length() / 9) * h.drag * 5; h.was[i].copy(a);
      v.multiplyScalar(Math.max(0, 1 - h.drag * dt)); v.y += (flap - 9.8 * (h.stiff > 0.4 ? 0 : 1)) * dt; a.addScaledVector(v, dt);
      if (h.stiff) a.lerp(this.toWorld(h, h.rest[i], _w), 1 - Math.pow(1 - h.stiff, dt * 60));
    }
    for (let k = 0; k < 3; k++) for (let i = 1; i < n; i++) {
      this.toLocal(h, h.at[i], _w); h.keep(_w, i); this.toWorld(h, _w, _s); h.was[i].add(_v.copy(_s).sub(h.at[i])); h.at[i].copy(_s);      // it lands on him and stays: no bounce
      if (i > 1) {      // cloth this short bows, it does not coil: two lengths along it stay nearly two lengths apart
        _v.copy(h.at[i]).sub(h.at[i - 2]); const far = (h.long[i - 1] + h.long[i - 2]) * this.scale * 0.93, is = _v.length() || 1e-4; if (is < far) { _v.multiplyScalar((far - is) / is); h.at[i].add(_v); h.was[i].add(_v); }
      }
      _v.copy(h.at[i]).sub(h.at[i - 1]); const l = _v.length() || 1; h.at[i].copy(h.at[i - 1]).addScaledVector(_v, (h.long[i - 1] * this.scale) / l);
    }
  }
  private drape(h: Hanging): void {
    let prev = h.frame;
    h.parts.forEach((p, i) => {
      this.follow(p, prev); const from = _w.copy(h.rest[i + 1]).sub(h.rest[i]).normalize().applyQuaternion(_q.copy(prev.bq).invert()).applyQuaternion(prev.q), to = _v.copy(h.at[i + 1]).sub(h.at[i]); if (to.lengthSq() > 1e-8) p.q.premultiply(_q2.setFromUnitVectors(from, to.normalize())); prev = p;
    });
  }

  /** Once per step of the game, after the animator has posed him. */
  update(dt: number, mood: RiderMood): void {
    this.clock += dt; const n = this.now, m = mood, ease = (k: 'mouth' | 'wide' | 'brow' | 'turn' | 'down' | 'loose', to: number, rate: number) => { n[k] += (to - n[k]) * (1 - Math.exp(-rate * dt)); };
    for (const i of [0, 1]) { n.rail[i] += (m.rail[i] - n.rail[i]) * (1 - Math.exp(-22 * dt)); n.held[i] += (m.held[i] - n.held[i]) * (1 - Math.exp(-22 * dt)); }
    this.daze = m.bailing ? this.daze + dt : 0; const big = m.airborne ? clamp((m.airTime - 0.35) / 0.55, 0, 1) : 0, thrown = m.bailing && this.daze < 0.75 ? 1 : 0, out = m.bailing && this.daze >= 0.75 ? 1 : 0;
    ease('mouth', thrown ? 1 : out ? 0.35 : big * 0.8 + (m.grinding ? 0.16 : 0), thrown ? 26 : 9);
    ease('wide', thrown ? 1.1 : big * 0.8 - (m.grinding || m.crouch > 0.2 ? 0.25 : 0), 12);
    ease('brow', thrown ? 1.2 : big - (m.grinding ? 1 : m.crouch > 0.2 ? 0.8 : clamp((m.speed - 7) / 9, 0, 0.6)), 10);
    ease('loose', m.airborne || m.bailing ? 1 : 0, m.airborne || m.bailing ? 14 : 5); ease('turn', clamp(m.turn, -1, 1), 7); ease('down', m.airborne ? clamp((m.airTime - 0.5) * 2, 0, 1) : 0, 6);
    this.blink -= dt; if (this.blink < -0.13) this.blink = 1.6 + ((this.clock * 7.31) % 1) * 3.4; const shut = this.blink < 0 ? Math.sin((-this.blink / 0.13) * Math.PI) : 0; n.lid = Math.max(shut, out * (0.55 + 0.2 * Math.sin(this.clock * 3)));
    this.rig.updateWorldMatrix(true, true); this.settle(); for (const h of this.hanging) this.swing(h, dt); this.stale = true;
  }

  eyes(out: THREE.Vector3): THREE.Vector3 { return out.copy(this.part('LEye').p).add(this.part('REye').p).multiplyScalar(0.5); }

  override dispose(): void { super.dispose(); for (const m of this.root.children) (m as THREE.SkinnedMesh).geometry.dispose(); for (const m of Object.values(this.materials)) m.dispose(); }
}

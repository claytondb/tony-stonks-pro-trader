/** GuardBody — the security guard you see, over PoliceAI's rig. `tools/sculpt/guard.py` makes him; PoliceAI makes him run. */
import * as THREE from 'three';
import { addSubsurface } from '../materials/Subsurface';
import { addNearFade, addReveal } from '../materials/MaterialPatch';
import { applyRimLight } from '../player/LowPolyKit';
import { SculptedBody, limited } from '../player/SculptedBody';
import type { Sculpture } from '../player/Sculpture';

const PAINT = { skin: 0xb27c5c, shirt: 0x363f54, trim: 0x414b62, trousers: 0x1c1f29, tie: 0x10131a, leather: 0x17130f, boot: 0x131315, sole: 0x1e1e20, gold: 0xc8983a, lens: 0x0a0c10, tache: 0x45301f, cap: 0x262c3c, capBand: 0x12141b, kit: 0x17181b, glove: 0x191a1d };
let materials: Record<string, THREE.MeshStandardMaterial> | null = null;
/** One set of materials and one set of shapes for however many of them there are. */
function clothes(): Record<string, THREE.MeshStandardMaterial> {
  if (materials) return materials; materials = {};
  for (const [k, roughness, rim] of [['skin', 0.54, 0.14], ['cloth', 0.84, 0.22], ['gloss', 0.28, 0.12]] as const) {
    const m = materials[k] = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness }); m.name = `guard_${k}`; applyRimLight(m, { color: 0xa8c0e6, power: 2.8, strength: rim }); addNearFade(m); addReveal(m);
  }
  addSubsurface(materials.skin, { color: 0xff7a4a, wrap: 0.28, through: 0.25 }); return materials;
}
const shapes = new Map<string, THREE.BufferGeometry>(), level = new THREE.Quaternion(), turn = new THREE.Quaternion();
export interface GuardRig { root: THREE.Object3D; body: THREE.Object3D; torso: THREE.Object3D; head: THREE.Object3D; shoulder: THREE.Object3D[]; elbow: THREE.Object3D[]; hip: THREE.Object3D[]; knee: THREE.Object3D[] }

export class GuardBody extends SculptedBody {
  constructor(data: Sculpture, private rig: GuardRig, bounds: THREE.Sphere) {
    super(data, new Map<string, THREE.Object3D>([['Torso', rig.torso], ['Head', rig.head], ...(['L', 'R'] as const).flatMap((s, i): [string, THREE.Object3D][] => [[s + 'Arm', rig.shoulder[i]], [s + 'ForeArm', rig.elbow[i]], [s + 'UpLeg', rig.hip[i]], [s + 'Leg', rig.knee[i]]])]), 'Torso');
    this.root.name = 'guard'; this.wear(clothes(), PAINT, { skin: 0.66, cloth: 0.58, gloss: 0.5 }, bounds, shapes);
  }
  /** He has been posed again. */
  posed(): void { this.stale = true; }
  protected solve(): void {
    const P = (n: string) => this.part(n), torso = P('Torso'); this.half(P('NeckHalf'), torso, P('Head')); this.rig.body.getWorldQuaternion(level);
    for (const s of ['L', 'R']) {
      const leg = P(s + 'Leg'), foot = P(s + 'Foot'); this.half(P(s + 'ShoulderHalf'), torso, P(s + 'Arm')); this.half(P(s + 'ElbowHalf'), P(s + 'Arm'), P(s + 'ForeArm')); this.half(P(s + 'HipHalf'), torso, P(s + 'UpLeg')); this.half(P(s + 'KneeHalf'), P(s + 'UpLeg'), leg);
      // No ankle in the rig: the boot stays nearer level than the shin does, so he runs on his soles and not on the points of his toes.
      this.follow(foot, leg); turn.copy(foot.q).invert().multiply(level); limited(turn, 34); foot.q.multiply(turn);
    }
  }
}

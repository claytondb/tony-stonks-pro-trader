/**
 * LIGHT BAKER — fills a LightVolume by looking round from every one of its points, in the game's own renderer. Loaded only
 * by tools/bake-light.mjs (`window.__bake`); nothing here runs in play.
 *
 * Each point draws the level into six small pictures with the direct lights and everything that glows, and boils them down
 * to four numbers a colour. The second pass does it again with the first pass switched on, which adds the light that has
 * already bounced once. Points inside something solid, or outside the building, borrow from their neighbours.
 */
import * as THREE from 'three';
import type { LightVolume, VolumeSpec } from './LightVolume';

export interface BakeWorld {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene; volume: LightVolume;
  /** Move whatever follows the player (key light and its shadow, lamp slots) to this point. */
  attend(p: THREE.Vector3): void;
  /** True where a point can be stood in: in a room and not inside anything. */
  open(p: THREE.Vector3): boolean;
}
const S = 16, ATLAS = 32;       // pixels a side per face; points read back at a time
const FACES: [THREE.Vector3, THREE.Vector3][] = [
  [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0)], [new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 1, 0)], [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)],
  [new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, -1)], [new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0)], [new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0)],
];

export class LightBaker {
  readonly sh: Float32Array; readonly ok: Uint8Array; readonly total: number;
  private rt = new THREE.WebGLRenderTarget(S * 6, S * ATLAS, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
  private cam = new THREE.PerspectiveCamera(90, 1, 0.06, 1500)      /* the sky is a ball 600 m across */;
  private px = new Float32Array(S * 6 * S * ATLAS * 4);
  private dir: Float32Array; private weight: Float32Array;
  private order: number[] = [];

  constructor(private w: BakeWorld, readonly spec: VolumeSpec, group: (p: THREE.Vector3) => number) {
    const [nx, ny, nz] = spec.count; this.total = nx * ny * nz; this.sh = new Float32Array(this.total * 12); this.ok = new Uint8Array(this.total);
    const p = new THREE.Vector3(), keyed: [number, number][] = [];
    for (let i = 0; i < this.total; i++) { this.at(i, p); if (w.open(p)) { this.ok[i] = 1; keyed.push([group(p), i]); } }
    keyed.sort((a, b) => a[0] - b[0] || a[1] - b[1]); this.order = keyed.map((k) => k[1]);
    // Direction and solid angle of every pixel of every face.
    this.dir = new Float32Array(6 * S * S * 3); this.weight = new Float32Array(S * S);
    const right = new THREE.Vector3(), up = new THREE.Vector3(), d = new THREE.Vector3(); let sum = 0;
    FACES.forEach(([f, u0], k) => {
      right.crossVectors(f, u0).normalize(); up.crossVectors(right, f).normalize();
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const a = ((x + 0.5) / S) * 2 - 1, b = ((y + 0.5) / S) * 2 - 1; d.copy(f).addScaledVector(right, a).addScaledVector(up, b).normalize(); d.toArray(this.dir, (k * S * S + y * S + x) * 3);
        if (!k) sum += this.weight[y * S + x] = 1 / Math.pow(1 + a * a + b * b, 1.5);
      }
    });
    for (let i = 0; i < S * S; i++) this.weight[i] /= sum * 6;              // shares of the whole sphere: they add up to one
  }

  get points(): number { return this.order.length; }
  at(i: number, out: THREE.Vector3): THREE.Vector3 { const [nx, ny] = this.spec.count, { min, step } = this.spec; return out.set(min[0] + (i % nx) * step[0], min[1] + (Math.floor(i / nx) % ny) * step[1], min[2] + Math.floor(i / nx / ny) * step[2]); }

  /** Bake points [from, to) of the list; returns how many are left. */
  run(from: number, to: number, attendEvery = 1): number {
    const { renderer, scene } = this.w, p = new THREE.Vector3(), look = new THREE.Vector3(); to = Math.min(to, this.order.length);
    const tone = renderer.toneMapping, auto = renderer.autoClear; renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = true;
    for (let i = from; i < to; i += ATLAS) {
      const n = Math.min(ATLAS, to - i);
      this.rt.scissorTest = true;
      for (let j = 0; j < n; j++) {
        this.at(this.order[i + j], p); if ((i + j) % attendEvery === 0) this.w.attend(p);
        FACES.forEach(([f, u], k) => {
          this.cam.position.copy(p); this.cam.up.copy(u); this.cam.lookAt(look.copy(p).add(f)); this.cam.updateMatrixWorld(true);
          this.rt.viewport.set(k * S, j * S, S, S); this.rt.scissor.set(k * S, j * S, S, S);
          renderer.setRenderTarget(this.rt); renderer.render(scene, this.cam);
        });
      }
      renderer.readRenderTargetPixels(this.rt, 0, 0, S * 6, S * ATLAS, this.px);
      for (let j = 0; j < n; j++) this.project(j, this.order[i + j]);
    }
    renderer.setRenderTarget(null); renderer.toneMapping = tone; renderer.autoClear = auto;
    return this.order.length - to;
  }

  private project(row: number, probe: number): void {
    const o = this.sh.subarray(probe * 12, probe * 12 + 12); o.fill(0);
    for (let k = 0; k < 6; k++) for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const at = ((row * S + y) * S * 6 + k * S + x) * 4, w = this.weight[y * S + x], d = (k * S * S + y * S + x) * 3;
      for (let c = 0; c < 3; c++) {
        // A lamp seen by a 16-pixel face is one pixel or none: cap it, or neighbouring points disagree wildly.
        const l = Math.min(12, Math.max(0, this.px[at + c] || 0)) * w;
        o[c * 4] += Math.PI * l; o[c * 4 + 1] += 2 * Math.PI * l * this.dir[d]; o[c * 4 + 2] += 2 * Math.PI * l * this.dir[d + 1]; o[c * 4 + 3] += 2 * Math.PI * l * this.dir[d + 2];
      }
    }
  }

  /** Give the points nobody can stand in the average of the ones beside them, spreading outward until all have something. */
  fill(): void {
    const [nx, ny, nz] = this.spec.count, have = Uint8Array.from(this.ok);
    for (let pass = 0; pass < 60 && have.includes(0); pass++) {
      const next: number[] = [];
      for (let i = 0; i < this.total; i++) {
        if (have[i]) continue; const x = i % nx, y = Math.floor(i / nx) % ny, z = Math.floor(i / nx / ny); let n = 0; const sum = new Float32Array(12);
        for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const a = x + dx, b = y + dy, c = z + dz; if (a < 0 || b < 0 || c < 0 || a >= nx || b >= ny || c >= nz) continue; const j = a + nx * (b + ny * c); if (have[j] !== 1) continue; n++; for (let k = 0; k < 12; k++) sum[k] += this.sh[j * 12 + k]; }
        if (n) { for (let k = 0; k < 12; k++) this.sh[i * 12 + k] = sum[k] / n; next.push(i); }
      }
      if (!next.length) break; for (const i of next) have[i] = 1;
    }
  }

  /** As the texture wants it: x fastest, then y, then z, with red, green and blue as three slabs along z. */
  packed(): Uint16Array {
    const out = new Uint16Array(this.total * 12), h = THREE.DataUtils.toHalfFloat;
    for (let c = 0; c < 3; c++) for (let i = 0; i < this.total; i++) for (let k = 0; k < 4; k++) out[(c * this.total + i) * 4 + k] = h(Math.max(-60000, Math.min(60000, this.sh[i * 12 + c * 4 + k])));
    return out;
  }
  dispose(): void { this.rt.dispose(); }
}

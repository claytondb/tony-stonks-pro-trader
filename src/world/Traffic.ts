/**
 * TRAFFIC — cars that go by. Two lanes of the into-town carriageway run nose to tail out of one tunnel and into the other for ever;
 * where each car is depends on nothing but the clock. And DODGE: the rider sees them coming and gets himself out of the way, always,
 * and pays for it with a spin and a bit of his speed.
 */
import * as THREE from 'three';
import { CAR_PAINTS, VEHICLE_SIZE, parkFleet, type Parked } from './Fleet';
import type { PlaceKit } from './PlaceKit';
import { roadGlow } from './HighwayLevel';

export interface MovingCar { x: number; z: number; /** Metres a second along z. */ v: number; hw: number; hl: number; h: number }
interface Lane { x: number; v: number; count: number }

export class Traffic {
  readonly cars: MovingCar[] = []; private readonly at: { phase: number; group: THREE.Group; length: number; from: number }[] = [];
  constructor(k: PlaceKit, lanes: Lane[], from: number, to: number) {
    const length = Math.abs(to - from), kinds = ['sedan', 'suv', 'sedan', 'van', 'sedan'] as const; let glow: THREE.Object3D | null = null, n = 0; const loose = (o: THREE.Object3D) => { glow = o; };
    roadGlow({ addLoose: loose, add: loose } as unknown as PlaceKit, [{ kind: 'sedan', x: 0, z: 0, yaw: 0, lit: true }]);
    for (const L of lanes) for (let i = 0; i < L.count; i++) {
      const kind = kinds[n % kinds.length], p: Parked = { kind, x: 0, z: 0, yaw: 0, color: CAR_PAINTS[(n * 5 + 2) % CAR_PAINTS.length], lit: true }, group = parkFleet([p]), [l, w, h] = VEHICLE_SIZE[kind]; if (glow) group.add((glow as THREE.Object3D).clone());
      group.name = 'traffic'; group.rotation.y = to < from ? Math.PI : 0; k.addLoose(group); const dir = Math.sign(to - from);
      this.cars.push({ x: L.x, z: from, v: L.v * dir, hw: w / 2, hl: l / 2, h }); this.at.push({ phase: ((i + (n % 3) * 0.13 + (n % 2) * 0.08) / L.count) * length, group, length, from }); n++;
    }
    this.set(0); k.onTick((t) => this.draw(t));
  }
  private where(i: number, t: number): number { const a = this.at[i], c = this.cars[i]; return a.from + Math.sign(c.v) * ((a.phase + Math.abs(c.v) * t) % a.length); }
  set(t: number): void { this.cars.forEach((c, i) => { c.z = this.where(i, t); }); }
  private draw(t: number): void { this.at.forEach((a, i) => a.group.position.set(this.cars[i].x, 0, this.where(i, t))); }
}

const ROOM = 0.95, LOOK = 0.7;
export class Dodge {
  private car: MovingCar | null = null; private side = 1; private hurry = 0; private wait = 0;
  /** What is left of the spin, radians, for the chair to be drawn with. */
  spin = 0; private spinDir = 1;
  get on(): boolean { return this.car !== null; }
  clear(): void { this.car = null; this.spin = 0; this.wait = 0; }

  /** Sideways speed to have this step, or null to leave him alone. `started` is called the moment he makes up his mind. */
  step(dt: number, p: { x: number; y: number; z: number }, v: { x: number; y: number; z: number }, cars: MovingCar[], started: (car: MovingCar) => void): number | null {
    this.spin = Math.max(0, this.spin - dt * (3 + this.spin * 2.6)); this.wait -= dt;
    if (this.car) {
      const c = this.car, gone = c.v < 0 ? p.z > c.z + c.hl + 0.9 && v.z > c.v : p.z < c.z - c.hl - 0.9 && v.z < c.v; if (gone || p.y - 0.7 > c.h) this.car = null;
      else { this.hurry = Math.max(dt, this.hurry - dt); return Math.max(-24, Math.min(24, (c.x + this.side * (c.hw + ROOM) - p.x) / this.hurry)); }
    }
    for (const c of cars) {
      if (Math.abs(c.x - p.x) > 16 || Math.abs(c.z - p.z) > 30) continue;
      for (let t = 0; t <= LOOK; t += 0.05) {
        if (Math.abs(p.x + v.x * t - c.x) > c.hw + 0.5 || Math.abs(p.z + v.z * t - c.z - c.v * t) > c.hl + 0.7 || p.y - 0.7 + Math.min(0, v.y) * t > c.h + 0.1) continue;
        const off = (s: number) => Math.abs(c.x + s * (c.hw + ROOM) - p.x - v.x * 0.15); this.side = off(1) < off(-1) ? 1 : -1; this.car = c; this.hurry = Math.max(0.1, Math.min(0.28, t * 0.8));
        if (this.wait <= 0) { this.spin = Math.PI * 4; this.spinDir = this.side; started(c); } this.wait = 1.2; return Math.max(-24, Math.min(24, (c.x + this.side * (c.hw + ROOM) - p.x) / this.hurry));
      }
    }
    return null;
  }
  get yaw(): number { return this.spin * this.spinDir; }
  /** The last word: wherever he is, it is not inside a car. */
  static push(p: { x: number; y: number; z: number }, cars: MovingCar[]): number | null { for (const c of cars) if (p.y - 0.7 < c.h && Math.abs(p.x - c.x) < c.hw + 0.4 && Math.abs(p.z - c.z) < c.hl + 0.45) return c.x + (p.x >= c.x ? 1 : -1) * (c.hw + 0.42); return null; }
}

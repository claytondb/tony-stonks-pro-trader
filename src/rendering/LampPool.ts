import * as THREE from 'three';
import type { ShaftSource } from './passes/LightShafts';

/**
 * LAMP POOL — every lamp in the building, the cost of a few.
 *
 * A point light is paid for by every pixel on screen, in every room, whether or not it reaches. The
 * office has eighteen of them. Here the level's PointLights become a list of sources (switched off
 * themselves) and a fixed handful of real lights stands in for whichever matter most where the
 * rider is, fading as they change over so nothing pops. The number of real lights never changes,
 * so no shader is ever recompiled mid-run.
 */
export class LampPool {
  private readonly slots: THREE.PointLight[] = [];
  private sources: THREE.PointLight[] = [];
  private readonly order: { src: THREE.PointLight; pos: THREE.Vector3; key: number }[] = [];
  readonly glow: ShaftSource['lamps'] = [];

  constructor(private readonly scene: THREE.Scene, count = 6) { this.setCount(count); }

  setCount(count: number): void {
    if (count === this.slots.length) return;
    while (this.slots.length > count) { const l = this.slots.pop()!; this.scene.remove(l); l.dispose(); }
    while (this.slots.length < count) {
      const l = new THREE.PointLight(0xffffff, 0, 10, 2); l.name = 'lampSlot'; l.castShadow = false;
      this.slots.push(l); this.scene.add(l);
    }
    this.glow.length = 0;
    for (let i = 0; i < count; i++) this.glow.push({ position: new THREE.Vector4(), color: new THREE.Color() });
  }

  /** Adopt every point light now in the scene. Call after a level is built. */
  scan(): void {
    const old = new Set(this.sources);
    this.sources = [];
    this.scene.traverse((o) => {
      const l = o as THREE.PointLight;
      if (!l.isPointLight || l.userData.own || this.slots.includes(l) || (!l.visible && !old.has(l) && !l.userData.planned)) return;      // `planned`: on the floor planner's shelf, put out from the start
      l.visible = false; this.sources.push(l);
    });
    this.order.length = 0;
    for (const src of this.sources) { src.updateWorldMatrix(true, false); this.order.push({ src, pos: new THREE.Vector3().setFromMatrixPosition(src.matrixWorld), key: 0 }); }
  }

  /** `focus` is a point a little ahead of the rider. */
  update(focus: THREE.Vector3): void {
    for (const o of this.order) {
      o.pos.setFromMatrixPosition(o.src.matrixWorld);
      // Nearest first, reach counted; a lamp that is out sorts last.
      o.key = o.src.intensity <= 0.001 ? 1e6 : o.pos.distanceTo(focus) - (o.src.distance || 20) * 0.6;
    }
    this.order.sort((a, b) => a.key - b.key);
    const n = this.slots.length, cut = this.order[n]?.key ?? 1e5;
    for (let i = 0; i < n; i++) {
      const l = this.slots[i], o = this.order[i], g = this.glow[i];
      const fade = o && o.key < 1e5 ? Math.min(1, Math.max(0, (cut - o.key) / 3)) : 0;
      l.intensity = fade > 0 ? o.src.intensity * fade : 0;
      if (fade > 0) { l.position.copy(o.pos); l.color.copy(o.src.color); l.distance = o.src.distance; l.decay = o.src.decay; }
      g.position.set(l.position.x, l.position.y, l.position.z, Math.min(l.intensity, 3) * 0.02); g.color.copy(l.color);      // the halo is the lamp's, not its beam's
    }
  }
}

/**
 * GRAPHICS SETTINGS — one place that says what each preset turns on, and applies it.
 *
 * The presets are budgets for the whole frame, measured with tools/gpu-perf.mjs on an RTX 4060 Ti;
 * the table of costs is in AAA-QUALITY-PLAN.md. 'auto' starts at High and steps down if the machine
 * cannot hold 60, never up again mid-session (a preset that hunts is worse than a low one).
 */
import * as THREE from 'three';
import type { EnvironmentRig } from './Environment';
import type { LampPool } from './LampPool';
import type { PlanarReflections } from './PlanarReflections';
import type { PostFX, PostQuality } from './PostFX';
import type { Sunbeam } from './Sunbeam';

export type GraphicsPreset = 'low' | 'medium' | 'high' | 'ultra';
export interface GraphicsSettings {
  preset: GraphicsPreset | 'auto';
  motionBlur: boolean;
  reflections: boolean;
  lightShafts: boolean;
}
export const DEFAULT_GRAPHICS: GraphicsSettings = { preset: 'auto', motionBlur: true, reflections: true, lightShafts: true };

interface Level {
  post: PostQuality;
  /** Most lines the 3D picture is drawn at. The HUD is always full resolution. */
  maxLines: number;
  shadowMap: number; softShadows: boolean; sunMap: number;
  lamps: number;
  /** Mirror size, in lines. */
  mirrorLines: number;
}
const LEVELS: Record<GraphicsPreset, Level> = {
  low: { post: 'low', maxLines: 900, shadowMap: 0.25, softShadows: false, sunMap: 1024, lamps: 3, mirrorLines: 0 },
  medium: { post: 'medium', maxLines: 1080, shadowMap: 0.5, softShadows: false, sunMap: 2048, lamps: 4, mirrorLines: 360 },
  high: { post: 'high', maxLines: 1600, shadowMap: 1, softShadows: true, sunMap: 4096, lamps: 6, mirrorLines: 540 },
  ultra: { post: 'ultra', maxLines: 2160, shadowMap: 1, softShadows: true, sunMap: 4096, lamps: 8, mirrorLines: 900 },
};
const ORDER: GraphicsPreset[] = ['low', 'medium', 'high', 'ultra'];

export interface GraphicsTargets {
  renderer: THREE.WebGLRenderer; scene: THREE.Scene; postFX: PostFX; envRig: EnvironmentRig; lamps: LampPool; sunbeam: Sunbeam; mirror: PlanarReflections;
}

export class Graphics {
  private settings: GraphicsSettings = { ...DEFAULT_GRAPHICS };
  private autoLevel: GraphicsPreset = 'high';
  private slow = 0;
  private counted = 0;
  private settle = 4;

  constructor(private readonly t: GraphicsTargets) {}

  /** The preset in force ('auto' resolved). */
  get active(): GraphicsPreset { return this.settings.preset === 'auto' ? this.autoLevel : this.settings.preset; }

  set(s: GraphicsSettings): void {
    this.settings = { ...DEFAULT_GRAPHICS, ...s };
    if (!ORDER.includes(this.settings.preset as GraphicsPreset)) this.settings.preset = 'auto';
    this.apply();
  }

  apply(): void {
    const { renderer, scene, postFX, envRig, lamps, sunbeam, mirror } = this.t, l = LEVELS[this.active], css = window.innerHeight || 1;
    const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.max(0.5, l.maxLines / css));
    if (Math.abs(renderer.getPixelRatio() - ratio) > 1e-3) { renderer.setPixelRatio(ratio); renderer.setSize(window.innerWidth, window.innerHeight); }
    envRig.setShadowQuality(l.shadowMap);
    const type = l.softShadows ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    if (renderer.shadowMap.type !== type) {
      renderer.shadowMap.type = type;
      scene.traverse((o) => { const m = (o as THREE.Mesh).material; for (const x of Array.isArray(m) ? m : m ? [m] : []) x.needsUpdate = true; });
    }
    lamps.setCount(l.lamps);
    sunbeam.setMapSize(l.sunMap);
    mirror.setScale(this.settings.reflections && l.mirrorLines ? Math.min(1, l.mirrorLines / Math.max(1, css * ratio)) : 0);
    postFX.setFeatures({ motionBlur: this.settings.motionBlur, shafts: this.settings.lightShafts });
    postFX.setQuality(l.post);
    postFX.setSize(window.innerWidth, window.innerHeight);
    this.settle = 4; this.slow = this.counted = 0;
  }

  /** Call once per drawn frame with the real time since the last. Only 'auto' reacts. */
  watch(dt: number): void {
    if (this.settings.preset !== 'auto' || document.hidden || dt > 0.25) return;
    if (this.settle > 0) { this.settle -= dt; return; }
    this.counted += dt; if (dt > 1 / 52) this.slow += dt;
    if (this.counted < 5) return;
    const share = this.slow / this.counted; this.slow = this.counted = 0;
    const i = ORDER.indexOf(this.autoLevel);
    if (share > 0.45 && i > 0) {
      this.autoLevel = ORDER[i - 1];
      console.log(`[Graphics] ${Math.round(share * 100)}% of the last 5 s ran below 52 fps; stepping down to ${this.autoLevel}`);
      this.apply();
    }
  }
}

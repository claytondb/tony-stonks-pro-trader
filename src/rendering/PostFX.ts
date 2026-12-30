/**
 * PostFX — the frame, from the scene draw to the last pixel.
 *
 *   scene (multisampled, HDR, with depth)
 *     -> half-size linear depth -> ambient occlusion, light shafts
 *     -> composite (full size, HDR)
 *     -> bloom pyramid
 *     -> final: motion blur + bloom + exposure + ACES + grade + vignette + grain, straight to sRGB
 *     -> SMAA (only where the display's own pixel density does not already do the job)
 *
 * WHY THIS IS NOT AN EffectComposer. Measured on an RTX 4060 Ti at 3840x2160 (the owner's screen),
 * the composer chain cost 21 of the frame's 25 ms: the game ran at 36-40 fps on a card that drew the
 * scene itself in 4. Three reasons, none of them visible in the picture:
 *   - its ping-pong targets were multisampled, because the scene needs that, so EVERY full-screen
 *     pass wrote and resolved four samples a pixel;
 *   - the occlusion pass redrew the whole scene for normals and depth, and a scene draw re-renders
 *     the shadow maps, so the 4096 map was drawn twice a frame;
 *   - occlusion and bloom ran at full 4K, where they look the same as they do at 1080p.
 * Here the scene is drawn once, shadows once, and everything screen-space reads that one depth.
 *
 * TONE MAPPING lives in the final pass (exact three ACESFilmic maths, see grade.ts), so while this
 * is live renderer.toneMapping is NoToneMapping. Exposure still comes from
 * renderer.toneMappingExposure. 'off' is a plain renderer.render(), used by the test harnesses.
 */
import * as THREE from 'three';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { AmbientOcclusion } from './passes/AmbientOcclusion';
import { Bloom } from './passes/Bloom';
import { GRADE_DEFAULTS, GRADE_GLSL } from './passes/grade';
import { LightShafts, type ShaftSource } from './passes/LightShafts';
import { LINEAR_DEPTH, ScreenDraw, screenMaterial, screenTarget } from './passes/screen';

export type PostQuality = 'off' | 'low' | 'medium' | 'high' | 'ultra';

interface TierSpec {
  /** Scene samples per pixel. SMAA cannot recover a ceiling bar thinner than a pixel; this can. */
  msaa: number;
  /** Occlusion: lines of resolution, slices x steps of the horizon search. */
  ao: { lines: number; slices: number; steps: number } | null;
  shafts: { lines: number; steps: number } | null;
  bloomLevels: number;
  /** Motion blur samples; 0 = none. */
  blurTaps: number;
}

const TIERS: Record<Exclude<PostQuality, 'off'>, TierSpec> = {
  low: { msaa: 2, ao: null, shafts: null, bloomLevels: 5, blurTaps: 0 },
  medium: { msaa: 4, ao: { lines: 720, slices: 1, steps: 4 }, shafts: { lines: 360, steps: 12 }, bloomLevels: 6, blurTaps: 5 },
  high: { msaa: 4, ao: { lines: 1080, slices: 2, steps: 4 }, shafts: { lines: 540, steps: 18 }, bloomLevels: 6, blurTaps: 8 },
  ultra: { msaa: 8, ao: { lines: 1440, slices: 3, steps: 6 }, shafts: { lines: 720, steps: 32 }, bloomLevels: 7, blurTaps: 12 },
};

/** The grade's knobs that change from place to place. Anything left out keeps the house look. */
export interface Mood {
  saturation?: number; contrast?: number; split?: number; vignette?: number; exposure?: number;
  shadowTint?: [number, number, number]; highlightTint?: [number, number, number];
  lift?: [number, number, number]; gain?: [number, number, number];
  bloom?: number; shafts?: number;
}
type MoodVec = Required<Mood>;
const v3 = (v: THREE.Vector3): [number, number, number] => [v.x, v.y, v.z];
const HOUSE: MoodVec = {
  saturation: GRADE_DEFAULTS.saturation, contrast: GRADE_DEFAULTS.contrast, split: GRADE_DEFAULTS.split, vignette: GRADE_DEFAULTS.vignette, exposure: 1,
  shadowTint: v3(GRADE_DEFAULTS.shadowTint), highlightTint: v3(GRADE_DEFAULTS.highlightTint), lift: v3(GRADE_DEFAULTS.lift), gain: v3(GRADE_DEFAULTS.gain),
  bloom: 1, shafts: 1,
};

/**
 * Bloom: threshold just above ordinary lit surfaces and just below the ceiling lights, so a desk
 * under a lamp halates faintly and the lamp properly. The clamp sits just above the brightest real
 * lamp (2.05): nothing in the room may out-glow a light.
 */
const BLOOM = { strength: 0.15, threshold: 0.95, clamp: 2.6, spread: 0.86 };

/**
 * Motion blur: a real shutter, from where each point of the room was last frame, capped at 1.4% of
 * the picture's height. The rider, the floor around the chair and the middle of the view are held sharp, and the
 * shutter opens with speed, so what smears is the periphery sliding past, never the thing you steer.
 * It REPLACES the old radial smear, which was a constant of the lens and not of the movement.
 */
const BLUR = { slow: 0.22, fast: 0.5, cap: 0.014, heroRadius: 0.95 };

const Z_FRAG = /* glsl */ `
uniform sampler2D tDepth;
uniform vec2 uRatio;
${LINEAR_DEPTH}
void main() { gl_FragColor = vec4( linearZ( texelFetch( tDepth, ivec2( gl_FragCoord.xy * uRatio ), 0 ).r ) ); }
`;

const COMPOSITE_FRAG = /* glsl */ `
uniform sampler2D tScene, tDepth, tZ, tAO, tShafts;
uniform vec2 uAOSize, uShaftSize;
uniform float uAO, uShafts;
${LINEAR_DEPTH}
void main() {
  ivec2 p = ivec2( gl_FragCoord.xy );
  vec3 c = max( texelFetch( tScene, p, 0 ).rgb, 0.0 );
  float z = linearZ( texelFetch( tDepth, p, 0 ).r );
#ifdef AO
  {
    vec2 s = vUv * uAOSize - 0.5; ivec2 b = ivec2( floor( s ) ), hi = ivec2( uAOSize ) - 1; vec2 f = fract( s );
    float sum = 0.0, w = 0.0;
    for ( int i = 0; i < 4; i++ ) {
      ivec2 o = ivec2( i & 1, i >> 1 ), q = clamp( b + o, ivec2( 0 ), hi );
      vec2 m = mix( 1.0 - f, f, vec2( o ) );
      float k = ( m.x * m.y + 0.01 ) / ( 0.02 + abs( texelFetch( tZ, q, 0 ).r - z ) / z );
      sum += texelFetch( tAO, q, 0 ).r * k; w += k;
    }
    // A lamp has no contact shadow on it.
    float lit = 1.0 - smoothstep( 1.3, 2.0, max( c.r, max( c.g, c.b ) ) );
    c *= mix( 1.0, sum / w, uAO * lit );
  }
#endif
#ifdef SHAFTS
  {
    vec2 s = vUv * uShaftSize - 0.5; ivec2 b = ivec2( floor( s ) ), hi = ivec2( uShaftSize ) - 1; vec2 f = fract( s );
    vec3 sum = vec3( 0.0 ); float w = 0.0;
    for ( int i = 0; i < 4; i++ ) {
      ivec2 o = ivec2( i & 1, i >> 1 ), q = clamp( b + o, ivec2( 0 ), hi );
      vec2 m = mix( 1.0 - f, f, vec2( o ) );
      vec4 t = texelFetch( tShafts, q, 0 );
      float k = ( m.x * m.y + 0.01 ) / ( 0.05 + abs( t.a - z ) / z );
      sum += t.rgb * k; w += k;
    }
    c += sum / w * uShafts;
  }
#endif
  gl_FragColor = vec4( c, 1.0 );
}
`;

const FINAL_FRAG = /* glsl */ `
uniform sampler2D tHdr, tDepth, tBloom;
uniform float uBloom;
uniform mat4 uToWorld, uPrevViewProj;
uniform vec3 uHero;
uniform float uShutter, uBlurCap, uHeroRadius;
${LINEAR_DEPTH}
vec3 sceneAt( vec2 uv, float noise );
${GRADE_GLSL}
vec3 sceneAt( vec2 uv, float noise ) {
  vec3 c = texture2D( tHdr, uv ).rgb;
#ifdef BLUR_TAPS
  float d = texture2D( tDepth, uv ).r;
  vec4 w = uToWorld * vec4( vec3( uv, d ) * 2.0 - 1.0, 1.0 ); w /= w.w;
  vec4 q = uPrevViewProj * vec4( w.xyz, 1.0 );
  vec2 v = ( uv - ( q.xy / q.w * 0.5 + 0.5 ) ) * uShutter;
  float away = length( w.xyz - vec3( uHero.x, clamp( w.y, uHero.y - 0.5, uHero.y + 1.0 ), uHero.z ) );
  v *= smoothstep( uHeroRadius, uHeroRadius + 1.6, away );
  // In a hard turn the whole picture slides, including the thing being turned toward: keep that readable.
  v *= mix( 0.3, 1.0, smoothstep( 0.08, 0.5, length( uv - CENTER ) ) );
  float len = length( v * vec2( uResolution.x / uResolution.y, 1.0 ) );
  v *= min( 1.0, uBlurCap / max( len, 1e-6 ) );
  if ( min( len, uBlurCap ) * uResolution.y > 1.2 ) {
    float z = linearZ( d ), n = 1.0;
    for ( int i = 0; i < BLUR_TAPS; i++ ) {
      vec2 s = uv + v * ( ( float( i ) + noise ) / float( BLUR_TAPS ) - 0.5 );
      // Never smear something nearer (the rider) over what is behind it.
      float k = step( z - 0.4, linearZ( texture2D( tDepth, s ).r ) );
      c += texture2D( tHdr, s ).rgb * k; n += k;
    }
    c /= n;
  }
#endif
  return c + texture2D( tBloom, uv ).rgb * uBloom;
}
`;

export class PostFX {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private quality: PostQuality;
  private width = 1;
  private height = 1;
  private pixelRatio = 1;

  private readonly draw = new ScreenDraw();
  private sceneRT: THREE.WebGLRenderTarget | null = null;
  private zRT!: THREE.WebGLRenderTarget;
  private hdrRT!: THREE.WebGLRenderTarget;
  private ldrRT: THREE.WebGLRenderTarget | null = null;
  private zMat!: THREE.ShaderMaterial;
  private compositeMat!: THREE.ShaderMaterial;
  /** Public to the harnesses, which read its uniforms as ground truth. */
  finalMat!: THREE.ShaderMaterial;
  private ao: AmbientOcclusion | null = null;
  private shafts: LightShafts | null = null;
  private bloom: Bloom | null = null;
  private smaa: SMAAPass | null = null;

  private time = 0;
  private speedTarget = 0;
  private speed = 0;
  private pulseValue = 0;
  private readonly savedToneMapping: THREE.ToneMapping;
  private moodTarget: MoodVec = HOUSE;
  private mood: MoodVec = structuredClone(HOUSE);
  private readonly prevViewProj = new THREE.Matrix4();
  private readonly viewProj = new THREE.Matrix4();
  private readonly prevEye = new THREE.Vector3(1e9, 0, 0);
  private readonly prevQuat = new THREE.Quaternion();

  /** Feature switches on top of the tier (Options > Graphics). */
  private features = { motionBlur: true, shafts: true };
  /** Set by Game each frame. */
  readonly hero = new THREE.Vector3(0, -999, 0);
  shaftSource: ShaftSource = { sun: null, lamps: [] };
  /** Runs before the scene draw, with shadow maps frozen: the mirror pass. */
  beforeScene: ((dt: number) => void) | null = null;

  constructor(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, quality: PostQuality = 'high') {
    this.renderer = renderer; this.scene = scene; this.camera = camera; this.quality = quality;
    this.savedToneMapping = renderer.toneMapping;
    const s = renderer.getSize(new THREE.Vector2());
    this.width = Math.max(1, Math.round(s.x)); this.height = Math.max(1, Math.round(s.y));
    this.pixelRatio = renderer.getPixelRatio() || 1;
    this.build();
  }

  get enabled(): boolean { return this.sceneRT !== null; }
  get currentQuality(): PostQuality { return this.quality; }

  private build(): void {
    this.teardown();
    if (this.quality === 'off') { this.renderer.toneMapping = this.savedToneMapping; this.renderer.info.autoReset = true; return; }
    const tier = TIERS[this.quality];
    const w = Math.max(8, Math.floor(this.width * this.pixelRatio)), h = Math.max(8, Math.floor(this.height * this.pixelRatio));

    const depth = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    depth.minFilter = depth.magFilter = THREE.NearestFilter;
    this.sceneRT = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: tier.msaa, depthTexture: depth });
    this.hdrRT = screenTarget(w, h);

    const s = Math.min(1, (tier.ao?.lines ?? 540) / h);
    this.zRT = screenTarget(w * s, h * s, { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const nearFar = { value: new THREE.Vector2() };
    this.zMat = screenMaterial('LinearDepth', Z_FRAG, { tDepth: { value: depth }, uRatio: { value: new THREE.Vector2(w / this.zRT.width, h / this.zRT.height) }, uNearFar: nearFar });

    if (tier.ao) this.ao = new AmbientOcclusion(this.zRT, tier.ao.slices, tier.ao.steps);
    if (tier.shafts && this.features.shafts) this.shafts = new LightShafts(this.zRT, tier.shafts.lines, tier.shafts.steps);
    this.compositeMat = screenMaterial('Composite', COMPOSITE_FRAG, {
      tScene: { value: this.sceneRT.texture }, tDepth: { value: depth }, tZ: { value: this.zRT.texture },
      tAO: { value: this.ao?.output.texture ?? null }, tShafts: { value: this.shafts?.output.texture ?? null },
      uAOSize: { value: new THREE.Vector2(this.zRT.width, this.zRT.height) },
      uShaftSize: { value: new THREE.Vector2(this.shafts?.output.width ?? 1, this.shafts?.output.height ?? 1) },
      uAO: { value: 1 }, uShafts: { value: 1 }, uNearFar: nearFar,
    }, { ...(this.ao ? { AO: 1 } : {}), ...(this.shafts ? { SHAFTS: 1 } : {}) });

    this.bloom = new Bloom(w, h, tier.bloomLevels);
    this.bloom.configure(BLOOM.threshold, BLOOM.clamp, BLOOM.spread);

    const g = GRADE_DEFAULTS;
    this.finalMat = screenMaterial('Final', FINAL_FRAG, {
      tHdr: { value: this.hdrRT.texture }, tDepth: { value: depth }, tBloom: { value: this.bloom.texture }, uBloom: { value: BLOOM.strength },
      uToWorld: { value: new THREE.Matrix4() }, uPrevViewProj: { value: new THREE.Matrix4() }, uHero: { value: this.hero },
      uShutter: { value: 0 }, uBlurCap: { value: BLUR.cap }, uHeroRadius: { value: BLUR.heroRadius }, uNearFar: nearFar,
      uResolution: { value: new THREE.Vector2(w, h) }, uTime: { value: 0 }, uExposure: { value: 1 }, uPulse: { value: 0 },
      uVignette: { value: g.vignette }, uBleach: { value: g.bleach }, uBleachKnee: { value: g.bleachKnee }, uGrain: { value: g.grain },
      uSaturation: { value: g.saturation }, uContrast: { value: g.contrast }, uPivot: { value: g.pivot }, uBlack: { value: g.black },
      uLift: { value: g.lift.clone() }, uGammaInv: { value: g.gammaInv.clone() }, uGain: { value: g.gain.clone() },
      uShadowTint: { value: g.shadowTint.clone() }, uHighlightTint: { value: g.highlightTint.clone() }, uSplit: { value: g.split }, uShoulder: { value: g.shoulder },
    }, tier.blurTaps && this.features.motionBlur ? { BLUR_TAPS: tier.blurTaps } : {});

    // SMAA finishes the edges multisampling leaves (an HDR lamp against a dark tile is averaged
    // before the tone curve, so it stays hard). On a dense display those steps are under a third of
    // a millimetre, and at that size the pass is all cost.
    if (this.pixelRatio < 1.4) {
      this.ldrRT = screenTarget(w, h, { type: THREE.UnsignedByteType });
      this.smaa = new SMAAPass(w, h);
      this.smaa.renderToScreen = true;
    }
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.prevEye.set(1e9, 0, 0);
  }

  private teardown(): void {
    this.sceneRT?.depthTexture?.dispose(); this.sceneRT?.dispose(); this.sceneRT = null;
    this.zRT?.dispose(); this.hdrRT?.dispose(); this.ldrRT?.dispose(); this.ldrRT = null;
    this.zMat?.dispose(); this.compositeMat?.dispose(); this.finalMat?.dispose();
    this.ao?.dispose(); this.ao = null; this.shafts?.dispose(); this.shafts = null;
    this.bloom?.dispose(); this.bloom = null; this.smaa?.dispose(); this.smaa = null;
  }

  /** CSS pixels, as given to renderer.setSize. */
  setSize(width: number, height: number): void {
    const w = Math.max(1, Math.round(width)), h = Math.max(1, Math.round(height)), pr = this.renderer.getPixelRatio() || 1;
    if (w === this.width && h === this.height && pr === this.pixelRatio && this.enabled) return;
    this.width = w; this.height = h; this.pixelRatio = pr;
    this.build();
  }

  setQuality(q: PostQuality): void { if (q !== this.quality) { this.quality = q; this.build(); } }

  setFeatures(f: { motionBlur?: boolean; shafts?: boolean }): void {
    const next = { ...this.features, ...f };
    if (next.motionBlur === this.features.motionBlur && next.shafts === this.features.shafts) return;
    this.features = next; this.build();
  }

  /** 0 = stationary, 1 = flat out. Opens the shutter. */
  /** Nothing is moving that should smear: the camera is being pushed about over a plan. */
  still = false;
  setSpeed(n: number): void { this.speedTarget = Math.min(1, Math.max(0, n || 0)); }

  /** 0..1 impact flash + zoom punch, gone in ~0.3 s. */
  pulse(strength: number): void { this.pulseValue = Math.max(this.pulseValue, Math.min(1, Math.max(0, strength || 0))); }

  /** Where the rider is decides the grade; it drifts there over about a second. */
  setMood(m: Mood | null, snap = false): void {
    this.moodTarget = { ...HOUSE, ...(m ?? {}) };
    if (snap) this.mood = structuredClone(this.moodTarget);
  }

  private stepMood(d: number): void {
    const k = 1 - Math.exp(-d * 2.6), a = this.mood as unknown as Record<string, number | number[]>, b = this.moodTarget as unknown as Record<string, number | number[]>;
    for (const key of Object.keys(b)) {
      const t = b[key], c = a[key];
      a[key] = Array.isArray(t) ? t.map((v, i) => (c as number[])[i] + (v - (c as number[])[i]) * k) : (c as number) + (t - (c as number)) * k;
    }
    const u = this.finalMat.uniforms, m = this.mood;
    u.uSaturation.value = m.saturation; u.uContrast.value = m.contrast; u.uSplit.value = m.split; u.uVignette.value = m.vignette;
    u.uShadowTint.value.fromArray(m.shadowTint); u.uHighlightTint.value.fromArray(m.highlightTint); u.uLift.value.fromArray(m.lift); u.uGain.value.fromArray(m.gain);
    u.uBloom.value = BLOOM.strength * m.bloom; u.uExposure.value = this.renderer.toneMappingExposure * m.exposure;
    this.compositeMat.uniforms.uShafts.value = m.shafts;
  }

  render(dt: number): void {
    const d = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.1) : 1 / 60, { renderer, scene, camera } = this;
    this.time += d;
    this.speed += (this.speedTarget - this.speed) * Math.min(1, d * 8);
    if (this.pulseValue > 0) this.pulseValue = Math.max(0, this.pulseValue - d / 0.3);
    if (!this.sceneRT) { renderer.shadowMap.autoUpdate = true; renderer.render(scene, camera); return; }

    renderer.info.autoReset = false;               // one frame is many renderer.render() calls
    renderer.info.reset();
    renderer.toneMapping = THREE.NoToneMapping;
    camera.updateMatrixWorld();

    // Shadow maps are drawn once, by the main draw. Any other scene draw reuses them.
    renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false;
    this.beforeScene?.(d);
    renderer.shadowMap.needsUpdate = true;
    renderer.setRenderTarget(this.sceneRT);
    renderer.render(scene, camera);

    this.zMat.uniforms.uNearFar.value.set(camera.near, camera.far);
    this.draw.draw(renderer, this.zMat, this.zRT);
    this.ao?.render(renderer, this.draw, camera);
    this.shafts?.render(renderer, this.draw, camera, this.shaftSource, this.time);
    this.stepMood(d);
    this.draw.draw(renderer, this.compositeMat, this.hdrRT);
    this.bloom!.render(renderer, this.draw, this.hdrRT);

    const u = this.finalMat.uniforms;
    u.uTime.value = this.time; u.uPulse.value = this.pulseValue;
    this.viewProj.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    // A cut (respawn, level load, replay camera) has no motion in it.
    const cut = this.prevEye.distanceTo(camera.position) > 2.5 || Math.abs(this.prevQuat.dot(camera.quaternion)) < 0.95;
    u.uPrevViewProj.value.copy(cut ? this.viewProj : this.prevViewProj);
    u.uToWorld.value.copy(this.viewProj).invert();
    // Same smear for the same movement at any frame rate.
    u.uShutter.value = this.still ? 0 : (BLUR.slow + (BLUR.fast - BLUR.slow) * this.speed) * (1 / 60 / d);
    this.prevViewProj.copy(this.viewProj); this.prevEye.copy(camera.position); this.prevQuat.copy(camera.quaternion);

    if (this.smaa && this.ldrRT) {
      this.draw.draw(renderer, this.finalMat, this.ldrRT);
      this.smaa.render(renderer, this.ldrRT, this.ldrRT, d, false);
    } else this.draw.draw(renderer, this.finalMat, null);
    renderer.setRenderTarget(null);
  }

  dispose(): void { this.teardown(); this.draw.dispose(); this.renderer.toneMapping = this.savedToneMapping; }
}

export default PostFX;

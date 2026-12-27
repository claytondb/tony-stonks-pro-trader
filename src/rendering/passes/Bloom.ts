import * as THREE from 'three';
import { ScreenDraw, screenMaterial, screenTarget } from './screen';

/**
 * BLOOM as a mip pyramid: 13-tap downsamples, tent upsamples. It stands in for UnrealBloomPass,
 * whose five wide separable blurs started at full display resolution. The first downsample reads a
 * 4x4 footprint, so a far ceiling light three pixels wide still gets its halo.
 *
 * The input is CLAMPED before the threshold: one pinpoint reflection at 12x white must not become a
 * starburst brighter than any lamp in the room.
 */
const DOWN = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uTexel;
#ifdef PREFILTER
uniform float uThreshold, uClamp;
vec3 S( vec2 o ) {
  vec3 c = min( texture2D( tSrc, vUv + o * uTexel ).rgb, vec3( uClamp ) );
  float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
  return c * smoothstep( uThreshold - 0.05, uThreshold + 0.15, l );
}
#else
vec3 S( vec2 o ) { return texture2D( tSrc, vUv + o * uTexel ).rgb; }
#endif
void main() {
  vec3 c = S( vec2( 0.0 ) ) * 0.125;
  c += ( S( vec2( -1, -1 ) ) + S( vec2( 1, -1 ) ) + S( vec2( -1, 1 ) ) + S( vec2( 1, 1 ) ) ) * 0.125;
  c += ( S( vec2( -2, 0 ) ) + S( vec2( 2, 0 ) ) + S( vec2( 0, -2 ) ) + S( vec2( 0, 2 ) ) ) * 0.0625;
  c += ( S( vec2( -2, -2 ) ) + S( vec2( 2, -2 ) ) + S( vec2( -2, 2 ) ) + S( vec2( 2, 2 ) ) ) * 0.03125;
  gl_FragColor = vec4( c, 1.0 );
}
`;
const UP = /* glsl */ `
uniform sampler2D tSrc, tBase;
uniform vec2 uTexel;
uniform float uSpread;
vec3 S( vec2 o ) { return texture2D( tSrc, vUv + o * uTexel ).rgb; }
void main() {
  vec3 c = S( vec2( 0.0 ) ) * 4.0 + ( S( vec2( -1, 0 ) ) + S( vec2( 1, 0 ) ) + S( vec2( 0, -1 ) ) + S( vec2( 0, 1 ) ) ) * 2.0
    + S( vec2( -1, -1 ) ) + S( vec2( 1, -1 ) ) + S( vec2( -1, 1 ) ) + S( vec2( 1, 1 ) );
  gl_FragColor = vec4( texture2D( tBase, vUv ).rgb + c / 16.0 * uSpread, 1.0 );
}
`;

export class Bloom {
  private readonly downs: THREE.WebGLRenderTarget[] = [];
  private readonly ups: THREE.WebGLRenderTarget[] = [];
  private readonly pre: THREE.ShaderMaterial;
  private readonly down: THREE.ShaderMaterial;
  private readonly up: THREE.ShaderMaterial;

  constructor(w: number, h: number, levels = 6) {
    for (let i = 0; i < levels; i++) {
      w = Math.max(2, Math.round(w / 2)); h = Math.max(2, Math.round(h / 2));
      this.downs.push(screenTarget(w, h));
      if (i < levels - 1) this.ups.push(screenTarget(w, h));
    }
    this.pre = screenMaterial('BloomPrefilter', DOWN, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 0.95 }, uClamp: { value: 2.6 } }, { PREFILTER: 1 });
    this.down = screenMaterial('BloomDown', DOWN, { tSrc: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.up = screenMaterial('BloomUp', UP, { tSrc: { value: null }, tBase: { value: null }, uTexel: { value: new THREE.Vector2() }, uSpread: { value: 0.8 } });
  }

  get texture(): THREE.Texture { return this.ups[0].texture; }

  configure(threshold: number, clamp: number, spread: number): void {
    this.pre.uniforms.uThreshold.value = threshold; this.pre.uniforms.uClamp.value = clamp; this.up.uniforms.uSpread.value = spread;
  }

  render(renderer: THREE.WebGLRenderer, draw: ScreenDraw, src: THREE.WebGLRenderTarget): void {
    let from = src;
    this.downs.forEach((rt, i) => {
      const m = i === 0 ? this.pre : this.down;
      m.uniforms.tSrc.value = from.texture; (m.uniforms.uTexel.value as THREE.Vector2).set(1 / from.width, 1 / from.height);
      draw.draw(renderer, m, rt); from = rt;
    });
    for (let i = this.ups.length - 1; i >= 0; i--) {
      this.up.uniforms.tSrc.value = from.texture; this.up.uniforms.tBase.value = this.downs[i].texture;
      (this.up.uniforms.uTexel.value as THREE.Vector2).set(1 / from.width, 1 / from.height);
      draw.draw(renderer, this.up, this.ups[i]); from = this.ups[i];
    }
  }

  dispose(): void { for (const r of [...this.downs, ...this.ups]) r.dispose(); this.pre.dispose(); this.down.dispose(); this.up.dispose(); }
}

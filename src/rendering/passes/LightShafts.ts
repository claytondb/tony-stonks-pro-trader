import * as THREE from 'three';
import { BLOCK_NOISE, ScreenDraw, screenMaterial, screenTarget } from './screen';

/** What the shafts are lit by: the baked window-sun (see Sunbeam.ts) and the nearest lamps. */
export interface ShaftSource {
  /** Null when the level has no windows. */
  sun: { map: THREE.Texture; matrix: THREE.Matrix4; toSun: THREE.Vector3; radiance: THREE.Color } | null;
  /** xyz + brightness, and colour, for lamps that glow in the air around them. */
  lamps: { position: THREE.Vector4; color: THREE.Color }[];
}

export const MAX_SHAFT_LAMPS = 8;

/**
 * VOLUMETRIC LIGHT — the air itself catching the sun that comes through the windows.
 *
 * Every pixel's ray is walked from the lens to the surface it hits, and at each step the sun's
 * shadow map says whether that point of air is in the beam. The map already has the window frames,
 * the mezzanine and the stairs in it, so the shafts are cut to their real shape with nothing
 * painted by hand. Lamps add a small halo in closed form (no steps): it only reaches a couple of
 * metres from the fitting, so a light in the next room never glows through a wall.
 *
 * Runs at about 540 lines, dithered over 4x4 blocks and averaged back, then upsampled by depth.
 */
const FRAG = /* glsl */ `
#include <packing>
uniform sampler2D tZ;
uniform vec2 uProj;
uniform mat4 uCamWorld;
uniform vec3 uCam;
uniform float uTime, uDensity;
#ifdef HAS_SUN
uniform sampler2D tSun;
uniform mat4 uSunMatrix;
uniform vec3 uToSun, uSunRadiance;
#endif
uniform vec4 uLampPos[ ${MAX_SHAFT_LAMPS} ];
uniform vec3 uLampCol[ ${MAX_SHAFT_LAMPS} ];
uniform int uLampCount;
${BLOCK_NOISE}
void main() {
  float z = texture2D( tZ, vUv ).r;
  vec3 vd = vec3( ( vUv * 2.0 - 1.0 ) * uProj, -1.0 );
  float scale = length( vd );
  vec3 D = normalize( mat3( uCamWorld ) * vd );
  float far = min( z * scale, 36.0 );
  vec3 sum = vec3( 0.0 );
#ifdef HAS_SUN
  float dt = far / float( STEPS ), t = dt * blockNoise( ivec2( gl_FragCoord.xy ) ), lit = 0.0;
  for ( int i = 0; i < STEPS; i++ ) {
    vec3 w = uCam + D * t;
    vec3 s = ( uSunMatrix * vec4( w, 1.0 ) ).xyz;
    if ( s.x > 0.0 && s.x < 1.0 && s.y > 0.0 && s.y < 1.0 && s.z < 1.0
      && unpackRGBAToDepth( texture2D( tSun, s.xy ) ) > s.z - 0.0012 ) {
      // Dust is never even: slow drifting wisps, wide enough that the dither can carry them.
      float dust = 0.72 + 0.28 * sin( w.x * 0.9 + uTime * 0.11 + sin( w.z * 0.7 ) * 1.3 ) * sin( w.y * 1.3 - uTime * 0.07 + w.z * 0.5 );
      lit += dust * exp( -t * 0.02 );
    }
    t += dt;
  }
  float c = dot( D, uToSun );
  // Looking up the beam it burns; looking along it, it only hangs there.
  float phase = 0.55 + 1.9 * pow( max( c * 0.5 + 0.5, 0.0 ), 5.0 );
  sum += uSunRadiance * ( lit * dt * phase * uDensity );
#endif
  for ( int i = 0; i < ${MAX_SHAFT_LAMPS}; i++ ) {
    if ( i >= uLampCount ) break;
    vec3 q = uCam - uLampPos[ i ].xyz;
    float b = dot( D, q ), h2 = max( dot( q, q ) - b * b, 0.02 ), h = sqrt( h2 );
    float edge = max( 0.0, 1.0 - h2 / 6.25 );
    if ( edge <= 0.0 ) continue;
    sum += uLampCol[ i ] * ( uLampPos[ i ].w * edge * edge * ( atan( ( far + b ) / h ) - atan( b / h ) ) / h * uDensity );
  }
  gl_FragColor = vec4( min( sum, vec3( 4.0 ) ), z );
}
`;

const BLUR = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uSize;
void main() {
  ivec2 p = ivec2( gl_FragCoord.xy ), hi = ivec2( uSize ) - 1;
  float z = texelFetch( tSrc, p, 0 ).a, w = 0.0, tol = 0.12 * z + 0.3;
  vec3 sum = vec3( 0.0 );
  for ( int y = -2; y < 2; y++ ) for ( int x = -2; x < 2; x++ ) {
    vec4 s = texelFetch( tSrc, clamp( p + ivec2( x, y ), ivec2( 0 ), hi ), 0 );
    float k = max( 0.0, 1.0 - abs( s.a - z ) / tol ) + 1e-4;
    sum += s.rgb * k; w += k;
  }
  gl_FragColor = vec4( sum / w, z );
}
`;

export class LightShafts {
  readonly output: THREE.WebGLRenderTarget;
  private readonly raw: THREE.WebGLRenderTarget;
  private readonly mat: THREE.ShaderMaterial;
  private readonly blur: THREE.ShaderMaterial;
  density = 1;

  constructor(depth: THREE.WebGLRenderTarget, height: number, steps: number) {
    const s = Math.min(1, height / depth.height);
    this.raw = screenTarget(depth.width * s, depth.height * s, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.output = this.raw.clone();
    this.mat = screenMaterial('LightShafts', FRAG, {
      tZ: { value: depth.texture }, uProj: { value: new THREE.Vector2() }, uCamWorld: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() },
      uTime: { value: 0 }, uDensity: { value: 1 }, tSun: { value: null }, uSunMatrix: { value: new THREE.Matrix4() },
      uToSun: { value: new THREE.Vector3(0, 1, 0) }, uSunRadiance: { value: new THREE.Color() },
      uLampPos: { value: Array.from({ length: MAX_SHAFT_LAMPS }, () => new THREE.Vector4()) },
      uLampCol: { value: Array.from({ length: MAX_SHAFT_LAMPS }, () => new THREE.Color()) }, uLampCount: { value: 0 },
    }, { STEPS: steps });
    this.blur = screenMaterial('LightShaftsBlur', BLUR, { tSrc: { value: this.raw.texture }, uSize: { value: new THREE.Vector2(this.raw.width, this.raw.height) } });
  }

  render(renderer: THREE.WebGLRenderer, draw: ScreenDraw, camera: THREE.PerspectiveCamera, src: ShaftSource, time: number): void {
    const u = this.mat.uniforms, e = camera.projectionMatrix.elements;
    (u.uProj.value as THREE.Vector2).set(1 / e[0], 1 / e[5]);
    u.uCamWorld.value.copy(camera.matrixWorld);
    u.uCam.value.setFromMatrixPosition(camera.matrixWorld);
    u.uTime.value = time; u.uDensity.value = this.density;
    if (!!src.sun !== !!this.mat.defines.HAS_SUN) {
      if (src.sun) this.mat.defines.HAS_SUN = 1; else delete this.mat.defines.HAS_SUN;
      this.mat.needsUpdate = true;
    }
    if (src.sun) {
      u.tSun.value = src.sun.map; u.uSunMatrix.value.copy(src.sun.matrix);
      u.uToSun.value.copy(src.sun.toSun); u.uSunRadiance.value.copy(src.sun.radiance);
    }
    const n = Math.min(MAX_SHAFT_LAMPS, src.lamps.length);
    for (let i = 0; i < n; i++) { u.uLampPos.value[i].copy(src.lamps[i].position); u.uLampCol.value[i].copy(src.lamps[i].color); }
    u.uLampCount.value = n;
    draw.draw(renderer, this.mat, this.raw);
    draw.draw(renderer, this.blur, this.output);
  }

  dispose(): void { this.raw.dispose(); this.output.dispose(); this.mat.dispose(); this.blur.dispose(); }
}

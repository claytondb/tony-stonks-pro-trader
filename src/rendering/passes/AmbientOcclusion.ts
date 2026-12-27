import * as THREE from 'three';
import { BLOCK_NOISE, ScreenDraw, screenMaterial, screenTarget } from './screen';

/**
 * AMBIENT OCCLUSION — ground-truth AO (horizon search) from the depth buffer alone.
 *
 * It replaces three's GTAOPass, which redrew the WHOLE scene into a normals target to get its
 * inputs (and, because a scene render re-renders shadow maps, a second 4k shadow map as well), then
 * ran the search at full 4K. Here the main draw's own depth is the input, normals are rebuilt from
 * it, and the search runs at about 1080p whatever the display; PostFX puts it back on the full-size
 * frame with a depth-aware upsample, so a chair caster still gets its own contact line. See-through
 * things never write depth, so they cast nothing — no mask needed.
 *
 * The tuning is the look the game already shipped: a tight 0.62 m reach, and a thickness gate just
 * under it, so a handrail darkens what it touches and not the wall two metres behind it.
 */
const AO_FRAG = /* glsl */ `
uniform sampler2D tZ;
uniform vec2 uSize;
uniform vec2 uProj;       // 1/P00, 1/P11
uniform float uPxPerM;    // pixels per metre at 1 m
uniform float uRadius, uThickness, uPower;
${BLOCK_NOISE}
vec3 at( ivec2 p ) {
  p = clamp( p, ivec2( 0 ), ivec2( uSize ) - 1 );
  float z = texelFetch( tZ, p, 0 ).r;
  vec2 ndc = ( vec2( p ) + 0.5 ) / uSize * 2.0 - 1.0;
  return vec3( ndc * uProj * z, -z );
}
void main() {
  ivec2 p = ivec2( gl_FragCoord.xy );
  vec3 P = at( p );
  float z = -P.z;
  float rPx = min( uRadius * uPxPerM / z, 90.0 );
  if ( z > 70.0 || rPx < 1.5 ) { gl_FragColor = vec4( 1.0 ); return; }

  // Normal from whichever neighbour is on the same surface, each axis.
  vec3 l = P - at( p - ivec2( 1, 0 ) ), r = at( p + ivec2( 1, 0 ) ) - P;
  vec3 d = P - at( p - ivec2( 0, 1 ) ), u = at( p + ivec2( 0, 1 ) ) - P;
  vec3 N = normalize( cross( abs( l.z ) < abs( r.z ) ? l : r, abs( d.z ) < abs( u.z ) ? d : u ) );
  vec3 V = normalize( -P );

  float n0 = blockNoise( p );
  float n1 = float( ( p.y - p.x ) & 3 ) * 0.25 + 0.125;
  float vis = 0.0;
  for ( int s = 0; s < SLICES; s++ ) {
    float phi = ( float( s ) + n0 ) * 3.14159265 / float( SLICES );
    vec2 dir = vec2( cos( phi ), sin( phi ) );
    vec3 sliceDir = vec3( dir, 0.0 );
    vec3 ortho = sliceDir - dot( sliceDir, V ) * V;
    vec3 axis = normalize( cross( sliceDir, V ) );
    vec3 projN = N - axis * dot( N, axis );
    float projLen = max( length( projN ), 1e-4 );
    float cosN = clamp( dot( projN, V ) / projLen, -1.0, 1.0 );
    float gamma = sign( dot( ortho, projN ) ) * acos( cosN );
    vec2 hc = vec2( -1.0 );
    for ( int side = 0; side < 2; side++ ) {
      float sg = side == 0 ? -1.0 : 1.0;
      float best = -1.0;
      for ( int i = 0; i < STEPS; i++ ) {
        float t = ( float( i ) + n1 ) / float( STEPS );
        ivec2 q = p + ivec2( round( dir * sg * max( t * t * rPx, float( i ) + 1.0 ) ) );
        vec3 D = at( q ) - P;
        if ( abs( D.z ) > uThickness ) continue;
        float len = length( D );
        float c = dot( D, V ) / max( len, 1e-4 );
        best = max( best, mix( c, -1.0, clamp( len / uRadius, 0.0, 1.0 ) ) );
      }
      if ( side == 0 ) hc.x = best; else hc.y = best;
    }
    float h0 = gamma + max( -acos( clamp( hc.x, -1.0, 1.0 ) ) - gamma, -1.5707963 );
    float h1 = gamma + min(  acos( clamp( hc.y, -1.0, 1.0 ) ) - gamma,  1.5707963 );
    float sinN = sin( gamma );
    vis += projLen * 0.25 * ( ( cosN + 2.0 * h0 * sinN - cos( 2.0 * h0 - gamma ) ) + ( cosN + 2.0 * h1 * sinN - cos( 2.0 * h1 - gamma ) ) );
  }
  vis = pow( clamp( vis / float( SLICES ), 0.0, 1.0 ), uPower );
  // Fade out where the reach is only a couple of pixels, so distance never shimmers.
  gl_FragColor = vec4( mix( 1.0, vis, clamp( ( rPx - 1.5 ) / 3.0, 0.0, 1.0 ) ) );
}
`;

/** A 4x4 box over the 4x4 noise block, ignoring neighbours on another surface. */
const BLUR_FRAG = /* glsl */ `
uniform sampler2D tAO;
uniform sampler2D tZ;
uniform vec2 uSize;
void main() {
  ivec2 p = ivec2( gl_FragCoord.xy ), hi = ivec2( uSize ) - 1;
  float z = texelFetch( tZ, p, 0 ).r, sum = 0.0, w = 0.0;
  float tol = 0.02 * z + 0.05;
  for ( int y = -2; y < 2; y++ ) for ( int x = -2; x < 2; x++ ) {
    ivec2 q = clamp( p + ivec2( x, y ), ivec2( 0 ), hi );
    float k = max( 0.0, 1.0 - abs( texelFetch( tZ, q, 0 ).r - z ) / tol ) + 1e-4;
    sum += texelFetch( tAO, q, 0 ).r * k; w += k;
  }
  gl_FragColor = vec4( sum / w );
}
`;

export class AmbientOcclusion {
  readonly output: THREE.WebGLRenderTarget;
  private readonly raw: THREE.WebGLRenderTarget;
  private readonly aoMat: THREE.ShaderMaterial;
  private readonly blurMat: THREE.ShaderMaterial;

  constructor(depth: THREE.WebGLRenderTarget, slices: number, steps: number) {
    const { width: w, height: h } = depth;
    this.raw = screenTarget(w, h, { type: THREE.UnsignedByteType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.output = this.raw.clone();
    const size = { value: new THREE.Vector2(w, h) }, tZ = { value: depth.texture };
    this.aoMat = screenMaterial('AmbientOcclusion', AO_FRAG, {
      tZ, uSize: size, uProj: { value: new THREE.Vector2() }, uPxPerM: { value: 1 },
      uRadius: { value: 0.62 }, uThickness: { value: 0.6 }, uPower: { value: 1.7 },
    }, { SLICES: slices, STEPS: steps });
    this.blurMat = screenMaterial('AmbientOcclusionBlur', BLUR_FRAG, { tAO: { value: this.raw.texture }, tZ, uSize: size });
  }

  render(renderer: THREE.WebGLRenderer, draw: ScreenDraw, camera: THREE.PerspectiveCamera): void {
    const e = camera.projectionMatrix.elements, u = this.aoMat.uniforms;
    (u.uProj.value as THREE.Vector2).set(1 / e[0], 1 / e[5]);
    u.uPxPerM.value = 0.5 * this.raw.height * e[5];
    draw.draw(renderer, this.aoMat, this.raw);
    draw.draw(renderer, this.blurMat, this.output);
  }

  dispose(): void { this.raw.dispose(); this.output.dispose(); this.aoMat.dispose(); this.blurMat.dispose(); }
}

import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

/** Shared plumbing for the screen-space passes: one quad, plain (single-sampled) targets. */

export const SCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4( position.xy, 1.0, 1.0 ); }
`;

/** Perspective depth-buffer value -> positive distance in front of the camera, metres. */
export const LINEAR_DEPTH = /* glsl */ `
uniform vec2 uNearFar;
float linearZ( float d ) { return uNearFar.x * uNearFar.y / ( uNearFar.y - d * ( uNearFar.y - uNearFar.x ) ); }
`;

/** 4x4 ordered noise: every value once per 4x4 block, so a 4x4 box average cancels it exactly. */
export const BLOCK_NOISE = /* glsl */ `
float blockNoise( ivec2 p ) { return ( float( ( ( ( p.x + p.y ) & 3 ) << 2 ) + ( p.x & 3 ) ) + 0.5 ) / 16.0; }
`;

export function screenMaterial(
  name: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>, defines: Record<string, unknown> = {},
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name, vertexShader: SCREEN_VERT, fragmentShader: `precision highp float;\nprecision highp int;\nvarying vec2 vUv;\n${fragmentShader}`,
    uniforms, defines, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false,
  });
}

export function screenTarget(w: number, h: number, o: THREE.RenderTargetOptions = {}): THREE.WebGLRenderTarget {
  const rt = new THREE.WebGLRenderTarget(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), {
    type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, ...o,
  });
  rt.texture.wrapS = rt.texture.wrapT = THREE.ClampToEdgeWrapping;
  return rt;
}

export class ScreenDraw {
  private readonly quad = new FullScreenQuad();

  draw(renderer: THREE.WebGLRenderer, material: THREE.Material, target: THREE.WebGLRenderTarget | null): void {
    this.quad.material = material;
    renderer.setRenderTarget(target);
    this.quad.render(renderer);
  }

  dispose(): void { this.quad.dispose(); }
}

/**
 * DUST — the specks that hang in a sunbeam. They exist everywhere and are only SEEN in the light: each
 * one looks itself up in the window sun's shadow map, so they switch on along the edge of a shaft and
 * give it depth as the camera moves past. One draw call, no work on the CPU, nothing near the lens.
 */
import * as THREE from 'three';
import { NO_REFLECT_LAYER } from '../rendering/PlanarReflections';
import type { ShaftSource } from '../rendering/passes/LightShafts';

const COUNT = 700, BOX = new THREE.Vector3(26, 8, 26);

export class DustMotes {
  readonly points: THREE.Points;
  private readonly mat: THREE.ShaderMaterial;

  constructor() {
    const seed = new Float32Array(COUNT * 3), kind = new Float32Array(COUNT);
    let s = 90210; const rnd = () => ((s = (Math.imul(s, 48271) >>> 0) % 2147483647) / 2147483647);
    for (let i = 0; i < COUNT; i++) { seed.set([rnd(), rnd(), rnd()], i * 3); kind[i] = rnd(); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(seed, 3)); g.setAttribute('kind', new THREE.BufferAttribute(kind, 1));
    this.mat = new THREE.ShaderMaterial({
      name: 'dustMotes', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      uniforms: { uBox: { value: BOX }, uCam: { value: new THREE.Vector3() }, uTime: { value: 0 }, uPx: { value: 1 }, tSun: { value: null }, uSunMatrix: { value: new THREE.Matrix4() }, uColor: { value: new THREE.Color(1, 0.84, 0.6) } },
      vertexShader: /* glsl */ `
#include <packing>
attribute float kind;
uniform vec3 uBox, uCam; uniform float uTime, uPx; uniform sampler2D tSun; uniform mat4 uSunMatrix;
varying float vA;
void main() {
  // Each drifts on its own slow wander, and the cloud of them wraps round the camera.
  vec3 w = position * uBox + vec3( sin( uTime * 0.13 + kind * 40.0 ), sin( uTime * 0.09 + kind * 70.0 ) * 0.6 - uTime * 0.02, cos( uTime * 0.11 + kind * 55.0 ) ) * 0.7;
  w = mod( w - uCam + uBox * 0.5, uBox ) - uBox * 0.5 + uCam;
  vec4 v = viewMatrix * vec4( w, 1.0 );
  vec3 s = ( uSunMatrix * vec4( w, 1.0 ) ).xyz;
  float lit = s.x > 0.0 && s.x < 1.0 && s.y > 0.0 && s.y < 1.0 && s.z < 1.0 ? step( s.z - 0.0012, unpackRGBAToDepth( textureLod( tSun, s.xy, 0.0 ) ) ) : 0.0;
  float z = -v.z, twinkle = 0.65 + 0.35 * sin( uTime * ( 0.6 + kind ) + kind * 90.0 );
  vA = lit * smoothstep( 1.6, 3.4, z ) * smoothstep( 13.0, 7.0, z ) * twinkle * ( 0.35 + 0.65 * kind );
  gl_PointSize = vA > 0.0 ? clamp( ( 0.012 + 0.016 * kind ) * uPx / max( z, 0.1 ), 1.5, 9.0 ) : 0.0;
  gl_Position = projectionMatrix * v;
}`,
      fragmentShader: /* glsl */ `
uniform vec3 uColor; varying float vA;
void main() { float d = length( gl_PointCoord - 0.5 ) * 2.0; gl_FragColor = vec4( uColor * ( vA * 0.55 * smoothstep( 1.0, 0.2, d ) ), 1.0 ); }`,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.name = 'dustMotes'; this.points.frustumCulled = false; this.points.visible = false;
    this.points.layers.set(NO_REFLECT_LAYER);
  }

  update(dt: number, camera: THREE.PerspectiveCamera, drawingHeight: number, sun: ShaftSource['sun']): void {
    this.points.visible = !!sun;
    if (!sun) return;
    const u = this.mat.uniforms;
    u.uTime.value += dt; u.uCam.value.copy(camera.position); u.tSun.value = sun.map; u.uSunMatrix.value.copy(sun.matrix);
    u.uPx.value = 0.5 * drawingHeight * camera.projectionMatrix.elements[5];
  }
}

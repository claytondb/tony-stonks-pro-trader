import * as THREE from 'three';
import { needWorld, noiseTexture, patchMaterial } from '../materials/MaterialPatch';

/** Things a polished floor should not show (sparks, streaks, dust): the main camera sees this layer, the mirror does not. */
export const NO_REFLECT_LAYER = 1;

export interface ReflectiveFloor {
  /** Height of the plane. */
  y: number;
  /** Ground rectangle it covers, to decide which floor the player is looking at. */
  x0: number; x1: number; z0: number; z1: number;
}

/** Shared by every reflective material, so switching planes never recompiles anything. */
const U = {
  tPlanar: { value: null as THREE.Texture | null },
  uPlanarMatrix: { value: new THREE.Matrix4() },
  uPlanarY: { value: -999 },
  uPlanarOn: { value: 0 },
};

/**
 * PLANAR REFLECTION — polished floors show the room standing on them.
 *
 * The scene is drawn a second time from under the floor, at reduced size, and the floor's material
 * uses that picture as its specular light in place of the room's baked environment map. Because it
 * goes in as light, not as an overlay, the floor's own roughness and viewing angle decide how much
 * of it you see: strong along the far floor, faint at your feet.
 *
 * There is ONE mirror. Each level lists its polished floors and the one the camera is over gets it;
 * the pass is skipped entirely when none of them is in view, so carpeted areas pay nothing.
 */
export class PlanarReflections {
  private target: THREE.WebGLRenderTarget | null = null;
  private readonly cam = new THREE.PerspectiveCamera();
  private floors: ReflectiveFloor[] = [];
  private active: ReflectiveFloor | null = null;
  private strength = 0;
  private readonly blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
  private readonly box = new THREE.Box3();
  private readonly frustum = new THREE.Frustum();
  private readonly plane = new THREE.Plane();
  private readonly clip = new THREE.Vector4();
  private readonly q = new THREE.Vector4();
  private readonly m = new THREE.Matrix4();
  private scale = 0;

  constructor() { this.blank.needsUpdate = true; U.tPlanar.value = this.blank; }

  setFloors(floors: ReflectiveFloor[]): void { this.floors = floors; this.active = null; this.strength = 0; }

  /** 0 = off. Otherwise the share of the drawing buffer's width and height the mirror is drawn at. */
  setScale(scale: number): void {
    if (scale === this.scale) return;
    this.scale = scale;
    this.release();
  }

  /** The nearest floor below the camera whose rectangle is on screen. */
  private pick(camera: THREE.PerspectiveCamera): ReflectiveFloor | null {
    const c = camera.position;
    this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let best: ReflectiveFloor | null = null, bestD = 34;
    for (const f of this.floors) {
      if (c.y < f.y + 0.05) continue;
      this.box.min.set(f.x0, f.y - 0.01, f.z0); this.box.max.set(f.x1, f.y + 0.01, f.z1);
      if (!this.frustum.intersectsBox(this.box)) continue;
      // Standing over it beats everything; otherwise nearest, counting height as distance.
      let d = this.box.distanceToPoint(c) + (c.y - f.y) * 0.5;
      if (f === this.active) d -= 1.5;
      if (d < bestD) { bestD = d; best = f; }
    }
    return best;
  }

  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, dt: number): void {
    const want = this.scale > 0 ? this.pick(camera) : null;
    // One mirror, several floors: fade the old one out before the new one takes it.
    if (want !== this.active) {
      this.strength = Math.max(0, this.strength - dt * 5);
      if (this.strength <= 0) this.active = want;
    } else if (this.active) this.strength = Math.min(1, this.strength + dt * 5);
    U.uPlanarOn.value = this.active ? this.strength : 0;
    if (!this.active) return;

    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const w = Math.max(16, Math.round(size.x * this.scale)), h = Math.max(16, Math.round(size.y * this.scale));
    if (!this.target || this.target.width !== w || this.target.height !== h) {
      this.release();
      this.target = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    }

    // The camera, turned over in the plane.
    const y = this.active.y, v = this.cam, e = camera.matrixWorld.elements;
    v.position.set(e[12], 2 * y - e[13], e[14]);
    v.up.set(e[4], -e[5], e[6]);
    v.lookAt(e[12] - e[8], 2 * y - (e[13] - e[9]), e[14] - e[10]);
    v.near = camera.near; v.far = camera.far;
    v.updateMatrixWorld();
    v.projectionMatrix.copy(camera.projectionMatrix);
    U.uPlanarMatrix.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
    U.uPlanarY.value = y;
    // Tilt the near plane onto the floor, so nothing underneath it is in the picture (Lengyel).
    this.plane.set(new THREE.Vector3(0, 1, 0), -(y + 0.012)).applyMatrix4(v.matrixWorldInverse);
    const p = v.projectionMatrix.elements, { clip, q } = this;
    clip.set(this.plane.normal.x, this.plane.normal.y, this.plane.normal.z, this.plane.constant);
    q.set((Math.sign(clip.x) + p[8]) / p[0], (Math.sign(clip.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    clip.multiplyScalar(2 / clip.dot(q));
    p[2] = clip.x; p[6] = clip.y; p[10] = clip.z + 1; p[14] = clip.w;
    v.projectionMatrixInverse.copy(v.projectionMatrix).invert();

    U.tPlanar.value = this.blank;                 // never sample the picture while drawing it
    const on = U.uPlanarOn.value; U.uPlanarOn.value = 0;
    renderer.setRenderTarget(this.target);
    renderer.render(scene, v);                    // shadow maps are left as they are (autoUpdate is off)
    renderer.setRenderTarget(null);
    U.uPlanarOn.value = on; U.tPlanar.value = this.target.texture;
  }

  private release(): void { this.target?.dispose(); this.target = null; U.tPlanar.value = this.blank; }
  dispose(): void { this.release(); this.blank.dispose(); }
}

/**
 * Make a floor material reflective. `strength` is how much of its specular the mirror replaces,
 * `blur` widens with roughness, and `puddles` (0..1) lays patches of standing water over it: near-
 * mirror smooth, a shade darker, with the tile relief drowned.
 */
export function makeReflective(mat: THREE.MeshStandardMaterial, o: { strength?: number; ripple?: number; blur?: number; puddles?: number } = {}): void {
  const { strength = 1, ripple = 0.03, blur = 5, puddles = 0 } = o, f = (n: number) => n.toFixed(3);
  patchMaterial(mat, `planar:${f(strength)},${f(ripple)},${f(blur)},${f(puddles)}`, (shader) => {
    needWorld(shader);
    Object.assign(shader.uniforms, U);
    if (puddles) shader.uniforms.tPuddle = { value: noiseTexture() };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */ `#include <common>
uniform sampler2D tPlanar;
uniform mat4 uPlanarMatrix;
uniform float uPlanarY, uPlanarOn;
${puddles ? 'uniform sampler2D tPuddle;\nfloat wet;' : ''}`)
      .replace('#include <lights_fragment_maps>', /* glsl */ `#include <lights_fragment_maps>
#if defined( RE_IndirectSpecular )
	{
		vec4 pc = uPlanarMatrix * vec4( vPatchWorld, 1.0 );
		vec3 flat_ = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz );
		vec2 bend = ( normal - flat_ ).xy * ${f(ripple)};
		float lod = ${f(blur)} * sqrt( clamp( material.roughness, 0.0, 1.0 ) ) - 0.6;
		vec2 at = pc.xy / pc.w + bend;
		// Four taps of the mip chain in a ring: a round blur instead of the chain's square one.
		vec2 rr = exp2( max( lod, 0.0 ) ) * 0.7 / vec2( textureSize( tPlanar, 0 ) );
		vec3 mirror = ( textureLod( tPlanar, at + rr * vec2( 1.0, 0.4 ), max( lod, 0.0 ) ).rgb + textureLod( tPlanar, at + rr * vec2( -0.4, 1.0 ), max( lod, 0.0 ) ).rgb
			+ textureLod( tPlanar, at + rr * vec2( -1.0, -0.4 ), max( lod, 0.0 ) ).rgb + textureLod( tPlanar, at + rr * vec2( 0.4, -1.0 ), max( lod, 0.0 ) ).rgb ) * 0.25;
		float up = step( 0.7, normalize( vPatchNormal ).y ), k = uPlanarOn * ${f(strength)} * step( abs( vPatchWorld.y - uPlanarY ), 0.06 ) * up;
		radiance = mix( radiance, min( mirror, vec3( 1.6 ) ), k );
		// A polished floor's own hot spots are held down whether or not the mirror is on: the ceiling key
		// is one lamp standing in for sixty, and its glint is a white pool right where the rider looks.
		reflectedLight.directSpecular *= 1.0 - 0.88 * up;
	}
#endif`);
    if (!puddles) return;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <roughnessmap_fragment>', /* glsl */ `#include <roughnessmap_fragment>
	wet = texture2D( tPuddle, vPatchWorld.xz * 0.055 + 0.21 ).a * ( 0.75 + 0.25 * texture2D( tPuddle, vPatchWorld.xz * 0.4 ).g );
	wet = smoothstep( 0.30, 0.62, wet ) * ${f(puddles)} * step( 0.7, normalize( vPatchNormal ).y );
	roughnessFactor = mix( roughnessFactor, 0.05, wet );
	diffuseColor.rgb *= 1.0 - 0.38 * wet;`)
      .replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
	normal = normalize( mix( normal, nonPerturbedNormal, wet * 0.93 ) );`);
  });
}

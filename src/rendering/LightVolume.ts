/**
 * LIGHT VOLUME — bounced light that belongs to a place.
 *
 * A grid of light samples fills each level. Every one holds how much light arrives there and mostly from where (spherical
 * harmonics, first order, per colour), baked by the game itself from its own lamps, windows and paint: tools/bake-light.mjs
 * drives LightBaker.ts, two bounces, and writes public/light/<level>.bin. At run time it is one small 3D texture that every
 * lit material reads, so a ceiling is lit by the floor under it, a balcony shades what it covers, and the rider, a guard
 * and a cardboard box all take the light of wherever they are.
 *
 * It REPLACES the hemisphere, the ambient, the image's diffuse half and the three shadowless "bounce" lamps, which shone
 * the same in every corner of every room (one of them turned with the camera). Direct light and reflections are untouched,
 * except that a reflection is dimmed where little light reaches, or chrome glows in the dark.
 *
 * No file for a level: the old lamps stay on, exactly as before.
 */
import * as THREE from 'three';
import { patchMaterial } from '../materials/MaterialPatch';

export interface VolumeSpec { min: [number, number, number]; step: [number, number, number]; count: [number, number, number] }

const shared = {
  uLvTex: { value: null as THREE.Data3DTexture | null },
  uLvMin: { value: new THREE.Vector3() }, uLvStep: { value: new THREE.Vector3(1, 1, 1) }, uLvDim: { value: new THREE.Vector3(1, 1, 1) },
  /** x: how much of it is in force (0 or 1); y: gain; z: what counts as fully lit, for dimming reflections. */
  uLvMix: { value: new THREE.Vector3(0, 1, 1) },
};

const HEAD = /* glsl */ `
precision highp sampler3D;
uniform sampler3D uLvTex; uniform vec3 uLvMin, uLvStep, uLvDim, uLvMix;
vec4 lvAt( vec3 g, float slab ) { return texture( uLvTex, vec3( g.xy, ( g.z + slab ) / 3.0 ) ); }
/** Light arriving at p on a face turned to n. The samples are read a little way off the surface, so a wall never averages in the far side of itself. */
vec3 lvIrradiance( vec3 p, vec3 n ) {
	vec3 g = ( p + n * 0.55 * min( uLvStep.x, uLvStep.y ) - uLvMin ) / uLvStep;
	g = ( clamp( g, vec3( 0.0 ), uLvDim - 1.0 ) + 0.5 ) / uLvDim;
	vec4 r = lvAt( g, 0.0 ), u = lvAt( g, 1.0 ), b = lvAt( g, 2.0 );
	// Straight first-order harmonics go negative behind a strong light; this keeps the same total and the same peak without that.
	vec3 e0 = vec3( r.x, u.x, b.x ), e;
	vec3 len = vec3( length( r.yzw ), length( u.yzw ), length( b.yzw ) ) * 0.5;
	vec3 q = vec3( dot( r.yzw, n ), dot( u.yzw, n ), dot( b.yzw, n ) ) * 0.5 / max( len, vec3( 1e-5 ) );
	q = clamp( 0.5 * ( 1.0 + q ), 0.0, 1.0 );
	vec3 k = min( len / max( e0, vec3( 1e-5 ) ), vec3( 0.95 ) ), pw = 1.0 + 2.0 * k, a = ( 1.0 - k ) / ( 1.0 + k );
	e = e0 * ( a + ( 1.0 - a ) * ( pw + 1.0 ) * pow( q, pw ) );
	e = max( e, vec3( 0.0 ) );
	// The eye opens up in a dim room and stops down in a bright one. One curve, everywhere: it lifts corners, it does not flatten them.
	float y = dot( e, vec3( 0.2126, 0.7152, 0.0722 ) );
	// Three quarters of its colour: a whole floor of brown carpet otherwise dyes everything above it.
	return mix( vec3( y ), e, 0.75 ) * uLvMix.y * pow( max( y, 0.004 ) / 0.15, -0.45 );
}
vec3 lvLight; 
`;
const DIFFUSE = /* glsl */ `#include <lights_fragment_begin>
#if defined( RE_IndirectDiffuse )
	lvLight = vec3( 0.0 );
	if ( uLvMix.x > 0.5 ) {
		vec3 lvP = cameraPosition + inverseTransformDirection( -vViewPosition, viewMatrix ) * length( vViewPosition );
		lvLight = lvIrradiance( lvP, inverseTransformDirection( geometryNormal, viewMatrix ) );
		irradiance = lvLight;
	}
#endif`;
const SPECULAR = /* glsl */ `#include <lights_fragment_maps>
#if defined( RE_IndirectDiffuse )
	if ( uLvMix.x > 0.5 ) {
		iblIrradiance = vec3( 0.0 );
		#if defined( RE_IndirectSpecular )
			float lvDim = clamp( dot( lvLight, vec3( 0.2126, 0.7152, 0.0722 ) ) / uLvMix.z, 0.0, 1.0 );
			radiance *= mix( 0.12, 1.0, sqrt( lvDim ) );
		#endif
	}
#endif`;

export class LightVolume {
  private tex: THREE.Data3DTexture | null = null;
  /** A level's file, once it has been fetched. */
  private static files = new Map<string, Promise<ArrayBuffer | null>>();

  get active(): boolean { return shared.uLvMix.value.x > 0.5; }

  static fetch(level: string): Promise<ArrayBuffer | null> {
    let f = this.files.get(level);
    if (!f) this.files.set(level, (f = fetch(`./light/${level}.bin`).then((r) => (r.ok && !/html/.test(r.headers.get('content-type') ?? '') ? r.arrayBuffer() : null)).catch(() => null)));
    return f;
  }

  /** Header: 'LVOL', min xyz, step xyz, gain, reference (float32), counts xyz (uint32), then rgba16f slabs: red, green, blue. */
  load(buf: ArrayBuffer | null): boolean {
    if (!buf || buf.byteLength < 52 || new Uint32Array(buf, 0, 1)[0] !== 0x4c4f564c) { this.clear(); return false; }
    const f = new Float32Array(buf, 4, 8), n = new Uint32Array(buf, 36, 3);
    this.set({ min: [f[0], f[1], f[2]], step: [f[3], f[4], f[5]], count: [n[0], n[1], n[2]] }, new Uint16Array(buf, 48), f[6], f[7]);
    return true;
  }

  set(s: VolumeSpec, half: Uint16Array, gain: number, reference: number): void {
    this.tex?.dispose();
    const [x, y, z] = s.count, t = new THREE.Data3DTexture(half as unknown as Uint16Array<ArrayBuffer>, x, y, z * 3);
    t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.name = 'lightVolume'; t.needsUpdate = true;
    this.tex = t; shared.uLvTex.value = t;
    shared.uLvMin.value.fromArray(s.min); shared.uLvStep.value.fromArray(s.step); shared.uLvDim.value.set(x, y, z); shared.uLvMix.value.set(1, gain, Math.max(1e-3, reference));
  }

  clear(): void { this.tex?.dispose(); this.tex = null; shared.uLvTex.value = null; shared.uLvMix.value.x = 0; }
  set gain(g: number) { shared.uLvMix.value.y = g; }

  /** Teach every lit material under `root` to read it. Safe to call again: a material is only ever patched once. */
  static adopt(root: THREE.Object3D): void {
    root.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      for (const x of Array.isArray(m) ? m : m ? [m] : []) if ((x as THREE.MeshStandardMaterial).isMeshStandardMaterial || (x as THREE.MeshLambertMaterial).isMeshLambertMaterial) patchMaterial(x, 'lv', patch);
    });
  }
}

function patch(shader: { uniforms: Record<string, THREE.IUniform>; fragmentShader: string }): void {
  Object.assign(shader.uniforms, shared);
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\n' + HEAD)
    .replace('#include <lights_fragment_begin>', DIFFUSE).replace('#include <lights_fragment_maps>', SPECULAR);
}

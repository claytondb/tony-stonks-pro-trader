/**
 * SUBSURFACE SCATTERING, the cheap and stylised kind: light that goes INTO skin, a leaf or a sheet of
 * paper comes out somewhere else.
 *
 * Two effects, for the two lights that cast shadows (the ceiling key and the window sun):
 *   - the shaded side does not stop dead at the edge of the light, it carries on a little way in the
 *     colour of what is under the surface (red in skin, yellow-green in a leaf);
 *   - seen against the light, thin things glow. That is what makes a hedge in a sunbeam look alive.
 * Works on flat-shaded facets, so the low-poly look stays; it changes how each facet is lit.
 */
import * as THREE from 'three';
import { patchMaterial } from './MaterialPatch';

export interface SubsurfaceOptions {
  /** Colour of the light after it has been through the material. */
  color: number;
  /** How far past the terminator light carries, 0..1. */
  wrap?: number;
  /** Strength of the glow seen against the light. */
  through?: number;
}

export function addSubsurface(mat: THREE.MeshStandardMaterial, o: SubsurfaceOptions): THREE.MeshStandardMaterial {
  const c = new THREE.Color().setHex(o.color, THREE.SRGBColorSpace), f = (n: number) => n.toFixed(4), wrap = o.wrap ?? 0.4, through = o.through ?? 0.8;
  // The thing itself is always in its own way, so only blockers most of a metre off count as shadow.
  const one = (i: number) => /* glsl */ `
	#if NUM_DIR_LIGHT_SHADOWS > ${i}
	{
		vec3 L = directionalLights[ ${i} ].direction, sc = vDirectionalShadowCoord[ ${i} ].xyz / vDirectionalShadowCoord[ ${i} ].w;
		float open = 1.0;
		if ( receiveShadow && sc.x > 0.0 && sc.x < 1.0 && sc.y > 0.0 && sc.y < 1.0 && sc.z < 1.0 ) open = step( sc.z - 0.012, unpackRGBAToDepth( texture2D( directionalShadowMap[ ${i} ], sc.xy ) ) );
		float nl = dot( geometryNormal, L ), w = max( ( nl + ${f(wrap)} ) / ${f(1 + wrap)}, 0.0 );
		float under = max( w * w - max( nl, 0.0 ), 0.0 );
		float glow = pow( clamp( dot( geometryViewDir, -normalize( L + geometryNormal * 0.35 ) ), 0.0, 1.0 ), 3.0 ) * ${f(through)};
		reflectedLight.directDiffuse += directionalLights[ ${i} ].color * ( open * ( under + glow ) ) * SSS_COLOR * BRDF_Lambert( material.diffuseColor );
	}
	#endif`;
  patchMaterial(mat, `sss:${c.getHexString()},${f(wrap)},${f(through)}`, (shader) => {
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n#define SSS_COLOR vec3( ${f(c.r)}, ${f(c.g)}, ${f(c.b)} )`)
      .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>\n#if defined( USE_SHADOWMAP )${one(0)}${one(1)}\n#endif`);
  });
  return mat;
}

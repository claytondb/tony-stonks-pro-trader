import * as THREE from 'three';

/**
 * SOFT SHADOWS that harden at the contact.
 *
 * three's soft filter blurs every shadow by the same two texels, so a planter's shadow is as sharp
 * four metres away as it is at its foot. Real light has a size: the further the blocker, the wider
 * the edge. This swaps in the standard two-step version — look for what is in the way and how far
 * off it is, then blur by that much — and costs fewer texture reads than the filter it replaces
 * wherever nothing is in the way, which is most of the floor.
 *
 * `light.shadow.radius` is the light's apparent size: how many shadow-map widths the edge spreads
 * per unit of (normalised) depth between blocker and floor. See `apparentSize()`.
 *
 * The full version replaces PCFSoftShadowMap, a lighter one replaces PCFShadowMap, so the graphics
 * preset can pick between them with `renderer.shadowMap.type`.
 */
const HELPERS = /* glsl */ `
	float ssNoise( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
	vec2 ssDisk( int i, float n, float a ) { float r = sqrt( ( float( i ) + 0.5 ) / n ); a += float( i ) * 2.39996323; return r * vec2( cos( a ), sin( a ) ); }
`;

const body = (blockers: number, taps: number) => /* glsl */ `
			vec2 px = vec2( 1.0 ) / shadowMapSize;
			// A map texel is a flat step; a steep surface climbs across it. Allow for that much, or thin
			// things speckle themselves (a sheet of paper in the air came out peppered).
			shadowCoord.z -= dot( px, abs( ssPlane ) ) * 0.75;
			float turn = ssNoise( gl_FragCoord.xy ) * 6.2831853;
			float reach = clamp( shadowRadius * shadowCoord.z * 0.35, 3.0 * px.x, 16.0 * px.x );
			float found = 0.0, nearSum = 0.0;
			for ( int i = 0; i < ${blockers}; i ++ ) {
				vec2 o = ssDisk( i, ${blockers}.0, turn ) * reach;
				float d = unpackRGBAToDepth( texture2D( shadowMap, shadowCoord.xy + o ) );
				if ( d < shadowCoord.z + dot( ssPlane, o ) - 0.0004 ) { found += 1.0; nearSum += d; }
			}
			if ( found > 0.0 ) {
				float wide = clamp( ( shadowCoord.z - nearSum / found ) * shadowRadius, 1.6 * px.x, 20.0 * px.x );
				shadow = 0.0;
				for ( int i = 0; i < ${taps}; i ++ ) {
					vec2 o = ssDisk( i, ${taps}.0, turn ) * wide;
					shadow += step( shadowCoord.z + dot( ssPlane, o ), unpackRGBAToDepth( texture2D( shadowMap, shadowCoord.xy + o ) ) );
				}
				shadow /= ${taps}.0;
			}
`;

let installed = false;

export function installSoftShadows(): void {
  if (installed) return;
  installed = true;
  const chunk = THREE.ShaderChunk as unknown as Record<string, string>;
  let src = chunk.shadowmap_pars_fragment;
  const fail = () => console.warn('[SoftShadows] three\'s shadow shader has changed shape; keeping its own filter');
  const cut = (from: string, to: string, text: string): boolean => {
    const a = src.indexOf(from), b = src.indexOf(to, a + from.length);
    if (a < 0 || b < 0) return false;
    src = src.slice(0, a + from.length) + text + src.slice(b);
    return true;
  };
  const head = 'float getShadow(', bias = 'shadowCoord.z += shadowBias;';
  if (!src.includes(head) || !src.includes(bias)) return fail();
  // Slope of the receiving surface in shadow space, so a wide blur never mistakes the floor for its
  // own blocker. Per-triangle derivatives, taken outside the branch.
  src = src.replace(bias, /* glsl */ `${bias}
		vec3 ssX = dFdx( shadowCoord.xyz ), ssY = dFdy( shadowCoord.xyz );
		float ssDet = ssX.x * ssY.y - ssX.y * ssY.x;
		vec2 ssPlane = abs( ssDet ) < 1e-12 ? vec2( 0.0 ) : vec2( ssY.y * ssX.z - ssX.y * ssY.z, ssX.x * ssY.z - ssY.x * ssX.z ) / ssDet;
		ssPlane = clamp( ssPlane, vec2( -3.0 ), vec2( 3.0 ) );`);
  if (!cut('#if defined( SHADOWMAP_TYPE_PCF )', '#elif defined( SHADOWMAP_TYPE_PCF_SOFT )', body(5, 7))) return fail();
  if (!cut('#elif defined( SHADOWMAP_TYPE_PCF_SOFT )', '#elif defined( SHADOWMAP_TYPE_VSM )', body(9, 20))) return fail();
  src = src.replace(head, `${HELPERS}\n\t${head}`);
  chunk.shadowmap_pars_fragment = src;
}

/** `shadow.radius` for a light whose edge widens `spread` metres per metre of blocker distance. */
export function apparentSize(cam: THREE.OrthographicCamera, spread: number): number {
  return ((cam.far - cam.near) * spread) / (cam.right - cam.left);
}

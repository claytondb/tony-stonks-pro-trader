import * as THREE from 'three';

/**
 * Small additions to three's own materials that can be STACKED. A material has a single
 * `onBeforeCompile`, so the second thing to claim it used to silently delete the first (the
 * light-pool floor could never also be a reflective one). Each patch has a name; the names together
 * become the program cache key, so materials with the same set of patches share one compiled shader.
 */
export type ShaderPatch = (shader: { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string }) => void;

// Not userData: Material.clone() copies that as JSON, which would keep the names and lose the functions.
const patches = new WeakMap<THREE.Material, { name: string; patch: ShaderPatch }[]>();

export function patchMaterial(mat: THREE.Material, name: string, patch: ShaderPatch): void {
  let list = patches.get(mat);
  if (!list) patches.set(mat, (list = []));
  if (list.some((p) => p.name === name)) return;
  if (!list.length) {
    const all = list, before = mat.onBeforeCompile, key = Object.prototype.hasOwnProperty.call(mat, 'onBeforeCompile') ? before.toString() : '';
    mat.onBeforeCompile = (shader, renderer) => {
      if (key) before.call(mat, shader, renderer);
      for (const p of all) p.patch(shader);
    };
    mat.customProgramCacheKey = () => key + all.map((p) => p.name).join('|');
  }
  list.push({ name, patch });
  mat.needsUpdate = true;
}

/** A copy that keeps its patches. (Copying `onBeforeCompile` across by hand would patch the copy twice: the list would not know.) */
export function clonePatched<T extends THREE.Material>(mat: T): T { const c = mat.clone() as T; for (const p of patches.get(mat) ?? []) patchMaterial(c, p.name, p.patch); return c; }

/** Give the fragment shader the world position and (geometric) world normal, once, whoever asks. */
export function needWorld(shader: { vertexShader: string; fragmentShader: string }): void {
  if (shader.vertexShader.includes('vPatchWorld')) return;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vPatchWorld;\nvarying vec3 vPatchNormal;')
    .replace('#include <project_vertex>', /* glsl */ `#include <project_vertex>
	{
		vec4 pw = vec4( transformed, 1.0 );
		vec3 pn = objectNormal;
		#ifdef USE_INSTANCING
			pw = instanceMatrix * pw; pn = mat3( instanceMatrix ) * pn;
		#endif
		vPatchWorld = ( modelMatrix * pw ).xyz;
		vPatchNormal = mat3( modelMatrix ) * pn;
	}`);
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPatchWorld;\nvarying vec3 vPatchNormal;');
}

/**
 * CARPET TILES: one-metre squares laid quarter-turned, as office carpet is, so each takes the light a little differently;
 * one in seven is from another batch, and the seams between them show. It is also the ruler speed is read against.
 */
export function addCarpetTiles(mat: THREE.MeshStandardMaterial, size = 1.0): void {
  patchMaterial(mat, `tiles:${size}`, (shader) => {
    needWorld(shader);
    shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
	{
		vec2 tp = vPatchWorld.xz / ${size.toFixed(2)}, cell = floor( tp ), in01 = fract( tp );
		float h = fract( sin( dot( cell, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
		float turn = mod( cell.x + cell.y, 2.0 );
		diffuseColor.rgb *= 0.90 + 0.13 * turn + 0.10 * ( h - 0.5 );
		diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 0.62, 0.74, 0.92 ), step( 0.86, h ) * 0.75 );
		vec2 edge = min( in01, 1.0 - in01 ) * ${size.toFixed(2)};
		float px = fwidth( tp.x ) + fwidth( tp.y );
		float seam = 1.0 - smoothstep( 0.004, 0.012 + px * 0.6, min( edge.x, edge.y ) );
		diffuseColor.rgb *= 1.0 - 0.34 * seam * clamp( 1.0 - px * 6.0, 0.0, 1.0 );
	}`);
  });
}

/** Where the rider is, in the world. Set once a frame by Game. */
export const HERO_AT = { value: new THREE.Vector3(0, -999, 0) };

/**
 * REVEAL: a person who runs in between the lens and the rider dissolves just where he covers him, and nowhere else. The
 * guards chase from behind, which is exactly where the camera is: without this one could hide the rider for seconds.
 */
export function addReveal(mat: THREE.Material, radius = 0.85): void {
  patchMaterial(mat, `reveal:${radius}`, (shader) => {
    shader.uniforms.uHeroAt = HERO_AT;
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uHeroAt;').replace('#include <clipping_planes_fragment>', /* glsl */ `#include <clipping_planes_fragment>
	{
		vec3 hv = ( viewMatrix * vec4( uHeroAt, 1.0 ) ).xyz, pv = - vViewPosition;
		float along = dot( pv, hv ) / max( dot( hv, hv ), 0.01 );
		if ( along > 0.0 && along < 0.94 ) {
			float r = ${radius.toFixed(2)} * along, off = length( pv - hv * along );
			float keep = max( smoothstep( r * 0.95, r * 1.15, off ), smoothstep( 0.86, 0.94, along ) );      // a clean cut-out: a soft one was a cloud of dots
			if ( fract( 52.9829189 * fract( dot( floor( gl_FragCoord.xy ), vec2( 0.06711056, 0.00583715 ) ) ) ) > keep ) discard;
		}
	}`);
  });
}

/** NEAR FADE: whatever gets between the lens and the player melts away in a fine screen-door pattern, solid at `far` metres, gone at `near`. */
/** 0 while the lens is meant to be this close: the closing picture. */
export const NEAR_FADE = { value: 1 };
export function addNearFade(mat: THREE.Material, near = 1.7, far = 3.0): void {
  patchMaterial(mat, `near:${near},${far}`, (shader) => {
    shader.uniforms.uNearFade = NEAR_FADE; shader.fragmentShader = 'uniform float uNearFade;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <clipping_planes_fragment>', /* glsl */ `#include <clipping_planes_fragment>
	{
		float nf = ( length( vViewPosition ) - ${near.toFixed(2)} ) / ${(far - near).toFixed(2)};
		if ( uNearFade > 0.5 && nf < 1.0 && fract( 52.9829189 * fract( dot( floor( gl_FragCoord.xy ), vec2( 0.06711056, 0.00583715 ) ) ) ) > nf ) discard;
	}`);
  });
}

// ------------------------------------------------------------------ shared noise ---

let noiseTex: THREE.DataTexture | null = null;

/**
 * One tiling 256x256 noise texture for every shader that wants world-space variation:
 * R broad fbm, G fine fbm, B ridged (scratches, cracks), A blotches with soft edges.
 */
export function noiseTexture(): THREE.DataTexture {
  if (noiseTex) return noiseTex;
  const S = 256, data = new Uint8Array(S * S * 4);
  const hash = (x: number, y: number, s: number) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 2147483647 ^ 0x5bd1e995)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
  const value = (u: number, v: number, period: number, seed: number) => {
    const x = u * period, y = v * period, x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = x - x0, fy = y - y0, sx = fx * fx * fx * (fx * (fx * 6 - 15) + 10), sy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const w = (a: number) => ((a % period) + period) % period;
    const a = hash(w(x0), w(y0), seed), b = hash(w(x0 + 1), w(y0), seed), c = hash(w(x0), w(y0 + 1), seed), d = hash(w(x0 + 1), w(y0 + 1), seed);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
  const fbm = (u: number, v: number, p: number, oct: number, seed: number, ridge = false) => {
    let sum = 0, amp = 0.5, tot = 0;
    for (let o = 0; o < oct; o++) { const n = value(u, v, p << o, seed + o * 17); sum += amp * (ridge ? 1 - Math.abs(2 * n - 1) : n); tot += amp; amp *= 0.5; }
    return sum / tot;
  };
  const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, i = (y * S + x) * 4;
    data[i] = 255 * ss(0.22, 0.78, fbm(u, v, 4, 5, 11));
    data[i + 1] = 255 * ss(0.2, 0.8, fbm(u, v, 24, 4, 53));
    data[i + 2] = 255 * Math.pow(fbm(u, v, 6, 5, 91, true), 3);
    data[i + 3] = 255 * ss(0.52, 0.66, fbm(u, v, 5, 4, 211));
  }
  noiseTex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  noiseTex.name = 'worldNoise';
  noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping;
  noiseTex.magFilter = THREE.LinearFilter; noiseTex.minFilter = THREE.LinearMipmapLinearFilter;
  noiseTex.generateMipmaps = true; noiseTex.anisotropy = 4; noiseTex.needsUpdate = true;
  return noiseTex;
}

/**
 * WORLD-SPACE WEAR: a large flat surface stops being one flat colour. Two octaves of the shared
 * noise, laid over the world rather than over the UVs so it never repeats with the tiles, move the
 * albedo a few per cent and the roughness rather more — which is what the eye reads as "real", since
 * it breaks up the highlight as the camera moves. `grime` darkens the foot of a wall, where a
 * building actually gets dirty.
 */
export function addWear(mat: THREE.MeshStandardMaterial, o: { albedo?: number; rough?: number; scale?: number; grime?: number; grimeY?: number } = {}): void {
  const { albedo = 0.09, rough = 0.16, scale = 0.11, grime = 0, grimeY = 0 } = o;
  const f = (n: number) => n.toFixed(4);
  patchMaterial(mat, `wear:${f(albedo)},${f(rough)},${f(scale)},${f(grime)},${f(grimeY)}`, (shader) => {
    needWorld(shader);
    shader.uniforms.tWorldNoise = { value: noiseTexture() };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D tWorldNoise;\nvec4 wearN;')
      .replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
	{
		vec3 an = abs( vPatchNormal );
		vec2 wu = an.y > max( an.x, an.z ) ? vPatchWorld.xz : vec2( an.x > an.z ? vPatchWorld.z : vPatchWorld.x, vPatchWorld.y );
		wearN = vec4( texture2D( tWorldNoise, wu * ${f(scale)} ).ra, texture2D( tWorldNoise, wu * ${f(scale * 5.3)} + 0.37 ).gb );
		diffuseColor.rgb *= 1.0 + ${f(albedo)} * ( ( wearN.x - 0.5 ) * 1.5 + ( wearN.z - 0.5 ) * 0.5 );
		${grime ? `diffuseColor.rgb *= 1.0 - ${f(grime)} * exp( -max( vPatchWorld.y - ${f(grimeY)}, 0.0 ) * 5.0 ) * ( 0.55 + 0.9 * wearN.z );` : ''}
	}`)
      .replace('#include <roughnessmap_fragment>', /* glsl */ `#include <roughnessmap_fragment>
	roughnessFactor = clamp( roughnessFactor + ${f(rough)} * ( ( wearN.x - 0.5 ) + ( wearN.z - 0.5 ) * 0.8 ), 0.04, 1.0 );`);
  });
}

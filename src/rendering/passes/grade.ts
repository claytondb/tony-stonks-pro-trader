import * as THREE from 'three';

/**
 * THE GRADE — exposure, filmic curve, contrast, split tone, vibrance, highlight handling, vignette
 * and grain, on the HDR picture, ending in display-ready sRGB. `sceneAt(uv, noise)` is supplied by
 * the pass that includes this (see FinalPass in PostFX.ts), which is where motion blur and bloom
 * come in.
 */
export const GRADE_GLSL = /* glsl */ `

uniform vec2  uResolution;
uniform float uTime;
uniform float uExposure;
uniform float uPulse;        // 0..1 impact flash, decays over ~0.3s
uniform float uVignette;
uniform float uBleach;       // highlight path-to-white amount
uniform float uBleachKnee;   // luma at which the path-to-white starts
uniform float uGrain;
uniform float uSaturation;
uniform float uContrast;
uniform float uPivot;
uniform float uBlack;        // black point subtracted before the S-curve
uniform vec3  uLift;
uniform vec3  uGammaInv;
uniform vec3  uGain;
uniform vec3  uShadowTint;
uniform vec3  uHighlightTint;
uniform float uSplit;
uniform float uShoulder;     // knee above which highlights compress toward 1 instead of clipping

const vec2 CENTER = vec2( 0.5 );
const vec3 LUMA = vec3( 0.2126, 0.7152, 0.0722 );

// --- ACES RRT+ODT fit (Stephen Hill) --------------------------------------
const mat3 ACES_IN = mat3(
  0.59719, 0.07600, 0.02840,
  0.35458, 0.90834, 0.13383,
  0.04823, 0.01566, 0.83777
);
const mat3 ACES_OUT = mat3(
   1.60475, -0.10208, -0.00327,
  -0.53108,  1.10813, -0.07276,
  -0.07367, -0.00605,  1.07602
);

vec3 rrtOdtFit( vec3 v ) {
  vec3 a = v * ( v + 0.0245786 ) - 0.000090537;
  vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081;
  return a / b;
}

// three's own ACESFilmicToneMapping pre-scales by 1/0.6 before the fit. The
// whole game is lit against that, so we match it exactly: uExposure keeps
// the same meaning it has as renderer.toneMappingExposure today.
const float ACES_EXPOSURE_SCALE = 1.0 / 0.6;

vec3 tonemapACES( vec3 c ) {
  c = ACES_IN * c;
  c = rrtOdtFit( c );
  c = ACES_OUT * c;
  return clamp( c, 0.0, 1.0 );
}

// --- contrast ---------------------------------------------------------------
// A true S-curve, not the linear (x - pivot) * k + pivot. That form has to be
// clamped at both ends, so every value the expansion pushes past 1.0 lands on
// exactly 1.0 and every value it pushes below 0 lands on exactly 0: crank it far
// enough to open up the mid band and you buy flat clipped highlights and dead
// black holes. This is a matched pair of power curves that meet C1-continuously
// at the pivot, maps [0,1] onto [0,1] bijectively, has slope k at the pivot and
// rolls smoothly into a toe and a shoulder. It can be pushed much harder.
vec3 sCurve( vec3 x, float pivot, float k ) {
  vec3 c = clamp( x, 0.0, 1.0 );
  vec3 lo = pivot * pow( c / pivot, vec3( k ) );
  vec3 hi = 1.0 - ( 1.0 - pivot ) * pow( ( 1.0 - c ) / ( 1.0 - pivot ), vec3( k ) );
  return mix( lo, hi, step( vec3( pivot ), c ) );
}

// --- display-linear <-> sRGB working space ----------------------------------
// NOT pow(x, 1/2.2) / pow(x, 2.2). The sRGB transfer has a LINEAR TOE below
// 0.0031308 with slope 12.92, and pow(2.2) has slope 0 at the origin, so the two
// diverge by nearly an order of magnitude exactly where this grade does its most
// delicate work. Concretely: the grade lifts the floor of the frame to 0.026 in
// its working space, then the old pow(col, 2.2) handed OutputPass 1.06e-4
// linear, which the real sRGB OETF encodes as 0.0014 — 0.35/255, not the 6.6/255
// the lift asked for. That is the entire reason the build kept measuring p1 = 1.7
// against the references' 9-10 no matter how hard the lift was pushed: the blacks
// were not being crushed by the grade, they were being crushed by the round trip
// out of it. Using the actual transfer function makes the round trip exact.
vec3 linearToSrgb( vec3 c ) {
  c = clamp( c, 0.0, 1.0 );
  return mix( c * 12.92, 1.055 * pow( c, vec3( 1.0 / 2.4 ) ) - 0.055, step( vec3( 0.0031308 ), c ) );
}

float hash21( vec2 p ) {
  p = fract( p * vec2( 123.34, 456.21 ) );
  p += dot( p, p + 45.32 );
  return fract( p.x * p.y );
}

void main() {
  float noise = hash21( gl_FragCoord.xy + fract( uTime ) * 137.0 );

  // pulse zoom punch (eased) --------------------------------------------
  float p = uPulse * uPulse;
  vec2 uv = CENTER + ( vUv - CENTER ) * ( 1.0 - 0.048 * p );

  vec3 col = sceneAt( uv, noise );

  // exposure + filmic tone curve ----------------------------------------
  col = tonemapACES( max( col, 0.0 ) * uExposure * ACES_EXPOSURE_SCALE );

  // move to the sRGB working space; grading numbers behave like the
  // sRGB reference frames there.
  col = linearToSrgb( col );

  // gain / gamma ---------------------------------------------------------
  col = col * uGain;
  col = pow( max( col, 0.0 ), uGammaInv );

  // black point ----------------------------------------------------------
  // An interior with a room IBL has no true black of its own; every surface
  // gets some ambient. Re-anchoring the floor of the range here is what lets
  // the S-curve below produce an actual shadow CORE instead of another mid grey.
  col = max( col - uBlack, 0.0 ) / max( 1.0 - uBlack, 1e-3 );

  // contrast around a sub-0.5 pivot (refs sit at a ~0.37 median) ---------
  col = sCurve( col, uPivot, uContrast );

  // lift LAST so the filmic toe survives the contrast S-curve. The refs
  // never reach true black: their 1st-percentile luma is 6-9/255.
  col = uLift + max( col, 0.0 ) * ( 1.0 - uLift );

  // warm highlight / cool shadow split tone ------------------------------
  float l = dot( clamp( col, 0.0, 1.0 ), LUMA );
  vec3 tint = mix( uShadowTint, uHighlightTint, smoothstep( 0.02, 0.72, l ) );
  col *= mix( vec3( 1.0 ), tint, uSplit );

  // saturation, vibrance-weighted ----------------------------------------
  // A flat multiply does the wrong thing at both ends of the chroma range: it
  // amplifies grade noise in the near-neutral greys, and it drives the already
  // heavily-saturated navy cubicle panels into a flat electric blue. This is a
  // proper vibrance hump instead — barely any boost on the neutrals, maximum
  // boost through the middle where the red tie, the orange ramps and the desk
  // wood live, and a rolloff again at the top so the deepest navy holds its shape.
  float g = dot( clamp( col, 0.0, 1.0 ), LUMA );
  vec3 dev = col - vec3( g );
  float chroma = length( dev ) * 1.4142;
  float vib = 1.0 + ( uSaturation - 1.0 ) * (
      0.5
    + 1.0 * smoothstep( 0.02, 0.22, chroma )
    - 0.75 * smoothstep( 0.34, 0.78, chroma )
  );
  col = vec3( g ) + dev * vib;

  // pulse white flash ----------------------------------------------------
  col += p * vec3( 0.22, 0.208, 0.185 );

  // highlight shoulder ---------------------------------------------------
  // Everything above (gain, the S-curve's own shoulder, the warm split tone and
  // the vibrance hump) can push a channel past 1.0, and the final clamp then
  // lands it on exactly 1.0. Per-channel clipping is what turns a lit troffer
  // into a hard white slab with a coloured fringe: the blue channel clips first
  // in a warm highlight, so the fixture goes amber, then cyan-fringed, then flat
  // white over about a fifth of a stop. This is a soft knee instead — identity
  // below uShoulder, C1-continuous there (slope 1), asymptotic to 1.0 above, so
  // the fixture keeps a gradient all the way into its core and the hue holds.
  {
    float k = uShoulder;
    vec3 over = max( col - k, 0.0 );
    col = min( col, vec3( k ) ) + ( 1.0 - k ) * ( over / ( over + ( 1.0 - k ) ) );
  }

  // highlight path-to-white ----------------------------------------------
  // The shoulder above stops a channel CLIPPING, but it does nothing about hue: a hot
  // surface keeps whatever chroma its albedo had, all the way to the top of the range.
  // That is where the blown yellow-green slab on the near cubicle worktops came from —
  // a warm laminate (albedo R/B ~3.0) under the warm key (R/B ~1.19) lands at R/B 1.8
  // with a luma of 190/255, i.e. a big saturated yellow shape rather than a highlight.
  // Film does not do that. Above a knee, real stock desaturates toward white.
  //
  // Mixing toward the MAX channel, not toward luma: toward luma would pull R and G down
  // (darkening the highlight); toward max only pushes the deficient channel up, so the
  // highlight brightens into white the way an over-exposed surface actually does. The
  // knee keeps it off the amber floor pools and the warm mid-tones entirely.
  {
    float bl = dot( clamp( col, 0.0, 1.0 ), LUMA );
    float mx = max( max( col.r, col.g ), col.b );
    col = mix( col, vec3( mx ), uBleach * smoothstep( uBleachKnee, 1.0, bl ) );
  }

  // vignette (aspect corrected) ------------------------------------------
  // It used to tighten with speed (+0.18 at flat out). That is one more thing closing in
  // on the player at the exact moment four other systems are also closing in, and a
  // darkening periphery actively removes the information they steer against. Fixed now.
  float aspect = uResolution.x / max( uResolution.y, 1.0 );
  vec2 v = ( vUv - CENTER ) * vec2( aspect, 1.0 );
  float r = length( v );
  float vigAmount = uVignette;
  float vig = 1.0 - vigAmount * smoothstep( 0.30, 0.95, r );
  col *= vig;

  // grain, weighted into the shadows, + dither to kill sky banding -------
  float gl = dot( clamp( col, 0.0, 1.0 ), LUMA );
  col += ( noise - 0.5 ) * uGrain * ( 1.0 - 0.65 * gl );
  col += ( noise - 0.5 ) * ( 1.0 / 512.0 );

  col = clamp( col, 0.0, 1.0 );

  gl_FragColor = vec4( col, 1.0 );   // already sRGB-encoded: this is the last word on the pixel
}
`;


// Baseline grade values, tuned against the office reference frames.
export const GRADE_DEFAULTS = {
  // Retuned against the reference histograms after integration: the office
  // interior has no sky and no true blacks of its own, so the original lift of
  // 0.022 pushed p1 to 34/255 (refs sit at 6-9) and the whole frame read flat.
  //
  // pivot 0.42 -> 0.375: the contrast S-curve pivots around the office's own median,
  // and at 0.42 the expansion was pushing the AO/shadow band UP instead of down —
  // the ambient-occlusion term was being graded straight back out of the image.
  // Retuned again after measuring the r2 build against the refs. The build was
  // sitting at std(luma) 44.8 with 69% of every frame inside the 60-140 band; the
  // refs are std 53-58 with only 47-53% in that band, 10-13% below 32 and 5-8%
  // above 200. i.e. the grade was not producing a narrow band because it lacked
  // gain, it was producing one because the linear contrast had to stay timid to
  // avoid clipping. With the real S-curve it can be pushed.
  //
  // Palette-correction pass 2. Measured against the refs the r7 build came back
  // R/B 1.46 (refs 1.23-1.32), shadow R/B 0.92 (refs 0.70-0.82) and mean HSV
  // saturation 0.42 (refs 0.28-0.30): a sodium cast, warm shadows, and enough
  // chroma gain on top to make the cast impossible to miss. The warm/cool SPLIT
  // was right; the white point it was splitting around was not. Fixes here are
  // (a) a near-luma-neutral highlight tint, (b) a lower vibrance gain, (c) the
  // highlight shoulder above, and (d) the shadow cooling moved into the fill
  // light in Environment.ts where it belongs.
  saturation: 1.04,
  contrast: 1.55, // slope at the pivot; a true S-curve, so this does not clip
  pivot: 0.35,
  // The office IBL floors the frame at a mid grey; without re-anchoring the black
  // point, p25 lands at 77/255 against the refs' 50-59 and the picture has no
  // shadow core anywhere, only degrees of "lit".
  // 0.034 -> 0.050 with the lift raised to match. The build measured p25 = 78/255
  // against the refs' 52-60 (no shadow core) while its p1 sat at 1.7 against their
  // 9-10 (crushed to nothing in the vignette corners) — i.e. the low end was
  // simultaneously too flat and too dead. Re-anchoring lower and lifting the floor
  // afterwards fixes both ends of that.
  black: 0.038,
  // 0.30 -> 0.24. At 0.30 the corners were the darkest thing in every frame,
  // which is where that p1 = 1.7 came from.
  // 0.24 -> 0.20: with the AO now producing real near-black contact cores, the vignette
  // no longer has to carry the bottom of the range, and at 0.24 it was over-contributing
  // to a sub-32 population 4 points above the references'.
  vignette: 0.2,
  grain: 0.026,
  // The split itself was right. It is now applied around a NEUTRAL white point
  // (see the tints below), so it can come down a little without losing the
  // separation it buys.
  split: 0.66,
  // Highlight path-to-white. Knee sits above the amber floor pools (luma ~0.55-0.6) so
  // the warm/cool split survives and only genuinely blown surfaces bleach.
  bleach: 0.72,
  bleachKnee: 0.56,
  // Refs never reach true black: their 1st-percentile luma is 6-9/255, and the
  // lift is cool because an office's darkest pixels are shadow, not fixture.
  lift: new THREE.Vector3(0.032, 0.034, 0.043),
  gammaInv: new THREE.Vector3(1.0, 1.0, 1.0 / 1.03),
  // Was (1.025, 1.015, 1.0) — a warm multiply on EVERY pixel including the
  // shadows, which is a large part of how the whole frame came out beige. Warmth
  // now lives only in the highlight end of the split tone, where it belongs.
  gain: new THREE.Vector3(1.0, 1.0, 1.0),
  // Both tints are deliberately close to luma-neutral (Rec.709 luma 0.94 and 1.01)
  // so the split rotates hue without moving exposure. The highlight tint was
  // (1.115, 1.0, 0.865) — a 1.29 R/B multiply sitting on top of an already-warm
  // key and an already-warm IBL ceiling. Stacked three deep, that is the sodium
  // cast. 1.11 here still reads amber against a 0.69 R/B shadow.
  shadowTint: new THREE.Vector3(0.825, 0.955, 1.155),
  highlightTint: new THREE.Vector3(1.09, 1.0, 0.90),
  // Knee for the soft highlight shoulder in the grade shader. 0.90 -> 0.93: the knee
  // exists to stop per-channel CLIPPING, and the new path-to-white below it now handles
  // the hue side of a blown highlight, so the knee can sit higher and give the fixtures
  // and the lit worktops back the top 3% of the range they were being compressed out of.
  //
  // r8: 0.93 -> 0.985. The shoulder is asymptotic — `k + (1-k) * over/(over + (1-k))`
  // approaches 1.0 but never arrives, so the knee position IS the frame's practical
  // ceiling. At 0.93 a texel would need to arrive at 6.5 to reach 250/255 and at 60 to
  // reach 254; after the vignette and the grain nothing in the room got there, which is
  // precisely why the capture measured a peak of R250/G249/B246 in a room full of
  // fluorescents while the reference art hits 254.9. There is a real difference between
  // "no channel clips" and "no light source in the scene is allowed to be a light":
  // a fixture core SHOULD clip flat, that is what a fixture looks like. Pushing the knee
  // to 0.985 keeps the soft roll (the compression band is now 0.985-1.0, ~4/255 wide, so
  // hue still holds through it and there is still no hard per-channel corner) while
  // letting a genuine emitter land on white. Everything below 251/255 is untouched.
  shoulder: 0.985,
};

import * as THREE from 'three';
import { noiseTexture } from '../materials/MaterialPatch';

/**
 * HDR SKY — one procedural sky, in linear light with a real range (a sun disc of 60 against a zenith
 * of 0.4), used as the dome outdoors and as the view through the office windows. It is written as a
 * function of direction, so it is as sharp as the screen at any size and there is no image to download.
 * (What surfaces REFLECT is Environment.createEnvEquirect, which paints the same windows into the room.)
 */
export interface SkyPalette {
  zenith: number; mid: number; horizon: number; ground: number; sun: number;
  /** Brightness of the sky, and of the sun disc on top of it. */
  energy: number; disc: number;
  /** 0 = clear, 1 = overcast. */
  cloud: number;
  /** City blocks along the horizon, seen from this many metres up; 0 = none. */
  city: number;
}

export const GOLDEN_HOUR: SkyPalette = {
  zenith: 0x1f57b8, mid: 0x5f9fe6, horizon: 0xf2c48e, ground: 0x6f7788, sun: 0xffd9a0, energy: 0.46, disc: 60, cloud: 0.42, city: 1,
};

const SKY_GLSL = /* glsl */ `
uniform vec3 uZenith, uMid, uHorizon, uGroundCol, uSunCol, uToSun;
uniform float uEnergy, uDisc, uCloud, uCity, uSkyTime;
uniform sampler2D tSkyNoise;
float skyHash( vec2 p ) { p = fract( p * vec2( 123.34, 456.21 ) ); p += dot( p, p + 45.32 ); return fract( p.x * p.y ); }

/** One rank of tower blocks. Returns colour in rgb, coverage in a. */
vec4 towers( vec3 d, float count, float lo, float hi, float seed, vec3 body, float glow ) {
  float a = atan( d.z, d.x ) / 6.2831853 + 0.5, x = a * count, id = floor( x ), f = fract( x );
  float r = skyHash( vec2( id, seed ) ), gap = 0.04 + 0.16 * skyHash( vec2( id, seed + 3.0 ) );
  float top = lo + ( hi - lo ) * r * r;
  // A narrower crown on some of them, so the line of roofs is not a bar chart.
  float crown = step( 0.55, skyHash( vec2( id, seed + 7.0 ) ) ) * step( abs( f - 0.5 ), 0.2 ) * 0.16 * ( top - lo );
  float el = d.y / max( length( d.xz ), 1e-3 ), px = fwidth( el ) + 1e-5, pa = fwidth( f );
  if ( pa > 0.5 ) pa = 0.02;
  float in_ = smoothstep( gap - pa, gap + pa, f ) * ( 1.0 - smoothstep( 1.0 - gap - pa, 1.0 - gap + pa, f ) ) * ( 1.0 - smoothstep( top + crown - px, top + crown + px, el ) );
  // No two alike: its own number of bays, its own storey height, and one of four kinds of front.
  float k1 = skyHash( vec2( id, seed + 17.0 ) ), k2 = skyHash( vec2( id, seed + 23.0 ) ), kind = floor( skyHash( vec2( id, seed + 29.0 ) ) * 4.0 );
  vec2 g = vec2( ( f - gap ) / ( 1.0 - 2.0 * gap ) * floor( 4.0 + 7.0 * k1 ), el * mix( 120.0, 235.0, k2 ) );
  vec2 c = fract( g ), w = fwidth( g );
  float px0 = smoothstep( 0.18, 0.3, c.x ) * smoothstep( 0.82, 0.7, c.x ), py0 = smoothstep( 0.22, 0.36, c.y ) * smoothstep( 0.86, 0.72, c.y );
  // Punched windows; ribbon glazing; piers with glass between; curtain wall with thin lines.
  float pane = kind < 1.0 ? px0 * py0 : kind < 2.0 ? py0 : kind < 3.0 ? px0 * 0.8 : smoothstep( 0.04, 0.1, c.x ) * smoothstep( 0.96, 0.9, c.x ) * smoothstep( 0.05, 0.12, c.y ) * 0.75;
  pane *= 1.0 - smoothstep( 0.35, 0.9, max( w.x, w.y ) );
  float on = step( 0.62 + 0.25 * k2, skyHash( floor( g ) + id * 13.0 + seed ) );
  // Brick, stone, or glass.
  body *= mix( vec3( 1.0 ), k1 < 0.33 ? vec3( 1.55, 1.05, 0.80 ) : k1 < 0.66 ? vec3( 1.35, 1.30, 1.20 ) : vec3( 0.80, 0.98, 1.18 ), 0.75 );
  // The face toward the sun is warm, the rest takes the sky.
  float face = 0.5 + 0.5 * dot( normalize( vec3( d.x, 0.0, d.z ) ), -normalize( vec3( uToSun.x, 0.0, uToSun.z ) ) );
  // A building is as bright as the sky it stands under, and takes its colour: black against the night,
  // red-brown at sunset. What does not dim is the light in its windows.
  float day = clamp( dot( uHorizon, vec3( 0.2126, 0.7152, 0.0722 ) ) * 1.6, 0.012, 1.0 );
  vec3 air = mix( vec3( 1.0 ), uHorizon / max( max( uHorizon.r, max( uHorizon.g, uHorizon.b ) ), 1e-3 ), 0.55 );
  vec3 col = body * day * air * mix( vec3( 0.75, 0.85, 1.05 ), vec3( 1.35, 1.1, 0.85 ), face * ( 0.5 + 0.5 * r ) );
  col = mix( col, mix( col * 0.62, vec3( 1.5, 1.05, 0.6 ) * mix( 0.45, 1.0, day ), on * glow * mix( 0.8, 1.0, day ) ), pane );
  return vec4( col, in_ );
}

vec3 hdrSky( vec3 d ) {
  float mu = max( dot( d, uToSun ), 0.0 ), y = d.y;
  vec3 hz = mix( uHorizon * vec3( 0.80, 0.92, 1.12 ), uHorizon, 0.35 + 0.65 * pow( mu * 0.5 + 0.5, 3.0 ) );
  vec3 c = mix( hz, mix( uMid, uZenith, smoothstep( 0.18, 0.95, y ) ), smoothstep( 0.0, 0.34, y ) );
  c = mix( c, uGroundCol, smoothstep( 0.0, -0.25, y ) );
  // Two decks of cloud on a flat ceiling, lit from the sun's side: the second sample is a step
  // toward the sun, and where that is thinner the near edge catches the light.
  if ( y > 0.0 && uCloud > 0.0 ) {
    vec2 p = d.xz / ( y + 0.16 ) * 0.11 + uSkyTime * vec2( 0.0009, 0.0004 );
    vec2 s = normalize( uToSun.xz + 1e-4 ) * 0.022;
    float n = texture2D( tSkyNoise, p ).r * 0.68 + texture2D( tSkyNoise, p * 3.7 + 0.3 ).g * 0.32;
    float m = texture2D( tSkyNoise, p + s ).r * 0.68 + texture2D( tSkyNoise, ( p + s ) * 3.7 + 0.3 ).g * 0.32;
    float cover = smoothstep( 1.0 - uCloud, 1.0 - uCloud + 0.34, n ) * smoothstep( 0.0, 0.10, y );
    vec3 lit = mix( vec3( 0.66, 0.72, 0.84 ), uSunCol * 1.55, clamp( 0.55 + ( n - m ) * 4.0 + 0.4 * pow( mu, 4.0 ), 0.0, 1.0 ) );
    c = mix( c, lit, cover * 0.88 );
  }
  c += uSunCol * ( pow( mu, 220.0 ) * 0.9 + pow( mu, 9.0 ) * 0.16 );
  c += uSunCol * uDisc * smoothstep( 0.99965, 0.99985, mu );
  if ( uCity > 0.0 ) {
    // Distance is haze: each rank nearer is darker and more its own colour.
    vec4 t = towers( d, 150.0, 0.015, 0.085, 1.0, mix( hz, vec3( 0.42, 0.50, 0.64 ), 0.55 ), 0.25 ); c = mix( c, t.rgb, t.a );
    t = towers( d, 84.0, 0.02, 0.20, 5.0, mix( hz, vec3( 0.27, 0.34, 0.48 ), 0.78 ), 0.5 ); c = mix( c, t.rgb, t.a );
    t = towers( d, 40.0, -0.02, 0.38, 9.0, vec3( 0.16, 0.21, 0.32 ), 0.8 ); c = mix( c, t.rgb, t.a );
  }
  return c * uEnergy;
}
`;

function uniforms(p: SkyPalette, toSun: THREE.Vector3): Record<string, THREE.IUniform> {
  const c = (h: number) => ({ value: new THREE.Color().setHex(h, THREE.SRGBColorSpace) });
  return {
    uZenith: c(p.zenith), uMid: c(p.mid), uHorizon: c(p.horizon), uGroundCol: c(p.ground), uSunCol: c(p.sun),
    uToSun: { value: toSun.clone().normalize() }, uEnergy: { value: p.energy }, uDisc: { value: p.disc }, uCloud: { value: p.cloud },
    uCity: { value: p.city }, uSkyTime: SKY_TIME, tSkyNoise: { value: noiseTexture() },
  };
}

/** Shared clock, so clouds drift everywhere at once. Seconds. */
export const SKY_TIME = { value: 0 };

const DIR_VERT = /* glsl */ `
varying vec3 vDir;
void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }
`;

/** The dome: draw on the inside of a sphere centred on the camera. */
export function skyDomeMaterial(p: SkyPalette, toSun: THREE.Vector3): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'hdrSkyDome', uniforms: uniforms(p, toSun), vertexShader: DIR_VERT,
    fragmentShader: /* glsl */ `${SKY_GLSL}
varying vec3 vDir;
void main() {
  gl_FragColor = vec4( hdrSky( normalize( vDir ) ), 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
    side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false,
  });
}

/**
 * Window glass: the sky seen THROUGH it (at infinity, so it slides past the frames as you skate) and
 * a sheen of the room on top at a glancing angle. The wall behind the pane stays a wall.
 */
export function windowMaterial(p: SkyPalette, toSun: THREE.Vector3): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'windowGlass', uniforms: { ...uniforms(p, toSun), uTint: { value: new THREE.Color(0.90, 0.97, 1.0) } },
    vertexShader: /* glsl */ `
varying vec3 vW; varying vec3 vN;
void main() { vec4 w = modelMatrix * vec4( position, 1.0 ); vW = w.xyz; vN = normalize( mat3( modelMatrix ) * normal ); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `${SKY_GLSL}
uniform vec3 uTint;
varying vec3 vW; varying vec3 vN;
void main() {
  vec3 d = normalize( vW - cameraPosition );
  // Every pane sits a hair off true: the view breaks slightly from one to the next, as real glazing does.
  vec2 pane = floor( vec2( vW.x + vW.z, vW.y ) * 0.5 );
  d = normalize( d + ( vec3( skyHash( pane ), skyHash( pane + 7.0 ), skyHash( pane + 13.0 ) ) - 0.5 ) * 0.012 );
  float fres = pow( 1.0 - abs( dot( d, vN ) ), 4.0 );
  vec3 c = min( hdrSky( d ), vec3( 6.0 ) ) * uTint;
  gl_FragColor = vec4( mix( c, vec3( 0.16, 0.18, 0.22 ), fres * 0.55 ), 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`,
  });
}

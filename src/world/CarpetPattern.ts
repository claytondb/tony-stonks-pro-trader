import * as THREE from 'three';
import { averageReflectance } from '../materials/MaterialLibrary';
import { needWorld, patchMaterial } from '../materials/MaterialPatch';

/**
 * THE CHART ON THE FLOOR. Office carpet comes in one-metre squares of any colour, so somebody at Stonks Capital had the
 * north floor laid as a share price: slate ground, green and red candles, a gold line going the only way it may. It gives
 * the ramp side of the hall a colour of its own (half of every picture used to be the same brown) and, since the squares
 * are a metre, a ruler for speed.
 */
const N = 46, HALF = N / 2;
const SLATE = 0x5a6e86, SLATE_2 = 0x4f6279, SLATE_3 = 0x687c93, GREEN = 0x3c9073, RED = 0xa95c4a, GOLD = 0xd0a03c;

function cells(): Uint8Array<ArrayBuffer> {
  const px = new Uint8Array(N * N * 4), c = new THREE.Color();
  const put = (x: number, z: number, hex: number) => { if (x < -HALF || x >= HALF || z < -HALF || z >= HALF) return; const i = ((z + HALF) * N + x + HALF) * 4; c.setHex(hex, THREE.SRGBColorSpace).convertLinearToSRGB(); px[i] = c.r * 255; px[i + 1] = c.g * 255; px[i + 2] = c.b * 255; px[i + 3] = 255; };
  const hash = (a: number, b: number) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
  for (let x = -HALF; x < HALF; x++) for (let z = -HALF; z < -7; z++) { const h = hash(x, z); put(x, z, h < 0.16 ? SLATE_2 : h > 0.88 ? SLATE_3 : SLATE); }
  // A candle every other square. `at` is its foot, south (nearest the viewer who comes in from the hall); it climbs to the north.
  let level = 0; const steps = [0, 1, 1, 0, 2, 1, 0, 2, 3, 2, 3, 5, 4, 5, 4, 6, 7, 6, 8, 9], tall = [2, 3, 2, 2, 3, 2, 3, 2, 3, 2, 3, 2, 3, 2, 3, 3, 2, 3, 3, 3];
  steps.forEach((s, i) => { const x = -20 + i * 2, up = s >= level; level = s; for (let k = 0; k < tall[i]; k++) put(x, -9 - s - k, up ? GREEN : RED); });
  // The line, a square above the candles, joined corner to corner.
  let z = -13; for (let x = -21; x < 21; x++) { const i = Math.max(0, Math.min(19, Math.round((x + 20) / 2))), want = -9 - steps[i] - tall[i] - 1; if (z > want) z--; else if (z < want) z++; if (z > -20) put(x, z, GOLD); }
  return px;
}

export function addCarpetPattern(mat: THREE.MeshStandardMaterial): void {
  const t = new THREE.DataTexture(cells(), N, N, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = t.minFilter = THREE.NearestFilter; t.name = 'carpetPattern'; t.needsUpdate = true;
  // The pile keeps its texture; only the dye changes.
  const c = mat.color, ref = Math.max(0.02, (c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722) * averageReflectance(mat.map));
  patchMaterial(mat, 'chart', (shader) => {
    needWorld(shader); shader.uniforms.uChart = { value: t };
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uChart;').replace('#include <color_fragment>', /* glsl */ `#include <color_fragment>
	{
		vec4 dye = texture2D( uChart, ( floor( vPatchWorld.xz ) + ${(HALF + 0.5).toFixed(1)} ) / ${N.toFixed(1)} );
		diffuseColor.rgb = mix( diffuseColor.rgb, dye.rgb * dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) / ${ref.toFixed(4)}, dye.a );
	}`);
  });
}

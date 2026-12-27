/**
 * Pickups — the things a run collects, as things.
 *
 * Every pickup used to be the same glowing ring. Head-on it was a hoop, edge-on it bloomed into a
 * bright sausage, and nothing about a green one said it was the S you still needed. The letters are
 * now letters, extruded and chamfered in the game's low-poly language; the documents are case files;
 * the secret one is the red file.
 *
 * One mesh and one draw per pickup. Emissive stays below the bloom threshold on purpose: the SHAPE
 * has to read at twenty metres, and a halo is what was hiding it.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const W = 0.74, S = 0.24;      // glyph width and stroke, for a 1 m tall letter

/** Outlines on a W x 1 box, counter-clockwise or not: ExtrudeGeometry sorts the winding out. */
const GLYPHS: Record<string, { outline: [number, number][]; hole?: [number, number][] }> = {
  S: { outline: [[0.08, 0], [0, 0.08], [0, S], [W - S, S], [W - S, 0.38], [0.08, 0.38], [0, 0.46], [0, 0.92], [0.08, 1], [W - 0.08, 1], [W, 0.92], [W, 1 - S], [S, 1 - S], [S, 0.62], [W - 0.08, 0.62], [W, 0.54], [W, 0.08], [W - 0.08, 0]] },
  T: { outline: [[(W - S) / 2, 0], [(W - S) / 2, 1 - S], [0, 1 - S], [0, 1], [W, 1], [W, 1 - S], [(W + S) / 2, 1 - S], [(W + S) / 2, 0]] },
  O: { outline: [[0.14, 0], [0, 0.14], [0, 0.86], [0.14, 1], [W - 0.14, 1], [W, 0.86], [W, 0.14], [W - 0.14, 0]], hole: [[S, S + 0.04], [S, 1 - S - 0.04], [W - S, 1 - S - 0.04], [W - S, S + 0.04]] },
  N: { outline: [[0, 0], [0, 1], [S, 1], [W - S, 0.44], [W - S, 1], [W, 1], [W, 0], [W - S, 0], [S, 0.56], [S, 0]] },
  K: { outline: [[0, 0], [0, 1], [S, 1], [S, 0.62], [W - 0.28, 1], [W + 0.03, 1], [0.42, 0.52], [W + 0.03, 0], [W - 0.28, 0], [S, 0.4], [S, 0]] },
};

function glyphGeometry(ch: string): THREE.BufferGeometry {
  const g = GLYPHS[ch] ?? GLYPHS.O;
  const shape = new THREE.Shape(g.outline.map(([x, y]) => new THREE.Vector2(x, y)));
  if (g.hole) shape.holes.push(new THREE.Path(g.hole.map(([x, y]) => new THREE.Vector2(x, y))));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.045, bevelSegments: 1, steps: 1 });
  geo.translate(-W / 2, -0.5, -0.1);
  return geo;
}

function tinted(geo: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const flat = geo.index ? geo.toNonIndexed() : geo;
  const c = new THREE.Color(color), n = flat.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  flat.setAttribute('color', new THREE.BufferAttribute(a, 3));
  flat.deleteAttribute('uv');
  return flat;
}

/** A case file: folder, a wad of paper standing proud of it, a tab and a stamp bar. */
function fileGeometry(folder: number, stamp: number): THREE.BufferGeometry {
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: number) =>
    tinted(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c);
  return mergeGeometries([
    box(0.62, 0.8, 0.035, 0, 0, -0.045, folder), box(0.62, 0.72, 0.035, 0, -0.04, 0.045, folder),
    box(0.55, 0.78, 0.055, 0.0, 0.035, 0, 0xf4f1e6), box(0.2, 0.07, 0.035, -0.18, 0.43, -0.045, folder),
    box(0.4, 0.07, 0.01, 0, 0.12, 0.066, stamp), box(0.28, 0.045, 0.01, -0.06, 0.0, 0.066, 0x3a3f4a), box(0.28, 0.045, 0.01, -0.06, -0.1, 0.066, 0x3a3f4a),
  ])!;
}

export class PickupKit {
  private letterMat = new THREE.MeshStandardMaterial({ color: 0x089a4c, emissive: 0x00c25c, emissiveIntensity: 0.42, roughness: 0.38, flatShading: true });
  private paperMat = new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0xffe2a8, emissiveIntensity: 0.16, roughness: 0.7, flatShading: true });

  letter(ch: string): THREE.Mesh {
    const m = new THREE.Mesh(glyphGeometry(ch), this.letterMat);
    m.castShadow = true;
    return m;
  }

  document(secret = false): THREE.Mesh {
    return new THREE.Mesh(secret ? fileGeometry(0xb3261e, 0xffffff) : fileGeometry(0xd9a441, 0xb3261e), this.paperMat);
  }
}

/**
 * The files `tools/sculpt/*.py` write: figures sculpted as distance fields, thinned out, and shaded where they are shut in.
 * A line of JSON says what is where; then points, normals, paint (two colours, a mix, how open to the light), joints and weights.
 */
import * as THREE from 'three';

export interface SculptureGroup { surf: string; joint: string | null; v: number; nv: number; i: number; ni: number }
interface Header { scale: number; nv: number; ni: number; paint: string[]; groups: SculptureGroup[]; bones: [string, number[]][]; sizes: number[] }
export interface Sculpture { head: Header; pos: Int16Array; nor: Int8Array; paint: Uint8Array; bone: Uint8Array; weight: Uint8Array; index: Uint16Array | Uint32Array }

const files = new Map<string, Promise<Sculpture | null>>();
/** Fetched once. Null if it is not there: whoever asked draws the plain version instead. */
export function loadSculpture(name: string): Promise<Sculpture | null> {
  let f = files.get(name);
  if (!f) files.set(name, (f = fetch(`./rig/${name}.bin`).then((r) => (r.ok && !/html/.test(r.headers.get('content-type') ?? '') ? r.arrayBuffer() : null)).then((b) => (b ? read(b) : null)).catch(() => null)));
  return f;
}
function read(b: ArrayBuffer): Sculpture {
  const n = new DataView(b).getUint32(4, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 8, n))) as Header; let at = 8 + n;
  const [p, m, c, i, w, t] = head.sizes.map((s) => { const o = at; at += s; return o; }), wide = Math.max(...head.groups.map((g) => g.nv)) > 65535;
  return { head, pos: new Int16Array(b, p, head.nv * 3), nor: new Int8Array(b, m, head.nv * 3), paint: new Uint8Array(b, c, head.nv * 4), bone: new Uint8Array(b, i, head.nv * 4), weight: new Uint8Array(b, w, head.nv * 4), index: wide ? new Uint32Array(b, t, head.ni) : new Uint16Array(b, t, head.ni) };
}

/** One group as a mesh's geometry, painted. `dark` is how much light is left in the deepest crease. */
export function sculptureGeometry(d: Sculpture, g: SculptureGroup, palette: Record<string, number>, dark: number, skinned: boolean): THREE.BufferGeometry {
  const lin = d.head.paint.map((n) => new THREE.Color().setHex(palette[n] ?? 0xff00ff, THREE.SRGBColorSpace)), geo = new THREE.BufferGeometry(), pos = new Float32Array(g.nv * 3), nor = new Float32Array(g.nv * 3), col = new Float32Array(g.nv * 3);
  for (let i = 0; i < g.nv; i++) {
    const s = (g.v + i) * 3, t = (g.v + i) * 4, a = lin[d.paint[t]], b = lin[d.paint[t + 1]], mix = d.paint[t + 2] / 255, shade = dark + (1 - dark) * d.paint[t + 3] / 255;
    for (let k = 0; k < 3; k++) { pos[i * 3 + k] = d.pos[s + k] / 32767 * d.head.scale; nor[i * 3 + k] = d.nor[s + k] / 127; }
    col[i * 3] = (a.r + (b.r - a.r) * mix) * shade; col[i * 3 + 1] = (a.g + (b.g - a.g) * mix) * shade; col[i * 3 + 2] = (a.b + (b.b - a.b) * mix) * shade;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.nv * 2), 2));      // nothing on it, but the shadow shader everyone shares expects one
  if (skinned) {
    const idx = new Uint16Array(g.nv * 4), w = new Float32Array(g.nv * 4); for (let i = 0; i < g.nv * 4; i++) { idx[i] = d.bone[g.v * 4 + i]; w[i] = d.weight[g.v * 4 + i] / 255; }
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(idx, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4));
  }
  geo.setIndex(new THREE.BufferAttribute(d.index.slice(g.i, g.i + g.ni), 1)); return geo;
}

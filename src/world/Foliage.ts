/**
 * TREES, HEDGES AND GRASS. Leaves are sprays painted once each and hung on a real trunk and branches; their normals point out
 * from the crown and not from the card, so a tree is shaded as one soft mass. All the leaves of a level are one mesh a spray.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { bark } from '../materials/GroundSurfaces';
import { mulberry32 } from './LevelKit';

type Spray = 'broad' | 'fir' | 'grass' | 'fern' | 'hedge';
const mats = new Map<string, THREE.MeshStandardMaterial>();
function paintSpray(kind: Spray): THREE.CanvasTexture {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d')!, r = mulberry32({ broad: 5, fir: 6, grass: 7, fern: 8, hedge: 9 }[kind]); g.lineCap = 'round';
  const tone = (l: number, h = 92, s = 38) => `hsl(${h + (r() - 0.5) * 16} ${s + (r() - 0.5) * 12}% ${l + (r() - 0.5) * 10}%)`;
  const leaf = (x: number, y: number, a: number, l: number, w: number, col: string) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = col; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.45, -w, l, 0); g.quadraticCurveTo(l * 0.45, w, 0, 0); g.fill(); g.strokeStyle = 'rgba(255,255,220,.16)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(0, 0); g.lineTo(l * 0.9, 0); g.stroke(); g.restore(); };
  if (kind === 'broad' || kind === 'hedge') {
    const n = kind === 'hedge' ? 190 : 120, R = kind === 'hedge' ? 124 : 112; g.strokeStyle = '#4b3b28'; g.lineWidth = 3; for (let i = 0; i < 6; i++) { const a = r() * 6.3; g.beginPath(); g.moveTo(S / 2, S / 2); g.lineTo(S / 2 + Math.cos(a) * 80, S / 2 + Math.sin(a) * 80); g.stroke(); }
    for (let i = 0; i < n; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * R * 0.82, t = i / n; leaf(S / 2 + Math.cos(a) * d, S / 2 + Math.sin(a) * d, a + (r() - 0.5) * 2.4, kind === 'hedge' ? 18 + r() * 10 : 24 + r() * 16, kind === 'hedge' ? 7 : 9 + r() * 4, tone(20 + t * 26)); }
  } else if (kind === 'fir') {      // a flat bough, stem at the left, tip at the right
    g.strokeStyle = '#4a3826'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, S / 2); g.lineTo(S * 0.92, S / 2); g.stroke();
    for (let i = 0; i < 26; i++) { const x = 8 + i * 9, len = (1 - i / 30) * 92 + 14; for (const s of [-1, 1]) { const ex = x + len * 0.62, ey = S / 2 + s * len * 0.9; g.strokeStyle = '#4e4028'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, S / 2); g.lineTo(ex, ey); g.stroke(); const m = Math.max(4, Math.floor(len / 4.2)); for (let k = 0; k < m; k++) { const t = (k + 0.5) / m, px = lerp(x, ex, t), py = lerp(S / 2, ey, t); for (const q of [-1, 1]) { const a = Math.atan2(ey - S / 2, ex - x) + q * 0.85; g.strokeStyle = tone(18 + t * 20, 128, 30); g.lineWidth = 3.1; g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a) * 14, py + Math.sin(a) * 14); g.stroke(); } } } }
  } else if (kind === 'grass') { for (let i = 0; i < 74; i++) { const x = 14 + r() * (S - 28), h = 90 + r() * 150, b = (r() - 0.5) * 90; g.strokeStyle = tone(26 + r() * 20, 80, 40); g.lineWidth = 3 + r() * 3; g.beginPath(); g.moveTo(x, S); g.quadraticCurveTo(x + b * 0.2, S - h * 0.6, x + b, S - h); g.stroke(); } }
  else { g.strokeStyle = '#5c5a2c'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, S / 2); g.lineTo(S * 0.95, S / 2); g.stroke(); for (let i = 0; i < 24; i++) { const x = 10 + i * 9.6, l = Math.sin(Math.min(1, (i + 3) / 14) * 1.57) * (1 - i / 27) * 118 + 8; for (const s of [-1, 1]) leaf(x, S / 2, s * 1.2, l, 6, tone(26 + i * 0.6, 96, 42)); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  // Colour under the clear parts, so the edges of a leaf do not go dark as it shrinks.
  const d = g.getImageData(0, 0, S, S), p = d.data; let R = 0, G = 0, B = 0, n = 0; for (let i = 0; i < p.length; i += 4) if (p[i + 3] > 200) { R += p[i]; G += p[i + 1]; B += p[i + 2]; n++; } for (let i = 0; i < p.length; i += 4) if (p[i + 3] < 8) { p[i] = R / n; p[i + 1] = G / n; p[i + 2] = B / n; p[i + 3] = 1; } g.putImageData(d, 0, 0); t.needsUpdate = true; return t;
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
function leafMat(kind: Spray): THREE.MeshStandardMaterial {
  let m = mats.get(kind); if (m) return m;
  m = new THREE.MeshStandardMaterial({ name: `leaves:${kind}`, map: paintSpray(kind), alphaTest: 0.36, side: THREE.DoubleSide, roughness: 0.86, vertexColors: true, envMapIntensity: 0.5 }); m.alphaToCoverage = true;
  // The normal is the crown's, whichever side of the card is looked at.
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0')); }; m.customProgramCacheKey = () => 'leaves';
  mats.set(kind, m); return m;
}

export class Greenery {
  readonly r: () => number;
  private cards = new Map<Spray, { p: number[]; n: number[]; u: number[]; c: number[] }>();
  private wood: { g: THREE.BufferGeometry; m: THREE.Material }[] = [];
  constructor(seed = 1) { this.r = mulberry32(seed); }
  /** One spray: centre, the two half axes across and along it, its normal, how light it is. */
  private card(k: Spray, o: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, n: [THREE.Vector3, THREE.Vector3] | THREE.Vector3, tint: [number, number, number]): void {
    let s = this.cards.get(k); if (!s) this.cards.set(k, (s = { p: [], n: [], u: [], c: [] }));
    const n0 = Array.isArray(n) ? n[0] : n, n1 = Array.isArray(n) ? n[1] : n;
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { s.p.push(o.x + a.x * i + b.x * j, o.y + a.y * i + b.y * j, o.z + a.z * i + b.z * j); const q = i < 0 ? n0 : n1; s.n.push(q.x, q.y, q.z); s.u.push((i + 1) / 2, (j + 1) / 2); s.c.push(...tint); }
  }
  private limb(pts: THREE.Vector3[], r0: number, r1: number, m: THREE.Material, seg = 7): void {
    const n = Math.max(3, pts.length * 2), c = new THREE.CatmullRomCurve3(pts), g = new THREE.TubeGeometry(c, n, 1, seg, false), P = g.getAttribute('position') as THREE.BufferAttribute, U = g.getAttribute('uv') as THREE.BufferAttribute, q = new THREE.Vector3(), l = c.getLength();
    for (let i = 0; i <= n; i++) { c.getPointAt(i / n, q); const t = i / n, R = lerp(r0, r1, t) * (1 + 0.5 * Math.pow(1 - Math.min(1, t * 7), 2) * (r0 > 0.12 ? 1 : 0)); for (let j = 0; j <= seg; j++) { const k = i * (seg + 1) + j; P.setXYZ(k, q.x + (P.getX(k) - q.x) * R, q.y + (P.getY(k) - q.y) * R, q.z + (P.getZ(k) - q.z) * R); U.setXY(k, (j / seg) * Math.max(1, Math.round(r0 * 3)), (t * l) / 2); } }
    g.setAttribute('uv1', U); this.wood.push({ g, m });
  }
  /** A street or park tree: `h` metres tall, clear trunk to about a third. Returns nothing; collide it yourself if it can be hit. */
  tree(x: number, z: number, h = 7, o: { y?: number; spread?: number; tint?: number; clear?: number } = {}): void {
    const { r } = this, V = THREE.Vector3, y = o.y ?? 0, sp = o.spread ?? h * 0.34, m = bark(), top = new V(x + (r() - 0.5) * 0.4, y + h * 0.62, z + (r() - 0.5) * 0.4), cy = y + h * 0.68, clear = o.clear ?? 0.34, base = new THREE.Color().setHex(o.tint ?? 0xffffff);
    this.limb([new V(x, y - 0.1, z), new V(x + (r() - 0.5) * 0.25, y + h * 0.2, z + (r() - 0.5) * 0.25), new V(x + (r() - 0.5) * 0.4, y + h * 0.42, z + (r() - 0.5) * 0.4), top], h * 0.026, h * 0.011, m, 9);
    const blobs: [THREE.Vector3, number][] = [[new V(top.x, y + h * 0.86, top.z), sp * 0.56]]; const n = 6 + Math.floor(r() * 3);
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + r() * 0.6, d = sp * (0.5 + 0.2 * r()), b = new V(x + Math.cos(a) * d, y + h * (clear + 0.2 + 0.26 * r()), z + Math.sin(a) * d), s = new V(x, y + h * (clear + 0.04 + r() * 0.16), z); this.limb([s, s.clone().lerp(b, 0.5).add(new V(0, -h * 0.02, 0)), b], h * 0.011, h * 0.004, m, 5); blobs.push([b, sp * (0.44 + 0.16 * r())]); }
    const mid = new V(x, cy - h * 0.12, z);
    for (const [c, R] of blobs) { const k = Math.round(22 + R * 12); for (let i = 0; i < k; i++) { const u = r() * 2 - 1, a = r() * 6.283, q = Math.sqrt(1 - u * u), d = new V(q * Math.cos(a), u, q * Math.sin(a)), p = c.clone().addScaledVector(d, R * (0.62 + 0.42 * r())), nn = p.clone().sub(mid).normalize().multiplyScalar(0.72).add(d.clone().multiplyScalar(0.38)).normalize(); const t = new V(r() - 0.5, r() - 0.5, r() - 0.5).cross(d).normalize(), w = t.clone().cross(d.clone().add(new V((r() - 0.5) * 0.9, (r() - 0.5) * 0.9, (r() - 0.5) * 0.9)).normalize()).normalize(), s = 0.42 + 0.28 * r() + h * 0.012, l = (0.62 + 0.38 * Math.max(0, nn.y * 0.6 + 0.4)) * (0.86 + 0.28 * r()); this.card('broad', p, t.multiplyScalar(s), w.multiplyScalar(s), nn, [l * base.r, l * base.g, l * base.b * 0.92]); } }
  }
  /** A fir: whorls of boughs, longest at the bottom, drooping. */
  fir(x: number, z: number, h = 11, o: { y?: number; bare?: number; tint?: number } = {}): void {
    const { r } = this, V = THREE.Vector3, y = o.y ?? 0, lean = new V((r() - 0.5) * 0.04, 1, (r() - 0.5) * 0.04), at = (t: number) => new V(x + lean.x * h * t, y + h * t, z + lean.z * h * t), bare = o.bare ?? 0.14; this.limb([at(-0.01), at(0.3), at(0.65), at(0.99)], h * 0.021, 0.02, bark(0x574536, 0x86705a), 8);
    const n = Math.round(h * 1.5) + 4, base = new THREE.Color().setHex(o.tint ?? 0xffffff);
    for (let i = 0; i < n; i++) { const t = bare + (1 - bare) * Math.pow(i / n, 0.92), c = at(t), L = h * 0.235 * Math.pow(1 - t, 0.78) + 0.28, k = Math.max(4, Math.round(4 + L * 1.6)), a0 = r() * 6.283; for (let j = 0; j < k; j++) { const a = a0 + (j / k) * 6.283 + (r() - 0.5) * 0.35, l = L * (0.8 + 0.35 * r()), dr = -0.24 - 0.22 * (1 - t) + r() * 0.12, d = new V(Math.cos(a), dr, Math.sin(a)).normalize(), side = new V(-Math.sin(a), (r() - 0.5) * 0.45, Math.cos(a)).normalize(), p = c.clone().addScaledVector(d, l * 0.5), out = new V(Math.cos(a) * 0.8, 0.72, Math.sin(a) * 0.8).normalize(), s = (0.5 + 0.5 * t) * (0.82 + 0.3 * r()); const inn = [s * 0.42 * base.r, s * 0.44 * base.g, s * 0.42 * base.b] as [number, number, number], tip = [s * 1.12 * base.r, s * 1.14 * base.g, s * 1.04 * base.b] as [number, number, number]; this.bough(p, d.multiplyScalar(l * 0.5), side.multiplyScalar(l * 0.36), out, inn, tip); } }
    this.card('fir', at(1.0), new V(0, 0.5, 0), new V(0.2, 0, 0), new V(0, 1, 0), [base.r, base.g, base.b]); this.card('fir', at(1.0), new V(0, 0.5, 0), new V(0, 0, 0.2), new V(0, 1, 0), [base.r, base.g, base.b]);
  }
  private bough(o: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, n: THREE.Vector3, inn: [number, number, number], tip: [number, number, number]): void { this.card('fir', o, a, b, n, inn); const c = this.cards.get('fir')!.c; const s = c.length - 18; for (const i of [1, 2, 4]) { c[s + i * 3] = tip[0]; c[s + i * 3 + 1] = tip[1]; c[s + i * 3 + 2] = tip[2]; } }
  /** A tuft: two crossed cards. */
  tuft(x: number, z: number, h = 0.35, o: { y?: number; tint?: number; kind?: 'grass' | 'fern' } = {}): void {
    const { r } = this, V = THREE.Vector3, y = o.y ?? 0, c = new THREE.Color().setHex(o.tint ?? 0xffffff), a = r() * 3.14;
    if (o.kind === 'fern') { const n = 6 + Math.floor(r() * 3); for (let i = 0; i < n; i++) { const b = a + (i / n) * 6.283, d = new V(Math.cos(b), 0.62 + r() * 0.3, Math.sin(b)).normalize(), l = h * (0.9 + r() * 0.5), s = new V(-Math.sin(b), 0, Math.cos(b)), k = 0.7 + r() * 0.4; this.card('fern', new V(x, y, z).addScaledVector(d, l * 0.5), d.clone().multiplyScalar(l * 0.5), s.multiplyScalar(l * 0.24), new V(Math.cos(b) * 0.4, 0.9, Math.sin(b) * 0.4).normalize(), [k * c.r, k * c.g, k * c.b]); } return; }
    for (const q of [0, 1.57]) { const k = 0.8 + r() * 0.35; this.card('grass', new V(x, y + h / 2, z), new V(Math.cos(a + q) * h * 0.55, 0, Math.sin(a + q) * h * 0.55), new V(0, h / 2, 0), new V(0, 1, 0), [k * c.r, k * c.g, k * c.b]); }
  }
  /** A clipped hedge (or, small and round, a shrub): leaves all over a dark core. */
  hedge(x: number, z: number, w: number, h: number, d: number, o: { y?: number; yaw?: number; round?: number; tint?: number } = {}): void {
    const { r } = this, V = THREE.Vector3, y = o.y ?? 0, yaw = o.yaw ?? 0, cs = Math.cos(yaw), sn = Math.sin(yaw), T = (p: THREE.Vector3) => new V(x + p.x * cs + p.z * sn, y + p.y, z - p.x * sn + p.z * cs), R = (p: THREE.Vector3) => new V(p.x * cs + p.z * sn, p.y, -p.x * sn + p.z * cs), c = new THREE.Color().setHex(o.tint ?? 0xffffff), rd = o.round ?? 0;
    const core = rd ? new THREE.SphereGeometry(1, 9, 7).scale(w * 0.43, h * 0.46, d * 0.43).toNonIndexed() : new THREE.BoxGeometry(w - 0.14, h - 0.1, d - 0.14).toNonIndexed(); core.translate(0, h * 0.48, 0).rotateY(yaw).translate(x, y, z); core.setAttribute('uv1', core.getAttribute('uv')); this.wood.push({ g: core, m: CORE() });
    const area = 2 * (w + d) * h + w * d, n = Math.round(area * (rd ? 11 : 8));
    for (let i = 0; i < n; i++) { let p: THREE.Vector3, nn: THREE.Vector3; if (rd) { const u = r() * 1.7 - 0.7, a = r() * 6.283, q = Math.sqrt(Math.max(0, 1 - u * u)); nn = new V(q * Math.cos(a), u, q * Math.sin(a)); p = new V(nn.x * w / 2, h / 2 + nn.y * h / 2, nn.z * d / 2); } else { const k = r() * area; if (k < w * d) { p = new V((r() - 0.5) * w, h, (r() - 0.5) * d); nn = new V(0, 1, 0); } else if (k < w * d + 2 * w * h) { const s = r() < 0.5 ? 1 : -1; p = new V((r() - 0.5) * w, r() * h, (s * d) / 2); nn = new V(0, 0.2, s); } else { const s = r() < 0.5 ? 1 : -1; p = new V((s * w) / 2, r() * h, (r() - 0.5) * d); nn = new V(s, 0.2, 0); } nn.normalize(); }
      const f = nn.clone().add(new V((r() - 0.5) * 0.8, (r() - 0.5) * 0.8, (r() - 0.5) * 0.8)).normalize(), t = new V(r() - 0.5, r() - 0.5, r() - 0.5).cross(f).normalize(), b = t.clone().cross(f).normalize(), s = 0.17 + 0.08 * r(), l = (0.55 + 0.45 * Math.min(1, p.y / h + (nn.y > 0.8 ? 0.4 : 0))) * (0.8 + 0.35 * r()); this.card('hedge', T(p), R(t).multiplyScalar(s), R(b).multiplyScalar(s), R(nn), [l * c.r, l * c.g, l * c.b]); }
  }
  /** Any piece of timber: a log, a stump, a root. */
  log(pts: [number, number, number][], r0: number, r1: number, seg = 12, m: THREE.Material = bark()): void { this.limb(pts.map((p) => new THREE.Vector3(...p)), r0, r1, m, seg); }
  build(): THREE.Group {
    const root = new THREE.Group(); root.name = 'greenery';
    for (const [k, s] of this.cards) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(s.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(s.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(s.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(s.c, 3)); const m = new THREE.Mesh(g, leafMat(k)); m.name = `leaves:${k}`; m.castShadow = k !== 'grass'; m.receiveShadow = true; root.add(m); }
    const by = new Map<THREE.Material, THREE.BufferGeometry[]>(); for (const w of this.wood) { const g = w.g.index ? w.g.toNonIndexed() : w.g; const b = by.get(w.m); if (b) b.push(g); else by.set(w.m, [g]); }
    for (const [m, gs] of by) { const mesh = new THREE.Mesh(mergeGeometries(gs, false)!, m); mesh.name = 'timber'; mesh.castShadow = mesh.receiveShadow = true; root.add(mesh); } return root;
  }
}
let core: THREE.MeshStandardMaterial | null = null;
const CORE = () => (core ??= new THREE.MeshStandardMaterial({ name: 'hedgeCore', color: 0x1c2a14, roughness: 1 }));

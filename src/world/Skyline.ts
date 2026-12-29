/** THE CITY ROUND A LEVEL: buildings with lit windows, as many as you like in one mesh per kind. Scenery; nothing collides. */
import * as THREE from 'three';
import { canvasTex, mulberry32 } from './LevelKit';
import type { PlaceKit } from './PlaceKit';

export interface Tower { x: number; z: number; w: number; d: number; h: number; kind?: 0 | 1 | 2 | 3; y?: number; yaw?: number; /** Nothing on its roof: something else is there. */ bare?: boolean }
const KIND = [
  { wall: '#6d5b4e', pane: '#1c2630', trim: '#8a7667', bx: 3.0, fy: 3.4, ww: 1.5, wh: 2.0 },      // brick
  { wall: '#5b626a', pane: '#1b2833', trim: '#767e87', bx: 2.4, fy: 3.6, ww: 2.1, wh: 2.7 },      // glass and steel
  { wall: '#8b8578', pane: '#202a31', trim: '#a39c8c', bx: 3.6, fy: 3.4, ww: 2.6, wh: 1.7 },      // concrete, long windows
  { wall: '#3f4650', pane: '#141d27', trim: '#4d5661', bx: 1.8, fy: 3.8, ww: 1.6, wh: 3.4 },      // dark curtain wall
];
const cache = new Map<string, THREE.MeshStandardMaterial>();
/** Eight bays by eight floors of windows; `lit` is the share with somebody in. */
function facade(i: number, lit: number, glow: number): THREE.MeshStandardMaterial {
  const key = `${i}|${lit}|${glow}`, hit = cache.get(key); if (hit) return hit;
  const K = KIND[i], N = 8, S = 1024, r = mulberry32(700 + i * 13), on: [number, number, string][] = [], sx = S / (N * K.bx), sy = S / (N * K.fy); for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) if (r() < lit) on.push([a, b, ['#ffd394', '#ffe3b4', '#ffc070', '#dfe9ff', '#ffdca0'][Math.floor(r() * 5)]]);
  const panes = (g: CanvasRenderingContext2D, dark: boolean) => { for (let a = 0; a < N; a++) for (let b = 0; b < N; b++) { const x = (a * K.bx + (K.bx - K.ww) / 2) * sx, y = (b * K.fy + (K.fy - K.wh) / 2) * sy, w = K.ww * sx, h = K.wh * sy, l = on.find((q) => q[0] === a && q[1] === b); if (dark && !l) continue; if (l) { const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, l[2]); gr.addColorStop(1, '#8a5a2c'); g.fillStyle = gr; } else g.fillStyle = K.pane; g.fillRect(x, y, w, h); if (l) { g.fillStyle = 'rgba(30,18,8,.55)'; const k = (a * 7 + b * 3) % 4; if (k < 2) g.fillRect(x + w * 0.1, y, w * 0.8, h * (0.2 + 0.12 * k)); g.fillRect(x + w * (0.2 + 0.15 * k), y + h * 0.62, w * 0.3, h * 0.38); } else if (!dark) { g.fillStyle = 'rgba(170,200,230,.10)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + w * 0.7, y); g.lineTo(x, y + h * 0.8); g.fill(); } g.fillStyle = dark ? '#000' : 'rgba(10,10,12,.8)'; g.fillRect(x + w / 2 - 1.5, y, 3, h); } };
  const map = canvasTex(S, S, (g) => { g.fillStyle = K.wall; g.fillRect(0, 0, S, S); for (let q = 0; q < 900; q++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * 0.05})`; g.fillRect(r() * S, r() * S, 10 + r() * 60, 4 + r() * 30); } g.fillStyle = K.trim; for (let b = 0; b < N; b++) g.fillRect(0, b * K.fy * sy, S, 0.22 * sy); if (i === 1 || i === 3) for (let a = 0; a < N; a++) g.fillRect(a * K.bx * sx, 0, 0.12 * sx, S); panes(g, false); });
  const em = canvasTex(S, S, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, S, S); panes(g, true); }); for (const t of [map, em]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; }
  const m = new THREE.MeshStandardMaterial({ name: `facade${i}`, map, emissive: 0xffffff, emissiveMap: em, emissiveIntensity: glow, roughness: i % 2 ? 0.45 : 0.85, envMapIntensity: 0.6 }); cache.set(key, m); return m;
}
export function towers(k: PlaceKit, list: Tower[], o: { lit?: number; glow?: number; seed?: number } = {}): void {
  const r = mulberry32(o.seed ?? 4), roof = new THREE.MeshStandardMaterial({ color: 0x3a3a3c, roughness: 0.95 });
  for (const t of list) {
    const i = t.kind ?? Math.floor(r() * 4), K = KIND[i], g = new THREE.BoxGeometry(t.w, t.h, t.d), u = g.getAttribute('uv') as THREE.BufferAttribute, ou = Math.floor(r() * 8) / 8, ov = Math.floor(r() * 8) / 8;
    for (let q = 0; q < u.count; q++) { const f = Math.floor(q / 4), side = f < 2 ? t.d : t.w; if (f === 2 || f === 3) u.setXY(q, 0.001, 0.001); else { const bays = Math.max(1, Math.round(side / K.bx)); u.setXY(q, ou + (u.getX(q) * bays) / 8, ov + (u.getY(q) * t.h) / (8 * K.fy)); } }
    g.setAttribute('uv1', u); const m = new THREE.Mesh(g, facade(i, o.lit ?? 0.35, o.glow ?? 1.1)); m.position.set(t.x, (t.y ?? 0) + t.h / 2, t.z); m.rotation.y = t.yaw ?? 0; m.castShadow = false; m.receiveShadow = false; k.add(m);
    if (t.bare) continue;
    // What stands on roofs.
    const top = (t.y ?? 0) + t.h, cs = Math.cos(t.yaw ?? 0), sn = Math.sin(t.yaw ?? 0), at = (a: number, b: number): [number, number] => [t.x + a * cs + b * sn, t.z - a * sn + b * cs]; const put = (geo: THREE.BufferGeometry, a: number, y: number, b: number) => { geo.setAttribute('uv1', geo.getAttribute('uv')); const q = new THREE.Mesh(geo, roof), [x, z] = at(a, b); q.position.set(x, y, z); q.rotation.y = t.yaw ?? 0; k.add(q); };
    put(new THREE.BoxGeometry(t.w + 0.3, 0.9, t.d + 0.3), 0, top + 0.2, 0); put(new THREE.BoxGeometry(t.w * 0.35, 3, t.d * 0.35), (r() - 0.5) * t.w * 0.4, top + 1.6, (r() - 0.5) * t.d * 0.4); if (r() < 0.4) put(new THREE.CylinderGeometry(1.3, 1.3, 2.6, 12), (r() - 0.5) * t.w * 0.5, top + 3, (r() - 0.5) * t.d * 0.5); if (r() < 0.35) put(new THREE.CylinderGeometry(0.06, 0.1, 8, 5), (r() - 0.5) * t.w * 0.5, top + 5, 0);
  }
}
/** A ring of towers outside a rectangle, near ones low. */
export function cityRing(k: PlaceKit, x0: number, x1: number, z0: number, z1: number, o: { y?: number; seed?: number; lit?: number; glow?: number; gap?: number; min?: number; max?: number; rows?: number } = {}): void {
  const r = mulberry32(o.seed ?? 9), list: Tower[] = [], y = o.y ?? 0, lo = o.min ?? 12, hi = o.max ?? 38;
  for (let row = 0; row < (o.rows ?? 2); row++) { const m = (o.gap ?? 6) + row * 24, h = () => lo + (hi - lo) * Math.pow(r(), 1.3) * (0.7 + 0.5 * row); for (const s of [-1, 1]) { for (let x = x0 - m; x < x1 + m;) { const w = 11 + r() * 11; list.push({ x: x + w / 2, z: (s < 0 ? z0 - m : z1 + m) + s * 8, w: w - (r() < 0.3 ? 3 : 0.4), d: 14, h: h(), y }); x += w; } for (let z = z0 - m; z < z1 + m;) { const w = 11 + r() * 11; list.push({ x: (s < 0 ? x0 - m : x1 + m) + s * 8, z: z + w / 2, w: 14, d: w - (r() < 0.3 ? 3 : 0.4), h: h(), y }); z += w; } } }
  towers(k, list, o);
}

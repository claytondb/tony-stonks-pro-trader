/**
 * THE ATRIUM'S WALLS. Bare cream plaster forty-six metres long gave the eye nothing to measure speed against, and a white
 * shirt nothing to stand out from. Now: a painted mural the length of the ramp and another beside the server room door,
 * steel columns at the window piers, and ducts and beams overhead, so there is something near, middle and far in every view.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MaterialLibrary } from '../materials/MaterialLibrary';
import { addWear } from '../materials/MaterialPatch';

const NAVY = '#1f2f49', DEEP = '#162236', TEAL = '#1f8a86', CORAL = '#d4553a', GOLD = '#e0a03a', CREAM = '#e9dfc8', GREEN = '#2f9a63';
type G = CanvasRenderingContext2D;
/** Mulberry: the same mural every time. */
const rand = (seed: number) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/** A painted wall: `draw` works in pixels at `ppm` per metre, and the whole thing is then rubbed, scratched and dripped on. */
function painted(w: number, h: number, ppm: number, seed: number, draw: (g: G, W: number, H: number, r: () => number) => void): THREE.Mesh {
  const c = document.createElement('canvas'); c.width = Math.round(w * ppm); c.height = Math.round(h * ppm);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const paint = () => {
    const g = c.getContext('2d')!, r = rand(seed), W = c.width, H = c.height;
    g.clearRect(0, 0, W, H); g.save(); draw(g, W, H, r); g.restore();
    // Rolled on, years ago: patches worn back to the plaster, thickest near the coping where wheels have hit it.
    g.save(); g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < W * H / 5200; i++) {
      const low = r() < 0.55, x = r() * W, y = low ? H - r() * r() * H * 0.4 : r() * H, s = (0.5 + r() * 2.4) * ppm * 0.03;
      g.globalAlpha = 0.12 + r() * 0.4; g.save(); g.translate(x, y); g.rotate((r() - 0.5) * 0.7); g.fillRect(-s * (1 + r() * 5), -s * 0.18, s * 2 * (1 + r() * 5), s * 0.36); g.restore();
    }
    g.globalAlpha = 1;
    for (const y of [0, H]) for (let x = 0; x < W; x += 5) { const d = (0.5 + r()) * ppm * 0.02; g.fillRect(x, y ? H - d : 0, 5, d); }
    g.restore();
    tex.needsUpdate = true;
  };
  paint();
  // The lettering face may still be loading on a cold start: paint again when it lands.
  if (!document.fonts.check("italic 800 40px 'Kanit'")) void document.fonts.load("italic 800 40px 'Kanit'").then(paint).catch(() => undefined);
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.86, metalness: 0, transparent: true, polygonOffset: true, polygonOffsetFactor: -1, envMapIntensity: 0.35 });
  addWear(mat, { albedo: 0.16, rough: 0.1, scale: 0.13 });
  const geo = new THREE.PlaneGeometry(w, h); geo.setAttribute('uv1', geo.getAttribute('uv'));
  const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.castShadow = false; m.name = 'mural';
  return m;
}

const lettering = (g: G, text: string, x: number, y: number, size: number, fill: string, shade: string, skew = -0.12) => {
  g.save(); g.translate(x, y); g.transform(1, skew * 0.35, skew, 1, 0, 0); g.font = `italic 800 ${size}px 'Kanit', 'Arial Black', sans-serif`; g.textBaseline = 'middle'; g.lineJoin = 'round';
  g.lineWidth = size * 0.2; g.strokeStyle = DEEP; g.strokeText(text, size * 0.06, size * 0.07); g.fillStyle = shade; g.fillText(text, size * 0.05, size * 0.06);
  g.lineWidth = size * 0.05; g.strokeStyle = CREAM; g.strokeText(text, 0, 0); g.fillStyle = fill; g.fillText(text, 0, 0); g.restore();
};

/** The whole north wall: a chart that goes one way, painted by somebody who believed it. */
function rally(g: G, W: number, H: number, r: () => number): void {
  const m = W / 46;                                                      // pixels in a metre
  g.fillStyle = NAVY; g.fillRect(0, 0, W, H);
  // Broad slanting stripes, the way the eye should travel.
  for (const [x, w, c, a] of [[2, 3.4, TEAL, 0.55], [6.4, 1.1, TEAL, 0.3], [14, 2.2, CORAL, 0.5], [17, 0.8, GOLD, 0.6], [26, 4.2, TEAL, 0.5], [31, 0.9, CREAM, 0.35], [38, 3.0, CORAL, 0.5], [42, 1.0, GOLD, 0.55]] as const) {
    g.globalAlpha = a; g.fillStyle = c; g.beginPath(); g.moveTo(x * m, H); g.lineTo((x + w) * m, H); g.lineTo((x + w + 2.1) * m, 0); g.lineTo((x + 2.1) * m, 0); g.fill();
  }
  g.globalAlpha = 1;
  // Candles marching up from left to right.
  const pts: [number, number][] = []; let y = H * 0.82;
  for (let i = 0; i <= 46; i++) { y += (r() - 0.56) * 0.5 * m - 0.012 * m; y = Math.max(H * 0.16, Math.min(H * 0.86, y)); pts.push([(i + 0.2) * m, y]); }
  for (let i = 1; i < pts.length; i++) {
    const up = pts[i][1] < pts[i - 1][1], x = pts[i][0], top = Math.min(pts[i][1], pts[i - 1][1]) - 0.1 * m, h = Math.abs(pts[i][1] - pts[i - 1][1]) + 0.24 * m;
    g.globalAlpha = 0.62; g.fillStyle = up ? GREEN : CORAL; g.fillRect(x - 0.03 * m, top - 0.22 * m, 0.06 * m, h + 0.44 * m); g.fillRect(x - 0.26 * m, top, 0.52 * m, h);
  }
  g.globalAlpha = 1; g.lineJoin = 'round'; g.lineCap = 'round';
  const line = (w: number, c: string) => { g.lineWidth = w * m; g.strokeStyle = c; g.beginPath(); pts.forEach(([x, q], i) => (i ? g.lineTo(x, q - 0.35 * m) : g.moveTo(x, q - 0.35 * m))); g.stroke(); };
  line(0.34, DEEP); line(0.2, GOLD); line(0.05, CREAM);
  // The moon at the top right end, with a flag in it.
  g.fillStyle = CREAM; g.beginPath(); g.arc(41.4 * m, H * 0.46, 1.12 * m, 0, 7); g.fill();
  g.fillStyle = '#cfc3a6'; for (const [a, b, q] of [[-0.4, -0.35, 0.24], [0.35, 0.2, 0.32], [-0.2, 0.5, 0.17], [0.5, -0.5, 0.14]]) { g.beginPath(); g.arc((41.4 + a) * m, H * 0.46 + b * m, q * m, 0, 7); g.fill(); }
  lettering(g, 'BUY THE DIP', 3.4 * m, H * 0.4, 1.35 * m, GOLD, CORAL);
  lettering(g, 'LINE GO UP', 19.2 * m, H * 0.44, 1.5 * m, CREAM, TEAL);
  lettering(g, 'TO THE MOON', 31.2 * m, H * 0.46, 1.15 * m, GOLD, CORAL);
}

/** Beside the server room: a bull, in as few strokes as it can be done. */
function bull(g: G, W: number, H: number): void {
  const m = W / 14, cx = W * 0.52, cy = H * 0.55;
  g.fillStyle = TEAL; g.fillRect(0, 0, W, H);
  g.fillStyle = NAVY; g.beginPath(); g.moveTo(0, H); g.lineTo(0, H * 0.45); g.lineTo(W, H * 0.08); g.lineTo(W, H); g.fill();
  g.strokeStyle = GOLD; g.lineWidth = 0.1 * m; g.beginPath(); g.moveTo(0, H * 0.42); g.lineTo(W, H * 0.05); g.stroke();
  g.save(); g.translate(cx, cy); g.scale(m, m); g.lineJoin = 'round';
  const horn = (s: number) => { g.beginPath(); g.moveTo(s * 0.75, -0.45); g.bezierCurveTo(s * 2.1, -0.35, s * 2.75, -1.0, s * 2.5, -2.0); g.bezierCurveTo(s * 2.2, -1.35, s * 1.7, -1.05, s * 0.6, -1.1); g.closePath(); g.fill(); g.stroke(); };
  g.fillStyle = CREAM; g.strokeStyle = DEEP; g.lineWidth = 0.12; horn(1); horn(-1);
  g.fillStyle = CORAL; g.beginPath(); g.moveTo(-1.0, -1.05); g.lineTo(1.0, -1.05); g.lineTo(1.2, -0.3); g.lineTo(0.72, 1.15); g.lineTo(0.42, 1.7); g.lineTo(-0.42, 1.7); g.lineTo(-0.72, 1.15); g.lineTo(-1.2, -0.3); g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#a83e29'; g.beginPath(); g.moveTo(0, -1.05); g.lineTo(1.0, -1.05); g.lineTo(1.2, -0.3); g.lineTo(0.72, 1.15); g.lineTo(0.42, 1.7); g.lineTo(0, 1.7); g.fill();
  g.fillStyle = CREAM; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 0.3, 0.02); g.lineTo(s * 0.86, -0.28); g.lineTo(s * 0.78, 0.12); g.closePath(); g.fill(); }
  g.fillStyle = DEEP; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 0.2, 1.35, 0.1, 0.16, 0, 0, 7); g.fill(); }
  g.strokeStyle = GOLD; g.lineWidth = 0.1; g.beginPath(); g.arc(0, 1.62, 0.3, 0.1, Math.PI - 0.1); g.stroke();
  g.restore();
  lettering(g, 'BULL', 0.5 * m, H * 0.26, 1.5 * m, GOLD, CORAL); lettering(g, 'PEN', 10.6 * m, H * 0.7, 1.5 * m, CREAM, TEAL);
}

export interface WallSizes { halfW: number; halfD: number; height: number; doorTop: number; doorZ: [number, number] }

export function buildAtriumWalls(s: WallSizes): THREE.Group {
  const root = new THREE.Group(); root.name = 'atriumWalls';
  // In four lengths, each its own picture: one picture 46 m long can only be 4,096 pixels, 88 to the metre, and the
  // lettering went soft beside ramps drawn at five hundred.
  const WIDE = s.halfW * 2 - 0.1, PANELS = 4;
  for (let i = 0; i < PANELS; i++) {
    const w = WIDE / PANELS, m = painted(w, 2.95, 240, 11 + i, (g, W, H, r) => { g.translate(-i * W, 0); rally(g, W * PANELS, H, rand(11)); void r; });
    m.position.set(-WIDE / 2 + (i + 0.5) * w, 3.36, -s.halfD + 0.012); root.add(m);
  }
  const wz0 = -s.halfD + 0.4, wz1 = s.doorZ[0] - 1.6, ww = wz1 - wz0;
  const west = painted(ww, 4.6, 200, 23, bull); west.rotation.y = Math.PI / 2; west.position.set(-s.halfW + 0.012, 4.2, (wz0 + wz1) / 2); root.add(west);

  // Steel. One mesh for all of it.
  const steel: THREE.BufferGeometry[] = [], box = (w: number, h: number, d: number, x: number, y: number, z: number) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); steel.push(g); };
  const top = s.height, foot = 1.24, inset = 0.9, pitch = (s.halfW * 2 - inset * 2) / 13;
  const column = (x: number, z: number, along: 'x' | 'z', nx: number, nz: number, from: number) => {
    const h = top - from, y = from + h / 2, w = 0.3, web = 0.1;
    const put = (a: number, d: number, off: number) => along === 'x' ? box(a, h, d, x, y, z + nz * off) : box(d, h, a, x + nx * off, y, z);
    put(w, 0.035, 0.018); put(web, 0.15, 0.1); put(w, 0.035, 0.19);
    if (along === 'x') { box(0.44, 0.1, 0.27, x, from + 0.05, z + nz * 0.13); } else box(0.27, 0.1, 0.44, x + nx * 0.13, from + 0.05, z);
  };
  for (let i = 0; i <= 13; i += 2) column(-s.halfW + inset + i * pitch, -s.halfD, 'x', 0, 1, 1.86);
  for (let i = 1; i <= 7; i += 2) {
    const z = -s.halfD + inset + i * pitch;
    if (z > s.doorZ[0] - 1.8 && z < s.doorZ[1] + 1.8) continue;
    column(s.halfW, z, 'z', -1, 0, foot);
    if (z > s.doorZ[1]) column(-s.halfW, z, 'z', 1, 0, foot);
  }
  // Beams under the ceiling, across the short way, and a truss line of angle iron between each pair of flanges.
  for (const z of [-19.6, -13.2, -6.8, -0.4]) {
    box(s.halfW * 2, 0.05, 0.26, 0, top - 0.05, z); box(s.halfW * 2, 0.05, 0.26, 0, top - 0.62, z);
    for (let x = -s.halfW + 0.6; x < s.halfW - 0.4; x += 1.15) for (const d of [-1, 1]) {
      const g = new THREE.BoxGeometry(0.05, 0.78, 0.06); g.rotateZ(d * 0.78); g.translate(x + d * 0.29, top - 0.33, z); steel.push(g);
    }
  }
  const frame = new THREE.Mesh(mergeGeometries(steel, false)!, MaterialLibrary.get('darkPlastic', { color: 0x3f4f66, roughness: 0.55 })); steel.forEach((g) => g.dispose());
  frame.receiveShadow = true; frame.castShadow = false; frame.name = 'atriumSteel'; root.add(frame);

  // Spiral ducts, one down each side of the lamps, with a collar every two metres and a grille underneath.
  const duct: THREE.BufferGeometry[] = [];
  for (const z of [-16.4, -3.6]) {
    const g = new THREE.CylinderGeometry(0.34, 0.34, s.halfW * 2, 14, 1, true); g.rotateZ(Math.PI / 2); g.translate(0, top - 1.05, z); duct.push(g);
    for (let x = -s.halfW + 1; x < s.halfW; x += 2) { const c = new THREE.CylinderGeometry(0.365, 0.365, 0.07, 14, 1, true); c.rotateZ(Math.PI / 2); c.translate(x, top - 1.05, z); duct.push(c); }
    for (let x = -s.halfW + 4; x < s.halfW - 2; x += 8) { const b = new THREE.CylinderGeometry(0.2, 0.28, 0.3, 10); b.translate(x, top - 1.5, z); duct.push(b); }
  }
  const plain = duct.map((g) => { const n = g.index ? g.toNonIndexed() : g; return n; });
  const pipes = new THREE.Mesh(mergeGeometries(plain, false)!, MaterialLibrary.get('brushedMetal', { color: 0x8f979f, roughness: 0.42 })); duct.forEach((g) => g.dispose());
  pipes.receiveShadow = true; pipes.name = 'atriumDucts'; root.add(pipes);
  return root;
}

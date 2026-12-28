/**
 * CEILINGS for the rooms without the office's tile grid: metal planks with shadow joints and hanger rails. They were bare
 * planes with a faint glow of their own, because nothing lit them; now the room does, and there is something to light.
 */
import * as THREE from 'three';

let tex: THREE.CanvasTexture | null = null;
/** One picture is 2.4 m square: eight planks, one rail, a grille in one of them. */
function planks(): THREE.CanvasTexture {
  if (tex) return tex;
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d')!;
  for (let i = 0; i < 8; i++) {
    const y = i * 64, v = 226 + [6, -5, 2, -9, 4, 0, -4, 8][i]; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(0, y, 512, 64);
    g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(0, y + 4, 512, 2); g.fillStyle = '#4a4d50'; g.fillRect(0, y, 512, 4);
  }
  g.fillStyle = '#5a5e62'; g.fillRect(252, 0, 8, 512); g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(260, 0, 2, 512);
  g.fillStyle = '#6a6e72'; g.fillRect(60, 200, 120, 48); g.fillStyle = '#2a2d30'; for (let x = 66; x < 176; x += 9) g.fillRect(x, 205, 4, 38);
  tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 8; tex.name = 'plankCeiling';
  return tex;
}

export function plankCeiling(w: number, d: number, color: number): THREE.MeshStandardMaterial {
  const t = planks().clone(); t.repeat.set(w / 2.4, d / 2.4); t.needsUpdate = true;
  return new THREE.MeshStandardMaterial({ name: 'plankCeiling', map: t, color, roughness: 0.62, metalness: 0.15, envMapIntensity: 0.5 });
}

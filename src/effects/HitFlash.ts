/**
 * HIT FLASH — the bright light on an officer at the moment he is hit: a white burst with spikes, and a lamp that lights the floor
 * and him. The lamp is there from the start at no strength, because adding one later rebuilds every shader in the level.
 */
import * as THREE from 'three';

const SECONDS = 0.34;

export class HitFlash {
  private readonly star: THREE.Mesh; private readonly lamp = new THREE.PointLight(0xfff2d0, 0, 11, 1.6); private left = 0; private readonly mat: THREE.MeshBasicMaterial;

  constructor(scene: THREE.Scene, private readonly camera: THREE.Camera) {
    this.mat = new THREE.MeshBasicMaterial({ map: burst(), color: new THREE.Color(2.6, 2.4, 1.9), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, toneMapped: false });
    this.star = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.mat); this.star.name = 'hitFlash'; this.star.frustumCulled = false; this.star.renderOrder = 40; this.star.scale.setScalar(1e-4); this.lamp.name = 'hitLamp';
    // Held by the LampPool as "not a lamp of the level's": see its scan().
    this.lamp.userData.own = true; scene.add(this.star, this.lamp);
  }
  at(p: THREE.Vector3): void { this.left = SECONDS; this.star.position.set(p.x, p.y + 1.0, p.z); const c = this.camera.position, d = Math.hypot(c.x - p.x, c.z - p.z) || 1; this.star.position.x += ((c.x - p.x) / d) * 0.4; this.star.position.z += ((c.z - p.z) / d) * 0.4;      // before him, and behind the rider
    this.lamp.position.set(p.x, p.y + 1.5, p.z); this.star.rotation.z = Math.random() * 6.28; }
  /** The photographer's: a steady lamp at the lens for the closing picture, or out. */
  fill(p: THREE.Vector3 | null): void { this.left = 0; this.star.scale.setScalar(1e-4); this.lamp.intensity = p ? 5 : 0; if (p) this.lamp.position.copy(p); }
  /** Real seconds: it has to be seen while the game is stopped. */
  update(dt: number): void {
    if (this.left <= 0) return;
    this.left = Math.max(0, this.left - dt); const u = this.left / SECONDS, turn = this.star.rotation.z;
    this.star.quaternion.copy(this.camera.quaternion).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), turn)); this.star.scale.setScalar(this.left ? 1.7 + 2.2 * (1 - u) : 1e-4);
    this.mat.opacity = Math.min(1, u * 1.6); this.lamp.intensity = 60 * u * u;
  }
  dispose(): void { this.star.removeFromParent(); this.lamp.removeFromParent(); this.star.geometry.dispose(); this.mat.map?.dispose(); this.mat.dispose(); }
}

function burst(): THREE.CanvasTexture {
  const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d')!; g.translate(S / 2, S / 2);
  const G = g.createRadialGradient(0, 0, 0, 0, 0, S * 0.36); G.addColorStop(0, '#fff'); G.addColorStop(0.35, 'rgba(255,244,214,.75)'); G.addColorStop(1, 'rgba(255,220,150,0)'); g.fillStyle = G; g.fillRect(-S / 2, -S / 2, S, S);
  for (let i = 0; i < 14; i++) { const l = S * (i % 2 ? 0.3 : 0.49), w = i % 2 ? 0.05 : 0.075; g.save(); g.rotate((i / 14) * Math.PI * 2); const L = g.createLinearGradient(0, 0, l, 0); L.addColorStop(0, 'rgba(255,255,255,1)'); L.addColorStop(1, 'rgba(255,240,200,0)'); g.fillStyle = L; g.beginPath(); g.moveTo(0, -S * w); g.lineTo(l, 0); g.lineTo(0, S * w); g.fill(); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

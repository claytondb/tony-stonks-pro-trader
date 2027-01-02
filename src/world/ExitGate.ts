/**
 * THE WAY OUT, SHUT AND OPEN. Shut: a ring of red-and-black stripes round it going the wrong way, a padlock and how many jobs are left.
 * Open: the ring sinks and turns green with its chevrons climbing, and a column of light stands on it that shows over the furniture.
 * Everything is drawn from the first frame (one material each, driven by a number), so opening it builds no shader.
 */
import * as THREE from 'three';

const VERT = /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const RING = /* glsl */`uniform float uOpen, uTime, uHit, uRound; varying vec2 vUv;
void main() {
  float x = vUv.x * uRound, up = vUv.y;
  float bars = smoothstep(0.42, 0.5, fract((x + up * 2.2) * 0.5 - uTime * 0.25)) * (1.0 - smoothstep(0.92, 1.0, fract((x + up * 2.2) * 0.5 - uTime * 0.25)));
  float w = abs(fract(x * 0.5) - 0.5) * 2.0, chev = smoothstep(0.35, 0.45, fract(up * 2.0 - w * 0.6 - uTime * 1.1)) * (1.0 - smoothstep(0.75, 0.9, fract(up * 2.0 - w * 0.6 - uTime * 1.1)));
  float rim = smoothstep(0.93, 0.99, up) + (1.0 - smoothstep(0.0, 0.05, up));
  vec3 shut = mix(vec3(0.05, 0.0, 0.0), vec3(1.9, 0.12, 0.05), bars) + rim * vec3(2.2, 0.3, 0.1) + uHit * vec3(2.0, 1.4, 1.0), free = vec3(0.12, 1.7, 0.55) * (0.25 + chev) * (1.0 - up);
  float a = mix(0.32 + 0.42 * bars + 0.5 * rim + uHit * 0.4, (0.16 + 0.6 * chev) * (1.0 - up), uOpen);
  gl_FragColor = vec4(mix(shut, free, uOpen), clamp(a, 0.0, 0.92));
}`;
const COLUMN = /* glsl */`uniform float uOpen, uTime; varying vec2 vUv; void main() { float s = abs(vUv.x - 0.5) * 2.0, e = 1.0 - s * s; gl_FragColor = vec4(vec3(0.25, 1.5, 0.6) * e * (1.0 - vUv.y) * (0.75 + 0.25 * sin(uTime * 5.0 - vUv.y * 14.0)) * uOpen * 0.55, 1.0); }`;

export class ExitGate {
  readonly root = new THREE.Group(); private readonly u = { uOpen: { value: 0 }, uTime: { value: 0 }, uHit: { value: 0 }, uRound: { value: 20 } };
  private readonly sign: THREE.Mesh; private readonly column: THREE.Mesh; private readonly ring: THREE.Mesh; private readonly tex: THREE.CanvasTexture; private readonly g: CanvasRenderingContext2D; private open = false; private said = '';

  constructor(x: number, floor: number, z: number, radius: number) {
    this.root.name = 'exitGate'; this.root.position.set(x, floor, z); this.u.uRound.value = Math.round((radius * Math.PI * 2) / 2) * 2;
    const add = (m: THREE.Mesh, order: number) => { m.renderOrder = order; m.castShadow = m.receiveShadow = false; this.root.add(m); return m; };
    this.ring = add(new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 1.7, 48, 1, true).translate(0, 0.85, 0), new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: RING, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })), 5);
    this.column = add(new THREE.Mesh(new THREE.PlaneGeometry(2.4, 16).translate(0, 8, 0), new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: COLUMN, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false })), 6);
    const c = document.createElement('canvas'); c.width = 512; c.height = 320; this.g = c.getContext('2d')!; this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace;
    this.sign = add(new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.625), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false })), 7); this.sign.position.y = 2.7;
  }
  say(left: number): void {
    const key = left ? `${left}` : 'go'; if (key === this.said) return; this.said = key; this.open = !left;
    const g = this.g, W = 512, H = 320, hue = left ? '#ff4a2e' : '#2ee67c'; g.clearRect(0, 0, W, H); g.fillStyle = 'rgba(12,12,16,.88)'; g.beginPath(); g.roundRect(8, 8, W - 16, H - 16, 34); g.fill(); g.lineWidth = 10; g.strokeStyle = hue; g.stroke(); g.fillStyle = hue; g.textAlign = 'center';
    if (left) {
      g.lineWidth = 20; g.beginPath(); g.arc(W / 2, 88, 36, Math.PI, 0); g.lineTo(W / 2 + 36, 116); g.moveTo(W / 2 - 36, 88); g.lineTo(W / 2 - 36, 116); g.stroke(); g.beginPath(); g.roundRect(W / 2 - 62, 106, 124, 88, 14); g.fill(); g.fillStyle = '#0c0c10'; g.beginPath(); g.arc(W / 2, 142, 12, 0, 7); g.fill(); g.fillRect(W / 2 - 5, 146, 10, 28);
      g.fillStyle = '#fff'; g.font = "800 50px 'Kanit','Arial Black',sans-serif"; g.fillText(left === 1 ? 'HODL: 1 JOB LEFT' : `HODL: ${left} JOBS LEFT`, W / 2, 268);
    } else { g.font = "900 170px 'Kanit','Arial Black',sans-serif"; g.fillText('EXIT', W / 2, 220); }
    this.tex.needsUpdate = true;
  }
  /** Ridden into while shut. */
  thump(): void { this.u.uHit.value = 1; }
  update(dt: number, camera: THREE.Camera): void {
    const u = this.u; u.uTime.value += dt; u.uOpen.value += ((this.open ? 1 : 0) - u.uOpen.value) * (1 - Math.exp(-4 * dt)); u.uHit.value *= Math.exp(-6 * dt); this.ring.scale.y = 1 - 0.55 * u.uOpen.value;
    const yaw = Math.atan2(camera.position.x - this.root.position.x, camera.position.z - this.root.position.z); this.sign.rotation.y = this.column.rotation.y = yaw; this.sign.scale.setScalar(1 + 0.25 * u.uHit.value + (this.open ? 0.06 * Math.sin(u.uTime.value * 6) : 0));
  }
  dispose(): void { this.root.removeFromParent(); this.root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); this.tex.dispose(); }
}

/** A ring laid on the ramp where the rider is going to come down. Fades in with the air and out with the landing. */
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);

export class LandingMarker {
  private mesh: THREE.Mesh;
  private mat = new THREE.MeshBasicMaterial({ color: 0x35e4ff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  private seen = false;

  constructor(scene: THREE.Scene) {
    const g = new THREE.RingGeometry(0.42, 0.55, 40); g.rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.visible = false; this.mesh.renderOrder = 3; this.mesh.name = 'landingMarker'; scene.add(this.mesh);
  }

  update(dt: number, at: THREE.Vector3 | null, normal: THREE.Vector3 | null): void {
    this.mat.opacity += ((at ? 0.85 : 0) - this.mat.opacity) * (1 - Math.exp(-(at ? 12 : 9) * dt));
    this.mesh.visible = this.mat.opacity > 0.02;
    if (!at || !normal) { this.seen = false; return; }
    const k = this.seen ? 1 - Math.exp(-14 * dt) : 1; this.seen = true;
    this.mesh.position.lerp(at.clone().addScaledVector(normal, 0.10), k);
    this.mesh.quaternion.slerp(new THREE.Quaternion().setFromUnitVectors(UP, normal), k);
  }
}

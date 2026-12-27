import * as THREE from 'three';
import { apparentSize } from './SoftShadows';
import type { ShaftSource } from './passes/LightShafts';

/** Sunlight through a building's windows. A level that has windows returns one of these. */
export interface SunSpec {
  /** Direction TO the sun. */
  dir: THREE.Vector3;
  color: number;
  intensity: number;
  /** How bright the beam is in the air, against what it does to a surface. */
  air: number;
  /** World box the beams can reach. */
  bounds: THREE.Box3;
  /** The solid parts of the shell (walls with holes where the glass is, roofs, floors). Never drawn; they only cast. */
  blockers: THREE.Object3D;
}

/**
 * THE WINDOW SUN — a second directional light whose shadow map is drawn ONCE, when the level loads.
 *
 * The building does not move, so neither do its sunbeams: the map can be large and cost nothing per
 * frame. The same map is what the light shafts are carved from, so a patch of sun on the floor and
 * the beam leading down to it always agree. The rider is lit by it as he crosses a beam; he does
 * not cast into it (his shadow comes from the ceiling light, as everywhere else).
 */
export class Sunbeam {
  readonly light = new THREE.DirectionalLight(0xffffff, 0);
  private spec: SunSpec | null = null;
  private baked = false;
  private readonly source: NonNullable<ShaftSource['sun']>;
  private mapSize = 4096;

  constructor(private readonly scene: THREE.Scene) {
    this.light.name = 'window-sun'; this.light.visible = false;
    this.light.shadow.autoUpdate = false; this.light.shadow.bias = -0.0006; this.light.shadow.normalBias = 0.03;
    this.source = { map: null as unknown as THREE.Texture, matrix: this.light.shadow.matrix, toSun: new THREE.Vector3(0, 1, 0), radiance: new THREE.Color() };
    scene.add(this.light, this.light.target);
  }

  set(spec: SunSpec | null): void {
    this.spec = spec; this.baked = false;
    this.light.visible = this.light.castShadow = !!spec;
    if (!spec) return;
    const d = spec.dir.clone().normalize(), l = this.light, cam = l.shadow.camera;
    l.color.setHex(spec.color, THREE.SRGBColorSpace); l.intensity = spec.intensity;
    this.source.toSun.copy(d); this.source.radiance.copy(l.color).multiplyScalar(spec.air);
    // Fit the shadow camera to the box, seen from the sun.
    const c = spec.bounds.getCenter(new THREE.Vector3()), basis = new THREE.Matrix4().lookAt(d, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)), inv = basis.clone().invert();
    const ext = new THREE.Vector3(), p = new THREE.Vector3(), { min, max } = spec.bounds;
    for (let i = 0; i < 8; i++) {
      p.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).sub(c).applyMatrix4(inv);
      ext.set(Math.max(ext.x, Math.abs(p.x)), Math.max(ext.y, Math.abs(p.y)), Math.max(ext.z, Math.abs(p.z)));
    }
    l.target.position.copy(c); l.position.copy(c).addScaledVector(d, ext.z + 4);
    cam.left = -ext.x; cam.right = ext.x; cam.bottom = -ext.y; cam.top = ext.y; cam.near = 0.5; cam.far = ext.z * 2 + 8;
    cam.updateProjectionMatrix();
    l.shadow.radius = apparentSize(cam, 0.012);
    l.updateMatrixWorld(); l.target.updateMatrixWorld();
  }

  setMapSize(size: number): void {
    if (size === this.mapSize) return;
    this.mapSize = size; this.baked = false;
  }

  /** Draw the map if it is out of date. `keep` are the only top-level objects allowed to cast into it. */
  bake(renderer: THREE.WebGLRenderer, keep: THREE.Object3D[], others: THREE.Light[]): void {
    if (this.baked || !this.spec) return;
    this.baked = true;
    const sh = this.light.shadow;
    if (sh.mapSize.x !== this.mapSize) { sh.mapSize.set(this.mapSize, this.mapSize); sh.map?.dispose(); sh.map = null; }
    const hidden: THREE.Object3D[] = [];
    for (const o of this.scene.children) {
      let light = false; o.traverse((q) => { light ||= (q as THREE.Light).isLight === true; });
      if (o.visible && !light && !keep.includes(o)) { o.visible = false; hidden.push(o); }
    }
    const frozen = others.filter((l) => l.shadow).map((l) => ({ s: l.shadow!, a: l.shadow!.autoUpdate, n: l.shadow!.needsUpdate }));
    for (const f of frozen) { f.s.autoUpdate = false; f.s.needsUpdate = false; }
    const { autoUpdate } = renderer.shadowMap, rt = new THREE.WebGLRenderTarget(1, 1), nowhere = new THREE.PerspectiveCamera(1, 1, 0.01, 0.02);
    nowhere.position.set(0, -900, 0); nowhere.updateMatrixWorld();
    this.spec.blockers.visible = true; sh.needsUpdate = true;
    renderer.shadowMap.autoUpdate = true;
    renderer.setRenderTarget(rt); renderer.render(this.scene, nowhere); renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = autoUpdate;
    this.spec.blockers.visible = false;
    for (const f of frozen) { f.s.autoUpdate = f.a; f.s.needsUpdate = f.n; }
    for (const o of hidden) o.visible = true;
    rt.dispose();
    this.source.map = sh.map!.texture;
  }

  get shaft(): ShaftSource['sun'] { return this.spec && this.baked && this.light.shadow.map ? this.source : null; }
}

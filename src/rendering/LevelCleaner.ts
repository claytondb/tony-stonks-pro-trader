/**
 * Gives back the graphics memory of a level that is no longer there. Levels are built from two kinds of material: the
 * shared library's, kept for good, and one-offs a level paints for itself (signs, murals, floor markings), which used to
 * pile up on every reload: three visits to the garage held three sets of its floor paint.
 *
 * Retire a level's objects as they leave; release once the next level is standing. Only then is it known what both use,
 * so retrying the same level keeps all of it. Freeing is always safe: three.js uploads a picture again if it is ever drawn.
 */
import * as THREE from 'three';
import { MaterialLibrary } from '../materials/MaterialLibrary';

const texturesOf = (m: THREE.Material, into: Set<THREE.Texture>) => {
  for (const v of Object.values(m)) if ((v as THREE.Texture | null)?.isTexture) into.add(v as THREE.Texture);
  const u = (m as THREE.ShaderMaterial).uniforms; if (u) for (const k of Object.values(u)) if ((k?.value as THREE.Texture | null)?.isTexture) into.add(k.value as THREE.Texture);
};
const collect = (root: THREE.Object3D, mats: Set<THREE.Material>, geos?: Set<THREE.BufferGeometry>) => root.traverse((o) => {
  const m = o as THREE.Mesh; if (m.geometry) geos?.add(m.geometry);
  for (const x of [m.material, m.customDepthMaterial].flat()) if (x) mats.add(x);
});

export class LevelCleaner {
  private mats = new Set<THREE.Material>(); private geos = new Set<THREE.BufferGeometry>();

  retire(root: THREE.Object3D): void { collect(root, this.mats, this.geos); }

  /** Free what was retired and is not in `scene` now. Returns how many pictures went. */
  release(scene: THREE.Scene): number {
    const liveMats = new Set<THREE.Material>(), liveGeos = new Set<THREE.BufferGeometry>(), live = new Set<THREE.Texture>(), gone = new Set<THREE.Texture>();
    collect(scene, liveMats, liveGeos); for (const m of liveMats) texturesOf(m, live);
    for (const t of [scene.background, scene.environment]) if ((t as THREE.Texture | null)?.isTexture) live.add(t as THREE.Texture);
    const sources = new Set([...live].map((t) => t.source));
    for (const m of this.mats) if (!liveMats.has(m)) { texturesOf(m, gone); if (!MaterialLibrary.owns(m)) m.dispose(); }
    for (const g of this.geos) if (!liveGeos.has(g)) g.dispose();
    let n = 0; for (const t of gone) if (!live.has(t) && !sources.has(t.source) && !(t as THREE.Texture & { isRenderTargetTexture?: boolean }).isRenderTargetTexture) { t.dispose(); n++; }
    this.mats.clear(); this.geos.clear(); return n;
  }
}

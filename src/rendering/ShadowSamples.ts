/**
 * Every version of the shadow shader, once. three.js draws all shadows with one shared material and builds a version of its
 * shader for whatever mix of plain, instanced and skinned, one-sided and two-sided, painted and not happens to come next, so
 * the version a level needs first in the middle of play depends on what the player knocks over. These eighteen specks, in this
 * order, ask for all of them behind the loading screen; the shared material keeps what it has built.
 */
import * as THREE from 'three';

export function shadowSamples(at: THREE.Vector3): { group: THREE.Group; dispose(): void } {
  const group = new THREE.Group(), geo = new THREE.BoxGeometry(0.01, 0.01, 0.01), n = geo.getAttribute('position').count;
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Float32Array.from({ length: n * 4 }, (_, i) => (i % 4 ? 0 : 1)), 4));
  const mats: THREE.Material[] = [], skeletons: THREE.Skeleton[] = [], many: THREE.InstancedMesh[] = [];
  const map = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); map.needsUpdate = true;
  for (const side of [THREE.FrontSide, THREE.DoubleSide, THREE.BackSide] as THREE.Side[]) for (const paint of [null, map]) {
    const mat = new THREE.MeshBasicMaterial({ side, map: paint }); mats.push(mat);
    const plain = new THREE.Mesh(geo, mat), inst = new THREE.InstancedMesh(geo, mat, 1), bone = new THREE.Bone(), skinned = new THREE.SkinnedMesh(geo, mat), skeleton = new THREE.Skeleton([bone]);
    inst.setMatrixAt(0, new THREE.Matrix4()); many.push(inst); skinned.add(bone); skinned.bind(skeleton); skeletons.push(skeleton);
    // Each differs in kind from the one before it: that is what makes three.js look the version up again.
    for (const o of [plain, inst, skinned]) { o.castShadow = true; group.add(o); }
  }
  group.position.copy(at); group.updateMatrixWorld(true);
  return { group, dispose: () => { group.removeFromParent(); geo.dispose(); map.dispose(); for (const m of mats) m.dispose(); for (const s of skeletons) s.dispose(); for (const i of many) i.dispose(); } };
}

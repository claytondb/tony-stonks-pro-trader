/**
 * RigBatch — draw a jointed character in one call per MATERIAL instead of one per part.
 *
 * The rider, the chair and the officers are chains of rigid parts: a mesh per material per joint. That
 * is a pleasant way to build and pose a low-poly figure and an expensive way to draw one, because
 * every mesh is drawn three to four times a frame (shadow map, AO prepass, main pass). The rider on
 * his chair was 48 meshes and about 190 draw calls, close to half of everything on screen, and each
 * officer in a chase another 76.
 *
 * Nothing about the look or the animation changes. Each part's vertices are bound, rigidly and to
 * one bone only, to the joint it already hangs from, and all parts sharing a material become one
 * SkinnedMesh. The joints keep being posed by whoever posed them before; the original meshes stay in
 * the tree, hidden, for code that measures them.
 */
import * as THREE from 'three';

export interface RigBatch {
  /** The merged meshes. Add it anywhere under the same scene: placement comes from the joints. */
  root: THREE.Group;
  dispose(): void;
}

export interface RigBatchOptions {
  /** Local bounding sphere, if `root` will be parented so that it is meaningful. Omit = never culled. */
  bounds?: THREE.Sphere;
}

const layoutOf = (g: THREE.BufferGeometry) =>
  Object.keys(g.attributes).sort().map((k) => `${k}${g.attributes[k].itemSize}`).join(',');

export function batchRig(source: THREE.Object3D, opts: RigBatchOptions = {}): RigBatch {
  const root = new THREE.Group();
  root.name = `${source.name || 'rig'}_batch`;

  const joints: THREE.Object3D[] = [];
  const jointIndex = new Map<THREE.Object3D, number>();
  const buckets = new Map<string, { material: THREE.Material; parts: THREE.Mesh[] }>();
  source.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.visible || (m as THREE.SkinnedMesh).isSkinnedMesh || Array.isArray(m.material)) return;
    if (m.material.transparent || m.children.length > 0 || !m.parent) return;   // contact shadows etc. keep their own draw
    const key = `${m.material.uuid}|${layoutOf(m.geometry)}|${m.castShadow}|${m.receiveShadow}`;
    const b = buckets.get(key) ?? { material: m.material, parts: [] };
    b.parts.push(m);
    buckets.set(key, b);
    if (!jointIndex.has(m.parent)) { jointIndex.set(m.parent, joints.length); joints.push(m.parent); }
  });

  // Identity inverses: vertices are stored in their JOINT's space, so a joint's world matrix is the
  // whole of its skinning matrix.
  const hidden: THREE.Mesh[] = [];
  const skeleton = new THREE.Skeleton(joints as THREE.Bone[], joints.map(() => new THREE.Matrix4()));

  for (const { material, parts } of buckets.values()) {
    let count = 0;
    const flat = parts.map((p) => { const g = p.geometry.index ? p.geometry.toNonIndexed() : p.geometry; count += g.attributes.position.count; return g; });
    const geo = new THREE.BufferGeometry();
    const names = Object.keys(flat[0].attributes);
    const out: Record<string, Float32Array> = {};
    for (const n of names) out[n] = new Float32Array(count * flat[0].attributes[n].itemSize);
    const skinIndex = new Uint16Array(count * 4), skinWeight = new Float32Array(count * 4);
    const v = new THREE.Vector3(), nm = new THREE.Matrix3();
    let at = 0;
    parts.forEach((p, k) => {
      const g = flat[k], n = g.attributes.position.count, joint = jointIndex.get(p.parent!)!;
      p.updateMatrix();
      nm.getNormalMatrix(p.matrix);
      for (const name of names) {
        const a = g.attributes[name], size = a.itemSize;
        for (let i = 0; i < n; i++) {
          if (name === 'position') { v.fromBufferAttribute(a, i).applyMatrix4(p.matrix); out[name].set([v.x, v.y, v.z], (at + i) * 3); }
          else if (name === 'normal') { v.fromBufferAttribute(a, i).applyMatrix3(nm).normalize(); out[name].set([v.x, v.y, v.z], (at + i) * 3); }
          else for (let c = 0; c < size; c++) out[name][(at + i) * size + c] = a.getComponent(i, c);
        }
      }
      for (let i = 0; i < n; i++) { skinIndex[(at + i) * 4] = joint; skinWeight[(at + i) * 4] = 1; }
      at += n;
      if (g !== p.geometry) g.dispose();
      p.visible = false;
      hidden.push(p);
    });
    for (const n of names) geo.setAttribute(n, new THREE.BufferAttribute(out[n], flat[0].attributes[n].itemSize));
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));

    const mesh = new THREE.SkinnedMesh(geo, material);
    mesh.name = `${root.name}_${root.children.length}`;
    mesh.castShadow = parts[0].castShadow;
    mesh.receiveShadow = parts[0].receiveShadow;
    mesh.bind(skeleton, new THREE.Matrix4());
    if (opts.bounds) mesh.boundingSphere = opts.bounds.clone(); else mesh.frustumCulled = false;
    root.add(mesh);
  }

  return {
    root,
    dispose() {
      root.removeFromParent();
      for (const m of root.children) (m as THREE.SkinnedMesh).geometry.dispose();
      skeleton.dispose();
      for (const p of hidden) p.visible = true;   // so the rig can be batched again
    },
  };
}

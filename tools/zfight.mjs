#!/usr/bin/env node
/**
 * Z-FIGHT — two surfaces in exactly the same place flicker through one another as the camera moves. Finds them in every level by
 * arithmetic, not by eye: triangles facing the same way, on the same plane to within a millimetre, that overlap by more than a hand's breadth.
 * What it still lists in these levels cannot be seen: the tops of ceilings, the underside of the house. Decals that are told to sit on top (polygonOffset) or that write no depth are not a fight.   node tools/zfight.mjs [LEVEL...] [--verbose]
 */
import { openGame } from './lib-page.mjs';
const V = process.argv.includes('--verbose'), only = process.argv.slice(2).filter((a, i, l) => !a.startsWith('--') && l[i - 1] !== '--shots');
const LEVELS = only.length ? only : ['ch1_office', 'ch1_garage', 'ch2_downtown', 'story_2_stairwell', 'story_3_lobby', 'story_4_highway', 'story_5_home', 'story_6_forest', 'story_7_trainyard', 'story_8_rooftops', 'story_9_finale'];
const sh = process.argv.indexOf('--shots'), S = sh < 0 ? null : process.argv[sh + 1]; let bad = 0, all = [];
for (const id of LEVELS) {
  const { page, errors, close } = await openGame({ level: id, width: S ? 480 : 160, height: S ? 270 : 90 });      // one level a page: this machine has not the memory for eleven
  const r = await page.evaluate((id) => {
    const H = window.__H, g = H.g, V3 = H.V; H.releaseAll(); if (g.currentLevelId !== id) g.loadLevel(id); g.isRunning = false; g.police?.clear?.(); H.step(5); H.renderFrame(); H.renderFrame();
    const NEAR = 0.0008, AREA = 0.02, hero = new Set(); g.raycasterCtor ??= window.__three.Raycaster; for (const o of [g.chair, g.paperStorm?.mesh, g.motes?.points, g.landingMarker?.mesh]) o?.traverse?.((q) => hero.add(q));
    const buckets = new Map(), a = new V3(), b = new V3(), c = new V3(), n = new V3(), e1 = new V3(), e2 = new V3(); let tris = 0;
    g.scene.updateMatrixWorld(true);
    g.scene.traverse((o) => { if (!o.isMesh || !o.visible || hero.has(o) || o.isSkinnedMesh || o.isInstancedMesh || /sky|cloud|rig|rider|pickup|letter|marker|leaves|timber/i.test(`${o.name} ${o.material?.name}`)) return;
      for (let p = o.parent; p; p = p.parent) if (!p.visible) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material]; const geo = o.geometry, P = geo.getAttribute('position'), ix = geo.index; if (!P) return;
      const groups = mats.length > 1 && geo.groups.length ? geo.groups : [{ start: 0, count: ix ? ix.count : P.count, materialIndex: 0 }];
      for (const gr of groups) { const m = mats[gr.materialIndex ?? 0]; if (!m || m.polygonOffset || m.depthWrite === false || m.visible === false || m.transparent && m.opacity < 0.05) continue;
        for (let i = gr.start; i + 2 < gr.start + gr.count; i += 3) { const [x, y, z] = ix ? [ix.getX(i), ix.getX(i + 1), ix.getX(i + 2)] : [i, i + 1, i + 2];
          a.fromBufferAttribute(P, x).applyMatrix4(o.matrixWorld); b.fromBufferAttribute(P, y).applyMatrix4(o.matrixWorld); c.fromBufferAttribute(P, z).applyMatrix4(o.matrixWorld); n.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a)); const L = n.length(); if (L < 0.01) continue; n.divideScalar(L); tris++;
          const d = n.dot(a), k0 = `${Math.round(n.x * 60)},${Math.round(n.y * 60)},${Math.round(n.z * 60)}`, t = { p: [a.clone(), b.clone(), c.clone()], n: n.clone(), d, area: L / 2, m: m.uuid, name: m.name || m.type, side: m.side, col: m.color?.getHexString?.() };
          for (const q of [Math.floor(d / 0.01), Math.floor(d / 0.01 + 0.5)]) { const k = `${k0}|${q}|${Math.floor(d / 0.01) === q ? 0 : 1}`; let l = buckets.get(k); if (!l) buckets.set(k, (l = [])); l.push(t); } } } });
    // Overlap of two triangles on one plane, by clipping one with the other.
    const clip = (T, U) => { const nn = T.n, ax = Math.abs(nn.y) > 0.7 ? [1, 0, 0] : [0, 1, 0], u = new V3(...ax).addScaledVector(nn, -new V3(...ax).dot(nn)).normalize(), v = new V3().crossVectors(nn, u), pj = (t) => t.p.map((q) => [q.dot(u), q.dot(v)]); let S = pj(T); const C = pj(U); let sgn = 0; for (let i = 0; i < 3; i++) { const [p, q] = [C[i], C[(i + 1) % 3]]; sgn += p[0] * q[1] - q[0] * p[1]; }
      for (let i = 0; i < 3 && S.length; i++) { const p = C[i], q = C[(i + 1) % 3], side = (w) => ((q[0] - p[0]) * (w[1] - p[1]) - (q[1] - p[1]) * (w[0] - p[0])) * (sgn > 0 ? 1 : -1), out = []; for (let j = 0; j < S.length; j++) { const s = S[j], e = S[(j + 1) % S.length], ds = side(s), de = side(e); if (ds >= 0) out.push(s); if ((ds >= 0) !== (de >= 0)) { const f = ds / (ds - de); out.push([s[0] + (e[0] - s[0]) * f, s[1] + (e[1] - s[1]) * f]); } } S = out; }
      let A = 0, cx = 0, cy = 0; for (let i = 0; i < S.length; i++) { const p = S[i], q = S[(i + 1) % S.length]; A += p[0] * q[1] - q[0] * p[1]; cx += p[0]; cy += p[1]; } if (!S.length) return null; cx /= S.length; cy /= S.length; const o = new V3().addScaledVector(u, cx).addScaledVector(v, cy).addScaledVector(nn, T.d); return { area: Math.abs(A) / 2, at: [o.x, o.y, o.z] }; };
    const hits = new Map(); let looked = 0;
    for (const l of buckets.values()) { if (l.length < 2) continue; const box = l.map((t) => { const lo = t.p[0].clone(), hi = t.p[0].clone(); for (const q of t.p) { lo.min(q); hi.max(q); } return [lo, hi]; }), order = l.map((_, i) => i).sort((i, j) => box[i][0].x - box[j][0].x || box[i][0].z - box[j][0].z);
      for (let x = 0; x < order.length; x++) { const i = order[x], T = l[i]; for (let y = x + 1; y < order.length; y++) { const j = order[y], U = l[j]; if (box[j][0].x > box[i][1].x + 1e-3) break; if (T.m === U.m) continue; if (Math.abs(T.d - U.d) > NEAR || T.n.dot(U.n) < 0.9995) continue; if (box[j][0].z > box[i][1].z || box[j][1].z < box[i][0].z || box[j][0].y > box[i][1].y + 0.003 || box[j][1].y < box[i][0].y - 0.003) continue; if (looked++ > 4e6) break; const h = clip(T, U); if (!h || h.area < AREA) continue;
        const k = `${T.name}#${T.col} / ${U.name}#${U.col} @ ${h.at.map((q) => Math.round(q / 2) * 2).join(',')}`; const e = hits.get(k) ?? { area: 0, at: h.at.map((q) => +q.toFixed(2)), n: [T.n.x, T.n.y, T.n.z].map((q) => +q.toFixed(1)), gap: 0 }; e.area += h.area; e.gap = Math.max(e.gap, Math.abs(T.d - U.d)); hits.set(k, e); } } }
    // Could anybody see it? Not with something laid over it, not underneath at floor level, not inside a wall: from in front, some way must be open.
    const meshes = []; g.scene.traverse((o) => { if (o.isMesh && o.visible && !o.isSkinnedMesh && !hero.has(o) && o.material?.depthWrite !== false && !/sky|cloud|rig|rider|pickup|letter|marker/i.test(o.name)) { let p = o.parent, v = true; for (; p; p = p.parent) if (!p.visible) v = false; if (v) meshes.push(o); } });
    // Looked at from where the eye would be: a ceiling hung under a slab is in the way of anybody below, though not of a ray coming down through its back.
    const rc = new g.raycasterCtor(), open = (at, dir, far) => { rc.set(at.clone().addScaledVector(dir, far), dir.clone().negate()); rc.near = 0; rc.far = far - 0.01; const h = rc.intersectObjects(meshes, false).filter((q) => !(q.object.material?.transparent)); return !h.length; };
    for (const [k, e] of hits) { const n = new V3(...e.n).normalize(), at = new V3(...e.at).addScaledVector(n, 0.006); if (n.y < -0.5 && at.y < 1.2) { hits.delete(k); continue; } if (!open(at, n, 0.12)) { hits.delete(k); continue; }
      const t = Math.abs(n.y) > 0.8 ? new V3(1, 0, 0) : new V3(0, 1, 0), u = new V3().crossVectors(n, t).normalize(), v = new V3().crossVectors(n, u); let free = 0; for (const [p, q] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, -0.7]]) if (open(at, n.clone().addScaledVector(u, p).addScaledVector(v, q).normalize(), 2.2)) free++; if (free < 2) hits.delete(k); }
    return { tris, hits: [...hits.entries()].map(([k, e]) => ({ k, ...e })).sort((p, q) => q.area - p.area) };
  }, id);
  const seen = r.hits.filter((h) => h.area > 0.05); if (seen.length) bad++;
  console.log(`${seen.length ? 'FAIL' : 'PASS'}  ${id}: ${r.tris} triangles, ${seen.length} places where two surfaces share a plane`);
  for (const h of seen.slice(0, V ? 60 : 8)) console.log(`        ${h.area.toFixed(2)} m² at ${h.at.join(', ')} facing ${h.n.join(',')}  ${h.k.split(' @')[0]}`);
  if (S) for (const [i, h] of seen.slice(0, 6).entries()) { await page.evaluate(([at, n]) => { const H = window.__H, g = H.g, c = g.camera, V3 = H.V, N = new V3(...n).normalize(), A = new V3(...at), side = Math.abs(N.y) > 0.8 ? new V3(0.8, 0, 0.6) : new V3(0, 0.35, 0).addScaledVector(new V3(-N.z, 0, N.x), 0.5); document.querySelector('#ui-overlay').style.display = 'none'; const cc = g.cameraController, up = cc.update; cc.update = () => {}; g.chair.visible = false; for (let k = 0; k < 4; k++) { c.position.copy(A).addScaledVector(N, 2.2).addScaledVector(side, 1.8); c.lookAt(A); c.updateMatrixWorld(); H.renderFrame(); } cc.update = up; }, [h.at, h.n]); await page.screenshot({ path: `${S}/${id}-${i}.png` }); }
  all.push(...errors); await close();
}
if (all.length) { bad++; console.log(all.slice(0, 2)); } process.exit(bad ? 1 : 0);

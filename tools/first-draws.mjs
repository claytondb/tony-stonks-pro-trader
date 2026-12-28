#!/usr/bin/env node
/**
 * FIRST DRAWS — nothing may reach the graphics card for the first time while someone is playing.
 *   node tools/first-draws.mjs [--levels ch1_office,ch1_garage,ch2_downtown]
 * Direct3D finishes building a shader on its first real draw, so a thing that Game.prepare() skipped, or drew empty, is a
 * hitch of up to two seconds the first time it appears. This notes every shader, target and vertex layout drawn while a
 * level is made ready, then rides, grinds, falls, takes a ramp, gets chased and breaks things, and fails on any newcomer.
 */
import { openGame } from './lib-page.mjs';
const i = process.argv.indexOf('--levels'), LEVELS = (i < 0 ? 'ch1_office,ch1_garage,ch2_downtown' : process.argv[i + 1]).split(',');
const { page, errors, close } = await openGame({ width: 160, height: 90 }); let bad = 0;
await page.evaluate(() => {
  const g = window.__H.g, R = g.renderer, gl = R.getContext(), W = (window.__W = { drew: 0, when: '', known: new Map(), out: [] });
  for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const o = gl[n].bind(gl); gl[n] = (...a) => { if ((n.startsWith('drawElements') ? a[1] : a[2]) > 0 && (n === 'drawElementsInstanced' ? a[4] : n === 'drawArraysInstanced' ? a[3] : 1) > 0) W.drew++; return o(...a); }; }
  const rb = R.renderBufferDirect.bind(R);
  R.renderBufferDirect = (cam, scene, geo, mat, obj, group) => {
    const b = W.drew; rb(cam, scene, geo, mat, obj, group); if (W.drew === b) return; const rt = R.getRenderTarget();
    const key = [R.properties.get(mat)?.currentProgram?.id, rt ? `${rt.width}x${rt.height} ${rt.samples} ${rt.texture?.type}` : 'canvas', Object.keys(geo.attributes).sort(), !!obj.isInstancedMesh, mat.blending, mat.side].join('|');
    if (!W.known.has(key)) { W.known.set(key, 1); if (W.when) W.out.push(`${W.when}: ${obj.name || obj.parent?.name || obj.type} (${mat.name || mat.type})`); }
  };
});
for (const level of LEVELS) {
  const out = await page.evaluate(async (level) => {
    const H = window.__H, g = H.g, W = window.__W; W.when = ''; W.out = []; g.loadLevel(level); g.isRunning = false; await g.prepare();
    const go = (name, n, every) => { W.when = name; for (let k = 0; k < n; k++) { H.step(1); if (k % every === 0) H.renderFrame(); } H.releaseAll(); g.bailRecovery = 0; }, s = H.pos(), at = [s.x, s.y, s.z, H.yaw()];
    go('standing', 6, 2); H.down('KeyW'); go('riding', 60, 6); H.down('KeyW'); H.down('Space'); H.step(20); H.up('Space'); H.step(5); H.down('KeyA'); H.down('KeyQ'); go('flip', 40, 4);
    const r = [...g.grindSystem.getRails()].filter((q) => q.length > 3).sort((a, b) => a.height - b.height)[0];
    if (r) { const d = r.direction, y = Math.atan2(d.x, d.z); H.place(r.start.x + d.x, r.start.y + 0.5, r.start.z + d.z, y, 9); g.playerState.isGrounded = false; g.playerState.isAirborne = true; H.step(1); H.down('KeyE'); go('grind', 40, 4); }
    H.place(...at, 6); H.step(10); g.lastBailTime = -9; g.bail('landing'); go('fall', 50, 5);
    H.place(at[0], at[1] + 4, at[2], at[3], 3); g.vertAir = true; go('ramp air', 20, 4); g.vertAir = false;
    for (const p of (g.destructibles?.props ?? []).slice(0, 6)) { const q = p.mesh?.position ?? p.position ?? p.pos; if (q) { H.place(q.x - 1.5, 0.8, q.z, Math.PI / 2, 11); go('smash', 16, 4); } }
    H.place(...at, 0); const o = g.police?.officers?.[0]; if (o) { o.pos?.set?.(at[0] + 3, o.pos.y, at[2] + 3); go('chased', 60, 6); }
    W.when = 'special'; g.landingParticles?.trickPop?.(g.chair.position, 1); g.landingParticles?.bailFlash?.(g.chair.position); g.speedLines?.setIntensity?.(1); go('special', 12, 2);
    const made = W.known.size, late = [...W.out]; W.when = ''; return { made, late };
  }, level);
  console.log(`${level.padEnd(14)} ${out.made} made ready, ${out.late.length} late`); for (const l of out.late) console.log('   ' + l); bad += out.late.length;
}
if (errors.length) console.log(errors.slice(0, 3)); await close(); console.log(bad ? 'FAIL: these would hitch in play' : 'PASS'); process.exit(bad ? 1 : 0);

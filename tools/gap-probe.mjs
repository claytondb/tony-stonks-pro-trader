#!/usr/bin/env node
/**
 * GAP PROBE — is every named gap in the checklist actually clearable, and how forgivingly?
 *
 *   node tools/gap-probe.mjs [--verbose]
 *
 * For each gap the chair is lined up on its feature at 5 speeds x 5 lateral offsets, ridden with real
 * keys (W held, no tricks), and the game's own matchGap decides. A gap that only fires from one
 * spot at one speed is a gap the player will swear is broken; the rate says how honest it is.
 */
import { openGame } from './lib-page.mjs';
const V = process.argv.includes('--verbose');
const { page, errors, close } = await openGame();
const rows = await page.evaluate(() => {
  const H = window.__H, g = H.g, PI = Math.PI; g.police?.reset(); g.police = null; H.step(30);
  const G = Object.fromEntries(g.goals.gaps.map((x) => [x.id, x]));
  const runs = [];
  const add = (id, x, y, z, dir, L, extra = {}) => { if (G[id]) runs.push({ id, x, y, z, dir, L, ...extra }); };
  for (const id of Object.keys(G)) { const f = G[id].from;
    if (id.startsWith('kicker_air')) { const t = G[id].to; add(id, f[0], 0, f[2], Math.atan2(t[0] - f[0], t[2] - f[2]), 5); }
    if (id.startsWith('qp_air')) add(id, f[0], 0, -21, PI, 6);
if (id === 'qp_transfer') {   // from a metre and a half inside the near edge: straight up, or with 15 degrees of lean
      add(id, f[0] + 2.9, 0, -21, PI, 6, { drift: 'KeyA', note: 'straight, hold A' }); add(id, f[0] + 2.4, 0, -21, PI - 0.26, 6, { drift: 'KeyA', note: '15 deg, hold A' }); add(id, f[0] + 2.4, 0, -21, PI - 0.26, 6, { note: '15 deg, no steering' }); }
    if (id.startsWith('mezz')) add(id, f[0], 4.2, 9.4, PI, 5); }
  add('pool_drop_in', 33.0, 2.4, -3.5, PI / 2, 5, { y0: null });
  add('deep_end_air', 41, 0, -13.6, PI, 7); add('duct_air_n', -41, 0, 12.4, 0, 7); add('duct_air_s', -41, 0, -18.4, PI, 7);
  const out = [];
  let hit = null; const o = g.goals.notifyGap.bind(g.goals); g.goals.notifyGap = (id, ...r) => { hit = hit ?? id; return o(id, ...r); };
  for (const r of runs) { const res = []; let n = 0, ok = 0;
    for (const sp of [6, 8, 10, 12, 14]) for (const off of [-1, -0.5, 0, 0.5, 1]) {
      const sx = r.x - Math.sin(r.dir) * r.L + Math.cos(r.dir) * off, sz = r.z - Math.cos(r.dir) * r.L - Math.sin(r.dir) * off;
      const gd = g.physics.raycastGround(new H.V(sx, r.y + 1.0, sz), 4); const y = gd ? gd.point.y : r.y;
      H.clear(); H.place(sx, y + 0.72, sz, r.dir, sp); H.step(1); H.down('KeyW'); hit = null; let air = 0, tk = null, ld = null, max = 0, wasAir = false;
      for (let i = 0; i < 210 && !hit; i++) { H.step(); const p = H.pos(), a = !g.playerState.isGrounded; if (a && !wasAir) tk = [g.takeoffPos.x, g.takeoffPos.y, g.takeoffPos.z]; if (r.drift && a && air === 4) H.down(r.drift); if (a) { air++; max = Math.max(max, p.y); } if (!a && wasAir && air > 18 && !ld) { ld = [p.x, p.y, p.z]; H.up('KeyW'); } if (!a) air = 0; wasAir = a; if (ld && i % 3 === 0 && !a) break; }
      H.releaseAll(); n++; if (hit === r.id) ok++; const f = (v) => v ? v.map((q) => +q.toFixed(1)).join(',') : '-'; res.push(`${sp}m/s off ${off}: ${hit ?? 'MISS'} off@${f(tk)} land@${f(ld)} top ${max.toFixed(1)}`);
    }
    out.push({ id: r.id, name: G[r.id].name + (r.note ? ` (${r.note})` : ''), rate: ok / n, res });
  }
  return out;
});
for (const r of rows) { console.log(`${(r.rate * 100).toFixed(0).padStart(4)}%  ${r.id.padEnd(14)} ${r.name}`); if (V) for (const l of r.res) console.log('        ' + l); }
if (errors.length) console.log('PAGE ERRORS', errors);
await close();

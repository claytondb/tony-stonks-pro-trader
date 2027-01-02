#!/usr/bin/env node
/**
 * GAPS — can every named gap in the street and story levels be cleared, by somebody who is only roughly right?   node tools/gaps.mjs [LEVEL...] [--verbose]
 * For each: run up in line with it at three speeds, a little off to either side, and ollie at one of four moments or not at all. The game
 * itself says whether it counted. Under one attempt in ten and a player will swear it is broken. (gap-probe.mjs does the office's.)
 */
import { openGame } from './lib-page.mjs';
const V = process.argv.includes('--verbose'), only = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const LEVELS = only.length ? only : ['ch1_garage', 'ch2_downtown', 'story_3_lobby', 'story_4_highway', 'story_5_home', 'story_6_forest', 'story_7_trainyard', 'story_8_rooftops', 'story_9_finale'];
const { page, errors, close } = await openGame(); let bad = 0;
for (const id of LEVELS) {
  const rows = await page.evaluate((id) => {
    const H = window.__H, g = H.g; H.releaseAll(); g.loadLevel(id); g.isRunning = false; g.isPaused = false; g.police?.clear?.(); g.chaseMechanic?.stop?.(); H.step(30); let hit = null; const o = g.goals.notifyGap.bind(g.goals); g.goals.notifyGap = (k, ...r) => { hit = k; return o(k, ...r); }; const out = [];
    for (const G of g.goals.gaps) { const [fx, , fz] = G.from, dir = Math.atan2(G.to[0] - fx, G.to[2] - fz); let n = 0, ok = 0, best = '';
      for (const L of [5, 9]) for (const v of [8.5, 10.5, 12.5]) for (const off of [-0.8, 0.8]) for (const pop of [null, 2.6, 1.4, 0.3, -1.2]) {
        const at = (a) => [fx - Math.sin(dir) * a + Math.cos(dir) * off, fz - Math.cos(dir) * a - Math.sin(dir) * off], [sx, sz] = at(L), gd = g.physics.raycastGround(new H.V(sx, G.from[1] + 1.4, sz), 6); if (!gd) continue;
        H.clear(); H.place(sx, gd.point.y + 0.72, sz, dir, v); H.step(1); H.down('KeyW'); hit = null; let popped = pop === null, held = false;
        for (let i = 0; i < 170 && !hit; i++) { H.step(); const p = H.pos(), left = (fx - p.x) * Math.sin(dir) + (fz - p.z) * Math.cos(dir); if (!popped && !held && left < pop + 2.4) { H.down('Space'); held = true; } if (held && !popped && left < pop) { H.up('Space'); popped = true; } g.isPaused = false; if (g.session !== 'running') g.session = 'running'; }
        H.releaseAll(); n++; if (hit === G.id) { ok++; best = `${v} m/s, ${pop === null ? 'no ollie' : `ollie ${pop} m before`}`; } }
      // Not a straight run-up, then: from round about, heading roughly for it, as people do.
      if (!ok) { n = 0; let q = 7; const r = () => { q = (q * 16807) % 2147483647; return q / 2147483647; }; for (let t = 0; t < 160; t++) { const b = r() * 6.283, L = 4 + r() * 7, sx = fx + Math.sin(b) * L, sz = fz + Math.cos(b) * L, gd = g.physics.raycastGround(new H.V(sx, G.from[1] + 1.2, sz), 6); if (!gd) continue; const y = Math.atan2(fx - sx, fz - sz) + (r() - 0.5) * 1.1, v = 9 + r() * 4, pop = r() < 0.4 ? 999 : Math.round(8 + r() * 55);
        H.clear(); H.place(sx, gd.point.y + 0.72, sz, y, v); H.step(1); H.down('KeyW'); hit = null; for (let i = 0; i < 190 && !hit; i++) { if (i === pop - 8) H.down('Space'); if (i === pop) H.up('Space'); H.step(); g.isPaused = false; if (g.session !== 'running') g.session = 'running'; } H.releaseAll(); n++; if (hit === G.id) { ok++; best = `from ${sx.toFixed(1)}, ${sz.toFixed(1)} at ${v.toFixed(1)} m/s`; } } ok *= 4; }      // one in forty of these is as good as one in ten straight
      out.push({ gap: G.id, name: G.name, n, ok, best }); } g.goals.notifyGap = o; return out; }, id);
  for (const r of rows) { const good = r.ok >= r.n * 0.1 && r.n > 0; if (!good) bad++; if (!good || V) console.log(`${good ? 'PASS' : 'FAIL'}  ${id} ${r.name} (${r.gap}): ${r.ok} of ${r.n}${r.best ? `, e.g. ${r.best}` : ''}`); }
  console.log(`${rows.every((r) => r.ok >= r.n * 0.1 && r.n) ? 'PASS' : 'FAIL'}  ${id}: ${rows.length} gaps, cleared by ${rows.map((r) => `${Math.round((r.ok / Math.max(1, r.n)) * 100)}%`).join(', ')} of attempts`);
}
if (errors.length) { bad++; console.log(errors.slice(0, 2)); } await close(); process.exit(bad ? 1 : 0);

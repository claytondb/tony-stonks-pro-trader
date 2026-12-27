#!/usr/bin/env node
/**
 * POLICE — is security a readable threat? Runs three players and reports what happened to each.
 *   standing still / dawdling at ~3 m/s   -> should be arrested, a few seconds after being spotted
 *   skating normally (swerving, W held)    -> should almost never be arrested
 * Also prints the wanted meter over time: it should climb one star at a time.
 */
import { openGame } from './lib-page.mjs';
const { page, errors, close } = await openGame();
const r = await page.evaluate(() => {
  const H = window.__H, g = H.g; const out = {};
  const Z = { still: () => {}, dawdle: (i) => { const v = H.vel(), s = Math.hypot(v.x, v.z); if (s < 2.6) H.down('KeyW'); else H.up('KeyW'); if (i % 240 < 50) H.down('KeyA'); else H.up('KeyA'); }, skate: (i) => { H.down('KeyW'); const k = Math.floor(i / 50) % 4; if (k === 0) H.down('KeyA'); else H.up('KeyA'); if (k === 2) H.down('KeyD'); else H.up('KeyD'); } };
  for (const [n, f] of Object.entries(Z)) {
    H.clear(); H.place(0, 0.72, -12, 0.6, 0); g.spawnPolice(new H.V(0, 0, -8)); H.step(5);
    let bust = [], bowl = 0, stars = [], last = -1, t = 0; const off = g.police.on((e) => { if (e.type === 'caught') bust.push(+t.toFixed(1)); if (e.type === 'stunned') bowl++; });
    for (let i = 0; i < 3600; i++) { t = i / 60; f(i); H.step(); const s = g.hud.wantedStars; if (s !== last) { stars.push(`${t.toFixed(1)}s:${s}`); last = s; } }
    off?.(); H.releaseAll(); out[n] = { arrestsAt: bust, bowledPerMin: bowl, stars: stars.slice(0, 24).join(' ') };
  }
  return out;
});
for (const [k, v] of Object.entries(r)) console.log(k.padEnd(8), `arrests ${v.arrestsAt.length} at [${v.arrestsAt}]  officers bowled ${v.bowledPerMin}/min\n         stars ${v.stars}`);
if (errors.length) console.log('PAGE ERRORS', errors);
await close();

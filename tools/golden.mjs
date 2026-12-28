#!/usr/bin/env node
/**
 * GOLDEN AREAS — the visual audit's fixed viewpoints (VISUAL_REALISM_RUBRIC.md, section 9): five areas, each from a
 * riding position, from close to something people look at, and facing its main light. Same places every time.
 *   node tools/golden.mjs --out DIR [--only atrium-1,pool-2] [--w 1600 --h 900]
 * Prints, per picture, how much is blown out (all channels over 245) and crushed (all under 8), HUD excluded.
 */
import { openGame } from './lib-page.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
const arg = (n, d = null) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const OUT = arg('out', 'shots/golden'), ONLY = arg('only')?.split(','); mkdirSync(OUT, { recursive: true });
const PI = Math.PI;
/** n, level, [x, y, z, heading], speed, ticks held forward first. */
export const GOLDEN = [
  ['atrium-1-ramps', 'ch1_office', [-7, 0.75, -4, 2.75], 11, 14], ['atrium-2-to-sun', 'ch1_office', [-6, 0.75, -10, 1.35], 9, 14], ['atrium-3-table', 'ch1_office', [2, 0.75, 6, 2.6], 9, 14], ['atrium-4-under-deck', 'ch1_office', [12, 0.75, 12, -1.9], 6, 14],
  ['pool-1-deck', 'ch1_office', [41, 3.15, 11.8, PI], 0, 30], ['pool-2-to-glass', 'ch1_office', [36, 3.15, 9.5, 2.0], 5, 12], ['pool-3-corridor', 'ch1_office', [14, 0.75, -3.5, PI / 2], 10, 24],
  ['server-1-aisle', 'ch1_office', [-41, 0.75, 8, PI], 8, 15], ['server-2-outer', 'ch1_office', [-35.5, 0.75, -2, PI], 6, 10], ['server-3-door', 'ch1_office', [-14, 0.75, -3.5, -PI / 2], 9, 20],
  ['garage-1-spawn', 'ch1_garage', null, 0, 50], ['garage-2-back', 'ch1_garage', 'turn', 0, 50],
  ['downtown-1-spawn', 'ch2_downtown', null, 0, 50], ['downtown-2-back', 'ch2_downtown', 'turn', 0, 50],
];
const { page, errors, close } = await openGame({ width: +arg('w', 1600), height: +arg('h', 900) });
const log = [];
for (const [n, level, p, v, f] of GOLDEN) {
  if (ONLY && !ONLY.includes(n)) continue;
  await page.evaluate(async ([level, p, v, f]) => { const H = window.__H, g = H.g; if (g.currentLevelId !== level) { g.loadLevel(level); g.isRunning = false; } await g.lightReady; H.releaseAll(); H.step(20); g.police?.clear?.();
    if (Array.isArray(p)) { H.place(...p, 0); H.step(60); H.place(...p, v); } else { const q = H.pos(), yaw = H.yaw() + (p === 'turn' ? Math.PI : 0); H.place(q.x, q.y, q.z, yaw, 0); H.step(60); }
    if (v || !Array.isArray(p)) H.down('KeyW'); H.step(f); H.releaseAll(); for (let i = 0; i < 6; i++) H.renderFrame(); }, [level, p, v, f]);
  const file = `${OUT}/${n}.jpg`; await page.screenshot({ path: file, type: 'jpeg', quality: 92 });
  const s = await page.evaluate(() => { const c = document.createElement('canvas'), src = document.querySelector('#game-canvas'); c.width = 480; c.height = 270; const g = c.getContext('2d'); window.__H.renderFrame(); g.drawImage(src, 0, 0, 480, 270); const d = g.getImageData(0, 0, 480, 270).data; let hi = 0, lo = 0, sum = 0; for (let i = 0; i < d.length; i += 4) { const a = d[i], b = d[i + 1], e = d[i + 2]; if (a > 245 && b > 245 && e > 245) hi++; if (a < 8 && b < 8 && e < 8) lo++; sum += 0.2126 * a + 0.7152 * b + 0.0722 * e; } const N = d.length / 4; return { blown: +(100 * hi / N).toFixed(2), crushed: +(100 * lo / N).toFixed(2), mean: Math.round(sum / N) }; });
  log.push({ n, ...s }); console.log(n.padEnd(20), `blown ${s.blown}%  crushed ${s.crushed}%  mean ${s.mean}`);
}
writeFileSync(`${OUT}/golden.json`, JSON.stringify(log, null, 1)); if (errors.length) console.log(errors.slice(0, 4)); await close();

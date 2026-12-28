#!/usr/bin/env node
/**
 * MOVE STRIPS — the same moves that were filmed in THPS 1+2, filmed here: a strip of frames per move, HUD on, at a
 * fixed interval.   node tools/moves-shots.mjs --out DIR [--only flip,vert] [--every 5] [--w 640 --h 360]
 */
import { openGame } from './lib-page.mjs';
import { mkdirSync } from 'node:fs';
const arg = (n, d = null) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const out = arg('out', 'shots/moves'), only = arg('only')?.split(','), W = +arg('w', 640), HH = +arg('h', 360); mkdirSync(out, { recursive: true });
const LANE = [-2, 0.72, 14, Math.PI];
// Each: where to start, then [frame, what] with 'K' down / '-K' up, then which frames to keep.
const S = 'Space', MOVES = {
  roll: { at: LANE, v: 11, keys: [[0, 'KeyW']], from: 60, to: 61 },
  flip: { at: LANE, v: 11, keys: [[0, 'KeyW'], [40, S], [60, '-' + S], [63, 'KeyA'], [64, 'KeyQ'], [67, '-KeyQ'], [67, '-KeyA']], from: 52, to: 112 },
  grab: { at: LANE, v: 11, keys: [[0, 'KeyW'], [40, S], [60, '-' + S], [63, 'KeyD'], [64, 'KeyR'], [68, '-KeyD'], [86, '-KeyR']], from: 58, to: 108 },
  spin: { at: LANE, v: 11, keys: [[0, 'KeyW'], [40, S], [58, 'KeyC'], [60, '-' + S], [86, '-KeyC']], from: 58, to: 118 },
  bail: { at: LANE, v: 11, keys: [[0, 'KeyW'], [40, S], [60, '-' + S], [63, 'KeyR']], from: 84, to: 220, every: 9 },
  turn: { at: [0, 0.72, 0, 0], v: 11, keys: [[0, 'KeyW'], [10, 'KeyD'], [70, '-KeyD']], from: 8, to: 100, every: 8 },
  vert: { at: [6, 0.72, -10, Math.PI], v: 12, keys: [[0, 'KeyW'], [20, S], [62, '-' + S]], from: 44, to: 150, every: 6 },
  lip: { at: [6, 0.72, -10, Math.PI], v: 12, keys: [[0, 'KeyW'], [70, '-KeyW']], from: 60, to: 150, every: 8, lip: true },
  manual: { at: LANE, v: 11, keys: [[14, 'KeyW'], [17, '-KeyW'], [19, 'KeyS'], [22, '-KeyS']], from: 20, to: 110, every: 10 },
  grind: { rail: true, keys: [[1, 'KeyE'], [4, '-KeyE']], from: 0, to: 80, every: 7 },
};
const { page, errors, close } = await openGame({ width: W, height: HH });
for (const [name, m] of Object.entries(MOVES)) {
  if (only && !only.includes(name)) continue;
  await page.evaluate((m) => {
    const H = window.__H, g = H.g; g.police?.clear?.(); H.clear(); g.controls.resetTransientState(); g.score.resetCombo?.(); g.bailRecovery = 0; g.lastBailTime = -9;
    if (m.rail) { const r = [...g.grindSystem.getRails()].filter((q) => q.height < 1.6).sort((a, b) => b.length - a.length)[0], v = r.direction.clone(); v.y = 0; v.normalize(); H.step(60); H.place(r.start.x - v.x * 3, r.start.y + 0.2, r.start.z - v.z * 3, Math.atan2(v.x, v.z), 9); g.playerState.isGrounded = false; g.playerState.isAirborne = true; for (let i = 0; i < 40; i++) { H.step(1); H.renderFrame && i > 36; } H.place(r.start.x + v.x, r.start.y + 0.5, r.start.z + v.z, Math.atan2(v.x, v.z), 9); g.playerState.isGrounded = false; g.playerState.isAirborne = true; }
    else { H.place(m.at[0], m.at[1], m.at[2], m.at[3], 0); H.step(90); H.place(m.at[0], m.at[1], m.at[2], m.at[3], m.v); }
    window.__f = 0; for (let i = 0; i < 6; i++) H.renderFrame();
  }, m);
  const every = m.every ?? +arg('every', 5); let k = 0;
  for (let f = 0; f <= m.to; f++) {
    const keep = f >= m.from && (f - m.from) % every === 0;
    await page.evaluate(({ m, f, keep }) => { const H = window.__H, g = H.g; for (const [at, key] of m.keys) if (at === f) key[0] === '-' ? H.up(key.slice(1)) : H.down(key); if (m.lip && g.vertAir && !g.lipping) H.down('KeyE'); H.step(1); if (keep) { H.renderFrame(); H.renderFrame(); } }, { m, f, keep });
    if (keep) await page.screenshot({ path: `${out}/${name}-${String(k++).padStart(2, '0')}.png` });
  }
  await page.evaluate(() => window.__H.releaseAll()); console.log(name, k);
}
if (errors.length) console.log(errors.slice(0, 3)); await close();

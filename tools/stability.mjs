#!/usr/bin/env node
/**
 * IMAGE STABILITY — the audit's own defect class (rubric, section 7). With the game paused, at each golden viewpoint:
 *   flicker  the same frame drawn eight times: anything that changes is noise that was not asked for
 *   shimmer  the lens moved a fifth of a pixel at a time across one pixel: thin things that jump as it does
 *   node tools/stability.mjs --out DIR [--only atrium-1]
 * Prints the share of pixels whose brightness swings by more than 24 / 60 of 255, and saves a map of where.
 */
import { openGame } from './lib-page.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
const arg = (n, d = null) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const OUT = arg('out', 'shots/stability'), ONLY = arg('only')?.split(','), PI = Math.PI; mkdirSync(OUT, { recursive: true });
const SPOTS = [['atrium-1', 'ch1_office', [-7, 0.75, -4, 2.75]], ['atrium-2', 'ch1_office', [-6, 0.75, -10, 1.35]], ['pool-1', 'ch1_office', [41, 3.15, 11.8, PI]], ['server-1', 'ch1_office', [-41, 0.75, 8, PI]], ['garage-1', 'ch1_garage', null], ['downtown-1', 'ch2_downtown', null]];
const { page, close } = await openGame({ width: 1600, height: 900 });
for (const [n, level, p] of SPOTS) {
  if (ONLY && !ONLY.includes(n)) continue;
  const r = await page.evaluate(async ([level, p]) => {
    const H = window.__H, g = H.g; if (g.currentLevelId !== level) { g.loadLevel(level); g.isRunning = false; } await g.lightReady; H.step(20); g.police?.clear?.(); if (p) { H.place(...p, 0); H.step(60); } else H.step(60);
    for (const k of ['motes', 'paperStorm']) if (g[k]?.points) g[k].points.visible = false;
    const src = document.querySelector('#game-canvas'), c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const x = c.getContext('2d', { willReadFrequently: true }), cam = g.camera, N = c.width * c.height;
    const grab = () => { g.postFX.render(1 / 60); x.drawImage(src, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data, y = new Uint8Array(N); for (let i = 0; i < N; i++) y[i] = (d[i * 4] * 54 + d[i * 4 + 1] * 183 + d[i * 4 + 2] * 19) >> 8; return y; };
    H.renderFrame(); H.renderFrame();
    const swing = (move) => { const lo = new Uint8Array(N).fill(255), hi = new Uint8Array(N); for (let k = 0; k < 8; k++) { move(k); const y = grab(); if (k < 2) continue; for (let i = 0; i < N; i++) { if (y[i] < lo[i]) lo[i] = y[i]; if (y[i] > hi[i]) hi[i] = y[i]; } } let a = 0, b = 0; for (let i = 0; i < N; i++) { const s = hi[i] - lo[i]; if (s > 24) a++; if (s > 60) b++; } return { over24: +(100 * a / N).toFixed(2), over60: +(100 * b / N).toFixed(2), lo, hi }; };
    const still = swing(() => {});
    const w = src.width, h = src.height, moving = swing((k) => { cam.setViewOffset(w, h, (k - 2) * 0.2, (k - 2) * 0.13, w, h); });
    cam.clearViewOffset(); const map = x.createImageData(c.width, c.height); for (let i = 0; i < N; i++) { const s = Math.min(255, (moving.hi[i] - moving.lo[i]) * 2.5); map.data[i * 4] = s; map.data[i * 4 + 1] = s * 0.6; map.data[i * 4 + 2] = moving.hi[i] * 0.25; map.data[i * 4 + 3] = 255; } x.putImageData(map, 0, 0);
    return { flicker: [still.over24, still.over60], shimmer: [moving.over24, moving.over60], map: c.toDataURL('image/jpeg', 0.85) };
  }, [level, p]);
  writeFileSync(`${OUT}/${n}.jpg`, Buffer.from(r.map.split(',')[1], 'base64'));
  console.log(n.padEnd(12), `flicker ${r.flicker[0]}% / ${r.flicker[1]}%   shimmer ${r.shimmer[0]}% / ${r.shimmer[1]}%`);
}
await close();

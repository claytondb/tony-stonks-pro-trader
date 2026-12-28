#!/usr/bin/env node
/**
 * SESSION END — does a run start, tick, end, get saved and hand the player on? Also drives the menus
 * with a fake standard-mapping gamepad, and photographs the pause and results screens.
 *   node tools/session-end.mjs [--out DIR]
 */
import { openGame } from './lib-page.mjs';
import { mkdirSync } from 'node:fs';
const i = process.argv.indexOf('--out'), OUT = i < 0 ? null : process.argv[i + 1]; if (OUT) mkdirSync(OUT, { recursive: true });
const { page, errors, close } = await openGame({ width: 1280, height: 720 });
const ok = (n, v, extra = '') => console.log(`${v ? 'PASS' : 'FAIL'}  ${n}${extra !== '' ? `  (${extra})` : ''}`);
const shot = async (n) => { if (OUT) { await page.evaluate(() => window.__H.renderFrame()); await page.screenshot({ path: `${OUT}/${n}.png` }); } };
await page.evaluate(() => { localStorage.clear(); const pad = { id: 'Test Pad (STANDARD)', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; window.__pad = pad; navigator.getGamepads = () => window.__padOn ? [pad] : []; });
const press = async (b) => { await page.evaluate((b) => { window.__pad.buttons[b] = { pressed: true, value: 1 }; }, b); await page.waitForTimeout(120); await page.evaluate((b) => { window.__pad.buttons[b] = { pressed: false, value: 0 }; }, b); await page.waitForTimeout(120); };
const state = () => page.evaluate(() => window.gameState.getState());
await page.evaluate(() => { const H = window.__H; H.g.police?.reset(); H.g.police = null; H.step(60); H.g.hud.update(0.016); });
ok('clock is on screen', await page.evaluate(() => document.querySelector('.hud-clock.active')?.textContent), await page.evaluate(() => document.querySelector('.hud-clock')?.textContent));
// a scored line or two, then run the clock down
await page.evaluate(() => { const H = window.__H; H.place(-5, 0.72, -7.9, 1.047, 9); H.down('KeyW'); H.down('KeyE'); H.step(150); H.releaseAll(); H.step(60); H.g.goals.notifyGap('qp_air_0', 800); });
await page.evaluate(() => { window.__padOn = true; }); await press(9);
ok('pad Start pauses', await state() === 'paused'); await shot('pause');
await press(13); await press(9); ok('pad Start resumes', await state() === 'playing');
const r = await page.evaluate(() => { const H = window.__H, g = H.g; let i = 0; while (g.goals.elapsed < 119.5 && i++ < 8000) H.step(); H.g.hud.update(0.016); const low = document.querySelector('.hud-clock').className; g.score.addTrick({ id: 'kickflip', name: 'Kickflip', basePoints: 300, kind: 'flip' }); const open = g.score.isOpen; for (let k = 0; k < 60; k++) { H.step(); if (k % 20 === 0) g.score.addTrick({ id: 'k' + k, name: 'Line', basePoints: 200, kind: 'flip' }); } const over = document.querySelector('.hud-clock').className, t = g.goals.elapsed, st = g.session; for (let k = 0; k < 700 && g.session !== 'over'; k++) H.step(); return { low, open, over, t, st, end: g.goals.elapsed, session: g.session }; });
ok('clock warns near the end', r.low.includes('low'), r.low); ok('an open line runs on past zero', r.st === 'running' && r.over.includes('over'), `${r.t.toFixed(1)} s, ${r.st}`); ok('then the session ends', r.session === 'over', `${r.end.toFixed(1)} s`);
await page.waitForTimeout(200); ok('results screen is up', await state() === 'results'); await shot('results');
ok('high score saved', await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('tony-stonks-highscores-2') ?? '{}')).length > 0));
ok('goals and gaps saved', await page.evaluate(() => (localStorage.getItem('tsp_goals_ch1_office') ?? '').includes('qp_air_0')), await page.evaluate(() => localStorage.getItem('tsp_goals_ch1_office')));
await press(15); await press(0); ok('pad: right, A = keep skating', await state() === 'playing' && await page.evaluate(() => window.game.session === 'free' && !document.querySelector('.hud-clock.active')));
await page.evaluate(() => { window.game.loadLevel('ch1_office'); window.game.isRunning = false; window.__H.step(5); });
ok('saved goals survive a new run', await page.evaluate(() => window.game.goals.gapStatus.find((g) => g.id === 'qp_air_0').done && window.game.goals.getGoal('survive_timer').complete));
if (errors.length) console.log('PAGE ERRORS', errors);
await close();

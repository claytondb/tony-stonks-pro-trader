#!/usr/bin/env node
/**
 * CAREER — the parts between the levels: Free Skate offers the story's places once reached, and skates them on the clock without
 * touching the story's record; being caught is not finishing; "Next" goes on to the next level; the shop sells and the chair feels it.
 *   node tools/career.mjs [--shots DIR]
 */
import { openGame } from './lib-page.mjs';
const arg = (n) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? null : process.argv[i + 1]; }, S = arg('shots');
const { page, errors, close } = await openGame(S ? { width: 1280, height: 720 } : {});
let bad = 0; const row = (name, ok, note = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${ok ? '' : typeof note === 'string' ? note : JSON.stringify(note)}`); };
const shot = async (n) => { if (S) { await page.waitForTimeout(500); await page.screenshot({ path: `${S}/${n}.png` }); } };
const PLACES = ['story_2_stairwell', 'story_3_lobby', 'story_4_highway', 'story_5_home', 'story_6_forest', 'story_7_trainyard', 'story_8_rooftops', 'story_9_finale'];

// A new game: only what Career has reached is open.
const list = () => page.evaluate(() => { window.gameState.setState('level_select'); return [...document.querySelectorAll('.fe-row')].map((b) => ({ id: b.dataset.id, off: b.disabled, text: b.textContent })); });
let l = await list(); await shot('levels-new');
{ const floors = l.filter((r) => r.id.startsWith('park:')); l = l.filter((r) => !r.id.startsWith('park:')); row('and three floors from the planner', floors.length === 3 && floors.every((r) => !r.off), floors); }
row('a new game offers three levels and names eight more to reach', l.length === 11 && l.filter((r) => !r.off).length === 3 && l.filter((r) => /story first/.test(r.text)).length === 8, l);

for (const id of PLACES) {
  const r = await page.evaluate((id) => {
    const H = window.__H, g = H.g; H.releaseAll(); const record = () => JSON.stringify(window.storyProgress.getState().levelProgress), before = record(); g.loadLevel(id, true); g.isRunning = false; g.isPaused = false; g.police?.clear?.();
    const goals = g.goals.progress, o = { key: g.getCurrentLevelId(), clock: g.goals.sessionSeconds, escape: goals.filter((q) => q.kind === 'escape').length, goals: goals.length, chase: g.chaseMechanic.isChaseActive(), letters: goals.some((q) => /S-T-O-N-K-S|letters/i.test(q.description)) };
    H.step(120); g.goals._elapsed = 119.9; let over = null; const was = g.onLevelComplete; g.onLevelComplete = (...a) => { over = a[4]; };
    for (let i = 0; i < 400 && !over; i++) H.step(1); g.onLevelComplete = was;
    return { ...o, timedOut: over?.timedOut, caught: over?.caught, same: before === record(), saved: !!localStorage.getItem('tsp_level_' + id + '~free') };
  }, id);
  row(`${id} free skates`, r.key === id + '~free' && r.clock === 120 && !r.escape && !r.chase && r.goals > 5 && r.timedOut === true && !r.caught && r.same && r.saved, r);
}

// Caught: the run is over, nothing is finished, and the screen says so.
const c = await page.evaluate(async () => {
  const H = window.__H, g = H.g; g.loadLevel('story_6_forest'); g.isRunning = false; g.isPaused = false; g.police?.clear?.(); window.gameState.currentLevelId = 'story_6_forest'; window.gameState.setState('playing');
  for (let i = 0; i < 60 * 12 && window.gameState.getState() !== 'results'; i++) H.step(1);
  await new Promise((q) => setTimeout(q, 100)); const p = g.goals.progress;
  return { state: window.gameState.getState(), h1: document.querySelector('.ss h1')?.textContent, buttons: [...document.querySelectorAll('.ss-btn')].map((b) => b.textContent), ticked: p.filter((q) => q.complete).map((q) => q.description), next: window.storyProgress.isLevelUnlocked('story_7_trainyard') };
});
await shot('caught');
row('standing still gets him caught, and caught is not finished', c.state === 'results' && c.h1 === 'CAUGHT' && !c.ticked.length && !c.next && c.buttons[0] === 'Try again' && !c.buttons.some((b) => /Next/.test(b)), c);

// The story's scenes: once, over the level and nowhere else, holding the game, and keeping their keys to themselves.
const box = () => page.evaluate(() => { const b = document.querySelector('.dialogue-box'); return { on: b.classList.contains('visible') && getComputedStyle(b).visibility === 'visible', who: b.children[0].textContent, text: b.children[1].textContent, paused: window.game.isPaused, state: window.gameState.getState() }; });
const go = async (id) => { await page.evaluate((id) => { window.game.isRunning = false; window.gameState.startLevel(id); }, id); await page.waitForFunction((id) => window.game.currentLevelId === id && window.game.isRunning, id, { timeout: 240000 }); };
await go('story_4_highway'); await page.waitForTimeout(3500); await shot('scene'); await page.evaluate(() => { window.game.isRunning = false; }); await page.waitForTimeout(200); const d0 = await box();
await page.keyboard.press('Enter'); await page.waitForTimeout(120); const d1 = await box(); await page.keyboard.press('Escape'); await page.waitForTimeout(150); const d2 = await box();
row('the intro is told over the level, waits, and Esc skips it without pausing', d0.on && d0.paused && d0.who === 'TONY' && d0.text === 'The highway! This chair was built for speed!' && d1.on && d1.text.length < 12 && !d2.on && !d2.paused && d2.state === 'playing', { d0, d1, d2 });
await go('story_4_highway'); await page.waitForTimeout(500); row('and not again on a retry', !(await box()).on, await box());
const said = await page.evaluate(async () => { const g = window.game; g.isRunning = false; g.triggerCheckpoint(0, { ...g.checkpoints[0], dialogue: ['TONY: Construction site ahead - shortcut!'] }); await new Promise((q) => setTimeout(q, 3200)); const b = document.querySelector('.dialogue-box'); const o = { aside: b.className, text: b.children[1].textContent, paused: g.isPaused }; await new Promise((q) => setTimeout(q, 3500)); return { ...o, gone: !b.classList.contains('visible') }; });
row('a line said on the way does not stop him, and goes by itself', /aside/.test(said.aside) && said.text === 'Construction site ahead - shortcut!' && !said.paused && said.gone, said);
const fin = await page.evaluate(async () => { const g = window.game; g.isRunning = false; g.session = 'ending'; g.sessionEndsAt = g.simTime; g.updateSession(); const wait = (ms) => new Promise((q) => setTimeout(q, ms)), b = document.querySelector('.dialogue-box'); await wait(300); const o = { told: b.classList.contains('visible'), held: g.isPaused, state: window.gameState.getState() }; g.dialogueBox.finish(); await wait(200); return { ...o, after: window.gameState.getState(), gone: !b.classList.contains('visible') }; });
row('the ending is told before the results, not on top of them', fin.told && fin.held && fin.state === 'playing' && fin.after === 'results' && fin.gone, fin);

// Finished: Next goes to the next level itself.
const n = await page.evaluate(async () => {
  const g = window.game; g.loadLevel('story_2_stairwell'); g.isRunning = false; window.gameState.currentLevelId = 'story_2_stairwell'; g.endLevel(true); await new Promise((q) => setTimeout(q, 100));
  const b = document.querySelector('.ss-btn[data-primary]'), text = b?.textContent; const h1 = document.querySelector('.ss h1')?.textContent; b.click(); await new Promise((q) => setTimeout(q, 200)); return { text, h1, now: window.gameState.currentLevelId, state: window.gameState.getState() };
});
row('Next goes on to the next level', n.h1 === 'LEVEL COMPLETE' && /^Next: /.test(n.text) && n.now === 'story_3_lobby' && n.state === 'playing', n);
await page.waitForFunction(() => window.game.currentLevelId === 'story_3_lobby' && window.game.isRunning, null, { timeout: 200000 }); await page.evaluate(() => { window.game.isRunning = false; });
l = await list(); await shot('levels-later');
row('the places reached are open in Free Skate', l.find((r) => r.id === 'story_3_lobby~free')?.off === false && l.find((r) => r.id === 'story_6_forest~free')?.off === true, l);

// The shop, by keyboard: what he can afford is bought, the money goes, the chair changes, and Esc goes back.
const shop = () => page.evaluate(() => ({ state: window.gameState.getState(), head: document.querySelector('#sh-head')?.textContent, on: document.querySelector('.fe-row.on')?.dataset.part, rows: [...document.querySelectorAll('.fe-row')].map((b) => b.querySelectorAll('.sh-pips .on').length), card: document.querySelector('#fe-card')?.textContent }));
await page.evaluate(() => { const p = window.storyProgress; p.spendStonks(p.getStonks()); p.addStonks(3400); });
await page.evaluate(() => window.gameState.setState('menu')); await page.waitForTimeout(150); await shot('menu'); await page.evaluate(() => document.querySelector('[data-action="shop"]').click()); await page.waitForTimeout(200);
const s0 = await shop(); await shot('shop'); for (let i = 0; i < 2; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(60); }
const s1 = await shop(); await page.keyboard.press('Enter'); await page.waitForTimeout(60); const s2 = await shop(); await page.waitForTimeout(300); await shot('shop-bought');
await page.keyboard.press('ArrowDown'); await page.waitForTimeout(60); const s3 = await shop(); await page.keyboard.press('Escape'); await page.waitForTimeout(100); const s4 = await shop();
row('the shop sells by keyboard, stops at an empty wallet, and Esc leaves', s0.state === 'shop' && s0.on === 'speed' && s1.rows[0] === 1 && s2.rows[0] === 1 && /\$2,400/.test(s2.head) && /short/.test(s2.card) && s3.on === 'jumpHeight' && s4.state === 'menu', { s0, s1, s2, s3, s4 });
const feel = await page.evaluate(() => { const H = window.__H, g = H.g, p = window.storyProgress, out = {};
  const run = () => { g.loadLevel('ch1_office'); g.isRunning = false; g.isPaused = false; g.police?.clear?.(); window.gameState.setState('playing'); H.clear(); H.place(2, 0.75, 2, 0, 5); H.down('KeyW'); let top = 0; for (let i = 0; i < 100; i++) { H.step(1); top = Math.max(top, Math.hypot(H.vel().x, H.vel().z)); } H.releaseAll();
    H.place(2, 0.75, 2, 0, 5); H.step(5); const y0 = H.pos().y; H.down('Space'); H.step(20); H.up('Space'); let hi = 0; for (let i = 0; i < 60; i++) { H.step(1); hi = Math.max(hi, H.pos().y - y0); } return { top: +top.toFixed(2), hi: +hi.toFixed(2) }; };
  for (const k of ['speed', 'jumpHeight', 'spinSpeed', 'grindBalance', 'manualBalance']) while (p.getUpgradeLevel(k)) p.getState().upgrades[k]--;
  out.plain = run(); p.addStonks(1e6); for (const k of ['speed', 'jumpHeight', 'spinSpeed', 'grindBalance', 'manualBalance']) while (p.purchaseUpgrade(k)); out.full = run(); return out; });
row('a fitted chair is faster and jumps higher, but not out of the level', feel.full.top > feel.plain.top * 1.05 && feel.full.top < feel.plain.top * 1.25 && feel.full.hi > feel.plain.hi * 1.15 && feel.full.hi < feel.plain.hi * 1.45, feel); console.log(JSON.stringify(feel));
await page.evaluate(() => window.gameState.setState('shop')); await shot('shop-full');
if (errors.length) { bad++; console.log(errors.slice(0, 3)); }
await close(); process.exit(bad ? 1 : 0);

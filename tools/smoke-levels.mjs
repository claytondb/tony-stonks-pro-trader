#!/usr/bin/env node
/** SMOKE — every level loads, simulates ten seconds of play, draws, and throws nothing. */
import { openGame } from './lib-page.mjs';
const { page, errors, close } = await openGame();
const ids = process.argv.slice(2).length ? process.argv.slice(2) : ['ch1_office', 'ch1_garage', 'ch1_downtown', 'story_1_office', 'story_2_stairwell', 'story_3_lobby', 'story_4_highway', 'story_5_home', 'story_6_forest', 'story_7_trainyard', 'story_8_rooftops', 'story_9_finale'];
for (const id of ids) {
  const n0 = errors.length;
  const r = await page.evaluate((id) => { const H = window.__H, g = H.g; H.releaseAll(); g.loadLevel(id); g.isRunning = false; g.isPaused = false; H.step(30); H.down('KeyW'); for (let i = 0; i < 600; i++) { if (i % 90 < 30) H.down('KeyA'); else H.up('KeyA'); if (i % 110 === 0) H.down('Space'); if (i % 110 === 12) H.up('Space'); H.step(); } H.releaseAll(); const d = H.renderFrame(); const p = H.pos(); return { id: g.currentLevelId, y: +p.y.toFixed(1), calls: d.calls, cops: g.police?.count ?? 0, goals: g.goals?.totalCount, clock: g.goals?.sessionSeconds, exit: !!g.goals?.progress.find((q) => q.kind === 'escape') }; }, id);
  console.log(errors.length === n0 && r.y > -20 ? 'PASS' : 'FAIL', id, JSON.stringify(r), errors.slice(n0, n0 + 2).join(' | '));
}
// A story level ends at its exit and unlocks the next one.
const s = await page.evaluate(() => { const H = window.__H, g = H.g; g.loadLevel('story_1_office'); g.isRunning = false; H.step(10); const z = g.goals.zones?.find?.(() => true); const ex = g.goals.states.find((q) => q.def.kind === 'escape')?.def.exitZone; if (!ex) return { ex: null }; g.goals.notifyZoneEntered(ex.id); H.step(130); return { exit: ex.id, session: g.session, state: window.gameState.getState(), title: document.querySelector('.ss h1')?.textContent, progress: Object.keys(localStorage).filter((k) => /story|progress/i.test(k)).map((k) => localStorage.getItem(k).slice(0, 220)) }; });
console.log('story exit ->', JSON.stringify(s)); await close();

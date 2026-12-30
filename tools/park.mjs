#!/usr/bin/env node
/**
 * PARK — the floor planner, worked the way a person would work it: every piece picked off the shelf and put down with the mouse, turned,
 * moved, copied, stacked, removed, undone; named, saved, sent as text and opened from it; ridden and come back from; found in Free skate;
 * and the same again on a controller.   node tools/park.mjs [--shots DIR]
 */
import { openGame } from './lib-page.mjs';
const i = process.argv.indexOf('--shots'), S = i < 0 ? null : process.argv[i + 1];
const { page, errors, close } = await openGame({ level: 'ch1_garage', width: S ? 1280 : 960, height: S ? 720 : 540, quality: S ? null : 'low' });
let bad = 0; const row = (name, ok, note = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${ok ? '' : typeof note === 'string' ? note : JSON.stringify(note)}`); };
const P = (f, a) => page.evaluate(`(${f})(window.game.planner, ${JSON.stringify(a ?? null)})`), pieces = () => P((p) => p.park.pieces.map((q) => ({ ...q }))), count = async () => (await pieces()).length;
const ready = async (old) => { await page.waitForFunction((o) => window.game.planner && window.game.planner !== window.__old && window.gameState.getState() === 'planner', old, { timeout: 200000 }); await page.waitForFunction(() => !document.querySelector('.fe-load'), null, { timeout: 60000 }); };
/** Drawn only when somebody is looking: without the picture this takes a minute, not ten. */
const blind = (on) => page.evaluate((on) => { const g = window.game; if (on) g.render = () => {}; else delete g.render; }, on);
const shot = async (n) => { if (!S) return; await blind(false); await beat(); await beat(); await page.screenshot({ path: `${S}/${n}.png` }); await blind(true); };
const mark = () => page.evaluate(() => { window.__old = window.game.planner; });
/** Two frames of the game: what was asked for has been seen to. */
const beat = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(r)))));
/** Where a place on the floor is on the screen. */
const spot = (x, z, y = 0) => P((p, [x, y, z]) => { const c = window.game.camera, v = new window.__H.V(x, y, z).project(c), r = window.game.renderer.domElement.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; }, [x, y, z]);
const point = async (x, z, y = 0) => { await page.mouse.move(...(await spot(x, z, y))); await beat(); }, tap = async (x, z, y = 0, button = 'left') => { await point(x, z, y); await page.mouse.down({ button }); await page.mouse.up({ button }); await beat(); };
const take = (key) => page.evaluate((k) => { const p = window.__park.PIECES.find((q) => q.key === k); [...document.querySelectorAll('.pl-tab')].find((b) => b.textContent.includes(p.group)).click(); document.querySelector(`.pl-card[data-key="${k}"]`).click(); }, key);
const look = async (x, z, dist, pitch = 1.35, yaw = 0) => { await P((p, v) => { Object.assign(p.cam, v); Object.assign(p.want, v); p.stale = true; }, { x, z, dist, pitch, yaw }); await beat(); };
const said = () => page.evaluate(() => document.querySelector('#pl-say')?.textContent ?? '');

// ---- in
await page.evaluate(() => { localStorage.removeItem('tsp_park_draft'); localStorage.removeItem('tsp_parks'); window.game.stop(); window.gameState.setState('menu'); [...document.querySelectorAll('.fe-row')].find((b) => b.dataset.action === 'planner').click(); });
await ready(); await beat(); await beat(); const shaders = () => page.evaluate(() => window.game.renderer.info.programs.length), before = await shaders(); await blind(true); row('the menu opens it on an empty floor with somewhere to start', (await count()) === 1); await shot('plan-empty');

// ---- every piece
const keys = await page.evaluate(() => window.__park.PIECES.map((p) => p.key)), refused = []; await look(0, 0, 58);
{ let n = 0; for (const key of keys) { const was = await count(), x = ((n % 9) - 4) * 4, z = (Math.floor(n / 9) - 2.5) * 3.4; n++; await take(key); await tap(x, z); const now = await count(); if (now !== was + (key === 'start' ? 0 : 1)) refused.push([key, was, now, await said()]); await P((p) => p.drop()); } }
row(`all ${keys.length} pieces go down where they are put`, !refused.length, refused); await shot('plan-all');
{ await blind(false); await beat(); await beat(); const n = await shaders(); await blind(true); row('and not one of them needs a shader that was not ready', n === before, [before, n]); }
{ const full = await page.evaluate(() => window.__park.encode(window.game.planner.park)), n = await count(); let k = 0; for (; k < 90; k++) { const was = await count(); await page.keyboard.press('Control+z'); if ((await P((p) => p.past.length)) === 0) break; void was; } const bare = await count(); for (k = 0; k < 90; k++) { if ((await P((p) => p.next.length)) === 0) break; await page.keyboard.press('Control+y'); }
  row('undo takes it all back, redo puts it all down again', bare === 1 && (await count()) === n && full === await page.evaluate(() => window.__park.encode(window.game.planner.park)), [bare, n, await count()]); }

// ---- one at a time, on a clean floor
const fresh = async (site) => { await mark(); await page.keyboard.press('Escape'); await beat(); await page.evaluate(() => document.querySelector('#pl-pages [data-k="new"]').click()); await page.evaluate((s) => document.querySelector(`#pl-pages [data-id="${s}"]`).click(), site); await ready(); await look(0, 2, 40); };
await fresh('square'); row('a new floor on another site is empty', (await count()) === 1 && (await P((p) => p.park.site)) === 'square');
await take('platform'); await tap(-8, 0); await take('rail'); await tap(-8, 0, 1); await P((p) => p.drop()); let q = await pieces(); const rail = () => q.find((k) => k.id === 20);
row('a rail set on a platform stands on it', Math.abs((rail()?.y ?? 0) - 1) < 0.06, q); await point(-8.0, 2.8, 1); await page.keyboard.press('x'); await beat(); q = await pieces(); row('and comes down when the platform goes', q.length === 2 && rail()?.y === 0, q);
await point(-8, 0, 0.4); await page.keyboard.press('r'); await beat(); q = await pieces(); row('R turns the piece under the pointer by an eighth', rail()?.turn === 3, q); await page.keyboard.press('t'); await beat(); q = await pieces(); row('T turns it by a little', rail()?.turn === 4, q);
await tap(-8, 0, 0.4); row('a click picks it up', (await count()) === 1); await tap(5, 5); q = await pieces(); row('and puts it down somewhere else', q.length === 2 && Math.hypot(rail().x - 5, rail().z - 5) < 0.8, q);
await tap(5, 5, 0.4); await point(-3, -3); await page.mouse.down({ button: 'right' }); await page.mouse.up({ button: 'right' }); await beat(); q = await pieces(); row('a right click puts it back where it was', q.length === 2 && Math.hypot(rail().x - 5, rail().z - 5) < 0.8, q);
await point(5, 5, 0.4); await page.keyboard.press('c'); await tap(12, 5); await P((p) => p.drop()); row('C makes another like it', (await count()) === 3, await pieces());
await take('quarterWide'); await tap(24, 2); row('nothing hangs over the edge', (await count()) === 3 && /edge/.test(await said()), await said()); await P((p) => p.drop());
for (let k = 0; k < 7; k++) { await take('letter'); await tap(-15 + k * 4, -8); await P((p) => p.drop()); } q = await pieces(); row('six letters and no more', q.filter((k) => k.id === 101).length === 6 && /six/.test(await said()), await said());
{ await page.click('#pl-name'); await page.keyboard.press('Control+a'); await page.keyboard.type('Rex x Rack'); const n = await count(); await page.keyboard.press('Enter'); await beat(); row('typing a name types a name and nothing else', (await P((p) => p.park.name)) === 'Rex x Rack' && (await count()) === n && (await page.evaluate(() => window.gameState.getState())) === 'planner'); }
await take('kickerBig'); await tap(0, 0); await P((p) => p.drop()); await take('van'); await tap(0, 5); await P((p) => p.drop()); await take('guard'); await tap(-12, 12); await P((p) => p.drop());

// ---- kept, and sent
await blind(false); await page.keyboard.press('Control+s'); await blind(true); await beat(); const k1 = await page.evaluate(() => window.__park.kept()); row('starting another floor saved the one before it', k1.length === 2 && (await page.evaluate(() => window.__park.decode(window.__park.kept()[1].code).pieces.length)) === keys.length, k1.length); row('saved, with a picture', k1[0].thumb.length > 3000 && /Saved/.test(await said()), [k1.length, k1[0]?.thumb.length, await said()]);
const code = await page.evaluate(() => window.__park.encode(window.game.planner.park)); await mark(); await page.keyboard.press('Escape'); await page.evaluate(() => document.querySelector('#pl-pages [data-k="share"]').click()); await shot('plan-share');
row('the page shows its text', (await page.evaluate(() => document.querySelector('#pl-out').value)) === code); await page.fill('#pl-in', 'TSP1.nonsense'); await page.evaluate(() => document.querySelector('#pl-pages [data-k="paste"]').click()); row('nonsense is turned away', /not a whole floor/.test(await page.evaluate(() => document.querySelector('#pl-pages .fe-note').textContent)));
await page.fill('#pl-in', `Have a go on this: ${code}`); await page.evaluate(() => document.querySelector('#pl-pages [data-k="paste"]').click()); await ready(); row('and a sent floor opens whole, as one of your own', (await page.evaluate(() => window.__park.encode(window.game.planner.park))) === code && (await P((p) => p.park.uid)) !== k1[0].uid);

// ---- ridden
const uid = await P((p) => p.park.uid), n0 = await count(); await page.keyboard.press('Enter'); await page.waitForFunction(() => window.gameState.getState() === 'playing' && window.game.isRunning && !document.querySelector('.fe-load'), null, { timeout: 200000 });
const ride = await page.evaluate(() => { const g = window.game; return { id: g.getCurrentLevelId(), rails: g.grindSystem.rails.length, guards: g.police.roots.length, letters: g.collectibles.length, goals: g.goals.progress.map((q) => q.description), planner: !!g.planner, view: !!g.camera.view?.enabled }; });
row('Enter rides it: its rails, its guard, its letters, its goals', ride.id === `park:${uid}` && ride.rails > 5 && ride.guards === 1 && ride.letters >= 6 && ride.goals.length >= 6 && !ride.planner && !ride.view, ride); await page.waitForTimeout(400); await shot('plan-ride');
{ const v = await page.evaluate(async () => { const g = window.game; g.isRunning = false; const H = window.__H; g.isPaused = false; g.police.clear(); H.releaseAll(); const a = H.pos(), s = { x: a.x, z: a.z }; H.down('KeyW'); H.step(90); H.releaseAll(); const b = H.pos(), d = Math.hypot(b.x - s.x, b.z - s.z); g.start(); return d; }); row('and he can push off', v > 4, v); }
await page.keyboard.press('Escape'); await page.waitForFunction(() => window.gameState.getState() === 'paused'); await shot('plan-pause'); await page.evaluate(() => { window.__old = null; document.querySelector('.ss-btn[data-action="planner"]').click(); }); await ready(); row('the pause menu goes back to it as it was', (await count()) === n0 && (await P((p) => p.park.uid)) === uid); row('and it still says it has not been saved', /Not saved/.test(await page.evaluate(() => document.querySelector('#pl-count').textContent)));

{ await page.keyboard.press('Enter'); await page.waitForFunction(() => window.gameState.getState() === 'playing' && window.game.isRunning && !document.querySelector('.fe-load'), null, { timeout: 200000 });
  const r = await page.evaluate(() => { const g = window.game, H = window.__H; g.isRunning = false; g.isPaused = false; g.police.clear(); H.releaseAll(); H.step(30); g.goals._elapsed = 119.9; for (let i = 0; i < 500 && window.gameState.getState() === 'playing'; i++) H.step(1); const b = document.querySelector('.ss-btn[data-action="planner"]'); window.__old = null; b?.click(); return !!b; }); if (r) await ready(); row('and so does the end of the session', r && (await count()) === n0 && (await P((p) => p.park.uid)) === uid); }

// ---- out, and in again, and Free skate
await page.keyboard.press('Escape'); await page.evaluate(() => document.querySelector('#pl-pages [data-k="leave"]').click()); await page.waitForTimeout(300); row('leaving goes to the menu and leaves nothing behind', await page.evaluate(() => window.gameState.getState() === 'menu' && !document.querySelector('#planner') && !window.game.planner && !window.game.isRunning));
const list = await page.evaluate(() => { window.gameState.setState('level_select'); return [...document.querySelectorAll('.fe-row')].map((b) => b.dataset.id).filter((q) => q.startsWith('park:')); }); row('Free skate lists the saved floors and the three that come with the game', list.length === 5 && list[0] === `park:${k1[0].uid}`, list); await shot('plan-list');
await page.evaluate((id) => { document.querySelector(`.fe-row[data-id="${id}"]`).click(); }, list[0]); await page.waitForFunction(() => window.gameState.getState() === 'playing' && window.game.isRunning && !document.querySelector('.fe-load'), null, { timeout: 200000 });
{ const r = await page.evaluate(async () => { const g = window.game, H = window.__H; g.isRunning = false; g.isPaused = false; g.police.clear(); H.releaseAll(); H.step(30); g.goals._elapsed = 119.9; for (let i = 0; i < 500 && window.gameState.getState() === 'playing'; i++) H.step(1); return { state: window.gameState.getState(), saved: !!localStorage.getItem('tsp_level_' + g.getCurrentLevelId()), planner: !!document.querySelector('.ss-btn[data-action="planner"]') }; }); row('and rides it against the clock, like any level', r.state === 'results' && r.saved && !r.planner, r); }
await page.evaluate(() => { window.__old = null; window.game.stop(); window.gameState.setState('menu'); window.gameState.setState('planner'); }); await ready(); row('the planner opens where it was left', (await P((p) => p.park.uid)) === uid && (await count()) === n0);

// ---- a controller
await page.evaluate(() => { const b = Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false })); window.__pad = { connected: true, mapping: 'standard', id: 'test', index: 0, timestamp: 0, axes: [0, 0, 0, 0], buttons: b }; navigator.getGamepads = () => [window.__pad, null, null, null]; });
const press = async (n) => { await page.evaluate((n) => { window.__pad.buttons[n].pressed = true; }, n); await beat(); await page.evaluate((n) => { window.__pad.buttons[n].pressed = false; }, n); await beat(); };
await look(-15, 15, 30); await press(5); const h1 = await P((p) => p.hand?.p.key); await press(5); const h2 = await P((p) => p.hand?.p.key); await press(0); await press(1); row('controller: the shoulders choose, A puts it down, B is done', !!h1 && h2 !== h1 && (await count()) === n0 + 1 && !(await P((p) => !!p.hand)), [h1, h2, await count(), n0]);
{ const at = () => P((p) => [p.cam.x, p.cam.yaw]), a = await at(); await page.evaluate(() => { window.__pad.axes[0] = 1; window.__pad.axes[2] = 1; }); await page.waitForTimeout(500); await page.evaluate(() => { window.__pad.axes[0] = 0; window.__pad.axes[2] = 0; }); const b = await at(); row('controller: the sticks move and turn the view', Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]) > 0.5, [a, b]); }
await page.keyboard.press('Escape'); await beat(); const paged = await P((p) => !!p.screen); await page.keyboard.press('Enter'); await beat(); row('Enter on "Back to the floor" shuts the menu and does not ride', paged && (await P((p) => !p.screen)) && (await page.evaluate(() => window.gameState.getState())) === 'planner');
await press(9); row('controller: Start opens the menu', await P((p) => !!p.screen)); await press(0); row('controller: A on "Back to the floor" shuts it and picks nothing up', await P((p) => !p.screen && !p.hand)); await shot('plan-pad');
row('nothing broke on the way', !errors.length, errors.slice(0, 3)); await close(); process.exit(bad ? 1 : 0);

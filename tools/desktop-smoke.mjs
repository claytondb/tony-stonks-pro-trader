#!/usr/bin/env node
/**
 * DESKTOP-SMOKE — start the Windows app's shell (on whatever OS this is) and check what a browser
 * test cannot: files load over game://, the font is local, nothing is fetched from the internet,
 * saves persist across a restart, the page has no Node access, and Quit quits.
 *   xvfb-run -a node tools/desktop-smoke.mjs      (after `npm run build`)
 */
import { cpSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { _electron } from 'playwright';
const root = resolve(new URL('..', import.meta.url).pathname), app = join(root, 'desktop');
const electronPath = createRequire(join(app, 'package.json'))('electron');
const game = join(app, 'game'); if (existsSync(game)) rmSync(game, { recursive: true });
cpSync(join(root, 'dist'), game, { recursive: true, filter: (f) => !f.endsWith('.map') && !/models[\\/]anim-/.test(f) });
const profile = mkdtempSync(join(tmpdir(), 'tsp-app-'));
const args = [app, `--user-data-dir=${profile}`, ...(process.platform === 'linux' ? ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : [])];
let ok = true; const check = (n, v, extra = '') => { ok &&= !!v; console.log(v ? 'PASS' : 'FAIL', n, extra); };
async function run(first) {
  const e = await _electron.launch({ executablePath: electronPath, args, timeout: 60000 }), page = await e.firstWindow(), outside = [], errors = [];
  page.on('request', (r) => { if (!/^(game|data|blob):/.test(r.url())) outside.push(r.url()); }); page.on('pageerror', (x) => errors.push(String(x)));
  await page.waitForFunction(() => !!window.game && document.querySelector('#loading')?.classList.contains('hidden'), null, { timeout: 120000 });
  if (first) {
    check('served from inside the app', (await page.evaluate(() => location.href)).startsWith('game://'));
    await page.waitForTimeout(1500);
    check('font is bundled', await page.evaluate(async () => { await document.fonts.load('700 20px Kanit'); return document.fonts.check('700 20px Kanit'); }));
    check('nothing fetched from the internet', !outside.length, outside.slice(0, 3).join(' '));
    check('page has no Node access', await page.evaluate(() => typeof window.require === 'undefined' && typeof window.process === 'undefined'));
    check('desktop bridge present', await page.evaluate(() => !!window.tspDesktop));
    await page.screenshot({ path: process.env.SHOT || '/tmp/desktop-smoke.png' });
    await page.evaluate(() => localStorage.setItem('tony-stonks-probe', '42'));
    await page.evaluate(() => { window.gameState?.setState?.('playing'); window.game.loadLevel('ch1_office'); window.game.start(); window.game.resume?.(); });
    check('level loads and runs', await page.waitForFunction(() => !!window.game.officeInterior && window.game.simTime > 0.1, null, { timeout: 90000 }).then(() => true, () => false), JSON.stringify(await page.evaluate(() => ({ t: window.game.simTime, office: !!window.game.officeInterior }))));
  } else check('save survives a restart', (await page.evaluate(() => localStorage.getItem('tony-stonks-probe'))) === '42');
  check('no page errors', !errors.length, errors.slice(0, 2).join(' | '));
  const gone = new Promise((r) => e.process().once('exit', () => r(true)));
  await page.evaluate(() => { void window.tspDesktop.quit(); }).catch(() => {});
  check('quit closes the app', await Promise.race([gone, new Promise((r) => setTimeout(() => r(false), 10000))]));
  await e.close().catch(() => {});
}
try { await run(true); await run(false); } finally { rmSync(game, { recursive: true, force: true }); rmSync(profile, { recursive: true, force: true }); }
process.exit(ok ? 0 : 1);

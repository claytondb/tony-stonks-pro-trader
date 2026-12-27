#!/usr/bin/env node
/**
 * Build the Windows app: `npm run build` in the repo root first, then `npm run pack:win` here.
 * Works from Windows, macOS or Linux. Output: desktop/out/Tony Stonks Pro Trader-win32-x64/.
 */
import { packager } from '@electron/packager';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, '..'), stage = join(here, '.stage/app'), game = join(here, '.stage/game'), dist = join(root, 'dist');
if (!existsSync(join(dist, 'index.html'))) throw new Error('No dist/: run `npm run build` in the repo root first.');

rmSync(join(here, '.stage'), { recursive: true, force: true }); mkdirSync(stage, { recursive: true });
for (const f of ['main.cjs', 'preload.cjs', 'icon.png', 'icon.ico']) cpSync(join(here, f), join(stage, f));
// Source maps are for us, not for players; the anim-* models are an old rig nothing loads.
cpSync(dist, game, { recursive: true, filter: (f) => !f.endsWith('.map') && !/models[\\/]anim-[\w-]+\.glb$/.test(f) });
const pkg = JSON.parse(readFileSync(join(here, 'package.json'), 'utf8'));
writeFileSync(join(stage, 'package.json'), JSON.stringify({ name: pkg.name, productName: pkg.productName, version: pkg.version, description: pkg.description, author: pkg.author, main: pkg.main }, null, 2));

const [out] = await packager({
  dir: stage, out: join(here, 'out'), overwrite: true, platform: 'win32', arch: 'x64', asar: true, prune: false, extraResource: [game],
  name: pkg.productName, executableName: 'TonyStonksProTrader', icon: join(here, 'icon.ico'), appVersion: pkg.version,
  electronVersion: JSON.parse(readFileSync(join(here, 'node_modules/electron/package.json'), 'utf8')).version,
  electronLanguages: ['en-US'],
  win32metadata: { CompanyName: 'David Clayton', FileDescription: 'Tony Stonks Pro Trader', ProductName: 'Tony Stonks Pro Trader' },
});
rmSync(join(here, '.stage'), { recursive: true, force: true });
console.log(out);

#!/usr/bin/env node
/** LEVEL CARDS — a picture of every level for the menus, taken in the game.   node tools/level-cards.mjs [--only id,id] */
import { openGame } from './lib-page.mjs';
import { execFileSync } from 'node:child_process';
const i = process.argv.indexOf('--only'), only = i < 0 ? null : process.argv[i + 1].split(',');
const VIEW = { ch1_office: [-7, 0.75, -4, 2.75, 11, 14] };       // the ramp wall, from the middle of the floor
const { page, close } = await openGame({ width: 1280, height: 720 });
const ids = only ?? await page.evaluate(() => ['ch1_office', 'ch1_garage', 'ch2_downtown', 'story_2_stairwell', 'story_3_lobby', 'story_4_highway', 'story_5_home', 'story_6_forest', 'story_7_trainyard', 'story_8_rooftops', 'story_9_finale']);
for (const id of ids) {
  await page.evaluate(async ([id, v]) => { const H = window.__H, g = H.g; if (g.currentLevelId !== id) { g.loadLevel(id); g.isRunning = false; } await g.lightReady; g.isPaused = false; H.step(30); g.police?.clear?.();
    if (v) { H.place(...v.slice(0, 4), 0); H.step(60); H.place(...v); H.down('KeyW'); H.step(v[5]); H.releaseAll(); } else { H.down('KeyW'); H.step(50); H.releaseAll(); }
    document.querySelector('#ui-overlay').style.display = 'none'; document.querySelector('#hud')?.style.setProperty('display', 'none'); for (const e of document.querySelectorAll('.hud, [class^="hud"]')) e.style.visibility = 'hidden';
    for (let k = 0; k < 8; k++) H.renderFrame(); }, [id, VIEW[id]]);
  await page.screenshot({ path: `/tmp/card-${id}.png` });
  execFileSync('python3', ['-c', `from PIL import Image\nImage.open('/tmp/card-${id}.png').convert('RGB').resize((960,540),Image.LANCZOS).save('public/ui/levels/${id}.jpg',quality=80,optimize=True)`]);
  console.log(id);
}
await close();

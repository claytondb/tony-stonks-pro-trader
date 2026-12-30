#!/usr/bin/env node
/** LEVEL CARDS — a picture of every level for the menus, taken in the game.   node tools/level-cards.mjs [--only id,id] */
import { openGame } from './lib-page.mjs';
import { execFileSync } from 'node:child_process';
const i = process.argv.indexOf('--only'), only = i < 0 ? null : process.argv[i + 1].split(',');
const VIEW = { ch1_office: [-7, 0.75, -4, 2.75, 11, 14], ch2_downtown: [-13.5, 2.15, 14.5, 2.72, 9, 12], story_4_highway: [-7.4, 0.75, -16, 0, 11, 16], story_5_home: [-12.4, 2.55, -2, 0.4, 9, 34], story_6_forest: [-9, 5.2, -20, 0.1, 9, 40], story_7_trainyard: [5, 1.1, -36, 0, 10, 24], story_8_rooftops: [-2, 3.75, -29, 0, 10, 22], story_9_finale: [0, 0.75, -36, 0, 11, 40] };       // the ramp wall, from the middle of the floor
// The floor planner's sites and its ready-made floors, seen whole from one corner: where the camera stands, and what it looks at.
const OVER = { park_floor: [-20, 3.4, 20, 2, 1.6, -4], park_roof: [-19, 15, 22, 2, 0, -4], park_square: [-21, 15, 22, 2, 0, -4], 'sample-friday': [17, 4.2, 12, -4, 0.8, -5], 'sample-sky': [-23, 14, 23, 1, 0, -1], 'sample-lunch': [-20, 14, 24, 2, 0, 0] };
const { page, close } = await openGame({ width: 1280, height: 720 });
const ids = only ?? await page.evaluate(() => ['ch1_office', 'ch1_garage', 'ch2_downtown', 'story_2_stairwell', 'story_3_lobby', 'story_4_highway', 'story_5_home', 'story_6_forest', 'story_7_trainyard', 'story_8_rooftops', 'story_9_finale', 'park_floor', 'park_roof', 'park_square', 'sample-friday', 'sample-sky', 'sample-lunch']);
for (const id of ids) {
  await page.evaluate(async ([id, v, over]) => { const H = window.__H, g = H.g; if (g.currentLevelId !== id) { g.loadLevel(id.startsWith('sample-') ? `park:${id}` : id); g.isRunning = false; } await g.lightReady; g.isPaused = false; H.step(30); g.police?.clear?.();
    if (over) { g.interpolator.apply = g.interpolator.restore = () => {}; g.camera.position.set(...over.slice(0, 3)); g.camera.fov = 50; g.camera.updateProjectionMatrix(); g.camera.lookAt(...over.slice(3)); g.camera.updateMatrixWorld(true); if (g.landingMarker?.mesh) g.landingMarker.mesh.visible = false; }
    else if (v) { H.place(...v.slice(0, 4), 0); H.step(60); H.place(...v); H.down('KeyW'); H.step(v[5]); H.releaseAll(); } else { H.down('KeyW'); H.step(50); H.releaseAll(); }
    document.querySelector('#ui-overlay').style.display = 'none'; document.querySelector('#hud')?.style.setProperty('display', 'none'); for (const e of document.querySelectorAll('.hud, [class^="hud"]')) e.style.visibility = 'hidden';
    for (let k = 0; k < 8; k++) H.renderFrame(); }, [id, VIEW[id], OVER[id]]);
  await page.screenshot({ path: `/tmp/card-${id}.png` });
  execFileSync('python3', ['-c', `from PIL import Image\nImage.open('/tmp/card-${id}.png').convert('RGB').resize((960,540),Image.LANCZOS).save('public/ui/levels/${id}.jpg',quality=80,optimize=True)`]);
  console.log(id);
}
await close();

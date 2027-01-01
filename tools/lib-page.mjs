/**
 * Shared page plumbing for the polish harnesses: serve a build, open the game under software
 * WebGL with a seeded Math.random, own the clock, and hand back helpers.
 *
 * TSP_ROOT picks the build (so a stashed baseline worktree can be measured by the same tool).
 */
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import net from 'node:net';

export const ROOT = process.env.TSP_ROOT || resolve(dirname(new URL(import.meta.url).pathname), '..');

export async function openGame({ level = 'ch1_office', width = 320, height = 180, seed = 7, quality = null } = {}) {
  if (!existsSync(`${ROOT}/dist/index.html`)) throw new Error(`no dist/ in ${ROOT} — npm run build first`);
  const port = await new Promise((r) => { const s = net.createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => r(p)); }); });
  const server = spawn('npx', ['vite', 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1'],
    { cwd: ROOT, stdio: 'ignore', detached: true });
  const url = `http://127.0.0.1:${port}/`;
  for (let i = 0; i < 150; i++) { try { if ((await fetch(url)).ok) break; } catch {} await new Promise((r) => setTimeout(r, 200)); }
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_BIN || '/opt/pw-browsers/chromium',
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--disable-dev-shm-usage'],
  });
  const errors = [];
  const page = await (await browser.newContext({ viewport: { width, height } })).newPage();
  page.setDefaultTimeout(240000);   // the first frame of a level compiles every shader in it, in software
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error' && /WebGLProgram|GL_INVALID|Shader Error/i.test(m.text())) errors.push(m.text().slice(0, 600)); });   // a shader that fails to compile throws nothing
  await page.addInitScript((s) => {
    let a = s >>> 0;
    Math.random = () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }, seed);
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => !!window.game, null, { timeout: 90000 });
  await page.waitForTimeout(400);
  await page.evaluate(async ({ level, quality, fitted }) => {
    const g = window.game;
    if (fitted) { const p = window.storyProgress; p.addStonks(1e7); for (const k of Object.keys(p.getState().upgrades)) while (p.purchaseUpgrade(k)); }      // TSP_FITTED=1: everything the shop sells
    window.gameState?.setState?.('playing');
    g.loadLevel(level); g.start(); g.resume?.();
    await new Promise((r) => setTimeout(r, 1200));
    g.isRunning = false;                                   // we own the clock
    if (quality) g.postFX?.setQuality?.(quality);
    const DT = 1 / 60, held = new Set();
    const fire = (t, c) => window.dispatchEvent(new KeyboardEvent(t, { code: c, key: c, bubbles: true }));
    const H = window.__H = {};
    H.g = g; H.DT = DT;
    // The checks push with a key and coast by letting go of it, so that they can measure both.
    g.setGameplay({ ...g.gameplay, autoPush: false });
    H.down = (c) => { if (!held.has(c)) { fire('keydown', c); held.add(c); } };
    H.up = (c) => { if (held.delete(c)) fire('keyup', c); };
    H.releaseAll = () => { for (const c of [...held]) H.up(c); };
    H.step = (n = 1) => { for (let i = 0; i < n; i++) g.fixedUpdate(DT); };
    H.V = g.chair.position.constructor;
    H.pos = () => g.chairBody.translation();
    H.vel = () => g.chairBody.linvel();
    H.yaw = () => { const q = g.chairBody.rotation(); return Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.z * q.z)); };
    H.wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
    H.clear = () => {
      H.releaseAll(); H.step(1);
      try { if (g.grindSystem.isGrinding()) g.grindSystem.forceEndGrind(); } catch {}
      try { g.endGrind?.(); } catch {}
      g.balance?.reset?.(); g.destructibles?.reset?.(); g.score?.resetCombo?.();
      g.wallriding = false; g.lipping = false; g.vertAir = false; g.wallCooldown = 0; g.wallRollTarget = 0;
      g.carriedSpeed = 0; g.prevSpeed = 0; g.pinnedFor = 0; g.bailRecovery = 0; g.spinVel = 0; g.stunts?.reset?.();
      g.turnRate = 0; g.turnCommand = 0; g.ollieBufferedAt = -Infinity; g.ollieCoyoteUsed = false;
      g.activeTrick = null; g.heldGrabId = null; g.grindTrick = null; g.cumulativeSpinDegrees = 0;
      g.playerState.isGrounded = true; g.playerState.isAirborne = false; g.playerState.isGrinding = false; g.playerState.isManualing = false; g.playerState.airTime = 0;
    };
    H.place = (x, y, z, yaw, speed = 0) => {
      const Z = { x: 0, y: 0, z: 0 };
      g.physics.setPosition(g.chairBody, { x, y, z }); g.physics.setRotationY(g.chairBody, yaw);
      g.physics.setVelocity(g.chairBody, { x: Math.sin(yaw) * speed, y: 0, z: Math.cos(yaw) * speed }); g.physics.setAngularVelocity(g.chairBody, Z);
      g.carriedSpeed = speed; g.prevSpeed = speed;
    };
    H.region = (p) => {
      if (p.x >= 33) return 'pool'; if (p.x >= 23.2) return 'corridorE';
      if (p.x <= -33) return 'server'; if (p.x <= -23.2) return 'corridorW';
      return p.y > 3.6 ? 'mezzanine' : 'atrium';
    };
    /** One full frame through the game's own loop body (env rig, HUD, post), without stepping. */
    H.renderFrame = () => {
      const raf = window.requestAnimationFrame; window.requestAnimationFrame = () => 0;
      g.accumulator = DT;   // draw the latest step exactly, not a blend with an older one
      g.isPaused = true; g.isRunning = true; g.lastTime = performance.now() - 16;
      g.renderer.info.autoReset = false; g.renderer.info.reset();
      g.loop(performance.now());
      const info = { calls: g.renderer.info.render.calls, tris: g.renderer.info.render.triangles };
      g.isRunning = false; g.isPaused = false; window.requestAnimationFrame = raf;
      return info;
    };
  }, { level, quality, fitted: !!process.env.TSP_FITTED });
  const close = async () => { await browser.close().catch(() => {}); try { process.kill(-server.pid, 'SIGKILL'); } catch { server.kill('SIGKILL'); } };
  return { page, errors, close };
}

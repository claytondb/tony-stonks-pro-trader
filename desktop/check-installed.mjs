#!/usr/bin/env node
/** Start an installed copy of the app with its window hidden and a throwaway profile; report what it runs on and how fast. No dependencies. */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const exe = process.argv[2], port = 9377, profile = mkdtempSync(join(tmpdir(), 'tsp-check-')), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const p = spawn(exe, [`--remote-debugging-port=${port}`, `--user-data-dir=${profile}`], { env: { ...process.env, TSP_HIDDEN: '1' }, stdio: 'ignore' });
let gone = false; p.once('exit', () => { gone = true; });
try {
  let t; for (let i = 0; i < 60 && !t; i++) { await wait(500); try { t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === 'page'); } catch {} }
  if (!t) throw new Error('the app did not start');
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
  let id = 0; const pend = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); pend.get(d.id)?.(d.result); };
  const ev = (expression) => new Promise((r) => { pend.set(++id, r); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } })); }).then((r) => { if (r?.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description); return r?.result?.value; });
  for (let i = 0; i < 120 && !(await ev('!!window.game && document.querySelector("#loading")?.classList.contains("hidden")')); i++) await wait(500);
  console.log(JSON.stringify(await ev(`(async()=>{const g=window.game;window.gameState?.setState?.('playing');g.loadLevel('ch1_office');g.start();g.resume?.();const t0=g.simTime;let n=0;const s=performance.now();await new Promise(r=>{const f=()=>{n++;performance.now()-s<6000?requestAnimationFrame(f):r()};f()});const gl=g.renderer.getContext(),d=gl.getExtension('WEBGL_debug_renderer_info');
    return{url:location.href,gpu:gl.getParameter(d.UNMASKED_RENDERER_WEBGL),frames:n,simulated:+(g.simTime-t0).toFixed(1),office:!!g.officeInterior,graphics:g.graphics.active,desktop:!!window.tspDesktop,size:[innerWidth,innerHeight,devicePixelRatio]}})()`), null, 1));
  await ev('void window.tspDesktop.quit()').catch(() => {});
  for (let i = 0; i < 20 && !gone; i++) await wait(300);
  console.log(gone ? 'quit cleanly' : 'DID NOT QUIT');
} catch (e) { console.error('FAIL', e.message); } finally { if (!gone) p.kill(); await wait(800); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
process.exit(0);

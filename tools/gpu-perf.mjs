#!/usr/bin/env node
/**
 * GPU-PERF — real frame cost on a real graphics card. The sandbox renders in software, so every
 * visual upgrade needs this run on the owner's PC (or any machine with Chrome/Edge + a GPU).
 *
 *   node tools/gpu-perf.mjs --dist dist [--public public] [--w 1920 --h 1080 --dpr 1]
 *        [--quality high] [--only spawn,server] [--eval "js using g"] [--shots DIR] [--label x]
 *
 * No dependencies: serves the build, drives a private headless browser over CDP, renders N frames
 * per vantage with no vsync, and reports GPU ms (timer query), CPU ms and the implied frame rate.
 * Uses the MINIMUM of several batches, because the desktop is also using the card.
 */
import http from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, mkdtempSync, rmSync, statSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, extname, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const arg = (n, d = null) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const DIST = resolve(arg('dist', 'dist')), PUBLIC = arg('public') ? resolve(arg('public')) : null;
const W = +arg('w', 1920), HH = +arg('h', 1080), DPR = +arg('dpr', 1), Q = arg('quality'), LABEL = arg('label', 'run');
const ONLY = arg('only') ? arg('only').split(',') : null, SHOTS = arg('shots');
const BATCH = +arg('batch', 40), REPS = +arg('reps', 5);
const BROWSERS = [process.env.CHROMIUM_BIN, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/opt/pw-browsers/chromium'].filter(Boolean);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary' };

/** x, y, z, yaw, speed, frames — a representative spread, matching tools/vantages.mjs. */
const SPOTS = [
  { n: 'spawn', p: null }, { n: 'atrium', p: [2, 0.75, -9, -0.5], v: 11 }, { n: 'qp-row', p: [4, 0.75, -6, Math.PI], v: 9 },
  { n: 'pool', p: [41, 3.15, 11.8, Math.PI], v: 0 }, { n: 'server', p: [-41, 0.75, 8, Math.PI], v: 8 },
  { n: 'mezzanine', p: [16, 4.95, 12, -Math.PI / 2], v: 8 },
];

const server = http.createServer((q, s) => {
  const path = decodeURIComponent(q.url.split('?')[0]); const rel = path === '/' ? '/index.html' : path;
  for (const root of [DIST, PUBLIC]) {
    if (!root) continue; const f = join(root, rel);
    if (f.startsWith(root) && existsSync(f) && statSync(f).isFile()) { s.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' }); return s.end(readFileSync(f)); }
  }
  s.writeHead(404); s.end();
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`;
const profile = mkdtempSync(join(tmpdir(), 'tsp-perf-'));
const linux = process.platform === 'linux';
const chrome = spawn(BROWSERS.find((b) => existsSync(b)), ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
  `--window-size=${W},${HH}`, '--no-first-run', '--no-default-browser-check', '--mute-audio', '--disable-extensions',
  '--disable-gpu-vsync', '--disable-frame-rate-limit', '--force_high_performance_gpu', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  ...(linux ? ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : []), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const cleanup = async () => { chrome.kill(); server.close(); await new Promise((r) => setTimeout(r, 800)); try { rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); } catch {} };
process.on('uncaughtException', async (e) => { console.error(e); await cleanup(); process.exit(1); });
const wsUrl = await new Promise((r, j) => { let b = ''; const t = setTimeout(() => j(new Error('browser did not start: ' + b.slice(0, 400))), 20000); chrome.stderr.on('data', (d) => { b += d; const m = b.match(/ws:\/\/\S+/); if (m) { clearTimeout(t); r(m[0]); } }); });
const ws = new WebSocket(wsUrl); await new Promise((r) => { ws.onopen = r; });
let id = 0; const pend = new Map(); const errors = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { const p = pend.get(d.id); pend.delete(d.id); d.error ? p.j(new Error(JSON.stringify(d.error))) : p.r(d.result); } else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description?.slice(0, 200)); else if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') errors.push(d.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 700)); };
let sid; const cmd = (method, params = {}) => new Promise((r, j) => { const i = ++id; pend.set(i, { r, j }); ws.send(JSON.stringify({ id: i, method, params, ...(sid ? { sessionId: sid } : {}) })); });
const { targetId } = await cmd('Target.createTarget', { url: 'about:blank' });
sid = (await cmd('Target.attachToTarget', { targetId, flatten: true })).sessionId;
await cmd('Runtime.enable'); await cmd('Page.enable');
await cmd('Emulation.setDeviceMetricsOverride', { width: W, height: HH, deviceScaleFactor: DPR, mobile: false });
const ev = async (expression) => { const r = await cmd('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? 'eval failed'); return r.result.value; };
await cmd('Page.addScriptToEvaluateOnNewDocument', { source: `{let a=7>>>0;Math.random=()=>{a=(a+0x6d2b79f5)>>>0;let t=Math.imul(a^(a>>>15),1|a);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296}}` });
await cmd('Page.navigate', { url });
for (let i = 0; i < 300; i++) { try { if (await ev('!!window.game')) break; } catch {} await new Promise((r) => setTimeout(r, 200)); }
await ev(`(async()=>{const g=window.game;window.gameState?.setState?.('playing');g.loadLevel('ch1_office');g.start();g.resume?.();await new Promise(r=>setTimeout(r,2500));g.isRunning=false;
  ${Q ? `g.graphics ? g.graphics.set({preset:'${Q}',motionBlur:true,reflections:true,lightShafts:true}) : g.postFX?.setQuality?.('${Q}');` : ''} ${arg('eval') ? `(new Function('g',${JSON.stringify(arg('eval'))}))(g);` : ''}
  const gl=g.renderer.getContext(),ext=gl.getExtension('EXT_disjoint_timer_query_webgl2'),dbg=gl.getExtension('WEBGL_debug_renderer_info');
  const px=new Uint8Array(4);const sync=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);
  window.__R=dbg?gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL):'?';
  const frame=()=>{const raf=window.requestAnimationFrame;window.requestAnimationFrame=()=>0;g.accumulator=1/60;g.isPaused=true;g.isRunning=true;g.lastTime=performance.now()-16;g.renderer.info.autoReset=false;g.renderer.info.reset();g.loop(performance.now());g.isRunning=false;g.isPaused=false;window.requestAnimationFrame=raf;return g.renderer.info.render};
  window.__spot=async(s,batch,reps)=>{const D=c=>window.dispatchEvent(new KeyboardEvent('keydown',{code:c,key:c,bubbles:true})),U=c=>window.dispatchEvent(new KeyboardEvent('keyup',{code:c,key:c,bubbles:true}));
    if(!s.p){g.loadLevel(g.currentLevelId);for(let i=0;i<30;i++)g.fixedUpdate(1/60)}else{const[x,y,z,yaw]=s.p,Z={x:0,y:0,z:0};for(let k=0;k<2;k++){g.physics.setPosition(g.chairBody,{x,y,z});g.physics.setRotationY(g.chairBody,yaw);g.physics.setVelocity(g.chairBody,{x:Math.sin(yaw)*s.v,y:0,z:Math.cos(yaw)*s.v});g.physics.setAngularVelocity(g.chairBody,Z);g.carriedSpeed=s.v;g.prevSpeed=s.v;g.fixedUpdate(1/60)}g.cameraController.snap?.();D('KeyW');for(let i=0;i<14;i++)g.fixedUpdate(1/60);U('KeyW')}
    for(let i=0;i<20;i++)frame();sync();let best=1e9,cpu=1e9,gpu=1e9,info;
    for(let r=0;r<reps;r++){let q=null;if(ext){q=gl.createQuery();gl.beginQuery(ext.TIME_ELAPSED_EXT,q)}
      const t0=performance.now();for(let i=0;i<batch;i++)info=frame();const t1=performance.now();if(q)gl.endQuery(ext.TIME_ELAPSED_EXT);sync();const t2=performance.now();
      best=Math.min(best,(t2-t0)/batch);cpu=Math.min(cpu,(t1-t0)/batch);
      if(q){for(let i=0;i<200&&!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE);i++)await new Promise(r=>setTimeout(r,5));if(!gl.getParameter(ext.GPU_DISJOINT_EXT)&&gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE))gpu=Math.min(gpu,gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6/batch);gl.deleteQuery(q)}
      await new Promise(r=>setTimeout(r,30))}
    return{frame:+best.toFixed(2),cpu:+cpu.toFixed(2),gpu:gpu<1e8?+gpu.toFixed(2):null,fps:Math.round(1000/best),calls:info.calls,ktris:Math.round(info.triangles/1000)}};
  return 1})()`);
console.log(`# ${LABEL} ${W}x${HH}@${DPR} on ${await ev('window.__R')}`);
const out = {};
for (const s of SPOTS) {
  if (ONLY && !ONLY.includes(s.n)) continue;
  out[s.n] = await ev(`window.__spot(${JSON.stringify(s)},${BATCH},${REPS})`);
  console.log(s.n.padEnd(10), JSON.stringify(out[s.n]));
  if (SHOTS) { mkdirSync(SHOTS, { recursive: true }); const r = await cmd('Page.captureScreenshot', { format: 'jpeg', quality: 88 }); writeFileSync(join(SHOTS, `${LABEL}-${s.n}.jpg`), Buffer.from(r.data, 'base64')); }
}
if (errors.length) console.log('ERRORS', [...new Set(errors)].slice(0, 4));
await cleanup(); process.exit(0);

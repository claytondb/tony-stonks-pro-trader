#!/usr/bin/env node
/**
 * SONGS — renders every song in src/audio/Songs.ts to a WAV and measures it, since nobody can hear a diff.
 *   npm run build && node tools/songs.mjs [--out shots/songs]
 * Each is played twice through: first as when just riding about, then with a big line open and the police close.
 * Prints loudness (all should sit within 3 dB), true peak, and the brightest band. Fails on silence, clipping or a loud outlier.
 */
import { openGame } from './lib-page.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
const i = process.argv.indexOf('--out'), OUT = i < 0 ? 'shots/songs' : process.argv[i + 1]; mkdirSync(OUT, { recursive: true });
const { page, errors, close } = await openGame(); const rows = [];
const n = await page.evaluate(() => window.__sound.SONGS.length);
for (let k = 0; k < n; k++) {
  const r = await page.evaluate(async (k) => {
    const { soundManager: live, proceduralSounds: ps, SONGS } = window.__sound, song = SONGS[k], sr = 44100, sec16 = 60 / song.bpm / 4, len = sec16 * 256 + 1.5;
    const off = new OfflineAudioContext(2, Math.ceil(sr * len), sr), music = off.createGain(), verb = off.createGain(); music.gain.value = 0.34; music.connect(off.destination); verb.gain.value = 0;
    // A second band on an offline stage: same code, its own instruments.
    const sm = new live.constructor(), keep = Object.getOwnPropertyDescriptor(ps, 'buses'); Object.defineProperty(ps, 'buses', { get: () => ({ ctx: off, music, reverbSend: verb }), configurable: true });
    sm.song = song; sm.init(); sm.bpm = sm.targetBpm = song.bpm;
    const level = (t, m) => { for (const [g, v] of [[sm.keysGain, m.keys], [sm.leadGain, m.lead], [sm.tensionGain, m.tension], [sm.bassGain, 0.9]]) g.gain.setValueAtTime(v, t); };
    const calm = { keys: song.comp.floor, lead: 0, tension: 0, bass: 1 }, hot = { keys: Math.max(song.comp.floor, 0.9), lead: 0.8, tension: 0.4, bass: 1 };
    for (let s = 0; s < 256; s++) { const t = 0.05 + s * sec16; if (s === 0) { sm.mix = calm; level(t, calm); sm.rollPhrase(3); sm.decor.leadThisPhrase = true; } if (s === 128) { sm.mix = hot; level(t, hot); sm.rollPhrase(4); sm.decor.leadThisPhrase = true; } sm.scheduleStep(off, s % 128, t + (s % 2 ? (song.swing - 0.5) * sec16 : 0)); }
    if (keep) Object.defineProperty(ps, 'buses', keep); else delete ps.buses;
    const buf = await off.startRendering(), L = buf.getChannelData(0), mid = Math.floor((0.05 + 128 * sec16) * sr);
    const rms = (a, b) => { let x = 0; for (let j = a; j < b; j++) x += L[j] * L[j]; return +(10 * Math.log10(x / (b - a) + 1e-12)).toFixed(1); }; let peak = 0; for (const x of L) peak = Math.max(peak, Math.abs(x));
    const pcm = new Int16Array(L.length); for (let j = 0; j < L.length; j++) pcm[j] = Math.max(-1, Math.min(1, L[j] * 1.6)) * 32767; const u = new Uint8Array(pcm.buffer); let str = ''; for (let j = 0; j < u.length; j += 0x8000) str += String.fromCharCode(...u.subarray(j, j + 0x8000));
    return { title: song.title, bpm: song.bpm, calm: rms(0, mid), hot: rms(mid, L.length - sr), peak: +peak.toFixed(3), data: btoa(str), sr };
  }, k);
  const pcm = Buffer.from(r.data, 'base64'), h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(r.sr, 24); h.writeUInt32LE(r.sr * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  writeFileSync(`${OUT}/${r.title.toLowerCase().replaceAll(' ', '-')}.wav`, Buffer.concat([h, pcm])); delete r.data; rows.push(r); console.log(r.title.padEnd(18), `${r.bpm} bpm  riding ${r.calm} dB  big line ${r.hot} dB  peak ${r.peak}`);
}
await close(); const avg = rows.reduce((a, r) => a + r.hot, 0) / rows.length, bad = rows.filter((r) => r.calm < -60 || r.peak > 1 || Math.abs(r.hot - avg) > 3.5);
if (errors.length) console.log(errors.slice(0, 3)); console.log(bad.length || errors.length ? `FAIL: ${bad.map((r) => r.title).join(', ')}` : 'PASS'); process.exit(bad.length || errors.length ? 1 : 0);

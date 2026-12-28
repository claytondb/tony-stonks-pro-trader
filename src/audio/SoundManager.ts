/**
 * Sound Manager — the procedural MUSIC engine and the audio director.
 *
 * ProceduralSounds.ts owns the AudioContext, the mixer buses and every sound
 * effect. This file borrows those buses and adds the two things that turn a pile
 * of sound effects into a soundtrack:
 *
 *   1. A generative score: drums, bass, comping keys and a lead motif, written
 *      on a lookahead scheduler against the AudioContext clock.
 *   2. A director: one `update()` per frame that reads the game's state and
 *      decides which musical layers are playing and how hard.
 *
 * There are no audio files. Everything is oscillators, filtered noise and
 * envelopes, same as the SFX.
 *
 * ---------------------------------------------------------------------------
 * WHY THE MUSIC IS WRITTEN THIS WAY
 * ---------------------------------------------------------------------------
 * The brief is "pleasant for ten minutes", and the failure mode of generative
 * game music is either (a) a random note generator, which has no memory and
 * therefore no groove, or (b) a four-bar loop, which becomes wallpaper in ninety
 * seconds. This engine avoids both:
 *
 *  KEY      A dorian (A B C D E F# G). Dorian is minor but has a raised 6th, so
 *           it reads as "cool and moving" rather than "sad". It is the mode of
 *           basically every heist/funk cue ever written, which is the register a
 *           game about stealing an office chair should sit in.
 *
 *  HARMONY  A four-bar vamp, Am7 | Am7 | Cmaj7 | D9, repeated as an eight-bar
 *           phrase whose last bar swaps to G6 as a turnaround. Every chord is
 *           diatonic to A dorian, so no voice-leading can produce a wrong note
 *           and the trick stings (A minor pentatonic) are always consonant with
 *           whatever the band is playing. That is the reason the two systems
 *           share a key: SFX and music must never collide.
 *
 *  GROOVE   16th-note grid with ~56% swing. Swing is the single biggest reason
 *           a programmed pattern sounds like music instead of a metronome.
 *           Velocity is accented on the beat and ghosted off it.
 *
 *  REPETITION WITH VARIATION
 *           The engine holds a fixed skeleton (kick on 1 and the "and" of 3,
 *           backbeat snare) so the groove never dissolves, and re-rolls the
 *           decorations — ghost snares, 16th hats, bass passing notes, whether
 *           the lead plays this phrase — from a PRNG that is re-seeded every
 *           eight bars. So it is the same tune every time round and a different
 *           performance every time round. That is what makes it survive ten
 *           minutes; a human drummer does exactly this.
 *
 *  ARRANGEMENT
 *           Layers enter and leave on the game state, always at a bar line so an
 *           entry never sounds like a glitch. Riding around is drums + bass.
 *           Open a combo and the keys come in. Push the multiplier and the lead
 *           motif arrives. Get chased and the tension layer (toms, ride, a
 *           dissonant pad) stacks on top and the tempo pushes up a few BPM.
 *           The score therefore reports on the player's own play.
 */

import { proceduralSounds, type SmashMaterial } from './ProceduralSounds';
import { SONGS, type Chord, type Song } from './Songs';

// ---------------------------------------------------------------------------
// Music theory constants
// ---------------------------------------------------------------------------

/** A2 = 110 Hz is the tonic. Everything is expressed in semitones from here. */
const TONIC_HZ = 110;

const hz = (semitones: number) => TONIC_HZ * Math.pow(2, semitones / 12);

/** A dorian, in semitones above the tonic. */
const DORIAN = [0, 2, 3, 5, 7, 9, 10];

const STEPS_PER_BAR = 16;   // 16th notes
const BARS = 8;
const TOTAL_STEPS = STEPS_PER_BAR * BARS;

// ---------------------------------------------------------------------------
// Utility
// ---------------------------------------------------------------------------

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const clamp01 = (v: number) => clamp(v, 0, 1);

/** mulberry32 — small, fast, and reproducible from a seed. */
function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Director input
// ---------------------------------------------------------------------------

/** Everything the audio director needs to know, sampled once per frame. */
export interface AudioGameState {
  /** Player speed, m/s. */
  speed: number;
  /** Grounded and rolling (not grinding, not airborne). */
  rolling: boolean;
  /** 0 = carpet, 1 = hard floor. */
  hardness: number;
  /** Currently locked onto a rail. */
  grinding: boolean;
  /** Grind/manual balance, 0..1 with 0.5 centred. */
  balance: number;
  /** Is a combo line open. */
  comboOpen: boolean;
  /** Current combo multiplier. */
  multiplier: number;
  /** PoliceSquad.heatLevel, 0..1. */
  heat: number;
}

/** Legacy names kept so older call sites keep compiling. */
export type SoundName =
  | 'push' | 'jump' | 'land' | 'grind' | 'grindLoop' | 'grindEnd'
  | 'trick' | 'combo' | 'special' | 'bail' | 'menuSelect' | 'menuBack' | 'pause';

// ---------------------------------------------------------------------------

export class SoundManager {
  private started = false;

  // ---- music transport ------------------------------------------------------
  private playing = false;
  private timer: ReturnType<typeof setInterval> | null = null;
  private step = 0;                 // 0 .. TOTAL_STEPS-1
  private nextStepTime = 0;         // AudioContext time of the next 16th
  private bpm = 102;
  private targetBpm = 102;
  private song: Song = SONGS[0];
  private guitarIn: GainNode | null = null;
  /** Evens the songs out: guitars are louder than a clavinet for the same meter reading. */
  private songBus: GainNode | null = null;
  private rng = makeRng(0x5f3a91);
  private phraseSeed = 1;

  /** Decorations re-rolled once per phrase; see the class docstring. */
  private decor = {
    ghostSnare: false,
    hats16: false,
    bassCell: 0,
    leadThisPhrase: true,
    leadOctave: 0,
  };

  private readonly LOOKAHEAD = 0.12;   // seconds of notes scheduled in advance
  private readonly TICK_MS = 25;

  // ---- music mixer ----------------------------------------------------------
  private drumGain: GainNode | null = null;
  private bassGain: GainNode | null = null;
  private keysGain: GainNode | null = null;
  private leadGain: GainNode | null = null;
  private tensionGain: GainNode | null = null;
  private leadDelay: DelayNode | null = null;

  // ---- director state -------------------------------------------------------
  /** Smoothed 0..1 "how much is going on", drives which layers are up. */
  private intensity = 0;
  /** Layer levels are only committed at a bar line; these are the pending ones. */
  private pendingLevels = { keys: 0, lead: 0, tension: 0, bass: 1 };
  /** What the last bar line agreed to. The arrangement only changes on a bar. */
  private committed = { keys: 0, lead: 0, tension: 0, bass: 1 };
  /**
   * The committed arrangement after the legibility trims — what the mixer is
   * actually at, and what decides whether a part gets NOTES scheduled at all.
   */
  private mix = { keys: 0, lead: 0, tension: 0, bass: 1 };
  /** Last value written to each gain node, so a settled frame writes nothing. */
  private written = { keys: -1, lead: -1, tension: -1, bass: -1 };
  /**
   * 0..1 — how much of the SFX channel is currently spoken for by sounds the
   * player is actively steering with. The grind bed is the whole reason this
   * exists: it is a continuous, mid-band, balance-carrying sound, and if the
   * comping keys and the lead hook are sitting on top of it the player cannot
   * hear the thing they are balancing on.
   */
  private clarity = 0;

  private prevComboOpen = false;
  /** True once a chase got properly hot; gates the one "lost them" cadence. */
  private chaseArmed = false;

  // =========================================================================
  // Lifecycle
  // =========================================================================

  /**
   * Build the music mixer on top of the SFX engine's buses. Safe to call more
   * than once and safe to call before any user gesture — the scheduler refuses
   * to run until the context is actually running.
   */
  init(): void {
    if (this.started) return;
    proceduralSounds.init();
    const buses = proceduralSounds.buses;
    if (!buses) return;
    const { ctx, music, reverbSend } = buses;
    const bus = (this.songBus = ctx.createGain()); bus.gain.value = this.song.level; bus.connect(music);

    this.drumGain = ctx.createGain();
    this.drumGain.gain.value = 0.78;
    this.drumGain.connect(bus);

    this.bassGain = ctx.createGain();
    this.bassGain.gain.value = 0.9;
    this.bassGain.connect(bus);

    this.keysGain = ctx.createGain();
    this.keysGain.gain.value = 0;
    this.keysGain.connect(bus);
    const keysVerb = ctx.createGain();
    keysVerb.gain.value = 0.22;
    this.keysGain.connect(keysVerb);
    keysVerb.connect(reverbSend);

    // The guitarist's amp: everything he plays goes through one overdriven stage and one speaker.
    this.guitarIn = ctx.createGain(); this.guitarIn.gain.value = 1.6;
    const amp = ctx.createWaveShaper(), curve = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = (i / 511.5 - 1) * 3.2; curve[i] = Math.tanh(x + 0.18) - Math.tanh(0.18); } amp.curve = curve; amp.oversample = '2x';
    const low = ctx.createBiquadFilter(); low.type = 'highpass'; low.frequency.value = 95; const mid = ctx.createBiquadFilter(); mid.type = 'peaking'; mid.frequency.value = 1900; mid.Q.value = 0.8; mid.gain.value = 4;
    const cab = ctx.createBiquadFilter(); cab.type = 'lowpass'; cab.frequency.value = 3900; cab.Q.value = 0.6; const out = ctx.createGain(); out.gain.value = 0.15;
    this.guitarIn.connect(amp); amp.connect(low); low.connect(mid); mid.connect(cab); cab.connect(out); out.connect(this.keysGain);

    this.leadGain = ctx.createGain();
    this.leadGain.gain.value = 0;
    this.leadGain.connect(bus);

    // Dotted-8th delay on the lead. At 102 BPM a dotted 8th is 0.441 s. Feedback
    // is low enough that the echoes fall inside the next bar instead of smearing
    // the harmony, which is what makes a delay feel like part of the groove.
    this.leadDelay = ctx.createDelay(1.5);
    this.leadDelay.delayTime.value = (60 / this.bpm) * 0.75;
    const fb = ctx.createGain();
    fb.gain.value = 0.34;
    const damp = ctx.createBiquadFilter();
    damp.type = 'lowpass';
    damp.frequency.value = 2400;      // each repeat is darker: depth without mud
    const wet = ctx.createGain();
    wet.gain.value = 0.34;
    this.leadGain.connect(this.leadDelay);
    this.leadDelay.connect(damp);
    damp.connect(fb);
    fb.connect(this.leadDelay);
    damp.connect(wet);
    wet.connect(bus);
    const leadVerb = ctx.createGain();
    leadVerb.gain.value = 0.18;
    this.leadGain.connect(leadVerb);
    leadVerb.connect(reverbSend);

    this.tensionGain = ctx.createGain();
    this.tensionGain.gain.value = 0;
    this.tensionGain.connect(bus);
    const tenVerb = ctx.createGain();
    tenVerb.gain.value = 0.25;
    this.tensionGain.connect(tenVerb);
    tenVerb.connect(reverbSend);

    this.started = true;
  }

  /** Start the score. No-op until the AudioContext has been unlocked. */
  startMusic(): void {
    if (!this.started) this.init();
    if (this.playing) return;
    const buses = proceduralSounds.buses;
    if (!buses) return;

    this.playing = true;
    this.step -= this.step % STEPS_PER_BAR;      // back from a pause: pick the tune up at the top of the bar it stopped in
    this.nextStepTime = buses.ctx.currentTime + 0.08;
    this.rollPhrase(0);

    if (this.timer === null) {
      this.timer = setInterval(() => this.scheduleAhead(), this.TICK_MS);
    }
  }

  get playingNow(): { title: string; by: string } { return this.song; }

  /** The next song, from the top. Each is heard once before any comes round again. Returns what is on now. */
  nextSong(): { title: string; by: string } {
    if (!this.queue.length) { this.queue = SONGS.filter((s) => s !== this.song); for (let i = this.queue.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [this.queue[i], this.queue[j]] = [this.queue[j], this.queue[i]]; } }
    this.song = this.queue.pop()!; this.bpm = this.targetBpm = this.song.bpm; this.step = 0; if (this.songBus) this.songBus.gain.value = this.song.level;
    const ctx = proceduralSounds.buses?.ctx; if (ctx) this.nextStepTime = Math.max(this.nextStepTime, ctx.currentTime + 0.12);
    this.pendingLevels.keys = this.committed.keys = this.song.comp.floor; this.songSince = ctx?.currentTime ?? 0;
    this.onSong?.(this.song); return this.song;
  }
  private queue: Song[] = [];
  private songSince = 0;
  /** Hears about every song as it comes on. */
  onSong: ((song: { title: string; by: string }) => void) | null = null;

  stopMusic(): void {
    this.playing = false;
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  get musicPlaying(): boolean { return this.playing; }

  /** Silence everything and release the continuous SFX beds. */
  shutdown(): void {
    this.stopMusic();
    proceduralSounds.stopAllLoops();
  }

  // =========================================================================
  // Mixer passthrough
  // =========================================================================

  setMasterVolume(v: number): void { proceduralSounds.setMasterVolume(v); }
  setMusicVolume(v: number): void { proceduralSounds.setMusicVolume(v); }
  setSfxVolume(v: number): void { proceduralSounds.setSfxVolume(v); }
  getMasterVolume(): number { return proceduralSounds.getMasterVolume(); }
  getMusicVolume(): number { return proceduralSounds.getMusicVolume(); }
  getSfxVolume(): number { return proceduralSounds.getSfxVolume(); }
  setMuted(m: boolean): void { proceduralSounds.setMuted(m); }
  isMuted(): boolean { return proceduralSounds.isMuted(); }

  pauseAll(): void { proceduralSounds.setMuted(true); }
  resumeAll(): void { proceduralSounds.setMuted(false); }

  /** Legacy one-shot dispatch, mapped onto the procedural voices. */
  play(name: SoundName): void {
    switch (name) {
      case 'push': proceduralSounds.playPush(); break;
      case 'jump': proceduralSounds.playOllie(0.5); break;
      case 'land': proceduralSounds.playLand(0.4); break;
      case 'grind': proceduralSounds.playGrindStart(); break;
      case 'grindLoop': proceduralSounds.startGrindLoop(); break;
      case 'grindEnd': proceduralSounds.stopGrindLoop(); break;
      case 'trick': proceduralSounds.playTrick(500); break;
      case 'combo': proceduralSounds.playComboLanded(2); break;
      case 'special': proceduralSounds.playSpecialReady(); break;
      case 'bail': proceduralSounds.playBail(); break;
      case 'menuSelect': proceduralSounds.playMenuSelect(); break;
      case 'menuBack': proceduralSounds.playMenuBack(); break;
      case 'pause': proceduralSounds.playMenuBack(); break;
    }
  }

  // Convenience wrappers so callers only need one import.
  smash(material: SmashMaterial, impulse: number): void { proceduralSounds.playSmash(material, impulse); }
  policeSpotted(): void { proceduralSounds.playPoliceWhistle(); }
  policeLost(): void { proceduralSounds.playPoliceLost(); }

  // =========================================================================
  // THE DIRECTOR
  // =========================================================================

  /**
   * Sample the game once per frame. This drives the continuous SFX beds that
   * need per-frame parameters and decides the musical arrangement.
   *
   * @param dt frame time in seconds
   */
  update(dt: number, s: AudioGameState): void {
    // ---- continuous SFX beds ---------------------------------------------
    proceduralSounds.updateWheelRoll(s.speed, s.rolling, s.hardness);
    if (s.grinding) proceduralSounds.updateGrind(s.speed, s.balance);
    proceduralSounds.setComboState(s.comboOpen, s.multiplier);
    proceduralSounds.updatePolice(s.heat);

    // ---- edge events the director owns ------------------------------------
    // Latched, not level-triggered. Heat rattles across any fixed threshold as a
    // pursuit peters out; the probe caught the "lost them" cadence firing seven
    // times in 26 s. The latch only arms once the chase was genuinely on (0.5)
    // and only fires once it is genuinely over (0.06).
    if (s.heat > 0.5) this.chaseArmed = true;
    if (this.chaseArmed && s.heat < 0.06) {
      this.chaseArmed = false;
      proceduralSounds.playPoliceLost();
    }
    this.prevComboOpen = s.comboOpen;

    // ---- musical intensity -------------------------------------------------
    // Three independent drivers, taken at their max so any one can carry the
    // arrangement: how big the current line is, how hot the chase is, how fast
    // the player is going.
    //
    // The combo term used to be 0.35 + (m-1)/8, which saturates at x9. Measured
    // play reaches x25, so across a whole benchmark run the intensity sat at
    // 1.000 and keys, lead and tension were all up for 92% of the samples — the
    // "reactive" score was a static one. Logarithmic over a x28 range means the
    // arrangement is still opening up on the twentieth trick of a line.
    const comboDrive = s.comboOpen
      ? clamp01(0.30 + 0.62 * Math.log(Math.max(1, s.multiplier)) / Math.log(28))
      : 0;
    // Speed must not be able to ADD a layer on its own. The old curve reached
    // 0.32 at 15 m/s, which crosses the 0.30 keys threshold, so simply going
    // fast stacked another part onto the mix at exactly the moment every other
    // system in the game was also peaking. Capped at 0.28 it can still push the
    // arrangement towards a layer, but only a combo or a chase can open one.
    const speedDrive = clamp01((s.speed - 4) / 9) * 0.28;
    const target = clamp01(Math.max(comboDrive, s.heat, speedDrive));

    // Rise fast (the music should react), fall slow (no flapping between layers).
    const tau = target > this.intensity ? 0.5 : 2.5;
    this.intensity += (target - this.intensity) * (1 - Math.exp(-dt / tau));

    // Chase pushes the tempo. 102 -> 112 BPM is enough to feel without the
    // groove changing character.
    this.targetBpm = this.song.bpm + this.song.push * clamp01(s.heat);

    // Layer levels are staged here and committed at the next bar line, so a
    // part never enters in the middle of a beat.
    const i = this.intensity;
    this.pendingLevels.bass = 1;
    this.pendingLevels.keys = Math.max(this.song.comp.floor, i > 0.30 ? clamp01((i - 0.30) / 0.28) * 0.9 : 0);
    this.pendingLevels.lead = i > 0.62 ? clamp01((i - 0.62) / 0.26) * 0.8 : 0;
    // Tension is the chase layer, but a monster line earns it too: a x20 combo
    // is its own kind of danger and the ride pattern is what makes the top of a
    // line feel like it is running out of road.
    const heatTension = s.heat > 0.4 ? clamp01((s.heat - 0.4) / 0.4) * 0.85 : 0;
    const comboTension = i > 0.86 ? clamp01((i - 0.86) / 0.12) * 0.55 : 0;
    this.pendingLevels.tension = Math.max(heatTension, comboTension);

    // ---- the mix's share of the attention budget ---------------------------
    // Rise fast so the grind is legible the instant you lock on; fall slowly so
    // the band comes back in over a bar rather than snapping back.
    const need = Math.max(
      s.grinding ? 1 : 0,
      s.comboOpen ? clamp01((s.multiplier - 6) / 10) * 0.6 : 0,
    );
    const ctau = need > this.clarity ? 0.15 : 0.6;
    this.clarity += (need - this.clarity) * (1 - Math.exp(-dt / ctau));
    this.applyMix();
  }

  /**
   * Push the committed arrangement through the legibility trims and into the
   * mixer. Two rules, and they are the same rule the visuals are getting:
   *
   *   1. When the player is riding something they have to hear (the grind bed,
   *      a big combo riser), the parts that share its register step back.
   *   2. The chase layer and the lead hook may not both be at full. A chase is
   *      already the loudest thing the arrangement can say; adding the hook on
   *      top does not make it more urgent, it makes it less legible.
   *
   * A trimmed-away part is not merely quiet: scheduleStep stops writing its
   * notes at all, so the voice count comes down with the level.
   */
  private applyMix(): void {
    const c = this.committed;
    const cl = this.clarity;
    const tensionMask = Math.min(1, c.tension / 0.55);

    this.mix.bass = c.bass;
    this.mix.tension = c.tension * (1 - 0.25 * cl);
    this.mix.keys = c.keys * (1 - 0.45 * cl) * (1 - 0.30 * tensionMask);
    this.mix.lead = c.lead * (1 - 0.70 * cl) * (1 - 0.55 * tensionMask);

    const buses = proceduralSounds.buses;
    if (!buses) return;
    const t = buses.ctx.currentTime;
    // 120 ms: long enough not to click, short enough to feel deliberate.
    if (Math.abs(this.mix.keys - this.written.keys) > 0.01) {
      this.written.keys = this.mix.keys;
      this.keysGain?.gain.setTargetAtTime(this.mix.keys, t, 0.12);
    }
    if (Math.abs(this.mix.lead - this.written.lead) > 0.01) {
      this.written.lead = this.mix.lead;
      this.leadGain?.gain.setTargetAtTime(this.mix.lead, t, 0.12);
    }
    if (Math.abs(this.mix.tension - this.written.tension) > 0.01) {
      this.written.tension = this.mix.tension;
      this.tensionGain?.gain.setTargetAtTime(this.mix.tension, t, 0.15);
    }
    if (Math.abs(this.mix.bass - this.written.bass) > 0.01) {
      this.written.bass = this.mix.bass;
      this.bassGain?.gain.setTargetAtTime(this.mix.bass, t, 0.12);
    }
  }

  /** Was a combo open on the previous director frame. */
  get lastComboOpen(): boolean { return this.prevComboOpen; }

  // =========================================================================
  // Scheduler
  // =========================================================================

  private scheduleAhead(): void {
    const buses = proceduralSounds.buses;
    if (!buses || !this.playing) return;
    const ctx = buses.ctx;
    // Nothing may be scheduled while the context is suspended: currentTime is
    // frozen, so the while-loop below would never terminate.
    if (ctx.state !== 'running') return;

    // If the tab was backgrounded the clock ran on without us. Resync rather
    // than trying to catch up by playing a hundred notes at once.
    if (this.nextStepTime < ctx.currentTime - 0.25) {
      this.nextStepTime = ctx.currentTime + 0.02;
    }

    let guard = 0;
    while (this.nextStepTime < ctx.currentTime + this.LOOKAHEAD && guard++ < 64) {
      const barStep = this.step % STEPS_PER_BAR;

      if (barStep === 0) this.onBarLine(ctx, this.step / STEPS_PER_BAR);

      // Swing: push the odd 16ths late. Only the off-16ths move; the 8th-note
      // grid stays put, which is what a shuffle actually is.
      const sec16 = (60 / this.bpm) / 4;
      const swingOffset = (this.step % 2 === 1) ? (this.song.swing - 0.5) * 2 * sec16 * 0.5 : 0;
      this.scheduleStep(ctx, this.step, this.nextStepTime + swingOffset);

      this.nextStepTime += sec16;
      this.step = (this.step + 1) % TOTAL_STEPS;
    }
  }

  /** Commit staged layer levels and re-roll the decorations at phrase starts. */
  private onBarLine(ctx: AudioContext, bar: number): void {
    const t = ctx.currentTime;
    // The arrangement decision lands here, on the bar. The crossfade itself is
    // applyMix()'s job, because the legibility trims move between bar lines and
    // the grind must not have to wait two seconds to be heard.
    this.committed.keys = this.pendingLevels.keys;
    this.committed.lead = this.pendingLevels.lead;
    this.committed.tension = this.pendingLevels.tension;
    this.committed.bass = this.pendingLevels.bass;
    this.applyMix();

    // Tempo only moves at a bar line, so the delay time and the grid stay sane.
    this.bpm += (this.targetBpm - this.bpm) * 0.5;
    if (this.leadDelay) {
      this.leadDelay.delayTime.setTargetAtTime((60 / this.bpm) * 0.75, t, 0.3);
    }

    if (bar === 0) {
      this.rollPhrase(++this.phraseSeed);
      if (t - this.songSince > 170) this.nextSong();      // about as long as a song lasts
    }
  }

  /**
   * Re-roll the decorations for the next eight bars. The skeleton (kick on 1
   * and the "and" of 3, backbeat snare, root bass on the downbeat) is never
   * touched — only the ornaments change, which is exactly how a band keeps a
   * vamp alive without losing it.
   */
  private rollPhrase(seed: number): void {
    this.rng = makeRng(0x5f3a91 ^ (seed * 2654435761));
    const r = this.rng;
    this.decor.ghostSnare = r() < 0.65;
    this.decor.hats16 = r() < 0.55;
    this.decor.bassCell = Math.floor(r() * 3);
    // The lead rests roughly one phrase in three. Silence is what stops a motif
    // becoming a nag over ten minutes.
    this.decor.leadThisPhrase = r() < 0.68;
    this.decor.leadOctave = r() < 0.3 ? 12 : 0;
  }

  // =========================================================================
  // Pattern
  // =========================================================================

  private scheduleStep(ctx: AudioContext, step: number, t: number): void {
    const bar = Math.floor(step / STEPS_PER_BAR);
    const s = step % STEPS_PER_BAR;
    const chord = this.song.phrase[bar], D = this.song.drums, odd = bar % 2;
    const lastBar = bar === BARS - 1;
    const r = this.rng;

    // ---------------- drums ------------------------------------------------
    const k = D.kick[odd][s], sn = D.snare[odd][s], h = D.hat[odd][s];
    if (k !== '.' || (lastBar && s === 14)) this.kick(ctx, t, k === 'x' ? 0.72 : 1);
    if (sn !== '.') this.snare(ctx, t, sn === 'x' ? 0.3 : 1);
    else if (this.song.loose && this.decor.ghostSnare && (s === 7 || s === 15) && r() < 0.5) this.snare(ctx, t, 0.22);   // ghost: felt, not heard
    if (h !== '.') this.hat(ctx, t, h === 'X' ? 0.5 : 0.3, h === 'o');
    else if (this.song.loose && this.decor.hats16) this.hat(ctx, t, 0.16, false);

    // End-of-phrase fill.
    if (lastBar && s >= 12) {
      this.tom(ctx, t, 150 + (s - 12) * 34, 0.45);
    }

    // ---------------- bass -------------------------------------------------
    this.scheduleBass(ctx, t, s, chord, bar);

    // ---------------- keys -------------------------------------------------
    if (this.mix.keys > 0.02) {
      const beat = 60 / this.bpm, { voice, hits } = this.song.comp;
      for (let i = 0; i < hits.length; i++) {
        const [at, vel, len] = hits[i]; if (at !== s) continue;
        if (voice === 'guitar') this.guitar(ctx, t, chord, len * beat, vel);
        else if (voice === 'electric') this.electric(ctx, t, chord, len * beat, vel);
        else if (voice === 'pluck') this.pluck(ctx, t, hz(chord.voicing[(i * 3 + bar) % chord.voicing.length] + (i % 5 === 4 ? 12 : 0)), len * beat, vel);
        else this.keyStab(ctx, t, chord, vel);
      }
      if (voice === 'stab' && s === 3 && r() < 0.25) this.keyStab(ctx, t, chord, 0.35);
    }

    // ---------------- lead -------------------------------------------------
    if (this.mix.lead > 0.02 && this.decor.leadThisPhrase) {
      this.scheduleLead(ctx, t, s, bar, chord);
    }

    // ---------------- tension ---------------------------------------------
    if (this.mix.tension > 0.02) {
      if (s % 2 === 0) this.ride(ctx, t, s % 4 === 0 ? 0.34 : 0.2);
      if (s === 0 && bar % 4 === 2) this.tensionPad(ctx, t, chord);
    }
  }

  /** One of the song's bass lines for the whole time round, and a step up from below into every other bar. */
  private scheduleBass(ctx: AudioContext, t: number, s: number, chord: Chord, bar: number): void {
    const root = chord.root - (chord.root < -3 ? 0 : 12), beat = 60 / this.bpm, cells = this.song.bass;
    for (const [at, up, len, vel] of cells[this.decor.bassCell % cells.length]) if (at === s) this.bassNote(ctx, t, hz(root + up), beat * len, vel);
    if (this.song.loose && s === 15 && bar % 2 === 1) this.bassNote(ctx, t, hz(this.song.phrase[(bar + 1) % BARS].root - 13), beat * 0.2, 0.55);
  }

  /** The tune: the song's four short cells, always on notes of the chord under them, with room left between. */
  private scheduleLead(ctx: AudioContext, t: number, s: number, bar: number, chord: Chord): void {
    const { cells, octave, voice } = this.song.lead, beat = 60 / this.bpm, oct = octave + (octave < 24 ? this.decor.leadOctave : 0);
    for (const [at, toneIdx, len] of cells[bar % 4]) {
      if (at !== s) continue;
      const tone = chord.tones[toneIdx % chord.tones.length];
      if (voice === 'bell') this.bell(ctx, t, hz(tone + oct), beat * len); else this.leadNote(ctx, t, hz(tone + oct), beat * len, voice === 'saw' ? 0.8 : 1, voice === 'saw' ? 'sawtooth' : 'square');
      if (this.song.loose && voice === 'square' && len > 0.6) {
        const third = DORIAN[(DORIAN.indexOf(((tone % 12) + 12) % 12) + 2) % DORIAN.length];
        this.leadNote(ctx, t + 0.012, hz(third + oct + 12), beat * len * 0.7, 0.4);
      }
    }
  }

  // =========================================================================
  // Instruments
  // =========================================================================

  /**
   * KICK — sine with a fast downward pitch env (110 -> 45 Hz in 55 ms) plus a
   * 3 ms noise click. The pitch env is the whole sound: without it a sine is a
   * hum, with it the ear hears a beater hitting a head.
   */
  private kick(ctx: AudioContext, t: number, vel: number): void {
    const dst = this.drumGain;
    if (!dst) return;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(110, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.055);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.55 * vel, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    o.connect(g); g.connect(dst);
    o.start(t); o.stop(t + 0.34);

    const c = ctx.createOscillator();
    c.type = 'square';
    c.frequency.value = 620;
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.0001, t);
    cg.gain.exponentialRampToValueAtTime(0.05 * vel, t + 0.001);
    cg.gain.exponentialRampToValueAtTime(0.0001, t + 0.014);
    c.connect(cg); cg.connect(dst);
    c.start(t); c.stop(t + 0.02);
  }

  /**
   * SNARE — two detuned triangles (the drum's two lowest modes, 185/238 Hz)
   * plus bandpassed noise (the wires). The wires decay slower than the shell,
   * which is why a snare has a "tssh" tail rather than a click.
   */
  private snare(ctx: AudioContext, t: number, vel: number): void {
    const dst = this.drumGain;
    if (!dst) return;
    for (const f of [185, 238]) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.16 * vel, t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      o.connect(g); g.connect(dst);
      o.start(t); o.stop(t + 0.12);
    }
    const n = this.noise(ctx, 0.2);
    if (n) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1900;
      bp.Q.value = 0.8;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 700;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.3 * vel, t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.11 + 0.06 * vel);
      n.connect(hp); hp.connect(bp); bp.connect(g); g.connect(dst);
      n.start(t); n.stop(t + 0.25);
    }
  }

  /** HAT — highpassed noise. Closed is 35 ms, open is 220 ms. */
  private hat(ctx: AudioContext, t: number, vel: number, open: boolean): void {
    const dst = this.drumGain;
    if (!dst) return;
    const n = this.noise(ctx, open ? 0.35 : 0.08);
    if (!n) return;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 7200;
    const pk = ctx.createBiquadFilter();
    pk.type = 'peaking';
    pk.frequency.value = 10500;
    pk.Q.value = 1.2;
    pk.gain.value = 6;
    const g = ctx.createGain();
    const dur = open ? 0.22 : 0.035;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.13 * vel, t + 0.001);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(hp); hp.connect(pk); pk.connect(g); g.connect(dst);
    n.start(t); n.stop(t + dur + 0.05);
  }

  /** TOM — a sine with a slower pitch drop than the kick, plus a little noise. */
  private tom(ctx: AudioContext, t: number, f: number, vel: number): void {
    const dst = this.tensionGain ?? this.drumGain;
    if (!dst) return;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f * 0.62, t + 0.16);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.3 * vel, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    o.connect(g); g.connect(dst);
    o.start(t); o.stop(t + 0.26);
  }

  /** RIDE — three inharmonic partials, short. A cymbal is not a pitch. */
  private ride(ctx: AudioContext, t: number, vel: number): void {
    const dst = this.tensionGain;
    if (!dst) return;
    const base = 780;
    for (const [ratio, gv] of [[1, 0.5], [1.83, 0.3], [3.11, 0.18]] as const) {
      const o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.value = base * ratio;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 4000;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.035 * vel * gv, t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      o.connect(hp); hp.connect(g); g.connect(dst);
      o.start(t); o.stop(t + 0.2);
    }
  }

  /**
   * BASS — sawtooth + a sine sub an octave down, through a lowpass with its own
   * envelope (180 -> 900 -> 260 Hz). The filter envelope is what makes a synth
   * bass "pluck" instead of "drone", and the sub is what makes it audible on
   * laptop speakers where the fundamental is gone.
   */
  private bassNote(ctx: AudioContext, t: number, f: number, dur: number, vel: number): void {
    const dst = this.bassGain;
    if (!dst) return;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 6;
    lp.frequency.setValueAtTime(180, t);
    lp.frequency.exponentialRampToValueAtTime(300 + 900 * vel, t + 0.03);
    lp.frequency.exponentialRampToValueAtTime(260, t + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.3 * vel, t + 0.008);
    g.gain.setTargetAtTime(0.0001, t + dur * 0.8, 0.05);
    lp.connect(g); g.connect(dst);

    const saw = ctx.createOscillator();
    saw.type = 'sawtooth';
    saw.frequency.value = f;
    saw.connect(lp);
    saw.start(t); saw.stop(t + dur + 0.2);

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.value = f * 0.5;
    const sg = ctx.createGain();
    sg.gain.value = 0.55;
    sub.connect(sg); sg.connect(lp);
    sub.start(t); sub.stop(t + dur + 0.2);
  }

  /**
   * KEYS — a four-note voicing on detuned triangles through a lowpass with a
   * short decay. Detuning the pairs by a few cents gives the chorus-y width
   * that stops a stack of oscillators sounding like an organ test tone.
   */
  private keyStab(ctx: AudioContext, t: number, chord: Chord, vel: number): void {
    const dst = this.keysGain;
    if (!dst) return;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 2;
    lp.frequency.setValueAtTime(700 + 1800 * vel, t);
    lp.frequency.exponentialRampToValueAtTime(600, t + 0.35);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.1 * vel, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
    lp.connect(g); g.connect(dst);

    for (let i = 0; i < chord.voicing.length; i++) {
      const f = hz(chord.voicing[i]);
      for (const detune of [-5, 5]) {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.value = f;
        o.detune.value = detune;
        const vg = ctx.createGain();
        vg.gain.value = 0.4 / chord.voicing.length;
        o.connect(vg); vg.connect(lp);
        o.start(t); o.stop(t + 0.4);
      }
    }
  }

  /**
   * LEAD — a square through a resonant lowpass with a gentle attack and a small
   * vibrato that only arrives after 120 ms, the way a player would add it. The
   * delayed vibrato is a small detail that does most of the work in making a
   * synth line sound performed rather than sequenced.
   */
  private leadNote(ctx: AudioContext, t: number, f: number, dur: number, vel = 1, wave: OscillatorType = 'square'): void {
    const dst = this.leadGain;
    if (!dst) return;

    const o = ctx.createOscillator();
    o.type = wave;
    o.frequency.value = f;

    const vib = ctx.createOscillator();
    vib.type = 'sine';
    vib.frequency.value = 5.2;
    const vibDepth = ctx.createGain();
    vibDepth.gain.setValueAtTime(0, t);
    vibDepth.gain.setValueAtTime(0, t + 0.12);
    vibDepth.gain.linearRampToValueAtTime(f * 0.008, t + Math.max(0.16, dur * 0.6));
    vib.connect(vibDepth);
    vibDepth.connect(o.frequency);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 5;
    lp.frequency.setValueAtTime(900, t);
    lp.frequency.exponentialRampToValueAtTime(3200, t + 0.05);
    lp.frequency.exponentialRampToValueAtTime(1100, t + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.13 * vel, t + 0.018);
    g.gain.setTargetAtTime(0.0001, t + dur * 0.75, 0.06);

    o.connect(lp); lp.connect(g); g.connect(dst);
    o.start(t); o.stop(t + dur + 0.3);
    vib.start(t); vib.stop(t + dur + 0.3);
  }

  /** GUITAR — root, fifth and octave on slack-tuned saws into one shared overdriven amp, so chords growl as a chord. */
  private guitar(ctx: AudioContext, t: number, chord: Chord, dur: number, vel: number): void {
    const dst = this.guitarIn; if (!dst) return;
    const g = ctx.createGain(), short = dur < 0.12;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.34 * vel, t + 0.004);
    g.gain.setTargetAtTime(0.18 * vel, t + 0.02, short ? 0.02 : 0.25); g.gain.setTargetAtTime(0.0001, t + dur * 0.92, 0.018); g.connect(dst);
    for (const st of [chord.root, chord.root + 7, chord.root + 12]) for (const cents of [-7, 6]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz(st + (short ? 12 : 0)); o.detune.value = cents; o.connect(g); o.start(t); o.stop(t + dur + 0.12); }
  }

  /** ELECTRIC PIANO — a sine and the bell of its fourteenth partial, which dies first. */
  private electric(ctx: AudioContext, t: number, chord: Chord, dur: number, vel: number): void {
    for (const st of chord.voicing) this.struck(ctx, t + Math.random() * 0.012, hz(st), dur + 0.5, 0.085 * vel, this.keysGain, 14, 0.12);
  }
  /** BELL — the same trick higher and glassier. */
  private bell(ctx: AudioContext, t: number, f: number, dur: number): void { this.struck(ctx, t, f, dur + 0.7, 0.13, this.leadGain, 3.01, 0.4); }
  private struck(ctx: AudioContext, t: number, f: number, dur: number, level: number, dst: GainNode | null, ratio: number, ring: number): void {
    if (!dst) return;
    for (const [mul, amt, d] of [[1, 1, dur], [ratio, 0.22, ring]] as const) {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = Math.min(9000, f * mul);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(level * amt, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); g.connect(dst); o.start(t); o.stop(t + d + 0.02);
    }
  }
  /** PLUCK — one short, bright, filtered note; a run of them is an arpeggio. */
  private pluck(ctx: AudioContext, t: number, f: number, dur: number, vel: number): void {
    const dst = this.keysGain; if (!dst) return;
    const o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = 'sawtooth'; o.frequency.value = f; lp.type = 'lowpass'; lp.Q.value = 7;
    lp.frequency.setValueAtTime(3400 * vel + 500, t); lp.frequency.exponentialRampToValueAtTime(420, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.11 * vel, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08); o.connect(lp); lp.connect(g); g.connect(dst); o.start(t); o.stop(t + dur + 0.12);
  }

  /**
   * TENSION PAD — the chord's root and flat-fifth-ish colour tone held under
   * the band during a chase, filtered down so it is felt as pressure rather
   * than heard as a part.
   */
  private tensionPad(ctx: AudioContext, t: number, chord: Chord): void {
    const dst = this.tensionGain;
    if (!dst) return;
    const dur = (60 / this.bpm) * 4 * 2;   // two bars
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 3;
    lp.frequency.setValueAtTime(300, t);
    lp.frequency.linearRampToValueAtTime(1100, t + dur * 0.7);
    lp.frequency.linearRampToValueAtTime(400, t + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.07, t + 0.4);
    g.gain.setTargetAtTime(0.0001, t + dur * 0.7, 0.5);
    lp.connect(g); g.connect(dst);

    for (const st of [chord.root - 12, chord.root - 12 + 6]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = hz(st);
      o.detune.value = st === chord.root - 12 ? -4 : 6;
      const vg = ctx.createGain();
      vg.gain.value = 0.4;
      o.connect(vg); vg.connect(lp);
      o.start(t); o.stop(t + dur + 0.6);
    }
  }

  /** Short white-noise source. Cheap enough to build per hit at these rates. */
  private noise(ctx: AudioContext, seconds: number): AudioBufferSourceNode | null {
    const n = Math.max(64, Math.floor(ctx.sampleRate * seconds));
    const buf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    return src;
  }
}

// Singleton instance
export const soundManager = new SoundManager();

// Debug handle for tools/audio.mjs; see the note in ProceduralSounds.ts.
if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).soundManager = soundManager;
}

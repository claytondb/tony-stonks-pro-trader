/**
 * THE JUKEBOX — what the house band plays. One score for every run was the plainest gap against THPS, where half the pull
 * of a two-minute run is which song came on. These are written, not licensed: each is an eight-bar tune as data (tempo,
 * chords, who plays what on which sixteenth) and SoundManager performs it, still opening up with the line and the chase.
 *
 * Patterns are sixteen characters, one a sixteenth note. Drums: X hard, x soft, o an open hat, . nothing.
 * Semitones count from A2.
 */
export interface Chord {
  name: string;
  /** Bass root, semitones from tonic (may be negative). */
  root: number;
  /** Voicing for the keys, semitones from tonic, already spread. */
  voicing: number[];
  /** Notes the lead is allowed to land on. */
  tones: number[];
}
/** Sixteenth it starts on, semitones over the chord's root, length in beats, how hard. */
export type BassNote = [number, number, number, number];
/** Sixteenth, which chord tone, length in beats. */
export type LeadNote = [number, number, number];

export interface Song {
  title: string; by: string;
  bpm: number;
  /** Beats a minute a hot chase adds. */
  push: number;
  /** Where the off sixteenths fall: 0.5 straight, 0.62 a lazy shuffle. */
  swing: number;
  phrase: Chord[];
  drums: { kick: [string, string]; snare: [string, string]; hat: [string, string] };
  /** One is picked for each time round. */
  bass: BassNote[][];
  comp: { voice: 'stab' | 'guitar' | 'electric' | 'pluck'; hits: [number, number, number][]; /** Never quieter than this, so a guitar band has its guitars. */ floor: number };
  lead: { voice: 'square' | 'saw' | 'bell'; cells: LeadNote[][]; octave: number };
  /** Ghost notes and extra hats, re-rolled each time round. */
  loose: boolean;
  /** Trim, so none is louder than another (tools/songs.mjs measures it). */
  level: number;
}

const c = (name: string, root: number, voicing: number[], tones: number[]): Chord => ({ name, root, voicing, tones });
/** A guitar's power chord: root, fifth, octave. The lead may use the scale around it. */
const p = (name: string, root: number, third: number): Chord => c(name, root, [root, root + 7, root + 12], [root, root + third, root + 7, root + 9]);

const Am7 = c('Am7', 0, [12, 15, 19, 22], [0, 3, 7, 10]), Cmaj7 = c('Cmaj7', 3, [15, 19, 22, 26], [3, 7, 10, 14]);
const D9 = c('D9', 5, [17, 21, 15, 19], [5, 9, 0, 3, 7]), G6 = c('G6', -2, [10, 14, 17, 19], [10, 2, 5, 7]);
const C = p('C', 3, 4), G = p('G', -2, 4), Am = p('Am', 0, 3), F = p('F', -4, 4), D5 = p('D', 5, 4);
const Em9 = c('Em9', -5, [7, 10, 14, 18], [7, 10, 14, 2]), Cj = c('Cmaj9', 3, [15, 19, 22, 17], [3, 7, 10, 5]), A13 = c('A13', 0, [12, 16, 19, 21], [0, 4, 7, 9]), B7 = c('B7', 2, [14, 18, 21, 24], [2, 6, 9, 0]);
const Dm = c('Dm', 5, [17, 20, 24, 29], [5, 8, 0, 3]), Bb = c('Bb', 1, [13, 17, 20, 25], [1, 5, 8, 0]), Fm = c('F', -4, [8, 12, 15, 20], [8, 0, 3, 5]), Csus = c('C', 3, [15, 20, 22, 27], [3, 8, 10, 7]);

export const SONGS: Song[] = [
  { title: 'Margin Call', by: 'The Diamond Hands', bpm: 102, push: 10, swing: 0.56, phrase: [Am7, Am7, Cmaj7, D9, Am7, Am7, Cmaj7, G6],
    drums: { kick: ['X.....x...X.....', 'X.........X.....'], snare: ['....X.......X...', '....X.......X...'], hat: ['X.x.X.x.X.x.X.x.', 'X.x.X.x.X.x.X.o.'] },
    bass: [[[0, 0, .55, 1], [6, 12, .22, .7], [10, 0, .4, .85], [14, 7, .22, .6]], [[0, 0, .55, 1], [3, 7, .18, .5], [6, 0, .22, .72], [9, 10, .2, .55], [10, 12, .35, .8]], [[0, 0, .55, 1], [8, 0, .5, .9], [14, 5, .25, .6]]],
    comp: { voice: 'stab', hits: [[6, .85, .3], [14, .6, .3]], floor: 0 }, lead: { voice: 'square', octave: 12, cells: [[[2, 0, .55], [6, 1, .5], [10, 2, .9]], [[0, 2, .5], [4, 1, .5], [7, 0, .7], [12, 3, 1]], [], []] }, loose: true, level: 1.15 },

  // Fast, loud and in a major key: the one that sounds like a skate video.
  { title: 'Dead Cat Bounce', by: 'Negative Equity', bpm: 184, push: 8, swing: 0.5, phrase: [C, C, G, G, Am, Am, F, G],
    drums: { kick: ['X.....X.X.......', 'X.....X.X...x...'], snare: ['....X.......X...', '....X.......X.x.'], hat: ['X.X.X.X.X.X.X.X.', 'X.X.X.X.X.X.X.o.'] },
    bass: [[[0, 0, .45, 1], [2, 0, .45, .75], [4, 0, .45, .85], [6, 0, .45, .75], [8, 0, .45, .95], [10, 0, .45, .75], [12, 0, .45, .85], [14, 0, .45, .75]], [[0, 0, .45, 1], [2, 0, .45, .7], [4, 0, .45, .8], [6, 0, .45, .7], [8, 0, .45, .9], [10, 0, .45, .7], [12, 7, .45, .85], [14, 5, .45, .8]]],
    comp: { voice: 'guitar', hits: [[0, 1, 1.4], [6, .8, .5], [8, .95, .9], [12, .8, .5], [14, .8, .5]], floor: 0.6 },
    lead: { voice: 'saw', octave: 24, cells: [[[0, 2, 1], [4, 1, .5], [6, 0, .5], [8, 1, 1.6]], [[0, 0, .5], [2, 1, .5], [4, 2, 1], [8, 3, .9], [12, 2, .9]], [[0, 2, 1], [4, 1, .5], [6, 0, .5], [8, 2, 1.6]], [[0, 3, 1.4], [6, 2, .5], [8, 1, 1.8]]] }, loose: false, level: 0.72 },

  // Half the speed, head-nodding.
  { title: 'Golden Parachute', by: 'MC Fiduciary', bpm: 90, push: 6, swing: 0.62, phrase: [Em9, Cj, A13, B7, Em9, Cj, A13, B7],
    drums: { kick: ['X......x..X.....', 'X.x.......X..x..'], snare: ['....X.......X...', '....X.......X..x'], hat: ['x.x.x.x.x.x.x.x.', 'x.x.x.xxx.x.x.o.'] },
    bass: [[[0, 0, .9, 1], [7, 0, .3, .7], [10, 7, .5, .85], [14, 10, .3, .6]], [[0, 0, 1.2, 1], [10, 0, .4, .8], [13, 3, .3, .6], [14, 5, .3, .65]]],
    comp: { voice: 'electric', hits: [[0, .8, 1.6], [7, .45, .4], [11, .55, .8]], floor: 0.45 }, lead: { voice: 'bell', octave: 24, cells: [[[4, 0, .5], [6, 2, .5], [7, 3, .9]], [], [[4, 2, .5], [6, 1, .5], [10, 0, 1.2]], []] }, loose: true, level: 1.05 },

  // Up-strokes and a walking bass, minor and quick.
  { title: 'Insider Trading', by: 'The Compliance Dept.', bpm: 164, push: 10, swing: 0.5, phrase: [Am, Am, F, G, Am, Am, D5, G],
    drums: { kick: ['X.......X.......', 'X.......X.....x.'], snare: ['....X.......X...', '....X.......X...'], hat: ['..X...X...X...X.', '..X...X...X...o.'] },
    bass: [[[0, 0, .9, 1], [4, 3, .9, .8], [8, 7, .9, .9], [12, 10, .9, .8]], [[0, 0, .9, 1], [4, 7, .9, .8], [8, 5, .9, .85], [12, 3, .9, .8]]],
    comp: { voice: 'guitar', hits: [[2, .7, .16], [6, .7, .16], [10, .7, .16], [14, .75, .16]], floor: 0.5 }, lead: { voice: 'square', octave: 12, cells: [[[0, 0, .5], [2, 1, .5], [4, 2, .9], [10, 1, .5], [12, 0, .9]], [[2, 2, .5], [4, 2, .5], [6, 1, 1.2]], [], [[0, 3, .5], [2, 2, .5], [4, 1, .5], [6, 0, 1.6]]] }, loose: false, level: 0.8 },

  // Neon and arpeggios, for the garage.
  { title: 'After Hours', by: 'Night Desk', bpm: 118, push: 10, swing: 0.5, phrase: [Dm, Dm, Bb, Bb, Fm, Fm, Csus, Csus],
    drums: { kick: ['X...X...X...X...', 'X...X...X...X.x.'], snare: ['....X.......X...', '....X.......X...'], hat: ['..X...X...X...X.', '..X.x.X...X.x.o.'] },
    bass: [[0, 2, 4, 6, 8, 10, 12, 14].map((s): BassNote => [s, s % 4 === 2 ? 12 : 0, .4, s % 4 === 0 ? 1 : .75])],
    comp: { voice: 'pluck', hits: [0, 2, 3, 5, 6, 8, 10, 11, 13, 14].map((s): [number, number, number] => [s, s % 8 === 0 ? .9 : .6, .3]), floor: 0.4 }, lead: { voice: 'saw', octave: 12, cells: [[[0, 0, 1.8], [8, 2, 1.4]], [[0, 3, .9], [4, 2, .9], [8, 1, 1.8]], [[0, 0, 1.8], [8, 1, 1.4]], []] }, loose: false, level: 0.85 },
];

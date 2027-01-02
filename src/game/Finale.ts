/**
 * THE LAST SHOT — he makes it out, the camera swings round to his face with security piling up behind him, and the film stops:
 * a goofy face, a title, one line about what became of him. The way the comedies of 1985 ended.
 *
 * Nothing is simulated here. Everybody is put where the picture wants them, in the widest open spot of the last couple of seconds of
 * his run, so there is never a wall in the lens. Face, pose, tilt, security, the look of the film and the words are each drawn from
 * their own shuffled pack, remembered between runs, so no part repeats until its pack has been through.
 */
import * as THREE from 'three';
import type { Face } from '../player/RiderBody';
import { proceduralSounds } from '../audio/ProceduralSounds';

const SWING = 0.95, HOLD = 4.2;
const f = (x: Partial<Face>): Face => ({ mouth: 0, wide: 0, browL: 0, browR: 0, lidL: 0, lidR: 0, cross: 0, eyeX: 0, eyeY: 0, jaw: 0, tilt: 0, nod: 0, turn: 0, tongue: 0, ...x });
const FACES: Face[] = [
  f({ mouth: 1.5, tongue: 1, wide: 1.3, browL: 1.6, browR: 1.6, tilt: 10 }),                              // tongue out, eyes like plates
  f({ mouth: 0.7, cross: 26, wide: 0.8, browL: 1.2, browR: 1.2, tongue: 0.7, tilt: -8 }),                  // cross-eyed
  f({ mouth: 0.6, lidL: 1.05, wide: 0.3, browL: -1.4, browR: 1.8, tilt: 14, jaw: 5 }),                     // the wink
  f({ mouth: 2.0, wide: 1.5, browL: 2.0, browR: 2.0, nod: -8 }),                                           // the scream
  f({ mouth: 0.25, lidL: 0.75, lidR: 0.75, browL: 1.4, browR: -1.2, jaw: 7, tilt: -12 }),                  // terribly pleased with himself
  f({ mouth: 1.1, eyeX: -26, eyeY: -4, wide: 1.2, browL: 1.8, browR: 1.8, turn: 10, jaw: -6 }),            // are they still there
  f({ mouth: 1.4, tongue: 1.2, lidL: 1.05, browL: -1, browR: 2, tilt: 18, jaw: 6 }),                       // tongue and wink
  f({ mouth: 0.9, cross: -22, wide: 1.2, browL: 1.9, browR: -0.6, tilt: 8, tongue: 0.6 }),                 // one eye on each side of the law
  f({ mouth: 1.7, lidL: 1.05, lidR: 1.05, browL: 1.8, browR: 1.8, nod: -14 }),                             // howling with laughter
  f({ mouth: 1.2, eyeY: 24, wide: 0.9, browL: 2, browR: 2, nod: 8, tongue: 0.9 }),                         // looking to heaven
];
interface Pose { trick: string; kind: 'flip' | 'grab' | 'manual' | 'grind' | 'special'; lift: number; pitch: number; roll: number; yaw: number }
const POSES: Pose[] = [
  { trick: 'airwalk', kind: 'grab', lift: 0.75, pitch: -0.2, roll: 0.22, yaw: 0.35 }, { trick: 'madonna', kind: 'grab', lift: 0.8, pitch: -0.1, roll: -0.3, yaw: -0.4 },
  { trick: 'manual', kind: 'manual', lift: 0, pitch: -0.42, roll: 0, yaw: 0.45 }, { trick: 'melon', kind: 'grab', lift: 0.6, pitch: -0.3, roll: 0.35, yaw: -0.3 },
  { trick: 'coffee_mug', kind: 'grab', lift: 0.55, pitch: -0.25, roll: 0.15, yaw: 0.25 },
  { trick: 'side_letter', kind: 'manual', lift: 0, pitch: -0.3, roll: -0.12, yaw: -0.5 }, { trick: 'benihana', kind: 'grab', lift: 0.8, pitch: -0.15, roll: 0.3, yaw: -0.45 },
];
type Cop = [side: number, back: number, pose: 'run' | 'dive' | 'leap'];
const SQUADS: Cop[][] = [
  [[-0.95, 1.7, 'run'], [1.15, 2.1, 'run'], [-1.9, 3.4, 'run'], [2.4, 3.9, 'leap']], [[1.0, 1.9, 'dive'], [-1.15, 2.2, 'run'], [-2.3, 3.6, 'leap'], [2.3, 3.8, 'run']],
  [[-1.0, 2.0, 'dive'], [1.0, 2.3, 'dive'], [0, 4.2, 'run'], [2.4, 4.2, 'run']], [[-1.2, 1.8, 'leap'], [1.2, 1.9, 'run'], [2.5, 3.1, 'run'], [-2.6, 3.3, 'dive']],
  [[0.95, 1.6, 'run'], [1.9, 2.4, 'run'], [2.9, 3.3, 'run'], [-1.5, 2.8, 'dive']], [[-0.9, 1.6, 'run'], [-1.9, 2.5, 'leap'], [1.6, 3.0, 'dive'], [-3.0, 3.6, 'run']],
];
const FILMS: { name: string; title: string; shade: string; look: string }[] = [
  { name: 'gold', title: "italic 700 calc(var(--h)*9)/1 Georgia,serif;color:#ffd23e;text-shadow:.05em .05em 0 #7a2d00", shade: 'linear-gradient(180deg,rgba(255,150,40,.28),rgba(120,20,60,.42))', look: 'contrast(1.12) saturate(1.25) sepia(.28)' },
  { name: 'miami', title: "italic 900 calc(var(--h)*10)/1 Kanit,sans-serif;color:#ff4fb0;text-shadow:.045em .045em 0 #19e0e6", shade: 'linear-gradient(135deg,rgba(255,60,170,.38),rgba(20,210,230,.34))', look: 'contrast(1.15) saturate(1.5)' },
  { name: 'tape', title: "800 calc(var(--h)*8.5)/1 'Courier New',monospace;color:#fff;text-shadow:.05em 0 0 #f03,-.05em 0 0 #0cf", shade: 'repeating-linear-gradient(0deg,rgba(0,0,0,.26) 0 2px,rgba(255,255,255,.02) 2px 5px)', look: 'contrast(1.2) saturate(.85) brightness(1.08)' },
  { name: 'wanted', title: "900 calc(var(--h)*11)/1 Rockwell,'Roboto Slab',Georgia,serif;color:#2a1a0c;text-shadow:0 0 .3em #f1dfb4,0 0 .3em #f1dfb4", shade: 'radial-gradient(circle,rgba(240,214,160,.18) 40%,rgba(90,50,10,.62))', look: 'grayscale(1) sepia(.7) contrast(1.25)' },
  { name: 'comic', title: "italic 900 calc(var(--h)*11)/1 Kanit,Impact,sans-serif;color:#ffe03a;-webkit-text-stroke:.03em #111;text-shadow:.06em .06em 0 #e6203a", shade: 'radial-gradient(circle at center,transparent 1.2px,rgba(230,30,60,.16) 1.3px) 0 0/7px 7px', look: 'contrast(1.3) saturate(1.25)' },
  { name: 'night', title: "italic 800 calc(var(--h)*9.5)/1 Kanit,sans-serif;color:#9cff57;text-shadow:0 0 .18em #1d7", shade: 'linear-gradient(200deg,rgba(40,20,140,.45),rgba(0,200,150,.2))', look: 'contrast(1.2) hue-rotate(-12deg) saturate(1.3)' },
];
const TITLES = ['TONY STONKS', 'AND THEN HE WAS GONE', 'TO THE MOON', 'WEN PRISON?', 'BUY HIGH. ROLL FAST.', 'DIAMOND HANDS', 'SEE YOU IN COURT', 'HODL!', 'STONKS ONLY GO UP', 'NOT FINANCIAL ADVICE', 'POSITION CLOSED'];
const LINES = [
  'Tony was never seen at his desk again.', 'The chair was later valued at more than the company.', 'Security still tells people he was driving a car.', 'The officers have since taken up desk jobs.',
  'He put the evidence in the wrong shredder. It was a fax machine.', 'Human Resources is still waiting for his exit interview.', 'The stock went up four percent. Analysts cannot explain it.', 'He never sold. There was nobody left to sell to.', 'His bags were later recovered from the harbour.', 'Asked for comment, he said “wen trial”.', 'He was up four thousand percent and told no one but everyone.', 'The prosecution rested. Tony did not. He had HODLed for nine hours.', 'His mother maintains he was always good with wheels.',
  'Three officers sprained the same ankle.', 'He bought the dip. The dip was a drainage ditch.', 'The casters were rated for carpet only.', 'He expensed the damage and the tendies.', 'The SEC described the pursuit as “ongoing”.', 'No chairs were harmed. One was promoted.',
];

/** The next of `n` from a pack that is reshuffled only when it runs out, and never starts with the last one dealt. */
function deal(pack: string, n: number): number {
  let all: Record<string, number[]> = {}; try { all = JSON.parse(localStorage.getItem('tsp_finale') ?? '{}'); } catch { /* private mode */ }
  let p = (all[pack] ?? []).filter((i) => i < n); if (p.length < 2) { const last = p[0] ?? -1; const fresh = Array.from({ length: n }, (_, i) => i).filter((i) => i !== last); for (let i = fresh.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [fresh[i], fresh[j]] = [fresh[j], fresh[i]]; } p = last < 0 ? fresh : [last, ...fresh]; }
  const got = p.shift()!; all[pack] = p; try { localStorage.setItem('tsp_finale', JSON.stringify(all)); } catch { /* private mode */ } return got;
}

export interface FinaleStage {
  camera: THREE.PerspectiveCamera; canvas: HTMLElement; overlay: HTMLElement;
  /** Clear distance from a point in a direction, up to `max`; and the floor under a point, or null. */
  clear(from: THREE.Vector3, dir: THREE.Vector3, max: number): number; floor(p: THREE.Vector3): number | null;
  /** Put him somewhere, facing somewhere, in a pose, and let that pose run for `dt`. */
  rider(at: THREE.Vector3, yaw: number, pose: Pose, face: Face, dt: number): THREE.Vector3;
  squad(at: { p: THREE.Vector3; yaw: number; pose: 'run' | 'dive' | 'leap'; phase: number }[]): void;
}

export class Finale {
  private t = 0; private stopped = false; private card: HTMLElement | null = null; private readonly face = FACES[deal('face', FACES.length)]; private readonly pose = POSES[deal('pose', POSES.length)]; private readonly film = FILMS[deal('film', FILMS.length)]; private readonly squad = SQUADS[deal('squad', SQUADS.length)];
  private readonly spot = new THREE.Vector3(); private yaw = 0; private readonly cam0 = new THREE.Vector3(); private readonly look0 = new THREE.Vector3(); private readonly fov0: number; private readonly cant = (Math.random() - 0.5) * 0.34; private readonly low = Math.random() < 0.45 ? -0.38 : 0.1; private readonly side = Math.random() < 0.5 ? -1 : 1; private reach = 0.95; private readonly lens = new THREE.Vector3(); private readonly head = new THREE.Vector3(); private readonly filter: string;
  done = false;

  constructor(private readonly s: FinaleStage, trail: THREE.Vector3[], private readonly from: number) {
    this.choose(trail); this.cam0.copy(s.camera.position); this.fov0 = s.camera.fov; s.camera.getWorldDirection(this.look0).multiplyScalar(4).add(this.cam0); this.filter = s.canvas.style.filter;
    s.overlay.classList.add('finale'); this.place(); for (let i = 0; i < 6; i++) this.ride(1 / 30, 0);
    if (!document.getElementById('finale-css')) { const c = document.createElement('style'); c.id = 'finale-css'; c.textContent = CSS; document.head.appendChild(c); }
  }

  /** Of the places he has just been and the sixteen ways to face there, the one with most room behind him and enough before. */
  private choose(trail: THREE.Vector3[]): void {
    let best = -Infinity; const d = new THREE.Vector3(), eye = new THREE.Vector3(), b = new THREE.Vector3();
    for (const p of trail) {
      const y = this.s.floor(p); if (y === null || Math.abs(y - (p.y - 0.7)) > 1.5) continue; eye.set(p.x, y + 1.5, p.z);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2; d.set(Math.sin(a), 0, Math.cos(a)); const front = this.s.clear(eye, d, 3); if (front < 1.5) continue; const back = this.s.clear(eye, b.copy(d).negate(), 9);
        let wide = 0; for (const k of [-0.45, 0.45]) wide += this.s.clear(eye, b.set(-Math.sin(a + k), 0, -Math.cos(a + k)), 7);
        b.copy(eye).addScaledVector(d, -2.4); const f2 = this.s.floor(b), hole = f2 === null || Math.abs(f2 - y) > 0.6 ? 5 : 0;
        const v = Math.min(front, 2.6) * 2 + back + wide * 0.8 - hole; if (v > best) { best = v; this.spot.set(p.x, y, p.z); this.yaw = a; this.reach = Math.min(0.95, front - 0.35); }
      }
    }
    if (best === -Infinity) { const p = trail[0]; this.spot.set(p.x, p.y - 0.7, p.z); this.yaw = this.from + Math.PI; this.reach = 1.2; }
  }
  private place(): void {
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), eye = this.spot.clone().setY(this.spot.y + 1), to = new THREE.Vector3(); let n = 0;
    this.s.squad(this.squad.map(([side, back, pose]) => {
      const p = new THREE.Vector3(this.spot.x - fx * back + fz * side * this.side, this.spot.y, this.spot.z - fz * back - fx * side * this.side); to.subVectors(p, this.spot).setY(0); const l = to.length(), room = this.s.clear(eye, to.normalize(), l + 0.6); if (room < l + 0.6) p.copy(this.spot).addScaledVector(to, Math.max(1.2, room - 0.6));
      const y = this.s.floor(p.clone().setY(this.spot.y + 0.7)); p.y = (y !== null && Math.abs(y - this.spot.y) < 1.2 ? y : this.spot.y) + (pose === 'dive' ? 0.75 : pose === 'leap' ? 0.7 : 0); return { p, yaw: Math.atan2(this.spot.x - p.x, this.spot.z - p.z), pose, phase: 0.9 + n++ * 2.1 };
    }));
  }
  private ride(dt: number, k: number): void {
    this.lens.set(this.spot.x + Math.sin(this.yaw) * 2.4, this.spot.y + 1.5 + this.low + this.pose.lift, this.spot.z + Math.cos(this.yaw) * 2.4);
    const p = this.pose, turn = this.from + Math.atan2(Math.sin(this.yaw - this.from), Math.cos(this.yaw - this.from)) * k + p.yaw * k;
    this.s.rider(new THREE.Vector3(this.spot.x, this.spot.y + 0.7 + p.lift * Math.sin(Math.min(1, k) * Math.PI * 0.62), this.spot.z), turn, { ...p, pitch: p.pitch * k, roll: p.roll * k }, k > 0.05 ? { ...this.face, aim: this.lens } : this.face, dt).clone().toArray(this._h); this.head.fromArray(this._h);
  }
  private readonly _h = [0, 0, 0];

  /** Real seconds. `skip` is a press of anything that means go on. */
  update(dt: number, skip: boolean): void {
    this.t += dt; if (this.stopped) { this.shoot(1, Math.min(1, (this.t - SWING) / HOLD)); if (this.t > SWING + HOLD || (skip && this.t > SWING + 0.6)) this.done = true; return; }
    const u = Math.min(1, this.t / SWING), k = u * u * (3 - 2 * u); this.ride(dt, k); this.shoot(k, 0);
    if (u >= 1) { this.stopped = true; this.title(); }
  }
  private shoot(k: number, push: number): void {
    const c = this.s.camera, h = this.head, sx = Math.cos(this.yaw) * this.side, sz = -Math.sin(this.yaw) * this.side, r = this.reach * (1 - 0.1 * push), end = new THREE.Vector3(h.x + Math.sin(this.yaw) * r + sx * 0.32, h.y + this.low + 0.06, h.z + Math.cos(this.yaw) * r + sz * 0.32), look = new THREE.Vector3(h.x + sx * 0.2, h.y - 0.1, h.z + sz * 0.2);
    if (k < 1) {      // round him, not through him
      const a = Math.atan2(this.cam0.x - h.x, this.cam0.z - h.z), b = Math.atan2(end.x - h.x, end.z - h.z), ra = Math.hypot(this.cam0.x - h.x, this.cam0.z - h.z), rb = Math.hypot(end.x - h.x, end.z - h.z), g = a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k, R = Math.min(7, ra) * (1 - k) + rb * k;
      const dir = new THREE.Vector3(Math.sin(g), 0, Math.cos(g)), y = this.cam0.y * (1 - k) + end.y * k, room = this.s.clear(h, dir, R); end.set(h.x + dir.x * Math.min(R, Math.max(0.9, room - 0.3)), y, h.z + dir.z * Math.min(R, Math.max(0.9, room - 0.3))); look.lerpVectors(this.look0, look, Math.min(1, k * 2.2));
    }
    c.position.copy(end); c.up.set(0, 1, 0); c.lookAt(look); c.rotateZ(this.cant * k); c.fov = this.fov0 + (52 - this.fov0) * k; c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
  private title(): void {
    proceduralSounds.playTimeUp(); proceduralSounds.playChaChing(5000); this.s.canvas.style.filter = this.film.look; const [font, ...rest] = this.film.title.split(';'), e = document.createElement('div'); this.card = e; e.className = 'finale-card'; e.dataset.film = this.film.name; e.style.pointerEvents = 'none';
    const tag = this.film.name === 'tape' ? '<i class="tag">PLAY ▶&nbsp;&nbsp;SP&nbsp;&nbsp;0:00:85</i>' : this.film.name === 'wanted' ? '<i class="tag">REWARD: ONE (1) SWIVEL CHAIR</i>' : '';
    e.innerHTML = `<div class="shade" style="background:${this.film.shade}"></div><div class="pop"></div>${tag}<div class="words" style="transform:rotate(${(-this.cant * 18).toFixed(1)}deg)"><h1 style="font:${font};${rest.join(';')}">${TITLES[deal('title', TITLES.length)]}</h1><p>${LINES[deal('line', LINES.length)]}</p></div>`; this.s.overlay.appendChild(e);
  }
  dispose(): void { this.card?.remove(); this.s.canvas.style.filter = this.filter; this.s.overlay.classList.remove('finale'); }
}

const CSS = `#ui-overlay.finale > *:not(.finale-card):not(.dialogue-box) { opacity:0 !important; }
.finale-card { --h:1vh; position:absolute; inset:0; overflow:hidden; } .finale-card .shade { position:absolute; inset:0; mix-blend-mode:multiply; } .finale-card[data-film=miami] .shade, .finale-card[data-film=night] .shade { mix-blend-mode:hard-light; } .finale-card[data-film=tape] .shade { mix-blend-mode:normal; }
.finale-card .pop { position:absolute; inset:0; background:#fff; animation:finale-pop .5s ease-out forwards; } @keyframes finale-pop { from { opacity:1 } to { opacity:0 } }
.finale-card .tag { position:absolute; left:4vw; top:4vh; font:700 calc(var(--h)*3.4)/1 'Courier New',monospace; color:#fff; text-shadow:0 0 6px #000; } .finale-card[data-film=wanted] .tag { left:0; right:0; text-align:center; color:#2a1a0c; text-shadow:0 0 .4em #f1dfb4,0 0 .4em #f1dfb4; }
.finale-card .words { position:absolute; left:4vw; right:4vw; bottom:7vh; text-align:center; animation:finale-in .28s cubic-bezier(.2,1.6,.4,1) both; } @keyframes finale-in { from { opacity:0; scale:1.6 } to { opacity:1; scale:1 } }
.finale-card h1 { margin:0; letter-spacing:.01em; } .finale-card p { margin:1.6vh auto 0; width:fit-content; padding:.35em .9em; background:rgba(10,8,14,.78); color:#fff; font:600 calc(var(--h)*3.1)/1.25 Kanit,sans-serif; animation:finale-in .3s .75s both; }`;

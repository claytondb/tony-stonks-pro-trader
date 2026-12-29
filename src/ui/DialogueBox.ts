/**
 * DialogueBox — the story's lines, typed out over the level. Two ways of saying them:
 *   scene  the game stands still until they are read. Enter, Space, a click or A on the pad goes on; Esc skips. It swallows those keys,
 *          so skipping does not also open the pause menu, and going on does not also ollie.
 *   aside  said while he rides. Nothing stops, nothing to press; each line goes by itself.
 * Neither shows over a menu, and starting one ends the other: two at once used to type over each other.
 */
export type Told = 'scene' | 'aside';

const TYPE = 30;                                               // ms a letter
const linger = (text: string) => 1100 + text.length * 42;      // ms an aside stays once typed
const split = (line: string): [string, string] => { const m = line.match(/^([A-Z][A-Z .']*[A-Z]):\s*/); return m ? [m[1], line.slice(m[0].length)] : ['', line]; };

export class DialogueBox {
  private box: HTMLElement;
  private speaker: HTMLElement;
  private text: HTMLElement;
  private lines: string[] = [];
  private index = 0;
  private how: Told | null = null;
  private shown = 0;
  private typed = 0;      // ms
  private last = 0;
  private waited = 0;
  private timer = 0;
  private done?: () => void;
  private padDown = true;

  constructor(container: HTMLElement) {
    const style = document.createElement('style');
    style.textContent = `
      .dialogue-box { --u:clamp(9px,1.48vh,22px); position:absolute; left:50%; bottom:calc(var(--u)*4); transform:translateX(-50%); display:none; pointer-events:auto; cursor:pointer; z-index:100; box-sizing:border-box; width:min(86vw, calc(var(--u)*62)); padding:calc(var(--u)*1.1) calc(var(--u)*1.8) calc(var(--u)*1.2); background:rgba(8,13,22,.92); border-left:calc(var(--u)*.45) solid #3BE38B; color:#fff; font-family:'Kanit',sans-serif; box-shadow:0 calc(var(--u)*.8) calc(var(--u)*2) rgba(0,0,0,.4); }
      .dialogue-box.visible { display:block; animation:dialogueIn .18s ease-out; }
      @keyframes dialogueIn { from { opacity:0; transform:translateX(-50%) translateY(calc(var(--u)*1.2)); } }
      .dialogue-speaker { font-weight:800; font-size:calc(var(--u)*1.35); letter-spacing:.12em; text-transform:uppercase; color:#FFC01E; }
      .dialogue-text { font-weight:500; font-size:calc(var(--u)*2); line-height:1.35; min-height:2.7em; padding-right:calc(var(--u)*11); }
      .dialogue-continue { position:absolute; right:calc(var(--u)*1.6); bottom:calc(var(--u)*1.1); font-size:calc(var(--u)*1.3); color:rgba(255,255,255,.85); }
      .dialogue-continue kbd { font:700 calc(var(--u)*1.15)/1 'Kanit',sans-serif; color:#10151d; background:#fff; border-radius:calc(var(--u)*.3); padding:calc(var(--u)*.3) calc(var(--u)*.6); margin-right:calc(var(--u)*.5); }
      .dialogue-box.aside { pointer-events:none; cursor:default; } .dialogue-box.aside .dialogue-continue { display:none; } .dialogue-box.aside .dialogue-text { padding-right:0; min-height:0; }
      body[data-game-state]:not([data-game-state="playing"]) .dialogue-box { visibility:hidden; }
      @media (prefers-reduced-motion: reduce) { .dialogue-box.visible { animation:none; } }
    `;
    document.head.appendChild(style);
    const box = this.box = document.createElement('div'); box.className = 'dialogue-box';
    box.innerHTML = '<div class="dialogue-speaker"></div><div class="dialogue-text"></div><div class="dialogue-continue"><kbd>Enter</kbd>Next</div>';
    container.appendChild(box); this.speaker = box.querySelector('.dialogue-speaker')!; this.text = box.querySelector('.dialogue-text')!;
    box.addEventListener('click', () => this.advance());
    window.addEventListener('keydown', (e) => {
      if (!this.holding || !this.onScreen()) return;
      const next = e.code === 'Space' || e.code === 'Enter'; if (!next && e.code !== 'Escape') return;
      e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return;
      if (next) this.advance(); else this.finish();
    }, true);      // first in line, before the controls and the menus hear it
  }

  /** The game waits while this is true. */
  get holding(): boolean { return this.how === 'scene'; }
  private onScreen(): boolean { const s = document.body.dataset.gameState; return !s || s === 'playing'; }

  say(lines: string[], how: Told, done?: () => void): void {
    this.hide(); if (!lines.length) { done?.(); return; }
    this.lines = lines; this.index = 0; this.how = how; this.done = done; this.padDown = true;
    this.box.classList.toggle('aside', how === 'aside'); this.box.classList.add('visible'); this.open();
    this.last = performance.now(); this.timer = window.setInterval(() => this.tick(), TYPE);
  }

  /** Gone, and whatever was to follow with it: the level it belonged to has been left. */
  hide(): void { window.clearInterval(this.timer); this.box.classList.remove('visible'); this.how = null; this.done = undefined; this.lines = []; }

  private finish(): void { const then = this.done; this.hide(); then?.(); }
  private open(): void { const [who] = split(this.lines[this.index]); this.speaker.textContent = who; this.speaker.style.display = who ? '' : 'none'; this.text.textContent = ''; this.shown = this.typed = this.waited = 0; }

  private tick(): void {
    const now = performance.now(), dt = Math.min(1000, now - this.last); this.last = now;      // by the clock: a slow frame must not slow the talking
    if (!this.how || !this.onScreen()) return;      // behind the pause menu it keeps its place
    const text = split(this.lines[this.index])[1];
    if (this.shown < text.length) { this.typed += dt; this.shown = Math.min(text.length, Math.ceil(this.typed / TYPE)); this.text.textContent = text.slice(0, this.shown); }
    else if (this.how === 'aside' && (this.waited += dt) > linger(text)) { this.advance(); return; }
    if (this.how === 'scene') { const pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p?.connected), a = !!pad?.buttons[0]?.pressed; if (a && !this.padDown) this.advance(); this.padDown = a; }
  }

  private advance(): void {
    if (!this.how) return;
    const text = split(this.lines[this.index])[1];
    if (this.shown < text.length) { this.shown = text.length; this.text.textContent = text; return; }
    if (++this.index < this.lines.length) this.open(); else this.finish();
  }
}

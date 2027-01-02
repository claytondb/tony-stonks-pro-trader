/**
 * THE LINE — what you have on the table right now, printed under the rider's wheels, where the eyes already are.
 * Gold while it is live ("1,249 x 1" over the trick names), blue with a small jump the moment it is banked, red when it
 * is lost. THPS 1+2 puts it in the same place and uses the same three states; the panel at the top of the screen that
 * this replaces made you look away from the landing to read it.
 */
export interface LineState { points: number; multiplier: number; tricks: string[] }

const CSS = `
.trick-line { position: absolute; left: 50%; bottom: 5.5%; transform: translateX(-50%); width: min(70vw, calc(var(--u) * 56)); text-align: center; opacity: 0; transition: opacity .18s; pointer-events: none;
  -webkit-text-stroke: calc(var(--u) * .34) #0B0F14; paint-order: stroke fill; text-shadow: 0 calc(var(--u) * .1) calc(var(--u) * .5) rgba(0,0,0,.7); }
.trick-line.on { opacity: 1; }
.trick-line b { display: block; font-size: calc(var(--u) * 2.15); line-height: 1.05; font-weight: 800; color: #FFC233; font-variant-numeric: tabular-nums; }
.trick-line span { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; font-size: calc(var(--u) * 1.4); line-height: 1.2; font-weight: 700; color: #fff; padding: calc(var(--u) * .12) calc(var(--u) * .5); }
.trick-line em { font-style: normal; white-space: nowrap; } .trick-line span.long { font-size: calc(var(--u) * 1.15); }
.trick-line i { font-style: normal; opacity: .6; padding: 0 .3em; }
.trick-line.banked b { color: #45B6FF; font-size: calc(var(--u) * 2.6); }
.trick-line.lost { transition: opacity .5s; } .trick-line.lost b, .trick-line.lost span { color: #FF4B3A; }
.trick-line.new span { animation: lineNew .16s ease-out; } @keyframes lineNew { from { transform: scale(1.14); } }
.trick-line.hit b { animation: lineHit .28s ease-out; } @keyframes lineHit { 0% { transform: scale(1.6); } 60% { transform: scale(.95); } 100% { transform: scale(1); } }
`;

/** What the floor calls a line of this size. Small ones get no remark. */
const cheer = (n: number): string => n >= 50000 ? 'GENERATIONAL WEALTH' : n >= 20000 ? 'TO THE MOON' : n >= 7500 ? 'STONKS' : n >= 2000 ? 'TENDIES' : '';
const remark = (total: number, word: string): string => total.toLocaleString('en-US') + (word ? `  ${word}` : '');

export class LineReadout {
  private el = document.createElement('div');
  private top = document.createElement('b');
  private names = document.createElement('span');
  private topText = ''; private sig = '';
  private holdUntil = 0;
  private state: 'off' | 'live' | 'banked' | 'lost' = 'off';

  constructor(parent: HTMLElement) {
    const style = document.createElement('style'); style.textContent = CSS;
    this.el.className = 'trick-line'; this.el.append(this.top, this.names); parent.append(style, this.el);
  }

  /** Every frame. Null when nothing is open. */
  live(s: LineState | null): void {
    if (!s || s.tricks.length === 0) {
      if (this.state === 'live' || (this.state !== 'off' && performance.now() > this.holdUntil)) this.set('off');
      return;
    }
    if (this.state !== 'live') this.set('live');
    this.write(`${Math.floor(s.points).toLocaleString('en-US')} x ${Number.isInteger(s.multiplier) ? s.multiplier : s.multiplier.toFixed(1)}`, s.tricks);
  }
  banked(total: number, tricks: string[]): void { this.close('banked', remark(total, cheer(total)), tricks, 2400); }
  lost(total: number, tricks: string[]): void { this.close('lost', remark(total, total >= 2000 ? 'REKT' : ''), tricks, 1700); }
  get showing(): boolean { return this.state !== 'off'; }
  reset(): void { this.holdUntil = 0; this.set('off'); }

  private close(state: 'banked' | 'lost', text: string, tricks: string[], ms: number): void {
    this.set(state); this.write(text, tricks); this.holdUntil = performance.now() + ms;
    this.el.classList.remove('hit'); void this.el.offsetWidth; this.el.classList.add('hit');
  }
  private set(state: 'off' | 'live' | 'banked' | 'lost'): void {
    this.state = state; this.el.className = `trick-line${state === 'off' ? '' : ' on'}${state === 'banked' || state === 'lost' ? ` ${state}` : ''}`;
    if (state === 'live') this.sig = '';
  }
  private write(top: string, tricks: string[]): void {
    if (top !== this.topText) this.top.textContent = this.topText = top;
    const sig = `${tricks.length}|${tricks[tricks.length - 1]}|${this.state}`;
    if (sig === this.sig) return;
    this.sig = sig; this.names.replaceChildren();
    // The last dozen: enough to read a long line back, two rows at most.
    const show = tricks.slice(-12); if (tricks.length > show.length) show.unshift('…');
    show.forEach((t, i) => { if (i) { const dot = document.createElement('i'); dot.textContent = '•'; this.names.append(dot); } const w = document.createElement('em'); w.textContent = t; this.names.append(w); });
    this.names.classList.toggle('long', show.length > 5);
    if (this.state === 'live') { this.el.classList.remove('new'); void this.el.offsetWidth; this.el.classList.add('new'); }
  }
}

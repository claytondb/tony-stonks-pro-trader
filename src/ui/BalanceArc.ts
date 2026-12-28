/**
 * The balance meter, drawn where the rider is instead of on the edge of the screen: an arc over his head for grinds and
 * lip tricks (left / right puts it right), one beside him for manuals (up / down). Same shapes and places as THPS 1+2.
 */
const CSS = `
.arc { position: absolute; width: calc(var(--u) * 14); height: calc(var(--u) * 14); transform: translate(-50%, -50%); opacity: 0; transition: opacity .12s; pointer-events: none; filter: drop-shadow(0 0 calc(var(--u) * .2) rgba(0,0,0,.8)); }
.arc.on { opacity: 1; } .arc.over { left: 50%; top: 45%; } .arc.beside { left: 46.5%; top: 55%; }
.arc svg { width: 100%; height: 100%; overflow: visible; }
.arc.danger svg .band { animation: arcWarn .22s infinite alternate; } @keyframes arcWarn { to { stroke-width: 8.5; } }
.arc text { font: 800 9px 'Kanit', sans-serif; fill: rgba(255,255,255,.35); text-anchor: middle; dominant-baseline: central; } .arc text.press { fill: #fff; }
`;
const SPAN = 52, R = 50;
const at = (deg: number, r = R) => { const a = deg * Math.PI / 180; return [Math.sin(a) * r, -Math.cos(a) * r]; };
const path = (a: number, b: number) => { const [x0, y0] = at(a), [x1, y1] = at(b); return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${R} ${R} 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`; };

class Arc {
  readonly el = document.createElement('div');
  private pip: SVGElement; private low: SVGElement; private high: SVGElement;
  constructor(place: 'over' | 'beside', lowKey: string, highKey: string) {
    const turn = place === 'over' ? 0 : -90, key = (k: string, deg: number) => { const [x, y] = at(deg + turn, R + 1); return `<text x="${x}" y="${y}">${k}</text>`; };
    this.el.className = `arc ${place}`;
    this.el.innerHTML = `<svg viewBox="-60 -60 120 120"><g transform="rotate(${turn})"><path d="${path(-SPAN, SPAN)}" fill="none" stroke="#0B0F14" stroke-width="10.5" stroke-linecap="round"/><path class="band" d="${path(-SPAN, SPAN)}" fill="none" stroke="#E2361B" stroke-width="6" stroke-linecap="round"/>
      <path class="band" d="${path(-SPAN * .72, SPAN * .72)}" fill="none" stroke="#FF8A1E" stroke-width="6"/><path class="band" d="${path(-SPAN * .4, SPAN * .4)}" fill="none" stroke="#FFC233" stroke-width="6"/>
      <g class="pip"><path d="M0 -44 L-5.5 -57 L5.5 -57 Z" fill="#35E4FF" stroke="#04202A" stroke-width="1"/></g></g>${key(lowKey, -SPAN - 11)}${key(highKey, SPAN + 11)}</svg>`;
    this.pip = this.el.querySelector('.pip')!; [this.low, this.high] = [...this.el.querySelectorAll('text')] as unknown as SVGElement[];
  }
  set(p: number): void {
    const off = p - 0.5;
    this.pip.setAttribute('transform', `rotate(${(off * 2 * SPAN).toFixed(1)})`);
    this.el.classList.toggle('danger', Math.abs(off) > 0.34);
    this.low.classList.toggle('press', off > 0.06); this.high.classList.toggle('press', off < -0.06);
  }
  keys(low: string, high: string): void { this.low.textContent = low; this.high.textContent = high; }
  show(on: boolean): void { this.el.classList.toggle('on', on); }
  at(x: number, y: number): void { this.el.style.left = `${x.toFixed(2)}%`; this.el.style.top = `${y.toFixed(2)}%`; }
}

export class BalanceArcs {
  private over = new Arc('over', 'A', 'D');
  private beside = new Arc('beside', 'S', 'W');
  constructor(parent: HTMLElement) { const s = document.createElement('style'); s.textContent = CSS; parent.append(s, this.over.el, this.beside.el); }
  /** 0..1, 0.5 centred. 1 is right, or tail down. */
  set(p: number, upright: boolean): void { (upright ? this.beside : this.over).set(Math.min(1, Math.max(0, p))); }
  setKeys(left: string, right: string, down: string, up: string): void { this.over.keys(left, right); this.beside.keys(down, up); }
  /** Centre of the arcs in percent of the screen: his head, so the meter goes round it and never across it. */
  follow(x: number, y: number): void { this.over.at(x, y); this.beside.at(x, y + 4); }
  show(which: 'over' | 'beside' | null): void { this.over.show(which === 'over'); this.beside.show(which === 'beside'); }
}

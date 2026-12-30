/**
 * MenuNav — every menu screen driven from a controller or the keyboard, not just the mouse.
 *
 * The screens are plain DOM built by GameStateManager and SessionScreens. This finds whatever can be
 * pressed on the one that is showing, moves a focus ring between those by geometry (up means the
 * nearest thing above), and presses it. D-pad / left stick / arrows move, A or Enter presses, B goes
 * back, Start pauses and resumes. Sliders take left and right.
 */
import { proceduralSounds } from '../audio/ProceduralSounds';

export interface MenuNavHost {
  /** Element holding the active screen, or null while the game is being played. */
  screen(): HTMLElement | null;
  /** Start / Menu button. */
  togglePause(): void;
  /** B / Backspace. */
  back(): void;
}

const FIRST_REPEAT = 0.38, REPEAT = 0.13;
const SELECTOR = 'button:not([disabled]), input[type="range"]';

export class MenuNav {
  private focus: HTMLElement | null = null;
  private lastScreen: HTMLElement | null = null;
  private held: string | null = null;
  private heldFor = 0;
  private prevButtons = new Set<number>();
  private lastTime = 0;

  constructor(private host: MenuNavHost, root: HTMLElement) {
    const style = document.createElement('style');
    style.textContent = `.nav-focus { outline: 3px solid #FFC01E !important; outline-offset: 3px; }`;
    document.head.appendChild(style);

    window.addEventListener('keydown', (e) => {
      if (!this.host.screen() || /^(textarea|text)$/.test((document.activeElement as HTMLInputElement | null)?.type ?? '')) return;      // someone is writing
      const dir = ({ ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' } as Record<string, string>)[e.code];
      if (dir) { this.move(dir); e.preventDefault(); }
      else if (e.code === 'Enter' && this.focus && document.activeElement !== this.focus) { this.press(); e.preventDefault(); }
      else if (e.code === 'Backspace') this.host.back();
    });
    // One sound for every button in the game, however it was pressed.
    root.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest?.('button');
      if (!b) return;
      if (/^(back|quit|menu)\b/i.test(b.textContent?.trim() ?? '')) proceduralSounds.playMenuBack(); else proceduralSounds.playMenuSelect();
    }, true);
    // The mouse takes over: drop the ring so two things never look selected.
    root.addEventListener('mousemove', () => this.setFocus(null));
    requestAnimationFrame((t) => this.tick(t));
  }

  private items(): HTMLElement[] {
    const s = this.host.screen();
    if (!s) return [];
    return [...s.querySelectorAll<HTMLElement>(SELECTOR)].filter((el) => el.offsetWidth > 0 && el.offsetHeight > 0);
  }

  private setFocus(el: HTMLElement | null): void {
    if (this.focus === el) return;
    this.focus?.classList.remove('nav-focus');
    this.focus = el;
    el?.classList.add('nav-focus');
    el?.scrollIntoView?.({ block: 'nearest' });
  }

  private move(dir: string): void {
    const items = this.items();
    if (items.length === 0) return;
    const cur = this.focus && items.includes(this.focus) ? this.focus : null;
    if (!cur) { this.setFocus(items.find((i) => i.dataset.primary !== undefined) ?? items[0]); return; }
    if (cur instanceof HTMLInputElement && (dir === 'left' || dir === 'right')) {
      cur.value = String(Number(cur.value) + (dir === 'left' ? -5 : 5));
      cur.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    const c = cur.getBoundingClientRect(), cx = c.left + c.width / 2, cy = c.top + c.height / 2;
    let best: HTMLElement | null = null, score = Infinity;
    for (const el of items) {
      if (el === cur) continue;
      const r = el.getBoundingClientRect(), dx = r.left + r.width / 2 - cx, dy = r.top + r.height / 2 - cy;
      const along = dir === 'up' ? -dy : dir === 'down' ? dy : dir === 'left' ? -dx : dx;
      const across = dir === 'up' || dir === 'down' ? Math.abs(dx) : Math.abs(dy);
      if (along < 4) continue;
      const d = along + across * 2;
      if (d < score) { score = d; best = el; }
    }
    if (best) { this.setFocus(best); proceduralSounds.playMenuSelect(); }
  }

  private press(): void {
    const el = this.focus;
    if (el instanceof HTMLButtonElement) el.click();
  }

  private tick(now: number): void {
    requestAnimationFrame((t) => this.tick(t));
    const dt = Math.min(0.1, (now - this.lastTime) / 1000);
    this.lastTime = now;

    const screen = this.host.screen();
    if (screen !== this.lastScreen) { this.lastScreen = screen; this.setFocus(null); }
    // The ring starts on the obvious choice, so A / Enter works the moment a screen opens.
    if (screen && (!this.focus || !screen.contains(this.focus))) {
      const primary = screen.querySelector<HTMLElement>('button[data-primary]');
      if (primary && !primary.dataset.offered) { primary.dataset.offered = '1'; this.setFocus(primary); }
    }

    const pad = [...(navigator.getGamepads?.() ?? [])].find((p) => p && p.connected && p.mapping === 'standard');
    if (!pad) { this.prevButtons.clear(); this.held = null; return; }
    const down = new Set<number>();
    pad.buttons.forEach((b, i) => { if (b.pressed) down.add(i); });
    const edge = (i: number) => down.has(i) && !this.prevButtons.has(i);

    if (edge(9)) this.host.togglePause();
    if (screen) {
      if (edge(0)) this.press();
      if (edge(1)) this.host.back();
      const ax = pad.axes[0] ?? 0, ay = pad.axes[1] ?? 0;
      const dir = down.has(12) || ay < -0.6 ? 'up' : down.has(13) || ay > 0.6 ? 'down' : down.has(14) || ax < -0.6 ? 'left' : down.has(15) || ax > 0.6 ? 'right' : null;
      if (dir !== this.held) { this.held = dir; this.heldFor = 0; if (dir) this.move(dir); }
      else if (dir) { this.heldFor += dt; if (this.heldFor > FIRST_REPEAT) { this.heldFor -= REPEAT; this.move(dir); } }
    } else this.held = null;
    this.prevButtons = down;
  }
}

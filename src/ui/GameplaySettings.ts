import { keyLabel, THPSControls, type ControlAction } from '../input/THPSControls';

/**
 * Options > Controls and Options > Assists: the choices that change how the game plays, not how it looks.
 * One plain object, saved with the other settings, applied by Game.setGameplay().
 */
export interface GameplaySettings {
  /** Which keys do tricks. The controller is the same either way. */
  keys: 'letters' | 'arrows';
  camera: 'near' | 'medium' | 'far';
  /** Right stick up looks down. */
  invertLook: boolean;
  /** Keep pushing without holding forward, as THPS does. On by default: off, letting go of W coasts to a stop. */
  autoPush: boolean;
  /** Assists. Any one of these being on keeps the score off the record board. */
  perfectBalance: boolean;
  noBails: boolean;
  alwaysSpecial: boolean;
  /** Keys the player has moved: the row's id to a KeyboardEvent.code. Everything else comes from `keys`. */
  custom?: Partial<Record<KeyRow, string>>;
}

/** The rows of Options > Keys. Steering keys also aim tricks, so each of those moves two actions together. */
export type KeyRow = 'forward' | 'back' | 'left' | 'right' | 'ollie' | 'flip' | 'grab' | 'grind' | 'spinLeft' | 'spinRight' | 'revert' | 'breakOut';
export const KEY_ROWS: [KeyRow, string, ControlAction[]][] = [
  ['forward', 'Push / up', ['push', 'dirUp']], ['ollie', 'Ollie', ['ollie']],
  ['back', 'Brake / down', ['brake', 'dirDown']], ['flip', 'Flip', ['flip']],
  ['left', 'Left', ['turnLeft', 'dirLeft']], ['grab', 'Grab', ['grab']],
  ['right', 'Right', ['turnRight', 'dirRight']], ['grind', 'Grind', ['grind']],
  ['spinLeft', 'Spin left', ['spinLeft']], ['revert', 'Revert', ['revert']],
  ['spinRight', 'Spin right', ['spinRight']], ['breakOut', 'Ride out of a ramp', ['breakOut']],
];

/** Put a player's keys onto the controls: the chosen layout, then whatever he has moved. */
export function applyKeys(c: THPSControls, s: GameplaySettings): void {
  c.setProfile(s.keys === 'arrows' ? 'arrows' : 'thps-keyboard');
  for (const [row, , actions] of KEY_ROWS) { const code = s.custom?.[row]; if (code) for (const a of actions) c.setBinding(a, [code]); }
}

export const DEFAULT_GAMEPLAY: GameplaySettings = {
  keys: 'letters', camera: 'medium', invertLook: false, autoPush: true, perfectBalance: false, noBails: false, alwaysSpecial: false,
};

export const CAMERA_ZOOM: Record<GameplaySettings['camera'], number> = { near: 0.82, medium: 1, far: 1.28 };

export const assistsOn = (s: GameplaySettings): boolean => s.perfectBalance || s.noBails || s.alwaysSpecial;

type Row = { key: keyof GameplaySettings; label: string; note?: string; choices: [string | boolean, string][] };
const ON_OFF: [boolean, string][] = [[true, 'On'], [false, 'Off']];

export const CONTROL_ROWS: Row[] = [
  { key: 'keys', label: 'Trick keys', note: 'Letters: Q flip, R grab, E grind, Z and C spin. Arrows: left flip, right grab, up grind, Q and E spin.', choices: [['letters', 'Letters'], ['arrows', 'Arrows']] },
  { key: 'camera', label: 'Camera distance', choices: [['near', 'Near'], ['medium', 'Medium'], ['far', 'Far']] },
  { key: 'autoPush', label: 'Keep pushing', note: 'On: he pushes by himself. Off: let go of W and he rolls to a stop.', choices: ON_OFF },
  { key: 'invertLook', label: 'Invert camera up and down', choices: ON_OFF },
];
export const ASSIST_ROWS: Row[] = [
  { key: 'perfectBalance', label: 'Perfect balance (diamond hands)', note: 'Grinds, manuals and lip tricks never tip over.', choices: ON_OFF },
  { key: 'noBails', label: 'No bails', note: 'Never get rekt: you always land on your wheels. The police can still catch you.', choices: ON_OFF },
  { key: 'alwaysSpecial', label: 'Special always ready', choices: ON_OFF },
];

export function gameplayMarkup(rows: Row[], s: GameplaySettings): string {
  return rows.map((r) => `<div class="line"><span>${r.label}${r.note ? `<small>${r.note}</small>` : ''}</span><div class="row">${r.choices.map(([v, name]) =>
    `<button data-play="${r.key}" data-v="${v}" class="${s[r.key] === v ? 'on' : ''}" aria-pressed="${s[r.key] === v}">${name}</button>`).join('')}</div></div>`).join('');
}

export function bindGameplay(root: HTMLElement, current: () => GameplaySettings, onChange: (s: GameplaySettings) => void): void {
  root.querySelectorAll<HTMLElement>('[data-play]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.play!, v = b.dataset.v!;
    const value = v === 'true' ? true : v === 'false' ? false : v;
    root.querySelectorAll<HTMLElement>(`[data-play="${k}"]`).forEach((x) => { const on = x.dataset.v === v; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); });
    // A new layout starts clean: keys moved on the old one would land in odd places on it.
    onChange({ ...current(), [k]: value, ...(k === 'keys' ? { custom: {} } : {}) });
  }));
}

/** What each row is on now, by code. */
function keysNow(s: GameplaySettings): Record<KeyRow, string> {
  const c = new THPSControls(); applyKeys(c, s); const t = c.getBindings().keyboard; c.dispose();
  return Object.fromEntries(KEY_ROWS.map(([row, , a]) => [row, t[a[0]][0] ?? ''])) as Record<KeyRow, string>;
}

export function keysMarkup(s: GameplaySettings): string {
  const now = keysNow(s);
  return `<p>Choose an action, then press the key you want for it. If something else is on that key, the two change places.</p>
    <div class="opt-keys">${KEY_ROWS.map(([row, name]) => `<button data-key="${row}"><span>${name}</span><kbd>${keyLabel(now[row])}</kbd></button>`).join('')}</div>
    <div class="row" style="margin:18px 0 0"><button id="keys-reset" style="flex:none;padding-inline:18px">Put them all back</button></div>`;
}

export function bindKeys(root: HTMLElement, current: () => GameplaySettings, onChange: (s: GameplaySettings) => void): void {
  let stop: (() => void) | null = null;
  const paint = () => { const now = keysNow(current()); root.querySelectorAll<HTMLElement>('[data-key]').forEach((b) => { b.classList.remove('wait'); b.querySelector('kbd')!.textContent = keyLabel(now[b.dataset.key as KeyRow]); }); };
  root.querySelectorAll<HTMLElement>('[data-key]').forEach((b) => b.addEventListener('click', () => {
    stop?.(); b.classList.add('wait'); b.querySelector('kbd')!.textContent = 'Press a key';
    const hear = (e: KeyboardEvent) => {
      e.preventDefault(); e.stopImmediatePropagation(); stop?.();
      if (e.code === 'Escape' || !b.isConnected) { paint(); return; }
      const row = b.dataset.key as KeyRow, now = keysNow(current()), other = KEY_ROWS.find(([r]) => r !== row && now[r] === e.code)?.[0];
      onChange({ ...current(), custom: { ...current().custom, [row]: e.code, ...(other ? { [other]: now[row] } : {}) } }); paint();
    };
    window.addEventListener('keydown', hear, true);
    stop = () => { window.removeEventListener('keydown', hear, true); stop = null; };
  }));
  root.querySelector('#keys-reset')?.addEventListener('click', () => { stop?.(); onChange({ ...current(), custom: {} }); paint(); });
}

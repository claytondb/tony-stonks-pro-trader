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
  /** Keep pushing without holding forward, as THPS does. Off by default: letting go of W coasts to a stop. */
  autoPush: boolean;
  /** Assists. Any one of these being on keeps the score off the record board. */
  perfectBalance: boolean;
  noBails: boolean;
  alwaysSpecial: boolean;
}

export const DEFAULT_GAMEPLAY: GameplaySettings = {
  keys: 'letters', camera: 'medium', invertLook: false, autoPush: false, perfectBalance: false, noBails: false, alwaysSpecial: false,
};

export const CAMERA_ZOOM: Record<GameplaySettings['camera'], number> = { near: 0.82, medium: 1, far: 1.28 };

export const assistsOn = (s: GameplaySettings): boolean => s.perfectBalance || s.noBails || s.alwaysSpecial;

type Row = { key: keyof GameplaySettings; label: string; note?: string; choices: [string | boolean, string][] };
const ON_OFF: [boolean, string][] = [[true, 'On'], [false, 'Off']];

export const CONTROL_ROWS: Row[] = [
  { key: 'keys', label: 'Trick keys', note: 'Letters: Q flip, R grab, E grind, Z and C spin. Arrows: left flip, right grab, up grind, Q and E spin.', choices: [['letters', 'Letters'], ['arrows', 'Arrows']] },
  { key: 'camera', label: 'Camera distance', choices: [['near', 'Near'], ['medium', 'Medium'], ['far', 'Far']] },
  { key: 'autoPush', label: 'Keep pushing', note: 'On: he pushes by himself, as in THPS. Off: let go of W and he rolls to a stop.', choices: ON_OFF },
  { key: 'invertLook', label: 'Invert camera up and down', choices: ON_OFF },
];
export const ASSIST_ROWS: Row[] = [
  { key: 'perfectBalance', label: 'Perfect balance', note: 'Grinds, manuals and lip tricks never tip over.', choices: ON_OFF },
  { key: 'noBails', label: 'No bails', note: 'You always land on your wheels. The police can still catch you.', choices: ON_OFF },
  { key: 'alwaysSpecial', label: 'Special always ready', choices: ON_OFF },
];

export function gameplayMarkup(rows: Row[], s: GameplaySettings): string {
  return rows.map((r) => `<div class="line"><span>${r.label}${r.note ? `<small>${r.note}</small>` : ''}</span><div class="row">${r.choices.map(([v, name]) =>
    `<button data-play="${r.key}" data-v="${v}" class="${s[r.key] === v ? 'on' : ''}" aria-pressed="${s[r.key] === v}">${name}</button>`).join('')}</div></div>`).join('');
}

export function bindGameplay(root: HTMLElement, current: GameplaySettings, onChange: (s: GameplaySettings) => void): void {
  const s = { ...DEFAULT_GAMEPLAY, ...current } as Record<string, string | boolean>;
  root.querySelectorAll<HTMLElement>('[data-play]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.play!, v = b.dataset.v!;
    s[k] = v === 'true' ? true : v === 'false' ? false : v;
    root.querySelectorAll<HTMLElement>(`[data-play="${k}"]`).forEach((x) => { const on = x.dataset.v === v; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); });
    onChange({ ...s } as unknown as GameplaySettings);
  }));
}

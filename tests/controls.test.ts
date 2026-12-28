/** The move list and the controls layer: the tables agree with each other, and keys come out as the right intents. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DOUBLES, FLATLAND, FLIPS, GRABS, GRIND_COMBOS, GRINDS, matchSpecial, SPECIALS } from '../src/tricks/MoveList';
import { TrickRegistry } from '../src/tricks/TrickRegistry';
import { CONTROL_ACTIONS, PROFILES, THPSControls, type BindingProfile } from '../src/input/THPSControls';
import { assistsOn, DEFAULT_GAMEPLAY } from '../src/ui/GameplaySettings';

const DT = 1 / 60;
const DIRS = ['0,0', '-1,0', '1,0', '0,1', '0,-1', '-1,1', '1,1', '-1,-1', '1,-1'];

describe('move list', () => {
  it.each([['flips', FLIPS], ['grabs', GRABS], ['grinds', GRINDS]])('%s cover all eight directions and neutral', (_n, table) => {
    expect(Object.keys(table).sort()).toEqual([...DIRS].sort());
  });
  it('every trick it names exists, with a display name and points', () => {
    const ids = [...Object.values(FLIPS), ...Object.values(GRABS), ...Object.values(GRINDS), ...Object.entries(DOUBLES).flat(), ...Object.values(GRIND_COMBOS), ...Object.values(FLATLAND), ...SPECIALS.map((s) => s.id)];
    for (const id of ids) { const t = TrickRegistry.get(id); expect(t, id).toBeTruthy(); expect(t!.displayName.length, id).toBeGreaterThan(2); expect(t!.basePoints, id).toBeGreaterThan(0); }
  });
  it('uses none of the real trick names', () => {
    const real = /kick ?flip|heel ?flip|impossible|shove|\bindy\b|melon|nosegrab|tailgrab|madonna|benihana|airwalk|50-50|nosegrind|smith|feeble|crooked grind|overcrook|noseslide|tailslide|boardslide|pogo|casper|truckstand/i;
    for (const t of [...Object.values(FLIPS), ...Object.values(GRABS), ...Object.values(GRINDS), ...Object.values(FLATLAND), ...Object.values(DOUBLES)]) expect(TrickRegistry.get(t)!.displayName).not.toMatch(real);
  });
  it('matches a special on its last two directions and its own button only', () => {
    for (const s of SPECIALS) {
      expect(matchSpecial(['0,1', ...s.seq], s.button)).toBe(s.id);
      expect(matchSpecial([...s.seq].reverse(), s.button)).not.toBe(s.id);
    }
  });
});

describe('controls', () => {
  let c: THPSControls;
  const key = (type: 'keydown' | 'keyup', code: string) => window.dispatchEvent(new KeyboardEvent(type, { code }));
  const step = (n = 1) => { let i = c.update(DT); for (let k = 1; k < n; k++) i = c.update(DT); return i; };
  beforeEach(() => { c = new THPSControls(); step(); });
  afterEach(() => c.dispose());

  it('binds every action in every layout', () => {
    for (const p of Object.values(PROFILES)) for (const a of CONTROL_ACTIONS) expect(p.keyboard[a].length, `${p.label} ${a}`).toBeGreaterThan(0);
  });
  it('no key does two jobs in one layout, apart from WASD also being the trick direction', () => {
    for (const p of Object.values(PROFILES)) {
      const used = CONTROL_ACTIONS.filter((a) => !a.startsWith('dir')).flatMap((a) => p.keyboard[a]);
      expect(new Set(used).size, p.label).toBe(used.length);
    }
  });
  it.each([['thps-keyboard', 'KeyQ', 'KeyR', 'KeyE', 'KeyX'], ['arrows', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ShiftLeft']] as [BindingProfile, string, string, string, string][])(
    '%s: flip, grab, grind and break out each fire once per press', (profile, flip, grab, grind, out) => {
      c.setProfile(profile);
      for (const [code, edge] of [[flip, 'flipEdge'], [grab, 'grabEdge'], [grind, 'grindEdge'], [out, 'breakOutEdge']] as const) {
        key('keydown', code); expect(step()[edge], code).toBe(true); expect(step()[edge], code).toBe(false); key('keyup', code); step(40);
      }
    });
  it('up then down is a manual, down then up a nose manual', () => {
    const tap = (code: string) => { key('keydown', code); let e = step().manualEdge; if (e === 'none') e = step().manualEdge; key('keyup', code); const f = step().manualEdge; return e !== 'none' ? e : f; };
    tap('KeyW'); expect(tap('KeyS')).toBe('manual');
    step(90);
    tap('KeyS'); expect(tap('KeyW')).toBe('noseManual');
  });
});

describe('assists', () => {
  it('are all off by default, and any one of them counts', () => {
    expect(assistsOn(DEFAULT_GAMEPLAY)).toBe(false);
    for (const k of ['perfectBalance', 'noBails', 'alwaysSpecial'] as const) expect(assistsOn({ ...DEFAULT_GAMEPLAY, [k]: true })).toBe(true);
  });
});

/**
 * What the controls screen lists. Read out of the live tables (THPSControls, MoveList), so the screen
 * cannot say one thing while the game does another.
 */
import { keyLabel, THPSControls, type BindingProfile } from '../input/THPSControls';
import { applyKeys, type GameplaySettings } from './GameplaySettings';
import { FLIPS, GRABS, GRINDS } from '../tricks/MoveList';
import { TrickRegistry } from '../tricks/TrickRegistry';

/** `set` is a layout by name, or the player's own settings with whatever he has moved. */
export function controlRows(set: BindingProfile | GameplaySettings = 'thps-keyboard'): { action: string; keyboard: string; gamepad: string }[] {
  const c = new THPSControls();
  if (typeof set === 'string') c.setProfile(set); else applyKeys(c, set);
  const rows = c.getBindingHelp(), kb = (a: string) => rows.find((r) => r.action.startsWith(a))?.keyboard ?? '', gp = (a: string) => rows.find((r) => r.action.startsWith(a))?.gamepad ?? '';
  const ollie = { k: kb('Ollie'), g: gp('Ollie') }, grind = { k: keyLabel(c.getBindings().keyboard.grind[0]), g: c.padLabel('grind') };
  c.dispose();
  const at = rows.findIndex((r) => r.action.startsWith('Pause'));
  rows.splice(at < 0 ? rows.length : at, 0,
    { action: 'Wallride (in the air beside a wall)', keyboard: grind.k, gamepad: grind.g },
    { action: 'Jump off a wallride, or kick off a wall you fly at', keyboard: ollie.k, gamepad: ollie.g },
    { action: 'Stall on a ramp\'s lip', keyboard: grind.k, gamepad: grind.g },
    { action: 'Upgrade a flip or grab', keyboard: 'press it again', gamepad: 'press it again' },
    { action: 'Look around', keyboard: 'drag the mouse', gamepad: 'R-Stick' },
    { action: 'Next song', keyboard: 'M', gamepad: '' });
  return rows;
}

const ARROWS: [string, string][] = [['0,0', 'none'], ['-1,0', '←'], ['1,0', '→'], ['0,1', '↑'], ['0,-1', '↓'], ['-1,1', '↖'], ['1,1', '↗'], ['-1,-1', '↙'], ['1,-1', '↘']];

export function trickRows(): string[][] {
  const n = (id: string) => TrickRegistry.get(id)?.displayName ?? '';
  return ARROWS.map(([k, a]) => [a, n(FLIPS[k]), n(GRABS[k]), n(GRINDS[k])]);
}

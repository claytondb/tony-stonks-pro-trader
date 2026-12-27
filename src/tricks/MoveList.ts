/**
 * THE MOVE LIST — which buttons make which trick.
 *
 * The BUTTONS follow THPS 1+2 exactly (Activision's published control list; see THPS-REFERENCE.md), so
 * hands that know that game already know this one. The TRICKS are ours: a man and an office chair, with
 * names from the trading floor. Ids are internal; players only ever see TrickRegistry's displayName.
 *
 * Keys are `${x},${y}`: x = +1 right, y = +1 up.
 */
export type TrickButton = 'flip' | 'grab' | 'grind';

/** Flip button + direction. Pressing it again with the trick still turning upgrades it (see DOUBLES). */
export const FLIPS: Record<string, string> = {
  '0,0': 'kickflip', '-1,0': 'kickflip', '1,0': 'heelflip', '0,1': 'impossible', '0,-1': 'pop_shove',
  '-1,1': 'hardflip', '1,1': 'swivel_flip', '-1,-1': 'varial_flip', '1,-1': 'varial_heel',
};

/** Same button again, mid-trick: the bigger version replaces the one in the line. */
export const DOUBLES: Record<string, string> = {
  kickflip: 'double_kick', heelflip: 'double_heel', impossible: 'double_impossible', pop_shove: 'fs_shove',
  varial_flip: '360_flip', hardflip: 'caster_kick', swivel_flip: 'armrest_spin',
  indy: 'monitor_hug', melon: 'keyboard_clutch',
};

/** Grab button + direction. Held; let go before you land. */
export const GRABS: Record<string, string> = {
  '0,0': 'indy', '-1,0': 'melon', '1,0': 'indy', '0,1': 'nosegrab', '0,-1': 'tailgrab',
  '-1,1': 'coffee_mug', '1,1': 'madonna', '-1,-1': 'benihana', '1,-1': 'airwalk',
};

/** Grind button + direction as you lock on. No direction: a straight grind, or a slide if you came at it side-on. */
export const GRINDS: Record<string, string> = {
  '0,0': '50_50', '-1,0': 'noseslide', '1,0': 'tailslide', '0,1': 'nosegrind', '0,-1': 'five_o',
  '-1,1': 'overcrook', '1,1': 'crooked', '-1,-1': 'feeble', '1,-1': 'smith',
};

/** On a rail: two different trick buttons, one after the other, change the grind without leaving it. */
export const GRIND_COMBOS: Record<string, string> = {
  'flip,grind': 'nosegrind', 'grind,flip': 'five_o', 'flip,grab': 'crooked', 'grab,flip': 'overcrook', 'grab,grind': 'smith', 'grind,grab': 'bluntslide',
};

/** In a manual: two presses change it into a balance trick without putting the casters down. */
export const FLATLAND: Record<string, string> = {
  'grind,grind': 'bounce_rate', 'flip,flip': 'wraparound', 'grab,grab': 'bottom_line', 'flip,grind': 'recliner', 'grind,flip': 'standup',
  'flip,grab': 'backrest_stall', 'grab,flip': 'side_letter', 'grind,grab': 'hot_desk', 'grab,grind': 'one_foot_out',
};

/** Meter full: two directions, then a button. */
export const SPECIALS: { seq: [string, string]; button: TrickButton; id: string; keys: string }[] = [
  { seq: ['-1,0', '1,0'], button: 'flip', id: 'quarterly_report', keys: '← →' },
  { seq: ['1,0', '0,-1'], button: 'flip', id: 'hostile_takeover', keys: '→ ↓' },
  { seq: ['0,1', '0,-1'], button: 'grab', id: 'golden_parachute', keys: '↑ ↓' },
  { seq: ['0,-1', '1,0'], button: 'grab', id: 'pink_slip', keys: '↓ →' },
  { seq: ['1,0', '-1,0'], button: 'grind', id: 'insider_trade', keys: '→ ←' },
];

/** The special whose directions were just entered, if any. */
export function matchSpecial(dirs: readonly string[], button: TrickButton): string | null {
  if (dirs.length < 2) return null;
  const a = dirs[dirs.length - 2], b = dirs[dirs.length - 1];
  return SPECIALS.find((s) => s.button === button && s.seq[0] === a && s.seq[1] === b)?.id ?? null;
}

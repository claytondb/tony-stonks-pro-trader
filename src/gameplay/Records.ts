/**
 * RECORDS — what is remembered about a level between visits: the best score, the goals done, and how far along that is for the menu's
 * cards. One id per level; a planned floor is `park:` and its own number.
 */
import type { GoalTracker } from './GoalSystem';

export type Rank = 'S' | 'A' | 'B' | 'C' | 'D';
export interface HighScoreEntry { score: number; rank: Rank; /** ISO. */ date: string }
export type HighScores = Record<string, HighScoreEntry>;
/** What a menu card says: goals and gaps, done and in all. */
export interface Progress { goals: number; goalsTotal: number; gaps: number; gapsTotal: number }

// '-2': points were rescaled to match THPS on 2026-12-27, so older scores do not compare. They are left where they were.
const SCORES = 'tony-stonks-highscores-2', GOALS = 'tsp_goals_', LEVEL = 'tsp_level_';
const read = <T,>(key: string): T | null => { try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; } };
const write = (key: string, value: unknown): void => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode, or full: nothing is remembered */ } };

export const loadHighScores = (): HighScores => read<HighScores>(SCORES) ?? {};
export const getHighScore = (id: string): HighScoreEntry | null => loadHighScores()[id] ?? null;
/** True if it is a new best. */
export function updateHighScore(id: string, score: number, rank: Rank): boolean {
  const all = loadHighScores(); if (all[id] && score <= all[id].score) return false;
  write(SCORES, { ...all, [id]: { score, rank, date: new Date().toISOString() } }); return true;
}

/** The checklist outlives the run: what is done stays done. */
export function saveGoals(id: string, goals: GoalTracker): void {
  const p = goals.progress, gaps = goals.gapStatus; write(GOALS + id, goals.saveState());
  write(LEVEL + id, { goals: p.filter((g) => g.complete).length, goalsTotal: p.length, gaps: gaps.filter((g) => g.done).length, gapsTotal: gaps.length } satisfies Progress);
}
export function restoreGoals(id: string, goals: GoalTracker): void { try { goals.restore(read(GOALS + id)); } catch { /* unreadable save: start fresh */ } }
export const progressOf = (id: string): Progress => ({ goals: 0, goalsTotal: 0, gaps: 0, gapsTotal: 0, ...(read<Progress>(LEVEL + id) ?? {}) });

/** A floor that has been changed is another floor: nothing done on the old one counts on it. */
export function clearRecords(id: string): void {
  try { localStorage.removeItem(GOALS + id); localStorage.removeItem(LEVEL + id); } catch { /* nothing kept, nothing to clear */ }
  const all = loadHighScores(); if (id in all) { delete all[id]; write(SCORES, all); }
}

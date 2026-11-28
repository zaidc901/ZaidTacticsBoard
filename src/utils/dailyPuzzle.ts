import type { PlayerStats } from '../types/stats';
import { buildRadar, RADAR_MIN_MINUTES } from './statsRadar';
import { clubColors } from './clubColors';

export const MAX_GUESSES = 5;
/** First puzzle day; puzzle numbers count from here. */
export const PUZZLE_EPOCH = '2026-11-28';

/** Calendar date in UTC as YYYY-MM-DD, so every visitor gets the same puzzle at the same moment. */
export const utcDateKey = (date = new Date()) => date.toISOString().slice(0, 10);
export function puzzleNumber(dateKey: string) {
  return Math.max(1, Math.round((Date.parse(`${dateKey}T00:00:00Z`) - Date.parse(`${PUZZLE_EPOCH}T00:00:00Z`)) / 86_400_000) + 1);
}

/** FNV-1a 32-bit hash: stable across browsers and Node. */
export function hashString(text: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}
/** Mulberry32 PRNG. */
export function seededRandom(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Eligible answers: outfield or keepers with ≥ 900 min and a full enough radar. Sorted by id so order never depends on file order. */
export function puzzlePool(players: PlayerStats[]) {
  return players
    .filter(p => !p.personal && p.role !== 'Unknown' && p.minutes >= RADAR_MIN_MINUTES * 2)
    .filter(p => buildRadar(p, players).slices.filter(s => s.percentile !== null).length >= 6)
    .sort((a, b) => a.id.localeCompare(b.id));
}

/**
 * The day's answer. Rendezvous hashing: every eligible player gets a score from hash(season|date|id)
 * and the highest wins. Same date + season → same player for everyone, regardless of file order,
 * and the daily snapshot refresh only changes the answer if that exact player leaves the pool.
 */
export function dailyPlayer(players: PlayerStats[], dateKey: string, season: string): PlayerStats | null {
  let best: PlayerStats | null = null, bestScore = -1;
  for (const p of puzzlePool(players)) {
    const score = seededRandom(hashString(`${season}|${dateKey}|${p.id}`))();
    if (score > bestScore) { best = p; bestScore = score; }
  }
  return best;
}

export type Hint = { label: string; value: string; kind: 'role' | 'club' | 'minutes' | 'initial' };
/** Hints unlock one per wrong guess: role, club colour, minutes band, then first initial. */
export function hintsFor(player: PlayerStats, wrongGuesses: number): Hint[] {
  // 200-minute bands: tight enough to help early in a season, when everyone is under 1,200.
  const lo = Math.floor(player.minutes / 200) * 200;
  const band = `${lo.toLocaleString('en-GB')}–${(lo + 199).toLocaleString('en-GB')} minutes`;
  const all: Hint[] = [
    { kind: 'role', label: 'Role', value: { GK: 'Goalkeeper', DEF: 'Defender', MID: 'Midfielder', FWD: 'Forward', Unknown: 'Unknown' }[player.role] },
    { kind: 'club', label: 'Club colours', value: `${clubColors(player.club).primary}|${clubColors(player.club).secondary}` },
    { kind: 'minutes', label: 'Minutes', value: band },
    { kind: 'initial', label: 'First initial', value: player.name.trim()[0]?.toUpperCase() ?? '?' },
  ];
  return all.slice(0, Math.min(all.length, wrongGuesses + 1));
}

export type GuessResult = 'correct' | 'club' | 'role' | 'miss';
/** Partial credit for the share grid: same club 🟨, same role 🟦. */
export function judgeGuess(guess: PlayerStats, answer: PlayerStats): GuessResult {
  if (guess.id === answer.id) return 'correct';
  if (guess.teamId === answer.teamId || guess.club === answer.club) return 'club';
  if (guess.role === answer.role) return 'role';
  return 'miss';
}
const EMOJI: Record<GuessResult, string> = { correct: '🟩', club: '🟨', role: '🟦', miss: '⬛' };
export function shareText(dateKey: string, results: GuessResult[], url = 'https://zaidtacticsboard.com/#stats/daily') {
  const solved = results.at(-1) === 'correct';
  const score = solved ? `${results.length}/${MAX_GUESSES}` : `X/${MAX_GUESSES}`;
  const grid = results.map(r => EMOJI[r]).join('') + '⬜'.repeat(Math.max(0, MAX_GUESSES - results.length));
  return `Guess the Player #${puzzleNumber(dateKey)} ${score}\n${grid}\n${url}`;
}

export type StreakState = { current: number; best: number; lastSolved: string | null; lastPlayed: string | null; history: Record<string, { guesses: string[]; done: boolean; solved: boolean }> };
export const emptyStreak = (): StreakState => ({ current: 0, best: 0, lastSolved: null, lastPlayed: null, history: {} });
const previousDay = (dateKey: string) => new Date(Date.parse(`${dateKey}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

/** Record a finished puzzle. A win continues the streak only if yesterday was also solved; a loss resets it. Idempotent per day. */
export function recordResult(state: StreakState, dateKey: string, guesses: string[], solved: boolean): StreakState {
  const already = state.history[dateKey]?.done;
  const history = { ...state.history, [dateKey]: { guesses, done: true, solved } };
  if (already) return { ...state, history };
  const current = solved ? (state.lastSolved === previousDay(dateKey) ? state.current + 1 : 1) : 0;
  // Keep two months of history so storage stays small.
  const trimmed = Object.fromEntries(Object.entries(history).sort(([a], [b]) => b.localeCompare(a)).slice(0, 60));
  return { current, best: Math.max(state.best, current), lastSolved: solved ? dateKey : state.lastSolved, lastPlayed: dateKey, history: trimmed };
}
/** Streak shown today: a streak survives until a day is missed. */
export function visibleStreak(state: StreakState, today: string) {
  return state.lastSolved === today || state.lastSolved === previousDay(today) ? state.current : 0;
}
const STORAGE_KEY = 'ztb.dailyGuess.v1';
export function loadStreak(): StreakState {
  try { const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'); return raw && typeof raw === 'object' && raw.history ? { ...emptyStreak(), ...raw } : emptyStreak(); } catch { return emptyStreak(); }
}
export function saveStreak(state: StreakState) { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* private mode: streak just isn't kept */ } }
export function saveProgress(state: StreakState, dateKey: string, guesses: string[]): StreakState {
  const next = { ...state, history: { ...state.history, [dateKey]: { guesses, done: false, solved: false } } };
  saveStreak(next); return next;
}

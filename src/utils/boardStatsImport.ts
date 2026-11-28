import type { BoardPlayerStats, Player } from '../types/domain';

/** Lowercase, accent-free, punctuation-free name for matching across data sources. */
export function normalizePlayerName(value = '') {
  return value
    .replace(/[Øø]/g, 'o')
    .replace(/[ıİ]/g, 'i')
    .replace(/[Ğğ]/g, 'g')
    .replace(/[Şş]/g, 's')
    .replace(/[Çç]/g, 'c')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export const roleLabels: Record<string, string> = {
  GK: 'Goalkeeper', LB: 'Left back', RB: 'Right back', LWB: 'Left wing-back', RWB: 'Right wing-back',
  CB: 'Centre-back', LCB: 'Left centre-back', RCB: 'Right centre-back',
  DM: 'Defensive midfield', CDM: 'Defensive midfield', CM: 'Central midfield', LCM: 'Left central midfield', RCM: 'Right central midfield',
  LM: 'Left midfield', RM: 'Right midfield', AM: 'Attacking midfield', CAM: 'Attacking midfield', LAM: 'Left attacking midfield', RAM: 'Right attacking midfield',
  LW: 'Left wing', RW: 'Right wing', CF: 'Centre-forward', ST: 'Striker', LST: 'Left striker', RST: 'Right striker',
  DF: 'Defender', MF: 'Midfielder', FW: 'Forward', SUB: 'Substitute',
};

export function roleLabel(player: Pick<Player, 'role' | 'position'>) {
  const code = (player.role || player.position || '').toUpperCase();
  return roleLabels[code] ?? code;
}

type ColumnKey = keyof BoardPlayerStats | 'name' | 'number';
const columnAliases: Record<ColumnKey, string[]> = {
  name: ['name', 'player', 'player name', 'full name'],
  number: ['no', 'number', 'shirt', 'shirt number', '#'],
  season: ['season'],
  age: ['age'],
  nationality: ['nation', 'nationality', 'country'],
  apps: ['apps', 'appearances', 'mp', 'matches', 'games', 'played'],
  starts: ['starts', 'gs', 'started'],
  minutes: ['min', 'mins', 'minutes'],
  goals: ['goals', 'gls', 'g'],
  assists: ['assists', 'ast', 'a'],
  xg: ['xg', 'expected goals'],
  xa: ['xa', 'xag', 'expected assists'],
  cleanSheets: ['cs', 'clean sheets', 'cleansheets'],
  saves: ['saves', 'sv'],
  yellowCards: ['yellow', 'yellows', 'yc', 'crdy', 'yellow cards'],
  redCards: ['red', 'reds', 'rc', 'crdr', 'red cards'],
  rating: ['rating', 'avg rating', 'score'],
};

export type ParsedStatsRow = { name: string; number?: number; stats: BoardPlayerStats };

function splitRow(line: string, delimiter: string) {
  const cells: string[] = [];
  let current = '';
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"') {
      if (quoted && line[index + 1] === '"') { current += '"'; index += 1; } else quoted = !quoted;
    } else if (character === delimiter && !quoted) {
      cells.push(current.trim());
      current = '';
    } else current += character;
  }
  cells.push(current.trim());
  return cells;
}

/**
 * Parses pasted CSV / TSV / semicolon text with a header row, e.g.
 *   Name,Apps,Goals,Assists,Minutes
 *   Bukayo Saka,12,5,4,980
 * Unknown columns are ignored.
 */
export function parseStatsTable(text: string): { rows: ParsedStatsRow[]; error?: string } {
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (lines.length < 2) return { rows: [], error: 'Paste a header row and at least one player row.' };
  const delimiter = lines[0].includes('\t') ? '\t' : lines[0].includes(';') && !lines[0].includes(',') ? ';' : ',';
  const header = splitRow(lines[0].replace(/^﻿/, ''), delimiter).map(cell => cell.toLowerCase().replace(/[_.]/g, ' ').trim());
  const columnFor = new Map<number, ColumnKey>();
  header.forEach((cell, index) => {
    const key = (Object.keys(columnAliases) as ColumnKey[]).find(candidate => columnAliases[candidate].includes(cell));
    if (key && !Array.from(columnFor.values()).includes(key)) columnFor.set(index, key);
  });
  if (!Array.from(columnFor.values()).includes('name')) return { rows: [], error: 'The header row needs a "Name" (or "Player") column.' };
  const rows = lines.slice(1).flatMap((line): ParsedStatsRow[] => {
    const cells = splitRow(line, delimiter);
    const row: ParsedStatsRow = { name: '', stats: {} };
    columnFor.forEach((key, index) => {
      const raw = (cells[index] ?? '').trim();
      if (!raw) return;
      if (key === 'name') row.name = raw;
      else if (key === 'season' || key === 'nationality') row.stats[key] = raw;
      else {
        const value = Number(raw.replace(/,/g, '').replace(/%$/, ''));
        if (!Number.isFinite(value)) return;
        if (key === 'number') row.number = value;
        else row.stats[key] = value;
      }
    });
    return row.name ? [row] : [];
  });
  return { rows };
}

const tokens = (value: string) => normalizePlayerName(value).split(' ').filter(Boolean);

/**
 * Finds the one row that is this player. Squad sheets and data feeds spell names
 * differently ("Gabriel Magalhaes" vs "Gabriel dos Santos Magalhães"), so it tries
 * exact names, then a unique surname, then surname plus first initial. It returns
 * nothing rather than guess between two candidates.
 */
export function findPlayerRow<T>(rows: T[], namesOf: (row: T) => string[], player: Pick<Player, 'fullName' | 'displayName'>): T | undefined {
  const full = normalizePlayerName(player.fullName);
  const display = normalizePlayerName(player.displayName);
  if (!full && !display) return undefined;
  const exact = rows.filter(row => namesOf(row).some(name => {
    const normalized = normalizePlayerName(name);
    return normalized === full || (display !== '' && normalized === display);
  }));
  if (exact.length === 1) return exact[0];
  const playerTokens = tokens(player.fullName || player.displayName);
  const surname = playerTokens.at(-1);
  if (!surname || surname.length < 3) return undefined;
  // The surname must sit in a surname position, so "Conor Bradley" never matches
  // "Bradley Barcola". One-word names ("Alisson", "Estevao") may match a first name.
  const mononym = playerTokens.length === 1;
  const bySurname = rows.filter(row => namesOf(row).some(name => {
    const parts = tokens(name);
    return parts.length === 1 ? parts[0] === surname : parts.slice(1).includes(surname) || (mononym && parts[0] === surname);
  }));
  if (bySurname.length === 1) return bySurname[0];
  const initial = playerTokens.length > 1 ? playerTokens[0][0] : undefined;
  const narrowed = initial ? bySurname.filter(row => namesOf(row).some(name => tokens(name)[0]?.[0] === initial)) : [];
  return narrowed.length === 1 ? narrowed[0] : undefined;
}

/** Matches parsed rows to squad players. Returns stats keyed by player id. */
export function matchStatsToSquad(rows: ParsedStatsRow[], squad: Player[]) {
  const matched: Record<string, BoardPlayerStats> = {};
  squad.forEach(player => {
    const byName = findPlayerRow(rows, row => [row.name], player);
    const byNumber = byName || player.fullName ? undefined : rows.find(row => row.number !== undefined && row.number === player.number);
    const row = byName ?? byNumber;
    if (row) matched[player.id] = row.stats;
  });
  return matched;
}

export function hasAnyStats(stats?: BoardPlayerStats) {
  return Boolean(stats && Object.values(stats).some(value => value !== undefined && value !== ''));
}

import type { BoardFormat } from '../types/domain';
import type { MatchSummary, MatchBundle, Side, TeamLineup } from './matchCentre';
import { networkToBoard, teamPointToBoard, type BoardLoad, type BoardLoadArrow, type BoardLoadPlayer } from './networkToBoard';

/**
 * Real match lineups for the tactics board: pick a club, one of its matches, then either the
 * starting XI in its formation slots or the XI at its average positions from the pass network.
 */
export type LineupMode = 'starting' | 'average';

const roleFromDepth = (x: number | null) => x === null ? 'MF' : x <= 0.15 ? 'GK' : x < 0.4 ? 'DF' : x < 0.75 ? 'MF' : 'FW';

/**
 * Lineup slots span the whole pitch (keeper ≈ 0.1, strikers ≈ 0.85). On a board with two teams a
 * starting XI belongs in its own half, so depth is squeezed into 0.08–0.48 like the preset formations.
 */
export const ownHalfDepth = (x: number) => 0.08 + Math.max(0, Math.min(1, (x - 0.1) / 0.8)) * 0.4;

/** Pass links between starters, drawn between the players' board positions. */
function linksFor(bundle: MatchBundle, side: Side, players: BoardLoadPlayer[], minPasses: number, topLinks: number): BoardLoadArrow[] {
  const network = bundle.networks.find(n => n.side === side);
  if (!network) return [];
  const index = new Map(players.map((p, i) => [p.sourceId, i]));
  // Both directions become one link so a pair isn't drawn twice.
  const pairs = new Map<string, { a: string; b: string; count: number }>();
  for (const e of network.edges) {
    const [a, b] = [e.from, e.to].sort();
    const key = `${a}|${b}`;
    pairs.set(key, { a, b, count: (pairs.get(key)?.count ?? 0) + e.count });
  }
  const links = [...pairs.values()]
    .filter(l => l.count >= minPasses && players[index.get(l.a) ?? -1]?.starter && players[index.get(l.b) ?? -1]?.starter)
    .sort((x, y) => y.count - x.count)
    .slice(0, topLinks);
  const max = Math.max(1, ...links.map(l => l.count));
  return links.map(l => {
    const from = index.get(l.a)!, to = index.get(l.b)!;
    const a = players[from], b = players[to];
    return { from, to, count: l.count, points: [a.x, a.y, b.x, b.y], strokeWidth: Math.round(4 + 10 * l.count / max) };
  });
}

/** Starting XI in its formation slots (own half), substitutes on the bench. */
export function startingLineupToBoard(lineup: TeamLineup, format: BoardFormat, teamName: string): BoardLoad {
  const used = new Set<number>();
  const players: BoardLoadPlayer[] = lineup.players.map(p => {
    let number = p.number;
    if (number === null || used.has(number)) { number = 1; while (used.has(number)) number++; }
    used.add(number);
    const point = p.starter && p.x !== null && p.y !== null ? teamPointToBoard(ownHalfDepth(p.x), p.y, format) : { x: 0.5, y: 0.5 };
    return {
      sourceId: p.playerId, fullName: p.name, number,
      position: p.position && p.position.length <= 3 ? p.position.toUpperCase() : roleFromDepth(p.x),
      x: point.x, y: point.y, starter: p.starter,
    };
  });
  // A starter without a slot is spread along the back of the half rather than stacked.
  players.filter(p => p.starter && p.x === 0.5 && p.y === 0.5).forEach((p, i, list) => Object.assign(p, teamPointToBoard(0.3, (i + 1) / (list.length + 1), format)));
  return { teamName, shortName: shortNameFor(teamName), formation: lineup.formation, players, arrows: [] };
}

export function shortNameFor(teamName: string) {
  const words = teamName.replace(/\b(FC|AFC)\b/g, '').trim().split(/\s+/);
  return (words.length > 1 ? words.map(w => w[0]).join('') : teamName.slice(0, 3)).toUpperCase().slice(0, 3);
}

export type MatchToBoardResult = { load: BoardLoad; mode: LineupMode; note?: string };

/**
 * Builds the board load for one side of a match. Average positions need the pass network; when it
 * is missing the starting lineup is used instead and `note` says so.
 */
export function matchToBoard(bundle: MatchBundle, side: Side, mode: LineupMode, format: BoardFormat, opts: { teamName: string; minLinkPasses?: number; topLinks?: number }): MatchToBoardResult | null {
  const lineup = bundle.lineups.find(l => l.side === side);
  const network = bundle.networks.find(n => n.side === side);
  const minPasses = opts.minLinkPasses ?? 4, topLinks = opts.topLinks ?? 10;
  if (mode === 'average' && network && network.nodes.length >= 7) {
    const load = networkToBoard(network, lineup, format, { teamName: opts.teamName, minLinkPasses: minPasses, topLinks: 0 });
    return { load: { ...load, arrows: linksFor(bundle, side, load.players, minPasses, topLinks) }, mode: 'average' };
  }
  if (!lineup || lineup.players.filter(p => p.starter).length < 7) return null;
  const load = startingLineupToBoard(lineup, format, opts.teamName);
  return {
    load: { ...load, arrows: linksFor(bundle, side, load.players, minPasses, topLinks) },
    mode: 'starting',
    note: mode === 'average' ? 'Average positions aren’t available for this match yet, so the starting lineup was used.' : undefined,
  };
}

/** The board's second team attacks the other way: rotate every point half a turn. */
export function mirrorLoad(load: BoardLoad): BoardLoad {
  return {
    ...load,
    players: load.players.map(p => ({ ...p, x: 1 - p.x, y: 1 - p.y })),
    arrows: load.arrows.map(a => ({ ...a, points: [1 - a.points[0], 1 - a.points[1], 1 - a.points[2], 1 - a.points[3]] })),
  };
}

export type Club = { id: string; name: string };

/** Every club appearing in a match list, alphabetically. */
export function clubsInMatches(matches: MatchSummary[]): Club[] {
  const clubs = new Map<string, string>();
  for (const m of matches) { clubs.set(m.home_team.id, m.home_team.name); clubs.set(m.away_team.id, m.away_team.name); }
  return [...clubs].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
}

/** A club's matches, newest first. */
export function clubMatches(matches: MatchSummary[], clubId: string): MatchSummary[] {
  return matches.filter(m => m.home_team.id === clubId || m.away_team.id === clubId)
    .sort((a, b) => (b.time_utc ?? b.date).localeCompare(a.time_utc ?? a.date));
}

export const sideFor = (match: MatchSummary, clubId: string): Side => match.home_team.id === clubId ? 'home' : 'away';

/** "W 2–1 v Arsenal (H)" style summary from the club's point of view. */
export function matchLabel(match: MatchSummary, clubId: string) {
  const home = match.home_team.id === clubId;
  const opponent = home ? match.away_team.name : match.home_team.name;
  const own = home ? match.score_home : match.score_away, other = home ? match.score_away : match.score_home;
  const result = own === null || other === null ? '' : own > other ? 'W ' : own < other ? 'L ' : 'D ';
  const score = own === null || other === null ? '' : `${own}–${other} `;
  return `${result}${score}v ${opponent} (${home ? 'H' : 'A'})`;
}

export function matchDate(match: MatchSummary) {
  const date = new Date(`${match.date}T12:00:00Z`);
  return Number.isNaN(date.getTime()) ? match.date : date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

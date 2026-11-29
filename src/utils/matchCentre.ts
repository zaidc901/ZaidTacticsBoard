/**
 * Match Centre data: normalises PitchAPI match bundles (shots, momentum, pass network, lineups)
 * into small typed structures the charts can draw. Every parser is defensive: missing or
 * unexpected sections become empty arrays, never thrown errors, so one bad feed can't blank a page.
 */
export type Side = 'home' | 'away';
export type MatchTeam = { id: string; name: string; image_url?: string };
export type MatchSummary = { id: string; date: string; time_utc?: string; home_team: MatchTeam; away_team: MatchTeam; score_home: number | null; score_away: number | null; has?: Record<string, boolean>; round?: number | null };
export type ShotOutcome = 'goal' | 'saved' | 'blocked' | 'off-target' | 'post' | 'own-goal';
/** x: metres from the shooting team's own goal line (0..105); y: metres across (0..68), from the attacker's right. */
export type MatchShot = { id: string; playerId: string; playerName: string; teamId: string; side: Side; minute: number; x: number | null; y: number | null; xg: number | null; xgot: number | null; outcome: ShotOutcome; situation: string | null; penalty: boolean };
export type MomentumPoint = { minute: number; value: number };
/** x: 0 own goal → 1 opponent goal; y: 0..1 across. `count` is involvement (passes made + received when known). */
export type NetworkNode = { playerId: string; name: string; number: number | null; x: number; y: number; count: number };
export type NetworkEdge = { from: string; to: string; count: number };
export type TeamNetwork = { teamId: string; side: Side; nodes: NetworkNode[]; edges: NetworkEdge[] };
export type LineupPlayer = { playerId: string; name: string; number: number | null; starter: boolean; x: number | null; y: number | null; position: string | null };
export type TeamLineup = { side: Side; teamId: string; formation: string | null; confirmed: boolean; players: LineupPlayer[] };
export type MatchBundle = { match: MatchSummary; shots: MatchShot[]; momentum: MomentumPoint[]; networks: TeamNetwork[]; lineups: TeamLineup[]; warnings: string[] };

type Json = Record<string, any>;
const isObj = (v: unknown): v is Json => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown): number | null => typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null;
const str = (v: unknown): string | null => typeof v === 'string' && v ? v : typeof v === 'number' ? String(v) : null;
/** First defined value at any of the dotted paths. */
function pick(obj: unknown, paths: string[]): unknown {
  for (const path of paths) {
    let cur: any = obj;
    for (const part of path.split('.')) { cur = cur == null ? undefined : cur[part]; }
    if (cur !== undefined && cur !== null) return cur;
  }
  return undefined;
}
const pickNum = (obj: unknown, paths: string[]) => num(pick(obj, paths));
const pickStr = (obj: unknown, paths: string[]) => str(pick(obj, paths));
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export function sideOf(match: MatchSummary, teamId: unknown): Side | null {
  return teamId === match.home_team.id ? 'home' : teamId === match.away_team.id ? 'away' : null;
}

// ---------------------------------------------------------------- shots
const SHOT_X = ['x', 'pitch_x', 'location.x', 'coordinates.x', 'player_coordinates.x', 'position.x', 'start_x'];
const SHOT_Y = ['y', 'pitch_y', 'location.y', 'coordinates.y', 'player_coordinates.y', 'position.y', 'start_y'];
const PERIOD_START: Record<string, number> = { FirstHalf: 0, SecondHalf: 45, ExtraFirstHalf: 90, ExtraSecondHalf: 105 };

function shotOutcome(s: Json): ShotOutcome {
  const type = String(s.event_type ?? s.shot_type ?? s.outcome ?? s.result ?? '').toLowerCase();
  if (type.includes('own')) return 'own-goal';
  if (type === 'goal' || s.is_goal === true) return 'goal';
  if (s.is_blocked === true || type.includes('block')) return 'blocked';
  if (type.includes('post') || type.includes('woodwork') || s.is_post === true) return 'post';
  if (s.is_on_target === true || type.includes('save')) return 'saved';
  return 'off-target';
}

/**
 * Accepts `{periods:[{period, shots:[…]}]}`, `{shots:[…]}` or a bare array.
 * Coordinates are taken as metres on a 105×68 pitch unless every value is ≤ 1 (fractions)
 * or x exceeds 105 (percent/100 scale detection is by range). Each team's shots are then
 * oriented so they attack towards x = 105.
 */
export function parseShots(raw: unknown, match: MatchSummary): MatchShot[] {
  const periods: { period: string | null; shots: Json[] }[] = [];
  if (Array.isArray(raw)) periods.push({ period: null, shots: raw });
  else if (isObj(raw) && Array.isArray(raw.periods)) for (const p of raw.periods) { if (Array.isArray(p?.shots)) periods.push({ period: str(p.period), shots: p.shots }); }
  else if (isObj(raw) && Array.isArray(raw.shots)) periods.push({ period: null, shots: raw.shots });
  const seen = new Set<string>();
  const out: (MatchShot & { rawX: number | null; rawY: number | null })[] = [];
  periods.forEach(({ period, shots }) => shots.forEach((s, i) => {
    if (!isObj(s)) return;
    const id = str(s.id) ?? `${period ?? 'p'}-${i}`;
    if (seen.has(id)) return; seen.add(id);
    const teamId = str(s.team_id ?? s.team?.id);
    const outcome = shotOutcome(s);
    let side = sideOf(match, teamId);
    if (!side) return;
    // An own goal is credited to the other team in the race and on its shot map.
    const creditedSide: Side = outcome === 'own-goal' ? (side === 'home' ? 'away' : 'home') : side;
    let minute = pickNum(s, ['minute', 'time', 'time_min', 'match_minute', 'clock.minute']);
    if (minute === null) { const sec = pickNum(s, ['time_seconds', 'seconds', 'timestamp']); minute = sec === null ? null : sec / 60; }
    if (minute !== null && minute < 46 && period && PERIOD_START[period] && minute < PERIOD_START[period]) minute += PERIOD_START[period];
    const added = pickNum(s, ['added_time', 'stoppage_time', 'injury_time']) ?? 0;
    const xg = pickNum(s, ['expected_goals', 'xg', 'xG']);
    const xgot = pickNum(s, ['expected_goals_on_target', 'xgot', 'xGOT']) ?? (s.is_on_target === false || s.is_blocked === true ? 0 : null);
    const situation = pickStr(s, ['situation', 'play_type', 'pattern']);
    out.push({
      id, teamId: creditedSide === 'home' ? match.home_team.id : match.away_team.id, side: creditedSide,
      playerId: str(s.player?.id ?? s.player_id) ?? '', playerName: pickStr(s, ['player.name', 'player_name', 'player.short_name']) ?? 'Unknown',
      minute: Math.max(0, (minute ?? 0) + added), x: null, y: null, rawX: pickNum(s, SHOT_X), rawY: pickNum(s, SHOT_Y),
      xg, xgot: outcome === 'own-goal' ? null : xgot, outcome, situation, penalty: /penalt/i.test(situation ?? '') || s.is_penalty === true,
    });
  }));
  const xs = out.map(s => s.rawX).filter((v): v is number => v !== null), ys = out.map(s => s.rawY).filter((v): v is number => v !== null);
  const fractional = xs.length > 0 && xs.every(v => v <= 1.0001) && ys.every(v => v <= 1.0001);
  const xMax = fractional ? 1 : Math.max(105, ...xs), yMax = fractional ? 1 : Math.max(68, ...ys);
  for (const side of ['home', 'away'] as Side[]) {
    const team = out.filter(s => s.side === side && s.outcome !== 'own-goal' && s.rawX !== null);
    // Shots cluster near the goal being attacked. If a team's shots sit in the low-x half, flip them.
    const flip = team.length > 0 && team.reduce((sum, s) => sum + s.rawX! / xMax, 0) / team.length < 0.5;
    for (const s of out.filter(s => s.side === side)) {
      if (s.rawX === null || s.rawY === null) continue;
      const fx = clamp01(s.rawX / xMax), fy = clamp01(s.rawY / yMax);
      const ownGoal = s.outcome === 'own-goal';
      // Own-goal coordinates are near the scorer's own goal: mirror them into the credited team's attacking end.
      const f = ownGoal ? fx < 0.5 : flip;
      s.x = (f ? 1 - fx : fx) * 105; s.y = (f ? 1 - fy : fy) * 68;
    }
  }
  return out.map(({ rawX: _x, rawY: _y, ...s }) => s).sort((a, b) => a.minute - b.minute);
}

export type XgStep = { minute: number; home: number; away: number };
/** Cumulative xG per team as step points, starting at 0′ and ending at full time. Own goals add no xG. */
export function xgRace(shots: MatchShot[], fullTime?: number): XgStep[] {
  const steps: XgStep[] = [{ minute: 0, home: 0, away: 0 }];
  let home = 0, away = 0;
  for (const s of [...shots].sort((a, b) => a.minute - b.minute)) {
    if (s.outcome === 'own-goal' || s.xg === null) continue;
    if (s.side === 'home') home += s.xg; else away += s.xg;
    steps.push({ minute: s.minute, home, away });
  }
  const end = Math.max(fullTime ?? 90, steps.at(-1)!.minute);
  steps.push({ minute: end, home, away });
  return steps;
}
export const goalsFrom = (shots: MatchShot[]) => shots.filter(s => s.outcome === 'goal' || s.outcome === 'own-goal');

// ---------------------------------------------------------------- momentum
/** Accepts `[{minute, value}]`, `{points|momentum|data:[…]}` or a bare number array (one per minute). Values are clamped to −100..100; positive = home. */
export function parseMomentum(raw: unknown): MomentumPoint[] {
  const list = Array.isArray(raw) ? raw : isObj(raw) ? (pick(raw, ['points', 'momentum', 'data', 'values', 'minutes']) as unknown) : null;
  if (!Array.isArray(list)) return [];
  const out: MomentumPoint[] = [];
  list.forEach((p, i) => {
    const value = typeof p === 'number' ? p : pickNum(p, ['value', 'momentum', 'v', 'pressure']);
    const minute = typeof p === 'number' ? i + 1 : pickNum(p, ['minute', 'time', 'min', 'm']) ?? i + 1;
    if (value === null || minute === null) return;
    out.push({ minute, value: Math.max(-100, Math.min(100, value)) });
  });
  return out.sort((a, b) => a.minute - b.minute);
}

// ---------------------------------------------------------------- lineups
const SUB_ROLES: Record<number, string> = { 0: 'GK', 1: 'DF', 2: 'MF', 3: 'FW' };
function lineupSide(raw: Json | undefined, side: Side, teamId: string): TeamLineup | null {
  if (!isObj(raw)) return null;
  const toPlayer = (p: Json, starter: boolean): LineupPlayer | null => {
    const playerId = str(p.player_id ?? p.player?.id ?? p.id);
    if (!playerId) return null;
    // Substitutes have no slot (pitch_x/y are 0); their position_id is a role code instead.
    const x = starter ? pickNum(p, ['pitch_x', 'x', 'position_x']) : null, y = starter ? pickNum(p, ['pitch_y', 'y', 'position_y']) : null;
    const subRole = starter ? undefined : SUB_ROLES[pickNum(p, ['position_id']) ?? -1];
    return { playerId, starter, name: pickStr(p, ['player_name', 'name', 'player.name', 'short_name', 'player.short_name']) ?? 'Player',
      number: pickNum(p, ['shirt_number', 'jersey_number', 'number', 'shirt', 'player.shirt_number']),
      // Lineup pitch_y runs the opposite way to shots and networks (live data: right-backs sit at
      // pitch_y 0.88 but network avg_y ≈ 0.2), so flip it to "0 = attacker's right" like the rest.
      x: x === null ? null : x > 1.0001 ? clamp01(x / 100) : clamp01(x), y: y === null ? null : 1 - (y > 1.0001 ? clamp01(y / 100) : clamp01(y)),
      position: pickStr(p, ['position', 'position_name', 'role', 'usual_position']) ?? subRole ?? null };
  };
  const starters = (Array.isArray(raw.starters) ? raw.starters : Array.isArray(raw.starting) ? raw.starting : Array.isArray(raw.players) ? raw.players.filter((p: Json) => p?.starter !== false && p?.is_starter !== false) : []) as Json[];
  const subs = (Array.isArray(raw.subs) ? raw.subs : Array.isArray(raw.substitutes) ? raw.substitutes : []) as Json[];
  const players = [...starters.map(p => toPlayer(p, true)), ...subs.map(p => toPlayer(p, false))].filter((p): p is LineupPlayer => !!p);
  if (!players.length) return null;
  return { side, teamId, formation: pickStr(raw, ['formation', 'formation_name']), confirmed: raw.confirmed !== false, players };
}
export function parseLineups(raw: unknown, match: MatchSummary): TeamLineup[] {
  if (!isObj(raw)) return [];
  return [lineupSide(raw.home ?? raw.home_team, 'home', match.home_team.id), lineupSide(raw.away ?? raw.away_team, 'away', match.away_team.id)].filter((l): l is TeamLineup => !!l);
}

// ---------------------------------------------------------------- pass network
const NODE_X = ['avg_x', 'average_x', 'x', 'position.x', 'location.x', 'mean_x'];
const NODE_Y = ['avg_y', 'average_y', 'y', 'position.y', 'location.y', 'mean_y'];
const NODE_COUNT = ['involvement', 'passes', 'pass_count', 'total_passes', 'touches', 'count', 'passes_made', 'actions'];
const EDGE_FROM = ['from.id', 'from.player_id', 'from', 'source', 'passer_id', 'from_player_id', 'passer.id', 'from.id', 'player_id', 'from_id'];
const EDGE_TO = ['to.id', 'to.player_id', 'to', 'target', 'receiver_id', 'to_player_id', 'receiver.id', 'to.id', 'recipient_id', 'to_id'];
const EDGE_COUNT = ['count', 'passes', 'pass_count', 'weight', 'value', 'total'];

function teamNetwork(raw: unknown, side: Side, teamId: string, lineup?: TeamLineup): TeamNetwork | null {
  if (!isObj(raw)) return null;
  const nodesRaw = pick(raw, ['nodes', 'players', 'positions', 'average_positions']);
  const edgesRaw = pick(raw, ['edges', 'links', 'connections', 'passes', 'pairs']);
  if (!Array.isArray(nodesRaw)) return null;
  const lineupById = new Map((lineup?.players ?? []).map(p => [p.playerId, p]));
  const pts = nodesRaw.filter(isObj).map(n => ({ n, x: pickNum(n, NODE_X), y: pickNum(n, NODE_Y) }));
  const fractional = pts.every(p => (p.x ?? 0) <= 1.0001 && (p.y ?? 0) <= 1.0001);
  const maxX = Math.max(...pts.map(p => p.x ?? 0)), maxY = Math.max(...pts.map(p => p.y ?? 0));
  // Fractions, percent (0..100) or metres (105×68).
  const sx = fractional ? 1 : maxX > 105.5 || maxY > 68.5 ? 100 : 105, sy = fractional ? 1 : sx === 100 ? 100 : 68;
  const nodes: NetworkNode[] = [];
  for (const { n, x, y } of pts) {
    const playerId = str(n.player_id ?? n.player?.id ?? n.id);
    if (!playerId || x === null || y === null) continue;
    const l = lineupById.get(playerId);
    // PitchAPI gives passes made and received separately; involvement is both.
    const made = pickNum(n, NODE_COUNT), received = pickNum(n, ['passes_received', 'received']);
    nodes.push({ playerId, x: clamp01(x / sx), y: clamp01(y / sy), count: made === null ? 0 : made + (received ?? 0),
      name: pickStr(n, ['name', 'player_name', 'player.name', 'short_name']) ?? l?.name ?? 'Player',
      number: pickNum(n, ['shirt_number', 'player.shirt_number', 'jersey_number', 'number']) ?? l?.number ?? null });
  }
  if (!nodes.length) return null;
  const ids = new Set(nodes.map(n => n.playerId));
  const merged = new Map<string, NetworkEdge>();
  for (const e of Array.isArray(edgesRaw) ? edgesRaw.filter(isObj) : []) {
    const from = str(pick(e, EDGE_FROM)), to = str(pick(e, EDGE_TO)), count = pickNum(e, EDGE_COUNT) ?? 1;
    if (!from || !to || from === to || !ids.has(from) || !ids.has(to) || count <= 0) continue;
    const key = `${from}>${to}`;
    merged.set(key, { from, to, count: (merged.get(key)?.count ?? 0) + count });
  }
  // If the feed has no involvement number, derive it from passes made + received.
  if (nodes.every(n => n.count === 0)) for (const n of nodes) n.count = [...merged.values()].reduce((s, e) => s + (e.from === n.playerId || e.to === n.playerId ? e.count : 0), 0);
  // Orient so the team attacks towards x = 1: the goalkeeper (from the lineup) must sit at the low end.
  const keeper = nodes.find(n => { const l = lineupById.get(n.playerId); return l && (/^(gk|g|goalkeeper)$/i.test(l.position ?? '') || (l.starter && l.x !== null && l.x <= 0.15)); });
  if (keeper && keeper.x > 0.5) for (const n of nodes) { n.x = 1 - n.x; n.y = 1 - n.y; }
  return { teamId, side, nodes, edges: [...merged.values()].sort((a, b) => b.count - a.count) };
}

/** Accepts `{home:{nodes,edges}, away:{…}}`, `{teams:[{team_id, nodes, edges}]}` or an array of team objects. */
export function parseNetwork(raw: unknown, match: MatchSummary, lineups: TeamLineup[] = []): TeamNetwork[] {
  const out: TeamNetwork[] = [];
  const lineupFor = (side: Side) => lineups.find(l => l.side === side);
  if (isObj(raw) && (raw.home || raw.away)) {
    for (const side of ['home', 'away'] as Side[]) {
      const net = teamNetwork(raw[side], side, side === 'home' ? match.home_team.id : match.away_team.id, lineupFor(side));
      if (net) out.push(net);
    }
    return out;
  }
  const teams = Array.isArray(raw) ? raw : isObj(raw) ? pick(raw, ['teams', 'networks', 'data']) : null;
  if (!Array.isArray(teams)) return out;
  for (const t of teams) {
    const side = sideOf(match, t?.team_id ?? t?.team?.id ?? t?.id);
    if (!side || out.some(n => n.side === side)) continue;
    const net = teamNetwork(t, side, side === 'home' ? match.home_team.id : match.away_team.id, lineupFor(side));
    if (net) out.push(net);
  }
  return out;
}

export function parseMatchBundle(raw: unknown): MatchBundle | null {
  if (!isObj(raw) || !isObj(raw.match) || typeof raw.match.id !== 'string' || !isObj(raw.match.home_team) || !isObj(raw.match.away_team)) return null;
  const match = raw.match as MatchSummary;
  const lineups = parseLineups(raw.lineups, match);
  return { match, shots: parseShots(raw.shots, match), momentum: parseMomentum(raw.momentum), networks: parseNetwork(raw.network, match, lineups), lineups, warnings: Array.isArray(raw.warnings) ? raw.warnings.filter((w: unknown): w is string => typeof w === 'string') : [] };
}

// ---------------------------------------------------------------- list helpers
export type MatchesIndex = { season: string; updatedAt: string; matches: MatchSummary[] };
export function parseMatchesIndex(raw: unknown): MatchesIndex | null {
  if (!isObj(raw) || !Array.isArray(raw.matches)) return null;
  const matches = raw.matches.filter((m: unknown): m is MatchSummary => isObj(m) && typeof m.id === 'string' && isObj(m.home_team) && isObj(m.away_team) && typeof m.date === 'string');
  return { season: String(raw.season ?? ''), updatedAt: String(raw.updatedAt ?? ''), matches };
}
/**
 * Gameweeks: uses the provider's round when present, otherwise groups fixtures by
 * the order each club played them (a club's nth match is in gameweek n). Postponed
 * games therefore land in the round they were actually played, which is what fans browse.
 */
export function assignGameweeks(matches: MatchSummary[]): (MatchSummary & { gameweek: number })[] {
  const sorted = [...matches].sort((a, b) => (a.time_utc ?? a.date).localeCompare(b.time_utc ?? b.date));
  const played = new Map<string, number>();
  return sorted.map(m => {
    const h = (played.get(m.home_team.id) ?? 0) + 1, a = (played.get(m.away_team.id) ?? 0) + 1;
    played.set(m.home_team.id, h); played.set(m.away_team.id, a);
    return { ...m, gameweek: typeof m.round === 'number' && m.round > 0 ? m.round : Math.max(h, a) };
  });
}
export const scoreline = (m: MatchSummary) => m.score_home === null || m.score_away === null ? 'v' : `${m.score_home}–${m.score_away}`;

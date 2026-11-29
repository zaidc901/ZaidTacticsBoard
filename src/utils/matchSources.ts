import type { PitchApiClient } from './pitchApi';
import type { PitchLeague, PitchMatch } from '../types/stats';
import { parseMatchBundle, type MatchBundle, type MatchSummary } from './matchCentre';
import { loadSnapshotIndex } from './statsSnapshot';

/**
 * Where real match lineups come from: the site's free Premier League snapshot (no key), or any
 * league the visitor's own PitchAPI key covers.
 */
export type SeasonChoice =
  | { kind: 'pl-snapshot'; key: string; label: string; season: string; slug: string; leagueName: string }
  | { kind: 'pitchapi'; key: string; label: string; season: string; league: PitchLeague };

const json = async (url: string, signal?: AbortSignal) => {
  const response = await fetch(url, { signal, credentials: 'omit' });
  if (!response.ok || !response.headers.get('content-type')?.includes('json')) throw new Error('That data isn’t available right now. Try again later.');
  return response.json();
};

/** Premier League seasons in the daily snapshot, newest first. */
export async function snapshotSeasons(signal?: AbortSignal): Promise<SeasonChoice[]> {
  const index = await loadSnapshotIndex(signal);
  if (!index) return [];
  return index.seasons.map(s => ({ kind: 'pl-snapshot' as const, key: `pl:${s.slug}`, label: `Premier League ${s.label}`, season: s.season, slug: s.slug, leagueName: index.competition || 'Premier League' }))
    .sort((a, b) => b.season.localeCompare(a.season));
}

/** Every league season a connected key covers, newest season first within each league. */
export function keySeasons(leagues: PitchLeague[]): SeasonChoice[] {
  return leagues.flatMap(league => [...league.seasons].sort((a, b) => b.localeCompare(a)).map(season => ({
    kind: 'pitchapi' as const, key: `key:${league.id}:${season}`, label: `${league.name} ${season}`, season, league,
  })));
}

const summary = (m: PitchMatch & { has?: Record<string, boolean> }): MatchSummary => ({
  id: m.id, date: m.date, time_utc: m.time_utc, home_team: m.home_team, away_team: m.away_team,
  score_home: m.score_home ?? null, score_away: m.score_away ?? null, has: m.has,
});

const matchCache = new Map<string, Promise<MatchSummary[]>>();
/** Finished matches with lineups for a season. Cached for the session. */
export function seasonMatches(choice: SeasonChoice, client: PitchApiClient | null, signal?: AbortSignal): Promise<MatchSummary[]> {
  const cached = matchCache.get(choice.key);
  if (cached) return cached;
  const load = (async () => {
    if (choice.kind === 'pl-snapshot') {
      const data = await json(`data/pl/${choice.slug}/matches.json`, signal);
      if (!Array.isArray(data?.matches)) throw new Error('Unexpected match-list format.');
      return (data.matches as (PitchMatch & { has?: Record<string, boolean> })[]).filter(m => m.has?.lineups !== false).map(summary);
    }
    if (!client) throw new Error('Connect your PitchAPI key first.');
    return (await client.seasonMatches(choice.league.id, choice.season, signal)).map(summary);
  })();
  matchCache.set(choice.key, load);
  load.catch(() => matchCache.delete(choice.key));
  return load;
}

/** Lineups, pass network and the rest of one match. */
export async function matchBundle(choice: SeasonChoice, match: MatchSummary, client: PitchApiClient | null, signal?: AbortSignal): Promise<MatchBundle> {
  let raw: unknown;
  if (choice.kind === 'pl-snapshot') raw = await json(`data/pl/${choice.slug}/matches/${match.id}.json`, signal);
  else if (!client) throw new Error('Connect your PitchAPI key first.');
  else raw = await client.matchBundle(match as unknown as PitchMatch, signal);
  const bundle = parseMatchBundle(raw);
  if (!bundle) throw new Error('This match has no lineup data yet.');
  return bundle;
}

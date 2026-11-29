import { create } from 'zustand';
import { teamPresetById } from '../data/teamPresets';
import type { Player, Team } from '../types/domain';
import type { PlayerStats, StatsDataset } from '../types/stats';
import { findPlayerRow } from '../utils/boardStatsImport';
import { loadSnapshot } from '../utils/statsSnapshot';
import { usePitchSession } from './pitchSession';

/**
 * Season stats for the teams on the tactics board. Each team gets one source:
 * - Premier League presets and Premier League match lineups: the site's free daily snapshot.
 * - Match lineups loaded with the visitor's PitchAPI key: that club's season, fetched with the key.
 * - Otherwise: a season imported in Stats Analysis with the key, matched by club name.
 * Memory only. Pasted stats (Squad → paste) still win on the hover card.
 */
export type StatsSource =
  | { kind: 'snapshot'; url: string; label: string; free: true }
  | { kind: 'key-club'; leagueId: string; season: string; teamId: string; label: string; free: false }
  | { kind: 'imported'; label: string; free: true };

const slug = (season: string) => season.replace('/', '-');
const presetIsPl = (presetId?: string) => Boolean(presetId && teamPresetById[presetId]?.collection === 'premier-league');

/** The best stats source for a team right now, or null with nothing to load from. */
export function statsSourceFor(team: Team, keyConnected: boolean, imported: StatsDataset | null): StatsSource | null {
  const source = team.matchSource;
  if (source?.provider === 'pl-snapshot') return { kind: 'snapshot', url: `data/pl/${slug(source.season)}/players.json`, label: `Premier League ${source.season}`, free: true };
  if (source?.provider === 'pitchapi' && keyConnected && source.leagueId) return { kind: 'key-club', leagueId: source.leagueId, season: source.season, teamId: source.teamId, label: `${source.leagueName ?? 'League'} ${source.season}`, free: false };
  if (presetIsPl(team.preset)) return { kind: 'snapshot', url: 'data/pl/players.json', label: 'Premier League (latest season)', free: true };
  if (imported) return { kind: 'imported', label: imported.label ? `${imported.label} ${imported.season}` : `Imported ${imported.season}`, free: true };
  return null;
}

/** Identifies what a team's loaded stats belong to, so a new preset or lineup doesn't reuse them. */
export function teamStatsKey(team: Team, source: StatsSource | null) {
  if (!source) return '';
  const club = team.matchSource ? `${team.matchSource.provider}:${team.matchSource.teamId}:${team.matchSource.season}` : `preset:${team.preset ?? ''}:${team.name}`;
  return `${source.kind}|${source.kind === 'snapshot' ? source.url : source.label}|${club}`;
}

/** The club name a team's players are listed under in a dataset. */
export function clubNameFor(team: Team) {
  return team.matchSource?.teamName ?? (team.preset ? teamPresetById[team.preset]?.name : undefined) ?? team.name;
}

const norm = (value: string) => value.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\b(fc|afc|cf)\b/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** A board player's row: exact PitchAPI id first, then name within the club. Never guesses between two. */
export function playerStatsFor(dataset: StatsDataset | null | undefined, player: Pick<Player, 'statsId' | 'fullName' | 'displayName'>, team: Team): PlayerStats | undefined {
  if (!dataset) return undefined;
  if (player.statsId) {
    const exact = dataset.players.find(p => p.id === player.statsId);
    if (exact) return exact;
  }
  const club = norm(clubNameFor(team));
  const clubId = team.matchSource?.teamId;
  // Transferred players are listed as "Everton / Manchester City".
  const squad = dataset.players.filter(p => !p.personal && ((clubId && p.teamId === clubId) || p.club.split(' / ').some(name => norm(name) === club)));
  return findPlayerRow(squad, candidate => [candidate.name], player);
}

const snapshotCache = new Map<string, Promise<StatsDataset | null>>();
function cachedSnapshot(url: string) {
  let load = snapshotCache.get(url);
  if (!load) {
    load = loadSnapshot(url).then(dataset => { if (!dataset) snapshotCache.delete(url); return dataset; });
    snapshotCache.set(url, load);
  }
  return load;
}

export type TeamStatsState = {
  key: string;
  status: 'loading' | 'ready' | 'error';
  dataset?: StatsDataset;
  label?: string;
  message?: string;
  progress?: { done: number; total: number };
};

type BoardStatsStore = {
  byTeam: Record<string, TeamStatsState>;
  load: (team: Team) => Promise<void>;
  cancel: (teamId: string) => void;
};

const controllers = new Map<string, AbortController>();

export const useBoardStats = create<BoardStatsStore>((set, get) => ({
  byTeam: {},
  cancel: teamId => {
    controllers.get(teamId)?.abort();
    controllers.delete(teamId);
    set(state => { const byTeam = { ...state.byTeam }; delete byTeam[teamId]; return { byTeam }; });
  },
  load: async team => {
    const session = usePitchSession.getState();
    const source = statsSourceFor(team, Boolean(session.client), session.imported);
    const key = teamStatsKey(team, source);
    const current = get().byTeam[team.id];
    if (current && current.key === key && current.status !== 'error') return;
    controllers.get(team.id)?.abort();
    const put = (next: TeamStatsState) => set(state => ({ byTeam: { ...state.byTeam, [team.id]: next } }));
    if (!source) {
      put({ key, status: 'error', message: 'No stats source for this team yet. Load a Premier League team or match lineup, connect a PitchAPI key, or paste stats.' });
      return;
    }
    const controller = new AbortController();
    controllers.set(team.id, controller);
    put({ key, status: 'loading', label: source.label });
    try {
      let dataset: StatsDataset | null = null;
      if (source.kind === 'snapshot') dataset = await cachedSnapshot(source.url);
      else if (source.kind === 'imported') dataset = session.imported;
      else {
        const client = usePitchSession.getState().client;
        if (!client) throw new Error('Connect your PitchAPI key first.');
        dataset = await client.importTeamSeason(source.leagueId, source.season, source.teamId, clubNameFor(team), (done, total) => {
          if (!controller.signal.aborted) put({ key, status: 'loading', label: source.label, progress: { done, total } });
        }, controller.signal);
      }
      if (controller.signal.aborted) return;
      if (!dataset) throw new Error('Stats aren’t available right now. Try again later.');
      put({ key, status: 'ready', dataset, label: source.label });
    } catch (error) {
      if (controller.signal.aborted || (error as Error).name === 'AbortError') return;
      put({ key, status: 'error', label: source.label, message: (error as Error).message });
    } finally {
      if (controllers.get(team.id) === controller) controllers.delete(team.id);
    }
  },
}));

/** Loaded stats for a team, ignoring stale results from a previous preset or lineup. */
export function teamStatsState(team: Team | undefined, byTeam: Record<string, TeamStatsState>, keyConnected: boolean, imported: StatsDataset | null): TeamStatsState | undefined {
  if (!team) return undefined;
  const state = byTeam[team.id];
  return state && state.key === teamStatsKey(team, statsSourceFor(team, keyConnected, imported)) ? state : undefined;
}

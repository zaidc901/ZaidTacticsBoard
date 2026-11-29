import { useEffect, useState } from 'react';
import { teamPresetById } from '../data/teamPresets';
import type { Player } from '../types/domain';
import type { PlayerStats, StatsDataset } from '../types/stats';
import { findPlayerRow, hasAnyStats } from './boardStatsImport';
import { loadSnapshot } from './statsSnapshot';
import { playerStatsFor } from '../store/boardStats';
import type { Team } from '../types/domain';

/**
 * Links tactics-board players to the Stats Analysis snapshot
 * (public/data/pl/players.json, refreshed daily by scripts/fetch-pl-stats.mjs).
 */
const SNAPSHOT_URL = 'data/pl/players.json';
let snapshotLoad: Promise<StatsDataset | null> | undefined;

export function loadBoardSnapshot() {
  snapshotLoad ??= loadSnapshot(SNAPSHOT_URL).then(dataset => {
    if (!dataset) snapshotLoad = undefined; // retry on a later mount
    return dataset;
  });
  return snapshotLoad;
}

/** True when this preset team has players in the Premier League snapshot. */
export const presetUsesSnapshot = (presetId?: string) => Boolean(presetId && teamPresetById[presetId]?.collection === 'premier-league');

/** Loads the snapshot only once a Premier League team is on the board. */
export function useBoardSnapshot(needed: boolean) {
  const [dataset, setDataset] = useState<StatsDataset | null>(null);
  useEffect(() => {
    if (!needed || dataset) return;
    let cancelled = false;
    void loadBoardSnapshot().then(result => { if (!cancelled && result) setDataset(result); });
    return () => { cancelled = true; };
  }, [needed, dataset]);
  return dataset;
}

/** Finds the snapshot player for a board player from a Premier League preset. Never guesses between two. */
export function snapshotPlayerFor(dataset: StatsDataset | null, player: Pick<Player, 'flag' | 'fullName' | 'displayName'>): PlayerStats | undefined {
  if (!dataset || !presetUsesSnapshot(player.flag)) return undefined;
  const club = teamPresetById[player.flag!]?.name;
  if (!club) return undefined;
  // Transferred players are listed as "Everton / Manchester City".
  const squad = dataset.players.filter(candidate => !candidate.personal && candidate.club.split(' / ').includes(club));
  return findPlayerRow(squad, candidate => [candidate.name], player);
}

export type CardTile = { label: string; value: string };
export type PlayerCardData = { tiles: CardTile[]; meta?: string; footer?: string; live: boolean; statsPlayerId?: string };

const whole = (value: number) => Math.round(value).toLocaleString();
const oneDp = (value: number) => (Math.round(value * 10) / 10).toFixed(1);
const percent = (value: number) => `${Math.round(value)}%`;

/** Role-specific extras shown after apps, minutes, goals and assists. */
const ROLE_EXTRAS: Record<PlayerStats['role'], { key: keyof PlayerStats['metrics']; label: string; format: (value: number) => string }[]> = {
  GK: [{ key: 'passAccuracy', label: 'Pass %', format: percent }, { key: 'touches', label: 'Touches', format: whole }],
  DEF: [{ key: 'tackles', label: 'Tackles', format: whole }, { key: 'interceptions', label: 'Intercept.', format: whole }],
  MID: [{ key: 'xa', label: 'xA', format: oneDp }, { key: 'progressivePasses', label: 'Prog. pass', format: whole }],
  FWD: [{ key: 'xg', label: 'xG', format: oneDp }, { key: 'shots', label: 'Shots', format: whole }],
  Unknown: [{ key: 'xg', label: 'xG', format: oneDp }, { key: 'xa', label: 'xA', format: oneDp }],
};

export function cardFromSnapshot(player: PlayerStats, dataset: StatsDataset): PlayerCardData {
  const tiles: CardTile[] = [
    { label: 'Apps', value: whole(player.appearances) },
    { label: 'Mins', value: whole(player.minutes) },
  ];
  const goals = player.metrics.goals, assists = player.metrics.assists;
  if (goals !== null && (player.role !== 'GK' || goals > 0)) tiles.push({ label: 'Goals', value: whole(goals) });
  if (assists !== null && (player.role !== 'GK' || assists > 0)) tiles.push({ label: 'Assists', value: whole(assists) });
  for (const extra of ROLE_EXTRAS[player.role] ?? ROLE_EXTRAS.Unknown) {
    const value = player.metrics[extra.key];
    if (value !== null && tiles.length < 6) tiles.push({ label: extra.label, value: extra.format(value) });
  }
  return {
    tiles,
    live: true,
    // Stats Analysis can only open players from the site's Premier League snapshot.
    statsPlayerId: dataset.snapshot ? player.id : undefined,
    meta: player.club.includes(' / ') ? player.club : undefined,
    footer: dataset.snapshot
      ? `${dataset.snapshot.competition === 'Premier League' ? 'PL' : dataset.snapshot.competition} ${dataset.snapshot.seasonLabel ?? dataset.season}`
      : `${dataset.label ? `${dataset.label} · ` : ''}${dataset.season}`,
  };
}

const MANUAL_FIELDS: { key: keyof NonNullable<Player['stats']>; label: string; format?: (value: number) => string }[] = [
  { key: 'apps', label: 'Apps' }, { key: 'starts', label: 'Starts' }, { key: 'minutes', label: 'Mins', format: whole },
  { key: 'goals', label: 'Goals' }, { key: 'assists', label: 'Assists' }, { key: 'xg', label: 'xG', format: oneDp },
  { key: 'xa', label: 'xA', format: oneDp }, { key: 'cleanSheets', label: 'Clean sh.' }, { key: 'saves', label: 'Saves' },
  { key: 'yellowCards', label: 'Yellows' }, { key: 'redCards', label: 'Reds' }, { key: 'rating', label: 'Rating', format: oneDp },
];

export function cardFromManual(player: Player): PlayerCardData | undefined {
  const stats = player.stats;
  if (!hasAnyStats(stats)) return undefined;
  const tiles = MANUAL_FIELDS.flatMap(field => {
    const value = stats?.[field.key];
    return typeof value === 'number' ? [{ label: field.label, value: field.format ? field.format(value) : String(value) }] : [];
  }).slice(0, 9);
  const meta = [stats?.age ? `Age ${stats.age}` : '', stats?.nationality ?? ''].filter(Boolean).join(' · ') || undefined;
  return { tiles, meta, footer: stats?.season, live: false };
}

/** Pasted stats win; otherwise the Stats Analysis snapshot. */
export function playerCardData(player: Player, dataset: StatsDataset | null): PlayerCardData {
  const manual = cardFromManual(player);
  if (manual) return manual;
  const match = snapshotPlayerFor(dataset, player);
  if (match && dataset) return cardFromSnapshot(match, dataset);
  return { tiles: [], live: false };
}

/** Hash that opens a player's profile in Stats Analysis. */
export const statsPlayerHash = (statsPlayerId: string) => `#stats/player/${encodeURIComponent(statsPlayerId)}`;

/** Hover card data for a board player: pasted stats first, then the team's loaded season. */
export function teamPlayerCard(player: Player, team: Team | undefined, dataset: StatsDataset | null | undefined): PlayerCardData {
  const manual = cardFromManual(player);
  if (manual) return manual;
  const row = team ? playerStatsFor(dataset, player, team) : undefined;
  return row && dataset ? cardFromSnapshot(row, dataset) : { tiles: [], live: false };
}

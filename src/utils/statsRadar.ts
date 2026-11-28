import type { MetricKey, PlayerStats } from '../types/stats';
import { METRIC_BY_KEY, metricValue } from './statsMetrics';

export type RadarGroup = 'Shooting' | 'Creation' | 'Progression' | 'Defending';
export const RADAR_GROUPS: { group: RadarGroup; color: string; keys: MetricKey[] }[] = [
  { group:'Shooting', color:'#e4572e', keys:['npxg','shots','xgot'] },
  { group:'Creation', color:'#f2b134', keys:['xa','keyPasses','sca','passesIntoBox'] },
  { group:'Progression', color:'#3fa7d6', keys:['progressivePasses','progressiveCarries','carriesIntoBox','xT'] },
  { group:'Defending', color:'#59cd90', keys:['tackles','interceptions','duelsWon'] },
];
/** Players below this are noisy per-90 samples and are left out of the comparison pool. */
export const RADAR_MIN_MINUTES = 450;
/** A metric needs this many pool values before a percentile means anything. */
export const RADAR_MIN_POOL = 5;

/**
 * Mid-rank percentile: share of the pool strictly below, plus half of ties.
 * A value equal to every pool value sits at 50, not 100, so mass ties at zero
 * (e.g. a centre-back's shots) don't inflate the result.
 */
export function percentileRank(value: number, pool: number[]): number | null {
  if (!Number.isFinite(value)) return null;
  const values = pool.filter(Number.isFinite);
  if (!values.length) return null;
  let below = 0, equal = 0;
  for (const v of values) { if (v < value) below++; else if (v === value) equal++; }
  return (below + equal / 2) / values.length * 100;
}

export function comparisonPool(player: PlayerStats, players: PlayerStats[]) {
  return players.filter(p => !p.personal && p.id !== player.id && p.minutes >= RADAR_MIN_MINUTES && (player.role === 'Unknown' || p.role === player.role));
}

const SHORT_LABELS: Partial<Record<MetricKey, string>> = { progressivePasses:'Prog. passes', progressiveCarries:'Prog. carries', interceptions:'Intercepts', passesIntoBox:'Passes into box', carriesIntoBox:'Carries into box' };
export type RadarSlice = { key: MetricKey; label: string; group: RadarGroup; color: string; value: number | null; percentile: number | null };
export type PlayerRadar = { slices: RadarSlice[]; poolSize: number; roleLabel: string; lowMinutes: boolean };

/** Per-90 (or rate) percentiles against same-role players with ≥ 450 minutes. The player is not in their own pool. */
export function buildRadar(player: PlayerStats, players: PlayerStats[]): PlayerRadar {
  const pool = comparisonPool(player, players);
  const slices: RadarSlice[] = [];
  for (const { group, color, keys } of RADAR_GROUPS) for (const key of keys) {
    const values = pool.map(p => metricValue(p, key, true)).filter((v): v is number => v !== null);
    if (values.length < RADAR_MIN_POOL) continue; // metric not covered by this dataset
    const value = metricValue(player, key, true);
    slices.push({ key, label: SHORT_LABELS[key] ?? METRIC_BY_KEY[key].short, group, color, value, percentile: value === null ? null : percentileRank(value, values) });
  }
  const roleLabel = { GK:'goalkeepers', DEF:'defenders', MID:'midfielders', FWD:'forwards', Unknown:'players' }[player.role];
  return { slices, poolSize: pool.length, roleLabel, lowMinutes: player.minutes < RADAR_MIN_MINUTES };
}

export function topStrengths(radar: PlayerRadar, count = 3) {
  return radar.slices.filter((s): s is RadarSlice & { percentile: number } => s.percentile !== null)
    .sort((a, b) => b.percentile - a.percentile || a.label.localeCompare(b.label)).slice(0, count);
}

/** Annular-sector path for one pizza slice, angles in radians clockwise from 12 o'clock. */
export function slicePath(cx: number, cy: number, inner: number, outer: number, start: number, end: number) {
  const pt = (r: number, a: number) => `${(cx + r * Math.sin(a)).toFixed(2)} ${(cy - r * Math.cos(a)).toFixed(2)}`;
  const large = end - start > Math.PI ? 1 : 0;
  return `M${pt(inner, start)}L${pt(outer, start)}A${outer} ${outer} 0 ${large} 1 ${pt(outer, end)}L${pt(inner, end)}A${inner} ${inner} 0 ${large} 0 ${pt(inner, start)}Z`;
}
export const sliceRadius = (inner: number, outer: number, percentile: number | null) => inner + (outer - inner) * Math.max(0, Math.min(100, percentile ?? 0)) / 100;
/** Text anchor so labels grow away from the radar: left side right-aligned, right side left-aligned. */
export const labelAnchor = (angle: number): 'start' | 'middle' | 'end' => Math.sin(angle) > 0.2 ? 'start' : Math.sin(angle) < -0.2 ? 'end' : 'middle';

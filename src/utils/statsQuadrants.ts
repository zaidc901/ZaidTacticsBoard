import type { MetricKey } from '../types/stats';
import { METRIC_BY_KEY } from './statsMetrics';

/** Where the quadrant lines sit. `custom` uses a value the user dragged on the chart. */
export type SplitMode = 'mean' | 'median' | 'p75' | 'custom';
export type Quadrant = 'tr' | 'tl' | 'br' | 'bl';
export const QUADRANTS: Quadrant[] = ['tr', 'tl', 'br', 'bl'];
export type DotColorMode = 'role' | 'club' | 'quadrant';

export const SPLIT_LABELS: Record<SplitMode, string> = { mean: 'Average', median: 'Median', p75: 'Top 25%', custom: 'Custom' };

/** Value of the `q` quantile (0–1) using linear interpolation between ranks. */
export function quantile(values: number[], q: number): number | null {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const position = (sorted.length - 1) * Math.max(0, Math.min(1, q));
  const lower = Math.floor(position), upper = Math.ceil(position);
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower);
}

export function splitValue(values: number[], mode: SplitMode, custom?: number | null): number | null {
  const finite = values.filter(Number.isFinite);
  if (!finite.length) return null;
  if (mode === 'custom' && custom !== undefined && custom !== null && Number.isFinite(custom)) return custom;
  if (mode === 'median') return quantile(finite, 0.5);
  if (mode === 'p75') return quantile(finite, 0.75);
  return finite.reduce((sum, value) => sum + value, 0) / finite.length;
}

/** Points on a split line count as "high": being exactly average is not below it. */
export const quadrantOf = (x: number, y: number, splitX: number, splitY: number): Quadrant =>
  y >= splitY ? (x >= splitX ? 'tr' : 'tl') : (x >= splitX ? 'br' : 'bl');

type QuadrantNames = Record<Quadrant, string>;
const pair = (x: MetricKey, y: MetricKey) => `${x}|${y}`;

/** Hand-written names for the quick views, in both axis orders. */
const NAMED: Record<string, QuadrantNames> = {
  [pair('progressivePasses', 'xa')]: { tr: 'Complete creators', tl: 'Final-ball specialists', br: 'Deep progressors', bl: 'Quiet in possession' },
  [pair('xg', 'goals')]: { tr: 'Lethal threats', tl: 'Clinical finishers', br: 'Due a goal', bl: 'Low goal threat' },
  [pair('progressivePasses', 'progressiveCarries')]: { tr: 'Two-way progressors', tl: 'Ball carriers', br: 'Line-breaking passers', bl: 'Recyclers' },
  [pair('tackles', 'interceptions')]: { tr: 'Ball-winning machines', tl: 'Readers of the game', br: 'Front-foot tacklers', bl: 'Low defensive volume' },
  [pair('xg', 'xa')]: { tr: 'Dual threats', tl: 'Creators', br: 'Shooters', bl: 'Limited end product' },
  [pair('shots', 'shotsOnTarget')]: { tr: 'Volume and accuracy', tl: 'Selective shooters', br: 'Speculative shooters', bl: 'Rarely shoot' },
};

export function quadrantNames(xKey: MetricKey, yKey: MetricKey, mode: SplitMode): QuadrantNames {
  const named = NAMED[pair(xKey, yKey)];
  if (named) return named;
  const swapped = NAMED[pair(yKey, xKey)];
  if (swapped) return { tr: swapped.tr, tl: swapped.br, br: swapped.tl, bl: swapped.bl };
  const x = METRIC_BY_KEY[xKey].short, y = METRIC_BY_KEY[yKey].short;
  const high = mode === 'p75' ? 'Top 25%' : 'High';
  return { tr: `${high} on both`, tl: `${high} ${y} only`, br: `${high} ${x} only`, bl: mode === 'p75' ? 'Outside the top 25%' : 'Below on both' };
}

/** Share of `values` strictly below `value`, as a whole percentile (0–100). */
export function percentileRank(values: number[], value: number): number | null {
  const finite = values.filter(Number.isFinite);
  if (!finite.length || !Number.isFinite(value)) return null;
  const below = finite.filter(v => v < value).length, equal = finite.filter(v => v === value).length;
  return Math.round(((below + equal / 2) / finite.length) * 100);
}

/** "Top 8%" style wording for a percentile rank. */
export function rankWording(percentile: number | null): string {
  if (percentile === null) return '';
  if (percentile >= 50) return `Top ${Math.max(1, 100 - percentile)}%`;
  return `Bottom ${Math.max(1, percentile)}%`;
}

/** Least-squares line. Null when x has no spread. */
export function linearFit(points: { x: number; y: number }[]): { slope: number; intercept: number } | null {
  if (points.length < 3) return null;
  const n = points.length;
  const mx = points.reduce((s, p) => s + p.x, 0) / n, my = points.reduce((s, p) => s + p.y, 0) / n;
  const sxx = points.reduce((s, p) => s + (p.x - mx) ** 2, 0);
  if (!sxx) return null;
  const slope = points.reduce((s, p) => s + (p.x - mx) * (p.y - my), 0) / sxx;
  return { slope, intercept: my - slope * mx };
}

export function countQuadrants(points: { x: number; y: number }[], splitX: number, splitY: number): Record<Quadrant, number> {
  const counts: Record<Quadrant, number> = { tr: 0, tl: 0, br: 0, bl: 0 };
  for (const point of points) counts[quadrantOf(point.x, point.y, splitX, splitY)] += 1;
  return counts;
}

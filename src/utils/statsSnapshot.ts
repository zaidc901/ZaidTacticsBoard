import type { StatsDataset } from '../types/stats';
import { emptyCoverage, emptyMetrics } from './statsMetrics';

export type SnapshotIndex = { updatedAt: string; competition: string; latest: string; seasons: { season: string; label: string; slug: string; matches: number; players: number; updatedAt: string }[] };

/** Validates and normalizes a static snapshot. Unknown metric keys are dropped; absent ones stay null. */
export function parseSnapshot(raw: unknown): StatsDataset | null {
  const data = raw as Partial<StatsDataset> | null;
  if (!data || data.version !== 1 || data.source !== 'PitchAPI' || !Array.isArray(data.players) || !data.players.length || typeof data.season !== 'string') return null;
  const players = data.players.filter(p => p && typeof p.id === 'string' && typeof p.name === 'string' && Number.isFinite(p.minutes)).map(p => {
    const metrics = emptyMetrics(), coverage = emptyCoverage();
    for (const key of Object.keys(metrics) as (keyof typeof metrics)[]) {
      const value = p.metrics?.[key]; metrics[key] = typeof value === 'number' && Number.isFinite(value) ? value : null;
      const c = p.coverage?.[key]; coverage[key] = typeof c === 'number' ? c : 0;
    }
    return { ...p, metrics, coverage, personal: undefined };
  });
  if (!players.length) return null;
  return { ...data, players, matches: Number(data.matches) || 0, updatedAt: String(data.updatedAt ?? ''), snapshot: data.snapshot ?? { competition: 'Premier League', seasonLabel: data.season } } as StatsDataset;
}

export const snapshotLabel = (d: StatsDataset) => `${d.snapshot?.competition ?? 'Premier League'} ${d.snapshot?.seasonLabel ?? d.season}`;

/** Resolves to null when the file is missing or malformed; the caller keeps the demo. */
export async function loadSnapshot(url: string, signal?: AbortSignal): Promise<StatsDataset | null> {
  try {
    const response = await fetch(url, { signal, cache: 'no-cache', credentials: 'omit' });
    if (!response.ok || !response.headers.get('content-type')?.includes('json')) return null;
    return parseSnapshot(await response.json());
  } catch { return null; }
}
export async function loadSnapshotIndex(signal?: AbortSignal): Promise<SnapshotIndex | null> {
  try {
    const response = await fetch('data/pl/index.json', { signal, cache: 'no-cache', credentials: 'omit' });
    if (!response.ok || !response.headers.get('content-type')?.includes('json')) return null;
    const index = await response.json();
    return Array.isArray(index?.seasons) ? index : null;
  } catch { return null; }
}

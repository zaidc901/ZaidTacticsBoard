import type { PlayerStats } from '../types/stats';
import { buildRadar, RADAR_MIN_MINUTES, type PlayerRadar } from './statsRadar';

/** Percentile vector keyed by radar metric; null where the metric is unavailable for the player. */
export type PercentileVector = Record<string, number | null>;

export function percentileVector(radar: PlayerRadar): PercentileVector {
  return Object.fromEntries(radar.slices.map(s => [s.key, s.percentile]));
}

/**
 * Cosine similarity over metrics both players have. Percentiles are centred on 50
 * so "average at everything" is not similar to everyone; result is in [-1, 1].
 * Returns null when fewer than `minShared` metrics overlap.
 */
export function cosineSimilarity(a: PercentileVector, b: PercentileVector, minShared = 4): number | null {
  let dot = 0, na = 0, nb = 0, shared = 0;
  for (const key of Object.keys(a)) {
    const x = a[key], y = b[key];
    if (x === null || x === undefined || y === null || y === undefined) continue;
    const cx = x - 50, cy = y - 50;
    dot += cx * cy; na += cx * cx; nb += cy * cy; shared++;
  }
  if (shared < minShared) return null;
  if (na === 0 || nb === 0) return na === nb ? 1 : 0;
  return dot / Math.sqrt(na * nb);
}

export type SimilarPlayer = { player: PlayerStats; radar: PlayerRadar; similarity: number };

/**
 * Top `count` most similar players: same role, ≥ 450 minutes, not personal, not the player.
 * Every candidate's percentiles are computed against the same role pool, so vectors are comparable.
 */
export function similarPlayers(target: PlayerStats, players: PlayerStats[], count = 5): SimilarPlayer[] {
  const targetVector = percentileVector(buildRadar(target, players));
  const candidates = players.filter(p => !p.personal && p.id !== target.id && p.minutes >= RADAR_MIN_MINUTES && (target.role === 'Unknown' || p.role === target.role));
  const scored: SimilarPlayer[] = [];
  for (const player of candidates) {
    const radar = buildRadar(player, players);
    const similarity = cosineSimilarity(targetVector, percentileVector(radar));
    if (similarity !== null) scored.push({ player, radar, similarity });
  }
  return scored.sort((a, b) => b.similarity - a.similarity || b.player.minutes - a.player.minutes || a.player.name.localeCompare(b.player.name)).slice(0, count);
}

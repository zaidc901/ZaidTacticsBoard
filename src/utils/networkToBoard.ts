import type { BoardFormat } from '../types/domain';
import type { NetworkEdge, TeamLineup, TeamNetwork } from './matchCentre';

export type BoardLoadPlayer = { sourceId: string; fullName: string; number: number; position: string; x: number; y: number; starter: boolean };
export type BoardLoadArrow = { from: number; to: number; count: number; points: [number, number, number, number]; strokeWidth: number };
export type BoardLoad = { teamName: string; shortName: string; formation: string | null; players: BoardLoadPlayer[]; arrows: BoardLoadArrow[] };

const clamp = (v: number, lo = 0.04, hi = 0.96) => Math.max(lo, Math.min(hi, v));

/**
 * Converts a team-relative point (x: 0 own goal → 1 opponent goal; y: 0..1 across from the
 * attacker's right) to board-relative coordinates for the board's first team, which defends
 * the bottom goal in portrait and the left goal in landscape.
 */
export function teamPointToBoard(x: number, y: number, format: BoardFormat) {
  return format === 'portrait' ? { x: clamp(1 - y), y: clamp(1 - x) } : { x: clamp(x), y: clamp(1 - y) };
}

const roleFromX = (x: number | null) => x === null ? 'MF' : x <= 0.15 ? 'GK' : x < 0.4 ? 'DF' : x < 0.8 ? 'MF' : 'FW';

/** Pull two markers' arrow ends apart so arrowheads aren't hidden under shirts. */
function trimmed(a: { x: number; y: number }, b: { x: number; y: number }, inset = 0.035): [number, number, number, number] {
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
  if (len < inset * 2.5) return [a.x, a.y, b.x, b.y];
  const ux = dx / len, uy = dy / len;
  return [a.x + ux * inset, a.y + uy * inset, b.x - ux * inset, b.y - uy * inset];
}

/**
 * Starting XI at their average positions (falling back to the lineup slot when a starter has no
 * network node), substitutes who appear in the network on the bench, and the strongest passing
 * links between starters as arrows. Shirt numbers come from the lineup, then the network, then order.
 */
export function networkToBoard(network: TeamNetwork, lineup: TeamLineup | undefined, format: BoardFormat, opts: { teamName: string; topLinks?: number; minLinkPasses?: number }): BoardLoad {
  const nodeById = new Map(network.nodes.map(n => [n.playerId, n]));
  const lineupStarters = (lineup?.players ?? []).filter(p => p.starter);
  const starterIds = lineupStarters.length >= 7 ? lineupStarters.map(p => p.playerId) : [...network.nodes].sort((a, b) => b.count - a.count).slice(0, 11).map(n => n.playerId);
  const lineupById = new Map((lineup?.players ?? []).map(p => [p.playerId, p]));
  const used = new Set<number>();
  const players: BoardLoadPlayer[] = [];
  const add = (id: string, starter: boolean) => {
    const node = nodeById.get(id), slot = lineupById.get(id);
    const tx = node?.x ?? slot?.x ?? null, ty = node?.y ?? slot?.y ?? null;
    let number = slot?.number ?? node?.number ?? null;
    if (number === null || used.has(number)) { number = 1; while (used.has(number)) number++; }
    used.add(number);
    const point = starter && tx !== null && ty !== null ? teamPointToBoard(tx, ty, format) : { x: 0.5, y: 0.5 };
    players.push({ sourceId: id, fullName: slot?.name ?? node?.name ?? 'Player', number, position: slot?.position && slot.position.length <= 3 ? slot.position.toUpperCase() : roleFromX(slot?.x ?? node?.x ?? null), x: point.x, y: point.y, starter });
  };
  starterIds.forEach(id => add(id, true));
  // Starters with no coordinates anywhere: spread along their own half instead of stacking.
  players.filter(p => p.starter && p.x === 0.5 && p.y === 0.5).forEach((p, i, list) => Object.assign(p, teamPointToBoard(0.3, (i + 1) / (list.length + 1), format)));
  // PitchAPI's network stops at the first substitution, so substitutes come from the lineup's bench.
  for (const p of lineup?.players ?? []) if (!p.starter) add(p.playerId, false);
  for (const n of network.nodes) if (!players.some(p => p.sourceId === n.playerId)) add(n.playerId, false);

  const index = new Map(players.map((p, i) => [p.sourceId, i]));
  const topLinks = opts.topLinks ?? 6, minPasses = opts.minLinkPasses ?? 3;
  const edges: NetworkEdge[] = network.edges.filter(e => players[index.get(e.from) ?? -1]?.starter && players[index.get(e.to) ?? -1]?.starter && e.count >= minPasses);
  const maxCount = Math.max(1, ...edges.map(e => e.count));
  const arrows = edges.slice(0, topLinks).map(e => {
    const a = players[index.get(e.from)!], b = players[index.get(e.to)!];
    return { from: index.get(e.from)!, to: index.get(e.to)!, count: e.count, points: trimmed(a, b), strokeWidth: Math.round(2 + 4 * e.count / maxCount) };
  });
  const words = opts.teamName.replace(/\b(FC|AFC)\b/g, '').trim().split(/\s+/);
  const shortName = (words.length > 1 ? words.map(w => w[0]).join('') : opts.teamName.slice(0, 3)).toUpperCase().slice(0, 3);
  return { teamName: opts.teamName, shortName, formation: lineup?.formation ?? null, players, arrows };
}

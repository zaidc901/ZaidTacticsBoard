import { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Users } from 'lucide-react';
import type { PlayerStats } from '../../types/stats';
import type { PlayerRadar } from '../../utils/statsRadar';
import { RADAR_MIN_MINUTES } from '../../utils/statsRadar';
import { similarPlayers } from '../../utils/statsSimilarity';

const OVERLAY = ['#facc15', '#38bdf8', '#f472b6', '#a3e635', '#fb923c'];

/** Polygon radar for comparing shapes: target filled, others outlined, on the target's metric axes. */
export function OverlayRadar({ base, others, size = 300, labels = true, highlight }: { base: PlayerRadar; others: { radar: PlayerRadar; color: string; name: string }[]; size?: number; labels?: boolean; highlight?: number | null }) {
  const reduce = useReducedMotion();
  const axes = base.slices, n = axes.length, c = size / 2, R = size * (labels ? 0.34 : 0.44);
  if (n < 3) return null;
  const pt = (i: number, p: number | null) => { const a = (i / n) * Math.PI * 2; const r = R * Math.max(0, Math.min(100, p ?? 0)) / 100; return [c + r * Math.sin(a), c - r * Math.cos(a)]; };
  const poly = (radar: PlayerRadar) => axes.map((s, i) => pt(i, radar.slices.find(x => x.key === s.key)?.percentile ?? null).join(',')).join(' ');
  return <svg viewBox={`0 0 ${size} ${size}`} className="mc-overlay-radar" role="img" aria-label={`Radar overlay of ${others.map(o => o.name).join(', ') || 'player'}`}>
    {[25, 50, 75, 100].map(p => <polygon key={p} points={axes.map((_, i) => pt(i, p).join(',')).join(' ')} className="mc-radar-ring" />)}
    {axes.map((s, i) => { const [x, y] = pt(i, 100); return <g key={s.key}><line x1={c} y1={c} x2={x} y2={y} className="mc-radar-ring" />{labels && <text x={c + (x - c) * 1.17} y={c + (y - c) * 1.17} textAnchor={Math.abs(x - c) < 4 ? 'middle' : x > c ? 'start' : 'end'} dominantBaseline="middle" className="mc-radar-label">{s.label}</text>}</g>; })}
    <polygon points={poly(base)} className="mc-radar-base" />
    {others.map((o, i) => <motion.polygon key={o.name} points={poly(o.radar)} fill={o.color} fillOpacity={highlight === i ? 0.22 : 0.06} stroke={o.color} strokeWidth={highlight === i ? 2.4 : 1.2}
      opacity={highlight === null || highlight === undefined || highlight === i ? 1 : 0.25} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: highlight === null || highlight === undefined || highlight === i ? 1 : 0.25 }} />)}
  </svg>;
}

export function SimilarPlayers({ player, radar, players, onOpen }: { player: PlayerStats; radar: PlayerRadar; players: PlayerStats[]; onOpen: (p: PlayerStats) => void }) {
  const [open, setOpen] = useState(false), [active, setActive] = useState<number | null>(0);
  const list = useMemo(() => open ? similarPlayers(player, players) : [], [open, player, players]);
  if (player.personal) return null;
  if (!open) return <button className="stats-button" onClick={() => setOpen(true)}><Users size={15} /> Find similar players</button>;
  return <section className="mc-similar" aria-labelledby="mc-similar-title">
    <h3 id="mc-similar-title">Most similar {radar.roleLabel}</h3>
    <p className="stats-helper">Cosine similarity of per-90 percentile profiles against the same role pool (≥ {RADAR_MIN_MINUTES} min). Shape matters, not volume.</p>
    {list.length ? <div className="mc-similar-body">
      <OverlayRadar base={radar} others={list.map((s, i) => ({ radar: s.radar, color: OVERLAY[i], name: s.player.name }))} highlight={active} size={280} />
      <ol className="mc-similar-list">{list.map((s, i) => <li key={s.player.id}>
        <button onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} onClick={() => onOpen(s.player)} aria-label={`${s.player.name}, ${s.player.club}, ${Math.round(s.similarity * 100)}% similar. Open profile`}>
          <i style={{ background: OVERLAY[i] }} /><span><strong>{s.player.name}</strong><small>{s.player.club} · {s.player.minutes.toLocaleString()} min</small></span><b>{Math.round(s.similarity * 100)}%</b>
        </button></li>)}</ol>
    </div> : <p className="stats-helper">Not enough comparable players with {RADAR_MIN_MINUTES}+ minutes yet.</p>}
  </section>;
}

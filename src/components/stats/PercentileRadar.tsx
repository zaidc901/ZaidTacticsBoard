import type { PlayerRadar } from '../../utils/statsRadar';
import { labelAnchor, RADAR_GROUPS, slicePath, sliceRadius } from '../../utils/statsRadar';
import { formatStat } from '../../utils/statsMetrics';

/** Pizza-style percentile chart. `compact` drops labels for the spotlight thumbnail. */
export function PercentileRadar({ radar, compact = false }: { radar: PlayerRadar; compact?: boolean }) {
  const size = compact ? 220 : 460, c = size / 2, outer = compact ? 100 : 140, inner = compact ? 18 : 30;
  const n = radar.slices.length, gap = n > 1 ? 0.025 : 0, step = (Math.PI * 2) / Math.max(n, 1);
  if (!n) return <p className="stats-helper">Not enough comparable players for a radar yet.</p>;
  return <svg className={`stats-radar ${compact ? 'is-compact' : ''}`} viewBox={`0 0 ${size} ${size}`} role="img"
    aria-label={`Percentile radar: ${radar.slices.map(s => `${s.label} ${s.percentile === null ? 'unavailable' : Math.round(s.percentile)}`).join(', ')}`}>
    {[25, 50, 75, 100].map(p => <circle key={p} cx={c} cy={c} r={sliceRadius(inner, outer, p)} className="stats-radar-ring" strokeDasharray={p === 100 ? undefined : '2 4'} />)}
    {radar.slices.map((s, i) => {
      const start = i * step + gap, end = (i + 1) * step - gap, mid = (start + end) / 2;
      const r = sliceRadius(inner, outer, s.percentile);
      const labelR = outer + 14, lx = c + labelR * Math.sin(mid), ly = c - labelR * Math.cos(mid);
      const vx = c + Math.max(r - 13, inner + 12) * Math.sin(mid), vy = c - Math.max(r - 13, inner + 12) * Math.cos(mid);
      return <g key={s.key}>
        <path d={slicePath(c, c, inner, outer, start, end)} className="stats-radar-track" />
        {s.percentile !== null && <path d={slicePath(c, c, inner, r, start, end)} fill={s.color} opacity={0.92}><title>{`${s.label}: ${formatStat(s.value, s.key)} per 90 · percentile ${Math.round(s.percentile)}`}</title></path>}
        {!compact && <>
          <text x={lx} y={ly + (Math.cos(mid) < -0.5 ? 8 : Math.cos(mid) > 0.5 ? -4 : 0)} textAnchor={labelAnchor(mid)} dominantBaseline="middle" className="stats-radar-label">{s.label}</text>
          {s.percentile !== null
            ? <g><circle cx={vx} cy={vy} r={11} fill={s.color} className="stats-radar-badge" /><text x={vx} y={vy} textAnchor="middle" dominantBaseline="central" className="stats-radar-value">{Math.round(s.percentile)}</text></g>
            : <text x={c + (inner + 20) * Math.sin(mid)} y={c - (inner + 20) * Math.cos(mid)} textAnchor="middle" dominantBaseline="central" className="stats-radar-label">—</text>}
        </>}
      </g>;
    })}
  </svg>;
}

export function RadarLegend({ radar }: { radar: PlayerRadar }) {
  const present = RADAR_GROUPS.filter(g => radar.slices.some(s => s.group === g.group));
  return <div className="stats-radar-legend">{present.map(g => <span key={g.group}><i style={{ background: g.color }} />{g.group}</span>)}</div>;
}

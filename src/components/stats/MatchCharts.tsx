import { useId, useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import type { MatchShot, MomentumPoint, Side, TeamNetwork, XgStep } from '../../utils/matchCentre';
import { goalsFrom } from '../../utils/matchCentre';
import { useElementSize } from '../../hooks/useElementSize';

export type TeamStyle = { name: string; color: string; ink: string };
export type Linked = { hovered: string | null; onHover: (playerId: string | null) => void; onPlayer: (playerId: string, name: string) => void };
const fmt = (v: number | null, d = 2) => v === null ? '—' : v.toFixed(d);
const OUTCOME_LABEL: Record<MatchShot['outcome'], string> = { goal: 'Goal', saved: 'Saved', blocked: 'Blocked', 'off-target': 'Off target', post: 'Woodwork', 'own-goal': 'Own goal' };
/** Accessible hover + focus + click on an SVG mark. */
const interactive = (id: string, name: string, linked: Linked, label: string) => ({
  tabIndex: 0, role: 'button', 'aria-label': label,
  onMouseEnter: () => linked.onHover(id), onMouseLeave: () => linked.onHover(null), onFocus: () => linked.onHover(id), onBlur: () => linked.onHover(null),
  onClick: () => linked.onPlayer(id, name), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); linked.onPlayer(id, name); } },
  style: { cursor: 'pointer', outline: 'none' } as React.CSSProperties,
});

// ------------------------------------------------------------------ xG race
export function XgRace({ steps, shots, teams, linked }: { steps: XgStep[]; shots: MatchShot[]; teams: Record<Side, TeamStyle>; linked: Linked }) {
  const reduce = useReducedMotion();
  // Real pixel width, so axis text stays legible from 375 px phones to wide screens.
  const { ref, size } = useElementSize<HTMLElement>();
  const W = Math.max(280, Math.round(size.width || 640)), H = W < 500 ? 220 : 280, L = 34, R = 14, T = 18, B = 28;
  const end = steps.at(-1)?.minute ?? 90, maxXg = Math.max(1, ...steps.map(s => Math.max(s.home, s.away)));
  const yMax = Math.ceil(maxXg * 2) / 2;
  const x = (m: number) => L + (m / end) * (W - L - R), y = (v: number) => H - B - (v / yMax) * (H - T - B);
  const path = (side: Side) => steps.reduce((d, s, i) => i === 0 ? `M${x(s.minute)},${y(s[side])}` : `${d}H${x(s.minute)}V${y(s[side])}`, '');
  const goals = goalsFrom(shots);
  const valueAt = (side: Side, minute: number) => [...steps].reverse().find(s => s.minute <= minute)?.[side] ?? 0;
  const ticks = [0, 15, 30, 45, 60, 75, 90].filter(t => t <= end);
  const yTicks = Array.from({ length: Math.round(yMax / 0.5) + 1 }, (_, i) => i * 0.5);
  const final = steps.at(-1);
  return <figure className="mc-figure" ref={ref}>
    <svg viewBox={`0 0 ${W} ${H}`} className="mc-svg" role="img" aria-label={`Cumulative xG: ${teams.home.name} ${fmt(final?.home ?? 0)}, ${teams.away.name} ${fmt(final?.away ?? 0)}`}>
      {yTicks.map(v => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="mc-grid" /><text x={L - 8} y={y(v)} className="mc-axis" textAnchor="end" dominantBaseline="middle">{v.toFixed(1)}</text></g>)}
      {ticks.map(t => <text key={t} x={x(t)} y={H - 10} className="mc-axis" textAnchor="middle">{t}′</text>)}
      {end > 45 && <line x1={x(45)} x2={x(45)} y1={T} y2={H - B} className="mc-half" />}
      {(['home', 'away'] as Side[]).map(side => <motion.path key={side} d={path(side)} fill="none" stroke={teams[side].color} strokeWidth={3} strokeLinejoin="round"
        initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.4, ease: 'easeInOut' }} />)}
      {goals.map((g, i) => {
        const cx = x(g.minute), cy = y(valueAt(g.side, g.minute)), active = linked.hovered === g.playerId;
        return <motion.g key={g.id} initial={reduce ? false : { opacity: 0, scale: 0.4 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: reduce ? 0 : 0.9 + i * 0.12 }}
          {...interactive(g.playerId, g.playerName, linked, `${OUTCOME_LABEL[g.outcome]}: ${g.playerName}, ${Math.round(g.minute)} minutes`)} style={{ transformOrigin: `${cx}px ${cy}px`, cursor: 'pointer', outline: 'none' }}>
          <circle cx={cx} cy={cy} r={active ? 9 : 7} fill={teams[g.side].color} stroke="#fff" strokeWidth={2} />
          <text x={cx} y={cy - 13} textAnchor="middle" className={`mc-goal-label ${active ? 'is-active' : ''}`}>{g.playerName.split(' ').at(-1)}{g.outcome === 'own-goal' ? ' (OG)' : ''} {Math.round(g.minute)}′</text>
        </motion.g>;
      })}
    </svg>
    <figcaption className="mc-legend">{(['home', 'away'] as Side[]).map(s => <span key={s}><i style={{ background: teams[s].color }} />{teams[s].name} <b>{fmt(final?.[s] ?? 0)} xG</b></span>)}<span className="mc-muted">● goal</span></figcaption>
  </figure>;
}

// ------------------------------------------------------------------ pitches
/** Vertical half pitch, 68 m wide × 52.5 m deep, goal at the top. */
function HalfPitch({ children, label }: { children: React.ReactNode; label: string }) {
  return <svg viewBox="-2 -4 72 58" className="mc-svg mc-pitch" role="group" aria-label={label}>
    <rect x={0} y={0} width={68} height={52.5} className="mc-turf" />
    <g className="mc-lines">
      <rect x={0} y={0} width={68} height={52.5} /><rect x={13.84} y={0} width={40.32} height={16.5} /><rect x={24.84} y={0} width={18.32} height={5.5} />
      <path d="M26.7,16.5 A9.15,9.15 0 0 0 41.3,16.5" /><path d="M24.85,52.5 A9.15,9.15 0 0 1 43.15,52.5" /><circle cx={34} cy={11} r={0.35} className="mc-spot" />
      <rect x={30.34} y={-1.6} width={7.32} height={1.6} />
    </g>
    {children}
  </svg>;
}
/** Vertical full pitch, attacking upwards. */
function FullPitch({ children, label }: { children: React.ReactNode; label: string }) {
  return <svg viewBox="-2 -2 72 109" className="mc-svg mc-pitch" role="group" aria-label={label}>
    <rect x={0} y={0} width={68} height={105} className="mc-turf" />
    <g className="mc-lines">
      <rect x={0} y={0} width={68} height={105} /><line x1={0} x2={68} y1={52.5} y2={52.5} /><circle cx={34} cy={52.5} r={9.15} />
      <rect x={13.84} y={0} width={40.32} height={16.5} /><rect x={13.84} y={88.5} width={40.32} height={16.5} />
      <rect x={24.84} y={0} width={18.32} height={5.5} /><rect x={24.84} y={99.5} width={18.32} height={5.5} />
    </g>
    {children}
  </svg>;
}

// ------------------------------------------------------------------ shot map
export function ShotMap({ shots, side, team, linked }: { shots: MatchShot[]; side: Side; team: TeamStyle; linked: Linked }) {
  const reduce = useReducedMotion();
  const [focus, setFocus] = useState<MatchShot | null>(null);
  const own = shots.filter(s => s.side === side && s.x !== null && s.y !== null);
  const missing = shots.filter(s => s.side === side).length - own.length;
  const xg = own.reduce((t, s) => t + (s.xg ?? 0), 0), goals = shots.filter(s => s.side === side && (s.outcome === 'goal' || s.outcome === 'own-goal')).length;
  const detail = focus ?? own.find(s => s.playerId === linked.hovered) ?? null;
  return <figure className="mc-figure mc-shotmap">
    <figcaption className="mc-figure-head"><span><i style={{ background: team.color }} />{team.name}</span><span className="mc-muted">{own.length} shots · {fmt(xg)} xG · {goals} goal{goals === 1 ? '' : 's'}</span></figcaption>
    <HalfPitch label={`${team.name} shot map`}>
      {[...own].sort((a, b) => (b.xg ?? 0) - (a.xg ?? 0)).map((s, i) => {
        const cx = 68 - s.y!, cy = Math.min(52, 105 - s.x!), r = 0.9 + Math.sqrt(s.xg ?? 0.02) * 4.2;
        const goal = s.outcome === 'goal' || s.outcome === 'own-goal', dim = linked.hovered !== null && linked.hovered !== s.playerId;
        return <motion.circle key={s.id} cx={cx} cy={cy} r={r} initial={reduce ? false : { r: 0 }} animate={{ r }} transition={{ delay: reduce ? 0 : i * 0.02, type: 'spring', stiffness: 200, damping: 18 }}
          className={`mc-shot is-${s.outcome}`} fill={team.color} fillOpacity={goal ? 1 : s.outcome === 'saved' ? 0.4 : 0} stroke={goal ? '#fff' : team.color}
          opacity={dim ? 0.18 : 1} strokeWidth={linked.hovered === s.playerId ? 0.8 : 0.45} strokeDasharray={s.outcome === 'blocked' ? '0.8 0.6' : undefined}
          {...interactive(s.playerId, s.playerName, linked, `${s.playerName}, ${Math.round(s.minute)}′, ${OUTCOME_LABEL[s.outcome]}, xG ${fmt(s.xg)}, xGOT ${fmt(s.xgot)}`)}
          onMouseEnter={() => { setFocus(s); linked.onHover(s.playerId); }} onMouseLeave={() => { setFocus(null); linked.onHover(null); }}
          onFocus={() => { setFocus(s); linked.onHover(s.playerId); }} onBlur={() => { setFocus(null); linked.onHover(null); }} />;
      })}
    </HalfPitch>
    <div className="mc-shot-detail" aria-live="polite">{detail ? <><strong>{detail.playerName}</strong><span>{Math.round(detail.minute)}′ · {OUTCOME_LABEL[detail.outcome]}{detail.penalty ? ' · penalty' : ''}</span><span>xG <b>{fmt(detail.xg)}</b> · xGOT <b>{fmt(detail.xgot)}</b></span></> : <span className="mc-muted">{own.length ? 'Hover, focus or tap a shot. Size = xG.' : 'No shot locations for this team.'}{missing > 0 ? ` ${missing} without coordinates.` : ''}</span>}</div>
  </figure>;
}
export function ShotLegend() {
  return <div className="mc-legend mc-shot-legend"><span><i className="mc-key is-goal" />Goal</span><span><i className="mc-key is-saved" />Saved</span><span><i className="mc-key is-off" />Off target / post</span><span><i className="mc-key is-blocked" />Blocked</span><span className="mc-muted">Bigger = higher xG</span></div>;
}

// ------------------------------------------------------------------ momentum
export function MomentumWave({ points, teams, shots }: { points: MomentumPoint[]; teams: Record<Side, TeamStyle>; shots: MatchShot[] }) {
  const reduce = useReducedMotion(), uid = useId().replace(/:/g, '');
  const { ref, size } = useElementSize<HTMLElement>();
  if (!points.length) return <p className="mc-empty">Momentum isn’t available for this match yet. PitchAPI usually adds it within a day of full time.</p>;
  const W = Math.max(280, Math.round(size.width || 640)), H = W < 500 ? 170 : 200, L = 10, R = 10, mid = H / 2 - 6, amp = mid - 14;
  const end = Math.max(90, points.at(-1)!.minute);
  const x = (m: number) => L + (m / end) * (W - L - R), y = (v: number) => mid - (v / 100) * amp;
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.minute).toFixed(1)},${y(p.value).toFixed(1)}`).join('');
  const area = `${line}L${x(points.at(-1)!.minute)},${mid}L${x(points[0].minute)},${mid}Z`;
  const goals = goalsFrom(shots);
  return <figure className="mc-figure" ref={ref}>
    <svg viewBox={`0 0 ${W} ${H}`} className="mc-svg" role="img" aria-label={`Momentum by minute. Above the line favours ${teams.home.name}, below favours ${teams.away.name}.`}>
      <defs>
        <clipPath id={`${uid}-top`}><rect x={0} y={0} width={W} height={mid} /></clipPath>
        <clipPath id={`${uid}-bottom`}><rect x={0} y={mid} width={W} height={H} /></clipPath>
        <clipPath id={`${uid}-reveal`}><motion.rect x={0} y={0} height={H} initial={reduce ? false : { width: 0 }} animate={{ width: W }} transition={{ duration: 1.6, ease: 'easeOut' }} width={W} /></clipPath>
      </defs>
      <g clipPath={`url(#${uid}-reveal)`}>
        <path d={area} fill={teams.home.color} opacity={0.85} clipPath={`url(#${uid}-top)`} />
        <path d={area} fill={teams.away.color} opacity={0.85} clipPath={`url(#${uid}-bottom)`} />
      </g>
      <line x1={L} x2={W - R} y1={mid} y2={mid} className="mc-zero" />
      {end > 45 && <line x1={x(45)} x2={x(45)} y1={8} y2={H - 26} className="mc-half" />}
      {goals.map(g => <text key={g.id} x={x(g.minute)} y={g.side === 'home' ? 12 : H - 30} textAnchor="middle" className="mc-ball" aria-hidden="true">⚽</text>)}
      {[0, 15, 30, 45, 60, 75, 90].map(t => <text key={t} x={x(t)} y={H - 8} textAnchor="middle" className="mc-axis">{t}′</text>)}
    </svg>
    <figcaption className="mc-legend"><span><i style={{ background: teams.home.color }} />{teams.home.name} on top</span><span><i style={{ background: teams.away.color }} />{teams.away.name} on top</span></figcaption>
  </figure>;
}

// ------------------------------------------------------------------ pass network
export function PassNetwork({ network, team, linked, minPasses }: { network: TeamNetwork; team: TeamStyle; linked: Linked; minPasses: number }) {
  const reduce = useReducedMotion();
  const pos = useMemo(() => new Map(network.nodes.map(n => [n.playerId, { cx: (1 - n.y) * 68, cy: (1 - n.x) * 105 }])), [network]);
  // Show both directions as one undirected link so the picture stays readable.
  const links = useMemo(() => {
    const m = new Map<string, { a: string; b: string; count: number }>();
    for (const e of network.edges) { const [a, b] = [e.from, e.to].sort(); const k = `${a}|${b}`; m.set(k, { a, b, count: (m.get(k)?.count ?? 0) + e.count }); }
    return [...m.values()].filter(l => l.count >= minPasses).sort((x, y) => x.count - y.count);
  }, [network, minPasses]);
  const maxLink = Math.max(1, ...links.map(l => l.count)), maxNode = Math.max(1, ...network.nodes.map(n => n.count));
  const h = linked.hovered;
  return <FullPitch label={`${team.name} pass network`}>
    {links.map((l, i) => {
      const a = pos.get(l.a)!, b = pos.get(l.b)!, on = h !== null && (l.a === h || l.b === h);
      return <motion.line key={`${l.a}${l.b}`} x1={a.cx} y1={a.cy} x2={b.cx} y2={b.cy} stroke={on ? '#facc15' : '#e8eef5'} strokeLinecap="round"
        strokeWidth={0.3 + 2.4 * (l.count / maxLink)} opacity={h === null ? 0.2 + 0.6 * (l.count / maxLink) : on ? 0.95 : 0.06}
        initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.8, delay: reduce ? 0 : i * 0.01 }}><title>{`${l.count} passes`}</title></motion.line>;
    })}
    {network.nodes.map((n, i) => {
      const p = pos.get(n.playerId)!, r = 1.8 + 2.6 * Math.sqrt(n.count / maxNode), on = h === n.playerId, dim = h !== null && !on && !links.some(l => (l.a === h && l.b === n.playerId) || (l.b === h && l.a === n.playerId));
      return <motion.g key={n.playerId} initial={reduce ? false : { opacity: 0, y: 4 }} animate={{ opacity: dim ? 0.3 : 1, y: 0 }} transition={{ delay: reduce ? 0 : 0.3 + i * 0.03 }}
        {...interactive(n.playerId, n.name, linked, `${n.name}${n.number ? `, number ${n.number}` : ''}: involved in ${n.count} passes`)}>
        <circle cx={p.cx} cy={p.cy} r={r} fill={team.color} stroke={on ? '#facc15' : team.ink} strokeWidth={on ? 0.8 : 0.45} />
        {n.number !== null && <text x={p.cx} y={p.cy} textAnchor="middle" dominantBaseline="central" className="mc-node-number" fill={team.ink} fontSize={Math.max(1.8, r * 0.95)}>{n.number}</text>}
        <text x={p.cx} y={p.cy + r + 2.6} textAnchor="middle" className="mc-node-name">{n.name.split(' ').at(-1)}</text>
      </motion.g>;
    })}
  </FullPitch>;
}

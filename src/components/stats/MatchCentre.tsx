import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, CalendarDays, ClipboardList, LoaderCircle, Shield } from 'lucide-react';
import type { StatsDataset } from '../../types/stats';
import type { PitchApiClient } from '../../utils/pitchApi';
import { assignGameweeks, parseMatchBundle, scoreline, xgRace, type MatchBundle, type MatchSummary, type Side } from '../../utils/matchCentre';
import { clubColors } from '../../utils/clubColors';
import { networkToBoard } from '../../utils/networkToBoard';
import { useTacticsStore } from '../../store/tacticsStore';
import { MomentumWave, PassNetwork, ShotLegend, ShotMap, XgRace, type Linked, type TeamStyle } from './MatchCharts';

export const seasonSlug = (season: string) => season.replace('/', '-');

/** Loads one match bundle from the static snapshot, or through the visitor's own key. */
async function loadBundle(match: MatchSummary, dataset: StatsDataset, client: PitchApiClient | null, signal: AbortSignal): Promise<MatchBundle | null> {
  if (dataset.snapshot) {
    const res = await fetch(`data/pl/${seasonSlug(dataset.season)}/matches/${match.id}.json`, { signal, credentials: 'omit' });
    if (!res.ok || !res.headers.get('content-type')?.includes('json')) return null;
    return parseMatchBundle(await res.json());
  }
  if (client && dataset.matchList) {
    const fixture = dataset.matchList.find(m => m.id === match.id);
    if (!fixture) return null;
    return parseMatchBundle(await client.matchBundle(fixture, signal));
  }
  return null;
}

/** Hex colour distance, so two red kits don't end up indistinguishable on one chart. */
function similar(a: string, b: string) {
  const rgb = (h: string) => /^#[0-9a-f]{6}$/i.test(h) ? [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)) : null;
  const x = rgb(a), y = rgb(b);
  return !!x && !!y && Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) < 110;
}
const inkFor = (hex: string) => { const m = /^#([0-9a-f]{6})$/i.exec(hex); if (!m) return '#ffffff'; const n = parseInt(m[1], 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 150 ? '#0b1117' : '#ffffff'; };
/** Dark backgrounds need visible fills: near-black kits use their secondary colour. */
const visible = (hex: string, fallback: string) => { const m = /^#([0-9a-f]{6})$/i.exec(hex); if (!m) return hex; const n = parseInt(m[1], 16); return ((n >> 16) + ((n >> 8) & 255) + (n & 255)) < 120 ? fallback : hex; };
export function teamStyles(match: MatchSummary): Record<Side, TeamStyle> {
  const h = clubColors(match.home_team.name), a = clubColors(match.away_team.name);
  const home = visible(h.primary, h.secondary);
  let away = visible(a.primary, a.secondary);
  if (similar(home, away)) away = similar(home, a.secondary) || a.secondary.toLowerCase() === '#ffffff' ? '#e8eef5' : a.secondary;
  return { home: { name: match.home_team.name, color: home, ink: inkFor(home) }, away: { name: match.away_team.name, color: away, ink: inkFor(away) } };
}
const dateLabel = (m: MatchSummary) => new Date(m.time_utc ?? m.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

export function MatchList({ matches, loading, onOpen, club, setClub }: { matches: MatchSummary[]; loading: boolean; onOpen: (id: string) => void; club: string; setClub: (c: string) => void }) {
  const withWeeks = useMemo(() => assignGameweeks(matches), [matches]);
  const clubs = useMemo(() => [...new Set(matches.flatMap(m => [m.home_team.name, m.away_team.name]))].sort(), [matches]);
  const weeks = useMemo(() => [...new Set(withWeeks.map(m => m.gameweek))].sort((a, b) => b - a), [withWeeks]);
  const [week, setWeek] = useState<number | 'all'>('all');
  useEffect(() => { if (week !== 'all' && !weeks.includes(week)) setWeek('all'); }, [weeks, week]);
  const shown = withWeeks.filter(m => (week === 'all' || m.gameweek === week) && (club === 'all' || m.home_team.name === club || m.away_team.name === club));
  const groups = [...new Set(shown.map(m => m.gameweek))].sort((a, b) => b - a).map(gw => ({ gw, list: shown.filter(m => m.gameweek === gw).sort((a, b) => (b.time_utc ?? b.date).localeCompare(a.time_utc ?? a.date)) }));
  if (loading) return <div className="mc-loading" role="status"><LoaderCircle className="stats-spin" size={18} /> Loading fixtures…</div>;
  if (!matches.length) return <div className="mc-empty-state"><ClipboardList size={22} /><h3>No matches yet</h3><p>The Match Centre needs the live Premier League snapshot, or a season imported with your own key.</p></div>;
  return <>
    <div className="mc-filters">
      <label className="stats-inline-field"><span>Gameweek</span><select aria-label="Gameweek" value={week} onChange={e => setWeek(e.target.value === 'all' ? 'all' : Number(e.target.value))}><option value="all">All gameweeks</option>{weeks.map(w => <option key={w} value={w}>Gameweek {w}</option>)}</select></label>
      <label className="stats-inline-field"><span>Club</span><select aria-label="Club" value={club} onChange={e => setClub(e.target.value)}><option value="all">All clubs</option>{clubs.map(c => <option key={c}>{c}</option>)}</select></label>
      <span className="mc-muted">{shown.length} match{shown.length === 1 ? '' : 'es'}</span>
    </div>
    {groups.map(({ gw, list }) => <section key={gw} className="mc-week" aria-labelledby={`gw-${gw}`}>
      <h3 id={`gw-${gw}`}>Gameweek {gw}</h3>
      <ul className="mc-match-grid">{list.map(m => { const t = teamStyles(m); return <li key={m.id}><button className="mc-match-card" onClick={() => onOpen(m.id)} aria-label={`${m.home_team.name} ${scoreline(m)} ${m.away_team.name}, ${dateLabel(m)}. Open match centre`}>
        <span className="mc-card-date"><CalendarDays size={11} /> {dateLabel(m)}</span>
        <span className="mc-card-row"><i style={{ background: t.home.color }} /><span>{m.home_team.name}</span><b>{m.score_home ?? ''}</b></span>
        <span className="mc-card-row"><i style={{ background: t.away.color }} /><span>{m.away_team.name}</span><b>{m.score_away ?? ''}</b></span>
      </button></li>; })}</ul>
    </section>)}
  </>;
}

type DetailProps = { match: MatchSummary; dataset: StatsDataset; client: PitchApiClient | null; onBack: () => void; onPlayer: (playerId: string, name: string) => void; onOpenBoard: () => void; onToast: (m: string) => void };
export function MatchDetail({ match, dataset, client, onBack, onPlayer, onOpenBoard, onToast }: DetailProps) {
  const [bundle, setBundle] = useState<MatchBundle | null>(null), [state, setState] = useState<'loading' | 'ready' | 'error'>('loading'), [error, setError] = useState('');
  const [hovered, setHovered] = useState<string | null>(null), [netSide, setNetSide] = useState<Side>('home'), [minPasses, setMinPasses] = useState(4), [withArrows, setWithArrows] = useState(true);
  const loadMatchTeam = useTacticsStore(s => s.loadMatchTeam), format = useTacticsStore(s => s.project.settings.format);
  useEffect(() => {
    const controller = new AbortController(); setState('loading'); setBundle(null); setHovered(null);
    loadBundle(match, dataset, client, controller.signal)
      .then(b => { if (controller.signal.aborted) return; setBundle(b); setState(b ? 'ready' : 'error'); if (!b) setError('Match details aren’t available for this game yet.'); })
      .catch(e => { if (!controller.signal.aborted) { setState('error'); setError((e as Error).message); } });
    return () => controller.abort();
  }, [match, dataset, client]);
  const teams = useMemo(() => teamStyles(match), [match]);
  const linked: Linked = { hovered, onHover: setHovered, onPlayer };
  const steps = useMemo(() => bundle ? xgRace(bundle.shots, Math.max(90, ...bundle.momentum.map(p => p.minute), ...bundle.shots.map(s => Math.ceil(s.minute)))) : [], [bundle]);
  const goalCount = (side: Side) => bundle?.shots.filter(s => s.side === side && (s.outcome === 'goal' || s.outcome === 'own-goal')).length ?? 0;
  const score = (side: Side) => (side === 'home' ? match.score_home : match.score_away) ?? (bundle?.shots.length ? goalCount(side) : null);
  const network = bundle?.networks.find(n => n.side === netSide);
  const openOnBoard = () => {
    if (!bundle || !network) return;
    const lineup = bundle.lineups.find(l => l.side === netSide);
    const name = netSide === 'home' ? match.home_team.name : match.away_team.name;
    const kit = clubColors(name);
    const teamId = netSide === 'home' ? match.home_team.id : match.away_team.id;
    const source = dataset.snapshot && !dataset.snapshot.fixture ? { provider: 'pl-snapshot' as const, teamId, teamName: name, season: dataset.season, matchId: match.id, matchLabel: `${match.home_team.name} ${match.score_home ?? ''}–${match.score_away ?? ''} ${match.away_team.name}`, mode: 'average' as const } : undefined;
    loadMatchTeam(networkToBoard(network, lineup, format, { teamName: name, minLinkPasses: minPasses, topLinks: 10 }), { primaryColor: kit.primary.startsWith('#') ? kit.primary : teams[netSide].color, secondaryColor: kit.secondary }, withArrows, source);
    onToast(`${name}’s XI is on the board at their average positions. Undo restores your previous board.`);
    onOpenBoard();
  };
  const hoveredName = hovered && (bundle?.shots.find(s => s.playerId === hovered)?.playerName ?? bundle?.networks.flatMap(n => n.nodes).find(n => n.playerId === hovered)?.name);
  return <div className="mc-detail">
    <button className="stats-text-button mc-back" onClick={onBack}><ArrowLeft size={14} /> All matches</button>
    <header className="mc-scoreboard" aria-label="Score">
      <div className="mc-team is-home"><i style={{ background: teams.home.color }} /><span>{match.home_team.name}</span></div>
      <div className="mc-score"><b>{score('home') ?? '–'}</b><span>FT</span><b>{score('away') ?? '–'}</b></div>
      <div className="mc-team is-away"><span>{match.away_team.name}</span><i style={{ background: teams.away.color }} /></div>
      <p className="mc-score-meta">{dateLabel(match)} · {dataset.snapshot ? `${dataset.snapshot.competition} ${dataset.snapshot.seasonLabel}` : dataset.label ?? dataset.season}{dataset.snapshot?.fixture ? ' · FIXTURE (not real data)' : ''}</p>
    </header>
    {state === 'loading' && <div className="mc-loading" role="status"><LoaderCircle className="stats-spin" size={18} /> Loading match data…</div>}
    {state === 'error' && <p className="stats-error" role="alert">{error}</p>}
    {bundle && <>
      {bundle.warnings.length > 0 && <p className="stats-error" role="status">{bundle.warnings.join(' · ')} The rest of the match is shown.</p>}
      <p className="mc-linked" aria-live="polite">{hoveredName ? <>Highlighting <b>{hoveredName}</b> across every chart. Click to open their radar.</> : (typeof window!=='undefined'&&window.matchMedia?.('(hover: none)').matches?'Tap a player to open their radar.':'Hover or focus a player to highlight them across charts. Click to open their radar.')}</p>
      <div className="mc-grid">
        <section className="mc-panel mc-span-2" aria-labelledby="mc-xg"><h2 id="mc-xg">xG race</h2><p className="mc-sub">Cumulative expected goals by minute</p>{bundle.shots.length ? <XgRace steps={steps} shots={bundle.shots} teams={teams} linked={linked} /> : <p className="mc-empty">No shot data for this match.</p>}</section>
        <section className="mc-panel mc-span-2" aria-labelledby="mc-shots"><h2 id="mc-shots">Shot maps</h2><p className="mc-sub">Each team attacking upwards</p>
          <div className="mc-shot-pair"><ShotMap shots={bundle.shots} side="home" team={teams.home} linked={linked} /><ShotMap shots={bundle.shots} side="away" team={teams.away} linked={linked} /></div><ShotLegend /></section>
        <section className="mc-panel mc-span-2" aria-labelledby="mc-mom"><h2 id="mc-mom">Momentum</h2><p className="mc-sub">Who was on top, minute by minute (−100 to 100)</p><MomentumWave points={bundle.momentum} teams={teams} shots={bundle.shots} /></section>
        <section className="mc-panel mc-span-2" aria-labelledby="mc-net"><div className="mc-net-head"><div><h2 id="mc-net">Pass network</h2><p className="mc-sub">Average positions · node size = involvement · line = passes between pair</p></div>
          <div className="stats-units" role="group" aria-label="Team">{(['home', 'away'] as Side[]).map(s => <button key={s} aria-pressed={netSide === s} className={netSide === s ? 'active' : ''} onClick={() => setNetSide(s)}>{teams[s].name}</button>)}</div></div>
          {network ? <div className="mc-net-body">
            <div className="mc-net-pitch"><PassNetwork network={network} team={teams[netSide]} linked={linked} minPasses={minPasses} /></div>
            <div className="mc-net-side">
              <label className="stats-field"><span>Hide links under {minPasses} passes</span><input type="range" min={1} max={12} value={minPasses} onChange={e => setMinPasses(Number(e.target.value))} aria-label="Minimum passes per link" /></label>
              <ol className="mc-top-links" aria-label="Most frequent passing pairs">{network.edges.slice(0, 5).map(e => { const n = (id: string) => network.nodes.find(x => x.playerId === id)?.name.split(' ').at(-1); return <li key={`${e.from}${e.to}`} onMouseEnter={() => setHovered(e.from)} onMouseLeave={() => setHovered(null)}><span>{n(e.from)} → {n(e.to)}</span><b>{e.count}</b></li>; })}</ol>
              <label className="mc-check"><input type="checkbox" checked={withArrows} onChange={e => setWithArrows(e.target.checked)} /> Show passing links on the board</label>
              <button className="stats-button stats-button-primary" onClick={openOnBoard}><Shield size={15} /> Open on board</button>
              <p className="stats-helper">Loads {teams[netSide].name}’s XI with names and shirt numbers at their average positions. Your current board can be restored with Undo.</p>
            </div>
          </div> : <p className="mc-empty">No pass network for this team yet. PitchAPI adds advanced analytics within a day or two of full time.</p>}
        </section>
      </div>
    </>}
    <p className="mc-attribution">Data: <a href="https://pitchapi.dev" target="_blank" rel="noreferrer">PitchAPI</a></p>
  </div>;
}

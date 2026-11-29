import { useEffect, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { ArrowUpRight, Check, KeyRound, LoaderCircle, RefreshCw, Unplug, X } from 'lucide-react';
import { teamPresetById } from '../data/teamPresets';
import { useTacticsStore } from '../store/tacticsStore';
import { playerStatsFor, statsSourceFor, teamStatsState, useBoardStats } from '../store/boardStats';
import { usePitchSession } from '../store/pitchSession';
import type { Team } from '../types/domain';
import type { MatchSummary } from '../utils/matchCentre';
import { clubColors } from '../utils/clubColors';
import { clubMatches, clubsInMatches, matchDate, matchLabel, matchToBoard, mirrorLoad, sideFor, type LineupMode } from '../utils/matchLineups';
import { keySeasons, matchBundle, seasonMatches, snapshotSeasons, type SeasonChoice } from '../utils/matchSources';
import { PitchApiClient } from '../utils/pitchApi';

const KEY_PATTERN = /^pk_(test|live)_[A-Za-z0-9_-]{16,200}$/;

/** Paste-a-key form shared by the stats card and the match picker. The key stays in this tab's memory. */
export function PitchKeyConnect({ compact = false }: { compact?: boolean }) {
  const client = usePitchSession(s => s.client);
  const leagues = usePitchSession(s => s.leagues);
  const [key, setKey] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  if (client) return <div className="ztb-key-row is-connected">
    <span><Check size={13} /> PitchAPI key connected{leagues.length ? ` · ${leagues.length} league${leagues.length === 1 ? '' : 's'}` : ''}</span>
    <button type="button" className="ztb-link-button" onClick={() => usePitchSession.getState().disconnect()}><Unplug size={12} /> Disconnect</button>
  </div>;
  const connect = async () => {
    const trimmed = key.trim();
    if (!KEY_PATTERN.test(trimmed)) { setError('That doesn’t look like a PitchAPI key. It starts with pk_live_ or pk_test_.'); return; }
    setBusy(true); setError('');
    const next = new PitchApiClient(trimmed);
    try {
      const available = await next.leagues();
      if (!available.length) throw new Error('This key has no league coverage yet.');
      usePitchSession.getState().connect(next, available);
      setKey('');
    } catch (e) {
      next.disconnect();
      setError((e as Error).message);
    } finally { setBusy(false); }
  };
  return <form className={`ztb-key-form ${compact ? 'is-compact' : ''}`} onSubmit={event => { event.preventDefault(); void connect(); }}>
    <label className="ztb-key-input"><KeyRound size={14} /><input type="password" value={key} onChange={event => setKey(event.target.value)} placeholder="pk_live_…" autoComplete="off" spellCheck={false} aria-label="PitchAPI key" disabled={busy} /></label>
    <button type="submit" className="ztb-button is-primary" disabled={busy || !key.trim()}>{busy ? <LoaderCircle className="ztb-spin" size={14} /> : null}{busy ? 'Checking…' : 'Connect'}</button>
    <p className="ztb-help">Free key from <a href="https://pitchapi.dev/get-api-key" target="_blank" rel="noreferrer">pitchapi.dev</a>. It stays in this tab only and is never saved. Stats Analysis uses the same connection.</p>
    {error && <p className="ztb-error" role="alert">{error}</p>}
  </form>;
}

const fmt = (value: number | null | undefined, digits = 0) => value === null || value === undefined ? '–' : digits ? value.toFixed(digits) : Math.round(value).toLocaleString();

/** "Load stats" card: shows where a team's stats come from, loads them, and lists the squad's numbers. */
export function TeamStatsCard({ team, onPaste }: { team: Team; onPaste: () => void }) {
  const keyConnected = usePitchSession(s => Boolean(s.client));
  const imported = usePitchSession(s => s.imported);
  const byTeam = useBoardStats(s => s.byTeam);
  const { select, selectedId, hoverCards, updateSettings } = useTacticsStore(useShallow(s => ({ select: s.select, selectedId: s.selectedId, hoverCards: s.project.settings.hoverCards !== false, updateSettings: s.updateSettings })));
  const [keyOpen, setKeyOpen] = useState(false);
  const source = statsSourceFor(team, keyConnected, imported);
  const state = teamStatsState(team, byTeam, keyConnected, imported);
  const rows = useMemo(() => {
    if (state?.status !== 'ready') return [];
    return team.squad
      .filter(player => player.fullName.trim() || player.displayName.trim())
      .map(player => ({ player, stats: playerStatsFor(state.dataset, player, team) }))
      .sort((a, b) => Number(b.player.starter && !b.player.hidden) - Number(a.player.starter && !a.player.hidden) || (b.stats?.minutes ?? -1) - (a.stats?.minutes ?? -1));
  }, [state, team]);
  const matched = rows.filter(row => row.stats).length;
  const sourceTag = !source ? 'No source' : source.kind === 'snapshot' ? 'Free · daily' : source.kind === 'key-club' ? 'Your key' : 'From Stats Analysis';
  const load = () => void useBoardStats.getState().load(team);

  return <section className="ztb-card" aria-labelledby={`stats-${team.id}`}>
    <header className="ztb-card-head">
      <div><p className="ztb-eyebrow">Player stats</p><h3 id={`stats-${team.id}`}>{source ? source.label : 'Not available yet'}</h3></div>
      <span className={`ztb-tag ${source?.free ? 'is-free' : ''}`}>{sourceTag}</span>
    </header>
    {!source && <>
      <p className="ztb-help">Premier League teams and match lineups load free. For other leagues, connect a PitchAPI key and load a match lineup, or paste your own numbers.</p>
      <div className="ztb-row">
        <button type="button" className="ztb-button" onClick={() => setKeyOpen(open => !open)} aria-expanded={keyOpen}><KeyRound size={14} /> {keyConnected ? 'Key connected' : 'Add PitchAPI key'}</button>
        <button type="button" className="ztb-button" onClick={onPaste}>Paste stats</button>
      </div>
      {keyOpen && <PitchKeyConnect compact />}
    </>}
    {source && state?.status !== 'ready' && <>
      {source.kind === 'key-club' && <p className="ztb-help">Fetches {team.matchSource?.teamName ?? team.name}’s finished matches this season with your key (about 4 requests per match).</p>}
      {state?.status === 'error' && <p className="ztb-error" role="alert">{state.message}</p>}
      <div className="ztb-row">
        <button type="button" className="ztb-button is-primary is-wide" onClick={load} disabled={state?.status === 'loading'}>
          {state?.status === 'loading' ? <LoaderCircle className="ztb-spin" size={15} /> : <RefreshCw size={15} />}
          {state?.status === 'loading' ? state.progress?.total ? `Loading ${state.progress.done}/${state.progress.total} matches…` : 'Loading stats…' : state?.status === 'error' ? 'Try again' : 'Load stats'}
        </button>
        {state?.status === 'loading' && source.kind === 'key-club' && <button type="button" className="ztb-icon-button" aria-label="Cancel loading stats" onClick={() => useBoardStats.getState().cancel(team.id)}><X size={14} /></button>}
      </div>
    </>}
    {state?.status === 'ready' && <>
      <p className="ztb-help"><b>{matched}</b> of {rows.length} players matched. Hover a player on the pitch for their card.</p>
      <div className="ztb-stats-table" role="table" aria-label={`${team.name} stats`}>
        <div className="ztb-stats-row is-head" role="row"><span role="columnheader">Player</span><span role="columnheader" title="Minutes (appearances)">Mins</span><span role="columnheader">G</span><span role="columnheader">A</span><span role="columnheader">xG</span></div>
        {rows.map(({ player, stats }) => <button type="button" role="row" key={player.id} onClick={() => select(player.id)} className={`ztb-stats-row ${selectedId === player.id ? 'is-selected' : ''} ${stats ? '' : 'is-missing'}`}>
          <span role="cell" className="ztb-stats-name"><i style={{ background: player.color, borderColor: player.secondaryColor }}>{player.number}</i><b>{player.displayName || player.fullName}</b>{!player.starter || player.hidden ? <em>SUB</em> : null}</span>
          <span role="cell" title={stats ? `${stats.appearances} appearances` : undefined}>{fmt(stats?.minutes)}</span><span role="cell">{fmt(stats?.metrics.goals)}</span><span role="cell">{fmt(stats?.metrics.assists)}</span><span role="cell">{fmt(stats?.metrics.xg, 1)}</span>
        </button>)}
      </div>
      <div className="ztb-row is-between">
        <label className="ztb-switch"><input type="checkbox" checked={hoverCards} onChange={event => updateSettings({ hoverCards: event.target.checked })} /> Stats card on hover</label>
        {state.dataset?.snapshot && <button type="button" className="ztb-link-button" onClick={() => { window.location.hash = 'stats'; }}>Open Stats Analysis <ArrowUpRight size={12} /></button>}
      </div>
    </>}
  </section>;
}


const MODE_LABELS: Record<LineupMode, string> = { starting: 'Starting XI', average: 'Average positions' };

/** Pick a club, one of its matches, then load that game's lineup onto a team. */
export function MatchLineupPicker({ team, teamIndex }: { team: Team; teamIndex: number }) {
  const client = usePitchSession(s => s.client);
  const leagues = usePitchSession(s => s.leagues);
  const { format, playing, loadMatchLineup } = useTacticsStore(useShallow(s => ({ format: s.project.settings.format, playing: s.playing, loadMatchLineup: s.loadMatchLineup })));
  const [freeSeasons, setFreeSeasons] = useState<SeasonChoice[] | null>(null);
  const seasons = useMemo(() => [...(freeSeasons ?? []), ...(client ? keySeasons(leagues) : [])], [client, freeSeasons, leagues]);
  const [seasonKey, setSeasonKey] = useState('');
  const season = seasons.find(s => s.key === seasonKey) ?? seasons[0];
  const [matches, setMatches] = useState<MatchSummary[] | null>(null);
  const [clubId, setClubId] = useState('');
  const [matchId, setMatchId] = useState('');
  const [mode, setMode] = useState<LineupMode>('starting');
  const [passLinks, setPassLinks] = useState(true);
  const [status, setStatus] = useState<{ tone: 'busy' | 'ok' | 'error'; text: string } | null>(null);
  const [keyOpen, setKeyOpen] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void snapshotSeasons(controller.signal).then(list => { if (!controller.signal.aborted) setFreeSeasons(list); }).catch(() => setFreeSeasons([]));
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!season) return;
    const controller = new AbortController();
    setMatches(null); setMatchId('');
    seasonMatches(season, client, controller.signal)
      .then(list => { if (!controller.signal.aborted) setMatches(list); })
      .catch(e => { if (!controller.signal.aborted) { setMatches([]); setStatus({ tone: 'error', text: (e as Error).message }); } });
    return () => controller.abort();
  }, [season, client]);

  const clubs = useMemo(() => clubsInMatches(matches ?? []), [matches]);
  // Default to the club already on this side of the board when it plays in this season.
  useEffect(() => {
    if (!clubs.length || clubs.some(c => c.id === clubId)) return;
    const wanted = team.matchSource?.teamId;
    const presetName = team.preset ? teamPresetById[team.preset]?.name : team.name;
    const byPreset = clubs.find(c => c.id === wanted) ?? clubs.find(c => clubColors(c.name).presetId && clubColors(c.name).presetId === team.preset) ?? clubs.find(c => presetName && c.name.toLowerCase() === presetName.toLowerCase());
    setClubId(byPreset?.id ?? clubs[0].id);
  }, [clubs, clubId, team.matchSource?.teamId, team.name, team.preset]);
  const list = useMemo(() => clubId && matches ? clubMatches(matches, clubId) : [], [clubId, matches]);
  const club = clubs.find(c => c.id === clubId);
  const chosen = list.find(m => m.id === matchId) ?? list[0];

  const load = async () => {
    if (!season || !chosen || !club) return;
    setStatus({ tone: 'busy', text: 'Loading lineup…' });
    try {
      const bundle = await matchBundle(season, chosen, client);
      const side = sideFor(chosen, club.id);
      const result = matchToBoard(bundle, side, mode, format, { teamName: club.name });
      if (!result) throw new Error('This match has no lineup data yet. Pick another game.');
      const load = teamIndex === 1 ? mirrorLoad(result.load) : result.load;
      const colours = clubColors(club.name);
      const preset = colours.presetId ? teamPresetById[colours.presetId] : undefined;
      const kit = preset
        ? { primaryColor: preset.primaryColor, secondaryColor: preset.secondaryColor }
        : { primaryColor: colours.primary.startsWith('#') ? colours.primary : '#2563eb', secondaryColor: colours.secondary };
      loadMatchLineup(team.id, load, {
        kit, presetId: preset?.id, passLinks,
        source: {
          provider: season.kind === 'pl-snapshot' ? 'pl-snapshot' : 'pitchapi', teamId: club.id, teamName: club.name, season: season.season,
          leagueId: season.kind === 'pitchapi' ? season.league.id : undefined, leagueName: season.kind === 'pitchapi' ? season.league.name : 'Premier League',
          matchId: chosen.id, matchLabel: `${matchLabel(chosen, club.id)} · ${matchDate(chosen)}`, mode: result.mode,
        },
      });
      const placed = useTacticsStore.getState().project.teams.find(t => t.id === team.id);
      if (placed && season.kind === 'pl-snapshot') void useBoardStats.getState().load(placed);
      setStatus({ tone: 'ok', text: result.note ?? `${club.name} loaded: ${MODE_LABELS[result.mode].toLowerCase()} ${matchLabel(chosen, club.id)}. Undo restores the previous team.` });
    } catch (e) {
      setStatus({ tone: 'error', text: (e as Error).message });
    }
  };

  if (freeSeasons === null) return <p className="ztb-help"><LoaderCircle className="ztb-spin" size={13} /> Loading seasons…</p>;
  if (!seasons.length) return <div className="space-y-2">
    <p className="ztb-help">Match data isn’t available right now. Connect a PitchAPI key to use any league.</p>
    <PitchKeyConnect compact />
  </div>;

  return <div className="ztb-picker">
    <div className="ztb-field-grid">
      <label className="ztb-field"><span>Season</span>
        <select value={season?.key ?? ''} onChange={event => { setSeasonKey(event.target.value); setClubId(''); setStatus(null); }}>
          {freeSeasons.length > 0 && <optgroup label="Free · built in">{freeSeasons.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}</optgroup>}
          {client && <optgroup label="Your PitchAPI key">{keySeasons(leagues).map(s => <option key={s.key} value={s.key}>{s.label}</option>)}</optgroup>}
        </select>
      </label>
      <label className="ztb-field"><span>Club</span>
        <select value={clubId} onChange={event => { setClubId(event.target.value); setMatchId(''); setStatus(null); }} disabled={!clubs.length}>
          {clubs.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
    </div>
    {!client && <button type="button" className="ztb-link-button" onClick={() => setKeyOpen(open => !open)} aria-expanded={keyOpen}><KeyRound size={12} /> Other leagues? Add a PitchAPI key</button>}
    {keyOpen && !client && <PitchKeyConnect compact />}
    <div className="ztb-match-list" role="listbox" aria-label="Matches">
      {matches === null && <p className="ztb-help"><LoaderCircle className="ztb-spin" size={13} /> Loading matches…</p>}
      {matches !== null && !list.length && <p className="ztb-help">No finished matches with lineups for this club yet.</p>}
      {list.map(m => {
        const label = matchLabel(m, clubId);
        const result = label.slice(0, 1);
        return <button type="button" role="option" aria-selected={chosen?.id === m.id} key={m.id} onClick={() => setMatchId(m.id)} className={`ztb-match ${chosen?.id === m.id ? 'is-active' : ''}`}>
          <b className={`ztb-result is-${result === 'W' ? 'win' : result === 'L' ? 'loss' : result === 'D' ? 'draw' : 'none'}`}>{['W', 'D', 'L'].includes(result) ? result : '·'}</b>
          <span>{['W', 'D', 'L'].includes(result) ? label.slice(2) : label}</span>
          <small>{matchDate(m)}</small>
        </button>;
      })}
    </div>
    <div className="ztb-segmented" role="radiogroup" aria-label="Positions">
      {(Object.keys(MODE_LABELS) as LineupMode[]).map(id => <button type="button" role="radio" aria-checked={mode === id} key={id} onClick={() => setMode(id)} className={mode === id ? 'is-active' : ''}>{MODE_LABELS[id]}</button>)}
    </div>
    <p className="ztb-help">{mode === 'starting' ? 'The XI in its starting formation, in your half.' : 'Where each starter actually played on average, from the pass network (until the first substitution).'}</p>
    <label className="ztb-switch"><input type="checkbox" checked={passLinks} onChange={event => setPassLinks(event.target.checked)} /> Show passing links</label>
    <button type="button" className="ztb-button is-primary is-wide" onClick={() => void load()} disabled={!chosen || playing || status?.tone === 'busy'}>
      {status?.tone === 'busy' ? <LoaderCircle className="ztb-spin" size={15} /> : null} Load lineup onto {teamIndex === 0 ? 'Team 1' : 'Team 2'}
    </button>
    {status && status.tone !== 'busy' && <p className={status.tone === 'error' ? 'ztb-error' : 'ztb-ok'} role="status">{status.text}</p>}
  </div>;
}

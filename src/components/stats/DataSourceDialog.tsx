import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Database, Download, ExternalLink, KeyRound, LoaderCircle, Radio, ShieldCheck, Unplug, Upload, X } from 'lucide-react';
import type { PitchLeague, StatsDataset } from '../../types/stats';
import { PitchApiClient } from '../../utils/pitchApi';

const KEY_URL = 'https://pitchapi.dev/get-api-key';
type Props = {
  open: boolean; onClose: () => void; client: PitchApiClient | null; league: PitchLeague | null;
  onConnect: (client: PitchApiClient, league: PitchLeague) => void; onDisconnect: () => void;
  onImport: (league: PitchLeague, season: string, limit: number) => Promise<void>; progress: { done: number; total: number } | null; onCancel: () => void;
  onOwnData: () => void; onDemo: () => void; onLive: () => void; liveAvailable: boolean; liveLabel: string; error: string; dataset?: StatsDataset;
};

const STEPS: { title: string; body: React.ReactNode }[] = [
  { title: 'Get a free key', body: <>Go to <a href={KEY_URL} target="_blank" rel="noreferrer">pitchapi.dev/get-api-key <ExternalLink size={11} /></a> and sign up. It’s free and needs no card.</> },
  { title: 'Copy your key', body: <>It starts with <code>pk_live_</code> or <code>pk_test_</code>. Copy the whole thing.</> },
  { title: 'Paste it below, then pick a league and season', body: <>We check the key and list every league it covers.</> },
  { title: 'Explore', body: <>Player explorer, radars, similar players and the Match Centre (xG race, shot maps, momentum, pass networks) for that league.</> },
  { title: 'Privacy', body: <>The key stays in this tab’s memory and goes to PitchAPI through our relay. It is never saved. Reloading or pressing Disconnect clears it. Never share your key with anyone.</> },
];
const FAQ: { q: string; a: React.ReactNode }[] = [
  { q: 'What are the limits?', a: <>PitchAPI’s free plan allows 15,000 requests a day (and up to 600 a minute). A full season import is about four requests per match, so roughly 1,500 for a 380-game league. Choose “Latest 30 matches” for a quick look. Opening a match in the Match Centre costs four more.</> },
  { q: '“PitchAPI is busy” or 429 errors', a: <>You’ve hit the per-minute or daily quota. Wait a minute and try again, or use a smaller match sample. Daily quotas reset at midnight UTC. Your previous data is kept.</> },
  { q: '“PitchAPI did not accept this key”', a: <>The key is wrong, expired or revoked. Copy it again from your PitchAPI dashboard without spaces, or create a new one at <a href={KEY_URL} target="_blank" rel="noreferrer">pitchapi.dev/get-api-key</a>.</> },
  { q: 'Some charts say “unavailable”', a: <>Advanced analytics (pass networks, momentum, some metrics) arrive a day or two after full time, and smaller leagues or older seasons can have less coverage. Missing values show as “—”, never as zero.</> },
  { q: 'Is the built-in Premier League data different?', a: <>It’s the same PitchAPI data, refreshed daily by this site, so you don’t need a key for the current Premier League. Use your own key for other leagues and past seasons.</> },
];

export function DataSourceDialog({ open, onClose, client, league, onConnect, onDisconnect, onImport, progress, onCancel, onOwnData, onDemo, onLive, liveAvailable, liveLabel, error }: Props) {
  const dialog = useRef<HTMLDialogElement>(null), connectAbort = useRef<AbortController | null>(null);
  const [key, setKey] = useState(''), [checking, setChecking] = useState(false), [localError, setLocalError] = useState('');
  const [leagues, setLeagues] = useState<PitchLeague[]>([]), [leagueId, setLeagueId] = useState(''), [season, setSeason] = useState(''), [limit, setLimit] = useState(0);
  const [mode, setMode] = useState<'live' | 'key'>(client ? 'key' : 'live');
  const selected = leagues.find(l => l.id === leagueId) ?? league ?? null;
  const seasons = useMemo(() => [...(selected?.seasons ?? [])].sort().reverse(), [selected]);
  useEffect(() => { if (open && !dialog.current?.open) dialog.current?.showModal(); else if (!open && dialog.current?.open) dialog.current.close(); }, [open]);
  useEffect(() => { if (open && client) setMode('key'); }, [open, client]);
  useEffect(() => () => connectAbort.current?.abort(), []);
  useEffect(() => { if (!client) { setLeagues([]); setLeagueId(''); } }, [client]);
  useEffect(() => { if (seasons.length && !seasons.includes(season)) setSeason(seasons[0]); }, [seasons, season]);
  const close = () => { connectAbort.current?.abort(); setKey(''); setLocalError(''); onClose(); };
  const connect = async () => {
    const trimmed = key.trim();
    if (!trimmed) { setLocalError('Paste your PitchAPI key first.'); return; }
    if (!/^pk_(test|live)_[A-Za-z0-9_-]{16,200}$/.test(trimmed)) { setLocalError('That doesn’t look like a PitchAPI key. It should start with pk_live_ or pk_test_.'); return; }
    setChecking(true); setLocalError(''); const next = new PitchApiClient(trimmed); const controller = new AbortController(); connectAbort.current = controller;
    try {
      const available = await next.leagues(controller.signal);
      if (controller.signal.aborted) { next.disconnect(); return; }
      if (!available.length) throw new Error('This key has no league coverage yet.');
      setLeagues(available); setLeagueId(available[0].id); onConnect(next, available[0]); setKey('');
    } catch (e) { next.disconnect(); if (!controller.signal.aborted) setLocalError((e as Error).message); }
    finally { setChecking(false); }
  };
  const label = (l: PitchLeague) => `${l.name}${l.country_code ? ` · ${l.country_code}` : ''}`;
  return <dialog ref={dialog} className="stats-dialog ds-dialog" onCancel={e => { e.preventDefault(); close(); }} onClick={e => { if (e.target === e.currentTarget) close(); }} aria-labelledby="stats-source-title">
    <div className="stats-dialog-head"><div><span className="stats-overline">DATA SOURCES</span><h2 id="stats-source-title">Choose your data</h2></div><button className="stats-icon-button" onClick={close} aria-label="Close data sources"><X size={18} /></button></div>

    <div className="ds-choices" role="radiogroup" aria-label="Data source">
      <button role="radio" aria-checked={mode === 'live'} className={`ds-choice ${mode === 'live' ? 'is-active' : ''}`} onClick={() => setMode('live')}>
        <span className="ds-choice-icon"><Radio size={18} /></span>
        <span><strong>Live Premier League <em>built in · no key</em></strong><small>{liveAvailable ? `${liveLabel}, refreshed every day. The default.` : 'The daily snapshot isn’t available right now.'}</small></span>
        {mode === 'live' && <Check size={16} />}
      </button>
      <button role="radio" aria-checked={mode === 'key'} className={`ds-choice ${mode === 'key' ? 'is-active' : ''}`} onClick={() => setMode('key')}>
        <span className="ds-choice-icon"><KeyRound size={18} /></span>
        <span><strong>Use your own PitchAPI key {client && <em className="is-on">connected</em>}</strong><small>Other leagues and past seasons. PitchAPI is free: 77 leagues, history back to 2021, 15,000 requests a day.</small></span>
        {mode === 'key' && <Check size={16} />}
      </button>
    </div>

    {mode === 'live' ? <div className="ds-pane">
      <p className="stats-helper">Every visitor sees the current Premier League season by default, including the Match Centre and the daily game. Data: <a href="https://pitchapi.dev" target="_blank" rel="noreferrer">PitchAPI</a>.</p>
      <button className="stats-button stats-button-primary" disabled={!liveAvailable || !!progress} onClick={onLive}><Database size={15} /> Use live Premier League</button>
    </div> : <div className="ds-pane">
      {!client ? <>
        <ol className="ds-steps">{STEPS.map((s, i) => <li key={s.title}><span className="ds-step-num" aria-hidden="true">{i + 1}</span><div><strong>{s.title}</strong><p>{s.body}</p></div></li>)}</ol>
        <form onSubmit={e => { e.preventDefault(); void connect(); }}>
          <label className="stats-field">Your PitchAPI key<div className="stats-key-input"><KeyRound size={16} /><input type="password" value={key} onChange={e => setKey(e.target.value)} placeholder="pk_live_… or pk_test_…" autoComplete="off" spellCheck={false} aria-label="PitchAPI key" disabled={checking} /></div></label>
          <div className="stats-connect-row"><a href={KEY_URL} target="_blank" rel="noreferrer">Get a free key ↗</a><button type="submit" className="stats-button stats-button-primary" disabled={checking}>{checking ? <LoaderCircle className="stats-spin" size={15} /> : <KeyRound size={15} />} {checking ? 'Checking key…' : 'Connect'}</button></div>
        </form>
      </> : <>
        <p className="stats-privacy"><ShieldCheck size={17} /><span>Connected. Your key is only in this tab’s memory and is never saved. Reload or Disconnect to clear it.</span></p>
        <div className="stats-import-options">
          <label className="stats-field">League<select value={selected?.id ?? ''} onChange={e => setLeagueId(e.target.value)} disabled={!!progress || !leagues.length} aria-label="League">{(leagues.length ? leagues : selected ? [selected] : []).map(l => <option key={l.id} value={l.id}>{label(l)}</option>)}</select></label>
          <label className="stats-field">Season<select value={season} onChange={e => setSeason(e.target.value)} disabled={!!progress} aria-label="Season">{seasons.map(s => <option key={s}>{s}</option>)}</select></label>
          <label className="stats-field">Match sample<select value={limit} onChange={e => setLimit(Number(e.target.value))} disabled={!!progress} aria-label="Match sample"><option value={0}>All completed matches</option><option value={10}>Latest 10 matches</option><option value={30}>Latest 30 matches</option></select></label>
        </div>
        <p className="stats-helper">About four requests per match. Repeat imports reuse this session’s cache. Roles come from lineups.</p>
        {progress ? <div className="stats-import-progress" role="status"><div><span>Importing match {progress.done} of {progress.total || '…'}</span><button onClick={onCancel} className="stats-text-button">Cancel</button></div><progress value={progress.done} max={progress.total || 1} /></div>
          : <div className="stats-connect-row"><button className="stats-text-button" onClick={() => { onDisconnect(); setLocalError(''); }}><Unplug size={14} /> Disconnect</button><button className="stats-button stats-button-primary" disabled={!selected || !season} onClick={() => selected && void onImport(selected, season, limit)}><Download size={15} /> Import {selected?.name ?? 'league'}</button></div>}
      </>}
      <details className="ds-faq"><summary>FAQ: limits and errors <ChevronDown size={14} /></summary><dl>{FAQ.map(f => <div key={f.q}><dt>{f.q}</dt><dd>{f.a}</dd></div>)}</dl></details>
    </div>}
    {(localError || error) && <p role="alert" className="stats-error">{localError || error}</p>}

    <div className="stats-source-divider"><span>OR BRING YOUR OWN TABLE</span></div>
    <p className="stats-helper">Add your own player profile, compare a CSV with this dataset, or open your own table.</p>
    <button className="stats-button" disabled={!!progress || checking} onClick={() => { close(); onOwnData(); }}><Upload size={15} /> Add my stats or dataset</button>
    <button className="stats-demo-button" disabled={!!progress} onClick={() => { onDemo(); close(); }}>Explore with fictional sample data <span>→</span></button>
  </dialog>;
}

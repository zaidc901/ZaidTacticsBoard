import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Check, CircleDot, Flame, HelpCircle, Share2, Trophy, X } from 'lucide-react';
import type { PlayerStats, StatsDataset } from '../../types/stats';
import { buildRadar, RADAR_MIN_MINUTES } from '../../utils/statsRadar';
import { dailyPlayer, hintsFor, judgeGuess, loadStreak, MAX_GUESSES, puzzleNumber, recordResult, saveProgress, saveStreak, shareText, utcDateKey, visibleStreak, type GuessResult, type StreakState } from '../../utils/dailyPuzzle';
import { ROLE_COLORS } from '../../utils/statsMetrics';
import { PercentileRadar, RadarLegend } from './PercentileRadar';

const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const RESULT_TEXT: Record<GuessResult, string> = { correct: 'Correct', club: 'Right club', role: 'Right role', miss: 'Not quite' };

export function GuessThePlayer({ dataset, onProfile }: { dataset: StatsDataset; onProfile: (p: PlayerStats) => void }) {
  const reduce = useReducedMotion();
  const [today, setToday] = useState(() => utcDateKey());
  // Roll over at UTC midnight without a reload.
  useEffect(() => { const id = setInterval(() => setToday(utcDateKey()), 60_000); return () => clearInterval(id); }, []);
  const answer = useMemo(() => dailyPlayer(dataset.players, today, dataset.season), [dataset, today]);
  const radar = useMemo(() => answer ? buildRadar(answer, dataset.players) : null, [answer, dataset]);
  const candidates = useMemo(() => dataset.players.filter(p => !p.personal && p.minutes >= RADAR_MIN_MINUTES).sort((a, b) => a.name.localeCompare(b.name)), [dataset]);
  const byId = useMemo(() => new Map(dataset.players.map(p => [p.id, p])), [dataset]);
  const [streak, setStreak] = useState<StreakState>(() => loadStreak());
  const saved = streak.history[today];
  const [guesses, setGuesses] = useState<string[]>(() => saved?.guesses ?? []);
  useEffect(() => { setGuesses(loadStreak().history[today]?.guesses ?? []); }, [today]);
  const [query, setQuery] = useState(''), [activeIndex, setActiveIndex] = useState(0), [copied, setCopied] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const results = guesses.map(id => byId.get(id)).filter((p): p is PlayerStats => !!p).map(p => ({ player: p, result: answer ? judgeGuess(p, answer) : 'miss' as GuessResult }));
  const solved = results.some(r => r.result === 'correct'), done = solved || results.length >= MAX_GUESSES;
  const wrong = results.filter(r => r.result !== 'correct').length;
  const suggestions = query.trim().length < 2 ? [] : candidates.filter(p => !guesses.includes(p.id) && fold(`${p.name} ${p.club}`).includes(fold(query.trim()))).sort((a, b) => Number(fold(b.name).startsWith(fold(query))) - Number(fold(a.name).startsWith(fold(query)))).slice(0, 7);
  useEffect(() => setActiveIndex(0), [query]);

  if (!answer || !radar) return <div className="mc-empty-state"><HelpCircle size={22} /><h3>No puzzle today</h3><p>The daily game needs the live Premier League snapshot with enough players over 900 minutes.</p></div>;
  const guess = (p: PlayerStats) => {
    if (done || guesses.includes(p.id)) return;
    const next = [...guesses, p.id];
    setGuesses(next); setQuery('');
    const finished = p.id === answer.id || next.length >= MAX_GUESSES;
    if (finished) { const s = recordResult(streak, today, next, p.id === answer.id); saveStreak(s); setStreak(s); }
    else setStreak(saveProgress(streak, today, next));
    input.current?.focus();
  };
  const share = async () => {
    const text = shareText(today, results.map(r => r.result));
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2500); }
    } catch { /* cancelled share sheet */ }
  };
  const hints = hintsFor(answer, done ? 9 : wrong);
  const shown = visibleStreak(streak, today);
  return <div className="mc-daily">
    <header className="mc-daily-head">
      <div><p className="stats-overline">DAILY · #{puzzleNumber(today)} · {dataset.snapshot ? `${dataset.snapshot.competition} ${dataset.snapshot.seasonLabel}` : 'Practice (demo data)'}</p><h2>Guess the player</h2><p className="mc-sub">Same radar for everyone today. {MAX_GUESSES} guesses, a new hint after each miss.</p></div>
      <div className="mc-streak" aria-label={`Current streak ${shown}, best ${streak.best}`}><span><Flame size={15} /> {shown}</span><small>streak · best {streak.best}</small></div>
    </header>
    <div className="mc-daily-body">
      <div className="mc-panel mc-daily-radar">
        <motion.div initial={reduce ? false : { opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }}><PercentileRadar radar={radar} /></motion.div>
        <RadarLegend radar={radar} />
        <p className="stats-helper">Per-90 percentiles vs {radar.poolSize} {radar.roleLabel} with {RADAR_MIN_MINUTES}+ minutes.</p>
      </div>
      <div className="mc-daily-side">
        <ul className="mc-hints" aria-label="Hints">{hints.map(h => <li key={h.kind}><span>{h.label}</span>{h.kind === 'club'
          ? <b className="mc-swatch" aria-label="Club colours">{h.value.split('|').map(c => <i key={c} style={{ background: c }} />)}</b>
          : <b style={h.kind === 'role' ? { color: ROLE_COLORS[answer.role] } : undefined}>{h.value}</b>}</li>)}
          {!done && hints.length < 4 && <li className="mc-muted"><span>Next hint</span><b>after a wrong guess</b></li>}</ul>
        {!done ? <div className="mc-guess-box">
          <label htmlFor="mc-guess-input">Guess {results.length + 1} of {MAX_GUESSES}</label>
          <input id="mc-guess-input" ref={input} value={query} onChange={e => setQuery(e.target.value)} placeholder="Start typing a player…" autoComplete="off" role="combobox" aria-expanded={suggestions.length > 0} aria-controls="mc-guess-list" aria-activedescendant={suggestions[activeIndex] ? `mc-sugg-${suggestions[activeIndex].id}` : undefined}
            onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); setActiveIndex(i => Math.min(i + 1, suggestions.length - 1)); } else if (e.key === 'ArrowUp') { e.preventDefault(); setActiveIndex(i => Math.max(i - 1, 0)); } else if (e.key === 'Enter' && suggestions[activeIndex]) { e.preventDefault(); guess(suggestions[activeIndex]); } else if (e.key === 'Escape') setQuery(''); }} />
          {suggestions.length > 0 && <ul id="mc-guess-list" role="listbox" className="mc-suggestions">{suggestions.map((p, i) => <li key={p.id} id={`mc-sugg-${p.id}`} role="option" aria-selected={i === activeIndex} className={i === activeIndex ? 'is-active' : ''} onMouseDown={e => { e.preventDefault(); guess(p); }}><span>{p.name}</span><small>{p.club} · {p.role}</small></li>)}</ul>}
        </div> : <motion.div className={`mc-reveal ${solved ? 'is-win' : 'is-loss'}`} initial={reduce ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
          <p>{solved ? <><Trophy size={16} /> Got it in {results.length}!</> : <>Today’s player was</>}</p>
          <button className="mc-reveal-name" onClick={() => onProfile(answer)}>{answer.name}<small>{answer.club} · {answer.minutes.toLocaleString()} min</small></button>
          <button className="stats-button stats-button-primary" onClick={() => void share()}>{copied ? <><Check size={15} /> Copied</> : <><Share2 size={15} /> Share result</>}</button>
          <pre className="mc-share-preview" aria-label="Share text">{shareText(today, results.map(r => r.result))}</pre>
          <p className="stats-helper">New player at 00:00 UTC.</p>
        </motion.div>}
        <ol className="mc-guesses" aria-label="Your guesses">{results.map(({ player, result }) => <li key={player.id} className={`is-${result}`}><span className="mc-guess-mark" aria-hidden="true">{result === 'correct' ? <Check size={13} /> : result === 'miss' ? <X size={13} /> : <CircleDot size={12} />}</span><span><strong>{player.name}</strong><small>{player.club} · {player.role}</small></span><b>{RESULT_TEXT[result]}</b></li>)}
          {Array.from({ length: MAX_GUESSES - results.length }, (_, i) => <li key={`e${i}`} className="is-empty" aria-hidden="true" />)}</ol>
        <p className="mc-muted mc-key-line">🟩 correct · 🟨 same club · 🟦 same role · ⬛ miss</p>
      </div>
    </div>
  </div>;
}

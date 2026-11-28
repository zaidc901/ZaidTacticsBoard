import { useEffect, useMemo, useRef, useState } from 'react';
import { BarChart3, CalendarDays, Gamepad2, Search, Shield, UserRound } from 'lucide-react';
import type { PlayerStats } from '../../types/stats';
import type { MatchSummary } from '../../utils/matchCentre';
import { scoreline } from '../../utils/matchCentre';

export type PaletteItem = { id: string; kind: 'player' | 'club' | 'match' | 'view'; label: string; detail: string; run: () => void; search: string };
const fold = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const ICON = { player: UserRound, club: Shield, match: CalendarDays, view: BarChart3 };

/** Ranks items: exact-prefix on label > word-prefix > substring; every query word must match. */
export function rankPalette(items: PaletteItem[], query: string, limit = 12) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return items.filter(i => i.kind === 'view').concat(items.filter(i => i.kind === 'club').slice(0, 6));
  const scored: { item: PaletteItem; score: number }[] = [];
  for (const item of items) {
    const label = fold(item.label), hay = item.search;
    if (!words.every(w => hay.includes(w))) continue;
    const q = words.join(' ');
    const score = (label.startsWith(q) ? 100 : 0) + (label.split(/\s+/).some(w => w.startsWith(words[0])) ? 40 : 0) + (item.kind === 'player' ? 6 : item.kind === 'club' ? 8 : item.kind === 'view' ? 10 : 0) - label.length / 100;
    scored.push({ item, score });
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, limit).map(s => s.item);
}

type Props = { open: boolean; onClose: () => void; players: PlayerStats[]; matches: MatchSummary[]; onPlayer: (p: PlayerStats) => void; onClub: (club: string) => void; onMatch: (id: string) => void; onView: (view: 'explorer' | 'matches' | 'daily') => void };
export function CommandPalette({ open, onClose, players, matches, onPlayer, onClub, onMatch, onView }: Props) {
  const dialog = useRef<HTMLDialogElement>(null), input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState(''), [active, setActive] = useState(0);
  useEffect(() => { if (open && !dialog.current?.open) { dialog.current?.showModal(); setQuery(''); setActive(0); requestAnimationFrame(() => input.current?.focus()); } else if (!open && dialog.current?.open) dialog.current.close(); }, [open]);
  const items = useMemo<PaletteItem[]>(() => {
    const clubs = [...new Set(players.filter(p => !p.personal).map(p => p.club))].sort();
    return [
      { id: 'v-explorer', kind: 'view', label: 'Player explorer', detail: 'Scatter, table and radars', run: () => onView('explorer'), search: 'player explorer scatter table' },
      { id: 'v-matches', kind: 'view', label: 'Match Centre', detail: 'xG race, shot maps, pass networks', run: () => onView('matches'), search: 'match centre center fixtures results' },
      { id: 'v-daily', kind: 'view', label: 'Guess the player', detail: 'Today’s daily puzzle', run: () => onView('daily'), search: 'guess the player daily game puzzle' },
      ...clubs.map<PaletteItem>(c => ({ id: `c-${c}`, kind: 'club', label: c, detail: 'Club · filter explorer', run: () => onClub(c), search: fold(`${c} club team`) })),
      ...players.map<PaletteItem>(p => ({ id: `p-${p.id}`, kind: 'player', label: p.name, detail: `${p.club} · ${p.role} · ${p.minutes.toLocaleString()} min`, run: () => onPlayer(p), search: fold(`${p.name} ${p.club}`) })),
      ...matches.map<PaletteItem>(m => ({ id: `m-${m.id}`, kind: 'match', label: `${m.home_team.name} ${scoreline(m)} ${m.away_team.name}`, detail: new Date(m.time_utc ?? m.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }), run: () => onMatch(m.id), search: fold(`${m.home_team.name} ${m.away_team.name} v vs ${m.date}`) })),
    ];
  }, [players, matches, onPlayer, onClub, onMatch, onView]);
  const results = useMemo(() => rankPalette(items, query), [items, query]);
  useEffect(() => setActive(0), [query]);
  const choose = (item?: PaletteItem) => { if (!item) return; onClose(); item.run(); };
  return <dialog ref={dialog} className="stats-dialog mc-palette" aria-label="Command palette" onCancel={e => { e.preventDefault(); onClose(); }} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="mc-palette-input"><Search size={17} /><input ref={input} value={query} onChange={e => setQuery(e.target.value)} placeholder="Jump to a player, club or match…" aria-label="Search players, clubs and matches" role="combobox" aria-expanded="true" aria-controls="mc-palette-list" aria-activedescendant={results[active] ? `mc-pal-${results[active].id}` : undefined}
      onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); setActive(i => Math.min(i + 1, results.length - 1)); } else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(i => Math.max(i - 1, 0)); } else if (e.key === 'Enter') { e.preventDefault(); choose(results[active]); } }} /><kbd>Esc</kbd></div>
    <ul id="mc-palette-list" role="listbox" className="mc-palette-list">{results.map((item, i) => { const Icon = item.id === 'v-daily' ? Gamepad2 : ICON[item.kind]; return <li key={item.id} id={`mc-pal-${item.id}`} role="option" aria-selected={i === active} className={i === active ? 'is-active' : ''} onMouseMove={() => setActive(i)} onClick={() => choose(item)}>
      <Icon size={15} /><span><strong>{item.label}</strong><small>{item.detail}</small></span><em>{item.kind}</em></li>; })}
      {!results.length && <li className="mc-muted mc-palette-empty">No matches for “{query}”.</li>}</ul>
    <p className="mc-palette-foot"><span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>↵</kbd> open</span><span><kbd>⌘</kbd><kbd>K</kbd> / <kbd>Ctrl</kbd><kbd>K</kbd> toggle</span></p>
  </dialog>;
}

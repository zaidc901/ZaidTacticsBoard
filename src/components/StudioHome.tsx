import { ArrowDown, ArrowRight, BarChart3, CalendarDays, Gamepad2, Gauge, Layers3, Medal, Moon, MoveUpRight, Palette, PenTool, Play, Shirt, Sun, Timer, Trophy, Video } from 'lucide-react';
import type { ReactNode } from 'react';
import { useStudioTheme } from '../hooks/useStudioTheme';

type StudioHomeProps = {
  onOpenBoard: () => void;
  onOpenVideo: () => void;
  onOpenStats: () => void;
  onPersonalize: () => void;
};

const previewPlayers = [
  [55, 160, 1], [125, 65, 3], [123, 125, 4], [123, 195, 5], [125, 255, 2],
  [205, 160, 6], [245, 91, 8], [245, 229, 10], [335, 58, 11], [357, 160, 9], [335, 262, 7],
];
const previewOpponents = [[468, 160], [408, 70], [405, 130], [405, 193], [408, 251], [317, 103], [313, 213], [285, 160], [216, 52], [202, 270], [164, 169]];

// A decorative, resolution-independent preview; the live board opens from the CTA.
function BoardPreview() {
  return <div className="home-board-preview" aria-hidden="true">
    <div className="home-preview-header">
      <span><span className="home-preview-dot" /> Match plan</span>
      <span className="home-preview-formation">4–3–3 <span> / </span> Attacking shape</span>
    </div>
    <div className="home-preview-pitch">
      <svg viewBox="0 0 520 320" fill="none">
        <defs>
          <pattern id="home-pitch-stripes" width="104" height="320" patternUnits="userSpaceOnUse">
            <rect width="52" height="320" fill="currentColor" opacity=".035" />
          </pattern>
          <marker id="home-pass-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M1 1 8 5 1 9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </marker>
        </defs>
        <rect width="520" height="320" fill="url(#home-pitch-stripes)" />
        <g className="home-pitch-lines" strokeWidth="1.2">
          <rect x="20" y="20" width="480" height="280" rx="2" />
          <path d="M260 20v280M20 88h68v144H20M500 88h-68v144h68M20 126h26v68H20M500 126h-26v68h26M20 147H9v26h11M500 147h11v26h-11" />
          <circle cx="260" cy="160" r="41" />
          <path d="M88 130a36 36 0 0 1 0 60M432 130a36 36 0 0 0 0 60" />
          <circle cx="260" cy="160" r="2" /><circle cx="68" cy="160" r="2" /><circle cx="452" cy="160" r="2" />
          <path d="M20 29a9 9 0 0 0 9-9M491 20a9 9 0 0 0 9 9M20 291a9 9 0 0 1 9 9M491 300a9 9 0 0 1 9-9" />
        </g>
        <path className="home-tactical-zone" d="m205 160 40-69 90-33 22 102-22 102-90-33Z" />
        <g className="home-pass-lines" strokeWidth="1.7" strokeLinecap="round" markerEnd="url(#home-pass-arrow)">
          <path d="m218 153 16-42" strokeDasharray="5 5" />
          <path d="M261 85q31-20 57-23" />
          <path d="M349 63q39 25 16 78" strokeDasharray="5 5" />
        </g>
        {previewOpponents.map(([x, y], index) => <circle key={index} cx={x} cy={y} r="9" className="home-opponent" />)}
        {previewPlayers.map(([x, y, number]) => <g key={number}>
          <circle cx={x} cy={y + 2} r="13" fill="#163f35" opacity=".1" />
          <circle cx={x} cy={y} r="12" className="home-player" />
          <text x={x} y={y + .5} textAnchor="middle" dominantBaseline="middle" fill="#fff" fontSize="9" fontWeight="650">{number}</text>
        </g>)}
        <circle cx="260" cy="101" r="5" fill="#fff" stroke="#29483d" strokeWidth="1.3" />
        <path d="m258 99 3 1-1 3-3-1Z" fill="#29483d" />
      </svg>
    </div>
    <div className="home-preview-footer">
      <span><span className="home-preview-team" /> Your next move, mapped out.</span>
      <span><Layers3 size={14} /> Scene 01</span>
    </div>
  </div>;
}

// Poster art for the games section. Decorative only; each card's link carries the label.
function GauntletArt() {
  const xi = [[372, 100], [326, 42], [322, 80], [322, 120], [326, 158], [266, 54], [258, 100], [266, 146], [204, 40], [192, 100], [204, 160]];
  const ladder = Array.from({ length: 10 }, (_, i) => i);
  return <svg className="home-game-svg" viewBox="0 0 420 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="gauntlet-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#3b0a0d" /><stop offset=".55" stopColor="#8f1418" /><stop offset="1" stopColor="#c8261f" /></linearGradient>
      <radialGradient id="gauntlet-glow" cx=".75" cy=".2" r=".7"><stop offset="0" stopColor="#f5c86a" stopOpacity=".35" /><stop offset="1" stopColor="#f5c86a" stopOpacity="0" /></radialGradient>
      <path id="gauntlet-shirt" d="M-9-8 -4-11h8l5 3 4 6-5 3-2-2v13h-12v-13l-2 2-5-3z" />
    </defs>
    <rect width="420" height="200" fill="url(#gauntlet-bg)" />
    <rect width="420" height="200" fill="url(#gauntlet-glow)" />
    <g stroke="#fff4e0" strokeOpacity=".16" fill="none" strokeWidth="1.4">
      <path d="M150 12h258v176H150" /><path d="M408 58h-48v84h48M408 80h-18v40h18" /><circle cx="150" cy="100" r="32" /><path d="M150 12v176" />
    </g>
    <text x="96" y="186" fill="#fff4e0" fillOpacity=".07" fontSize="130" fontWeight="900" fontFamily="Inter, system-ui, sans-serif">XI</text>
    {xi.map(([x, y], i) => <g key={i} transform={`translate(${x} ${y})`}>
      <use href="#gauntlet-shirt" fill={i === 0 ? '#f2b544' : '#e0281f'} stroke="#fff4e0" strokeWidth="1.4" />
      <text y="3.5" textAnchor="middle" fill="#fff4e0" fontSize="7.5" fontWeight="800" fontFamily="Inter, system-ui, sans-serif">{i + 1}</text>
    </g>)}
    <g transform="translate(22 74)">
      <text fill="#f5c86a" fontSize="9" fontWeight="800" letterSpacing="1.6" fontFamily="Inter, system-ui, sans-serif">THE RUN</text>
      {ladder.map(i => <rect key={i} x="0" y={12 + i * 10} width="54" height="6" rx="4" fill={i < 6 ? '#f5c86a' : '#fff4e0'} fillOpacity={i < 6 ? .95 - i * .1 : .16} />)}
    </g>
  </svg>;
}

function DugoutArt() {
  const dots = [[0.5, 0.9], [0.2, 0.72], [0.4, 0.74], [0.6, 0.74], [0.8, 0.72], [0.3, 0.52], [0.5, 0.56], [0.7, 0.52], [0.24, 0.3], [0.5, 0.24], [0.76, 0.3]];
  const path = [[236, 170], [276, 146], [306, 156], [344, 118], [384, 96]];
  const r = 30, c = 2 * Math.PI * r;
  return <svg className="home-game-svg" viewBox="0 0 420 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="dugout-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#070b14" /><stop offset=".6" stopColor="#13285e" /><stop offset="1" stopColor="#1d4ed8" /></linearGradient>
      <radialGradient id="dugout-glow" cx=".85" cy=".15" r=".6"><stop offset="0" stopColor="#5eead4" stopOpacity=".35" /><stop offset="1" stopColor="#5eead4" stopOpacity="0" /></radialGradient>
    </defs>
    <rect width="420" height="200" fill="url(#dugout-bg)" />
    <rect width="420" height="200" fill="url(#dugout-glow)" />
    <g stroke="#93c5fd" strokeOpacity=".1">{Array.from({ length: 9 }, (_, i) => <path key={i} d={`M${i * 52} 0v200`} />)}</g>
    <g transform="translate(40 20) rotate(-4)">
      <rect width="124" height="168" rx="8" fill="#f6f1e7" />
      <rect x="40" y="-7" width="44" height="14" rx="4" fill="#64748b" />
      <rect x="12" y="18" width="100" height="136" rx="3" fill="#14532d" />
      <g stroke="#ffffff" strokeOpacity=".35" fill="none"><path d="M12 86h100" /><circle cx="62" cy="86" r="13" /><rect x="37" y="18" width="50" height="18" /><rect x="37" y="136" width="50" height="18" /></g>
      {dots.map(([x, y], i) => <circle key={i} cx={12 + x * 100} cy={18 + y * 136} r="5.5" fill={i === 0 ? '#f59e0b' : '#e2e8f0'} stroke="#0b1220" strokeWidth="1.4" />)}
      <path d="M38 76q22-22 48-8" stroke="#5eead4" strokeWidth="2.2" fill="none" strokeDasharray="4 4" strokeLinecap="round" />
    </g>
    <g fill="none" strokeLinecap="round">
      <path d={`M${path.map(p => p.join(' ')).join(' L')}`} stroke="#5eead4" strokeOpacity=".7" strokeWidth="2.5" />
      {path.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i === path.length - 1 ? 7 : 4.5} fill={i === path.length - 1 ? '#fcd34d' : '#0b1220'} stroke={i === path.length - 1 ? '#fde68a' : '#5eead4'} strokeWidth="2" />)}
    </g>
    <g transform="translate(336 52)">
      <circle r={r} stroke="#ffffff22" strokeWidth="6" fill="#0b1220aa" />
      <circle r={r} stroke="#fcd34d" strokeWidth="6" fill="none" strokeDasharray={`${c * .88} ${c}`} transform="rotate(-90)" strokeLinecap="round" />
      <text y="6" textAnchor="middle" fill="#fff" fontSize="20" fontWeight="900" fontFamily="Inter, system-ui, sans-serif">88</text>
      <text y="20" textAnchor="middle" fill="#94a3b8" fontSize="6.5" fontWeight="800" letterSpacing="1.2" fontFamily="Inter, system-ui, sans-serif">REP</text>
    </g>
  </svg>;
}

// Breakthrough's cover photo: a floodlit ground printed as halftone dots, as on the game's title page.
// The dots are worked out once and drawn as a single path.
const BREAKTHROUGH_DOTS = (() => {
  const W = 420, H = 200, ar = W / H, step = 6.2, lights = [[0.14, 0.2], [0.86, 0.2]];
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  const inCap = (u: number, v: number, x1: number, y1: number, x2: number, y2: number, r: number) => {
    const dx = x2 - x1, dy = y2 - y1, t = Math.min(1, Math.max(0, ((u - x1) * dx + (v - y1) * dy) / (dx * dx + dy * dy)));
    return Math.hypot((u - x1 - dx * t) * ar, v - y1 - dy * t) < r;
  };
  const player = (u: number, v: number) => Math.hypot((u - 0.5) * ar, v - 0.56) < 0.055 || inCap(u, v, 0.5, 0.64, 0.5, 0.8, 0.085)
    || inCap(u, v, 0.485, 0.65, 0.43, 0.8, 0.028) || inCap(u, v, 0.515, 0.65, 0.57, 0.8, 0.028)
    || inCap(u, v, 0.49, 0.83, 0.48, 1.05, 0.035) || inCap(u, v, 0.51, 0.83, 0.52, 1.05, 0.035);
  const dark = (u: number, v: number) => {
    if (player(u, v)) return 0.97;
    let k: number;
    if (v < 0.5) {
      k = 0.9 - v * 0.3;
      for (const [lx, ly] of lights) {
        k -= 0.9 * Math.exp(-(((u - lx) * ar) ** 2 + (v - ly) ** 2) / 0.016);
        if (Math.abs(u - lx) * ar < 0.09 && Math.abs(v - ly) < 0.05) k = 0.05;
        else if (Math.abs(u - lx) * ar < 0.012 && v > ly + 0.05) k = 0.97;
      }
      const roof = 0.32 - Math.abs(u - 0.5) * 0.05;
      if (v > roof) k = v < roof + 0.03 ? 0.98 : 0.6 + 0.3 * Math.sin(u * 700) * Math.sin(v * 260 + u * 90);
    } else {
      const z = (v - 0.5) / 0.5, stripe = Math.floor(((u - 0.5) / (0.2 + z * 0.8) + 2) * 5) % 2;
      k = 0.2 + stripe * 0.1 + z * 0.12;
      if (Math.abs(v - 0.58) < 0.006) k = 0;
      if (Math.abs(Math.abs((u - 0.5) / (0.2 + z * 0.8)) - 0.36) < 0.008 && v > 0.58) k = 0;
    }
    return clamp(k);
  };
  let d = '';
  for (let y = step / 2, row = 0; y < H + step; y += step * 0.866, row++) {
    for (let x = (row % 2) * step / 2; x < W + step; x += step) {
      const k = dark(x / W, y / H);
      if (k < 0.04) continue;
      const r = +(step * 0.58 * Math.sqrt(k)).toFixed(2);
      d += `M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0`;
    }
  }
  return d;
})();

function BreakthroughArt() {
  return <svg className="home-game-svg" viewBox="0 0 420 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <radialGradient id="bt-lamp" r=".5"><stop offset="0" stopColor="#e0a526" stopOpacity=".8" /><stop offset="1" stopColor="#e0a526" stopOpacity="0" /></radialGradient>
    </defs>
    <rect width="420" height="200" fill="#ece3cc" />
    <path d={BREAKTHROUGH_DOTS} fill="#1b1a17" />
    {/* the second ink, printed a touch off register */}
    <g style={{ mixBlendMode: 'multiply' }}>
      <circle cx="61" cy="42" r="62" fill="url(#bt-lamp)" />
      <circle cx="363" cy="42" r="62" fill="url(#bt-lamp)" />
    </g>
    <g transform="translate(282 150) rotate(-7)">
      <rect x="0" y="0" width="104" height="26" fill="#c8202f" stroke="#1b1a17" strokeWidth="1.5" />
      <text x="52" y="18" textAnchor="middle" fill="#fff" fontSize="14" fontFamily="Anton, Impact, 'Arial Narrow', sans-serif" letterSpacing=".5">BREAK THROUGH</text>
    </g>
  </svg>;
}

type GameCardProps = {
  href: string;
  theme: 'gauntlet' | 'dugout' | 'breakthrough';
  label: string;
  title: string;
  description: string;
  facts: { icon: typeof Timer; text: string }[];
  cta: string;
  art: ReactNode;
};

function GameCard({ href, theme, label, title, description, facts, cta, art }: GameCardProps) {
  return <a className={`home-game-card home-game-${theme}`} href={href}>
    <div className="home-game-art">
      {art}
      <span className="home-game-label">{label}</span>
    </div>
    <div className="home-game-body">
      <h3>{title}</h3>
      <p>{description}</p>
      <ul className="home-game-facts">
        {facts.map(({ icon: Icon, text }) => <li key={text}><Icon size={13} aria-hidden="true" /> {text}</li>)}
      </ul>
      <span className="home-game-cta">{cta} <ArrowRight size={16} aria-hidden="true" /></span>
    </div>
  </a>;
}

export function StudioHome({ onOpenBoard, onOpenVideo, onOpenStats, onPersonalize }: StudioHomeProps) {
  const { dark, toggleTheme } = useStudioTheme();
  const openGames = () => document.getElementById('home-games')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return <div className={`studio-home ${dark ? 'studio-home-dark' : ''}`}>
    <header className="home-header">
      <div className="home-header-inner">
        <a className="home-brand" href="#" aria-label="ZaidTacticsBoard home">
          <img src="/ZTBLogo.png" alt="" width="38" height="38" />
          <span>Zaid<span className="home-brand-light">TacticsBoard</span><small>THE FOOTBALL WORKSPACE</small></span>
        </a>
        <nav className="home-nav" aria-label="Tools">
          <button type="button" onClick={onOpenBoard}>Tactics board</button>
          <button type="button" onClick={onOpenStats}>Stats</button>
          <button type="button" onClick={onOpenVideo}>Video</button>
          <button type="button" onClick={openGames}>Games</button>
        </nav>
        <div className="home-header-actions">
          <button className="home-theme-toggle" type="button" onClick={onPersonalize} aria-label="Personalize workspace" title="Personalize"><Palette size={16}/></button>
          <button className="home-theme-toggle" type="button" onClick={toggleTheme} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'} title={dark ? 'Switch to light mode' : 'Switch to dark mode'}>
            {dark ? <Sun size={16} /> : <Moon size={16} />}
          </button>
        </div>
      </div>
      <nav className="home-mobile-nav" aria-label="Tools and games">
        <button type="button" className="is-games" onClick={openGames}><Gamepad2 size={15} aria-hidden="true" /> Games</button>
        <button type="button" onClick={onOpenBoard}><PenTool size={15} aria-hidden="true" /> Board</button>
        <button type="button" onClick={onOpenStats}><BarChart3 size={15} aria-hidden="true" /> Stats</button>
        <button type="button" onClick={onOpenVideo}><Video size={15} aria-hidden="true" /> Video</button>
      </nav>
    </header>

    <main className="home-main">
      <section className="home-hero" aria-labelledby="home-title">
        <div className="home-hero-copy">
          <p className="home-eyebrow"><span /> TACTICS BOARD</p>
          <h1 id="home-title">See the game.<br /><span>Shape the play.</span></h1>
          <p className="home-hero-description">A clear canvas for your football ideas. Build your line-up, draw the movement, and bring every phase of play to life.</p>
          <div className="home-actions">
            <button className="home-primary-action" type="button" onClick={onOpenBoard}>Open tactics board <ArrowRight size={18} /></button>
            <button className="home-secondary-action" type="button" onClick={onOpenStats}><BarChart3 size={16} /> Premier League stats</button>
          </div>
          <ul className="home-features" aria-label="Tactics board features">
            <li><PenTool size={14} /> Draw</li><li><Play size={14} /> Animate</li><li><MoveUpRight size={14} /> Export</li>
          </ul>
        </div>
        <BoardPreview />
      </section>

      <section className="home-games" id="home-games" aria-labelledby="home-games-title">
        <div className="home-section-heading">
          <div><p className="home-section-eyebrow">PLAY</p><h2 id="home-games-title">Football games</h2></div>
          <p>Free · no sign-up · works on your phone</p>
        </div>
        <div className="home-game-grid">
          <GameCard
            href="/stretfordgauntlet/"
            theme="gauntlet"
            label="Draft game"
            title="The Stretford Gauntlet"
            description="Draft an all-time Manchester United XI from legends, cult heroes and the odd misfit. Then take on ten of United's greatest sides. Lose once and the run is over."
            facts={[{ icon: Shirt, text: '14 picks' }, { icon: Trophy, text: '10 knockout matches' }, { icon: CalendarDays, text: 'Daily challenge' }]}
            cta="Play the gauntlet"
            art={<GauntletArt />}
          />
          <GameCard
            href="/dugout/"
            theme="dugout"
            label="Career sim · New"
            title="The Dugout"
            description="Create your manager, from the touchline coat to the tactics. Take the jobs, survive the board and chase trophies. A world-class career is rare."
            facts={[{ icon: Timer, text: '5–15 min' }, { icon: Medal, text: '18 achievements' }, { icon: Trophy, text: 'Legacy score' }]}
            cta="Start your career"
            art={<DugoutArt />}
          />
          <GameCard
            href="/breakthrough/"
            theme="breakthrough"
            label="Career in moments · WIP"
            title="Breakthrough (work in progress)"
            description="Start at 16 and live a footballer's life: plan your training and your nights, answer your phone, buy the car, and take your chances when they fall to you in the big moments of every match. Still being built, so expect rough edges."
            facts={[{ icon: Gamepad2, text: 'Volleys, headers, penalties' }, { icon: Timer, text: 'Week-by-week life' }, { icon: Trophy, text: 'Hall of fame' }]}
            cta="Start your career"
            art={<BreakthroughArt />}
          />
        </div>
      </section>

      <section className="home-projects" aria-labelledby="home-projects-title">
        <div className="home-section-heading">
          <div><p className="home-section-eyebrow">THE STUDIO</p><h2 id="home-projects-title">More ways to see the game</h2></div>
          <p>Free, in your browser <ArrowDown size={15} /></p>
        </div>
        <div className="home-project-grid">
          <article className="home-project-card">
            <div className="home-project-top"><span className="home-project-icon home-icon-stats"><BarChart3 size={21} /></span><span className="home-tag is-live">Live · updated daily</span></div>
            <h3>Stats Analysis</h3>
            <p>Compare every Premier League player, open any match, and play the daily guess-the-player.</p>
            <button type="button" className="home-project-link" onClick={onOpenStats}>Explore the stats <ArrowRight size={16} /></button>
          </article>
          <article className="home-project-card">
            <div className="home-project-top"><span className="home-project-icon home-icon-video"><Video size={21} /></span><span className="home-tag">New</span></div>
            <h3>Video Analysis</h3>
            <p>Draw passes, runs and player spotlights on your clips, freeze key moments, and export.</p>
            <button type="button" className="home-project-link" onClick={onOpenVideo}>Open the video editor <ArrowRight size={16} /></button>
          </article>
          <article className="home-project-card">
            <div className="home-project-top"><span className="home-project-icon home-icon-rater"><Gauge size={21} /></span><span className="home-tag is-wip">WIP · FM27</span></div>
            <h3>Tactic Rater <span className="home-wip-inline">(work in progress)</span></h3>
            <p>Build a Football Manager 27 tactic with in and out of possession roles, then get it rated. Still being built, so expect rough edges and changing scores.</p>
            <a className="home-project-link" href="/tactic-rater/">Try the WIP rater <ArrowRight size={16} /></a>
          </article>
        </div>
      </section>
      <footer className="home-footer">
        <span>ZaidTacticsBoard · Made for the way you see football.</span>
        <nav aria-label="Footer"><button type="button" onClick={onOpenBoard}>Board</button><button type="button" onClick={onOpenStats}>Stats</button><button type="button" onClick={onOpenVideo}>Video</button><a href="/stretfordgauntlet/">Gauntlet</a><a href="/dugout/">Dugout</a><a href="/breakthrough/">Breakthrough (WIP)</a><a href="/tactic-rater/">Tactic Rater (WIP)</a></nav>
      </footer>
    </main>
  </div>;
}

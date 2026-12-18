/* The Dugout — a manager career simulator. Pure browser JS, no build step.
   Inspired by Copero's Career Simulator; independent implementation, design and data. */
(function () {
  const D = window.DUGOUT_DATA;
  const A = window.DUGOUT_ART;
  let SQ = null; // squad helpers, created once rnd exists
  const SAVE_KEY = 'dugout:career-v2';
  const ONLINE_KEY = 'dugout:online-v1'; // an online game saves apart, so it never overwrites your solo career
  // Each window keeps its own online save when testing two players in one browser (local backend, or ?tabs).
  const onlineKey = () => { const net = typeof window !== 'undefined' && window.DUGOUT_NET; if (!net || !(net.local || /[?&]tabs\b/.test(location.search))) return ONLINE_KEY; let id = null; try { id = sessionStorage.getItem('dugout-tab'); if (!id) { id = Math.random().toString(36).slice(2, 7); sessionStorage.setItem('dugout-tab', id); } } catch { id = 'x'; } return ONLINE_KEY + ':' + id; };
  const HOF_KEY = 'dugout:hall-v2';
  const ACH_KEY = 'dugout:achievements-v1';
  const HANDOFF_KEY = 'ztb:dugout-handoff';
  const BOARD_SESSION_KEY = 'tactical-studio-session-v5';
  const PACE = { intense: { k: 1, note: 'One season per decision. Every twist of the story.' }, normal: { k: 2, note: 'Two seasons per decision. The balanced way to play.' }, express: { k: 3, note: 'Three seasons per decision. A career over a coffee.' } };
  const START_AGE = 40, MAX_AGE = 75, RETIRE_AGE = 60;
  // Difficulty knobs. Tuned so a good career is earned and a world-class one is rare (see docs/dugout-review.md).
  const BAL = {
    titleEdge: 5.2,      // how far above the league's best squad you must play to finish top
    noise: 4.6,          // season-to-season randomness in match strength
    ntForm: 1,           // form lost at your club while you also manage a national team
    nt: { form: 2, groupScale: 4, groupEdge: 2, scale: 8, oppEdge: 3.5, rounds: [[6, 22], [2, 11], [0, 6]], final: [0, 3], play: 24 }, // play: how much the strength gap tilts a knockout you play yourself (matched to the old odds) // international tournaments: group, then R16 / QF / SF opponents by world ranking
    statureCatch: 0.4,   // how fast the board's expectations catch up with a changed squad (per season)
    repWeight: 0.1,      // how much your REP lifts a squad
    standing: 0.08, standingCap: 15, // REP against the squad: a big name gets more from a club, a novice at a giant gets less
    baseline: -1,        // fit and trait bonuses are relative to an average manager
    styleFit: 2,         // bonus when the squad was built for your philosophy
    cupMax: 0.07, cupSlope: 0.12,
    cont: [[92, 0.11], [88, 0.045], [83, 0.012], [0, 0.003]], contSmall: [0.03, 0.008],
    shield: [0.09, 0.03],
    repRoom: [11, 6], // experience lifts your name only to a little above the level you work at (squad + 11, fading over the last 6): beyond that, only results count
    expGain: 2.1,        // steady REP from experience every season in charge, like a player's rating rising with age
    perfGain: 0.55, youngGain: 1.5, // young managers rise fast
    trophyRep: { league: 3, leagueSmall: 1.5, cup: 0.7, continental: 4.5, shield: 1.5 },
    // Transfer windows: budget from club size and board trust; what each kind of signing does to the squad.
    // A player's price comes from his rating and age alone (the same curve as club budgets), so a 90 costs the same wherever he is.
    kid: { per: 0.1, cap: 1.5, left: 4 }, // a wonderkid lifts the squad 0.1 for every point he is better than it, up to 1.5, while he grows for four summers
    market: { budget: [1.6, 45, 10.5], carry: 0.5, sell: 0.28, value: 0.75 /* a player's price, as a share of the budget of a club at his level */,
      lvl: { prospect: [-9, -6], starter: [-1, 3], star: [3, 6] }, cap: 92 /* almost nobody is better than this */,
      gain: [0.6, 0.2, 0.15, 1.8] /* squad gain: base + per rating point above your level, clamped */, grow: 0.75, stack: 0.7 /* each extra signing in one window adds this much less */, churn: 0.85 /* squad lost each summer to departures and age: a good window only replaces it */, dofChurn: 0.35 /* a window your director runs: like-for-like, but a little weaker */, dofAsk: 0.35 /* most summers your director of football runs the window; this often he asks you in */, janAsk: 0.4 /* and this often in January, when the season is on the line */, odds: { prospect: 0.62, starter: 0.55, star: 0.42 }, fair: 0.15, generous: 0.3, oddsMax: 0.88 /* paying over the odds helps, but nothing is certain */, cheeky: 0.85 /* share of the usual odds a lowball bid keeps */, bigMoney: 1.6 /* transfer budget at a big-money club */, starTrust: 8 },
    derbySwing: 1.5, // online: beating the other player in your league's derby lifts your season, and dents theirs
    raceGap: 1.4, raceChance: 0.45, // only a title race this close (squad, form, REP and luck all counted) goes to the final day, and not always
    dynasty: { step: 1.3, keep: 0.65, cap: 3.6, staleFrom: 7, stale: 0.25, staleCap: 2 }, // recent titles put a target on your back (rivals invest, the hunger fades); a very long reign goes stale
    parity: { USA1: 0.45, MEX1: 0.4, BRA1: 0.3, ARG1: 0.3 }, // leagues settled by play-offs: the best side often doesn't lift the title
    unbeaten: [5, 0.006, 0.06], // a champion this far clear of the best rival can go the league season unbeaten: +0.6% per point beyond, up to 6%
    titleHold: 0.35, titleGap: 0.07, titleMax: 0.85, // a side that tops the table holds on: often pipped when it's neck and neck, rarely with a big lead
    hireAbove: 5, reach: [6, 14], reachChance: 0.38,
    offerAim: [2, 6], offerSpread: 5, // offers centre this far below your REP (normally, and fresh from a sacking), give or take this much
    ntChance: 0.08, ntSwitch: 0.15, ntRep: 50,
    ntQual: { world: { uefa: 0.7, conmebol: 0.75, caf: 0.8, afc: 0.8, concacaf: 1 }, regional: { uefa: 0.87 }, scale: 3, rep: 5 }, // qualifying: the share of each region that makes it; rep: REP for qualifying against the odds
    ntUnder: 1.5, // how much more a small nation's run is worth: a deep run from a weak side counts up to 2.5 times
    ntTarget: [[87, 'Semi-final'], [82, 'Quarter-final'], [74, 'Round of 16']], ntSackBig: 0.55, ntRepJudge: { beat: 2.5, met: 1, warn: -1, sacked: -2.5, proud: 1 }, // federation targets by how strong you are in the field: met about 55-75% of the time
    moneyChance: 0.18,   // a big-money offer from a rich league joins the window
    ownGrowth: 0.3,      // your own club: extra squad growth every season from the owner's investment
    build: { title: 2, over: 1, under: -0.8, cap: 10 }, // a club you lift raises its own level: titles and overachieving stick, slumps wear it off
    repCapBig: 28,       // top-flight titles in the big leagues and continental cups: the one route to the very top of REP
    over: { per: 0.7, cap: 10 }, // overachievement points: places above the board's target, times league prestige (a 20-point title league gives up to 10 a season)
    caretakerChance: 0.35, // only after the club has a poor season, so it stays rare
    rivalAsst: 0.3, onlineUnder: 0.35 /* online: after a sacking, a staff job under the other player (if their REP is higher) */, // chance your rival starts as your assistant when you take a head job
    rivalOld: 0.15, rivalOldMax: 2, // chance he takes over the club you just left (once per move), and at most this many times a career
    giantQ: 85, giantWeight: 0.45, giantGap: 8, // how often the very biggest clubs come calling
    regionalTop: 86, smallLeagueEdge: 0.4, // regional tournaments and titles outside the top five leagues
    // Reactive REP: what each big moment is worth before league prestige and the soft cap near the top.
    repEvent: { title: 7 /* times league prestige */, cup: 3.5 /* times the top flight's prestige */, continental: 7, libertadores: 5, shield: 3, sudamericana: 2, playoff: 2, promotion: 3, relegation: 6, bigClubFlop: 3, sacked: 2.5 },
    upset: 7, upsetRef: { league: 0, cup: 0, continental: 90, shield: 84 }, // giant-killing: extra REP for a trophy won with a squad far below the usual winners
    repSwing: 0.75, repCap: 60, repEasy: 68, repFloor: 15,
    pressureFrom: 72, missCost: 5, sackBar: 20, // big-club patience: trust cost per place below target, and a higher sacking bar
    rivalNoise: 4.2, rivalEdge: 1, mgrScale: 0.4,
    rivalGrow: 3.3, rivalCap: 34, rivalCont: 0.08, rivalCup: [0.1, 0.03], // the rival's REP climb before his peak, and his continental odds at a giant     // how much each rival's season swings around its squad quality
    shapeWeight: 0.2, formWeight: 0.5, // formation fit with the squad's strongest unit, and form from events
    asstReturn: 0.4,     // chance a big club offers a staff job to an older or struggling manager
    talkFinal: 0.5,      // share of finals decided by a team talk instead of a shootout
    interviewQ: 80, interviewChance: 0.65, // big jobs sometimes start with an interview
    eventHarsh: 0.08, traitTilt: 0.1, // how tough event gambles are, and how much a matching trait helps
    badRunCost: 6,       // extra trust lost per season in a run of C grades or worse
    shapeLean: 1.0, shapeRisk: 0.3, offStyle: 1.5, // formation lean vs thin units; the cost of leaving your signature style
    // Trait strengths, tuned so every trait is worth about the same over a career (see the balance probe).
    trait: { tactician: 0.95, motivator: 1.5, youth: 0.3, media: 0.11, disciplinarian: 0.8, dealer: 2.1, firefighter: 3.5, biggame: 1.6, loyalist: 0.55, thickskin: 0.85, globetrotter: 1, homehero: 4.5, clutch: 0.16, promoter: 6, networker: 40 },
    styleEvent: 0.14,    // events that offer a new style of play
    healthAge: 64, healthChance: 0.03, healthStep: 0.005, healthLate: [0.3, 0.45, 0.6], // late-career health and family events: rare, until your last three years
    expEnd: 58, touchAge: 59, touchLoss: 0.35, fadeAge: 59, fade: 0.3, // career arc: growth slows by 60, then the game moves on
    awardChamp: 0.75, awardOver: 0.18, // an assistant gets the call when the boss is sacked
    finalBoost: 2,       // finals reached vs trophies previously won outright; penalties decide the rest
    cupShootout: 0.4,    // share of domestic cup finals you take the penalties in (big finals always)
    autoFinal: 0.5,      // chance to win a second final in the same stretch, which is settled without a shootout
  };

  // Reveals, count-ups and scenes are the game itself, so they play for everyone. Windows often reports
  // reduced motion by default; for those players only confetti and shaking are dropped (see styles.css).
  const reduceMotion = false;
  const calmMotion = false; // same animations on every OS (Windows has reduced motion on by default)

  // ---------- Helpers ----------
  const $ = (s, el = document) => el.querySelector(s);
  const h = (tag, attrs = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v; else if (k === 'html') el.innerHTML = v; else if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? '' : v);
    }
    kids.flat(3).forEach(kid => kid != null && kid !== false && el.append(kid.nodeType ? kid : document.createTextNode(kid)));
    return el;
  };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = () => Math.random();
  // Seeded randomness for online games: both players draw the same numbers for the same key, so their league tables agree.
  const seeded = str => { let a = 1779033703 ^ str.length; for (let i = 0; i < str.length; i++) { a = Math.imul(a ^ str.charCodeAt(i), 3432918353); a = (a << 13) | (a >>> 19); }
    return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const seededGauss = str => { const r = seeded(str); return () => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }; };
  const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const pick = arr => arr[Math.floor(rnd() * arr.length)];
  const squadLib = () => (SQ = SQ || window.DUGOUT_SQUAD.make(rnd));
  const store = {
    get(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ } },
    del(key) { try { localStorage.removeItem(key); } catch { /* ignore */ } },
  };
  const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  const nationBy = code => D.NATIONS.find(n => n.code === code);
  const clubRaw = id => D.CLUBS.find(c => c.id === id) || (S && S.custom && S.custom[id]);
  // A random world moves each club's base level; the result is cached until the world changes.
  let WB = {}, WBkey = null;
  const clubBase = id => {
    const w = S && S.world; if (!w) return clubRaw(id);
    const key = w.seed + '|' + w.ver; if (WBkey !== key) { WB = {}; WBkey = key; }
    if (WB[id]) return WB[id];
    const b = clubRaw(id); if (!b) return b; const d = b.own ? 0 : w.base[id] || 0;
    return (WB[id] = d ? { ...b, q: clamp(Math.round((b.q + d) * 10) / 10, 30, 96) } : b);
  };
  const money = m => m >= 1 ? '€' + (m >= 10 ? Math.round(m) : m.toFixed(1)) + 'M' : '€' + Math.round(m * 1000) + 'K';
  const tier = rep => rep >= 80 ? 'gold' : rep >= 65 ? 'silver' : 'bronze';
  const tierName = rep => ({ gold: 'Elite', silver: 'Established', bronze: 'Up-and-coming' })[tier(rep)];
  let hurry = false;
  let revealing = false; // true while a season's results are being revealed (keeps spoilers hidden) // set by a tap during the season animation to fast-forward it
  const wait = ms => new Promise(r => setTimeout(r, hurry ? Math.min(ms, 40) : ms));
  const trophyName = type => ({ league: 'League titles', cup: 'Domestic cups', continental: 'Champions Cups', shield: 'Continental Shields', playoff: 'Play-off finals', world: 'International' }[type]);

  // ---------- Portrait ----------
  function lum(hex) { const n = parseInt(hex.slice(1), 16); const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  let portraitSeq = 0;
  function portraitSvg(look, bg = '#1e293b', headOnly = false) {
    const L = D.LOOK; const skin = L.skin[look.skin]; const hc = L.hairColor[look.hairColor]; const oc = L.outfitColor[look.outfitColor];
    const hair = L.hair[look.hair]; const beard = L.beard[look.beard]; const glasses = L.glasses[look.glasses]; const outfit = L.outfit[look.outfit];
    const light = lum(oc) > 0.5; const trim = light ? '#111827' : '#f8fafc';
    const clip = 'pc' + (portraitSeq += 1);
    const shoulders = 'M10 124 C12 98 32 87 60 87 C88 87 108 98 110 124 Z';
    let body = '';
    if (outfit === 'Suit & tie') body = `<path d="${shoulders}" fill="${oc}"/><path d="M49 87 L60 106 L71 87 Z" fill="#f8fafc"/><path d="M58 91 h4 l2 18 -4 5 -4 -5 z" fill="${light ? '#1e3a8a' : '#b91c1c'}"/><path d="M47 88 L60 112 M73 88 L60 112" stroke="${light ? '#0003' : '#fff3'}" stroke-width="2" fill="none"/>`;
    else if (outfit === 'Tracksuit') body = `<path d="${shoulders}" fill="${oc}"/><path d="M46 87 Q60 97 74 87" stroke="${trim}" stroke-width="3" fill="none"/><path d="M60 94 V124" stroke="${trim}" stroke-width="1.6" opacity=".7"/><path d="M22 104 L30 92 M98 104 L90 92" stroke="${trim}" stroke-width="3" opacity=".8"/>`;
    else if (outfit === 'Long coat') body = `<path d="${shoulders}" fill="${oc}"/><path d="M44 80 L52 98 L60 90 L68 98 L76 80 L70 88 L60 84 L50 88 Z" fill="${light ? '#cbd5e1' : '#334155'}"/><path d="M50 89 Q60 96 70 89 L71 96 Q60 103 49 96 Z" fill="#c2410c"/><path d="M58 98 h6 l-1 16 h-5 z" fill="#c2410c"/>`;
    else if (outfit === 'Gilet') body = `<path d="${shoulders}" fill="#e5e7eb"/><path d="M36 92 Q48 88 54 90 L60 124 L30 124 Z M84 92 Q72 88 66 90 L60 124 L90 124 Z" fill="${oc}"/><path d="M34 104 H56 M33 114 H58 M64 104 H86 M62 114 H87" stroke="${trim}" stroke-width="1" opacity=".35"/>`;
    else body = `<path d="M38 92 Q60 70 82 92 Q60 84 38 92Z" fill="${oc}" opacity=".85"/><path d="${shoulders}" fill="${oc}"/><path d="M54 92 v14 M66 92 v14" stroke="${trim}" stroke-width="1.6"/><path d="M42 112 H78 V124 H42Z" fill="#0002"/>`;

    const backHair = hair === 'Long' ? `<path d="M34 60 Q30 20 60 20 Q90 20 86 60 L88 86 L77 82 L79 52 Q60 38 41 52 L43 82 L32 86Z" fill="${hc}"/>` : '';
    const hairPaths = {
      Bald: `<path d="M48 32 Q54 29 60 30" stroke="#fff6" stroke-width="2" fill="none" stroke-linecap="round"/>`,
      Buzz: `<path d="M38 52 Q37 27 60 26 Q83 27 82 52 Q77 38 60 37 Q43 38 38 52Z" fill="${hc}" opacity=".9"/>`,
      'Side part': `<path d="M37 54 Q32 21 60 21 Q89 21 83 54 Q81 37 67 34 Q58 39 47 38 Q40 42 37 54Z" fill="${hc}"/><path d="M66 23 Q64 30 67 34" stroke="#0003" stroke-width="1.4" fill="none"/>`,
      Slicked: `<path d="M37 50 Q37 19 62 20 Q86 22 83 50 Q79 31 60 31 Q44 32 37 50Z" fill="${hc}"/><path d="M46 26 Q60 22 74 27" stroke="#fff4" stroke-width="2" fill="none"/>`,
      Curly: `<g fill="${hc}">${[[40, 40], [44, 30], [52, 25], [60, 23], [68, 25], [76, 30], [80, 40], [48, 34], [60, 30], [72, 34]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="7.5"/>`).join('')}</g>`,
      Long: `<path d="M37 52 Q36 22 60 22 Q84 22 83 52 Q76 34 60 33 Q46 34 37 52Z" fill="${hc}"/>`,
      'Grey fox': `<path d="M38 48 Q40 26 60 26 Q80 26 82 48 Q79 36 72 35 Q60 39 48 35 Q41 36 38 48Z" fill="${hc}"/><path d="M37 52 Q36 44 39 40 M83 52 Q84 44 81 40" stroke="${hc}" stroke-width="4" stroke-linecap="round"/>`,
    };
    const beards = {
      None: '',
      Stubble: `<path d="M40 60 Q42 82 60 84 Q78 82 80 60 Q76 74 60 76 Q44 74 40 60Z" fill="${hc}" opacity=".28"/>`,
      Moustache: `<path d="M50 68 Q60 62 70 68 Q66 71 60 69 Q54 71 50 68Z" fill="${hc}"/>`,
      Goatee: `<path d="M50 68 Q60 62 70 68 Q66 71 60 69 Q54 71 50 68Z" fill="${hc}"/><path d="M53 76 Q60 74 67 76 Q66 86 60 87 Q54 86 53 76Z" fill="${hc}"/>`,
      'Full beard': `<path d="M38 56 Q38 84 60 88 Q82 84 82 56 Q80 66 74 68 Q68 66 60 67 Q52 66 46 68 Q40 66 38 56Z" fill="${hc}"/><path d="M53 73 Q60 76 67 73" stroke="#7f1d1d" stroke-width="1.6" fill="none" opacity=".6"/>`,
    };
    const specs = glasses === 'Round' ? `<g fill="none" stroke="#111827" stroke-width="2"><circle cx="51" cy="54" r="6"/><circle cx="69" cy="54" r="6"/><path d="M57 54 h6"/></g>`
      : glasses === 'Square' ? `<g fill="#0ea5e922" stroke="#111827" stroke-width="2.2"><rect x="43" y="49" width="15" height="10" rx="2"/><rect x="62" y="49" width="15" height="10" rx="2"/><path d="M58 53 h4"/></g>` : '';
    // The evil twin: same face, arched brows and a crooked grin.
    const mouth = look.mood === 'happy' ? `<path d="M47 69 Q60 88 73 69 Q60 75 47 69Z" fill="#fff" stroke="#7f1d1d" stroke-width="1.8" stroke-linejoin="round"/><path d="M50 72 Q60 84 70 72" fill="#b91c1c" opacity=".55"/><ellipse cx="44" cy="64" rx="4.5" ry="2.6" fill="#f87171" opacity=".35"/><ellipse cx="76" cy="64" rx="4.5" ry="2.6" fill="#f87171" opacity=".35"/>`
      : look.mood === 'sad' ? `<path d="M52 77 Q60 70 68 77" stroke="#7f1d1d" stroke-width="2" fill="none" stroke-linecap="round"/>`
      : look.evil ? `<path d="M47 70 Q58 85 74 67 Q61 79 47 70Z" fill="#fff" stroke="#7f1d1d" stroke-width="1.8" stroke-linejoin="round"/><path d="M53 74.5 l.6 3 M58 76.5 v3 M63 76 l-.3 3 M68 73.5 l-.6 2.6" stroke="#7f1d1d" stroke-width=".9"/><path d="M74 67 l2.5 -2.5" stroke="#7f1d1d" stroke-width="1.8" stroke-linecap="round"/><path d="M46.5 51.2 h9 M64.5 51.2 h9" stroke="${skin}" stroke-width="3.2"/>`
      : beard === 'Full beard' ? '' : `<path d="M53 74 Q60 78 67 74" stroke="#7f1d1d" stroke-width="1.8" fill="none" stroke-linecap="round"/>`;
    const brows = look.mood === 'sad' ? `<path d="M45 45 q6 2 11 -2 M64 43 q5 4 11 2" stroke="${hc}" stroke-width="2.4" fill="none" stroke-linecap="round"/>` : look.evil ? `<path d="M44 43 l12 5 M76 43 l-12 5" stroke="${hc}" stroke-width="2.8" fill="none" stroke-linecap="round"/>` : `<path d="M45 46 q6 -3 11 0 M64 46 q6 -3 11 0" stroke="${hc}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
    const face = `<rect x="52" y="72" width="16" height="17" rx="5" fill="${skin}"/><ellipse cx="38" cy="56" rx="4" ry="6" fill="${skin}"/><ellipse cx="82" cy="56" rx="4" ry="6" fill="${skin}"/><ellipse cx="60" cy="54" rx="22" ry="26" fill="${skin}"/>${hairPaths[hair] || ''}${brows}<ellipse cx="51" cy="54" rx="2.3" ry="2.6" fill="#1f2937"/><ellipse cx="69" cy="54" rx="2.3" ry="2.6" fill="#1f2937"/><path d="M60 56 Q57 65 60 66 Q62 66 63 64" stroke="#0003" stroke-width="1.6" fill="none"/>${beards[beard] || ''}${mouth}${specs}`;
    if (headOnly) return `<svg viewBox="26 14 68 78">${backHair}${face}</svg>`;
    return `<svg viewBox="0 0 120 120" class="portrait" role="img" aria-label="Manager portrait"><defs><clipPath id="${clip}"><circle cx="60" cy="60" r="60"/></clipPath></defs><g clip-path="url(#${clip})"><rect width="120" height="120" fill="${bg}"/><circle cx="60" cy="60" r="44" fill="#ffffff0d"/>${backHair}${body}<rect x="52" y="72" width="16" height="17" rx="5" fill="${skin}"/><ellipse cx="38" cy="56" rx="4" ry="6" fill="${skin}"/><ellipse cx="82" cy="56" rx="4" ry="6" fill="${skin}"/><ellipse cx="60" cy="54" rx="22" ry="26" fill="${skin}"/>${hairPaths[hair] || ''}${brows}<ellipse cx="51" cy="54" rx="2.3" ry="2.6" fill="#1f2937"/><ellipse cx="69" cy="54" rx="2.3" ry="2.6" fill="#1f2937"/><path d="M60 56 Q57 65 60 66 Q62 66 63 64" stroke="#0003" stroke-width="1.6" fill="none"/>${beards[beard] || ''}${mouth}${specs}</g></svg>`;
  }
  const portrait = (look, bg, cls = '') => h('span', { class: 'portrait-wrap ' + cls, html: portraitSvg(look, bg) });
  const randomLook = () => Object.fromEntries(Object.entries(D.LOOK).map(([k, arr]) => [k, Math.floor(rnd() * arr.length)]));

  // ---------- Badges ----------
  function shield(club, size = 44) {
    const ink = lum(club.p) > 0.45 ? '#0b1220' : '#ffffff';
    const span = h('span', { class: 'shield', style: `width:${size}px;height:${size * 1.15}px`, 'aria-hidden': 'true' });
    span.innerHTML = shieldSvg(club, ink);
    return span;
  }
  function shieldSvg(club, ink = lum(club.p) > 0.45 ? '#0b1220' : '#ffffff') {
    return `<svg viewBox="0 0 40 46"><path d="M20 1.5 37 7v15c0 11-7.6 18.6-17 22.5C10.6 40.6 3 33 3 22V7z" fill="${club.p}" stroke="${club.s}" stroke-width="2.4"/><path d="M20 4.5V43" stroke="${club.s}" stroke-width="5" opacity=".28"/><text x="20" y="27" text-anchor="middle" font-size="${club.short.length > 3 ? 9 : 11}" font-weight="900" fill="${ink}" font-family="system-ui,sans-serif">${club.short}</text></svg>`;
  }
  function miniPitch(formation, color = '#e2e8f0', accent = '#0b1220') {
    const pts = D.FORMATIONS[formation] || D.FORMATIONS['4-3-3'];
    return h('div', { class: 'mini-pitch-wrap', html: `<svg viewBox="0 0 100 130" class="mini-pitch" aria-label="${formation} formation"><rect x="2" y="2" width="96" height="126" rx="3" class="mp-grass"/><g class="mp-lines"><rect x="2" y="2" width="96" height="126" rx="3"/><line x1="2" y1="65" x2="98" y2="65"/><circle cx="50" cy="65" r="11"/><rect x="25" y="2" width="50" height="17"/><rect x="25" y="111" width="50" height="17"/></g>${pts.map((p, i) => `<circle cx="${p.x * 100}" cy="${p.y * 126 + 2}" r="4.6" fill="${i === 0 ? '#f59e0b' : color}" stroke="${accent}" stroke-width="1.4"/>`).join('')}</svg>` });
  }

  // ---------- Tactics identity ----------
  function coherence(phil, tactics) { const ideal = D.IDEAL[phil]; return Object.keys(ideal).filter(k => ideal[k] === tactics[k]).length; }

  // ---------- State ----------
  let S = null;
  let busy = false;
  const save = () => S && store.set(S.online ? onlineKey() : SAVE_KEY, S);
  // Each save deals the five styles out to the clubs afresh, so no style is stuck with a luckier set of clubs.
  const club = id => { const b = clubBase(id); const o = { ...b, ...(S.clubs[id] || {}) }; if (S.styleMap && !S.online && b && !b.own && !(S.clubs[id] && S.clubs[id].profile)) o.profile = S.styleMap[b.profile] || o.profile; return o; };
  // Online, every field carries its own turn stamp, so two players changing different things about one club (a promotion here, a sale there) both stick.
  const setClub = (id, patch) => { const o = S.clubs[id] || {}; const n = { ...o, ...patch };
    if (S.online) { const st = S.rows.length + 1; n._t = st; n._f = { ...(o._f || {}) }; Object.keys(patch).forEach(k => { n._f[k] = st; }); }
    S.clubs[id] = n; };
  const league = c => D.LEAGUES[c.league];
  const has = t => S.mgr.traits.includes(t);
  const lastName = () => S.mgr.last;

  // How much a league's results count for your reputation (the top five near 1, League Two about a quarter).
  const prestige = L => clamp((L.hi - 40) / 50, 0.25, 1.05);
  // Gains get harder only near the very top, so a true legend can still reach the 90s.
  const softGain = x => (x > 0 && S.mgr.rep > BAL.repEasy ? x * clamp((99 - S.mgr.rep) / BAL.repCap, 0.1, 1) : x);
  // Two jobs at once: a national team on the side costs your club side a little form, for as long as you hold both.
  const ntDuty = () => !!(S.nt && S.job && S.job.role === 'head');
  const formNow = () => S.form - (ntDuty() ? BAL.ntForm : 0);
  const addRep = x => { S.mgr.rep = clamp(S.mgr.rep + softGain(x), 20, 99); S.mgr.peak = Math.max(S.mgr.peak, S.mgr.rep); };
  // A country's top flight: the national cup is judged against it, not your own division.
  const topFlight = country => Object.values(D.LEAGUES).filter(x => x.c === country && !x.up).sort((a, b) => b.hi - a.hi)[0];
  // League prestige: how much winning there means, set by hand (the Premier League 1, La Liga just behind, then Serie A,
  // the Bundesliga and Ligue 1). Leagues not listed fall back to their level.
  const LEAGUE_PRESTIGE = { ENG1: 1, ESP1: 0.95, ITA1: 0.85, GER1: 0.8, FRA1: 0.7, POR1: 0.5, BRA1: 0.5, NED1: 0.48, ARG1: 0.45, TUR1: 0.38, BEL1: 0.35, KSA1: 0.32, MEX1: 0.32, SCO1: 0.3, USA1: 0.3,
    GRE1: 0.28, AUT1: 0.26, SUI1: 0.25, DEN1: 0.25, CZE1: 0.25, CRO1: 0.25, COL1: 0.25, JPN1: 0.25, UKR1: 0.24, SRB1: 0.22, POL1: 0.22, URU1: 0.22, ECU1: 0.22, NOR1: 0.2, SWE1: 0.2, CHI1: 0.2, KOR1: 0.2, EGY1: 0.2, MAR1: 0.2, AUS1: 0.15,
    ENG2: 0.3, GER2: 0.22, ESP2: 0.2, ITA2: 0.2, FRA2: 0.15, BRA2: 0.15, ENG3: 0.12, GER3: 0.08, ESP3: 0.07, ITA3: 0.07, FRA3: 0.06, ENG4: 0.06 };
  const lgPrestige = L => { if (!L) return 0.3; const k = Object.keys(D.LEAGUES).find(x => D.LEAGUES[x] === L); const wm = (S && S.world && S.world.lg[k]) || 1; return (LEAGUE_PRESTIGE[k] != null ? LEAGUE_PRESTIGE[k] : clamp((L.hi - 45) / 70, 0.05, 0.4)) * wm; }; // a random world can boom or sink a league
  // International tournaments: the World Cup, then the Euros and the Copa América, then the other regional cups.
  const WORLD_PTS = { 'World Cup': [35, 10], 'European Championship': [22, 6.5], 'Copa América': [20, 6] };
  const worldOf = name => WORLD_PTS[name] || [10, 3.5];
  // Trophy points: what a trophy is worth. Premier League 20, La Liga 19, Serie A 17, Bundesliga 16, Ligue 1 14, Eredivisie 10,
  // Championship 6, League Two 1. Champions League 30, World Cup 35. Domestic cups about a third of their top flight.
  const leagueKeyOf = t => (D.LEAGUES[t.league] ? t.league : t.clubId && clubBase(t.clubId) ? clubBase(t.clubId).league : t.type === 'league' ? Object.keys(D.LEAGUES).find(k => D.LEAGUES[k].name === t.name) : null);
  const leaguePts = L => (L ? Math.max(1, Math.round(20 * lgPrestige(L))) : 4);
  function trophyPts(t) {
    const L = D.LEAGUES[leagueKeyOf(t)] || null;
    const country = t.country || (L && L.c) || (t.type === 'cup' ? Object.keys(A.CUPS).find(k => A.CUPS[k] === t.name) : null);
    switch (t.type) {
      case 'league': return leaguePts(L);
      case 'cup': return Math.max(1, Math.round(20 * lgPrestige((country && topFlight(country)) || L) * 0.35));
      case 'continental': return /Libertadores/.test(t.name || '') || A.isSouth(country) ? 18 : 30;
      case 'shield': return /Sudamericana/.test(t.name || '') || A.isSouth(country) ? 6 : 10;
      case 'playoff': return L && L.up && D.LEAGUES[L.up].top ? 3 : 1;
      case 'world': return worldOf(t.name)[0];
      default: return 1;
    }
  }
  const trophyTotal = list => (list || []).reduce((a, t) => a + trophyPts(t), 0);
  // Who won the rivalry: peak REP plus trophy points (a big title is worth a few points of REP).
  const rivalryScore = (peak, list, over = 0) => (peak || 0) + (trophyTotal(list) + (over || 0)) * 0.2;
  // Overachievement: finishing above the board's target counts like trophy points, so a Leeds side tipped 17th that finishes 2nd is rewarded.
  const overPts = (L, exp, rank) => { const gap = Math.round(exp) - rank; return gap > 0 ? Math.round(Math.min(BAL.over.cap, gap * BAL.over.per) * lgPrestige(L) * 10) / 10 : 0; };
  const overTotal = () => Math.round(S.over || 0);
  // ---------- World seed ----------
  // An optional random world: a seed reshuffles the pecking order and deals out storylines (fallen giants, takeovers,
  // crises, booming leagues...) that change what each job means. The same seed always builds the same world.
  // Everything goes through the club's base level, so squads drift toward the seeded level, not the real-life one.
  const WORLD_WORDS = ['ROSSO', 'NORTE', 'FERRO', 'AZUL', 'VERDE', 'LUNA', 'SOLE', 'NEGRO', 'BLANCO', 'ORO', 'PIETRA', 'FIUME', 'TORRE', 'VENTO', 'FUEGO', 'MARE', 'STELLA', 'NEVE', 'TUONO', 'ALBA'];
  const worldCode = (r = Math.random) => `${WORLD_WORDS[Math.floor(r() * WORLD_WORDS.length)]}-${String(Math.floor(r() * 10000)).padStart(4, '0')}`;
  const normSeed = s => String(s || '').trim().toUpperCase().replace(/\s+/g, '-').replace(/[^A-Z0-9-]/g, '').slice(0, 20);
  // Each storyline: who it can land on, what it does to the club, and what it means if you manage there.
  // grow: change to the club's level each season between from and to (world seasons). bud: budget multiplier. pat: how fast the board loses patience (1 normal, 2 twice as fast).
  const STORY = {
    fallen:   { icon: '🏚️', name: 'Fallen giant', tone: '#f97316', fx: 'fall' },
    takeover: { icon: '💰', name: 'Takeover', tone: '#eab308', fx: 'coins', bud: 1.6, pat: 1.6 },
    crisis:   { icon: '📉', name: 'Financial crisis', tone: '#ef4444', fx: 'crash' },
    sleeping: { icon: '😴', name: 'Sleeping giant', tone: '#818cf8', fx: 'zzz', bud: 1.5 },
    academy:  { icon: '🌱', name: 'Golden generation', tone: '#22c55e', fx: 'sprout' },
    over:     { icon: '🚀', name: 'Overachievers', tone: '#38bdf8', fx: 'rocket' },
    ageing:   { icon: '⏳', name: 'Ageing squad', tone: '#a8a29e', fx: 'hourglass' },
    derby:    { icon: '⚔️', name: 'Bitter derby', tone: '#f43f5e', fx: 'clash' },
    sacker:   { icon: '🪓', name: 'Sacking machine', tone: '#dc2626', fx: 'axe', bud: 1.25, pat: 2 },
    loyal:    { icon: '💙', name: 'Loyal club', tone: '#3b82f6', fx: 'heart', bud: 0.75 },
    deduction:{ icon: '⛔', name: 'Points deduction', tone: '#e11d48', fx: 'stamp' },
    stadium:  { icon: '🏗️', name: 'New stadium', tone: '#f59e0b', fx: 'crane' },
    boom:     { icon: '🌍', name: 'League boom', tone: '#14b8a6', fx: 'globe' },
    decline:  { icon: '🥀', name: 'League in decline', tone: '#94a3b8', fx: 'wilt' },
    dynasty:  { icon: '👑', name: 'Dynasty', tone: '#fbbf24', fx: 'crown' },
    open:     { icon: '⚖️', name: 'Open era', tone: '#a78bfa', fx: 'scales' },
    natgen:   { icon: '🌟', name: 'Golden generation', tone: '#facc15', fx: 'flag' },
    wonderkid:{ icon: '💎', name: 'Wonderkid', tone: '#22d3ee', fx: 'gem' },
    cursed:   { icon: '🐈‍⬛', name: 'Cursed club', tone: '#a855f7', fx: 'curse' },
    ultras:   { icon: '🔥', name: 'Ultras', tone: '#fb923c', fx: 'flare', pat: 1.3 },
    project:  { icon: '🧱', name: 'Rising project', tone: '#10b981', fx: 'ladder', bud: 1.35 },
    faded:    { icon: '🕰️', name: 'Faded giant', tone: '#c084fc', fx: 'ruin', bud: 1.2 },
    legacy:   { icon: '🗿', name: 'Your legacy', tone: '#d97706', fx: 'statue' },
  };
  // Your mark on the world: what you did at a club, remembered for the rest of the career. Higher in the list wins.
  const LEGACY = {
    cursebreak: ['🐈‍⬛', 'Curse-breaker', 'broke the curse'], saviour: ['🏚️', 'Saviour', 'brought them back from the dead'], architect: ['🧱', 'Architect', 'took them to the top flight'],
    restored: ['🕰️', 'Restorer', 'made them a giant again'], dynastybreak: ['👑', 'Dynasty-breaker', 'ended the dynasty'], delivered: ['💰', 'Delivered the dream', 'delivered everything the new owners asked for'],
    escape: ['⛔', 'Great escape', 'kept them up against all odds'], ultrashero: ['🔥', "The ultras' hero", 'won the ultras a trophy'], derbyking: ['⚔️', 'Derby king', 'owned the derby'], champion: ['🏆', 'Champion', 'won them the league'],
  };
  const LEG_ORDER = Object.keys(LEGACY);
  const legacyOf = id => (S && S.world && S.world.legacy ? S.world.legacy[id] || null : null);
  const storyOf = id => (S && S.world && id ? S.world.tags[id] || null : null);
  const worldY = () => (S && S.world ? S.world.y : 0);
  // How the world bends a club's budget this season.
  function worldBudget(c) {
    const w = S && S.world; if (!w || !c) return 1;
    let m = w.lg[c.league] && w.lg[c.league] > 1 ? 1.3 : 1;
    const t = storyOf(c.id); if (!t) return m;
    if (t.k === 'stadium') return m * (worldY() - t.from < 2 ? 0.8 : 1.5);
    if (t.k === 'wonderkid') return m * (t.sold ? 1.4 : 1);
    return m * (STORY[t.k].bud || 1);
  }
  // Points deductions hit the first season of the storyline: ten points is about three goals of strength over a season.
  const worldPenalty = c => { const t = storyOf(c.id); return t && t.k === 'deduction' && worldY() === t.from ? 3.2 : 0; };
  // Your own club's squad, season by season: an academy keeps producing, a club in crisis keeps selling.
  const worldGrowth = c => { const t = storyOf(c.id); return !t ? 0 : t.k === 'academy' ? 0.7 : t.k === 'crisis' && worldY() - t.from < 4 ? -1 : 0; };
  function addBase(id, d) {
    const w = S.world; w.base[id] = Math.round(((w.base[id] || 0) + d) * 10) / 10; w.ver += 1;
    const p = S.clubs[id]; if (p && p.q != null && !(S.job && S.job.clubId === id)) p.q = clamp(p.q + d, 35, 96); // clubs with their own record move too
  }
  function makeWorld(code) {
    const r = seeded('world|' + code); const g = seededGauss('world|' + code + '|g');
    const pickR = arr => arr[Math.floor(r() * arr.length)];
    const shuffle = arr => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const w = { seed: code, ver: 1, y: 0, base: {}, tags: {}, lg: {}, items: [], shocks: [], breaking: [], nat: null, moves: {} };
    // 1. The pecking order: every club moves a little.
    D.CLUBS.forEach(c => { w.base[c.id] = clamp(Math.round(g() * 1.8 * 10) / 10, -4, 4); });
    const q = c => c.q + (w.base[c.id] || 0); const L = c => D.LEAGUES[c.league];
    const used = new Set(); const take = (c, tag) => { used.add(c.id); w.tags[c.id] = { from: 0, ...tag }; };
    const free = f => shuffle(D.CLUBS.filter(c => !used.has(c.id) && f(c)));
    const has = k => !!D.LEAGUES[k];
    // 2. One or two world twists.
    const twists = shuffle(['boom', 'decline', r() < 0.5 ? 'dynasty' : 'open', 'natgen']).slice(0, r() < 0.5 ? 1 : 2);
    twists.forEach(k => {
      if (k === 'boom') { const lk = pickR(['KSA1', 'USA1', 'TUR1', 'POR1', 'NED1', 'BRA1', 'MEX1'].filter(has)); if (!lk) return; w.lg[lk] = 1.45; D.CLUBS.filter(c => c.league === lk).forEach(c => { w.base[c.id] += 3; }); w.items.push({ k, league: lk }); }
      if (k === 'decline') { const lk = pickR(['ITA1', 'GER1', 'FRA1', 'ESP1'].filter(has)); if (!lk) return; w.lg[lk] = 0.82; D.CLUBS.filter(c => c.league === lk).forEach(c => { w.base[c.id] -= 2; }); w.items.push({ k, league: lk }); }
      if (k === 'dynasty') { const lk = pickR(['ENG1', 'ESP1', 'GER1', 'ITA1', 'FRA1'].filter(has)); const top = D.CLUBS.filter(c => c.league === lk).sort((a, b) => q(b) - q(a))[0]; if (!top) return; w.base[top.id] += 4; take(top, { k }); w.items.push({ k, clubId: top.id, league: lk }); }
      if (k === 'open') { D.CLUBS.filter(c => L(c).top && q(c) > 83).forEach(c => { w.base[c.id] -= (q(c) - 83) * 0.6; }); w.items.push({ k }); }
      if (k === 'natgen') { const n = pickR(D.NATIONS.filter(x => x.q >= 70 && x.q <= 84)); if (!n) return; w.nat = n.code; w.items.push({ k, nat: n.code }); }
    });
    // 3. Five or six club storylines.
    const PICKS = {
      fallen: () => free(c => L(c).top && L(c).down && q(c) >= 72 && q(c) <= 84)[0],
      takeover: () => free(c => (L(c).top && q(c) >= 58 && q(c) <= 71) || (L(c).up && L(c).down && q(c) >= 55))[0],
      crisis: () => free(c => L(c).top && q(c) >= 80)[0],
      sleeping: () => free(c => !L(c).top && L(c).up && q(c) >= 44 && q(c) <= 64)[0],
      academy: () => free(c => q(c) >= 60 && q(c) <= 82)[0],
      over: () => free(c => L(c).top && q(c) >= 62 && q(c) <= 72)[0],
      ageing: () => free(c => L(c).top && q(c) >= 82)[0],
      derby: () => { const a = free(c => L(c).top && q(c) >= 62)[0]; if (!a) return null; const b = free(c => c.league === a.league && c.id !== a.id && Math.abs(q(c) - q(a)) <= 8)[0]; return b ? [a, b] : null; },
      sacker: () => free(c => q(c) >= 70)[0],
      loyal: () => free(c => q(c) >= 55 && q(c) <= 72)[0],
      deduction: () => free(c => L(c).down && q(c) >= 58 && q(c) <= 76)[0],
      stadium: () => free(c => q(c) >= 58 && q(c) <= 78)[0],
      wonderkid: () => free(c => q(c) >= 58 && q(c) <= 78)[0],
      cursed: () => free(c => L(c).top && q(c) >= 76 && q(c) <= 85)[0],
      ultras: () => free(c => q(c) >= 60 && q(c) <= 80)[0],
      project: () => free(c => !L(c).top && L(c).up && q(c) >= 40 && q(c) <= 58)[0],
      faded: () => free(c => L(c).top && q(c) >= 74 && q(c) <= 82)[0],
    };
    const n = 5 + Math.floor(r() * 3);
    for (const k of shuffle(Object.keys(PICKS))) {
      if (w.items.filter(x => STORY[x.k] && !['boom', 'decline', 'dynasty', 'open', 'natgen'].includes(x.k)).length >= n) break;
      const c = PICKS[k](); if (!c) continue;
      if (k === 'derby') { take(c[0], { k, mate: c[1].id }); take(c[1], { k, mate: c[0].id }); w.items.push({ k, clubId: c[0].id, mate: c[1].id }); continue; }
      const base0 = q(c); const tag = { k };
      if (k === 'fallen') { const dn = D.LEAGUES[L(c).down]; w.moves[c.id] = { league: L(c).down, q: dn.hi - 1, st: dn.hi + 2 }; }
      if (k === 'takeover') Object.assign(tag, { grow: 1.8, to: 4 });
      if (k === 'crisis') { Object.assign(tag, { grow: -1.3, to: 3 }); w.moves[c.id] = { st: base0 - 6 }; }
      if (k === 'academy') Object.assign(tag, { grow: 0.4, to: 5 });
      if (k === 'over') { w.base[c.id] += 5; w.moves[c.id] = { st: base0 }; Object.assign(tag, { grow: -1, to: 4 }); }
      if (k === 'ageing') { w.base[c.id] += 2; Object.assign(tag, { grow: -1.2, to: 5 }); }
      if (k === 'stadium') Object.assign(tag, { grow: 0.6, from: 0, gFrom: 2, to: 6 });
      if (k === 'wonderkid') { w.base[c.id] += 3; tag.sellAt = 3; }
      if (k === 'project') Object.assign(tag, { grow: 1.5, to: 6 });
      if (k === 'faded') { w.base[c.id] -= 4; w.moves[c.id] = { st: base0 - 6 }; Object.assign(tag, { grow: 1.1, to: 4 }); }
      take(c, tag); w.items.push({ k, clubId: c.id });
    }
    // 4. One or two shocks later in the career.
    const SH = shuffle(['takeover', 'collapse', 'homecoming', 'hype', 'scandal', 'wonder', 'deduction', 'yours', 'exodus']);
    w.shocks.push({ at: 5 + Math.floor(r() * 4), kind: SH[0] }); if (r() < 0.6) w.shocks.push({ at: 11 + Math.floor(r() * 5), kind: SH[1] }); if (r() < 0.4) w.shocks.push({ at: 18 + Math.floor(r() * 5), kind: SH[2] });
    w.name = worldTitle(w, w.items[0]);
    return w;
  }
  // Apply the moves that need a club record (relegations, expectations). Called once the save exists.
  function applyWorld() { const w = S.world; Object.entries(w.moves || {}).forEach(([id, m]) => setClub(id, m)); w.moves = {}; }
  const lgName = k => (D.LEAGUES[k] ? D.LEAGUES[k].name : '');
  // English puts 'the' before some league names and not others: the Premier League, the Bundesliga, but La Liga, Serie A, MLS.
  const theLg = (n, cap) => (/League|Lig$|Eredivisie|Bundesliga/.test(n || '') ? (cap ? 'The ' : 'the ') : '') + (n || '');
  // Headline, story and what it means for you, for the briefing and the offer cards.
  function storyText(it) {
    const c = it.clubId ? club(it.clubId) : null; const m = it.mate ? club(it.mate) : null; const Ln = c ? league(c).name : lgName(it.league);
    const nat = it.nat ? nationBy(it.nat) : null;
    if (it.k === 'legacy') { const l = legacyOf(it.clubId) || {}; const yrs = Math.max(1, worldY() - (l.y || 0)); return [`${c && c.name} unveil a statue of you`, `${yrs} years after you ${(LEGACY[l.k] || LEGACY.champion)[2]}, they have never forgotten. ${fullName()}, in bronze, outside the ground.`, 'Go back there one day and the board starts with +15 trust.']; }
    if (it.shock === 'scandal') return [`${c && c.name} thrown out`, `Relegated by the league after a match-fixing scandal. They start again in ${theLg(Ln)}.`, 'Win promotion within two seasons: +5 REP. Miss it and the board turns on you.'];
    if (it.shock === 'sold') return [`${c && c.name} sell their wonderkid`, 'A world-record fee. The boy is gone.', 'The squad drops now, but the budget there is ×1.4 from here on.'];
    if (it.shock === 'yours') return [`${c && c.name} have been bought`, 'Your club has new owners. They want the top four within three years, and they will not wait.', 'Budget ×1.6 from now on, but the board loses patience fast. Deliver, or you are out.'];
    return ({
      fallen: [`${c && c.name} have fallen`, `Relegated last May. A giant in ${theLg(Ln)}, with a furious fanbase.`, 'Win promotion within two seasons: +5 REP. Miss it and the board turns on you.'],
      takeover: [`${c && c.name} have been bought`, 'New owners with bottomless pockets. They want the top four within three years.', 'Budget ×1.6, but the board loses patience fast. Top four by year three, or you are out.'],
      crisis: [`${c && c.name} are in crisis`, 'Debts have caught up with them. The best players are being sold.', 'Low expectations: top half counts as a triumph. The squad gets weaker every summer.'],
      sleeping: [`${c && c.name}: the sleeping giant`, `A huge crowd stuck in ${theLg(Ln)}. Years without a good team.`, 'A bigger budget than the division, and +3 REP for every promotion.'],
      academy: [`${c && c.name}'s golden generation`, 'Their academy has produced its best crop in decades.', 'The squad improves faster every season you stay.'],
      over: [`${c && c.name} are flying`, 'A small club with a squad far better than its name. It will not last.', 'Low expectations now, but the squad fades every year.'],
      ageing: [`${c && c.name} are getting old`, 'Champions-level today, but half the squad is over thirty.', 'Strong now, weaker every season unless results keep coming.'],
      derby: [`${c && c.name} vs ${m && m.name}`, 'The fiercest derby in the game. Neither side forgives a defeat.', 'Finish above them: +REP and board trust. Below them: the board is furious.'],
      sacker: [`${c && c.name}: the sacking machine`, 'Eleven managers in ten years. The owner has no patience at all.', 'A bigger budget, but the board turns on you twice as fast.'],
      loyal: [`${c && c.name} never sack anyone`, 'Same board, same values, for fifty years.', 'You can never be sacked there, but the budget is small.'],
      deduction: [`${c && c.name} docked ten points`, 'Punished for breaking the financial rules, before a ball is kicked.', 'Survive the first season: +3 REP and the fans love you forever.'],
      stadium: [`${c && c.name} are building a new stadium`, 'Two lean years while it goes up. Then a lot more money.', 'A small budget for two seasons, then ×1.5 and a squad that grows.'],
      boom: [`${theLg(Ln, true)} boom`, 'Money is pouring in. Stars want to play there.', 'Its trophies are worth more in this world, and its clubs are stronger and richer.'],
      decline: [`${theLg(Ln, true)} in decline`, 'TV money has dried up and the stars are leaving.', 'Its trophies are worth less in this world.'],
      dynasty: [`The ${c && c.name} dynasty`, `They have won ${theLg(Ln)} for years and look unstoppable.`, 'Win that league while they are around: +3 REP.'],
      open: ['An open era', 'No superclubs this time. Every top league is a dogfight.', 'Titles are spread out: any top-six side can win.'],
      natgen: [`${nat && nat.name}'s golden generation`, 'Their best group of players ever has come through together.', 'Their national team job could win a World Cup.'],
      wonderkid: [`${c && c.name} have a wonderkid`, 'A seventeen-year-old the whole world is talking about. Every giant wants him.', 'The squad is stronger now. In year three he is sold: the squad drops, the budget jumps.'],
      cursed: [`The ${c && c.name} curse`, `Decades without a ${Ln} title. The fans say the club is cursed.`, 'Win the league there: +6 REP and you become a legend.'],
      ultras: [`${c && c.name}'s ultras`, 'The loudest, angriest fans in the country. They make and break managers.', 'Finish top four: the board loves you. Bottom half: the stands turn, and the board follows.'],
      project: [`The ${c && c.name} project`, 'A local billionaire with a ten-year plan to reach the top flight.', 'A bigger budget, a squad that grows every season, and +3 REP for every promotion.'],
      faded: [`${c && c.name} have faded`, `A giant name drifting in mid-table in ${theLg(Ln)}. The squad is a shadow of the old one.`, 'Low expectations, and the squad rebuilds every season. Top four within three seasons: +4 REP.'],
    })[it.k] || ['', '', ''];
  }
  function worldTitle(w, it) {
    if (!it) return 'A fresh world';
    const c = it.clubId ? D.CLUBS.find(x => x.id === it.clubId) : null; const Ln = lgName(it.league);
    return ({ boom: `${theLg(Ln, true)} boom`, decline: `${theLg(Ln, true)} slump`, dynasty: `The ${c && c.name} dynasty`, open: 'The open era', natgen: `The ${(nationBy(it.nat) || {}).name} generation`,
      fallen: `The fall of ${c && c.name}`, takeover: `The ${c && c.name} takeover`, crisis: `${c && c.name} in crisis`, sleeping: `${c && c.name} awaken`, academy: `${c && c.name}'s kids`,
      over: `The ${c && c.name} miracle`, ageing: `${c && c.name}'s last dance`, derby: `The ${c && c.short} derby`, sacker: `${c && c.name}'s revolving door`, loyal: `Loyal ${c && c.name}`,
      deduction: `${c && c.name}'s great escape`, stadium: `${c && c.name}'s new home`, wonderkid: `${c && c.name}'s wonderkid`, cursed: `The ${c && c.name} curse`,
      ultras: `${c && c.name}'s ultras`, project: `The ${c && c.name} project`, faded: `${c && c.name}'s faded glory` })[it.k] || 'A fresh world';
  }
  // One season of the world: storylines play out, and the scheduled shocks land.
  function worldTick() {
    const w = S && S.world; if (!w) return null;
    w.y += 1; const y = w.y; const r = seeded(`world|${w.seed}|y${y}`);
    Object.entries(w.tags).forEach(([id, t]) => {
      if (t.grow && y > (t.from + (t.gFrom || 0)) && y <= t.from + t.to) addBase(id, t.grow);
      if (t.k === 'wonderkid' && !t.sold && y >= t.from + t.sellAt) { t.sold = true; addBase(id, -3.5); w.breaking.push({ k: 'wonderkid', clubId: id, shock: 'sold' }); } // the big sale
    });
    w.shocks.filter(s => s.at === y && !s.done).forEach(s => { s.done = true; const it = fireShock(s.kind, r); if (it) { w.items.push(it); w.breaking.push(it); } });
    // Ten years on, a club you made history at puts up a statue (two at most in a career).
    const legs = Object.entries(w.legacy || {}).filter(([id, l]) => l.k !== 'hated' && clubBase(id) && !(S.job && S.job.clubId === id));
    const due = legs.filter(([, l]) => l.statue).length < 2 && legs.find(([id, l]) => !l.statue && y - l.y >= 10 && (l.k !== 'champion' || S.trophies.filter(t => t.clubId === id).length >= 3)); if (due) { due[1].statue = true; w.breaking.push({ k: 'legacy', clubId: due[0], shock: 'statue' }); }
    if (legs.length && r() < 0.3) { const [id, l] = legs[Math.floor(r() * legs.length)]; return l.statue ? `Fans still leave scarves at your statue outside ${club(id).name}.` : `At ${club(id).name} they still sing your name.`; }
    // One line of news from around the world.
    const others = Object.entries(w.tags).filter(([id, t]) => !(S.job && S.job.clubId === id) && t.k !== 'derby' && clubBase(id));
    if (!others.length) return null;
    const [id, t] = others[Math.floor(r() * others.length)]; const c = club(id); const qq = Math.round(c.q);
    return ({
      takeover: `${c.name} keep spending: the squad is up to ${qq}.`, crisis: `More sales at ${c.name}. The squad is down to ${qq}.`, fallen: `${c.name} are fighting their way back in ${theLg(league(c).name)}.`,
      sleeping: `${c.name} still drawing huge crowds in ${theLg(league(c).name)}.`, academy: `Another academy graduate breaks through at ${c.name}.`, over: `${c.name} are coming back to earth (squad ${qq}).`,
      ageing: `${c.name}'s veterans are slowing down (squad ${qq}).`, sacker: `${c.name} sack another manager.`, loyal: `${c.name}'s board backs its manager again.`, deduction: `${c.name} still feel the ten-point deduction.`,
      stadium: y - t.from < 2 ? `The cranes are still up at ${c.name}.` : `${c.name}'s new stadium is full every week.`, dynasty: `${c.name} roll on in ${theLg(league(c).name)}.`,
      wonderkid: t.sold ? `${c.name} are spending the wonderkid money.` : `${c.name}'s wonderkid scores again. The scouts keep coming.`, cursed: t.broken ? `${c.name} are still celebrating the end of the curse.` : `Another season without the title for ${c.name}. The curse lives on.`,
      ultras: `Flares and fury at ${c.name} again.`, project: `${c.name}'s project rolls on: the squad is up to ${qq}.`, faded: `${c.name} are rebuilding (squad ${qq}).`,
    })[t.k] || null;
  }
  function fireShock(kind, r) {
    // Online, both players share one world: shocks pick from the same list on both screens, so nothing depends on whose club is whose.
    const w = S.world; const shared = !!S.online; const mine = !shared && S.job ? S.job.clubId : null;
    const freeC = f => D.CLUBS.filter(c => !w.tags[c.id] && c.id !== mine && f(shared ? { ...club(c.id), q: clubBase(c.id).q } : club(c.id)));
    if (shared && (kind === 'homecoming' || kind === 'yours')) kind = 'takeover';
    const pickR = arr => arr[Math.floor(r() * arr.length)];
    if (kind === 'homecoming') {
      const old = S.stintOrder.filter(id => id !== mine && clubBase(id) && !clubBase(id).own && S.stints[id] && S.stints[id].role === 'head' && !w.tags[id]);
      if (old.length) { const id = pickR(old); w.tags[id] = { k: 'takeover', from: w.y, grow: 1.8, to: 4 }; w.callback = id; return { k: 'takeover', clubId: id, shock: 'homecoming' }; }
      kind = 'takeover';
    }
    if (kind === 'takeover') { const c = pickR(freeC(c2 => league(c2).top && c2.q >= 58 && c2.q <= 72)); if (!c) return null; w.tags[c.id] = { k: 'takeover', from: w.y, grow: 1.8, to: 4 }; return { k: 'takeover', clubId: c.id, shock: 'takeover' }; }
    if (kind === 'collapse') { const c = pickR(freeC(c2 => league(c2).top && c2.q >= 80)); if (!c) return null; addBase(c.id, -3); w.tags[c.id] = { k: 'crisis', from: w.y, grow: -1.5, to: 3 }; return { k: 'crisis', clubId: c.id, shock: 'collapse' }; }
    if (kind === 'yours') {
      const j = S.job; if (j && j.role === 'head' && clubBase(mine) && !clubBase(mine).own && !w.tags[mine]) { w.tags[mine] = { k: 'takeover', from: w.y, grow: 1.8, to: 4 }; return { k: 'takeover', clubId: mine, shock: 'yours' }; }
      kind = 'takeover';
    }
    if (kind === 'scandal') { const c = pickR(freeC(c2 => league(c2).top && league(c2).down && c2.q >= 74)); if (!c) return null; const dn = D.LEAGUES[league(c).down]; setClub(c.id, { league: league(c).down, q: dn.hi - 1, st: dn.hi + 2 }); w.tags[c.id] = { k: 'fallen', from: w.y }; return { k: 'fallen', clubId: c.id, shock: 'scandal' }; }
    if (kind === 'wonder') { const c = pickR(freeC(c2 => c2.q >= 58 && c2.q <= 78)); if (!c) return null; addBase(c.id, 3); w.tags[c.id] = { k: 'wonderkid', from: w.y, sellAt: 3 }; return { k: 'wonderkid', clubId: c.id, shock: 'wonder' }; }
    if (kind === 'deduction') { const c = pickR(freeC(c2 => league(c2).down && c2.q >= 58 && c2.q <= 78)); if (!c) return null; w.tags[c.id] = { k: 'deduction', from: w.y }; return { k: 'deduction', clubId: c.id, shock: 'deduction' }; }
    if (kind === 'exodus') { const lk = pickR(['ITA1', 'GER1', 'FRA1', 'ESP1', 'ENG1'].filter(k => D.LEAGUES[k] && !w.lg[k])); if (!lk) return null; w.lg[lk] = 0.82; D.CLUBS.filter(c => c.league === lk).forEach(c => addBase(c.id, -2)); return { k: 'decline', league: lk, shock: 'exodus' }; }
    if (kind === 'hype') { const lk = pickR(['KSA1', 'USA1', 'TUR1', 'POR1', 'NED1', 'BRA1', 'MEX1'].filter(k => D.LEAGUES[k] && !w.lg[k])); if (!lk) return null; w.lg[lk] = 1.4; D.CLUBS.filter(c => c.league === lk).forEach(c => addBase(c.id, 2.5)); return { k: 'boom', league: lk, shock: 'hype' }; }
    return null;
  }
  // What a storyline does to your season: REP and board trust, on top of the normal verdict.
  function worldSeason(c, L, rank, tags, job, eff, won = []) {
    const out = { rep: 0, trust: 0, tags: [] }; const w = S.world; if (!w) return out;
    const t = storyOf(c.id); const sn = job.seasons || 0;
    if (t) {
      if (t.k === 'fallen' && sn <= 1 && tags.includes('up')) { out.rep += 5; out.trust += 10; out.tags.push('saviour'); }
      else if (t.k === 'fallen' && sn === 1 && !tags.includes('up')) out.trust -= 15;
      if (t.k === 'sleeping' && tags.includes('up')) out.rep += 3;
      if (t.k === 'cursed' && rank === 1 && L.top && !t.broken) { t.broken = true; out.rep += 6; out.trust += 15; out.tags.push('cursebreak'); }
      if (t.k === 'ultras') {
        // The ultras remember: every trophy buys you one bad season (two at most), and they never forget a manager they turned on twice.
        if (won.length) { t.credit = Math.min(2, (t.credit || 0) + 1); out.trust += 6; out.tags.push('ultrashero'); }
        if (rank <= 4) out.trust += 8;
        else if (rank > L.size / 2) {
          if (t.credit > 0) { t.credit -= 1; out.trust += 4; out.nopat = true; out.tags.push('ultrasback'); }
          else { out.trust -= 10; out.tags.push('ultrasangry'); t.angry = (t.angry || 0) + 1; }
        }
      }
      if (t.k === 'project' && tags.includes('up')) { out.rep += 3; out.tags.push('projectup'); if (L.up && D.LEAGUES[L.up] && D.LEAGUES[L.up].top) out.tags.push('architect'); }
      if (t.k === 'faded' && L.top && rank <= 4 && sn <= 2 && !t.done) { t.done = true; out.rep += 4; out.trust += 10; out.tags.push('restored'); }
      if (t.k === 'takeover' && sn >= 2 && worldY() - t.from >= 2) { if (L.top ? rank > 4 : !tags.includes('up')) out.trust -= 20; else { out.rep += 2; if (!t.delivered) { t.delivered = true; out.tags.push('delivered'); } } }
      if (t.k === 'deduction' && worldY() === t.from && L.down && !tags.includes('down')) { out.rep += 3; out.trust += 10; out.tags.push('escape'); }
      if (t.k === 'derby' && t.mate && club(t.mate).league === c.league) {
        const theirs = club(t.mate).q + gauss() * BAL.rivalNoise;
        if (eff > theirs) { out.rep += 1.5; out.trust += 6; out.tags.push('derbywin'); t.wins = (t.wins || 0) + 1; if (t.wins === 3) out.tags.push('derbyking'); } else { out.trust -= 6; out.tags.push('derbyloss'); }
      }
    }
    if (rank === 1) { const dyn = Object.entries(w.tags).find(([id, x]) => x.k === 'dynasty' && id !== c.id && club(id).league === c.league); if (dyn) { out.rep += 3; out.tags.push('dynastybreak'); } }
    // Write it into the world's memory: the best thing you did at each club.
    w.legacy = w.legacy || {};
    const got = [...out.tags, ...(won.some(x => x.type === 'league') ? ['champion'] : [])].filter(k => LEGACY[k]).sort((a, b) => LEG_ORDER.indexOf(a) - LEG_ORDER.indexOf(b))[0];
    const had = w.legacy[c.id];
    if (got && (!had || had.k === 'hated' || LEG_ORDER.indexOf(got) < LEG_ORDER.indexOf(had.k))) w.legacy[c.id] = { k: got, y: w.y, age: S.mgr.age, ...(had && had.statue ? { statue: true } : {}) };
    else if (!had && t && t.k === 'ultras' && t.angry >= 2) w.legacy[c.id] = { k: 'hated', y: w.y };
    return out;
  }
  // Leagues are played against the real clubs in them. Where fewer clubs are listed than the league
  // holds, unnamed sides fill the gaps from the bottom half of the league's range.
  let BY_LEAGUE = null;
  function leagueRivals(c) {
    if (!BY_LEAGUE) { BY_LEAGUE = {}; D.CLUBS.forEach(x => (BY_LEAGUE[x.league] = BY_LEAGUE[x.league] || []).push(x.id)); }
    const key = c.league; const L = D.LEAGUES[key];
    const ids = new Set(BY_LEAGUE[key] || []);
    Object.entries(S.clubs).forEach(([id, p]) => { if (p.league) { if (p.league === key) ids.add(id); else ids.delete(id); } });
    ids.delete(c.id);
    let qs = [...ids].map(id => (S.clubs[id] && S.clubs[id].q != null ? S.clubs[id].q : clubBase(id).q));
    if (qs.length > L.size - 1) qs = qs.sort((a, b) => b - a).slice(0, L.size - 1);
    for (let k = 0; qs.length < L.size - 1; k++) qs.push(L.lo + (k % 7) / 6 * (L.hi - L.lo) * 0.55);
    return qs;
  }
  // Online: the league as both players see it. The other player's club is left out (they bring their own strength), and the list is sorted so both sides draw in the same order.
  function sharedRivals(c, otherId) {
    if (!BY_LEAGUE) leagueRivals(c);
    const key = c.league; const L = D.LEAGUES[key]; const ids = new Set(BY_LEAGUE[key] || []);
    Object.entries(S.clubs).forEach(([id, p]) => { if (p.league) { if (p.league === key) ids.add(id); else ids.delete(id); } });
    ids.delete(c.id); if (otherId) ids.delete(otherId);
    const n = L.size - 1 - (otherId ? 1 : 0);
    const qs = [...ids].filter(id => clubBase(id)).map(id => club(id).q).sort((a, b) => b - a).slice(0, n);
    for (let k = 0; qs.length < n; k++) qs.push(L.lo + (k % 7) / 6 * (L.hi - L.lo) * 0.55);
    return qs;
  }
  // Online: only one of you can go up through the same play-off final.
  function losePlayoffFinal(po) {
    for (let r = po.rounds.length - 1; r >= 0; r--) {
      const tie = po.rounds[r].ties.find(t => (t.a && t.a.me) || (t.b && t.b.me)); if (!tie) continue;
      if (tie[tie.w] && tie[tie.w].me) {
        tie.w = tie.w === 'a' ? 'b' : 'a'; tie.legs = tie.legs.map(([x, y]) => [y, x]); tie.seed = false;
        const ga = tie.legs.reduce((a, l) => a + l[0], 0), gb = tie.legs.reduce((a, l) => a + l[1], 0); if (ga === gb) tie.pens = true;
      }
      break;
    }
    po.won = false;
  }
  const GRADES = [[6, 'A+'], [4, 'A'], [2.5, 'A-'], [1.5, 'B+'], [0.5, 'B'], [-1, 'B-'], [-2, 'C+'], [-3, 'C'], [-4, 'C-'], [-5.5, 'D'], [-Infinity, 'F']]; // one place short of the target is still a B-
  const gradeOf = v => GRADES.find(([t]) => v >= t)[1];
  const gradeTone = g => (g[0] === 'A' ? 'ga' : g[0] === 'B' ? 'gb' : g[0] === 'C' ? 'gc' : 'gd');
  const boardMood = g => ({ A: 'The board is delighted.', B: 'The board is satisfied.', C: 'The board is concerned.', D: 'The board is furious.', F: 'The board is furious.' })[g[0]];
  // Stature: what the board thinks the club is. It trails the squad, so new signings or a fresh promotion
  // raise the squad first and the expectations a few seasons later (and a fallen giant still expects a lot).
  const stature = c => (c.st != null ? c.st : c.q);
  function expectedRank(c) {
    const rivals = leagueRivals(c); const s = stature(c);
    return 1 + rivals.filter(q => q > s + 0.5).length + rivals.filter(q => Math.abs(q - s) <= 0.5).length / 2;
  }
  function expectationLabel(c) {
    const L = league(c); const r = Math.round(expectedRank(c));
    if (r <= 1.5) return 'Win the league'; if (r <= 4) return 'Top four'; if (L.up && r <= 6) return 'Promotion push'; if (L.top && r <= 7) return 'Qualify for Europe';
    if (r <= L.size * 0.45) return 'Top half'; if (L.down && r >= L.size - 5) return 'Avoid relegation'; return 'Mid-table';
  }
  function fitOf(c) {
    const phil = D.PHILOSOPHIES[S.mgr.phil]; const ideal = D.IDEAL[c.profile];
    let f = (c.profile === S.mgr.phil ? BAL.styleFit : 0) + (phil.likes.includes(S.mgr.formation) ? 1 : -1);
    Object.keys(ideal).forEach(k => { const d = Math.abs(ideal[k] - S.mgr.tactics[k]); f += d === 0 ? 0.3 : d === 2 ? -0.3 : 0; });
    return f;
  }
  // Squads have a strongest and weakest unit; formations lean on DEF, MID or ATT.
  // How each formation splits its ten outfield players. Players behind a lone striker in a 3-4-2-1 count as attackers.
  const SHAPES = { '3-4-2-1': { def: 3, mid: 4, att: 3 }, '4-2-2-2': { def: 4, mid: 2, att: 4 } };
  const shapeOf = f => SHAPES[f] || (n => ({ def: n[0], att: n[n.length - 1], mid: n.slice(1, -1).reduce((a, b) => a + b, 0) }))(f.split('-').map(Number));
  // Team strength for a formation: each unit's quality plus how well it is covered (fewer defenders = a leakier defence).
  // Lean into the strongest unit, but lopsided shapes carry risk.
  function unitStrength(u, sh) { const av = shapeAvg(); return ['def', 'mid', 'att'].reduce((a, k) => { const d = sh[k] - av[k]; return a + u[k] * d * BAL.shapeLean - d * d * BAL.shapeRisk; }, 0); }
  let SHAPE_AVG = null;
  function shapeAvg() { if (!SHAPE_AVG) { const ks = Object.keys(D.FORMATIONS).map(shapeOf); SHAPE_AVG = { def: 0, mid: 0, att: 0 }; ks.forEach(x => Object.keys(SHAPE_AVG).forEach(k => { SHAPE_AVG[k] += x[k] / ks.length; })); } return SHAPE_AVG; }
  const hashStr = str => { let x = 7; for (const ch of str) x = (x * 31 + ch.charCodeAt(0)) % 100003; return x; };
  function unitsOf(c) {
    const r = k => ((hashStr(c.name + k) % 1000) / 1000 - 0.5) * 9;
    const tilt = { defensive: [1, 0, 0], counter: [0, 0.5, 1], possession: [0, 1, 0], press: [0, 0.5, 0.5], direct: [0, -0.5, 1.5] }[c.profile] || [0, 0, 0];
    const d = r('d') + tilt[0], m = r('m') + tilt[1], a = r('a') + tilt[2]; const avg = (d + m + a) / 3;
    // Signings and sales shift the balance of the squad, not its level: the squad rating is the level, and the units
    // only say where it is stronger or weaker. Signing for every unit lifts the squad, not all three units above it.
    const b = c.u || {}; const bu = ['def', 'mid', 'att'].map(k => b[k] || 0); const bm = (bu[0] + bu[1] + bu[2]) / 3; const lean = i => clamp(bu[i] - bm, -5, 5);
    return { def: d - avg + lean(0), mid: m - avg + lean(1), att: a - avg + lean(2) };
  }
  // Extra match strength from a formation that plays to the squad's strengths (about ±2).
  function shapeBonus(c, f = S.mgr.formation) {
    const u = unitsOf(c), sh = shapeOf(f), av = shapeAvg();
    const team = f2 => unitStrength(u, shapeOf(f2)); const all = Object.keys(D.FORMATIONS).map(team); const mean = all.reduce((a, b) => a + b, 0) / all.length;
    void sh; void av; return (team(f) - mean) * BAL.shapeWeight;
  }
  function unitRatings(c, f = S.mgr.formation) {
    const u = unitsOf(c), sh = shapeOf(f), av = shapeAvg();
    return ['def', 'mid', 'att'].map(k => ({ k, v: Math.round(clamp(c.q + u[k] * 1.3 + (sh[k] - av[k]) * 2, 20, 99)) }));
  }
  const bestShape = c => Object.keys(D.FORMATIONS).reduce((b, f) => (shapeBonus(c, f) > shapeBonus(c, b) ? f : b), Object.keys(D.FORMATIONS)[0]);
  const fitLabel = f => f >= 4 ? ['Perfect fit', 'good'] : f >= 2.5 ? ['Good fit', 'good'] : f >= 0.5 ? ['Workable', ''] : ['Poor fit', 'bad'];
  function wage() {
    const c = S.job ? club(S.job.clubId) : null; const base = 0.06 * Math.exp((S.mgr.rep - 40) / 9.5);
    return c ? base * (0.6 + (c.q - 40) / 60) * (S.job.role === 'assistant' ? 0.35 : 1) : base * 0.2;
  }

  // Careers started before the 2025-26 club update keep the divisions they began with.
  function keepDivisions(st) {
    if (!st || st.d25) return st;
    st.clubs = st.clubs || {};
    D.CLUBS.forEach(c => { const m = D.MOVED[c.name]; if (!m) return; const o = st.clubs[c.id] || {}; st.clubs[c.id] = { ...o, league: o.league || m[0], q: o.q != null ? o.q : m[1] }; });
    st.d25 = true; return st;
  }
  let evenStart = false; // set while building an online career
  // Seed of the week: the same world for everyone, Monday to Sunday, one attempt each.
  const WEEKLY_KEY = 'dugout:weekly-v1';
  function weekKey(d = new Date()) { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return `${t.getUTCFullYear()}-W${String(Math.ceil(((t - y0) / 864e5 + 1) / 7)).padStart(2, '0')}`; }
  const weeklySeed = (k = weekKey()) => worldCode(seeded('weekly|' + k));
  const weeklyRec = () => { const r = store.get(WEEKLY_KEY); return r && r.key === weekKey() ? r : null; };
  const weeklyDaysLeft = () => 8 - (new Date().getDay() || 7);
  // The world leaderboard: one entry per player per week, written once when the career ends.
  const playerId = () => { let id = store.get('dugout:pid'); if (!/^[a-z0-9]{12}$/.test(id || '')) { id = Array.from({ length: 12 }, () => 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 36)]).join(''); store.set('dugout:pid', id); } return id; };
  let weeklyPosting = null;
  function weeklySubmit() {
    const rec = store.get(WEEKLY_KEY); const net = NET();
    if (!rec || rec.score == null || rec.posted || !net || !net.weeklyPost) return Promise.resolve(false);
    const entry = { n: String(rec.name || 'Manager').slice(0, 40), s: clamp(Math.round(rec.score), 0, 5000), t: String(rec.title || '').slice(0, 40), f: String(rec.nat || '').slice(0, 4), pk: clamp(Math.round(rec.peak || 0), 0, 100), tr: clamp(rec.trophies || 0, 0, 300) };
    weeklyPosting = net.weeklyPost(rec.key, playerId(), entry).then(ok => { const r2 = store.get(WEEKLY_KEY); if (r2 && r2.key === rec.key) store.set(WEEKLY_KEY, { ...r2, posted: true, ok }); return ok; }).catch(() => false);
    return weeklyPosting;
  }
  // A ranked table for one week, filled in once the scores load.
  function weeklyBoardEl(week, { top = 10, title = 'World leaderboard' } = {}) {
    const me = playerId(); const body = h('div', { class: 'lb-body' }, h('p', { class: 'muted' }, 'Loading the world leaderboard…'));
    const el = h('section', { class: 'sx-card lb-card' }, h('div', { class: 'sx-head' }, h('b', {}, `🌍 ${title}`), h('small', {}, `Seed of the week ${week} · ${weeklySeed(week)}`)), body);
    const net = NET();
    (weeklyPosting || Promise.resolve()).then(() => net && net.weeklyTop ? net.weeklyTop(week) : []).then(list => {
      if (!list.length) { body.replaceChildren(h('p', { class: 'muted' }, 'No scores yet this week. Be the first.')); return; }
      const mine = list.findIndex(e => e.id === me);
      const row = (e, i) => h('div', { class: 'lb-row' + (e.id === me ? ' me' : '') + (i < 3 ? ' podium' : '') }, h('span', { class: 'lb-rank' }, i < 3 ? ['🥇', '🥈', '🥉'][i] : String(i + 1)), h('span', { class: 'lb-flag' }, e.f ? A.flag(e.f) : ''), h('div', { class: 'lb-who' }, h('b', {}, e.n + (e.id === me ? ' (you)' : '')), h('small', {}, [e.t, e.tr != null ? `${e.tr} troph${e.tr === 1 ? 'y' : 'ies'}` : '', e.pk ? `peak ${e.pk}` : ''].filter(Boolean).join(' · '))), h('b', { class: 'lb-score' }, String(e.s)));
      const rows = list.slice(0, top).map(row);
      if (mine >= top) rows.push(h('div', { class: 'lb-gap' }, '⋯'), row(list[mine], mine));
      body.replaceChildren(h('p', { class: 'lb-sum' }, mine >= 0 ? `You are ${ordinal(mine + 1)} of ${list.length}${list.length >= 200 ? '+' : ''} managers this week.` : `${list.length}${list.length >= 200 ? '+' : ''} manager${list.length === 1 ? ' has' : 's have'} played this week.`), h('div', { class: 'lb-list' }, rows));
    }).catch(() => body.replaceChildren(h('p', { class: 'muted' }, 'Could not reach the leaderboard. Check your connection and open it again.')));
    return el;
  }
  function weeklyBoardOverlay(week) {
    const ov = h('div', { class: 'lb-ov', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'World leaderboard' });
    const close = () => ov.remove();
    ov.append(h('div', { class: 'lb-box' }, weeklyBoardEl(week, { top: 50 }), h('button', { type: 'button', class: 'btn', onclick: close }, 'Close')));
    ov.addEventListener('click', e => { if (e.target === ov) close(); }); document.body.append(ov);
  }
  let worldNext; // online: the shared world (a seed both players build from), or null for the default world
  function newCareer(spec) {
    const bg = D.BACKGROUNDS[spec.bg] || D.BACKGROUNDS.journeyman;
    const startAge = clamp(spec.age || START_AGE, 30, 45);
    const rep = bg.rep;
    S = {
      v: 2, d25: true, pace: spec.pace || 'normal', k: spec.k || PACE[spec.pace || 'normal'].k, mode: spec.mode === 'simple' ? 'simple' : 'intense',
      mgr: {
        first: spec.first || '', last: spec.last || spec.name || 'Manager', nick: spec.nick || '', nation: spec.nation || 'ENG',
        phil: spec.phil || 'possession', formation: spec.formation || '4-3-3', bg: spec.bg || 'journeyman',
        tactics: { ...D.IDEAL[spec.phil || 'possession'], ...(spec.tactics || {}) }, traits: (spec.traits && spec.traits.length === 2) ? spec.traits : ['tactician', 'motivator'],
        look: spec.look || randomLook(), age: startAge, startAge, rep, peak: rep, shapes: [spec.formation || '4-3-3'],
      },
      clubs: {}, job: null, nt: null, ntDeclined: 0, form: 0,
      rows: [], ntTotals: { P: 0, W: 0, D: 0, L: 0, best: '' }, ntStints: {}, ntOrder: [], totals: { P: 0, W: 0, D: 0, L: 0 },
      trophies: [], awards: [], stints: {}, stintOrder: [], usedEvents: [], lastWasEvent: false, pending: null, done: false,
      flags: {}, sackCount: 0, promotions: 0, countries: [], newAch: [], careerAch: [], startedAt: Date.now(),
    };
    if (spec.world) { S.world = makeWorld(normSeed(spec.world) || worldCode()); WBkey = null; applyWorld(); S.worldDue = true; } // a random world, shown in a briefing before the first offers
    S.goals = pickGoals();
    { const ks = Object.keys(D.PHILOSOPHIES); const sh = ks.slice().sort(() => rnd() - 0.5); S.styleMap = Object.fromEntries(ks.map((k, i) => [k, sh[i]])); }
    S.mgr.signature = S.mgr.phil;
    // Your rival comes from your country and starts where you start; he is placed when you take your first job.
    { const rn = D.NATIONS.some(x => x.code === S.mgr.nation) ? S.mgr.nation : pick(D.NATIONS).code; S.rival = { name: squadLib().name(rn), nation: rn, look: randomLook(), rep: clamp(S.mgr.rep + gauss() * 1.5, 25, 70), talent: gauss() * 0.55, peakAge: 50 + Math.floor(rnd() * 12), peak: 0, clubId: null, role: 'head', trophies: [], news: '', last: null, path: [], seasons: [] }; S.rival.peak = S.rival.rep; }
    S.origin = spec.origin || (rnd() < 0.01 ? 'founder' : pickOrigin());
    // Online, both managers start on the same REP: your route in still shapes your offers and gift, not your standing.
    if (!(evenStart || spec.even) && S.origin === 'legend') { S.mgr.rep += 6; S.mgr.peak = S.mgr.rep; }
    if (!(evenStart || spec.even) && (S.origin === 'teacher' || S.origin === 'gamer')) { S.mgr.rep -= 6; S.mgr.peak = S.mgr.rep; }
    const gift = { analyst: 'tactician', scout: 'dealer', gamer: 'tactician', teacher: 'motivator', translator: 'media' }[S.origin];
    if (gift && !S.mgr.traits.includes(gift)) S.mgr.traits = [gift, S.mgr.traits[0]];
    S.pending = firstOffers();
    save();
  }

  // ---------- Offers ----------
  // Your nationality decides where your career starts, like a player coming through at home.
  // Nations without a league here start in the nearest football country.
  const NEAR = { WAL: 'ENG', IRL: 'ENG', CAN: 'USA', IRQ: 'KSA', NGA: 'EGY', GHA: 'EGY', SEN: 'MAR', CIV: 'MAR' };
  function homeCountries() {
    const nat = S.mgr.nation; const has = k => D.CLUBS.some(x => D.LEAGUES[x.league].c === k);
    if (has(nat)) return [nat]; if (NEAR[nat]) return [NEAR[nat]];
    const conf = A.confedOf(nat); const list = [...new Set(D.CLUBS.map(x => D.LEAGUES[x.league].c))].filter(k => A.confedOf(k) === conf);
    return list.length ? list : ['ENG'];
  }
  function homeClubs(n, lo, hi, taken = []) {
    const ks = homeCountries(); const pool = D.CLUBS.map(c => club(c.id)).filter(c => ks.includes(D.LEAGUES[c.league].c) && !taken.includes(c.id));
    let band = [], w = 0;
    while (band.length < n && w <= 40) { band = pool.filter(c => c.q >= lo - w && c.q <= hi + w / 2); w += 4; }
    band.sort(() => rnd() - 0.5);
    const out = band.slice(0, n);
    return out.length >= n ? out : [...out, ...pickClubs(n - out.length, lo, hi, null, [...taken, ...out.map(c => c.id)])];
  }
  // maxBase: skip clubs whose usual level is above this, even in a slump (a giant having a bad year still does not hire a manager it would never normally look at).
  // Offers aim near your REP: there are far more mid-table clubs than big ones, so without this a REP-75 manager mostly hears from 65s.
  function candidateClubs(lo, hi, exclude, maxBase = Infinity, aim = null) {
    const homeK = homeCountries(); const early = S.mgr.age < 48;
    const nationLeagues = Object.entries(D.LEAGUES).filter(([, L]) => homeK.includes(L.c)).map(([k]) => k);
    return D.CLUBS.filter(b => b.q <= maxBase).map(c => club(c.id)).filter(c => c.id !== exclude && c.q >= lo && c.q <= hi)
      .map(c => ({ c, w: (nationLeagues.includes(c.league) ? (early ? 1.8 : 1.15) : 1) * (c.profile === S.mgr.phil ? 1.2 : 1) * ((S.seen || []).includes(c.id) ? 0.3 : 1) * (c.q >= BAL.giantQ ? BAL.giantWeight : 1) * (storyOf(c.id) ? 1.8 : 1) * (legacyOf(c.id) && legacyOf(c.id).k !== 'hated' ? 1.5 : 1) * (aim != null ? Math.exp(-Math.pow((c.q - aim) / BAL.offerSpread, 2) / 2) : 1) * (0.4 + rnd()) })) // storyline clubs call more often
      .sort((a, b) => b.w - a.w).map(x => x.c);
  }
  function pickClubs(n, lo, hi, exclude, taken = [], maxBase = Infinity, aim = null) {
    let pool = candidateClubs(lo, hi, exclude, maxBase, aim).filter(c => !taken.includes(c.id)); let widen = 0;
    // Short of clubs: look further down, and further up too unless offers are capped (straight after a sacking).
    while (pool.length < n && widen < 30) { widen += 4; pool = candidateClubs(lo - widen, maxBase < Infinity ? hi : hi + widen / 2, exclude, maxBase, aim).filter(c => !taken.includes(c.id)); }
    // One club per country where possible, so careers travel like real ones do.
    const out = []; const countries = new Set(taken.map(id => D.LEAGUES[club(id).league].c));
    for (const c of pool) { if (out.length >= n) break; const k = D.LEAGUES[c.league].c; if (countries.has(k)) continue; out.push(c); countries.add(k); }
    for (const c of pool) { if (out.length >= n) break; if (!out.includes(c)) out.push(c); }
    if (out.length < n) {
      const weakest = D.CLUBS.map(c => club(c.id)).filter(c => c.id !== exclude && !taken.includes(c.id) && !out.some(o => o.id === c.id)).sort((a, b) => a.q - b.q);
      out.push(...weakest.slice(0, n - out.length));
    }
    return out;
  }
  // Always exactly three options. Staying, retiring and a sabbatical keep their slot; clubs fill the rest.
  function three(cards, lo, hi, exclude, maxBase = Infinity, aim = null) {
    const keep = cards.filter(c => ['stay', 'retire'].includes(c.type));
    const rest = cards.filter(c => !['stay', 'retire'].includes(c.type));
    const sab = rest.filter(c => c.type === 'sabbatical'); const clubsOnly = rest.filter(c => c.type !== 'sabbatical').sort((x, y) => (y.tag ? 1 : 0) - (x.tag ? 1 : 0));
    let out = [...clubsOnly.slice(0, Math.max(1, 3 - keep.length - sab.length)), ...sab, ...keep].slice(0, 3);
    if (!out.some(c => c.clubId && c.type !== 'stay') && clubsOnly.length) out = [clubsOnly[0], ...out].slice(0, 3);
    const taken = out.filter(c => c.clubId).map(c => c.clubId);
    while (out.length < 3) { const c = pickClubs(1, lo, hi, exclude, taken, maxBase, aim)[0]; if (!c) break; out.unshift({ type: 'head', clubId: c.id }); taken.push(c.id); }
    return out;
  }
  // Every career starts differently.
  const ORIGINS = { standard: 6, legend: 2, abroad: 2, academy: 2, caretaker: 2, translator: 1, analyst: 1, teacher: 1, gamer: 1, scout: 1 };
  const ORIGIN_INFO = {
    standard: ['🎽', 'Coaching badges'], legend: ['❤', 'Former club legend'], abroad: ['✈', 'Started abroad'], academy: ['🎓', 'Academy coach'], caretaker: ['🚨', 'Emergency caretaker'],
    founder: ['🏗️', 'Founded your own club', true], translator: ['🗣️', 'Former translator', true], analyst: ['📊', 'Former data analyst', true], teacher: ['🍎', 'Former PE teacher', true], gamer: ['🎮', 'Video-game prodigy', true], scout: ['🔭', 'Former scout', true],
  };
  function pickOrigin() { const list = Object.entries(ORIGINS).flatMap(([k, w]) => Array(w).fill(k)); return pick(list); }
  const remember = p => {
    if (p.kind === 'first' && p.cards.length !== 3) p.cards = three(p.cards, S.mgr.rep - 6, S.mgr.rep + 8, null); S.seen = [...(S.seen || []), ...p.cards.filter(c => c.clubId).map(c => c.clubId)].slice(-14); return p; };
  const ASST = [66, 78];
  // Easter egg: you start your own club in the lowest league of one of three countries.
  function founderOffer() {
    const bottom = k => { let key = Object.keys(D.LEAGUES).find(x => D.LEAGUES[x].c === k && !D.LEAGUES[x].up) || Object.keys(D.LEAGUES).find(x => D.LEAGUES[x].c === k); while (key && D.LEAGUES[key].down) key = D.LEAGUES[key].down; return key; };
    const all = [...new Set(Object.values(D.LEAGUES).filter(L => L.up).map(L => L.c))];
    // Online, both players found clubs from the same three countries (drawn from the game's seed).
    const r2 = S.online ? seeded(`${S.online.seed}|founder-k`) : null;
    const homeK = all.includes(homeCountries()[0]) ? homeCountries()[0] : pick(all);
    const ks = r2 ? all.slice().sort().map(k => [r2(), k]).sort((a, b) => a[0] - b[0]).map(x => x[1]).slice(0, 3) : [homeK, ...all.filter(k => k !== homeK).sort(() => rnd() - 0.5)].slice(0, 3);
    const last = S.mgr.last || 'Manager'; const short = last.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'OWN';
    const cols = pick([['#7c3aed', '#fbbf24'], ['#0f766e', '#f8fafc'], ['#be123c', '#fde68a'], ['#1d4ed8', '#f97316'], ['#111827', '#22d3ee']]);
    S.custom = {}; // the other founder's club arrives with their profile
    const cards = ks.map(k => {
      const key = bottom(k); const L = D.LEAGUES[key]; const id = 'own-' + k + (S.online ? '-' + S.online.role : ''); // two founders online never share an id
      S.custom[id] = { id, name: last + ' FC', short, league: key, q: Math.round(L.lo + (L.hi - L.lo) * 0.25), p: cols[0], s: cols[1], profile: S.mgr.phil, own: true };
      return { type: 'head', clubId: id, tag: '🏗️ Your own club', trust: 95, owner: true };
    });
    return remember({ kind: 'first', stamp: 'Founder', title: `${last} FC is born`, text: 'You put your life savings into a brand new club. Nobody can sack you, but you start at the very bottom. Pick a country.', cards });
  }
  function firstOffers() {
    const r = S.mgr.rep; const o = S.origin || 'standard';
    // Staff jobs come from mid-sized clubs: a giant's bench is no shortcut to the top.
    const big = pick(D.CLUBS.filter(c => c.q >= ASST[0] && c.q <= ASST[1]));
    const home = D.CLUBS.filter(c => D.LEAGUES[c.league].c === S.mgr.nation);
    if (o === 'legend') {
      const old = pick(home.filter(c => c.q >= r + 2 && c.q <= r + 14)) || pickClubs(1, r + 2, r + 14, null)[0];
      const staff = big.id !== old.id ? big : pick(D.CLUBS.filter(c => c.q >= ASST[0] && c.q <= ASST[1] && c.id !== old.id));
      const other = homeClubs(1, r - 4, r + 8, [old.id, staff.id])[0];
      return remember({ kind: 'first', stamp: 'Homecoming', title: 'A club legend returns', text: 'You were a hero here as a player. The fans want you in the dugout.', cards: [{ type: 'head', clubId: old.id, tag: '❤ Your old club', trust: 78 }, { type: 'head', clubId: other.id }, { type: 'assistant', clubId: staff.id }] });
    }
    if (o === 'abroad') {
      const countries = [...new Set(D.CLUBS.filter(c => c.q >= r - 8 && c.q <= r + 12).map(c => D.LEAGUES[c.league].c))].filter(k => k !== S.mgr.nation);
      const k = pick(countries); const local = D.CLUBS.filter(c => D.LEAGUES[c.league].c === k).sort(() => rnd() - 0.5);
      const heads = local.filter(c => c.q >= r - 8 && c.q <= r + 12).slice(0, 2); const top = local.filter(c => club(c.id).q <= ASST[1]).sort((a, b) => club(b.id).q - club(a.id).q)[0];
      const cards = heads.map(c => ({ type: 'head', clubId: c.id })); if (top && !heads.includes(top)) cards.push({ type: 'assistant', clubId: top.id });
      if (cards.length >= 2) return remember({ kind: 'first', stamp: 'Abroad', title: `Calls from ${nationBy(k) ? nationBy(k).name : k}`, text: 'Your agent only has offers from one country. Time to pack a suitcase.', cards });
    }
    if (o === 'academy') {
      const staff = pick(D.CLUBS.filter(c => c.q >= ASST[0] && c.q <= ASST[1] && (home.includes(c) || rnd() < 0.3))) || big;
      const heads = homeClubs(2, r - 8, r + 4, [staff.id]);
      return remember({ kind: 'first', stamp: 'Academy', title: 'Promoted from the academy', text: 'Years coaching the kids paid off. The first team wants you on the staff, or you can go it alone.', cards: [{ type: 'assistant', clubId: staff.id, tag: '🎓 Academy graduate' }, ...heads.map(c => ({ type: 'head', clubId: c.id }))] });
    }
    if (o === 'caretaker') {
      const crisis = pickClubs(1, r + 8, r + 18, null, [big.id])[0];
      const heads = homeClubs(2, r - 4, r + 6, [crisis.id, big.id]);
      return remember({ kind: 'first', stamp: 'Crisis call', title: 'Thrown in at the deep end', text: 'A big club in a crisis needs someone, anyone, right now. The board will not be patient.', cards: [{ type: 'head', clubId: crisis.id, tag: '🚨 Caretaker', trust: 40 }, ...heads.map(c => ({ type: 'head', clubId: c.id }))] });
    }
    if (o === 'founder') return founderOffer();
    if (o === 'translator') {
      const boss = pick(D.CLUBS.filter(c => c.q >= ASST[0] && c.q <= ASST[1] && D.LEAGUES[c.league].c !== S.mgr.nation)) || big;
      const k = D.LEAGUES[boss.league].c; const local = pick(D.CLUBS.filter(c => D.LEAGUES[c.league].c === k && c.q <= r + 10 && c.id !== boss.id));
      const home1 = homeClubs(1, r - 4, r + 6, [boss.id, local ? local.id : ''])[0];
      return remember({ kind: 'first', stamp: 'Unusual route', title: 'From the interpreter’s booth', text: `For years you translated for the ${boss.name} manager. Now he wants you on his staff, and others have noticed.`, cards: [{ type: 'assistant', clubId: boss.id, tag: '🗣️ Translator to the boss' }, ...(local ? [{ type: 'head', clubId: local.id }] : []), { type: 'head', clubId: home1.id }] });
    }
    if (o === 'analyst') {
      const lab = pick(D.CLUBS.filter(c => c.q >= ASST[0] && c.q <= ASST[1] && ['possession', 'press'].includes(club(c.id).profile))) || big;
      const heads = homeClubs(2, r - 4, r + 6, [lab.id]);
      return remember({ kind: 'first', stamp: 'Unusual route', title: 'From spreadsheets to the dugout', text: 'You never played professionally. Your models did the talking. Now clubs want the person behind them.', cards: [{ type: 'assistant', clubId: lab.id, tag: '📊 Head of analysis' }, ...heads.map(c => ({ type: 'head', clubId: c.id }))] });
    }
    if (o === 'teacher' || o === 'gamer') {
      const heads = homeClubs(3, 30, r - 4, []);
      const teacher = o === 'teacher';
      return remember({ kind: 'first', stamp: 'Unusual route', title: teacher ? 'From the classroom' : 'An online sensation', text: teacher ? 'Twenty years of PE lessons and Sunday league. A small club is willing to take a chance.' : 'Your online saves went viral. A chairman with a sense of humour has called your bluff.', cards: heads.map((c, k) => ({ type: 'head', clubId: c.id, ...(k === 0 ? { tag: teacher ? '🍎 Took a chance on you' : '🎮 Online sensation', trust: teacher ? 70 : 50 } : {}) })) });
    }
    if (o === 'scout') {
      const staff = big;
      const heads = homeClubs(2, r - 6, r + 4, [staff.id]);
      return remember({ kind: 'first', stamp: 'Unusual route', title: 'From the stands', text: 'Thousands of matches in the rain with a notebook. You know every player in the country.', cards: [{ type: 'assistant', clubId: staff.id, tag: '🔭 Chief scout' }, ...heads.map(c => ({ type: 'head', clubId: c.id }))] });
    }
    const heads = homeClubs(2, r - 4, r + 8, [big.id]);
    return remember({ kind: 'first', stamp: 'First offers', title: 'The phone is ringing', text: 'Your coaching badges are framed on the wall. Three clubs want to talk.',
      cards: [...heads.map(c => ({ type: 'head', clubId: c.id })), { type: 'assistant', clubId: big.id }] });
  }
  // Rich leagues sometimes come calling with a huge contract.
  const MONEY = ['KSA1', 'USA1', 'JPN1', 'MEX1', 'EGY1', 'KOR1', 'AUS1'];
  function moneyOffer(r, taken) {
    const pool = D.CLUBS.map(c => club(c.id)).filter(c => MONEY.includes(c.league) && c.q >= r - 20 && c.q <= r + 10 && !taken.includes(c.id) && D.LEAGUES[c.league].c !== S.mgr.nation);
    const c = pick(pool); return c ? { type: 'head', clubId: c.id, tag: '💰 Big money', pay: 3 } : null;
  }
  // Online: the club the other player manages right now (their newest profile), never offered to you as a head job.
  function onlineHeadClub() {
    if (!S.online) return null; const p = otherProfile();
    const id = p ? (!p.done && (p.role || 'head') === 'head' ? p.clubId : null) : (S.rival && S.rival.online && !S.rival.done && S.rival.role === 'head' ? S.rival.clubId : null);
    return id && clubBase(id) ? id : null;
  }
  function windowOffers(kind) {
    const r = S.mgr.rep; const cur = S.job && S.job.clubId; const cards = [];
    const out = ['sacked', 'expired', 'resigned'].includes(kind);
    if (out) S.lastExit = kind;
    // Fresh from a sacking (or a year out straight after one): no club above your level calls, and no famous club in a slump either.
    const cold = !has('networker') && (kind === 'sacked' || (kind === 'return' && S.lastExit === 'sacked'));
    const cap = cold ? r + 6 : Infinity;
    if (kind === 'return') S.lastExit = 'rested'; // a second year out and clubs warm to you again
    const lo = cold ? r - 13 : r - 12, hi = cold ? r + 2 : kind === 'return' ? r + BAL.hireAbove + 2 : r + BAL.hireAbove;
    const taken = cur && !out ? [cur] : [];
    const theirs = onlineHeadClub(); if (theirs && theirs !== cur) taken.push(theirs);
    let reach = !cold && rnd() < (kind === 'return' ? 0.5 : BAL.reachChance) ? pickClubs(1, r + BAL.reach[0], r + BAL.reach[1], cur, taken)[0] : null;
    if (reach && reach.q >= BAL.giantQ && r < reach.q - BAL.giantGap) reach = null; // giants only call managers close to their level
    if (reach) taken.push(reach.id);
    const aim = r - (cold ? BAL.offerAim[1] : BAL.offerAim[0]); // just below your name; straight after a sacking, a step further down
    const clubs = [...pickClubs(reach ? 1 : 2, lo, hi, cur, taken, cap, aim), ...(reach ? [reach] : [])];
    clubs.filter(Boolean).forEach(c => { cards.push({ type: 'head', clubId: c.id }); if (!taken.includes(c.id)) taken.push(c.id); });
    const extra = () => pickClubs(1, lo - 8, hi, cur, taken, cap, aim - 3)[0];
    if (!cold && S.mgr.age < 64 && rnd() < BAL.moneyChance) { const m = moneyOffer(r, taken); if (m) { cards.unshift(m); taken.push(m.clubId); } }
    // Later in a career, a struggling or older manager can take a staff job at a big club, like at the start.
    // Only when out of work: nobody offers a staff job to a manager who has one.
    if ((out || kind === 'return') && S.mgr.age >= 48 && S.mgr.age < MAX_AGE - 3 && (S.mgr.age >= 58 || S.mgr.rep < S.mgr.peak - 8 || kind === 'sacked') && rnd() < BAL.asstReturn) {
      const big = pick(D.CLUBS.filter(x => club(x.id).q >= Math.max(ASST[0], r - 4) && club(x.id).q <= ASST[1] + 2 && !taken.includes(x.id))); // today's squad, not the club's usual level
      if (big) { cards.push({ type: 'assistant', clubId: big.id, tag: '🎓 Back on the staff' }); taken.push(big.id); }
    }
    // Online: sacked, and the other player is a bigger name with a club of their own? They might take you on their staff.
    const OR = S.online && S.rival && S.rival.online && !S.rival.done ? S.rival : null;
    if (kind === 'sacked' && OR && OR.role === 'head' && OR.clubId && clubBase(OR.clubId) && OR.clubId !== cur && OR.rep > r && rnd() < BAL.onlineUnder) {
      const k = cards.findIndex(c => c.type === 'assistant'); const card = { type: 'assistant', clubId: OR.clubId, tag: `🤝 ${OR.name.split(' ')[0]}'s staff`, under: true };
      if (k >= 0) cards[k] = card; else cards.push(card);
    }
    if (S.mgr.age >= RETIRE_AGE || (kind === 'sacked' && S.mgr.age >= 60 && r < 45)) cards.push({ type: 'retire' });
    else if (cur && !out && (S.job.role === 'head' || (kind === 'graduate' && (S.job.asstCycles || 0) < 3))) cards.push({ type: 'stay', clubId: cur });
    else { const c = extra(); if (c) cards.push({ type: 'head', clubId: c.id }); }
    if (kind === 'window' && cur && S.job.role === 'head' && S.mgr.age >= RETIRE_AGE) cards.splice(1, 0, { type: 'stay', clubId: cur });
    if (out && S.mgr.age < MAX_AGE - 4) cards.push({ type: 'sabbatical' });
    // A shock brought your old club back: they call first.
    if (S.world && S.world.callback && S.world.callback !== cur && !cold && club(S.world.callback).q <= r + 16) { const id = S.world.callback; S.world.callback = null; const k = cards.findIndex(c => c.clubId === id); if (k >= 0) cards.splice(k, 1); cards.unshift({ type: 'head', clubId: id, tag: '📞 Your old club calls' }); }
    const titles = {
      sacked: ['Clear your desk', 'The board has run out of patience. Your agent is already working the phones.', 'Dismissed'],
      expired: ['Contract not renewed', 'The club thanked you for your service and moved on. What next?', 'Contract'],
      resigned: ['You walked away', 'Head held high. A few clubs liked how you handled it.', 'Free agent'],
      graduate: ['Ready for the hot seat?', 'Clubs want you in charge. Or stay on the staff and keep learning from the best.', 'Offers'],
      return: ['Back on the market', 'A year studying the game has refreshed your reputation.', 'Offers'],
      window: ['Interest from elsewhere', 'Your work got noticed. Take a new challenge or stay put.', 'Offers'],
    };
    return remember({ kind, title: titles[kind][0], text: titles[kind][1], stamp: titles[kind][2], cards: three(cards, lo, hi, cur, cap, aim) });
  }
  function eventDecision() {
    if (S.job && S.job.role === 'head' && S.job.trust < 28 && !S.job.ultimatum && rnd() < 0.8) return { kind: 'event', stamp: 'Board memo', event: D.ULTIMATUM };
    const ntOffer = S.nt && S.ntDeclined <= 0 && rnd() < BAL.ntSwitch ? nationalOffer() : null;
    if (ntOffer) return ntOffer;
    const c = S.job ? club(S.job.clubId) : null; const L = c ? league(c) : null;
    if (c && S.job.role === 'head' && rnd() < BAL.styleEvent) return styleEvent(c);
    if (c && S.job.role === 'head' && S.mode !== 'simple') {
      const R = S.rival;
      if (R && R.clubId && R.clubId !== c.id && club(R.clubId).league === c.league && rnd() < 0.45) return derbyEvent(c, club(R.clubId));
      if (expectedRank(c) <= 2.5 && rnd() < 0.25) return showdownEvent(c);
      if (rnd() < 0.2) return pressEvent(c);
    }
    const fits = e => {
      if (!e.when || !c) return !e.when;
      return { big: c.q >= 78, small: c.q <= 64, abroad: L.c !== S.mgr.nation, nt: !!S.nt, lower: !!L.up, top: !!L.top }[e.when];
    };
    const pool = D.EVENTS.filter(e => !S.usedEvents.slice(-20).includes(e.id) && (!e.minAge || S.mgr.age >= e.minAge) && fits(e));
    // Situational events are favoured when they apply, so careers feel like they are happening somewhere.
    const weighted = pool.flatMap(e => (e.when ? [e, e] : [e]));
    const ev = pick(weighted.length ? weighted : D.EVENTS);
    S.usedEvents.push(ev.id);
    return { kind: 'event', stamp: ev.stamp || 'Dressing room', event: ev, newShape: ev.shape ? pick(Object.keys(D.FORMATIONS).filter(f => f !== S.mgr.formation)) : null };
  }
  // Chances to change your style of play: stay as you are, or become whichever coach you want.
  function styleEvent(c) {
    const cur = S.mgr.phil; const P = D.PHILOSOPHIES; const nm = k => P[k].name.toLowerCase();
    const misfit = c.profile !== cur && rnd() < 0.6;
    const why = misfit ? `Your ${nm(cur)} ideas are fighting a squad built for ${nm(c.profile)}. Adapt, reinvent yourself, or keep forcing it?`
      : pick([`A new director of football wants fresh ideas.`, `A study trip abroad has you rethinking everything.`, `Your assistant has a dossier on where the game is going.`, `The fans want to see a new kind of football.`]) + ' Who do you want to be?';
    const keys = ['a', 'b', 'c', 'd', 'e']; const order = [cur, ...Object.keys(P).filter(k => k !== cur)];
    const ev = { id: 'evolve', img: misfit ? '🔄' : '💡', title: misfit ? `This squad was built for ${nm(c.profile)}` : 'Time to reinvent yourself?', text: why, keys: keys.slice(0, order.length) };
    order.forEach((k, i) => {
      ev[keys[i]] = i === 0
        ? { label: `Stay true to ${nm(k)}`, outs: misfit ? [{ p: 0.5, e: { form: 1 }, t: 'Players buy in, +1 form' }, { p: 0.5, e: { form: -2 }, t: 'Square pegs, −2 form' }] : [{ p: 1, e: { trust: 2 }, t: 'Consistency, +2 trust' }] }
        : k === c.profile
          ? { label: `Become a ${nm(k)} coach`, style: k, outs: [{ p: 1, e: { style: 1, form: 1 }, t: `New identity: ${P[k].name}, and it suits this squad, +1 form` }] }
          : { label: `Become a ${nm(k)} coach`, style: k, outs: [{ p: 0.65, e: { style: 1 }, t: `New identity: ${P[k].name}` }, { p: 0.35, e: { style: 1, form: -2 }, t: 'Teething problems, −2 form' }] };
    });
    return { kind: 'event', stamp: 'Philosophy', event: ev };
  }

  function derbyEvent(c, rc) {
    return { kind: 'event', stamp: 'Rivalry', event: { id: 'derby2', img: '⚔️', title: `Derby day: ${c.short} v ${rc.short}`, text: `${S.rival.name}, your great rival, manages ${rc.name}. The whole league is watching.`,
      a: { label: 'Wind your rival up in the press', outs: [{ p: 0.5, e: { form: 3, rep: 1 }, t: 'The bait is taken. You win the derby, +3 form' }, { p: 0.5, e: { form: -2, rep: -1 }, t: 'It backfires. Derby lost, −2 form' }] },
      b: { label: 'Respect the occasion', outs: [{ p: 1, e: { form: 1 }, t: 'Calm and focused, +1 form' }] } } };
  }
  function showdownEvent(c) {
    return { kind: 'event', stamp: 'Title race', event: { id: 'showdown', img: '🏆', title: 'Title showdown', text: `${c.name} meet your closest rivals with the title on the line.`,
      a: { label: 'Go all out', outs: [{ p: 0.5, e: { form: 3 }, t: 'Statement win, +3 form' }, { p: 0.5, e: { form: -3 }, t: 'Caught on the break, −3 form' }] },
      b: { label: 'Rotate for the run-in', outs: [{ p: 1, e: { form: 1 }, t: 'Fresh legs, +1 form' }] } } };
  }
  function pressEvent(c) {
    const qs = [
      ['Would you leave for a bigger club?', ['Never. I’m here for the long run.', { trust: 6 }, 'Board loves it, +6 trust'], ['Everyone has ambitions.', { rep: 1, trust: -6 }, 'Agents take note, +1 REP, −6 trust']],
      ['Are you under pressure?', ['Pressure is a privilege.', { rep: 1 }, 'Great soundbite, +1 REP'], ['Ask the board.', { trust: -8, form: 1 }, 'Players rally, board fumes']],
      ['Is the squad good enough?', ['Back the players publicly', { form: 1 }, 'Players respond, +1 form'], ['We need signings', { trust: -4, q: 1 }, 'Board finds money, −4 trust']],
      ['What about the referee?', ['No comment.', { trust: 2 }, 'Dignified, +2 trust'], ['Unacceptable decisions!', { rep: 1, form: -1 }, 'Touchline ban, −1 form']],
    ];
    const [q, a, b] = pick(qs);
    return { kind: 'event', stamp: 'Press room', event: { id: 'presser', img: '🎙️', title: 'Press conference', text: `“${q}”`, a: { label: a[0], outs: [{ p: 1, e: a[1], t: a[2] }] }, b: { label: b[0], outs: [{ p: 1, e: b[1], t: b[2] }] } } };
  }
  // Transfer window: three moves, all with a cost.
  // Late-career health and family moments. Pushing on can end a career on the spot.
  // Rare until your last three years, then much more likely each year.
  function healthOdds(age) {
    const late = age - (MAX_AGE - BAL.healthLate.length);
    if (late >= 0) return BAL.healthLate[Math.min(late, BAL.healthLate.length - 1)];
    return BAL.healthChance + (age - BAL.healthAge) * BAL.healthStep;
  }
  function healthEvent() {
    const age = S.mgr.age; const risk = clamp(0.15 + (age - BAL.healthAge) * 0.035, 0.15, 0.55);
    const pct = Math.round(risk * 100);
    const options = [
      { id: 'doctor', img: '🩺', title: "Doctor's orders", text: `At ${age}, your heart specialist wants you to stop. You feel fine. Mostly.`, a: { label: 'Retire on your terms', outs: [{ p: 1, e: { retire: 1 }, t: 'You bow out to a standing ovation' }] }, b: { label: 'Ignore the doctors', outs: [{ p: 1 - risk, e: { form: 1 }, t: 'Back on the touchline, +1 form' }, { p: risk, e: { retire: 1, forced: 1 }, t: 'A health scare forces you to retire' }] } },
      { id: 'family', img: '🏡', title: 'Your family want you home', text: 'Grandchildren, holidays, a garden. They think you have given football enough.', a: { label: 'Hang up the clipboard', outs: [{ p: 1, e: { retire: 1 }, t: 'You retire to spend time with family' }] }, b: { label: 'One more season', outs: [{ p: 1 - risk / 2, e: { trust: 2 }, t: 'They understand, for now' }, { p: risk / 2, e: { retire: 1, forced: 1 }, t: 'Family crisis ends your career' }] } },
      { id: 'collapse', img: '🚑', title: 'Touchline collapse', text: 'You collapsed during a match. The hospital says rest. The club says take your time.', a: { label: 'Step away for good', outs: [{ p: 1, e: { retire: 1 }, t: 'You retire, grateful to be well' }] }, b: { label: 'Return against advice', outs: [{ p: 1 - risk * 1.4, e: { rep: 1 }, t: 'A heroic comeback, +1 REP' }, { p: risk * 1.4, e: { retire: 1, forced: 1 }, t: 'Your body says no. Forced retirement' }] } },
    ];
    const pickable = options.filter(x => x.id !== 'collapse' || age >= MAX_AGE - BAL.healthLate.length);
    const ev = pick(pickable);
    ev.b.outs.forEach(x => { x.p = Math.round(x.p * 100) / 100; }); const sum = ev.b.outs.reduce((a, x) => a + x.p, 0); ev.b.outs[0].p = Math.round((ev.b.outs[0].p + 1 - sum) * 100) / 100;
    return { kind: 'event', stamp: 'Medical', event: ev, risk: pct };
  }

  // Any country can call. Strong nations want a strong reputation; your own country leans your way.
  function nationalOffer() {
    const r = S.mgr.rep; const cur = S.nt && nationBy(S.nt.code);
    // Federations hire proven, older managers: the bigger the nation, the more REP, age and silverware it wants.
    const age = S.mgr.age; const silver = S.trophies.length;
    const ok = n => n.q >= 85 ? r >= n.q - 8 && age >= 50 && silver >= 1 : n.q >= 78 ? r >= n.q - 9 && age >= 47 && silver >= 1 : r >= n.q - 11 && age >= 45;
    const taken = S.online && otherProfile() && otherProfile().live ? otherProfile().live.nt : null; // online: a nation the other player manages isn't hiring
    const pool = D.NATIONS.filter(n => n.code !== taken && !((S.ntBan || {})[n.code] > S.mgr.age) && (!cur || (n.code !== cur.code && n.q > cur.q + 2)) && ok(n) && r >= BAL.ntRep && n.q >= r - 26);
    if (!pool.length) return null;
    const weighted = pool.map(n => ({ n, w: (n.code === S.mgr.nation ? 3 : 1) * (0.5 + rnd()) * (n.q / 80) })).sort((a, b) => b.w - a.w);
    const nat = weighted[0].n;
    const ev = { id: 'nt', img: A.flag(nat.code), title: `${nat.name} want you`,
      text: (nat.code === S.mgr.nation ? 'Your own country is calling. ' : `The ${nat.name} federation has made contact. `) + (cur ? `You would leave ${cur.name}.` : 'You can do it alongside your club job.'),
      a: { label: `Manage ${nat.name}`, outs: [{ p: 1, e: { nt: 1, form: -1 }, t: `Dual role with ${nat.name}, −1 form` }] },
      b: { label: cur ? `Stay with ${cur.name}` : 'Club comes first', outs: [{ p: 1, e: { trust: 8 }, t: 'Board trust up' }] } };
    return { kind: 'event', stamp: 'Federation', event: ev, ntCode: nat.code };
  }
  function outClass(e) { const s = (e.rep || 0) * 2 + (e.form || 0) + (e.q || 0) + (e.trust || 0) / 8 + (e.nt ? 3 : 0); return s > 0 ? 'good' : s < 0 ? 'bad' : ''; }
  function traitBoost(evId) { return S.mgr.traits.filter(t => (D.TRAIT_EVENTS[t] || []).includes(evId)); }
  // Traits shift probability from bad outcomes to good ones.
  function tilted(evId, option) {
    const boost = traitBoost(evId).length * BAL.traitTilt; const outs = option.outs.map(o => ({ ...o }));
    if (outs.length < 2) return outs;
    const good = outs.filter(o => outClass(o.e) === 'good'); const bad = outs.filter(o => outClass(o.e) !== 'good');
    if (!good.length || !bad.length) return outs;
    // Gambles are tough: a share of every good outcome's chance moves to the bad ones.
    const goodP0 = good.reduce((a, o) => a + o.p, 0); const harsh = goodP0 * BAL.eventHarsh; const badP0 = bad.reduce((a, o) => a + o.p, 0);
    good.forEach(o => { o.p -= harsh * o.p / goodP0; }); bad.forEach(o => { o.p += harsh * (badP0 ? o.p / badP0 : 1 / bad.length); });
    if (!boost) return outs;
    const badP = bad.reduce((a, o) => a + o.p, 0); const shift = Math.min(boost, badP - 0.05);
    bad.forEach(o => { o.p -= shift * o.p / badP; }); good[0].p += shift;
    return outs;
  }

  // ---------- Promotion play-offs ----------
  // Real formats, lightly simplified. auto: places promoted outright. seeds: the play-off places.
  // final: 'single' (one match at a neutral ground) or 'double' (two legs). barrage: the winner then
  // meets the 16th-placed side of the division above. seedWins: a draw sends the higher seed through.
  const PLAYOFFS = {
    ENG2: { auto: 2, seeds: [3, 6], name: 'Championship play-offs', final: 'single', trophy: 'Championship play-off final' },
    ENG3: { auto: 2, seeds: [3, 6], name: 'League One play-offs', final: 'single', trophy: 'League One play-off final' },
    ENG4: { auto: 3, seeds: [4, 7], name: 'League Two play-offs', final: 'single', trophy: 'League Two play-off final' },
    ESP2: { auto: 2, seeds: [3, 6], name: 'Segunda play-offs', final: 'double' },
    ESP3: { auto: 1, seeds: [2, 5], name: 'Primera Federación play-offs', final: 'double' },
    ITA2: { auto: 2, seeds: [3, 8], name: 'Serie B play-offs', final: 'double', seedWins: true },
    ITA3: { auto: 1, seeds: [2, 5], name: 'Serie C play-offs', final: 'double', seedWins: true },
    GER2: { auto: 2, seeds: [3, 3], name: 'Relegation play-off', barrage: true },
    GER3: { auto: 2, seeds: [3, 3], name: 'Relegation play-off', barrage: true },
    FRA2: { auto: 2, seeds: [3, 5], name: 'Ligue 2 play-offs', barrage: true, ladder: true },
    FRA3: { auto: 2, seeds: [3, 3], name: 'Barrage', barrage: true },
    BRA2: { auto: 4 },
  };
  const playoffRules = key => PLAYOFFS[key] || { auto: 2 };
  // One match: goals from each side's strength, with a small home edge.
  function poisson(l) { let k = 0, p = 1; const e = Math.exp(-l); do { k += 1; p *= rnd(); } while (p > e && k < 10); return k - 1; }
  const playMatch = (h, a, home = true) => [poisson(clamp(1.25 + (h.str - a.str) / 13 + (home ? 0.15 : 0), 0.25, 3.2)), poisson(clamp(1.1 + (a.str - h.str) / 13, 0.25, 3.2))];
  // A tie of one or two legs between a (the higher seed) and b. Returns the tie with its winner.
  function playTie(a, b, legs, seedWins) {
    const t = { a, b, legs: [], pens: null, w: null };
    if (legs === 2) { const [x1, y1] = playMatch(b, a); t.legs.push([y1, x1]); const [x2, y2] = playMatch(a, b); t.legs.push([x2, y2]); }
    else { const [x, y] = playMatch(a, b, legs !== 'neutral'); t.legs.push([x, y]); }
    const ga = t.legs.reduce((s2, l) => s2 + l[0], 0), gb = t.legs.reduce((s2, l) => s2 + l[1], 0);
    if (ga !== gb) t.w = ga > gb ? 'a' : 'b';
    else if (seedWins) { t.w = 'a'; t.seed = true; }
    else { t.w = rnd() < clamp(0.5 + (a.str - b.str) / 60, 0.3, 0.7) ? 'a' : 'b'; t.pens = t.w; }
    return t;
  }
  // Plays the whole bracket for a club that finished in the play-off places. Returns null otherwise.
  function playoffSeason(c, rank, myStr) {
    const key = c.league; const L = D.LEAGUES[key]; const R = playoffRules(key);
    if (!L.up || !R.seeds || rank < R.seeds[0] || rank > R.seeds[1]) return null;
    // The rest of the table: the league's other clubs, strongest first, fill the places around you.
    const others = D.CLUBS.map(x => club(x.id)).filter(x => x.league === key && x.id !== c.id).sort((x, y) => y.q + gauss() * 3 - x.q);
    const filler = D.CLUBS.map(x => club(x.id)).filter(x => D.LEAGUES[x.league].c === L.c && x.league !== key && x.id !== c.id).sort((x, y) => Math.abs(x.q - L.hi) - Math.abs(y.q - L.hi));
    const at = pos => { const o = others[pos < rank ? pos - 1 : pos - 2] || filler.shift() || pick(D.CLUBS); return { id: o.id, name: o.name, short: o.short, p: o.p, s: o.s, pos, str: o.q + gauss() * 2 }; };
    const me = { id: c.id, name: c.name, short: c.short, p: c.p, s: c.s, pos: rank, str: myStr, me: true };
    const team = pos => (pos === rank ? me : at(pos));
    const seeds = []; for (let k = R.seeds[0]; k <= R.seeds[1]; k++) seeds.push(team(k));
    const rounds = []; const rk = (name, ties) => { rounds.push({ name, ties }); return ties.map(t => t[t.w]); };
    let alive;
    if (seeds.length === 1) alive = seeds;
    else if (R.ladder) { // France: 4th v 5th, the winner away at 3rd
      const [w1] = rk('Round 1', [playTie(seeds[1], seeds[2], 1, false)]);
      alive = rk('Round 2', [playTie(seeds[0], w1, 1, false)]);
    } else {
      let field = seeds;
      if (seeds.length === 6) { // Italy: 5th v 8th and 6th v 7th, then the top two join
        const w = rk('Preliminary', [playTie(seeds[2], seeds[5], 1, true), playTie(seeds[3], seeds[4], 1, true)]).sort((x, y) => x.pos - y.pos);
        field = [seeds[0], seeds[1], w[0], w[1]];
      }
      const sf = rk('Semi-finals', [playTie(field[0], field[3], 2, R.seedWins), playTie(field[1], field[2], 2, R.seedWins)]);
      const [hi, lo] = sf.sort((x, y) => x.pos - y.pos);
      alive = rk('Final', [playTie(hi, lo, R.final === 'single' ? 'neutral' : 2, R.seedWins)]);
    }
    if (R.barrage) { // against the side that finished 16th in the division above
      const UL = D.LEAGUES[L.up]; const ups = D.CLUBS.map(x => club(x.id)).filter(x => x.league === L.up).sort((x, y) => y.q - x.q);
      const o = ups[Math.min(ups.length - 1, UL.size - 3)] || pick(ups); const top = { id: o.id, name: o.name, short: o.short, p: o.p, s: o.s, pos: UL.size - 2, up: true, str: o.q - 3 + gauss() * 2 };
      const t = playTie(top, alive[0], 2, false); alive = rk('Play-off vs ' + UL.name, [t]).map(x => x === top ? null : x);
    }
    const won = !!(alive[0] && alive[0].me);
    const reached = rounds.filter(r => r.ties.some(t => t.a.me || t.b.me)).length;
    return { name: R.name, trophy: R.trophy || null, rank, won, reached, rounds };
  }

  // ---------- Simulation ----------
  // A season's playing strength: squad, manager, form and shape, plus this season's luck.
  function seasonStrength(c, z = null) {
    const L = league(c); const bg = D.BACKGROUNDS[S.mgr.bg]; const assistant = S.job.role === 'assistant'; const exp = expectedRank(c);
    let mgrBonus = 0;
    if (!assistant) {
      // -1.5 baseline: fit and trait bonuses are relative, so an average manager at an average fit doesn't overperform.
      mgrBonus = BAL.baseline + (S.mgr.rep - 60) * BAL.repWeight + clamp(S.mgr.rep - c.q, -BAL.standingCap, BAL.standingCap) * BAL.standing + fitOf(c) + (bg.edge ? 1 : 0) + (has('tactician') ? BAL.trait.tactician : 0) - Math.max(0, S.mgr.age - BAL.touchAge) * BAL.touchLoss;
      const T = BAL.trait; const home = L.c === S.mgr.nation;
      if (has('globetrotter') && !home) mgrBonus += T.globetrotter;
      if (has('homehero') && home) mgrBonus += T.homehero;
      if (has('promoter') && L.up) mgrBonus += T.promoter;
      if (has('firefighter') && exp > L.size * 0.6) mgrBonus += BAL.trait.firefighter;
      if (coherence(S.mgr.phil, S.mgr.tactics) === 3) mgrBonus += 0.3;
      if (S.mgr.signature && S.mgr.phil !== S.mgr.signature) mgrBonus -= BAL.offStyle; // not your football
      mgrBonus *= BAL.mgrScale; // the squad matters most; a great manager tips the balance
    }
    const sd = BAL.noise + (S.mgr.tactics.line - 1) * 0.6;
    const Y = BAL.dynasty; const dyn = assistant ? 0 : Math.min(Y.cap, (S.job.streak || 0) * Y.step) + clamp(((S.job.seasons || 0) - Y.staleFrom) * Y.stale, 0, Y.staleCap); // the champions are everyone's target
    const eff = c.q - worldPenalty(c) - dyn + mgrBonus + (assistant ? 0 : formNow() * BAL.formWeight + shapeBonus(c) + (S.janQ || 0) + (has('disciplinarian') ? BAL.trait.disciplinarian * BAL.formWeight : 0)) + (z == null ? gauss() : z) * sd;
    return { mgrBonus, eff };
  }
  // Top of the table on strength: how likely you are to hold on, from your lead over the nearest challenger.
  const titleHold = (eff, rs) => clamp(BAL.titleHold + (eff - Math.max(-Infinity, ...rs)) * BAL.titleGap, BAL.titleHold, BAL.titleMax) + (S.job && S.job.role === 'head' && has('clutch') ? BAL.trait.clutch : 0);
  // The club you are fighting for the title: the strongest other side in your league.
  function titleRivalId(c) {
    const ids = D.CLUBS.map(x => x.id).filter(id => id !== c.id && club(id).league === c.league);
    return ids.sort((a, b) => club(b).q - club(a).q)[0] || null;
  }
  // ---------- Final day: two matches at once, the title on the line ----------
  const RACE_STANCE = { hold: [0.5, 0.45], bal: [1, 1], push: [1.35, 1.6], all: [1.75, 2.9] };
  function raceSetup(r) {
    const my = club(r.clubId); const rv = club(r.rivalId) || { q: my.q };
    let d, gd;
    if (r.side === 'ahead') { if (r.gap > 1.5) { d = 1; gd = Math.floor(rnd() * 4) - 1; } else { d = 0; gd = 1 + Math.floor(rnd() * 4); } }
    else if (r.gap > -0.9) { d = 0; gd = -(1 + Math.floor(rnd() * 3)); } else { d = -1; gd = Math.floor(rnd() * 4) - 1; }
    const base = 1.35 / 90; const edge = (a, b) => (a - b) / 45;
    return { side: r.side, d, gd, m: [0, 0], t: [0, 0], min: 0, feed: [],
      my: [base * clamp(1 + edge(my.q, r.oppQ), 0.6, 1.6), base * clamp(1 - edge(my.q, r.oppQ), 0.45, 1.4)],
      rv: [base * clamp(1 + edge(rv.q + clamp(r.rivalEff || 0, -3, 4) * 0.5, r.opp2Q), 0.6, 1.6) * 1.2, base * clamp(1 - edge(rv.q, r.opp2Q), 0.45, 1.4) * 0.85] };
  }
  // Your set-up for the day: how well the formation suits this squad and your style, and the pull of your name in the dressing room.
  const raceTac = r => { const c = club(r.clubId); return clamp(shapeEdge(c, S.mgr.formation) + clamp(S.mgr.rep - c.q, -6, 8) * 0.25, -4, 5); };
  const racePts = (a, b) => (a > b ? 3 : a === b ? 1 : 0);
  function raceTop(st) {
    const dp = st.d + racePts(st.m[0], st.m[1]) - racePts(st.t[0], st.t[1]); if (dp) return dp > 0;
    const dg = st.gd + (st.m[0] - st.m[1]) - (st.t[0] - st.t[1]); if (dg) return dg > 0;
    if (st.m[0] !== st.t[0]) return st.m[0] > st.t[0];
    return st.side === 'ahead';
  }
  // One minute of both matches. Returns the goals that went in: 'm0' you, 'm1' against you, 't0' them, 't1' against them.
  function raceStep(st, stance, R = rnd) {
    st.min += 1; const [f0, a0] = RACE_STANCE[stance] || RACE_STANCE.bal; const meTop = raceTop(st);
    const tac = st.tac || 0; const f = f0 * (1 + tac * 0.045); const a = a0 * (1 - tac * 0.035); // a shape that suits the squad scores more and leaks less
    const rs = !meTop ? [0.9, 0.9] : st.min >= 65 ? [1.5, 1.5] : [1.15, 1.1]; // they chase when they're second
    const g = [];
    const cl = has('clutch') ? [1.2, 0.85] : [1, 1]; // clutch: your side finds the extra gear on the final day
    if (R() < st.my[0] * f * cl[0]) { st.m[0] += 1; g.push('m0'); } if (R() < st.my[1] * a * cl[1]) { st.m[1] += 1; g.push('m1'); }
    if (R() < st.rv[0] * rs[0]) { st.t[0] += 1; g.push('t0'); } if (R() < st.rv[1] * rs[1]) { st.t[1] += 1; g.push('t1'); }
    return g;
  }
  // The title odds from here, if you keep this approach to the end: played out many times off the books (the real game's dice are untouched).
  function raceOdds(st, stance, n = 400) {
    let w = 0;
    for (let k = 0; k < n; k++) { const x = { ...st, m: [...st.m], t: [...st.t] }; while (x.min < 90) raceStep(x, stance, Math.random); if (raceTop(x)) w += 1; }
    return w / n;
  }
  function simulateSeason() {
    const job = S.job; const c = club(job.clubId); const L = league(c); const bg = D.BACKGROUNDS[S.mgr.bg];
    const assistant = job.role === 'assistant';
    const exp = expectedRank(c);
    const O = S.online && ONL.season; // online: the other player's season is part of this one
    const M0 = !O && S.mid && S.mid.t === S.rows.length && S.mid.me != null ? S.mid : null;
    let { mgrBonus, eff } = seasonStrength(c, M0 ? 0.94 * M0.me + 0.34 * gauss() : null); // the run-in follows on from your first half
    if (O && O.myEff != null) eff = O.myEff; // the strength you sent before the season
    let rank; let lead = 0; // lead: how far clear of the best rival this season (a runaway champion piles up points)
    if (O) {
      // Both players see the same table: the other clubs' luck comes from a shared seed, and the other player's club uses their own strength.
      const ot = O.other && !O.other.sab && !O.other.done && O.other.clubId && O.other.clubId !== c.id && O.other.league === c.league ? O.other : null;
      const g = seededGauss(`${O.seed}|${O.t}|${c.league}`);
      const rs = sharedRivals(c, ot && ot.clubId).map(q => q + g() * BAL.rivalNoise);
      rank = 1 + rs.filter(q => q > eff).length + (ot && ot.eff > eff ? 1 : 0); lead = eff - Math.max(...rs, ot && ot.eff != null ? ot.eff : -Infinity);
      if (rank === 1 && !ot && rnd() > titleHold(eff, rs)) rank = 2;
      if (O.copy) rank = O.copy.rank; // the same club as the other player: their season is your season
    } else {
      // Every rival has its own season; you finish where your strength lands among them.
      const rq = leagueRivals(c); const mz = S.mid && S.mid.t === S.rows.length && S.mid.z && S.mid.z.length === rq.length ? S.mid.z : null;
      const rs = rq.map((q, i) => q + BAL.rivalNoise * (mz ? 0.94 * mz[i] + 0.34 * gauss() : gauss())); // the run-in follows on from Christmas
      rank = 1 + rs.filter(q => q > eff).length; lead = eff - Math.max(...rs);
      // Neck and neck: the title goes to the final day, which you play. Until then, you're second.
      const gap = eff - Math.max(-Infinity, ...rs); const close = Math.abs(gap) < BAL.raceGap; const side = close && rank === 1 ? 'ahead' : close && rank === 2 ? 'behind' : null;
      if (side && S.lastOfCycle !== false && !assistant && S.mode !== 'simple' && !S.cycleRace && !S.raceQ && rnd() < BAL.raceChance) {
        const rid = titleRivalId(c); const mids = leagueRivals(c).sort((a, b) => a - b);
        if (rid) { S.cycleRace = { side, gap, clubId: c.id, rivalId: rid, league: c.league, oppQ: mids[Math.floor(mids.length * 0.35)] || c.q - 10, opp2Q: mids[Math.floor(mids.length * 0.45)] || c.q - 10, exp, rivalEff: Math.max(-Infinity, ...rs) - club(rid).q }; rank = 2; }
        else if (rank === 1 && rnd() > titleHold(eff, rs)) rank = 2;
      } else if (rank === 1 && rnd() > titleHold(eff, rs)) rank = 2; // pipped on the final day
    }
    if (rank === 1 && !S.cycleRace && BAL.parity[c.league] && rnd() < BAL.parity[c.league]) rank = 2; // top of the table, beaten in the play-offs
    if (!assistant && !S.cycleRace) S.job.streak = (S.job.streak || 0) * BAL.dynasty.keep + (rank === 1 ? 1 : 0); // recent titles, fading; a final day settles it when it's played
    const winPct = clamp(0.74 - (rank - 1) / (L.size - 1) * 0.56 + gauss() * 0.03, 0.12, 0.86);
    const mid = (L.lo + L.hi) / 2; const big = has('biggame') && !assistant ? BAL.trait.biggame : 1;
    const won = [];
    // A final is played out as a penalty shootout by the player (one per stretch of seasons).
    // Online: every final is noted, and if the other player reached the same final earlier this season, you meet them in it.
    const fins = [];
    const finKey = t => (t.type === 'cup' ? `cup|${L.c}` : `${t.type}|${t.name}`);
    const final = (t, oppOf) => {
      const key = finKey(t); const lead = O && O.first && !O.copy ? (O.first.fins || []).find(e => e.key === key && e.clubId !== c.id && clubBase(e.clubId)) : null;
      if (lead) {
        const oc = club(lead.clubId); const opp = { name: oc.name, short: oc.short, p: oc.p, s: oc.s, q: oc.q };
        if (!lead.play) { const w = !lead.won; if (w) won.push(t); fins.push({ key, clubId: c.id, play: false, won: w }); return; }
        if (!assistant && !S.cycleFinal && S.mode !== 'simple') { S.cycleFinal = { ...t, clubId: c.id, opp, leagueWon: rank === 1, myQ: c.q, mode: lead.mode, key }; fins.push({ key, clubId: c.id, play: true, q: c.q, mode: lead.mode }); return; }
        S.online.follow = { t: O.t, key, same: false, fin: { ...t, clubId: c.id } }; fins.push({ key, clubId: c.id, follow: true }); return;
      }
      if (assistant || S.cycleFinal || S.mode === 'simple' || (t.type === 'cup' && rnd() > BAL.cupShootout)) { const w = rnd() < BAL.autoFinal; if (w) won.push(t); fins.push({ key, clubId: c.id, play: false, won: w }); return; }
      S.cycleFinal = { ...t, clubId: c.id, opp: oppOf(), leagueWon: rank === 1, myQ: c.q, mode: rnd() < BAL.talkFinal ? 'talk' : 'pens', key };
      fins.push({ key, clubId: c.id, play: true, q: c.q, mode: S.cycleFinal.mode });
    };
    const otherId = O && O.other && O.other.clubId; // a random final opponent is never the other player's club
    // Cup finals are usually against one of the country's stronger sides.
    const domesticOpp = () => {
      const pool = D.CLUBS.map(x => club(x.id)).filter(x => D.LEAGUES[x.league].c === L.c && x.id !== c.id && x.id !== otherId);
      const weights = pool.map(x => Math.pow(Math.max(1, x.q - 45), 3)); let roll = rnd() * weights.reduce((a, b) => a + b, 0);
      const o = pool.find((x, k) => (roll -= weights[k]) <= 0) || pool[0] || pick(D.CLUBS);
      return { name: o.name, short: o.short, p: o.p, s: o.s, q: o.q };
    };
    const TF = topFlight(L.c) || L; const cupMid = (TF.lo + TF.hi) / 2;
    const continentalOpp = () => { const south = A.isSouth(L.c); const ok = x => { const XL = D.LEAGUES[x.league]; return x.id !== c.id && x.id !== otherId && x.q >= (south ? 62 : 74) && (XL.top || XL.cont) && A.isSouth(XL.c) === south && XL.c !== L.c; }; const o = pick(D.CLUBS.filter(ok)) || pick(D.CLUBS.filter(x => x.q >= 80)); return { name: o.name, short: o.short, p: o.p, s: o.s, q: o.q }; };
    if (rank === 1) won.push({ type: 'league', name: L.name, league: c.league });
    let games = L.games + 2 + Math.floor(rnd() * 4);
    if (rnd() < clamp(0.0005 + (eff - cupMid) / (TF.hi - TF.lo) * BAL.cupSlope, 0.0005, BAL.cupMax) * big * BAL.finalBoost) { final({ type: 'cup', name: A.CUPS[L.c] || 'Domestic cup', league: c.league }, domesticOpp); games += 2; }
    const lastRank = c.lastRank || Math.round(expectedRank(c));
    if ((L.top && lastRank <= 4) || (L.cont && lastRank <= 2)) {
      games += 6 + Math.floor(rnd() * 7);
      const ch = L.top ? BAL.cont.find(([t]) => eff >= t)[1] : (eff >= 80 ? BAL.contSmall[0] : BAL.contSmall[1]);
      if (rnd() < ch * big * BAL.finalBoost) { const t = { type: 'continental', name: A.continental(L.c), country: L.c }; if (S.cycleFinal && S.cycleFinal.type === 'cup' && !assistant) { const old = S.cycleFinal; S.cycleFinal = null; const w = rnd() < BAL.autoFinal; if (w) won.push({ type: old.type, name: old.name, league: old.league }); const e = fins.find(x => x.key === old.key); if (e) { e.play = false; e.won = w; } if (old.key && S.online && S.online.follow && S.online.follow.key === old.key) S.online.follow = null; } final(t, continentalOpp); games += 2; }
    } else if (L.top && lastRank <= 7) {
      games += 6 + Math.floor(rnd() * 6);
      if (rnd() < (eff >= 82 ? BAL.shield[0] : BAL.shield[1]) * big) won.push({ type: 'shield', name: A.secondTier(L.c), country: L.c });
    }
    if (O && O.copy) { won.length = 0; O.copy.won.forEach(t => won.push({ ...t })); const lf = (O.copy.fins || []).find(e => e.play && e.clubId === c.id); if (lf) S.online.follow = { t: O.t, key: lf.key, same: true, fin: { ...lf.t, clubId: c.id } }; }
    // League record follows the finishing position; cup and continental games add to the totals.
    const LG = L.games;
    const runaway = rank === 1 ? clamp(lead, 0, 12) : 0; // champions who are far clear of the rest win more and lose less
    const ppg = clamp(2.25 - (rank - 1) / (L.size - 1) * 1.6 + runaway * 0.02 + gauss() * 0.05, 0.45, 2.3 + runaway * 0.02);
    let lD = clamp(Math.round(LG * (0.2 + rnd() * 0.1)), 0, LG);
    let lW = clamp(Math.round((ppg * LG - lD) / 3), 0, LG - lD); let lL = LG - lW - lD;
    if (lL < 1 && LG > 0) { lL = 1; if (lD > 0) lD -= 1; else lW -= 1; } // someone always beats you once, unless...
    if (runaway > BAL.unbeaten[0] && rnd() < Math.min(BAL.unbeaten[2], (runaway - BAL.unbeaten[0]) * BAL.unbeaten[1])) { lD += lL; lL = 0; } // an unbeaten season: only for a champion far ahead of everyone
    const extra = games - LG; const eW = Math.round(extra * winPct); const eD = Math.round((extra - eW) * 0.35);
    const W = lW + eW; const Dr = lD + eD; const Lo = games - W - Dr;
    const table = { pos: rank, pts: lW * 3 + lD - (worldPenalty(c) ? 10 : 0), W: lW, D: lD, L: lL, size: L.size, key: c.league, down: !!L.down && rank > L.size - 3, up: !!L.up && rank <= 2 };
    const tags = [];
    let patch = { lastRank: rank };
    const PR = playoffRules(c.league);
    if (O && O.copy) Object.assign(table, O.copy.table);
    const playoff = O && O.copy ? O.copy.playoff : playoffSeason(c, rank, c.q + mgrBonus + (assistant ? 0 : formNow() * BAL.formWeight * 0.5 + shapeBonus(c)));
    if (playoff && playoff.won && O && O.blockPO) losePlayoffFinal(playoff); // the other player already went up through these play-offs
    if (playoff && playoff.won && playoff.trophy) won.push({ type: 'playoff', name: playoff.trophy, league: c.league });
    const promoted = !!L.up && (rank <= PR.auto || (playoff && playoff.won));
    table.up = promoted; if (playoff) table.playoff = playoff;
    if (promoted) { const up = D.LEAGUES[L.up]; patch = { ...patch, league: L.up, q: Math.max(c.q + 2, up.lo + 1 + (c.own ? (up.hi - up.lo) * 0.2 : 0)), lastRank: undefined }; patch.st = Math.min(patch.q, up.lo + (up.hi - up.lo) * 0.3); tags.push('up'); } // newly promoted: staying up is the target // an owner reinvests after going up
    else if (L.down && rank > L.size - 3) { const dn = D.LEAGUES[L.down]; patch = { ...patch, league: L.down, q: Math.min(c.q - 2, dn.hi - 2), lastRank: undefined, st: clamp(stature(c), dn.lo, dn.hi) }; tags.push('down'); } // a relegated club expects to bounce back
    else if (!assistant) {
      const growth = worldGrowth(c) + (rank === 1 ? 1 : 0) + (bg.develop ? 0.6 : 0) + (has('youth') ? BAL.trait.youth : 0) + (won.length ? 0.4 : 0) - (rank > exp + 4 ? 0.8 : 0);
      // Squads turn over: quality drifts back toward the club's natural level for its league.
      // Your own club grows with you: the owner keeps investing, so it climbs toward the top of its league instead.
      const nb = clamp((c.nb || 0) + (rank === 1 ? BAL.build.title : rank <= exp - 3 ? BAL.build.over : rank > exp + 4 ? BAL.build.under : 0), 0, BAL.build.cap); if (nb !== (c.nb || 0)) patch.nb = nb;
      const natural = c.own ? (L.top ? L.hi - 15 : L.hi - 6) : clamp(clubBase(c.id).q + nb, L.lo - 2, L.hi);
      patch.q = clamp(c.q + growth + (c.own ? BAL.ownGrowth : 0) + (natural - c.q) * (c.own ? 0.14 : 0.12), 35, 95);
    }
    if (!patch.league && c.st != null) { const q2 = patch.q != null ? patch.q : c.q; const st = c.st + (q2 - c.st) * BAL.statureCatch; patch.st = Math.abs(st - q2) < 0.4 ? undefined : st; } // expectations catch up with the squad
    if (O && O.copy) patch = { ...O.copy.patch };
    setClub(c.id, patch);
    if (O) ONL.out = { fins: fins.map(e => (e.play ? { ...e, t: S.cycleFinal && S.cycleFinal.key === e.key ? { type: S.cycleFinal.type, name: S.cycleFinal.name, league: S.cycleFinal.league, country: S.cycleFinal.country } : null } : e)), clubId: c.id, league: c.league, rank, won: won.map(t => ({ ...t })), table: { ...table }, playoff, patch, poWon: !!(playoff && playoff.won) };

    // Achievement flags for this season
    const types = won.map(t => t.type);
    if (!assistant) {
      if (types.includes('league') && types.includes('cup')) S.flags.double = true;
      if (types.includes('league') && types.includes('cup') && types.includes('continental')) S.flags.treble = true;
      if (L.down && exp >= L.size - 3 && rank <= L.size - 3) S.flags.escape = true;
      if (rank === 1 && exp >= 5) S.flags.underdog = true;
      if (rank === 1 && L.c === S.mgr.nation) S.flags.home = true;
      if (tags.includes('up')) { S.flags.promoted = true; S.promotions += 1; (S.promoLog = S.promoLog || []).push({ from: c.league, clubId: c.id, age: S.mgr.age }); }
      if (tags.includes('down')) (S.downLog = S.downLog || []).push({ from: c.league, clubId: c.id, age: S.mgr.age });
      if (rank === L.size) S.flags.bottom = true;
      if (rank === 1 && !L.up && exp >= 10) S.flags.miracle = true;
    }

    // Reputation & board trust
    const perf = (exp - rank) / (L.size - 1) * 12;
    if (!assistant) { const op = overPts(L, exp, rank); if (op > 0) { S.over = Math.round(((S.over || 0) + op) * 10) / 10; (S.overLog = S.overLog || []).push({ age: S.mgr.age, clubId: c.id, league: c.league, exp: Math.round(exp), pos: rank, pts: op }); } }
    // REP reacts to what happens: big moments move it a lot, in both directions, scaled by the league's prestige.
    let dRep;
    if (assistant) dRep = 1.9 * bg.learn * clamp((62 - S.mgr.rep) / 14, 0, 1); // learning on the staff tops out
    else {
      const P = prestige(L); const prime = clamp((BAL.expEnd - S.mgr.age) / 10, 0, 1);
      const R = BAL.repEvent;
      const room = clamp((c.q + BAL.repRoom[0] - S.mgr.rep) / BAL.repRoom[1], 0, 1); // a small club can only make you so famous
      let up = (BAL.expGain * bg.learn * prime + (S.mgr.age < 52 ? BAL.youngGain * bg.learn : 0)) * room;
      let down = 0; let big = 0;
      const swing = perf * BAL.repSwing * P; if (swing > 0) up += swing * bg.learn; else down += swing;
      won.forEach(t => { const v = { league: R.title * lgPrestige(L), cup: R.cup * lgPrestige(TF || L), continental: A.isSouth(L.c) ? R.libertadores : R.continental, shield: A.isSouth(L.c) ? R.sudamericana : R.shield, playoff: R.playoff * Math.max(lgPrestige(L), 0.3) }[t.type] || 0; if ((t.type === 'league' && (L.top || (!L.up && lgPrestige(L) >= 0.3))) || t.type === 'continental') big += v; else up += v; /* a title in a known league makes your name: the next big job calls */ });
      // Giant-killing: the further the squad sits below the usual winners, the bigger the name it makes you.
      const ref = t => t.type === 'playoff' ? 0 : t.type === 'league' ? L.hi : t.type === 'cup' ? TF.hi : (A.isSouth(L.c) ? BAL.upsetRef[t.type] - 8 : BAL.upsetRef[t.type]);
      const upset = won.reduce((a, t) => a + (ref(t) ? BAL.upset * clamp((ref(t) - c.q - 4) / 12, 0, 1.5) * (t.type === 'league' && !L.top ? P : 1) : 0), 0);
      if (tags.includes('up')) up += R.promotion * Math.max(P, 0.5);
      if (tags.includes('down')) down -= R.relegation;
      if (c.q >= L.hi - 4 && rank > 3) down -= R.bigClubFlop; // giants expect to be near the top
      if (S.mgr.rep > L.hi + 6) { up *= 0.4; big *= 0.4; }   // a big name dominating a small league earns little
      up += upset;
      if (tags.includes('up') && has('promoter')) up += R.promotion;
      if (has('media')) { up *= 1 + BAL.trait.media; big *= 1 + BAL.trait.media; }
      if (has('loyalist') && job.seasons >= 2) up += BAL.trait.loyalist;
      dRep = softGain(up) + (big > 0 && S.mgr.rep > BAL.repEasy ? big * clamp((99 - S.mgr.rep) / BAL.repCapBig, 0.1, 1) : big) + down;
    }
    const WS = !assistant && S.world ? worldSeason(c, L, rank, tags, job, eff, won) : null; // the world's storylines judge your season too
    if (WS) { dRep += WS.rep; WS.tags.forEach(t => tags.push(t)); }
    if (S.mgr.age >= BAL.fadeAge) dRep -= BAL.fade * (1 + (S.mgr.age - BAL.fadeAge) / 5); // the game moves on
    S.mgr.rep = clamp(Math.round((S.mgr.rep + dRep) * 10) / 10, Math.max(20, S.mgr.peak - BAL.repFloor), 99); // a big name never falls all the way
    S.mgr.peak = Math.max(S.mgr.peak, S.mgr.rep);
    let sacked = false; const awards = [];
    if (!assistant) {
      // Big clubs expect results: bad seasons cost far more trust and the sack comes sooner.
      // The board judges the season by its grade and remembers bad runs. Big clubs react harder.
      const gScore = (exp - rank) / Math.max(1, L.size - 1) * 10 + won.reduce((a, t) => a + ({ league: 4, cup: 2, continental: 5, shield: 2, playoff: 1 }[t.type] || 0), 0) + (tags.includes('up') ? 3 : 0) - (tags.includes('down') ? 4 : 0);
    table.grade = gradeOf(gScore); table.target = Math.round(exp); table.league = L.name;
      const pressure = clamp((c.q - BAL.pressureFrom) / 12, 0, 1.3); const miss = rank - exp;
      const gradeTrust = { 'A+': 12, A: 9, 'A-': 6, 'B+': 4, B: 2, 'B-': 0, 'C+': -4, C: -8, 'C-': -12, D: -22, F: -32 }[table.grade];
      const before = job.trust;
      job.badRun = table.grade[0] >= 'C' && table.grade !== 'C+' ? (job.badRun || 0) + 1 : 0; // a C+ is a warning, not a bad season
      job.trust += (gradeTrust < 0 ? gradeTrust * (1 + pressure) : gradeTrust) - (job.badRun >= 2 ? BAL.badRunCost * job.badRun : 0);
      job.trust += won.reduce((a, t) => a + ({ league: 28, cup: 10, continental: 32, shield: 14, playoff: 6 }[t.type] || 0), 0) + (tags.includes('up') ? 25 : 0) - (tags.includes('down') ? 45 : 0) - (miss > 1 ? miss * BAL.missCost * pressure : 0) + (has('loyalist') && job.seasons >= 2 ? 4 : 0);
      if (has('thickskin') && job.trust < before) job.trust = before - (before - job.trust) * (1 - BAL.trait.thickskin);
      if (WS) { const st = storyOf(c.id); const pat = WS.nopat ? 1 : st && STORY[st.k].pat || 1; if (job.trust < before) job.trust = before - (before - job.trust) * pat; job.trust += WS.trust; }
      if (job.ultimatum) {
        job.ultimatum = false;
        if (rank <= exp + 0.5 || won.length) { job.trust = Math.max(job.trust, 38); tags.push('saved'); } else { sacked = true; tags.push('ultfail'); }
      }
      job.trust = clamp(job.trust, 0, 100);
      if (job.trust < 14 + BAL.sackBar * pressure) sacked = true;
      if (job.badRun >= 3 && !won.length) sacked = true; // three poor seasons in a row
      // A final won under an ultimatum buys a full season: only a disaster ends it.
      if (job.owner) { sacked = false; job.trust = Math.max(job.trust, 60); }
      if ((storyOf(c.id) || {}).k === 'loyal') { sacked = false; job.trust = Math.max(job.trust, 25); } // they never sack anyone
      if (sacked && job.seasons === 0 && !['D', 'F'].includes(table.grade) && !tags.includes('down') && !tags.includes('ultfail')) { sacked = false; job.trust = Math.max(job.trust, 24); } // boards give a new manager one season
      if (job.grace) { job.grace = false; if (sacked && !['D', 'F'].includes(table.grade) && !tags.includes('down')) { sacked = false; job.trust = Math.max(job.trust, 20); } }
      // League award for the champion or a club that hugely outperformed; a world award for the very best.
      // Champions usually win it; otherwise only a promoted side or a top-four overachiever.
      if ((rank === 1 && rnd() < BAL.awardChamp) || (rank > 1 && (tags.includes('up') || rank <= 4) && rank <= exp - 5 && rnd() < BAL.awardOver)) awards.push({ kind: 'league', name: L.name + ' Manager of the Year', league: c.league });
      // World award: the European champions' manager most years, rarely anyone else.
      const euro = types.includes('continental') && !A.isSouth(L.c);
      if ((euro && rnd() < (rank === 1 ? 0.7 : 0.45)) || (types.includes('continental') && !euro && rnd() < 0.1) || (L.top && rank === 1 && S.mgr.rep >= 82 && rnd() < 0.08)) awards.push({ kind: 'world', name: 'World Manager of the Year' });
      awards.forEach(a => { S.awards.push({ ...a, age: S.mgr.age, clubId: c.id }); addRep(a.kind === 'world' ? 2.5 : 1); });
      S.mgr.peak = Math.max(S.mgr.peak, S.mgr.rep);
    }
    job.seasons = (job.seasons || 0) + 1;
    // Season grade: the finish against the board's target, plus silverware and promotion or relegation.
    return { games, W, D: Dr, L: Lo, rank, exp, won, tags, sacked, table, awards };
  }

  const NT_STAGES = [[91, 'Final'], [87, 'Semi-final'], [82, 'Quarter-final'], [75, 'Round of 16'], [-99, 'Group stage']];
  const NT_ORDER = ['Group stage', 'Round of 16', 'Quarter-final', 'Semi-final', 'Final', 'Winners'];
  // Regional tournaments are judged against the region's best side, not the world's.
  const ntField = (nat, world) => (world ? D.NATIONS : D.NATIONS.filter(x => A.confedOf(x.code) === A.confedOf(nat.code)));
  // Qualifying: you play your own region for a share of the places. The last places go to whoever is in form.
  function ntQualify(nat, tname) {
    const world = tname === 'World Cup'; const conf = A.confedOf(nat.code);
    const share = (world ? BAL.ntQual.world[conf] : BAL.ntQual.regional[conf]) ?? 1;
    const field = D.NATIONS.filter(x => A.confedOf(x.code) === conf).sort((a, b) => b.q - a.q); const slots = Math.round(field.length * share);
    if (slots >= field.length) return { ok: true, p: 1 };
    const cut = (field[slots - 1].q + field[slots].q) / 2;
    const my = nat.q + (S.mgr.rep - 65) * 0.18 + (has('biggame') ? 1 : 0);
    const p = clamp(1 / (1 + Math.exp(-(my - cut) / BAL.ntQual.scale)), 0.03, 0.995);
    return { ok: rnd() < p, p: Math.round(p * 100) / 100 };
  }
  // How strong you are in this tournament's field: the federation sets its target from it.
  function ntRel(nat, tname) { const world = tname === 'World Cup'; const field = ntField(nat, world); const topQ = Math.max(...field.map(x => x.q)); return world ? nat.q : nat.q + (BAL.regionalTop - topQ) - (field.length < 6 ? 3 : 0); }
  const ntTargetOf = rel => (BAL.ntTarget.find(([x]) => rel >= x) || [0, null])[1];
  const NT_GOAL = { 'Round of 16': 'get out of the group', 'Quarter-final': 'reach the quarter-finals', 'Semi-final': 'reach the semi-finals' };
  // The federation's verdict on a tournament: praise, a warning, or the sack. A second miss in a row is the end; so is a big miss, more often than not.
  function ntJudge(stage, target, nat, rel = 80) {
    const NT = ['Group stage', 'Round of 16', 'Quarter-final', 'Semi-final', 'Final', 'Winners']; const got = NT.indexOf(stage); // -1: did not qualify
    // Going further than expected is worth more the smaller you are: every round past the expectation counts, scaled up for weaker sides.
    const under = 1 + clamp((80 - rel) / 10, 0, BAL.ntUnder); const past = d0 => Math.round(d0 * under * 10) / 10;
    if (!target) {
      if (got === -1) return { k: 'none', text: `You didn't qualify. Nobody really expected ${nat.name} to.` };
      if (got >= 1) return { k: 'proud', rep: past(got), text: got >= 3 ? `Nobody expected ${nat.name} to get anywhere near this far. You're a national hero.` : got === 2 ? `A quarter-final for ${nat.name}! Nobody expected that. The country loves you.` : `Out of the group, against the odds. ${nat.name} are proud of you.` };
      return { k: 'none', text: 'No target was set. The federation is happy enough.' };
    }
    const d = got - NT.indexOf(target); const warned = !!(S.nt && S.nt.warn);
    if (got === -1 && !warned && rnd() >= BAL.ntSackBig) return { k: 'warn', target, text: `You failed to even qualify. The federation stands by you, just. One more miss and you're gone.` };
    if (got === -1) return { k: 'sacked', target, text: `Failing to qualify was unforgivable. The ${nat.name} federation has let you go.` };
    if (d >= 2) return { k: 'beat', target, rep: Math.max(BAL.ntRepJudge.beat, past(d)), text: `Target smashed. Asked to ${NT_GOAL[target]}, you went much further.` };
    if (d >= 0) return { k: 'met', target, rep: d ? Math.max(BAL.ntRepJudge.met, past(d)) : BAL.ntRepJudge.met, text: `Target met: ${NT_GOAL[target]}. The federation is pleased.` };
    if (d === -1 && !warned) return { k: 'warn', target, text: `Target missed: ${NT_GOAL[target]}. The federation backs you, but that's your one warning.` };
    if (d <= -2 && !warned && rnd() >= BAL.ntSackBig) return { k: 'warn', target, text: `Well short of the target (${NT_GOAL[target]}). You survive, just. One more miss and you're gone.` };
    return { k: 'sacked', target, text: warned ? `Target missed again (${NT_GOAL[target]}). The ${nat.name} federation has let you go.` : `Far short of the target (${NT_GOAL[target]}). The ${nat.name} federation has let you go.` };
  }
  function ntApplyJudge(j) {
    const x = j.rep != null ? j.rep : BAL.ntRepJudge[j.k] || 0;
    if (x > 0) addRep(x); else if (x < 0) S.mgr.rep = clamp(S.mgr.rep + x, Math.max(20, S.mgr.peak - BAL.repFloor), 99);
    if (j.k === 'sacked') S.flags.ntSacked = true;
    if (j.k === 'sacked' && S.nt) S.ntBan = { ...(S.ntBan || {}), [S.nt.code]: S.mgr.age + 8 }; // the federation that sacked you won't call again for years
    if (S.nt) { if (j.k === 'warn') S.nt.warn = 1; else if (j.k !== 'sacked') S.nt.warn = 0; }
    return j.k === 'sacked';
  }
  function ntScore(nat, tname) {
    const world = tname === 'World Cup'; const field = ntField(nat, world); const topQ = Math.max(...field.map(x => x.q));
    const rel = world ? nat.q : nat.q + (BAL.regionalTop - topQ) - (field.length < 6 ? 3 : 0); // small regions are no shortcut
    // Played round by round: get out of the group, then beat ever stronger sides. Even the best team in the world loses most tournaments.
    const T = BAL.nt; const my = nat.q + (S.world && S.world.nat === nat.code ? 4 : 0) + (S.mgr.rep - 65) * 0.18 + (has('biggame') ? 1.5 : 0) + gauss() * T.form;
    const others = field.filter(x => x.code !== nat.code).sort((a, b) => b.q - a.q); const lg = x => 1 / (1 + Math.exp(-x));
    const opp = ([a, b]) => { const lo = Math.min(a, others.length - 1), hi = Math.min(b, others.length - 1); return others[lo + Math.floor(rnd() * (hi - lo + 1))].q; };
    let k = 0;
    if (others.length && rnd() < lg((my - others[Math.floor(others.length / 2)].q + T.groupEdge) / T.groupScale)) { k = 1; for (const w of T.rounds) { if (rnd() < lg((my - opp(w) - T.oppEdge) / T.scale)) k += 1; else break; } }
    return { rel, score: [0, 76, 83, 88, 92][k] }; // the stage reached, on the old score scale
  }
  // The tournament you play this season, if there is one.
  // One calendar for everyone: a tournament every other summer, World Cup and regional cup in turn, the same years on every screen.
  const tourneyAt = (t, code) => (t % 2 === 1 ? (Math.floor(t / 2) % 2 === 0 ? 'World Cup' : A.regionalCup(code)) : null);
  // The year on that calendar: the shared season count online (one season per turn), your age offline (several seasons can share a turn).
  const calYear = () => (S.online ? S.rows.length : S.mgr.age);
  const nextTourney = code => { const y0 = calYear(); let t = y0; while (t % 2 !== 1) t += 1; return { name: tourneyAt(t, code), in: t - y0 }; };
  function ntUpcoming() {
    if (!S.nt || !S.job) return null;
    const nat = nationBy(S.nt.code); const name = tourneyAt(calYear(), nat.code); return name ? { nat, name } : null;
  }
  function simulateNationalSeason() {
    const nat = nationBy(S.nt.code); const rec = { P: 9, W: 0, D: 0, L: 0, stage: null, won: false, code: nat.code };
    const wp = clamp(0.32 + (nat.q - 70) / 55 + (S.mgr.rep - 60) / 220, 0.15, 0.82);
    rec.W = clamp(Math.round(rec.P * (wp + gauss() * 0.06)), 0, rec.P); rec.D = Math.round((rec.P - rec.W) * 0.45); rec.L = rec.P - rec.W - rec.D;
    S.nt.seasons += 1;
    const tname = tourneyAt(calYear(), nat.code);
    // Qualifying first (online it was drawn before the season, with the tournament).
    const preQ = tname && S.nt.pre && S.nt.pre.t === S.rows.length && S.nt.pre.name === tname ? S.nt.pre.q || { ok: true, p: 1 } : null; // drawn before qualifying existed: you're in
    const Q = tname ? preQ || ntQualify(nat, tname) : null;
    if (tname && !Q.ok) {
      S.nt.pre = null; const rel = ntRel(nat, tname);
      rec.dnq = { name: tname, code: nat.code, p: Q.p, age: S.mgr.age }; S.flags.dnq = true; rec.target = ntTargetOf(rel);
      rec.judge = ntJudge('Did not qualify', rec.target, nat, rel); rec.dnq.judge = rec.judge; rec.dnq.target = rec.target;
      if (ntApplyJudge(rec.judge)) rec.fired = true;
    } else if (tname) {
      if (Q.p < 0.6) { rec.qual = Q.p; if (Q.p < 0.35) S.flags.longshot = true; addRep(BAL.ntQual.rep * (0.6 - Q.p)); } // qualifying as an outsider makes your name
      const world = tname === 'World Cup';
      const field = ntField(nat, world);
      // Online, the tournament was drawn before the season (so both players know how far each side gets).
      const pre = S.nt.pre && S.nt.pre.t === S.rows.length && S.nt.pre.name === tname ? S.nt.pre : null; S.nt.pre = null;
      const { rel, score } = pre || ntScore(nat, tname);
      const stages = NT_STAGES;
      rec.stage = stages.find(([t]) => score >= t)[1];
      // You met the other online manager: a knockout tie decides how far you both go.
      const I = ONL.season && ONL.season.intl && ONL.season.intl.name === tname && ONL.season.intl.code === nat.code ? ONL.season.intl : null;
      if (I && I.k >= 1) { const idx = NT_ORDER.indexOf(rec.stage); rec.stage = I.res === 'win' ? NT_ORDER[Math.max(idx, I.k + 1)] : NT_ORDER[I.k]; }
      if (world) { const hosts = D.NATIONS.filter(x => x.code !== nat.code && x.q >= 70); rec.host = (I && I.host) || (hosts.length ? pick(hosts).code : null); rec.group = (I && I.group) || 'ABCDEFGH'[Math.floor(rnd() * 8)]; }
      rec.tournament = tname;
      S.nt.tournaments += 1;
      // Out of the group, offline or with no online meeting: you play the knockouts yourself after the season.
      const peerHere = !!(ONL.season && ONL.season.other && ONL.season.other.intl && ONL.season.other.intl.name === tname);
      if (S.mode !== 'simple' && !I && !peerHere && rec.stage !== 'Group stage') rec.open = ntOpen(nat, tname, field, rel);
      if (rec.open) rec.stage = 'Round of 16';
      const order = ['Winners', ...stages.map(s => s[1])];
      const better = (x, y) => !y || order.indexOf(x) < order.indexOf(y);
      if (better(rec.stage, S.ntTotals.best)) S.ntTotals.best = rec.stage;
      rec.bestHere = true;
      rec.P += 5; rec.W += rec.stage === 'Winners' ? 5 : rec.stage === 'Group stage' ? 1 : 3; rec.D += 1; rec.L = rec.P - rec.W - rec.D;
      if (rec.stage === 'Final' && !(I && I.k === 4) && !rec.open) {
        // Reaching the final: the player takes the penalties unless a club final is already waiting.
        const opp = pick(D.NATIONS.filter(x => x.code !== nat.code && x.q >= 80)) || pick(D.NATIONS);
        if (!S.cycleFinal && S.mode !== 'simple') { S.cycleFinal = { type: 'world', name: rec.tournament, nation: nat.code, myQ: nat.q, mode: rnd() < BAL.talkFinal ? 'talk' : 'pens', opp: { name: opp.name, short: opp.code, p: '#e7edf7', s: '#5b6b85', flag: opp.code, q: opp.q } }; }
        else if (rnd() < BAL.autoFinal) rec.stage = 'Winners';
      }
      if (rec.stage === 'Winners') { rec.won = true; addRep(worldOf(rec.tournament)[1]); S.trophies.push({ type: 'world', name: rec.tournament, clubId: null, age: S.mgr.age, nation: nat.code }); S.awards.push({ kind: 'intl', name: 'International Manager of the Year', age: S.mgr.age, nation: nat.code }); rec.award = true; }
      rec.target = ntTargetOf(rel);
      if (!rec.open) { rec.judge = ntJudge(rec.stage, rec.target, nat, rel); if (ntApplyJudge(rec.judge)) rec.fired = true; }
      rec.path = tournamentPath(nat, field, rec.stage);
      if (rec.open) { rec.path = rec.path.filter(m => m.round === 'Group'); const ko = new Set(rec.open.ko.map(k => k.opp)); const used = new Set([...ko, ...rec.path.map(m => m.opp)]); rec.path.forEach(m => { if (ko.has(m.opp)) { const o = field.find(x => x.code !== nat.code && !used.has(x.code)); if (o) { m.opp = o.code; used.add(o.code); } } }); }
      if (I) {
        const round = ['Group', 'Round of 16', 'Quarter-final', 'Semi-final', 'Final'][I.k]; const letter = I.res === 'win' ? 'W' : I.res === 'loss' ? 'L' : 'D';
        const m = I.k === 0 ? (rec.path.find(x => x.round === 'Group' && x.r === letter) || rec.path.find(x => x.round === 'Group')) : rec.path.find(x => x.round === round);
        if (m) {
          const used = new Set(rec.path.map(x => x.opp));
          rec.path.forEach(x => { if (x !== m && x.opp === I.opp) { const o = field.find(y => y.code !== nat.code && y.code !== I.opp && !used.has(y.code)); if (o) { x.opp = o.code; used.add(o.code); } } });
          Object.assign(m, { opp: I.opp, r: letter, gf: I.myG, ga: I.thG, pens: !!I.pens, online: I.who });
        }
      }
      const fin = rec.path.find(m => m.round === 'Final');
      if (fin && S.cycleFinal && S.cycleFinal.type === 'world' && S.cycleFinal.nation === nat.code) { const o = nationBy(fin.opp); S.cycleFinal.opp = { name: o.name, short: o.code, p: '#e7edf7', s: '#5b6b85', flag: o.code, q: o.q }; }
      else if (fin && fin.r === '?' ) fin.r = 'L';
    }
    ['P', 'W', 'D', 'L'].forEach(k => { S.ntTotals[k] += rec[k]; });
    const st = S.ntStints[nat.code] || (S.ntStints[nat.code] = { P: 0, W: 0, D: 0, L: 0, best: '', from: S.mgr.age, to: S.mgr.age, titles: 0 });
    ['P', 'W', 'D', 'L'].forEach(k => { st[k] += rec[k]; }); st.to = S.mgr.age + 1; if (rec.won) st.titles += 1;
    if (rec.stage) { const order = ['Winners', 'Final', 'Semi-final', 'Quarter-final', 'Round of 16', 'Group stage']; if (!st.best || order.indexOf(rec.stage) < order.indexOf(st.best)) st.best = rec.stage; }
    return rec;
  }

  // Match-by-match story of a tournament, ending where the team went out (or at the final).
  // ---------- Knockouts you play ----------
  // Your side for the summer and the four knockout opponents, drawn by world ranking like the simulated tournaments.
  function ntOpen(nat, tname, field, rel) {
    const T = BAL.nt; const my = nat.q + (S.world && S.world.nat === nat.code ? 4 : 0) + (S.mgr.rep - 65) * 0.18 + (has('biggame') ? 1.5 : 0) + gauss() * T.form;
    const others = field.filter(x => x.code !== nat.code).sort((a, b) => b.q - a.q); const pool = others.length >= 4 ? others : D.NATIONS.filter(x => x.code !== nat.code).sort((a, b) => b.q - a.q);
    const used = new Set();
    const ko = ['Round of 16', 'Quarter-final', 'Semi-final', 'Final'].map((round, k) => {
      const [a, b] = k < 3 ? T.rounds[k] : T.final; const lo = Math.min(a, pool.length - 1), hi = Math.min(b, pool.length - 1);
      let o = null; for (let tries = 0; tries < 12 && (!o || used.has(o.code)); tries++) o = pool[lo + Math.floor(rnd() * (hi - lo + 1))];
      if (used.has(o.code)) o = pool.find(x => !used.has(x.code)) || o; used.add(o.code);
      return { round, opp: o.code, q: o.q };
    });
    return { my: Math.round(my * 10) / 10, rel, ko };
  }
  // One knockout tie: goals each minute from the strength gap and your approach, then extra time and penalties.
  const ntTieSetup = (my, oq) => { const e = (my - oq - BAL.nt.oppEdge) / BAL.nt.play; const b = 1.3 / 90; return { e, r: [b * clamp(1 + e, 0.2, 2.6), b * clamp(1 - e, 0.2, 2.6)], g: [0, 0], min: 0 }; };
  function ntTieStep(st, stance, R = rnd) { st.min += 1; const [f, a] = RACE_STANCE[stance] || RACE_STANCE.bal; const out = []; if (R() < st.r[0] * f) { st.g[0] += 1; out.push(0); } if (R() < st.r[1] * a) { st.g[1] += 1; out.push(1); } return out; }
  function ntShootout(e, R = rnd) {
    const pm = clamp(0.76 + e * 0.12, 0.55, 0.92), po = clamp(0.76 - e * 0.12, 0.55, 0.92); const me = [], th = [];
    for (let k = 0; k < 30; k++) {
      me.push(R() < pm); th.push(R() < po); const a = me.filter(Boolean).length, b = th.filter(Boolean).length, n = me.length;
      if (n <= 5 ? (a > b + (5 - n) || b > a + (5 - n)) : a !== b) break;
    }
    return { me, th, win: me.filter(Boolean).length > th.filter(Boolean).length };
  }
  const ntTieDone = st => st.min >= 120 || (st.min >= 90 && st.g[0] !== st.g[1]);
  function ntTieOdds(st, stance, n = 300) {
    let w = 0;
    for (let k = 0; k < n; k++) { const x = { ...st, g: [...st.g] }; while (!ntTieDone(x)) ntTieStep(x, stance, Math.random); w += x.g[0] !== x.g[1] ? (x.g[0] > x.g[1] ? 1 : 0) : (ntShootout(x.e, Math.random).win ? 1 : 0); }
    return w / n;
  }
  const ntTieResult = (st, so) => ({ gf: st.g[0], ga: st.g[1], pens: !!so, et: st.min > 90, r: (so ? so.win : st.g[0] > st.g[1]) ? 'W' : 'L' });
  // Not played (reloaded mid-tournament, or the next season started): settle the rest at a balanced approach.
  function autoKnockouts(t) {
    const games = [];
    for (const k of t.open.ko) { const st = ntTieSetup(t.open.my, k.q); while (!ntTieDone(st)) ntTieStep(st, 'bal'); const so = st.g[0] === st.g[1] ? ntShootout(st.e) : null; const m = { round: k.round, opp: k.opp, ...ntTieResult(st, so) }; games.push(m); if (m.r === 'L') break; }
    return games;
  }
  // The knockouts decide how far you went: the record, the trophy, the REP, and the federation's verdict.
  function settleTourney(row, t, games) {
    if (!t.open) return; const o = t.open; t.open = null;
    games.forEach(m => t.path.push(m));
    const lost = games.find(m => m.r === 'L'); const stage = lost ? lost.round : 'Winners'; t.stage = stage;
    const order = ['Winners', 'Final', 'Semi-final', 'Quarter-final', 'Round of 16', 'Group stage'];
    const better = (x, y) => !y || order.indexOf(x) < order.indexOf(y);
    if (row.tourneys && row.tourneys[row.tourneys.length - 1] === t) row.ntStage = t.name + ': ' + stage;
    if (better(stage, S.ntTotals.best)) S.ntTotals.best = stage;
    const st = S.ntStints[t.code]; if (st && better(stage, st.best)) st.best = stage;
    if (stage === 'Winners') {
      if (st) st.titles += 1; addRep(worldOf(t.name)[1]);
      S.trophies.push({ type: 'world', name: t.name, clubId: null, age: t.age, nation: t.code });
      S.awards.push({ kind: 'intl', name: 'International Manager of the Year', age: t.age, nation: t.code });
      row.won.push('world'); row.cups.push({ type: 'world', name: t.name }); row.awards.push({ kind: 'intl', name: 'International Manager of the Year' });
      if (t.name === 'World Cup' && rnd() < 0.4) { const wa = { kind: 'world', name: 'World Manager of the Year', age: t.age }; S.awards.push(wa); row.awards.push(wa); }
      S.mgr.peak = Math.max(S.mgr.peak, S.mgr.rep); row.repEnd = Math.round(S.mgr.rep); row.headline = headline(row);
    }
    if (S.nt && S.nt.code === t.code) { t.judge = ntJudge(stage, t.target || null, nationBy(t.code), o.rel); if (ntApplyJudge(t.judge)) { S.nt = null; row.tags.push('ntout'); } row.repEnd = Math.round(S.mgr.rep); }
  }
  function settleOpenTourneys() { (S.rows || []).slice(-3).forEach(row => (row.tourneys || []).forEach(t => { if (t.open) settleTourney(row, t, autoKnockouts(t)); })); }
  function tournamentPath(nat, field, stage) {
    const order = ['Group stage', 'Round of 16', 'Quarter-final', 'Semi-final', 'Final', 'Winners'];
    const reached = order.indexOf(stage);
    const opps = field.filter(x => x.code !== nat.code); const pool = opps.length >= 4 ? opps : D.NATIONS.filter(x => x.code !== nat.code);
    const used = new Set(); const opp = () => { const list = pool.filter(x => !used.has(x.code)); const o = pick(list.length ? list : pool); used.add(o.code); return o.code; };
    const win = () => pick([[1, 0], [2, 0], [2, 1], [3, 1], [1, 0], [3, 0], [2, 1]]);
    const path = [];
    const through = reached >= 1;
    const groupRes = through ? pick([['W', 'W', 'D'], ['W', 'D', 'W'], ['W', 'L', 'W'], ['D', 'W', 'W'], ['W', 'W', 'L']]) : pick([['L', 'D', 'L'], ['D', 'L', 'D'], ['W', 'L', 'L'], ['L', 'L', 'D'], ['D', 'D', 'L']]);
    groupRes.forEach(r => { const [a, b] = win(); const d = pick([[0, 0], [1, 1], [2, 2]]); path.push({ round: 'Group', opp: opp(), r, gf: r === 'W' ? a : r === 'L' ? b : d[0], ga: r === 'W' ? b : r === 'L' ? a : d[1] }); });
    ['Round of 16', 'Quarter-final', 'Semi-final'].forEach((round, k) => {
      if (reached < k + 1) return;
      const lost = reached === k + 1; const pens = rnd() < 0.2;
      if (pens) { const g = pick([0, 1, 1, 2]); path.push({ round, opp: opp(), r: lost ? 'L' : 'W', gf: g, ga: g, pens: true }); }
      else { const [a, b] = win(); path.push({ round, opp: opp(), r: lost ? 'L' : 'W', gf: lost ? b : a, ga: lost ? a : b }); }
    });
    if (reached >= 4) path.push({ round: 'Final', opp: opp(), r: stage === 'Winners' ? 'W' : '?', gf: 1, ga: 1, pens: true });
    return path;
  }

  // Your rival's career runs alongside yours: a real season at a real club every year, a little better
  // than an average manager, moving up when they do well and down when they are sacked.
  function rivalClub(R, near) {
    const mine = S.job ? S.job.clubId : null; const home = D.NATIONS.find(n => n.code === S.mgr.nation);
    const open = D.CLUBS.filter(x => x.id !== mine && x.id !== R.clubId);
    let pool = open.filter(x => Math.abs(club(x.id).q - near) <= 4);
    if (!pool.length) pool = open.slice().sort((a, b) => Math.abs(club(a.id).q - near) - Math.abs(club(b.id).q - near)).slice(0, 12);
    if (!pool.length) return null;
    const local = pool.filter(x => S.job && club(x.id).league === club(S.job.clubId).league);
    const sameCountry = pool.filter(x => D.LEAGUES[x.league].c === (S.job ? D.LEAGUES[club(S.job.clubId).league].c : (home && home.code)));
    return pick(local.length && rnd() < 0.35 ? local : sameCountry.length && rnd() < 0.5 ? sameCountry : pool).id;
  }
  // The rival's career mirrors your start: same staff if you join one, a similar club in your league if you take charge.
  function rivalStart(card) {
    const R = S.rival; if (!R || R.brother || !S.job) return;
    const mine = club(S.job.clubId); const o = S.origin; const nm = R.name.split(' ')[0];
    R.path = []; R.rep = clamp(S.mgr.rep + gauss() * 1.5, 25, 70); R.peak = R.rep;
    if (card.type === 'assistant') {
      R.role = 'assistant'; R.clubId = mine.id;
      const booth = o === 'translator';
      R.news = booth ? `${R.name} translated in the booth next to you for years. Now you are both on the ${mine.name} staff.` : `${R.name} joins the ${mine.name} staff on the same day as you. Only one of you will get the top job.`;
      S.rivalIntro = { kind: booth ? 'rivalbooth' : 'rivaldugout', caption: booth ? `Two interpreters, one boss: you and ${nm} at ${mine.name}` : `You and ${nm}: two new assistants on the ${mine.name} bench`, o: { p: mine.p, s: mine.s, clubId: mine.id } };
    } else if (rnd() < BAL.rivalAsst) {
      // He is no better than you: no club gives him the top job yet, so he joins your staff.
      R.role = 'assistant'; R.clubId = mine.id;
      R.news = o === 'gamer' ? `${R.name}, your old online rival, could not land a job of his own. He signs on as your assistant at ${mine.name}.` : `${R.name} could not land a head job anywhere. He joins your ${mine.name} staff as your assistant, and wants your seat.`;
      S.rivalIntro = { kind: 'rivaldugout', caption: o === 'gamer' ? `From online rival to your assistant: ${nm} joins you at ${mine.name}` : `Your first job, and your new assistant is ${nm}. Keep an eye on him.`, o: { p: mine.p, s: mine.s, clubId: mine.id, lead: true } };
    } else {
      const same = D.CLUBS.map(x => club(x.id)).filter(x => x.league === mine.league && x.id !== mine.id).sort((a, b) => Math.abs(a.q - mine.q) - Math.abs(b.q - mine.q));
      R.role = 'head'; R.clubId = (pick(same.slice(0, 3)) || {}).id || rivalClub(R, mine.q);
      const rc = club(R.clubId);
      const kind = o === 'gamer' ? 'rivalgames' : 'rivalface';
      R.news = o === 'gamer' ? `${R.name} was your online rival for years. Now he has the ${rc.name} job, in your league.` : `${R.name} takes charge of ${rc.name} the same week, in the same league. The press smell a rivalry.`;
      S.rivalIntro = { kind, caption: o === 'gamer' ? `Online rivals for years. Now you and ${nm} manage in the same league` : `Same league, same week: you at ${mine.name}, ${nm} at ${rc.name}`, o: { p: mine.p, s: mine.s, clubId: mine.id, other: rc.id } };
    }
    rivalJoin(R, R.clubId, S.mgr.age);
  }
  // Founder easter egg: your lookalike evil twin starts his own club, AFC <your name>, in your division.
  function makeBrother(mine) {
    const last = S.mgr.last || 'Manager'; const id = 'evil-' + mine.league;
    S.custom[id] = { id, name: 'AFC ' + last, short: ('A' + mine.short).slice(0, 3), league: mine.league, q: mine.q, p: '#111111', s: '#dc2626', profile: pick(Object.keys(D.PHILOSOPHIES)), own: true, evil: true };
    setClub(id, { league: mine.league, q: mine.q });
    const first = pick(['Damien', 'Victor', 'Lucian', 'Dexter', 'Silas', 'Mordecai', 'Vance', 'Draven']);
    S.rival = { name: `${first} ${last}`, nation: S.mgr.nation, look: { ...S.mgr.look, evil: true }, brother: true, rep: S.mgr.rep, talent: 0.35, peakAge: 58, peak: S.mgr.rep, clubId: id, trophies: [], news: `Your twin brother ${first} has bought a club to spite you: ${S.custom[id].name}, same division.`, last: null, path: [], seasons: [] };
    rivalJoin(S.rival, id, S.mgr.age);
    S.rivalIntro = { kind: 'rivalface', caption: `${first} ${last}, your evil twin, founds ${S.custom[id].name} in your division`, o: { p: mine.p, s: mine.s, clubId: mine.id, other: id } };
  }
  function rivalJoin(R, id, age) { if (!id) return; R.path = R.path || []; const last = R.path[R.path.length - 1]; if (last && last.clubId === id) return; if (last) last.to = age; R.path.push({ clubId: id, from: age, to: age }); }
  function rivalTick(myT = null) {
    const R = S.rival; if (!R) return;
    if (!R.clubId) { R.clubId = rivalClub(R, R.rep - 2); rivalJoin(R, R.clubId, S.mgr.age - 1); }
    if (!R.clubId) return;
    const rc = club(R.clubId); const RL = league(rc); const ex = expectedRank(rc);
    // Like you, the rival gets more out of a squad as his name grows.
    const eff = rc.q + BAL.rivalEdge + (R.rep - 60) * BAL.repWeight + clamp(R.rep - rc.q, -BAL.standingCap, BAL.standingCap) * BAL.standing + (R.talent || 0) * 2 + gauss() * 1.6 - (R.streakClub === rc.id ? Math.min(BAL.dynasty.cap, (R.streak || 0) * BAL.dynasty.step) : 0);
    let rank = 1 + leagueRivals(rc).filter(q => q + gauss() * BAL.rivalNoise > eff).length;
    const shared = S.job && S.job.clubId === rc.id && myT && myT.key === rc.league; // the same club as you: the same season
    if (shared) rank = myT.pos;
    else if (myT && myT.key === rc.league && myT.pos === rank) rank += rank < RL.size ? 1 : -1; // two clubs cannot share a place
    // Your title race is still to be decided on the final day: he is either the side you're racing, or behind you both.
    const RQ = !shared && S.raceQ && S.raceQ.league === rc.league ? S.raceQ : null;
    if (RQ) { if (R.role !== 'assistant' && (rank <= 2 || rc.id === RQ.rivalId)) { RQ.rivalId = rc.id; RQ.vsRival = true; rank = 2; } else rank = Math.max(rank, rc.id === RQ.rivalId ? 2 : 3); }
    if (R.role === 'assistant') { // on a staff, like you were: learning, until a head job comes
      R.rep = clamp(R.rep + 1.7 * clamp((62 - R.rep) / 14, 0.1, 1) + gauss() * 0.4, 25, 94); R.peak = Math.max(R.peak, R.rep);
      R.last = { club: rc.id, pos: rank, size: RL.size, league: RL.name, won: [], age: S.mgr.age - 1 };
      const yours = S.job && S.job.role === 'head' && S.job.clubId === rc.id;
      let line = yours ? `${R.name} is still your assistant at ${rc.name}, and still wants your job.` : `${R.name} is still on the ${rc.name} staff (${rc.name} finished ${ordinal(rank)}).`;
      (R.seasons = R.seasons || []).push({ age: S.mgr.age - 1, clubId: rc.id, league: rc.league, pos: rank, won: [], rep: Math.round(R.rep), asst: true });
      if (R.path && R.path.length) R.path[R.path.length - 1].to = S.mgr.age - 1;
      if ((S.job && S.job.clubId !== rc.id && rnd() < 0.6) || (R.rep > 50 && rnd() < 0.35) || rnd() < 0.12) {
        const to = rivalClub(R, R.rep + 2); if (to) { R.role = 'head'; R.clubId = to; rivalJoin(R, to, S.mgr.age); line += yours ? ` He leaves your staff to take charge of ${club(to).name}. Now he is a rival, not a colleague.` : ` He leaves the staff to take charge of ${club(to).name}.`; R.moves = (R.moves || 0) + 1; }
      }
      R.news = line; return;
    }
    if (rank === 1 && BAL.parity[rc.league] && rnd() < BAL.parity[rc.league]) rank = 2; // beaten in the play-offs
    const won = []; R.over = Math.round(((R.over || 0) + overPts(RL, ex, rank)) * 10) / 10;
    R.racePend = RQ && RQ.vsRival ? { age: S.mgr.age - 1, league: rc.league, clubId: rc.id, ex } : null;
    R.streak = (R.streakClub === rc.id ? (R.streak || 0) * BAL.dynasty.keep : 0) + (rank === 1 ? 1 : 0); R.streakClub = rc.id;
    if (rank === 1) won.push({ type: 'league', name: RL.name, league: rc.league });
    if (rnd() < (rank <= 3 ? BAL.rivalCup[0] : BAL.rivalCup[1])) won.push({ type: 'cup', name: A.CUPS[RL.c] || 'Cup', league: rc.league, country: RL.c });
    if ((RL.top || RL.cont) && rank <= 3 && rc.q >= 84 && rnd() < BAL.rivalCont + (rc.q - 84) * 0.01) won.push({ type: 'continental', name: A.isSouth(RL.c) ? 'Copa Libertadores' : 'Champions League' });
    won.forEach(t => R.trophies.push({ ...t, age: S.mgr.age - 1, club: rc.name }));
    const pk = R.peakAge || 56; const drift = S.mgr.age < pk ? (BAL.rivalGrow + (R.talent || 0)) * clamp((rc.q + BAL.repRoom[0] - R.rep) / BAL.repRoom[1], 0, 1) : S.mgr.age > pk + 6 ? -0.9 : 0.1; // like yours, his name only grows past his club through results
    const gain = drift + clamp((ex - rank) * 0.45, -2.5, 2.5) + won.reduce((a, t) => a + ({ league: 3, cup: 1, continental: 4 }[t.type] || 0), 0) + gauss() * 0.8;
    // Like yours, the rival's REP climbs slowly near the top.
    R.rep = clamp(R.rep + (gain > 0 && R.rep > 72 ? gain * clamp((96 - R.rep) / BAL.rivalCap, 0.06, 1) : gain), 30, 94);
    R.peak = Math.max(R.peak, R.rep);
    R.last = { club: rc.id, pos: rank, size: RL.size, league: RL.name, won: won.map(t => t.name), age: S.mgr.age - 1 };
    let line = R.racePend ? `${R.name}'s ${rc.name} go into the final day neck and neck with you for the ${RL.name} title.` : `${R.name}'s ${rc.name} finished ${ordinal(rank)} (${RL.name})` + (won.length ? ` and won the ${won.map(t => t.type === 'league' ? t.name + ' title' : t.name).join(' and the ')}` : '') + '.';
    // Moves: sacked after a flop, poached after a great season, or your old club comes calling.
    let to = null, why = '';
    if (R.brother) { // the twin owns his club: it climbs and falls with him, and he never leaves
      const PR = playoffRules(rc.league); const upNow = RL.up && (rank <= PR.auto || (PR.seeds && rank >= PR.seeds[0] && rank <= PR.seeds[1] && rnd() < 0.3));
      if (upNow) { const U = D.LEAGUES[RL.up]; setClub(rc.id, { league: RL.up, q: Math.max(rc.q + 2, U.lo + 1 + (U.hi - U.lo) * 0.2) }); line += ` Promoted to the ${U.name}.`; }
      else if (RL.down && rank > RL.size - 3) { const Dn = D.LEAGUES[RL.down]; setClub(rc.id, { league: RL.down, q: Math.min(rc.q - 2, Dn.hi - 2) }); line += ` Relegated to the ${Dn.name}.`; }
      else { const nat = RL.top ? RL.hi - 15 : RL.hi - 6; setClub(rc.id, { q: clamp(rc.q + BAL.ownGrowth + (rank === 1 ? 1 : 0) + (nat - rc.q) * 0.14, 35, 95) }); }
      (R.seasons = R.seasons || []).push({ age: S.mgr.age - 1, clubId: rc.id, league: rc.league, pos: rank, won: won.map(t => t.type), rep: Math.round(R.rep) });
      if (R.path && R.path.length) R.path[R.path.length - 1].to = S.mgr.age - 1;
      R.news = line.replace(R.name + "'s ", 'Your evil twin ' + R.name.split(' ')[0] + "'s "); return;
    }
    const leftNow = S.lastLeft; S.lastLeft = null; // your old club only looks at him in the season after you leave
    if (R.racePend) { /* nobody moves before the final day */ }
    else if (rank > ex + 4 && rnd() < 0.6) { to = rivalClub(R, R.rep - 6); why = 'Sacked, then hired by'; R.rep = clamp(R.rep - 1.5, 30, 94); }
    else if (leftNow && leftNow !== R.clubId && (R.oldClubs || 0) < BAL.rivalOldMax && Math.abs(club(leftNow).q - R.rep) < 10 && rnd() < BAL.rivalOld) { to = leftNow; why = 'Now in charge of your old club,'; R.oldClubs = (R.oldClubs || 0) + 1; }
    else if (R.rep > rc.q + 2 && rnd() < (won.length ? 0.45 : R.rep > rc.q + 6 ? 0.4 : 0.18)) { to = rivalClub(R, R.rep + 1); why = 'Poached by'; } // outgrown his club: bigger ones call
    (R.seasons = R.seasons || []).push({ age: S.mgr.age - 1, clubId: rc.id, league: rc.league, pos: rank, won: won.map(t => t.type), rep: Math.round(R.rep) });
    if (R.path && R.path.length) R.path[R.path.length - 1].to = S.mgr.age - 1;
    if (to) { R.clubId = to; rivalJoin(R, to, S.mgr.age); line += ` ${why} ${club(to).name}.`; R.moves = (R.moves || 0) + 1; }
    R.news = line;
  }
  // The rival's biggest moment of the season, if any, becomes a cutscene after your own season.
  function rivalMoment(row, before, mine) {
    const R = S.rival; if (!R || !R.clubId) return null;
    const nm = R.name.split(' ')[0]; const you = S.job ? club(S.job.clubId) : null; const rc = club(R.clubId);
    const base = { p: you ? you.p : '#334155', s: you ? you.s : '#e2e8f0', clubId: you ? you.id : null, other: rc.id };
    const news = R.news || '';
    if (R.trophies.length > before.cups) {
      const t = R.trophies[R.trophies.length - 1]; const big = t.type === 'continental' || t.type === 'league';
      if (big || rnd() < 0.7) return { kind: 'rivaltv', caption: `${nm} lifts the ${t.type === 'league' ? t.name + ' title' : t.name} with ${t.club}. You watch it on TV.`, o: { ...base, trophy: { type: t.type, name: t.name, league: rc.league } } };
    }
    if (news.includes('Sacked, then hired by')) { const old = club(before.clubId); return { kind: 'rivalsacked', caption: `${nm} is sacked by ${old.name}. You allow yourself a smile.`, o: { ...base, other: old.id } }; }
    if (news.includes('your old club')) return { kind: 'rivalface', caption: `${nm} takes over your old club, ${rc.name}`, o: base };
    if (before.role === 'assistant' && R.role === 'head') return { kind: 'rivalface', caption: before.clubId === (you && you.id) ? `Your assistant ${nm} walks out to take charge of ${rc.name}` : `${nm} leaves the staff to take charge of ${rc.name}`, o: base };
    if (news.includes('Poached by') && before.clubId && rc.q >= club(before.clubId).q + 3 && rnd() < 0.7) return { kind: 'rivalface', caption: `${nm} lands the ${rc.name} job`, o: base };
    if (row.h2h && mine && R.last && (mine.pos <= 2 || R.last.pos <= 2 || rnd() < 0.45)) {
      const won = row.h2h === 'win';
      return { kind: 'rivalhandshake', won, caption: won ? `Full time on the season: you finish ${ordinal(mine.pos)}, ${nm} ${ordinal(R.last.pos)}. Bragging rights are yours.` : `${nm} finishes ${ordinal(R.last.pos)}, you ${ordinal(mine.pos)}. He will not let you forget it.`, o: { ...base, won, myPos: mine.pos, hisPos: R.last.pos } };
    }
    return null;
  }
  function runCycle() {
    const job = S.job; const startAge = S.mgr.age; const startRep = S.mgr.rep;
    if (has('motivator') && !job.seasons) S.form += BAL.trait.motivator;
    const row = { age: startAge, clubId: job.clubId, role: job.role, rep: Math.round(startRep), P: 0, W: 0, D: 0, L: 0, best: 99, exp: 99, won: [], cups: [], tags: [], nt: false, seasons: 0, table: [], awards: [] };
    for (let i = 0; i < S.k; i++) {
      S.lastOfCycle = i === S.k - 1; // a final day only ends a cycle, so nothing after it is played before it
      const r = simulateSeason();
      row.seasons += 1; row.P += r.games; row.W += r.W; row.D += r.D; row.L += r.L; row.best = Math.min(row.best, r.rank); row.exp = Math.min(row.exp, Math.round(r.exp));
      r.won.forEach(t => { row.won.push(t.type); row.cups.push(t); if (job.role === 'head') S.trophies.push({ ...t, clubId: job.clubId, age: S.mgr.age }); });
      r.tags.forEach(t => row.tags.push(t));
      row.table.push({ ...r.table, age: S.mgr.age });
      if (S.cycleRace && S.cycleRace.ti == null) Object.assign(S.cycleRace, { ti: row.table.length - 1, age: S.mgr.age, won: r.won.map(t => t.type) });
      r.awards.forEach(a => row.awards.push(a));
      { const wn = worldTick(); if (wn) row.world = wn; }
      if (S.nt) ntSeasonInto(row);
      S.mgr.age += 1;
      if (r.sacked) {
        // A final still to play: a big final, or a cup after a respectable season, becomes win-or-you're-out.
        const fin = S.cycleFinal;
        if (fin && fin.clubId === job.clubId && (fin.type !== 'cup' || r.rank <= r.exp + 5)) { job.finalUltimatum = true; row.tags.push('lastchance'); break; }
        if (fin && fin.clubId === job.clubId) S.cycleFinal = null; // a cup does not save a disastrous season
      }
      if (r.sacked) { row.tags.push('sacked'); job.sacked = true; S.sackCount += 1; S.mgr.rep = clamp(S.mgr.rep - BAL.repEvent.sacked, Math.max(20, S.mgr.peak - BAL.repFloor), 99); break; }
      if (S.mgr.age >= MAX_AGE) break;
    }
    S.form = 0; S.janQ = 0;
    if (S.cycleFinal) { S.finalQ = [{ ...S.cycleFinal, age: S.mgr.age - 1, rowIndex: S.rows.length }]; S.cycleFinal = null; }
    if (S.cycleRace) { if (!job.sacked && S.cycleRace.ti != null) S.raceQ = { ...S.cycleRace, rowIndex: S.rows.length }; S.cycleRace = null; } // no final day for a manager who's gone
    row.repEnd = Math.round(S.mgr.rep);
    row.league = club(job.clubId).league;
    row.headline = headline(row);
    if (S.rival && !S.online) {
      const before = { clubId: S.rival.clubId, role: S.rival.role, cups: S.rival.trophies.length };
      rivalTick((row.table || []).slice(-1)[0]); row.rival = S.rival.news;
      const mine = (row.table || []).slice(-1)[0]; const L2 = S.rival.last;
      if (mine && L2 && !S.raceQ && job.role === 'head' && before.role === 'head' && before.clubId !== job.clubId && L2.league === mine.league && !row.tags.includes('sacked')) { row.rival += mine.pos < L2.pos ? ' You finished above them.' : ' They finished above you.'; row.h2h = mine.pos < L2.pos ? 'win' : 'loss'; }
      row.rivalScene = rivalMoment(row, before, mine);
    }
    S.rows.push(row);
    if (job.role === 'head') ['P', 'W', 'D', 'L'].forEach(k => { S.totals[k] += row[k]; });
    const st = S.stints[job.clubId] || { P: 0, W: 0, D: 0, L: 0, role: job.role, from: startAge, to: S.mgr.age, seasons: 0 };
    ['P', 'W', 'D', 'L'].forEach(k => { st[k] += row[k]; }); st.to = S.mgr.age; st.seasons = (st.seasons || 0) + row.seasons; if (job.role === 'head') st.role = 'head';
    S.stints[job.clubId] = st;
    if (!S.stintOrder.includes(job.clubId)) S.stintOrder.push(job.clubId);
    const country = D.LEAGUES[clubBase(job.clubId).league].c;
    if (job.role === 'head' && !S.countries.includes(country)) S.countries.push(country);
    return row;
  }

  // A season with your national team, written into this row of the career table.
  function ntSeasonInto(row) { const n = simulateNationalSeason(); row.nt = n.code; if (n.dnq) { row.ntDnq = n.dnq; row.ntStage = n.dnq.name + ': did not qualify'; } if (n.path) (row.tourneys = row.tourneys || []).push({ name: n.tournament, code: n.code, stage: n.stage, path: n.path, age: S.mgr.age, host: n.host, group: n.group, open: n.open || null, target: n.target || null, judge: n.judge || null, qual: n.qual || null }); if (n.stage) row.ntStage = (n.tournament ? n.tournament + ': ' : '') + (n.open ? 'into the knockouts' : n.stage); if (n.won) { row.won.push('world'); row.cups.push({ type: 'world', name: n.tournament }); } if (n.award) row.awards.push({ kind: 'intl', name: 'International Manager of the Year' }); if (n.fired) { S.nt = null; row.tags.push('ntout'); } }
  function sabbaticalYear() {
    const startAge = S.mgr.age; const bg = D.BACKGROUNDS[S.mgr.bg];
    const before = Math.round(S.mgr.rep);
    S.mgr.rep = clamp(S.mgr.rep + 1.6 * bg.learn * clamp((99 - S.mgr.rep) / 32, 0.1, 1), 20, 99);
    const row = { age: startAge, sabbatical: true, rep: before, repEnd: Math.round(S.mgr.rep), P: 0, W: 0, D: 0, L: 0, won: [], cups: [], awards: [], table: [], tags: [], seasons: 1 };
    const ntHere = S.nt ? nationBy(S.nt.code) : null;
    if (S.nt) { ntSeasonInto(row); row.repEnd = Math.round(S.mgr.rep); } // no club, but your country still needs you: a full-time year with the national team
    S.mgr.age += 1;
    if (S.cycleFinal) { S.finalQ = [{ ...S.cycleFinal, age: S.mgr.age - 1, rowIndex: S.rows.length }]; S.cycleFinal = null; } // a national final to play
    row.headline = ntHere ? `${lastName()} works full-time with ${ntHere.name} between club jobs` : pick([`${lastName()} spotted studying training sessions across Europe`, `${lastName()} takes a year out to recharge`, `Sabbatical: ${lastName()} writes a coaching book`]);
    if (S.rival && !S.online) { rivalTick(); row.rival = S.rival.news; }
    { const wn = worldTick(); if (wn) row.world = wn; }
    S.rows.push(row);
    return row;
  }

  function headline(r) {
    const N = lastName(); const c = club(r.clubId); const L = D.LEAGUES[r.league] || league(c); const t = r.won;
    if (r.role === 'assistant') return pick([`${N} learning the trade on the ${c.name} bench`, `${c.name} assistant ${N} tipped for big things`]);
    if (t.includes('continental')) return `${c.name} conquer the continent as ${N} lifts the ${A.continental(L.c)}`;
    if (t.includes('world')) { const w = r.cups.find(x => x.type === 'world'); return `${nationBy(r.nt || S.mgr.nation).name} win the ${w ? w.name : 'tournament'}, and ${N} is the hero`; }
    if (t.includes('league') && t.includes('cup')) return `Double! ${c.own ? c.name : N + "'s " + c.name} sweep the board`;
    if (t.includes('league')) return pick([`Champions! ${N} guides ${c.name} to the ${L.name} title`, `${c.short} crowned kings as ${N} delivers the title`]);
    { const po = (r.table || []).map(x => x.playoff).filter(Boolean).pop(); if (po && po.won && r.tags.includes('up')) return pick([`Play-off heroes: ${N} takes ${c.name} up through the ${po.name}`, `${c.name} win the ${po.name}, and ${N} is going up`]); }
    if (r.tags.includes('up')) return `Promotion party: ${N} takes ${c.name} up`;
    if (r.tags.includes('sacked')) return `${N} sacked by ${c.name} after ${ordinal(r.best)}-place finish`;
    if (r.tags.includes('down')) return `Relegated: ${c.name} lose their ${((r.table || []).slice(-1)[0] || {}).league || L.name} place`;
    if (r.tags.includes('saved')) return `${N} answers the board's ultimatum`;
    if (t.includes('cup')) return `${A.CUPS[L.c] || 'Cup'} glory for ${c.name} under ${N}`;
    if (t.includes('shield')) return `${c.name} lift the ${A.secondTier(L.c)}`;
    if (r.best <= r.exp - 3) return `Miracle worker: ${c.own ? c.name : N + "'s " + c.name} finish ${ordinal(r.best)}`;
    if (r.best >= r.exp + 4) return `Pressure mounts on ${N} at ${c.name}`;
    return pick([`Steady work: ${c.name} finish ${ordinal(r.best)}`, `${N} keeps ${c.name} ticking over`, `Solid if unspectacular for ${c.own ? c.name : N + "'s " + c.name}`]);
  }

  // ---------- Career goals ----------
  // Three goals per career, one per tier. They give each run a target and add to the legacy score.
  const GOALS = {
    promo: { tier: 1, text: () => 'Win promotion', done: () => S.promotions > 0 },
    cup: { tier: 1, text: () => 'Lift a domestic cup', done: () => S.trophies.some(t => t.type === 'cup') },
    abroad: { tier: 1, text: () => 'Manage in 3 countries', done: () => S.countries.length >= 3 },
    title: { tier: 1, text: () => 'Win a league title', done: () => S.trophies.some(t => t.type === 'league') },
    nt: { tier: 2, text: () => 'Manage a national team', done: () => (S.ntOrder || []).length > 0 },
    moty: { tier: 2, text: () => 'Win Manager of the Year', done: () => S.awards.some(a => a.kind === 'league' || a.kind === 'world') },
    rep80: { tier: 2, text: () => 'Reach 80 REP', done: () => S.mgr.peak >= 80 },
    top: { tier: 2, text: g => `Win a ${D.LEAGUES[g.arg].name} title`, done: g => S.trophies.some(t => t.type === 'league' && t.league === g.arg), arg: () => pick(Object.keys(D.LEAGUES).filter(k => D.LEAGUES[k].top)) },
    ucl: { tier: 3, text: () => 'Win the Champions League or Libertadores', done: () => S.trophies.some(t => t.type === 'continental') },
    intl: { tier: 3, text: () => 'Win an international tournament', done: () => S.trophies.some(t => t.type === 'world') },
    titles4: { tier: 3, text: () => 'Win 4 league titles', done: () => S.trophies.filter(t => t.type === 'league').length >= 4 },
    rep90: { tier: 3, text: () => 'Reach 90 REP', done: () => S.mgr.peak >= 90 },
  };
  const GOAL_REWARD = { 1: 10, 2: 20, 3: 40 };
  function pickGoals() {
    return [1, 2, 3].map(tierN => { const id = pick(Object.keys(GOALS).filter(k => GOALS[k].tier === tierN)); const g = { id, tier: tierN, done: false }; if (GOALS[id].arg) g.arg = GOALS[id].arg(); g.text = GOALS[id].text(g); return g; });
  }
  function checkGoals() {
    if (!S.goals) return [];
    const fresh = [];
    S.goals.forEach(g => { if (!g.done && GOALS[g.id] && GOALS[g.id].done(g)) { g.done = true; g.at = S.mgr.age; fresh.push(g); } });
    return fresh;
  }

  // ---------- Achievements & legacy ----------
  // Trophies won by one club in one season, however they were won (a final played later, the final day): a double or treble counts.
  function seasonHas(types) {
    const by = {}; S.trophies.forEach(x => { if (!x.clubId) return; const k = x.clubId + '|' + x.age; (by[k] = by[k] || new Set()).add(x.type); });
    return Object.values(by).some(set => types.every(ty => set.has(ty)));
  }
  function earnedAchievements() {
    const t = S.trophies.map(x => x.type); const longest = Math.max(0, ...Object.values(S.stints).map(s => s.seasons || 0));
    return {
      silverware: S.trophies.length > 0, champions: t.includes('league'), continent: t.includes('continental'), double: !!S.flags.double || seasonHas(['league', 'cup']), treble: !!S.flags.treble || seasonHas(['league', 'cup', 'continental']) || seasonHas(['league', 'cup', 'shield']),
      promoted: !!S.flags.promoted, escape: !!S.flags.escape, underdog: !!S.flags.underdog, world: t.includes('world'), globetrotter: S.countries.length >= 4,
      icon: longest >= 12, survivor: S.sackCount >= 3, centurion: S.totals.W >= 500, elite: S.mgr.peak >= 80, legend: S.mgr.peak >= 95,
      shapeshifter: new Set(S.mgr.shapes).size >= 4, home: !!S.flags.home, marathon: S.mgr.age >= MAX_AGE && S.sackCount === 0,
      worldcup: S.trophies.some(x => x.type === 'world' && x.name === 'World Cup'), shootout: !!S.flags.shootout, finalday: !!S.flags.finalday,
      allgoals: !!S.goals && S.goals.every(g => g.done), moty: S.awards.some(a => a.kind === 'league'), worldmoty: S.awards.some(a => a.kind === 'world'),
      bigmoney: !!S.flags.bigmoney, rare: !!(ORIGIN_INFO[S.origin] || [])[2], seventyfive: S.mgr.age >= MAX_AGE,
      outontop: S.done && S.endReason === 'chose' && S.rows.slice(-1).some(r => r.won && r.won.length),
      continents: new Set(S.stintOrder.filter(id => S.stints[id].role === 'head').map(id => A.confedOf(D.LEAGUES[clubBase(id).league].c))).size >= 3,
      hundred: S.rows.some(r => (r.table || []).some(x => x.pts >= 100)), invincible: S.rows.some(r => (r.table || []).some(x => x.L === 0 && r.role === 'head')),
      thousand: S.totals.P >= 1000, reinvent: !!S.flags.reinvent,
      ...specificAchievements(),
    };
  }
  // The obscure ones: every league, every promotion, and the strange careers in between.
  function specificAchievements() {
    const T = S.trophies; const out = {}; const lg = T.filter(t => t.type === 'league' && t.league);
    const won = new Set(lg.map(t => t.league)); const ups = S.promoLog || []; const downs = S.downLog || [];
    Object.keys(D.LEAGUES).forEach(k => { out['lg_' + k] = won.has(k); if (D.LEAGUES[k].up) out['up_' + k] = ups.some(u => u.from === k); });
    const clubName = id => (clubBase(id) || {}).name || '';
    const titleWith = (id, k) => lg.some(t => t.clubId === id && (!k || t.league === k));
    out.bigfive = ['ENG1', 'ESP1', 'ITA1', 'GER1', 'FRA1'].every(k => won.has(k));
    out.conquistador = new Set([...won].map(k => D.LEAGUES[k].c)).size >= 3;
    out.fullclimb = ups.some(u => u.from === 'ENG3' && ups.some(v => v.from === 'ENG2' && v.clubId === u.clubId && v.age >= u.age) && titleWith(u.clubId, 'ENG1'));
    out.uptochamps = ups.some(u => lg.some(t => t.clubId === u.clubId && D.LEAGUES[t.league].top && t.age > u.age));
    out.miracle = !!S.flags.miracle;
    out.oldfirm = lg.some(t => t.league === 'SCO1' && !['Celtic', 'Rangers'].includes(clubName(t.clubId)));
    out.smallfish = T.some(t => t.type === 'continental' && t.name === 'Champions League' && t.clubId && !D.LEAGUES[(clubBase(t.clubId) || {}).league || 'ENG1'].top);
    out.relegated = downs.length > 0; out.bottom = !!S.flags.bottom;
    out.yoyo = downs.some(d => ups.some(u => u.clubId === d.clubId));
    out.tentitles = lg.length >= 10;
    out.threepeat = lg.some(t => lg.some(x => x.clubId === t.clubId && x.age === t.age + 1) && lg.some(x => x.clubId === t.clubId && x.age === t.age + 2));
    out.journeyman = S.stintOrder.filter(id => S.stints[id].role === 'head').length >= 10;
    out.younggun = lg.some(t => t.age < 43); out.oldmaster = T.some(t => t.age >= 70);
    out.longshot = !!S.flags.longshot; out.dnq = !!S.flags.dnq; out.ntsacked = !!S.flags.ntSacked;
    const sg = S.signings || []; const kids = sg.filter(x => x.kind === 'wonderkid');
    out.goldkid = kids.some(x => x.tier === 'elite'); out.flopkid = kids.some(x => x.tier === 'flop');
    out.sixkids = new Set(kids.map(x => x.cont)).size >= 6; out.marquee = sg.some(x => x.kind === 'star');
    out.cupsthree = new Set(T.filter(t => t.type === 'cup' && t.league).map(t => D.LEAGUES[t.league].c)).size >= 3;
    return out;
  }
  function checkAchievements() {
    const got = store.get(ACH_KEY) || {}; const fresh = [];
    S.careerAch = S.careerAch || [];
    Object.entries(earnedAchievements()).forEach(([id, ok]) => {
      if (!ok) return;
      if (!S.careerAch.includes(id)) { S.careerAch.push(id); S.achAt = S.achAt || {}; S.achAt[id] = { season: S.rows.reduce((a, r) => a + (r.seasons || 0), 0), age: S.mgr.age }; }
      if (!got[id]) { got[id] = Date.now(); fresh.push(id); }
    });
    store.set(ACH_KEY, got);
    return fresh;
  }
  function legacy() {
    const trophyScore = trophyTotal(S.trophies);
    const goalScore = (S.goals || []).filter(g => g.done).reduce((a, g) => a + GOAL_REWARD[g.tier], 0);
    const score = Math.round(trophyScore + (S.over || 0) + S.mgr.peak * 2 + S.totals.W / 10 + S.promotions * 4 + goalScore + (S.speech ? S.speech.bonus : 0));
    const titles = careerTitles();
    return { score, title: titles[0].title, blurb: titles[0].blurb, also: titles.slice(1, 3).map(t => t.title) };
  }
  // Specific, true-to-the-facts names for a career. First match is the headline; the next two are shown as extras.
  function careerTitles() {
    const T = S.trophies; const count = type => T.filter(t => t.type === type).length;
    const byName = {}; T.forEach(t => { (byName[t.name] = byName[t.name] || []).push(t); });
    const leagueBy = {}; T.filter(t => t.type === 'league').forEach(t => { (leagueBy[t.name] = leagueBy[t.name] || []).push(t); });
    const topLeague = Object.entries(leagueBy).sort((x, y) => y[1].length - x[1].length)[0];
    const conts = T.filter(t => t.type === 'continental'); const ucl = conts.filter(t => t.name === 'Champions League'), lib = conts.filter(t => t.name !== 'Champions League');
    const wc = T.filter(t => t.type === 'world' && t.name === 'World Cup'); const regional = T.filter(t => t.type === 'world' && t.name !== 'World Cup');
    const longest = Object.entries(S.stints).filter(([, st]) => st.role === 'head').sort((x, y) => (y[1].seasons || 0) - (x[1].seasons || 0))[0];
    const longClub = longest && club(longest[0]); const longTroph = longest ? T.filter(t => t.clubId === longest[0]).length : 0;
    const titleCountries = new Set(T.filter(t => t.type === 'league' && t.clubId).map(t => D.LEAGUES[clubBase(t.clubId).league].c));
    const firstT = T.length ? Math.min(...T.map(t => t.age)) : null;
    const clubName = id => (id && clubBase(id) ? club(id).name : 'your side'); const nat = id => (nationBy(id) || { name: id || 'your country' }).name;
    const info = ORIGIN_INFO[S.origin] || [];
    const list = [
      [S.flags.treble, 'The Treble Winner', 'League, cup and continental crown in a single season. Football royalty.'],
      [ucl.length >= 3, 'King of Europe', `${ucl.length} Champions League titles. Nobody owned the big nights like you.`],
      [lib.length >= 3, 'King of South America', `${lib.length} Copa Libertadores titles. A legend of the continent.`],
      [wc.length >= 1, 'World Cup Winner', `Won the World Cup with ${nat(wc[0] && wc[0].nation)}${wc[0] ? ' at ' + wc[0].age : ''}.`],
      [ucl.length === 2, 'Double European Champion', `Two Champions League titles${ucl[0] ? ', the first with ' + clubName(ucl[0].clubId) : ''}.`],
      [lib.length === 2, 'Double Libertadores Champion', 'Two Copa Libertadores titles. South America will not forget.'],
      [ucl.length === 1, 'Champions League Winner', ucl[0] ? `Lifted the Champions League with ${clubName(ucl[0].clubId)} at ${ucl[0].age}.` : ''],
      [lib.length === 1, 'Copa Libertadores Winner', lib[0] ? `Conquered South America with ${clubName(lib[0].clubId)} at ${lib[0].age}.` : ''],
      [!!topLeague && topLeague[1].length >= 4, topLeague ? `${topLeague[0]} Dynasty` : '', topLeague ? `${topLeague[1].length} ${topLeague[0]} titles.` : ''],
      [!!longClub && longest[1].seasons >= 12 && longTroph >= 2, longClub ? `${longClub.name} Legend` : '', longClub ? `${longest[1].seasons} seasons and ${longTroph} trophies at ${longClub.name}. They will name a stand after you.` : ''],
      [regional.length >= 1, regional[0] ? `${regional[0].name} Winner` : '', regional[0] ? `Won the ${regional[0].name} with ${nat(regional[0].nation)}.` : ''],
      [titleCountries.size >= 3, `Champion in ${titleCountries.size} Countries`, `League titles in ${[...titleCountries].map(nat).join(', ')}.`],
      [S.promotions >= 3, 'The Ladder Climber', `${S.promotions} promotions. You left every club higher than you found it.`],
      [!!S.flags.underdog, 'The Fairytale Maker', 'You won a title nobody thought was possible.'],
      [count('cup') >= 3 && count('league') === 0, 'Cup Specialist', `${count('cup')} domestic cups, but the league always slipped away.`],
      [firstT !== null && firstT >= 60, 'The Late Bloomer', `Your first trophy came at ${firstT}. Worth the wait.`],
      [firstT !== null && firstT < 46, 'The Boy Wonder', `Silverware at just ${firstT}.`],
      [S.countries.length >= 5, 'The Globetrotter', `Managed in ${S.countries.length} countries: ${S.countries.map(nat).join(', ')}.`],
      [(S.ntOrder || []).length >= 2, 'International Specialist', `Managed ${S.ntOrder.map(nat).join(' and ')} at international level.`],
      [S.sackCount >= 3, 'The Survivor', `Sacked ${S.sackCount} times, back in a job every time.`],
      [!!S.flags.escape, 'The Firefighter', 'Give you a club in a relegation fight and you find a way.'],
      [!!S.flags.bigmoney, 'Big-Money Adventurer', 'You followed the money to the far side of the world.'],
      [!!info[2], `${info[1]} Turned Manager`, `Nobody expected a ${info[1].toLowerCase().replace('former ', '')} to make it. You did.`],
      [T.length === 1, 'One-Hit Wonder', T[0] ? `One trophy: the ${T[0].name}, at ${T[0].age}.` : ''],
      [T.length === 0 && S.mgr.peak >= 72, 'The Nearly Man', 'Respected everywhere, but the trophy cabinet stayed empty.'],
      [S.stintOrder.length >= 8, 'The Journeyman', `${S.stintOrder.length} clubs. Your suitcase was always packed.`],
      [T.length >= 2, 'Serial Winner', `${T.length} trophies across ${new Set(T.map(t => t.clubId || t.nation)).size} teams.`],
      [true, 'The Honest Pro', `${S.totals.P} games, ${S.totals.W} wins and a lot of good days.`],
    ].filter(x => x[0] && x[1]);
    return list.map(([, title, blurb]) => ({ title, blurb }));
  }
  const fullName = (m = S.mgr) => [m.first, m.last].filter(Boolean).join(' ');
  function finishCareer() {
    settleOpenTourneys();
    checkAchievements();
    const lg = legacy(); S.legacy = lg;
    if (S.weekly) { const rec = store.get(WEEKLY_KEY); if (rec && rec.key === S.weekly && rec.score == null) store.set(WEEKLY_KEY, { ...rec, score: lg.score, title: lg.title, peak: Math.round(S.mgr.peak), trophies: S.trophies.length, name: fullName(), nat: S.mgr.nation }); weeklySubmit(); }
    const hof = store.get(HOF_KEY) || [];
    hof.unshift({ name: fullName(), nation: S.mgr.nation, peak: Math.round(S.mgr.peak), trophies: S.trophies.length, P: S.totals.P, W: S.totals.W, at: Date.now(), score: lg.score, title: lg.title, look: S.mgr.look });
    store.set(HOF_KEY, hof.sort((a, b) => (b.score || 0) - (a.score || 0)).slice(0, 10));
  }

  // ---------- Decisions ----------
  function nextDecision() {
    if (S.job && !S.job.sacked && S.job.role === 'head' && !S.nt && S.mgr.age < MAX_AGE - 2) {
      if (S.ntDeclined > 0) S.ntDeclined -= 1;
      else if (rnd() < BAL.ntChance * (has('homehero') ? 1.6 : 1)) { const o = nationalOffer(); if (o) return o; }
    }
    if (S.mgr.age >= MAX_AGE) return { kind: 'end' };
    if (S.job.sacked) return windowOffers('sacked');
    if (S.mgr.age >= BAL.healthAge && rnd() < healthOdds(S.mgr.age)) return healthEvent();
    if (S.job.caretaker) {
      S.job.caretaker = false;
      const last = S.rows[S.rows.length - 1];
      const g = last && last.table && last.table.length ? last.table[last.table.length - 1].grade : 'F';
      const good = last && (last.won.length || ['A', 'B'].includes(g[0]));
      const p = windowOffers('expired');
      if (good) {
        // A trophy or a B grade or better: the board offers you the job for good.
        const cards = p.cards.filter(c => c.clubId !== S.job.clubId && c.type !== 'stay');
        p.cards = [{ type: 'stay', clubId: S.job.clubId, tag: '✍ Job made permanent', permanent: true }, ...cards].slice(0, 3);
        p.stamp = 'Boardroom'; p.title = `${club(S.job.clubId).name} want you to stay`; p.text = `A ${g} grade as caretaker${last.won.length ? ' and silverware' : ''}. The board offers you the job on a permanent basis, or you can take your rising stock elsewhere.`;
        return p;
      }
      p.title = 'Caretaker spell over'; p.text = 'You steadied the ship. The board has hired a permanent manager, but your stock has risen.'; return p;
    }
    if (S.job.role === 'assistant') {
      S.job.asstCycles = (S.job.asstCycles || 0) + 1;
      const lastT = (S.rows[S.rows.length - 1] || {}).table || []; const lt = lastT[lastT.length - 1];
      const struggled = lt && lt.key === club(S.job.clubId).league && lt.pos > expectedRank(club(S.job.clubId)) + 1; // the boss only goes after a poor season
      const R = S.rival;
      if (!S.flags.caretaker && struggled && R && !S.online && R.role === 'assistant' && R.clubId === S.job.clubId && rnd() < BAL.caretakerChance * 0.6) { // your rival gets the call instead
        S.flags.caretaker = true; const c = club(S.job.clubId); const nm = R.name.split(' ')[0];
        return { kind: 'event', stamp: 'Boardroom', event: { id: 'rivalcare', img: '😤', title: `${c.name} sack the manager`, text: `A disappointing season (${ordinal(lt.pos)}) costs the boss his job, and the board hands the caretaker role to ${R.name}, not you.`,
          a: { label: `Shake ${nm}'s hand`, outs: [{ p: 1, e: { rep: 1, rivalCare: 1 }, t: 'Classy. REP +1, and you keep learning' }] },
          b: { label: 'Go to the board', outs: [{ p: 0.35, e: { caretaker: 1 }, t: 'They change their minds: you are in charge' }, { p: 0.65, e: { trust: -4, rivalCare: 1 }, t: `Snubbed. ${nm} is your boss now` }] } } };
      }
      if (!S.flags.caretaker && struggled && rnd() < BAL.caretakerChance) { S.flags.caretaker = true; const c = club(S.job.clubId); return { kind: 'event', stamp: 'Boardroom', event: { id: 'caretaker', img: '📋', title: `${c.name} sack the manager`, text: `A disappointing season (${lt ? ordinal(lt.pos) : 'poor'}) costs the boss his job. The board turns to you. Take charge for now, or stay loyal and keep learning.`, a: { label: 'Become caretaker', outs: [{ p: 1, e: { caretaker: 1 }, t: `You are in charge of ${c.name}` }] }, b: { label: 'Stay loyal', outs: [{ p: 1, e: { rep: 1 }, t: 'Respected, REP +1' }] } } }; }
      return windowOffers('graduate');
    }
    if (S.job.trust < 32 && rnd() < 0.5) return windowOffers('expired');
    if (S.lastWasEvent || rnd() < 0.62) { S.lastWasEvent = false; return windowOffers('window'); }
    S.lastWasEvent = true; return eventDecision();
  }
  function startJob(clubId, role, card = {}) {
    if (S.job && S.job.clubId !== clubId) S.lastLeft = S.job.clubId;
    if (S.rival && S.rival.clubId === clubId && role === 'head' && !S.rival.brother) { S.rival.role = 'head'; S.rival.clubId = rivalClub(S.rival, S.rival.rep - 3); rivalJoin(S.rival, S.rival.clubId, S.mgr.age); S.rival.news = `You replaced ${S.rival.name} at ${club(clubId).name}.`; }
    const c = club(clubId); const bg = D.BACKGROUNDS[S.mgr.bg];
    S.job = { clubId, role, owner: !!card.owner, trust: card.trust || (62 + bg.trust - (c.q > S.mgr.rep + 4 ? 8 : 0) + (has('motivator') ? 6 : 0) + (has('networker') ? BAL.trait.networker : 0)), sacked: false, seasons: 0, pay: card.pay || 1, since: Date.now() };
    { const lg0 = legacyOf(clubId); if (lg0 && role === 'head') S.job.trust = lg0.k === 'hated' ? S.job.trust - 10 : Math.min(95, S.job.trust + 15); } // they remember you
    if (role === 'head' && has('dealer')) setClub(clubId, { q: clamp(c.q + BAL.trait.dealer, 35, 95) }); // a wheeler-dealer's first window
    if (card.pay > 1) S.flags.bigmoney = true;
    if (card.owner && S.origin === 'founder' && !S.online && !(S.rival && S.rival.brother)) makeBrother(c);
    S.squad = null;
  }
  // Pure state change for a decision. Returns { flash, skip, retired }.
  // Small effects from the new-job mini-games (trust, REP, squad).
  function applyBonus(e) {
    if (e.rep) { S.mgr.rep = clamp(S.mgr.rep + e.rep, 20, 99); S.mgr.peak = Math.max(S.mgr.peak, S.mgr.rep); }
    if (e.trust && S.job) S.job.trust = clamp(S.job.trust + e.trust, 0, 100);
    if (e.q && S.job) setClub(S.job.clubId, { q: clamp(club(S.job.clubId).q + e.q, 35, 95) });
    save();
  }
  // Final result from the shootout: 0 = won, 1 = lost.
  function winFinal(f) {
    const t = { type: f.type, name: f.name, league: f.league, country: f.country, nation: f.nation, clubId: f.type === 'world' ? null : f.clubId, age: f.age };
    const row = S.rows[f.rowIndex];
    if (row) { row.cups = row.cups || []; row.awards = row.awards || []; row.won.push(f.type); row.cups.push(t); }
    const room = clamp((99 - S.mgr.rep) / 32, 0.15, 1);
    if (f.type === 'world') {
      S.trophies.push(t); addRep(worldOf(f.name)[1]);
      const aw = { kind: 'intl', name: 'International Manager of the Year', age: f.age, nation: f.nation }; S.awards.push(aw); if (row) { row.awards.push(aw); row.ntStage = f.name + ': Winners'; }
      if (f.name === 'World Cup' && rnd() < 0.4) { const wa = { kind: 'world', name: 'World Manager of the Year', age: f.age }; S.awards.push(wa); if (row) row.awards.push(wa); }
      S.ntTotals.best = 'Winners'; const tour = row && (row.tourneys || []).find(x => x.name === f.name && x.code === f.nation); if (tour) { tour.stage = 'Winners'; const fm = tour.path.find(m => m.round === 'Final'); if (fm) fm.r = 'W'; }
      const st = S.ntStints[f.nation]; if (st) { st.best = 'Winners'; st.titles += 1; }
    } else {
      S.trophies.push(t);
      const FL = f.clubId ? D.LEAGUES[club(f.clubId).league] : null; const TF2 = FL ? topFlight(FL.c) || FL : null; // the national cup is judged against the top flight
      addRep(f.type === 'continental' ? (A.isSouth(f.country) ? BAL.repEvent.libertadores : BAL.repEvent.continental) : f.type === 'shield' ? (A.isSouth(f.country) ? BAL.repEvent.sudamericana : BAL.repEvent.shield) : BAL.repEvent.cup * lgPrestige(TF2 || FL));
      if (S.job && S.job.clubId === f.clubId && S.job.role === 'head') S.job.trust = clamp(S.job.trust + (f.type === 'continental' ? 32 : 10), 0, 100);
      if (f.leagueWon && f.type === 'cup') S.flags.double = true;
    }
    S.mgr.peak = Math.max(S.mgr.peak, S.mgr.rep);
    if (row) { row.repEnd = Math.round(S.mgr.rep); row.headline = headline(row); }
  }
  // Won on the final day: the season becomes a title-winning one.
  function winRace(r) {
    const row = S.rows[r.rowIndex]; const L = D.LEAGUES[r.league]; const t = { type: 'league', name: L.name, league: r.league };
    if (row) {
      row.won.push('league'); row.cups = row.cups || []; row.cups.push(t); row.best = 1;
      const e = row.table[r.ti]; if (e) { e.pos = 1; e.finalDay = true; if (r.pts != null) e.pts = r.pts; e.grade = gradeOf((r.exp - 1) / Math.max(1, L.size - 1) * 10 + 4 + (r.won || []).reduce((a, x) => a + ({ cup: 2, continental: 5, shield: 2, playoff: 1 }[x] || 0), 0)); }
    }
    if (row && row.role === 'head') S.trophies.push({ ...t, clubId: r.clubId, age: r.age });
    // Your rival can't also be champions of the same league that season: he drops to second.
    const R = S.rival; const rs = R && !R.online && R.seasons && R.seasons.find(x => x.league === r.league && x.age === r.age && x.pos === 1);
    if (rs) {
      rs.pos = 2; rs.won = (rs.won || []).filter(x => x !== 'league');
      const ti = (R.trophies || []).findIndex(x => x.type === 'league' && x.league === r.league && x.age === r.age); if (ti >= 0) R.trophies.splice(ti, 1);
      if (R.last && R.last.age === r.age && R.last.pos === 1) { R.last.pos = 2; R.last.won = (R.last.won || []).filter(x => x !== L.name); }
    }
    addRep(BAL.repEvent.title * lgPrestige(L));
    if (S.job && S.job.clubId === r.clubId && S.job.role === 'head') { S.job.trust = clamp(S.job.trust + 28, 0, 100); setClub(r.clubId, { lastRank: 1 }); S.job.streak = (S.job.streak || 0) + 1; }
    const ws = r.won || [];
    if (ws.includes('cup')) S.flags.double = true; if (ws.includes('cup') && ws.includes('continental')) S.flags.treble = true;
    if (L.c === S.mgr.nation) S.flags.home = true; if (r.exp >= 5) S.flags.underdog = true; if (!L.up && r.exp >= 10) S.flags.miracle = true;
    S.flags.finalday = true;
    if (row) { row.repEnd = Math.round(S.mgr.rep); row.headline = headline(row); }
  }
  // Your rival was the side you raced: his season is settled by the same final day.
  function settleRivalRace(r, youWon) {
    const R = S.rival; const P = R && R.racePend; if (!P || P.league !== r.league) return; R.racePend = null;
    const L = D.LEAGUES[r.league]; const rc = club(P.clubId); const row = S.rows[r.rowIndex];
    if (youWon) { if (row) row.rival = `You pipped ${R.name}'s ${rc.name} to the ${L.name} title on the final day.`; R.news = row ? row.rival : R.news; return; }
    const t = { type: 'league', name: L.name, league: r.league };
    R.trophies.push({ ...t, age: P.age, club: rc.name });
    const rs = (R.seasons || []).find(x => x.age === P.age && x.clubId === P.clubId); if (rs) { rs.pos = 1; rs.won = [...(rs.won || []), 'league']; }
    if (R.last && R.last.age === P.age) { R.last.pos = 1; R.last.won = [...(R.last.won || []), L.name]; }
    R.over = Math.round(((R.over || 0) + overPts(L, P.ex, 1) - overPts(L, P.ex, 2)) * 10) / 10;
    R.rep = clamp(R.rep + 3 * clamp((94 - R.rep) / 22, 0.08, 1), 30, 94); R.peak = Math.max(R.peak, R.rep);
    R.news = `${R.name}'s ${rc.name} won the ${L.name} title on the final day, a point ahead of you.`; if (row) row.rival = R.news;
  }
  function applyChoice(i) {
    const p = S.pending;
    if (p.kind === 'race') {
      const won = i === 0;
      if (won) winRace(p.race); else { const row = S.rows[p.race.rowIndex]; const e = row && row.table[p.race.ti]; if (e) { e.finalDay = true; if (p.race.pts != null) e.pts = p.race.pts; } }
      settleRivalRace(p.race, won);
      S.pending = S.raceAfter || nextDecision(); S.raceAfter = null;
      S.newGoals = checkGoals(); S.newAch = checkAchievements();
      if (S.pending.kind === 'end') { S.done = true; S.endReason = S.endReason || 'age'; S.endText = S.endText || `The final whistle at ${S.mgr.age}.`; finishCareer(); return { retired: true, won }; }
      return { skip: true, won };
    }
    if (p.kind === 'final') {
      const won = i === 0;
      if (won) { winFinal(p.final); S.flags.shootout = true; } else { const row = S.rows[p.final.rowIndex]; if (row) row.runnerUp = (row.runnerUp || []).concat(p.final.name); }
      if (S.job && S.job.finalUltimatum) {
        S.job.finalUltimatum = false;
        if (won) { S.job.trust = Math.max(S.job.trust, 55); S.job.badRun = 0; S.job.grace = true; S.phone = 'extend'; }
        else {
          S.job.sacked = true; S.sackCount += 1; S.mgr.rep = clamp(S.mgr.rep - BAL.repEvent.sacked, Math.max(20, S.mgr.peak - BAL.repFloor), 99);
          const row = S.rows[p.final.rowIndex]; if (row) { row.tags.push('sacked'); row.repEnd = Math.round(S.mgr.rep); }
          S.after = S.mgr.age >= MAX_AGE ? { kind: 'end' } : windowOffers('sacked'); S.phone = 'sack';
        }
      }
      S.pending = S.after || nextDecision(); S.after = null;
      S.newGoals = checkGoals(); S.newAch = checkAchievements();
      if (S.pending.kind === 'end') { S.done = true; S.endReason = S.endReason || 'age'; S.endText = S.endText || `The final whistle at ${S.mgr.age}.`; finishCareer(); return { retired: true, won }; }
      return { skip: true, won };
    }
    if (p.kind === 'event') {
      const o = p.event[(p.event.keys || ['a', 'b'])[i]] || p.event.a; const outs = tilted(p.event.id, o);
      let roll = rnd(), out = outs[outs.length - 1];
      for (const x of outs) { if (roll < x.p) { out = x; break; } roll -= x.p; }
      const e = out.e;
      const dealer = has('dealer') && (D.TRAIT_EVENTS.dealer || []).includes(p.event.id) && e.q > 0 ? 1 : 0;
      if (e.rep) S.mgr.rep = clamp(S.mgr.rep + e.rep, 20, 99);
      if (e.form) S.form += e.form < 0 && has('disciplinarian') ? 0 : e.form;
      if (e.q && S.job) setClub(S.job.clubId, { q: clamp(club(S.job.clubId).q + e.q + dealer, 35, 95) });
      if (e.trust && S.job) S.job.trust = clamp(S.job.trust + e.trust, 0, 100);
      if (e.formation && p.newShape) { S.mgr.formation = p.newShape; if (S.mgr.shapes[S.mgr.shapes.length - 1] !== p.newShape) S.mgr.shapes.push(p.newShape); }
      if (e.nt) { S.nt = { code: p.ntCode, seasons: 0, tournaments: 0, since: S.mgr.age, at: Date.now() }; if (!S.ntOrder.includes(p.ntCode)) S.ntOrder.push(p.ntCode); if (S.online) onlinePublish(); }
      if (e.ultimatum && S.job) S.job.ultimatum = true;
      const ns = o.style || p.newStyle; if (e.style && ns) { S.mgr.signature = ns; S.mgr.phil = ns; S.mgr.tactics = { ...D.IDEAL[ns] }; S.mgr.styles = [...new Set([...(S.mgr.styles || []), ns])]; S.flags.reinvent = true; }
      if (e.caretaker && S.job) { S.job.role = 'head'; S.job.trust = 42; S.job.seasons = 0; S.job.caretaker = true; }
      if (e.rivalCare && S.job && S.rival) { const R = S.rival; const c = club(S.job.clubId); R.role = 'head'; R.clubId = c.id; R.rep = clamp(R.rep + 2, 25, 94); R.news = `${R.name} is the caretaker at ${c.name}, and you are his assistant.`; S.rivalIntro = { kind: 'rivaldugout', boss: true, caption: `${R.name.split(' ')[0]} takes the ${c.name} dugout. You are his assistant now.`, o: { p: c.p, s: c.s, clubId: c.id, boss: true } }; }
      if (p.event.id === 'nt' && i === 1) S.ntDeclined = 2;
      if (e.retire) { S.done = true; S.pending = { kind: 'end' }; S.endReason = (e.forced ? 'forced' : 'chose'); S.endText = out.t; finishCareer(); return { flash: out.t, retired: true, forced: !!e.forced }; }
      if (e.sack && S.job) { S.job.sacked = true; S.sackCount += 1; S.pending = windowOffers('sacked'); S.lastWasEvent = false; S.phone = 'sack'; return { flash: out.t, skip: true }; }
      if (e.resign) { S.pending = windowOffers('resigned'); S.lastWasEvent = false; return { flash: out.t, skip: true }; }
      return { flash: out.t };
    }
    const card = p.cards[i];
    if (card.type === 'retire') { S.done = true; S.pending = { kind: 'end' }; S.endReason = 'chose'; S.endText = `You retired at ${S.mgr.age}.`; finishCareer(); return { retired: true }; }
    if (card.type === 'sabbatical') { S.job = null; return {}; }
    if (card.type === 'stay') S.job.trust = clamp(card.permanent ? Math.max(S.job.trust, 62) : S.job.trust + 2, 0, 100);
    else { const first = S.pending && S.pending.kind === 'first'; startJob(card.clubId, card.type === 'assistant' ? 'assistant' : 'head', card); if (card.type === 'assistant' && S.mgr.age >= 50) S.flags.caretaker = false; if (first && !S.online) rivalStart(card); if (card.under && S.rival) { const c = club(card.clubId); const nm = S.rival.name.split(' ')[0]; S.rivalIntro = { kind: 'rivaldugout', caption: `Swallow your pride: ${nm} takes you on at ${c.name}. You are on their staff now.`, o: { p: c.p, s: c.s, clubId: c.id, boss: true } }; } }
    return {};
  }
  function advance() {
    settleOpenTourneys();
    let row;
    if (S.mgr.age >= MAX_AGE) { S.pending = { kind: 'end' }; S.done = true; S.endReason = S.endReason || 'age'; S.endText = S.endText || `The final whistle at ${S.mgr.age}.`; finishCareer(); return { won: [], cups: [], awards: [], table: [], tags: [], seasons: 0, sabbatical: true, rep: Math.round(S.mgr.rep), repEnd: Math.round(S.mgr.rep) }; }
    if (!S.job) { row = sabbaticalYear(); S.pending = windowOffers('return'); }
    else { row = runCycle(); S.pending = S.raceQ ? null : nextDecision(); } // the board decides after the final day, not before
    if (S.finalQ && S.finalQ.length) { S.after = S.pending; S.pending = { kind: 'final', final: S.finalQ.shift() }; S.finalQ = []; }
    if (S.raceQ) { S.raceAfter = S.pending; S.pending = { kind: 'race', race: S.raceQ }; S.raceQ = null; }
    if (!S.pending) S.pending = nextDecision();
    S.newGoals = checkGoals();
    S.newAch = checkAchievements();
    if (S.pending.kind === 'end') { S.done = true; S.endReason = S.endReason || 'age'; S.endText = S.endText || `The final whistle at ${S.mgr.age}.`; finishCareer(); }
    return row;
  }

  // ---------- Screens ----------
  const screens = ['s-start', 's-career', 's-summary'];
  function show(id) { screens.forEach(s => $('#' + s).classList.toggle('on', s === id)); window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' }); }

  // ---------- Start ----------
  function renderStart() {
    $('#hero-portrait').innerHTML = portraitSvg(randomLook(), '#1e3a8a');
    const saved = store.get(SAVE_KEY);
    $('#resume').hidden = !(saved && !saved.done && saved.v === 2);
    const net = window.DUGOUT_NET; $('#online-box').hidden = !(net && net.available);
    const og = store.get(onlineKey()); $('#on-resume').hidden = !(og && !og.done && og.online);
    if (og && !og.done && og.online) $('#on-resume-desc').textContent = `Code ${og.online.code} · ${fullName(og.mgr)}, age ${og.mgr.age}${og.rival && og.rival.online ? ' · vs ' + og.rival.name : ''}`;
    if (saved && !saved.done) $('#resume-desc').textContent = `${fullName(saved.mgr)}, age ${saved.mgr.age}, REP ${Math.round(saved.mgr.rep)}`;
    const hof = store.get(HOF_KEY) || [];
    $('#hof').innerHTML = '';
    $('#hof').append(h('h3', {}, 'Hall of fame'));
    if (!hof.length) $('#hof').append(h('p', { class: 'side-empty' }, 'Finish a career and your legacy lands here.'));
    if (hof.length) $('#hof').append(h('ol', {}, hof.slice(0, 5).map((x, i) => h('li', {}, h('span', { class: 'hof-rank' }, String(i + 1)), x.look ? portrait(x.look, '#1e293b', 'xs') : null, h('span', { class: 'hof-name' }, h('b', {}, x.name), h('small', {}, `${x.title || ''} · ${x.nation}`)), h('span', { class: 'hof-score', title: 'Legacy score' }, String(x.score || 0))))));
    const got = store.get(ACH_KEY) || {};
    const n = D.ACHIEVEMENTS.filter(a => got[a.id]).length;
    const ha = $('#hero-ach'); if (ha) ha.replaceChildren(h('b', {}, String(D.ACHIEVEMENTS.length)), ' achievements');
    $('#ach').innerHTML = '';
    $('#ach').append(h('h3', {}, 'Achievements', h('span', {}, `${n}/${D.ACHIEVEMENTS.length}`)), h('div', { class: 'ach-bar' }, h('i', { style: `width:${Math.round(n / D.ACHIEVEMENTS.length * 100)}%` })), ...D.ACH_CATS.map((cat, ci) => { const list = D.ACHIEVEMENTS.filter(a => a.cat === cat.k); const n2 = list.filter(a => got[a.id]).length;
      // League and promotion lists are long: sorted by country so a country's divisions sit together.
      const rows = cat.k === 'league' || cat.k === 'promo' ? [...list].sort((x, y) => { const cx = D.LEAGUES[x.id.slice(3)].c, cy = D.LEAGUES[y.id.slice(3)].c; return cx < cy ? -1 : cx > cy ? 1 : x.id < y.id ? -1 : 1; }) : list;
      return h('details', { class: 'ach-group' + (n2 === list.length ? ' done' : ''), ...(ci === 0 ? { open: '' } : {}) },
        h('summary', {}, h('span', { class: 'ach-ico' }, cat.ico), h('b', {}, cat.name), h('span', { class: 'ach-n' }, `${n2}/${list.length}`), h('i', { class: 'ach-mini', style: `--p:${Math.round(n2 / list.length * 100)}%` })),
        h('div', { class: 'ach-grid' }, rows.map(a => h('span', { class: 'ach' + (got[a.id] ? ' got' : ''), 'data-ach': a.id, tabindex: '0' }, got[a.id] ? '★ ' : '☆ ', (cat.k === 'league' || cat.k === 'promo') ? A.flag(D.LEAGUES[a.id.slice(3)].c) + ' ' : '', a.name)))); }));
  }

  // ---------- Quick setup ----------
  // Name, nationality and style are the only picks. Look, traits and the first
  // formation are dealt at random; the formation can be changed during the career.
  const QUICK_KEY = 'dugout:quick-v1';
  const SURNAMES = ['Moreno', 'Keller', 'Okafor', 'Lindqvist', 'Haddad', 'Ferraro', 'Novak', 'Brennan', 'Sato', 'Duarte', 'Varga', 'Mensah', 'Castell', 'Aziz', 'Holt', 'Ribeiro', 'Kowalski', 'Arteta', 'Dumont', 'Petrov'];
  const quick = Object.assign({ name: '', nation: 'random', phil: 'possession', mode: 'intense', k: 2, look: null, world: 'default', seed: '' }, store.get(QUICK_KEY) || {});
  quick.k = 1; // one season per decision
  let previewLook = quick.look || randomLook();
  const MODES = {
    intense: ['Intense', 'Every big moment played out: interviews, team talks, penalty shootouts, tournaments, phone calls and scenes.'],
    simple: ['Simple', 'A quick sim. Decisions and results only; finals and tournaments resolve on their own.'],
  };
  if (quick.pace && PACE[quick.pace]) pace = quick.pace;
  function boardFormation() {
    try {
      const raw = JSON.parse(sessionStorage.getItem(BOARD_SESSION_KEY));
      const f = raw && raw.state && raw.state.project && raw.state.project.teams && raw.state.project.teams[0] && raw.state.project.teams[0].formation;
      return D.FORMATIONS[f] ? f : null;
    } catch { return null; }
  }
  function renderQuick() {
    const sel = $('#q-nation');
    if (!sel.options.length) { sel.append(h('option', { value: 'random' }, '🎲 Random')); [...D.NATIONS].sort((a, b) => a.name.localeCompare(b.name)).forEach(n => sel.append(h('option', { value: n.code }, n.name))); }
    const modes = $('#q-mode'); modes.replaceChildren(...Object.entries(MODES).map(([k, [name, desc]]) => h('button', { type: 'button', class: 'mode-card' + (quick.mode === k ? ' on' : ''), 'aria-pressed': String(quick.mode === k), onclick: () => { quick.mode = k; renderQuick(); } }, h('b', {}, name), h('span', {}, desc))));
    const wk = weeklyRec(); const dl = weeklyDaysLeft(); const left = `A new world in ${dl} day${dl === 1 ? '' : 's'}.`;
    if (wk && quick.world === 'weekly') quick.world = 'default';
    const sv = (S && S.weekly ? S : store.get(SAVE_KEY)) || {}; const live = wk && sv.weekly === wk.key && !sv.done;
    const WORLDS = { default: ['Default', 'Football as it is today.', null], random: ['Random 🎲', 'Fallen giants, takeovers and crises. A new seed every save.', 'Shareable'],
      weekly: ['Seed of the week', wk ? (wk.score != null ? `You scored ${wk.score}: ${wk.title}. ${left}` : live ? `Your one go is in progress. Resume it above. ${left}` : `Your one go this week is gone. ${left}`) : `World ${weeklySeed()}. Same for everyone, one attempt only.`,
        wk ? (wk.score != null ? 'Played' : live ? 'Live' : 'Used') : `${dl}d left`] };
    const wbox = $('#q-world'); if (wbox) { wbox.replaceChildren(...Object.entries(WORLDS).map(([k, [name, desc, tag]]) => { const used = k === 'weekly' && !!wk; return h('button', { type: 'button', class: 'mode-card' + (quick.world === k ? ' on' : '') + (used ? ' used' : '') + (k === 'weekly' ? ' weekly' : ''), 'aria-pressed': String(quick.world === k), disabled: used ? '' : null, onclick: () => { if (used) return; quick.world = k; renderQuick(); } }, h('b', {}, name, tag ? h('em', { class: 'mc-tag' }, tag) : null), h('span', {}, desc)); }));
      $('#q-seed-wrap').hidden = quick.world !== 'random'; $('#q-seed').value = quick.seed || '';
      if (wk && wk.score != null && !wk.posted) weeklySubmit(); // an earlier send failed: try again
      const lb = $('#q-lb'); if (lb) lb.onclick = () => weeklyBoardOverlay(weekKey()); }
    const sum = $('#q-sum'); if (sum) sum.textContent = [D.PHILOSOPHIES[quick.phil] ? D.PHILOSOPHIES[quick.phil].name : '', MODES[quick.mode] ? MODES[quick.mode][0] : '', { default: 'Default world', random: 'Random world', weekly: 'Seed of the week' }[quick.world] || ''].filter(Boolean).join(' · ');
    renderLookEditor();
    sel.value = quick.nation; $('#q-name').value = quick.name;
    const box = $('#q-phil'); box.innerHTML = '';
    Object.entries(D.PHILOSOPHIES).forEach(([k, ph]) => box.append(h('button', { type: 'button', class: 'chip' + (quick.phil === k ? ' on' : ''), 'aria-pressed': String(quick.phil === k), onclick: () => { quick.phil = k; renderQuick(); } }, ph.name)));
    $('#q-phil-note').textContent = D.PHILOSOPHIES[quick.phil].desc;
  }
  // Optional look editor: random by default, or set every feature yourself.
  function renderLookEditor() {
    const box = $('#q-look'); if (!box) return;
    const L = D.LOOK; const lk = quick.look || previewLook;
    const mini = $('#q-look-mini'); if (mini) mini.innerHTML = portraitSvg(lk, '#1e3a8a');
    const set = (k, v) => { quick.look = { ...lk, [k]: v }; previewLook = quick.look; renderLookEditor(); };
    const sw = (k, colors) => h('div', { class: 'swatches', role: 'group', 'aria-label': k }, colors.map((c, i) => h('button', { type: 'button', class: 'swatch' + (lk[k] === i ? ' on' : ''), style: `--sw:${c}`, 'aria-label': `${k} ${i + 1}`, onclick: () => set(k, i) })));
    const ch = (k, names) => h('div', { class: 'chips small' }, names.map((nm, i) => h('button', { type: 'button', class: 'chip' + (lk[k] === i ? ' on' : ''), onclick: () => set(k, i) }, nm)));
    const row = (label, ...els) => h('div', { class: 'look-row' }, h('small', {}, label), ...els);
    box.replaceChildren(
      h('div', { class: 'look-preview' }, h('span', { class: 'portrait-wrap lg', html: portraitSvg(lk, '#1e3a8a') }), h('div', {}, h('b', {}, quick.look ? 'Your look' : 'Random each career'), h('button', { type: 'button', class: 'text-button', onclick: () => { quick.look = null; previewLook = randomLook(); renderLookEditor(); } }, '🎲 Randomise'))),
      row('Skin', sw('skin', L.skin)), row('Hair', ch('hair', L.hair), sw('hairColor', L.hairColor)), row('Facial hair', ch('beard', L.beard)), row('Glasses', ch('glasses', L.glasses)), row('Outfit', ch('outfit', L.outfit), sw('outfitColor', L.outfitColor)));
  }
  function quickStart(noShow) {
    const name = quick.name.trim().replace(/\s+/g, ' ');
    const parts = name ? name.split(' ') : [pick(SURNAMES)];
    const last = parts.pop(); const first = parts.join(' ');
    const traits = []; while (traits.length < 2) { const t = pick(Object.keys(D.TRAITS)); if (!traits.includes(t)) traits.push(t); }
    const phil = D.PHILOSOPHIES[quick.phil] ? quick.phil : 'possession';
    const formation = boardFormation() || pick(D.PHILOSOPHIES[phil].likes);
    store.set(QUICK_KEY, { name: quick.name, nation: quick.nation, phil, mode: quick.mode, k: quick.k, look: quick.look, world: quick.world });
    const nation = quick.nation === 'random' ? pick(D.NATIONS).code : quick.nation;
    const weekly = worldNext === undefined && quick.world === 'weekly' && !weeklyRec() ? weekKey() : null;
    if (weekly) store.set(WEEKLY_KEY, { key: weekly, seed: weeklySeed(weekly) }); // the one go is spent the moment it starts
    newCareer({ first, last, nation, phil, formation, tactics: { ...D.IDEAL[phil] }, traits, look: quick.look ? { ...quick.look } : randomLook(), bg: 'journeyman', age: START_AGE, k: quick.k, mode: quick.mode, pace: quick.k === 1 ? 'intense' : 'normal',
      world: worldNext !== undefined ? worldNext : weekly ? weeklySeed(weekly) : quick.world === 'random' ? normSeed(quick.seed) || worldCode() : null });
    if (weekly) S.weekly = weekly;
    S.wheelDue = true; save();
    if (noShow === true) return;
    show('s-career'); renderAll();
  }
  // Pure state change, so tests can call it without a page.
  function changeFormation(f) {
    if (!S || S.done || !D.FORMATIONS[f] || S.mgr.formation === f) return false;
    S.mgr.formation = f; if (S.mgr.shapes[S.mgr.shapes.length - 1] !== f) S.mgr.shapes.push(f);
    save(); return true;
  }
  let preseason = null, preseasonLabel = null;
  function setFormation(f) { if ((!busy || preseason) && changeFormation(f)) { if (preseason) { renderPreseason(); renderCard(); } else if (S.pending && (S.pending.kind === 'final' || S.pending.kind === 'race')) { renderCard(); renderShapes(); const m = document.querySelector('.memo.race'); if (m && m._odds) m._odds(); } else renderAll(); } } // a shootout or final day in play is never redrawn
  // Match edge a shape gives at a club: squad fit plus whether it suits your style.
  const shapeEdge = (c, f) => shapeBonus(c, f) + (D.PHILOSOPHIES[S.mgr.phil].likes.includes(f) ? 1 : -1) * BAL.mgrScale;
  const signed = v => (v >= 0 ? '+' : '') + v.toFixed(1);
  // After signing as head coach: a tactics board to pick the shape for the new squad, then kick off.
  function preseasonStep(c) {
    return new Promise(res => {
      preseason = { res, c };
      $('#desk').classList.remove('dim'); $('#shapes').hidden = true;
      renderPreseason();
      const d = $('#desk'); if (d.scrollIntoView) d.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  }
  function renderPreseason() {
    if (!preseason) return; const { c } = preseason; const box = $('#desk'); box.innerHTML = '';
    const m = S.mgr; const f = m.formation; const likes = D.PHILOSOPHIES[m.phil].likes; const best = Object.keys(D.FORMATIONS).reduce((b2, k) => (shapeEdge(c, k) > shapeEdge(c, b2) + 1e-9 ? k : b2), f); const L = league(c);
    const edge = shapeEdge(c, f); const units = unitRatings(c, f);
    const go = h('button', { type: 'button', class: 'ps-go', onclick: e => { e.stopPropagation(); if (!preseason) return; const r = preseason.res; preseason = null; $('#shapes').hidden = false; hurry = false; r(); } },
      h('span', {}, 'Kick off the season'), h('b', {}, '▶'));
    const verdict = f === best ? ['★ Best choice here', 'good'] : edge >= 0.2 ? ['Strong choice', 'good'] : edge > -0.2 ? ['Workable', ''] : ['Costs you on the pitch', 'bad'];
    box.append(h('section', { class: 'preseason', style: `--club:${c.p};--club2:${c.s}` },
      h('header', { class: 'ps-head' }, shield(c, 44),
        h('div', { class: 'grow' }, h('small', { class: 'ps-eyebrow' }, preseasonLabel || 'Pre-season · pick your shape'), h('b', {}, c.name),
          h('span', { class: 'ps-meta' }, `${L.name} · Squad ${c.q} · Target: ${expectationLabel(c)}`))),
      h('div', { class: 'ps-main' },
        h('div', { class: 'ps-pitch' }, miniPitch(f, c.p, '#ffffff'), h('span', { class: 'ps-shape' }, f)),
        h('div', { class: 'ps-side' },
          h('div', { class: 'ps-edge ' + (edge >= 0.2 ? 'up' : edge <= -0.2 ? 'down' : '') }, h('small', {}, 'Match edge'), h('b', {}, signed(edge)), h('em', { class: verdict[1] }, verdict[0])),
          h('div', { class: 'ps-units' }, units.map(u => h('div', { class: 'ps-unit' }, h('small', {}, u.k.toUpperCase()), h('div', { class: 'ps-bar' }, h('i', { style: `width:${clamp((u.v - 20) / 79 * 100, 4, 100)}%` })), h('b', {}, String(u.v))))),
          h('p', { class: 'ps-note' }, likes.includes(f) ? `Suits your ${D.PHILOSOPHIES[m.phil].name.toLowerCase()} style.` : `Not a natural ${D.PHILOSOPHIES[m.phil].name.toLowerCase()} shape.`, ' You can change it between seasons.'))),
      h('div', { class: 'ps-grid', role: 'group', 'aria-label': 'Choose a formation' }, Object.keys(D.FORMATIONS).map(k => { const e = shapeEdge(c, k);
        return h('button', { type: 'button', class: 'ps-tile' + (k === f ? ' on' : '') + (likes.includes(k) ? ' liked' : ''), 'aria-pressed': String(k === f), onclick: ev => { ev.stopPropagation(); setFormation(k); } },
          k === best ? h('span', { class: 'ps-star' }, '★') : null, miniPitch(k, k === f ? '#0b1220' : '#e2e8f0', k === f ? '#fff' : '#0b1220'), h('b', {}, k), h('em', { class: e >= 0.2 ? 'up' : e <= -0.2 ? 'down' : '' }, signed(e))); })),
      go));
  }


  // ---------- Career view ----------
  // Layout follows the reference loop: a manager card whose numbers count up after
  // every decision, the decision itself, and a career table with every age row waiting.
  const trophyEl = (t, size = 26, extra = '') => h('span', { class: 'cup' + extra, 'data-tip': (t.name || trophyName(t.type)) + (t.age ? ' · age ' + t.age : '') + ' · ' + trophyPts(t) + ' pts', 'aria-label': t.name || trophyName(t.type), html: A.trophySvg(t, size) });
  const medalEl = (a, size = 22, extra = '') => h('span', { class: 'cup medal' + extra, 'data-tip': a.name + (a.age ? ' · age ' + a.age : ''), 'aria-label': a.name, html: A.medalSvg(a.kind, size) });
  const leagueEl = (key, size = 16) => h('span', { class: 'lg', html: A.leagueBadgeSvg(key, size) });
  const natPill = nat => h('span', { class: 'pill nat' }, h('span', { class: 'flag' }, A.flag(nat.code)), nat.code);
  const snapshot = () => ({ rep: S.mgr.rep, age: S.mgr.age, games: S.totals.P, wins: S.totals.W, wage: wage() });
  const FMT = { rep: v => String(Math.round(v)), age: v => String(Math.round(v)), games: v => String(Math.round(v)), wins: v => String(Math.round(v)), wage: v => money(v) };
  const winPct = v => v.games ? Math.round(v.wins / v.games * 100) + '%' : '—';
  const statEl = (k, label, value) => h('div', { class: 'stat' }, h('small', {}, label), h('b', { 'data-k': k }, value));
  const roleName = () => !S.job ? (S.done ? 'Retired' : 'Between jobs') : S.job.role === 'assistant' ? 'Assistant manager' : 'Head coach';
  function caseEl(upTo = S.trophies.length, awardsUpTo = S.awards.length) {
    const list = S.trophies.slice(0, upTo); const meds = S.awards.slice(0, awardsUpTo);
    return h('div', { class: 'case', id: 'case' }, list.length || meds.length ? [...list.map(t => trophyEl(t, 26)), ...meds.map(a => medalEl(a, 21))] : h('span', { class: 'case-empty' }, 'Empty trophy case'));
  }
  function renderCard(v = snapshot(), caseUpTo, awardsUpTo) {
    if (S && !S.done && $('#shapes')) renderShapes(); // the formation bar follows the club card: new club, signings, sales
    const m = S.mgr; const c = S.job ? club(S.job.clubId) : null; const nat = nationBy(m.nation);
    const box = $('#mcard'); box.innerHTML = '';
    box.style.setProperty('--club', c ? c.p : '#334155');
    box.append(...[
      h('div', { class: 'mc-top' },
        h('div', { class: 'rep-badge ' + tier(v.rep) }, h('small', {}, 'REP'), h('b', { 'data-k': 'rep' }, FMT.rep(v.rep))),
        portrait(m.look, c ? c.p : '#1e3a8a', 'card-face'),
        h('div', { class: 'mc-id' },
          h('div', { class: 'pills' }, natPill(nat), h('span', { class: 'pill phil' }, D.PHILOSOPHIES[m.phil].name), h('span', { class: 'pill' }, m.formation), m.traits.map(tr => h('span', { class: 'pill pill-trait', tabindex: '0', 'data-tip': D.TRAITS[tr].name + ': ' + D.TRAITS[tr].desc, 'aria-label': D.TRAITS[tr].name + ': ' + D.TRAITS[tr].desc }, D.TRAITS[tr].icon))),
          h('b', { class: 'mc-name' }, fullName()),
          h('div', { class: 'mc-club' }, c ? shield(c, 22) : null, h('span', {}, c ? c.name : roleName()), c ? storyChip(c.id, true) : null, c ? legacyChip(c.id, true) : null, c ? leagueEl(c.league, 16) : null, c ? h('small', {}, roleName()) : null),
          S.nt ? h('div', { class: 'mc-club mc-nt' }, h('span', { class: 'flag' }, A.flag(S.nt.code)), h('span', {}, nationBy(S.nt.code).name), h('small', {}, (() => { const nx = nextTourney(S.nt.code); const tg = ntTargetOf(ntRel(nationBy(S.nt.code), nx.name)); return `${nx.in ? 'Next' : 'This summer'}: ${nx.name}${nx.in ? ' · next season' : ''}${tg ? ' · target: ' + { 'Round of 16': 'last 16', 'Quarter-final': 'quarters', 'Semi-final': 'semis' }[tg] : ''}${S.nt.warn ? ' · ⚠️ on a warning' : ''}`; })())) : null),
        h('div', { class: 'mc-side' }, h('small', {}, 'Age'), h('b', { 'data-k': 'age' }, FMT.age(v.age)), h('small', {}, 'Peak'), h('b', { class: 'peak', title: 'Highest REP of your career' }, String(Math.round(m.peak))), h('small', {}, 'Wage'), h('b', { 'data-k': 'wage', class: 'wage' }, FMT.wage(v.wage)))),
      h('div', { class: 'mc-stats strip' }, statEl('games', 'Games', FMT.games(v.games)), statEl('wins', 'Wins', FMT.wins(v.wins)), statEl('winp', 'Win %', winPct(v)),
        S.job && S.job.role === 'head' && !S.done
          ? h('div', { class: 'stat trust' }, h('small', {}, 'Board'), h('div', { class: 'meter', title: `Board trust ${Math.round(S.job.trust)}%` }, h('i', { style: `width:${Math.round(S.job.trust)}%`, class: S.job.trust < 30 ? 'low' : S.job.trust > 70 ? 'high' : '' })), h('span', { class: 'goal' }, expectationLabel(c)))
          : h('div', { class: 'stat' }, h('small', {}, 'Clubs'), h('b', {}, String(S.stintOrder.length)))),
      S.job && S.job.role === 'head' && !S.done ? teamEl(club(S.job.clubId)) : null,
      (caseUpTo ?? S.trophies.length) + (awardsUpTo ?? S.awards.length) > 0 ? caseEl(caseUpTo, awardsUpTo) : null,
      goalsEl(),
    ].filter(Boolean));
  }
  function goalsEl() {
    if (!S.goals) return null;
    return h('div', { class: 'goals' }, h('small', {}, 'Career goals'), S.goals.map(g => h('span', { class: 'goal-chip t' + g.tier + (g.done ? ' done' : ''), title: `+${GOAL_REWARD[g.tier]} legacy` + (g.done ? ` · done at ${g.at}` : '') }, h('i', {}, g.done ? '✓' : '★'.repeat(g.tier)), g.text)));
  }
  function setVals(v) {
    document.querySelectorAll('#mcard [data-k]').forEach(el => { const k = el.dataset.k; el.textContent = k === 'winp' ? winPct(v) : FMT[k](v[k]); });
    const b = $('#mcard .rep-badge'); if (b) b.className = 'rep-badge ' + tier(v.rep);
  }
  function tween(from, to, ms) {
    return new Promise(done => {
      if (reduceMotion || hurry || ms <= 0) { setVals(to); done(); return; }
      const t0 = performance.now();
      const frame = now => {
        const k = Math.min(1, (now - t0) / ms); const e = 1 - Math.pow(1 - k, 3); const v = {};
        Object.keys(to).forEach(key => { v[key] = from[key] + (to[key] - from[key]) * e; });
        if (hurry) { setVals(to); done(); return; }
        setVals(v); if (k < 1) requestAnimationFrame(frame); else done();
      };
      requestAnimationFrame(frame);
    });
  }
  function floatDelta(d) {
    const b = $('#mcard .rep-badge'); if (!b || !Math.round(d)) return;
    const up = d > 0; b.classList.add(up ? 'flash-up' : 'flash-down');
    b.append(h('span', { class: 'float ' + (up ? 'up' : 'down') }, (up ? '+' : '') + Math.round(d)));
  }

  const TAGS = { up: ['⬆ Up', 'up'], down: ['⬇ Down', 'down'], sacked: ['Sacked', 'down'], ntout: ['NT exit', 'down'], saved: ['Survived', 'up'] };
  function rowEl(r, fresh) {
    const delta = (r.repEnd ?? r.rep) - r.rep;
    const repCell = h('td', { class: 'rep-cell' }, h('b', {}, String(r.repEnd ?? r.rep)), delta ? h('small', { class: delta > 0 ? 'up' : 'down' }, (delta > 0 ? '+' : '') + delta) : null);
    if (r.sabbatical) return h('tr', { class: 'sab' + (fresh ? ' fresh' : ''), title: r.headline }, h('td', { class: 'age' }, String(r.age)), h('td', {}, h('span', { class: 'cl' }, ...(r.nt ? [h('span', { class: 'flag' }, A.flag(r.nt)), h('span', { class: 'cl-name' }, nationBy(r.nt).name + ' (full-time)')] : [h('span', { class: 'cl-ico' }, '🌴'), h('span', { class: 'cl-name' }, 'Sabbatical')]))), h('td', {}, '–'), h('td', {}, '–'), h('td', {}, '–'), h('td', { class: 'wins' }, '–'), repCell, h('td', {}, (r.won || []).includes('world') ? '🏆' : ''));
    const seasons = r.table || [];
    // A title race still to be played on the final day: no position, points or grade until it is decided.
    const ri = S.rows.indexOf(r); const rq = (S.pending && S.pending.kind === 'race' && S.pending.race) || S.raceQ;
    const open = k => !!(rq && rq.rowIndex === ri && rq.ti === k && !(seasons[k] && seasons[k].finalDay));
    if (seasons.some((x, k) => open(k))) {
      const pc = h('td', { class: 'stack pos' }, seasons.map((x, k) => open(k) ? h('span', { class: 'race-open', title: 'Decided on the final day' }, h('i', {}, '⏱️'), h('small', {}, 'Final day')) : h('span', { class: 'roll', 'data-pos': x.pos, 'data-size': x.size }, ordinal(x.pos))));
      const gc = h('td', { class: 'stack grades' }, seasons.map((x, k) => open(k) ? h('span', {}, '?') : x.grade ? h('span', { class: 'grade ' + gradeTone(x.grade) }, x.grade) : h('span', {}, '–')));
      const ptc = h('td', { class: 'stack' }, seasons.map((x, k) => h('span', {}, open(k) ? '?' : String(x.pts))));
      const cc = club(r.clubId);
      return h('tr', { class: (fresh ? 'fresh ' : '') + 'race-pending' + (r.role === 'assistant' ? ' asst' : ''), style: `--club:${cc.p}` }, h('td', { class: 'age' }, String(r.age)), h('td', { class: 'clubcell' }, h('span', { class: 'cl' }, shield(cc, 22), h('span', { class: 'cl-name' }, cc.name))), pc, ptc, gc, h('td', { class: 'wins' }, String(r.W ?? '–')), repCell, h('td'));
    }
    const posCell = h('td', { class: 'stack pos' }, seasons.length ? seasons.map(x => h('span', { class: 'roll ' + (x.pos === 1 ? 'gold-text' : x.down ? 'down' : x.up ? 'up' : ''), 'data-pos': x.pos, 'data-size': x.size, title: `${ordinal(x.pos)} of ${x.size} · ${x.W}W ${x.D}D ${x.L}L` }, ordinal(x.pos))) : '–');
    const gradeCell = h('td', { class: 'stack grades' }, seasons.length ? seasons.map(x => (x.grade ? h('span', { class: 'grade ' + gradeTone(x.grade), title: `Target ${ordinal(x.target || 0)}` }, x.grade) : h('span', {}, '–'))) : '–');
    const ptsCell = h('td', { class: 'stack' }, seasons.length ? seasons.map(x => h('span', {}, String(x.pts))) : '–');
    const c = club(r.clubId);
    const tags = [...new Set(r.tags)].filter(t => TAGS[t]).map(t => h('span', { class: 'tag ' + TAGS[t][1] }, TAGS[t][0]));
    return h('tr', { class: (fresh ? 'fresh' + (revealing ? ' suspense' : '') : '') + (r.role === 'assistant' ? ' asst' : ''), title: revealing && fresh ? '' : r.headline, style: `--club:${c.p}` },
      h('td', { class: 'age' }, String(r.age)),
      h('td', { class: 'clubcell' }, h('span', { class: 'cl' }, shield(c, 22), h('span', { class: 'cl-name' }, c.name), r.role === 'assistant' ? h('span', { class: 'tag' }, 'Asst') : null, r.nt ? h('span', { class: 'tag nt-tag', title: nationBy(typeof r.nt === 'string' ? r.nt : S.mgr.nation).name + (r.ntStage ? ' · ' + r.ntStage : '') }, typeof r.nt === 'string' ? A.flag(r.nt) : '🌍') : null, ...tags)),
      posCell, ptsCell, gradeCell, h('td', { class: 'wins' }, String(r.W)), repCell,
      h('td', { class: 'cups' }, (r.cups || r.won.map(type => ({ type }))).map(t => trophyEl(t, 15)), (r.awards || []).map(a => medalEl(a, 13))));
  }
  function renderTable(freshLast) {
    const body = $('#ctable'); body.innerHTML = '';
    S.rows.forEach((r, i) => body.append(rowEl(r, freshLast && i === S.rows.length - 1)));
    if (!S.done) {
      body.append(h('tr', { class: 'now' }, h('td', { class: 'age' }, String(S.mgr.age)), h('td', { colspan: '7' }, h('em', { id: 'now-label' }, S.pending && S.pending.kind === 'event' ? 'Decision on your desk…' : 'Choosing a club…'))));
      for (let a = S.mgr.age + S.k; a < MAX_AGE; a += S.k) body.append(h('tr', { class: 'future' }, h('td', { class: 'age' }, String(a)), h('td', { colspan: '7' })));
    }
    const lastNt = S.nt ? S.nt.code : (S.ntOrder || []).slice(-1)[0];
    const nat = nationBy(lastNt || S.mgr.nation); const n = S.ntTotals;
    const nt = $('#nt-row'); nt.innerHTML = '';
    nt.append(h('span', { class: 'flag big' }, A.flag(nat.code)), h('div', { class: 'grow' }, h('b', {}, lastNt ? nat.name + ' national team' : 'National team'), h('small', {}, S.nt ? 'In charge now' + (n.best ? ' · best ' + n.best : '') : n.P ? 'Former manager · best ' + (n.best || '—') : 'Not appointed · any country can call')),
      h('span', {}, h('small', {}, 'P'), h('b', {}, String(n.P))), h('span', {}, h('small', {}, 'W'), h('b', {}, String(n.W))));
  }
  // Your rival, always on show above the career table. Hover (or tap) to compare careers side by side.
  // ---------- Online 1v1 ----------
  // Each player runs their own career. Before every season both send a "ready" (club, role and this season's strength);
  // a shared seed makes both league tables agree, and at the same club the head coach's season is used by both.
  // After the season both send their result and public profile; the other player becomes your rival.
  const ONL = { conn: null, code: null, room: null, waiters: [], season: null, out: null, lastOther: null };
  const NET = () => window.DUGOUT_NET;
  const otherSide = () => (S.online.role === 'host' ? 'guest' : 'host');
  const roomRaw = (who, k) => { const x = ONL.room && ONL.room[who] && ONL.room[who][k]; if (!x) return null; try { return typeof x === 'string' ? JSON.parse(x) : x; } catch { return null; } };
  // Rematches reuse the room: anything the other player wrote in an earlier game is ignored.
  const roomVal = (who, k) => { const v = roomRaw(who, k); if (!v) return null; if (S && S.online && who !== S.online.role && (v.n || 0) !== (S.online.n || 0)) return null; return v; };
  const otherProfile = () => roomVal(otherSide(), 'p');
  // The other player already signed this window's shared target.
  const otherClaim = (t, name) => { const p = S && S.online ? otherProfile() : null; return p && p.claim && p.claim.t === t && p.claim.name === name ? p.claim : null; };
  const otherName = () => { const p = otherProfile(); return p ? p.name.split(' ')[0] : 'your opponent'; };
  function onlineWait(test) { return new Promise(res => { const f = () => { const v = test(); if (v) { res(v); return true; } return false; }; if (!f()) ONL.waiters.push(f); }); }
  function onlineConnect() {
    if (!S || !S.online || !NET()) return;
    if (ONL.conn && ONL.code === S.online.code) return;
    if (ONL.conn) ONL.conn.close();
    ONL.code = S.online.code; ONL.waiters = []; ONL.room = null;
    ONL.conn = NET().open(S.online.code, room => {
      ONL.room = room || {};
      ONL.waiters = ONL.waiters.filter(f => !f());
      if (S && S.online && (!S.rival || !S.rival.online) && otherProfile()) { adoptRival(otherProfile()); renderRival(); }
      // Their job right now and last seasons refresh live (the rest waits for the season's end, so cutscenes still see the change).
      if (S && S.online && S.rival && S.rival.online && !S.done && otherProfile()) { const p2 = otherProfile(); const sig = JSON.stringify([p2.t, p2.live, p2.done, p2.clubId, p2.role]); if (sig !== ONL.sig) { ONL.sig = sig; if (!onlineJobChange(p2)) { S.rival.live = p2.live || null; S.rival.recent = p2.recent || []; } renderRival(); } }
      // Retired but they play on: the end screen follows their career live.
      if (S && S.online && S.done && otherProfile() && $('#s-summary').classList.contains('on')) { const p2 = otherProfile(); const sig = JSON.stringify([p2.t, p2.live, !!p2.done]); if (sig !== ONL.seenT) { const was = ONL.seenT; ONL.seenT = sig; adoptRival(p2); const old = $('#sx-live'); if (old && S.rival.live) old.replaceChildren(liveEl(S.rival)); if (p2.done && old && was) { old.remove(); showToast('🏁', 'Final whistle', `${p2.name} has retired too.`); } } }
      onlineChatCheck(); onlineRematchCheck();
      renderOnlineBar();
    });
  }
  async function onlinePut(k, v) {
    onlineConnect();
    try { await ONL.conn.write(`${S.online.role}/${k}`, JSON.stringify(v && typeof v === 'object' && !Array.isArray(v) ? { ...v, n: S.online.n || 0 } : v)); }
    catch (err) { showToast('⚠', 'Connection', 'Could not reach the other player. Retrying…'); await wait(3000); return onlinePut(k, v); }
  }
  const onlinePublish = () => onlinePut('p', publicProfile());
  // What the other player sees of you.
  function publicProfile() {
    const lastRow = [...S.rows].reverse().find(r => r.table && r.table.length); const lt = lastRow && lastRow.table[lastRow.table.length - 1];
    const row = S.rows[S.rows.length - 1];
    return {
      t: S.rows.length, name: fullName(S.mgr), nation: S.mgr.nation, look: S.mgr.look, rep: S.mgr.rep, peak: S.mgr.peak, age: S.mgr.age, over: S.over || 0,
      clubId: S.job ? S.job.clubId : null, role: S.job ? S.job.role : null, done: !!S.done,
      claim: S.market && S.market.hot && S.market.hijacked !== S.market.t ? { t: S.market.t, name: S.market.hot.name, at: S.market.hot.at || 0 } : null, // the shared target you signed: the other player sees him gone at once
      trophies: S.trophies.map(t => ({ type: t.type, name: t.name, age: t.age, league: t.league, country: t.country, nation: t.nation, clubId: t.clubId, club: t.clubId && clubBase(t.clubId) ? club(t.clubId).name : '' })),
      stats: careerStats(), live: liveInfo(), recent: recentSeasons(),
      path: S.stintOrder.map(id => ({ clubId: id, from: S.stints[id].from, to: S.stints[id].to })),
      seasons: S.rows.filter(r => r.table && r.table.length).map(r => { const t = r.table[r.table.length - 1]; return { age: r.age, clubId: r.clubId, league: t.key, pos: t.pos, won: r.won, rep: r.repEnd, asst: r.role === 'assistant' }; }),
      last: lt ? { club: lastRow.clubId, pos: lt.pos, size: lt.size, league: D.LEAGUES[lt.key] ? D.LEAGUES[lt.key].name : '', won: (lastRow.cups || []).map(t => t.name), age: lastRow.age } : null,
      news: row ? row.headline : '', tags: row ? row.tags : [],
      clubs: Object.fromEntries(Object.entries(S.clubs).filter(([, v]) => v._t)), custom: S.custom || {},
      chat: (S.chat || []).slice(-40), rematch: S.online.rematch || null,
    };
  }
  // What you are doing right now, for the other player's rival card.
  function liveInfo() {
    const j = S.job; const c = j ? club(j.clubId) : null; const head = !!(j && j.role === 'head');
    const now = { sacked: 'Sacked · weighing offers', expired: 'Contract up · weighing offers', resigned: 'Walked out · weighing offers', return: 'Ready to come back', window: 'Weighing up offers', event: 'Dealing with a situation', final: 'Preparing for a final', first: 'Picking a first job', end: 'Retired' };
    return { trust: head && !j.sacked ? Math.round(j.trust) : null, expect: head && c ? expectationLabel(c) : '', seasons: j ? j.seasons : 0, q: c ? Math.round(c.q) : null,
      must: !!(j && (j.ultimatum || j.finalUltimatum)), owner: !!(j && j.owner), nt: S.nt ? S.nt.code : null, now: S.done ? 'Retired' : (S.pending && now[S.pending.kind]) || 'Planning next season',
      goals: (S.goals || []).map(g => ({ text: g.text, done: !!g.done, tier: g.tier })), sab: !j };
  }
  function recentSeasons() {
    return S.rows.slice(-6).map(r => { const lt = (r.table || []).slice(-1)[0];
      return { age: r.age, clubId: r.clubId, role: r.role, sab: !!r.sabbatical, pos: lt && lt.pos, size: lt && lt.size, league: lt && lt.key, grade: lt && lt.grade, target: lt && lt.target, news: r.headline || '', cups: (r.cups || []).map(c => c.name), sacked: (r.tags || []).includes('sacked') }; });
  }
  // Your whole career in numbers, for the other player's end screen.
  function careerStats() {
    let lg = null; try { lg = S.legacy || legacy(); } catch { lg = null; }
    return {
      seasons: S.rows.reduce((a, r) => a + (r.seasons || 0), 0), P: S.totals.P, W: S.totals.W, countries: (S.countries || []).length, clubs: S.stintOrder.length,
      legacy: lg ? lg.score : 0, title: lg ? lg.title : '', phil: S.mgr.phil, formation: S.mgr.formation,
      awards: S.awards.map(a => ({ name: a.name, kind: a.kind, age: a.age })),
      journey: myPath().map(st => ({ clubId: st.clubId, role: st.role, from: st.from, to: st.to, P: st.P, W: st.W, cups: st.cups.map(x => ({ type: x.type, name: x.name, league: x.league, country: x.country, nation: x.nation })) })),
    };
  }
  // They took a new job between seasons: you hear about it now, not a season later.
  function onlineJobChange(p2) {
    const R = S.rival; if (!R || !R.online || p2.done) return false;
    const nc = p2.clubId && clubBase(p2.clubId) ? p2.clubId : null; const role = p2.role || 'head';
    if (!nc || (nc === R.clubId && role === R.role)) return false;
    const prev = { clubId: R.clubId, role: R.role };
    mergeWorld(p2); adoptRival(p2);
    if (!prev.clubId) { save(); return true; } // their first job: the kick-off intro covers it
    const nm = R.name.split(' ')[0]; const rc = club(nc); const you = S.job ? club(S.job.clubId) : null;
    const base = { p: you ? you.p : '#334155', s: you ? you.s : '#e2e8f0', clubId: you ? you.id : null, other: rc.id };
    let sc = null;
    if (you && nc === you.id && role === 'assistant' && S.job.role === 'head') sc = { kind: 'rivaldugout', caption: `${nm} joins your staff at ${you.name}. Try not to smile.`, o: { ...base, lead: true } };
    else if (you && nc === you.id && role === 'head' && S.job.role === 'assistant') sc = { kind: 'rivaldugout', caption: `${nm} is your new boss at ${you.name}.`, o: { ...base, boss: true } };
    else if (S.stintOrder.includes(nc) && !(S.job && S.job.clubId === nc)) sc = { kind: 'rivalface', caption: `${nm} takes over your old club, ${rc.name}`, o: base };
    else if (prev.role === 'assistant' && role === 'head') sc = { kind: 'rivalface', caption: `${nm} leaves the staff to take charge of ${rc.name}`, o: base };
    else if (role === 'head') sc = { kind: 'rivalface', caption: `${nm} lands the ${rc.name} job`, o: base };
    // Told once, when it happens: a cutscene if the desk is free, otherwise the news ticker. Never held back for a later season.
    const worth = sc && (!prev.clubId || !clubBase(prev.clubId) || rc.q >= club(prev.clubId).q - 2 || nc === (you && you.id) || S.stintOrder.includes(nc));
    R.news = sc ? sc.caption + '.' : `${nm} joins the staff at ${rc.name}.`;
    if (worth && !busy) { busy = true; showScene(sc.kind, sc.caption, sc.o).catch(() => {}).then(() => { busy = false; renderAll(); }); } // the scene borrows the desk: put your choices back after it
    else showToast('📰', 'Rival news', R.news);
    save();
    return true;
  }
  function adoptRival(p) {
    if (!p) return;
    const clubId = p.clubId || (p.path && p.path.length ? p.path[p.path.length - 1].clubId : null);
    S.custom = { ...(p.custom || {}), ...(S.custom || {}) };
    S.rival = { ...(S.rival && S.rival.online ? S.rival : {}), online: true, name: p.name, nation: p.nation, look: p.look, rep: p.rep, peak: p.peak, over: p.over || 0, clubId: clubId && clubBase(clubId) ? clubId : null, role: p.role || 'head',
      trophies: p.trophies || [], stats: p.stats || null, live: p.live || null, recent: p.recent || [], path: (p.path || []).filter(x => clubBase(x.clubId)), seasons: p.seasons || [], last: p.last, news: p.done ? `${p.name} has retired.` : (p.news || ''), done: !!p.done, talent: 0, peakAge: 99 };
  }
  // The shared world: club changes travel with a turn stamp, and the newest one wins.
  function mergeWorld(p) {
    if (!p) return;
    S.custom = { ...(p.custom || {}), ...(S.custom || {}) };
    // Field by field, the newest change wins; on a tie the host's does, on both screens, so the two worlds stay identical.
    const guest = S.online.role === 'guest'; const stamp = (o, k) => (o._f && o._f[k] != null ? o._f[k] : o._t || 0);
    Object.entries(p.clubs || {}).forEach(([id, v]) => {
      const m = S.clubs[id]; if (!m) { S.clubs[id] = v; return; }
      const out = { ...m, _f: { ...(m._f || {}) }, _t: Math.max(m._t || 0, v._t || 0) };
      Object.keys(v).forEach(k => { if (k === '_t' || k === '_f') return; const tv = stamp(v, k), tm = stamp(m, k); if (!(k in m) || tv > tm || (tv === tm && guest)) { out[k] = v[k]; out._f[k] = tv; } });
      S.clubs[id] = out;
    });
  }
  async function onlineBeforeSeason() {
    onlineConnect();
    const t = S.rows.length;
    let me = S.online.ready && S.online.ready.t === t ? S.online.ready
      : { t, since: S.job ? S.job.since || 0 : 0, sab: !S.job, clubId: S.job ? S.job.clubId : null, role: S.job ? S.job.role : null, league: S.job ? club(S.job.clubId).league : null, eff: S.job ? seasonStrength(club(S.job.clubId), S.mid && S.mid.t === t && S.mid.me != null ? 0.94 * S.mid.me + 0.34 * gauss() : null).eff : null, dv: 1,
        tv: S.mode !== 'simple', bid: S.market && S.market.t === t && S.market.hot ? { mult: S.market.hot.mult, gain: S.market.hot.gain.q, rep: S.mgr.rep, name: S.market.hot.name, at: S.market.hot.at || 0 } : null, intl: intlEntry(t), nt: S.nt ? { code: S.nt.code, at: S.nt.at || 0 } : null };
    S.online.ready = me; S.online.awaiting = t; save();
    await onlinePut('r', me); await onlinePublish();
    setOnlineStatus(otherProfile() ? `You're ready · waiting for ${otherName()} (1/2)` : `Waiting for a player to join with code ${S.online.code}`);
    let ot = await onlineWait(() => { const p2 = otherProfile(); if (p2 && p2.done) return { done: true }; const r = roomVal(otherSide(), 'r'); return r && r.t >= t ? r : null; });
    if (ot.done) ot = null;
    // You both took the same head job in the same moment: whoever signed first keeps it, the other is hired elsewhere.
    if (ot && !ot.sab && !me.sab && ot.clubId === me.clubId && me.role === 'head' && ot.role === 'head' && !ot.moved && !me.moved) {
      const iKeep = (me.since || 0) !== (ot.since || 0) ? (me.since || 0) < (ot.since || 0) : S.online.role === 'host';
      const c0 = club(me.clubId); const nm = otherName();
      if (iKeep) {
        setOnlineStatus(`${nm} also went for ${c0.name}. You signed first…`);
        ot = await onlineWait(() => { const x = roomVal(otherSide(), 'r'); if (x && x.t >= t && x.moved) return x; const p2 = otherProfile(); return p2 && p2.done ? { done: true } : null; });
        if (ot.done) ot = null; else showToast('✍', 'You got there first', `${nm} wanted ${c0.name} too, and ends up at ${club(ot.clubId).name}.`);
      } else {
        const alt = pickClubs(1, c0.q - 5, c0.q + 1, c0.id, [c0.id])[0];
        if (alt) { startJob(alt.id, 'head'); showToast('📰', 'Too late', `${nm} signed for ${c0.name} first. ${alt.name} hired you instead.`); }
        const cn = club(S.job.clubId);
        me = { ...me, clubId: cn.id, league: cn.league, eff: seasonStrength(cn).eff, since: S.job.since, moved: true };
        S.online.ready = me; save(); await onlinePut('r', me); await onlinePublish(); renderCard(); renderRival(); renderTable();
      }
    }
    // Both took the same national job (offers crossed in the same season): whoever was appointed first keeps it.
    if (ot && me.nt && ot.nt && me.nt.code === ot.nt.code && S.nt && S.nt.code === me.nt.code) {
      const iKeep = me.nt.at && ot.nt.at && me.nt.at !== ot.nt.at ? me.nt.at < ot.nt.at : S.online.role === 'host';
      const nat = nationBy(me.nt.code);
      if (iKeep) showToast('🏳️', 'You got there first', `${otherName()} wanted the ${nat.name} job too. The federation stuck with you.`);
      else { S.nt = null; me = { ...me, intl: null, nt: null }; S.online.ready = me; save(); await onlinePut('r', me); await onlinePublish(); renderCard();
        showToast('📰', 'Too late', `${otherName()} was appointed ${nat.name} manager first. The federation went with them.`); }
    }
    onlineFollow();
    setOnlineStatus('2/2 ready · kick-off');
    const sameClub = !!(ot && !ot.sab && !me.sab && ot.clubId === me.clubId);
    let bidCut = 0;
    if (ot && me.bid && ot.bid && me.bid.name === ot.bid.name) {
      const host = S.online.role === 'host';
      // Both signed him (at almost the same moment, or one of you was offline): the earlier signing stands, then the bigger offer.
      const iWin = me.bid.at && ot.bid.at && me.bid.at !== ot.bid.at ? me.bid.at < ot.bid.at : me.bid.mult !== ot.bid.mult ? me.bid.mult > ot.bid.mult : me.bid.rep !== ot.bid.rep ? me.bid.rep > ot.bid.rep : host;
      if (iWin) { ot = { ...ot, eff: (ot.eff || 0) - ot.bid.gain }; showToast('🔥', 'Bidding war', `You beat ${otherName()} to ${me.bid.name}!`); }
      else { bidCut = me.bid.gain; onlineHijacked(t); }
    }
    const lead = sameClub ? (me.role === 'head' ? true : ot.role === 'head' ? false : S.online.role === 'host') : S.online.role === 'host';
    // Same league, both in charge: the derby is played first, and its result shifts both seasons the same way on both screens.
    const derbyOn = !!(ot && !ot.sab && !me.sab && !sameClub && me.dv && ot.dv && me.role === 'head' && ot.role === 'head' && ot.league === me.league && me.clubId && ot.clubId);
    let dv = null;
    if (derbyOn) { dv = await onlineDerby(me, ot, t); if (dv) ot = { ...ot, eff: (ot.eff || 0) + dv.theirDelta }; }
    // Same tournament, different nations: you meet somewhere in it, and play it as the same game of plans.
    const intl = ot && me.intl && ot.intl && me.intl.name === ot.intl.name && me.intl.code !== ot.intl.code ? await onlineIntl(me, ot, t) : null;
    let first = null;
    if (ot && !lead) { setOnlineStatus(`2/2 ready · ${otherName()}'s season first…`); first = await onlineWait(() => { const x = roomVal(otherSide(), 's'); if (x && x.t === t) return x; const p2 = otherProfile(); return p2 && p2.done ? { t, season: null } : null; }); }
    ONL.season = { seed: S.online.seed, t, intl, other: ot, myEff: me.eff - bidCut + (dv ? dv.myDelta : 0), first: first && first.season ? first.season : null, copy: sameClub && first && first.season ? first.season : null,
      blockPO: !!(first && first.season && first.season.poWon && !sameClub && me.league && first.season.league === me.league) };
    ONL.lastOther = ot;
    if (t === 0 && ot && !S.online.introShown) { S.online.introShown = true; await onlineIntro(me, ot); }
  }
  // You both signed the same star: the bigger offer wins him, and the other deal is off.
  function onlineHijacked(t) {
    const M = S.market; if (!M || !M.hot || M.hijacked === t || !S.job) return;
    const c = club(S.job.clubId); undoSigning(c, M.hot.gain);
    S.kitty = (S.kitty || 0) + M.hot.cost; M.hijacked = t;
    if (S.signings && S.signings.length && S.signings[S.signings.length - 1].name === M.hot.name) S.signings.pop();
    save(); renderCard();
    const nm = otherName(); const msg = `${nm} signed ${M.hot.name} before you did. Your ${money(M.hot.cost)} goes back in the kitty.`;
    showToast('🕵️', 'Deal hijacked', msg);
    if (S.mode !== 'simple' && !reduceMotion) slam('HIJACKED', 'bad');
  }
  const DERBY = [['press', 'High press', 'Beats a side that keeps the ball'], ['possession', 'Keep the ball', 'Beats a side that sits deep'], ['counter', 'Sit and counter', 'Beats a high press']];
  const DERBY_BEATS = { press: 'possession', possession: 'counter', counter: 'press' };
  async function onlineDerby(me, ot, t) {
    const key = 'derby'; const nm = otherName(); const mc = club(me.clubId); const rc = club(ot.clubId);
    const saved = S.online.derby && S.online.derby.t === t ? S.online.derby : null;
    if (saved && saved.done) return { myDelta: saved.myDelta, theirDelta: -saved.myDelta, res: saved.res };
    let mine = saved ? saved.pick : null; let memo = null; const msg = h('p', { class: 'so-msg' });
    const teams = h('div', { class: 'so-teams' }, h('div', { class: 'so-team' }, shield(mc, 44), h('small', {}, mc.name)), h('b', { class: 'so-score' }, 'v'), h('div', { class: 'so-team' }, shield(rc, 44), h('small', {}, `${rc.name} (${nm})`)));
    const show = () => { if (memo) return; $('#desk').classList.remove('dim'); const old = $('#desk > .scene'); if (old) old.replaceWith(); memo = h('article', { class: 'memo memo-final derby' }, h('header', {}, h('span', { class: 'stamp' }, 'Derby day'), h('small', {}, D.LEAGUES[me.league].name)), h('h3', {}, `You v ${nm}`), teams, msg); $('#desk').prepend(memo); memo.scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' }); };
    if (!mine) {
      if (S.mode === 'simple') mine = pick(Object.keys(DERBY_BEATS));
      else {
        await showScene('rivaltunnel', `Derby day. You and ${nm} lead the teams out: ${mc.name} v ${rc.name}`, { p: mc.p, s: mc.s, clubId: mc.id, other: rc.id });
        show(); msg.textContent = `You and ${nm} meet in the league. Both of you pick a game plan in secret.`;
        mine = await new Promise(res => memo.append(h('div', { class: 'race-stances derby-picks' }, DERBY.map(([k, label, hint]) => h('button', { type: 'button', class: 'race-st', onclick: e => { [...e.currentTarget.parentNode.children].forEach(b => { b.disabled = true; b.classList.toggle('on', b === e.currentTarget); }); res(k); } }, h('b', {}, label), h('small', {}, hint))))));
      }
      S.online.derby = { t, pick: mine }; save();
    }
    await onlinePut('f', { t, key, pick: mine });
    if (memo) msg.textContent = `Game plan locked in. Waiting for ${nm}…`;
    setOnlineStatus(`Derby day · waiting for ${nm}'s game plan…`);
    const th = await onlineWait(() => { const x = roomVal(otherSide(), 'f'); if (x && x.t === t && x.key === key) return x; const p2 = otherProfile(); return p2 && p2.done ? { pick: null } : null; });
    setOnlineStatus('2/2 ready · kick-off');
    if (!th.pick) { if (memo) memo.remove(); return null; }
    // Both screens work out the same match: the host's side first, from the shared seed.
    const host = S.online.role === 'host';
    const H = host ? { eff: me.eff, pick: mine } : { eff: ot.eff, pick: th.pick }; const G2 = host ? { eff: ot.eff, pick: th.pick } : { eff: me.eff, pick: mine };
    const r = seeded(`${S.online.seed}|${t}|derby`);
    const edge = DERBY_BEATS[H.pick] === G2.pick ? 1 : DERBY_BEATS[G2.pick] === H.pick ? -1 : 0;
    const lam = (a, b, e) => clamp(1.25 + ((a || 60) - (b || 60)) * 0.035 + e * 0.45, 0.3, 2.8);
    const goals = l => { let k = 0, p = Math.exp(-l), sum = p; const u = r(); while (u > sum && k < 7) { k += 1; p *= l / k; sum += p; } return k; };
    const hg = goals(lam(H.eff, G2.eff, edge)); const gg = goals(lam(G2.eff, H.eff, -edge));
    const myG = host ? hg : gg; const thG = host ? gg : hg; const res = myG > thG ? 'win' : myG < thG ? 'loss' : 'draw';
    const myDelta = res === 'win' ? BAL.derbySwing : res === 'loss' ? -BAL.derbySwing : 0;
    S.online.derby = { t, pick: mine, their: th.pick, myG, thG, res, myDelta, done: true };
    const hh = S.online.h2h = S.online.h2h || { w: 0, d: 0, l: 0 }; hh[res[0]] += 1; save();
    const lbl = k => (DERBY.find(x => x[0] === k) || [k, k])[1];
    const line = res === 'win' ? `You beat ${nm} ${myG}–${thG}!` : res === 'loss' ? `${nm} beats you ${thG}–${myG}.` : `${myG}–${thG}. Honours even with ${nm}.`;
    const why = DERBY_BEATS[mine] === th.pick ? 'Your plan beat theirs.' : DERBY_BEATS[th.pick] === mine ? 'Their plan beat yours.' : 'Same plan, so it came down to the squads.';
    if (memo) {
      teams.querySelector('.so-score').textContent = `${myG} – ${thG}`;
      msg.textContent = `You: ${lbl(mine)} · ${nm}: ${lbl(th.pick)}. ${why}`;
      memo.append(h('div', { class: 'verdict so-result ' + (res === 'win' ? 'good' : 'bad') }, h('small', {}, res === 'win' ? 'Derby won' : res === 'loss' ? 'Derby lost' : 'Derby drawn'), h('b', {}, line)));
      if (res === 'win') confetti(40);
      await wait(reduceMotion ? 300 : 2600); memo.remove();
      if (res !== 'draw') await showScene('rivalpresser', res === 'win' ? `${myG}–${thG}. Every mic in the room is on you, and ${nm} has to sit and watch.` : `${thG}–${myG}. ${nm} holds court. You sit at the side and take it.`, { p: mc.p, s: mc.s, clubId: mc.id, other: rc.id, won: res === 'win' });
    } else showToast(res === 'win' ? '⚔️' : res === 'loss' ? '💢' : '🤝', 'Derby day', line);
    $('#desk').classList.add('dim');
    return { myDelta, theirDelta: -myDelta, res };
  }
  // Your tournament this season, drawn now so both players know how far each side would get.
  function intlEntry(t) {
    const up = ntUpcoming(); if (!up) return null;
    if (!(S.nt.pre && S.nt.pre.t === t && S.nt.pre.name === up.name)) { const sc = ntScore(up.nat, up.name); S.nt.pre = { t, name: up.name, rel: sc.rel, score: sc.score, q: ntQualify(up.nat, up.name) }; }
    if (S.nt.pre.q && !S.nt.pre.q.ok) return null; // didn't qualify: you're not at this one
    const k = NT_ORDER.indexOf(NT_STAGES.find(([x]) => S.nt.pre.score >= x)[1]);
    return { code: up.nat.code, name: up.name, k, eff: up.nat.q + (S.mgr.rep - 65) * 0.18 + (has('biggame') ? 1.5 : 0) };
  }
  const INTL_ROUND = ['Group stage', 'Round of 16', 'Quarter-final', 'Semi-final', 'Final'];
  async function onlineIntl(me, ot, t) {
    const key = 'intl'; const nm = otherName(); const A1 = me.intl, B1 = ot.intl; const myN = nationBy(A1.code), thN = nationBy(B1.code);
    const host = S.online.role === 'host'; const r = seeded(`${S.online.seed}|${t}|intl`);
    // Where you meet: any round you would both reach. The draw is the same on both screens.
    const k = Math.floor(r() * (Math.min(A1.k, B1.k) + 1)); const round = INTL_ROUND[k];
    const world = A1.name === 'World Cup';
    const hosts = D.NATIONS.filter(x => x.code !== A1.code && x.code !== B1.code && x.q >= 70); const hostN = world && hosts.length ? hosts[Math.floor(r() * hosts.length)].code : null;
    const group = 'ABCDEFGH'[Math.floor(r() * 8)];
    const saved = S.online.intl && S.online.intl.t === t ? S.online.intl : null;
    if (saved && saved.done) return saved;
    let mine = saved ? saved.pick : null; let memo = null; const msg = h('p', { class: 'so-msg' });
    const side = (n, label) => h('div', { class: 'so-team' }, h('span', { class: 'flag huge' }, A.flag(n.code)), h('small', {}, label));
    const teams = h('div', { class: 'so-teams' }, side(myN, `${myN.name} (you)`), h('b', { class: 'so-score' }, 'v'), side(thN, `${thN.name} (${nm})`));
    const show = () => {
      if (memo) return; $('#desk').classList.remove('dim');
      memo = h('article', { class: 'memo memo-final derby intl' + (world ? ' wc' : '') },
        h('header', {}, h('span', { class: 'stamp' }, A1.name), h('small', {}, k ? round : `Group ${group}`)),
        world ? h('div', { class: 'wc-trophy small', html: A.trophySvg({ type: 'world', name: 'World Cup' }, 46) }) : null,
        h('h3', {}, `${myN.name} v ${thN.name}`), h('p', { class: 'dtext' }, `Two managers from the same save, on the biggest stage. ${k === 4 ? 'The final itself.' : k ? 'Lose and you go home.' : 'A group game, with pride on the line.'}`), teams, msg);
      $('#desk').prepend(memo); memo.scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' });
    };
    if (!mine) {
      if (S.mode === 'simple') mine = pick(Object.keys(DERBY_BEATS));
      else {
        show(); msg.textContent = `You and ${nm} meet in the ${k ? round.toLowerCase() : 'group stage'}. Both of you pick a game plan in secret.`;
        mine = await new Promise(res => memo.append(h('div', { class: 'race-stances derby-picks' }, DERBY.map(([kk, label, hint]) => h('button', { type: 'button', class: 'race-st', onclick: e => { [...e.currentTarget.parentNode.children].forEach(b => { b.disabled = true; b.classList.toggle('on', b === e.currentTarget); }); res(kk); } }, h('b', {}, label), h('small', {}, hint))))));
      }
      S.online.intl = { t, pick: mine }; save();
    }
    await onlinePut('g', { t, key, pick: mine });
    if (memo) msg.textContent = `Game plan locked in. Waiting for ${nm}…`;
    setOnlineStatus(`${A1.name} · waiting for ${nm}'s game plan…`);
    const th = await onlineWait(() => { const x = roomVal(otherSide(), 'g'); if (x && x.t === t && x.key === key) return x; const p2 = otherProfile(); return p2 && p2.done ? { pick: null } : null; });
    setOnlineStatus('2/2 ready · kick-off');
    if (!th.pick) { if (memo) memo.remove(); return null; }
    const H = host ? { eff: A1.eff, pick: mine } : { eff: B1.eff, pick: th.pick }; const G2 = host ? { eff: B1.eff, pick: th.pick } : { eff: A1.eff, pick: mine };
    const edge = DERBY_BEATS[H.pick] === G2.pick ? 1 : DERBY_BEATS[G2.pick] === H.pick ? -1 : 0;
    const lam = (a, b, e) => clamp(1.2 + ((a || 70) - (b || 70)) * 0.035 + e * 0.45, 0.3, 2.8);
    const goals = l => { let n = 0, p = Math.exp(-l), sum = p; const u = r(); while (u > sum && n < 7) { n += 1; p *= l / n; sum += p; } return n; };
    const hg = goals(lam(H.eff, G2.eff, edge)); const gg = goals(lam(G2.eff, H.eff, -edge));
    let pens = false, hostWins = hg > gg; if (hg === gg && k) { pens = true; hostWins = r() < 0.5 + edge * 0.1; }
    const myG = host ? hg : gg; const thG = host ? gg : hg;
    const res = myG !== thG ? (myG > thG ? 'win' : 'loss') : pens ? (hostWins === host ? 'win' : 'loss') : 'draw';
    const out = { t, done: true, pick: mine, their: th.pick, name: A1.name, code: A1.code, opp: B1.code, who: nm, k, round, myG, thG, pens, res, host: hostN, group };
    S.online.intl = out; const hh = S.online.h2h = S.online.h2h || { w: 0, d: 0, l: 0 }; hh[res[0]] += 1; save();
    const lbl = x => (DERBY.find(y => y[0] === x) || [x, x])[1];
    const score = `${myG}–${thG}${pens ? ' (pens)' : ''}`;
    const line = res === 'win' ? `${myN.name} beat ${nm}'s ${thN.name} ${score}!` : res === 'loss' ? `${nm}'s ${thN.name} beat you ${thG}–${myG}${pens ? ' on penalties' : ''}.` : `${score}. Honours even with ${nm}.`;
    const why = DERBY_BEATS[mine] === th.pick ? 'Your plan beat theirs.' : DERBY_BEATS[th.pick] === mine ? 'Their plan beat yours.' : 'Same plan, so it came down to the squads.';
    if (memo) {
      teams.querySelector('.so-score').textContent = `${myG} – ${thG}`;
      msg.textContent = `You: ${lbl(mine)} · ${nm}: ${lbl(th.pick)}. ${why}${pens ? ' Level after extra time: penalties.' : ''}`;
      memo.append(h('div', { class: 'verdict so-result ' + (res === 'win' ? 'good' : res === 'loss' ? 'bad' : '') }, h('small', {}, `${k ? round : 'Group stage'} · ${res === 'win' ? 'Won' : res === 'loss' ? (k ? 'Knocked out' : 'Lost') : 'Drawn'}`), h('b', {}, line)));
      if (res === 'win') { confetti(k === 4 ? 140 : 50); if (k === 4) slam('World beaters', 'gold'); }
      await wait(reduceMotion ? 300 : 3000); memo.remove();
    } else showToast(res === 'win' ? '🌍' : res === 'loss' ? '💢' : '🤝', A1.name, line);
    $('#desk').classList.add('dim');
    return out;
  }
  async function onlineAfterSeason(row) {
    const t = S.online.awaiting; const out = ONL.out; ONL.out = null; ONL.season = null;
    const pf = S.pending && S.pending.kind === 'final' ? S.pending.final : null;
    if (out && out.fins) out.fins.forEach(e => { if (e.play && !(pf && pf.key === e.key)) { e.play = false; e.won = false; } });
    const res = { t, season: out && row && !row.sabbatical ? out : null, profile: publicProfile() };
    S.online.res = res; save();
    await onlinePut('s', res); await onlinePut('p', res.profile);
    let theirs = null;
    const op = otherProfile();
    if (!(op && op.done && (op.t || 0) <= t)) {
      setOnlineStatus(`Waiting for ${otherName()}'s season…`);
      theirs = await onlineWait(() => { const x = roomVal(otherSide(), 's'); if (x && x.t === t) return x; const p2 = otherProfile(); return p2 && p2.done ? { t, season: null, profile: p2 } : null; });
    } else theirs = { t, season: null, profile: op };
    onlineFinishTurn(row, theirs, ONL.lastOther);
    setOnlineStatus('');
  }
  function onlineFinishTurn(row, theirs, ot) {
    S.online.awaiting = null; S.online.ready = null;
    if (!row) { save(); return; }
    row.onl = true;
    const prev = S.rival && S.rival.online ? { clubId: S.rival.clubId, role: S.rival.role, cups: S.rival.trophies.length } : null;
    // Their newest profile wins: they may already have picked their next job while you were finishing your season.
    if (theirs && theirs.profile) { const latest = otherProfile(); const prof = latest && (latest.t || 0) >= (theirs.profile.t || 0) ? latest : theirs.profile; mergeWorld(prof); adoptRival(prof); ONL.sig = JSON.stringify([prof.t, prof.live, prof.done, prof.clubId, prof.role]); }
    const R = S.rival; if (!R) { save(); return; }
    row.rival = R.news && !/[.!?]$/.test(R.news) ? R.news + '.' : R.news;
    const dby = S.online.derby; if (dby && dby.done && dby.t === S.rows.length - 1) { row.rival += ` Derby: ${dby.res === 'win' ? `you won ${dby.myG}–${dby.thG}` : dby.res === 'loss' ? `you lost ${dby.myG}–${dby.thG}` : `drawn ${dby.myG}–${dby.thG}`}.`; row.derby = { res: dby.res, my: dby.myG, th: dby.thG }; }
    const it = S.online.intl; if (it && it.done && it.t === S.rows.length - 1) row.rival += ` ${it.name}, ${it.k ? it.round.toLowerCase() : 'group stage'}: ${it.res === 'win' ? `you beat them ${it.myG}–${it.thG}` : it.res === 'loss' ? `they beat you ${it.thG}–${it.myG}` : `drawn ${it.myG}–${it.thG}`}${it.pens ? ' on penalties' : ''}.`;
    const mine = (row.table || []).slice(-1)[0]; const ts = theirs && theirs.season;
    if (mine && ts && row.role === 'head' && ot && ot.role === 'head' && ts.clubId !== row.clubId && ts.league === mine.key && !row.tags.includes('sacked')) {
      row.rival += mine.pos < ts.rank ? ' You finished above them.' : ' They finished above you.'; row.h2h = mine.pos < ts.rank ? 'win' : 'loss';
    }
    row.rivalScene = onlineMoment(row, prev, theirs, mine, ts); ONL.reactFor = S.rows.length - 1;
    const pf = S.pending && S.pending.kind === 'final' ? S.pending.final : null;
    const te = pf && pf.key && ts && (ts.fins || []).find(e => e.key === pf.key && e.clubId !== pf.clubId && clubBase(e.clubId));
    if (te) {
      const oc = club(te.clubId); pf.opp = { name: oc.name, short: oc.short, p: oc.p, s: oc.s, q: oc.q };
      pf.vs = { t: S.rows.length - 1, name: R.name, both: !!te.play, otherClub: te.clubId };
      row.rival += ` You meet in the ${pf.name} final!`;
    }
    save();
  }
  // A final against the other player: both results are sent, and if you both won (or both lost) your side of it, sudden death decides.
  async function onlineFinal(i) {
    const f = S.pending.final; const v = f.vs; const mine = i === 0; const nm = v.name.split(' ')[0];
    const du = S.online.duel && S.online.duel.key === f.key && S.online.duel.t === v.t ? S.online.duel : null;
    if (du && du.res) { await onlinePut('f', { t: v.t, key: f.key, so: { p: du.picks || [] }, won: mine }); return i; } // a shootout you both played: the result is already agreed
    await onlinePut('f', { t: v.t, key: f.key, won: mine, q: f.myQ });
    if (!v.both) return i;
    setOnlineStatus(`Waiting for ${nm} to finish the final…`);
    const th = await onlineWait(() => { const x = roomVal(otherSide(), 'f'); if (x && x.t === v.t && x.key === f.key) return x; const p2 = otherProfile(); return p2 && p2.done ? { won: !mine } : null; });
    setOnlineStatus('');
    if (th.won !== mine) return i;
    const host = S.online.role === 'host'; const hq = host ? f.myQ : th.q; const gq = host ? th.q : f.myQ;
    const hostWins = seeded(`${S.online.seed}|${v.t}|${f.key}|final`)() < clamp(0.5 + ((hq || 70) - (gq || 70)) * 0.02, 0.2, 0.8);
    const w = host === hostWins;
    showToast(w ? '🏆' : '💔', 'Sudden death', mine ? `${nm} won their side of it too. Sudden death: ${w ? 'you hold your nerve!' : nm + ' takes it.'}` : `${nm} slipped up too. Sudden death: ${w ? 'you take it!' : nm + ' takes it.'}`);
    return w ? 0 : 1;
  }
  // You could not play a final yourself (on the staff, or Simple mode): its result follows the other player's.
  function onlineFollow() {
    const fl = S.online && S.online.follow; if (!fl) return;
    const x = roomVal(otherSide(), 'f'); const p2 = otherProfile();
    if (!(x && x.t === fl.t && x.key === fl.key) && !(p2 && p2.done)) return;
    S.online.follow = null;
    const w = x && x.t === fl.t && x.key === fl.key ? (fl.same ? x.won : !x.won) : rnd() < BAL.autoFinal;
    const row = S.rows[fl.t]; if (!row) return;
    if (w) winFinal({ ...fl.fin, age: row.age, rowIndex: fl.t }); else row.runnerUp = (row.runnerUp || []).concat(fl.fin.name);
    const nm = otherName();
    showToast(w ? '🏆' : '💔', fl.fin.name, fl.same ? (w ? `${nm}'s side won the final, and you were on the bench for it.` : `${nm}'s side lost the final.`) : (w ? `You beat ${nm} in the final!` : `${nm} beat you in the final.`));
    save(); renderAll();
  }
  // The other player's big moments, as cutscenes in your career.
  function onlineMoment(row, prev, theirs, mine, ts) {
    const R = S.rival; if (!R || !R.clubId || !prev) return null;
    const nm = R.name.split(' ')[0]; const you = S.job ? club(S.job.clubId) : null; const rc = club(R.clubId);
    const base = { p: you ? you.p : '#334155', s: you ? you.s : '#e2e8f0', clubId: you ? you.id : null, other: rc.id };
    const tags = (theirs && theirs.profile && theirs.profile.tags) || [];
    if (R.trophies.length > prev.cups) {
      const t = R.trophies[R.trophies.length - 1]; const big = t.type === 'continental' || t.type === 'league' || t.type === 'world';
      if (big || rnd() < 0.7) return { kind: 'rivaltv', caption: `${nm} lifts the ${t.type === 'league' ? t.name + ' title' : t.name}${t.club ? ' with ' + t.club : ''}. You watch it on TV.`, o: { ...base, trophy: { type: t.type, name: t.name, league: rc.league } } };
    }
    if (you && R.clubId === you.id && R.role === 'assistant' && prev.clubId !== R.clubId && S.job.role === 'head') return { kind: 'rivaldugout', caption: `Sacked, and out of options: ${nm} joins your staff at ${you.name}. Try not to smile.`, o: { ...base, lead: true } };
    if (tags.includes('sacked') && prev.clubId && clubBase(prev.clubId)) return { kind: 'rivalsacked', caption: `${nm} is sacked by ${club(prev.clubId).name}. You allow yourself a smile.`, o: { ...base, other: prev.clubId } };
    if (prev.clubId !== R.clubId && S.stintOrder.includes(R.clubId) && !(S.job && S.job.clubId === R.clubId)) return { kind: 'rivalface', caption: `${nm} takes over your old club, ${rc.name}`, o: base };
    if (prev.role === 'assistant' && R.role === 'head' && prev.clubId !== R.clubId) return { kind: 'rivalface', caption: `${nm} leaves the staff to take charge of ${rc.name}`, o: base };
    if (prev.clubId && prev.clubId !== R.clubId && clubBase(prev.clubId) && rc.q >= club(prev.clubId).q + 3 && rnd() < 0.7) return { kind: 'rivalface', caption: `${nm} lands the ${rc.name} job`, o: base };
    if (row.h2h && mine && ts && (mine.pos <= 2 || ts.rank <= 2 || rnd() < 0.45)) {
      const won = row.h2h === 'win';
      return { kind: 'rivalhandshake', won, caption: won ? `Full time on the season: you finish ${ordinal(mine.pos)}, ${nm} ${ordinal(ts.rank)}. Bragging rights are yours.` : `${nm} finishes ${ordinal(ts.rank)}, you ${ordinal(mine.pos)}. ${nm} will not let you forget it.`, o: { ...base, won, myPos: mine.pos, hisPos: ts.rank } };
    }
    return null;
  }
  async function onlineIntro(me, ot) {
    const p = otherProfile(); if (p) adoptRival({ ...p, clubId: ot.clubId, role: ot.role });
    const R = S.rival; if (!R || !S.job) return;
    const nm = R.name.split(' ')[0]; const mine = club(S.job.clubId); const rc = ot.clubId && clubBase(ot.clubId) ? club(ot.clubId) : null;
    const o = { p: mine.p, s: mine.s, clubId: mine.id, other: rc ? rc.id : null };
    let kind = 'rivalface', cap;
    if (rc && rc.id === mine.id) {
      kind = 'rivaldugout';
      if (me.role === 'head') { o.lead = true; cap = `${nm} joins your staff at ${mine.name}`; }
      else if (ot.role === 'head') { o.boss = true; cap = `${nm} is the boss at ${mine.name}, and you are on the staff`; }
      else cap = `You and ${nm}: two new assistants on the ${mine.name} bench`;
    } else if (rc && rc.league === mine.league) cap = `Same league, same week: you at ${mine.name}, ${nm} at ${rc.name}`;
    else cap = rc ? `${nm} takes charge at ${rc.name}. Game on.` : `${nm} starts on the sidelines`;
    renderRival(); await showScene(kind, cap, o);
  }
  function setOnlineStatus(text) {
    if (!S || !S.online) return;
    ONL.status = text; renderOnlineBar();
    const lbl = $('#now-label'); if (lbl && text) lbl.textContent = text;
  }
  function renderOnlineBar() {
    let bar = $('#online-bar');
    if (!S || !S.online) { if (bar) bar.remove(); return; }
    if (!bar) { bar = h('div', { id: 'online-bar', class: 'online-bar' }); const desk = $('#desk'); if (!desk) return; desk.before(bar); }
    const op = otherProfile();
    const status = ONL.status || (op ? (op.done ? `${op.name} has retired` : `Playing ${op.name}`) : S.online.n ? 'Waiting for your friend to join the rematch' : 'Waiting for a player to join');
    const waiting = /waiting/i.test(status);
    bar.replaceChildren(...[
      h('span', { class: 'ob-dot' + (waiting ? ' wait' : '') }),
      h('span', { class: 'ob-code', title: 'Your game code' }, '🌐 ', h('b', {}, S.online.code)),
      op ? h('span', { class: 'ob-vs' }, portrait(op.look, '#1e293b', 'xs'), op.name) : null,
      h('span', { class: 'ob-status' }, status),
      !op && !S.online.n ? h('button', { class: 'btn ghost sm', type: 'button', onclick: () => shareCode(S.online.code) }, 'Share code') : null,
      op ? h('button', { class: 'ob-chat', type: 'button', title: 'Chat', 'aria-label': 'Open chat', onclick: () => toggleChat() }, '💬', chatUnread() ? h('i', { class: 'ob-badge' }, String(chatUnread())) : null) : null].filter(Boolean));
    const react = ONL.reactFor != null && ONL.reactFor === S.rows.length - 1 && op && !S.done ? h('div', { class: 'ob-react' }, h('small', {}, 'React to the season'), REACTS.map(e => h('button', { type: 'button', class: 'ob-emo', onclick: () => { ONL.reactFor = null; chatSend({ emo: e, t: S.rows.length - 1 }); renderOnlineBar(); } }, e))) : null;
    if (react) bar.append(react);
  }
  // ---------- Online chat, reactions and rematch ----------
  const REACTS = ['🔥', '😂', '😭', '👏', '🤡', '🐐', '😤', '🫡'];
  const theirChat = () => ((roomRaw(otherSide(), 'p') || {}).chat || []);
  const chatUnread = () => theirChat().filter(m2 => m2.at > (S.chatRead || 0)).length;
  function chatSend(m2) {
    if (!S || !S.online) return;
    const txt = (m2.txt || '').trim().slice(0, 200); if (!txt && !m2.emo) return;
    (S.chat = S.chat || []).push({ id: Math.random().toString(36).slice(2, 9), at: Date.now(), ...(txt ? { txt } : {}), ...(m2.emo ? { emo: m2.emo } : {}), ...(m2.t != null ? { t: m2.t } : {}) });
    if (S.chat.length > 40) S.chat = S.chat.slice(-40);
    save(); onlinePublish(); renderChat();
  }
  function onlineChatCheck() {
    if (!S || !S.online) return;
    const last = theirChat().slice(-1)[0]; if (!last || last.id === ONL.chatLast) return;
    const first = ONL.chatLast === undefined; ONL.chatLast = last.id;
    const open = !!$('#chat-panel');
    if (open) { S.chatRead = Date.now(); renderChat(); }
    else if (!first && last.at > (S.chatRead || 0)) { const nm = otherName(); showToast(last.emo || '💬', nm, last.emo ? (last.t != null ? `reacted to the season` : 'sent a reaction') : last.txt); }
  }
  function toggleChat(force) {
    const old = $('#chat-panel'); if (old && force !== true) { old.replaceWith(); return; }
    if (!old) document.body.append(h('aside', { id: 'chat-panel', class: 'chat-panel', role: 'dialog', 'aria-label': 'Chat' }));
    S.chatRead = Date.now(); save(); renderChat(); renderOnlineBar();
    const inp = $('#chat-panel input'); if (inp) inp.focus();
  }
  function renderChat() {
    const box = $('#chat-panel'); if (!box || !S || !S.online) return;
    const nm = otherName(); const op = roomRaw(otherSide(), 'p');
    const all = [...(S.chat || []).map(m2 => ({ ...m2, me: true })), ...theirChat()].sort((a, b) => a.at - b.at).slice(-60);
    const list = h('ol', { class: 'chat-list' }, all.length ? all.map(m2 => h('li', { class: 'chat-msg' + (m2.me ? ' me' : '') + (m2.emo ? ' emo' : '') },
      m2.emo ? h('span', { class: 'chat-emo' }, m2.emo) : h('span', { class: 'chat-txt' }, m2.txt),
      h('small', {}, (m2.me ? 'You' : nm) + (m2.t != null ? ` · season ${m2.t + 1}` : '')))) : h('li', { class: 'chat-empty' }, `Say something to ${nm}.`));
    const inp = h('input', { type: 'text', maxlength: '200', placeholder: `Message ${nm}…`, 'aria-label': 'Message' });
    const send = () => { const v = inp.value; inp.value = ''; chatSend({ txt: v }); };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); send(); } if (e.key === 'Escape') toggleChat(); });
    box.replaceChildren(
      h('header', {}, op ? portrait(op.look, '#1e293b', 'xs') : null, h('b', {}, `Chat with ${nm}`), h('button', { type: 'button', class: 'chat-x', 'aria-label': 'Close chat', onclick: () => toggleChat() }, '✕')),
      list,
      h('div', { class: 'chat-emos' }, REACTS.map(e => h('button', { type: 'button', onclick: () => chatSend({ emo: e }) }, e))),
      h('div', { class: 'chat-input' }, inp, h('button', { type: 'button', class: 'btn sm', onclick: send }, 'Send')));
    list.scrollTop = list.scrollHeight;
  }
  // Both careers over: same code, a fresh world. Either player asks, the other accepts, and the host deals the new seed.
  function rematchState() {
    if (!S || !S.online || !S.done) return null;
    const op = roomRaw(otherSide(), 'p'); const n = (S.online.n || 0) + 1;
    const theyDone = !!(op && (op.done || (op.n || 0) > (S.online.n || 0)));
    const theirs = op && op.rematch && op.rematch.n === n ? op.rematch : null; const mine = S.online.rematch && S.online.rematch.n === n ? S.online.rematch : null;
    return { op, n, theyDone, theirs, mine };
  }
  function onlineRematchCheck() {
    const st = rematchState(); if (!st || !st.theirs || ONL.rematching) { renderRematch(); return; }
    if (S.online.role === 'guest' && st.theirs.seed && st.mine) startRematch(st.theirs.seed);
    else if (S.online.role === 'host' && st.mine && !st.mine.seed) startRematch(Math.random().toString(36).slice(2, 10));
    else { if (!st.mine && ONL.rematchSeen !== st.n) { ONL.rematchSeen = st.n; showToast('🔁', 'Rematch?', `${otherName()} wants a rematch.`); } renderRematch(); }
  }
  function askRematch() {
    const st = rematchState(); if (!st) return;
    S.online.rematch = { n: st.n, want: true }; save(); onlinePublish(); renderRematch(); onlineRematchCheck();
  }
  async function startRematch(seed) {
    if (ONL.rematching) return; ONL.rematching = true;
    const { code, role } = S.online; const n = (S.online.n || 0) + 1; const m = S.mgr; const chat = S.chat || []; const read = S.chatRead || 0;
    const keep = { ...quick }; const keepQ = store.get(QUICK_KEY);
    Object.assign(quick, { name: fullName(m), nation: m.nation, phil: m.phil, look: { ...m.look }, k: 1, mode: S.mode === 'simple' ? 'simple' : 'intense' });
    onlineNewCareer(S.world ? worldCode(seeded('wc|' + seed)) : null); Object.assign(quick, keep); if (keepQ) store.set(QUICK_KEY, keepQ); // a rematch keeps the world setting, with a fresh seed
    onlineSetup(code, role, seed); S.online.n = n; S.online.rematch = { n, seed, go: true }; S.chat = chat; S.chatRead = read; save();
    ONL.sig = null; ONL.seenT = null; ONL.lastOther = null; ONL.reactFor = null; ONL.status = '';
    try { await onlinePublish(); } finally { ONL.rematching = false; }
    show('s-career'); renderAll(); window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    showToast('🔁', 'Rematch', 'Same code, fresh world. Pick your first job.');
  }
  function rematchEl() {
    const st = rematchState(); if (!st) return null;
    const nm = (st.op && st.op.name ? st.op.name.split(' ')[0] : 'your friend');
    const [txt, label, can] = !st.theyDone ? [`Rematch unlocks when ${nm} retires too.`, '🔁 Rematch', false]
      : st.mine ? [`Waiting for ${nm} to accept…`, '⏳ Rematch asked', false]
      : st.theirs ? [`${nm} wants a rematch. Same code, fresh world.`, `🔁 Accept rematch`, true]
      : [`Run it back against ${nm}: same code, a fresh world.`, '🔁 Rematch', true];
    return h('div', { class: 'rematch', id: 'rematch-box' }, h('span', {}, txt), h('button', { type: 'button', class: 'btn' + (st.theirs && !st.mine ? ' pulse' : ''), disabled: !can, onclick: askRematch }, label));
  }
  function renderRematch() { document.querySelectorAll('#rematch-box').forEach(x => { const n2 = rematchEl(); if (n2) x.replaceWith(n2); }); }
  function shareCode(code) {
    const text = `Play me in The Dugout! Code ${code} · ${location.origin}${location.pathname}`;
    if (navigator.share) navigator.share({ text }).catch(() => {});
    else if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => showToast('📋', 'Copied', `Code ${code} copied`)).catch(() => {});
  }
  // Build an online career with the form's settings, without touching the solo career's save.
  function onlineNewCareer(world) { const solo = store.get(SAVE_KEY); evenStart = true; worldNext = world || null; try { quickStart(true); } finally { evenStart = false; worldNext = undefined; } if (solo) store.set(SAVE_KEY, solo); else store.del(SAVE_KEY); }
  function onlineSetup(code, role, seed) {
    S.k = 1; S.pace = 'intense'; S.rival = null;
    S.online = { code, role, seed };
    // The founder start is one roll for the whole game (1%): both of you found a club, or neither does.
    const founders = seeded(`${seed}|founder`)() < 0.01;
    if (founders) { S.origin = 'founder'; S.pending = founderOffer(); }
    else if (S.origin === 'founder') { S.origin = 'standard'; S.custom = {}; S.pending = firstOffers(); }
  }
  async function onlineCreate() {
    if (!NET()) return;
    try {
      const seed = Math.random().toString(36).slice(2, 10); const world = quick.world === 'random' ? normSeed(quick.seed) || worldCode(seeded('wc|' + seed)) : quick.world === 'weekly' ? worldCode(seeded('wc|' + seed)) : '';
      onlineNewCareer(world);
      const asst = ((S.pending && S.pending.cards) || []).find(c => c.type === 'assistant');
      const code = await NET().create({ seed, asst: asst ? asst.clubId : '', world });
      onlineSetup(code, 'host', seed); save();
      onlineConnect(); await onlinePublish();
      show('s-career'); renderAll();
      showToast('🌐', `Code ${code}`, 'Send it to a friend. Start playing: you will wait for them before the first season.');
    } catch (err) { S = null; showToast('⚠', 'Online', err.message || 'Could not create a game'); }
  }
  async function onlineJoin(raw) {
    if (!NET()) return;
    const code = (raw || '').trim().toUpperCase();
    if (!NET().valid(code)) { showToast('⚠', 'Online', 'A game code is 4 letters'); return; }
    try {
      const saved = store.get(onlineKey());
      if (saved && saved.online && saved.online.code === code && !saved.done) { S = keepDivisions(saved); await onlineResume(); return; }
      const room = await NET().get(code);
      if (!room) { showToast('⚠', 'Online', `No game with code ${code}`); return; }
      if (room.guest && room.guest.p) { showToast('⚠', 'Online', 'That game already has two players'); return; }
      onlineNewCareer(room.world || null); // the host's world, built from the same seed
      const a = ((S.pending && S.pending.cards) || []).find(c => c.type === 'assistant');
      if (a && room.asst && clubBase(room.asst)) a.clubId = room.asst; // both offered a staff job: the same bench
      onlineSetup(code, 'guest', room.seed); save();
      onlineConnect(); await onlinePublish();
      show('s-career'); renderAll();
    } catch (err) { showToast('⚠', 'Online', err.message || 'Could not join'); }
  }
  async function onlineResume() {
    onlineConnect(); show('s-career'); renderAll();
    await onlinePublish(); if (S.online.res) await onlinePut('s', S.online.res);
    if (S.online.follow) { await onlineWait(() => !!ONL.room); onlineFollow(); }
    const last = S.rows[S.rows.length - 1];
    if (S.online.awaiting != null && S.online.awaiting === S.rows.length && !S.done) { busy = true; try { await simulateStep(); } catch (err) { recover(err); } }
    else if (S.online.awaiting != null && last && !last.onl) {
      const t = S.online.awaiting;
      setOnlineStatus(`Waiting for ${otherName()}'s season…`);
      const theirs = await onlineWait(() => { const x = roomVal(otherSide(), 's'); if (x && x.t === t) return x; const p2 = otherProfile(); return p2 && p2.done ? { t, season: null, profile: p2 } : null; });
      onlineFinishTurn(last, theirs, roomVal(otherSide(), 'r')); setOnlineStatus(''); renderAll();
    }
  }

  function renderRival() {
    const box = $('#rival-row'); if (!box) return; box.innerHTML = '';
    const R = S.rival; if (!R || !R.clubId) { box.hidden = true; return; }
    box.hidden = false; const rc = club(R.clubId); const diff = Math.round(R.rep - S.mgr.rep);
    const last = R.last; const nat = nationBy(R.nation);
    box.style.setProperty('--club', rc.p);
    box.tabIndex = 0; box.setAttribute('role', 'button'); box.classList.remove('open'); box.setAttribute('aria-expanded', String(box.classList.contains('open')));
    // Hover opens it on a mouse; only touch screens (no hover) toggle it with a tap, so a click never pins it open.
    const touch = matchMedia('(hover: none)').matches;
    box.onclick = e => { if (!touch || e.target.closest('.rv-pop')) return; box.classList.toggle('open'); box.setAttribute('aria-expanded', String(box.classList.contains('open'))); };
    box.onmouseleave = () => box.classList.remove('open');
    box.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); box.click(); } if (e.key === 'Escape') box.classList.remove('open'); };
    box.append(
      h('div', { class: 'rv-strip' },
        portrait(R.look, rc.p, 'xs'),
        h('div', { class: 'grow rv-id' }, h('small', { class: 'rv-eyebrow' }, '⚔ Your rival · hover to compare'), h('b', {}, R.name, ' ', h('span', { class: 'flag' }, A.flag(nat.code))),
          h('span', { class: 'rv-club' }, shield(rc, 16), h('span', {}, rc.name), last ? h('em', { class: last.pos === 1 ? 'gold-text' : '' }, `· ${ordinal(last.pos)} last season`) : null)),
        h('div', { class: 'rv-cups' }, R.trophies.slice(-5).map(t => trophyEl(t, 15)), R.trophies.length > 5 ? h('small', {}, '+' + (R.trophies.length - 5)) : null),
        h('div', { class: 'rv-rep ' + (diff > 0 ? 'ahead' : diff < 0 ? 'behind' : '') }, h('small', {}, 'REP'), h('b', {}, String(Math.round(R.rep))), h('em', {}, diff > 0 ? `+${diff} on you` : diff < 0 ? `${-diff} behind you` : 'level'))),
      rivalPop(R, true));
  }
  // Your career in order, one stop per spell (a return to a club is a new stop).
  function myPath() {
    const out = [];
    S.rows.forEach(r => { if (r.sabbatical || !r.clubId) return; const last = out[out.length - 1]; const to = r.age + (r.seasons || 1) - 1;
      if (last && last.clubId === r.clubId && last.role === r.role) { last.to = to; last.P += r.P; last.W += r.W; }
      else out.push({ clubId: r.clubId, role: r.role, asst: r.role === 'assistant', from: r.age, to, P: r.P, W: r.W }); });
    out.forEach(st => { st.cups = S.trophies.filter(t => t.clubId === st.clubId && t.age >= st.from && t.age <= st.to + 1); });
    return out;
  }
  function liveEl(R) {
    const L = R.live; if (!L) return null; const c = R.clubId && clubBase(R.clubId) ? club(R.clubId) : null; const nm = R.name.split(' ')[0];
    const mood = L.trust == null ? '' : L.trust < 25 ? 'On the brink' : L.trust < 45 ? 'Under pressure' : L.trust < 70 ? 'Steady' : 'Safe';
    return h('div', { class: 'rvl' },
      h('div', { class: 'rvl-head' }, h('small', { class: 'rv-eyebrow' }, R.done ? `${nm} has retired` : `${nm} right now`), h('span', { class: 'rvl-now' + (R.done ? '' : ' live') }, R.done ? 'Career over' : L.now)),
      c && !R.done ? h('div', { class: 'rvl-job' }, shield(c, 30), h('div', { class: 'grow' }, h('b', {}, c.name), h('small', {}, `${R.role === 'assistant' ? 'Assistant' : L.owner ? 'Owner-manager' : 'Head coach'} · ${L.seasons} season${L.seasons === 1 ? '' : 's'} in · squad ${L.q}`)), leagueEl(c.league, 16)) : null,
      L.trust != null && !R.done ? h('div', { class: 'rvl-trust' }, h('small', {}, 'Job security'), h('div', { class: 'meter' }, h('i', { style: `width:${L.trust}%`, class: L.trust < 30 ? 'low' : L.trust > 70 ? 'high' : '' })), h('b', { class: 'rvl-mood ' + (L.trust < 30 ? 'low' : L.trust > 70 ? 'high' : '') }, `${mood} · ${L.trust}%`), h('span', { class: 'goal' }, (L.must ? '⚠ Must-win season · ' : '') + `Board wants: ${L.expect}`)) : null,
      L.nt && !R.done ? h('div', { class: 'rvl-nt' }, h('span', { class: 'flag' }, A.flag(L.nt)), h('small', {}, `Also manages ${nationBy(L.nt).name}`)) : null,
      (L.goals || []).length ? h('div', { class: 'goals rvl-goals' }, h('small', {}, 'Their goals'), L.goals.map(g => h('span', { class: 'goal-chip t' + g.tier + (g.done ? ' done' : '') }, h('i', {}, g.done ? '✓' : '★'.repeat(g.tier)), g.text))) : null,
      (R.recent || []).length ? h('div', { class: 'rvl-seasons' }, h('small', {}, 'Last seasons'), [...R.recent].reverse().map(x => { const xc = x.clubId && clubBase(x.clubId) ? club(x.clubId) : null;
        return h('div', { class: 'rvl-season' + (x.sacked ? ' sacked' : '') }, h('small', { class: 'rvl-age' }, String(x.age)), xc ? shield(xc, 16) : h('span', {}, '🏖️'),
          h('span', { class: 'grow' }, x.sab ? 'Year out' : x.pos ? `${ordinal(x.pos)} of ${x.size}${x.role === 'assistant' ? ' (asst)' : ''}` : (xc ? xc.name : ''), x.cups.length ? h('em', { class: 'gold-text' }, ' · ' + x.cups.join(', ')) : null, x.sacked ? h('em', { class: 'bad-text' }, ' · sacked') : null),
          x.grade ? h('b', { class: 'score-grade-mini ' + gradeTone(x.grade) }, x.grade) : null); })) : null);
  }
  function rivalPop(R, withChart = false) {
    const mine = { name: 'You', look: S.mgr.look, nat: S.mgr.nation, rep: S.mgr.rep, peak: S.mgr.peak, cups: S.trophies,
      titles: S.trophies.filter(t => t.type === 'league').length, majors: S.trophies.filter(t => t.type === 'continental' || t.type === 'world').length,
      path: myPath(), col: S.job ? club(S.job.clubId).p : '#1e3a8a' };
    const theirs = { name: R.name, look: R.look, nat: R.nation, rep: R.rep, peak: R.peak, cups: R.trophies,
      titles: R.trophies.filter(t => t.type === 'league').length, majors: R.trophies.filter(t => t.type === 'continental').length,
      path: (R.path || []).map(p => ({ ...p })), col: club(R.clubId).p };
    const row = (label, a, b) => { const na = +a, nb = +b; return h('div', { class: 'rvc-row' }, h('b', { class: na > nb ? 'win' : '' }, String(a)), h('small', {}, label), h('b', { class: nb > na ? 'win' : '' }, String(b))); };
    const side = (p, cls) => h('div', { class: 'rvc-side ' + cls },
      h('div', { class: 'rvc-who' }, portrait(p.look, p.col, 'xs'), h('b', {}, p.name), h('span', { class: 'flag' }, A.flag(p.nat))),
      h('div', { class: 'rvc-cab' }, p.cups.length ? p.cups.map(t => trophyEl(t, 18)) : h('span', { class: 'muted' }, 'Empty cabinet')),
      h('div', { class: 'rvc-path' }, p.path.slice(-6).map(st => h('div', { class: 'rvc-stop' }, shield(club(st.clubId), 16), h('span', { class: 'grow' }, club(st.clubId).name + (st.asst ? ' (asst)' : '')), h('small', {}, st.from === st.to ? String(st.from) : `${st.from}–${st.to}`))),
        p.path.length > 6 ? h('small', { class: 'muted' }, `+${p.path.length - 6} earlier clubs`) : null));
    return h('div', { class: 'rv-pop', role: 'region', 'aria-label': 'You compared with your rival' },
      R.online ? liveEl(R) : null,
      h('div', { class: 'rvc-score' }, row('REP now', Math.round(mine.rep), Math.round(theirs.rep)), row('Peak REP', Math.round(mine.peak), Math.round(theirs.peak)), row('Trophies', mine.cups.length, theirs.cups.length), row('Trophy points', trophyTotal(mine.cups), trophyTotal(theirs.cups)), row('Overachievement', overTotal(), Math.round(R.over || 0)), row('League titles', mine.titles, theirs.titles), row('Continental & world', mine.majors, theirs.majors), row('Clubs', new Set(mine.path.map(x => x.clubId)).size, new Set(theirs.path.map(x => x.clubId)).size)),
      withChart && S.rows.length ? h('div', { class: 'rvc-chart' }, h('div', { class: 'rvc-legend' }, h('small', {}, 'REP season by season'), h('span', { class: 'you' }, 'You'), h('span', { class: 'them' }, R.name)), h('div', { class: 'sx-chart', html: repSvg(520, 170, 1) })) : null,
      h('div', { class: 'rvc-sides' }, side(mine, 'me'), side(theirs, 'them')));
  }
  function renderReport() {
    const box = $('#report'); box.innerHTML = '';
    const r = S.rows[S.rows.length - 1]; if (!r) { box.hidden = true; return; }
    box.hidden = false;
    // A title still to be decided on the final day: no position, grade or verdict until it is played.
    const rq = (S.pending && S.pending.kind === 'race' && S.pending.race) || S.raceQ; const ri = S.rows.indexOf(r);
    const open = k => !!(rq && rq.rowIndex === ri && rq.ti === k && !((r.table || [])[k] || {}).finalDay);
    const lines = (r.table || []).map((x, k) => {
      if (open(k)) return h('div', { class: 'score-row race-open' }, h('div', { class: 'score-pos' }, h('b', {}, '⏱️')), h('div', { class: 'score-mid' }, h('b', {}, x.league || ''), h('span', {}, `Neck and neck at the top · age ${x.age}`), h('span', { class: 'score-target' }, 'The title is decided on the final day')));
      const diff = (x.target || x.pos) - x.pos;
      return h('div', { class: 'score-row' + (x.pos === 1 ? ' champ' : '') },
        h('div', { class: 'score-pos' }, h('b', {}, String(x.pos)), h('small', {}, ordinal(x.pos).replace(/^\d+/, ''))),
        h('div', { class: 'score-mid' }, h('b', {}, x.league || ''), h('span', {}, `${x.pts} pts · age ${x.age}`),
          h('span', { class: 'score-target ' + (diff > 0 ? 'up' : diff < 0 ? 'down' : '') }, diff > 0 ? `▲ ${diff} above target (${ordinal(x.target)})` : diff < 0 ? `▼ ${-diff} below target (${ordinal(x.target)})` : `● On target (${ordinal(x.target || x.pos)})`)),
        x.grade ? h('div', { class: 'score-grade ' + gradeTone(x.grade) }, h('small', {}, 'Grade'), h('b', {}, x.grade)) : null);
    });
    const lastG = (r.table || []).slice(-1)[0];
    const notes = [];
    if (r.rival) notes.push(h('div', { class: 'rnote rival' + (r.h2h ? ' ' + r.h2h : '') }, h('span', { class: 'note-ico' }, '⚔️'), h('div', {}, h('small', {}, 'Your rival'), h('span', {}, r.rival))));
    const wt = (r.tags || []).map(t => ({ saviour: '🏚️ Promoted within two seasons: the fallen giant is back. +5 REP.', escape: '⛔ Survived the points deduction. +3 REP.', derbywin: '⚔️ Finished above your derby rivals.', derbyloss: '⚔️ Your derby rivals finished above you. The board is not happy.', dynastybreak: '👑 You broke the dynasty. +3 REP.', cursebreak: '🐈‍⬛ You broke the curse: the title at last. +6 REP.', ultrasangry: '🔥 The ultras turned on you. The board noticed.', projectup: '🧱 Promoted: the project is on schedule. +3 REP.', restored: '🕰️ Top four: the faded giant is back. +4 REP.', ultrashero: '🔥 A trophy for the ultras. They will remember this.', ultrasback: '🔥 Bottom half, but the ultras remember the trophy. They back you, and the board holds fire.', derbyking: '⚔️ Three derby wins: you own this city now.', architect: '🧱 The project reaches the top flight. Your name is on it.', delivered: '💰 The owners got what they paid for.' })[t]).filter(Boolean);
    if (r.world || wt.length) notes.push(h('div', { class: 'rnote world' }, h('span', { class: 'note-ico' }, '🌍'), h('div', {}, h('small', {}, 'Around the world'), ...wt.map(x => h('span', { style: 'display:block' }, x)), r.world ? h('span', { class: 'muted', style: 'display:block' }, r.world) : null)));
    box.append(...[h('small', {}, `Season report · age ${r.age}${r.seasons > 1 ? '–' + (r.age + r.seasons - 1) : ''}`), h('p', { class: 'headline' }, (r.table || []).some((x, k) => open(k)) ? `${club(r.clubId).name} go into the final day with the title on the line.` : r.headline), ...lines, lastG && lastG.grade && !r.sabbatical && !open((r.table || []).length - 1) ? h('p', { class: 'mood ' + gradeTone(lastG.grade) }, boardMood(lastG.grade)) : null, notes.length ? h('div', { class: 'rnotes' }, notes) : null].filter(Boolean));
  }
  function renderShapes() {
    const box = $('#shapes'); box.innerHTML = '';
    if (S.done) { box.hidden = true; return; }
    box.hidden = false;
    const m = S.mgr; const likes = D.PHILOSOPHIES[m.phil].likes; const c = S.job && S.job.role === 'head' ? club(S.job.clubId) : null;
    // The number on each chip is the full effect on your strength (squad fit + your style); the star marks the highest one.
    const best = c ? Object.keys(D.FORMATIONS).reduce((b, f) => (shapeEdge(c, f) > shapeEdge(c, b) ? f : b), Object.keys(D.FORMATIONS)[0]) : null;
    box.append(h('div', { class: 'shapes-head' }, h('small', { class: 'eyebrow' }, 'Formation'), h('span', { class: 'muted' }, c ? `Best for you here: ${best} · outlined shapes suit your style` : (likes.includes(m.formation) ? 'Suits your style' : 'Outlined shapes suit your style')),
),
      h('div', { class: 'chips shape-pick', role: 'group', 'aria-label': 'Change formation' }, Object.keys(D.FORMATIONS).map(f => { const b = c ? shapeBonus(c, f) + (likes.includes(f) ? 1 : -1) * BAL.mgrScale : 0; return h('button', { type: 'button', class: 'chip' + (m.formation === f ? ' on' : '') + (likes.includes(f) ? ' liked' : ''), 'aria-pressed': String(m.formation === f), title: c ? `Squad fit ${shapeBonus(c, f) >= 0 ? '+' : ''}${shapeBonus(c, f).toFixed(1)} · style ${likes.includes(f) ? '+' : '−'}${BAL.mgrScale.toFixed(1)}` : '', onclick: () => setFormation(f) }, (f === best ? '★ ' : '') + f, c ? h('em', { class: b > 0.2 ? 'up' : b < -0.2 ? 'down' : '' }, (b >= 0 ? '+' : '') + b.toFixed(1)) : null); })));
  }

  function renderDesk() {
    const p = S.pending; const box = $('#desk'); box.innerHTML = '';
    if (S.done || p.kind === 'end') {
      box.append(h('article', { class: 'memo memo-end' }, h('header', {}, h('span', { class: 'stamp' }, 'Full time'), h('small', {}, 'Age ' + S.mgr.age)), h('h3', {}, S.endReason === 'forced' ? 'Forced to retire' : S.endReason === 'chose' ? 'You hung up the clipboard' : 'Your career has come to an end'), h('p', { class: 'dtext' }, (S.endText ? S.endText + ' ' : '') + 'Time to see what you leave behind.'), h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: showSummary }, 'View summary'), h('button', { class: 'btn ghost', onclick: restart }, S.online ? 'Leave game' : 'Play again'), h('button', { class: 'btn ghost', onclick: shareCareer }, 'Share image')), S.online ? rematchEl() : null));
      return;
    }
    if (p.kind === 'final' && S.online && p.final.vs && p.final.vs.both) { box.append(duelShootoutEl(p.final)); return; }
    if (p.kind === 'final') { box.append(p.final.mode === 'talk' ? teamTalkEl(p.final) : shootoutEl(p.final)); return; }
    if (p.kind === 'race') { box.append(raceEl(p.race)); return; }
    const memo = h('article', { class: 'memo memo-' + (p.kind === 'event' ? 'event' : 'offer') });
    if (p.kind === 'event') {
      const ev = p.event;
      memo.append(h('header', {}, h('span', { class: 'stamp' }, p.stamp || 'Dressing room'), h('small', {}, 'Age ' + S.mgr.age)), h('div', { class: 'memo-title' }, h('span', { class: 'memo-ico', 'aria-hidden': 'true' }, ev.img), h('div', {}, h('h3', {}, ev.title), h('p', { class: 'dtext' }, ev.text + (p.newShape ? ` Proposed shape: ${p.newShape}.` : '')))));
      const opts = h('div', { class: 'options' });
      if (ev.keys && ev.keys.length > 2) opts.classList.add('options-many');
      (ev.keys || ['a', 'b']).forEach((key, i) => {
        const o = ev[key]; const outs = tilted(ev.id, o); const boost = traitBoost(ev.id);
        opts.append(h('button', { class: 'option event-opt', onclick: () => choose(i) },
          h('span', { class: 'opt-key' }, key.toUpperCase()),
          h('div', { class: 'opt-main' }, h('b', {}, o.label), h('div', { class: 'outs' }, outs.map(out => h('i', { class: outClass(out.e) }, out.t + (out.p < 0.999 ? ' · ' + Math.round(out.p * 100) + '%' : ''))), boost.length && o.outs.length > 1 ? h('i', { class: 'boost' }, boost.map(t => D.TRAITS[t].icon).join('') + ' trait boost') : null)),
          key === 'a' && p.newShape ? miniPitch(p.newShape) : null));
      });
      memo.append(opts);
    } else {
      memo.append(h('header', {}, h('span', { class: 'stamp' }, p.stamp || 'Offers'), h('small', {}, 'Age ' + S.mgr.age)), h('h3', {}, p.title), h('p', { class: 'dtext' }, p.text));
      memo.append(h('div', { class: 'tiles-offer' }, p.cards.map((card, i) => offerTile(card, i))));
    }
    box.append(memo);
  }
  // Green pros and red cons for an offer, worked out from your current situation.
  function prosCons(card, c) {
    const L = league(c); const pros = [], cons = [];
    const cur = S.job && S.job.role === 'head' ? club(S.job.clubId) : null;
    if (card.type === 'assistant' || (card.type === 'stay' && S.job && S.job.role === 'assistant')) {
      pros.push('Learn from the best', 'No sack pressure'); if (!S.flags.caretaker) pros.push('Caretaker chance'); cons.push('Trophies don’t count', 'Small wage'); return { pros, cons };
    }
    const [fl, fc] = fitLabel(fitOf(c)); const exp = expectedRank(c); const target = expectationLabel(c);
    if (card.type === 'stay') { pros.push('Board trust +6', 'Keep building'); }
    if (cur && card.type !== 'stay') { if (c.q >= cur.q + 3) pros.push(`Stronger squad (${Math.round(c.q)} vs ${Math.round(cur.q)})`); else if (c.q <= cur.q - 3) cons.push(`Weaker squad (${Math.round(c.q)} vs ${Math.round(cur.q)})`); }
    if (L.top) pros.push('Top-five league'); else if (L.up) cons.push('Lower division');
    if ((L.top || L.cont) && exp <= 4) pros.push(A.isSouth(L.c) ? 'Libertadores football' : 'European football');
    if (exp <= 1.5) cons.push('Huge pressure');
    if (c.q >= 82 && card.type !== 'stay') cons.push('Impatient board');
    if (card.pay > 1) pros.push('Huge transfer budget');
    if (card.trust && card.trust < 50) cons.push('Low board trust');
    if (card.trust && card.trust > 70) pros.push('Fans adore you');
    if (D.LEAGUES[c.league].c !== S.mgr.nation && (!cur || D.LEAGUES[cur.league].c !== D.LEAGUES[c.league].c) && card.type !== 'stay') pros.push('New country');
    return { pros: pros.slice(0, 3), cons: cons.slice(0, 3) };
  }
  // The original offer chips: squad rating, style fit (Perfect / Good / Workable / Poor) and the board's target.
  function offerChips(card, c, asst) {
    if (asst) return h('div', { class: 'outs' }, h('i', { class: 'good' }, 'Learn fast'), h('i', {}, 'No trophies'), card.type === 'stay' && !S.flags.caretaker ? h('i', {}, 'Caretaker chance') : null);
    const [fl, fc] = fitLabel(fitOf(c));
    return h('div', { class: 'outs' }, h('i', {}, 'Squad ' + Math.round(c.q)), h('i', { class: fc }, fl), h('i', { class: 'goal' }, expectationLabel(c)));
  }
  const pcList = ({ pros, cons }) => h('ul', { class: 'pc' }, ...pros.map(t => h('li', { class: 'pro' }, t)), ...cons.map(t => h('li', { class: 'con' }, t)));
  // A storyline on a club: a chip with its icon and name, and what it means for you on hover.
  function storyChip(id, small) {
    const t = storyOf(id); if (!t) return null; const st = STORY[t.k];
    const [, , you] = storyText({ k: t.k, clubId: id, mate: t.mate });
    return h('span', { class: 'story-chip' + (small ? ' sm' : ''), style: `--tone:${st.tone}`, tabindex: '0', 'data-tip': `${st.name}: ${you}` }, h('i', {}, st.icon), small ? null : h('b', {}, st.name));
  }
  function legacyChip(id, small) {
    const l = legacyOf(id); if (!l) return null;
    const hated = l.k === 'hated'; const [ico, nm] = hated ? ['😡', 'The ultras hate you'] : LEGACY[l.k];
    const tip = hated ? 'They have not forgiven you. The board starts with −10 trust if you go back.' : `Your legacy: ${nm}${l.statue ? ', with a statue outside the ground' : ''}. They still sing your name: the board starts with +15 trust if you go back.`;
    return h('span', { class: 'story-chip legacy-chip' + (hated ? ' hated' : '') + (small ? ' sm' : ''), style: `--tone:${hated ? '#ef4444' : '#d97706'}`, tabindex: '0', 'data-tip': tip }, h('i', {}, l.statue ? '🗿' : ico), small ? null : h('b', {}, nm));
  }
  function offerTile(card, i) {
    if (card.type === 'retire') return h('button', { class: 'option tile-opt special', onclick: () => choose(i) }, h('span', { class: 'big-ico' }, '🪑'), h('small', {}, 'Walk away'), h('b', {}, 'Retire'), h('span', { class: 'muted' }, 'End your career'));
    if (card.type === 'sabbatical') return h('button', { class: 'option tile-opt special', onclick: () => choose(i) }, h('span', { class: 'big-ico' }, '🌴'), h('small', {}, 'One year out'), h('b', {}, 'Sabbatical'), h('span', { class: 'muted' }, 'Rebuild your REP'));
    const c = club(card.clubId); const L = league(c);
    const asst = card.type === 'assistant' || (card.type === 'stay' && S.job && S.job.role === 'assistant');
    const verb = card.type === 'stay' && asst ? 'Stay on the staff at' : { head: 'Take charge of', assistant: 'Assistant at', stay: 'Stay at' }[card.type];
    const [fl, fc] = fitLabel(fitOf(c));
    const dream = card.type === 'head' && c.q >= 85 && !card.tag;
    return h('button', { class: 'option tile-opt' + (card.type === 'stay' ? ' stay' : '') + (dream ? ' dream' : '') + (card.tag ? ' tagged' : ''), style: `--club:${c.p};--club2:${c.s}`, onclick: () => choose(i) },
      dream ? h('span', { class: 'dream-tag' }, '★ Dream job') : card.tag ? h('span', { class: 'dream-tag special-tag' }, card.tag) : null,
      storyOf(c.id) || legacyOf(c.id) ? h('div', { class: 'tile-story' }, storyChip(c.id), legacyChip(c.id)) : null,
      shield(c, 50), h('small', {}, verb), h('b', {}, c.name), h('span', { class: 'lg-line' }, leagueEl(c.league, 18), h('span', {}, L.name), h('span', { class: 'flag' }, A.flag(L.c))),
      offerChips(card, c, asst), asst ? null : pcList(prosCons(card, c)));
  }

  function renderAll() { renderCard(); renderReport(); renderDesk(); renderShapes(); renderTable(); renderRival(); renderOnlineBar();
    if (S && S.wheelDue && !document.querySelector('.wheel-ov')) traitWheel();
    else if (S && !S.wheelDue && S.world && !busy && !document.querySelector('.wheel-ov, .wx-ov')) { if (S.worldDue) worldIntro(false); else if ((S.world.breaking || []).length) worldIntro(true); } } // the world briefing follows the trait draw

  // ---------- World briefing: a TV news broadcast ----------
  // The State of Football: one animated scene per storyline before your first job, and BREAKING NEWS when a shock lands mid-career.
  function wxScene(it) {
    const st = STORY[it.k] || {}; const fx = it.shock === 'scandal' ? 'gavel' : it.shock === 'sold' ? 'sold' : st.fx || 'globe';
    const rnd2 = (a, b) => (a + Math.random() * (b - a)).toFixed(2);
    const parts = (n, ch, cls = 'wx-p') => Array.from({ length: n }, (_, i) => `<span class="${cls}" style="--x:${rnd2(4, 96)}%;--d:${rnd2(0, 1.6)}s;--s:${rnd2(0.7, 1.4)};--r:${rnd2(-40, 40)}deg">${Array.isArray(ch) ? ch[i % ch.length] : ch}</span>`).join('');
    const crest = (id, cls = '') => { const c = club(id); return `<div class="wx-crest ${cls}">${shieldSvg(c)}<b>${c.short || c.name}</b></div>`; };
    const lgBadge = k => `<div class="wx-crest wx-lg">${A.leagueBadgeSvg(k, 120)}<b>${lgName(k)}</b></div>`;
    const flagBig = code => `<div class="wx-crest wx-flagbig"><span>${A.flag(code)}</span><b>${(nationBy(code) || {}).name || code}</b></div>`;
    let core = it.clubId ? crest(it.clubId) : it.league ? lgBadge(it.league) : it.nat ? flagBig(it.nat) : '<div class="wx-crest wx-globe">🌍</div>';
    let fxHtml = '';
    switch (fx) {
      case 'fall': fxHtml = `<svg class="wx-crack" viewBox="0 0 100 100"><path d="M52 8 L44 30 L56 44 L42 62 L54 78 L48 96"/></svg><div class="wx-big wx-down">⬇</div>${parts(8, '💨', 'wx-dust')}`; break;
      case 'coins': fxHtml = parts(18, ['💰', '🪙', '💶', '🪙']); break;
      case 'crash': fxHtml = `<svg class="wx-chart" viewBox="0 0 300 120"><polyline points="0,20 50,30 90,24 130,52 170,46 210,80 250,74 300,112"/></svg><div class="wx-big wx-down red">📉</div>`; break;
      case 'zzz': fxHtml = `<span class="wx-z" style="--d:0s">Z</span><span class="wx-z" style="--d:.7s">z</span><span class="wx-z" style="--d:1.4s">Z</span><div class="wx-moon">🌙</div>`; break;
      case 'sprout': fxHtml = parts(14, ['✨', '🌱', '⭐', '🌱'], 'wx-pop'); break;
      case 'rocket': fxHtml = `<div class="wx-rocket">🚀</div>${parts(10, '', 'wx-speed')}`; break;
      case 'hourglass': fxHtml = `<div class="wx-hour">⏳</div>`; break;
      case 'clash': core = `${crest(it.clubId, 'left')}<div class="wx-bolt">⚡</div>${crest(it.mate, 'right')}`; fxHtml = '<div class="wx-flashw"></div>'; break;
      case 'axe': fxHtml = `<div class="wx-axe">🪓</div><div class="wx-door">🚪</div>`; break;
      case 'heart': fxHtml = `<div class="wx-heart">💙</div>`; break;
      case 'stamp': fxHtml = `<div class="wx-stamp">−10 PTS</div>`; break;
      case 'crane': fxHtml = `<div class="wx-crane">🏗️</div><div class="wx-stand">${'<i></i>'.repeat(7)}</div>`; break;
      case 'globe': fxHtml = `<div class="wx-spin">🌍</div>${parts(10, ['⬆', '💰', '⬆'], 'wx-rise')}`; break;
      case 'wilt': fxHtml = `<div class="wx-big">🥀</div>${parts(8, '⬇', 'wx-fall')}`; break;
      case 'crown': fxHtml = `<div class="wx-crown">👑</div>${parts(10, '✨', 'wx-pop')}`; break;
      case 'scales': { const tops = D.CLUBS.filter(c => league(club(c.id)).top).sort((a, b) => club(b.id).q - club(a.id).q).slice(0, 4); core = `<div class="wx-scales">⚖️</div><div class="wx-minis">${tops.map(c => `<span>${shieldSvg(club(c.id))}</span>`).join('')}</div>`; break; }
      case 'flag': fxHtml = parts(14, ['⭐', '🌟', '✨'], 'wx-pop'); break;
      case 'gem': fxHtml = `<div class="wx-spot"></div><div class="wx-gem">💎</div>${parts(12, ['✨', '📸', '✨'], 'wx-pop')}`; break;
      case 'curse': fxHtml = `<div class="wx-fog"></div><div class="wx-cat">🐈‍⬛</div><div class="wx-candles"><span>🕯️</span><span>🕯️</span></div>`; break;
      case 'flare': fxHtml = `<div class="wx-smoke"></div>${parts(16, ['🔥', '🧨', '🔥', '📣'], 'wx-flame')}`; break;
      case 'ladder': fxHtml = `<div class="wx-steps">${'<i></i>'.repeat(5)}</div>${parts(8, '⬆', 'wx-rise')}`; break;
      case 'ruin': fxHtml = `<div class="wx-web l">🕸️</div><div class="wx-web r">🕸️</div><div class="wx-clock">🕰️</div>`; break;
      case 'gavel': fxHtml = `<div class="wx-gavel">🔨</div><div class="wx-stamp">RELEGATED</div>`; break;
      case 'statue': core = `${crest(it.clubId, 'side')}<div class="wx-bronze"><div class="wx-bust">${portraitSvg(S.mgr.look, '#78350f')}</div><i class="wx-plinth">${fullName()}</i><div class="wx-cloth"></div></div>`; fxHtml = `<div class="wx-spot"></div>${parts(16, ['🎉', '✨', '🎊'], 'wx-pop')}`; break;
      case 'sold': fxHtml = `<div class="wx-stamp green">SOLD</div>${parts(14, ['💰', '🪙', '💶'])}`; break;
    }
    return `<div class="wx-scene fx-${fx}" style="--tone:${st.tone || '#14b8a6'}"><div class="wx-rays"></div>${core}${fxHtml}</div>`;
  }
  function worldIntro(breaking) {
    const w = S && S.world; if (!w || document.querySelector('.wx-ov')) return;
    const items = breaking ? (w.breaking || []).slice() : w.items.slice(); if (!items.length) { S.worldDue = false; save(); return; }
    const SHOCK = { homecoming: '📞 Your old club', takeover: 'Takeover', collapse: 'Collapse', hype: 'Boom', scandal: 'Scandal', wonder: 'New star', deduction: 'Punished', yours: 'Your club', exodus: 'Exodus', sold: 'Sold', statue: 'Tribute' };
    const slides = breaking ? items : ['intro', ...items, 'outro'];
    const tickerTxt = items.map(it => storyText(it)[0]).join('   •   ');
    const bars = h('div', { class: 'wx-bars' }, slides.map(() => h('i', {}, h('b'))));
    const body = h('div', { class: 'wx-body' });
    const next = h('button', { type: 'button', class: 'btn wx-next' }, 'Next ›');
    const skip = h('button', { type: 'button', class: 'btn ghost wx-skip' }, breaking ? 'Close' : 'Skip');
    const ov = h('div', { class: 'wx-ov' + (breaking ? ' breaking' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': breaking ? 'Breaking news' : 'The state of football' },
      h('div', { class: 'wx-tv' },
        h('div', { class: 'wx-top' }, h('span', { class: 'wx-bug' }, h('i'), breaking ? 'BREAKING' : 'LIVE'), h('span', { class: 'wx-brand' }, 'DUGOUT ', h('b', {}, 'NEWS')), h('span', { class: 'wx-seed' }, `WORLD ${w.seed}`)),
        bars, body,
        h('div', { class: 'wx-ticker' }, h('span', { class: 'wx-tk-lbl' }, breaking ? 'BREAKING' : 'HEADLINES'), h('div', { class: 'wx-tk' }, h('span', {}, tickerTxt + '   •   ' + tickerTxt))),
        h('div', { class: 'wx-ctrl' }, skip, next)));
    document.body.append(ov);
    const DUR = { intro: 3200, item: 5200, outro: 0 };
    let i = -1, timer = null, done = false;
    const close = () => {
      if (done) return; done = true; clearTimeout(timer); ov.classList.add('out'); setTimeout(() => ov.remove(), 350);
      if (breaking) w.breaking = []; else S.worldDue = false; save(); if (!busy) renderAll();
    };
    const go = k => {
      clearTimeout(timer); if (k >= slides.length) { close(); return; } i = k; const sl = slides[i];
      [...bars.children].forEach((b, j) => { b.className = j < i ? 'done' : j === i ? 'on' : ''; });
      let card;
      if (sl === 'intro') {
        card = h('div', { class: 'wx-card wx-intro' }, h('div', { class: 'wx-globe-big' }, '🌍'), h('small', {}, S.weekly ? `Seed of the week · ${S.weekly}` : 'Season 2026/27 · special report'), h('h1', {}, ...'THE STATE OF FOOTBALL'.split(' ').map((wd, j) => h('span', { style: `--d:${0.15 + j * 0.18}s` }, wd + ' '))),
          h('p', { class: 'wx-name' }, w.name), h('p', { class: 'wx-sub' }, `${items.length} stories that change everything in this world. Watch closely: they decide which jobs are worth taking.`));
        bars.children[i].style.setProperty('--dur', DUR.intro + 'ms');
      } else if (sl === 'outro') {
        card = h('div', { class: 'wx-card wx-outro' }, h('small', {}, `World ${w.seed}`), h('h2', {}, w.name),
          h('div', { class: 'wx-grid' }, items.map(it => { const st = STORY[it.k]; return h('div', { class: 'wx-mini', style: `--tone:${st.tone}` }, h('i', {}, st.icon), h('span', {}, storyText(it)[0])); })),
          h('p', { class: 'wx-sub' }, 'Storyline clubs carry a badge on their offers. Hover it to see what it means for you. Share the seed and a friend can play this exact world.'));
        next.textContent = 'Pick your first job';
      } else {
        const st = STORY[sl.k]; const [title, story, you] = storyText(sl);
        card = h('div', { class: 'wx-card wx-item', style: `--tone:${st.tone}` },
          h('div', { class: 'wx-stage', html: wxScene(sl) }),
          h('div', { class: 'wx-copy' },
            h('span', { class: 'wx-kick' }, h('i', {}, st.icon), sl.shock ? `${SHOCK[sl.shock] || 'Breaking'} · ${st.name}` : st.name),
            h('h2', {}, title), h('p', {}, sl.shock === 'homecoming' ? story + ' And they want you back.' : story),
            h('div', { class: 'wx-you' }, h('small', {}, 'What it means for you'), h('span', {}, you))));
        bars.children[i].style.setProperty('--dur', DUR.item + 'ms');
        next.textContent = i === slides.length - 1 ? (breaking ? 'Back to work' : 'Next ›') : 'Next ›';
      }
      const flash = h('div', { class: 'wx-flash' });
      body.replaceChildren(card, flash);
      if (sl !== 'outro' && !reduceMotion) timer = setTimeout(() => go(i + 1), sl === 'intro' ? DUR.intro : DUR.item);
    };
    next.onclick = () => go(i + 1); skip.onclick = breaking ? close : () => go(slides.length - 1);
    ov.addEventListener('keydown', e => { if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); go(i + 1); } if (e.key === 'Escape') close(); });
    go(0); next.focus();
  }

  // ---------- Trait draw ----------
  // A new career opens with a quick draw: a light races across every trait, slows, and locks onto your two.
  // The traits are already dealt; the draw shows them landing.
  function traitWheel() {
    const keys = Object.keys(D.TRAITS);
    const tiles = keys.map(k => h('div', { class: 'td-tile', 'data-k': k }, h('span', { class: 'td-ico' }, D.TRAITS[k].icon), h('small', {}, D.TRAITS[k].name)));
    const grid = h('div', { class: 'td-grid' }, tiles);
    const slots = h('div', { class: 'wh-slots' }, [0, 1].map(i => h('div', { class: 'wh-slot', 'data-i': i }, h('span', { class: 'wh-slot-ico' }, '?'), h('div', {}, h('b', {}, `Trait ${i + 1}`), h('small', {}, 'Drawing…')))));
    const btn = h('button', { type: 'button', class: 'btn wh-btn', disabled: true }, 'Drawing…');
    const ov = h('div', { class: 'wheel-ov', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Your traits' },
      h('div', { class: 'wh-card' }, h('small', { class: 'wh-kicker' }, 'New career'), h('h2', {}, 'What kind of manager are you?'), h('p', { class: 'wh-sub' }, 'Two traits, drawn at random. Every trait is worth about the same.'),
        grid, slots, btn));
    document.body.append(ov);
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const locked = new Set();
    // Hop across random tiles, each hop a little slower, and finish on the dealt trait.
    const draw = async i => {
      const k = S.mgr.traits[i]; const free = tiles.filter(t => !locked.has(t.dataset.k));
      const hops = reduceMotion ? 0 : 14 + i * 2; let prev = null, delay = 35;
      for (let j = 0; j < hops; j++) {
        let t; do { t = free[Math.floor(Math.random() * free.length)]; } while (free.length > 1 && t === prev);
        if (prev) prev.classList.remove('lit'); t.classList.add('lit'); prev = t;
        await sleep(delay); delay = Math.min(delay * 1.17, 210);
      }
      if (prev) prev.classList.remove('lit');
      const tile = tiles.find(t => t.dataset.k === k); locked.add(k);
      if (tile) tile.classList.add('got');
      const tr = D.TRAITS[k] || { name: k, icon: '⭐', desc: '' };
      slots.children[i].replaceWith(h('div', { class: 'wh-slot on' }, h('span', { class: 'wh-slot-ico' }, tr.icon), h('div', {}, h('b', {}, tr.name), h('small', {}, tr.desc))));
      confetti(18);
    };
    (async () => {
      await sleep(reduceMotion ? 0 : 350);
      await draw(0); await sleep(reduceMotion ? 0 : 450); await draw(1);
      grid.classList.add('done');
      S.wheelDue = false; save();
      btn.disabled = false; btn.textContent = 'Start your career';
      btn.onclick = () => { ov.classList.add('out'); setTimeout(() => { ov.remove(); if (S && S.worldDue) worldIntro(false); }, 300); };
      btn.focus();
    })();
  }

  // If anything goes wrong mid-animation, never leave the screen dimmed and locked.
  function recover(err) {
    if (err) console.error('The Dugout recovered from an error:', err);
    hurry = false; busy = false; hideSkipHint();
    ['#desk', '#shapes'].forEach(sel => { const el = $(sel); if (el) el.classList.remove('dim'); });
    if (S) { try { save(); renderAll(); } catch (e) { console.error(e); } }
  }
  async function choose(i) { try { await chooseInner(i); } catch (err) { recover(err); } }
  async function chooseInner(i) {
    if (busy) return; busy = true; hurry = false;
    const buttons = [...document.querySelectorAll('#desk .option')];
    buttons.forEach((b, j) => { b.disabled = true; b.classList.toggle('chosen', j === i); b.classList.toggle('faded', j !== i); });
    const card = S.pending && S.pending.cards ? S.pending.cards[i] : null;
    // Online: they took this job while the offer sat on your desk.
    if (card && card.type === 'head' && card.clubId === onlineHeadClub() && card.clubId !== (S.job && S.job.clubId)) {
      const nm = otherName(); const c0 = club(card.clubId);
      const taken = S.pending.cards.filter(c => c.clubId).map(c => c.clubId).concat(S.job ? [S.job.clubId] : []);
      const alt = pickClubs(1, c0.q - 4, c0.q + 2, card.clubId, taken)[0];
      if (alt) S.pending.cards[i] = { type: 'head', clubId: alt.id }; else S.pending.cards.splice(i, 1);
      save(); busy = false; renderDesk(); showToast('📰', 'Too late', `${nm} just took the ${c0.name} job.${alt ? ` ${alt.name} call instead.` : ''}`); return;
    }
    let interviewed = false;
    if (S.mode !== 'simple' && card && card.type === 'head' && !card.tag && club(card.clubId).q >= BAL.interviewQ && rnd() < BAL.interviewChance) {
      await wait(reduceMotion ? 50 : 250);
      const res = await interviewGame(club(card.clubId)); interviewed = true;
      if (res === 'fail') { S.pending.cards.splice(i, 1); save(); busy = false; renderDesk(); showToast('✖', 'Interview', `${club(card.clubId).name} went another way`); return; }
      if (res === 'great') { card.trust = 75; addRep(1); }
    }
    if (S.online && S.pending && S.pending.kind === 'final' && S.pending.final.vs) i = await onlineFinal(i);
    const { flash, retired, skip } = applyChoice(i);
    if (S.online && card && card.clubId) { save(); onlinePublish(); } // your new job reaches the other player straight away
    if (flash) $('#desk .memo').append(h('div', { class: 'verdict' }, h('small', {}, 'Outcome'), h('b', {}, flash)));
    if (retired) { save(); if (S.online) onlinePublish(); await wait(flash ? 1300 : 400); slam(S.endReason === 'forced' ? 'Forced out' : 'Retired', S.endReason === 'forced' ? 'bad' : 'gold'); await wait(reduceMotion ? 0 : 1200); await retirementShow().catch(() => {}); busy = false; renderAll(); return; }
    renderCard();
    if (card && (card.type === 'head' || card.type === 'assistant') && !skip) {
      const c = club(card.clubId);
      await showScene('signing', `${card.type === 'assistant' ? 'Joining the staff at' : 'Unveiled at'} ${c.name}`, { p: c.p, s: c.s, short: c.short, clubId: c.id });
      if (S.rivalIntro) { const sc = S.rivalIntro; S.rivalIntro = null; await showScene(sc.kind, sc.caption, sc.o); }
      if (card.type === 'head' && !interviewed && S.mode !== 'simple') { await playMinigame(c); }
      renderCard();
      if (card.type === 'head' && !skip && S.job && S.job.clubId === c.id) { await preseasonStep(c); renderCard(); }
    }
    // Your own club: every summer the owner (you) puts money into the squad.
    if (card && card.type === 'stay' && !skip && S.job && S.job.owner && S.mode !== 'simple' && (S.ownBudget = !S.ownBudget)) { await playMinigame(club(card.clubId), 'signing', true); renderCard(); } // every other summer
    if (S.rivalIntro) { await wait(flash ? 1200 : 200); const sc = S.rivalIntro; S.rivalIntro = null; await showScene(sc.kind, sc.caption, sc.o); renderRival(); }
    await wait(reduceMotion ? 150 : flash ? 1100 : 380);
    if (skip) { save(); if (S.phone) { const k = S.phone; S.phone = null; if (k === 'sack') await showScene('sacked', 'Clearing your desk', {}); await phoneCall(k); } busy = false; renderAll(); return; }
    if (S.online) save(); // your choice is locked in before the other player sees you ready
    await simulateStep();
  }
  // The season itself: simulate, then reveal. Online, both players lock in first and swap results before the reveal.
  async function simulateStep() {
    // Summer (and, if it matters, January) before the season: not again for a season you've already locked in online.
    if (transferEligible() && !(S.online && S.online.ready && S.online.ready.t === S.rows.length)) {
      if (dofAsks()) await transferWindow(); else dofWindow();
      // New faces can change which shape suits the squad best: a quick look before the season.
      if (S.mode !== 'simple' && S.market && S.market.signedN && S.job && S.job.role === 'head') { const c = club(S.job.clubId); preseasonLabel = 'After the window · check your shape'; await preseasonStep(c); preseasonLabel = null; }
      if (transferEligible()) { await seasonMoment(); await midSeason(); await januaryWindow(); }
    }
    const lbl = $('#now-label');
    if (lbl) { lbl.textContent = (S.job ? `Simulating ${S.k > 1 ? S.k + ' seasons' : 'the season'}…` : 'A year away from the game…'); lbl.closest('tr').classList.add('sim'); }
    showSkipHint();
    $('#desk').classList.add('dim'); $('#shapes').classList.add('dim');
    await wait(reduceMotion ? 50 : 450);
    if (S.online) await onlineBeforeSeason();
    const before = snapshot(); const had = S.trophies.length; const hadAwards = S.awards.length; const tierBefore = tier(before.rep);
    const row = advance();
    if (S.online) await onlineAfterSeason(row);
    save();
    if (S.mode !== 'simple' && !reduceMotion && row && row.table && row.table.length && !row.sabbatical) await seasonTicker(row);
    if (S.mode !== 'simple' && row && (row.table || []).some(t => t.playoff)) await playPlayoffs(row);
    const after = snapshot();
    revealing = true; renderCard(before, had, hadAwards); renderTable(true); const rolled = rollPositions();
    await tween(before, after, 1500); await rolled; revealing = false; renderReport(); renderRival();
    floatDelta(after.rep - before.rep);
    revealNew(had, hadAwards);
    const clubCups = (row.cups || []).filter(t => t.type !== 'world' || S.mode === 'simple'); // a World Cup is celebrated when its tournament plays out
    if (clubCups.length) { celebrate(clubCups); confetti(); }
    if (row.won.includes('league')) slam('Champions', 'gold');
    else if (row.tags.includes('sacked')) slam('Sacked', 'bad');
    else if (row.tags.includes('down')) slam('Relegated', 'bad');
    else if (row.tags.includes('up') && !(S.mode !== 'simple' && (row.table || []).some(t => t.playoff && t.playoff.won))) slam('Promoted', 'good');
    const tierAfter = tier(after.rep);
    if (tierAfter !== tierBefore && after.rep > before.rep) { setTimeout(() => showToast('▲', 'Reputation up', tierName(after.rep) + ' manager'), 300); const b = $('#mcard .rep-badge'); if (b) b.classList.add('shine'); }
    await wait(reduceMotion ? 0 : row.won.length ? 1100 : 450);
    // The summer tournament comes after the club season is fully over: the final day and any club final first.
    const hasTour = !!((row.tourneys && row.tourneys.length) || row.ntDnq);
    const tourLater = !!(hasTour && S.mode !== 'simple' && clubSeasonOpen());
    if (tourLater) S.tourDue = S.rows.indexOf(row);
    else if (hasTour && S.mode !== 'simple') await playTournaments(row);
    // Big moments get a scene; ultimatum verdicts get a phone call.
    const rc = row.clubId ? club(row.clubId) : null; const big = (row.cups || []).find(t => t.type === 'continental' || (t.type === 'world' && !tourLater) || (t.type === 'league' && D.LEAGUES[t.league] && D.LEAGUES[t.league].top));
    if (big && rc) await showScene('parade', `${big.type === 'world' ? nationBy(row.nt).name : rc.name} parade the ${big.name}`, { p: big.type === 'world' ? '#1e3a8a' : rc.p, s: big.type === 'world' ? '#fcd34d' : rc.s, trophy: big });
    else if ((row.awards || []).some(a => !(tourLater && a.kind === 'intl'))) { const a = row.awards.find(x => !(tourLater && x.kind === 'intl')); await showScene('ceremony', a.name, { kind: a.kind, label: a.kind === 'world' ? 'World Manager of the Year' : a.kind === 'intl' ? 'International Manager' : 'Manager of the Year' }); }
    if (row.tags.includes('saved')) await phoneCall('extend');
    else if (row.tags.includes('ultfail')) await phoneCall('sack');
    else if (row.tags.includes('sacked') && rc) await showScene('sacked', `Clearing your desk at ${rc.name}`, {});
    if (row.rivalScene) { await wait(250); await showScene(row.rivalScene.kind, row.rivalScene.caption, row.rivalScene.o); }
    if (S.done && !S.retireShown) await retirementShow().catch(() => {});
    $('#desk').classList.remove('dim'); $('#shapes').classList.remove('dim');
    renderDesk(); renderShapes(); renderCard(); renderRival(); floatDelta(0); hideSkipHint();
    busy = false; hurry = false;
    announce();
    if (S && !S.done && S.world && (S.world.breaking || []).length) worldIntro(true); // a shock landed this season: breaking news, once the dust settles
  }
  // Still to settle before the summer: the final day, or a club final.
  const clubSeasonOpen = () => !!(S.pending && (S.pending.kind === 'race' || (S.pending.kind === 'final' && S.pending.final.type !== 'world')));
  // A tournament held back until the club season was settled: play it now, then its parade.
  async function playDueTournaments() {
    if (S.tourDue == null || clubSeasonOpen()) return;
    const row = S.rows[S.tourDue]; S.tourDue = null; save();
    if (!row || !(row.tourneys || row.ntDnq)) return;
    $('#desk').classList.add('dim'); await playTournaments(row);
    const w = (row.cups || []).find(t => t.type === 'world');
    if (w) await showScene('parade', `${nationBy(row.nt).name} parade the ${w.name}`, { p: '#1e3a8a', s: '#fcd34d', trophy: w });
    $('#desk').classList.remove('dim');
  }
  function announce() {
    (S.newGoals || []).forEach((g, k) => setTimeout(() => showToast('🎯', `Goal complete · +${GOAL_REWARD[g.tier]} legacy`, g.text), 200 + k * 350));
    (S.newAch || []).forEach((id, k) => setTimeout(() => toast(id), 500 + k * 300));
    S.newGoals = []; S.newAch = [];
  }
  function revealNew(had, hadAwards) {
    if (S.trophies.length > had || S.awards.length > hadAwards) {
      const old = $('#case'); if (old) old.replaceWith(caseEl()); else { const g = $('#mcard .goals'); const el = caseEl(); if (g) g.before(el); else $('#mcard').append(el); }
      const all = [...document.querySelectorAll('#case .cup')];
      [...all.slice(had, S.trophies.length), ...all.slice(S.trophies.length + hadAwards)].forEach((el, k) => { el.classList.add('pop'); el.style.animationDelay = k * 160 + 'ms'; });
    }
    S.awards.slice(hadAwards).forEach((a, k) => setTimeout(() => showToast('🎖', 'Award', a.name), 500 + k * 400));
  }
  // Only this button skips: a tap or click anywhere else never cuts the season short.
  function showSkipHint() {
    if (reduceMotion || $('#skip-hint')) return;
    const b = h('button', { type: 'button', class: 'skip-btn', id: 'skip-hint', 'aria-label': 'Skip the animations for this season' }, 'Skip ', h('span', { 'aria-hidden': 'true' }, '⏭'));
    b.addEventListener('click', e => { e.stopPropagation(); hurry = true; b.classList.add('on'); b.disabled = true; b.firstChild.textContent = 'Skipping '; });
    document.body.append(b);
  }
  function hideSkipHint() { const el = $('#skip-hint'); if (el) el.remove(); }
  // League positions spin down to the final standing, slot-machine style.
  // Returns when every position has landed; only then are grades, points and trophies revealed.
  function rollPositions() {
    const reveal = () => document.querySelectorAll('#ctable tr.suspense').forEach(tr => { tr.classList.remove('suspense'); tr.classList.add('revealed'); });
    const els = [...document.querySelectorAll('#ctable tr.fresh .roll')];
    if (reduceMotion || !els.length) { reveal(); return Promise.resolve(); }
    let left = els.length; let done; const p = new Promise(r => { done = r; });
    const land = () => { left -= 1; if (left <= 0) { reveal(); done(); } };
    els.forEach((el, k) => {
      const pos = +el.dataset.pos, size = +el.dataset.size; const t0 = performance.now() + k * 200; const ms = 1100;
      el.textContent = ordinal(size);
      const frame = now => { const x = clamp((now - t0) / ms, 0, 1); if (hurry || x >= 1) { el.textContent = ordinal(pos); el.classList.add('landed'); land(); return; } const e = 1 - Math.pow(1 - x, 3); el.textContent = ordinal(Math.max(pos, Math.round(size - (size - pos) * e))); requestAnimationFrame(frame); };
      requestAnimationFrame(frame);
    });
    return p;
  }

  // A short build-up before the reveal: where you stood during the season, then the final day.
  async function seasonTicker(row) {
    const x = row.table[row.table.length - 1]; const size = x.size; const near = d => clamp(x.pos + Math.round((rnd() - 0.5) * d), 1, size);
    const c = club(row.clubId); const lines = [];
    if (row.table.length > 1) lines.push(`First season: ${ordinal(row.table[0].pos)} in the ${row.table[0].league}. Now for the second…`);
    const mid = S.mid && S.mid.t === S.rows.indexOf(row) ? S.mid : null; S.mid = null;
    // Autumn and Christmas were already shown before January: they stay on the ticker, and the run-in carries on from them.
    const shown = mid ? [`Autumn: ${ordinal(mid.p1)} after 10 games`, `Christmas: ${ordinal(mid.p2)}, ${midText(mid.p2, size)}`] : [];
    if (mid) lines.push(mid.jan ? 'January done. The run-in…' : 'The run-in…', 'Final day. Everything still to play for…');
    else { const p1 = near(8), p2 = near(4); lines.push(`Autumn: ${ordinal(p1)} after 10 games`, `Christmas: ${ordinal(p2)}, ${midText(p2, size)}`, 'Final day. Everything still to play for…'); }
    const desk = $('#desk'); desk.classList.remove('dim');
    // The Christmas ticker is still on the desk: carry on writing on it, so nothing blinks out and back in.
    const old = mid ? desk.querySelector(':scope > .ticker') : null; let list;
    if (old) { [...desk.children].forEach(el => { if (el !== old) el.remove(); }); old.classList.remove('tw-hide'); list = old.querySelector('.tk-lines'); old.scrollIntoView({ block: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' }); }
    else {
      list = h('ol', { class: 'tk-lines' }, shown.map(t => h('li', { class: 'tk-old' }, t)));
      desk.replaceChildren(h('article', { class: 'ticker' }, h('header', {}, h('span', { class: 'tk-live' }, 'LIVE'), h('b', {}, `${c.name} · age ${x.age}`)), list));
    }
    for (const t of lines) { list.append(h('li', {}, t)); await wait(650); }
    await wait(500);
    desk.classList.add('dim');
  }

  const midText = (p, size) => (p <= 2 ? 'right in the title race' : p >= size - 3 ? 'in the relegation zone' : p <= 4 ? 'chasing the top four' : 'stuck in the pack');
  // Autumn and Christmas, before the season is played: where you stand decides whether a January window opens.
  async function midSeason() {
    const c = club(S.job.clubId); const L = league(c); const me = gauss(); const { eff } = seasonStrength(c, me); const rivals = leagueRivals(c);
    // Your first half and each rival's first half is drawn here and carried into the full season, so Christmas really tells you where you're heading.
    const z = rivals.map(() => gauss()), az = rivals.map(() => gauss());
    const p2 = clamp(1 + rivals.filter((q, i) => q + BAL.rivalNoise * z[i] > eff).length, 1, L.size);
    const p1 = clamp(1 + rivals.filter((q, i) => q + BAL.rivalNoise * (0.6 * z[i] + 0.8 * az[i]) > eff).length, 1, L.size);
    S.mid = { t: S.rows.length, p1, p2, z, me }; save();
    if (S.mode === 'simple' || reduceMotion) return;
    const list = h('ol', { class: 'tk-lines' }); const desk = $('#desk'); desk.classList.remove('dim');
    const tk = h('article', { class: 'ticker' }, h('header', {}, h('span', { class: 'tk-live' }, 'LIVE'), h('b', {}, `${c.name} · age ${S.mgr.age}`)), list);
    desk.prepend(tk); tk.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    for (const t of [`Autumn: ${ordinal(p1)} after 10 games`, `Christmas: ${ordinal(p2)}, ${midText(p2, L.size)}`]) { list.append(h('li', {}, t)); await wait(700); }
    await wait(600); // it stays on the desk: the run-in carries on from it (a January window clears it first)
  }

  // ---------- Effects ----------
  function confetti(n = 70) {
    if (calmMotion) return;
    const box = h('div', { class: 'confetti', 'aria-hidden': 'true' });
    const cols = ['#fcd34d', '#5eead4', '#60a5fa', '#f87171', '#a78bfa', '#ffffff', '#34d399'];
    for (let k = 0; k < n; k++) box.append(h('i', { style: `left:${rnd() * 100}%;background:${pick(cols)};animation-delay:${rnd() * 0.35}s;animation-duration:${1.6 + rnd() * 1.2}s;--dx:${(rnd() - 0.5) * 160}px;--rot:${rnd() * 720 - 360}deg;width:${6 + rnd() * 6}px;height:${8 + rnd() * 8}px` }));
    document.body.append(box); setTimeout(() => box.remove(), 3200);
  }
  function slam(text, kind) {
    if (reduceMotion) { showToast(kind === 'bad' ? '✖' : '★', 'Season', text); return; }
    const el = h('div', { class: 'slam ' + kind, 'aria-hidden': 'true' }, text);
    document.body.append(el); setTimeout(() => el.remove(), 1500);
  }

  // ---------- New-job mini-games ----------
  // One quick, single-tap game each time you take charge of a new club.
  // ---------- Transfer windows ----------
  const UNIT_OF = { GK: 'def', DF: 'def', MF: 'mid', FW: 'att' };
  const UNIT_NAME = { def: 'defence', mid: 'midfield', att: 'attack' };
  function marketBudget(c, neutral) {
    const [k, q0, sc] = BAL.market.budget; const j = neutral ? {} : S.job || {};
    return k * Math.exp((c.q - q0) / sc) * (0.7 + clamp(j.trust || 50, 0, 100) / 100 * 0.6) * (j.owner ? 1.4 : 1) * (j.pay > 1 ? BAL.market.bigMoney : 1) * (!neutral && has('dealer') ? 1.25 : 1) * worldBudget(c); // big-money owners back you in the market; a random world bends budgets
  }
  function weakestUnit(c) { return unitRatings(c).sort((a, b) => a.v - b.v)[0].k; }
  // What a player is worth: his level (a prospect half-way to his potential) and his age. Same price on every screen.
  function playerValue(rating, age, pot) {
    const [k, q0, sc] = BAL.market.budget; const lvl = pot && pot > rating ? rating + (pot - rating) * 0.5 : rating;
    const ageK = age <= 21 ? 1.15 : age <= 27 ? 1 : age <= 29 ? 0.8 : age <= 31 ? 0.55 : 0.35;
    return k * Math.exp((lvl - q0) / sc) * BAL.market.value * ageK;
  }
  // Clubs the window never buys from: your own, and a club your friend runs online.
  const marketOff = () => { const off = new Set(); if (S.job && S.job.clubId) off.add(S.job.clubId); if (S.online && S.rival && S.rival.clubId && !S.rival.done) off.add(S.rival.clubId); return off; };
  // A player for the window. Seeded when given a seed string, so both online players can see the same one.
  function marketPlayer(kind, c, seedStr) {
    const r = seedStr ? seeded(seedStr) : rnd; const off = marketOff(); off.add(c.id);
    const weak = weakestUnit(c); const posFor = u => (u === 'def' ? (r() < 0.15 ? 'GK' : 'DF') : u === 'mid' ? 'MF' : 'FW');
    const pos = kind === 'star' ? posFor(['def', 'mid', 'att'][Math.floor(r() * 3)]) : r() < 0.7 ? posFor(weak) : posFor(['def', 'mid', 'att'][Math.floor(r() * 3)]);
    const age = kind === 'prospect' ? 18 + Math.floor(r() * 3) : kind === 'starter' ? 23 + Math.floor(r() * 7) : 24 + Math.floor(r() * 7);
    const [d0, d1] = BAL.market.lvl[kind]; const top = BAL.market.cap + Math.floor(r() * 3);
    const rating = Math.round(clamp(Math.min(c.q + d0 + r() * (d1 - d0), top), 35, 94));
    const pot = kind === 'prospect' ? Math.round(clamp(c.q + r() * 7, rating + 4, 94)) : rating;
    // Where he comes from: a club at his level (a prospect from a smaller club at home), never yours or your friend's.
    const L = league(c); const all = D.CLUBS.map(x => club(x.id)).filter(x => !off.has(x.id));
    const near = d => all.filter(x => Math.abs(x.q - (rating + 2)) <= d);
    const home = all.filter(x => D.LEAGUES[x.league].c === L.c);
    const pool = kind === 'prospect' ? home.filter(x => x.q <= c.q - 2) : near(3).length >= 3 ? near(3) : near(7);
    const list = pool.length ? pool : all.slice().sort((x, y) => Math.abs(x.q - rating) - Math.abs(y.q - rating)).slice(0, 6);
    const from = list[Math.floor(r() * list.length)];
    const nat = r() < 0.7 ? D.LEAGUES[from.league].c : D.NATIONS[Math.floor(r() * D.NATIONS.length)].code;
    const lib = seedStr ? window.DUGOUT_SQUAD.make(r) : squadLib(); const pl = lib.player(pos, rating, age, nat); pl.rating = rating; pl.pot = pot;
    const fee = playerValue(rating, age, kind === 'prospect' ? pot : 0) * (0.88 + r() * 0.24); // the selling club haggles a little either way
    return { kind, name: pl.name, look: { ...pl.look, outfit: 1, outfitColor: 0 }, nat, pos, age, rating, pot, fee, from: from.id, unit: UNIT_OF[pos], fits: UNIT_OF[pos] === weak };
  }
  // Signing him: the squad gets better now (and a prospect keeps growing); the club he left gets a little weaker.
  // What a signing adds: less for each extra one in the same window, and less again when you already have the league's best squad.
  // A player only lifts the squad by how much better he is than it: a 70 does little for a side of 80s.
  const topFactor = c => clamp((league(c).hi + 2 - c.q) / 6, 0.3, 1); // gains (and summer losses) shrink for the league's best squads
  function signingGain(c, pl) {
    const [b, per, lo, hi] = BAL.market.gain;
    const base = clamp(b + per * (pl.rating - c.q), lo, hi) * (pl.fits ? 1.1 : 1);
    const f = Math.pow(BAL.market.stack, (S.market && S.market.signedN) || 0) * topFactor(c);
    return [Math.round(base * f * 10) / 10, base * f * 0.9];
  }
  function applySigning(c, pl, paid) {
    const [gq, gu] = signingGain(c, pl);
    const u = { ...(c.u || {}) }; u[pl.unit] = (u[pl.unit] || 0) + gu;
    setClub(c.id, { q: clamp(c.q + gq, 35, 96), u, st: stature(c) + gq * 0.3 }); // the board expects a bit more at once, the rest over the next seasons
    const from = club(pl.from); if (from && from.id !== c.id) setClub(from.id, { q: clamp(from.q - gq * 0.35, 35, 96) });
    if (pl.kind === 'prospect') (S.growth = S.growth || []).push({ clubId: c.id, unit: pl.unit, name: pl.name, rating: pl.rating, pot: pl.pot, left: 3 }); // grows on his own for three summers
    if (pl.kind === 'star' && paid > (S.market ? S.market.budget : paid)) { S.job.trust = clamp(S.job.trust - BAL.market.starTrust, 0, 100); }
    (S.signings = S.signings || []).push({ name: pl.name, pos: pl.pos, rating: pl.rating, kind: pl.kind, clubId: c.id, from: pl.from, fee: paid, age: S.mgr.age });
    return { q: gq, unit: pl.unit, u: gu };
  }
  function undoSigning(c, g) { const u = { ...(c.u || {}) }; u[g.unit] = (u[g.unit] || 0) - g.u; setClub(c.id, { q: clamp(c.q - g.q, 35, 96), u, ...(c.st != null ? { st: c.st - g.q * 0.3 } : {}) }); }
  function sellStar(c, bid) {
    const u = { ...(c.u || {}) }; u[bid.unit] = (u[bid.unit] || 0) - 1.2;
    setClub(c.id, { q: clamp(c.q - 1.4, 35, 96), u });
    const to = club(bid.to); if (to) setClub(to.id, { q: clamp(to.q + 0.5, 35, 96) });
    S.job.trust = clamp(S.job.trust + 4, 0, 100);
  }
  // Prospects bought last time grow into the side.
  function growProspects() {
    if (!S.growth || !S.growth.length) return [];
    // Every prospect is his own player: each summer at your club he grows toward his potential, and the squad with him.
    const here = S.growth.filter(g => S.job && g.clubId === S.job.clubId); const out = [];
    // The rule is the same for every young player: he lifts the squad by BAL.kid.per for every point he is better than it, and not before.
    here.forEach(g => {
      const left = g.left || 1; const from = g.rating || 0; const step = g.pot ? Math.max(0, Math.round((g.pot - from) / left)) : 0;
      const c = club(g.clubId); g.rating = g.pot ? Math.min(g.pot, from + step) : from; g.left = left - 1;
      let gain;
      if (g.amt != null && !g.name) gain = g.amt; // an old unnamed boost from an earlier save
      else { const want = Math.min(BAL.kid.cap, Math.max(0, g.rating - c.q) * BAL.kid.per); gain = Math.round(Math.max(0, want - (g.added || 0)) * 10) / 10; g.added = (g.added || 0) + gain; }
      if (gain > 0) { const u = { ...(c.u || {}) }; u[g.unit] = (u[g.unit] || 0) + 0.2; setClub(c.id, { q: clamp(c.q + gain, 35, 96), u }); }
      out.push({ name: g.name, from, to: g.rating, pot: g.pot, gain, left: g.left, squad: Math.round(c.q), tier: g.tier });
    });
    S.growth = here.filter(g => g.left > 0); return out;
  }
  // How the haggle goes: the seller's mood, your offer, and your name.
  function dealOdds(pl, mult) {
    const base = BAL.market.odds[pl.kind] + clamp((S.mgr.rep - club(pl.from).q) / 100, -0.12, 0.12) + (has('dealer') ? 0.1 : 0);
    return clamp(mult < 1 ? base * BAL.market.cheeky : mult > 1 ? base + BAL.market.generous : base + BAL.market.fair, 0.08, BAL.market.oddsMax);
  }
  // The window itself, on the desk: an offer for your star, then three targets and a haggle.
  const POS_NAME = { GK: 'Goalkeeper', DF: 'Defender', MF: 'Midfielder', FW: 'Forward' };
  const KIND = { prospect: ['Prospect', 'One for the future'], starter: ['Ready now', 'Walks into your XI'], star: ['Marquee', 'The board says: too expensive'] };
  function playerCard(pl, extra = {}) {
    const from = club(pl.from); const nat = nationBy(pl.nat);
    return h('div', { class: `tw-card k-${pl.kind}` + (extra.cls ? ' ' + extra.cls : '') },
      h('div', { class: 'tw-top' }, h('span', { class: 'tw-kind' }, KIND[pl.kind][0]), h('span', { class: 'tw-rating' }, h('b', {}, pl.rating), pl.kind === 'prospect' ? h('small', {}, 'POT ' + pl.pot) : h('small', {}, 'OVR'))),
      h('div', { class: 'tw-face', html: portraitSvg(pl.look, from ? from.p : '#1e293b', true) }),
      h('b', { class: 'tw-name' }, pl.name),
      h('div', { class: 'tw-meta' }, nat ? h('span', { class: 'flag' }, A.flag(nat.code)) : null, h('span', {}, `${POS_NAME[pl.pos]} · ${pl.age}`)),
      from ? h('div', { class: 'tw-from' }, shield(from, 18), h('span', {}, from.name)) : null,
      h('div', { class: 'tw-fee' }, h('small', {}, extra.feeLabel || 'Asking price'), h('b', {}, money(pl.fee))),
      (() => { const g = S.job && S.market && !S.market.done && !pl.janLabel ? ` · squad +${signingGain(club(S.job.clubId), pl)[0]}` : ''; return pl.fits ? h('span', { class: 'tw-tag good' }, `Fixes your ${UNIT_NAME[pl.unit]}${g}`) : h('span', { class: 'tw-tag' }, `Boosts your ${UNIT_NAME[pl.unit]}${g}`); })(),
      extra.note ? h('span', { class: 'tw-tag ' + (extra.noteCls || '') }, extra.note) : null);
  }
  // ---------- Wonderkid scouting: pick a continent, send the scouts, see who they find ----------
  // Every region has its own odds (flop / good / elite) and its own price. The kid joins either way: that is the gamble.
  const CONTINENTS = [
    { k: 'nam', name: 'North America', ico: '🗽', note: 'College and academy talent. Hit and miss.', odds: [0.4, 0.48, 0.12], cost: 0.22, nats: ['USA', 'MEX', 'CAN'], at: [-100, 42],
      pts: [[-168, 65], [-140, 70], [-95, 72], [-75, 62], [-58, 50], [-80, 25], [-97, 18], [-80, 8], [-92, 15], [-105, 22], [-117, 32], [-125, 48], [-150, 60]] },
    { k: 'sam', name: 'South America', ico: '🌴', note: 'Raw genius off the street pitches. Boom or bust.', odds: [0.38, 0.37, 0.25], cost: 0.36, nats: ['BRA', 'ARG', 'URU', 'COL', 'ECU', 'CHI'], at: [-60, -15],
      pts: [[-80, 10], [-60, 9], [-35, -6], [-40, -22], [-57, -37], [-68, -55], [-75, -45], [-71, -18], [-81, -5]] },
    { k: 'eur', name: 'Europe', ico: '🏰', note: 'The best-scouted academies on earth. Fewer surprises, and you pay for that.', odds: [0.3, 0.55, 0.15], cost: 0.42, nats: ['ESP', 'FRA', 'ENG', 'GER', 'POR', 'NED', 'ITA', 'BEL', 'CRO', 'DEN', 'NOR', 'SUI', 'AUT', 'SRB', 'POL', 'SWE', 'TUR'], at: [16, 52],
      pts: [[-10, 36], [-9, 44], [-4, 48], [5, 52], [8, 57], [5, 62], [15, 70], [30, 71], [42, 67], [45, 50], [30, 45], [27, 40], [20, 40], [13, 38], [3, 42]] },
    { k: 'afr', name: 'Africa', ico: '🦁', note: 'Huge upside, hard to judge from a highlight reel.', odds: [0.42, 0.36, 0.22], cost: 0.28, nats: ['NGA', 'SEN', 'GHA', 'CIV', 'MAR', 'EGY'], at: [20, 5],
      pts: [[-17, 21], [-6, 36], [10, 37], [32, 31], [43, 12], [51, 12], [40, -15], [33, -28], [20, -35], [12, -18], [9, 4], [-8, 5]] },
    { k: 'asi', name: 'Asia', ico: '🏯', note: 'Technical and disciplined. Rarely a superstar.', odds: [0.3, 0.58, 0.12], cost: 0.24, nats: ['JPN', 'KOR', 'KSA', 'IRQ'], at: [95, 45],
      pts: [[45, 50], [42, 67], [70, 73], [110, 77], [140, 72], [178, 67], [160, 58], [142, 45], [122, 30], [108, 20], [104, 8], [96, 10], [80, 8], [72, 20], [58, 25], [52, 14], [43, 13], [35, 30], [27, 40], [30, 45]] },
    { k: 'oce', name: 'Oceania', ico: '🦘', note: 'A cheap punt on the other side of the world.', odds: [0.5, 0.4, 0.1], cost: 0.14, nats: ['AUS'], at: [135, -26],
      pts: [[114, -22], [122, -17], [131, -11], [142, -11], [153, -25], [150, -37], [140, -38], [130, -32], [115, -34]] },
  ];
  const KID_TIER = { flop: ['Flop', 'Never kicks on', '🥀'], good: ['Good', 'A first-teamer in time', '👍'], elite: ['Elite', 'A future star', '💎'] };
  const scoutFee = (ct, c) => marketBudget(c, true) * ct.cost;
  function scoutKid(ct, c, r = rnd) {
    const x = r(); const tier = x < ct.odds[0] ? 'flop' : x < ct.odds[0] + ct.odds[1] ? 'good' : 'elite';
    const age = 17 + Math.floor(r() * 3); const rating = Math.round(clamp(c.q - 14 + r() * 5, 35, 86));
    const pot = Math.round(clamp(tier === 'flop' ? c.q - 9 + r() * 6 : tier === 'good' ? c.q + r() * 5 : c.q + 6 + r() * 7, rating + 2, 94));
    const pos = ['GK', 'DF', 'DF', 'MF', 'MF', 'FW', 'FW'][Math.floor(r() * 7)]; const nat = ct.nats[Math.floor(r() * ct.nats.length)];
    const pl = squadLib().player(pos, rating, age, nat);
    return { kind: 'wonderkid', tier, cont: ct.k, name: pl.name, look: { ...pl.look, outfit: 1, outfitColor: 0 }, nat, pos, age, rating, pot, fee: scoutFee(ct, c), unit: UNIT_OF[pos] };
  }
  // His rating, summer by summer, until he stops growing.
  const kidPath = (rating, pot, left = BAL.kid.left) => { const out = [rating]; let r = rating; for (let k = left; k > 0; k--) { r = Math.min(pot, r + Math.max(0, Math.round((pot - r) / k))); out.push(r); } return out; };
  function signKid(c, kid) {
    (S.growth = S.growth || []).push({ clubId: c.id, unit: kid.unit, name: kid.name, rating: kid.rating, pot: kid.pot, left: BAL.kid.left, tier: kid.tier, added: 0 });
    (S.signings = S.signings || []).push({ name: kid.name, pos: kid.pos, rating: kid.rating, pot: kid.pot, kind: 'wonderkid', tier: kid.tier, cont: kid.cont, clubId: c.id, fee: kid.fee, age: S.mgr.age });
  }
  // A flat world map: six continents to click.
  function globeSvg(sel) {
    const P = ([lo, la]) => `${(lo + 180).toFixed(0)},${(90 - la).toFixed(0)}`;
    const grid = [-120, -60, 0, 60, 120].map(lo => `<line x1="${lo + 180}" y1="8" x2="${lo + 180}" y2="172"/>`).join('') + [-60, -30, 0, 30, 60].map(la => `<line x1="4" y1="${90 - la}" x2="356" y2="${90 - la}"/>`).join('');
    return `<svg viewBox="0 0 360 180" class="sc-globe" role="img" aria-label="World map"><rect x="0" y="0" width="360" height="180" rx="14" class="sc-sea"/><g class="sc-grid">${grid}</g>` +
      CONTINENTS.map(ct => `<g class="sc-ct${sel === ct.k ? ' on' : ''}" data-k="${ct.k}" tabindex="0" role="button" aria-label="${ct.name}"><polygon points="${ct.pts.map(P).join(' ')}"/>` + (ct.k === 'oce' ? `<polygon points="${[[167, -46], [174, -36], [178, -38], [170, -46]].map(P).join(' ')}"/>` : '') + `<text x="${ct.at[0] + 180}" y="${90 - ct.at[1]}">${ct.ico}</text></g>`).join('') + '</svg>';
  }
  function transferWindow() {
    let c = club(S.job.clubId); const t = S.rows.length;
    if (S.market && S.market.t === t && S.market.done) return Promise.resolve();
    // Summer departures: players leave and age every year. A good window replaces them; a bad one leaves you weaker.
    let churn = S.market && S.market.t === t ? S.market.churn : null;
    if (churn == null) { churn = Math.round(BAL.market.churn * topFactor(c) * 10) / 10; setClub(c.id, { q: clamp(c.q - churn, 35, 96) }); c = club(c.id); }
    const grown = growProspects(); c = club(c.id);
    const budget = marketBudget(c) + (S.kitty || 0); S.kitty = 0;
    const M = S.market = { t, budget, spent: 0, done: false, tries: 2, churn };
    const nm = S.online ? otherName() : null; const OR = S.online && S.rival && S.rival.online && !S.rival.done && S.rival.role === 'head' && S.rival.clubId ? club(S.rival.clubId) : null;
    return new Promise(resolve => {
      const box = $('#desk'); box.classList.remove('dim');
      const left = () => M.budget - M.spent;
      const bar = h('i', {}); const amt = h('b', {}); const note = h('small', {});
      const paint = () => { amt.textContent = money(Math.max(0, left())); bar.style.width = clamp(M.spent / Math.max(0.01, M.budget) * 100, 0, 100) + '%'; note.textContent = M.spent > M.budget ? 'Over budget: the board is not happy' : `${money(M.spent)} spent of ${money(M.budget)}`; };
      const stage = h('div', { class: 'tw-stage' });
      const memo = h('article', { class: 'memo memo-transfer' },
        h('header', {}, h('span', { class: 'stamp' }, 'Transfer window'), h('small', {}, 'Summer · age ' + S.mgr.age)),
        h('div', { class: 'memo-title' }, shield(c, 40), h('div', {}, h('h3', {}, `${c.name}: the summer window`), h('p', { class: 'dtext' }, 'Pick your target, then name your price. Whatever you don\'t spend, half of it stays for next summer.'))),
        h('div', { class: 'tw-budget' }, h('div', {}, h('small', {}, 'Budget left'), amt), h('div', { class: 'tw-bar' }, bar), note),
        churn ? h('div', { class: 'tw-grow tw-churn' }, h('b', {}, '👋 Summer departures'), h('div', { class: 'tw-grow-row' }, h('span', {}, 'Contracts up, old legs, a couple sold'), h('em', {}, `squad −${churn.toFixed(1)}`), h('small', { class: 'muted' }, 'Replace them, or fall behind'))) : null,
        grown.length ? h('div', { class: 'tw-grow' }, h('b', {}, '🌱 Your young players'), h('small', { class: 'muted' }, `Each lifts the squad by ${BAL.kid.per} for every point he is better than it.`), grown.map(g => h('div', { class: 'tw-grow-row' }, h('span', {}, (g.tier ? KID_TIER[g.tier][2] + ' ' : '') + (g.name || 'Prospect')), g.pot ? h('span', { class: 'tw-grow-r' }, `${g.from} → ${g.to}`, h('small', {}, ` / ${g.pot} pot`)) : null, g.gain > 0 ? h('em', {}, `squad +${g.gain.toFixed(1)}`) : h('em', { class: 'muted' }, g.to > g.squad ? 'already counted' : `bench · squad ${g.squad}`), h('small', { class: 'muted' }, g.left ? `${g.left} more summer${g.left > 1 ? 's' : ''}` : 'fully grown')))) : null,
        stage);
      const others = [...box.children]; others.forEach(x => x.classList.add('tw-hide')); box.prepend(memo); paint(); memo.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' });
      const finish = async (line) => {
        M.done = true; S.kitty = Math.max(0, left()) * BAL.market.carry; save(); renderCard();
        stage.replaceChildren(h('div', { class: 'verdict tw-done' }, h('small', {}, 'Window closed'), h('b', {}, line)));
        await wait(reduceMotion ? 300 : 1500); memo.remove(); others.forEach(x => x.remove()); resolve(); // the decision you already made stays answered: it does not come back
      };
      // Targets: three cards, one of them shared with your friend online.
      const hotSeed = S.online ? `${S.online.seed}|${t}|hot` : null;
      // Your friend's target only reaches your shortlist when your clubs are at the same level, so it makes sense for you both.
      const sharedHot = !!(OR && Math.abs(OR.q - c.q) <= 4);
      const hotClub = sharedHot ? [OR, c].sort((x, y) => x.q - y.q || (x.id < y.id ? -1 : 1))[0] : c; // the same player and price on both screens
      const targets = [{ kind: 'scout', fee: Math.min(...CONTINENTS.map(ct => scoutFee(ct, c))) }, marketPlayer('starter', c), sharedHot ? { ...marketPlayer('star', hotClub, hotSeed), hot: true } : marketPlayer('star', c)];
      const showTargets = () => {
        targets.forEach(pl => { if (pl.hot && !pl.signed && !pl.gone && otherClaim(t, pl.name)) { pl.gone = true; pl.taken = true; } });
        const grid = h('div', { class: 'tw-grid' }, targets.map(pl => {
          if (pl.kind === 'scout') return scoutTile(pl);
          const gone = pl.gone; const over = pl.fee > left() + 1e-6; const reach = pl.fee * 0.75 <= left() + 1e-6; // a lowball is the cheapest way in
          const card = playerCard(pl, { cls: pl.signed ? 'signed' : gone ? 'gone' : !reach ? 'gone' : '', note: pl.signed ? '✍ Signed' : pl.taken ? `🔥 ${nm || 'Your rival'} signed him first` : gone ? 'Talks collapsed' : !reach ? `Out of reach · ${money(left())} left` : over ? 'Only a lowball fits your budget' : pl.hot && nm ? `🔥 ${nm} is tracking him too` : null, noteCls: pl.signed ? 'good' : gone || !reach ? 'bad' : over ? '' : 'hot' });
          return h('button', { type: 'button', class: 'tw-pick', disabled: gone || !reach, onclick: () => haggle(pl) }, card);
        }));
        const got = targets.filter(x => x.signed);
        stage.replaceChildren(h('p', { class: 'tw-hint' }, got.length ? 'Money left. Sign another, or close the window.' : M.tries < 2 ? 'One more go. Pick another target, or save the money.' : 'Who do you want?'), grid,
          h('button', { type: 'button', class: 'btn ghost tw-skip', onclick: () => finish(got.length ? `${got.map(x => x.name).join(' and ')} signed. ${money(Math.max(0, left()) * BAL.market.carry)} rolls over to next summer.` : `You keep your powder dry. ${money(left() * BAL.market.carry)} rolls over to next summer.`) }, got.length ? 'Close the window' : 'Save the money'));
      };
      // The scouting tile on the shortlist: a globe until you've used it, then the kid your scouts found.
      const scoutTile = sc => {
        if (sc.kid) return h('div', { class: 'tw-pick' }, kidCard(sc.kid));
        const can = sc.fee <= left() + 1e-6;
        return h('button', { type: 'button', class: 'tw-pick', disabled: !can, onclick: scout }, h('div', { class: 'tw-card k-scout' + (can ? '' : ' gone') },
          h('div', { class: 'tw-top' }, h('span', { class: 'tw-kind' }, 'Scouting'), h('span', { class: 'tw-rating' }, h('b', {}, '🌍'))),
          h('div', { class: 'sc-mini', html: globeSvg() }), h('b', { class: 'tw-name' }, 'Find a wonderkid'),
          h('div', { class: 'tw-meta' }, h('span', {}, 'Pick a continent. Flop, good or elite?')),
          h('div', { class: 'tw-fee' }, h('small', {}, 'Scouting trip from'), h('b', {}, money(sc.fee))),
          h('span', { class: 'tw-tag ' + (can ? 'hot' : 'bad') }, can ? 'One trip per summer' : `Out of reach · ${money(left())} left`)));
      };
      const kidLine = kid => { const q = Math.round(club(c.id).q); const path = kidPath(kid.rating, kid.pot); const best = Math.min(BAL.kid.cap, Math.max(0, kid.pot - q) * BAL.kid.per);
        return h('div', { class: 'sc-path' }, h('small', {}, 'Each summer'), h('div', { class: 'sc-steps' }, path.map((v, k) => h('span', { class: v > q ? 'up' : '' }, k ? String(v) : `${v} now`))),
          h('small', { class: 'muted' }, best > 0 ? `Squad +${BAL.kid.per} for every point he's above your squad (${q}). Fully grown: about +${best.toFixed(1)}.` : `He never gets above your squad (${q}), so he never lifts it.`)); };
      const kidCard = kid => { const T = KID_TIER[kid.tier]; const nat = nationBy(kid.nat);
        return h('div', { class: `tw-card k-kid t-${kid.tier}` },
          h('div', { class: 'tw-top' }, h('span', { class: 'tw-kind' }, `${T[2]} ${T[0]}`), h('span', { class: 'tw-rating' }, h('b', {}, kid.rating), h('small', {}, 'POT ' + kid.pot))),
          h('div', { class: 'tw-face', html: portraitSvg(kid.look, '#0f766e', true) }), h('b', { class: 'tw-name' }, kid.name),
          h('div', { class: 'tw-meta' }, nat ? h('span', { class: 'flag' }, A.flag(nat.code)) : null, h('span', {}, `${POS_NAME[kid.pos]} · ${kid.age}`)),
          h('span', { class: 'tw-tag ' + (kid.tier === 'flop' ? 'bad' : 'good') }, T[1])); };
      const scout = () => {
        let sel = null; const info = h('div', { class: 'sc-info' }); const map = h('div', { class: 'sc-map' });
        const bars = ct => h('div', { class: 'sc-odds' }, ['flop', 'good', 'elite'].map((t, k) => h('span', { class: 'sc-odd t-' + t, style: `flex:${ct.odds[k]}` }, h('b', {}, Math.round(ct.odds[k] * 100) + '%'), h('small', {}, KID_TIER[t][0]))));
        const draw = () => { map.innerHTML = globeSvg(sel && sel.k); map.querySelectorAll('.sc-ct').forEach(g => { const ct = CONTINENTS.find(x => x.k === g.dataset.k); const go = () => { sel = ct; draw(); }; g.addEventListener('click', go); g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }); }); paintInfo(); };
        const paintInfo = () => {
          if (!sel) { info.replaceChildren(h('b', {}, 'Where do you send your scouts?'), h('small', {}, 'Every region has its own odds and its own price. Whoever they find, he joins.'), h('div', { class: 'sc-list' }, CONTINENTS.map(ct => h('button', { type: 'button', class: 'sc-chip', onclick: () => { sel = ct; draw(); } }, ct.ico + ' ' + ct.name)))); return; }
          const f = scoutFee(sel, c); const can = f <= left() + 1e-6;
          info.replaceChildren(h('b', {}, `${sel.ico} ${sel.name}`), h('small', {}, sel.note), bars(sel),
            h('button', { type: 'button', class: 'btn', disabled: !can, onclick: () => send(sel) }, can ? `Send the scouts · ${money(f)}` : `Can't afford · ${money(f)}`));
        };
        const send = async ct => {
          const f = scoutFee(ct, c); if (f > left() + 1e-6) return; map.classList.add('scanning');
          const st = h('p', { class: 'tw-status ring' }, `✈️ Your scouts fly out to ${ct.name}…`); info.replaceChildren(st);
          await wait(reduceMotion ? 200 : 1400); st.textContent = '📼 Watching the tapes. Youth tournaments, academy games…'; await wait(reduceMotion ? 200 : 1300);
          const kid = scoutKid(ct, c); M.spent += f; paint(); signKid(c, kid); const sc = targets.find(x => x.kind === 'scout'); Object.assign(sc, { kid, name: kid.name, signed: true, gone: true }); M.scouted = kid.tier; save();
          map.classList.remove('scanning'); if (kid.tier === 'elite') confetti(40);
          showToast(KID_TIER[kid.tier][2], `Scouted in ${ct.name}`, `${kid.name} · ${KID_TIER[kid.tier][0]} · POT ${kid.pot}`);
          stage.replaceChildren(h('div', { class: 'tw-deal sc-reveal t-' + kid.tier }, kidCard(kid), h('div', { class: 'tw-talks' },
            h('p', { class: 'tw-status ' + (kid.tier === 'flop' ? 'bad' : 'good') }, kid.tier === 'elite' ? `💎 Jackpot. ${kid.name} could be a superstar.` : kid.tier === 'good' ? `👍 A good find. ${kid.name} should make your first team.` : `🥀 The tapes flattered him. ${kid.name} won't kick on.`),
            kidLine(kid), h('button', { type: 'button', class: 'btn ghost sm', onclick: () => (left() > 0 && targets.some(x => !x.gone) ? showTargets() : finish(`${kid.name} joins from ${ct.name}.`)) }, left() > 0 && targets.some(x => !x.gone) ? '← Back to the shortlist' : 'Close the window'))));
        };
        stage.replaceChildren(h('div', { class: 'sc-wrap' }, map, info), h('button', { type: 'button', class: 'btn ghost sm', onclick: showTargets }, '← Back to the shortlist'));
        draw();
      };
      const haggle = pl => {
        const offers = [[0.75, 'Cheeky', 'Lowball them'], [1, 'Fair', 'Pay the asking price'], [1.25, 'Generous', 'Blow them away']];
        const word = p => (p >= 0.8 ? 'Very likely' : p >= 0.6 ? 'Good chance' : p >= 0.4 ? 'Coin flip' : 'Long shot');
        const status = h('p', { class: 'tw-status' }, `${club(pl.from).name} want ${money(pl.fee)}. What do you offer?`);
        const btns = h('div', { class: 'tw-offers' }, offers.map(([m, label, hint]) => { const odds = dealOdds(pl, m); const cost = pl.fee * m;
          const over = cost > left() + 1e-6;
          return h('button', { type: 'button', class: 'tw-offer' + (over ? ' over' : ''), disabled: over, onclick: () => bid(pl, m, cost, odds) }, h('b', {}, label), h('span', { class: 'tw-amt' }, money(cost)), h('small', {}, over ? "Can't afford" : `${hint} · ${word(odds)}`)); }));
        stage.replaceChildren(h('div', { class: 'tw-deal' }, playerCard(pl, { cls: 'big' }), h('div', { class: 'tw-talks' }, status, btns, h('button', { type: 'button', class: 'btn ghost sm', onclick: showTargets }, '← Back to the shortlist'))));
        const bid = async (pl2, m, cost, odds) => {
          [...btns.children].forEach(b => { b.disabled = true; }); stage.querySelector('.tw-talks .btn').disabled = true;
          status.textContent = '📞 The phone is ringing…'; status.classList.add('ring');
          await wait(reduceMotion ? 200 : 1400); status.classList.remove('ring');
          if (pl2.hot && otherClaim(t, pl2.name)) { // too late: the other player got him while you were on the phone. Your offer never went in.
            status.textContent = `🔥 ${nm} already signed ${pl2.name}. Your money stays put.`; status.classList.add('bad'); pl2.gone = true; pl2.taken = true;
            await wait(reduceMotion ? 300 : 1600); if (targets.some(x => !x.gone)) showTargets(); else finish('No deal this summer.'); return;
          }
          if (rnd() < odds) {
            M.spent += cost; paint();
            const g = applySigning(c, pl2, cost); pl2.gain = g;
            if (pl2.hot) { M.hot = { mult: m, gain: g, name: pl2.name, cost, at: Date.now() }; save(); onlinePublish(); } // claim him straight away
            status.textContent = `✍ Deal done! ${pl2.name} signs for ${money(cost)}.`; status.classList.add('good'); confetti(36);
            showToast('✍', 'Signed', `${pl2.name} joins ${c.name} · squad +${g.q}`);
            await wait(reduceMotion ? 300 : 1700);
            pl2.signed = true; pl2.gone = true; M.signedN = (M.signedN || 0) + 1;
            // Money left and someone still on the list: back to the shortlist for another.
            if (left() > 0 && M.spent <= M.budget && targets.some(x => !x.gone)) showTargets();
            else finish(`${targets.filter(x => x.signed).map(x => x.name).join(' and ')} join${targets.filter(x => x.signed).length > 1 ? '' : 's'} ${c.name}.${M.spent > M.budget ? ' The board grumbles about the fee.' : ''}`);
          } else {
            status.textContent = `✖ ${club(pl2.from).name} say no. Talks collapse.`; status.classList.add('bad'); pl2.gone = true; M.tries -= 1;
            await wait(reduceMotion ? 300 : 1500);
            const got = targets.filter(x => x.signed);
            if (M.tries > 0 && targets.some(x => !x.gone)) showTargets(); else finish(got.length ? `${got.map(x => x.name).join(' and ')} signed this summer.` : 'No deal this summer.');
          }
        };
      };
      // Sometimes a bigger club wants your best player first.
      const buyer = rnd() < BAL.market.sell ? pick(D.CLUBS.map(x => club(x.id)).filter(x => x.q >= c.q + 5 && !marketOff().has(x.id))) : null;
      if (buyer) {
        const unit = pick(['def', 'mid', 'att']); const pos = unit === 'def' ? 'DF' : unit === 'mid' ? 'MF' : 'FW';
        const age0 = 24 + Math.floor(rnd() * 5); const r0 = Math.round(clamp(c.q + 4, 35, 94)); const pl = squadLib().player(pos, r0, age0, D.LEAGUES[c.league].c); const bidFee = playerValue(r0, age0) * (1 + rnd() * 0.3);
        const star = { kind: 'starter', name: pl.name, look: { ...pl.look, outfit: 1, outfitColor: 0 }, nat: pl.nat, pos, age: age0, rating: r0, pot: r0, fee: bidFee, from: c.id, unit, fits: false };
        const out = h('p', { class: 'tw-status' });
        stage.replaceChildren(h('div', { class: 'tw-deal sell' }, playerCard(star, { cls: 'big', feeLabel: `${buyer.name} bid` }), h('div', { class: 'tw-talks' },
          h('div', { class: 'tw-bidder' }, shield(buyer, 34), h('div', {}, h('b', {}, `${buyer.name} want ${pl.name}`), h('small', {}, `${money(bidFee)} on the table for your best ${POS_NAME[pos].toLowerCase()}.`))),
          out,
          h('div', { class: 'tw-offers two' },
            h('button', { type: 'button', class: 'tw-offer', onclick: async e => { [...e.currentTarget.parentNode.children].forEach(b => { b.disabled = true; }); sellStar(c, { unit, to: buyer.id }); M.budget += bidFee; paint(); out.textContent = `💰 Sold. ${money(bidFee)} added to your budget, and the board loves the business.`; out.className = 'tw-status good'; showToast('💰', 'Sold', `${pl.name} joins ${buyer.name}`); await wait(reduceMotion ? 300 : 1500); showTargets(); } }, h('b', {}, 'Sell'), h('span', { class: 'tw-amt' }, '+' + money(bidFee)), h('small', {}, 'Squad weaker, budget bigger')),
            h('button', { type: 'button', class: 'tw-offer', onclick: async e => { [...e.currentTarget.parentNode.children].forEach(b => { b.disabled = true; }); const sulk = rnd() < 0.45; if (sulk) S.form -= 2; else S.form += 1; out.textContent = sulk ? `😤 ${pl.name} sulks. His head has gone (form −2).` : `🤝 ${pl.name} commits his future to the club (form +1).`; out.className = 'tw-status ' + (sulk ? 'bad' : 'good'); await wait(reduceMotion ? 300 : 1600); showTargets(); } }, h('b', {}, 'Keep him'), h('span', { class: 'tw-amt' }, 'Not for sale'), h('small', {}, 'He might sulk'))))));
      } else showTargets();
    });
  }
  // ---------- Season moments ----------
  // Most seasons, one moment from a pool: a quick decision during the season. Never the same one twice in a row.
  // They swing a season a little either way (form lasts until May), so they add variety, not power.
  const MOMENTS = ['tactic', 'youth', 'cool', 'injury', 'bustup'];
  const MOMENT_W = { bustup: 0.5 }; // bust-ups come round about half as often as the others
  async function seasonMoment() {
    const t = S.rows.length; if (S.mode === 'simple' || !S.job || S.job.role !== 'head') return;
    const M = S.moment = S.moment && S.moment.t === t ? S.moment : { t, kind: null, done: false, last: S.moment ? S.moment.last || [] : [] };
    if (M.done) return;
    if (!M.kind) { const chance = S.market && S.market.t === t && !S.market.dof ? 0.35 : 0.7; M.kind = rnd() < chance ? (() => { const ks = MOMENTS.filter(k => !M.last.includes(k)); const w = k => MOMENT_W[k] || 1; let r = rnd() * ks.reduce((a, k) => a + w(k), 0); return ks.find(k => (r -= w(k)) < 0) || ks[0]; })() : 'none'; save(); }
    if (M.kind === 'none') { M.done = true; save(); return; }
    const c = club(S.job.clubId); const L = league(c);
    const opp = pick(D.CLUBS.map(x => club(x.id)).filter(x => x.league === c.league && x.id !== c.id)) || c;
    const box = $('#desk'); box.classList.remove('dim'); const others = [...box.children]; others.forEach(x => x.classList.add('tw-hide'));
    const memo = h('article', { class: 'memo memo-event moment m-' + M.kind }); box.prepend(memo); memo.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' });
    const out = h('div', { class: 'jan-out' });
    // A live scoreboard for the match moments: [home, away, home goals, away goals, minute].
    const board = (hm, aw, hg, ag, min) => h('div', { class: 'mo-board' },
      h('div', { class: 'mo-team' + (hm.id === c.id ? ' you' : '') }, shield(hm, 30), h('b', {}, hm.short || hm.name)),
      h('div', { class: 'mo-score' }, h('b', {}, `${hg} – ${ag}`), h('span', { class: 'mo-min' }, h('i', {}), min)),
      h('div', { class: 'mo-team away' + (aw.id === c.id ? ' you' : '') }, h('b', {}, aw.short || aw.name), shield(aw, 30)));
    const head = (stamp, title, text, ico, sb) => [h('header', {}, h('span', { class: 'stamp' }, stamp), h('small', {}, `${c.name} · age ${S.mgr.age}`)), sb || null, h('div', { class: 'memo-title' }, h('span', { class: 'moment-ico' }, ico), h('div', {}, h('h3', {}, title), h('p', { class: 'dtext' }, text)))].filter(Boolean);
    const finish = async r => {
      if (r.form) S.form += r.form; if (r.trust) S.job.trust = clamp(S.job.trust + r.trust, 0, 100); if (r.rep) addRep(r.rep);
      const bits = [r.form ? `Form ${r.form > 0 ? '+' : '−'}${Math.abs(r.form)}` : '', r.trust ? `Board trust ${r.trust > 0 ? '+' : '−'}${Math.abs(r.trust)}` : '', r.extra || ''].filter(Boolean).join(' · ') || 'No change';
      out.replaceChildren(h('div', { class: 'verdict jan-verdict ' + (r.good ? 'mg-good' : r.good === false ? 'mg-bad' : '') }, h('span', { class: 'jan-v-ico' }, r.good ? '✅' : r.good === false ? '😬' : '➖'), h('div', {}, h('small', {}, bits), h('b', {}, r.msg))));
      if (r.good) confetti(24);
      M.done = true; M.last = [M.kind, ...(M.last || [])].slice(0, 2); save(); renderCard();
      await wait(reduceMotion ? 300 : 2400); memo.remove(); others.forEach(x => { if (x.classList.contains('ticker')) x.classList.remove('tw-hide'); else x.remove(); });
    };
    const TAG = { safe: 'Safe', gamble: 'Gamble', costly: 'Costly', board: 'Board pleaser' };
    const choose = opts => new Promise(res => memo.append(h('div', { class: 'mo-choices n' + opts.length }, opts.map(o => h('button', { type: 'button', class: 'mo-choice', onclick: e => { [...e.currentTarget.parentNode.children].forEach(b => { b.disabled = true; b.classList.toggle('picked', b === e.currentTarget); }); e.currentTarget.parentNode.classList.add('done'); res(o); } },
      h('span', { class: 'mo-c-ico' }, o[3] || '•'), h('b', {}, o[0]), h('small', {}, o[1]), o[4] ? h('i', { class: 'mo-tag t-' + o[4] }, TAG[o[4]]) : null)))));
    if (M.kind === 'tactic') {
      // 60 minutes in, a goal down: read what they are doing and change it.
      const SIT = [['press', 'They are pressing you high and winning it back in your half.'], ['block', 'They have parked the bus: ten men behind the ball.'], ['wings', 'They are overloading your full-backs, crossing at will.']];
      const [sit, read] = pick(SIT);
      const FIX = { press: 'Go long over the press', block: 'Wingers on, stretch them wide', wings: 'Go to a back five' };
      memo.append(...head("60' · Touchline", `1–0 down at ${opp.name}`, `${read} One change. What is it?`, '📋', board(opp, c, 1, 0, "60'")));
      const opts = Object.entries(FIX).sort(() => rnd() - 0.5).map(([k, label]) => [label, { press: 'Skip midfield, play in behind.', block: 'Width and crosses.', wings: 'An extra centre-back.' }[k], k, { press: '🚀', block: '↔️', wings: '🧱' }[k]]);
      const o = await choose(opts); memo.append(out);
      const right = o[2] === sit; const r = rnd();
      await finish(right ? (r < 0.75 ? { form: 1, good: true, msg: `Spot on. ${c.name} come back to win 2–1.` } : { form: 0.5, good: true, msg: 'It works. A late equaliser, 1–1.' }) : r < 0.35 ? { form: 0, msg: 'It doesn\'t really change much. 1–1 from a set piece.' } : { form: -1, good: false, msg: `Wrong call. ${opp.name} add a second.` });
    } else if (M.kind === 'youth') {
      // A kid from the academy, a tight game, and a choice.
      const lib = squadLib(); const pl = lib.player(pick(['MF', 'FW']), Math.round(c.q - 10), 17, D.LEAGUES[c.league].c);
      memo.append(...head("75' · Academy", `${pl.name} wants to come on`, `0–0 at home to ${opp.name}. ${pl.name}, 17, has been flying in training. Throw him on?`, '🌱', board(c, opp, 0, 0, "75'")));
      const o = await choose([['Throw him on', 'Could be a star. Could freeze.', 'on', '🔥', 'gamble'], ['Keep him on the bench', 'Not today, son.', 'off', '🪑', 'safe']]); memo.append(out);
      if (o[2] === 'off') await finish({ msg: 'You see it out. 0–0.' });
      else if (rnd() < 0.5) { (S.growth = S.growth || []).push({ clubId: c.id, unit: UNIT_OF[pl.pos] || 'mid', name: pl.name, rating: Math.round(c.q - 10), pot: Math.round(clamp(c.q + 2 + rnd() * 6, c.q - 4, 94)), left: 3 }); await finish({ form: 1, good: true, msg: `He scores on his debut! ${pl.name} joins your prospects.`, extra: '🌱 New prospect' }); }
      else await finish({ form: -0.5, good: false, msg: 'He freezes, loses the ball, and they score from it. 0–1.' });
    } else if (M.kind === 'cool') {
      // The referee has a shocker. Keep your cool: stop the needle in the calm zone.
      memo.append(...head('Touchline · Flashpoint', 'The fourth official is right there', `${opp.name} get a soft penalty. Your blood is boiling. Tap to stop the needle where you keep calm.`, '😤'));
      const center = 0.25 + rnd() * 0.5, sweet = 0.07, okw = 0.17;
      const bar = h('div', { class: 'mg-bar', style: `--ok-l:${(center - okw) * 100}%;--ok-w:${okw * 200}%;--sw-l:${(center - sweet) * 100}%;--sw-w:${sweet * 200}%` }, h('span', { class: 'mg-ok' }), h('span', { class: 'mg-sweet' }), h('i', { class: 'mg-needle' }));
      memo.append(bar, out); const needle = bar.querySelector('.mg-needle');
      let x = 0, dir = 1, last = performance.now(), stopped = false;
      const frame = now => { if (stopped) return; const dt = (now - last) / 1000; last = now; x += dir * dt * 1.35; if (x > 1) { x = 1; dir = -1; } if (x < 0) { x = 0; dir = 1; } needle.style.left = x * 100 + '%'; requestAnimationFrame(frame); };
      requestAnimationFrame(frame);
      await new Promise(res => { const stop = () => { if (stopped) return; stopped = true; res(); }; bar.addEventListener('click', stop); setTimeout(stop, 6000); });
      const d = Math.abs(x - center);
      await finish(d <= sweet ? { trust: 4, form: 0.5, good: true, msg: 'Ice cold. You calm the players down and they win it back.' } : d <= okw ? { msg: 'A few words with the fourth official. Nothing more.' } : { form: -1, good: false, msg: 'You lose it. Sent to the stands, and the players lose their heads too.' });
    } else if (M.kind === 'injury') {
      const base = marketBudget(c, true) * 0.08;
      memo.append(...head('Medical · Injury scare', 'Your top scorer feels his hamstring', `Two weeks out, says the physio. Maybe one, if you push it. ${opp.name} are next.`, '🩼'));
      const can = (S.kitty || 0) >= base;
      const opts = [['Rush him back', 'He wants to play. His hamstring might not.', 'rush', '⏩', 'gamble'], ['Rest him properly', 'Miss a couple of games, keep him for the run-in.', 'rest', '🛌', 'safe']];
      if (can) opts.push([`Fly in a specialist`, `${money(base)}. The best care money can buy.`, 'pay', '🩺', 'costly']);
      const o = await choose(opts); memo.append(out);
      if (o[2] === 'rest') await finish({ form: -0.5, msg: 'You drop a couple of points without him, then he comes back fresh.' });
      else if (o[2] === 'pay') { S.kitty -= base; await finish({ form: rnd() < 0.85 ? 0.5 : -0.5, good: true, msg: 'Back in a week and flying.', extra: `−${money(base)} from your savings` }); }
      else await finish(rnd() < 0.55 ? { form: 1, good: true, msg: 'He plays through it and scores twice. Gamble paid off.' } : { form: -1.5, good: false, msg: 'It goes again after twenty minutes. Out for two months.' });
    } else if (M.kind === 'bustup') {
      // Read the room: the right call depends on who started it, and every call can backfire.
      const CAUSE = [['star', 'Your star was showboating in training and mocked a team-mate. The captain grabbed him by the shirt.'], ['cap', 'The captain tore into a young player in front of everyone. Your star stood up for the kid.'], ['both', 'Nobody saw who started it. Both of them have been needling each other for weeks.']];
      const [cause, story] = pick(CAUSE);
      memo.append(...head('Dressing room · Bust-up', 'Your captain and your star are at each other', `${story} The whole squad is picking sides.`, '🥊'));
      const opts = [['Back the captain', 'Order first. The armband stays strong.', 'star', '©️'], ['Back the star', 'Stand by the player who wins you games.', 'cap', '⭐'], ['Fine them both', 'Nobody is bigger than the club.', 'both', '🧾']].sort(() => rnd() - 0.5);
      const o = await choose(opts); memo.append(out);
      const right = o[2] === cause; const r = rnd();
      const MSG = {
        star: right ? 'The captain was right and the squad knows it. The star apologises and knuckles down.' : o[2] === 'cap' ? 'You backed the showboat. The captain loses the dressing room for you.' : 'Fining the captain for doing your job? The senior players are fuming.',
        cap: right ? 'The squad loved that. Standing up for the kid was the right call.' : o[2] === 'star' ? 'You backed a bully. The young players stop trusting you.' : 'Fining the star for protecting a kid? He wants out.',
        both: right ? 'Both of them get the message. Training is sharp again.' : 'Picking a side only made it worse. The feud drags on for weeks.',
      }[cause];
      await finish(right ? { form: r < 0.7 ? 1 : 0.5, trust: o[2] === 'both' ? 3 : 0, good: true, msg: MSG } : r < 0.6 ? { form: -1, good: false, msg: MSG } : { form: 0, msg: 'Wrong call, but it blows over. Just.' });
    }
  }

  // Your director of football runs most windows. He asks you in for your first summer at a club, and some summers after that.
  function dofAsks() {
    const t = S.rows.length;
    if (S.market && S.market.t === t) return !S.market.dof; // already decided for this summer
    if (S.dofAsk && S.dofAsk.t === t) return S.dofAsk.ask;
    const ask = !S.job.seasons || rnd() < BAL.market.dofAsk; S.dofAsk = { t, ask }; save(); return ask;
  }
  // A window he handles: like-for-like replacements, your prospects keep growing, and the money stays in the kitty.
  function dofWindow() {
    const t = S.rows.length; if (S.market && S.market.t === t) return;
    const c = club(S.job.clubId); const churn = Math.round(BAL.market.dofChurn * topFactor(c) * 10) / 10; setClub(c.id, { q: clamp(c.q - churn, 35, 96) });
    const grown = growProspects(); S.market = { t, done: true, dof: true, churn }; save(); renderCard();
    if (S.mode !== 'simple') showToast('📋', 'Director of football', `Like-for-like replacements, squad −${churn.toFixed(1)}.` + (grown.length ? ` Your young players: ${grown.map(g => `${g.name} ${g.to}${g.gain ? ` (squad +${g.gain.toFixed(1)})` : ''}`).join(', ')}.` : ''));
  }
  // January: one decision, only when the season needs it, and only when your director of football asks.
  function januaryWindow() {
    const c = club(S.job.clubId); const L = league(c); const t = S.rows.length;
    if (S.market && S.market.jan === t) return Promise.resolve();
    if (S.market) S.market.jan = t;
    const pos = S.mid && S.mid.t === t ? S.mid.p2 : (() => { const { eff } = seasonStrength(c); return 1 + leagueRivals(c).filter(q => q + gauss() * BAL.rivalNoise * 0.7 > eff + gauss() * 2).length; })();
    const fight = L.down && pos > L.size - 4; const race = pos <= 2;
    if (!fight && !race) return Promise.resolve();
    if (rnd() >= BAL.market.janAsk) { save(); return Promise.resolve(); } // he sorts January himself
    // Prices come from the size of the club, never from what you have saved: saving up is how you afford the big one.
    const base = marketBudget(c, true); const purse = (S.kitty || 0) + base * 0.2; // your kitty, plus emergency money from the board
    // Your director of football recommends three players. You get his scouting notes, not the numbers: any of them could flop.
    const SCOUT = ['Strong in the air, quiet off the pitch.', 'Pace to burn. Decision-making… a work in progress.', 'Captained his last club. Loud in the dressing room.', 'Back from a long injury. Looked sharp in training.', 'Wants out of his club. Might be the motivation he needs.', 'Two-footed, tidy, never misses a session.', 'Scored a few screamers this season. Also a few misses.', 'Experienced. Knows how to see a game out.', 'Fans there love him. Coaches have mixed opinions.', 'Cheap for a reason, or a bargain. Hard to say.'];
    const notes = SCOUT.slice().sort(() => rnd() - 0.5);
    const OUT = { good: { q: 0.6, msg: 'He hits the ground running. Exactly what the run-in needed.' }, none: { q: 0, msg: 'He does fine. Nothing changes much.' }, flop: { q: -0.4, form: -1, msg: 'He never settles and the dressing room notices. Form −1.' } };
    const roll = () => { const x = rnd(); return x < 0.35 ? 'good' : x < 0.7 ? 'none' : 'flop'; };
    const opts = [0, 1, 2].map(i => {
      const kind = i === 0 && race ? 'star' : 'starter'; const pl = marketPlayer(kind, c);
      const feeK = [0.35, 0.22, 0.12][i]; pl.fee = playerValue(pl.rating, pl.age) * feeK; pl.janLabel = ['Top target', 'Solid option', 'Bargain'][i];
      return { pl, label: pl.janLabel, note: notes[i], out: roll() };
    }).concat([{ ico: '🧱', label: 'No signing', note: 'Keep the group together and save the money.', out: 'stay' }]);
    // League form: the last five results of the sides around you.
    const formOf = i => { const f = []; const strong = 1 - (i - 1) / Math.max(1, L.size - 1); for (let k = 0; k < 5; k++) { const x = rnd(); f.push(x < 0.2 + strong * 0.4 ? 'W' : x < 0.45 + strong * 0.3 ? 'D' : 'L'); } return f; };
    return new Promise(resolve => {
      const box = $('#desk'); box.classList.remove('dim');
      const others = [...box.children]; others.forEach(x => x.classList.add('tw-hide'));
      const memo = h('article', { class: 'memo memo-event memo-transfer jan ' + (fight ? 'jan-fight' : 'jan-race') });
      box.prepend(memo); memo.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' });
      // The table at Christmas, shown in the window card.
      const names = D.CLUBS.map(x => club(x.id)).filter(x => x.league === c.league && x.id !== c.id).map(x => ({ x, v: x.q + gauss() * 3 })).sort((a, b) => b.v - a.v).map(o => o.x);
      const rowsAll = []; let k = 0; for (let i = 1; i <= L.size; i++) rowsAll.push(i === pos ? c : names[k++] || null);
      const half = Math.round(L.games / 2); let pts = Math.round(half * 2.3); const ptsOf = []; for (let i = 0; i < L.size; i++) { ptsOf.push(pts); pts -= Math.max(0, Math.round(1.6 * half / (L.size - 1) + (rnd() - 0.5) * 2)); }
      const from = fight ? L.size - 6 : 0; const shown = rowsAll.slice(from, from + 7).map((x, j) => ({ x, i: from + j + 1 }));
      const zone = i => (fight ? i > L.size - 3 : i === 1);
      const tbl = h('div', { class: 'xmas-table form' }, h('div', { class: 'xt-row xt-head' }, h('span', {}, '#'), h('span', {}, 'Club'), h('span', {}, 'Form'), h('span', {}, 'P'), h('span', {}, 'Pts')),
        shown.map(({ x, i }) => h('div', { class: 'xt-row' + (x === c ? ' me' : '') + (zone(i) ? (fight ? ' down' : ' top') : '') }, h('b', {}, String(i)), h('span', { class: 'xt-club' }, x ? shield(x, 18) : null, h('span', {}, x ? x.name + (x === c ? ' (you)' : '') : 'Other side')), h('span', { class: 'xt-form' }, formOf(i).map(r => h('i', { class: 'f-' + r }, r))), h('span', {}, String(half)), h('b', {}, String(ptsOf[i - 1])))));
      // 2) The window itself: real players, fixed prices, a squad boost for the rest of this season.
      const window2 = () => {
        const out = h('div', { class: 'jan-out' });
        const pickOpt = async (o, btn) => {
          [...btn.parentNode.children].forEach(b => { b.disabled = true; b.classList.toggle('picked', b === btn); });
          const fee = o.pl ? o.pl.fee : 0; if (fee) { const fromKitty = Math.min(S.kitty || 0, fee); S.kitty = (S.kitty || 0) - fromKitty; }
          const res = o.out === 'stay' ? { q: 0, msg: 'No new faces. You go with what you have.' } : OUT[o.out];
          if (o.pl) { out.replaceChildren(h('p', { class: 'tw-status ring' }, `✍ ${o.pl.name} signs. First training session…`)); await wait(reduceMotion ? 200 : 1300); }
          S.janQ = (S.janQ || 0) + res.q; if (res.form) S.form += res.form; if (S.mid) S.mid.jan = true;
          if (o.pl) (S.signings = S.signings || []).push({ name: o.pl.name, pos: o.pl.pos, rating: o.pl.rating, kind: 'jan', clubId: c.id, from: o.pl.from, fee, age: S.mgr.age });
          const good = res.q > 0, bad = res.q < 0;
          out.replaceChildren(h('div', { class: 'verdict jan-verdict ' + (good ? 'mg-good' : bad ? 'mg-bad' : '') }, h('span', { class: 'jan-v-ico' }, good ? '✅' : bad ? '😬' : '➖'), h('div', {}, h('small', {}, o.pl ? `${o.pl.name} · ${good ? 'Good signing' : bad ? 'Flop' : 'Steady'}` : o.label), h('b', {}, `${res.msg}${res.q ? ` Squad ${res.q > 0 ? '+' : '−'}${Math.abs(res.q)} until May.` : ''}`))));
          if (good) confetti(24);
          save(); renderCard(); await wait(reduceMotion ? 300 : 2400); memo.remove(); others.forEach(x => { if (x.classList.contains('ticker')) x.classList.remove('tw-hide'); else x.remove(); }); resolve(); // the decision you already made stays answered: it does not come back
        };
        const optEls = opts.map((o, i) => { const fee = o.pl ? o.pl.fee : 0; const afford = fee <= purse + 1e-6; const from = o.pl && club(o.pl.from); const nat = o.pl && nationBy(o.pl.nat);
          return h('button', { type: 'button', class: 'option event-opt jan-opt', disabled: !afford, onclick: e => pickOpt(o, e.currentTarget) },
            h('span', { class: 'opt-key' }, 'ABCD'[i]),
            o.pl ? h('span', { class: 'jan-face', html: portraitSvg(o.pl.look, from ? from.p : '#1e293b', true) }, h('b', { class: 'jan-ovr' }, '?')) : h('span', { class: 'jan-face ico' }, o.ico),
            h('div', { class: 'opt-main' }, h('b', {}, o.pl ? o.pl.name : o.label), h('small', { class: 'jan-hint' }, o.pl ? `${nat ? A.flag(nat.code) + ' ' : ''}${POS_NAME[o.pl.pos]}, ${o.pl.age} · ${from ? from.name : ''}` : ''),
              h('div', { class: 'outs' }, h('i', { class: 'scout' }, o.pl ? `📋 “${o.note}”` : o.note))),
            h('span', { class: 'jan-price' + (afford ? '' : ' no') }, h('small', {}, o.pl ? o.pl.janLabel : 'Free'), h('b', {}, fee ? money(fee) : '—'), afford ? null : h('small', {}, "Can't afford")));
        });
        memo.replaceChildren(h('header', {}, h('span', { class: 'stamp' }, 'January window'), h('small', {}, `Age ${S.mgr.age} · mid-season`)),
          h('div', { class: 'memo-title' }, shield(c, 44), h('div', {}, h('h3', {}, fight ? `${ordinal(pos)} at Christmas: one move to stay up?` : `${ordinal(pos)} at Christmas: one move to win it?`), h('p', { class: 'dtext' }, 'Your director of football has three names. You get his notes, not the numbers: a signing can make the difference, change nothing, or flop.'))),
          tbl,
          h('div', { class: 'jan-purse' }, h('small', {}, 'You can spend'), h('b', {}, money(purse)), h('small', {}, `${money(S.kitty || 0)} saved + ${money(base * 0.2)} emergency money from the board`)),
          h('div', { class: 'options' }, optEls), out);
        memo.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' });
      };
      window2();
    });
  }
  const transferEligible = () => !!(S.job && S.job.role === 'head' && !S.job.sacked && S.mode !== 'simple' && !S.done);

  function playMinigame(c, force = null, owner = false) {
    return new Promise(resolve => {
      const kind = force || pick(['negotiate', 'press', 'signing']);
      const box = $('#desk');
      const memo = h('article', { class: 'memo minigame memo-offer' });
      const result = h('div', { class: 'mg-result' });
      const finish = async (title, e, good) => {
        applyBonus(e);
        const bits = [e.trust ? `Board trust ${e.trust > 0 ? '+' : ''}${e.trust}` : '', e.rep ? `REP ${e.rep > 0 ? '+' : ''}${e.rep}` : '', e.q ? `Squad ${e.q > 0 ? '+' : ''}${e.q}` : ''].filter(Boolean).join(' · ') || 'No change';
        result.replaceChildren(h('div', { class: 'verdict ' + (good ? 'mg-good' : good === false ? 'mg-bad' : '') }, h('small', {}, title), h('b', {}, bits)));
        if (good) confetti(30);
        await wait(reduceMotion ? 300 : 1300);
        resolve();
      };
      const head = (stamp, title, text) => [h('header', {}, h('span', { class: 'stamp' }, stamp), h('small', {}, c.name)), h('div', { class: 'memo-title' }, shield(c, 40), h('div', {}, h('h3', {}, title), h('p', { class: 'dtext' }, text)))];
      if (kind === 'negotiate') {
        const center = 0.2 + rnd() * 0.6, sweet = 0.07, okw = 0.2;
        const bar = h('div', { class: 'mg-bar', style: `--ok-l:${(center - okw) * 100}%;--ok-w:${okw * 200}%;--sw-l:${(center - sweet) * 100}%;--sw-w:${sweet * 200}%` }, h('span', { class: 'mg-ok' }), h('span', { class: 'mg-sweet' }), h('i', { class: 'mg-needle' }));
        const needle = bar.querySelector('.mg-needle');
        let x = 0, dir = 1, last = performance.now(), stopped = false;
        const frame = now => { if (stopped) return; const dt = (now - last) / 1000; last = now; x += dir * dt * 1.15; if (x > 1) { x = 1; dir = -1; } if (x < 0) { x = 0; dir = 1; } needle.style.left = x * 100 + '%'; requestAnimationFrame(frame); };
        requestAnimationFrame(frame);
        const stop = () => {
          if (stopped) return; stopped = true; btn.disabled = true;
          const d = Math.abs(x - center);
          if (d <= sweet) finish('Dream contract', { trust: 10, rep: 1 }, true);
          else if (d <= okw) finish('Solid deal', { trust: 4 }, null);
          else finish('Talks got tense', { trust: -6 }, false);
        };
        const btn = h('button', { class: 'btn', type: 'button', onclick: stop }, 'Shake hands');
        bar.addEventListener('click', stop);
        memo.append(...head('Contract talks', 'Negotiate your contract', 'Stop the needle in the green. Gold is a dream deal.'), bar, h('div', { class: 'actions center' }, btn), result);
      } else if (kind === 'press') {
        const qs = ['Can you win the league here?', 'What do you say to the doubters?', 'Why this club, why now?', 'Will you change the style?'];
        const opts = [
          { label: '"We are here to win everything."', hint: 'Bold · 50% REP +2 / trust −6', run: () => rnd() < 0.5 ? finish('The fans love it', { rep: 2 }, true) : finish('The board winces', { trust: -6 }, false) },
          { label: '"One game at a time. Hard work first."', hint: 'Humble · trust +5', run: () => finish('Board approves', { trust: 5 }, null) },
          { label: '"Ask me again in May." (wink)', hint: 'Charm · REP +1', run: () => finish('Room laughs, clip goes viral', { rep: 1 }, true) },
        ];
        let answered = false;
        const timer = h('div', { class: 'mg-timer' }, h('i'));
        const buttons = opts.map(o => h('button', { type: 'button', class: 'option event-opt', onclick: () => { if (answered) return; answered = true; buttons.forEach(b => { b.disabled = true; }); timer.classList.add('done'); o.run(); } }, h('div', { class: 'opt-main' }, h('b', {}, o.label), h('div', { class: 'outs' }, h('i', {}, o.hint)))));
        memo.append(...head('Press conference', 'Your unveiling', `“${pick(qs)}” Answer before the clock runs out.`), timer, h('div', { class: 'options' }, buttons), result);
        setTimeout(() => { if (!answered) { answered = true; buttons.forEach(b => { b.disabled = true; }); finish('Lost for words', { trust: -3 }, false); } }, reduceMotion ? 8000 : 5200);
      } else {
        const pos = ['ST', 'CAM', 'CB', 'LW', 'CM', 'GK', 'RB'];
        const deals = (owner ? [{ t: 'Superstar', q: 3, rep: 1, good: true }, { t: 'Solid pro', q: 2, good: true }, { t: 'Squad player', q: 1, good: null }] : [{ t: 'Superstar', q: 5, rep: 1, good: true }, { t: 'Solid pro', q: 3, good: true }, { t: 'Squad player', q: 1, good: null }]).sort(() => rnd() - 0.5);
        const names = deals.map(() => `${String.fromCharCode(65 + Math.floor(rnd() * 26))}. ${pick(SURNAMES)} · ${pick(pos)}`);
        let picked = false;
        const cards = deals.map((d, k) => h('button', { type: 'button', class: 'mg-card', onclick: () => {
          if (picked) return; picked = true;
          cards.forEach((el, j) => { el.disabled = true; el.classList.add('flipped', deals[j].t === 'Superstar' ? 'star' : deals[j].t === 'Solid pro' ? 'solid' : 'flop'); if (j === k) el.classList.add('mine'); });
          setTimeout(() => finish(d.t + ' signed', { q: d.q, rep: d.rep || 0 }, d.good), reduceMotion ? 50 : 700);
        } }, h('span', { class: 'mg-back' }, '?'), h('span', { class: 'mg-front' }, h('b', {}, deals[k].t), h('small', {}, names[k]), h('em', {}, deals[k].q ? `Squad +${deals[k].q}` : 'Squad +0'))));
        memo.append(...head(owner ? 'Owner’s budget' : 'Deadline day', owner ? 'Summer transfer budget' : 'Your marquee signing', owner ? 'It is your club and your money. Pick a file: every one is an upgrade, one is a superstar.' : 'The chairman found money for one player. Every file is an upgrade; one is a superstar.'), h('div', { class: 'mg-cards' }, cards), result);
      }
      box.replaceChildren(memo);
    });
  }

  // ---------- National team tournaments ----------
  // Plays each tournament out match by match on the desk. The Skip button speeds it up.
  // Online, in the same tournament as the other player: you both start it together, watch each other's run, and finish together.
  function tourneyPeer(row, t) {
    const ot = ONL.lastOther; const ti = S.rows.indexOf(row);
    if (!S.online || !ot || !ot.tv || !ot.intl || ot.intl.name !== t.name || ot.intl.code === t.code || ot.t !== ti) return null;
    return { ti, nm: otherName() };
  }
  async function tourneySync(peer, t, phase) {
    const ti = peer.ti; await onlinePut('w', { t: ti, phase, name: t.name, code: t.code, stage: t.stage, path: (t.path || []).map(m => ({ round: m.round, r: m.r, opp: m.opp, gf: m.gf, ga: m.ga })) });
    const ok = x => x && x.t === ti && x.name === t.name && (phase === 'start' || x.phase === 'end');
    if (ok(roomVal(otherSide(), 'w'))) { const x = roomVal(otherSide(), 'w'); return x; }
    const wait0 = h('div', { class: 'memo memo-tour tour-wait' + (t.name === 'World Cup' ? ' wc' : '') }, h('header', {}, h('span', { class: 'stamp' }, t.name), h('small', {}, phase === 'start' ? 'The opening ceremony' : 'Full time')),
      h('p', { class: 'dtext' }, phase === 'start' ? `${peer.nm} is in the ${t.name} too. Waiting for ${peer.nm} to arrive…` : `Waiting for ${peer.nm} to finish the ${t.name}…`), h('div', { class: 'tw-wait-dots' }, h('i'), h('i'), h('i')));
    if (phase === 'start') $('#desk').replaceChildren(wait0); else $('#desk').append(wait0);
    setOnlineStatus(phase === 'start' ? `${t.name} · waiting for ${peer.nm}…` : `${t.name} · waiting for ${peer.nm} to finish…`);
    const x = await onlineWait(() => { const v = roomVal(otherSide(), 'w'); if (ok(v)) return v; const p2 = otherProfile(); return p2 && p2.done ? { gone: true } : null; });
    setOnlineStatus(''); wait0.remove(); return x.gone ? null : x;
  }
  // The other player's run, revealed round by round next to yours.
  function peerPanel(peer, info) {
    const n = nationBy(info.code); const ROUNDS = ['Group', 'Round of 16', 'Quarter-final', 'Semi-final', 'Final'];
    const short = { Group: 'Group', 'Round of 16': 'R16', 'Quarter-final': 'QF', 'Semi-final': 'SF', Final: 'Final' };
    const reached = ROUNDS.map(r => info.path.filter(m => m.round === r));
    const chips = ROUNDS.map((r, k) => h('span', { class: 'pp-chip', 'data-k': k }, short[r]));
    const line = h('small', { class: 'pp-line' }, 'Kick-off soon…');
    const el = h('div', { class: 'peer-panel' }, h('div', { class: 'pp-head' }, h('span', { class: 'flag' }, A.flag(n.code)), h('b', {}, `${peer.nm} · ${n.name}`)), h('div', { class: 'pp-road' }, chips, h('span', { class: 'pp-chip cup', 'data-k': 5 }, '🏆')), line);
    let shown = -1;
    const upTo = k => {
      for (let i = shown + 1; i <= Math.min(k, 5); i++) {
        shown = i;
        if (i === 5) { if (info.stage === 'Winners') { el.querySelector('[data-k="5"]').classList.add('on'); line.textContent = `${n.name} win the ${info.name}!`; el.classList.add('won'); } continue; }
        const ms = reached[i]; if (!ms.length) continue;
        const out = i === 0 ? !reached[1].length && info.stage === 'Group stage' : ms.some(m => m.r === 'L');
        chips[i].classList.add(out ? 'out' : 'on');
        const last = ms[ms.length - 1];
        line.textContent = i === 0 ? (out ? `Out in the group.` : `Through the group.`) : `${short[ROUNDS[i]]}: ${last.gf}–${last.ga} v ${nationBy(last.opp).name}${out ? ' · out' : ''}${last.r === '?' ? ' · into the final' : ''}`;
      }
    };
    return { el, upTo };
  }
  async function playTournaments(row) {
    const desk = $('#desk'); desk.classList.remove('dim');
    if (row.ntDnq) await showDnq(row.ntDnq);
    for (const t of row.tourneys || []) {
      const peer = tourneyPeer(row, t); const info = peer ? await tourneySync(peer, t, 'start') : null; const pp = info ? peerPanel(peer, info) : null;
      await playOneTournament(row, t, pp);
      if (pp) { pp.upTo(5); await wait(reduceMotion ? 200 : 1200); await tourneySync(peer, t, 'end'); }
    }
  }
  const ntGoalLine = t => (t.qual != null ? `🎟️ Qualified against the odds (${Math.round(t.qual * 100)}% chance). ` : '') + (t.target ? `🎯 Federation target: ${NT_GOAL[t.target]}.` : 'target' in t ? 'No target set. Do yourself proud.' : 'Your squad, your tournament.');
  const judgeEl = t => { const j = t.judge; const ico = { beat: '🌟', met: '✅', proud: '🌟', none: '🤝', warn: '⚠️', sacked: '🚪' }[j.k]; return h('p', { class: 'tour-judge ' + j.k }, h('span', {}, ico), h('span', {}, j.text)); };
  // Qualifying went wrong: the summer goes on without you.
  async function showDnq(q) {
    const nat = nationBy(q.code); const pc = Math.round(q.p * 100);
    $('#desk').replaceChildren(h('article', { class: 'memo memo-tour' },
      h('header', {}, h('span', { class: 'stamp' }, 'Qualifying'), h('small', {}, 'Age ' + q.age)),
      h('div', { class: 'memo-title' }, h('span', { class: 'flag huge' }, A.flag(q.code)), h('div', {}, h('h3', {}, `${nat.name} miss the ${q.name}`), h('p', { class: 'dtext' }, `Qualifying came down to the last games, and it went the wrong way. You had about a ${pc}% chance.`))),
      h('div', { class: 'tour-res' }, h('div', { class: 'verdict tour-bad' }, h('small', {}, q.name), h('b', {}, 'Did not qualify.')), q.judge ? judgeEl({ judge: q.judge }) : null)));
    if (S.mode !== 'simple' && !reduceMotion) slam('Out', 'bad');
    await wait(reduceMotion ? 300 : 2800);
  }
  async function playOneTournament(row, t, pp) {
    const desk = $('#desk');
    {
      const nat = nationBy(t.code); const world = t.name === 'World Cup';
      const list = h('ol', { class: 'tour' }); const res = h('div', { class: 'tour-res' });
      const finalNext = S.pending && S.pending.kind === 'final' && S.pending.final.type === 'world' && S.pending.final.nation === t.code && S.pending.final.name === t.name;
      const vsOnline = m => (m.online ? h('span', { class: 'tm-vs' }, '🎮 ' + m.online) : null);
      const matchRow = m => {
        const opp = nationBy(m.opp); const pending = m.r === '?';
        const verdict = pending ? 'Penalties' : m.pens ? (m.r === 'W' ? 'Won on pens' : 'Lost on pens') : { W: 'Win', D: 'Draw', L: 'Loss' }[m.r];
        return h('li', { class: 'tm ' + (pending ? 'q' : m.r.toLowerCase()) + (m.online ? ' online' : '') }, h('span', { class: 'tm-round' }, m.round), h('span', { class: 'flag' }, A.flag(t.code)), h('b', {}, pending ? 'vs' : `${m.gf}–${m.ga}`), h('span', { class: 'flag' }, A.flag(m.opp)), h('span', { class: 'tm-opp' }, opp.name, vsOnline(m)), h('em', {}, verdict));
      };
      const verdictOf = () => (t.stage === 'Winners' ? [world ? `${nat.name} are world champions!` : `${nat.name} win the ${t.name}!`, 'good'] : finalNext ? ['Into the final! Penalties will decide it.', 'gold'] : t.stage === 'Final' ? ['Beaten in the final.', 'bad'] : t.stage === 'Group stage' ? ['Out in the group stage.', 'bad'] : [`Out in the ${t.stage}.`, t.stage === 'Semi-final' ? '' : 'bad']);
      const verdictMsg = verdictOf();
      const ROUND_K = { Group: 0, 'Round of 16': 1, 'Quarter-final': 2, 'Semi-final': 3, Final: 4 };
      if (world) await playWorldCup(t, nat, matchRow, verdictMsg, finalNext, row, pp, ROUND_K, verdictOf);
      else {
        desk.replaceChildren(h('article', { class: 'memo memo-tour' },
          h('header', {}, h('span', { class: 'stamp' }, t.name), h('small', {}, 'Age ' + t.age)),
          h('div', { class: 'memo-title' }, h('span', { class: 'flag huge' }, A.flag(t.code)), h('div', {}, h('h3', {}, `${nat.name} at the ${t.name}`), h('p', { class: 'dtext' }, ntGoalLine(t)))),
          pp ? pp.el : null, list, res));
        for (const m of t.path) { list.append(matchRow(m)); if (pp) pp.upTo(ROUND_K[m.round] || 0); await wait(reduceMotion ? 40 : 420); }
        if (t.open) { await playKnockouts(row, t, nat, list, matchRow); Object.assign(verdictMsg, verdictOf()); }
        if (pp) { for (let k = 0; k <= 5; k++) { pp.upTo(k); await wait(reduceMotion ? 40 : 380); } }
        res.replaceChildren(h('div', { class: 'verdict tour-' + verdictMsg[1] }, h('small', {}, t.name), h('b', {}, verdictMsg[0])));
        if (t.stage === 'Winners') { confetti(); slam('Champions', 'gold'); } else if (finalNext) slam('Final!', 'gold');
        if (t.judge && !finalNext) res.append(judgeEl(t)); else if (row.tags.includes('ntout') && !finalNext && t === row.tourneys[row.tourneys.length - 1]) res.append(h('p', { class: 'tour-fired' }, `The ${nat.name} federation has let you go.`));
        await wait(reduceMotion ? 300 : t.judge ? 2600 : 1600);
      }
    }
  }
  // Out of the group: every knockout is yours to play, round by round, until you go out or lift the trophy.
  async function playKnockouts(row, t, nat, list, matchRow, onRound) {
    const games = []; const slot = h('div', { class: 'ko-slot' }); list.after(slot);
    for (const k of t.open.ko) {
      const m = await ntTieEl(slot, t, nat, k); games.push(m);
      slot.replaceChildren(); list.append(matchRow(m)); if (onRound) onRound(m);
      await wait(reduceMotion ? 60 : 500);
      if (m.r === 'L') break;
    }
    slot.remove(); settleTourney(row, t, games); save(); renderCard();
  }
  function ntTieEl(slot, t, nat, k) {
    return new Promise(done => {
      const opp = nationBy(k.opp); const st = ntTieSetup(t.open.my, k.q);
      const side = (n, away) => h('span', { class: 'race-side' + (away ? ' away' : '') }, ...(away ? [h('span', {}, n.name), h('span', { class: 'flag' }, A.flag(n.code))] : [h('span', { class: 'flag' }, A.flag(n.code)), h('span', {}, n.name)]));
      const sc = h('b', { class: 'race-sc' }, '0 – 0'); const clock = h('b', { class: 'race-clock' }, "0'"); const bar = h('i', { class: 'race-bar-fill' });
      const feed = h('ol', { class: 'race-feed' }); const pens = h('div', { class: 'ko-pens' });
      const gap = Math.round(t.open.my - k.q);
      const fav = gap >= 4 ? `You're the favourites (${Math.round(t.open.my)} v ${k.q}).` : gap <= -4 ? `They're the favourites (${Math.round(t.open.my)} v ${k.q}). Sitting deep can take it to penalties.` : `It's close (${Math.round(t.open.my)} v ${k.q}).`;
      const STANCES = [['hold', '🛡️', 'Sit deep', 'Hard to beat'], ['bal', '⚖️', 'Balanced', 'Play your game'], ['push', '⚔️', 'Go for it', 'More men forward'], ['all', '🔥', 'All-out attack', 'Everything forward']];
      let stance = 'bal'; let running = false; let over = false;
      const oddsB = h('b', {}, '–'); const oddsBar = h('i', {});
      const odds = h('div', { class: 'race-odds' }, h('small', {}, 'Chance to go through'), oddsB, h('span', { class: 'race-odds-bar' }, oddsBar));
      const showOdds = () => { const p = ntTieOdds(st, stance); const pc = Math.round(p * 100); oddsB.textContent = pc + '%'; oddsBar.style.width = pc + '%'; odds.className = 'race-odds ' + (p >= 0.5 ? 'good' : 'bad'); };
      const say = (txt, cls) => { [...feed.children].forEach(li => li.classList.remove('new')); feed.prepend(h('li', { class: cls + ' new' }, h('span', { class: 'rf-ico' }, { 'race-good': '⚽', 'race-bad': '⚽', 'race-tac': '📋' }[cls] || '⏱️'), h('b', {}, st.min + "'"), h('span', {}, txt))); while (feed.children.length > 4) feed.lastChild.remove(); };
      const btns = h('div', { class: 'race-stances', role: 'group', 'aria-label': 'Your approach' }, STANCES.map(([key, ico, label, hint]) => h('button', { type: 'button', class: 'race-st' + (key === stance ? ' on' : ''), 'data-k': key, 'aria-pressed': String(key === stance),
        onclick: () => { if (over) return; stance = key; [...btns.children].forEach(b => { b.classList.toggle('on', b.dataset.k === key); b.setAttribute('aria-pressed', String(b.dataset.k === key)); }); if (running) say(`You switch to: ${label}.`, 'race-tac'); showOdds(); } },
        h('span', { class: 'rs-ico' }, ico), h('b', {}, label), h('small', {}, hint))));
      const go = h('button', { type: 'button', class: 'btn race-go' }, '▶ Kick off');
      const box = h('div', { class: 'ko-tie' },
        h('div', { class: 'race-board' },
          h('div', { class: 'race-top' }, h('small', {}, `${t.name} · ${k.round}`), clock),
          h('div', { class: 'race-bar' }, bar, h('span', { class: 'race-ht' })),
          h('div', { class: 'race-match mine' }, h('small', { class: 'race-lbl' }, k.round === 'Final' ? 'The final' : 'Knockout'), h('div', { class: 'race-row' }, side(nat), sc, side(opp, true)))),
        h('p', { class: 'race-intro' }, fav + ' A draw goes to extra time, then penalties.'),
        h('small', { class: 'race-pick' }, 'Your approach · change it any time'), btns, odds, feed, pens, go);
      slot.replaceChildren(box); box.scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' }); showOdds();
      go.onclick = async () => {
        if (running) return; running = true; go.remove(); say('Kick-off.', '');
        const tick = reduceMotion ? 20 : 120;
        while (!ntTieDone(st)) {
          const g = ntTieStep(st, stance);
          clock.textContent = st.min + "'"; bar.style.width = Math.min(100, st.min / (st.min > 90 ? 120 : 90) * 100) + '%';
          g.forEach(x => say(x === 0 ? `GOAL! ${nat.name} score. ${st.g[0]}–${st.g[1]}` : `${opp.name} score. ${st.g[0]}–${st.g[1]}`, x === 0 ? 'race-good' : 'race-bad'));
          sc.textContent = `${st.g[0]} – ${st.g[1]}`; if (g.length) { sc.classList.remove('pop'); void sc.offsetWidth; sc.classList.add('pop'); }
          if (g.length || st.min % 5 === 0) showOdds();
          if (st.min === 45) say('Half-time.', '');
          if (st.min === 90 && st.g[0] === st.g[1]) { say('Level after 90. Extra time.', 'race-tac'); await wait(reduceMotion ? 100 : 900); }
          if (st.min >= 80) clock.classList.add('late');
          await wait(g.length ? tick * 6 : tick);
        }
        over = true; [...btns.children].forEach(b => { b.disabled = true; });
        let so = null;
        if (st.g[0] === st.g[1]) {
          clock.textContent = 'Pens'; odds.remove(); so = ntShootout(st.e); say('Still level. Penalties.', 'race-tac');
          const row1 = h('div', { class: 'ko-pen-row' }, h('span', { class: 'flag' }, A.flag(nat.code))); const row2 = h('div', { class: 'ko-pen-row' }, h('span', { class: 'flag' }, A.flag(opp.code)));
          pens.replaceChildren(row1, row2);
          for (let i = 0; i < so.me.length; i++) {
            row1.append(h('i', { class: so.me[i] ? 'in' : 'miss' }, so.me[i] ? '●' : '✕')); await wait(reduceMotion ? 60 : 650);
            row2.append(h('i', { class: so.th[i] ? 'in' : 'miss' }, so.th[i] ? '●' : '✕')); await wait(reduceMotion ? 60 : 650);
          }
        } else { clock.textContent = st.min > 90 ? 'AET' : 'FT'; odds.remove(); }
        const res = ntTieResult(st, so); const won = res.r === 'W';
        const msg = won ? (k.round === 'Final' ? `${nat.name} win the ${t.name}!` : `Through! ${nat.name} beat ${opp.name}${so ? ' on penalties' : ''}.`) : `${opp.name} knock you out${so ? ' on penalties' : ''}.`;
        box.append(h('div', { class: 'verdict so-result ' + (won ? 'good' : 'bad') }, h('small', {}, k.round), h('b', {}, msg)));
        if (won && k.round !== 'Final') confetti(30);
        box.append(h('button', { type: 'button', class: 'btn race-go', onclick: () => done({ round: k.round, opp: k.opp, ...res }) }, won && k.round !== 'Final' ? 'Next round →' : 'Continue'));
      };
    });
  }
  // The World Cup gets its own stage: the host, the draw, a group table, and the road to the final.
  async function playWorldCup(t, nat, matchRow, verdictMsg, finalNext, row, pp, ROUND_K, verdictOf) {
    const desk = $('#desk'); const step = ms => wait(reduceMotion ? 40 : ms);
    const host = t.host ? nationBy(t.host) : null; const grp = t.group || 'A';
    const groupMs = t.path.filter(m => m.round === 'Group'); const ko = t.path.filter(m => m.round !== 'Group');
    const ROAD = ['Round of 16', 'Quarter-final', 'Semi-final', 'Final'];
    const road = h('div', { class: 'wc-road' }, ROAD.map(r => h('span', { class: 'wc-stop', 'data-r': r }, { 'Round of 16': 'R16', 'Quarter-final': 'QF', 'Semi-final': 'SF', Final: 'Final' }[r])), h('span', { class: 'wc-stop cup', 'data-r': 'Winners', html: A.trophySvg({ type: 'world', name: 'World Cup' }, 18) }));
    const draw = h('div', { class: 'wc-draw' }); const stage = h('div', { class: 'wc-body' }); const res = h('div', { class: 'tour-res' });
    const memo = h('article', { class: 'memo memo-tour wc' },
      h('div', { class: 'wc-glow', 'aria-hidden': 'true' }),
      h('header', {}, h('span', { class: 'stamp' }, 'World Cup'), h('small', {}, host ? `Hosted by ${host.name} · age ${t.age}` : 'Age ' + t.age)),
      h('div', { class: 'wc-hero' }, h('div', { class: 'wc-trophy', html: A.trophySvg({ type: 'world', name: 'World Cup' }, 72) }),
        h('div', {}, h('small', { class: 'wc-kicker' }, host ? `${A.flag(host.code)} ${host.name}` : 'The world is watching'), h('h3', {}, `${nat.name} at the World Cup`), h('p', { class: 'dtext' }, 'Every four years, the whole world stops. This time it stops for your team.'), h('p', { class: 'tour-goal' }, ntGoalLine(t)))),
      pp ? pp.el : null, draw, road, stage, res);
    desk.replaceChildren(memo); memo.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' });
    // The draw: your group fills in one ball at a time.
    draw.append(h('small', { class: 'wc-label' }, `The draw · Group ${grp}`));
    const teams = [t.code, ...groupMs.map(m => m.opp)];
    for (const code of teams) { draw.append(h('span', { class: 'wc-ball' + (code === t.code ? ' me' : '') }, h('span', { class: 'flag' }, A.flag(code)), h('b', {}, nationBy(code).name))); await step(380); }
    await step(500);
    // Group stage: three games, then the table.
    const glist = h('ol', { class: 'tour' }); stage.append(h('small', { class: 'wc-label' }, `Group ${grp}`), glist);
    for (const m of groupMs) { glist.append(matchRow(m)); await step(520); }
    stage.append(wcGroupTable(t, groupMs, ko.length > 0 || !!t.open)); if (pp) pp.upTo(0); await step(900);
    // The knockouts: the road to the final lights up as you go.
    if (t.open) {
      const klist = h('ol', { class: 'tour' }); stage.append(h('small', { class: 'wc-label' }, 'Knockouts'), klist);
      await playKnockouts(row, t, nat, klist, matchRow, m => { const stop = road.querySelector(`[data-r="${m.round}"]`); if (stop) stop.classList.add('on', ...(m.r === 'L' ? ['out'] : [])); });
      Object.assign(verdictMsg, verdictOf());
    } else if (ko.length) {
      const klist = h('ol', { class: 'tour' }); stage.append(h('small', { class: 'wc-label' }, 'Knockouts'), klist);
      for (const m of ko) {
        const stop = road.querySelector(`[data-r="${m.round}"]`); if (stop) stop.classList.add('on');
        klist.append(matchRow(m)); if (pp) pp.upTo(ROUND_K[m.round]); if (m.r === 'L') { if (stop) stop.classList.add('out'); }
        await step(m.round === 'Final' ? 900 : 650);
      }
    }
    if (pp) { for (let k = 0; k <= 4; k++) { pp.upTo(k); await step(450); } }
    if (t.stage === 'Winners') road.querySelector('[data-r="Winners"]').classList.add('on');
    res.replaceChildren(h('div', { class: 'verdict tour-' + verdictMsg[1] }, h('small', {}, 'World Cup'), h('b', {}, verdictMsg[0])));
    if (t.stage === 'Winners') { memo.classList.add('champions'); confetti(160); slam('World champions', 'gold'); } else if (finalNext) slam('World Cup final!', 'gold');
    if (t.judge && !finalNext) res.append(judgeEl(t)); else if (row.tags.includes('ntout') && !finalNext && t === row.tourneys[row.tourneys.length - 1]) res.append(h('p', { class: 'tour-fired' }, `The ${nat.name} federation has let you go.`));
    await wait(reduceMotion ? 300 : t.judge ? 3000 : 2400);
  }
  // A group table that agrees with your results: through means top two.
  function wcGroupTable(t, groupMs, through) {
    const pts = r => (r === 'W' ? 3 : r === 'D' ? 1 : 0);
    const inv = { W: 'L', L: 'W', D: 'D' };
    let rows = null, last = [];
    for (let tries = 0; tries < 60 && !rows; tries++) {
      const T = { [t.code]: { code: t.code, P: 3, pts: 0, gd: 0, me: true } }; groupMs.forEach(m => { T[m.opp] = { code: m.opp, P: 3, pts: 0, gd: 0 }; });
      groupMs.forEach(m => { T[t.code].pts += pts(m.r); T[t.code].gd += m.gf - m.ga; T[m.opp].pts += pts(inv[m.r]); T[m.opp].gd += m.ga - m.gf; });
      const o = groupMs.map(m => m.opp);
      for (let i = 0; i < o.length; i++) for (let j = i + 1; j < o.length; j++) { const r = pick(['W', 'W', 'D', 'L', 'L']); const g = r === 'D' ? 0 : 1 + Math.floor(rnd() * 2); T[o[i]].pts += pts(r); T[o[j]].pts += pts(inv[r]); T[o[i]].gd += r === 'W' ? g : r === 'L' ? -g : 0; T[o[j]].gd -= r === 'W' ? g : r === 'L' ? -g : 0; }
      const list = Object.values(T).sort((a, b) => b.pts - a.pts || b.gd - a.gd);
      const pos = list.findIndex(x => x.me); last = list;
      if (through ? pos <= 1 : pos >= 2) rows = list;
    }
    if (!rows) { const me = last.find(x => x.me); rows = last.filter(x => !x.me); rows.splice(through ? 1 : 2, 0, me); } // a tie-break the other way
    return h('div', { class: 'wc-table' }, h('div', { class: 'wc-tr head' }, h('span', {}, '#'), h('span', {}, 'Team'), h('span', {}, 'P'), h('span', {}, 'GD'), h('span', {}, 'Pts')),
      rows.map((x, i) => h('div', { class: 'wc-tr' + (x.me ? ' me' : '') + (i < 2 ? ' q' : '') }, h('span', {}, i + 1), h('span', { class: 'wc-tn' }, h('span', { class: 'flag' }, A.flag(x.code)), nationBy(x.code).name), h('span', {}, x.P), h('span', {}, (x.gd > 0 ? '+' : '') + x.gd), h('b', {}, x.pts))));
  }

  // ---------- Play-off bracket ----------
  // The play-offs are decided in the season; here they are played out leg by leg on a knockout bracket.
  async function playPlayoffs(row) {
    const desk = $('#desk');
    for (const t of row.table) {
      const po = t.playoff; if (!po) continue;
      desk.classList.remove('dim');
      const c = club(row.clubId); const fromPrev = new Set();
      po.rounds.forEach((r, k) => { if (k) po.rounds[k - 1].ties.forEach(x => fromPrev.add(k + ':' + x[x.w].name)); });
      const status = h('div', { class: 'po-status' }, `Finished ${ordinal(po.rank)}. ${po.rounds.length > 1 ? 'Win the bracket to go up.' : 'One tie for promotion.'}`);
      const slot = (team, k) => {
        const hidden = fromPrev.has(k + ':' + team.name);
        const el = h('div', { class: 'po-team' + (team.me ? ' me' : '') + (hidden ? ' tbd' : '') },
          h('span', { class: 'po-crest' }, hidden ? h('span', { class: 'po-q' }, '?') : shield(team, 20)),
          h('span', { class: 'po-name' }, hidden ? 'Winner' : team.name, !hidden ? h('small', {}, team.up ? '16th, top flight' : ordinal(team.pos)) : null),
          h('span', { class: 'po-legs' }), h('b', { class: 'po-agg' }));
        el._team = team; return el;
      };
      const cols = po.rounds.map((r, k) => h('div', { class: 'po-round' }, h('small', { class: 'po-rname' }, r.name),
        ...r.ties.map(tie => { const box = h('div', { class: 'po-tie' + (tie.a.me || tie.b.me ? ' mine' : '') }, slot(tie.a, k), slot(tie.b, k), h('em', { class: 'po-note' })); box._tie = tie; return box; })));
      const bracket = h('div', { class: 'po-bracket', style: `--rounds:${cols.length}` }, cols);
      const res = h('div', { class: 'po-res' });
      desk.replaceChildren(h('article', { class: 'memo memo-po', style: `--club:${c.p};--club2:${c.s}` },
        h('header', {}, h('span', { class: 'stamp' }, 'Play-offs'), h('small', {}, `${t.league} · age ${t.age}`)),
        h('div', { class: 'memo-title' }, shield(c, 40), h('div', {}, h('h3', {}, po.name), h('p', { class: 'dtext' }, po.trophy ? `Win the final and lift the trophy. ${c.name} are in it.` : `Promotion is on the line for ${c.name}.`))),
        status, bracket, res));
      await wait(900);
      let out = false;
      for (let k = 0; k < cols.length; k++) {
        for (const box of [...cols[k].querySelectorAll('.po-tie')]) {
          const tie = box._tie; const [ea, eb] = box.querySelectorAll('.po-team'); const mine = tie.a.me || tie.b.me;
          // Reveal teams that came through the previous round.
          [ea, eb].forEach(el => { if (el.classList.contains('tbd')) { el.classList.remove('tbd'); el.querySelector('.po-crest').replaceChildren(shield(el._team, 20)); el.querySelector('.po-name').replaceChildren(el._team.name, h('small', {}, el._team.up ? '16th, top flight' : ordinal(el._team.pos))); el.classList.add('arrive'); } });
          box.classList.add('live'); const pace = mine && !out ? 1150 : 380;
          for (let l = 0; l < tie.legs.length; l++) {
            const [x, y] = tie.legs[l]; const legName = tie.legs.length === 2 ? (l ? 'second leg' : 'first leg') : po.rounds[k].name === 'Final' && po.trophy ? 'at Wembley' : '';
            if (mine && !out) status.textContent = `${po.rounds[k].name}${legName ? ', ' + legName : ''}: ${l === 0 && tie.legs.length === 2 ? tie.b.name + ' v ' + tie.a.name : tie.a.name + ' v ' + tie.b.name}…`;
            await wait(pace * 0.6);
            ea.querySelector('.po-legs').append(h('i', { class: 'pop' }, String(x))); eb.querySelector('.po-legs').append(h('i', { class: 'pop' }, String(y)));
            if (mine && !out) status.textContent = `${po.rounds[k].name}${legName ? ', ' + legName : ''}: ${tie.a.name} ${x}–${y} ${tie.b.name}`;
            await wait(pace);
          }
          const ga = tie.legs.reduce((a, l) => a + l[0], 0), gb = tie.legs.reduce((a, l) => a + l[1], 0);
          if (tie.legs.length === 2) { ea.querySelector('.po-agg').textContent = ga; eb.querySelector('.po-agg').textContent = gb; }
          box.querySelector('.po-note').textContent = tie.pens ? `${tie[tie.w].short} win on penalties` : tie.seed ? `${tie[tie.w].short} through as higher seed` : tie.legs.length === 2 ? `${ga}–${gb} on aggregate` : '';
          const [win, lose] = tie.w === 'a' ? [ea, eb] : [eb, ea];
          win.classList.add('win'); lose.classList.add('out'); box.classList.remove('live');
          if (mine && !out) {
            if (lose._team.me) { out = true; status.textContent = `Out in the ${po.rounds[k].name.toLowerCase()}. So close.`; await wait(900); }
            else { status.textContent = k === cols.length - 1 ? 'Full time!' : `Through! ${po.rounds[k + 1].name} next.`; await wait(700); }
          }
        }
      }
      const finalRound = po.rounds[po.rounds.length - 1].name;
      if (po.won) {
        res.replaceChildren(h('div', { class: 'verdict po-good' }, po.trophy ? h('span', { class: 'po-trophy', html: A.trophySvg({ type: 'playoff', name: po.trophy }, 34) }) : null, h('div', {}, h('small', {}, po.name), h('b', {}, `${c.name} are promoted through the play-offs!`))));
        confetti(); slam(po.trophy ? 'Play-off winners' : 'Promoted', 'gold');
      } else res.replaceChildren(h('div', { class: 'verdict po-bad' }, h('div', {}, h('small', {}, po.name), h('b', {}, po.reached >= po.rounds.length ? `Beaten in the ${finalRound.toLowerCase()}. Another season down here.` : 'Knocked out. Another season down here.'))));
      await wait(2000);
    }
    desk.classList.add('dim');
  }

  // ---------- Team panel ----------
  function teamEl(c) {
    const ur = unitRatings(c); const sb = shapeBonus(c); const [fl, fc] = fitLabel(fitOf(c));
    const tone = v => (v > 0.3 ? 'good' : v < -0.3 ? 'bad' : '');
    return h('div', { class: 'team' },
      h('div', { class: 'team-head' }, h('small', {}, 'Your squad'), h('b', {}, `${Math.round(c.q)}`), h('span', { class: 'muted' }, 'overall')),
      h('div', { class: 'units' }, ur.map(u => h('div', { class: 'unit' }, h('div', { class: 'unit-top' }, h('small', {}, u.k.toUpperCase()), h('b', {}, String(u.v))), h('div', { class: 'ubar' }, h('i', { style: `width:${clamp((u.v - 30) / 69 * 100, 4, 100)}%` }))))),
      h('div', { class: 'team-tags' },
        (() => { const last = S.rows.slice(0, revealing ? -1 : undefined).reverse().find(x => x.clubId === c.id && x.table && x.table.length); const t = last && last.table[last.table.length - 1]; return t ? h('span', { class: 'tchip', title: 'Your latest league finish here' }, 'Last ', h('b', {}, `${ordinal(t.pos)}${t.grade ? ' · ' + t.grade : ''}`)) : null; })(),
        h('span', { class: 'tchip ' + tone(formNow()), 'data-tip': ntDuty() ? `Form from recent events and team talks, minus ${BAL.ntForm} for running a national team on the side.` : 'Form from recent events and team talks. It counts in the next stretch of seasons.' }, 'Form ', h('b', {}, (formNow() > 0 ? '+' : '') + formNow()), ntDuty() ? h('small', {}, ' 🌍') : null),
        h('span', { class: 'tchip ' + fc, title: 'How well your style of play suits this squad' }, 'Style ', h('b', {}, fl)),
        h('span', { class: 'tchip ' + tone(sb), title: 'How well your formation uses the squad’s strongest unit' }, 'Shape ', h('b', {}, (sb >= 0 ? '+' : '') + sb.toFixed(1)))));
  }

  // ---------- Scenes (simple cartoon frames for big moments) ----------
  const place = (svg, x, y, w, hh) => svg.replace(/<svg([^>]*)>/, (m, attrs) => `<svg${attrs.replace(/\s(width|height)="[^"]*"/g, '')} x="${x}" y="${y}" width="${w}" height="${hh}">`);
  // A full cartoon figure of your manager: feet at (x, y), about 150 units tall before scaling.
  function figureSvg(x, y, sc, o = {}) {
    const L = D.LOOK, lk = { ...(o.look || S.mgr.look), ...(o.mood ? { mood: o.mood } : {}) }; const skin = L.skin[lk.skin], oc = L.outfitColor[lk.outfitColor]; const outfit = L.outfit[lk.outfit];
    const light = lum(oc) > 0.5; const trim = light ? '#111827' : '#f8fafc';
    const sleeve = outfit === 'Gilet' ? '#e5e7eb' : oc; const pose = o.pose || 'down';
    const arm = (side, up) => { const sx = side * 21; return up
      ? `<path d="M${sx} -100 L${sx + side * 12} -146" stroke="${sleeve}" stroke-width="11" stroke-linecap="round"/><circle cx="${sx + side * 12}" cy="-150" r="6" fill="${skin}"/>`
      : `<path d="M${sx} -100 L${sx + side * 6} -60" stroke="${sleeve}" stroke-width="11" stroke-linecap="round"/><circle cx="${sx + side * 6}" cy="-56" r="6" fill="${skin}"/>`; };
    const arms = pose === 'up' ? arm(-1, true) + arm(1, true) : pose === 'one' ? arm(-1, false) + arm(1, true)
      : pose === 'box' ? `<path d="M-21 -100 L-16 -70 L-2 -66" stroke="${sleeve}" stroke-width="11" stroke-linecap="round" fill="none"/><path d="M21 -100 L16 -70 L2 -66" stroke="${sleeve}" stroke-width="11" stroke-linecap="round" fill="none"/>` : arm(-1, false) + arm(1, false);
    const torso = 'M-24 -100 C-25 -78 -22 -60 -18 -50 L18 -50 C22 -60 25 -78 24 -100 C16 -106 -16 -106 -24 -100z';
    let body;
    if (outfit === 'Suit & tie') body = `<path d="${torso}" fill="${oc}"/><path d="M-7 -104 L0 -90 L7 -104z" fill="#f8fafc"/><path d="M-2 -100 L2 -100 L3 -74 L0 -70 L-3 -74z" fill="${o.tie || (light ? '#1e3a8a' : '#b91c1c')}"/><path d="M-8 -103 L0 -84 M8 -103 L0 -84" stroke="${trim}" stroke-width="1.4" opacity=".5"/>`;
    else if (outfit === 'Tracksuit') body = `<path d="${torso}" fill="${oc}"/><path d="M0 -104 V-50" stroke="${trim}" stroke-width="1.6" opacity=".8"/><path d="M-22 -96 L-20 -56 M22 -96 L20 -56" stroke="${trim}" stroke-width="2.4"/><path d="M-8 -104 Q0 -98 8 -104" stroke="${trim}" stroke-width="2.4" fill="none"/>`;
    else if (outfit === 'Long coat') body = `<path d="M-25 -100 C-27 -70 -26 -40 -24 -22 L24 -22 C26 -40 27 -70 25 -100 C16 -106 -16 -106 -25 -100z" fill="${oc}"/><path d="M-8 -104 L0 -92 L8 -104 L5 -86 L0 -90 L-5 -86z" fill="${light ? '#cbd5e1' : '#334155'}"/><path d="M-6 -96 Q0 -92 6 -96 L6 -90 Q0 -86 -6 -90z" fill="#c2410c"/><path d="M0 -88 V-22" stroke="#0004" stroke-width="1.5"/>`;
    else if (outfit === 'Gilet') body = `<path d="${torso}" fill="#e5e7eb"/><path d="M-22 -98 L-4 -100 L0 -50 L-18 -50z M22 -98 L4 -100 L0 -50 L18 -50z" fill="${oc}"/><path d="M-20 -84 H-3 M-19 -70 H-2 M3 -84 H20 M2 -70 H19" stroke="${trim}" stroke-width="1.2" opacity=".5"/>`;
    else body = `<path d="M-16 -104 Q0 -116 16 -104 Q0 -108 -16 -104z" fill="${oc}"/><path d="${torso}" fill="${oc}"/><path d="M-4 -100 v12 M4 -100 v12" stroke="${trim}" stroke-width="1.6"/><path d="M-14 -66 H14 V-54 H-14z" fill="#0002"/>`;
    const head = place(portraitSvg(lk, 'none', true), -23, -153, 46, 53);
    if (o.seated) return `<g transform="translate(${x} ${y}) scale(${sc})">
      <ellipse cx="0" cy="2" rx="34" ry="5" fill="#000" opacity=".3"/>
      <rect x="-30" y="-112" width="60" height="70" rx="8" fill="${o.chair || '#1f2937'}"/><rect x="-32" y="-46" width="64" height="12" rx="4" fill="${o.chair || '#1f2937'}"/><path d="M-26 -34 V0 M26 -34 V0" stroke="#111827" stroke-width="4"/>
      <g transform="translate(0 26)">${body}${arms}${head}</g>
      <path d="M-13 -30 Q-18 -26 -17 -18 L-15 -4 M13 -30 Q18 -26 17 -18 L15 -4" stroke="#0f172a" stroke-width="12" stroke-linecap="round" fill="none"/>
      <ellipse cx="-16" cy="-2" rx="9" ry="4" fill="#020617"/><ellipse cx="16" cy="-2" rx="9" ry="4" fill="#020617"/>${o.extra || ''}
    </g>`;
    return `<g transform="translate(${x} ${y}) scale(${sc})">
      <ellipse cx="0" cy="2" rx="26" ry="5" fill="#000" opacity=".25"/>
      <path d="M-13 -55 L-12 -4 M13 -55 L12 -4" stroke="#0f172a" stroke-width="11" stroke-linecap="round"/>
      <ellipse cx="-13" cy="-2" rx="9" ry="4" fill="#020617"/><ellipse cx="13" cy="-2" rx="9" ry="4" fill="#020617"/>
      ${body}${arms}${head}${o.extra || ''}
    </g>`;
  }
  function sceneSvg(kind, o) {
    const p = o.p || '#2563eb', s2 = o.s || '#ffffff'; const n = o.n || 0; const lightBg = lum(p) > 0.6;
    const grad = (id, a, b, vert = true) => `<linearGradient id="${id}${n}" x1="0" y1="0" x2="${vert ? 0 : 1}" y2="${vert ? 1 : 0}"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
    let body = '';
    if (kind === 'signing') {
      const crest = o.clubId ? shieldSvg(club(o.clubId)) : null;
      let wall = '';
      for (let r = 0; r < 4; r++) for (let k = 0; k < 10; k++) { const cx = 18 + k * 66 + (r % 2) * 33, cy = 14 + r * 44; wall += crest ? place(crest, cx, cy, 24, 28) : ''; wall += `<text x="${cx + 44}" y="${cy + 20}" font-size="8" font-weight="900" fill="${lightBg ? '#0f172a' : '#ffffff'}" opacity=".35" font-family="system-ui" text-anchor="middle">${o.short || ''}</text>`; }
      const scarf = `<path d="M-46 -158 L46 -158 L46 -146 L-46 -146z" fill="${p}" stroke="${s2}" stroke-width="2"/>${[-36, -18, 0, 18, 36].map(x2 => `<rect x="${x2 - 4}" y="-158" width="8" height="12" fill="${s2}"/>`).join('')}<path d="M-46 -158 l-6 22 M-46 -146 l-4 18 M46 -158 l6 22 M46 -146 l4 18" stroke="${p}" stroke-width="3"/>`;
      body = `<defs>${grad('wall', p, lightBg ? '#cbd5e1' : '#0f172a')}<radialGradient id="flash${n}"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
        <rect width="640" height="260" fill="url(#wall${n})"/>${wall}
        ${figureSvg(320, 232, 1.15, { pose: 'up', tie: p, extra: scarf })}
        <rect x="150" y="190" width="340" height="70" rx="6" fill="${p}" stroke="${s2}" stroke-width="3"/>${crest ? place(crest, 302, 200, 36, 42) : ''}
        <g fill="#111827">${[230, 260, 380, 410].map(x2 => `<rect x="${x2 - 2}" y="168" width="4" height="24"/><rect x="${x2 - 6}" y="160" width="12" height="14" rx="6"/>`).join('')}</g>
        <circle class="flash" cx="80" cy="70" r="46" fill="url(#flash${n})"/><circle class="flash f2" cx="560" cy="50" r="40" fill="url(#flash${n})"/><circle class="flash f3" cx="600" cy="150" r="30" fill="url(#flash${n})"/>`;
    } else if (kind === 'parade') {
      let sky = ''; for (let k = 0; k < 14; k++) { const bx = k * 48, bh = 50 + ((k * 37) % 70); sky += `<rect x="${bx}" y="${170 - bh}" width="42" height="${bh}" fill="#1e293b"/>`; for (let w = 0; w < bh / 16 - 1; w++) sky += `<rect x="${bx + 8}" y="${178 - bh + w * 16}" width="6" height="6" fill="#fde68a" opacity="${(k + w) % 3 ? 0.75 : 0.2}"/><rect x="${bx + 26}" y="${178 - bh + w * 16}" width="6" height="6" fill="#fde68a" opacity="${(k * w) % 2 ? 0.7 : 0.25}"/>`; }
      let crowd = ''; for (let k = 0; k < 34; k++) { const cx = 4 + k * 19, cy = 246 - (k % 3) * 5, col = ['#0f172a', '#111827', '#1f2937'][k % 3]; crowd += `<circle cx="${cx}" cy="${cy - 18}" r="7" fill="${col}"/><path d="M${cx - 9} ${cy + 14} C${cx - 9} ${cy - 6} ${cx + 9} ${cy - 6} ${cx + 9} ${cy + 14}z" fill="${col}"/>${k % 2 ? `<path d="M${cx + 5} ${cy - 6} l6 -16" stroke="${col}" stroke-width="4" stroke-linecap="round"/>` : `<path d="M${cx - 9} ${cy - 4} l-4 -10 l20 0" stroke="${k % 4 ? p : s2}" stroke-width="3" fill="none"/>`}`; }
      let tape = ''; for (let k = 0; k < 46; k++) tape += `<rect class="tick t${k % 4}" x="${(k * 41) % 640}" y="${-10 - (k * 23) % 120}" width="5" height="11" fill="${[p, s2, '#fcd34d', '#f8fafc'][k % 4]}" transform="rotate(${k * 29} ${(k * 41) % 640} 0)"/>`;
      const cup = o.trophy ? place(A.trophySvg(o.trophy, 60), 288, 14, 64, 77) : '';
      body = `<defs>${grad('sky', '#312e81', '#f97316')}<radialGradient id="smoke${n}"><stop offset="0" stop-color="${p}" stop-opacity=".7"/><stop offset="1" stop-color="${p}" stop-opacity="0"/></radialGradient></defs>
        <rect width="640" height="260" fill="url(#sky${n})"/><circle cx="520" cy="70" r="26" fill="#fde68a" opacity=".85"/>${sky}
        <circle cx="90" cy="150" r="70" fill="url(#smoke${n})"/><circle cx="560" cy="160" r="70" fill="url(#smoke${n})"/>
        <rect y="200" width="640" height="60" fill="#111827"/>
        <g><rect x="160" y="132" width="320" height="76" rx="14" fill="${p}" stroke="${s2}" stroke-width="4"/>${[180, 236, 292, 348, 404].map(x2 => `<rect x="${x2}" y="146" width="44" height="26" rx="5" fill="#0f172a" opacity=".6"/>`).join('')}<text x="320" y="196" text-anchor="middle" font-size="15" font-weight="900" fill="${lightBg ? '#0f172a' : '#ffffff'}" font-family="system-ui" letter-spacing="2">CHAMPIONS</text><path d="M160 132h320" stroke="${s2}" stroke-width="6"/><circle cx="210" cy="210" r="16" fill="#020617"/><circle cx="430" cy="210" r="16" fill="#020617"/><circle cx="210" cy="210" r="6" fill="#64748b"/><circle cx="430" cy="210" r="6" fill="#64748b"/></g>
        ${figureSvg(320, 134, 0.62, { pose: 'up', tie: p })}${cup}${tape}${crowd}`;
    } else if (kind === 'ceremony') {
      const medal = place(A.medalSvg(o.kind === 'world' ? 'world' : 'league', 34), 336, 108, 30, 36);
      let spark = ''; for (let k = 0; k < 22; k++) spark += `<circle class="spark s${k % 3}" cx="${(k * 67) % 600 + 20}" cy="${(k * 31) % 150 + 10}" r="${1.5 + (k % 3)}" fill="#fde68a"/>`;
      body = `<defs>${grad('stage', '#1e1b4b', '#0f0a2e')}${grad('gold', '#fde68a', '#b45309', false)}<linearGradient id="beam${n}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff7d6" stop-opacity=".55"/><stop offset="1" stop-color="#fff7d6" stop-opacity="0"/></linearGradient></defs>
        <rect width="640" height="260" fill="url(#stage${n})"/>
        <rect x="190" y="26" width="260" height="44" rx="8" fill="url(#gold${n})"/><text x="320" y="55" text-anchor="middle" font-size="17" font-weight="900" fill="#1c1917" font-family="system-ui" letter-spacing="1.5">${(o.label || 'MANAGER OF THE YEAR').toUpperCase().slice(0, 30)}</text>
        <path d="M0 0 C40 60 30 180 60 260 L0 260z M640 0 C600 60 610 180 580 260 L640 260z" fill="#7f1d1d"/><path d="M20 0 C50 80 40 170 70 260 M620 0 C590 80 600 170 570 260" stroke="#450a0a" stroke-width="6" fill="none"/>
        <path class="beam" d="M280 0 L360 0 L440 260 L200 260z" fill="url(#beam${n})"/>
        <rect y="214" width="640" height="46" fill="#2e1065"/><rect x="250" y="200" width="140" height="18" rx="4" fill="#4c1d95"/>
        ${figureSvg(320, 204, 0.95, { pose: 'one', tie: '#7c3aed' })}${medal}${spark}`;
    } else if (kind.startsWith('rival')) {
      // You and your rival. Shared set pieces first, then one branch per moment.
      const R = S.rival || {}; const rl = R.look || randomLook(); const nm = (R.name || 'Rival').split(' ')[0];
      const hisTie = R.brother ? '#dc2626' : '#475569';
      const mine = o.clubId ? club(o.clubId) : null; const theirs = o.other ? club(o.other) : null;
      const mp = mine ? mine.p : p, ms = mine ? mine.s : s2, tp = theirs ? theirs.p : '#7f1d1d', ts = theirs ? theirs.s : '#fca5a5';
      const txt = (x, y, t, size, fill, extra = '') => `<text x="${x}" y="${y}" font-size="${size}" font-weight="900" fill="${fill}" font-family="system-ui" ${extra}>${t}</text>`;
      const tag = (x, y, t, bad) => `<g><rect x="${x - 44}" y="${y + 5}" width="88" height="19" rx="9.5" fill="${bad ? '#7f1d1d' : '#0f172a'}" opacity=".92" stroke="${bad ? '#fca5a5' : '#94a3b8'}" stroke-opacity=".5"/>${txt(x, y + 18.5, t.toUpperCase().slice(0, 12), 11, '#fff', 'text-anchor="middle" letter-spacing=".5"')}</g>`;
      const vig = `<radialGradient id="vg${n}" cx=".5" cy=".45" r=".72"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".6"/></radialGradient>`;
      const flashAt = (x, y, f = 0) => `<g class="flash f${f}"><circle cx="${x}" cy="${y}" r="24" fill="#fff" fill-opacity=".2"/><circle cx="${x}" cy="${y}" r="6" fill="#fff"/></g>`;
      const vigRect = `<rect width="640" height="260" fill="url(#vg${n})" pointer-events="none"/>`;
      const glow = (id, col, op = 0.5) => `<radialGradient id="${id}${n}"><stop offset="0" stop-color="${col}" stop-opacity="${op}"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></radialGradient>`;
      const pad = '<rect x="-14" y="-73" width="28" height="13" rx="6.5" fill="#111827"/><circle cx="-7" cy="-66.5" r="2.4" fill="#22d3ee"/><circle cx="7" cy="-66.5" r="2.4" fill="#f43f5e"/>';
      const phones = '<path d="M-24 -126 Q0 -166 24 -126" stroke="#111827" stroke-width="4.5" fill="none"/><rect x="-29" y="-133" width="9" height="15" rx="4" fill="#111827"/><rect x="20" y="-133" width="9" height="15" rx="4" fill="#111827"/><path d="M-25 -120 Q-24 -104 -10 -102" stroke="#111827" stroke-width="2.4" fill="none"/><circle cx="-9" cy="-102" r="2.6" fill="#ef4444"/>';
      const you = (x, y, sc, o2 = {}) => figureSvg(x, y, sc, { tie: p, ...o2 }) + tag(x, y - 30, 'You');
      const him = (x, y, sc, o2 = {}) => figureSvg(x, y, sc, { look: rl, tie: hisTie, ...o2 }) + tag(x, y - 30, nm, true);
      // Seen from behind: shoulders, neck, ears and hair. (x, y) is the bottom of the shoulders.
      const backSeat = (x, y, sc, lk, o2 = {}) => {
        const L = D.LOOK; const skin = L.skin[lk.skin], hc = L.hairColor[lk.hairColor], oc = L.outfitColor[lk.outfitColor]; const hair = L.hair[lk.hair];
        const cap = hair === 'Bald' ? `<path d="M-9 -76 Q0 -80 9 -76" stroke="#fff" stroke-opacity=".35" stroke-width="2.4" fill="none" stroke-linecap="round"/>`
          : hair === 'Buzz' ? `<path d="M-17.5 -58 Q-18.5 -82 0 -82 Q18.5 -82 17.5 -58 Q0 -51 -17.5 -58z" fill="${hc}" opacity=".85"/>`
          : hair === 'Long' ? `<path d="M-19 -60 Q-21 -85 0 -85 Q21 -85 19 -60 L22 -36 Q0 -30 -22 -36z" fill="${hc}"/>`
          : hair === 'Curly' ? `<g fill="${hc}">${[[-13, -70], [-6, -78], [4, -79], [12, -71], [-15, -59], [15, -59], [0, -66], [-8, -60], [8, -60]].map(([cx, cy]) => `<circle cx="${cx}" cy="${cy}" r="8"/>`).join('')}</g>`
          : `<path d="M-17.5 -56 Q-19.5 -84 0 -84 Q19.5 -84 17.5 -56 Q12 -47 0 -46 Q-12 -47 -17.5 -56z" fill="${hc}"/><path d="M-6 -80 Q0 -72 -2 -52" stroke="#0003" stroke-width="1.4" fill="none"/>`;
        const collar = L.outfit[lk.outfit] === 'Suit & tie' ? '<path d="M-10 -37 L0 -33 L10 -37" stroke="#f8fafc" stroke-width="3" fill="none"/>' : L.outfit[lk.outfit] === 'Hoodie' ? `<path d="M-22 -36 Q0 -22 22 -36 Q0 -30 -22 -36z" fill="${oc}" stroke="#0004"/>` : '';
        const rim = o2.rim ? `<path d="M-16 -70 Q-12 -86 4 -84" stroke="${o2.rim}" stroke-width="2.4" fill="none" opacity=".7" stroke-linecap="round"/><path d="M-34 -6 C-34 -26 -24 -34 -12 -36" stroke="${o2.rim}" stroke-width="2.4" fill="none" opacity=".5"/>` : '';
        return `<g transform="translate(${x} ${y}) scale(${sc})"><path d="M-36 4 C-36 -24 -24 -36 0 -36 C24 -36 36 -24 36 4z" fill="${oc}"/><path d="M0 -36 V4" stroke="#0003" stroke-width="1.5"/>
          <rect x="-7" y="-46" width="14" height="12" fill="${skin}"/><path d="M-7 -40 h14" stroke="#0002" stroke-width="3"/>${collar}
          <ellipse cx="-17.5" cy="-60" rx="4" ry="6.5" fill="${skin}"/><ellipse cx="17.5" cy="-60" rx="4" ry="6.5" fill="${skin}"/><ellipse cx="0" cy="-63" rx="17" ry="20" fill="${skin}"/>${cap}${o2.extra || ''}${rim}</g>`;
      };
      const headset = '<path d="M-20 -62 Q0 -96 20 -62" stroke="#111827" stroke-width="5" fill="none"/><rect x="-25" y="-68" width="9" height="16" rx="4" fill="#1f2937"/><rect x="16" y="-68" width="9" height="16" rx="4" fill="#1f2937"/><circle cx="20" cy="-60" r="2" fill="#22d3ee"/>';
      // Living room with a big wall TV. The screen's contents go in `screen` (clipped to 248x138 at 196,32).
      const room = (glowCol, screen) => `<defs>${grad('wall', '#1a2142', '#0b1022')}${grad('floor', '#3b2a1e', '#1c130c')}${glow('tvg', glowCol, 0.55)}${glow('lamp', '#fbbf24', 0.5)}${grad('sofa', '#3f4a5e', '#1f2937')}${vig}
          <clipPath id="tvc${n}"><rect x="196" y="32" width="248" height="138" rx="3"/></clipPath></defs>
          <rect width="640" height="260" fill="url(#wall${n})"/>${[...Array(20)].map((_, k) => `<rect x="${k * 32}" y="0" width="14" height="200" fill="#fff" opacity=".018"/>`).join('')}
          <rect y="196" width="640" height="64" fill="url(#floor${n})"/><rect y="194" width="640" height="5" fill="#0b1022"/>${[0, 1, 2].map(k => `<path d="M0 ${212 + k * 16} H640" stroke="#000" stroke-opacity=".25"/>`).join('')}
          <rect x="22" y="30" width="112" height="124" rx="4" fill="#0b1226" stroke="#334155" stroke-width="5"/><rect x="26" y="34" width="104" height="116" fill="#0d1b3e"/><circle cx="104" cy="56" r="9" fill="#e2e8f0" opacity=".85"/>
          ${[[28, 40], [44, 62], [62, 50], [80, 72], [98, 58], [114, 80]].map(([bx, bh]) => `<rect x="${bx}" y="${150 - bh}" width="16" height="${bh}" fill="#111a33"/><rect x="${bx + 4}" y="${156 - bh}" width="3" height="3" fill="#fde68a" opacity=".7"/><rect x="${bx + 9}" y="${166 - bh}" width="3" height="3" fill="#fde68a" opacity=".45"/>`).join('')}
          <path d="M78 34 V150" stroke="#334155" stroke-width="3"/><path d="M14 22 C30 60 22 120 30 166 L8 166 L8 22z M142 22 C126 60 134 120 126 166 L148 166 L148 22z" fill="#3b1d4a"/><rect x="6" y="18" width="146" height="6" rx="3" fill="#57534e"/>
          <circle cx="586" cy="86" r="90" fill="url(#lamp${n})"/><path d="M570 66 h32 l8 30 h-48z" fill="#fcd34d" opacity=".9"/><path d="M586 96 V192" stroke="#57534e" stroke-width="4"/><ellipse cx="586" cy="194" rx="16" ry="4" fill="#292524"/>
          <ellipse cx="320" cy="110" rx="320" ry="150" fill="url(#tvg${n})"/>
          <g transform="translate(134 8) scale(1.5) translate(-196 -32)"><rect x="188" y="24" width="264" height="154" rx="6" fill="#05070d" stroke="#1f2937" stroke-width="1.5"/>
          <g clip-path="url(#tvc${n})">${screen}<path d="M196 32 L300 32 L230 170 L196 170z" fill="#fff" opacity=".045"/></g></g>`;
      const sofa = `<rect x="70" y="214" width="500" height="60" rx="22" fill="url(#sofa${n})"/><path d="M92 218 H548" stroke="#fff" stroke-opacity=".12" stroke-width="3" stroke-linecap="round"/><path d="M320 216 V260" stroke="#0004" stroke-width="2"/>
          <rect x="44" y="204" width="54" height="70" rx="20" fill="#4b5568"/><rect x="542" y="204" width="54" height="70" rx="20" fill="#4b5568"/>`;
      // Floodlit stadium stand. cols(k) gives the shirt colours for crowd column k of 64.
      const stand = (cols, top = 34) => {
        let crowd = ''; for (let r = 0; r < 7; r++) for (let k = 0; k < 64; k++) { const cx = 5 + k * 10 + (r % 2) * 5, cy = top + 14 + r * 10.5; const cc = cols(k, r); const v = (k * 7 + r * 13) % 9;
          crowd += `<circle cx="${cx}" cy="${cy}" r="4.2" fill="${v < 2 ? '#1f2937' : cc[v % cc.length]}"/>${v === 4 && r < 6 ? `<path d="M${cx - 2} ${cy - 3} l-3 -8 M${cx + 2} ${cy - 3} l3 -8" stroke="${cc[0]}" stroke-width="2"/>` : ''}`; }
        return `<rect width="640" height="${top}" fill="url(#sky${n})"/><circle cx="34" cy="16" r="70" fill="url(#fl${n})"/><circle cx="606" cy="16" r="70" fill="url(#fl${n})"/>
          <path d="M0 ${top - 6} Q320 ${top - 20} 640 ${top - 6} V${top + 6} H0z" fill="#1e293b"/>${[...Array(16)].map((_, k) => `<circle cx="${20 + k * 40}" cy="${top + 2 - Math.sin(k / 15 * Math.PI) * 10}" r="1.6" fill="#fef9c3" opacity=".8"/>`).join('')}
          <rect y="${top + 6}" width="640" height="${84}" fill="#0b1120"/>${crowd}
          ${[30, 610].map(x2 => `<rect x="${x2 - 2}" y="0" width="4" height="${top}" fill="#334155"/><rect x="${x2 - 16}" y="2" width="32" height="12" rx="2" fill="#f8fafc"/><path d="M${x2 - 12} 8 h24" stroke="#cbd5e1"/>`).join('')}
          <rect y="${top + 88}" width="640" height="12" fill="#0f172a"/><rect y="${top + 89}" width="640" height="10" fill="url(#led${n})"/>${[0, 1, 2, 3, 4].map(k => txt(64 + k * 128, top + 97.5, 'THE DUGOUT', 7.5, '#fff', 'text-anchor="middle" opacity=".85" letter-spacing="1.5"')).join('')}`;
      };
      const standDefs = (a, b) => `${grad('sky', '#020617', '#172554')}${glow('fl', '#fef9c3', 0.55)}${grad('led', a, b, false)}${grad('pitch', '#1f8f45', '#14532d')}`;
      const pitch = top => `<rect y="${top}" width="640" height="${260 - top}" fill="url(#pitch${n})"/>${[0, 2, 4].map(k => { const y1 = top + [0, 14, 32, 56, 88, 130][k], y2 = top + [0, 14, 32, 56, 88, 130][k + 1]; return `<rect y="${y1}" width="640" height="${y2 - y1}" fill="#fff" opacity=".05"/>`; }).join('')}<path d="M0 ${top + 10} H640" stroke="#f8fafc" stroke-width="2.4" opacity=".8"/>`;

      if (kind === 'rivalgames') {
        let px = ''; for (let k = 0; k < 7; k++) px += `<rect x="${196 + k * 36}" y="32" width="18" height="138" fill="#fff" opacity=".05"/>`;
        const screen = `<rect x="196" y="32" width="248" height="138" fill="#16a34a"/>${px}<path d="M320 32 v138 M196 101 h248" stroke="#f8fafc" stroke-width="1.6" opacity=".8"/><circle cx="320" cy="101" r="18" stroke="#f8fafc" stroke-width="1.6" fill="none" opacity=".8"/><rect x="196" y="74" width="26" height="54" stroke="#f8fafc" stroke-width="1.6" fill="none" opacity=".8"/><rect x="418" y="74" width="26" height="54" stroke="#f8fafc" stroke-width="1.6" fill="none" opacity=".8"/>
          ${[[262, 80, p], [290, 120, p], [250, 132, p], [356, 90, '#ef4444'], [380, 116, '#ef4444'], [344, 140, '#ef4444']].map(([x2, y2, c2]) => `<circle cx="${x2}" cy="${y2}" r="5" fill="${c2}" stroke="#fff" stroke-width="1.4"/>`).join('')}
          <circle class="spark s1" cx="334" cy="96" r="3.6" fill="#fff"/><rect x="200" y="36" width="122" height="16" rx="3" fill="#0f172a" opacity=".88"/>${txt(261, 48, 'YOU 2 – 2 ' + nm.toUpperCase().slice(0, 9), 9, '#fde68a', 'text-anchor="middle"')}<rect x="400" y="36" width="40" height="16" rx="3" fill="#dc2626"/>${txt(420, 48, "89'", 9.5, '#fff', 'text-anchor="middle"')}`;
        body = room('#22c55e', screen) + backSeat(78, 240, 1.15, S.mgr.look, { extra: headset, rim: '#4ade80' }) + backSeat(562, 240, 1.15, rl, { extra: headset, rim: '#4ade80' }) + sofa
          + `<g transform="translate(122 224) rotate(-14)"><rect x="-17" y="-8" width="34" height="16" rx="8" fill="#111827"/><circle cx="-8" cy="0" r="2.4" fill="#22d3ee"/><circle cx="8" cy="0" r="2.4" fill="#f43f5e"/></g><g transform="translate(518 224) rotate(14)"><rect x="-17" y="-8" width="34" height="16" rx="8" fill="#111827"/><circle cx="-8" cy="0" r="2.4" fill="#22d3ee"/><circle cx="8" cy="0" r="2.4" fill="#f43f5e"/></g>`
          + tag(78, 226, 'You') + tag(562, 226, nm, true) + vigRect;
      } else if (kind === 'rivaltv') {
        const tName = (o.trophy && o.trophy.name ? o.trophy.name : 'the trophy').toUpperCase();
        let conf = ''; for (let k = 0; k < 26; k++) conf += `<rect class="tick t${k % 4}" x="${200 + (k * 37) % 240}" y="${-60 + (k * 29) % 150}" width="3.4" height="7" fill="${[tp, ts, '#fcd34d', '#f8fafc'][k % 4]}" transform="rotate(${k * 33} ${200 + (k * 37) % 240} ${-60 + (k * 29) % 150})"/>`;
        let fans = ''; for (let r = 0; r < 4; r++) for (let k = 0; k < 26; k++) fans += `<circle cx="${198 + k * 9.6 + (r % 2) * 4.8}" cy="${70 + r * 9}" r="3.8" fill="${[tp, ts, tp, '#1f2937'][(k + r * 3) % 4]}"/>`;
        const cup = o.trophy ? place(A.trophySvg(o.trophy, 60), 302, 32, 36, 43) : '';
        const screen = `<rect x="196" y="32" width="248" height="138" fill="url(#bc${n})"/><circle cx="212" cy="36" r="46" fill="url(#fl${n})"/><circle cx="428" cy="36" r="46" fill="url(#fl${n})"/>${fans}
          <rect x="196" y="104" width="248" height="66" fill="#0b1120" opacity=".55"/><path d="M262 140 h116 l10 24 h-136z" fill="${tp}"/><path d="M262 140 h116" stroke="${ts}" stroke-width="3"/>${theirs ? place(shieldSvg(theirs), 310, 144, 20, 23) : ''}
          ${figureSvg(320, 184, 0.72, { look: rl, pose: 'up', tie: hisTie })}${cup}${conf}
          <rect x="196" y="32" width="248" height="138" fill="none" stroke="#000" stroke-opacity=".3" stroke-width="6"/>
          <rect x="202" y="38" width="44" height="13" rx="2" fill="#0f172a" opacity=".85"/>${txt(224, 47.5, 'DUGOUT TV', 7, '#fff', 'text-anchor="middle" letter-spacing=".6"')}
          <rect x="200" y="148" width="34" height="16" rx="2" fill="#dc2626"/><circle cx="207" cy="156" r="2.4" fill="#fff" class="spark"/>${txt(221, 159.5, 'LIVE', 8.5, '#fff', 'text-anchor="middle"')}
          <rect x="234" y="148" width="206" height="16" fill="#f8fafc"/><rect x="234" y="148" width="5" height="16" fill="${tp}"/>${txt(244, 159.5, `${nm.toUpperCase().slice(0, 12)} LIFTS ${tName.slice(0, 22)}`, 8, '#0f172a')}`;
        body = room(tp, screen).replace('</defs>', `${grad('bc', '#0b1d3a', '#1e3a8a')}${glow('fl', '#fef9c3', 0.6)}</defs>`)
          + backSeat(78, 240, 1.15, S.mgr.look, { rim: ts === '#ffffff' ? '#93c5fd' : ts }) + sofa
          + `<rect x="474" y="216" width="34" height="5" rx="2.5" fill="#111827"/><path d="M540 222 h14 v14 a7 7 0 0 1 -14 0z" fill="#e5e7eb"/><path d="M554 226 a5 5 0 0 1 0 8" stroke="#e5e7eb" stroke-width="2.4" fill="none"/>`
          + tag(78, 226, 'You') + vigRect;
      } else if (kind === 'rivalsacked') {
        let rain = ''; for (let k = 0; k < 70; k++) rain += `<path class="rain r${k % 3}" d="M${(k * 37) % 680} ${(k * 53) % 260 - 20}l-7 16" stroke="#bfdbfe" stroke-width="1.4" opacity=".55"/>`;
        const box = `<g transform="translate(0 -70)"><path d="M-26 0h52l-5 34h-42z" fill="#b45309"/><path d="M-26 0l8 -8h36l8 8z" fill="#d97706"/><circle cx="-8" cy="-6" r="7" fill="#16a34a"/><rect x="4" y="-14" width="11" height="14" rx="1.5" fill="#f8fafc"/><rect x="6" y="-12" width="7" height="7" fill="${tp}"/></g>`;
        const snapper = (x2, f) => `<g transform="translate(${x2} 258) scale(1.3)"><circle cy="-52" r="9.5" fill="#1e293b" stroke="#475569" stroke-width="1.5"/><path d="M-15 0 C-15 -38 15 -38 15 0z" fill="#1e293b" stroke="#475569" stroke-width="1.5"/><path d="M${f * 4} -30 L${f * 14} -46" stroke="#1e293b" stroke-width="6" stroke-linecap="round"/><rect x="${f > 0 ? 6 : -24}" y="-56" width="18" height="12" rx="2" fill="#64748b"/><circle cx="${f > 0 ? 12 : -12}" cy="-50" r="3" fill="#0f172a"/><g class="flash f${x2 % 3}"><circle cx="${f > 0 ? 20 : -20}" cy="-58" r="26" fill="#fff" fill-opacity=".22"/><circle cx="${f > 0 ? 20 : -20}" cy="-58" r="7" fill="#fff"/></g></g>`;
        let win = ''; for (let r = 0; r < 6; r++) for (let k = 0; k < 4; k++) if (r === 0 || r === 5) win += `<rect x="${36 + k * 36}" y="${46 + r * 22}" width="22" height="13" fill="${(k + r * 3) % 7 === 2 ? '#334155' : '#1e293b'}"/>`;
        body = `<defs>${grad('night', '#020617', '#1e293b')}${grad('wet', '#111827', '#020617')}${glow('door', '#fbbf24', 0.55)}${glow('lampc', '#fef3c7', 0.45)}${glow('fl', '#e0f2fe', 0.35)}${vig}</defs>
          <rect width="640" height="260" fill="url(#night${n})"/><ellipse cx="150" cy="30" rx="120" ry="18" fill="#334155" opacity=".35"/><ellipse cx="470" cy="18" rx="160" ry="16" fill="#334155" opacity=".3"/>
          <circle cx="600" cy="20" r="60" fill="url(#fl${n})"/><rect x="598" y="10" width="4" height="70" fill="#334155"/><rect x="584" y="8" width="32" height="10" rx="2" fill="#cbd5e1" opacity=".6"/>
          <path d="M330 190 V74 Q470 44 640 60 V190z" fill="#0f172a"/><path d="M330 92 Q470 62 640 78" stroke="${tp}" stroke-width="10" fill="none"/><path d="M330 102 Q470 72 640 88" stroke="${ts}" stroke-width="2.5" fill="none" opacity=".7"/>
          ${[0, 1, 2, 3, 4, 5].map(k => `<path d="M${350 + k * 50} ${112 - k * 4} V186" stroke="#1e293b" stroke-width="5"/>`).join('')}
          ${theirs ? place(shieldSvg(theirs), 480, 100, 44, 51) : ''}<ellipse cx="500" cy="190" rx="110" ry="40" fill="url(#door${n})"/>
          <rect x="452" y="154" width="96" height="36" fill="#fbbf24" opacity=".85"/><path d="M476 154 V190 M500 154 V190 M524 154 V190" stroke="#78350f" stroke-width="2"/><rect x="446" y="146" width="108" height="9" fill="#1e293b"/>${txt(500, 153, 'MAIN ENTRANCE', 6.5, '#fde68a', 'text-anchor="middle" letter-spacing="1"')}
          <rect x="22" y="34" width="158" height="156" fill="#111827" stroke="#1e293b" stroke-width="3"/>${win}
          <rect y="188" width="640" height="72" fill="url(#wet${n})"/><path d="M0 196 H640" stroke="#334155" stroke-width="2"/><ellipse cx="500" cy="222" rx="90" ry="7" fill="#fbbf24" opacity=".14"/><ellipse cx="292" cy="236" rx="60" ry="5" fill="#fef3c7" opacity=".12"/>
          <path d="M300 250 V60 Q300 46 314 46 H332" stroke="#334155" stroke-width="6" fill="none"/><path d="M322 46 h26 l-4 9 h-18z" fill="#475569"/><path d="M335 55 L270 258 H470z" fill="url(#lampc${n})"/>
          ${figureSvg(384, 262, 1.32, { look: rl, pose: 'box', tie: hisTie, extra: box })}${tag(384, 232, nm, true)}
          ${snapper(250, 1)}${snapper(600, -1)}
          <circle cx="102" cy="110" r="80" fill="url(#door${n})"/><rect x="34" y="66" width="136" height="82" fill="#fde68a"/><rect x="34" y="66" width="136" height="82" fill="#f59e0b" opacity=".2"/>
          ${figureSvg(102, 194, 0.7, { pose: 'one', tie: p })}<rect x="26" y="148" width="152" height="40" fill="#111827"/><rect x="28" y="146" width="148" height="5" fill="#475569"/>
          ${[0, 1, 2, 3, 4].map(k => `<path d="M34 ${72 + k * 15} H170" stroke="#78350f" stroke-opacity=".22"/>`).join('')}<rect x="32" y="64" width="140" height="86" fill="none" stroke="#334155" stroke-width="4"/>${tag(102, 150, 'You')}${rain}${vigRect}`;
      } else if (kind === 'rivalhandshake') {
        const meFirst = (o.myPos || 1) < (o.hisPos || 2);
        const rows = [[o.myPos || 1, mine, 'YOU', meFirst], [o.hisPos || 2, theirs, nm.toUpperCase().slice(0, 7), !meFirst]].sort((a, b) => a[0] - b[0]);
        const board = `<rect x="226" y="40" width="188" height="78" rx="6" fill="#020617" stroke="#334155" stroke-width="3"/><rect x="230" y="44" width="180" height="16" fill="#0f172a"/>${txt(320, 55.5, 'FINAL TABLE', 9, '#94a3b8', 'text-anchor="middle" letter-spacing="2"')}
          ${rows.map(([pos, c2, who, top], i) => { const y2 = 66 + i * 24; return `<rect x="232" y="${y2}" width="176" height="20" rx="3" fill="${top ? '#facc15' : '#1e293b'}" opacity="${top ? 0.95 : 1}"/>${txt(246, y2 + 14.5, ordinal(pos), 11, top ? '#1c1917' : '#e2e8f0', 'text-anchor="middle"')}${c2 ? place(shieldSvg(c2), 262, y2 + 2, 14, 16) : ''}${txt(282, y2 + 14.5, `${c2 ? c2.short : ''} · ${who}`, 10.5, top ? '#1c1917' : '#e2e8f0')}`; }).join('')}`;
        body = `<defs>${standDefs(mp, tp)}${vig}</defs>${stand(k => k < 32 ? [mp, ms, mp] : [tp, ts, tp])}${board}${pitch(132)}
          ${[[150, 240], [490, 240]].map(([x2]) => `<rect x="${x2 - 70}" y="150" width="140" height="70" fill="none" stroke="#f8fafc" stroke-width="2" stroke-dasharray="7 6" opacity=".55"/>`).join('')}
          ${o.won ? '<circle cx="140" cy="130" r="100" fill="url(#fl' + n + ')"/>' : '<circle cx="500" cy="130" r="100" fill="url(#fl' + n + ')"/>'}
          ${you(140, 262, 1.35, { pose: o.won ? 'up' : 'down' })}${him(500, 262, 1.35, { pose: o.won ? 'down' : 'up' })}${vigRect}`;
      } else if (kind === 'rivaltunnel') {
        // Derby day: the tunnel before kick-off. Two queues of players, two managers, one light at the end.
        const vx = 320; const top = 74, bot = 156; const L0 = 252, R0 = 388;
        const player = (x, y, sc, shirt, trim) => `<g transform="translate(${x} ${y}) scale(${sc})"><path d="M-9 -40 L-13 -6 M9 -40 L13 -6" stroke="#0f172a" stroke-width="7" stroke-linecap="round"/><path d="M-13 -40 h26 v10 h-26z" fill="#f8fafc"/><path d="M-15 -78 C-15 -84 15 -84 15 -78 L14 -40 H-14z" fill="${shirt}"/><path d="M-15 -78 l-7 18 M15 -78 l7 18" stroke="${shirt}" stroke-width="8" stroke-linecap="round"/><path d="M-6 -82 Q0 -76 6 -82" stroke="${trim}" stroke-width="2.4" fill="none"/><circle cy="-92" r="10" fill="#e5b38a"/><path d="M-10 -95 Q0 -106 10 -95" fill="#1f2937"/></g>`;
        let queues = ''; for (let k = 5; k >= 0; k--) { const d = k / 6; const sc = 1.05 - d * 0.75; const y = 236 - d * 72; queues += player(150 + d * 128, y, sc, mp, ms) + player(490 - d * 128, y, sc, tp, ts); }
        let lights = ''; for (let k = 0; k < 7; k++) { const d = k / 7; const w = 300 - d * 240; const y = 6 + d * 60; lights += `<rect x="${vx - w / 2}" y="${y}" width="${w}" height="${4 - d * 2.5}" rx="2" fill="#fef9c3" opacity="${0.9 - d * 0.4}"/>`; }
        let crestsL = '', crestsR = ''; for (let k = 0; k < 3; k++) { const d = k / 3; const sz = 46 - d * 26; crestsL += mine ? place(shieldSvg(mine), 22 + d * 200, 90 + d * 14 - sz / 2, sz * 0.86, sz) : ''; crestsR += theirs ? place(shieldSvg(theirs), 618 - d * 200 - sz * 0.86, 90 + d * 14 - sz / 2, sz * 0.86, sz) : ''; }
        body = `<defs>${grad('conc', '#334155', '#0f172a')}${grad('floorT', '#1e293b', '#020617')}${grad('pitchT', '#bbf7d0', '#16a34a')}${glow('endg', '#f0fdf4', 0.95)}${grad('ray', '#ffffff', '#ffffff')}${vig}
            <linearGradient id="lw${n}" x1="0" x2="1"><stop offset="0" stop-color="${mp}"/><stop offset="1" stop-color="${mp}" stop-opacity=".15"/></linearGradient><linearGradient id="rw${n}" x1="1" x2="0"><stop offset="0" stop-color="${tp}"/><stop offset="1" stop-color="${tp}" stop-opacity=".15"/></linearGradient></defs>
          <rect width="640" height="260" fill="url(#conc${n})"/>
          <path d="M0 0 H640 L${R0} ${top} H${L0}z" fill="#0b1120"/>${lights}
          <path d="M0 0 L${L0} ${top} V${bot} L0 260z" fill="#1e293b"/><path d="M640 0 L${R0} ${top} V${bot} L640 260z" fill="#1e293b"/>
          <path d="M0 150 L${L0} ${bot - 22} V${bot} L0 260z" fill="url(#lw${n})" opacity=".85"/><path d="M640 150 L${R0} ${bot - 22} V${bot} L640 260z" fill="url(#rw${n})" opacity=".85"/>
          <path d="M0 146 L${L0} ${bot - 24}" stroke="${ms}" stroke-width="3" opacity=".7"/><path d="M640 146 L${R0} ${bot - 24}" stroke="${ts}" stroke-width="3" opacity=".7"/>
          ${crestsL}${crestsR}
          <path d="M0 260 L${L0} ${bot} H${R0} L640 260z" fill="url(#floorT${n})"/><path d="M${vx} ${bot} L${vx} 260" stroke="#fff" stroke-opacity=".06" stroke-width="40"/>
          <rect x="${L0}" y="${top}" width="${R0 - L0}" height="${bot - top}" fill="url(#pitchT${n})"/><rect x="${L0}" y="${top}" width="${R0 - L0}" height="${(bot - top) * 0.45}" fill="#0f172a" opacity=".55"/>
          ${[...Array(18)].map((_, k) => `<circle cx="${L0 + 6 + k * 7.6}" cy="${top + 8 + (k % 3) * 6}" r="2.6" fill="${k % 2 ? mp : tp}"/>`).join('')}
          <ellipse cx="${vx}" cy="${(top + bot) / 2}" rx="150" ry="110" fill="url(#endg${n})"/>
          <path class="beam" d="M${L0 + 10} ${bot} L120 260 H220z" fill="#fff" opacity=".07"/><path class="beam" d="M${R0 - 10} ${bot} L520 260 H420z" fill="#fff" opacity=".07"/>
          <rect x="${vx - 62}" y="${top - 22}" width="124" height="18" rx="3" fill="#dc2626"/>${txt(vx, top - 9, 'DERBY DAY', 11, '#fff', 'text-anchor="middle" letter-spacing="3"')}
          ${queues}
          ${you(110, 262, 1.36, { pose: 'down', mood: 'happy' })}${him(530, 262, 1.36, { pose: 'down' })}${vigRect}`;
      } else if (kind === 'rivalpresser') {
        // After the derby: the winner grins in the middle with every mic on him; the loser sits off to the side.
        const won = !!o.won; const wl = won ? S.mgr.look : rl; const ll = won ? rl : S.mgr.look; const wc = won ? mine : theirs; const wp = won ? mp : tp, wsc = won ? ms : ts;
        let wall = ''; for (let r = 0; r < 4; r++) for (let k = 0; k < 9; k++) { const cx = 150 + k * 40 + (r % 2) * 20, cy = 18 + r * 32; wall += wc ? place(shieldSvg(wc), cx, cy, 18, 21) : ''; }
        const micCols = ['#dc2626', '#2563eb', '#f59e0b', '#16a34a', '#7c3aed', '#0ea5e9', '#e11d48'];
        const tableMics = [[262, -16], [288, -8], [312, -2], [336, 4], [360, 10], [382, 16]].map(([x2, ang], i) => `<g transform="translate(${x2} 194) rotate(${ang})"><path d="M0 0 V-34" stroke="#111827" stroke-width="3"/><rect x="-7" y="-46" width="14" height="13" rx="2" fill="${micCols[i % micCols.length]}"/><rect x="-5" y="-60" width="10" height="16" rx="5" fill="#111827"/><path d="M-4 -56 h8 M-4 -52 h8" stroke="#475569" stroke-width="1"/></g>`).join('');
        const handMics = [[150, 262, 268, 176, 2], [214, 262, 290, 182, 3], [490, 262, 372, 178, 4], [430, 262, 350, 186, 5]].map(([x1, y1, x2, y2, i]) => `<path d="M${x1} ${y1} L${x2} ${y2}" stroke="#0b1120" stroke-width="13" stroke-linecap="round"/><circle cx="${x2}" cy="${y2}" r="5.5" fill="#e5b38a"/><g transform="translate(${x2} ${y2}) rotate(${Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI + 90})"><rect x="-6" y="-8" width="12" height="11" rx="2" fill="${micCols[i]}"/><rect x="-4.5" y="-21" width="9" height="15" rx="4.5" fill="#111827"/></g>`).join('');
        let crowd = ''; for (let k = 0; k < 13; k++) { const cx = 20 + k * 50 + (k % 2) * 8; const cy = 250 + (k % 3) * 4; crowd += `<circle cx="${cx}" cy="${cy - 22}" r="14" fill="#020617"/><path d="M${cx - 24} 270 C${cx - 24} ${cy - 8} ${cx + 24} ${cy - 8} ${cx + 24} 270z" fill="#020617"/>`; }
        const phonesUp = [[64, 208, 1], [122, 220, 2], [470, 222, 0]].map(([x2, y2, f]) => `<rect x="${x2 - 7}" y="${y2 - 13}" width="14" height="24" rx="3" fill="#0f172a" stroke="#475569"/><rect x="${x2 - 5}" y="${y2 - 11}" width="10" height="18" rx="1.5" fill="#93c5fd" opacity=".6"/>${flashAt(x2, y2 - 6, f)}`).join('');
        body = `<defs>${grad('room', '#1e293b', '#0b1120')}${grad('desk', '#334155', '#111827')}${glow('spotP', '#fef9c3', 0.6)}${glow('dimP', '#000', 0.55)}${vig}</defs>
          <rect width="640" height="260" fill="url(#room${n})"/>
          <rect x="130" y="8" width="380" height="150" rx="4" fill="${wp}"/><g opacity=".5">${wall}</g><rect x="130" y="8" width="380" height="150" rx="4" fill="none" stroke="${wsc}" stroke-opacity=".5" stroke-width="3"/>
          <ellipse cx="320" cy="120" rx="190" ry="140" fill="url(#spotP${n})"/><path class="beam" d="M290 0 H350 L430 230 H210z" fill="#fff7d6" opacity=".12"/>
          ${figureSvg(320, 236, 1.24, { look: wl, tie: won ? p : hisTie, pose: 'one', mood: 'happy' })}
          <path d="M200 190 H440 L452 262 H188z" fill="url(#desk${n})"/><rect x="196" y="186" width="248" height="8" rx="2" fill="#475569"/>${wc ? place(shieldSvg(wc), 305, 222, 30, 34) : ''}
          ${tableMics}
          ${tag(320, 172, won ? 'You' : nm, !won)}
          ${flashAt(170, 120, 0)}${flashAt(468, 104, 2)}${flashAt(230, 70, 1)}${flashAt(420, 150, 0)}
          ${crowd}${handMics}${phonesUp}
          <rect x="522" y="60" width="118" height="200" fill="#020617" opacity=".45"/><ellipse cx="578" cy="250" rx="60" ry="8" fill="#000" opacity=".4"/>
          ${figureSvg(578, 250, 1.05, { look: ll, tie: won ? hisTie : p, pose: 'box', mood: 'sad', seated: true, chair: '#334155' })}
          <rect x="522" y="60" width="118" height="200" fill="#0b1120" opacity=".18"/>${tag(578, 80, won ? nm : 'You', won)}${vigRect}`;
      } else if (kind === 'rivalpens' || kind === 'rivalpensend') {
        // Penalties between the two of you: the goal under the floodlights, a lone kicker, and two managers who can't watch.
        const end = kind === 'rivalpensend'; const won = !!o.won;
        const kit = (x, y, sc, shirt, trim, arms) => `<g transform="translate(${x} ${y}) scale(${sc})"><path d="M-9 -40 L-13 -6 M9 -40 L13 -6" stroke="#0f172a" stroke-width="7" stroke-linecap="round"/><path d="M-13 -40 h26 v10 h-26z" fill="#f8fafc"/><path d="M-15 -78 C-15 -84 15 -84 15 -78 L14 -40 H-14z" fill="${shirt}"/>${arms === 'up' ? `<path d="M-15 -76 l-10 -26 M15 -76 l10 -26" stroke="${shirt}" stroke-width="8" stroke-linecap="round"/>` : `<path d="M-15 -78 l-7 18 M15 -78 l7 18" stroke="${shirt}" stroke-width="8" stroke-linecap="round"/>`}<path d="M-6 -82 Q0 -76 6 -82" stroke="${trim}" stroke-width="2.4" fill="none"/><circle cy="-92" r="10" fill="#e5b38a"/><path d="M-10 -95 Q0 -106 10 -95" fill="#1f2937"/></g>`;
        let net = ''; for (let k = 0; k <= 20; k++) net += `<path d="M${222 + k * 9.8} 112 V176" stroke="#e2e8f0" stroke-opacity=".22"/>`; for (let k = 0; k <= 6; k++) net += `<path d="M222 ${114 + k * 10} H418" stroke="#e2e8f0" stroke-opacity=".22"/>`;
        const goalFrame = `<rect x="214" y="104" width="212" height="74" fill="#0b1120" opacity=".55"/>${net}<path d="M218 178 V108 H422 V178" stroke="#f8fafc" stroke-width="6" fill="none" stroke-linejoin="round"/><path d="M180 186 H460" stroke="#f8fafc" stroke-width="2.4" opacity=".8"/>`;
        const banner = (t, col) => `<rect x="${320 - t.length * 6.2 - 18}" y="8" width="${t.length * 12.4 + 36}" height="22" rx="4" fill="${col}"/>${txt(320, 24, t, 12.5, '#fff', 'text-anchor="middle" letter-spacing="3"')}`;
        let conf = ''; if (end) for (let k = 0; k < 40; k++) conf += `<rect class="tick t${k % 4}" x="${(k * 53) % 640}" y="${(k * 29) % 200}" width="4" height="9" fill="${[won ? mp : tp, won ? ms : ts, '#fcd34d', '#f8fafc'][k % 4]}" transform="rotate(${k * 31} ${(k * 53) % 640} ${(k * 29) % 200})"/>`;
        const crowdCols = k => (k < 32 ? [mp, ms, mp] : [tp, ts, tp]);
        if (!end) {
          body = `<defs>${standDefs(mp, tp)}${glow('spot', '#fef9c3', 0.5)}${vig}</defs>${stand(crowdCols)}${pitch(132)}
            <ellipse cx="320" cy="150" rx="200" ry="90" fill="url(#spot${n})"/>${goalFrame}
            ${kit(320, 172, 0.62, '#22c55e', '#052e16', 'up')}
            <ellipse cx="320" cy="226" rx="16" ry="4" fill="#000" opacity=".3"/><circle class="spark s1" cx="320" cy="219" r="7" fill="#f8fafc" stroke="#0f172a" stroke-width="1.4"/><path d="M316 216 l4 3 l4 -3 M320 219 v5" stroke="#0f172a" stroke-width="1.2" fill="none"/>
            ${kit(352, 262, 0.95, mp, ms)}
            ${banner('PENALTIES', '#dc2626')}
            ${you(96, 262, 1.3, { pose: 'box' })}${him(544, 262, 1.3, { pose: 'box' })}${vigRect}`;
        } else {
          const wp = won ? mp : tp, wsc = won ? ms : ts, lp = won ? tp : mp, lsc = won ? ts : ms;
          let pile = ''; for (let k = 0; k < 7; k++) pile += kit(250 + k * 22 + (k % 2) * 6, 236 - (k % 3) * 10, 0.8, wp, wsc, 'up');
          let slump = ''; for (let k = 0; k < 3; k++) slump += kit(470 + k * 46 - (won ? 0 : 320), 250, 0.62, lp, lsc);
          body = `<defs>${standDefs(wp, wsc)}${glow('spot', '#fde68a', 0.6)}${vig}</defs>${stand(k => (k < 32) === won ? [mp, ms, '#fcd34d'] : [tp, ts, tp])}${pitch(132)}
            ${goalFrame}<circle cx="320" cy="150" r="160" fill="url(#spot${n})"/>${pile}${slump}${conf}
            ${banner(won ? 'YOU WIN ON PENALTIES' : `${nm.toUpperCase().slice(0, 10)} WINS ON PENALTIES`, won ? '#16a34a' : '#7f1d1d')}
            ${you(96, 262, 1.3, { pose: won ? 'up' : 'down', mood: won ? 'happy' : 'sad' })}${him(544, 262, 1.3, { pose: won ? 'down' : 'up', mood: won ? 'sad' : 'happy' })}${vigRect}`;
        }
      } else if (kind === 'rivaldugout') {
        body = `<defs>${standDefs(mp, ms)}${grad('perspex', '#dbeafe', '#93c5fd')}${vig}</defs>${stand(() => [mp, ms, mp])}${pitch(132)}
          <path d="M120 238 V160 Q320 98 520 160 V238z" fill="url(#perspex${n})" opacity=".2"/><path d="M120 160 Q320 98 520 160" stroke="#e2e8f0" stroke-width="4" fill="none" opacity=".8"/><path d="M120 160 V238 M520 160 V238" stroke="#cbd5e1" stroke-width="4"/>
          <rect x="140" y="176" width="360" height="40" rx="5" fill="#111827"/>${[160, 216, 272, 328, 384, 440].map(x2 => `<rect x="${x2}" y="182" width="44" height="30" rx="7" fill="${mp}"/><rect x="${x2 + 4}" y="184" width="36" height="6" rx="3" fill="#fff" opacity=".18"/>`).join('')}
          ${o.boss ? you(236, 262, 1.22, { pose: 'down' }) + him(404, 262, 1.34, { pose: 'one' }) : o.lead ? you(236, 262, 1.34, { pose: 'one' }) + him(404, 262, 1.22, { pose: 'down' }) : you(236, 262, 1.3, { pose: 'down' }) + him(404, 262, 1.3, { pose: 'down' })}
          <path d="M150 150 L196 104" stroke="#fff" stroke-opacity=".12" stroke-width="10"/>${vigRect}`;
      } else if (kind === 'rivalbooth') {
        let heads = ''; for (let k = 0; k < 15; k++) heads += `<circle cx="${68 + k * 36}" cy="${150 + (k % 2) * 4}" r="11" fill="#0b1120"/><path d="M${54 + k * 36} 176 C${54 + k * 36} 158 ${82 + k * 36} 158 ${82 + k * 36} 176z" fill="#0b1120"/>`;
        let spons = ''; for (let r = 0; r < 3; r++) for (let k = 0; k < 7; k++) spons += mine ? place(shieldSvg(mine), 156 + k * 48 + (r % 2) * 24, 34 + r * 30, 18, 21) : '';
        body = `<defs>${grad('wood', '#5b3a1e', '#2a1a0c')}${grad('hall', '#1e293b', '#0f172a')}${glow('spot', '#fef9c3', 0.4)}${vig}</defs><rect width="640" height="260" fill="url(#wood${n})"/>
          <rect x="34" y="16" width="572" height="166" rx="8" fill="url(#hall${n})"/><rect x="146" y="26" width="348" height="96" fill="${mp}" opacity=".9"/><g opacity=".35">${spons}</g>
          <ellipse cx="320" cy="80" rx="200" ry="70" fill="url(#spot${n})"/><rect x="232" y="30" width="176" height="18" rx="3" fill="#f8fafc"/>${txt(320, 43, 'PRESS CONFERENCE', 9.5, '#0f172a', 'text-anchor="middle" letter-spacing="1.5"')}<rect x="220" y="112" width="200" height="14" rx="2" fill="#f8fafc" opacity=".9"/>
          ${[268, 372].map(x2 => `<circle cx="${x2}" cy="100" r="10" fill="#111827"/><rect x="${x2 - 14}" y="108" width="28" height="18" rx="6" fill="#111827"/>`).join('')}<rect x="220" y="124" width="200" height="12" fill="#1f2937"/>
          ${heads}${flashAt(122, 136, 0)}${flashAt(518, 132, 2)}${flashAt(300, 142, 1)}
          <path d="M34 16 L200 182 M120 16 L286 182" stroke="#fff" stroke-width="16" opacity=".04"/><rect x="34" y="16" width="572" height="166" rx="8" fill="none" stroke="#1c1917" stroke-width="10"/><path d="M320 16 V182" stroke="#1c1917" stroke-width="8"/>
          ${figureSvg(210, 268, 1.28, { tie: p, pose: 'down', extra: phones })}${figureSvg(430, 268, 1.28, { look: rl, tie: hisTie, pose: 'down', extra: phones })}
          <rect x="90" y="196" width="460" height="64" fill="#292524"/><rect x="90" y="190" width="460" height="9" rx="2" fill="#57534e"/>
          ${[220, 420].map(x2 => `<rect x="${x2 + 22}" y="200" width="46" height="18" rx="3" fill="#111827"/><circle cx="${x2 + 30}" cy="209" r="2.4" fill="#ef4444" class="spark"/><circle cx="${x2 + 40}" cy="209" r="2.4" fill="#22c55e"/><path d="M${x2} 192 l-8 -26" stroke="#111827" stroke-width="3"/><circle cx="${x2 - 9}" cy="163" r="5" fill="#111827"/>`).join('')}
          ${tag(220, 214, 'You')}${tag(420, 214, nm, true)}${vigRect}`;
      } else {
        let wall = ''; for (let r = 0; r < 4; r++) for (let k = 0; k < 10; k++) { const c2 = (k + r) % 2 ? theirs : mine; if (c2) wall += place(shieldSvg(c2), 18 + k * 64 + (r % 2) * 32, 12 + r * 44, 22, 26); }
        body = `<defs>${grad('press', '#334155', '#0f172a')}${grad('stage', '#1e293b', '#020617')}<radialGradient id="vs${n}"><stop offset="0" stop-color="#fbbf24" stop-opacity=".85"/><stop offset="1" stop-color="#fbbf24" stop-opacity="0"/></radialGradient>
          <linearGradient id="beam${n}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff7d6" stop-opacity=".4"/><stop offset="1" stop-color="#fff7d6" stop-opacity="0"/></linearGradient>${vig}</defs>
          <rect width="640" height="260" fill="url(#press${n})"/><g opacity=".4">${wall}</g>
          <path d="M150 0 L210 0 L270 230 L110 230z" fill="url(#beam${n})"/><path d="M430 0 L490 0 L530 230 L370 230z" fill="url(#beam${n})"/>
          <rect y="214" width="640" height="46" fill="url(#stage${n})"/><path d="M0 214 H640" stroke="#fbbf24" stroke-opacity=".4" stroke-width="2"/>
          <path d="M0 0 H640 V8 H0z" fill="${mp}"/><path d="M320 0 H640 V8 H320z" fill="${tp}"/>
          ${figureSvg(190, 240, 1.24, { tie: p, pose: 'one' })}${figureSvg(450, 240, 1.24, { look: rl, tie: hisTie, pose: 'one' })}
          <path d="M136 186 h108 l-8 74 h-92z" fill="${mp}" stroke="${ms}" stroke-width="3"/>${mine ? place(shieldSvg(mine), 172, 198, 36, 41) : ''}<path d="M136 186 h108" stroke="#fff" stroke-opacity=".35" stroke-width="4"/>
          <path d="M396 186 h108 l-8 74 h-92z" fill="${tp}" stroke="${ts}" stroke-width="3"/>${theirs ? place(shieldSvg(theirs), 432, 198, 36, 41) : ''}<path d="M396 186 h108" stroke="#fff" stroke-opacity=".35" stroke-width="4"/>
          ${tag(190, 228, 'You')}${tag(450, 228, nm, true)}<circle cx="320" cy="120" r="74" fill="url(#vs${n})"/>${txt(320, 140, 'VS', 58, '#fff', 'text-anchor="middle" font-style="italic" stroke="#7c2d12" stroke-width="2.5"')}
          ${flashAt(70, 170, 0)}${flashAt(572, 176, 2)}${vigRect}`;
      }
    } else if (kind === 'farewell') {
      // The last press conference: the badges of every club that remembers you fondly on the wall behind you.
      const tx = (x, y, t, size, fill, extra = '') => `<text x="${x}" y="${y}" font-size="${size}" font-weight="900" fill="${fill}" font-family="system-ui" ${extra}>${t}</text>`;
      const crests = (o.clubs || []).map(id => club(id)).filter(Boolean); const tiles = crests.length ? crests : [];
      let wall = ''; for (let r = 0; r < 4; r++) for (let k = 0; k < 11; k++) { const c = tiles.length ? tiles[(k + r * 3) % tiles.length] : null; const cx = 36 + k * 54 + (r % 2) * 27, cy = 14 + r * 36; wall += c ? place(shieldSvg(c), cx, cy, 22, 26) : `<circle cx="${cx + 11}" cy="${cy + 13}" r="4" fill="#fff" opacity=".08"/>`; }
      // The biggest badges flank the podium: best first, alternating left and right.
      const big = crests.slice(0, 6); const bw = 46;
      const row = big.map((c, i) => { const side = i % 2 ? 1 : -1; const k = Math.floor(i / 2); const x = 320 + side * (118 + k * 62) - bw / 2; const y = 118 + k * 6;
        return `<g class="fw-crest" style="animation-delay:${0.5 + i * 0.3}s">${place(shieldSvg(c), x, y, bw, bw * 1.15)}</g>`; }).join('');
      let crowd = ''; for (let k = 0; k < 14; k++) { const cx = 14 + k * 48 + (k % 2) * 8; crowd += `<circle cx="${cx}" cy="${236 + (k % 3) * 4}" r="13" fill="#020617"/><path d="M${cx - 22} 270 C${cx - 22} ${246 + (k % 3) * 4} ${cx + 22} ${246 + (k % 3) * 4} ${cx + 22} 270z" fill="#020617"/>`; }
      const flash = (x, y, f) => `<g class="flash f${f}"><circle cx="${x}" cy="${y}" r="22" fill="#fff" fill-opacity=".2"/><circle cx="${x}" cy="${y}" r="5" fill="#fff"/></g>`;
      const name = (S.mgr.last || 'boss').toUpperCase().slice(0, 14);
      body = `<defs>${grad('fwr', '#1e293b', '#0b1120')}<radialGradient id="fws${n}"><stop offset="0" stop-color="#fef3c7" stop-opacity=".55"/><stop offset="1" stop-color="#fef3c7" stop-opacity="0"/></radialGradient></defs>
        <rect width="640" height="260" fill="url(#fwr${n})"/><g opacity=".55">${wall}</g>
        <ellipse cx="320" cy="140" rx="230" ry="150" fill="url(#fws${n})"/>${row}
        <rect x="${320 - name.length * 6 - 70}" y="80" width="${name.length * 12 + 140}" height="24" rx="5" fill="#0f172a" opacity=".9" stroke="#fcd34d" stroke-opacity=".6"/>${tx(320, 97, 'THANK YOU, ' + name, 13, '#fcd34d', 'text-anchor="middle" letter-spacing="2.5"')}
        ${figureSvg(320, 250, 0.95, { pose: o.pose || 'one', tie: o.tie || '#7c3aed', mood: 'happy' })}
        <path d="M190 204 H450 L460 262 H180z" fill="#111827"/><rect x="186" y="200" width="268" height="7" rx="2" fill="#475569"/>
        ${[250, 290, 350, 390].map((x2, i) => `<g transform="translate(${x2} 204) rotate(${(i - 1.5) * 8})"><path d="M0 0 V-22" stroke="#111827" stroke-width="3"/><rect x="-5" y="-34" width="10" height="13" rx="5" fill="#1f2937"/><rect x="-6" y="-24" width="12" height="7" rx="1.5" fill="${['#dc2626', '#2563eb', '#f59e0b', '#16a34a'][i]}"/></g>`).join('')}
        ${crowd}${flash(90, 150, 0)}${flash(560, 120, 1)}${flash(170, 70, 2)}${flash(480, 190, 0)}${flash(40, 60, 1)}${flash(610, 220, 2)}`;
    } else if (kind === 'hospital') {
      // A health scare: a hospital bed, a heart monitor, and flowers in the colours of the club you loved most.
      const L = D.LOOK; const lk = S.mgr.look; const fc = o.p || '#2563eb', fs = o.s || '#fff';
      const face = place(portraitSvg(lk, '#00000000', true), -40, -40, 80, 80);
      const tx = (x, y, t, size, fill, extra = '') => `<text x="${x}" y="${y}" font-size="${size}" font-weight="800" fill="${fill}" font-family="system-ui" ${extra}>${t}</text>`;
      body = `<defs>${grad('hw', '#cbd5e1', '#94a3b8')}${grad('hfl', '#64748b', '#475569')}<radialGradient id="hwin${n}"><stop offset="0" stop-color="#e0f2fe" stop-opacity=".9"/><stop offset="1" stop-color="#e0f2fe" stop-opacity="0"/></radialGradient></defs>
        <rect width="640" height="260" fill="url(#hw${n})"/><rect y="200" width="640" height="60" fill="url(#hfl${n})"/>
        <rect x="430" y="26" width="150" height="110" rx="4" fill="#bae6fd" stroke="#e2e8f0" stroke-width="6"/><path d="M505 26 V136 M430 81 H580" stroke="#e2e8f0" stroke-width="4"/><circle cx="505" cy="80" r="110" fill="url(#hwin${n})"/>
        <g transform="translate(64 40)"><rect width="120" height="84" rx="8" fill="#0f172a" stroke="#334155" stroke-width="4"/><path class="ecg" d="M6 50 H34 L40 40 L46 62 L54 18 L62 70 L68 50 H114" stroke="#22c55e" stroke-width="2.6" fill="none" stroke-linejoin="round"/>${tx(100, 20, '72', 14, '#22c55e', 'text-anchor="end"')}${tx(12, 20, 'HR', 9, '#4ade80')}</g>
        <path d="M124 124 V200" stroke="#64748b" stroke-width="4"/><path d="M190 30 V200" stroke="#94a3b8" stroke-width="3"/><rect x="180" y="38" width="20" height="30" rx="5" fill="#e0f2fe" stroke="#94a3b8"/><path d="M190 68 C200 120 230 150 260 158" stroke="#cbd5e1" stroke-width="2" fill="none"/>
        <rect x="200" y="140" width="300" height="20" rx="6" fill="#e2e8f0"/><rect x="196" y="100" width="12" height="100" rx="4" fill="#94a3b8"/><rect x="492" y="120" width="12" height="80" rx="4" fill="#94a3b8"/>
        <rect x="200" y="158" width="300" height="12" fill="#64748b"/><path d="M210 170 v30 M490 170 v30" stroke="#475569" stroke-width="6"/>
        <ellipse cx="250" cy="130" rx="46" ry="16" fill="#f8fafc" stroke="#cbd5e1"/>
        <g transform="translate(252 112) rotate(-12)">${face}</g>
        <path d="M282 122 Q380 100 492 124 L492 146 H282z" fill="${fc}" opacity=".9"/><path d="M282 122 Q380 100 492 124" stroke="${fs}" stroke-width="3" fill="none" opacity=".8"/>
        <path d="M300 128 Q330 118 360 126" stroke="${fs}" stroke-width="10" stroke-linecap="round" opacity=".55"/>
        <g transform="translate(556 200)"><rect x="-26" y="-20" width="52" height="40" rx="4" fill="#78350f"/><path d="M-10 -20 v-40 M0 -20 v-52 M10 -20 v-38" stroke="#15803d" stroke-width="3"/>${[[-12, -62, fc], [0, -76, fs], [12, -60, fc], [-4, -52, '#f472b6'], [8, -44, fs]].map(([x2, y2, c2]) => `<circle cx="${x2}" cy="${y2}" r="9" fill="${c2}" stroke="#0002"/>`).join('')}<rect x="8" y="-90" width="50" height="26" rx="3" fill="#fff" stroke="#cbd5e1" transform="rotate(10)"/>${tx(33, -73, 'Get well', 8, '#0f172a', 'text-anchor="middle" transform="rotate(10)"')}</g>`;
    } else if (kind === 'sacked') {
      let rain = ''; for (let k = 0; k < 60; k++) rain += `<path class="rain r${k % 3}" d="M${(k * 37) % 660} ${(k * 53) % 260}l-8 18" stroke="#93c5fd" stroke-width="1.6" opacity=".6"/>`;
      const box = `<g transform="translate(0 -70)"><path d="M-26 0h52l-5 34h-42z" fill="#b45309"/><path d="M-26 0l8 -8h36l8 8z" fill="#d97706"/><circle cx="-8" cy="-6" r="7" fill="#16a34a"/><rect x="4" y="-12" width="10" height="12" rx="2" fill="#f8fafc"/></g>`;
      const snapper = x2 => `<g transform="translate(${x2} 232)"><circle cy="-46" r="9" fill="#0f172a"/><path d="M-12 0 C-12 -30 12 -30 12 0z" fill="#0f172a"/><rect x="${x2 < 320 ? 4 : -20}" y="-48" width="16" height="11" rx="2" fill="#334155"/><circle class="flash f${x2 % 3}" cx="${x2 < 320 ? 22 : -22}" cy="-44" r="14" fill="#fff" opacity=".0"/></g>`;
      body = `<defs>${grad('night', '#020617', '#1e293b')}</defs><rect width="640" height="260" fill="url(#night${n})"/>
        <path d="M60 150 C120 90 520 90 580 150 L580 180 L60 180z" fill="#111827"/><rect x="90" y="40" width="6" height="120" fill="#334155"/><rect x="74" y="32" width="38" height="14" rx="3" fill="#1f2937"/><rect x="544" y="40" width="6" height="120" fill="#334155"/><rect x="528" y="32" width="38" height="14" rx="3" fill="#1f2937"/>
        <rect y="180" width="640" height="80" fill="#0b1120"/><path d="M0 200h640" stroke="#1e293b" stroke-width="2"/>
        ${snapper(110)}${snapper(530)}${figureSvg(330, 236, 0.85, { pose: 'box', sad: true, tie: '#475569', extra: box })}${rain}`;
    }
    return `<svg class="scene-svg" viewBox="0 0 640 260" aria-hidden="true">${body}</svg>`;
  }
  let sceneN = 0;
  // Big moments (a trophy parade, an award, the end of a career) stay on screen until you tap Continue, so there's time to take a screenshot.
  // Skip never hurries them; everything else plays and moves on by itself.
  const HOLD_SCENES = new Set(['parade', 'ceremony', 'hospital', 'farewell']);
  function holdOn(el, label = 'Continue') {
    return new Promise(res => {
      const prev = hurry; hurry = false;
      const btn = h('button', { type: 'button', class: 'btn hold-go', onclick: e => { e.stopPropagation(); bar.remove(); hurry = prev && !!$('#skip-hint'); res(); } }, label, h('span', { 'aria-hidden': 'true' }, ' ▸'));
      const bar = h('div', { class: 'hold-bar' }, h('small', {}, '📸 Take your time'), btn);
      el.append(bar); setTimeout(() => btn.focus && btn.focus({ preventScroll: true }), 50);
    });
  }
  async function showScene(kind, caption, o = {}) {
    if (reduceMotion || S.mode === 'simple') return;
    const desk = $('#desk'); desk.classList.remove('dim');
    const fig = h('figure', { class: 'scene scene-' + kind }, h('div', { class: 'scene-art', html: sceneSvg(kind, { ...o, n: ++sceneN }) }), h('figcaption', {}, caption));
    desk.replaceChildren(fig);
    if (HOLD_SCENES.has(kind)) { await new Promise(r => setTimeout(r, 900)); await holdOn(fig); } else await wait(2800);
  }

  // ---------- Retirement ----------
  // How each club remembers you: trophies, years in charge, wins, and how it ended.
  function clubVerdicts() {
    const by = {};
    S.rows.forEach(r => { if (r.sabbatical || !r.clubId || r.role !== 'head') return; const b = by[r.clubId] = by[r.clubId] || { id: r.clubId, seasons: 0, P: 0, W: 0, up: 0, sacked: false, first: r.age };
      b.seasons += r.seasons || 1; b.P += r.P || 0; b.W += r.W || 0; if ((r.tags || []).includes('up')) b.up += 1; b.sacked = (r.tags || []).includes('sacked'); });
    return Object.values(by).map(b => {
      const cups = S.trophies.filter(t => t.clubId === b.id); const pts = trophyTotal(cups); const wr = b.P ? b.W / b.P : 0;
      const score = pts + b.seasons * 1.5 + b.up * 4 + (wr - 0.4) * 20 - (b.sacked && !cups.length ? 6 : 0);
      const tier = score >= 40 || (cups.length >= 4) ? 'legend' : score >= 9 || cups.length ? 'loved' : b.sacked ? 'cold' : 'quiet';
      return { ...b, cups, pts, wr, score, tier };
    }).sort((a, b) => b.score - a.score);
  }
  const isHealthExit = () => S.endReason === 'forced' ? /health|body says no/i.test(S.endText || '') : /grateful to be well/i.test(S.endText || '');
  const TRIBUTE = {
    legend: ['A statue outside the ground? The fans have started a petition.', 'Forever one of us.', 'There will only ever be one.'],
    loved: ['Thank you, boss. Enjoy it.', 'You gave us nights we will never forget.', 'Always welcome back here.'],
    cold: ['No comment from the club.', 'A short statement. Very short.'],
  };
  async function retirementShow() {
    if (S.retireShown) return; S.retireShown = true; save();
    if (reduceMotion || S.mode === 'simple') return;
    const desk = $('#desk'); desk.classList.remove('dim');
    const V = clubVerdicts(); const fond = V.filter(v => v.tier === 'legend' || v.tier === 'loved'); const best = V[0] ? club(V[0].id) : null;
    // A health scare: no press conference, just the hospital.
    if (isHealthExit()) {
      await showScene('hospital', `A health scare. The doctors are clear: it's time to stop.${best ? ` The flowers are from ${best.name}.` : ''}`, { p: best ? best.p : '#2563eb', s: best ? best.s : '#fff' });
      if (fond.length) { const box = h('article', { class: 'memo memo-tour farewell' }, h('header', {}, h('span', { class: 'stamp' }, 'Get well soon'), h('small', {}, 'Messages')), h('div', { class: 'fw-list' }, fond.slice(0, 5).map(v => tributeRow(v, true)))); desk.replaceChildren(box); await holdOn(box); }
      return;
    }
    // The press conference: badges of the clubs that remember you fondly.
    await showScene('farewell', fond.length ? `One last press conference. ${fond.length === 1 ? club(fond[0].id).name + ' sent' : fond.length + ' of your old clubs sent'} their badges.` : 'One last press conference.', { clubs: fond.map(v => v.id), tie: best ? best.p : '#7c3aed' });
    // The speech: three lines, and the room reacts to each.
    const R = S.rival; const rv = R && R.name ? R.name.split(' ')[0] : null; const beat = R ? rivalryScore(S.mgr.peak, S.trophies, S.over) > rivalryScore(R.peak, R.trophies, R.over) : false;
    const firstHead = V.slice().sort((a, b) => a.first - b.first)[0];
    const lines = [
      ['Open with…', [
        ['Thank the fans', 'The fans made it all worth it.', fond.length ? 2 : 1],
        ['Thank your family', 'My family carried me through every bad Saturday.', 1.5],
        ['Keep it short', 'I am not one for speeches.', 0.5]]],
      ['Then…', [
        best ? [`Thank ${best.name}`, `${best.name} is where it all came good.`, V[0].tier === 'legend' ? 3 : V[0].tier === 'loved' ? 2 : 0] : null,
        firstHead && firstHead.id !== (best && best.id) ? [`Thank ${club(firstHead.id).name}`, `${club(firstHead.id).name} gave me my first chance.`, firstHead.tier === 'cold' ? -1 : firstHead.tier === 'quiet' ? 0.5 : 2] : null,
        ['Thank the players', 'The players did the hard part. I just pointed.', 1.5]].filter(Boolean)],
      ['And finish with…', [
        rv ? [`A dig at ${rv}`, beat ? `${rv}? Count the medals.` : `Say hi to ${rv} for me.`, beat ? 2.5 : -1.5] : null,
        ['Promise to come back', 'Never say never.', 1],
        ['Drop the mic', 'That is all. Thank you.', S.trophies.length >= 5 ? 2.5 : -0.5]].filter(Boolean)],
    ];
    const memo = h('article', { class: 'memo memo-event farewell' });
    const said = h('div', { class: 'fw-said' }); const meter = h('i'); const mood = h('b', {}, 'The room is quiet');
    memo.append(h('header', {}, h('span', { class: 'stamp' }, 'Farewell'), h('small', {}, `Age ${S.mgr.age} · ${S.trophies.length} troph${S.trophies.length === 1 ? 'y' : 'ies'}`)),
      h('h3', {}, 'Your last words as a manager'), h('div', { class: 'fw-meter' }, h('div', { class: 'fw-bar' }, meter), mood), said);
    desk.replaceChildren(memo);
    let total = 0;
    for (const [q, opts] of lines) {
      const pickEl = h('div', { class: 'options' }); memo.append(h('small', { class: 'fw-q' }, q), pickEl);
      const o = await new Promise(res => opts.forEach(x => pickEl.append(h('button', { type: 'button', class: 'option event-opt', onclick: () => res(x) }, h('div', { class: 'opt-main' }, h('b', {}, x[0]), h('small', { class: 'jan-hint' }, `“${x[1]}”`))))));
      pickEl.previousSibling.remove(); pickEl.remove();
      total += o[2]; const react = o[2] >= 2.5 ? ['👏👏👏', 'The room erupts'] : o[2] >= 1.5 ? ['👏', 'Warm applause'] : o[2] >= 0.5 ? ['🙂', 'Nods around the room'] : o[2] >= 0 ? ['😐', 'Polite silence'] : ['😬', 'Awkward laughter'];
      said.append(h('p', { class: 'fw-line' }, h('span', {}, `“${o[1]}”`), h('em', {}, `${react[0]} ${react[1]}`)));
      const pct = clamp((total + 1.5) / 9, 0, 1); meter.style.width = Math.round(pct * 100) + '%';
      mood.textContent = pct >= 0.8 ? 'Standing ovation' : pct >= 0.55 ? 'The room is with you' : pct >= 0.3 ? 'Polite applause' : 'Shuffling in seats';
      await wait(700);
    }
    const bonus = Math.round(clamp(total, -2, 8)); S.speech = { total, bonus }; const lg = legacy(); S.legacy = lg;
    const hof = store.get(HOF_KEY) || []; const me = hof.find(x => x.name === fullName() && x.trophies === S.trophies.length && x.P === S.totals.P); if (me) { me.score = lg.score; store.set(HOF_KEY, hof.sort((a, b) => (b.score || 0) - (a.score || 0)).slice(0, 10)); }
    save();
    memo.append(h('div', { class: 'verdict ' + (bonus >= 4 ? 'mg-good' : bonus < 0 ? 'mg-bad' : '') }, h('small', {}, mood.textContent), h('b', {}, `Legacy ${bonus >= 0 ? '+' : ''}${bonus}`)));
    if (bonus >= 5) confetti(80);
    await wait(1600);
    // The tributes: the clubs that loved you say so, and the ones that didn't, don't.
    if (V.length) {
      const list = h('div', { class: 'fw-list' }); memo.replaceChildren(h('header', {}, h('span', { class: 'stamp' }, 'Tributes'), h('small', {}, 'From your old clubs')), list);
      for (const v of V.filter(x => x.tier !== 'quiet').slice(0, 6)) { list.append(tributeRow(v)); await wait(650); }
      if (!list.children.length) list.append(h('p', { class: 'dtext' }, 'A quiet send-off. Football moves on fast.'));
      await holdOn(memo, 'See your legacy');
    } else await holdOn(memo, 'See your legacy');
  }
  function tributeRow(v, getWell) {
    const c = club(v.id); const used = tributeRow.used = tributeRow.used || new Set(); const pool = TRIBUTE[v.tier].filter(x => !used.has(x)); const say = (pool.length ? pool : TRIBUTE[v.tier])[Math.floor(rnd() * (pool.length || TRIBUTE[v.tier].length))]; used.add(say);
    const msg = getWell ? (v.tier === 'legend' ? 'Get well soon, legend.' : 'Thinking of you. Get well soon.') : say;
    return h('div', { class: 'fw-row ' + v.tier, style: `--club:${c.p}` }, shield(c, 30), h('div', { class: 'grow' }, h('b', {}, c.name), h('small', {}, `${v.seasons} season${v.seasons === 1 ? '' : 's'} · ${v.cups.length} troph${v.cups.length === 1 ? 'y' : 'ies'} · ${Math.round(v.wr * 100)}% wins`)), h('em', {}, `“${msg}”`));
  }

  // ---------- Phone call ----------
  function chairmanSvg(p) {
    return `<svg viewBox="0 0 120 140" class="chair-svg" aria-hidden="true"><circle cx="60" cy="42" r="26" fill="#0f172a"/><path d="M14 140c4-44 24-62 46-62s42 18 46 62z" fill="#0f172a"/><path d="M50 82l10 26 10-26z" fill="${p}"/><rect x="80" y="30" width="12" height="30" rx="5" fill="#e2e8f0" transform="rotate(18 86 45)"/></svg>`;
  }
  async function phoneCall(kind) {
    if (S.mode === 'simple') return;
    const c = S.job ? club(S.job.clubId) : null; const p = c ? c.p : '#334155'; const good = kind === 'extend';
    const scr = h('div', { class: 'ph2-screen' });
    const phone = h('div', { class: 'ph2 ' + (good ? 'good' : 'bad'), style: `--club:${p}` }, h('div', { class: 'ph2-notch' }), scr);
    const desk = $('#desk'); desk.classList.remove('dim'); desk.replaceChildren(h('div', { class: 'ph2-wrap' }, phone));
    // Incoming call
    scr.append(h('div', { class: 'ph2-in' }, h('small', {}, 'Incoming call'), h('div', { class: 'ph2-av ring', html: chairmanSvg(p) }), h('b', {}, 'The Chairman'), h('span', {}, c ? c.name : 'The board'),
      h('div', { class: 'ph2-btns' }, h('span', { class: 'ph2-dec' }, '✕'), h('span', { class: 'ph2-acc' }, '✆'))));
    await wait(1500);
    // In the call: a chat-style transcript
    const timer = h('span', { class: 'ph2-timer' }, '00:00'); let secs = 0;
    const tick = setInterval(() => { secs += 1; timer.textContent = '00:' + String(secs).padStart(2, '0'); }, 1000);
    const chat = h('div', { class: 'ph2-chat' });
    scr.replaceChildren(h('div', { class: 'ph2-head' }, h('div', { class: 'ph2-av sm', html: chairmanSvg(p) }), h('div', {}, h('b', {}, 'The Chairman'), timer)), chat);
    const them = async (t, ms = 1100) => { const dots = h('div', { class: 'bub them typing' }, h('i'), h('i'), h('i')); chat.append(dots); await wait(650); dots.remove(); chat.append(h('div', { class: 'bub them' }, t)); await wait(ms); };
    const you = async (t, ms = 900) => { chat.append(h('div', { class: 'bub you' }, t)); await wait(ms); };
    try {
      if (good) {
        await them('Boss. It’s about that final.'); await you('I know what was riding on it.');
        await them('You delivered when it mattered.'); await them('The board is fully behind you. Your job is safe.', 900);
      } else {
        await them('I’ll get straight to the point.'); await you('Go on…');
        await them('The board met this morning.'); await them('We’re letting you go. Thank you for everything.', 900);
      }
      phone.append(h('div', { class: 'ph2-stamp' }, good ? '✔ Job safe' : '✖ Sacked'));
      await wait(1500);
    } finally { clearInterval(tick); }
  }


  // ---------- Interviews for big jobs ----------
  function interviewGame(c) {
    return new Promise(resolve => {
      const P = D.PHILOSOPHIES; const exp = expectedRank(c);
      const values = pick([['trophies', 'trophies, right now'], ['project', 'a long-term project'], ['money', 'financial discipline']]);
      const styles = [c.profile, ...Object.keys(P).filter(k => k !== c.profile).sort(() => rnd() - 0.5).slice(0, 2)].sort(() => rnd() - 0.5);
      const qs = [
        { q: 'What football will you play here?', opts: styles.map(k => [`${P[k].name} football`, k === c.profile ? 2 : k === S.mgr.phil ? 1 : 0]) },
        { q: 'What is your plan for the squad?', opts: [['Sign proven stars', { trophies: 2, project: 0, money: 0 }[values[0]]], ['Promote the academy', { trophies: 0, project: 2, money: 1 }[values[0]]], ['Sell high, buy smart', { trophies: 1, project: 1, money: 2 }[values[0]]]].sort(() => rnd() - 0.5) },
        { q: 'Where will we finish this season?', opts: [['Champions', exp <= 2 ? 2 : 0], ['Top four', exp <= 2 ? 1 : exp <= 6 ? 2 : 0], ['Steady progress', exp > 6 ? 2 : exp > 3 ? 1 : 0]] },
      ];
      let k = 0, score = 0;
      const qEl = h('h4', { class: 'iv-q' }); const optsEl = h('div', { class: 'options' }); const faces = h('div', { class: 'iv-faces' }, '🙂 😐 🙂'); const result = h('div');
      const memo = h('article', { class: 'memo minigame memo-offer interview' },
        h('header', {}, h('span', { class: 'stamp' }, 'Interview'), h('small', {}, c.name)),
        h('div', { class: 'memo-title' }, shield(c, 40), h('div', {}, h('h3', {}, `${c.name} want to meet you`), h('p', { class: 'dtext' }, `Three board members, one table. Word is they value ${values[1]}.`))),
        faces, qEl, optsEl, result);
      const ask = () => {
        const q = qs[k]; qEl.textContent = `${k + 1}/3 · ${q.q}`; optsEl.replaceChildren(...q.opts.map(([label, pts]) => h('button', { type: 'button', class: 'option event-opt', onclick: async () => {
          [...optsEl.children].forEach(b => { b.disabled = true; }); score += pts;
          faces.textContent = pts === 2 ? '😃 🙂 😃' : pts === 1 ? '🙂 😐 🙂' : '😐 🙁 😒';
          await wait(reduceMotion ? 100 : 650); k += 1;
          if (k < qs.length) { ask(); return; }
          const res = score >= 5 ? 'great' : score >= 3 ? 'ok' : 'fail';
          result.replaceChildren(h('div', { class: 'verdict ' + (res === 'fail' ? 'mg-bad' : 'mg-good') }, h('small', {}, 'The board decides'), h('b', {}, res === 'great' ? 'They loved you. Full backing from day one.' : res === 'ok' ? 'You got the job.' : 'They went another way.')));
          if (res === 'great') confetti(30);
          await wait(reduceMotion ? 300 : 1300); resolve(res);
        } }, h('div', { class: 'opt-main' }, h('b', {}, label)))));
      };
      ask(); $('#desk').classList.remove('dim'); $('#desk').replaceChildren(memo);
    });
  }

  // ---------- Team-talk finals ----------
  function finalHead(f) {
    const c = f.type === 'world' ? null : club(f.clubId);
    const us = c ? shield(c, 44) : h('span', { class: 'flag huge' }, A.flag(f.nation));
    const them = f.opp.flag ? h('span', { class: 'flag huge' }, A.flag(f.opp.flag)) : shield(f.opp, 44);
    return { c, us, them, usName: c ? c.name : nationBy(f.nation).name };
  }
  const ultBanner = f => (S.job && S.job.finalUltimatum && f.type !== 'world' ? h('div', { class: 'ult-banner' }, '⚠ The board has spoken: win this final or you are sacked.') : null);
  function teamTalkEl(f) {
    const { us, them, usName } = finalHead(f);
    const base = clamp(0.4 + ((f.myQ || 70) - ((f.opp && f.opp.q) || f.myQ || 70)) * 0.02 + (has('biggame') ? 0.05 : 0), 0.15, 0.7);
    const sit = pick(['behind', 'level', 'ahead']); const sc = { behind: '0 – 1', level: '1 – 1', ahead: '1 – 0' }[sit];
    const sitAdj = { behind: -0.15, level: 0, ahead: 0.15 }[sit];
    const talks = [['Fire them up', 'Raise the volume.', 'behind'], ['Stay calm, trust the plan', 'Keep your voice down.', 'ahead'], ['Change the shape', 'Grab the whiteboard.', 'level']].sort(() => rnd() - 0.5);
    const memo = h('article', { class: 'memo memo-final talk' },
      h('header', {}, h('span', { class: 'stamp' }, 'Final'), h('small', {}, 'Age ' + f.age)), h('h3', {}, f.name + ' final'), ultBanner(f),
      h('div', { class: 'so-teams' }, h('div', { class: 'so-team' }, us, h('small', {}, usName)), h('b', { class: 'so-score' }, sc), h('div', { class: 'so-team' }, them, h('small', {}, f.opp.name))),
      h('p', { class: 'so-msg' }, `Half-time. ${sit === 'behind' ? 'You are a goal down.' : sit === 'ahead' ? 'You lead, but it is tense.' : 'All square.'} The dressing room goes quiet. What do you say?`));
    const opts = h('div', { class: 'options' }, talks.map(([label, hint, fits]) => {
      const pens = 0.18; const win = clamp(base + sitAdj + (fits === sit ? 0.12 : -0.05), 0.06, 0.8 - pens);
      return h('button', { type: 'button', class: 'option event-opt', onclick: async () => {
        if (busy) return; busy = true; [...opts.children].forEach(b => { b.disabled = true; });
        const roll = rnd();
        if (roll < win) { await wait(reduceMotion ? 50 : 500); finishFinal(true, memo, f, 'talk').catch(recover); }
        else if (roll < win + pens) { busy = false; memo.replaceWith(shootoutEl(f, 'Still level after extra time. Penalties!')); }
        else { await wait(reduceMotion ? 50 : 500); finishFinal(false, memo, f, 'talk').catch(recover); }
      } }, h('div', { class: 'opt-main' }, h('b', {}, label), h('div', { class: 'outs' }, h('i', {}, hint))));
    }));
    memo.append(opts);
    return memo;
  }

  // ---------- Penalty shootout ----------
  // Three kicks each, then sudden death. Pick a corner; the keeper guesses.
  function shootoutEl(f, opening) {
    const c = f.type === 'world' ? null : club(f.clubId);
    const us = c ? shield(c, 44) : h('span', { class: 'flag huge' }, A.flag(f.nation));
    const them = f.opp.flag ? h('span', { class: 'flag huge' }, A.flag(f.opp.flag)) : shield(f.opp, 44);
    const usName = c ? c.name : nationBy(f.nation).name;
    const st = { us: [], them: [], round: 0, over: false };
    const score = h('b', { class: 'so-score' }, '0 – 0');
    const dots = side => h('div', { class: 'so-dots' }, [0, 1, 2].map(() => h('i')));
    const usDots = dots(), themDots = dots();
    const msg = h('p', { class: 'so-msg' }, opening || 'Level after extra time. It goes to penalties. Pick your corner.');
    const ball = h('span', { class: 'so-ball' }, '⚽'); const keeper = h('span', { class: 'so-keeper' }, '🧤');
    const zones = ['Left', 'Middle', 'Right'].map((label, d) => h('button', { type: 'button', class: 'so-zone', onclick: () => kick(d) }, h('span', {}, label)));
    const goal = h('div', { class: 'so-goal' }, ...zones, keeper, ball);
    const memo = h('article', { class: 'memo memo-final shootout' },
      h('header', {}, h('span', { class: 'stamp' }, 'Final'), h('small', {}, 'Age ' + f.age)),
      h('h3', {}, f.name + ' final'), ultBanner(f),
      h('div', { class: 'so-teams' }, h('div', { class: 'so-team' }, us, h('small', {}, usName), usDots), score, h('div', { class: 'so-team' }, them, h('small', {}, f.opp.name), themDots)),
      goal, msg);
    const paint = () => {
      score.textContent = `${st.us.filter(Boolean).length} – ${st.them.filter(Boolean).length}`;
      const fill = (box, list) => { while (box.children.length < Math.max(3, list.length)) box.append(h('i')); [...box.children].forEach((d, k) => { d.className = k < list.length ? (list[k] ? 'in' : 'miss') : ''; }); };
      fill(usDots, st.us); fill(themDots, st.them);
    };
    const tally = l => l.filter(Boolean).length;
    function decided() {
      const u = tally(st.us), t = tally(st.them), nu = st.us.length, nt = st.them.length;
      if (nu <= 3 && nt <= 3) { if (u > t + (3 - nt)) return 'win'; if (t > u + (3 - nu)) return 'lose'; if (nu === 3 && nt === 3 && u !== t) return u > t ? 'win' : 'lose'; return null; }
      if (nu === nt && u !== t) return u > t ? 'win' : 'lose';
      return null;
    }
    async function kick(dir) {
      if (st.over || busy) return; busy = true;
      zones.forEach(z => { z.disabled = true; });
      const dive = Math.floor(rnd() * 3); const scored = dive !== dir && rnd() > 0.05;
      goal.dataset.ball = dir; goal.dataset.keeper = dive; goal.classList.add('kicked');
      await wait(reduceMotion ? 50 : 550);
      st.us.push(scored); msg.textContent = scored ? 'GOAL!' : dive === dir ? 'Saved!' : 'Off the post!'; msg.className = 'so-msg ' + (scored ? 'good' : 'bad'); paint();
      let res = decided();
      if (!res) {
        await wait(reduceMotion ? 50 : 650);
        const theirs = rnd() < (has('biggame') ? 0.64 : 0.72);
        st.them.push(theirs); msg.textContent = theirs ? `${f.opp.name} score.` : `${f.opp.name} miss!`; msg.className = 'so-msg ' + (theirs ? 'bad' : 'good'); paint();
        res = decided();
      }
      goal.classList.remove('kicked'); delete goal.dataset.ball; delete goal.dataset.keeper;
      if (res) { st.over = true; await wait(reduceMotion ? 50 : 500); finishFinal(res === 'win', memo, f).catch(recover); return; }
      await wait(reduceMotion ? 30 : 350);
      busy = false; zones.forEach(z => { z.disabled = false; });
      if (st.us.length >= 3 && st.us.length === st.them.length) msg.textContent = 'Sudden death. Pick your corner.';
    }
    return memo;
  }
  // The same final, both of you in it: a real shootout. Each round you take a kick, then go in goal for theirs.
  function duelShootoutEl(f) {
    const v = f.vs; const nm = v.name.split(' ')[0]; const host = S.online.role === 'host'; const c = club(f.clubId);
    const du = S.online.duel && S.online.duel.key === f.key && S.online.duel.t === v.t ? S.online.duel : (S.online.duel = { t: v.t, key: f.key, picks: [] });
    const st = { us: [], them: [], over: false }; const tok = ONL.duelTok = (ONL.duelTok || 0) + 1; const live = () => ONL.duelTok === tok && memo.isConnected;
    const score = h('b', { class: 'so-score' }, '0 – 0');
    const dots = () => h('div', { class: 'so-dots' }, [0, 1, 2].map(() => h('i')));
    const usDots = dots(), themDots = dots();
    const phase = h('div', { class: 'duel-phase' }); const msg = h('p', { class: 'so-msg' });
    const ball = h('span', { class: 'so-ball' }, '⚽'); const keeper = h('span', { class: 'so-keeper' }, '🧤');
    let onPick = null;
    const zones = ['Left', 'Middle', 'Right'].map((label, d) => h('button', { type: 'button', class: 'so-zone', disabled: true, onclick: () => { if (onPick) { const fn = onPick; onPick = null; zones.forEach(z => { z.disabled = true; }); fn(d); } } }, h('span', {}, label)));
    const goal = h('div', { class: 'so-goal' }, ...zones, keeper, ball);
    const memo = h('article', { class: 'memo memo-final shootout duel' },
      h('header', {}, h('span', { class: 'stamp' }, 'Final'), h('small', {}, 'Age ' + f.age)),
      h('h3', {}, `${f.name} final: you v ${nm}`), ultBanner(f),
      h('div', { class: 'so-teams' }, h('div', { class: 'so-team' }, shield(c, 44), h('small', {}, c.name), usDots), score, h('div', { class: 'so-team' }, shield(f.opp, 44), h('small', {}, `${f.opp.name} (${nm})`), themDots)),
      phase, goal, msg);
    const paint = () => {
      score.textContent = `${st.us.filter(Boolean).length} – ${st.them.filter(Boolean).length}`;
      const fill = (box, list) => { while (box.children.length < Math.max(3, list.length)) box.append(h('i')); [...box.children].forEach((d, k) => { d.className = k < list.length ? (list[k] ? 'in' : 'miss') : ''; }); };
      fill(usDots, st.us); fill(themDots, st.them);
    };
    const tally = l => l.filter(Boolean).length;
    const decided = () => {
      const u = tally(st.us), t = tally(st.them), nu = st.us.length, nt = st.them.length;
      if (nu <= 3 && nt <= 3) { if (u > t + (3 - nt)) return 'win'; if (t > u + (3 - nu)) return 'lose'; if (nu === 3 && nt === 3 && u !== t) return u > t ? 'win' : 'lose'; return null; }
      if (nu === nt && u !== t) return u > t ? 'win' : 'lose';
      return null;
    };
    const ask = (mode, text) => new Promise(res => { phase.className = 'duel-phase ' + mode; phase.textContent = mode === 'kick' ? '⚽ Your penalty' : '🧤 You\'re in goal'; msg.textContent = text; msg.className = 'so-msg'; goal.classList.toggle('gk', mode === 'dive'); zones.forEach(z => { z.disabled = false; }); onPick = res; });
    const shot = async (kick, dive, scored, mineKick, fast) => {
      goal.classList.toggle('gk', !mineKick); goal.dataset.ball = kick; goal.dataset.keeper = dive; goal.classList.add('kicked');
      await wait(reduceMotion || fast ? 60 : 650);
      (mineKick ? st.us : st.them).push(scored); paint();
      msg.textContent = mineKick ? (scored ? 'GOAL!' : dive === kick ? `${nm} saves it!` : 'Off the post!') : (scored ? `${nm} scores.` : dive === kick ? 'You save it!' : `${nm} hits the post!`);
      msg.className = 'so-msg ' + (scored === mineKick ? 'good' : 'bad');
      if (!fast && !reduceMotion) { score.classList.remove('bump'); void score.offsetWidth; score.classList.add('bump'); }
      await wait(reduceMotion || fast ? 60 : 1000);
      goal.classList.remove('kicked'); delete goal.dataset.ball; delete goal.dataset.keeper;
      await wait(reduceMotion || fast ? 30 : 250);
    };
    const luck = (j) => seeded(`${S.online.seed}|${v.t}|${f.key}|kick${j}`)() > 0.05;
    // A cutscene inside the shootout card, so the shootout itself stays put underneath.
    const scene = async (kind, caption, o2) => {
      if (reduceMotion || S.mode === 'simple' || !live()) return;
      const fig = h('figure', { class: 'scene so-scene scene-' + kind }, h('div', { class: 'scene-art', html: sceneSvg(kind, { clubId: c.id, other: f.vs.otherClub || null, p: c.p, s: c.s, n: ++sceneN, ...o2 }) }), h('figcaption', {}, caption));
      memo.classList.add('so-intro'); memo.prepend(fig); fig.scrollIntoView({ block: 'center', behavior: 'smooth' });
      await wait(3200); fig.remove(); memo.classList.remove('so-intro');
    };
    const done = async res => {
      if (!live()) return; st.over = true; du.res = res; save(); phase.textContent = ''; phase.className = 'duel-phase';
      await wait(reduceMotion ? 50 : 700);
      if (!du.outro) { du.outro = true; save(); await scene('rivalpensend', res === 'win' ? `You hold your nerve. ${nm} has to watch you lift it.` : `${nm} wins it on penalties. You can't look.`, { won: res === 'win' }); }
      if (res === 'win') confetti(60);
      finishFinal(res === 'win', memo, f).catch(recover);
    };
    (async () => {
      await wait(30); busy = true;
      if (du.res) { done(du.res); return; }
      if (!du.intro) { await scene('rivalpens', `Level after extra time. It's you against ${nm}, one kick at a time.`); du.intro = true; save(); }
      du.picks = du.picks || [];
      // One kick at a time: the host's side kicks first, then you swap. Each kick, the kicker picks a corner and the keeper picks a dive.
      for (let j = 0; !st.over; j++) {
        const fast = du.picks.length > j; const myKick = (j % 2 === 0) === host; const round = Math.floor(j / 2);
        if (du.picks.length <= j) {
          const sd = round >= 3 ? 'Sudden death. ' : `Kick ${j + 1}. `;
          du.picks.push(await ask(myKick ? 'kick' : 'dive', myKick ? `${sd}Your penalty. Pick your corner, ${nm} is in goal.` : `${sd}${nm} steps up. Which way do you dive?`));
          save();
        }
        await onlinePut('f', { t: v.t, key: f.key, so: { p: du.picks } });
        phase.className = 'duel-phase wait'; phase.textContent = '⏳ Waiting'; msg.textContent = myKick ? `Ball on the spot. Waiting for ${nm} to pick a dive…` : `Waiting for ${nm} to place the ball…`; msg.className = 'so-msg';
        setOnlineStatus(`Final · waiting for ${nm}…`);
        const th = await onlineWait(() => { const x = roomVal(otherSide(), 'f'); if (x && x.t === v.t && x.key === f.key && x.so && x.so.p && x.so.p.length > j) return x.so; const p2 = otherProfile(); return p2 && p2.done ? { gone: true } : null; });
        setOnlineStatus(''); if (!live()) return;
        if (th.gone) { msg.textContent = `${nm} has left the game. The trophy is yours.`; await done('win'); return; }
        phase.className = 'duel-phase ' + (myKick ? 'kick' : 'dive'); phase.textContent = myKick ? '⚽ Your penalty' : `⚽ ${nm}'s penalty`;
        const kick = myKick ? du.picks[j] : th.p[j]; const dive = myKick ? th.p[j] : du.picks[j];
        await shot(kick, dive, kick !== dive && luck(j), myKick, fast);
        const res = decided(); if (res) { await done(res); return; }
      }
    })().catch(recover);
    return memo;
  }
  function raceEl(r) {
    const c = club(r.clubId); const rv = club(r.rivalId); const L = D.LEAGUES[r.league];
    const others = D.CLUBS.map(x => club(x.id)).filter(x => x.league === r.league && x.id !== c.id && x.id !== rv.id);
    const near = (q, not) => others.filter(x => x !== not).sort((a, b) => Math.abs(a.q - q) - Math.abs(b.q - q))[Math.floor(rnd() * 3)] || others.find(x => x !== not) || others[0];
    const o1 = near(r.oppQ); const o2 = near(r.opp2Q, o1); // two different opponents
    const st = raceSetup(r); st.tac = raceTac(r);
    const where = st.d > 0 ? `You're a point clear of ${rv.name}.` : st.d < 0 ? `You're a point behind ${rv.name}.` : st.gd > 0 ? `Level on points with ${rv.name}, but you're top on goal difference.` : `Level on points with ${rv.name}, who are top on goal difference.`;
    const score = () => h('b', { class: 'race-sc' }, '0 – 0');
    const line = (x, y, sc, cls, label) => h('div', { class: 'race-match ' + cls }, h('small', { class: 'race-lbl' }, label), h('div', { class: 'race-row' }, h('span', { class: 'race-side' }, shield(x, 28), h('span', {}, x.name)), sc, h('span', { class: 'race-side away' }, h('span', {}, y.name), shield(y, 28))));
    const mySc = score(); const thSc = score();
    const clock = h('b', { class: 'race-clock' }, "0'");
    const bar = h('i', { class: 'race-bar-fill' });
    const table = h('div', { class: 'race-table' });
    const feed = h('ol', { class: 'race-feed' });
    let stance = 'bal'; let running = false; let over = false;
    // Title odds: what your current approach and shape give you from here. It moves with every goal and every change you make.
    const oddsB = h('b', {}, '–'); const oddsBar = h('i', {}); const oddsNote = h('small', { class: 'race-odds-note' });
    const odds = h('div', { class: 'race-odds' }, h('small', {}, 'Title chance'), oddsB, h('span', { class: 'race-odds-bar' }, oddsBar), oddsNote);
    const showOdds = () => {
      st.tac = raceTac(r); const p = raceOdds(st, stance); const pc = Math.round(p * 100);
      oddsB.textContent = pc + '%'; oddsBar.style.width = pc + '%'; odds.className = 'race-odds ' + (p >= 0.5 ? 'good' : 'bad');
      const fit = shapeEdge(c, S.mgr.formation); oddsNote.textContent = `${S.mgr.formation}: ${fit >= 1.5 ? 'suits this squad' : fit >= 0 ? 'a fair fit' : 'a poor fit for this squad'} · ${(STANCES.find(x => x[0] === stance) || [])[2] || ''}`;
    };
    // A live two-team table: points and goal difference move with every goal.
    const showStand = (flip) => {
      const dp = st.d + racePts(st.m[0], st.m[1]) - racePts(st.t[0], st.t[1]); const dg = st.gd + (st.m[0] - st.m[1]) - (st.t[0] - st.t[1]); const top = raceTop(st);
      const gap = dp ? `${Math.abs(dp)} pt${Math.abs(dp) === 1 ? '' : 's'} clear` : dg ? `level on points · ${Math.abs(dg)} better GD` : 'level on points and GD · goals scored';
      const row = (x, mine, lead) => h('div', { class: 'rt-row' + (lead ? ' lead' : '') + (mine ? ' mine' : '') }, h('b', { class: 'rt-pos' }, lead ? '1' : '2'), shield(x, 22), h('span', { class: 'rt-name' }, x.name + (mine ? ' (you)' : '')), h('span', { class: 'rt-tag' }, lead ? '🏆 ' + gap : ''));
      table.className = 'race-table ' + (top ? 'good' : 'bad') + (flip ? ' flip' : '');
      table.replaceChildren(h('small', { class: 'rt-head' }, 'As it stands'), ...(top ? [row(c, true, true), row(rv, false, false)] : [row(rv, false, true), row(c, true, false)]));
      if (flip) setTimeout(() => table.classList.remove('flip'), 700);
    };
    const ICON = { 'race-good': '⚽', 'race-bad': '⚽', 'race-tac': '📋', '': '⏱️' };
    const say = (txt, cls) => { [...feed.children].forEach(li => li.classList.remove('new')); feed.prepend(h('li', { class: cls + ' new' }, h('span', { class: 'rf-ico' }, ICON[cls] || '•'), h('b', {}, st.min + "'"), h('span', {}, txt))); while (feed.children.length > 4) feed.lastChild.remove(); };
    const STANCES = [['hold', '🛡️', 'Shut up shop', 'Protect what you have'], ['bal', '⚖️', 'Balanced', 'Play your game'], ['push', '⚔️', 'Push for goals', 'Commit more men forward'], ['all', '🔥', 'All-out attack', 'Everything forward']];
    const meter = (label, v, max, cls) => h('span', { class: 'rs-meter ' + cls }, h('small', {}, label), h('i', {}, h('b', { style: `width:${Math.round(v / max * 100)}%` })));
    const btns = h('div', { class: 'race-stances', role: 'group', 'aria-label': 'Your approach' }, STANCES.map(([k, ico, label, hint]) => h('button', { type: 'button', class: 'race-st' + (k === stance ? ' on' : ''), 'data-k': k, title: hint, 'aria-pressed': String(k === stance),
      onclick: () => { if (over) return; stance = k; [...btns.children].forEach(b => { b.classList.toggle('on', b.dataset.k === k); b.setAttribute('aria-pressed', String(b.dataset.k === k)); }); if (running) say(`You switch to: ${label}.`, 'race-tac'); showOdds(); } },
      h('span', { class: 'rs-ico' }, ico), h('b', {}, label), h('small', {}, hint), meter('Goals', RACE_STANCE[k][0], 1.75, 'att'), meter('Risk', RACE_STANCE[k][1], 2.9, 'risk'))));
    const go = h('button', { type: 'button', class: 'btn race-go' }, '▶ Kick off');
    const memo = h('article', { class: 'memo memo-final race' },
      h('header', {}, h('span', { class: 'stamp' }, 'Final day'), h('small', {}, 'Age ' + r.age)),
      h('h3', {}, `${L.name}: the title decider`),
      h('p', { class: 'race-intro' }, where + ' Both games kick off together. Watch their score and pick your moment.'),
      h('div', { class: 'race-board' },
        h('div', { class: 'race-top' }, h('small', {}, L.name + ' · final day'), clock),
        h('div', { class: 'race-bar' }, bar, h('span', { class: 'race-ht' })),
        line(c, o1, mySc, 'mine', 'Your match'), line(rv, o2, thSc, 'theirs', 'Meanwhile'), table),
      h('small', { class: 'race-pick' }, 'Your approach · change it any time, and your formation counts too'), btns, odds, feed, go);
    showStand(); showOdds(); memo._odds = showOdds;
    const pop = el => { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); };
    go.onclick = async () => {
      if (running || busy) return; running = true; busy = true; go.remove();
      say('Kick-off at both grounds.', '');
      const tick = reduceMotion ? 30 : 170;
      while (st.min < 90) {
        const before = raceTop(st);
        const goals = raceStep(st, stance);
        clock.textContent = st.min + "'"; bar.style.width = (st.min / 90 * 100) + '%';
        goals.forEach(g => {
          if (g === 'm0') say(`GOAL! ${c.name} score. ${c.short} ${st.m[0]}–${st.m[1]} ${o1.short}`, 'race-good');
          if (g === 'm1') say(`${o1.name} score against you. ${st.m[0]}–${st.m[1]}`, 'race-bad');
          if (g === 't0') say(`Meanwhile: ${rv.name} score. ${st.t[0]}–${st.t[1]}`, 'race-bad');
          if (g === 't1') say(`Meanwhile: ${o2.name} score against ${rv.name}! ${st.t[0]}–${st.t[1]}`, 'race-good');
        });
        mySc.textContent = `${st.m[0]} – ${st.m[1]}`; thSc.textContent = `${st.t[0]} – ${st.t[1]}`;
        if (goals.some(g => g[0] === 'm')) pop(mySc); if (goals.some(g => g[0] === 't')) pop(thSc);
        if (goals.length) showStand(raceTop(st) !== before);
        if (goals.length || st.min % 5 === 0) showOdds();
        if (st.min === 45) say('Half-time at both grounds.', '');
        if (st.min >= 80) clock.classList.add('late');
        await wait(goals.length ? tick * 6 : tick);
      }
      over = true; [...btns.children].forEach(b => { b.disabled = true; }); odds.remove();
      clock.textContent = 'FT';
      const won = raceTop(st);
      memo.append(h('div', { class: 'verdict so-result ' + (won ? 'good' : 'bad') }, h('small', {}, won ? 'Champions' : 'Runners-up'), h('b', {}, won ? `${c.name} win the ${L.name} on the final day!` : `${rv.name} pip you to the ${L.name}.`)));
      finishRace(won, r).catch(recover);
    };
    return memo;
  }
  async function finishRace(won, r) {
    const before = snapshot(); const had = S.trophies.length; const hadAwards = S.awards.length;
    applyChoice(won ? 0 : 1); save();
    if (won) { celebrate([{ type: 'league', name: D.LEAGUES[r.league].name, league: r.league }]); confetti(); }
    await wait(reduceMotion ? 100 : won ? 1400 : 2600);
    renderCard(before, had, hadAwards); renderTable(); renderReport();
    await tween(before, snapshot(), 800);
    floatDelta(snapshot().rep - before.rep); revealNew(had, hadAwards);
    await wait(reduceMotion ? 0 : won ? 1000 : 300);
    if (won) { const c = club(r.clubId); await showScene('parade', `${c.name} parade the ${D.LEAGUES[r.league].name} trophy`, { p: c.p, s: c.s, trophy: { type: 'league', name: D.LEAGUES[r.league].name, league: r.league } }); }
    if (S.phone) { const k = S.phone; S.phone = null; await phoneCall(k); }
    await playDueTournaments();
    renderDesk(); renderShapes(); renderCard(); floatDelta(0);
    busy = false; announce();
  }
  async function finishFinal(won, memo, f, how = 'pens') {
    if (S.online && f.vs) won = (await onlineFinal(won ? 0 : 1)) === 0; // the other player's side of it settles the final
    memo.append(h('div', { class: 'verdict so-result ' + (won ? 'good' : 'bad') }, h('small', {}, won ? 'Champions' : 'Runners-up'), h('b', {}, won ? `You win the ${f.name}!` : how === 'talk' ? 'Beaten in the final.' : 'Heartbreak on penalties.')));
    const before = snapshot(); const had = S.trophies.length; const hadAwards = S.awards.length;
    applyChoice(won ? 0 : 1); save();
    if (won) { celebrate([{ type: f.type, name: f.name, league: f.league, country: f.country }]); confetti(); }
    await wait(reduceMotion ? 100 : 900);
    renderCard(before, had, hadAwards); renderTable(); renderReport();
    await tween(before, snapshot(), 800);
    floatDelta(snapshot().rep - before.rep); revealNew(had, hadAwards);
    await wait(reduceMotion ? 0 : won ? 1000 : 300);
    if (won) { const c = f.type === 'world' ? null : club(f.clubId); await showScene('parade', `${c ? c.name : nationBy(f.nation).name} parade the ${f.name}`, { p: c ? c.p : '#1e3a8a', s: c ? c.s : '#fcd34d', trophy: { type: f.type, name: f.name, league: f.league, country: f.country } }); }
    if (S.phone) { const k = S.phone; S.phone = null; await phoneCall(k); }
    await playDueTournaments();
    renderDesk(); renderShapes(); renderCard(); floatDelta(0);
    busy = false; announce();
  }
  function celebrate(won) {
    if (reduceMotion) return;
    const order = ['world', 'continental', 'league', 'shield', 'cup', 'playoff'];
    const best = [...won].sort((x, y) => order.indexOf(x.type) - order.indexOf(y.type))[0];
    const pop = h('div', { class: 'celebrate', 'aria-hidden': 'true', html: A.trophySvg(best, 110) }, h('b', {}, best.name || ''));
    document.body.append(pop); setTimeout(() => pop.remove(), 1600);
  }
  function showToast(icon, label, title) {
    const t = h('div', { class: 'toast' }, h('span', {}, icon), h('div', {}, h('small', {}, label), h('b', {}, title)));
    let box = $('#toasts'); if (!box) { box = h('div', { class: 'toasts', id: 'toasts', 'aria-live': 'polite' }); document.body.append(box); }
    box.append(t); setTimeout(() => t.remove(), 3600);
  }
  function toast(id) { const a = D.ACHIEVEMENTS.find(x => x.id === id); const at = S && S.achAt && S.achAt[id]; if (a) showToast('★', 'Achievement unlocked' + (at ? ` · season ${Math.max(1, at.season)}` : ''), a.name); }

  // ---------- Summary ----------
  // Your mark on the world: every club that remembers you, and why.
  function worldMarkEl() {
    const L = S.world && S.world.legacy; const list = L ? Object.entries(L).filter(([id]) => clubBase(id)) : [];
    if (!list.length) return null;
    list.sort(([, a], [, b]) => (a.k === 'hated') - (b.k === 'hated') || LEG_ORDER.indexOf(a.k) - LEG_ORDER.indexOf(b.k));
    return h('section', { class: 'sx-card sx-mark' }, h('div', { class: 'sx-head' }, h('b', {}, 'Your mark on the world'), h('small', {}, `${list.filter(([, l]) => l.k !== 'hated').length} club${list.length === 1 ? '' : 's'} remember you`)),
      h('div', { class: 'mark-list' }, list.map(([id, l]) => { const c = club(id); const hated = l.k === 'hated'; const [ico, nm, what] = hated ? ['😡', 'The ultras hate you', 'turned the ultras against you'] : LEGACY[l.k];
        return h('div', { class: 'mark-row' + (hated ? ' hated' : '') }, shield(c, 34), h('div', { class: 'grow' }, h('b', {}, c.name), h('small', {}, `You ${what}${l.age ? `, age ${l.age}` : ''}.`)), h('span', { class: 'mark-tag' }, (l.statue ? '🗿 ' : ico + ' ') + nm + (l.statue ? ' · statue' : ''))); })));
  }
  // Beat the odds: the seasons you finished furthest above the board's target, with the points they earned.
  function overEl() {
    const log = (S.overLog || []).filter(o => o.pts >= 1 && clubBase(o.clubId)); if (!log.length) return null;
    const top = log.slice().sort((x, y) => y.pts - x.pts).slice(0, 4);
    return h('section', { class: 'sx-card sx-over' }, h('div', { class: 'sx-head' }, h('b', {}, 'Beat the odds'), h('small', {}, `+${overTotal()} overachievement points · counted like trophy points`)),
      h('div', { class: 'over-list' }, top.map(o => { const c = club(o.clubId); return h('div', { class: 'over-row' }, shield(c, 26), h('div', { class: 'grow' }, h('b', {}, c.name), h('small', {}, `Age ${o.age} · tipped ${ordinal(o.exp)}, finished ${ordinal(o.pos)}`)), h('em', {}, '+' + (Math.round(o.pts * 10) / 10))); })));
  }
  function showSummary() {
    show('s-summary');
    if (S.online && ONL.room && otherProfile()) adoptRival(otherProfile()); // the other player's latest career
    const m = S.mgr; const nat = nationBy(m.nation); const box = $('#summary'); box.innerHTML = '';
    const t = S.totals; const lg = S.legacy || legacy(); const best = bestClub();
    const seasons = S.rows.reduce((a, r) => a + (r.seasons || 0), 0);
    const order = ['world', 'continental', 'shield', 'league', 'cup', 'playoff'];
    // A trophy shelf and a club-by-club journey, for you (and, online, for the other player too).
    const shelf = (trophies, awards, empty) => {
      const groups = {}; trophies.forEach(x => { const k = x.type + '|' + (x.name || ''); (groups[k] = groups[k] || []).push(x); });
      const ag = {}; awards.forEach(a => { (ag[a.name] = ag[a.name] || []).push(a); });
      const awardGroups = Object.values(ag).sort((a, b) => ['world', 'intl', 'league'].indexOf(a[0].kind) - ['world', 'intl', 'league'].indexOf(b[0].kind));
      const honours = Object.values(groups).sort((a, b) => trophyPts(b[0]) - trophyPts(a[0]) || order.indexOf(a[0].type) - order.indexOf(b[0].type) || b.length - a.length);
      return honours.length || awardGroups.length ? h('div', { class: 'sx-shelf' },
        honours.map(list => h('div', { class: 'sx-cup' }, trophyEl(list[0], 54), list.length > 1 ? h('span', { class: 'sx-count' }, '×' + list.length) : null, h('b', {}, list[0].name || trophyName(list[0].type)), h('small', {}, [list.map(x => x.age).filter(Boolean).join(', '), trophyPts(list[0]) * list.length + ' pts'].filter(Boolean).join(' · ')))),
        awardGroups.map(list => h('div', { class: 'sx-cup medal-cup' }, medalEl(list[0], 40), list.length > 1 ? h('span', { class: 'sx-count' }, '×' + list.length) : null, h('b', {}, list[0].name), h('small', {}, list.map(x => x.age).filter(Boolean).join(', ')))))
        : h('p', { class: 'case-empty' }, empty);
    };
    const journey = path => h('ol', { class: 'sx-journey' }, path.filter(st => clubBase(st.clubId)).map(st => {
      const c = club(st.clubId); const tr = st.cups || [];
      return h('li', { class: 'sx-stop' + (st.role === 'assistant' ? ' asst' : ''), style: `--club:${heroColor(c)}` }, shield(c, 40),
        h('div', { class: 'grow' }, h('b', {}, c.name), h('small', {}, (st.role === 'assistant' ? 'Assistant · ' : '') + `Age ${st.from}–${st.to} · ${st.P} games · ${st.P ? Math.round(st.W / st.P * 100) : 0}% wins`)),
        h('div', { class: 'tile-cups' }, tr.map(x => trophyEl(x, 20))));
    }));
    const sumStat = (label, value) => h('div', { class: 'stat' }, h('small', {}, label), h('b', {}, String(value)));
    const winp = t.P ? Math.round(t.W / t.P * 100) + '%' : '—';
    const R = S.rival;
    const meScore = rivalryScore(m.peak, S.trophies, S.over), rvScore = R ? rivalryScore(R.peak, R.trophies, R.over) : 0;
    // Online: the other player's whole career next to yours.
    const duel = !!(S.online && R && R.online && R.stats);
    const X = duel ? R.stats : null; const rnm = R ? R.name.split(' ')[0] : '';
    const duelCard = () => {
      const h2hW = S.rows.filter(r => r.h2h === 'win').length, h2hL = S.rows.filter(r => r.h2h === 'loss').length;
      const rows = [['Seasons', seasons, X.seasons], ['Games', t.P, X.P], ['Wins', t.W, X.W], ['Win %', t.P ? Math.round(t.W / t.P * 100) : 0, X.P ? Math.round(X.W / X.P * 100) : 0, '%'],
        ['Trophy points', trophyTotal(S.trophies), trophyTotal(R.trophies)], ['Overachievement', overTotal(), Math.round(R.over || 0)], ['Trophies', S.trophies.length, R.trophies.length], ['Peak REP', Math.round(m.peak), Math.round(R.peak)], ['Legacy', lg.score, X.legacy], ['Awards', S.awards.length, (X.awards || []).length],
        ['Clubs', S.stintOrder.length, X.clubs], ['Countries', S.countries.length, X.countries], ['Finished above them', h2hW, h2hL], ...(S.online && S.online.h2h && (S.online.h2h.w + S.online.h2h.d + S.online.h2h.l) ? [['Derbies won', S.online.h2h.w, S.online.h2h.l]] : [])];
      const lead = rows.slice(0, 9).reduce((a, [, x, y]) => a + (x > y ? 1 : x < y ? -1 : 0), 0);
      return h('section', { class: 'sx-card sx-duel' },
        h('div', { class: 'sx-head' }, h('b', {}, 'Head to head'), h('span', { class: 'vs-mid ' + (meScore >= rvScore ? 'up' : 'down') }, meScore >= rvScore ? 'You won the rivalry' : `${rnm} won the rivalry`)),
        h('div', { class: 'duel-top' },
          h('div', { class: 'duel-who' }, portrait(m.look, best ? best.p : '#1e3a8a', 'md'), h('b', {}, fullName()), h('small', {}, lg.title)),
          h('span', { class: 'vs-x' }, 'VS'),
          h('div', { class: 'duel-who' }, portrait(R.look, '#7f1d1d', 'md'), h('b', {}, R.name), h('small', {}, R.done ? (X.title || 'Retired') : `Still in the dugout · age ${R.stats && R.seasons.length ? R.seasons[R.seasons.length - 1].age + 1 : ''}`))),
        h('div', { class: 'duel-rows' }, rows.map(([k, a, b, unit = '']) => {
          const tot = a + b || 1;
          return h('div', { class: 'duel-row' + (a > b ? ' me' : b > a ? ' them' : '') },
            h('b', { class: 'dv me' }, a + unit), h('div', { class: 'duel-bar' }, h('i', { class: 'me', style: `width:${a / tot * 100}%` }), h('i', { class: 'them', style: `width:${b / tot * 100}%` }), h('small', {}, k)), h('b', { class: 'dv them' }, b + unit));
        })),
        h('p', { class: 'duel-sum' }, lead > 0 ? `You lead ${rnm} on ${rows.slice(0, 8).filter(([, x, y]) => x > y).length} of 8 counts.` : lead < 0 ? `${rnm} leads you on ${rows.slice(0, 8).filter(([, x, y]) => y > x).length} of 8 counts.` : 'Dead level across the board.'));
    };
    box.append(...[ // missing sections drop out instead of printing "null"
      // Hero: who you were, in your defining club's colours
      h('section', { class: 'sx-hero', style: `--club:${heroColor(best)}` },
        h('div', { class: 'sx-hero-main' },
          portrait(m.look, best ? best.p : '#1e3a8a', 'lg'),
          h('div', { class: 'sx-id' }, h('small', { class: 'eyebrow' }, `Career complete · age ${m.startAge || 40}–${m.age}${S.weekly ? ` · Seed of the week ${S.weekly}` : S.world ? ` · World ${S.world.seed}` : ''}`), h('h2', {}, fullName()),
            h('div', { class: 'sx-title' }, lg.title), h('p', { class: 'sx-blurb' }, lg.blurb),
            h('div', { class: 'pills' }, natPill(nat), h('span', { class: 'pill phil' }, D.PHILOSOPHIES[m.phil].name), h('span', { class: 'pill' }, m.formation), ORIGIN_INFO[S.origin] ? h('span', { class: 'pill' }, ORIGIN_INFO[S.origin][0] + ' ' + ORIGIN_INFO[S.origin][1]) : null,
              ...(lg.also || []).map(x => h('span', { class: 'pill also-pill' }, x)))),
          h('div', { class: 'sx-badges' }, h('div', { class: 'rep-badge ' + tier(m.peak) }, h('small', {}, 'Peak'), h('b', {}, String(Math.round(m.peak)))), h('div', { class: 'legacy-score' }, h('small', {}, 'Legacy'), h('b', {}, String(lg.score))))),
        h('div', { class: 'sx-ribbon' }, [['Seasons', seasons], ['Games', t.P], ['Wins', t.W], ['Win %', winp], ['Trophies', S.trophies.length], ['Trophy pts', trophyTotal(S.trophies)], ['Overachieved', overTotal()], ['Clubs', S.stintOrder.length]]
          .map(([k, v]) => h('div', {}, h('b', {}, String(v)), h('small', {}, k))))),
      duel && !R.done ? h('section', { class: 'sx-card sx-live', id: 'sx-live' }, liveEl(R)) : null,
      duel ? duelCard() : null,
      // Trophy cabinet (online: yours and theirs, side by side)
      duel ? h('div', { class: 'sx-duo' },
        h('section', { class: 'sx-card sx-cabinet' }, h('div', { class: 'sx-head' }, h('b', {}, 'Your trophy cabinet'), h('small', {}, `${S.trophies.length} troph${S.trophies.length === 1 ? 'y' : 'ies'} · ${S.awards.length} award${S.awards.length === 1 ? '' : 's'}`)), shelf(S.trophies, S.awards, 'Your cabinet stayed empty.')),
        h('section', { class: 'sx-card sx-cabinet them' }, h('div', { class: 'sx-head' }, h('b', {}, `${rnm}'s trophy cabinet`), h('small', {}, `${R.trophies.length} troph${R.trophies.length === 1 ? 'y' : 'ies'} · ${(X.awards || []).length} award${(X.awards || []).length === 1 ? '' : 's'}`)), shelf(R.trophies, X.awards || [], `${rnm}'s cabinet stayed empty.`)))
      : h('section', { class: 'sx-card sx-cabinet' }, h('div', { class: 'sx-head' }, h('b', {}, 'Trophy cabinet'), h('small', {}, `${S.trophies.length} troph${S.trophies.length === 1 ? "y" : "ies"} · ${S.awards.length} award${S.awards.length === 1 ? "" : "s"}`)),
        shelf(S.trophies, S.awards, 'The cabinet stayed empty. There is always next career.')),
      overEl(),
      worldMarkEl(),
      S.weekly && S.done ? weeklyBoardEl(S.weekly) : null,
      h('div', { class: 'sx-grid' + (R && !duel ? '' : ' solo') }, h('div', { class: 'sx-col' },
        h('section', { class: 'sx-card' }, h('div', { class: 'sx-head' }, h('b', {}, 'REP through the years'), R ? h('small', { class: 'sx-legend' }, h('i', { class: 'me' }), 'You', h('i', { class: 'rv' }), R.name) : null), repChart()),
        h('section', { class: 'sx-card' }, h('div', { class: 'sx-head' }, h('b', {}, 'International career')),
          (S.ntOrder || []).length ? h('div', { class: 'nt-list' }, S.ntOrder.map(code => { const st = S.ntStints[code] || { P: 0, W: 0, best: '' }; const nn = nationBy(code); return h('div', { class: 'nt-item' }, h('span', { class: 'flag big' }, A.flag(code)), h('div', { class: 'grow' }, h('b', {}, nn.name), h('small', {}, `Age ${st.from}–${st.to} · best ${st.best || '—'}`)), h('span', {}, h('small', {}, 'P'), h('b', {}, String(st.P))), h('span', {}, h('small', {}, 'W'), h('b', {}, String(st.W)))); })) : h('span', { class: 'case-empty' }, 'Never managed a national team'))),
        R && !duel ? h('section', { class: 'sx-card sx-rival' }, h('div', { class: 'sx-head' }, h('b', {}, 'You vs your rival'), h('span', { class: 'vs-mid ' + (meScore >= rvScore ? 'up' : 'down') }, meScore >= rvScore ? 'You won the rivalry' : 'They won the rivalry')),
          h('div', { class: 'vs' }, h('div', { class: 'vs-side' }, portrait(m.look, '#1e3a8a', 'md'), h('b', {}, 'You'), h('small', {}, `Peak ${Math.round(m.peak)} · ${S.trophies.length} trophies`)),
            h('span', { class: 'vs-x' }, 'VS'),
            h('div', { class: 'vs-side' }, portrait(R.look, '#7f1d1d', 'md'), h('b', {}, R.name), h('small', {}, `Peak ${Math.round(R.peak)} · ${R.trophies.length} trophies`))),
          rivalPop(R)) : null),
      // The journey, club by club
      duel ? h('div', { class: 'sx-duo' },
        h('section', { class: 'sx-card' }, h('div', { class: 'sx-head' }, h('b', {}, 'Your journey'), h('small', {}, `${S.stintOrder.length} clubs · ${S.countries.length} countries`)), journey(myPath())),
        h('section', { class: 'sx-card them' }, h('div', { class: 'sx-head' }, h('b', {}, `${rnm}'s journey`), h('small', {}, `${X.clubs} clubs · ${X.countries} countries`)), journey(X.journey || [])))
      : h('section', { class: 'sx-card' }, h('div', { class: 'sx-head' }, h('b', {}, 'The journey'), h('small', {}, `${S.stintOrder.length} clubs · ${S.countries.length} countries`)), journey(myPath())),
      S.goals ? h('section', { class: 'sum-card' }, h('div', { class: 'sc-head' }, h('b', {}, `Career goals · ${S.goals.filter(g => g.done).length}/3`)), h('div', { class: 'goals big' }, S.goals.map(g => h('span', { class: 'goal-chip t' + g.tier + (g.done ? ' done' : '') }, h('i', {}, g.done ? '✓' : '✗'), g.text, h('em', {}, `+${GOAL_REWARD[g.tier]}`))))) : null,
      (S.careerAch || []).length ? h('section', { class: 'sum-card' }, h('div', { class: 'sc-head' }, h('b', {}, 'Achievements this career')), h('div', { class: 'ach-list' }, [...S.careerAch].sort((x, y) => ((S.achAt || {})[x] || {}).season - ((S.achAt || {})[y] || {}).season).map(id => { const a = D.ACHIEVEMENTS.find(x => x.id === id); const at = (S.achAt || {})[id]; return a ? h('span', { class: 'ach got', 'data-ach': a.id, tabindex: '0' }, '★ ' + a.name, at ? h('em', {}, `Season ${Math.max(1, at.season)} · age ${at.age}`) : null) : null; }))) : null,
      h('div', { class: 'board-handoff' }, miniPitch(m.formation, best ? best.p : '#e2e8f0', best ? best.s : '#0b1220'),
        h('div', {}, h('small', { class: 'eyebrow' }, 'ZaidTacticsBoard'), h('h3', {}, 'Take your system to the board'),
          h('p', { class: 'muted' }, `Opens the tactics board with ${best ? best.name : 'your side'} lined up in your ${m.formation}.`),
          S.online ? rematchEl() : null,
          h('div', { class: 'actions' }, h('button', { class: 'btn' + (S.online ? ' ghost' : ''), onclick: restart }, S.online ? 'Leave game' : 'Play again'), h('button', { class: 'btn ghost', onclick: () => openBoard(best) }, 'Open on Tactics Board ↗'), h('button', { class: 'btn ghost', id: 'copy-career', onclick: shareCareer }, duel ? 'Share rivalry image' : 'Share image')))),
    ].filter(Boolean));
  }
  // A club colour that reads well behind white text: white or pale kits use their second colour.
  const lumOf = hex => { const m2 = /^#?([0-9a-f]{6})$/i.exec(hex || ''); if (!m2) return 0.5; const n = parseInt(m2[1], 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
  const heroColor = c => !c ? '#2563eb' : lumOf(c.p) > 0.72 ? (lumOf(c.s) > 0.72 ? '#334155' : c.s) : c.p;
  // REP by age, with trophy markers, and the rival's line for comparison. Inline styles, so the same
  // drawing works on the page and inside the share image.
  function repSvg(W = 520, H = 200, k = 1) {
    const padL = 30 * k, padR = 10 * k, padT = 18 * k, padB = 24 * k;
    const a0 = (S.mgr.startAge || 40), a1 = Math.max(S.mgr.age, a0 + 5);
    const pts = []; S.rows.forEach(r => { if (!pts.length) pts.push([r.age, r.rep]); pts.push([r.age + (r.seasons || 1), r.repEnd ?? r.rep]); });
    const rv = S.rival && S.rival.seasons ? S.rival.seasons.map(x => [x.age + 1, x.rep]) : [];
    const all = [...pts, ...rv].map(p => p[1]); const lo = Math.max(0, Math.floor((Math.min(...all, 40) - 5) / 10) * 10), hi = Math.min(100, Math.ceil((Math.max(...all, 60) + 5) / 10) * 10);
    const X = a => padL + (a - a0) / (a1 - a0) * (W - padL - padR), Y = v => padT + (1 - (v - lo) / (hi - lo)) * (H - padT - padB);
    const path = ps => ps.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join(' ');
    const tx = (x, y, t, anchor = 'middle', fill = '#5b6b85', w = 700, sz = 10) => `<text x="${x}" y="${y}" text-anchor="${anchor}" fill="${fill}" font-family="Inter, system-ui, sans-serif" font-weight="${w}" font-size="${sz * k}">${t}</text>`;
    const step = (H - padT - padB) / ((hi - lo) / 10) < 20 * k ? 20 : 10; // short charts: fewer gridlines so labels never touch
    let grid = ''; for (let v = lo; v <= hi; v += step) grid += `<line x1="${padL}" x2="${W - padR}" y1="${Y(v)}" y2="${Y(v)}" stroke="#ffffff14"/>` + tx(padL - 6 * k, Y(v) + 4 * k, v, 'end');
    for (let a = Math.ceil(a0 / 5) * 5; a <= a1; a += 5) grid += tx(X(a), H - 6 * k, a);
    const peak = pts.reduce((b, p) => (p[1] > b[1] ? p : b), pts[0] || [a0, 0]);
    const cups = S.trophies.map(t => { const r = S.rows.find(x => t.age >= x.age && t.age < x.age + (x.seasons || 1)); return r ? `<circle cx="${X(t.age + 1)}" cy="${Y(r.repEnd ?? r.rep)}" r="${4.5 * k}" fill="#fcd34d" stroke="#0b1220" stroke-width="${2 * k}"/>` : ''; }).join('');
    const area = pts.length ? `${path(pts)} L${X(pts[pts.length - 1][0])} ${H - padB} L${X(pts[0][0])} ${H - padB} Z` : '';
    return `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><defs><linearGradient id="repfill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5eead4" stop-opacity=".35"/><stop offset="1" stop-color="#5eead4" stop-opacity="0"/></linearGradient></defs>${grid}`
      + (rv.length ? `<path d="${path(rv)}" fill="none" stroke="#f87171" stroke-width="${2 * k}" stroke-dasharray="${5 * k} ${4 * k}" opacity=".85"/>` : '')
      + `<path d="${area}" fill="url(#repfill)"/><path d="${path(pts)}" fill="none" stroke="#5eead4" stroke-width="${3 * k}" stroke-linejoin="round" stroke-linecap="round"/>${cups}`
      + (pts.length ? `<circle cx="${X(peak[0])}" cy="${Y(peak[1])}" r="${6 * k}" fill="#fff" stroke="#5eead4" stroke-width="${3 * k}"/>` + tx(X(peak[0]) > W - padR - 30 * k ? X(peak[0]) + 6 * k : X(peak[0]) < padL + 30 * k ? X(peak[0]) - 6 * k : X(peak[0]), Y(peak[1]) - 11 * k, 'Peak ' + Math.round(peak[1]), X(peak[0]) > W - padR - 30 * k ? 'end' : X(peak[0]) < padL + 30 * k ? 'start' : 'middle', '#fff', 900, 11) : '') + '</svg>';
  }
  const repChart = () => h('div', { class: 'sx-chart', role: 'img', 'aria-label': 'REP by age', html: repSvg() });
  function bestClub() {
    let best = null, score = -1;
    S.stintOrder.forEach(id => { const st = S.stints[id]; const sc = S.trophies.filter(x => x.clubId === id).length * 100 + st.W; if (st.role === 'head' && sc > score) { score = sc; best = club(id); } });
    return best;
  }
  // A Wordle-style line: one square per season.
  function careerEmoji() {
    const out = [];
    S.rows.forEach(r => {
      if (r.sabbatical) { out.push('🌴'); return; }
      (r.table || []).forEach(x => out.push(r.role === 'assistant' ? '🎓' : x.pos === 1 ? '🏆' : x.up ? '⬆️' : x.down ? '⬇️' : x.pos <= 4 ? '🟩' : x.pos <= x.size / 2 ? '🟨' : '🟥'));
    });
    return out.join('');
  }
  // Career card as a PNG: shared as an image on phones, downloaded elsewhere.
  const svgImg = svg => new Promise(res => { const img = new Image(); img.onload = () => res(img); img.onerror = () => res(null); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')); });
  async function careerPng() {
    const W = 1080, H = 1350; const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
    if (document.fonts && document.fonts.ready) { try { await document.fonts.ready; } catch (e) { /* fonts optional */ } }
    const m = S.mgr; const lg = S.legacy || legacy(); const best = bestClub(); const col = heroColor(best); const t = S.totals; const R = S.rival;
    const font = (w, sz, fam = 'Inter, system-ui, -apple-system, sans-serif') => `${w} ${sz}px "Twemoji Country Flags", ${fam}`;
    const serif = 'Georgia, "Times New Roman", serif';
    const rr = (X, Y, w, h2, r) => { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h2, r); x.arcTo(X + w, Y + h2, X, Y + h2, r); x.arcTo(X, Y + h2, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); };
    const fit = (text, maxW) => { let s2 = text; while (x.measureText(s2).width > maxW && s2.length > 3) s2 = s2.slice(0, -2); return s2 === text ? text : s2 + '…'; };
    const label = (txt, X, Y, color = '#94a3b8', size = 16) => { x.fillStyle = color; x.font = font(800, size); if (x.letterSpacing !== undefined) x.letterSpacing = '3px'; x.fillText(txt.toUpperCase(), X, Y); if (x.letterSpacing !== undefined) x.letterSpacing = '0px'; };
    const glass = (X, Y, w, h2, r = 22, fill = '#ffffff0d', stroke = '#ffffff17') => { x.fillStyle = fill; rr(X, Y, w, h2, r); x.fill(); x.strokeStyle = stroke; x.lineWidth = 2; x.stroke(); };
    // Background: deep navy, a glow in the club's colour, faint diagonal stripes
    x.fillStyle = '#070b14'; x.fillRect(0, 0, W, H);
    let g = x.createRadialGradient(140, 120, 40, 140, 120, 900); g.addColorStop(0, col + 'cc'); g.addColorStop(0.45, col + '33'); g.addColorStop(1, '#070b1400'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    g = x.createRadialGradient(W, H, 40, W, H, 700); g.addColorStop(0, '#5eead422'); g.addColorStop(1, '#070b1400'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.save(); x.globalAlpha = 0.05; x.strokeStyle = '#fff'; x.lineWidth = 2; for (let i = -H; i < W; i += 28) { x.beginPath(); x.moveTo(i, H); x.lineTo(i + H * 0.47, 0); x.stroke(); } x.restore();
    // Top bar
    x.fillStyle = '#fff'; x.font = font(900, 30); x.fillText('THE', 64, 82); x.fillStyle = '#5eead4'; x.fillText('DUGOUT', 64 + x.measureText('THE ').width, 82);
    x.textAlign = 'right'; label('Career card', W - 64, 80, '#cbd5e1', 18); x.textAlign = 'left';
    // Portrait with a ring in the club colour
    const pimg = await svgImg(portraitSvg(m.look, col));
    x.save(); x.beginPath(); x.arc(172, 250, 104, 0, Math.PI * 2); x.clip(); if (pimg) x.drawImage(pimg, 68, 146, 208, 208); x.restore();
    x.lineWidth = 8; x.strokeStyle = '#ffffff'; x.beginPath(); x.arc(172, 250, 108, 0, Math.PI * 2); x.stroke();
    x.lineWidth = 4; x.strokeStyle = col; x.beginPath(); x.arc(172, 250, 116, 0, Math.PI * 2); x.stroke();
    // Name, title, details
    label(`Age ${m.startAge || 40}–${m.age} · ${S.rows.reduce((a, r) => a + (r.seasons || 0), 0)} seasons`, 316, 178, '#5eead4', 17);
    const shrink = (text, mk, size, min, maxW) => { let z = size; x.font = mk(z); while (z > min && x.measureText(text).width > maxW) { z -= 2; x.font = mk(z); } return fit(text, maxW); };
    x.fillStyle = '#fff'; x.fillText(shrink(fullName(), z => font(900, z), 66, 44, 500), 314, 246);
    x.fillStyle = '#fcd34d'; x.fillText(shrink(lg.title, z => `italic 800 ${z}px ${serif}`, 36, 24, 500), 316, 298);
    x.fillStyle = '#cbd5e1'; x.font = font(600, 24); x.fillText(fit(`${A.flag(m.nation)}  ${nationBy(m.nation).name} · ${D.PHILOSOPHIES[m.phil].name} · ${m.formation}`, 500), 316, 342);
    // Peak REP medal
    const tc = { gold: ['#fff3b0', '#f7cf4a', '#b7820f'], silver: ['#ffffff', '#cbd5e1', '#7c8aa0'], bronze: ['#ffd2a8', '#d48a4c', '#8a4b1c'] }[tier(m.peak)];
    const tg = x.createLinearGradient(860, 140, 1016, 330); tg.addColorStop(0, tc[0]); tg.addColorStop(0.5, tc[1]); tg.addColorStop(1, tc[2]);
    x.save(); x.shadowColor = '#0009'; x.shadowBlur = 30; x.shadowOffsetY = 12; x.fillStyle = tg; rr(856, 140, 160, 180, 28); x.fill(); x.restore();
    x.fillStyle = '#1c1917'; x.textAlign = 'center'; x.font = font(900, 18); x.fillText('PEAK REP', 936, 182); x.font = font(900, 92); x.fillText(String(Math.round(m.peak)), 936, 286);
    x.fillStyle = '#fff'; x.font = font(900, 20); x.fillText('LEGACY ' + lg.score, 936, 356); x.textAlign = 'left';
    // Blurb
    x.fillStyle = '#e2e8f0'; x.font = font(500, 26);
    const words = lg.blurb.split(' '); let line = '', y = 420;
    for (const w of words) { if (x.measureText(line + w).width > W - 128) { x.fillText(line.trim(), 64, y); y += 36; line = ''; if (y > 456) break; } line += w + ' '; }
    if (y <= 456) x.fillText(line.trim(), 64, y);
    // Stat strip
    const winp = t.P ? Math.round(t.W / t.P * 100) + '%' : '—';
    const stats = [['Trophies', S.trophies.length], ['Trophy pts', trophyTotal(S.trophies)], ['Win %', winp], ['Games', t.P], ['Clubs', S.stintOrder.length]];
    glass(64, 484, W - 128, 120, 24);
    stats.forEach(([k, v], i) => { const cw = (W - 128) / stats.length; const X = 64 + cw * i + cw / 2; x.textAlign = 'center';
      x.fillStyle = i === 0 ? '#fcd34d' : '#fff'; x.font = font(900, 50); x.fillText(String(v), X, 560); label(k, X, 588, '#94a3b8', 14); x.textAlign = 'left';
      if (i) { x.fillStyle = '#ffffff17'; x.fillRect(64 + cw * i, 504, 2, 80); } });
    // Trophy shelf
    label('Trophy cabinet', 64, 652, '#fcd34d', 18);
    const groups = {}; S.trophies.forEach(tr => { const k = tr.type + '|' + tr.name; (groups[k] = groups[k] || []).push(tr); });
    const order = ['world', 'continental', 'shield', 'league', 'cup', 'playoff']; const hon = Object.values(groups).sort((a, b) => trophyPts(b[0]) - trophyPts(a[0]) || order.indexOf(a[0].type) - order.indexOf(b[0].type) || b.length - a.length).slice(0, 6);
    glass(64, 670, W - 128, 190, 24, '#fcd34d0d', '#fcd34d26');
    x.fillStyle = '#fcd34d33'; x.fillRect(96, 820, W - 192, 4);
    if (!hon.length) { x.fillStyle = '#94a3b8'; x.font = font(700, 26); x.textAlign = 'center'; x.fillText('The cabinet stayed empty. Next career.', W / 2, 772); x.textAlign = 'left'; }
    const slot = (W - 128) / Math.max(hon.length, 1);
    for (let i = 0; i < hon.length; i++) {
      const cx = 64 + slot * i + slot / 2; const img = await svgImg(A.trophySvg(hon[i][0], 80)); if (img) x.drawImage(img, cx - 34, 694, 68, 82);
      if (hon[i].length > 1) { x.fillStyle = '#fcd34d'; rr(cx + 18, 690, 50, 32, 16); x.fill(); x.fillStyle = '#3b2502'; x.font = font(900, 20); x.textAlign = 'center'; x.fillText('×' + hon[i].length, cx + 43, 713); }
      x.fillStyle = '#e2e8f0'; x.font = font(700, 17); x.textAlign = 'center'; x.fillText(fit(hon[i][0].name || trophyName(hon[i][0].type), slot - 14), cx, 848); x.textAlign = 'left';
    }
    // REP chart, with the rival's line
    label('REP through the years', 64, 912, '#5eead4', 18);
    if (R) { x.textAlign = 'right'; x.font = font(700, 18); x.fillStyle = '#5eead4'; x.fillText('— You', W - 64 - x.measureText(`- - ${R.name}`).width - 24, 912); x.fillStyle = '#f87171'; x.fillText(`- - ${R.name}`, W - 64, 912); x.textAlign = 'left'; }
    glass(64, 928, W - 128, 230, 24);
    const chart = await svgImg(repSvg(W - 160, 210, 1.6)); if (chart) x.drawImage(chart, 80, 938, W - 160, 210);
    // Journey: club shields in order
    label('The journey', 64, 1206, '#cbd5e1', 18);
    const path = myPath().slice(-8); const step = (W - 128) / Math.max(path.length, 1);
    x.strokeStyle = '#ffffff22'; x.lineWidth = 3; x.beginPath(); x.moveTo(64 + step / 2, 1252); x.lineTo(64 + step * (path.length - 0.5), 1252); x.stroke();
    for (let i = 0; i < path.length; i++) { const c = club(path[i].clubId); const cx = 64 + step * i + step / 2; const img = await svgImg(shieldSvg(c)); if (img) x.drawImage(img, cx - 22, 1226, 44, 51);
      x.fillStyle = '#94a3b8'; x.font = font(700, 15); x.textAlign = 'center'; x.fillText(String(path[i].from), cx, 1298); x.textAlign = 'left'; }
    // Footer
    x.fillStyle = '#ffffff12'; x.fillRect(0, H - 36, W, 36);
    x.fillStyle = '#94a3b8'; x.font = font(700, 17); x.fillText('zaidtacticsboard.com/dugout' + (S.weekly ? ` · Seed of the week ${S.weekly}` : S.world ? ` · World ${S.world.seed}` : ''), 64, H - 12);
    x.textAlign = 'right';
    const rivalLine = R ? (rivalryScore(m.peak, S.trophies, S.over) >= rivalryScore(R.peak, R.trophies, R.over) ? `Beat rival ${R.name}` : `Lost the rivalry to ${R.name}`) : (() => { const n = S.world && S.world.legacy ? Object.values(S.world.legacy).filter(l => l.k !== 'hated').length : 0; return n ? `🗿 Remembered at ${n} club${n === 1 ? '' : 's'}` : `${(S.careerAch || []).length} achievements`; })();
    x.fillText(fit(rivalLine, S.world ? 430 : 560), W - 64, H - 12); x.textAlign = 'left';
    return new Promise(res => cv.toBlob(res, 'image/png'));
  }

  // Online: one image with both careers, made for sending to the other player.
  async function duelPng() {
    const W = 1080, H = 1350; const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d');
    if (document.fonts && document.fonts.ready) { try { await document.fonts.ready; } catch (e) { /* fonts optional */ } }
    const m = S.mgr; const R = S.rival; const X = R.stats || {}; const lg = S.legacy || legacy(); const t = S.totals;
    const seasons = S.rows.reduce((a, r2) => a + (r2.seasons || 0), 0); const rnm = R.name.split(' ')[0];
    const meScore = rivalryScore(m.peak, S.trophies, S.over), rvScore = rivalryScore(R.peak, R.trophies, R.over); const iWon = meScore >= rvScore;
    const ME = '#5eead4', TH = '#f87171';
    const font = (w, sz, fam = 'Inter, system-ui, -apple-system, sans-serif') => `${w} ${sz}px "Twemoji Country Flags", ${fam}`;
    const serif = 'Georgia, "Times New Roman", serif';
    const rr = (X0, Y, w, h2, r2) => { x.beginPath(); x.moveTo(X0 + r2, Y); x.arcTo(X0 + w, Y, X0 + w, Y + h2, r2); x.arcTo(X0 + w, Y + h2, X0, Y + h2, r2); x.arcTo(X0, Y + h2, X0, Y, r2); x.arcTo(X0, Y, X0 + w, Y, r2); x.closePath(); };
    const fit = (text, maxW) => { let s2 = text; while (x.measureText(s2).width > maxW && s2.length > 3) s2 = s2.slice(0, -2); return s2 === text ? text : s2 + '…'; };
    // Word-wrap into at most n lines; only the last line is ever shortened.
    const wrap = (text, maxW, n = 2) => { const words = String(text || '').split(' '); const out = []; let cur = '';
      words.forEach(w2 => { const t2 = cur ? cur + ' ' + w2 : w2; if (x.measureText(t2).width <= maxW || !cur) cur = t2; else { out.push(cur); cur = w2; } }); if (cur) out.push(cur);
      if (out.length > n) { const last = out.slice(n - 1).join(' '); out.length = n - 1; out.push(fit(last, maxW)); } return out.map(l => fit(l, maxW)); };
    const label = (txt, X0, Y, color = '#94a3b8', size = 16) => { x.fillStyle = color; x.font = font(800, size); if (x.letterSpacing !== undefined) x.letterSpacing = '3px'; x.fillText(txt.toUpperCase(), X0, Y); if (x.letterSpacing !== undefined) x.letterSpacing = '0px'; };
    const glass = (X0, Y, w, h2, r2 = 22, fill = '#ffffff0d', stroke = '#ffffff17') => { x.fillStyle = fill; rr(X0, Y, w, h2, r2); x.fill(); x.strokeStyle = stroke; x.lineWidth = 2; x.stroke(); };
    // Background: split down the middle, your colour left, theirs right
    x.fillStyle = '#070b14'; x.fillRect(0, 0, W, H);
    let g = x.createRadialGradient(0, 200, 40, 0, 200, 760); g.addColorStop(0, '#14b8a6aa'); g.addColorStop(0.5, '#14b8a622'); g.addColorStop(1, '#070b1400'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    g = x.createRadialGradient(W, 200, 40, W, 200, 760); g.addColorStop(0, '#dc2626aa'); g.addColorStop(0.5, '#dc262622'); g.addColorStop(1, '#070b1400'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.save(); x.globalAlpha = 0.05; x.strokeStyle = '#fff'; x.lineWidth = 2; for (let i = -H; i < W; i += 28) { x.beginPath(); x.moveTo(i, H); x.lineTo(i + H * 0.47, 0); x.stroke(); } x.restore();
    x.save(); x.translate(W / 2, 0); x.rotate(0.08); x.fillStyle = '#ffffff10'; x.fillRect(-2, -40, 4, 520); x.restore();
    // Top bar
    x.fillStyle = '#fff'; x.font = font(900, 30); x.fillText('THE', 64, 82); x.fillStyle = '#5eead4'; x.fillText('DUGOUT', 64 + x.measureText('THE ').width, 82);
    x.textAlign = 'right'; label(`Online rivalry · ${S.online.code}`, W - 64, 80, '#cbd5e1', 18); x.textAlign = 'left';
    // Two managers
    const face = async (look, cx, ring) => { const img = await svgImg(portraitSvg(look, ring === ME ? '#134e4a' : '#7f1d1d')); x.save(); x.beginPath(); x.arc(cx, 236, 96, 0, Math.PI * 2); x.clip(); if (img) x.drawImage(img, cx - 96, 140, 192, 192); x.restore(); x.lineWidth = 7; x.strokeStyle = '#fff'; x.beginPath(); x.arc(cx, 236, 99, 0, Math.PI * 2); x.stroke(); x.lineWidth = 5; x.strokeStyle = ring; x.beginPath(); x.arc(cx, 236, 108, 0, Math.PI * 2); x.stroke(); };
    await face(m.look, 250, ME); await face(R.look, W - 250, TH);
    { const cx = iWon ? 250 : W - 250; x.font = font(900, 54); x.textAlign = 'center'; x.fillText('👑', cx, 132); x.textAlign = 'left'; }
    x.textAlign = 'center';
    const who = (name, title, cx, col) => { x.fillStyle = '#fff'; let z = 40; x.font = font(900, z); while (z > 24 && x.measureText(name).width > 380) { z -= 2; x.font = font(900, z); } x.fillText(fit(name, 380), cx, 384);
      x.fillStyle = col; let tz = 23; x.font = `italic 800 ${tz}px ${serif}`; let lines = wrap(title || '', 380, 2);
      if (lines.length > 1) { tz = 20; x.font = `italic 800 ${tz}px ${serif}`; lines = wrap(title || '', 380, 2); }
      lines.forEach((l, i) => x.fillText(l, cx, (lines.length > 1 ? 412 : 418) + i * (tz + 4))); };
    who(fullName(), lg.title, 250, ME); who(R.name, X.title || (R.done ? 'Retired' : 'Still in the dugout'), W - 250, TH);
    x.save(); x.shadowColor = '#f59e0b'; x.shadowBlur = 30; x.fillStyle = '#fff'; x.font = font(900, 96); x.fillText('VS', W / 2, 270); x.restore();
    // Verdict ribbon
    const vt = iWon ? 'YOU WON THE RIVALRY' : `${rnm.toUpperCase()} WON THE RIVALRY`;
    x.font = font(900, 26); const vw = x.measureText(vt).width + 70;
    const vg = x.createLinearGradient(W / 2 - vw / 2, 0, W / 2 + vw / 2, 0); vg.addColorStop(0, '#f59e0b'); vg.addColorStop(0.5, '#fcd34d'); vg.addColorStop(1, '#f59e0b');
    x.fillStyle = vg; rr(W / 2 - vw / 2, 460, vw, 50, 25); x.fill(); x.fillStyle = '#3b2502'; x.fillText(vt, W / 2, 494);
    x.textAlign = 'left';
    // Head-to-head rows
    const h2hW = S.rows.filter(r2 => r2.h2h === 'win').length, h2hL = S.rows.filter(r2 => r2.h2h === 'loss').length; const dh = S.online.h2h || { w: 0, d: 0, l: 0 };
    const rows = [['Trophy points', trophyTotal(S.trophies), trophyTotal(R.trophies)], ['Overachievement', overTotal(), Math.round(R.over || 0)], ['Trophies', S.trophies.length, R.trophies.length], ['Peak REP', Math.round(m.peak), Math.round(R.peak || 0)], ['Legacy', lg.score, X.legacy || 0], ['Wins', t.W, X.W || 0],
      ['Win %', t.P ? Math.round(t.W / t.P * 100) : 0, X.P ? Math.round(X.W / X.P * 100) : 0, '%'], ['Seasons', seasons, X.seasons || 0], ['Clubs', S.stintOrder.length, X.clubs || 0],
      ...(dh.w + dh.d + dh.l ? [['Derbies won', dh.w, dh.l]] : [['Finished above', h2hW, h2hL]])].filter(r2 => r2[1] || r2[2]); // a 0–0 row says nothing
    const RH = 40, top = 532;
    glass(64, top, W - 128, RH * rows.length + 22, 24);
    rows.forEach(([k, a, b, unit = ''], i) => {
      const y = top + 34 + i * RH; const tot = (a + b) || 1; const bx = 230, bw = W - 460;
      x.font = font(900, 28); x.fillStyle = a > b ? ME : '#e2e8f0'; x.textAlign = 'right'; x.fillText(a + unit, 200, y + 10);
      x.fillStyle = b > a ? TH : '#e2e8f0'; x.textAlign = 'left'; x.fillText(b + unit, W - 200, y + 10);
      x.fillStyle = '#ffffff12'; rr(bx, y - 6, bw, 12, 6); x.fill();
      const aw = bw * a / tot; x.fillStyle = a >= b ? ME : ME + '88'; rr(bx, y - 6, Math.max(aw, 0.01), 12, 6); x.fill();
      x.fillStyle = b >= a ? TH : TH + '88'; rr(bx + aw, y - 6, Math.max(bw - aw, 0.01), 12, 6); x.fill();
      x.fillStyle = '#cbd5e1'; x.textAlign = 'center'; x.font = font(800, 13); if (x.letterSpacing !== undefined) x.letterSpacing = '2px'; x.fillText(k.toUpperCase(), W / 2, y - 12); if (x.letterSpacing !== undefined) x.letterSpacing = '0px'; x.textAlign = 'left';
    });
    // Two trophy cabinets
    let y0 = top + RH * rows.length + 22 + 24; const CH = 122;
    const cab = async (list, X0, col, name) => {
      label(name, X0, y0 + 18, col, 16);
      glass(X0, y0 + 30, 452, CH, 20, col + '0d', col + '33');
      const groups = {}; list.forEach(tr => { const k = tr.type + '|' + tr.name; (groups[k] = groups[k] || []).push(tr); });
      const order = ['world', 'continental', 'shield', 'league', 'cup', 'playoff']; const hon = Object.values(groups).sort((a, b) => trophyPts(b[0]) - trophyPts(a[0]) || order.indexOf(a[0].type) - order.indexOf(b[0].type) || b.length - a.length).slice(0, 4);
      if (!hon.length) { x.fillStyle = '#64748b'; x.font = font(700, 20); x.textAlign = 'center'; x.fillText('Empty cabinet', X0 + 226, y0 + 30 + CH / 2 + 7); x.textAlign = 'left'; return; }
      const slot = 452 / hon.length;
      for (let i = 0; i < hon.length; i++) { const cx = X0 + slot * i + slot / 2; const img = await svgImg(A.trophySvg(hon[i][0], 70)); if (img) x.drawImage(img, cx - 24, y0 + 42, 48, 58);
        if (hon[i].length > 1) { x.fillStyle = '#fcd34d'; rr(cx + 12, y0 + 40, 40, 24, 12); x.fill(); x.fillStyle = '#3b2502'; x.font = font(900, 15); x.textAlign = 'center'; x.fillText('×' + hon[i].length, cx + 32, y0 + 58); }
        x.fillStyle = '#e2e8f0'; x.font = font(700, 13); x.textAlign = 'center'; wrap(hon[i][0].name || trophyName(hon[i][0].type), slot - 14, 2).forEach((l, j) => x.fillText(l, cx, y0 + 116 + j * 15)); x.textAlign = 'left'; }
      x.fillStyle = '#cbd5e1'; x.font = font(800, 15); x.textAlign = 'right'; x.fillText(`${list.length} troph${list.length === 1 ? 'y' : 'ies'} · ${trophyTotal(list)} pts`, X0 + 452, y0 + 18); x.textAlign = 'left';
    };
    await cab(S.trophies, 64, ME, 'Your cabinet'); await cab(R.trophies, W - 64 - 452, TH, `${rnm}'s cabinet`);
    y0 += 30 + CH + 32;
    // The race: both REP lines
    label('The race · REP by age', 64, y0, '#cbd5e1', 16);
    x.textAlign = 'right'; x.font = font(700, 17); const hasRv = !!(R.seasons && R.seasons.length); let lx = W - 64;
    if (hasRv) { x.fillStyle = TH; x.fillText(`- - ${rnm}`, lx, y0); lx -= x.measureText(`- - ${rnm}`).width + 22; } x.fillStyle = ME; x.fillText('— You', lx, y0); x.textAlign = 'left';
    const ch = H - 52 - (y0 + 14); glass(64, y0 + 14, W - 128, ch, 22);
    const chart = await svgImg(repSvg(W - 160, ch - 16, 1.4)); if (chart) x.drawImage(chart, 80, y0 + 22, W - 160, ch - 16);
    // Footer
    x.fillStyle = '#ffffff12'; x.fillRect(0, H - 36, W, 36);
    x.fillStyle = '#94a3b8'; x.font = font(700, 17); x.fillText('zaidtacticsboard.com/dugout', 64, H - 12);
    x.textAlign = 'right'; x.fillText(`${S.world ? `World ${S.world.seed} · ` : ''}Code ${S.online.code} · play me`, W - 64, H - 12); x.textAlign = 'left';
    return new Promise(res => cv.toBlob(res, 'image/png'));
  }
  async function shareCareer() {
    const btn = $('#copy-career'); if (btn) btn.textContent = 'Making image…';
    if (S.online && ONL.room && otherProfile()) adoptRival(otherProfile());
    const duel = !!(S.online && S.rival && S.rival.online && S.rival.stats);
    const blob = duel ? await duelPng() : await careerPng(); if (!blob) { if (btn) btn.textContent = 'Share image'; return; }
    const name = `dugout-${fullName().toLowerCase().replace(/[^a-z0-9]+/g, '-')}${duel ? '-vs-' + S.rival.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') : ''}.png`;
    const file = new File([blob], name, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] }) && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ files: [file], title: 'My Dugout career' }); } catch { /* cancelled */ } }
    else { const url = URL.createObjectURL(blob); const a2 = h('a', { href: url, download: name }); document.body.append(a2); a2.click(); a2.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); showToast('🖼️', 'Saved', 'Career card downloaded'); }
    if (btn) btn.textContent = duel ? 'Share rivalry image' : 'Share image';
  }
  function openBoard(c) {
    store.set(HANDOFF_KEY, { formation: S.mgr.formation, teamName: c ? c.name : fullName() + ' XI', shortName: c ? c.short.slice(0, 3) : 'MGR', primary: c ? c.p : '#2563eb', secondary: c ? c.s : '#ffffff', manager: fullName(), at: Date.now() });
    window.location.href = '../#board';
  }
  function restart() { if (S && S.online) { if (ONL.conn) ONL.conn.close(); ONL.conn = null; } store.del(S && S.online ? onlineKey() : SAVE_KEY); S = null; renderQuick(); renderStart(); show('s-start'); }

  // ---------- Wire up ----------
  // Hover (or tap) an achievement: what it is and how to get it, in a small card by the chip.
  function achTips() {
    const tip = h('div', { class: 'ach-tip', role: 'tooltip' }); document.body.append(tip); let on = null;
    const hide = () => { tip.classList.remove('on'); on = null; };
    const show = el => {
      const a = D.ACHIEVEMENTS.find(x => x.id === el.dataset.ach); if (!a) return; on = el;
      const at = (store.get(ACH_KEY) || {})[a.id]; const cat = (D.ACH_CATS || []).find(c => c.k === a.cat);
      tip.replaceChildren(h('small', {}, cat ? `${cat.ico} ${cat.name}` : 'Achievement'), h('b', {}, a.name), h('p', {}, a.desc + '.'),
        h('em', { class: at ? 'got' : '' }, at ? `★ Unlocked ${new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}` : '☆ Not unlocked yet'));
      tip.classList.add('on'); const r = el.getBoundingClientRect(); const w = tip.offsetWidth, hh = tip.offsetHeight;
      const x = clamp(r.left + r.width / 2 - w / 2, 8, window.innerWidth - w - 8); const above = r.top - hh - 8 > 8;
      tip.style.left = x + 'px'; tip.style.top = (above ? r.top - hh - 8 : r.bottom + 8) + 'px';
    };
    const pick = e => e.target.closest && e.target.closest('[data-ach]');
    document.addEventListener('mouseover', e => { const el = pick(e); if (el) { if (el !== on) show(el); } else if (on) hide(); });
    document.addEventListener('focusin', e => { const el = pick(e); if (el) show(el); });
    document.addEventListener('focusout', e => { if (pick(e)) hide(); });
    document.addEventListener('click', e => { const el = pick(e); if (el) { if (el === on) hide(); else show(el); } else if (on) hide(); });
    document.addEventListener('scroll', hide, true);
  }
  document.addEventListener('DOMContentLoaded', () => {
    achTips();
    $('#start').addEventListener('click', quickStart);
    $('#q-name').addEventListener('input', e => { quick.name = e.target.value; });
    $('#q-nation').addEventListener('change', e => { quick.nation = e.target.value; });
    $('#q-seed').addEventListener('input', e => { quick.seed = normSeed(e.target.value); });
    $('#q-form').addEventListener('submit', e => { e.preventDefault(); quickStart(); });
    $('#resume-go').addEventListener('click', () => { S = keepDivisions(store.get(SAVE_KEY)); show('s-career'); renderAll(); });
    $('#resume-drop').addEventListener('click', () => { store.del(SAVE_KEY); renderStart(); });
    $('#on-create').addEventListener('click', () => onlineCreate());
    $('#on-join').addEventListener('click', () => onlineJoin($('#on-code').value));
    $('#on-code').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); onlineJoin($('#on-code').value); } });
    $('#on-code').addEventListener('input', e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); });
    $('#on-resume-go').addEventListener('click', () => { S = keepDivisions(store.get(onlineKey())); onlineResume().catch(recover); });
    $('#on-resume-drop').addEventListener('click', () => { if (confirm('Leave this online game? Your side of it is deleted from this device.')) { store.del(onlineKey()); renderStart(); } });
    $('#help-open').addEventListener('click', () => $('#help').showModal());
    $('#help-close').addEventListener('click', () => $('#help').close());
    // Trophy captions: one floating label so table cells never clip it.
    const tip = h('div', { class: 'cup-tip', id: 'cup-tip', role: 'tooltip' }); document.body.append(tip);
    document.addEventListener('mouseover', e => {
      const el = e.target.closest && e.target.closest('[data-tip]');
      if (!el) { tip.classList.remove('on'); return; }
      const r = el.getBoundingClientRect(); tip.textContent = el.dataset.tip; tip.classList.toggle('wide', el.dataset.tip.length > 40);
      tip.style.left = `${clamp(r.left + r.width / 2, 140, innerWidth - 140)}px`; tip.style.top = `${r.bottom + 8}px`; tip.classList.add('on');
    });
    document.addEventListener('focusin', e => { const el = e.target.closest && e.target.closest('[data-tip]'); if (el) el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); else tip.classList.remove('on'); });
    document.addEventListener('scroll', () => tip.classList.remove('on'), { passive: true });
    // No tap-anywhere skipping: the Skip button (showSkipHint) is the only way to hurry the animations.
    renderQuick(); renderStart();
  });

  // Exposed for tests / debugging.
  window.__dugout = { transferWindow: () => transferWindow(), weeklyBoard: w => weeklyBoardOverlay(w), weekKey: d => weekKey(d), weeklySeed: k => weeklySeed(k), makeWorld: code => makeWorld(code), worldTick: () => worldTick(), worldIntro: b => worldIntro(b), storyText: it => storyText(it), onlineSetup: (c, r, s) => onlineSetup(c, r, s), onl: () => ONL, natSeason: () => simulateNationalSeason(), duelPng: () => duelPng(), BAL, trophyPts, trophyTotal, rivalryScore, ui: { midSeason: () => midSeason(), playTournaments: row => playTournaments(row), transferWindow: () => transferWindow(), styleEvent: c => styleEvent(c), januaryWindow: () => januaryWindow(), raceEl: r => raceEl(r), traitWheel: () => traitWheel(), phoneCall: k => phoneCall(k), playPlayoffs: row => playPlayoffs(row), playoffSeason: (c, rank, str) => playoffSeason(c, rank, str), showScene: (k, c, o) => showScene(k, c, o), interviewGame: c => interviewGame(c), seasonMoment: () => seasonMoment(), retirementShow: () => retirementShow(), clubVerdicts: () => clubVerdicts() }, shapeBonus: (c, f) => shapeBonus(c, f), unitRatings: (c, f) => unitRatings(c, f), bestShape: c => bestShape(c), careerPng: () => careerPng(), get state() { return S; }, renderAll: () => renderAll(), onlineConnect: () => onlineConnect(), newCareer, changeFormation, showSummary: () => showSummary(), playMinigame: c => playMinigame(c), applyChoice, advance, choose, club, legacy, portraitSvg };
})();

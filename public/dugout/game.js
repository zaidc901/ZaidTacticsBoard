/* The Dugout — a manager career simulator. Pure browser JS, no build step.
   Inspired by Copero's Career Simulator; independent implementation, design and data. */
(function () {
  const D = window.DUGOUT_DATA;
  const SAVE_KEY = 'dugout:career-v2';
  const HOF_KEY = 'dugout:hall-v2';
  const ACH_KEY = 'dugout:achievements-v1';
  const HANDOFF_KEY = 'ztb:dugout-handoff';
  const BOARD_SESSION_KEY = 'tactical-studio-session-v5';
  const PACE = { intense: { k: 1, note: 'One season per decision. Every twist of the story.' }, normal: { k: 2, note: 'Two seasons per decision. The balanced way to play.' }, express: { k: 3, note: 'Three seasons per decision. A career over a coffee.' } };
  const MAX_AGE = 70, RETIRE_AGE = 58;
  // Difficulty knobs. Tuned so a good career is earned and a world-class one is rare (see docs/dugout-review.md).
  const BAL = {
    titleEdge: 4,        // how far above the league's best squad you must play to finish top
    noise: 4.6,          // season-to-season randomness in match strength
    repWeight: 0.1,      // how much your REP lifts a squad
    baseline: -1.5,      // fit and trait bonuses are relative to an average manager
    styleFit: 2,         // bonus when the squad was built for your philosophy
    cupMax: 0.1, cupSlope: 0.12,
    cont: [[92, 0.13], [88, 0.06], [83, 0.02], [0, 0.005]], contSmall: [0.02, 0.005],
    shield: [0.08, 0.025],
    perfGain: 0.46, youngGain: 0.5,
    trophyRep: { league: 3, leagueSmall: 1.5, cup: 0.7, continental: 5, shield: 1.5 },
    titleRace: 0.68,     // chance a side that tops the table on paper actually holds on for the title
    hireAbove: 4, reach: [5, 12], reachChance: 0.32,
    ntChance: 0.3, ntRep: 70,
  };
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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
  const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const pick = arr => arr[Math.floor(rnd() * arr.length)];
  const store = {
    get(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ } },
    del(key) { try { localStorage.removeItem(key); } catch { /* ignore */ } },
  };
  const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
  const nationBy = code => D.NATIONS.find(n => n.code === code);
  const clubBase = id => D.CLUBS.find(c => c.id === id);
  const money = m => m >= 1 ? '€' + (m >= 10 ? Math.round(m) : m.toFixed(1)) + 'M' : '€' + Math.round(m * 1000) + 'K';
  const tier = rep => rep >= 80 ? 'gold' : rep >= 65 ? 'silver' : 'bronze';
  const tierName = rep => ({ gold: 'Elite', silver: 'Established', bronze: 'Up-and-coming' })[tier(rep)];
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const trophyIcon = type => ({ league: '🏆', cup: '🏅', continental: '⭐', shield: '🛡️', world: '🌍' }[type] || '🏆');
  const trophyName = type => ({ league: 'League titles', cup: 'Domestic cups', continental: 'Champions Cups', shield: 'Continental Shields', world: 'International' }[type]);

  // ---------- Portrait ----------
  function lum(hex) { const n = parseInt(hex.slice(1), 16); const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  let portraitSeq = 0;
  function portraitSvg(look, bg = '#1e293b') {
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
    const mouth = beard === 'Full beard' ? '' : `<path d="M53 74 Q60 78 67 74" stroke="#7f1d1d" stroke-width="1.8" fill="none" stroke-linecap="round"/>`;
    return `<svg viewBox="0 0 120 120" class="portrait" role="img" aria-label="Manager portrait"><defs><clipPath id="${clip}"><circle cx="60" cy="60" r="60"/></clipPath></defs><g clip-path="url(#${clip})"><rect width="120" height="120" fill="${bg}"/><circle cx="60" cy="60" r="44" fill="#ffffff0d"/>${backHair}${body}<rect x="52" y="72" width="16" height="17" rx="5" fill="${skin}"/><ellipse cx="38" cy="56" rx="4" ry="6" fill="${skin}"/><ellipse cx="82" cy="56" rx="4" ry="6" fill="${skin}"/><ellipse cx="60" cy="54" rx="22" ry="26" fill="${skin}"/>${hairPaths[hair] || ''}<path d="M45 46 q6 -3 11 0 M64 46 q6 -3 11 0" stroke="${hc}" stroke-width="2.4" fill="none" stroke-linecap="round"/><ellipse cx="51" cy="54" rx="2.3" ry="2.6" fill="#1f2937"/><ellipse cx="69" cy="54" rx="2.3" ry="2.6" fill="#1f2937"/><path d="M60 56 Q57 65 60 66 Q62 66 63 64" stroke="#0003" stroke-width="1.6" fill="none"/>${beards[beard] || ''}${mouth}${specs}</g></svg>`;
  }
  const portrait = (look, bg, cls = '') => h('span', { class: 'portrait-wrap ' + cls, html: portraitSvg(look, bg) });
  const randomLook = () => Object.fromEntries(Object.entries(D.LOOK).map(([k, arr]) => [k, Math.floor(rnd() * arr.length)]));

  // ---------- Badges ----------
  function shield(club, size = 44) {
    const ink = lum(club.p) > 0.45 ? '#0b1220' : '#ffffff';
    const span = h('span', { class: 'shield', style: `width:${size}px;height:${size * 1.15}px`, 'aria-hidden': 'true' });
    span.innerHTML = `<svg viewBox="0 0 40 46"><path d="M20 1.5 37 7v15c0 11-7.6 18.6-17 22.5C10.6 40.6 3 33 3 22V7z" fill="${club.p}" stroke="${club.s}" stroke-width="2.4"/><path d="M20 4.5V43" stroke="${club.s}" stroke-width="5" opacity=".28"/><text x="20" y="27" text-anchor="middle" font-size="${club.short.length > 3 ? 9 : 11}" font-weight="900" fill="${ink}" font-family="system-ui,sans-serif">${club.short}</text></svg>`;
    return span;
  }
  const nationShield = (nat, size = 34) => shield({ p: '#e7edf7', s: '#5b6b85', short: nat.code }, size);
  function miniPitch(formation, color = '#e2e8f0', accent = '#0b1220') {
    const pts = D.FORMATIONS[formation] || D.FORMATIONS['4-3-3'];
    return h('div', { class: 'mini-pitch-wrap', html: `<svg viewBox="0 0 100 130" class="mini-pitch" aria-label="${formation} formation"><rect x="2" y="2" width="96" height="126" rx="3" class="mp-grass"/><g class="mp-lines"><rect x="2" y="2" width="96" height="126" rx="3"/><line x1="2" y1="65" x2="98" y2="65"/><circle cx="50" cy="65" r="11"/><rect x="25" y="2" width="50" height="17"/><rect x="25" y="111" width="50" height="17"/></g>${pts.map((p, i) => `<circle cx="${p.x * 100}" cy="${p.y * 126 + 2}" r="4.6" fill="${i === 0 ? '#f59e0b' : color}" stroke="${accent}" stroke-width="1.4"/>`).join('')}</svg>` });
  }

  // ---------- Tactics identity ----------
  function coherence(phil, tactics) { const ideal = D.IDEAL[phil]; return Object.keys(ideal).filter(k => ideal[k] === tactics[k]).length; }
  function identityLabel(phil, tactics) {
    const c = coherence(phil, tactics); const p = D.PHILOSOPHIES[phil].name;
    return c === 3 ? 'Pure ' + p.toLowerCase() : c === 2 ? p + ' with a twist' : c === 1 ? p + ' hybrid' : 'Maverick ' + p.toLowerCase();
  }
  const instrText = t => Object.entries(D.INSTRUCTIONS).map(([k, v]) => v.opts[t[k]]).join(' · ');

  // ---------- State ----------
  let S = null;
  let busy = false;
  const save = () => S && store.set(SAVE_KEY, S);
  const club = id => ({ ...clubBase(id), ...(S.clubs[id] || {}) });
  const setClub = (id, patch) => { S.clubs[id] = { ...(S.clubs[id] || {}), ...patch }; };
  const league = c => D.LEAGUES[c.league];
  const has = t => S.mgr.traits.includes(t);
  const lastName = () => S.mgr.last;

  function expectedRank(c) { const L = league(c); const frac = clamp((L.hi + BAL.titleEdge - c.q) / (L.hi - L.lo), 0, 1); return 1 + frac * (L.size - 1); }
  function expectationLabel(c) {
    const L = league(c); const r = Math.round(expectedRank(c));
    if (r <= 1.5) return 'Win the league'; if (r <= 4) return 'Top four'; if (L.up && r <= 6) return 'Promotion push';
    if (r <= L.size * 0.45) return 'Top half'; if (L.down && r >= L.size - 5) return 'Avoid relegation'; return 'Mid-table';
  }
  function fitOf(c) {
    const phil = D.PHILOSOPHIES[S.mgr.phil]; const ideal = D.IDEAL[c.profile];
    let f = (c.profile === S.mgr.phil ? BAL.styleFit : 0) + (phil.likes.includes(S.mgr.formation) ? 1 : -1);
    Object.keys(ideal).forEach(k => { const d = Math.abs(ideal[k] - S.mgr.tactics[k]); f += d === 0 ? 0.3 : d === 2 ? -0.3 : 0; });
    return f;
  }
  const fitLabel = f => f >= 4 ? ['Perfect fit', 'good'] : f >= 2.5 ? ['Good fit', 'good'] : f >= 0.5 ? ['Workable', ''] : ['Poor fit', 'bad'];
  function wage() {
    const c = S.job ? club(S.job.clubId) : null; const base = 0.06 * Math.exp((S.mgr.rep - 40) / 9.5);
    return c ? base * (0.6 + (c.q - 40) / 60) * (S.job.role === 'assistant' ? 0.35 : 1) : base * 0.2;
  }

  function newCareer(spec) {
    const bg = D.BACKGROUNDS[spec.bg] || D.BACKGROUNDS.journeyman;
    const startAge = clamp(spec.age || 34, 30, 45);
    const rep = bg.rep + Math.round((startAge - 34) * 0.6);
    S = {
      v: 2, pace: spec.pace || 'normal', k: PACE[spec.pace || 'normal'].k,
      mgr: {
        first: spec.first || '', last: spec.last || spec.name || 'Manager', nick: spec.nick || '', nation: spec.nation || 'ENG',
        phil: spec.phil || 'possession', formation: spec.formation || '4-3-3', bg: spec.bg || 'journeyman',
        tactics: spec.tactics || { ...D.IDEAL[spec.phil || 'possession'] }, traits: (spec.traits && spec.traits.length === 2) ? spec.traits : ['tactician', 'motivator'],
        look: spec.look || randomLook(), age: startAge, startAge, rep, peak: rep, shapes: [spec.formation || '4-3-3'],
      },
      clubs: {}, job: null, nt: null, ntDeclined: 0, form: 0,
      rows: [], ntTotals: { P: 0, W: 0, D: 0, L: 0, best: '' }, totals: { P: 0, W: 0, D: 0, L: 0 },
      trophies: [], awards: [], stints: {}, stintOrder: [], usedEvents: [], lastWasEvent: false, pending: null, done: false,
      flags: {}, sackCount: 0, promotions: 0, countries: [], newAch: [], careerAch: [], startedAt: Date.now(),
    };
    S.pending = firstOffers();
    save();
  }

  // ---------- Offers ----------
  function candidateClubs(lo, hi, exclude) {
    const nationLeagues = Object.entries(D.LEAGUES).filter(([, L]) => L.c === S.mgr.nation).map(([k]) => k);
    return D.CLUBS.map(c => club(c.id)).filter(c => c.id !== exclude && c.q >= lo && c.q <= hi)
      .map(c => ({ c, w: (nationLeagues.includes(c.league) ? 1.7 : 1) * (c.profile === S.mgr.phil ? 1.3 : 1) * (0.6 + rnd()) }))
      .sort((a, b) => b.w - a.w).map(x => x.c);
  }
  function pickClubs(n, lo, hi, exclude) {
    let pool = candidateClubs(lo, hi, exclude); let widen = 0;
    while (pool.length < n && widen < 30) { widen += 4; pool = candidateClubs(lo - widen, hi + widen / 2, exclude); }
    const out = []; const leagues = new Set();
    for (const c of pool) { if (out.length >= n) break; if (leagues.has(c.league) && pool.length > n * 2) continue; out.push(c); leagues.add(c.league); }
    for (const c of pool) { if (out.length >= n) break; if (!out.includes(c)) out.push(c); }
    if (out.length < n) {
      const weakest = D.CLUBS.map(c => club(c.id)).filter(c => c.id !== exclude && !out.some(o => o.id === c.id)).sort((a, b) => a.q - b.q);
      out.push(...weakest.slice(0, n - out.length));
    }
    return out;
  }
  function firstOffers() {
    const r = S.mgr.rep;
    const big = pick(D.CLUBS.filter(c => c.q >= 82));
    return { kind: 'first', stamp: 'First offers', title: 'The phone is ringing', text: 'Your coaching badges are framed on the wall. Three clubs want to talk.',
      cards: [...pickClubs(2, r - 4, r + 8).map(c => ({ type: 'head', clubId: c.id })), { type: 'assistant', clubId: big.id }] };
  }
  function windowOffers(kind) {
    const r = S.mgr.rep; const cur = S.job && S.job.clubId; const cards = [];
    const out = ['sacked', 'expired', 'resigned'].includes(kind);
    const lo = kind === 'sacked' ? r - 22 : r - 12, hi = kind === 'sacked' ? r : kind === 'return' ? r + BAL.hireAbove + 2 : r + BAL.hireAbove;
    const reach = kind !== 'sacked' && rnd() < (kind === 'return' ? 0.45 : BAL.reachChance) ? pickClubs(1, r + BAL.reach[0], r + BAL.reach[1], cur)[0] : null;
    const clubs = pickClubs(reach ? 1 : 2, lo, hi, cur);
    if (reach && !clubs.some(x => x.id === reach.id)) clubs.push(reach);
    else if (reach) clubs.push(pickClubs(4, lo, hi, cur).find(c => !clubs.some(x => x.id === c.id)));
    clubs.filter(Boolean).forEach(c => cards.push({ type: 'head', clubId: c.id }));
    const extra = () => pickClubs(6, lo - 8, hi, cur).find(c => !cards.some(x => x.clubId === c.id));
    if (S.mgr.age >= RETIRE_AGE || (kind === 'sacked' && S.mgr.age >= 52 && r < 45)) cards.push({ type: 'retire' });
    else if (cur && !out && S.job.role === 'head') cards.push({ type: 'stay', clubId: cur });
    else { const c = extra(); if (c) cards.push({ type: 'head', clubId: c.id }); }
    if (kind === 'window' && cur && S.job.role === 'head' && S.mgr.age >= RETIRE_AGE) cards.splice(1, 0, { type: 'stay', clubId: cur });
    if (out && S.mgr.age < 64) cards.push({ type: 'sabbatical' });
    const titles = {
      sacked: ['Clear your desk', 'The board has run out of patience. Your agent is already working the phones.', 'Dismissed'],
      expired: ['Contract not renewed', 'The club thanked you for your service and moved on. What next?', 'Contract'],
      resigned: ['You walked away', 'Head held high. A few clubs liked how you handled it.', 'Free agent'],
      graduate: ['Ready for the hot seat', 'Your apprenticeship is over. Clubs want you in charge.', 'Offers'],
      return: ['Back on the market', 'A year studying the game has refreshed your reputation.', 'Offers'],
      window: ['Interest from elsewhere', 'Your work got noticed. Take a new challenge or stay put.', 'Offers'],
    };
    return { kind, title: titles[kind][0], text: titles[kind][1], stamp: titles[kind][2], cards: cards.slice(0, 4) };
  }
  function eventDecision() {
    if (S.job && S.job.role === 'head' && S.job.trust < 28 && !S.job.ultimatum && rnd() < 0.8) return { kind: 'event', stamp: 'Board memo', event: D.ULTIMATUM };
    const nt = nationBy(S.mgr.nation);
    if (!S.nt && S.mgr.rep >= Math.max(BAL.ntRep, nt.q - 10) && S.ntDeclined <= 0 && rnd() < BAL.ntChance) return { kind: 'event', stamp: 'Federation', event: D.NT_EVENT };
    S.ntDeclined = Math.max(0, S.ntDeclined - 1);
    const pool = D.EVENTS.filter(e => !S.usedEvents.slice(-10).includes(e.id) && (!e.minAge || S.mgr.age >= e.minAge));
    const ev = pick(pool.length ? pool : D.EVENTS);
    S.usedEvents.push(ev.id);
    return { kind: 'event', stamp: 'Dressing room', event: ev, newShape: ev.shape ? pick(Object.keys(D.FORMATIONS).filter(f => f !== S.mgr.formation)) : null };
  }
  function outClass(e) { const s = (e.rep || 0) * 2 + (e.form || 0) + (e.q || 0) + (e.trust || 0) / 8 + (e.nt ? 3 : 0); return s > 0 ? 'good' : s < 0 ? 'bad' : ''; }
  function traitBoost(evId) { return S.mgr.traits.filter(t => (D.TRAIT_EVENTS[t] || []).includes(evId)); }
  // Traits shift probability from bad outcomes to good ones.
  function tilted(evId, option) {
    const boost = traitBoost(evId).length * 0.15; const outs = option.outs.map(o => ({ ...o }));
    if (!boost || outs.length < 2) return outs;
    const good = outs.filter(o => outClass(o.e) === 'good'); const bad = outs.filter(o => outClass(o.e) !== 'good');
    if (!good.length || !bad.length) return outs;
    const badP = bad.reduce((a, o) => a + o.p, 0); const shift = Math.min(boost, badP - 0.05);
    bad.forEach(o => { o.p -= shift * o.p / badP; }); good[0].p += shift;
    return outs;
  }

  // ---------- Simulation ----------
  function simulateSeason() {
    const job = S.job; const c = club(job.clubId); const L = league(c); const bg = D.BACKGROUNDS[S.mgr.bg];
    const assistant = job.role === 'assistant';
    const exp = expectedRank(c) - (c.q >= L.hi - 3 ? 0.6 : 0);
    let mgrBonus = 0;
    if (!assistant) {
      // -1.5 baseline: fit and trait bonuses are relative, so an average manager at an average fit doesn't overperform.
      mgrBonus = BAL.baseline + (S.mgr.rep - 60) * BAL.repWeight + fitOf(c) + S.form + (bg.edge ? 1 : 0) + (has('tactician') ? 0.6 : 0);
      if (has('firefighter') && exp > L.size * 0.6) mgrBonus += 2;
      if (coherence(S.mgr.phil, S.mgr.tactics) === 3) mgrBonus += 0.3;
    }
    const sd = BAL.noise + (S.mgr.tactics.line - 1) * 0.6;
    const eff = c.q + mgrBonus + gauss() * sd;
    let rank = clamp(Math.round(1 + clamp((L.hi + BAL.titleEdge - eff) / (L.hi - L.lo), 0, 1.08) * (L.size - 1)), 1, L.size);
    if (rank === 1 && rnd() > BAL.titleRace) rank = 2; // pipped on the final day
    const winPct = clamp(0.74 - (rank - 1) / (L.size - 1) * 0.56 + gauss() * 0.03, 0.12, 0.86);
    const mid = (L.lo + L.hi) / 2; const big = has('biggame') && !assistant ? 1.35 : 1;
    const won = [];
    if (rank === 1) won.push({ type: 'league', name: L.name });
    let games = L.games + 2 + Math.floor(rnd() * 4);
    if (rnd() < clamp(0.004 + (eff - mid) / (L.hi - L.lo) * BAL.cupSlope, 0.004, BAL.cupMax) * big) { won.push({ type: 'cup', name: 'Domestic cup' }); games += 2; }
    const lastRank = c.lastRank || Math.round(expectedRank(c));
    if ((L.top && lastRank <= 4) || (L.cont && lastRank <= 2)) {
      games += 6 + Math.floor(rnd() * 7);
      const ch = L.top ? BAL.cont.find(([t]) => eff >= t)[1] : (eff >= 80 ? BAL.contSmall[0] : BAL.contSmall[1]);
      if (rnd() < ch * big) { won.push({ type: 'continental', name: 'Champions Cup' }); games += 2; }
    } else if (L.top && lastRank <= 7) {
      games += 6 + Math.floor(rnd() * 6);
      if (rnd() < (eff >= 82 ? BAL.shield[0] : BAL.shield[1]) * big) won.push({ type: 'shield', name: 'Continental Shield' });
    }
    const W = Math.round(games * winPct); const Dr = Math.round((games - W) * (0.38 + rnd() * 0.12)); const Lo = games - W - Dr;
    const tags = [];
    let patch = { lastRank: rank };
    if (L.up && rank <= 2) { const up = D.LEAGUES[L.up]; patch = { ...patch, league: L.up, q: Math.max(c.q + 2, up.lo + 1), lastRank: undefined }; tags.push('up'); }
    else if (L.down && rank > L.size - 3) { const dn = D.LEAGUES[L.down]; patch = { ...patch, league: L.down, q: Math.min(c.q - 2, dn.hi - 2), lastRank: undefined }; tags.push('down'); }
    else if (!assistant) {
      const growth = (rank === 1 ? 1 : 0) + (bg.develop ? 0.6 : 0) + (has('youth') ? 0.5 : 0) + (won.length ? 0.4 : 0) - (rank > exp + 4 ? 0.8 : 0);
      // Squads turn over: quality drifts back toward the club's natural level for its league.
      const natural = clamp(clubBase(c.id).q, L.lo - 2, L.hi);
      patch.q = clamp(c.q + growth + (natural - c.q) * 0.12, 35, 95);
    }
    setClub(c.id, patch);

    // Achievement flags for this season
    const types = won.map(t => t.type);
    if (!assistant) {
      if (types.includes('league') && types.includes('cup')) S.flags.double = true;
      if (types.includes('league') && types.includes('cup') && types.includes('continental')) S.flags.treble = true;
      if (L.down && exp >= L.size - 3 && rank <= L.size - 3) S.flags.escape = true;
      if (rank === 1 && exp >= 5) S.flags.underdog = true;
      if (rank === 1 && L.c === S.mgr.nation) S.flags.home = true;
      if (tags.includes('up')) { S.flags.promoted = true; S.promotions += 1; }
    }

    // Reputation & board trust
    const perf = (exp - rank) / (L.size - 1) * 12;
    let dRep;
    if (assistant) dRep = 2.6 * bg.learn * clamp((99 - S.mgr.rep) / 32, 0.08, 1);
    else {
      const room = clamp((99 - S.mgr.rep) / 32, 0.08, 1);
      let gain = (perf > 0 ? perf * BAL.perfGain * bg.learn : 0) + (S.mgr.age < 45 ? BAL.youngGain * bg.learn : 0);
      won.forEach(t => { const tr = BAL.trophyRep; gain += { league: L.top ? tr.league : tr.leagueSmall, cup: tr.cup, continental: tr.continental, shield: tr.shield }[t.type]; });
      if (tags.includes('up')) gain += 2;
      if (L.top && S.mgr.rep < 70) gain += 0.5;
      if (S.mgr.rep > L.hi + 6) gain *= 0.25;
      if (has('media')) gain *= 1.15;
      if (has('loyalist') && job.seasons >= 6) gain += 0.3;
      dRep = gain * room + (perf < 0 ? perf * 0.5 : 0) - (tags.includes('down') ? 4 : 0) - (c.q >= L.hi - 4 && rank > 3 ? 2 : 0);
    }
    if (S.mgr.age >= 62) dRep -= 0.6;
    S.mgr.rep = clamp(Math.round((S.mgr.rep + dRep) * 10) / 10, 20, 99);
    S.mgr.peak = Math.max(S.mgr.peak, S.mgr.rep);
    let sacked = false;
    if (!assistant) {
      job.trust += perf * 5 + won.reduce((a, t) => a + ({ league: 28, cup: 10, continental: 32, shield: 14 }[t.type]), 0) + (tags.includes('up') ? 25 : 0) - (tags.includes('down') ? 45 : 0) - (c.q >= 84 && rank > exp + 1 ? 10 : 0) + (has('loyalist') && job.seasons >= 2 ? 4 : 0);
      if (job.ultimatum) {
        job.ultimatum = false;
        if (rank <= exp + 0.5 || won.length) { job.trust = Math.max(job.trust, 38); tags.push('saved'); } else sacked = true;
      }
      job.trust = clamp(job.trust, 0, 100);
      if (job.trust < 14) sacked = true;
      const topWin = types.includes('continental') || (L.top && rank === 1);
      if (topWin && rnd() < 0.7) S.awards.push({ name: 'Manager of the Year', age: S.mgr.age });
    }
    job.seasons = (job.seasons || 0) + 1;
    return { games, W, D: Dr, L: Lo, rank, exp, won, tags, sacked };
  }

  function simulateNationalSeason() {
    const nat = nationBy(S.mgr.nation); const rec = { P: 9, W: 0, D: 0, L: 0, stage: null, won: false };
    const wp = clamp(0.32 + (nat.q - 70) / 55 + (S.mgr.rep - 60) / 220, 0.15, 0.82);
    rec.W = clamp(Math.round(rec.P * (wp + gauss() * 0.06)), 0, rec.P); rec.D = Math.round((rec.P - rec.W) * 0.45); rec.L = rec.P - rec.W - rec.D;
    S.nt.seasons += 1;
    if (S.nt.seasons % 2 === 0) {
      const score = nat.q + (S.mgr.rep - 70) * 0.12 + (has('biggame') ? 1.5 : 0) + gauss() * 5;
      const stages = [[95, 'Winners'], [91, 'Final'], [87, 'Semi-final'], [82, 'Quarter-final'], [75, 'Round of 16'], [-99, 'Group stage']];
      rec.stage = stages.find(([t]) => score >= t)[1];
      rec.tournament = S.nt.tournaments % 2 === 0 ? 'World Cup' : 'Continental Cup';
      S.nt.tournaments += 1;
      const order = stages.map(s => s[1]);
      if (!S.ntTotals.best || order.indexOf(rec.stage) < order.indexOf(S.ntTotals.best)) S.ntTotals.best = rec.stage;
      rec.P += 5; rec.W += rec.stage === 'Winners' ? 5 : rec.stage === 'Group stage' ? 1 : 3; rec.D += 1; rec.L = rec.P - rec.W - rec.D;
      if (rec.stage === 'Winners') { rec.won = true; S.mgr.rep = clamp(S.mgr.rep + 6 * clamp((99 - S.mgr.rep) / 32, 0.15, 1), 20, 99); S.trophies.push({ type: 'world', name: rec.tournament, clubId: null, age: S.mgr.age, nation: nat.code }); S.awards.push({ name: 'International Manager of the Year', age: S.mgr.age }); }
      if ((rec.stage === 'Group stage' && nat.q >= 74) || (rec.stage === 'Round of 16' && nat.q >= 86 && rnd() < 0.5)) rec.fired = true;
    }
    ['P', 'W', 'D', 'L'].forEach(k => { S.ntTotals[k] += rec[k]; });
    return rec;
  }

  function runCycle() {
    const job = S.job; const startAge = S.mgr.age; const startRep = S.mgr.rep;
    if (has('motivator') && !job.seasons) S.form += 1;
    const row = { age: startAge, clubId: job.clubId, role: job.role, rep: Math.round(startRep), P: 0, W: 0, D: 0, L: 0, best: 99, exp: 99, won: [], tags: [], nt: false, seasons: 0 };
    for (let i = 0; i < S.k; i++) {
      const r = simulateSeason();
      row.seasons += 1; row.P += r.games; row.W += r.W; row.D += r.D; row.L += r.L; row.best = Math.min(row.best, r.rank); row.exp = Math.min(row.exp, Math.round(r.exp));
      r.won.forEach(t => { row.won.push(t.type); if (job.role === 'head') S.trophies.push({ ...t, clubId: job.clubId, age: S.mgr.age }); });
      r.tags.forEach(t => row.tags.push(t));
      if (S.nt) { const n = simulateNationalSeason(); row.nt = true; if (n.stage) row.ntStage = n.stage; if (n.won) row.won.push('world'); if (n.fired) { S.nt = null; row.tags.push('ntout'); } }
      S.mgr.age += 1;
      if (r.sacked) { row.tags.push('sacked'); job.sacked = true; S.sackCount += 1; break; }
      if (S.mgr.age >= MAX_AGE) break;
    }
    S.form = 0;
    row.repEnd = Math.round(S.mgr.rep);
    row.league = club(job.clubId).league;
    row.headline = headline(row);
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

  function sabbaticalYear() {
    const startAge = S.mgr.age; const bg = D.BACKGROUNDS[S.mgr.bg];
    const before = Math.round(S.mgr.rep);
    S.mgr.rep = clamp(S.mgr.rep + 1.6 * bg.learn * clamp((99 - S.mgr.rep) / 32, 0.1, 1), 20, 99);
    S.mgr.age += 1;
    const row = { age: startAge, sabbatical: true, rep: before, repEnd: Math.round(S.mgr.rep), P: 0, W: 0, D: 0, L: 0, won: [], tags: [], seasons: 1 };
    row.headline = pick([`${lastName()} spotted studying training sessions across Europe`, `${lastName()} takes a year out to recharge`, `Sabbatical: ${lastName()} writes a coaching book`]);
    S.rows.push(row);
    return row;
  }

  function headline(r) {
    const N = lastName(); const c = club(r.clubId); const L = D.LEAGUES[r.league] || league(c); const t = r.won;
    if (r.role === 'assistant') return pick([`${N} learning the trade on the ${c.name} bench`, `${c.name} assistant ${N} tipped for big things`]);
    if (t.includes('continental')) return `${c.name} conquer the continent as ${N} lifts the Champions Cup`;
    if (t.includes('world')) return `${nationBy(S.mgr.nation).name} rule the world, and ${N} is the hero`;
    if (t.includes('league') && t.includes('cup')) return `Double! ${N}'s ${c.name} sweep the board`;
    if (t.includes('league')) return pick([`Champions! ${N} guides ${c.name} to the ${L.name} title`, `${c.short} crowned kings as ${N} delivers the title`]);
    if (r.tags.includes('up')) return `Promotion party: ${N} takes ${c.name} up`;
    if (r.tags.includes('sacked')) return `${N} sacked by ${c.name} after ${ordinal(r.best)}-place finish`;
    if (r.tags.includes('down')) return `Relegated: ${c.name} drop out of the ${L.name}`;
    if (r.tags.includes('saved')) return `${N} answers the board's ultimatum`;
    if (t.includes('cup')) return `Cup glory for ${c.name} under ${N}`;
    if (t.includes('shield')) return `${c.name} lift the Continental Shield`;
    if (r.best <= r.exp - 3) return `Miracle worker: ${N}'s ${c.name} finish ${ordinal(r.best)}`;
    if (r.best >= r.exp + 4) return `Pressure mounts on ${N} at ${c.name}`;
    return pick([`Steady work: ${c.name} finish ${ordinal(r.best)}`, `${N} keeps ${c.name} ticking over`, `Solid if unspectacular for ${N}'s ${c.name}`]);
  }

  // ---------- Achievements & legacy ----------
  function earnedAchievements() {
    const t = S.trophies.map(x => x.type); const longest = Math.max(0, ...Object.values(S.stints).map(s => s.seasons || 0));
    return {
      silverware: S.trophies.length > 0, champions: t.includes('league'), continent: t.includes('continental'), double: !!S.flags.double, treble: !!S.flags.treble,
      promoted: !!S.flags.promoted, escape: !!S.flags.escape, underdog: !!S.flags.underdog, world: t.includes('world'), globetrotter: S.countries.length >= 4,
      icon: longest >= 14, survivor: S.sackCount >= 3, centurion: S.totals.W >= 500, elite: S.mgr.peak >= 80, legend: S.mgr.peak >= 95,
      shapeshifter: new Set(S.mgr.shapes).size >= 4, home: !!S.flags.home, marathon: S.mgr.age >= MAX_AGE,
    };
  }
  function checkAchievements() {
    const got = store.get(ACH_KEY) || {}; const fresh = [];
    S.careerAch = S.careerAch || [];
    Object.entries(earnedAchievements()).forEach(([id, ok]) => {
      if (!ok) return;
      if (!S.careerAch.includes(id)) S.careerAch.push(id);
      if (!got[id]) { got[id] = Date.now(); fresh.push(id); }
    });
    store.set(ACH_KEY, got);
    return fresh;
  }
  function legacy() {
    const weights = { league: 12, cup: 5, continental: 25, shield: 8, world: 30 };
    const trophyScore = S.trophies.reduce((a, t) => a + (weights[t.type] || 0) * (t.type === 'league' && t.clubId && D.LEAGUES[clubBase(t.clubId).league].top ? 1.3 : 1), 0);
    const score = Math.round(trophyScore + S.mgr.peak * 2 + S.totals.W / 10 + S.promotions * 4);
    const count = type => S.trophies.filter(t => t.type === type).length;
    const longest = Math.max(0, ...Object.values(S.stints).map(s => s.seasons || 0));
    const types = [
      [count('continental') >= 2 || count('world') >= 1, 'The Serial Winner', 'Continental nights and tournament glory. The biggest stages were home.'],
      [count('league') >= 4, 'The Trophy Machine', 'Title after title. Boards hired you to win, and you did.'],
      [S.promotions >= 3, 'The Builder', 'You took clubs up the pyramid and left them bigger than you found them.'],
      [longest >= 14, 'The One-Club Icon', 'They will name a stand after you one day.'],
      [S.countries.length >= 4, 'The Globetrotter', 'Four countries, four cultures, one philosophy.'],
      [S.sackCount >= 3, 'The Survivor', 'Sacked, written off, back in a job. Every single time.'],
      [S.flags.escape || S.flags.underdog, 'The Firefighter', 'Give you a club in a crisis and you find a way.'],
      [S.trophies.length === 0, 'The Nearly Man', 'So close, so often. The cabinet stayed empty, but the respect did not.'],
      [true, 'The Journeyman Gaffer', 'A proper football person. Respected in every dressing room you walked into.'],
    ];
    const [, title, blurb] = types.find(x => x[0]);
    return { score, title, blurb };
  }
  const fullName = (m = S.mgr) => [m.first, m.last].filter(Boolean).join(' ');
  function finishCareer() {
    checkAchievements();
    const lg = legacy(); S.legacy = lg;
    const hof = store.get(HOF_KEY) || [];
    hof.unshift({ name: fullName(), nation: S.mgr.nation, peak: Math.round(S.mgr.peak), trophies: S.trophies.length, P: S.totals.P, W: S.totals.W, at: Date.now(), score: lg.score, title: lg.title, look: S.mgr.look });
    store.set(HOF_KEY, hof.sort((a, b) => (b.score || 0) - (a.score || 0)).slice(0, 10));
  }

  // ---------- Decisions ----------
  function nextDecision() {
    if (S.mgr.age >= MAX_AGE) return { kind: 'end' };
    if (S.job.sacked) return windowOffers('sacked');
    if (S.job.role === 'assistant') return windowOffers('graduate');
    if (S.job.trust < 32 && rnd() < 0.5) return windowOffers('expired');
    if (S.lastWasEvent || rnd() < 0.25) { S.lastWasEvent = false; return windowOffers('window'); }
    S.lastWasEvent = true; return eventDecision();
  }
  function startJob(clubId, role) {
    const c = club(clubId); const bg = D.BACKGROUNDS[S.mgr.bg];
    S.job = { clubId, role, trust: 62 + bg.trust - (c.q > S.mgr.rep + 4 ? 8 : 0) + (has('motivator') ? 6 : 0) - (has('disciplinarian') ? 5 : 0), sacked: false, seasons: 0 };
  }
  // Pure state change for a decision. Returns { flash, skip, retired }.
  function applyChoice(i) {
    const p = S.pending;
    if (p.kind === 'event') {
      const o = p.event[i === 0 ? 'a' : 'b']; const outs = tilted(p.event.id, o);
      let roll = rnd(), out = outs[outs.length - 1];
      for (const x of outs) { if (roll < x.p) { out = x; break; } roll -= x.p; }
      const e = out.e;
      const dealer = has('dealer') && (D.TRAIT_EVENTS.dealer || []).includes(p.event.id) && e.q > 0 ? 1 : 0;
      if (e.rep) S.mgr.rep = clamp(S.mgr.rep + e.rep, 20, 99);
      if (e.form) S.form += e.form;
      if (e.q && S.job) setClub(S.job.clubId, { q: clamp(club(S.job.clubId).q + e.q + dealer, 35, 95) });
      if (e.trust && S.job) S.job.trust = clamp(S.job.trust + e.trust, 0, 100);
      if (e.formation && p.newShape) { S.mgr.formation = p.newShape; if (S.mgr.shapes[S.mgr.shapes.length - 1] !== p.newShape) S.mgr.shapes.push(p.newShape); }
      if (e.nt) S.nt = { seasons: 0, tournaments: 0, since: S.mgr.age };
      if (e.ultimatum && S.job) S.job.ultimatum = true;
      if (p.event.id === 'nt' && i === 1) S.ntDeclined = 3;
      if (e.resign) { S.pending = windowOffers('resigned'); S.lastWasEvent = false; return { flash: out.t, skip: true }; }
      return { flash: out.t };
    }
    const card = p.cards[i];
    if (card.type === 'retire') { S.done = true; S.pending = { kind: 'end' }; finishCareer(); return { retired: true }; }
    if (card.type === 'sabbatical') { S.job = null; return {}; }
    if (card.type === 'stay') S.job.trust = clamp(S.job.trust + 6, 0, 100);
    else startJob(card.clubId, card.type === 'assistant' ? 'assistant' : 'head');
    return {};
  }
  function advance() {
    let row;
    if (!S.job) { row = sabbaticalYear(); S.pending = windowOffers('return'); }
    else { row = runCycle(); S.pending = nextDecision(); }
    S.newAch = checkAchievements();
    if (S.pending.kind === 'end') { S.done = true; finishCareer(); }
    return row;
  }

  // ---------- Screens ----------
  const screens = ['s-start', 's-builder', 's-career', 's-summary'];
  function show(id) { screens.forEach(s => $('#' + s).classList.toggle('on', s === id)); window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' }); }

  // ---------- Start ----------
  let pace = 'normal';
  function renderStart() {
    document.querySelectorAll('#pace button').forEach(b => { b.classList.toggle('on', b.dataset.pace === pace); b.setAttribute('aria-pressed', String(b.dataset.pace === pace)); });
    $('#pace-note').textContent = PACE[pace].note;
    $('#hero-portrait').innerHTML = portraitSvg(randomLook(), '#1e3a8a');
    const saved = store.get(SAVE_KEY);
    $('#resume').hidden = !(saved && !saved.done && saved.v === 2);
    if (saved && !saved.done) $('#resume-desc').textContent = `${fullName(saved.mgr)}, age ${saved.mgr.age}, REP ${Math.round(saved.mgr.rep)}`;
    const hof = store.get(HOF_KEY) || [];
    $('#hof').innerHTML = '';
    if (hof.length) $('#hof').append(h('h3', {}, 'Hall of fame'), h('ol', {}, hof.slice(0, 5).map((x, i) => h('li', {}, h('span', { class: 'hof-rank' }, String(i + 1)), x.look ? portrait(x.look, '#1e293b', 'xs') : null, h('span', { class: 'hof-name' }, h('b', {}, x.name), h('small', {}, `${x.title || ''} · ${x.nation}`)), h('span', { class: 'hof-score', title: 'Legacy score' }, String(x.score || 0))))));
    const got = store.get(ACH_KEY) || {};
    const n = D.ACHIEVEMENTS.filter(a => got[a.id]).length;
    $('#ach').innerHTML = '';
    $('#ach').append(h('h3', {}, `Achievements · ${n}/${D.ACHIEVEMENTS.length}`), h('div', { class: 'ach-grid' }, D.ACHIEVEMENTS.map(a => h('span', { class: 'ach' + (got[a.id] ? ' got' : ''), title: a.name + ': ' + a.desc }, got[a.id] ? '★ ' : '☆ ', a.name))));
  }

  // ---------- Builder ----------
  const draft = { first: '', last: '', nick: '', age: 34, nation: 'ENG', bg: 'journeyman', phil: 'possession', formation: '4-3-3', tactics: { ...D.IDEAL.possession }, traits: [], look: randomLook() };
  let step = 0;
  const STEPS = ['Look', 'Identity', 'Tactics', 'Personality'];
  function boardFormation() {
    try {
      const raw = JSON.parse(sessionStorage.getItem(BOARD_SESSION_KEY));
      const f = raw && raw.state && raw.state.project && raw.state.project.teams && raw.state.project.teams[0] && raw.state.project.teams[0].formation;
      return D.FORMATIONS[f] ? f : null;
    } catch { return null; }
  }
  const group = (title, ...kids) => h('div', { class: 'group' }, h('h4', {}, title), ...kids);
  const chips = (list, current, onPick) => h('div', { class: 'chips' }, list.map((label, i) => h('button', { class: 'chip' + (current === i ? ' on' : ''), 'aria-pressed': String(current === i), onclick: () => onPick(i) }, label)));
  const swatches = (colors, current, onPick, label) => h('div', { class: 'swatches', role: 'group', 'aria-label': label }, colors.map((c, i) => h('button', { class: 'swatch' + (current === i ? ' on' : ''), style: `--sw:${c}`, 'aria-label': `${label} ${i + 1}`, 'aria-pressed': String(current === i), onclick: () => onPick(i) })));
  const setLook = (k, v) => { draft.look[k] = v; renderBuilder(); };
  function renderBuilder() {
    const steps = $('#steps'); steps.innerHTML = '';
    STEPS.forEach((s, i) => steps.append(h('button', { class: 'step' + (i === step ? ' on' : '') + (i < step ? ' done' : ''), 'aria-current': i === step ? 'step' : null, onclick: () => { step = i; renderBuilder(); } }, h('b', {}, String(i + 1)), s)));
    const body = $('#step-body'); body.innerHTML = '';
    const L = D.LOOK;
    if (step === 0) {
      body.append(
        h('p', { class: 'step-intro' }, 'How do you look on the touchline? This step is cosmetic only.'),
        group('Skin tone', swatches(L.skin, draft.look.skin, v => setLook('skin', v), 'Skin tone')),
        group('Hair', chips(L.hair, draft.look.hair, v => setLook('hair', v)), swatches(L.hairColor, draft.look.hairColor, v => setLook('hairColor', v), 'Hair colour')),
        group('Facial hair', chips(L.beard, draft.look.beard, v => setLook('beard', v))),
        group('Glasses', chips(L.glasses, draft.look.glasses, v => setLook('glasses', v))),
        group('Touchline outfit', chips(L.outfit, draft.look.outfit, v => setLook('outfit', v)), swatches(L.outfitColor, draft.look.outfitColor, v => setLook('outfitColor', v), 'Outfit colour')),
      );
    } else if (step === 1) {
      const natList = h('div', { class: 'nations' });
      const renderNats = q => { natList.innerHTML = ''; D.NATIONS.filter(n => !q || n.name.toLowerCase().includes(q) || n.code.toLowerCase().includes(q)).sort((a, b) => a.name.localeCompare(b.name)).forEach(n => natList.append(h('button', { class: 'nat-btn' + (draft.nation === n.code ? ' on' : ''), 'aria-pressed': String(draft.nation === n.code), onclick: () => { draft.nation = n.code; renderNats(q); renderPreview(); } }, h('span', { class: 'pill nat' }, n.code), n.name))); };
      renderNats('');
      const input = (id, label, key, ph) => h('label', { class: 'field' }, h('span', {}, label), h('input', { id, value: draft[key], maxlength: '20', placeholder: ph, autocomplete: 'off', oninput: e => { draft[key] = e.target.value; renderPreview(); } }));
      const ageHead = h('h4', {}, `Starting age · ${draft.age}`);
      body.append(
        h('div', { class: 'two' }, input('first-name', 'First name', 'first', 'Optional'), input('last-name', 'Surname', 'last', 'Required')),
        group('Nickname', chips(D.NICKNAMES.map(n => n || 'None'), D.NICKNAMES.indexOf(draft.nick), i => { draft.nick = D.NICKNAMES[i]; renderBuilder(); })),
        h('div', { class: 'group' }, ageHead, h('input', { type: 'range', min: '30', max: '45', value: String(draft.age), class: 'range', 'aria-label': 'Starting age', oninput: e => { draft.age = +e.target.value; ageHead.textContent = `Starting age · ${draft.age}`; renderPreview(); } }), h('p', { class: 'note' }, 'Start young for a longer career, or older with more respect (+REP).')),
        group('Background', h('div', { class: 'bgs' }, Object.entries(D.BACKGROUNDS).map(([k, b]) => h('button', { class: 'choice' + (draft.bg === k ? ' on' : ''), 'aria-pressed': String(draft.bg === k), onclick: () => { draft.bg = k; renderBuilder(); } }, h('b', {}, b.name), h('span', {}, b.desc))))),
        group('Nationality', h('label', { class: 'search' }, h('span', { 'aria-hidden': 'true' }, '⌕'), h('input', { placeholder: 'Search country', 'aria-label': 'Search country', oninput: e => renderNats(e.target.value.trim().toLowerCase()) })), natList),
      );
    } else if (step === 2) {
      const phil = D.PHILOSOPHIES[draft.phil]; const fromBoard = boardFormation();
      body.append(
        group('Philosophy', h('div', { class: 'chips' }, Object.entries(D.PHILOSOPHIES).map(([k, p]) => h('button', { class: 'chip' + (draft.phil === k ? ' on' : ''), 'aria-pressed': String(draft.phil === k), onclick: () => { if (draft.phil !== k) draft.tactics = { ...D.IDEAL[k] }; draft.phil = k; renderBuilder(); } }, p.name))), h('p', { class: 'note' }, phil.desc + ' Squads built this way suit you best. Picking one sets its ideal instructions below.')),
        group('Formation', h('div', { class: 'chips' }, Object.keys(D.FORMATIONS).map(f => h('button', { class: 'chip' + (draft.formation === f ? ' on' : '') + (phil.likes.includes(f) ? ' liked' : ''), 'aria-pressed': String(draft.formation === f), onclick: () => { draft.formation = f; renderBuilder(); } }, f))),
          h('p', { class: 'note' }, fromBoard ? `Your tactics board is set to ${fromBoard}. ` : '', 'Outlined shapes suit your philosophy.')),
        ...Object.entries(D.INSTRUCTIONS).map(([k, ins]) => group(ins.name, h('div', { class: 'seg' }, ins.opts.map((o, i) => h('button', { class: (draft.tactics[k] === i ? 'on' : '') + (D.IDEAL[draft.phil][k] === i ? ' ideal' : ''), 'aria-pressed': String(draft.tactics[k] === i), onclick: () => { draft.tactics[k] = i; renderBuilder(); } }, o))))),
        h('p', { class: 'note' }, 'Dotted options match your philosophy, and matching all three gives a small boost. A high line makes results swingier; a deep one steadier. Clubs whose squads suit your settings show a better fit.'),
      );
    } else {
      body.append(h('p', { class: 'step-intro' }, `Pick two traits. They change event odds and how your seasons play out. (${draft.traits.length}/2 picked)`),
        h('div', { class: 'traits' }, Object.entries(D.TRAITS).map(([k, t]) => h('button', { class: 'trait' + (draft.traits.includes(k) ? ' on' : ''), 'aria-pressed': String(draft.traits.includes(k)), onclick: () => { toggleTrait(k); renderBuilder(); } }, h('span', { class: 'trait-ico', 'aria-hidden': 'true' }, t.icon), h('b', {}, t.name), h('span', {}, t.desc)))));
    }
    $('#b-back').textContent = step === 0 ? 'Back' : 'Previous';
    $('#b-next').textContent = step === STEPS.length - 1 ? 'Start career' : 'Next';
    renderPreview();
  }
  function toggleTrait(k) { const i = draft.traits.indexOf(k); if (i >= 0) draft.traits.splice(i, 1); else { draft.traits.push(k); if (draft.traits.length > 2) draft.traits.shift(); } }
  function builderProblem() { if (!draft.last.trim()) return 'Add a surname on the Identity step.'; if (draft.traits.length !== 2) return 'Pick two traits on the Personality step.'; return ''; }
  function renderPreview() {
    const p = $('#preview'); p.innerHTML = '';
    const nat = nationBy(draft.nation); const bg = D.BACKGROUNDS[draft.bg]; const coh = coherence(draft.phil, draft.tactics);
    p.append(
      portrait(draft.look, '#1e3a8a', 'lg'),
      h('div', { class: 'pv-name' }, h('small', {}, draft.nick ? '“' + draft.nick + '”' : 'Head coach'), h('b', {}, [draft.first.trim(), draft.last.trim() || 'Your name'].filter(Boolean).join(' '))),
      h('div', { class: 'pills center' }, h('span', { class: 'pill nat' }, nat.code), h('span', { class: 'pill' }, nat.name), h('span', { class: 'pill' }, bg.name), h('span', { class: 'pill' }, 'Age ' + draft.age)),
      h('div', { class: 'pv-tactics' }, miniPitch(draft.formation, '#e2e8f0', '#0b1220'), h('div', {}, h('small', { class: 'eyebrow' }, 'Tactical identity'), h('b', {}, identityLabel(draft.phil, draft.tactics)), h('span', {}, draft.formation + ' · ' + instrText(draft.tactics)), h('span', { class: 'coh', title: 'Philosophy match' }, '●'.repeat(coh) + '○'.repeat(3 - coh) + ' philosophy match'))),
      h('div', { class: 'pv-traits' }, draft.traits.length ? draft.traits.map(t => h('span', { class: 'pill trait-pill' }, D.TRAITS[t].icon + ' ' + D.TRAITS[t].name)) : h('span', { class: 'note' }, 'No traits picked yet')),
    );
    const prob = builderProblem();
    $('#b-note').textContent = step === STEPS.length - 1 ? prob : '';
    $('#b-next').disabled = step === STEPS.length - 1 && !!prob;
  }
  function randomiseDraft() {
    draft.look = randomLook(); draft.nation = pick(D.NATIONS).code; draft.bg = pick(Object.keys(D.BACKGROUNDS)); draft.phil = pick(Object.keys(D.PHILOSOPHIES));
    draft.formation = pick(D.PHILOSOPHIES[draft.phil].likes); draft.tactics = { ...D.IDEAL[draft.phil] }; draft.nick = pick(D.NICKNAMES); draft.age = 30 + Math.floor(rnd() * 12);
    draft.traits = []; while (draft.traits.length < 2) { const t = pick(Object.keys(D.TRAITS)); if (!draft.traits.includes(t)) draft.traits.push(t); }
    renderBuilder();
  }

  // ---------- Career view ----------
  function repRing(rep, size = 76) {
    const r = 32, c = 2 * Math.PI * r, frac = clamp(rep / 99, 0, 1);
    return h('div', { class: 'ring ' + tier(rep), style: `width:${size}px;height:${size}px`, html: `<svg viewBox="0 0 76 76"><circle cx="38" cy="38" r="${r}" class="ring-bg"/><circle cx="38" cy="38" r="${r}" class="ring-fg" stroke-dasharray="${c * frac} ${c}" transform="rotate(-90 38 38)"/></svg><span><b>${Math.round(rep)}</b><small>REP</small></span>` });
  }
  const hs = (label, value) => h('div', { class: 'hs' }, h('small', {}, label), h('b', {}, String(value)));
  function renderHud() {
    const m = S.mgr; const c = S.job ? club(S.job.clubId) : null; const nat = nationBy(m.nation); const t = S.totals;
    const hud = $('#hud'); hud.innerHTML = '';
    hud.style.setProperty('--club', c ? c.p : '#334155');
    const progress = clamp((m.age - m.startAge) / (MAX_AGE - m.startAge), 0, 1);
    hud.append(
      h('div', { class: 'hud-id' }, portrait(m.look, c ? c.p : '#1e3a8a', 'md'),
        h('div', { class: 'hud-name' }, h('small', {}, m.nick ? '“' + m.nick + '”' : tierName(m.rep) + ' manager'), h('b', {}, fullName()),
          h('div', { class: 'pills' }, h('span', { class: 'pill nat' }, nat.code), h('span', { class: 'pill' }, m.formation), h('span', { class: 'pill phil' }, D.PHILOSOPHIES[m.phil].name), m.traits.map(tr => h('span', { class: 'pill', title: D.TRAITS[tr].name + ': ' + D.TRAITS[tr].desc }, D.TRAITS[tr].icon))))),
      repRing(m.rep),
      h('div', { class: 'hud-stats' }, hs('Age', m.age), hs('Games', t.P), hs('W-D-L', `${t.W}-${t.D}-${t.L}`), hs('Win %', t.P ? Math.round(t.W / t.P * 100) + '%' : '—'), hs('Trophies', S.trophies.length), hs('Wage', money(wage()))),
      h('div', { class: 'clock', title: 'Career clock' }, h('small', {}, `${m.startAge}`), h('div', { class: 'clock-bar' }, h('i', { style: `width:${progress * 100}%` })), h('small', {}, `${MAX_AGE}`)),
    );
  }

  function renderSide() {
    const side = $('#side'); side.innerHTML = '';
    if (S.job) {
      const c = club(S.job.clubId); const L = league(c);
      side.append(h('div', { class: 'side-card club-card', style: `--club:${c.p};--club2:${c.s}` }, shield(c, 40),
        h('div', { class: 'grow' }, h('small', { class: 'eyebrow' }, S.job.role === 'assistant' ? 'Assistant manager' : 'Current club'), h('b', {}, c.name), h('span', { class: 'muted' }, L.name + ' · squad ' + Math.round(c.q)),
          S.job.role === 'head' ? h('div', { class: 'trust' }, h('small', {}, 'Board trust'), h('div', { class: 'meter' }, h('i', { style: `width:${Math.round(S.job.trust)}%`, class: S.job.trust < 30 ? 'low' : S.job.trust > 70 ? 'high' : '' }))) : null,
          S.job.role === 'head' ? h('span', { class: 'goal' }, 'Target: ' + expectationLabel(c)) : null)));
    }
    const nat = nationBy(S.mgr.nation);
    side.append(h('div', { class: 'side-card' }, nationShield(nat, 30), h('div', {}, h('small', { class: 'eyebrow' }, 'National team'), h('b', {}, nat.name), h('span', { class: 'muted' }, S.nt ? `In charge · ${S.ntTotals.W}W from ${S.ntTotals.P}` : S.ntTotals.P ? `Former boss · best ${S.ntTotals.best || '—'}` : 'Not appointed'))));
    const m = S.mgr; const cc = S.job ? club(S.job.clubId) : null;
    side.append(h('div', { class: 'side-card tactics-card' }, miniPitch(m.formation, cc ? cc.p : '#e2e8f0', cc ? cc.s : '#0b1220'), h('div', {}, h('small', { class: 'eyebrow' }, 'Your system'), h('b', {}, identityLabel(m.phil, m.tactics)), h('span', { class: 'muted' }, m.formation + ' · ' + instrText(m.tactics)))));
    if (S.trophies.length) side.append(h('div', { class: 'side-card shelf' }, h('small', { class: 'eyebrow' }, 'Trophy shelf'), h('div', { class: 'shelf-row' }, S.trophies.map(t => h('span', { class: 'trophy', title: `${t.name} · ${t.clubId ? club(t.clubId).name : nationBy(t.nation).name} · age ${t.age}` }, trophyIcon(t.type))))));
  }

  function renderPath() {
    const list = $('#path-list'); list.innerHTML = '';
    if (!S.done) list.append(h('li', { class: 'entry pending' }, h('span', { class: 'rail' }, h('i')), h('div', { class: 'entry-body' }, h('div', { class: 'entry-top' }, h('span', { class: 'ages' }, 'Age ' + S.mgr.age), h('em', { id: 'pending-label' }, S.pending && S.pending.kind === 'event' ? 'A decision on your desk…' : 'Weighing up offers…')))));
    [...S.rows].reverse().forEach((r, i) => list.append(entryEl(r, i === 0)));
    $('#path-count').textContent = S.rows.length ? `${S.rows.reduce((a, r) => a + r.seasons, 0)} seasons` : '';
  }
  function entryEl(r, fresh) {
    const span = `Age ${r.age}${r.seasons > 1 ? '–' + (r.age + r.seasons - 1) : ''}`;
    if (r.sabbatical) return h('li', { class: 'entry sab' + (fresh ? ' fresh' : '') }, h('span', { class: 'rail' }, h('i')), h('div', { class: 'entry-body' }, h('div', { class: 'entry-top' }, h('span', { class: 'ages' }, span), h('b', {}, '🌴 Sabbatical')), h('p', { class: 'headline' }, r.headline), h('div', { class: 'entry-stats' }, h('span', { class: 'delta up' }, `REP ${r.rep}→${r.repEnd}`))));
    const c = club(r.clubId); const total = Math.max(1, r.P);
    const tagMap = { up: ['⬆ Promoted', 'up'], down: ['⬇ Relegated', 'down'], sacked: ['Sacked', 'down'], ntout: ['Left national job', 'down'], saved: ['Ultimatum met', 'up'] };
    const delta = (r.repEnd ?? r.rep) - r.rep;
    return h('li', { class: 'entry' + (fresh ? ' fresh' : '') + (r.role === 'assistant' ? ' asst' : ''), style: `--club:${c.p}` },
      h('span', { class: 'rail' }, h('i')),
      h('div', { class: 'entry-body' },
        h('div', { class: 'entry-top' }, h('span', { class: 'ages' }, span), shield(c, 20), h('b', {}, c.name), r.role === 'assistant' ? h('span', { class: 'tag' }, 'Assistant') : null,
          [...new Set(r.tags)].filter(t => tagMap[t]).map(t => h('span', { class: 'tag ' + tagMap[t][1] }, tagMap[t][0])), r.nt ? h('span', { class: 'tag', title: r.ntStage ? 'National team: ' + r.ntStage : 'Also national team boss' }, '🌍 ' + (r.ntStage || 'National team')) : null,
          h('span', { class: 'entry-trophies' }, r.won.map(t => h('span', { title: t }, trophyIcon(t))))),
        h('p', { class: 'headline' }, r.headline),
        h('div', { class: 'entry-stats' },
          h('div', { class: 'wdl', title: `${r.W} won, ${r.D} drawn, ${r.L} lost` }, h('i', { class: 'w', style: `width:${r.W / total * 100}%` }), h('i', { class: 'd', style: `width:${r.D / total * 100}%` }), h('i', { class: 'l', style: `width:${r.L / total * 100}%` })),
          h('span', {}, `P${r.P} · W${r.W} D${r.D} L${r.L}`), h('span', { class: r.best === 1 ? 'gold-text' : '' }, 'Best ' + ordinal(r.best)),
          h('span', { class: 'delta ' + (delta > 0 ? 'up' : delta < 0 ? 'down' : '') }, `REP ${r.rep}→${r.repEnd ?? r.rep}`))));
  }

  function renderDesk() {
    const p = S.pending; const box = $('#desk'); box.innerHTML = '';
    if (S.done || p.kind === 'end') {
      box.append(h('article', { class: 'memo memo-end' }, h('header', {}, h('span', { class: 'stamp' }, 'Full time'), h('small', {}, 'Age ' + S.mgr.age)), h('h3', {}, 'The final whistle'), h('p', { class: 'dtext' }, 'Your managerial career is over. Time to see your legacy.'), h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: showSummary }, 'See your legacy'), h('button', { class: 'btn ghost', onclick: restart }, 'New career'))));
      return;
    }
    const memo = h('article', { class: 'memo memo-' + (p.kind === 'event' ? 'event' : 'offer') });
    if (p.kind === 'event') {
      const ev = p.event;
      memo.append(h('header', {}, h('span', { class: 'stamp' }, p.stamp || 'Dressing room'), h('small', {}, 'Age ' + S.mgr.age)), h('div', { class: 'memo-title' }, h('span', { class: 'memo-ico', 'aria-hidden': 'true' }, ev.img), h('div', {}, h('h3', {}, ev.title), h('p', { class: 'dtext' }, ev.text + (p.newShape ? ` Proposed shape: ${p.newShape}.` : '')))));
      const opts = h('div', { class: 'options' });
      ['a', 'b'].forEach((key, i) => {
        const o = ev[key]; const outs = tilted(ev.id, o); const boost = traitBoost(ev.id);
        opts.append(h('button', { class: 'option event-opt', onclick: () => choose(i) },
          h('span', { class: 'opt-key' }, key.toUpperCase()),
          h('div', { class: 'opt-main' }, h('b', {}, o.label), h('div', { class: 'outs' }, outs.map(out => h('i', { class: outClass(out.e) }, out.t + (out.p < 0.999 ? ' · ' + Math.round(out.p * 100) + '%' : ''))), boost.length && o.outs.length > 1 ? h('i', { class: 'boost' }, boost.map(t => D.TRAITS[t].icon).join('') + ' trait boost') : null)),
          key === 'a' && p.newShape ? miniPitch(p.newShape) : null));
      });
      memo.append(opts);
    } else {
      memo.append(h('header', {}, h('span', { class: 'stamp' }, p.stamp || 'Offers'), h('small', {}, 'Age ' + S.mgr.age)), h('h3', {}, p.title), h('p', { class: 'dtext' }, p.text));
      const opts = h('div', { class: 'options' });
      p.cards.forEach((card, i) => opts.append(offerRow(card, i)));
      memo.append(opts);
    }
    box.append(memo);
  }
  function offerRow(card, i) {
    if (card.type === 'retire') return h('button', { class: 'option special', onclick: () => choose(i) }, h('span', { class: 'opt-ico' }, '🪑'), h('div', { class: 'opt-main' }, h('small', {}, 'Walk away'), h('b', {}, 'Retire'), h('span', { class: 'muted' }, 'Hang up the clipboard and see your legacy.')), h('span', { class: 'cta' }, 'Retire'));
    if (card.type === 'sabbatical') return h('button', { class: 'option special', onclick: () => choose(i) }, h('span', { class: 'opt-ico' }, '🌴'), h('div', { class: 'opt-main' }, h('small', {}, 'One year out'), h('b', {}, 'Take a sabbatical'), h('span', { class: 'muted' }, 'Study the game abroad. REP recovers and better offers follow.')), h('span', { class: 'cta' }, 'Rest'));
    const c = club(card.clubId); const L = league(c);
    const verb = { head: 'Head coach', assistant: 'Assistant manager', stay: 'Stay and continue' }[card.type];
    const [fl, fc] = fitLabel(fitOf(c));
    return h('button', { class: 'option', style: `--club:${c.p};--club2:${c.s}`, onclick: () => choose(i) },
      shield(c, 40),
      h('div', { class: 'opt-main' }, h('small', {}, verb), h('b', {}, c.name), h('span', { class: 'muted' }, L.name + ' · ' + L.c),
        card.type === 'assistant'
          ? h('div', { class: 'outs' }, h('i', { class: 'good' }, 'Learn fast'), h('i', {}, 'No pressure'), h('i', {}, 'Trophies don’t count'))
          : h('div', { class: 'outs' }, h('i', {}, 'Squad ' + Math.round(c.q)), h('i', { class: fc, title: `${D.PHILOSOPHIES[c.profile].name} squad` }, fl), h('i', { class: 'goal' }, expectationLabel(c)))),
      h('span', { class: 'cta' }, card.type === 'stay' ? 'Stay' : 'Accept'));
  }

  function renderAll() { renderHud(); renderSide(); renderDesk(); renderPath(); }

  async function choose(i) {
    if (busy) return; busy = true;
    const buttons = [...document.querySelectorAll('#desk .option')];
    buttons.forEach((b, j) => { b.disabled = true; b.classList.toggle('chosen', j === i); b.classList.toggle('faded', j !== i); });
    const { flash, retired, skip } = applyChoice(i);
    if (flash) $('#desk .memo').append(h('div', { class: 'verdict' }, h('small', {}, 'Outcome'), h('b', {}, flash)));
    if (retired) { save(); await wait(400); busy = false; renderAll(); return; }
    renderHud();
    await wait(reduceMotion ? 150 : flash ? 1300 : 600);
    if (skip) { save(); busy = false; renderAll(); return; }
    const lbl = $('#pending-label');
    if (lbl) { lbl.textContent = S.job ? `Simulating ${S.k > 1 ? S.k + ' seasons' : 'the season'}…` : 'A year away from the game…'; lbl.closest('.entry').classList.add('sim'); }
    await wait(reduceMotion ? 100 : 900);
    const row = advance();
    save(); busy = false; renderAll();
    if (row.won.length) celebrate(row.won);
    (S.newAch || []).forEach((id, k) => setTimeout(() => toast(id), 400 + k * 300));
  }
  function celebrate(won) {
    if (reduceMotion) return;
    const big = won.includes('continental') ? '⭐' : won.includes('world') ? '🌍' : '🏆';
    const pop = h('div', { class: 'celebrate', 'aria-hidden': 'true' }, big);
    document.body.append(pop); setTimeout(() => pop.remove(), 1600);
  }
  function toast(id) {
    const a = D.ACHIEVEMENTS.find(x => x.id === id); if (!a) return;
    const t = h('div', { class: 'toast' }, h('span', {}, '★'), h('div', {}, h('small', {}, 'Achievement unlocked'), h('b', {}, a.name)));
    let box = $('#toasts'); if (!box) { box = h('div', { class: 'toasts', id: 'toasts', 'aria-live': 'polite' }); document.body.append(box); }
    box.append(t); setTimeout(() => t.remove(), 3600);
  }

  // ---------- Summary ----------
  function showSummary() {
    show('s-summary');
    const m = S.mgr; const nat = nationBy(m.nation); const box = $('#summary'); box.innerHTML = '';
    const t = S.totals; const lg = S.legacy || legacy(); const best = bestClub();
    const seasons = S.rows.reduce((a, r) => a + (r.seasons || 0), 0);
    const honours = ['league', 'cup', 'continental', 'shield', 'world'].map(type => [type, S.trophies.filter(x => x.type === type)]).filter(([, l]) => l.length);
    box.append(
      h('div', { class: 'legacy-hero', style: `--club:${best ? best.p : '#2563eb'}` },
        portrait(m.look, best ? best.p : '#1e3a8a', 'xl'),
        h('div', { class: 'lh-main' }, h('small', { class: 'eyebrow' }, 'Career legacy'), h('h2', {}, fullName()), m.nick ? h('span', { class: 'nick' }, '“' + m.nick + '”') : null,
          h('div', { class: 'archetype' }, lg.title), h('p', { class: 'muted' }, lg.blurb),
          h('div', { class: 'pills' }, h('span', { class: 'pill nat' }, nat.name), h('span', { class: 'pill phil' }, identityLabel(m.phil, m.tactics)), h('span', { class: 'pill' }, D.BACKGROUNDS[m.bg].name), m.traits.map(tr => h('span', { class: 'pill' }, D.TRAITS[tr].icon + ' ' + D.TRAITS[tr].name)))),
        h('div', { class: 'lh-score' }, h('small', {}, 'Legacy score'), h('b', {}, String(lg.score)), repRing(m.peak, 70), h('small', {}, 'Peak REP'))),
      h('div', { class: 'sum-stats' }, hs('Seasons', seasons), hs('Games', t.P), hs('Won', t.W), hs('Drawn', t.D), hs('Lost', t.L), hs('Win %', t.P ? Math.round(t.W / t.P * 100) + '%' : '—'), hs('Clubs', S.stintOrder.length), hs('Countries', S.countries.length)),
      h('div', { class: 'sum-grid' },
        h('section', { class: 'sum-block' }, h('h3', {}, 'Honours'), honours.length ? h('ul', { class: 'honours' }, honours.map(([type, l]) => h('li', {}, h('span', { class: 'h-ico' }, trophyIcon(type)), h('div', {}, h('b', {}, `${l.length}× ${trophyName(type)}`), h('small', {}, l.map(x => (x.clubId ? club(x.clubId).short : x.nation) + ' ' + x.age).join(' · ')))))) : h('p', { class: 'muted' }, 'The cabinet stayed empty.'),
          S.awards.length ? h('p', { class: 'muted awards' }, `🎖️ ${S.awards.length}× manager award${S.awards.length > 1 ? 's' : ''}`) : null),
        h('section', { class: 'sum-block' }, h('h3', {}, 'Achievements this career'), (S.careerAch || []).length ? h('div', { class: 'ach-grid' }, S.careerAch.map(id => { const a = D.ACHIEVEMENTS.find(x => x.id === id); return h('span', { class: 'ach got', title: a.desc }, '★ ' + a.name); })) : h('p', { class: 'muted' }, 'None this time.'),
          h('h3', { class: 'sub' }, 'National team'), h('p', { class: 'muted' }, S.ntTotals.P ? `${nat.name}: ${S.ntTotals.P} games, ${S.ntTotals.W} wins, best run ${S.ntTotals.best || '—'}.` : 'Never took charge of ' + nat.name + '.')),
      ),
      h('section', { class: 'sum-block' }, h('h3', {}, 'The journey'), h('div', { class: 'track' }, S.stintOrder.map((id, i) => {
        const c = club(id); const st = S.stints[id]; const tr = S.trophies.filter(x => x.clubId === id);
        return [i ? h('span', { class: 'track-arrow', 'aria-hidden': 'true' }, '→') : null, h('div', { class: 'stop', style: `--club:${c.p}` }, shield(c, 34), h('b', {}, c.name), h('small', {}, (st.role === 'assistant' ? 'Asst · ' : '') + `Age ${st.from}–${st.to}`), h('small', {}, `${st.W}W ${st.D}D ${st.L}L`), h('span', { class: 'stop-trophies' }, tr.map(x => trophyIcon(x.type))))];
      }))),
      h('div', { class: 'board-handoff' }, miniPitch(m.formation, best ? best.p : '#e2e8f0', best ? best.s : '#0b1220'),
        h('div', {}, h('small', { class: 'eyebrow' }, 'ZaidTacticsBoard'), h('h3', {}, 'Take your system to the board'),
          h('p', { class: 'muted' }, `Opens the tactics board with ${best ? best.name : 'your side'} lined up in your ${m.formation}. Draw the patterns behind your ${S.trophies.length} ${S.trophies.length === 1 ? 'trophy' : 'trophies'}.`),
          h('div', { class: 'actions' }, h('button', { class: 'btn', onclick: () => openBoard(best) }, 'Open on Tactics Board ↗'), h('button', { class: 'btn ghost', id: 'copy-career', onclick: copyCareer }, 'Copy career summary'), h('button', { class: 'btn ghost', onclick: restart }, 'New career')))),
    );
  }
  function bestClub() {
    let best = null, score = -1;
    S.stintOrder.forEach(id => { const st = S.stints[id]; const sc = S.trophies.filter(x => x.clubId === id).length * 100 + st.W; if (st.role === 'head' && sc > score) { score = sc; best = club(id); } });
    return best;
  }
  function copyCareer() {
    const lg = S.legacy || legacy(); const t = S.totals;
    const text = [`${fullName()}${S.mgr.nick ? ' “' + S.mgr.nick + '”' : ''} — ${lg.title}`, `Legacy ${lg.score} · Peak REP ${Math.round(S.mgr.peak)} · ${t.W}W ${t.D}D ${t.L}L · ${S.trophies.length} trophies`,
      S.stintOrder.map(id => club(id).name).join(' → '), 'The Dugout · zaidtacticsboard.com/dugout/'].join('\n');
    const done = () => { const b = $('#copy-career'); if (b) b.textContent = 'Copied ✓'; };
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(done, () => window.prompt('Copy your career:', text)); else window.prompt('Copy your career:', text);
  }
  function openBoard(c) {
    store.set(HANDOFF_KEY, { formation: S.mgr.formation, teamName: c ? c.name : fullName() + ' XI', shortName: c ? c.short.slice(0, 3) : 'MGR', primary: c ? c.p : '#2563eb', secondary: c ? c.s : '#ffffff', manager: fullName(), at: Date.now() });
    window.location.href = '../#board';
  }
  function restart() { store.del(SAVE_KEY); S = null; renderStart(); show('s-start'); }

  // ---------- Wire up ----------
  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('#pace button').forEach(b => b.addEventListener('click', () => { pace = b.dataset.pace; renderStart(); }));
    $('#start').addEventListener('click', () => { const bf = boardFormation(); if (bf) draft.formation = bf; step = 0; renderBuilder(); show('s-builder'); });
    $('#resume-go').addEventListener('click', () => { S = store.get(SAVE_KEY); show('s-career'); renderAll(); });
    $('#resume-drop').addEventListener('click', () => { store.del(SAVE_KEY); renderStart(); });
    $('#b-back').addEventListener('click', () => { if (step === 0) show('s-start'); else { step -= 1; renderBuilder(); } });
    $('#b-next').addEventListener('click', () => {
      if (step < STEPS.length - 1) { step += 1; renderBuilder(); return; }
      if (builderProblem()) return;
      newCareer({ ...draft, first: draft.first.trim(), last: draft.last.trim(), look: { ...draft.look }, tactics: { ...draft.tactics }, traits: [...draft.traits], pace });
      show('s-career'); renderAll();
    });
    $('#b-random').addEventListener('click', randomiseDraft);
    $('#help-open').addEventListener('click', () => $('#help').showModal());
    $('#help-close').addEventListener('click', () => $('#help').close());
    renderStart();
  });

  // Exposed for tests / debugging.
  window.__dugout = { get state() { return S; }, newCareer, applyChoice, advance, choose, club, legacy, portraitSvg };
})();

/* Breakthrough — player career layer.
   Season loop: one event card → featured fixtures (play them in the arcade, or sim) → season review → transfer window.
   Clubs, leagues, nations and formations come from The Dugout's data file. */
(function () {
  'use strict';
  const D = window.DUGOUT_DATA, BT = window.Breakthrough;
  const $ = (s) => document.querySelector(s);
  const rnd = Math.random, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const pick = (a) => a[(rnd() * a.length) | 0];
  const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const KEY = 'bt:career', HOF = 'bt:hof', PREFS = 'bt:prefs';
  const START_YEAR = 2027;

  // ---------- reference data ----------
  const POSITIONS = {
    ST: { name: 'Striker', at: [0.5, 0.22], mods: { shoot: 8, pace: 3, pass: -4, tack: -18, drib: 3 }, g: 0.36, a: 0.12 },
    W: { name: 'Winger', at: [0.85, 0.3], mods: { pace: 9, drib: 8, shoot: 0, pass: 0, tack: -15 }, g: 0.22, a: 0.22 },
    AM: { name: 'Attacking mid', at: [0.5, 0.4], mods: { pass: 7, drib: 6, shoot: 2, tack: -12 }, g: 0.2, a: 0.25 },
    CM: { name: 'Central mid', at: [0.5, 0.52], mods: { pass: 6, tack: 2, shoot: -4 }, g: 0.09, a: 0.14 },
    FB: { name: 'Full-back', at: [0.9, 0.72], mods: { pace: 6, tack: 5, shoot: -14, pass: -2 }, g: 0.03, a: 0.1 },
    CB: { name: 'Centre-back', at: [0.62, 0.73], mods: { tack: 10, shoot: -16, pace: -3, drib: -8 }, g: 0.05, a: 0.03 },
  };
  const NEIGHBOUR = { ST: ['W', 'AM'], W: ['ST', 'AM', 'FB'], AM: ['CM', 'W', 'ST'], CM: ['AM', 'CB'], FB: ['W', 'CB'], CB: ['CM', 'FB'] };
  const PROFILE_SHAPE = { possession: '4-3-3', press: '4-3-3', counter: '4-2-3-1', direct: '4-4-2', defensive: '4-4-2' };
  const ROLES = {
    starter: { name: 'Key player', share: 0.88, start: 0.95 },
    rotation: { name: 'Rotation', share: 0.62, start: 0.6 },
    bench: { name: 'Squad player', share: 0.32, start: 0.25 },
    youth: { name: 'Academy', share: 0.1, start: 0.06 },
  };
  const NAT_KIT = {
    ARG: ['#75aadb', '#ffffff'], FRA: ['#1e3a8a', '#ffffff'], ESP: ['#c60b1e', '#ffc400'], ENG: ['#ffffff', '#1e3a8a'], BRA: ['#fde047', '#16a34a'], POR: ['#991b1b', '#16a34a'],
    GER: ['#ffffff', '#111827'], NED: ['#f97316', '#ffffff'], BEL: ['#dc2626', '#facc15'], ITA: ['#1d4ed8', '#ffffff'], CRO: ['#ef4444', '#ffffff'], URU: ['#7dd3fc', '#111827'],
    COL: ['#facc15', '#1e3a8a'], MAR: ['#b91c1c', '#15803d'], USA: ['#ffffff', '#1e3a8a'], MEX: ['#15803d', '#ffffff'], JPN: ['#1e3a8a', '#ffffff'], SUI: ['#dc2626', '#ffffff'],
    DEN: ['#dc2626', '#ffffff'], SEN: ['#ffffff', '#15803d'], TUR: ['#dc2626', '#ffffff'], SCO: ['#1e3a8a', '#ffffff'], WAL: ['#dc2626', '#15803d'], IRL: ['#15803d', '#ffffff'],
    NGA: ['#16a34a', '#ffffff'], IRQ: ['#ffffff', '#15803d'], SWE: ['#facc15', '#1d4ed8'], POL: ['#ffffff', '#dc2626'], KOR: ['#dc2626', '#1e3a8a'], CAN: ['#dc2626', '#ffffff'],
  };
  const FIRST = ['Leo', 'Mason', 'Kai', 'Theo', 'Rafa', 'Nico', 'Jude', 'Ollie', 'Mateo', 'Luca', 'Ruben', 'Zaid', 'Omar', 'Elijah', 'Finn', 'Isaac', 'Alfie', 'Dani', 'Tomas', 'Yusuf', 'Ade', 'Callum', 'Jamal', 'Sami'];
  const LAST = ['Hart', 'Okafor', 'Silva', 'Rossi', 'Novak', 'Bennett', 'Mendes', 'Kane', 'Ward', 'Castro', 'Fischer', 'Adeyemi', 'Haddad', 'Moreau', 'Lindqvist', 'Diallo', 'Reyes', 'Walsh', 'Brennan', 'Costa', 'Yilmaz', 'Petrov', 'Byrne', 'Santos'];
  const BOOTS = ['#111111', '#f8fafc', '#facc15', '#22d3ee', '#f472b6', '#a3e635', '#ef4444'];

  const EVENTS = [
    { id: 'extra', icon: '🏋️', title: 'Extra sessions', text: 'The fitness coach says you could stay behind every day this season.',
      a: { label: 'Put the hours in', outs: [{ p: 0.7, e: { ovr: 2 }, t: '+2 OVR' }, { p: 0.3, e: { minutes: -0.25 }, t: 'Overworked: hamstring, fewer games' }] },
      b: { label: 'Rest properly', outs: [{ p: 1, e: { form: 1 }, t: '+1 form' }] } },
    { id: 'agent', icon: '💼', title: 'A super-agent calls', text: 'One of the game\'s biggest agents wants to represent you.',
      a: { label: 'Sign with him', outs: [{ p: 0.6, e: { fame: 6, offers: 1 }, t: 'Big clubs take notice' }, { p: 0.4, e: { form: -1, fame: 2 }, t: 'Teammates call you a mercenary' }] },
      b: { label: 'Stay with your family adviser', outs: [{ p: 1, e: { form: 1 }, t: 'Settled, +1 form' }] } },
    { id: 'pos', icon: '🔄', title: 'New position?', text: 'The manager wants to try you somewhere new.', pos: true,
      a: { label: 'Give it a go', outs: [{ p: 0.55, e: { switchPos: 1, roleUp: 1 }, t: 'It clicks: more minutes' }, { p: 0.45, e: { switchPos: 1, ovr: -1 }, t: 'Learning curve, −1 OVR' }] },
      b: { label: 'Stay in your role', outs: [{ p: 0.65, e: {}, t: 'No change' }, { p: 0.35, e: { roleDown: 1 }, t: 'Manager freezes you out' }] } },
    { id: 'night', icon: '🌃', title: 'Big night out', text: 'The squad is heading out after a derby win. You\'re invited.',
      a: { label: 'Go out', outs: [{ p: 0.55, e: { form: 1 }, t: 'Team bonding, +1 form' }, { p: 0.45, e: { fame: -4, form: -2 }, t: 'Tabloid photos, −2 form' }] },
      b: { label: 'Early night', outs: [{ p: 1, e: {}, t: 'Quiet week' }] } },
    { id: 'social', icon: '📱', title: 'Abuse online', text: 'Rival fans are flooding your comments after a miss.',
      a: { label: 'Clap back', outs: [{ p: 0.6, e: { fame: 5 }, t: 'Goes viral, +5 fame' }, { p: 0.4, e: { fame: 2, form: -1 }, t: 'Club fines you' }] },
      b: { label: 'Log off', outs: [{ p: 1, e: { form: 1 }, t: '+1 form' }] } },
    { id: 'mentor', icon: '🧓', title: 'A veteran\'s offer', text: 'The club captain offers to take you under his wing.', maxAge: 24,
      a: { label: 'Learn from him', outs: [{ p: 0.85, e: { pot: 3 }, t: '+3 potential' }, { p: 0.15, e: { pot: 1 }, t: '+1 potential' }] },
      b: { label: 'Do it your way', outs: [{ p: 0.5, e: { fame: 2 }, t: '+2 fame' }, { p: 0.5, e: {}, t: 'No change' }] } },
    { id: 'boots', icon: '👟', title: 'Boot deal', text: 'A brand wants you in their loudest new boots.',
      a: { label: 'Gold boots, please', outs: [{ p: 0.7, e: { fame: 5, boots: '#facc15' }, t: '+5 fame' }, { p: 0.3, e: { fame: 3, form: -1, boots: '#facc15' }, t: 'Pressure is on, −1 form' }] },
      b: { label: 'Keep your old pair', outs: [{ p: 1, e: { form: 1 }, t: '+1 form' }] } },
    { id: 'niggle', icon: '🩹', title: 'Knee niggle', text: 'Something doesn\'t feel right before a big run of games.',
      a: { label: 'Play through it', outs: [{ p: 0.6, e: { form: 1 }, t: 'Fine. +1 form' }, { p: 0.4, e: { minutes: -0.4, ovr: -1 }, t: 'Out for two months' }] },
      b: { label: 'Get a scan', outs: [{ p: 1, e: { minutes: -0.08 }, t: 'Miss a couple of games' }] } },
    { id: 'armband', icon: '©️', title: 'The armband', text: 'The manager asks you to captain the side.', minAge: 25,
      a: { label: 'Accept', outs: [{ p: 0.75, e: { form: 1, fame: 4, captain: 1 }, t: 'Leader. +4 fame' }, { p: 0.25, e: { form: -1, captain: 1 }, t: 'Weight of it, −1 form' }] },
      b: { label: 'Decline', outs: [{ p: 1, e: {}, t: 'No change' }] } },
    { id: 'psych', icon: '🧠', title: 'Sports psychologist', text: 'The club has brought in a mental performance coach.',
      a: { label: 'Book sessions', outs: [{ p: 0.8, e: { form: 2 }, t: '+2 form' }, { p: 0.2, e: {}, t: 'Not for you' }] },
      b: { label: 'Not for me', outs: [{ p: 1, e: {}, t: 'No change' }] } },
    { id: 'diet', icon: '🥗', title: 'Strict diet', text: 'A nutritionist says you could add years to your career.', minAge: 28,
      a: { label: 'Commit to it', outs: [{ p: 0.8, e: { aging: 1 }, t: 'Slower decline' }, { p: 0.2, e: { form: -1 }, t: 'Miserable, −1 form' }] },
      b: { label: 'Enjoy life', outs: [{ p: 1, e: { form: 1 }, t: '+1 form' }] } },
    { id: 'pens', icon: '🎯', title: 'Penalty duties', text: 'You want the penalties. So does the club\'s top scorer.', minPos: ['ST', 'W', 'AM', 'CM'],
      a: { label: 'Demand them', outs: [{ p: 0.5, e: { goals: 5, fame: 2 }, t: '+5 goals this season' }, { p: 0.5, e: { form: -2 }, t: 'Dressing-room row, −2 form' }] },
      b: { label: 'Let him have them', outs: [{ p: 1, e: { form: 1 }, t: '+1 form' }] } },
  ];

  // ---------- state ----------
  let S = null;
  let match = null, demo = null;
  const prefs = Object.assign({ pace: 'normal', length: 300, control: 'team', diff: 'normal' }, JSON.parse(localStorage.getItem(PREFS) || '{}'));
  const savePrefs = () => localStorage.setItem(PREFS, JSON.stringify(prefs));
  const save = () => { if (S) localStorage.setItem(KEY, JSON.stringify(S)); };
  const PACE = { intense: { n: 5, label: 'Intense', note: 'Five featured matches a season. A long, hands-on career.' }, normal: { n: 3, label: 'Normal', note: 'Three featured matches a season. The rest is simulated.' }, express: { n: 1, label: 'Express', note: 'One featured match a season. A whole career in an evening.' } };

  const club = (id) => { const c = D.CLUBS.find((x) => x.id === id); return c ? { ...c, league: (S && S.leagues[id]) || c.league, q: (S && S.q[id] != null) ? S.q[id] : c.q } : null; };
  const leagueOf = (c) => D.LEAGUES[c.league];
  const nation = (code) => D.NATIONS.find((n) => n.code === code);
  const surname = () => S.p.last;
  const fullName = () => `${S.p.first} ${S.p.last}`;
  const age = () => S.p.age;

  function roleFor(ovr, q) { const d = ovr - q; return d >= 2 ? 'starter' : d >= -3 ? 'rotation' : d >= -8 ? 'bench' : 'youth'; }
  const roleStep = (r, k) => { const order = ['youth', 'bench', 'rotation', 'starter']; return order[clamp(order.indexOf(r) + k, 0, 3)]; };

  // ---------- small renderers ----------
  function badge(c, size = 34) {
    const ink = lumHex(c.p) > 0.6 ? '#0b1220' : '#ffffff';
    return `<span class="badge" style="width:${size}px;height:${size * 1.15}px"><svg viewBox="0 0 40 46"><path d="M20 1.5 37 7v15c0 11-7.6 18.6-17 22.5C10.6 40.6 3 33 3 22V7z" fill="${c.p}" stroke="${c.s}" stroke-width="2.4"/><path d="M20 4.5V43" stroke="${c.s}" stroke-width="5" opacity=".28"/><text x="20" y="27" text-anchor="middle" font-size="${c.short.length > 3 ? 9 : 11}" font-weight="900" fill="${ink}" font-family="system-ui,sans-serif">${esc(c.short)}</text></svg></span>`;
  }
  function lumHex(hex) { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; }
  function natKit(code) { return NAT_KIT[code] || ['#334155', '#e2e8f0']; }

  // A still of the player sprite, drawn the same way as in a match
  function sprite(canvas, look, kit, scale = 2.6) {
    const g = canvas.getContext('2d'), dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvas.clientWidth || canvas.width, h = canvas.clientHeight || canvas.height;
    canvas.width = w * dpr; canvas.height = h * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const s = Math.min(h / 2.25, w / 1.1), H = 1.85 * s * 0.82; void scale;
    g.save(); g.translate(w / 2, h * 0.92);
    g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.ellipse(0, 0, 0.5 * s, 0.18 * s, 0, 0, 7); g.fill();
    const lw = 0.13 * s, legLen = H * 0.42;
    g.lineCap = 'round';
    for (const k of [-1, 1]) {
      g.strokeStyle = look.skin; g.lineWidth = lw; g.beginPath(); g.moveTo(k * 0.11 * s, -legLen); g.lineTo(k * 0.11 * s, -legLen * 0.45); g.stroke();
      g.strokeStyle = kit[1]; g.lineWidth = lw * 1.15; g.beginPath(); g.moveTo(k * 0.11 * s, -legLen * 0.5); g.lineTo(k * 0.11 * s, -lw * 0.6); g.stroke();
      g.fillStyle = look.boots; g.beginPath(); g.ellipse(k * 0.11 * s + 0.05 * s, -lw * 0.3, lw * 0.85, lw * 0.5, 0, 0, 7); g.fill();
    }
    g.fillStyle = lumHex(kit[0]) > 0.85 ? '#111827' : kit[1]; rr(g, -0.24 * s, -H * 0.56, 0.48 * s, H * 0.16, 0.06 * s); g.fill();
    for (const k of [-1, 1]) {
      g.strokeStyle = kit[0]; g.lineWidth = lw * 1.2; g.beginPath(); g.moveTo(k * 0.27 * s, -H * 0.82); g.lineTo(k * 0.31 * s, -H * 0.72); g.stroke();
      g.strokeStyle = look.skin; g.lineWidth = lw; g.beginPath(); g.moveTo(k * 0.31 * s, -H * 0.72); g.lineTo(k * 0.31 * s, -H * 0.6); g.stroke();
    }
    g.fillStyle = kit[0]; rr(g, -0.29 * s, -H * 0.88, 0.58 * s, H * 0.35, 0.12 * s); g.fill();
    g.fillStyle = kit[1]; g.fillRect(-0.29 * s, -H * 0.88 + 0.02 * s, 0.58 * s, 0.06 * s);
    g.font = `900 ${Math.round(0.3 * s)}px Inter, system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(look.num || ''), 0, -H * 0.7);
    const hr = 0.19 * s, hy = -H * 0.88 - hr * 0.75;
    g.fillStyle = look.skin; g.beginPath(); g.arc(0, hy, hr, 0, 7); g.fill();
    g.fillStyle = look.hair; g.beginPath(); g.arc(0, hy - hr * 0.1, hr * 1.02, Math.PI * 1.05, Math.PI * 1.95); g.fill();
    g.fillStyle = '#1f2937'; g.fillRect(-hr * 0.45, hy - hr * 0.02, hr * 0.16, hr * 0.2); g.fillRect(hr * 0.3, hy - hr * 0.02, hr * 0.16, hr * 0.2);
    g.restore();
  }
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

  function show(id) { document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('on', s.id === id)); window.scrollTo(0, 0); if (id !== 's-start' && demo) { demo.destroy(); demo = null; } }

  // ---------- start screen ----------
  function initStart() {
    show('s-start');
    const seg = (id, key, vals) => {
      const el = $(id); el.innerHTML = vals.map(([v, l]) => `<button data-v="${v}" class="${String(prefs[key]) === String(v) ? 'on' : ''}">${l}</button>`).join('');
      el.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; prefs[key] = typeof prefs[key] === 'number' ? +b.dataset.v : b.dataset.v; savePrefs(); seg(id, key, vals); $('#pace-note').textContent = PACE[prefs.pace].note; };
    };
    seg('#pace', 'pace', Object.entries(PACE).map(([k, v]) => [k, v.label]));
    seg('#len', 'length', [[180, '3 min'], [300, '5 min'], [480, '8 min']]);
    seg('#ctl', 'control', [['team', 'Whole team'], ['pro', 'Just me']]);
    seg('#diff', 'diff', [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']]);
    $('#pace-note').textContent = PACE[prefs.pace].note;
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    $('#resume').hidden = !saved;
    if (saved) {
      const c = D.CLUBS.find((x) => x.id === saved.club.id);
      $('#resume-desc').textContent = `${saved.p.first} ${saved.p.last}, ${saved.p.age} · ${c ? c.name : ''} · OVR ${Math.round(saved.p.ovr)}`;
      $('#resume-go').onclick = () => { S = saved; Object.assign(prefs, S.prefs || {}); enterCareer(); };
      $('#resume-drop').onclick = () => { if (confirm('Abandon this career? It cannot be recovered.')) { localStorage.removeItem(KEY); initStart(); } };
    }
    $('#start').onclick = () => openBuilder();
    renderHof();
    if (!demo) startDemo();
  }

  function startDemo() {
    const host = $('#demo'); if (!host) return;
    const big = D.CLUBS.filter((c) => c.q >= 80);
    const a = pick(big); let b = pick(big); while (b === a) b = pick(big);
    const mk = (c) => ({ name: c.name, short: c.short, p: c.p, s: c.s, q: c.q, formation: D.FORMATIONS[PROFILE_SHAPE[c.profile]] });
    demo = new BT.Match(host, { home: mk(a), away: mk(b), demo: true, seconds: 600 });
    $('#demo-cap').textContent = `${a.name} v ${b.name} · live demo`;
  }

  function renderHof() {
    const hof = JSON.parse(localStorage.getItem(HOF) || '[]');
    $('#hof').innerHTML = `<h3>Hall of fame</h3>` + (hof.length ? `<ol>${hof.slice(0, 8).map((h) => `<li><b>${esc(h.name)}</b><span>${esc(h.arch)} · ${h.goals}G ${h.trophies}🏆</span><em>${h.score}</em></li>`).join('')}</ol>` : `<p class="note">Finished careers are ranked here by legacy score.</p>`);
  }

  // ---------- builder ----------
  let B = null;
  function openBuilder() {
    show('s-builder');
    B = B || { first: pick(FIRST), last: pick(LAST), nat: 'ENG', pos: 'ST', foot: 'Right', num: 9, skin: pick(BT.SKINS), hair: pick(BT.HAIRS), boots: '#111111' };
    renderBuilder();
  }
  function renderBuilder() {
    const natOpts = [...D.NATIONS].sort((a, b) => a.name.localeCompare(b.name)).map((n) => `<option value="${n.code}" ${n.code === B.nat ? 'selected' : ''}>${esc(n.name)}</option>`).join('');
    const sw = (key, list) => `<div class="swatches">${list.map((c) => `<button class="sw ${B[key] === c ? 'on' : ''}" data-k="${key}" data-v="${c}" style="background:${c}" aria-label="${key} ${c}"></button>`).join('')}</div>`;
    $('#b-form').innerHTML = `
      <div class="row2"><label>First name<input id="f-first" maxlength="16" value="${esc(B.first)}"></label><label>Surname<input id="f-last" maxlength="18" value="${esc(B.last)}"></label></div>
      <div class="row2"><label>Nationality<select id="f-nat">${natOpts}</select></label><label>Shirt number<input id="f-num" type="number" min="1" max="99" value="${B.num}"></label></div>
      <div class="field"><span class="label">Position</span><div class="chips" id="f-pos">${Object.entries(POSITIONS).map(([k, v]) => `<button class="chip ${B.pos === k ? 'on' : ''}" data-v="${k}"><b>${k}</b> ${v.name}</button>`).join('')}</div></div>
      <div class="field"><span class="label">Stronger foot</span><div class="seg" id="f-foot">${['Left', 'Right', 'Both'].map((f) => `<button class="${B.foot === f ? 'on' : ''}" data-v="${f}">${f}</button>`).join('')}</div></div>
      <div class="row3"><div class="field"><span class="label">Skin</span>${sw('skin', BT.SKINS)}</div><div class="field"><span class="label">Hair</span>${sw('hair', BT.HAIRS)}</div><div class="field"><span class="label">Boots</span>${sw('boots', BOOTS)}</div></div>`;
    const sync = () => { B.first = $('#f-first').value.trim() || 'Player'; B.last = $('#f-last').value.trim() || 'One'; B.nat = $('#f-nat').value; B.num = clamp(+$('#f-num').value || 9, 1, 99); preview(); };
    ['#f-first', '#f-last', '#f-nat', '#f-num'].forEach((s) => $(s).addEventListener('input', sync));
    $('#f-pos').onclick = (e) => { const b = e.target.closest('button'); if (b) { B.pos = b.dataset.v; renderBuilder(); } };
    $('#f-foot').onclick = (e) => { const b = e.target.closest('button'); if (b) { B.foot = b.dataset.v; renderBuilder(); } };
    $('#b-form').querySelectorAll('.sw').forEach((b) => b.onclick = () => { B[b.dataset.k] = b.dataset.v; renderBuilder(); });
    $('#b-random').onclick = () => { B = { first: pick(FIRST), last: pick(LAST), nat: pick(D.NATIONS).code, pos: pick(Object.keys(POSITIONS)), foot: pick(['Left', 'Right', 'Right']), num: pick([7, 9, 10, 11, 4, 5, 8, 14, 17, 19, 23]), skin: pick(BT.SKINS), hair: pick(BT.HAIRS), boots: pick(BOOTS) }; renderBuilder(); };
    $('#b-back').onclick = () => initStart();
    $('#b-go').onclick = () => { sync(); newCareer(); };
    preview();
  }
  function preview() {
    const kit = natKit(B.nat), n = nation(B.nat);
    sprite($('#b-sprite'), B, kit);
    $('#b-card').innerHTML = `<b>${esc(B.first)} ${esc(B.last)}</b><span>${POSITIONS[B.pos].name} · ${esc(n ? n.name : '')} · ${B.foot} foot</span><span class="note">You start at 17 with 50–58 OVR. Your ceiling is hidden: the scouts will only hint at it.</span>`;
  }

  // ---------- new career ----------
  function newCareer() {
    const potRoll = rnd();
    const pot = Math.round(potRoll < 0.08 ? 90 + rnd() * 6 : potRoll < 0.35 ? 82 + rnd() * 8 : potRoll < 0.8 ? 74 + rnd() * 8 : 66 + rnd() * 8);
    S = {
      v: 1, prefs: { ...prefs },
      p: { ...B, age: 17, ovr: 50 + Math.round(rnd() * 8), pot, form: 0, fame: 5, aging: 0, captain: false },
      club: null, loanFrom: null, leagues: {}, q: {},
      year: START_YEAR, phase: 'academy', history: [], honours: [], caps: 0, intGoals: 0, ntStatus: 'none',
      season: null, feed: [], peak: 0, totals: { apps: 0, goals: 0, assists: 0 },
    };
    S.peak = S.p.ovr;
    S.offers = academyOffers();
    save(); enterCareer();
  }

  function academyOffers() {
    const nat = S.p.nat, home = D.CLUBS.filter((c) => D.LEAGUES[c.league].c === nat);
    const pool = home.length >= 3 ? home : D.CLUBS.filter((c) => ['ENG', 'ESP', 'GER', 'ITA', 'FRA', 'POR', 'NED'].includes(D.LEAGUES[c.league].c));
    const sorted = [...pool].sort((a, b) => b.q - a.q);
    const big = pick(sorted.slice(0, Math.max(3, sorted.length / 4 | 0)));
    const mid = pick(sorted.slice(sorted.length / 4 | 0, (sorted.length * 0.7) | 0));
    const small = pick(sorted.slice((sorted.length * 0.6) | 0));
    return [big, mid, small].filter(Boolean).map((c) => ({ id: c.id, role: roleFor(S.p.ovr + 5, c.q), kind: 'academy' }));
  }

  // ---------- career screen ----------
  function enterCareer() { show('s-career'); renderHud(); renderDesk(); renderFeed(); }

  function renderHud() {
    const p = S.p, c = S.club ? club(S.club.id) : null, n = nation(p.nat);
    const kit = c ? [c.p, c.s] : natKit(p.nat);
    const ring = (v) => { const r = 30, C = 2 * Math.PI * r; return `<div class="ring"><svg viewBox="0 0 76 76"><circle cx="38" cy="38" r="${r}" class="ring-bg"/><circle cx="38" cy="38" r="${r}" class="ring-fg" stroke-dasharray="${C * clamp((v - 40) / 59, 0, 1)} ${C}" transform="rotate(-90 38 38)"/></svg><span><b>${Math.round(v)}</b><small>OVR</small></span></div>`; };
    const stars = Math.round(clamp((p.pot - 62) / 6, 1, 5));
    const potHint = p.age < 24 ? `<span class="pill gold">${'★'.repeat(stars)}${'☆'.repeat(5 - stars)} potential</span>` : '';
    $('#hud').style.setProperty('--club', c ? c.p : '#334155');
    $('#hud').innerHTML = `
      <div class="hud-id"><canvas class="hud-sprite" id="hud-sprite"></canvas><div class="hud-name"><small>${POSITIONS[p.pos].name}${p.captain ? ' · ©' : ''}</small><b>${esc(fullName())}</b><div class="pills"><span class="pill nat">${esc(n ? n.name : p.nat)}</span><span class="pill">Age ${p.age}</span>${potHint}</div></div></div>
      ${ring(p.ovr)}
      <div class="hud-club">${c ? badge(c, 38) : ''}<div><b>${c ? esc(c.name) : 'Choosing an academy'}</b><span>${c ? esc(leagueOf(c).name) + ' · ' + ROLES[S.club.role].name + (S.loanFrom ? ' · on loan' : '') : 'Season ' + S.year}</span></div></div>
      <div class="hud-stats"><div><b>${S.totals.apps}</b><small>Apps</small></div><div><b>${S.totals.goals}</b><small>Goals</small></div><div><b>${S.totals.assists}</b><small>Assists</small></div><div><b>${S.caps}</b><small>Caps</small></div><div><b>${S.honours.filter((h) => h.team).length}</b><small>Trophies</small></div><div><b>${S.year}</b><small>Season</small></div></div>`;
    sprite($('#hud-sprite'), { ...p }, kit);
  }

  function renderFeed() {
    $('#path-count').textContent = S.history.length ? `${S.history.length} season${S.history.length > 1 ? 's' : ''}` : '';
    $('#path-list').innerHTML = S.feed.length ? S.feed.slice().reverse().map((f) => `<li class="feed ${f.cls || ''}"><span class="when">${f.when}</span><div><b>${f.head}</b>${f.sub ? `<span>${f.sub}</span>` : ''}</div></li>`).join('') : `<li class="empty note">Your story starts here.</li>`;
  }

  const feed = (head, sub, cls) => { S.feed.push({ when: `${S.year}/${String((S.year + 1) % 100).padStart(2, '0')} · ${S.p.age}`, head, sub, cls }); if (S.feed.length > 120) S.feed.shift(); };

  function memo(title, kicker, body) { return `<article class="memo"><header><small>${kicker}</small><span>${S.year}/${String((S.year + 1) % 100).padStart(2, '0')}</span></header><h2>${title}</h2>${body}</article>`; }

  function renderDesk() {
    renderHud();
    const desk = $('#desk');
    const ph = S.phase;
    if (ph === 'academy' || ph === 'window') return deskOffers(desk);
    if (ph === 'event') return deskEvent(desk);
    if (ph === 'fixtures') return deskFixtures(desk);
    if (ph === 'review') return deskReview(desk);
    if (ph === 'done') return legacy();
  }

  // ----- offers -----
  function offerRow(o, i) {
    const c = club(o.id), lg = leagueOf(c), role = ROLES[o.role];
    const tag = o.kind === 'academy' ? 'Academy' : o.kind === 'loan' ? 'Loan' : o.kind === 'stay' ? 'Stay' : o.kind === 'return' ? 'Back from loan' : 'Transfer';
    const mins = Math.round(role.share * 100);
    return `<button class="offer" data-i="${i}">${badge(c, 40)}<div class="grow"><b>${esc(c.name)}</b><span>${esc(lg.name)} · squad ${c.q}</span></div><div class="offer-meta"><span class="pill ${o.kind}">${tag}</span><span class="pill">${role.name}</span><span class="mins"><i style="width:${mins}%"></i></span><small>~${mins}% of games</small></div></button>`;
  }

  function deskOffers(desk) {
    const academy = S.phase === 'academy';
    const offers = S.offers;
    const retireOk = S.p.age >= 33;
    desk.innerHTML = memo(academy ? 'Academy scholarships' : 'Transfer window', academy ? 'Scout report' : 'From your agent',
      `<p class="lead">${academy ? 'Three clubs want you in their academy. Bigger clubs mean better coaching but fewer chances.' : offers.length > 1 ? 'Here is where you could play next season.' : 'Quiet window. Nobody has come in for you.'}</p>
      <div class="offers">${offers.map(offerRow).join('')}</div>
      ${retireOk ? `<div class="retire"><span class="note">${S.p.age >= 36 ? 'The legs are going. It might be time.' : 'You could hang up your boots now.'}</span><button class="btn ghost sm" id="retire">Retire</button></div>` : ''}`);
    desk.querySelectorAll('.offer').forEach((b) => b.onclick = () => takeOffer(offers[+b.dataset.i]));
    if (retireOk) $('#retire').onclick = () => { if (confirm('Retire now and see your legacy?')) retire('You called time on your career.'); };
  }

  function takeOffer(o) {
    const c = club(o.id);
    const prev = S.club ? club(S.club.id) : null;
    if (o.kind === 'loan') S.loanFrom = S.club.id; else S.loanFrom = null;
    S.club = { id: o.id, role: o.role, since: S.club && S.club.id === o.id ? S.club.since : S.year };
    if (o.kind === 'academy') feed(`Joins the ${c.name} academy`, `${leagueOf(c).name}`, 'move');
    else if (o.kind === 'transfer') { const fee = fmtFee(S.p.ovr, S.p.age); feed(`Signs for ${c.name}`, `${fee} from ${prev ? prev.name : ''}`, 'move'); }
    else if (o.kind === 'loan') feed(`Loaned to ${c.name}`, `One season in the ${leagueOf(c).name}`, 'move');
    else if (o.kind === 'return') feed(`Back at ${c.name}`, 'Loan spell over', 'move');
    startSeason();
  }

  function fmtFee(ovr, a) { const v = Math.max(0.2, Math.pow(Math.max(0, ovr - 50) / 10, 2.6) * (a < 24 ? 1.6 : a < 29 ? 1.2 : 0.6)); return v >= 1 ? `€${v.toFixed(v >= 10 ? 0 : 1)}m` : `€${Math.round(v * 1000)}k`; }

  // ----- season start -----
  function startSeason() {
    const c = club(S.club.id);
    const pool = EVENTS.filter((e) => (!e.minAge || S.p.age >= e.minAge) && (!e.maxAge || S.p.age <= e.maxAge) && (!e.minPos || e.minPos.includes(S.p.pos)) && !(S.lastEvent === e.id) && !(e.id === 'armband' && S.p.captain));
    const ev = pick(pool);
    S.lastEvent = ev.id;
    S.season = { ev: ev.id, evResult: null, mods: { minutes: 0, form: 0, goals: 0 }, fixtures: makeFixtures(c), done: [] };
    S.phase = 'event';
    save(); renderDesk(); renderFeed();
  }

  function deskEvent(desk) {
    const ev = EVENTS.find((e) => e.id === S.season.ev);
    const r = S.season.evResult;
    const opt = (k) => { const o = ev[k]; return `<button class="option" data-k="${k}" ${r ? 'disabled' : ''}><b>${esc(o.label)}</b><span class="odds">${o.outs.map((x) => `<em>${Math.round(x.p * 100)}%</em> ${esc(x.t)}`).join('<br>')}</span></button>`; };
    let text = ev.text;
    if (ev.pos) text += ` They see you as ${POSITIONS[NEIGHBOUR[S.p.pos][0]].name.toLowerCase()}.`;
    desk.innerHTML = memo(`${ev.icon} ${esc(ev.title)}`, 'Pre-season', `<p class="lead">${esc(text)}</p><div class="options">${opt('a')}${opt('b')}</div>${r ? `<div class="outcome ${r.good ? 'good' : 'bad'}"><b>${esc(r.t)}</b></div><div class="actions"><button class="btn" id="go-fix">On to the season</button></div>` : ''}`);
    desk.querySelectorAll('.option').forEach((b) => b.onclick = () => chooseEvent(ev, b.dataset.k));
    if (r) $('#go-fix').onclick = () => { S.phase = 'fixtures'; save(); renderDesk(); };
  }

  function chooseEvent(ev, k) {
    const o = ev[k]; let roll = rnd(), out = o.outs[o.outs.length - 1];
    for (const x of o.outs) { if (roll < x.p) { out = x; break; } roll -= x.p; }
    const e = out.e, p = S.p, m = S.season.mods;
    if (e.ovr) p.ovr = clamp(p.ovr + e.ovr, 40, 99);
    if (e.pot) p.pot = clamp(p.pot + e.pot, 50, 99);
    if (e.form) m.form += e.form;
    if (e.fame) p.fame = clamp(p.fame + e.fame, 0, 100);
    if (e.minutes) m.minutes += e.minutes;
    if (e.goals) m.goals += e.goals;
    if (e.offers) S.extraOffers = (S.extraOffers || 0) + e.offers;
    if (e.aging) p.aging += e.aging;
    if (e.captain) p.captain = true;
    if (e.boots) p.boots = e.boots;
    if (e.switchPos) { const np = NEIGHBOUR[p.pos][0]; feed(`Converted to ${POSITIONS[np].name.toLowerCase()}`, `From ${POSITIONS[p.pos].name.toLowerCase()}`); p.pos = np; }
    if (e.roleUp) S.club.role = roleStep(S.club.role, 1);
    if (e.roleDown) S.club.role = roleStep(S.club.role, -1);
    const good = (e.ovr || 0) + (e.pot || 0) + (e.form || 0) + (e.fame || 0) / 3 + (e.minutes || 0) * 10 + (e.roleUp || 0) * 2 - (e.roleDown || 0) * 2 + (e.goals || 0) / 2 + (e.aging || 0) + (e.offers || 0) >= 0;
    S.season.evResult = { t: out.t, good };
    if (Object.keys(e).length) feed(`${ev.icon} ${ev.title}: ${o.label.toLowerCase()}`, out.t, good ? 'good' : 'bad');
    save(); renderDesk(); renderFeed();
  }

  // ----- fixtures -----
  function makeFixtures(c) {
    const n = PACE[S.prefs.pace].n;
    const rivals = D.CLUBS.filter((x) => x.id !== c.id && club(x.id).league === c.league);
    const fx = [];
    const role = ROLES[S.club.role];
    const order = [...rivals].sort(() => rnd() - 0.5);
    for (let i = 0; i < n; i++) {
      const opp = order.length ? order[i % order.length] : pick(D.CLUBS.filter((x) => x.id !== c.id));
      fx.push({ opp: opp.id, comp: leagueOf(c).name, home: rnd() < 0.5, starts: rnd() < role.start + 0.08 });
    }
    // a continental night for strong clubs
    const lg = leagueOf(c);
    if ((lg.top || lg.cont) && c.q >= 76 && n >= 3) {
      const foreign = D.CLUBS.filter((x) => D.LEAGUES[x.league].top && x.league !== c.league && x.q >= 78);
      fx[n - 1] = { opp: pick(foreign).id, comp: 'Champions Cup', home: rnd() < 0.5, starts: rnd() < role.start + 0.08, big: true };
    }
    // international duty in tournament summers
    if (S.ntStatus !== 'none' && (S.year % 2 === 0)) {
      const nat = nation(S.p.nat);
      const opp = pick(D.NATIONS.filter((x) => x.code !== nat.code && Math.abs(x.q - nat.q) < 9));
      fx.push({ nat: opp.code, comp: S.year % 4 === 2 ? 'World Cup quarter-final' : 'Continental Cup quarter-final', home: true, starts: S.ntStatus === 'regular' || rnd() < 0.4, big: true, intl: true });
    }
    return fx;
  }

  function teamFor(fxt, us) {
    if (fxt.intl) {
      if (us) { const n = nation(S.p.nat), k = natKit(n.code); return { name: n.name, short: n.code, p: k[0], s: k[1], q: n.q - 4 }; }
      const n = nation(fxt.nat), k = natKit(n.code); return { name: n.name, short: n.code, p: k[0], s: k[1], q: n.q - 4 };
    }
    const c = club(us ? S.club.id : fxt.opp);
    return { name: c.name, short: c.short, p: c.p, s: c.s, q: c.q, profile: c.profile };
  }

  function deskFixtures(desk) {
    const fx = S.season.fixtures, done = S.season.done;
    const next = done.length;
    const c = club(S.club.id);
    const rows = fx.map((f, i) => {
      const opp = teamFor(f, false), r = done[i];
      const status = r ? `<span class="res ${r.w}">${r.score[0]}–${r.score[1]}</span><span class="rt">${r.star.minutes ? r.star.rating.toFixed(1) : '–'}</span>` : i === next ? `<span class="pill ${f.starts ? 'start' : 'bench'}">${f.starts ? 'Starting' : 'On the bench'}</span>` : '<span class="note">Upcoming</span>';
      return `<li class="${i === next ? 'next' : ''} ${f.big ? 'big' : ''}"><span class="comp">${esc(f.comp)}</span><b>${f.home ? 'vs' : '@'} ${esc(opp.name)}</b>${status}</li>`;
    }).join('');
    let actions;
    if (next < fx.length) {
      const f = fx[next];
      actions = `<div class="actions"><button class="btn" id="play">${f.starts ? '▶ Play match' : '▶ Come off the bench (60\')'}</button><button class="btn ghost" id="sim">Sim this match</button><button class="text-button" id="sim-all">Sim the rest of the season</button></div>`;
    } else actions = `<div class="actions"><button class="btn" id="finish">Finish the season</button></div>`;
    desk.innerHTML = memo(`${S.year}/${String((S.year + 1) % 100).padStart(2, '0')} season`, `${esc(c.name)} · ${ROLES[S.club.role].name}`, `<p class="lead">Your featured matches. Everything else is simulated from your form in these games.</p><ol class="fixtures">${rows}</ol>${actions}`);
    if (next < fx.length) {
      $('#play').onclick = () => playFixture(next);
      $('#sim').onclick = () => { simFixture(next); renderDesk(); };
      $('#sim-all').onclick = () => { for (let i = next; i < fx.length; i++) simFixture(i); renderDesk(); };
    } else $('#finish').onclick = () => endSeason();
  }

  function setupMatch(f) {
    const us = teamFor(f, true), them = teamFor(f, false);
    const diff = { easy: -7, normal: 0, hard: 6 }[S.prefs.diff || 'normal'];
    const shape = (t) => D.FORMATIONS[PROFILE_SHAPE[t.profile] || pick(['4-3-3', '4-4-2', '4-2-3-1'])];
    const ourShape = shape(us);
    const at = POSITIONS[S.p.pos].at;
    let slot = 1, bd = 9;
    ourShape.forEach((s, i) => { if (i === 0) return; const d = Math.hypot(Math.abs(s.x - 0.5) - Math.abs(at[0] - 0.5), s.y - at[1]) + Math.abs(s.x - 0.5) * 0.01 * (s.x < 0.5 ? 1 : 0); if (d < bd) { bd = d; slot = i; } });
    const o = S.p.ovr, mods = POSITIONS[S.p.pos].mods, a = {};
    for (const k of ['pace', 'shoot', 'pass', 'tack', 'drib', 'keep']) a[k] = clamp(o + (mods[k] || 0) + (S.season.mods.form || 0), 25, 99);
    const names = ourShape.map(() => `${pick(FIRST)} ${pick(LAST)}`);
    const home = { ...us, formation: ourShape, names, star: { slot, name: fullName(), num: S.p.num, attrs: a, skin: S.p.skin, hair: S.p.hair, boots: S.p.boots } };
    const away = { ...them, q: them.q + diff, formation: shape(them), names: ourShape.map(() => `${pick(FIRST)} ${pick(LAST)}`) };
    return { home, away };
  }

  function playFixture(i) {
    const f = S.season.fixtures[i];
    const { home, away } = setupMatch(f);
    let startMinute = 0, startScore = [0, 0];
    if (!f.starts) {
      startMinute = 60;
      const lam = (q1, q2) => 1.35 * Math.exp((q1 - q2) / 16) * (60 / 90);
      const pois = (l) => { let k = 0, p = Math.exp(-l), s = p, u = rnd(); while (u > s && k < 8) { k++; p *= l / k; s += p; } return k; };
      startScore = [pois(lam(home.q + 3, away.q)), pois(lam(away.q, home.q + 3))];
    }
    const ov = $('#match');
    ov.hidden = false; document.body.classList.add('in-match');
    $('#m-title').textContent = `${f.comp} · ${home.name} v ${away.name}`;
    $('#m-pause').hidden = true; $('#m-menu').hidden = false;
    const host = $('#m-host');
    const seconds = S.prefs.length * (90 - startMinute) / 90;
    match = new BT.Match(host, {
      home, away, control: S.prefs.control, seconds: S.prefs.length, startMinute, startScore,
      onPause: (p) => { $('#m-pause').hidden = !p; },
      onEnd: (r) => endMatch(i, r),
    });
    void seconds;
    $('#m-menu').onclick = () => match && match.togglePause(true);
    $('#m-resume').onclick = () => match && match.togglePause(false);
    $('#m-simrest').onclick = () => { if (!match) return; const r = match.simRest(); endMatch(i, r); };
    $('#m-mute').textContent = BT.Sound.muted ? '🔇 Sound off' : '🔊 Sound on';
    $('#m-mute').onclick = () => { $('#m-mute').textContent = BT.Sound.toggle() ? '🔇 Sound off' : '🔊 Sound on'; };
    BT.Sound.init();
  }

  function endMatch(i, r) {
    if (match) { match.destroy(); match = null; }
    const f = S.season.fixtures[i];
    recordResult(i, f, r);
    const ov = $('#match'); $('#m-host').innerHTML = '';
    const d = S.season.done[i], st = d.star;
    $('#m-pause').hidden = true; $('#m-menu').hidden = true;
    $('#m-host').innerHTML = `<div class="post"><small>${esc(f.comp)}${r.simmed ? ' · simulated finish' : ''}</small><h2>${esc(teamFor(f, true).short)} ${d.score[0]} – ${d.score[1]} ${esc(teamFor(f, false).short)}</h2>
      <div class="post-rating ${st.rating >= 7.5 ? 'hi' : st.rating < 6.3 ? 'lo' : ''}"><b>${st.rating.toFixed(1)}</b><span>Your rating</span></div>
      <div class="post-stats"><div><b>${st.goals}</b><small>Goals</small></div><div><b>${st.assists}</b><small>Assists</small></div><div><b>${st.shots}</b><small>Shots</small></div><div><b>${st.passes ? Math.round(st.passOk / st.passes * 100) + '%' : '–'}</b><small>Passing</small></div><div><b>${st.tackles}</b><small>Tackles</small></div><div><b>${st.minutes}'</b><small>Minutes</small></div></div>
      <p class="note">${matchLine(d, f)}</p><button class="btn" id="m-done">Continue</button></div>`;
    $('#m-done').onclick = () => { ov.hidden = true; document.body.classList.remove('in-match'); $('#m-host').innerHTML = ''; renderDesk(); renderFeed(); };
  }

  function matchLine(d, f) {
    const st = d.star;
    if (st.goals >= 3) return 'Hat-trick. They\'ll be talking about this one for years.';
    if (st.goals === 2) return 'A brace. The manager singled you out afterwards.';
    if (st.goals === 1 && d.w === 'w') return 'Your goal made the difference.';
    if (st.assists >= 1 && d.w === 'w') return 'You set it up. Quiet, decisive.';
    if (st.rating >= 7.4) return 'Man of the match material.';
    if (st.rating < 6.2) return 'One to forget. The manager won\'t.';
    return d.w === 'l' ? 'A defeat. Plenty to work on in training.' : 'A solid shift.';
  }

  function simFixture(i) {
    const f = S.season.fixtures[i];
    const { home, away } = setupMatch(f);
    // headless: build a match on a detached node and use its statistical finish
    const host = document.createElement('div');
    const m = new BT.Match(host, { home, away, demo: true, seconds: 300, startMinute: f.starts ? 0 : 60 });
    m.destroy();
    const r = m.simRest();
    if (!f.starts) r.star.minutes = 30;
    r.star.rating = Math.round(clamp(6.4 + (S.p.ovr - home.q) * 0.03 + r.star.goals * 0.9 + r.star.assists * 0.6 + (r.score[0] > r.score[1] ? 0.3 : r.score[0] < r.score[1] ? -0.3 : 0) + gauss() * 0.35 + S.season.mods.form * 0.1, 4.5, 9.8) * 10) / 10;
    recordResult(i, f, r);
    save();
  }

  function recordResult(i, f, r) {
    const w = r.score[0] > r.score[1] ? 'w' : r.score[0] < r.score[1] ? 'l' : 'd';
    S.season.done[i] = { score: r.score, w, star: r.star, simmed: !!r.simmed };
    const opp = teamFor(f, false);
    const bits = [];
    if (r.star.goals) bits.push(`${r.star.goals} goal${r.star.goals > 1 ? 's' : ''}`);
    if (r.star.assists) bits.push(`${r.star.assists} assist${r.star.assists > 1 ? 's' : ''}`);
    const head = `${w === 'w' ? 'Win' : w === 'd' ? 'Draw' : 'Defeat'} ${f.home ? 'vs' : 'at'} ${opp.name} ${r.score[0]}–${r.score[1]}`;
    feed(head, `${f.comp} · rating ${r.star.rating.toFixed(1)}${bits.length ? ' · ' + bits.join(', ') : ''}`, f.big ? 'big ' + w : w);
    save();
  }

  // ----- season end -----
  function endSeason() {
    const p = S.p, c = club(S.club.id), lg = leagueOf(c), role = ROLES[S.club.role], mods = S.season.mods;
    const done = S.season.done.filter(Boolean);
    const clubDone = done.filter((d, i) => !S.season.fixtures[i].intl);
    const feat = clubDone.filter((d) => d.star.minutes > 0);
    const featAvg = feat.length ? feat.reduce((s, d) => s + d.star.rating, 0) / feat.length : 6.6;
    const form = mods.form + (featAvg - 6.8) * 1.6;
    // appearances
    const contQ = (lg.top || lg.cont) && c.q >= 76;
    const games = lg.games + 5 + (contQ ? 9 : 0);
    let share = clamp(role.share + (p.ovr - c.q) * 0.015 + form * 0.02 + mods.minutes, 0.03, 0.97);
    if (p.age < 18 && S.club.role === 'youth') share *= 0.6;
    const apps = Math.max(feat.length, Math.round(games * share));
    const simApps = Math.max(0, apps - feat.length);
    const pos = POSITIONS[p.pos];
    const f = clamp(1 + (p.ovr - c.q) * 0.035 + form * 0.06, 0.35, 2) * clamp((p.ovr - 40) / 35, 0.3, 1.7);
    const subFactor = role.share < 0.5 ? 0.6 : 1;
    let goals = feat.reduce((s, d) => s + d.star.goals, 0) + poisson(simApps * pos.g * f * subFactor) + mods.goals;
    let assists = feat.reduce((s, d) => s + d.star.assists, 0) + poisson(simApps * pos.a * f * subFactor);
    goals = Math.max(0, goals);
    const simRating = clamp(6.5 + (p.ovr - c.q) * 0.035 + form * 0.12 + (goals / Math.max(1, apps)) * 1.1 + (assists / Math.max(1, apps)) * 0.6 + gauss() * 0.12, 5.6, 8.9);
    const rating = apps ? (featAvg * feat.length + simRating * simApps) / apps : 0;

    // the table
    const featPts = clubDone.reduce((s, d) => s + (d.w === 'w' ? 1 : d.w === 'l' ? -1 : 0), 0);
    const rel = clamp((c.q - lg.lo) / (lg.hi - lg.lo), -0.1, 1.15);
    const posF = (1 - rel) * (lg.size - 1) + gauss() * lg.size * 0.1 - featPts * 0.6 - (S.club.role === 'starter' ? (p.ovr - c.q) * 0.08 : 0);
    const place = clamp(Math.round(posF) + 1, 1, lg.size);
    const honours = [];
    const medal = apps >= 6;
    if (place === 1 && medal) honours.push(lg.name);
    if (medal && rnd() < 0.03 + Math.pow(clamp(rel, 0, 1), 4) * 0.3) honours.push(domesticCup(lg));
    const contFix = S.season.fixtures.findIndex((x) => x.comp === 'Champions Cup');
    if (contQ) {
      let pc = clamp((c.q - 77) / 55, 0.01, 0.3) * (lg.top ? 1 : 0.4);
      if (contFix >= 0 && S.season.done[contFix]) pc *= S.season.done[contFix].w === 'w' ? 1.5 : S.season.done[contFix].w === 'l' ? 0.6 : 1;
      if (medal && rnd() < pc) honours.push('Champions Cup');
    }
    // promotion / relegation
    let moved = '';
    if (lg.up && place <= 2) { S.leagues[c.id] = lg.up; S.q[c.id] = c.q + 4; moved = `Promoted to the ${D.LEAGUES[lg.up].name}`; }
    else if (lg.down && place > lg.size - 3) { S.leagues[c.id] = lg.down; S.q[c.id] = c.q - 4; moved = `Relegated to the ${D.LEAGUES[lg.down].name}`; }
    else S.q[c.id] = clamp(c.q + Math.round(gauss() * 1.2), 38, 95);

    // international
    const nat = nation(p.nat);
    let caps = 0, intGoals = 0, natHonour = null, natNote = '';
    const thrReg = nat.q - 7, thrCall = nat.q - 13;
    const prevNt = S.ntStatus;
    if (p.age >= 18 && p.ovr >= thrCall) { S.ntStatus = p.ovr >= thrReg ? 'regular' : 'fringe'; }
    else if (S.ntStatus !== 'none' && p.ovr < thrCall - 3) S.ntStatus = 'none';
    if (prevNt === 'none' && S.ntStatus !== 'none') natNote = `First call-up for ${nat.name}`;
    if (prevNt !== 'none' || S.ntStatus !== 'none') {
      caps = S.ntStatus === 'regular' ? 6 + ((rnd() * 4) | 0) : S.ntStatus === 'fringe' ? 1 + ((rnd() * 3) | 0) : 0;
      intGoals = poisson(caps * pos.g * 0.7 * f);
    }
    const intlIdx = S.season.fixtures.findIndex((x) => x.intl);
    if (intlIdx >= 0 && S.season.done[intlIdx]) {
      const d = S.season.done[intlIdx], fx = S.season.fixtures[intlIdx];
      caps += 1; intGoals += d.star.goals;
      if (d.w === 'w' || (d.w === 'd' && rnd() < 0.5)) {
        const pWin = clamp(0.2 + (nat.q - 80) / 40, 0.05, 0.55);
        if (rnd() < pWin) natHonour = fx.comp.startsWith('World') ? 'World Cup' : 'Continental Cup';
      }
    }
    S.caps += caps; S.intGoals += intGoals;

    // awards
    const awards = [];
    const gpg = goals / Math.max(1, apps);
    if (apps > lg.games * 0.5 && goals >= lg.games * 0.55 && rnd() < 0.6) awards.push(`${lg.name} Golden Boot`);
    if (p.age <= 21 && rating >= 7.2 && apps > lg.games * 0.5 && rnd() < 0.55) awards.push(`${lg.name} Young Player of the Season`);
    if (rating >= 7.55 && apps > lg.games * 0.6 && place <= 4 && rnd() < 0.5) awards.push(`${lg.name} Player of the Season`);
    if (p.ovr >= 88 && rating >= 7.6 && (honours.length || natHonour) && lg.top && rnd() < 0.4) awards.push('Golden Ball');
    void gpg;

    // development
    const ovr0 = p.ovr;
    const gap = Math.max(0, p.pot - p.ovr), shareBoost = share;
    let dv;
    if (p.age <= 20) dv = gap * (0.16 + shareBoost * 0.14 + (rating - 6.8) * 0.06) + rnd() * 1.5;
    else if (p.age <= 24) dv = gap * (0.12 + shareBoost * 0.12 + (rating - 6.8) * 0.05) + rnd();
    else if (p.age <= 28) dv = Math.min(gap, rnd() * 2 + (rating - 7) * 0.8) - 0.3;
    else if (p.age <= 31) dv = -rnd() * 1.8 + (rating - 7) * 0.5 + p.aging * 0.4;
    else dv = -(1 + rnd() * 3 + (p.age - 32) * 0.6) + p.aging * 0.6 + (rating - 7) * 0.4;
    p.ovr = clamp(Math.round((p.ovr + dv) * 10) / 10, 40, 99);
    if (p.ovr > p.pot && p.age < 29) p.ovr = Math.min(p.ovr, p.pot);
    p.fame = clamp(p.fame + goals * 0.3 + honours.length * 6 + awards.length * 8 + (p.ovr - 70) * 0.1, 0, 100);
    S.peak = Math.max(S.peak, p.ovr);

    const all = [...honours.map((h) => ({ name: h, team: true })), ...(natHonour ? [{ name: natHonour, team: true, nat: true }] : []), ...awards.map((a) => ({ name: a, team: false }))];
    all.forEach((h) => S.honours.push({ ...h, year: S.year, club: h.nat ? nat.name : c.name }));
    S.totals.apps += apps; S.totals.goals += goals; S.totals.assists += assists;
    S.history.push({ year: S.year, age: p.age, club: c.id, clubName: c.name, league: lg.name, role: S.club.role, apps, goals, assists, rating: Math.round(rating * 100) / 100, ovr: Math.round(p.ovr), place, size: lg.size, honours: all.map((h) => h.name), caps, intGoals, loan: !!S.loanFrom });

    S.review = { apps, goals, assists, rating, place, size: lg.size, league: lg.name, honours: all, moved, caps, intGoals, natNote, dOvr: p.ovr - ovr0, featAvg, ovr: p.ovr };
    feed(`Season review: ${ordinal(place)} in the ${lg.name}`, `${apps} apps · ${goals} goals · ${assists} assists · avg ${rating.toFixed(2)}`, 'review');
    all.forEach((h) => feed(`🏆 ${h.name}`, h.nat ? nat.name : c.name, 'trophy'));
    if (natNote) feed(`🌍 ${natNote}`, '', 'good');
    if (moved) feed(moved, c.name, moved.startsWith('Pro') ? 'good' : 'bad');
    S.phase = 'review';
    save(); renderDesk(); renderFeed();
  }

  const poisson = (l) => { l = Math.max(0, l); if (l > 30) return Math.max(0, Math.round(l + gauss() * Math.sqrt(l))); let k = 0, p = Math.exp(-l), s = p; const u = rnd(); while (u > s && k < 80) { k++; p *= l / k; s += p; } return k; };
  const ordinal = (n) => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
  const CUPS = { ENG: 'FA Cup', ESP: 'Copa del Rey', ITA: 'Coppa Italia', GER: 'DFB-Pokal', FRA: 'Coupe de France', POR: 'Taça de Portugal', NED: 'KNVB Cup', TUR: 'Turkish Cup', SCO: 'Scottish Cup', BEL: 'Belgian Cup', GRE: 'Greek Cup', USA: 'US Open Cup', BRA: 'Copa do Brasil', ARG: 'Copa Argentina', MEX: 'Copa MX', KSA: "King's Cup", JPN: "Emperor's Cup" };
  const domesticCup = (lg) => CUPS[lg.c] || 'Domestic Cup';

  function deskReview(desk) {
    const r = S.review;
    const d = r.dOvr;
    desk.innerHTML = memo('Season review', `${esc(r.league)}`, `
      <div class="review-top"><div class="big-place"><b>${ordinal(r.place)}</b><span>of ${r.size}</span></div>
      <div class="post-stats"><div><b>${r.apps}</b><small>Apps</small></div><div><b>${r.goals}</b><small>Goals</small></div><div><b>${r.assists}</b><small>Assists</small></div><div><b>${r.rating.toFixed(2)}</b><small>Avg rating</small></div><div><b>${r.caps}</b><small>Caps</small></div><div><b class="${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '+' : ''}${d.toFixed(1)}</b><small>OVR → ${Math.round(r.ovr)}</small></div></div></div>
      ${r.honours.length ? `<div class="honours">${r.honours.map((h) => `<span class="pill gold">🏆 ${esc(h.name)}</span>`).join('')}</div>` : '<p class="note">No silverware this year.</p>'}
      ${r.moved ? `<p class="lead">${esc(r.moved)}.</p>` : ''}${r.natNote ? `<p class="lead">🌍 ${esc(r.natNote)}!</p>` : ''}
      <div class="actions"><button class="btn" id="to-window">Open the transfer window</button></div>`);
    $('#to-window').onclick = () => nextSeason();
  }

  function nextSeason() {
    S.p.age += 1; S.year += 1; S.season = null; S.review = null;
    // forced retirement
    if (S.p.age >= 40 || (S.p.age >= 34 && S.p.ovr < 58)) return retire(S.p.age >= 40 ? 'At 40, your body made the decision for you.' : 'No club would offer you a contract.');
    S.offers = windowOffers();
    S.phase = 'window';
    save(); renderDesk(); renderFeed();
  }

  function windowOffers() {
    const p = S.p, cur = club(S.club.id), offers = [];
    if (S.loanFrom) {
      const parent = club(S.loanFrom);
      offers.push({ id: parent.id, role: roleFor(p.ovr, parent.q), kind: 'return' });
      S.club = { id: parent.id, role: roleFor(p.ovr, parent.q), since: S.club.since };
    } else {
      let role = roleFor(p.ovr, cur.q);
      offers.push({ id: cur.id, role, kind: 'stay' });
    }
    const n = clamp(Math.round(1 + p.fame / 30 + rnd() * 1.5 + (S.extraOffers || 0)), 1, 4);
    S.extraOffers = 0;
    const lo = p.ovr - 12, hi = p.ovr + 4 + p.fame / 12;
    const pool = D.CLUBS.filter((c) => { const cc = club(c.id); return c.id !== S.club.id && cc.q >= lo && cc.q <= hi; });
    const used = new Set(offers.map((o) => o.id));
    for (let i = 0; i < n && pool.length; i++) {
      // weight towards stronger clubs, and home leagues
      const weighted = pool.filter((c) => !used.has(c.id)).map((c) => ({ c, w: Math.pow(club(c.id).q / 60, 4) * (D.LEAGUES[club(c.id).league].c === p.nat ? 1.6 : 1) * (D.LEAGUES[club(c.id).league].top ? 1.4 : 1) }));
      if (!weighted.length) break;
      let t = rnd() * weighted.reduce((s, x) => s + x.w, 0), ch = weighted[0].c;
      for (const x of weighted) { t -= x.w; if (t <= 0) { ch = x.c; break; } }
      used.add(ch.id);
      offers.push({ id: ch.id, role: roleFor(p.ovr, club(ch.id).q), kind: 'transfer' });
    }
    // a loan for young players stuck on the bench
    const stay = offers[0];
    if (p.age <= 22 && (stay.role === 'bench' || stay.role === 'youth')) {
      const lpool = D.CLUBS.filter((c) => { const cc = club(c.id); return cc.q <= p.ovr + 1 && cc.q >= p.ovr - 8 && !used.has(c.id); });
      if (lpool.length) { const l = pick(lpool); offers.push({ id: l.id, role: roleFor(p.ovr, club(l.id).q), kind: 'loan' }); }
    }
    return offers;
  }

  // ---------- legacy ----------
  function retire(why) {
    S.retireNote = why; S.phase = 'done';
    feed('Retires from professional football', why, 'trophy');
    const lg = legacyScore();
    const hof = JSON.parse(localStorage.getItem(HOF) || '[]');
    hof.push({ name: fullName(), arch: lg.arch, goals: S.totals.goals, trophies: S.honours.filter((h) => h.team).length, score: lg.score, peak: Math.round(S.peak), date: Date.now() });
    hof.sort((a, b) => b.score - a.score);
    localStorage.setItem(HOF, JSON.stringify(hof.slice(0, 20)));
    localStorage.removeItem(KEY);
    legacy();
  }

  function legacyScore() {
    const t = S.totals, team = S.honours.filter((h) => h.team).length, ind = S.honours.filter((h) => !h.team).length;
    const big = S.honours.filter((h) => ['Champions Cup', 'World Cup', 'Golden Ball'].includes(h.name)).length;
    const score = Math.round(t.goals * 1 + t.assists * 0.6 + t.apps * 0.12 + team * 14 + ind * 18 + big * 30 + S.caps * 0.6 + Math.max(0, S.peak - 70) * 4);
    const clubs = new Set(S.history.filter((h) => !h.loan).map((h) => h.club)).size;
    const longest = Math.max(...Object.values(S.history.reduce((m, h) => { m[h.club] = (m[h.club] || 0) + 1; return m; }, {})));
    let arch = 'Squad player';
    if (S.honours.some((h) => h.name === 'Golden Ball')) arch = 'Generational talent';
    else if (S.peak >= 87 && team >= 4) arch = 'Serial winner';
    else if (t.goals >= 250) arch = 'Goal machine';
    else if (longest >= 12) arch = 'One-club legend';
    else if (S.caps >= 80) arch = 'National treasure';
    else if (clubs >= 7) arch = 'Journeyman';
    else if (S.peak >= 84) arch = 'Top-flight star';
    else if (S.peak >= 76) arch = 'Solid pro';
    else if (S.peak < 68) arch = 'Lower-league lifer';
    return { score, arch, clubs, longest };
  }

  function legacy() {
    show('s-summary');
    const lg = legacyScore(), t = S.totals, nat = nation(S.p.nat);
    const byClub = {};
    S.history.forEach((h) => { const k = h.club; byClub[k] = byClub[k] || { apps: 0, goals: 0, assists: 0, from: h.year, to: h.year, name: h.clubName }; const b = byClub[k]; b.apps += h.apps; b.goals += h.goals; b.assists += h.assists; b.to = h.year; });
    const best = Object.entries(byClub).sort((a, b) => b[1].apps - a[1].apps)[0];
    const bc = best ? club(best[0]) : null;
    $('#summary').innerHTML = `
      <section class="panel legacy-hero" style="--club:${bc ? bc.p : '#334155'}">
        <canvas id="leg-sprite" class="leg-sprite"></canvas>
        <div class="grow"><small class="eyebrow">Career over · ${esc(S.retireNote || '')}</small><h2>${esc(fullName())}</h2><p class="arch">${esc(lg.arch)}</p>
        <div class="post-stats wide"><div><b>${t.apps}</b><small>Apps</small></div><div><b>${t.goals}</b><small>Goals</small></div><div><b>${t.assists}</b><small>Assists</small></div><div><b>${S.caps}</b><small>Caps · ${S.intGoals} goals</small></div><div><b>${Math.round(S.peak)}</b><small>Peak OVR</small></div><div><b>${lg.score}</b><small>Legacy</small></div></div></div>
      </section>
      <div class="legacy-grid">
        <section class="panel"><h3>Honours</h3>${S.honours.length ? `<ul class="hon-list">${S.honours.map((h) => `<li><span>${h.team ? '🏆' : '🏅'}</span><b>${esc(h.name)}</b><em>${esc(h.club)} · ${h.year}</em></li>`).join('')}</ul>` : '<p class="note">No trophies. Football can be cruel.</p>'}</section>
        <section class="panel"><h3>Clubs</h3><ul class="club-list">${Object.entries(byClub).map(([id, b]) => { const c = club(id); return `<li>${badge(c, 28)}<div class="grow"><b>${esc(c.name)}</b><span>${b.from}–${b.to + 1}</span></div><em>${b.apps} apps · ${b.goals} G · ${b.assists} A</em></li>`; }).join('')}</ul></section>
      </div>
      <section class="panel"><h3>Season by season</h3><div class="table-wrap"><table class="career-table"><thead><tr><th>Season</th><th>Age</th><th>Club</th><th>Pos</th><th>Apps</th><th>G</th><th>A</th><th>Avg</th><th>OVR</th></tr></thead><tbody>${S.history.map((h) => `<tr><td>${h.year}/${String((h.year + 1) % 100).padStart(2, '0')}</td><td>${h.age}</td><td>${esc(h.clubName)}${h.loan ? ' <small>(loan)</small>' : ''}${h.honours.length ? ' 🏆'.repeat(Math.min(3, h.honours.length)) : ''}</td><td>${ordinal(h.place)}</td><td>${h.apps}</td><td>${h.goals}</td><td>${h.assists}</td><td>${h.rating.toFixed(2)}</td><td>${h.ovr}</td></tr>`).join('')}</tbody></table></div></section>
      <div class="actions center"><button class="btn" id="again">Start a new career</button><a class="btn ghost" href="../">Back to ZaidTacticsBoard</a></div>`;
    sprite($('#leg-sprite'), S.p, bc ? [bc.p, bc.s] : natKit(nat.code));
    $('#again').onclick = () => { S = null; B = null; initStart(); };
  }

  // ---------- help ----------
  $('#help-open').onclick = () => $('#help').showModal();
  $('#help-close').onclick = () => $('#help').close();
  initStart();
})();

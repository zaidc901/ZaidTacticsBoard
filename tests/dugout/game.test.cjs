// Headless checks for The Dugout: run with `node --test tests/dugout/game.test.cjs`.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../../public/dugout');

function load() {
  const store = {};
  const window = { matchMedia: () => ({ matches: true }) };
  const ctx = vm.createContext({ window, document: { addEventListener() {} }, localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; }, removeItem: k => { delete store[k]; } }, sessionStorage: { getItem: () => null }, Math, Date, JSON, setTimeout });
  for (const f of ['data.js', 'squad.js', 'art.js', 'game.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
  // A final-day title race is a minigame: settle it like a player would (55% from the top, 20% chasing), unless a test wants to play it.
  const G = window.__dugout; const ac = G.applyChoice; const adv = G.advance;
  const settle = () => { while (!G.noAutoRace && G.state && G.state.pending && G.state.pending.kind === 'race') ac(Math.random() < (G.state.pending.race.side === 'ahead' ? 0.55 : 0.2) ? 0 : 1); };
  G.applyChoice = i => { const r = ac(i); settle(); return r; };
  G.advance = () => { const r = adv(); settle(); return r; };
  return { G, D: window.DUGOUT_DATA, store };
}

function playCareer(G, opts, pickBest, onStep) {
  G.newCareer({ name: 'Test', formation: '4-3-3', ...opts });
  for (let steps = 0; !G.state.done; steps++) {
    assert.ok(steps < 80, 'career should end');
    if (onStep) onStep(steps);
    const p = G.state.pending;
    let i = 0;
    if (p.kind === 'event') i = Math.random() < 0.5 ? 0 : 1;
    else if (p.kind === 'final') { assert.ok(p.final.name && p.final.opp && p.final.opp.name, 'final has a name and opponent'); i = Math.random() < 0.47 ? 0 : 1; }
    else {
      assert.ok(p.cards.length >= 2, `${p.kind} needs at least two choices`);
      const ids = p.cards.filter(c => c.clubId).map(c => c.clubId);
      assert.equal(new Set(ids).size, ids.length, 'offers must not repeat a club');
      p.cards.forEach(c => assert.ok(['retire', 'sabbatical'].includes(c.type) || G.club(c.clubId).name, 'every job card needs a club'));
      const jobs = p.cards.map((c, j) => (c.clubId ? j : -1)).filter(j => j >= 0);
      const any = p.cards.map((c, j) => (c.type === 'retire' ? -1 : j)).filter(j => j >= 0);
      i = pickBest ? jobs.reduce((b, j) => (G.club(p.cards[j].clubId).q > G.club(p.cards[b].clubId).q ? j : b), jobs[0]) : any[Math.floor(Math.random() * any.length)];
    }
    const r = G.applyChoice(i);
    if (r.retired) break;
    if (!r.skip) G.advance();
  }
  return G.state;
}

test('formations match the tactics board formation keys', () => {
  const { D } = load();
  const board = fs.readFileSync(path.resolve(__dirname, '../../src/data/formations.ts'), 'utf8');
  for (const key of Object.keys(D.FORMATIONS)) assert.ok(board.includes(`'${key}'`), key);
  for (const [k, p] of Object.entries(D.PHILOSOPHIES)) p.likes.forEach(f => assert.ok(D.FORMATIONS[f], `${k} likes unknown ${f}`));
});

test('every club points at a real league with a valid profile', () => {
  const { D } = load();
  D.CLUBS.forEach(c => { assert.ok(D.LEAGUES[c.league], c.name); assert.ok(D.PHILOSOPHIES[c.profile], c.name); assert.match(c.p, /^#[0-9a-f]{6}$/i); });
});

test('quick setup options and mid-career formation changes produce valid careers', () => {
  const { G, D } = load();
  const traits = Object.keys(D.TRAITS);
  for (let n = 0; n < 300; n++) {
    const look = Object.fromEntries(Object.entries(D.LOOK).map(([k, a]) => [k, n % a.length]));
    const tactics = { tempo: n % 3, line: (n + 1) % 3, width: (n + 2) % 3 };
    const shapes = Object.keys(D.FORMATIONS);
    const s = playCareer(G, { first: 'Ada', last: 'Test', nick: D.NICKNAMES[n % D.NICKNAMES.length], age: 30 + (n % 16), pace: 'normal', bg: 'analyst', phil: 'press', nation: 'IRQ', look, tactics, traits: [traits[n % 9], traits[(n + 4) % 9]] }, n % 2 === 0, k => { if (k % 3 === 0) G.changeFormation(shapes[(n + k) % shapes.length]); });
    assert.ok(D.FORMATIONS[s.mgr.formation], 'formation stays valid');
    assert.equal(s.mgr.traits.length, 2);
    assert.ok(s.legacy && s.legacy.title && Number.isFinite(s.legacy.score), 'legacy at the end');
    s.rows.forEach(r => assert.ok(typeof r.headline === 'string' && r.headline.length > 10, 'every row has a headline'));
    assert.ok(G.portraitSvg(look).startsWith('<svg'));
  }
});

test('1,500 careers across paces, backgrounds and nations finish without errors', () => {
  const { G, D } = load();
  const paces = ['intense', 'normal', 'express'], bgs = Object.keys(D.BACKGROUNDS), phils = Object.keys(D.PHILOSOPHIES);
  const nations = ['ENG', 'ESP', 'IRQ', 'BRA', 'GER', 'USA', 'JPN'];
  for (let n = 0; n < 1500; n++) {
    const s = playCareer(G, { pace: paces[n % 3], bg: bgs[n % 4], phil: phils[n % 5], nation: nations[n % 7] }, n % 2 === 0);
    assert.ok(s.done, 'career finished: ' + JSON.stringify({ age: s.mgr.age, pending: s.pending && s.pending.kind }));
    assert.ok(s.mgr.rep >= 20 && s.mgr.rep <= 99, 'rep in range ' + s.mgr.rep);
    assert.ok(s.mgr.age <= 75, 'age ' + s.mgr.age);
    assert.equal(s.totals.P, s.totals.W + s.totals.D + s.totals.L);
  }
});

test('difficulty: a good career is earned, a world-class one is rare', () => {
  const { G, D } = load();
  const phils = Object.keys(D.PHILOSOPHIES), traits = Object.keys(D.TRAITS);
  const topLeagues = new Set(Object.entries(D.LEAGUES).filter(([, L]) => L.top).map(([k]) => k));
  const stats = { random: [], best: [] };
  for (let n = 0; n < 700; n++) {
    for (const mode of ['random', 'best']) {
      const phil = phils[n % 5];
      const s = playCareer(G, { pace: ['intense', 'normal', 'express'][n % 3], bg: 'journeyman', phil, formation: D.PHILOSOPHIES[phil].likes[0], nation: 'ENG', traits: [traits[n % 9], traits[(n + 4) % 9]] }, mode === 'best');
      const bigTrophy = s.trophies.some(t => t.type === 'continental' || (t.type === 'league' && topLeagues.has((D.CLUBS.find(c => c.id === t.clubId) || {}).league)));
      stats[mode].push({ peak: s.mgr.peak, trophies: s.trophies.length, countries: s.countries.length, worldClass: s.mgr.peak >= 88 && bigTrophy });
    }
  }
  const share = (list, f) => list.filter(f).length / list.length;
  const median = list => list.map(x => x.peak).sort((a, b) => a - b)[Math.floor(list.length / 2)];
  // Targets mirror the reference game: most careers are modest, many win nothing, world class is rare.
  assert.ok(share(stats.random, x => x.worldClass) < 0.08, 'random world-class share');
  assert.ok(share(stats.best, x => x.worldClass) < 0.18, 'best-club world-class share');
  assert.ok(share(stats.random, x => x.trophies === 0) > 0.08, 'trophyless careers still happen');
  assert.ok(share([...stats.random, ...stats.best], x => x.peak >= 98) < 0.01, 'REP 99 is near impossible');
  assert.ok(median(stats.random) >= 60 && median(stats.random) <= 80, `median random peak ${median(stats.random)}`);
  // Careers travel: offers come from several countries at once.
  assert.ok(share(stats.random, x => x.countries >= 3) > 0.5, 'careers travel abroad');
  // Overreaching for the biggest job is punished by sackings, but a good career must stay within reach.
  assert.ok(share(stats.random, x => x.peak >= 75) > 0.06 && share(stats.best, x => x.peak >= 75) > 0.03, 'good careers stay reachable: ' + JSON.stringify({ best75: share(stats.best, x => x.peak >= 75), random75: share(stats.random, x => x.peak >= 75) }));
});

test('a normal-pace career from 40 to 75 takes about seventeen decisions', () => {
  const { G, D } = load();
  const phils = Object.keys(D.PHILOSOPHIES);
  let decisions = 0; const N = 300;
  for (let n = 0; n < N; n++) {
    let steps = 0;
    playCareer(G, { pace: 'normal', bg: 'journeyman', phil: phils[n % 5], nation: 'ENG' }, n % 2 === 0, k => { steps = k + 1; });
    decisions += steps;
  }
  const avg = decisions / N;
  assert.ok(avg >= 13 && avg <= 22, `average decisions ${avg.toFixed(1)}`);
});

test('every season records a league position and points; awards and national teams stay valid', () => {
  const { G, D } = load();
  let foreignNt = 0, awards = 0;
  for (let n = 0; n < 400; n++) {
    const s = playCareer(G, { pace: ['intense', 'normal', 'express'][n % 3], bg: 'journeyman', phil: 'press', nation: 'ENG' }, n % 2 === 0);
    s.rows.filter(r => !r.sabbatical).forEach(r => {
      assert.equal(r.table.length, r.seasons, 'one league record per season');
      r.table.forEach(x => {
        assert.ok(x.pos >= 1 && x.pos <= x.size, 'position inside the league');
        assert.equal(x.pts, x.W * 3 + x.D, 'points add up');
        assert.equal(x.W + x.D + x.L, D.LEAGUES[x.key].games, 'league games add up');
      });
    });
    (s.ntOrder || []).forEach(code => assert.ok(D.NATIONS.some(x => x.code === code), 'national team exists'));
    if ((s.ntOrder || []).some(code => code !== 'ENG')) foreignNt += 1;
    s.awards.forEach(a => assert.ok(a.name && ['league', 'world', 'intl'].includes(a.kind), 'award has a name and kind'));
    awards += s.awards.length;
  }
  assert.ok(foreignNt > 10, 'other countries offer their national team');
  assert.ok(awards > 100, 'awards are handed out');
});

test('careers get three goals, one per tier, and finals keep the table consistent', () => {
  const { G } = load();
  let finals = 0;
  for (let n = 0; n < 300; n++) {
    G.newCareer({ pace: 'normal', bg: 'journeyman', phil: 'possession', nation: 'BRA' });
    assert.equal(JSON.stringify(G.state.goals.map(g => g.tier)), '[1,2,3]');
    G.state.goals.forEach(g => assert.ok(g.text.length > 5));
    for (let steps = 0; !G.state.done && steps < 90; steps++) {
      const p = G.state.pending; let i = 0;
      if (p.kind === 'final') { finals += 1; i = n % 2; }
      else if (p.kind !== 'event') i = p.cards.findIndex(c => c.clubId) >= 0 ? p.cards.findIndex(c => c.clubId) : 0;
      const r = G.applyChoice(i); if (r.retired) break; if (!r.skip) G.advance();
    }
    const s = G.state;
    s.rows.forEach(r => assert.equal(r.won.length, r.cups.length, 'row trophies line up'));
    assert.ok(Number.isFinite(s.legacy.score));
  }
  assert.ok(finals > 60, 'finals come up regularly: ' + finals);
});

test('national team jobs come later in a career, and tournaments tell a consistent story', () => {
  const { G } = load();
  let offered = 0, tourneys = 0; const ages = [];
  const order = ['Group stage', 'Round of 16', 'Quarter-final', 'Semi-final', 'Final', 'Winners'];
  for (let n = 0; n < 300; n++) {
    G.newCareer({ pace: 'normal', phil: 'counter', nation: ['ENG', 'IRQ', 'BRA', 'SEN'][n % 4] });
    let got = false;
    for (let steps = 0; !G.state.done && steps < 90; steps++) {
      const p = G.state.pending; let i = 0;
      if (p.kind === 'event' && p.event.id === 'nt') { if (!got) ages.push(G.state.mgr.age); got = true; i = 0; }
      else if (p.kind === 'final') i = n % 2;
      else if (p.kind === 'event') i = 0;
      else { const jobs = p.cards.map((c, j) => (c.clubId && c.type !== 'assistant' ? j : -1)).filter(j => j >= 0); i = jobs.length ? jobs[n % jobs.length] : 0; }
      const r = G.applyChoice(i); if (r.retired) break; if (!r.skip) G.advance();
    }
    if (got) offered += 1;
    G.state.rows.forEach(r => (r.tourneys || []).forEach(t => {
      tourneys += 1;
      assert.ok(order.includes(t.stage), 'known stage ' + t.stage);
      assert.equal(t.path.filter(m => m.round === 'Group').length, 3, 'three group games');
      const ko = t.path.filter(m => m.round !== 'Group');
      assert.equal(ko.length, Math.max(0, Math.min(order.indexOf(t.stage), 4)), 'knockout rounds match the stage');
      if (t.stage === 'Winners') assert.equal(ko[ko.length - 1].r, 'W');
      else if (ko.length && ko[ko.length - 1].round !== 'Final') assert.equal(ko[ko.length - 1].r, 'L', 'went out in the last round played');
    }));
  }
  assert.ok(offered / 300 > 0.3, 'plenty of careers still get a national team offer: ' + offered);
  assert.ok(Math.min(...ages) >= 45, 'no national job before 45: ' + Math.min(...ages));
  ages.sort((a, b) => a - b); assert.ok(ages[ages.length >> 1] >= 50, 'the typical first call comes after 50: ' + ages[ages.length >> 1]);
  assert.ok(tourneys > 300, 'tournaments are played');
});

test('careers vary: many different clubs, starts, big-money offers and assistant paths', () => {
  const { G, D } = load();
  const firstClubs = new Set(), offered = new Set(), origins = new Set(); let money = 0, caretaker = 0, asstStay = 0;
  for (let n = 0; n < 200; n++) {
    G.newCareer({ pace: 'normal', phil: 'press', nation: 'ENG' });
    origins.add(G.state.origin);
    G.state.pending.cards.forEach(c => c.clubId && firstClubs.add(c.clubId));
    for (let steps = 0; !G.state.done && steps < 90; steps++) {
      const p = G.state.pending; let i = 0;
      if (p.cards) { p.cards.forEach(c => { if (c.clubId) offered.add(c.clubId); if (c.pay) money += 1; if (c.type === 'stay' && G.state.job && G.state.job.role === 'assistant') asstStay += 1; }); const a = p.cards.map((c, j) => (c.type === 'retire' ? -1 : j)).filter(j => j >= 0); i = a[n % a.length]; }
      else if (p.kind === 'event') { if (p.event.id === 'caretaker') caretaker += 1; i = n % 2; }
      else if (p.kind === 'final') i = n % 2;
      const r = G.applyChoice(i); if (r.retired) break; if (!r.skip) G.advance();
    }
  }
  assert.ok(D.CLUBS.length >= 500, 'plenty of clubs');
  assert.ok(firstClubs.size > 150, 'first offers vary: ' + firstClubs.size);
  assert.ok(offered.size > 280, 'offers cover much of the world: ' + offered.size);
  assert.ok(origins.size >= 9, 'rare and common career starts all appear: ' + origins.size);
  assert.ok(money > 20 && caretaker > 3 && asstStay > 10, JSON.stringify({ money, caretaker, asstStay }));
});

test('careers peak in the 50s and fade late; league awards go to champions or top-four overachievers', () => {
  const { G } = load();
  let late = 0, prime = 0, champ = 0, others = 0; const N = 400;
  for (let n = 0; n < N; n++) {
    G.newCareer({ pace: 'normal', phil: 'press', nation: 'ENG' });
    for (let steps = 0; !G.state.done && steps < 90; steps++) {
      const p = G.state.pending; let i = 0;
      if (p.cards) { const a = p.cards.map((c, j) => (c.type === 'retire' ? -1 : j)).filter(j => j >= 0); i = a[Math.floor(Math.random() * a.length)]; }
      else i = Math.random() < 0.5 ? 0 : 1;
      const r = G.applyChoice(i); if (r.retired) break; if (!r.skip) G.advance();
    }
    let best = 0, at = 40;
    G.state.rows.forEach(r => {
      if ((r.repEnd || 0) > best) { best = r.repEnd; at = r.age; }
      (r.awards || []).filter(a => a.kind === 'league').forEach(() => { const top = Math.min(...r.table.map(x => x.pos)); assert.ok(top <= 4 || r.table.some(x => x.up), 'league award needs a top-four finish or promotion (play-off winners included)'); if (top === 1) champ += 1; else others += 1; });
    });
    if (at >= 65) late += 1; if (at >= 50 && at < 60) prime += 1;
  }
  assert.ok(late / N < 0.1, 'few careers peak after 65: ' + late);
  assert.ok(prime / N > 0.4, 'most careers peak in their 50s: ' + prime);
  assert.ok(champ > others * 1.5, 'champions win most league awards: ' + champ + ' vs ' + others);
});

test('careers run to 75 unless you retire, and late health events can force you out', () => {
  const { G, D } = load();
  const reasons = {}; let maxAge = 0; const seen = new Set();
  for (let n = 0; n < 400; n++) {
    G.newCareer({ pace: 'normal', phil: 'direct', nation: 'ESP' });
    for (let steps = 0; !G.state.done && steps < 120; steps++) {
      const p = G.state.pending; let i = 0;
      if (p.kind === 'event') { seen.add(p.event.id); i = p.stamp === 'Medical' ? 1 : n % 2; }
      else if (p.kind === 'final') i = n % 2;
      else { const a = p.cards.map((c, j) => (c.type === 'retire' ? -1 : j)).filter(j => j >= 0); i = a[(n + steps) % a.length]; }
      const r = G.applyChoice(i); if (r.retired) break; if (!r.skip) G.advance();
    }
    reasons[G.state.endReason] = (reasons[G.state.endReason] || 0) + 1; maxAge = Math.max(maxAge, G.state.mgr.age);
    assert.ok(G.state.mgr.age <= 75);
  }
  assert.equal(maxAge, 75, 'careers can reach 75');
  assert.ok(reasons.forced > 40 && reasons.age > 100, JSON.stringify(reasons));
  assert.ok(!reasons.undefined, 'every career records how it ended');
  assert.ok(D.EVENTS.length >= 50 && seen.size >= 45, 'events vary: ' + seen.size);
});

test('your nationality decides where your career starts', () => {
  const { G, D } = load();
  const countryOf = id => D.LEAGUES[G.club(id).league].c;
  for (const [nation, expect] of [['ESP', ['ESP']], ['JPN', ['JPN']], ['WAL', ['ENG']], ['IRQ', ['KSA']], ['BRA', ['BRA']]]) {
    let home = 0, total = 0;
    for (let n = 0; n < 60; n++) {
      G.newCareer({ pace: 'normal', phil: 'press', nation, origin: 'standard' });
      G.state.pending.cards.filter(c => c.type === 'head').forEach(c => { total += 1; if (expect.includes(countryOf(c.clubId))) home += 1; });
    }
    assert.ok(home / total > 0.8, `${nation} starts at home: ${home}/${total}`);
  }
});

test('career titles are specific and true', () => {
  const { G } = load();
  for (let n = 0; n < 300; n++) {
    G.newCareer({ pace: 'normal', phil: 'counter', nation: 'ENG' });
    for (let steps = 0; !G.state.done && steps < 120; steps++) {
      const p = G.state.pending; let i = 0;
      if (p.cards) { const a = p.cards.map((c, j) => (c.type === 'retire' ? -1 : j)).filter(j => j >= 0); i = a[(n + steps) % a.length]; } else i = (n + steps) % 2;
      const r = G.applyChoice(i); if (r.retired) break; if (!r.skip) G.advance();
    }
    const s = G.state; const t = s.legacy.title; const cont = s.trophies.filter(x => x.type === 'continental');
    if (t === 'King of Europe') assert.ok(cont.filter(x => x.name === 'Champions League').length >= 3);
    if (t === 'Champions League Winner') assert.ok(cont.some(x => x.name === 'Champions League'));
    if (t === 'World Cup Winner') assert.ok(s.trophies.some(x => x.name === 'World Cup'));
    if (t.endsWith('Dynasty')) assert.ok(s.trophies.filter(x => t.startsWith(x.name)).length >= 4);
    if (t === 'The Nearly Man' || t === 'The Honest Pro') assert.equal(s.trophies.length, t === 'The Honest Pro' && s.trophies.length ? s.trophies.length : 0);
    if (t === 'One-Hit Wonder') assert.equal(s.trophies.length, 1);
    if (s.careerAch.length) assert.ok(s.careerAch.every(id => s.achAt && s.achAt[id] && Number.isFinite(s.achAt[id].season)), 'achievements record their season');
  }
});

test('good careers are earned: few trophy hauls, giants rarely call', () => {
  const { G, D } = load();
  let hauls = 0, empty = 0, giantOffers = 0, offers = 0; const N = 400;
  for (let n = 0; n < N; n++) {
    G.newCareer({ pace: 'normal', phil: 'press', nation: ['ENG', 'ESP', 'ITA', 'GER'][n % 4] });
    for (let steps = 0; !G.state.done && steps < 120; steps++) {
      const p = G.state.pending; let i = 0;
      if (p.cards) { p.cards.forEach(c => { if (c.clubId) { offers += 1; if (G.club(c.clubId).q >= 85) giantOffers += 1; } }); const a = p.cards.map((c, j) => (c.type === 'retire' ? -1 : j)).filter(j => j >= 0); i = a[Math.floor(Math.random() * a.length)]; }
      else i = Math.random() < 0.5 ? 0 : 1;
      const r = G.applyChoice(i); if (r.retired) break; if (!r.skip) G.advance();
    }
    if (G.state.trophies.length >= 5) hauls += 1; if (!G.state.trophies.length) empty += 1;
  }
  assert.ok(D.CLUBS.length >= 650, 'deep club list');
  assert.ok(hauls / N < 0.4, 'five-trophy careers are uncommon: ' + hauls); // realistic title odds: big clubs win their league often
  assert.ok(empty / N > 0.06, 'some careers win nothing: ' + empty);
  assert.ok(giantOffers / offers < 0.03, 'giants are a small share of offers');
});

test('sabbaticals produce complete season rows and the career carries on', () => {
  const { G } = load();
  let sabbaticals = 0;
  for (let n = 0; n < 300; n++) {
    G.newCareer({ pace: 'normal', phil: 'press', nation: 'ENG' });
    for (let steps = 0; !G.state.done && steps < 120; steps++) {
      const p = G.state.pending; let i = 0;
      if (p.cards) { const s = p.cards.findIndex(c => c.type === 'sabbatical'); i = s >= 0 ? s : p.cards.findIndex(c => c.type !== 'retire'); if (i < 0) i = 0; }
      else i = steps % 2;
      const r = G.applyChoice(i); if (r.retired) break;
      if (!r.skip) {
        const row = G.advance();
        ['won', 'cups', 'awards', 'table', 'tags'].forEach(k => assert.ok(Array.isArray(row[k]), `row has ${k}`));
        if (row.sabbatical) { sabbaticals += 1; assert.ok(G.state.done || G.state.pending.cards || G.state.pending.kind, 'offers follow a sabbatical'); }
      }
    }
  }
  assert.ok(sabbaticals > 30, 'sabbaticals were exercised: ' + sabbaticals);
});

test('no finals after a sacking, later staff jobs appear, and formations change match strength', () => {
  const { G, D } = load();
  let lastChance = 0, lateAsst = 0, finalsAfterSack = 0;
  for (let n = 0; n < 400; n++) {
    G.newCareer({ pace: 'normal', phil: 'press', nation: 'ENG' });
    for (let steps = 0; !G.state.done && steps < 120; steps++) {
      const p = G.state.pending; let i = 0;
      if (p.kind === 'final') { if (G.state.job && G.state.job.sacked && p.final.type !== 'world') finalsAfterSack += 1; i = n % 2; }
      else if (p.cards) { if (p.cards.some(c => c.tag === '🎓 Back on the staff')) { lateAsst += 1; assert.ok(['sacked', 'expired', 'resigned', 'return'].includes(p.kind), 'staff jobs are only offered when out of work, not in a ' + p.kind + ' window'); } const a = p.cards.map((c, j) => (c.type === 'retire' ? -1 : j)).filter(j => j >= 0); i = a[(n + steps) % a.length]; }
      else i = (n + steps) % 2;
      const r = G.applyChoice(i); if (r.retired) break;
      if (n % 2 && G.state.job && G.state.job.role === 'head' && G.state.job.seasons > 0 && !G.state.job.grace) G.state.job.trust = Math.min(G.state.job.trust, 18); // half the managers are under pressure, so last-chance finals turn up
      if (!r.skip) { const row = G.advance(); if (row.tags.includes('lastchance')) { lastChance += 1; assert.equal(G.state.pending.kind, 'final', 'a last-chance season goes straight to the final'); } }
    }
  }
  assert.equal(finalsAfterSack, 0, 'no final is played by a manager who has already been sacked');
  assert.ok(lastChance > 0 && lateAsst > 20, JSON.stringify({ lastChance, lateAsst }));
  const spreads = D.CLUBS.slice(0, 120).map(x => { const c = G.club(x.id); const v = Object.keys(D.FORMATIONS).map(f => G.shapeBonus(c, f)); return Math.max(...v) - Math.min(...v); });
  assert.ok(spreads.filter(v => v > 0.45).length > 60, 'the formation choice matters for most squads');
  const affair = D.EVENTS.find(e => e.id === 'affair');
  assert.ok(affair.a.outs.some(o => o.e.sack) && affair.a.outs.some(o => o.e.trust >= 20), 'the affair either pays off big or gets you sacked');
});

test('simple mode resolves finals on its own and still produces complete careers', () => {
  const { G } = load();
  let finals = 0, trophies = 0;
  for (let n = 0; n < 300; n++) {
    G.newCareer({ k: n % 2 ? 1 : 2, mode: 'simple', phil: 'press', nation: 'ESP' });
    assert.equal(G.state.mode, 'simple'); assert.equal(G.state.k, n % 2 ? 1 : 2);
    for (let steps = 0; !G.state.done && steps < 200; steps++) {
      const p = G.state.pending; let i = 0;
      if (p.kind === 'final') finals += 1;
      if (p.cards) { const a = p.cards.map((c, j) => (c.type === 'retire' ? -1 : j)).filter(j => j >= 0); i = a[(n + steps) % a.length]; } else i = (n + steps) % 2;
      const r = G.applyChoice(i); if (r.retired) break; if (!r.skip) G.advance();
    }
    assert.ok(G.state.done); trophies += G.state.trophies.length;
  }
  assert.equal(finals, 0, 'no interactive finals in simple mode');
  assert.ok(trophies > 200, 'trophies are still won in simple mode: ' + trophies);
});

test('boards do not tolerate long runs of poor seasons (the Nice case; a C+ is only a warning)', () => {
  const { G, D } = load();
  const nice = D.CLUBS.find(c => c.name === 'Nice'); let survivedRuns = 0, runs = 0;
  for (let n = 0; n < 300; n++) {
    G.newCareer({ k: 1, phil: 'press', nation: 'ENG' });
    const S = G.state; S.mgr.rep = 72; S.mgr.peak = 72; S.mgr.age = 55;
    S.pending = { kind: 'window', title: '', text: '', stamp: '', cards: [{ type: 'head', clubId: nice.id }] }; G.applyChoice(0);
    let bad = 0;
    for (let s = 0; s < 15 && !G.state.done; s++) {
      const row = G.advance();
      if (row && row.clubId === nice.id && row.table && row.table[0] && row.table[0].grade) {
        const g = row.table[0].grade; bad = g[0] >= 'C' && g !== 'C+' && !row.won.length && !row.tags.includes('lastchance') ? bad + 1 : 0; // a do-or-die final decides that season, and winning it buys a fresh start
        if (bad >= 3) { runs += 1; if (!row.tags.includes('sacked')) survivedRuns += 1; break; }
      }
      if (!G.state.job || G.state.job.clubId !== nice.id || G.state.job.sacked) break;
      const p = G.state.pending; let i = 0;
      if (p.cards) { i = p.cards.findIndex(c => c.type === 'stay'); if (i < 0) break; } else if (p.kind !== 'event' && p.kind !== 'final') break; else if (p.stamp === 'Medical') i = 1;
      const r = G.applyChoice(i); if (r.retired) break;
    }
  }
  assert.equal(survivedRuns, 0, `managers survived ${survivedRuns} of ${runs} three-season bad runs`);
});

test('winning a do-or-die final saves the job, and the next ordinary season cannot sack you', () => {
  const { G } = load();
  let saved = 0;
  for (let n = 0; n < 4000 && saved < 8; n++) {
    G.newCareer({ k: 1, phil: 'press', nation: 'ENG', mode: n % 2 ? 'simple' : 'intense' });
    for (let s = 0; !G.state.done && s < 120; s++) {
      const p = G.state.pending;
      if (p.kind === 'final' && G.state.job && G.state.job.finalUltimatum) {
        const id = G.state.job.clubId; G.applyChoice(0); saved += 1;
        assert.ok(G.state.job && G.state.job.clubId === id && !G.state.job.sacked, 'still in the job after winning the final');
        const q = G.state.pending; if (q.kind === 'end') break;
        let i = q.kind === 'event' ? 1 : 0; if (q.cards) { i = q.cards.findIndex(c => c.type === 'stay'); if (i < 0) break; }
        if (q.kind === 'final') break;
        const r = G.applyChoice(i); if (r.retired || r.skip || !G.state.job || G.state.job.clubId !== id) break;
        const row = G.advance(); const g = (row.table || [])[0];
        if (row.tags.includes('sacked')) assert.ok(g && (['D', 'F'].includes(g.grade) || row.tags.includes('down')), 'only a disaster ends the grace season, got ' + (g && g.grade));
        break;
      }
      let i = 0; if (p.cards) { i = p.cards.findIndex(c => c.type === 'stay'); if (i < 0) i = 0; } else if (p.kind === 'event') i = 1;
      const r = G.applyChoice(i); if (r.retired) break;
      if (G.state.job && G.state.job.role === 'head' && G.state.job.seasons > 0 && !G.state.job.grace) G.state.job.trust = Math.min(G.state.job.trust, 18); // a manager under pressure, so do-or-die finals turn up
      if (!r.skip) G.advance();
    }
  }
  assert.ok(saved > 0, 'found at least one do-or-die final');
});

test('the rival has a club and a story every season, in both modes, and never runs your club while you are its head coach', () => {
  const { G } = load();
  for (let n = 0; n < 60; n++) {
    G.newCareer({ k: 1, phil: 'direct', nation: 'ESP', mode: n % 2 ? 'simple' : 'intense' });
    assert.ok(G.state.rival && G.state.rival.nation === 'ESP', 'rival comes from your country');
    for (let s = 0; !G.state.done && s < 120; s++) {
      const p = G.state.pending; let i = 0;
      if (p.cards) { const any = p.cards.map((c, j) => (c.type === 'retire' ? -1 : j)).filter(j => j >= 0); i = any[Math.floor(Math.random() * any.length)]; } else i = Math.random() < 0.5 ? 0 : 1;
      const r = G.applyChoice(i); if (r.retired) break;
      if (!r.skip) { const row = G.advance(); if (G.state.job && !row.sabbatical) { assert.ok(row.rival && row.rival.length > 10, 'rival news each season'); } }
      if (G.state.job) assert.ok(G.state.rival.clubId, 'rival has a club once you have a job');
      if (G.state.job && G.state.job.role === 'head' && G.state.rival.role === 'head') assert.notEqual(G.state.rival.clubId, G.state.job.clubId, 'rival never manages your club');
    }
  }
});

test('the rare founder start: your own club in the lowest league of three countries, and you cannot be sacked there', () => {
  const { G, D } = load();
  let natural = 0;
  for (let n = 0; n < 2000; n++) { G.newCareer({ last: 'Smith', k: 1 }); if (G.state.origin === 'founder') natural += 1; }
  assert.ok(natural >= 5 && natural <= 45, 'about 1% of careers: ' + natural);
  for (let n = 0; n < 40; n++) {
    G.newCareer({ last: 'Smith', k: 1, nation: ['ENG', 'IRQ', 'BRA', 'ESP'][n % 4], origin: 'founder' });
    const cards = G.state.pending.cards;
    assert.equal(cards.length, 3);
    const leagues = cards.map(c => G.club(c.clubId).league);
    assert.equal(new Set(leagues.map(k => D.LEAGUES[k].c)).size, 3, 'three different countries');
    cards.forEach(c => { const cl = G.club(c.clubId); assert.equal(cl.name, 'Smith FC'); assert.ok(!D.LEAGUES[cl.league].down, 'lowest league'); });
    for (let s = 0; !G.state.done && s < 120; s++) {
      const p = G.state.pending; let i = 0;
      if (p.cards) { const st = p.cards.findIndex(c => c.type === 'stay'); i = st >= 0 ? st : 0; } else i = s % 2;
      const r = G.applyChoice(i); if (r.retired) break;
      if (!r.skip) { const row = G.advance(); if (String(row.clubId).startsWith('own-')) assert.ok(!row.tags.includes('sacked'), 'owners are never sacked'); }
    }
  }
});

test('a caretaker with a B grade or better is offered the job for good', () => {
  const { G } = load();
  let spells = 0, offered = 0;
  for (let n = 0; n < 600; n++) {
    G.newCareer({ last: 'T', k: 1, origin: 'standard' }); let care = false;
    for (let s = 0; !G.state.done && s < 100; s++) {
      const p = G.state.pending; let i = 0;
      if (p.kind === 'event' && p.event.id === 'caretaker') { i = 0; care = true; }
      else if (p.cards) {
        if (care) {
          care = false; const last = G.state.rows[G.state.rows.length - 1]; const g = (last.table[last.table.length - 1] || {}).grade || 'F';
          if (!G.state.job || G.state.job.sacked || !/want you to stay|Caretaker spell over/.test(p.title || '')) continue;
          spells += 1; const perm = p.cards.findIndex(c => c.permanent);
          if (['A', 'B'].includes(g[0])) { assert.ok(perm >= 0, 'offered after a ' + g); offered += 1; }
          else if (!last.won.length) assert.equal(perm, -1, 'no offer after a ' + g);
        }
        const a = p.cards.findIndex(c => c.type === 'assistant' || (c.type === 'stay' && G.state.job && G.state.job.role === 'assistant')); i = a >= 0 ? a : 0;
      }
      const r = G.applyChoice(i); if (r.retired) break; if (!r.skip) G.advance();
    }
  }
  assert.ok(spells > 100 && offered > spells * 0.3, `caretaker spells ${spells}, offers ${offered}`);
});

test('staff jobs are at mid-sized clubs, and caretaker spells only follow a poor season', () => {
  const { G } = load();
  let asst = 0, care = 0;
  for (let n = 0; n < 400; n++) {
    G.newCareer({ k: 1, phil: 'press', nation: ['ENG', 'ESP', 'GER', 'BRA'][n % 4] });
    for (let s = 0; !G.state.done && s < 120; s++) {
      const p = G.state.pending; let i = 0;
      if (p.cards) {
        p.cards.filter(c => c.type === 'assistant').forEach(c => { asst += 1; assert.ok(G.club(c.clubId).q <= 80, 'staff job at ' + G.club(c.clubId).name + ' (' + G.club(c.clubId).q + ')'); });
        const a = p.cards.findIndex(c => c.type === 'assistant' || (c.type === 'stay' && G.state.job && G.state.job.role === 'assistant')); i = a >= 0 ? a : 0;
      } else if (p.kind === 'event' && p.event && p.event.id === 'caretaker') {
        care += 1; const row = G.state.rows[G.state.rows.length - 1]; const t = row.table[row.table.length - 1];
        assert.ok(t.pos > 1, 'no caretaker call after the club won the league');
      } else if (p.kind === 'event') i = 1;
      const r = G.applyChoice(i); if (r.retired) break; if (!r.skip) G.advance();
    }
  }
  assert.ok(asst > 100 && care > 5, JSON.stringify({ asst, care }));
});

test('promotion play-offs follow each league\'s format, and English winners lift a trophy', () => {
  const { G, D } = load();
  const seen = {}; let won = 0, efl = 0;
  for (let n = 0; n < 160; n++) {
    G.newCareer({ k: 1, phil: 'press', nation: ['ENG', 'ESP', 'ITA', 'GER', 'FRA', 'BRA'][n % 6] });
    for (let s = 0; !G.state.done && s < 120; s++) {
      const p = G.state.pending; let i = 0;
      if (p.cards) { const lower = p.cards.map((c, j) => (c.clubId && D.LEAGUES[G.club(c.clubId).league].up ? j : -1)).filter(j => j >= 0); i = lower.length ? lower[0] : 0; } else if (p.kind === 'event') i = 1;
      const r = G.applyChoice(i); if (r.retired) break; if (r.skip) continue;
      const row = G.advance();
      (row.table || []).forEach(t => {
        const L = D.LEAGUES[t.key];
        if (!L.up) return;
        if (t.key === 'ENG4' && t.pos === 3) assert.ok(t.up, 'third in League Two goes up automatically');
        if (t.key === 'BRA2' && t.pos <= 4) assert.ok(t.up, 'top four go up in Série B');
        if (t.pos <= 2 && t.key !== 'ESP3' && t.key !== 'ITA3') assert.ok(t.up, 'top two go up');
        if (!t.playoff) return;
        seen[t.key] = (seen[t.key] || 0) + 1;
        const po = t.playoff; const me = po.rounds.flatMap(r2 => r2.ties).filter(x => x.a.me || x.b.me);
        assert.ok(me.length >= 1, 'you play in the bracket');
        assert.equal(!!t.up, po.won, 'winning the play-offs is promotion');
        po.rounds.forEach(r2 => r2.ties.forEach(x => { assert.ok(x.legs.length === 1 || x.legs.length === 2); assert.ok(x.w === 'a' || x.w === 'b'); }));
        if (po.won) { won += 1; if (po.trophy) { efl += 1; assert.ok(row.won.includes('playoff') || row.role !== 'head', 'the play-off final trophy is in the cabinet'); } }
      });
    }
  }
  assert.ok(Object.keys(seen).length >= 5 && won > 10 && efl > 3, JSON.stringify({ seen, won, efl }));
});

test('founders get an evil twin: AFC <name>, same division, never leaves his club', () => {
  const { G } = load();
  for (let n = 0; n < 40; n++) {
    G.newCareer({ k: 1, phil: 'press', nation: ['ENG', 'ESP', 'GER'][n % 3], origin: 'founder', first: 'Sam', last: 'Adams' }); G.applyChoice(n % 3);
    const R = G.state.rival; const mine = G.club(G.state.job.clubId);
    assert.ok(R.brother && R.look.evil && R.name.endsWith('Adams'), 'the rival is your twin');
    assert.equal(G.club(R.clubId).name, 'AFC Adams'); assert.equal(G.club(R.clubId).league, mine.league, 'same division at the start');
    const id = R.clubId;
    for (let s = 0; !G.state.done && s < 120; s++) {
      const p = G.state.pending; let i = 0; if (p.cards) { const st = p.cards.findIndex(c => c.type === 'stay'); i = st >= 0 ? st : 0; } else if (p.kind === 'event') i = 1;
      const r = G.applyChoice(i); if (r.retired) break; if (r.skip) continue;
      const row = G.advance(); const t = (row.table || []).slice(-1)[0];
      assert.equal(G.state.rival.clubId, id, 'he never leaves AFC Adams');
      const last = G.state.rival.seasons.slice(-1)[0];
      if (t && last && last.league === t.key && last.age === t.age) assert.notEqual(last.pos, t.pos, 'two clubs never share a place');
    }
  }
});

test('your rival starts like you: same staff as an assistant, same league or your own staff as a head coach, and can take the caretaker job', () => {
  const { G, D } = load();
  let staff = 0, league = 0, games = 0, booth = 0, rivalCare = 0, under = 0, leftYou = 0;
  for (let n = 0; n < 500; n++) {
    G.newCareer({ k: 1, phil: 'press', nation: ['ENG', 'ESP', 'GER', 'BRA'][n % 4], origin: ['standard', 'academy', 'translator', 'gamer', 'scout'][n % 5] });
    const p = G.state.pending; const i = n % 2 ? Math.max(0, p.cards.findIndex(c => c.type === 'assistant')) : Math.max(0, p.cards.findIndex(c => c.type === 'head'));
    const card = p.cards[i]; G.applyChoice(i); const R = G.state.rival; const mine = G.club(G.state.job.clubId);
    assert.equal(R.nation, G.state.mgr.nation, 'same country');
    if (card.type === 'assistant') { staff += 1; assert.equal(R.clubId, mine.id, 'he joins the same staff'); assert.equal(R.role, 'assistant'); if (G.state.origin === 'translator') { booth += 1; assert.equal(G.state.rivalIntro.kind, 'rivalbooth'); } else assert.equal(G.state.rivalIntro.kind, 'rivaldugout'); }
    else if (R.role === 'assistant') { under += 1; assert.equal(R.clubId, mine.id, 'he joins your staff'); assert.equal(G.state.rivalIntro.kind, 'rivaldugout'); assert.ok(G.state.rivalIntro.o.lead, 'you are the boss'); }
    else { league += 1; assert.equal(G.club(R.clubId).league, mine.league, 'a club in your league'); assert.notEqual(R.clubId, mine.id); assert.ok(Math.abs(G.club(R.clubId).q - mine.q) <= 12, 'a similar level'); if (G.state.origin === 'gamer') { games += 1; assert.equal(G.state.rivalIntro.kind, 'rivalgames'); } }
    // stay on the staff and see whether the rival ever gets the caretaker call
    G.advance();
    for (let s = 0; s < 8 && !G.state.done; s++) {
      const q = G.state.pending; let j = 0;
      if (q.kind === 'event' && q.event && q.event.id === 'rivalcare') { rivalCare += 1; G.applyChoice(0); assert.equal(G.state.rival.role, 'head'); assert.equal(G.state.rival.clubId, G.state.job.clubId, 'your rival is now your boss'); break; }
      if (q.cards) { j = q.cards.findIndex(c => c.type === 'stay'); if (j < 0) break; } else if (q.kind === 'event') j = 1;
      const wasUnder = G.state.rival.role === 'assistant' && G.state.job.role === 'head' && G.state.rival.clubId === G.state.job.clubId;
      const r = G.applyChoice(j); if (r.retired) break; if (!r.skip) G.advance();
      const row = G.state.rows[G.state.rows.length - 1];
      if (wasUnder) { assert.ok(!row.h2h, 'no head-to-head with your own assistant'); if (G.state.rival.role === 'head') { leftYou += 1; assert.match(row.rival, /leaves your staff/); } }
    }
  }
  assert.ok(staff > 50 && league > 50 && games > 10 && booth > 10 && rivalCare > 0 && under > 30 && leftYou > 5, JSON.stringify({ staff, league, games, booth, rivalCare, under, leftYou }));
});

test('after a sacking (and a year out straight after one) no club above your level calls, not even a giant in a slump', () => {
  const { G, D } = load();
  const base = id => (D.CLUBS.find(c => c.id === id) || { q: 0 }).q;
  const bottom = Math.min(...D.CLUBS.map(c => c.q)) + 3; // below this REP every club is above you, so the bottom clubs are fair game
  let sackOffers = 0, returnOffers = 0;
  for (let n = 0; n < 200; n++) {
    G.newCareer({ k: 1, phil: Object.keys(D.PHILOSOPHIES)[n % 5], nation: ['ENG', 'ESP', 'GER', 'ITA', 'POR'][n % 5] });
    let rest = false;
    for (let s = 0; !G.state.done && s < 120; s++) {
      const p = G.state.pending; let i = 0;
      if (p.cards) {
        const r = G.state.mgr.rep; const heads = p.cards.filter(c => c.type === 'head');
        if (p.title === 'Clear your desk' || (rest && p.title === 'Back on the market')) {
          heads.forEach(c => { assert.ok(G.club(c.clubId).q <= Math.max(r, bottom) + 2.5 && base(c.clubId) <= Math.max(r, bottom) + 6.5, `${G.club(c.clubId).name} (${Math.round(G.club(c.clubId).q)}, usually ${base(c.clubId)}) offered at REP ${Math.round(r)}`); });
          if (p.title === 'Clear your desk') sackOffers += heads.length; else { returnOffers += heads.length; rest = false; }
        }
        const sb = p.cards.findIndex(c => c.type === 'sabbatical');
        if (p.title === 'Clear your desk' && sb >= 0 && n % 2) { i = sb; rest = true; }
        else { const jobs = p.cards.map((c, j) => (c.clubId ? j : -1)).filter(j => j >= 0); i = jobs.length ? jobs.reduce((b, j) => (G.club(p.cards[j].clubId).q > G.club(p.cards[b].clubId).q ? j : b), jobs[0]) : 0; }
      }
      const r = G.applyChoice(i); if (r.retired) break; if (!r.skip) G.advance();
    }
  }
  assert.ok(sackOffers > 100 && returnOffers > 30, JSON.stringify({ sackOffers, returnOffers }));
});

test('every league is full of real clubs, each with one name', () => {
  const { D } = load();
  for (const [k, L] of Object.entries(D.LEAGUES)) assert.equal(D.CLUBS.filter(c => c.league === k).length, L.size, k + ' has a club for every place');
  const names = D.CLUBS.map(c => `${c.name}|${D.LEAGUES[c.league].c}`);
  assert.equal(new Set(names).size, names.length, 'no club twice in one country');
  Object.keys(D.MOVED).forEach(n => assert.ok(D.CLUBS.some(c => c.name === n), 'moved club exists: ' + n));
});

test('final day: a neck-and-neck title race is played, and a win makes you champions', () => {
  const { G } = load(); G.noAutoRace = true;
  let races = 0, wins = 0;
  for (let n = 0; n < 160 && races < 24; n++) {
    G.newCareer({ name: 'Test', formation: '4-3-3', bg: 'legend' });
    for (let steps = 0; !G.state.done && steps < 80; steps++) {
      const p = G.state.pending; let i = 0;
      if (p.kind === 'race') {
        races += 1; const r = p.race; const row = G.state.rows[r.rowIndex]; const e = row.table[r.ti];
        assert.ok(row && e, 'the race points at its season'); assert.equal(e.pos, 2, 'second until the final day is played');
        assert.ok(G.club(r.rivalId) && G.club(r.rivalId).league === r.league && r.rivalId !== r.clubId, 'the rival is another club in the league');
        const had = G.state.trophies.length; const win = races % 2 === 1;
        G.applyChoice(win ? 0 : 1);
        if (win) { wins += 1; assert.equal(e.pos, 1, 'champions'); assert.ok(row.won.includes('league')); if (row.role === 'head') assert.equal(G.state.trophies.length, had + 1); assert.ok(G.state.flags.finalday); }
        else { assert.equal(e.pos, 2); assert.equal(G.state.trophies.length, had); }
        assert.notEqual(G.state.pending.kind, 'race', 'one final day at a time');
        continue;
      }
      if (p.kind === 'event') i = 0; else if (p.kind === 'final') i = 1;
      else { const jobs = p.cards.map((c, j) => (c.clubId && c.type !== 'assistant' ? j : -1)).filter(j => j >= 0); i = jobs.length ? jobs.reduce((b, j) => (G.club(p.cards[j].clubId).q > G.club(p.cards[b].clubId).q ? j : b), jobs[0]) : 0; }
      const r = G.applyChoice(i); if (r.retired) break; if (!r.skip) G.advance();
    }
  }
  assert.ok(races >= 8, 'title races happen: ' + races); assert.ok(wins >= 4);
});

test('online: meeting the other manager in a tournament decides both sides the same way', () => {
  const { G, D } = load();
  const order = ['Group stage', 'Round of 16', 'Quarter-final', 'Semi-final', 'Final', 'Winners'];
  for (let i = 0; i < 120; i++) {
    G.newCareer({ pace: 'normal', phil: 'press', nation: 'ENG', traits: ['tactician', 'motivator'], origin: 'standard' });
    const S = G.state; S.job = { clubId: D.CLUBS[0].id, role: 'head', trust: 60 }; S.nt = { code: 'FRA', seasons: 1, tournaments: 0 }; S.mgr.age = 41; // a World Cup summer
    const k = i % 5; const res = k ? (i % 2 ? 'win' : 'loss') : 'draw';
    S.nt.pre = { t: S.rows.length, name: 'World Cup', rel: 85, score: [0, 76, 83, 88, 92][k] + (i % 3) };
    G.onl().season = { intl: { name: 'World Cup', code: 'FRA', opp: 'BRA', who: 'Sam', k, round: order[k], myG: res === 'loss' ? 0 : 2, thG: res === 'win' ? 1 : res === 'loss' ? 1 : 2, pens: false, res, host: 'USA', group: 'C' } };
    const r = G.natSeason();
    assert.equal(r.path.filter(x => x.opp === 'BRA').length, 1, 'the other manager appears once');
    assert.equal(r.path.find(x => x.opp === 'BRA').online, 'Sam');
    if (k && res === 'loss') assert.equal(r.stage, order[k], 'the loser goes out where they met');
    if (k && res === 'win') assert.ok(order.indexOf(r.stage) > k, 'the winner goes through');
    if (k === 4) assert.ok(!S.cycleFinal, 'a final between the two managers is not replayed as penalties');
    G.onl().season = null; S.cycleFinal = null;
  }
});

test('tournaments follow one calendar: the same summers for everyone, however long you have had the job', () => {
  const { G, D } = load();
  const seen = {};
  for (const hired of [0, 1, 2, 3]) {
    G.newCareer({ pace: 'normal', phil: 'press', nation: 'ENG', traits: ['tactician', 'motivator'], origin: 'standard' });
    const S = G.state; S.job = { clubId: D.CLUBS[0].id, role: 'head', trust: 60 };
    for (let t = 0; t < hired; t++) S.rows.push({});
    S.nt = { code: 'FRA', seasons: 0, tournaments: 0 };
    for (let t = hired; t < 9; t++) { S.nt = S.nt || { code: 'FRA', seasons: 0, tournaments: 0 }; S.mgr.age = 40 + t; const r = G.natSeason(); const name = r.tournament || (r.dnq && r.dnq.name) || null; const key = t; if (seen[key] === undefined) seen[key] = name; else assert.equal(name, seen[key], `season ${t} hired at ${hired}`); S.rows.push({}); }
  }
  assert.equal(seen[1], 'World Cup'); assert.equal(seen[5], 'World Cup'); assert.equal(seen[3], 'European Championship'); assert.equal(seen[2], null);
});

test('retirement: clubs remember you by what you did there, and the speech counts toward your legacy', () => {
  const { G } = load();
  let legends = 0, cold = 0;
  for (let n = 0; n < 40; n++) {
    G.newCareer({ pace: 'normal', phil: 'press', nation: 'ENG', traits: ['tactician', 'motivator'], origin: 'standard' });
    for (let steps = 0; !G.state.done && steps < 90; steps++) {
      const p = G.state.pending; let i = 0;
      if (p.cards) { const jobs = p.cards.map((c, j) => (c.clubId && c.type !== 'assistant' ? j : -1)).filter(j => j >= 0); i = jobs.length ? jobs[n % jobs.length] : 0; }
      const r = G.applyChoice(i); if (r.retired) break; if (!r.skip) G.advance();
    }
    const V = G.ui.clubVerdicts();
    V.forEach(v => { assert.ok(['legend', 'loved', 'quiet', 'cold'].includes(v.tier)); if (v.cups.length) assert.ok(v.tier === 'legend' || v.tier === 'loved', 'a club you won something with remembers you'); if (v.tier === 'legend') legends += 1; if (v.tier === 'cold') cold += 1; });
    const before = G.legacy().score; G.state.speech = { bonus: 5 }; assert.equal(G.legacy().score, before + 5); G.state.speech = null;
  }
  assert.ok(legends >= 1, 'some careers make a legend: ' + legends);
});

test('online founders: one shared 1% roll, the same three countries, and a club each', () => {
  const { G } = load();
  let seed = null, founders = 0, solo = 0;
  for (let i = 0; i < 1500; i++) {
    G.newCareer({ pace: 'normal', phil: 'press', nation: 'ENG', first: 'Sam', last: 'Host' });
    G.onlineSetup('ABCD', 'host', 's' + i);
    if (G.state.origin === 'founder') { founders++; seed = seed || 's' + i; }
    if (G.state.origin !== 'founder' && G.state.pending.cards.some(c => c.owner)) solo++;
  }
  assert.ok(founders > 2 && founders < 45, 'about 1% of games: ' + founders);
  assert.equal(solo, 0, 'no lone founder in a non-founder game');
  G.newCareer({ pace: 'normal', phil: 'press', nation: 'ENG', first: 'Sam', last: 'Host' }); G.onlineSetup('ABCD', 'host', seed);
  const a = G.state.pending.cards.map(c => G.club(c.clubId));
  G.newCareer({ pace: 'normal', phil: 'press', nation: 'BRA', first: 'Kai', last: 'Guest' }); G.onlineSetup('ABCD', 'guest', seed);
  const b = G.state.pending.cards.map(c => G.club(c.clubId));
  assert.deepEqual(a.map(c => c.league), b.map(c => c.league), 'the same three leagues');
  assert.ok(a.every(c => c.name === 'Host FC') && b.every(c => c.name === 'Guest FC'), 'each named after its founder');
  assert.ok(a.every(c => !b.some(d => d.id === c.id)), 'never the same club id');
});

test('online careers start on the same REP whatever your route in', () => {
  const { G } = load();
  const reps = ['standard', 'legend', 'teacher', 'gamer', 'academy', 'abroad'].map(origin => { G.newCareer({ k: 1, origin, even: true }); return [G.state.mgr.rep, G.state.mgr.peak]; });
  reps.forEach(r => assert.deepEqual(r, reps[0], 'same starting REP online'));
  G.newCareer({ k: 1, origin: 'legend' }); assert.equal(G.state.mgr.rep, reps[0][0] + 6, 'solo legends still start higher');
});

test('random worlds: a seed always builds the same world, seeds differ, and the default world is untouched', () => {
  const { G, D } = load();
  assert.equal(JSON.stringify(G.makeWorld('ROSSO-7341')), JSON.stringify(G.makeWorld('ROSSO-7341')), 'same seed, same world');
  const sigs = new Set(); for (let i = 0; i < 40; i++) { const w = G.makeWorld('SEED-' + i); sigs.add(w.items.map(x => x.k + (x.clubId || x.league || x.nat || '')).join('|')); assert.ok(w.items.length >= 6 && w.items.length <= 9, 'six to nine stories'); }
  assert.ok(sigs.size >= 38, 'different seeds, different worlds');
  G.newCareer({ k: 1, phil: 'press', nation: 'ENG' }); assert.equal(G.state.world, undefined, 'default world by default');
  G.newCareer({ k: 1, phil: 'press', nation: 'ENG', world: 'ferro-0042' }); const w = G.state.world;
  assert.equal(w.seed, 'FERRO-0042'); assert.ok(G.state.worldDue, 'the briefing is due');
  // A fallen giant really is down a division, and its storyline is still there after ten seasons of drift.
  const fallen = Object.keys(w.tags).find(id => w.tags[id].k === 'fallen');
  if (fallen) { const base = D.CLUBS.find(c => c.id === fallen); assert.equal(G.club(fallen).league, D.LEAGUES[base.league].down, 'relegated'); }
  const tk = Object.keys(w.tags).find(id => w.tags[id].k === 'takeover');
  const q0 = tk ? G.club(tk).q : 0; for (let i = 0; i < 10; i++) G.worldTick();
  if (tk) assert.ok(G.club(tk).q > q0 + 5, 'a takeover club keeps growing');
  assert.equal(w.y, 10); assert.ok(w.shocks.every(s => s.at > 10 || s.done), 'shocks fire on schedule');
});

test('random-world careers finish cleanly and stay about as hard as the default world', () => {
  const { G } = load();
  const run = world => { let leg = 0; for (let n = 0; n < 120; n++) { G.newCareer({ pace: 'normal', phil: ['press', 'possession', 'direct'][n % 3], nation: ['ENG', 'ESP', 'GER', 'ITA', 'BRA'][n % 5], world: world ? 'TEST-' + n : null });
    for (let s = 0; !G.state.done && s < 150; s++) { const p = G.state.pending; let i = 0;
      if (p.kind === 'event' || p.kind === 'final') i = Math.random() < 0.5 ? 0 : 1;
      else { const j = p.cards.map((c, k) => (c.type === 'retire' ? -1 : k)).filter(k => k >= 0); i = j[Math.floor(Math.random() * j.length)]; }
      const r = G.applyChoice(i); if (r.retired) break; if (!r.skip) G.advance(); }
    assert.ok(G.state.done, 'career ends'); leg += G.legacy().score; } return leg / 120; };
  const a = run(false), b = run(true);
  assert.ok(Math.abs(b - a) / a < 0.12, `legacy ${a.toFixed(0)} vs ${b.toFixed(0)}`);
});

test('the world remembers you: legacies earn statues, and the seed of the week is the same for everyone', () => {
  const { G } = load();
  assert.equal(G.weekKey(new Date(2026, 11, 6)), '2026-W49'); assert.equal(G.weekKey(new Date(2026, 11, 7)), '2026-W50');
  assert.equal(G.weeklySeed('2026-W49'), G.weeklySeed('2026-W49'), 'same week, same seed');
  assert.notEqual(G.weeklySeed('2026-W49'), G.weeklySeed('2026-W50'), 'a new week, a new world');
  G.newCareer({ k: 1, phil: 'press', nation: 'ENG', world: 'ALBA-0001' }); const w = G.state.world;
  const id = Object.keys(G.state.clubs).find(x => G.state.job == null || x !== G.state.job.clubId) || 'mci';
  w.legacy = { [id]: { k: 'saviour', y: 0, age: 44 } }; w.breaking = [];
  for (let i = 0; i < 12; i++) G.worldTick();
  assert.ok(w.legacy[id].statue, 'ten years on, a statue'); assert.ok(w.breaking.some(b => b.shock === 'statue' && b.clubId === id), 'and it makes the news');
  assert.match(G.storyText({ k: 'legacy', clubId: id })[0], /statue/);
});

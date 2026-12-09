/* Breakthrough: the career and life around your big moments.
   Each week: plan training and your evening, answer your phone, then play your chances in the next match.
   The league runs as a real round-robin table using The Dugout's clubs, and the rest of the season is simulated. */
(function () {
  'use strict';
  const D = window.DUGOUT_DATA, M = window.Moments;
  M.retro = true; // the gritty look: soft low-res, inked players, weather by fixture
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  let rndSrc = Math.random;
  const rnd = () => rndSrc(), clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const pick = (a) => a[(rnd() * a.length) | 0];
  const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const poisson = (l) => { l = Math.max(0, l); let k = 0, p = Math.exp(-l), s = p; const u = rnd(); while (u > s && k < 30) { k++; p *= l / k; s += p; } return k; };
  const ordinal = (n) => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
  const money = (v) => { const a = Math.abs(v), s = v < 0 ? '−' : ''; return a >= 1e6 ? `${s}£${(a / 1e6).toFixed(a >= 1e7 ? 0 : 1)}m` : a >= 1e3 ? `${s}£${Math.round(a / 1e3)}k` : `${s}£${Math.round(a)}`; };
  const lum = (hex) => { const n = parseInt(hex.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
  const cdist = (a, b) => { const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16); return Math.hypot((x >> 16) - (y >> 16), ((x >> 8) & 255) - ((y >> 8) & 255), (x & 255) - (y & 255)); };
  const KEY = 'bt2:career', HOF = 'bt2:hof', PREFS = 'bt2:prefs';
  const START_YEAR = 2027;

  // ---------------- reference data ----------------
  const SKILLS = { finish: 'Finishing', volley: 'Volleys & headers', comp: 'Composure', power: 'Shot power', pace: 'Pace' };
  const SK_SHORT = { finish: 'FIN', volley: 'VOL', comp: 'CMP', power: 'POW', pace: 'PAC' };
  const POS = {
    ST: { name: 'Striker', w: { finish: 0.32, volley: 0.2, comp: 0.18, power: 0.15, pace: 0.15 }, n: 3.0, a: 0.1, types: { oneonone: 3, snap: 3, header: 3, volley: 2, freekick: 0.3 } },
    W: { name: 'Winger', w: { pace: 0.3, finish: 0.22, comp: 0.18, volley: 0.12, power: 0.18 }, n: 2.5, a: 0.22, types: { snap: 3, oneonone: 3, volley: 2, freekick: 1, header: 0.8 } },
    AM: { name: 'Attacking mid', w: { comp: 0.3, finish: 0.22, volley: 0.18, power: 0.15, pace: 0.15 }, n: 2.3, a: 0.26, types: { snap: 2.5, volley: 2, freekick: 2, oneonone: 2, header: 0.5 } },
    CM: { name: 'Central mid', w: { comp: 0.3, power: 0.25, volley: 0.15, finish: 0.15, pace: 0.15 }, n: 1.7, a: 0.16, types: { volley: 3, snap: 2, freekick: 2, header: 1, oneonone: 0.6 } },
  };
  const ROLES = { starter: { name: 'First choice', start: 0.9, sub: 0.9 }, rotation: { name: 'Rotation', start: 0.55, sub: 0.75 }, bench: { name: 'Squad player', start: 0.18, sub: 0.5 }, youth: { name: 'Academy', start: 0.06, sub: 0.3 } };
  const PACE = { monthly: { name: 'Monthly', note: 'Eight blocks a season. Plan each month, play its big match and any late cup ties; the rest is simulated.' }, full: { name: 'Every match', note: 'You play every league match. A long, detailed career.' } };
  // A season is played in blocks of fixtures. Monthly splits it into eight, weighted towards the busy winter.
  const MONTHS = [['August', 4], ['September', 4], ['October', 5], ['November', 5], ['Christmas', 6], ['January', 4], ['February and March', 6], ['The run-in', 4]];
  const CUP_ROUNDS = ['Third round', 'Fourth round', 'Fifth round', 'Quarter-final', 'Semi-final', 'Final'];
  const TRAINING = [
    { id: 'finish', name: 'Finishing drills', icon: 'FIN', skill: 'finish', cost: 12, text: 'Shots from every angle until dark.' },
    { id: 'volley', name: 'Volleys and headers', icon: 'VOL', skill: 'volley', cost: 12, text: 'Crosses, knock-downs and second balls.' },
    { id: 'power', name: 'Set pieces', icon: 'SET', skill: 'power', cost: 10, text: 'Free kicks, penalties and long range.' },
    { id: 'pace', name: 'Sprint work', icon: 'RUN', skill: 'pace', cost: 14, text: 'Hill runs and acceleration.' },
    { id: 'comp', name: 'Video and mindset', icon: 'VID', skill: 'comp', cost: 6, text: 'Study your finishes with the analysts.' },
    { id: 'rest', name: 'Recovery', icon: 'ICE', skill: null, cost: -16, text: 'Ice baths, massage and a light jog.' },
  ];
  const EVENING = [
    { id: 'home', name: 'Night in', icon: 'IN', text: 'Takeaway and a film.', e: { energy: 12, morale: 1 } },
    { id: 'out', name: 'Night out', icon: 'OUT', text: 'The lads are going into town.', e: { morale: 9, energy: -8 }, risk: true },
    { id: 'date', name: 'Date night', icon: 'DATE', text: 'Time with your partner.', need: 'partner', e: { rel: 12, morale: 4, money: -400 } },
    { id: 'content', name: 'Film content', icon: 'CAM', text: 'Videos for your socials.', e: { fame: 2, energy: -4 }, pay: true },
    { id: 'charity', name: 'Charity visit', icon: 'COM', text: 'The club\'s community work.', e: { fame: 2, morale: 4, mgr: 2 } },
    { id: 'gym', name: 'Extra gym', icon: 'GYM', text: 'More work on your strength.', e: { energy: -10 }, skill: 'power' },
    { id: 'film', name: 'Study opponents', icon: 'TAPE', text: 'Watch the next keeper\'s tendencies.', e: { mgr: 1, energy: -2 }, skill: 'comp' },
  ];
  const SHOP = [
    { id: 'car1', run: 25, cat: 'Cars', name: 'Used hatchback', price: 9000, perk: { morale: 0.3 }, note: 'Gets you to training.' },
    { id: 'car2', run: 150, cat: 'Cars', name: 'German saloon', price: 65000, perk: { morale: 0.6, fame: 0.05 }, note: 'Respectable.' },
    { id: 'car3', run: 900, cat: 'Cars', name: 'Italian supercar', price: 320000, perk: { morale: 1, fame: 0.15 }, note: 'Turns heads in the car park.' },
    { id: 'car4', run: 5000, cat: 'Cars', name: 'Hypercar', price: 2400000, perk: { morale: 1.4, fame: 0.3 }, note: 'There are only 300 in the world.' },
    { id: 'home1', run: 150, cat: 'Homes', name: 'City flat', price: 240000, perk: { energy: 1 }, note: 'Your own place at last.' },
    { id: 'home2', run: 600, cat: 'Homes', name: 'Family house', price: 900000, perk: { energy: 2, morale: 0.5, rel: 0.5 }, note: 'Room for a family.' },
    { id: 'home3', run: 4000, cat: 'Homes', name: 'Countryside mansion', price: 6500000, perk: { energy: 3, morale: 1, rel: 1 }, note: 'Gates, a lake and peace and quiet.' },
    { id: 'chef', run: 1500, cat: 'Lifestyle', name: 'Personal chef', price: 10000, perk: { energy: 2 }, note: 'Better recovery every week.' },
    { id: 'gym', run: 40, cat: 'Lifestyle', name: 'Home gym', price: 80000, perk: { train: 0.12 }, note: '+12% from training.' },
    { id: 'watch', run: 0, cat: 'Lifestyle', name: 'Swiss watch', price: 45000, perk: { fame: 0.08 }, note: 'Noticed by the press.' },
    { id: 'dog', run: 30, cat: 'Lifestyle', name: 'A dog', price: 1500, perk: { morale: 0.8 }, note: 'Always happy to see you.' },
    { id: 'jet', run: 30000, cat: 'Lifestyle', name: 'Private jet', price: 18000000, perk: { energy: 2, fame: 0.4 }, note: 'Away days in comfort.' },
  ];
  const PARTNERS = ['Ellie', 'Sophie', 'Amira', 'Chloe', 'Maya', 'Jess', 'Lara', 'Nadia', 'Isla', 'Zara', 'Grace', 'Leila'];
  const FIRST = ['Leo', 'Mason', 'Kai', 'Theo', 'Rafa', 'Nico', 'Jude', 'Ollie', 'Mateo', 'Luca', 'Ruben', 'Zaid', 'Omar', 'Elijah', 'Finn', 'Isaac', 'Alfie', 'Dani', 'Tomas', 'Yusuf', 'Ade', 'Callum', 'Jamal', 'Sami'];
  const LAST = ['Hart', 'Okafor', 'Silva', 'Rossi', 'Novak', 'Bennett', 'Mendes', 'Kane', 'Ward', 'Castro', 'Fischer', 'Adeyemi', 'Haddad', 'Moreau', 'Lindqvist', 'Diallo', 'Reyes', 'Walsh', 'Brennan', 'Costa', 'Yilmaz', 'Petrov', 'Byrne', 'Santos', 'Doyle', 'Mensah', 'Quinn', 'Varga', 'Ibarra', 'Kowalski'];
  const SKIN = ['#f1c7a8', '#e3b48e', '#d7a27c', '#b47b55', '#8a5636', '#5e3a24'];
  const HAIR = ['#1b1411', '#3b2516', '#6b4423', '#b07a3b', '#d9b26f', '#8d8d8d'];
  const BOOTS = ['#151515', '#f8fafc', '#facc15', '#22d3ee', '#f472b6', '#a3e635', '#ef4444'];
  const NAT_KIT = {
    ARG: ['#75aadb', '#ffffff'], FRA: ['#1e3a8a', '#ffffff'], ESP: ['#c60b1e', '#ffc400'], ENG: ['#ffffff', '#1e3a8a'], BRA: ['#fde047', '#16a34a'], POR: ['#991b1b', '#16a34a'],
    GER: ['#ffffff', '#111827'], NED: ['#f97316', '#ffffff'], BEL: ['#dc2626', '#facc15'], ITA: ['#1d4ed8', '#ffffff'], CRO: ['#ef4444', '#ffffff'], URU: ['#7dd3fc', '#111827'],
    COL: ['#facc15', '#1e3a8a'], MAR: ['#b91c1c', '#15803d'], USA: ['#ffffff', '#1e3a8a'], MEX: ['#15803d', '#ffffff'], JPN: ['#1e3a8a', '#ffffff'], SUI: ['#dc2626', '#ffffff'],
    DEN: ['#dc2626', '#ffffff'], SEN: ['#ffffff', '#15803d'], TUR: ['#dc2626', '#ffffff'], SCO: ['#1e3a8a', '#ffffff'], WAL: ['#dc2626', '#15803d'], IRL: ['#15803d', '#ffffff'],
    NGA: ['#16a34a', '#ffffff'], IRQ: ['#ffffff', '#15803d'], SWE: ['#facc15', '#1d4ed8'], POL: ['#ffffff', '#dc2626'], KOR: ['#dc2626', '#1e3a8a'], CAN: ['#dc2626', '#ffffff'],
  };
  const CUPS = { ENG: 'FA Cup', ESP: 'Copa del Rey', ITA: 'Coppa Italia', GER: 'DFB-Pokal', FRA: 'Coupe de France', POR: 'Taça de Portugal', NED: 'KNVB Cup', TUR: 'Turkish Cup', SCO: 'Scottish Cup', BEL: 'Belgian Cup', GRE: 'Greek Cup', USA: 'US Open Cup', BRA: 'Copa do Brasil', ARG: 'Copa Argentina', MEX: 'Copa MX', KSA: "King's Cup", JPN: "Emperor's Cup" };
  const CHANCE_DESC = {
    penalty: ['Penalty! Brought down in the box.', 'Handball! The referee points to the spot.'],
    volley: ['Half-cleared, and it drops for you on the edge of the box.', 'A deep cross floats over everyone towards you.'],
    snap: ['A quick lay-off rolls into your path. The defender is closing.', 'It breaks to you in the box. No time to think.'],
    oneonone: ['A through ball splits the defence. Just the keeper to beat.', 'You\'ve read the back-pass. You\'re clean through.'],
    freekick: ['Free kick, in range. You stand over it.', 'Fouled on the edge of the box. This one is yours.'],
    header: ['A whipped cross from the wing, and you\'re free in the box.', 'Corner swung in. You attack the near post.'],
  };

  // Phone messages: each choice lists its outcomes with printed odds.
  // Effects: energy, morale, mgr, fame, money, rel, skill{}, inj, pot, flag, partner, sponsor, end (relationship), engage, marry
  const INBOX = [
    { id: 'agent', from: 'Unknown number', when: (s) => s.fame >= 12 && !s.flags.agent, title: 'A super-agent calls', text: 'One of the biggest agents in the game wants to represent you. He promises bigger clubs and bigger wages.',
      a: { label: 'Sign with him', outs: [{ p: 0.65, e: { fame: 5, flag: 'agent' }, t: 'Big clubs start asking about you' }, { p: 0.35, e: { mgr: -6, flag: 'agent' }, t: 'The manager hears about it and isn\'t happy' }] },
      b: { label: 'Stay with your family adviser', outs: [{ p: 1, e: { morale: 4, mgr: 2 }, t: 'Loyalty noted' }] } },
    { id: 'tabloid', from: 'Club press office', when: (s) => s.fame >= 20, title: 'Tabloid sting', text: 'A reporter has photos of you at a party the night before training. The press office wants your call.',
      a: { label: 'Apologise publicly', outs: [{ p: 0.8, e: { fame: -2, mgr: 3 }, t: 'Story dies quickly' }, { p: 0.2, e: { fame: -5 }, t: 'It runs for a week anyway' }] },
      b: { label: 'Deny everything', outs: [{ p: 0.5, e: { fame: 3 }, t: 'It blows over' }, { p: 0.5, e: { fame: -6, mgr: -8 }, t: 'More photos come out' }] } },
    { id: 'birthday', from: 'Squad group chat', title: 'Teammate\'s birthday', text: 'The captain is having a big birthday do on Saturday night. You\'ve got a match on Sunday.',
      a: { label: 'Go, for an hour', outs: [{ p: 0.7, e: { morale: 8, mgr: 2 }, t: 'Good for the dressing room' }, { p: 0.3, e: { energy: -15, morale: 5 }, t: 'An hour turned into five' }] },
      b: { label: 'Send a gift and rest', outs: [{ p: 1, e: { energy: 6 }, t: 'Fresh for Sunday' }] } },
    { id: 'rival', from: 'Notifications', title: 'Rival striker mocks you', text: 'Your opposite number for the weekend has posted a clip of your last miss with a crying emoji.',
      a: { label: 'Bite back online', outs: [{ p: 0.55, e: { fame: 5, morale: 4 }, t: 'Goes viral, fans love it' }, { p: 0.45, e: { mgr: -5, money: -5000 }, t: 'Club fines you £5k' }] },
      b: { label: 'Let your feet talk', outs: [{ p: 1, e: { morale: 3, mgr: 2 }, t: 'The manager likes your attitude' }] } },
    { id: 'boots', from: 'Your agent', when: (s) => s.fame >= 18 && !s.sponsors.some((x) => x.id === 'boots'), title: 'Boot deal on the table', text: 'A sportswear brand wants you in their new boots. Bright colours, decent money.',
      a: { label: 'Sign it', outs: [{ p: 1, e: { sponsor: { id: 'boots', name: 'Boot deal', weekly: 'fame' }, boots: true }, t: 'Weekly payments start' }] },
      b: { label: 'Wait for a bigger offer', outs: [{ p: 0.5, e: { fame: 2 }, t: 'Holding out' }, { p: 0.5, e: {}, t: 'They sign someone else' }] } },
    { id: 'drink', from: 'Your agent', when: (s) => s.fame >= 40 && !s.sponsors.some((x) => x.id === 'drink'), title: 'Energy drink advert', text: 'A drinks brand wants you for a TV advert. The money is serious.',
      a: { label: 'Do the advert', outs: [{ p: 0.8, e: { sponsor: { id: 'drink', name: 'Drinks advert', weekly: 'fame2' }, fame: 4 }, t: 'You\'re on every bus stop' }, { p: 0.2, e: { sponsor: { id: 'drink', name: 'Drinks advert', weekly: 'fame2' }, fame: -2 }, t: 'The advert is mocked online' }] },
      b: { label: 'Not your thing', outs: [{ p: 1, e: { morale: 2 }, t: 'You stay focused' }] } },
    { id: 'outpos', from: 'The manager', when: (s) => s.role !== 'starter', title: 'Out of position', text: 'We\'re short on the wing this week. I want to try you out wide.',
      a: { label: 'Happy to help', outs: [{ p: 0.6, e: { mgr: 7 }, t: 'You impress in a new role' }, { p: 0.4, e: { mgr: 2, morale: -3 }, t: 'Tough afternoon, but he appreciates it' }] },
      b: { label: 'Ask to stay central', outs: [{ p: 0.5, e: { mgr: -4 }, t: 'He picks someone else' }, { p: 0.5, e: {}, t: 'He understands' }] } },
    { id: 'pens', from: 'Club captain', when: (s) => !s.flags.pens && s.role === 'starter', title: 'Penalty duties', text: 'You want the penalties. So does our top scorer. The captain asks you to sort it out.',
      a: { label: 'Demand them', outs: [{ p: 0.5, e: { flag: 'pens', morale: 3 }, t: 'You\'re on penalties now' }, { p: 0.5, e: { mgr: -5, morale: -4 }, t: 'Dressing-room row' }] },
      b: { label: 'Let him keep them', outs: [{ p: 1, e: { mgr: 3 }, t: 'Team player' }] } },
    { id: 'mentor', from: 'Club captain', when: (s) => s.p.age <= 22 && !s.flags.mentor, title: 'A veteran\'s offer', text: 'The club\'s veteran striker offers to do extra finishing with you after training.',
      a: { label: 'Learn from him', outs: [{ p: 0.85, e: { pot: 2, skill: { finish: 1.5 }, flag: 'mentor' }, t: '+2 potential, better finishing' }, { p: 0.15, e: { flag: 'mentor', energy: -10 }, t: 'Exhausting, not much learned' }] },
      b: { label: 'Do it your way', outs: [{ p: 1, e: { morale: 2 }, t: 'No change' }] } },
    { id: 'psych', from: 'Performance staff', title: 'Sports psychologist', text: 'The club has brought in a mental performance coach. Sessions are optional.',
      a: { label: 'Book sessions', outs: [{ p: 0.8, e: { skill: { comp: 2 }, morale: 3 }, t: '+2 composure' }, { p: 0.2, e: {}, t: 'Not for you' }] },
      b: { label: 'Not for me', outs: [{ p: 1, e: {}, t: 'No change' }] } },
    { id: 'diet', from: 'Club nutritionist', when: (s) => s.p.age >= 27 && !s.flags.diet, title: 'A strict diet', text: 'Cut out sugar and alcohol completely, and you could add years to your career.',
      a: { label: 'Commit to it', outs: [{ p: 0.8, e: { flag: 'diet', energy: 8 }, t: 'You\'ll age more slowly' }, { p: 0.2, e: { morale: -6 }, t: 'You hate every minute' }] },
      b: { label: 'Enjoy life', outs: [{ p: 1, e: { morale: 4 }, t: '+4 morale' }] } },
    { id: 'family', from: 'Mum', when: (s) => s.money >= 40000, title: 'Family needs help', text: 'Your parents\' boiler has packed in and the roof is leaking. They\'d never ask, but…',
      a: { label: 'Pay for it all (£15k)', outs: [{ p: 1, e: { money: -15000, morale: 8 }, t: 'They\'re so proud of you' }] },
      b: { label: 'Send what you can (£2k)', outs: [{ p: 1, e: { money: -2000, morale: 2 }, t: 'It helps' }] } },
    { id: 'hospital', from: 'Club community team', title: 'A young fan', text: 'A young fan in hospital has asked if you could visit. The press would love it.',
      a: { label: 'Visit, no cameras', outs: [{ p: 1, e: { morale: 8, mgr: 2 }, t: 'You\'ll never forget it' }] },
      b: { label: 'Visit, with cameras', outs: [{ p: 0.7, e: { fame: 5, morale: 4 }, t: 'Heartwarming coverage' }, { p: 0.3, e: { fame: -2 }, t: 'Fans call it a PR stunt' }] } },
    { id: 'double', from: 'Fitness coach', title: 'Double sessions', text: 'Your numbers are good. Fancy doing double sessions this week?',
      a: { label: 'Bring it on', outs: [{ p: 0.75, e: { skill: { pace: 1.5, power: 1 }, energy: -18 }, t: 'Faster and stronger' }, { p: 0.25, e: { inj: 2 }, t: 'Tweaked a hamstring: out for 2 weeks' }] },
      b: { label: 'Stick to the plan', outs: [{ p: 1, e: { energy: 5 }, t: 'Fresh legs' }] } },
    { id: 'interview', from: 'Club press office', title: 'Big interview', text: 'A national newspaper wants a sit-down interview about your season.',
      a: { label: 'Talk big', outs: [{ p: 0.55, e: { fame: 6, morale: 3 }, t: 'Headline: "I\'ll be the best"' }, { p: 0.45, e: { fame: 3, mgr: -5 }, t: 'Your teammates aren\'t impressed' }] },
      b: { label: 'Keep it humble', outs: [{ p: 1, e: { mgr: 3, fame: 1 }, t: 'Respected' }] } },
    { id: 'fight', from: 'Training ground', title: 'Bust-up in training', text: 'A teammate has gone through the back of you twice in a training game.',
      a: { label: 'Square up to him', outs: [{ p: 0.5, e: { mgr: -6, morale: 3 }, t: 'Sent in early' }, { p: 0.5, e: { morale: 5 }, t: 'He backs down. Respect earned' }] },
      b: { label: 'Walk away', outs: [{ p: 1, e: { mgr: 2 }, t: 'Calm head' }] } },
    { id: 'restaurant', from: 'Old school friend', when: (s) => s.money >= 150000, title: 'Restaurant venture', text: 'An old friend wants you to put £100k into a restaurant he\'s opening.',
      a: { label: 'Invest £100k', outs: [{ p: 0.45, e: { money: 160000 }, t: 'It\'s a hit: you sell your share for £260k' }, { p: 0.55, e: { money: -100000 }, t: 'It closes within a year' }] },
      b: { label: 'Wish him luck', outs: [{ p: 1, e: {}, t: 'No change' }] } },
    { id: 'setup', from: 'Teammate', when: (s) => !s.rel, title: 'A set-up', text: 'My partner\'s friend has seen you on TV and wants to meet. Fancy dinner?',
      a: { label: 'Why not', outs: [{ p: 0.7, e: { partner: true, morale: 6 }, t: 'You hit it off' }, { p: 0.3, e: { morale: -2 }, t: 'Awkward evening' }] },
      b: { label: 'Focus on football', outs: [{ p: 1, e: {}, t: 'No change' }] } },
    { id: 'holiday', from: 'Partner', when: (s) => s.rel && s.rel.lvl < 70, title: 'We never see each other', text: 'You\'re always training or away. Can we have a weekend away, just us?',
      a: { label: 'Book somewhere nice (£4k)', outs: [{ p: 1, e: { money: -4000, rel: 20, energy: 8 }, t: 'Back on track' }] },
      b: { label: 'After the season', outs: [{ p: 0.5, e: { rel: -15 }, t: 'They\'re upset' }, { p: 0.5, e: { rel: -5 }, t: 'They understand. Just about' }] } },
    { id: 'propose', from: 'Your thoughts', when: (s) => s.rel && s.rel.stage === 'dating' && s.rel.lvl >= 80 && s.rel.weeks >= 30, title: 'The ring', text: 'You\'ve been together a while and it feels right. Do you propose?',
      a: { label: 'Propose', outs: [{ p: 0.85, e: { engage: true, morale: 12 }, t: 'They said yes!' }, { p: 0.15, e: { rel: -20, morale: -10 }, t: 'Not yet, they said' }] },
      b: { label: 'Not yet', outs: [{ p: 1, e: {}, t: 'No change' }] } },
    { id: 'wedding', from: 'Fiancé(e)', when: (s) => s.rel && s.rel.stage === 'engaged' && s.rel.weeks >= 60, title: 'Wedding plans', text: 'Shall we get married this summer? Big wedding or something small?',
      a: { label: 'Big wedding (£250k)', outs: [{ p: 1, e: { money: -250000, marry: true, fame: 6, morale: 10 }, t: 'Magazine cover wedding' }] },
      b: { label: 'Small and private (£20k)', outs: [{ p: 1, e: { money: -20000, marry: true, morale: 10 }, t: 'Perfect day' }] } },
    { id: 'armband', from: 'The manager', when: (s) => s.p.age >= 25 && s.mgr >= 75 && !s.flags.captain, title: 'The armband', text: 'I want you to captain this team.',
      a: { label: 'Accept', outs: [{ p: 0.8, e: { flag: 'captain', fame: 4, morale: 6 }, t: 'Captain!' }, { p: 0.2, e: { flag: 'captain', morale: -4 }, t: 'The weight of it shows' }] },
      b: { label: 'Decline', outs: [{ p: 1, e: {}, t: 'No change' }] } },
    { id: 'charitymatch', from: 'Your agent', when: (s) => s.fame >= 30, title: 'Celebrity charity match', text: 'A charity match at a big stadium with celebrities and old legends. It\'s on your day off.',
      a: { label: 'Play in it', outs: [{ p: 0.85, e: { fame: 5, energy: -10 }, t: 'You score a worldie on live TV' }, { p: 0.15, e: { inj: 3 }, t: 'A celebrity takes you out: 3 weeks out' }] },
      b: { label: 'Rest instead', outs: [{ p: 1, e: { energy: 8 }, t: 'Fresh' }] } },    { id: 'boots', from: 'The kit man', title: 'Your boots have gone missing', text: 'Two hours to kick-off and your boots aren\'t in the skip. The kit man swears he packed them.',
      a: { label: 'Borrow a pair half a size small', outs: [{ p: 0.6, e: { morale: -2 }, t: 'Blisters, but you get through it' }, { p: 0.4, e: { morale: 4 }, t: 'You play a blinder in them. Lucky boots now' }] },
      b: { label: 'Send a runner to the shop', outs: [{ p: 1, e: { money: -250, mgr: -1 }, t: 'New boots, stiff as cardboard' }] } },
    { id: 'school', from: 'Your old school', title: 'Prize-giving at your old school', text: 'Your old PE teacher wants you to hand out the sports day medals on Friday.',
      a: { label: 'Go along', outs: [{ p: 1, e: { fame: 2, morale: 5, energy: -4 }, t: 'Your PE teacher tells everyone he always knew' }] },
      b: { label: 'Send a signed shirt', outs: [{ p: 1, e: { morale: 1 }, t: 'It goes in the trophy cabinet' }] } },
    { id: 'fiveaside', from: 'Mates from home', title: 'Sunday five-a-side?', text: 'The lads from home are a man short for five-a-side on the astro. Just like old times.',
      a: { label: 'Lace up', outs: [{ p: 0.8, e: { morale: 7 }, t: 'Nutmegged your best mate. Still talking about it' }, { p: 0.2, e: { inj: 2, mgr: -6 }, t: 'Turned your ankle on the astro. The physio is not impressed' }] },
      b: { label: 'Can\'t risk it', outs: [{ p: 1, e: { morale: -2 }, t: '"Too good for us now?"' }] } },
    { id: 'phonein', from: 'Local radio', title: 'Slated on the phone-in', text: 'A caller on the local football phone-in says you\'re "not fit to lace the boots" of the old number nine.',
      a: { label: 'Ring in yourself', outs: [{ p: 0.5, e: { fame: 4, morale: 4 }, t: 'Live on air, you win the whole city over' }, { p: 0.5, e: { mgr: -4, fame: -2 }, t: 'It turns into a row. The club are not happy' }] },
      b: { label: 'Turn the radio off', outs: [{ p: 1, e: { morale: 1 }, t: 'Out of sight, out of mind' }] } },
    { id: 'tight', from: 'The physio', title: 'A tight hamstring', text: 'The physio thinks your hamstring is tight. He wants you to sit out training today.',
      a: { label: 'Listen to him', outs: [{ p: 1, e: { energy: 12, mgr: -2 }, t: 'Fresh legs, but the gaffer noticed' }] },
      b: { label: 'Push through it', outs: [{ p: 0.7, e: { mgr: 3, skill: { pace: 0.4 } }, t: 'No problem. Good session' }, { p: 0.3, e: { inj: 3 }, t: 'It goes. Three weeks out' }] } },
    { id: 'carpark', from: 'Training ground', title: 'Kids in the car park', text: 'A dozen kids have waited in the rain by the gates with shirts to sign. You\'re already late for the dentist.',
      a: { label: 'Sign every one', outs: [{ p: 1, e: { fame: 2, morale: 3, energy: -2 }, t: 'Someone filmed it. Lovely clip' }] },
      b: { label: 'Wave and drive off', outs: [{ p: 1, e: { fame: -2 }, t: 'A dad puts it on social media' }] } },
    { id: 'halftime', from: 'The manager', when: (s) => s.role !== 'youth', title: 'Hooked at half-time', text: 'The gaffer took you off at half-time and told the press you "went missing".',
      a: { label: 'Have it out with him', outs: [{ p: 0.5, e: { mgr: 6 }, t: 'Cleared the air. He respects that' }, { p: 0.5, e: { mgr: -10, morale: -4 }, t: 'Shouting match. You\'re training with the kids' }] },
      b: { label: 'Say nothing, train harder', outs: [{ p: 1, e: { mgr: 3, skill: { comp: 0.6 } }, t: 'You let your football answer him' }] } },
    { id: 'snow', from: 'Your car', title: 'Stuck in the snow', text: 'Your car is stuck in snow two miles from the training ground. Training starts in forty minutes.',
      a: { label: 'Run the rest of the way', outs: [{ p: 1, e: { energy: -8, mgr: 4 }, t: 'You arrive red-faced but on time' }] },
      b: { label: 'Ring in late', outs: [{ p: 1, e: { mgr: -4, money: -500 }, t: 'Fined by the captain\'s kitty' }] } },
    { id: 'tattoo', from: 'Squad group chat', title: 'The club crest tattoo', text: 'The lads have dared you to get the club crest tattooed if you score this weekend. You scored.',
      a: { label: 'A promise is a promise', outs: [{ p: 0.7, e: { fame: 3, morale: 4 }, t: 'The fans love it' }, { p: 0.3, e: { morale: -3 }, t: 'It looks more like a teapot' }] },
      b: { label: 'Bottle it', outs: [{ p: 1, e: { morale: -1 }, t: 'You\'ll never hear the end of it' }] } },
    { id: 'nan', from: 'Mum', title: 'Nan\'s 90th', text: 'It\'s your nan\'s 90th on Saturday night. It\'s a three-hour drive and you\'ve got a game Sunday.',
      a: { label: 'Drive up for it', outs: [{ p: 1, e: { morale: 9, energy: -8, mgr: -1 }, t: 'She cried. So did you' }] },
      b: { label: 'Flowers and a video call', outs: [{ p: 1, e: { money: -150, morale: -2 }, t: 'She says she understands' }] } },
    { id: 'brother', from: 'Your little brother', when: (s) => s.money >= 8000, title: 'Released by his academy', text: 'Your little brother has been let go by his academy. He wants to try trials abroad but can\'t afford it.',
      a: { label: 'Pay for the trials (£6k)', outs: [{ p: 0.4, e: { money: -6000, morale: 10 }, t: 'He gets a contract in Belgium!' }, { p: 0.6, e: { money: -6000, morale: 3 }, t: 'No luck, but he\'s grateful' }] },
      b: { label: 'Tell him to keep going', outs: [{ p: 1, e: { morale: -2 }, t: 'He goes quiet for a while' }] } },
    { id: 'away', from: 'Supporters\' club', title: 'Away fans in the snow', text: '200 fans travelled five hours to watch you lose. They\'re still singing by the coaches.',
      a: { label: 'Go over and thank them', outs: [{ p: 1, e: { fame: 2, morale: 4 }, t: 'They sing your name all the way home' }] },
      b: { label: 'Head straight for the bus', outs: [{ p: 1, e: { fame: -1 }, t: 'Nobody notices. Probably' }] } },
    { id: 'derbyticket', from: 'Your cousin', title: 'Tickets for the whole family', text: 'Your cousin wants twelve tickets for Saturday. "You can get them free, can\'t you?" You can\'t.',
      a: { label: 'Pay for all twelve', outs: [{ p: 1, e: { money: -600, morale: 3 }, t: 'The whole family in the stand' }] },
      b: { label: 'Two tickets, that\'s it', outs: [{ p: 1, e: { morale: -1 }, t: 'Family WhatsApp goes frosty' }] } },
    { id: 'pundit', from: 'TV company', when: (s) => s.fame >= 25 && s.injury > 0, title: 'Sofa for the night?', text: 'You\'re injured, so the telly want you as a studio guest for the big match.',
      a: { label: 'Do it', outs: [{ p: 0.7, e: { fame: 4, money: 2000 }, t: 'Sharp, funny and smart. They want you back' }, { p: 0.3, e: { fame: -2 }, t: 'You froze on live TV' }] },
      b: { label: 'Rehab comes first', outs: [{ p: 1, e: { mgr: 2 }, t: 'The physio approves' }] } },
  ];

  // ---------------- state ----------------
  let S = null, md = null, demoTimer = null;
  // Online careers share one world: anything both players must agree on (fixtures, other results, squads)
  // is drawn from a generator seeded by the room and a key for that one thing.
  const hashStr = (t) => { let h = 2166136261; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const seededRng = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  function world(key, fn) { if (!S || !S.online) return fn(); const prev = rndSrc; rndSrc = seededRng(hashStr(S.online.seed + ':' + key)); try { return fn(); } finally { rndSrc = prev; } }
  let slot = KEY;
  const prefs = Object.assign({ pace: 'monthly' }, JSON.parse(localStorage.getItem(PREFS) || '{}'));
  if (!PACE[prefs.pace]) prefs.pace = 'monthly';
  const savePrefs = () => localStorage.setItem(PREFS, JSON.stringify(prefs));
  const save = () => { if (S) localStorage.setItem(slot, JSON.stringify(S)); };
  const load = () => { try { const s = JSON.parse(localStorage.getItem(slot) || 'null'); if (s && s.v === 2 && !PACE[s.pace]) s.pace = 'monthly'; return s && s.v === 2 ? s : null; } catch { return null; } };

  const club = (id) => { const c = D.CLUBS.find((x) => x.id === id); return c ? { ...c, league: (S && S.leagues[id]) || c.league, q: (S && S.q[id] != null) ? S.q[id] : c.q } : null; };
  const clubsIn = (lg) => D.CLUBS.filter((c) => ((S && S.leagues[c.id]) || c.league) === lg).map((c) => club(c.id));
  const nation = (code) => D.NATIONS.find((n) => n.code === code) || { code, name: code, q: 65 };
  const myClub = () => club(S.club);
  const pace = () => PACE[S.pace] || PACE.monthly;
  const ovrOf = (p) => { const w = POS[p.pos].w; return Object.keys(w).reduce((a, k) => a + p.skills[k] * w[k], 0); };
  const ovr = () => Math.round(ovrOf(S.p));
  function roleFor(o, q) { const d = o - q; return d >= 1 ? 'starter' : d >= -5 ? 'rotation' : d >= -10 ? 'bench' : 'youth'; }
  // What a regular starter earns a week (before tax) at a club of quality q, roughly English football in the late 2020s:
  // League Two about £1k, League One £2k, Championship £9k, a mid-table top-flight side £55k, the elite up to £250k.
  const WAGE_Q = [[35, 500], [41, 1000], [47, 2200], [53, 4500], [59, 9000], [66, 22000], [75, 55000], [83, 100000], [91, 180000], [96, 250000]];
  function clubWage(q) {
    if (q <= WAGE_Q[0][0]) return WAGE_Q[0][1];
    for (let i = 1; i < WAGE_Q.length; i++) if (q <= WAGE_Q[i][0]) { const [a, x] = WAGE_Q[i - 1], [b, y] = WAGE_Q[i]; return Math.exp(Math.log(x) + (Math.log(y) - Math.log(x)) * (q - a) / (b - a)); }
    return WAGE_Q[WAGE_Q.length - 1][1];
  }
  // Under-18s are on a scholarship. After that you're paid by the club's level and where you sit in its squad.
  function wageFor(o, q, age = S ? S.p.age : 18) {
    if (age < 18) return Math.round((80 + q * 2.5) / 10) * 10;
    const young = age <= 18 ? 0.45 : age === 19 ? 0.6 : age === 20 ? 0.75 : age === 21 ? 0.9 : 1; // first pro deals are small
    return Math.max(400, Math.round(clubWage(q) * Math.pow(1.09, clamp(o - q, -30, 10)) * young / 50) * 50);
  }
  // A week's money: wage and sponsors, less tax, the agent's cut, rent until you own a home, and running costs.
  function weekly() {
    const spons = S.sponsors.reduce((a, sp) => a + sponsorPay(sp), 0), gross = S.contract.wage + spons;
    const tax = Math.round(Math.max(0, gross - 240) * 0.45), agent = S.flags.agent ? Math.round(gross * 0.05) : 0;
    const home = S.owned.some((id) => id.startsWith('home')), rent = home || S.p.age < 18 ? 0 : Math.round(clamp(S.contract.wage * 0.08, 120, 4000) / 10) * 10;
    const run = S.owned.reduce((a, id) => a + ((SHOP.find((x) => x.id === id) || {}).run || 0), 0);
    return { wage: S.contract.wage, spons, gross, tax, agent, rent, run, net: gross - tax - agent - rent - run };
  }
  const owned = (id) => S.owned.includes(id);
  const perk = (k) => S.owned.reduce((a, id) => a + ((SHOP.find((x) => x.id === id) || {}).perk?.[k] || 0), 0);

  function kitOf(c) { const sh = c.p, tr = c.s; return { shirt: sh, trim: tr, shorts: lum(sh) > 0.75 ? (lum(tr) < 0.5 ? tr : '#111827') : (lum(tr) > 0.6 ? '#f8fafc' : tr), socks: sh }; }
  function natKitOf(code) { const [a, b] = NAT_KIT[code] || ['#334155', '#e2e8f0']; return { shirt: a, trim: b, shorts: lum(a) > 0.75 ? '#111827' : '#ffffff', socks: a }; }
  function clash(ours, theirs, alt) { return cdist(ours.shirt, theirs.shirt) < 140 ? alt : theirs; }
  function keeperKit(a, b) { const opts = ['#16a34a', '#f59e0b', '#be185d', '#7c3aed', '#0f172a']; const k = opts.find((o) => cdist(o, a.shirt) > 160 && cdist(o, b.shirt) > 160) || '#f59e0b'; return { shirt: k, trim: '#111827', shorts: '#111827', socks: k }; }
  function badge(c, size = 34) {
    const ink = lum(c.p) > 0.6 ? '#0b1220' : '#ffffff';
    return `<span class="badge" style="width:${size}px;height:${size * 1.15}px"><svg viewBox="0 0 40 46" aria-hidden="true"><path d="M20 1.5 37 7v15c0 11-7.6 18.6-17 22.5C10.6 40.6 3 33 3 22V7z" fill="${c.p}" stroke="${c.s}" stroke-width="2.4"/><path d="M20 4.5V43" stroke="${c.s}" stroke-width="5" opacity=".28"/><text x="20" y="27" text-anchor="middle" font-size="${c.short.length > 3 ? 9 : 11}" font-weight="900" fill="${ink}" font-family="system-ui,sans-serif">${esc(c.short)}</text></svg></span>`;
  }
  function flag(code, size = 30) { const [a, b] = NAT_KIT[code] || ['#334155', '#e2e8f0']; return `<span class="flagchip" style="--a:${a};--b:${b};width:${size}px;height:${size}px">${esc(code)}</span>`; }

  // A portrait for menus, drawn to match the in-game players
  let avatarN = 0;
  // Simple flag layouts, drawn on a 12 x 8 grid so they come out chunky and low-res behind the portrait.
  const FLAGS = {
    ENG: ['cross', '#f4f1ea', '#c8202f'], SCO: ['saltire', '#1d4f9c', '#f4f1ea'], WAL: ['h2', '#f4f1ea', '#1f8a3b', '#c8202f'], IRL: ['v3', '#1f8a3b', '#f4f1ea', '#e8822a'],
    FRA: ['v3', '#1e3a8a', '#f4f1ea', '#c8202f'], ITA: ['v3', '#1f8a3b', '#f4f1ea', '#c8202f'], BEL: ['v3', '#15110b', '#f2c21b', '#c8202f'], MEX: ['v3', '#1f6b3b', '#f4f1ea', '#c8202f'],
    NGA: ['v3', '#1f8a3b', '#f4f1ea', '#1f8a3b'], CAN: ['v3', '#c8202f', '#f4f1ea', '#c8202f', 'leaf'], ESP: ['h3w', '#c60b1e', '#f2c21b', '#c60b1e'], GER: ['h3', '#15110b', '#c8202f', '#f2c21b'],
    NED: ['h3', '#ae1c28', '#f4f1ea', '#21468b'], CRO: ['h3', '#c8202f', '#f4f1ea', '#1e3a8a'], COL: ['h3w', '#f2c21b', '#1e3a8a', '#c8202f'], IRQ: ['h3', '#c8202f', '#f4f1ea', '#15110b'],
    POL: ['h2', '#f4f1ea', '#c8202f'], ARG: ['h3', '#75aadb', '#f4f1ea', '#75aadb', 'sun'], URU: ['stripes', '#f4f1ea', '#5aa3d8'], USA: ['stripes', '#f4f1ea', '#c8202f', 'canton'],
    DEN: ['nordic', '#c8202f', '#f4f1ea'], SWE: ['nordic', '#1d5aa6', '#f2c21b'], SUI: ['swiss', '#c8202f', '#f4f1ea'], TUR: ['disc', '#c8202f', '#f4f1ea'], JPN: ['disc', '#f4f1ea', '#c8202f'],
    KOR: ['disc', '#f4f1ea', '#c8202f'], BRA: ['diamond', '#1f8a3b', '#f2c21b', '#1e3a8a'], POR: ['v2', '#1f6b3b', '#c8202f'], SEN: ['v3', '#1f8a3b', '#f2c21b', '#c8202f'], MAR: ['disc', '#c1272d', '#1f6b3b'],
  };
  function flagCell(f, x, y) {
    const [t, a, b, c] = f, cx = x - 5.5, cy = y - 3.5;
    if (t === 'cross') return Math.abs(cx) < 1 || Math.abs(cy) < 1 ? b : a;
    if (t === 'nordic') return Math.abs(x - 3.5) < 1 || Math.abs(cy) < 1 ? b : a;
    if (t === 'saltire') return Math.abs(cx * 0.66 - cy) < 0.9 || Math.abs(cx * 0.66 + cy) < 0.9 ? b : a;
    if (t === 'swiss') return (Math.abs(cx) < 0.9 && Math.abs(cy) < 2.6) || (Math.abs(cy) < 0.9 && Math.abs(cx) < 2.6) ? b : a;
    if (t === 'disc') return cx * cx + cy * cy < 7 ? b : a;
    if (t === 'diamond') return cx * cx + cy * cy < 3.5 ? c : Math.abs(cx) / 6 + Math.abs(cy) / 4 < 0.95 ? b : a;
    if (t === 'v3') return f[4] === 'leaf' && Math.abs(cx) < 1.2 && Math.abs(cy) < 1.5 ? a : x < 4 ? a : x < 8 ? b : c;
    if (t === 'v2') return x < 5 ? a : b;
    if (t === 'h2') return c && x < 12 && Math.abs(cx) < 2 && Math.abs(cy) < 1.5 ? c : y < 4 ? a : b;
    if (t === 'h3w') return y < 2 || y > 5 ? a : b;
    if (t === 'h3') return f[4] === 'sun' && Math.abs(cx) < 1 && Math.abs(cy) < 1 ? '#f2c21b' : y < 3 ? a : y < 5 ? b : c;
    if (t === 'stripes') return f[3] === 'canton' && x < 5 && y < 4 ? '#1e3a8a' : y % 2 ? b : a;
    return a;
  }
  // The national flag behind the portrait: blocky, faded and speckled like a photocopied sticker.
  function flagBack(code, u) {
    const f = FLAGS[code] || (NAT_KIT[code] ? ['v2', NAT_KIT[code][0], NAT_KIT[code][1]] : null);
    if (!f) return '';
    let cells = '', h = hashStr(code);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 12; x++) {
      h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
      cells += `<rect x="${x * 10}" y="${y * 10}" width="10.4" height="10.4" fill="${shadeHex(flagCell(f, x, y), ((h % 100) / 100 - 0.5) * 0.18)}"/>`;
    }
    return `<g transform="translate(0 14) scale(1 1.2)" opacity=".62">${cells}</g><rect width="120" height="130" fill="#e9dfc4" opacity=".28"/><rect width="120" height="130" fill="url(#${u}d)"/><rect width="120" height="130" fill="url(#${u}v)"/>`;
  }
  // A sticker-album portrait in the same inked cartoon style as the cutscenes: thick outlines, flat colour, one shade.
  // The haircut comes from the look (or a hash of it), and age adds stubble, a fuller face and grey at the temples.
  function avatar(look, kit, num, size = 120, age = S && S.p && look === S.p.look ? S.p.age : 18, nat = S && S.p && look === S.p.look ? S.p.nat : look.nat) {
    const INK = '#15110b', skin = look.skin || '#d7a27c', k = kit || { shirt: '#c8202f', trim: '#f2f2ee' }, u = 'av' + (avatarN++);
    const sd = shadeHex(skin, -0.22), hl = shadeHex(skin, 0.12);
    const style = look.style ?? hashStr((look.skin || '') + (look.hair || '') + (num ?? '')) % 6;
    const grey = age >= 33 ? Math.min(0.6, (age - 32) * 0.1) : 0;
    const hair = grey ? mixHex(look.hair || '#2b2018', '#a7a29a', grey) : (look.hair || '#2b2018'), hd = shadeHex(hair, -0.3);
    const jaw = age >= 24 ? 2 : 0, stub = age >= 21 && style % 2 === 0;
    const hairs = [
      // short crop
      `<path d="M36 50 C33 26 46 16 60 16 C75 16 88 26 84 50 C82 40 77 33 70 31 C62 35 50 35 42 32 C39 36 37 42 36 50z" fill="${hair}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`,
      // skin fade with a flat top
      `<path d="M37 46 C36 30 44 19 60 19 C76 19 84 30 83 46 C80 37 74 34 60 34 C47 34 40 37 37 46z" fill="${hair}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M38 46 C38 52 39 56 40 58 M82 46 C82 52 81 56 80 58" stroke="${hair}" stroke-width="3" opacity=".55"/>`,
      // curls
      `<g fill="${hair}" stroke="${INK}" stroke-width="2.6">${[[40, 38, 9], [48, 27, 10], [60, 23, 11], [72, 27, 10], [80, 38, 9], [54, 31, 9], [67, 31, 9]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g><path d="M40 42 C48 36 72 36 80 42" stroke="${hair}" stroke-width="8"/>`,
      // floppy fringe
      `<path d="M35 52 C30 24 48 14 62 15 C78 16 90 28 85 50 C82 42 80 38 76 36 C70 42 56 44 44 40 C40 44 37 48 35 52z" fill="${hair}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M50 22 C58 30 68 32 78 30" stroke="${hd}" stroke-width="2" fill="none"/>`,
      // shaved
      `<path d="M37 46 C36 28 46 20 60 20 C74 20 84 28 83 46 C80 38 72 33 60 33 C48 33 40 38 37 46z" fill="${hair}" opacity=".55" stroke="${INK}" stroke-width="2.5"/>`,
      // swept quiff
      `<path d="M36 50 C33 30 40 14 62 12 C80 12 92 22 84 48 C82 38 78 32 72 30 C60 32 48 30 40 36 C38 40 37 45 36 50z" fill="${hair}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/><path d="M44 24 C54 16 70 14 82 22" stroke="${shadeHex(hair, 0.25)}" stroke-width="2.5" fill="none"/>`,
    ];
    return `<svg class="avatar" viewBox="6 8 108 117" width="${size}" height="${size * 1.08}" aria-hidden="true">
      <defs><radialGradient id="${u}b" cx=".5" cy=".35" r=".75"><stop offset="0" stop-color="#efe7d2"/><stop offset="1" stop-color="#c9bd9e"/></radialGradient>
      <pattern id="${u}d" width="4" height="4" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".9" fill="#2a2216" opacity=".22"/></pattern>
      <radialGradient id="${u}v" cx=".5" cy=".42" r=".72"><stop offset=".55" stop-color="#15110b" stop-opacity="0"/><stop offset="1" stop-color="#15110b" stop-opacity=".45"/></radialGradient></defs>
      <rect width="120" height="130" fill="url(#${u}b)"/>${nat ? flagBack(nat, u) : `<rect width="120" height="130" fill="url(#${u}d)"/><path d="M0 104 L120 84 L120 130 L0 130z" fill="${k.shirt}" opacity=".22"/>`}
      <path d="M10 131 C11 106 26 96 60 94 C94 96 109 106 110 131z" fill="${k.shirt}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
      <path d="M84 98 C100 103 108 112 110 131 L88 131z" fill="${INK}" opacity=".18"/>
      <path d="M28 104 L36 131 M92 104 L84 131" stroke="${k.trim}" stroke-width="4" opacity=".9"/>
      <path d="M48 95 L60 110 L72 95" fill="${skin}" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M46 94 L60 111 L74 94" fill="none" stroke="${k.trim}" stroke-width="4.5"/><path d="M44 93 L60 113 L76 93" fill="none" stroke="${INK}" stroke-width="1.6"/>
      <path d="M80 110 h12 v6 c0 6 -4 9 -6 10 c-2 -1 -6 -4 -6 -10z" fill="${k.trim}" stroke="${INK}" stroke-width="1.8"/><text x="86" y="120" text-anchor="middle" font-family="Arial,sans-serif" font-weight="700" font-size="6.5" fill="${k.shirt}">${esc(String(num ?? '').slice(0, 2))}</text>
      <path d="M50 70 L50 96 C56 100 64 100 70 96 L70 70z" fill="${sd}" stroke="${INK}" stroke-width="2.5"/>
      <circle cx="36" cy="55" r="6.5" fill="${skin}" stroke="${INK}" stroke-width="2.5"/><circle cx="84" cy="55" r="6.5" fill="${skin}" stroke="${INK}" stroke-width="2.5"/>
      <path d="M37 50 C36 28 46 19 60 19 C74 19 84 28 83 50 C83 ${66 + jaw} 76 ${80 + jaw} 60 ${82 + jaw} C44 ${80 + jaw} 37 ${66 + jaw} 37 50z" fill="${skin}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
      <path d="M72 24 C80 30 84 40 83 50 C83 ${66 + jaw} 76 ${80 + jaw} 62 ${82 + jaw} C72 ${74 + jaw} 78 62 76 44z" fill="${sd}" opacity=".55"/>
      <ellipse cx="47" cy="40" rx="6" ry="3" fill="${hl}" opacity=".6"/>
      ${stub ? `<path d="M41 64 C44 ${78 + jaw} 52 ${82 + jaw} 60 ${82 + jaw} C68 ${82 + jaw} 76 ${78 + jaw} 79 64 C72 72 48 72 41 64z" fill="${INK}" opacity=".13"/>` : ''}
      ${hairs[style]}
      <path d="M44 ${45 - (style === 3 ? 0 : 1)} L55 43.5 M65 43.5 L76 ${45 - (style === 3 ? 0 : 1)}" stroke="${grey ? hair : INK}" stroke-width="3.2" stroke-linecap="round"/>
      <ellipse cx="50" cy="51.5" rx="4.2" ry="3.1" fill="#fbf7ee" stroke="${INK}" stroke-width="1.6"/><ellipse cx="70" cy="51.5" rx="4.2" ry="3.1" fill="#fbf7ee" stroke="${INK}" stroke-width="1.6"/>
      <circle cx="51" cy="52" r="1.9" fill="${INK}"/><circle cx="71" cy="52" r="1.9" fill="${INK}"/>
      <path d="M60 52 C59 58 57 61 57 63 C58 65 62 65 64 63.5" fill="none" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>
      <path d="M52 71 C56 74 64 74 68 71" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>
      ${age >= 30 ? `<path d="M41 47 l3 2 M79 47 l-3 2 M54 77 C57 78 63 78 66 77" stroke="${INK}" stroke-width="1.2" opacity=".5"/>` : ''}
    </svg>`;
  }
  function mixHex(a, b, t) { const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16); const m = (s) => Math.round(((x >> s) & 255) * (1 - t) + ((y >> s) & 255) * t); return '#' + ((m(16) << 16) | (m(8) << 8) | m(0)).toString(16).padStart(6, '0'); }
  function shadeHex(hex, amt) { const n = parseInt(hex.slice(1), 16); const f = (c) => clamp(Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt), 0, 255); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; }

  // ---------------- screens ----------------
  function show(id) { $$('.screen').forEach((s) => s.classList.toggle('on', s.id === id)); window.scrollTo(0, 0); }
  function toast(msg, cls = '') { const t = document.createElement('div'); t.className = 'toast ' + cls; t.innerHTML = msg; $('#toasts').appendChild(t); setTimeout(() => t.classList.add('out'), 2600); setTimeout(() => t.remove(), 3200); }

  // ---------- title ----------
  function initTitle() {
    disconnect(); slot = KEY; pendingRoom = null;
    S = load();
    const r = $('#continue');
    if (S) { r.hidden = false; $('#continue-desc').textContent = `${S.p.first} ${S.p.last} · ${myClub().name} · age ${S.p.age} · ${S.year}/${String((S.year + 1) % 100).padStart(2, '0')}`; }
    else r.hidden = true;
    renderHof(); renderOnlineBox();
    $('#pace-seg').innerHTML = Object.entries(PACE).map(([k, v]) => `<button class="seg-b ${prefs.pace === k ? 'on' : ''}" data-pace="${k}">${v.name}</button>`).join('');
    $('#pace-note').textContent = PACE[prefs.pace].note;
    $$('#pace-seg [data-pace]').forEach((b) => b.onclick = () => { prefs.pace = b.dataset.pace; savePrefs(); initTitle(); });
    $('#mute').textContent = M.Sound.muted ? 'Sound: off' : 'Sound: on';
    show('s-title');
  }
  function renderHof() {
    const h = JSON.parse(localStorage.getItem(HOF) || '[]');
    $('#hof').innerHTML = `<h3>Hall of fame</h3>${h.length ? `<ol>${h.slice(0, 8).map((x) => `<li><b>${esc(x.name)}</b><span>${esc(x.line)}</span><em>${x.score}</em></li>`).join('')}</ol>` : '<p class="note">Retire a player to enter the hall of fame.</p>'}`;
  }

  // ---------- builder ----------
  let B = null;
  function openBuilder() {
    B = { first: pick(FIRST), last: pick(LAST), nat: 'ENG', pos: 'ST', num: 9, skin: pick(SKIN), hair: pick(HAIR), boots: pick(BOOTS), step: 1 };
    renderBuilder(); show('s-create');
  }
  function renderBuilder() {
    $('#b-go').hidden = false;
    const natOpts = [...D.NATIONS].sort((a, b) => a.name.localeCompare(b.name)).map((n) => `<option value="${n.code}" ${n.code === B.nat ? 'selected' : ''}>${esc(n.name)}</option>`).join('');
    const sw = (key, list) => list.map((c) => `<button class="sw ${B[key] === c ? 'on' : ''}" style="--c:${c}" data-k="${key}" data-v="${c}" aria-label="${key} ${c}"></button>`).join('');
    $('#create-form').innerHTML = `
      <div class="f2"><label>First name<input id="b-first" maxlength="14" value="${esc(B.first)}"></label><label>Surname<input id="b-last" maxlength="16" value="${esc(B.last)}"></label></div>
      <div class="f2"><label>Nationality<select id="b-nat">${natOpts}</select></label><label>Shirt number<input id="b-num" type="number" min="1" max="99" value="${B.num}"></label></div>
      <div class="field"><span>Position</span><div class="seg">${Object.entries(POS).map(([k, v]) => `<button class="seg-b ${B.pos === k ? 'on' : ''}" data-pos="${k}">${v.name}</button>`).join('')}</div></div>
      <div class="field"><span>Skin</span><div class="sws">${sw('skin', SKIN)}</div></div>
      <div class="field"><span>Hair</span><div class="sws">${sw('hair', HAIR)}</div></div>
      <div class="field"><span>Boots</span><div class="sws">${sw('boots', BOOTS)}</div></div>`;
    $('#b-first').oninput = (e) => { B.first = e.target.value.trim() || 'Player'; preview(); };
    $('#b-last').oninput = (e) => { B.last = e.target.value.trim() || 'Unknown'; preview(); };
    $('#b-nat').onchange = (e) => { B.nat = e.target.value; preview(); };
    $('#b-num').oninput = (e) => { B.num = clamp(+e.target.value || 9, 1, 99); preview(); };
    $$('#create-form [data-pos]').forEach((b) => b.onclick = () => { B.pos = b.dataset.pos; renderBuilder(); });
    $$('#create-form .sw').forEach((b) => b.onclick = () => { B[b.dataset.k] = b.dataset.v; renderBuilder(); });
    preview();
  }
  function preview() {
    const kit = natKitOf(B.nat);
    $('#create-card').innerHTML = `<div class="pcard"><div class="pc-top"><b class="pc-ovr">??</b><span>${B.pos}</span></div>${avatar({ skin: B.skin, hair: B.hair, style: B.style ??= (rnd() * 6) | 0, nat: B.nat }, kit, B.num, 150, 16)}<h3>${esc(B.first)} <em>${esc(B.last)}</em></h3><p class="note">Age 16 · ${esc(nation(B.nat).name)} · ${POS[B.pos].name}</p><p class="scout">Scouts say: <b>${B.scout ||= pick(['raw but exciting', 'a natural finisher', 'one to watch', 'quick feet, quicker mind'])}</b></p></div>`;
  }
  function academies() {
    const tops = D.CLUBS.filter((c) => D.LEAGUES[c.league].top);
    const home = D.CLUBS.filter((c) => D.LEAGUES[c.league].c === B.nat);
    const pool = (f) => [...D.CLUBS].filter(f).sort(() => rnd() - 0.5);
    const elite = pool((c) => c.q >= 83 && D.LEAGUES[c.league].top)[0];
    const mid = (home.length ? pool((c) => home.includes(c) && c.q >= 62 && c.q <= 78) : pool((c) => tops.includes(c) && c.q >= 64 && c.q <= 76))[0] || pool((c) => c.q >= 64 && c.q <= 76)[0];
    const low = (home.length ? pool((c) => home.includes(c) && c.q < 62) : pool((c) => c.q < 60))[0] || pool((c) => c.q < 60)[0];
    return [{ c: elite, tag: 'Elite academy', note: 'The best coaching in the world. First-team football will take years.' }, { c: mid, tag: 'Established club', note: 'Good coaches, and a real pathway if you shine.' }, { c: low, tag: 'Lower league', note: 'Basic facilities, but you could play every week from day one.' }].filter((x) => x.c);
  }
  function showAcademies() {
    const list = academies();
    $('#create-form').innerHTML = `<h3 class="step-h">Pick your academy</h3><div class="acads">${list.map((a, i) => `<button class="acad" data-i="${i}">${badge(a.c, 44)}<div><small>${a.tag}</small><b>${esc(a.c.name)}</b><span>${esc(D.LEAGUES[a.c.league].name)} · squad ${a.c.q}</span><p>${a.note}</p></div></button>`).join('')}</div>`;
    $$('#create-form .acad').forEach((b) => b.onclick = () => newCareer(list[+b.dataset.i].c));
    $('#b-go').hidden = true;
  }

  function newCareer(c) {
    const base = 47 + rnd() * 5, sk = {};
    for (const k of Object.keys(SKILLS)) sk[k] = clamp(base + gauss() * 4 + (POS[B.pos].w[k] > 0.2 ? 3 : 0), 38, 62);
    const p = { first: B.first, last: B.last, nat: B.nat, pos: B.pos, num: B.num, look: { skin: B.skin, hair: B.hair, boots: B.boots, style: B.style ?? ((rnd() * 6) | 0) }, age: 16, skills: sk, pot: clamp(Math.round(74 + gauss() * 7 + rnd() * 6), 66, 96) };
    S = {
      v: 2, p, club: c.id, pace: prefs.pace, year: START_YEAR, money: 1500, energy: 85, morale: 65, mgr: 50, fame: 2, rel: null, owned: [], sponsors: [], flags: {}, injury: 0,
      contract: { years: 3, wage: 0 }, role: 'youth', leagues: {}, q: {}, inbox: [], log: [], plan: { train: 'finish', eve: 'home' }, form: [],
      career: { seasons: [], trophies: [], awards: [], caps: 0, intGoals: 0, apps: 0, goals: 0, assists: 0, peak: 0, clubs: [c.id] },
    };
    S.role = roleFor(ovr(), c.q); S.contract.wage = wageFor(ovr(), c.q);
    if (pendingRoom) { S.online = { ...pendingRoom, done: 0, seen: 0, moves: [], h2h: { w: 0, d: 0, l: 0 } }; S.pace = 'monthly'; slot = onSlot(S.online.code, S.online.role); pendingRoom = null; }
    startSeason();
    msg('The manager', `Welcome to ${c.name}`, `Welcome to the club, ${p.first}. Work hard in training, take your chances when they come, and you'll get your opportunity.`);
    save(); if (S.online) connect(); enterHub();
    scene('academy', `Day one at ${c.name}`, 'Boots in a carrier bag. Everyone else looks bigger than you.'); playScenes();
  }

  // ---------------- the league ----------------
  function schedule(ids) {
    const t = [...ids].sort(() => rnd() - 0.5); if (t.length % 2) t.push(null);
    const n = t.length, rounds = [];
    for (let r = 0; r < n - 1; r++) {
      const pairs = [];
      for (let i = 0; i < n / 2; i++) { const a = t[i], b = t[n - 1 - i]; if (a && b) pairs.push(r % 2 ? [b, a] : [a, b]); }
      rounds.push(pairs); t.splice(1, 0, t.pop());
    }
    return [...rounds, ...rounds.map((r) => r.map(([a, b]) => [b, a]))];
  }
  function startSeason() {
    const c = myClub(), lg = c.league, ids = clubsIn(lg).map((x) => x.id);
    const table = {}; ids.forEach((id) => table[id] = { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 });
    // squads drift a little every summer
    if (S.online) D.CLUBS.forEach((c) => world(`q:${S.year}:${c.id}`, () => { S.q[c.id] = clamp(Math.round(club(c.id).q + gauss() * 1.5), 35, 94); }));
    else ids.forEach((id) => { if (id !== S.club) S.q[id] = clamp(Math.round(club(id).q + gauss() * 1.5), 35, 94); });
    S.season = { lg, rounds: world(`sch:${S.year}:${lg}`, () => schedule(ids)), r: 0, table, rec: {}, applied: {}, st: { apps: 0, starts: 0, goals: 0, assists: 0, ratings: [], cupGoals: 0, chances: 0 }, results: [], cup: { round: 0, out: false, name: CUPS[D.LEAGUES[lg].c] || 'National Cup' } };
    S.form = [];
  }
  const lam = (a, b, home) => clamp(1.3 + (a - b) / 20 + (home ? 0.22 : 0), 0.25, 3.6);
  function simGame(h, a) { const H = club(h), A = club(a); return [poisson(lam(H.q, A.q, true)), poisson(lam(A.q, H.q, false) * 0.9)]; }
  function record(h, a, gh, ga, r = S.season.r) {
    const T = S.season.table, x = T[h], y = T[a]; if (!x || !y) return;
    if (S.season.rec) S.season.rec[`${r}:${h}:${a}`] = [gh, ga];
    x.p++; y.p++; x.gf += gh; x.ga += ga; y.gf += ga; y.ga += gh;
    if (gh > ga) { x.w++; y.l++; } else if (gh < ga) { y.w++; x.l++; } else { x.d++; y.d++; }
  }
  function unrecord(h, a, gh, ga) {
    const T = S.season.table, x = T[h], y = T[a]; if (!x || !y) return;
    x.p--; y.p--; x.gf -= gh; x.ga -= ga; y.gf -= ga; y.ga -= gh;
    if (gh > ga) { x.w--; y.l--; } else if (gh < ga) { y.w--; x.l--; } else { x.d--; y.d--; }
  }
  const pts = (r) => r.w * 3 + r.d;
  function standings() { const T = S.season.table; return Object.keys(T).sort((a, b) => pts(T[b]) - pts(T[a]) || (T[b].gf - T[b].ga) - (T[a].gf - T[a].ga) || T[b].gf - T[a].gf); }
  const myFixture = (r) => S.season.rounds[r].find(([h, a]) => h === S.club || a === S.club);

  // ---------------- matches ----------------
  function chanceTypes(n, late) {
    const w = { ...POS[S.p.pos].types };
    if (S.flags.pens) w.penalty = 1.2; else w.penalty = 0.25;
    const keys = Object.keys(w), tot = keys.reduce((a, k) => a + w[k], 0), out = [];
    for (let i = 0; i < n; i++) { let r = rnd() * tot, k = keys[0]; for (const kk of keys) { r -= w[kk]; if (r <= 0) { k = kk; break; } } out.push(k); }
    const mins = out.map(() => late ? 62 + ((rnd() * 28) | 0) : 3 + ((rnd() * 86) | 0)).sort((a, b) => a - b);
    return out.map((type, i) => ({ type, min: mins[i], desc: pick(CHANCE_DESC[type]) }));
  }
  function selection() {
    if (S.injury > 0) return null;
    if (S.ban > 0) { S.ban--; return null; }
    const R = ROLES[S.role]; let st = R.start + (S.mgr - 50) / 220 + (S.morale - 50) / 500;
    if (S.energy < 35) st *= 0.5;
    if (rnd() < clamp(st, 0.01, 0.97)) return 'start';
    return rnd() < R.sub ? 'sub' : null;
  }
  // ctx: { home, away (team objects {name, short, kit, q, badge, id?}), us: 'home'|'away', comp, sel }
  function buildMatch(ctx) {
    const usT = ctx.us === 'home' ? ctx.home : ctx.away, them = ctx.us === 'home' ? ctx.away : ctx.home;
    const lu = lam(usT.q, them.q, ctx.us === 'home'), lt = lam(them.q, usT.q, ctx.us !== 'home') * 0.9;
    const side = ctx.us === 'home' ? 0 : 1, events = [], mates = (S.mates ||= LAST.filter((x) => x !== S.p.last).sort(() => rnd() - 0.5).slice(0, 10));
    const pmin = ctx.sel === 'start' ? 1 : ctx.sel === 'sub' ? 0.35 : 0;
    let assists = 0;
    for (let i = 0, n = poisson(lu * (1 - pmin * 0.3)); i < n; i++) {
      const min = 1 + ((rnd() * 89) | 0), sc = pick(mates);
      const mine = pmin && rnd() < POS[S.p.pos].a * 2.4 * pmin && (ctx.sel === 'start' || min > 60);
      if (mine) assists++;
      events.push({ min, side, text: mine ? `${sc} finishes after your pass. Assist: ${S.p.last}` : pick([`${sc} scores from close range`, `${sc} heads in a corner`, `${sc} curls one in from distance`, `${sc} taps in at the back post`]) });
    }
    for (let i = 0, n = poisson(lt); i < n; i++) events.push({ min: 1 + ((rnd() * 89) | 0), side: 1 - side, text: pick([`${them.name} score on the break`, `${them.name} head in from a set piece`, `${them.name} punish a mistake at the back`, `A deflected shot loops in for ${them.name}`]) });
    let n = 0;
    if (ctx.sel === 'start') n = clamp(Math.round(POS[S.p.pos].n * clamp(0.75 + (ovr() - them.q) / 50, 0.45, 1.3) + gauss() * 0.7), 1, 5);
    if (ctx.sel === 'sub') n = rnd() < 0.6 ? 1 : 2;
    return { ...ctx, events: events.sort((a, b) => a.min - b.min), chances: chanceTypes(n, ctx.sel === 'sub'), assists, keeperQ: clamp(them.q + gauss() * 4, 40, 95) };
  }
  function energyFactor() { return clamp(S.energy / 100 * 0.7 + S.morale / 100 * 0.3, 0.25, 1); }
  // result: { score:[h,a], chances:[{goal, onTarget, outcome}] }
  function rateMatch(m, res) {
    const side = m.us === 'home' ? 0 : 1, gf = res.score[side], ga = res.score[1 - side];
    const goals = res.chances.filter((c) => c.goal).length, onT = res.chances.filter((c) => !c.goal && c.onTarget).length, off = res.chances.length - goals - onT;
    let r = (m.sel === 'sub' ? 6.2 : 6.3) + goals * 1.05 + m.assists * 0.6 + onT * 0.12 - off * 0.22 + (gf > ga ? 0.35 : gf < ga ? -0.3 : 0) + gauss() * 0.2;
    if (goals >= 3) r += 0.5;
    return { rating: clamp(Math.round(r * 10) / 10, 4.5, 10), goals, gf, ga };
  }

  function teamOf(c) { return { id: c.id, name: c.name, short: c.short, q: c.q, kit: kitOf(c), badge: badge(c, 54), crowd: [c.p, c.s] }; }
  function natTeam(code) { const n = nation(code); return { name: n.name, short: n.code, q: n.q, kit: natKitOf(code), badge: flag(code, 54), crowd: NAT_KIT[code] || ['#fff'] }; }

  // The weather for a fixture: winter pitches turn to mud from Christmas into February,
  // cup ties and internationals are under the lights, and some league games are midweek.
  function moodFor(m) {
    if (m.mood) return m.mood;
    const n = S.season.rounds.length || 38, f = S.season.r / n, winter = f >= 0.46 && f < 0.76, x = rnd();
    if (!m.home.id) m.mood = 'night';
    else if (/·/.test(m.comp)) m.mood = winter ? 'winter' : 'night';
    else if (winter) m.mood = x < 0.6 ? 'winter' : x < 0.8 ? 'night' : 'day';
    else m.mood = x < 0.25 ? 'night' : 'day';
    return m.mood;
  }

  // Plays a match: 'play' opens Matchday, otherwise the chances are simulated.
  function runMatch(m, mode, done) {
    const us = m.us === 'home' ? m.home : m.away, them = m.us === 'home' ? m.away : m.home;
    const themKit = clash(us.kit, them.kit, { shirt: '#f8fafc', trim: '#111827', shorts: '#f8fafc', socks: '#f8fafc' });
    if (mode !== 'play' || !m.sel) {
      const ch = m.chances.map((c) => ({ ...M.autoChance(c.type, S.p.skills, m.keeperQ, energyFactor()), min: c.min }));
      const score = [0, 0]; m.events.forEach((e) => score[e.side]++); ch.forEach((c) => { if (c.goal) score[m.us === 'home' ? 0 : 1]++; });
      return done({ score, chances: ch, auto: true });
    }
    const host = $('#match-host'); $('#match').hidden = false; document.body.classList.add('in-match');
    $('#match-title').textContent = `${m.comp} · ${m.home.name} v ${m.away.name}`;
    const homeT = m.us === 'home' ? { ...m.home } : { ...m.home, kit: themKit }, awayT = m.us === 'away' ? { ...m.away } : { ...m.away, kit: themKit };
    md = new M.Matchday(host, {
      mood: moodFor(m), home: homeT, away: awayT, us: m.us, comp: m.comp, role: m.sel === 'sub' ? 'bench' : 'start', events: m.events, chances: m.chances,
      skills: S.p.skills, energy: energyFactor(), keeperQ: m.keeperQ, kit: us.kit, oppKit: themKit, keeperKit: keeperKit(us.kit, themKit),
      look: S.p.look, num: S.p.num, surname: S.p.last, crowd: [...(us.crowd || []), ...(them.crowd || [])],
      onEnd: (r) => { setTimeout(() => { closeMatch(); done(r); }, 900); },
    });
  }
  function closeMatch() { if (md) { md.destroy(); md = null; } $('#match').hidden = true; $('#match-host').innerHTML = ''; document.body.classList.remove('in-match'); }

  // ---------------- the week ----------------
  function applyEffects(e) {
    const out = [];
    for (const [k, v] of Object.entries(e || {})) {
      if (k === 'energy') S.energy = clamp(S.energy + v, 0, 100);
      else if (k === 'morale') S.morale = clamp(S.morale + v, 0, 100);
      else if (k === 'mgr') S.mgr = clamp(S.mgr + v, 0, 100);
      else if (k === 'fame') S.fame = clamp(S.fame + v, 0, 100);
      else if (k === 'money') S.money += v;
      else if (k === 'rel') { if (S.rel) S.rel.lvl = clamp(S.rel.lvl + v, 0, 100); }
      else if (k === 'skill') for (const [s, d] of Object.entries(v)) S.p.skills[s] = clamp(S.p.skills[s] + d, 20, 99);
      else if (k === 'pot') S.p.pot = clamp(S.p.pot + v, 50, 99);
      else if (k === 'inj') S.injury = Math.max(S.injury, v);
      else if (k === 'flag') { S.flags[v] = true; if (v === 'captain') scene('captain', 'Club captain', 'The armband goes on in the dressing room. The lads bang on the lockers.'); }
      else if (k === 'boots') S.p.look.boots = pick(['#facc15', '#22d3ee', '#f472b6', '#a3e635']);
      else if (k === 'sponsor') { S.sponsors = S.sponsors.filter((x) => x.id !== v.id); S.sponsors.push(v); scene('sponsor', S.flags.boots ? 'A new boot deal' : 'Your first boot deal', 'Your name stitched on the tongue. The photographer wants one more.'); S.flags.boots = true; }
      else if (k === 'pre') S.preAgree = v;
      else if (k === 'partner') { S.rel = { name: pick(PARTNERS), lvl: 55, stage: 'dating', weeks: 0 }; scene('partner', `You met ${S.rel.name}`, 'One drink turned into talking until the lights came on.', { venue: pick(['PALACE', 'RIALTO', 'ROXY', 'EMPIRE']) }); }
      else if (k === 'engage' && S.rel) S.rel.stage = 'engaged';
      else if (k === 'marry' && S.rel) { S.rel.stage = 'married'; S.rel.lvl = Math.max(S.rel.lvl, 85); scene('wedding', `${S.p.first} and ${S.rel.name}`, 'Half the squad in the pews. The gaffer did a speech. Nobody asked him to.', { partner: S.rel.name }); }
    }
    return out;
  }
  // Deals follow fame steeply: a few hundred a week for an unknown, tens of thousands for a household name.
  function sponsorPay(sp) { return Math.max(100, Math.round(Math.pow(S.fame / 100, 2.2) * 60000 * (sp.weekly === 'fame2' ? 0.6 : 1) / 50) * 50); }
  function msg(from, title, text, ev, dyn) { S.inbox.unshift({ id: Date.now() + rnd(), from, title, text, ev: ev || null, dyn: dyn || null, read: false, wk: S.season ? S.season.r : 0, yr: S.year }); if (S.inbox.length > 60) S.inbox.pop(); }
  // Something always lands on your phone each month: one decision for sure, sometimes two.
  function newMessages(chance = 1) {
    if (rnd() > chance) return;
    const ok = INBOX.filter((m) => !m.when || m.when(S)), recent = new Set(S.inbox.slice(0, 24).map((x) => x.ev));
    const pool = ok.filter((m) => !recent.has(m.id));
    const m = pick(pool.length ? pool : ok.filter((x) => !S.inbox.slice(0, 3).some((y) => y.ev === x.id)));
    if (m) msg(m.from, m.title, m.text, m.id);
  }
  const pending = () => S.inbox.filter((m) => m.ev && !m.answered);

  function trainGain(skill, mult = 1) {
    const age = S.p.age, aF = age <= 19 ? 1.3 : age <= 22 ? 1.1 : age <= 26 ? 0.8 : age <= 30 ? 0.5 : 0.3;
    const pF = ovr() < S.p.pot ? 1 : 0.15, coach = 0.65 + myClub().q / 220, eF = S.energy > 30 ? 1 : 0.5;
    const g = 0.14 * mult * aF * pF * coach * eF * (1 + perk('train'));
    S.p.skills[skill] = clamp(S.p.skills[skill] + g, 20, 99);
    return g;
  }

  // ---------------- the season, block by block ----------------
  function blocks() {
    const n = S.season.rounds.length;
    if (S.pace === 'full') return S.season.rounds.map((_, i) => ({ name: `Matchweek ${i + 1}`, from: i, to: i + 1 }));
    const tot = MONTHS.reduce((a, m) => a + m[1], 0); let c = 0, prev = 0;
    return MONTHS.map(([name, w]) => { c += w; const b = { name, from: prev, to: Math.round(n * c / tot) }; prev = b.to; return b; }).filter((b) => b.to > b.from);
  }
  const curBlock = () => blocks().find((b) => S.season.r >= b.from && S.season.r < b.to);
  // How much a fixture matters: opening and final day, title clashes, relegation scraps, the big clubs.
  function importance(r) {
    const fx = myFixture(r); if (!fx) return -1;
    const opp = fx[0] === S.club ? fx[1] : fx[0], order = standings(), me = order.indexOf(S.club), them = order.indexOf(opp), n = order.length, early = S.season.r < 3;
    let s = Math.max(0, club(opp).q - myClub().q) / 4 + (fx[0] === S.club ? 0.3 : 0);
    if (rivalClub() === opp) s += 8;
    if (!early && me < 4 && them < 4) s += 3;
    if (!early && me >= n - 5 && them >= n - 5) s += 2.5;
    if (!early) s += Math.max(0, 3 - Math.abs(me - them)) * 0.5;
    if (r === 0 || r === S.season.rounds.length - 1) s += 4;
    return s;
  }
  // The block's fixtures, most important first. Worked out once per block so the hub and the match agree.
  function bigOrder(B) {
    const s = S.season;
    if (s.bigFor !== B.from || !s.bigOrder) {
      const sc = {}; for (let r = B.from; r < B.to; r++) sc[r] = importance(r) + rnd() * 0.8;
      s.bigOrder = Object.keys(sc).map(Number).filter((r) => sc[r] >= 0).sort((x, y) => sc[y] - sc[x]); s.bigFor = B.from;
    }
    return s.bigOrder;
  }
  function scaleFx(e, f) { const o = {}; for (const [k, v] of Object.entries(e || {})) o[k] = typeof v === 'number' ? Math.round(v * f) : v; return o; }

  function playBlock(mode) {
    if (pending().length) { toast('Answer your phone first.', 'warn'); setTab('phone'); return; }
    if (!canGo()) { toast(waitText(), 'warn'); return; }
    syncRival();
    const B = curBlock(); if (!B) return seasonEnd();
    const k = B.to - B.from, order = bigOrder(B);
    const before = { apps: S.career.apps + S.season.st.apps, goals: S.career.goals + S.season.st.goals + S.season.st.cupGoals, inj: S.injury };
    if (S.plan.eve === 'charity' && !S.flags.charityScene) { S.flags.charityScene = true; scene('charity', 'A visit to the children\'s ward', 'Signed shirts, a hundred selfies, and one kid who wouldn\'t let go of your hand.'); }
    if (S.flags.kidYear && S.year >= S.flags.kidYear + 3 && !S.flags.mascot && B.from === 0) { S.flags.mascot = true; scene('mascot', 'Your kid is the mascot today', 'Small hand in yours all the way down the tunnel. Forget the match, this is the day.'); }
    const rep = { block: B.name, lines: [], results: [], featured: [], gains: {}, goals: 0, apps: 0, start: { ovr: ovrOf(S.p), money: S.money, pos: standings().indexOf(S.club) + 1 } };
    const tr = TRAINING.find((t) => t.id === S.plan.train), ev = EVENING.find((e) => e.id === S.plan.eve) || EVENING[0];
    // the plan for the block
    if (S.injury > 0) rep.lines.push('Rehab with the physios.');
    else if (tr.skill) rep.gains[tr.skill] = trainGain(tr.skill, k);
    if (ev.need === 'partner' && !S.rel) S.plan.eve = 'home';
    else {
      applyEffects(scaleFx(ev.e, k / 2));
      if (ev.skill) rep.gains[ev.skill] = (rep.gains[ev.skill] || 0) + trainGain(ev.skill, k / 4);
      if (ev.pay) S.money += Math.round((100 + S.fame * S.fame * 4) * k / 2 * 0.55);
      if (ev.risk) {
        const r = rnd();
        if (r < 0.15) { applyEffects({ fame: -3, mgr: -6 }); scene('tabloid', 'You made the Sunday papers', 'Not the back page. The gaffer has seen it.'); rep.lines.push('Photos of your night out are in the papers. The manager is not happy.'); }
        else if (r < 0.4 && !S.rel) { applyEffects({ partner: true }); rep.lines.push(`You met ${S.rel.name} on your night out.`); }
      }
    }
    // the manager names his squads for the month; your big match is the most important one you're picked for
    const sels = {}; for (let r = B.from; r < B.to; r++) sels[r] = myFixture(r) && S.injury <= 0 ? selection() : null;
    const featR = order.find((r) => sels[r]);
    const afterRound = (r) => {
      simRoundOthers(r); upkeep(rep);
      S.energy = clamp(S.energy - (S.injury > 0 ? -5 : tr.cost / 2), 0, 100);
    };
    const step = (r) => {
      if (r >= B.to) return finish();
      S.season.r = r;
      const fx = myFixture(r);
      if (!fx) { afterRound(r); return step(r + 1); }
      const [h, a] = fx, sel = S.injury > 0 ? null : sels[r], feat = r === featR && !!sel;
      const m = buildMatch({ home: teamOf(club(h)), away: teamOf(club(a)), us: h === S.club ? 'home' : 'away', comp: D.LEAGUES[S.season.lg].name, sel });
      if (feat && mode === 'play' && sel === 'sub') toast('You start on the bench. Be ready.');
      runMatch(m, feat ? mode : 'auto', (res) => { finishOurMatch(m, res, rep, feat); afterRound(r); step(r + 1); });
    };
    const finish = () => {
      S.season.r = B.to;
      if (!rep.apps && S.injury <= 0) rep.lines.push('Not picked once this month. Time to impress in training.');
      cupTies(rep, mode, () => {
        newMessages(1); newMessages(0.35); groupChat(rep); januaryAgent(B);
        rep.end = { ovr: ovrOf(S.p), money: S.money, pos: standings().indexOf(S.club) + 1 };
        if (S.online) {
          const rc = rivalClub(), h2 = rc && rep.featured.concat(rep.results).find((l) => (l.line || l).opp === rc && !(l.line || l).cup);
          if (h2) rep.lines.push(`Head-to-head with ${rivalName()}: the full-time score is confirmed once they finish the month too.`);
          const ra = rep.featured.map((f) => f.line.rating).filter(Boolean);
          S.online.done++; S.online.last = { n: S.online.done, block: B.name, goals: rep.goals, apps: rep.apps, avg: ra.length ? ra.reduce((a, b) => a + b, 0) / ra.length : 0, pos: rep.end.pos };
        }
        save(); publish();
        monthScenes(rep, before);
        playScenes().then(() => weekReport(rep));
      });
    };
    step(B.from);
  }

  function monthScenes(rep, before) {
    const lines = rep.featured.map((f) => f.line).concat(rep.results), st = S.season.st, c = myClub();
    const goalsNow = S.career.goals + st.goals + st.cupGoals;
    const scored = lines.find((l) => l.goals > 0), hat = lines.find((l) => l.goals >= 3);
    if (before.apps === 0 && rep.apps > 0) scene('debut', `Your ${c.name} debut`, `${S.p.age} years old. The noise hits you halfway down the tunnel.`);
    if (before.goals === 0 && goalsNow > 0 && scored) scene('firstgoal', 'Your first senior goal', `Against ${club(scored.opp).name}. You'll remember that slide for the rest of your life.`, { opp: club(scored.opp).p });
    else if (hat) scene('hattrick', `Hat-trick against ${club(hat.opp).name}`, 'The match ball is yours. Get the lads to sign it.');
    if (rep.cupWon) scene('cupwin', `${S.season.cup.name} winners!`, 'Up the steps, shake a hand, lift it. Nothing has ever felt this heavy.');
    if (before.inj >= 3 && S.injury <= 0) scene('comeback', 'Back in full training', 'Weeks of the gym and the physio\'s room. The grass has never smelt so good.');
    if (before.goals < 100 && goalsNow >= 100) scene('coach', '100 career goals', 'Your old academy coach was in the stand. Same flat cap. First on his feet.');
    if (rep.late) scene('lastminute', `Last-minute winner against ${rep.late}`, 'The stand went up like it was the cup final. Nobody\'s leaving yet.');
    if (rep.red) scene('redcard', `Sent off against ${rep.red}`, 'The long walk. Three games in the stand to think about it.');
    if (rep.injured && S.injury >= 3 && !S.season.injScene) S.season.injScene = true, scene('injury', 'Stretchered off', (rep.lines.find((l) => l.startsWith('Injured')) || '').replace(/^Injured in the /, 'In the '));
    if (!rep.apps && S.injury <= 0 && !rep.injured && !S.season.benchScene && S.season.r > 6) { S.season.benchScene = true; scene('bench', 'Another month in the dugout', 'Coat zipped up, rain coming in sideways. Keep working.'); }
    const rc = S.online && rivalClub(), h2 = rc && lines.find((l) => l.opp === rc && !l.cup);
    if (h2) scene('derby', `You v ${rivalName()}`, `${club(rc).name}, and the one result you both care about.`, { rival: rivalCtx() });
  }

  // Cup ties due by this point of the season. Early rounds are simulated; from the quarter-finals they're yours to play.
  function cupOpponent() {
    const cup = S.season.cup, cc = D.LEAGUES[S.season.lg].c, mine = clubsIn(S.season.lg);
    const lgQ = mine.reduce((a, c) => a + c.q, 0) / mine.length, target = lgQ - 6 + cup.round * 3 + gauss() * 6;
    let pool = D.CLUBS.map((c) => club(c.id)).filter((c) => c.id !== S.club && D.LEAGUES[c.league].c === cc);
    if (pool.length < 4) pool = D.CLUBS.map((c) => club(c.id)).filter((c) => c.id !== S.club);
    return pick(pool.sort((x, y) => Math.abs(x.q - target) - Math.abs(y.q - target)).slice(0, 4));
  }
  function cupTies(rep, mode, done) {
    const cup = S.season.cup, due = Math.floor((S.season.r / S.season.rounds.length) * 6);
    const next = () => {
      if (cup.out || cup.won || cup.round >= due) return done();
      const opp = cupOpponent(), home = rnd() < 0.5, sel = S.injury > 0 ? null : selection(), name = CUP_ROUNDS[cup.round];
      const m = buildMatch({ home: teamOf(home ? myClub() : opp), away: teamOf(home ? opp : myClub()), us: home ? 'home' : 'away', comp: `${cup.name} · ${name}`, sel });
      const playIt = mode === 'play' && !!sel && cup.round >= 3;
      runMatch(m, playIt ? 'play' : 'auto', (res) => {
        const side = home ? 0 : 1, gf = res.score[side], ga = res.score[1 - side];
        let through = gf > ga, how = '';
        if (gf === ga) { through = rnd() < clamp(0.5 + (myClub().q - opp.q) / 40, 0.2, 0.8); how = through ? ', won on penalties' : ', lost on penalties'; }
        finishOurMatch(m, res, rep, playIt, true);
        if (through) { cup.round++; rep.lines.push(`${cup.name} ${name.toLowerCase()}: ${gf}–${ga} against ${opp.name}${how}. Through.`); if (cup.round >= 6) { cup.won = true; rep.lines.push(`${cup.name} winners!`); rep.cupWon = true; } }
        else { cup.out = true; rep.lines.push(`Out of the ${cup.name}: ${gf}–${ga} against ${opp.name} in the ${name.toLowerCase()}${how}.`); }
        next();
      });
    };
    next();
  }

  // The squad group chat reacts to your month.
  function groupChat(rep) {
    if (rnd() > 0.6 || !S.mates) return;
    const mate = pick(S.mates), first = S.p.first, f = rep.featured[0];
    const lines = rep.goals >= 2 ? [`${first} on fire. Drinks on you this weekend.`, `Someone stop ${first}. Actually don't.`]
      : rep.goals === 1 ? ['Lovely finish mate. Knew you had it in you.', 'Gaffer was buzzing with that goal.']
      : f && f.res.chances.length >= 2 ? ['You owe me a fiver for that miss.', 'Extra finishing on Monday? I\'ll feed you.']
      : !rep.apps ? ['Keep your head up. Your chance is coming.', 'Gaffer will come round. Keep going in training.']
      : ['Big month lads. Keep it going.', 'Who\'s up for golf on Wednesday?'];
    msg('Squad group chat', mate, pick(lines));
  }
  // In January your agent may bring a pre-agreement for a summer move.
  function januaryAgent(B) {
    if (B.name !== 'January' || S.preAgree) return;
    const o = ovr(), cur = myClub();
    const pool = D.CLUBS.map((c) => club(c.id)).filter((c) => c.id !== cur.id && c.q > cur.q + 2 && c.q <= o + 4 + S.fame / 12);
    if (!pool.length || rnd() > 0.18 + S.fame / 300 + (S.flags.agent ? 0.15 : 0)) return;
    const c = pick(pool), wage = Math.round(wageFor(o, c.q) * (1.1 + S.fame / 150) / 50) * 50, years = 3 + ((rnd() * 2) | 0), pre = { id: c.id, wage, years };
    msg('Your agent', `${c.name} want you`, `${c.name} (${D.LEAGUES[c.league].name}) have been in touch. They'll sign you in the summer on ${money(wage)} a week for ${years} years. Shall I agree it now?`, 'dyn', {
      a: { label: 'Agree the summer move', outs: [{ p: 0.75, e: { pre, mgr: -3 }, t: 'Done. You join them in the summer' }, { p: 0.25, e: { pre, mgr: -10, fame: 2 }, t: 'It leaks to the press. The manager is furious' }] },
      b: { label: 'Stay focused here', outs: [{ p: 1, e: { mgr: 4, morale: 2 }, t: 'The manager hears you turned them down' }] },
    });
  }
  function simRoundOthers(r) { for (const [h, a] of S.season.rounds[r]) { if (h === S.club || a === S.club) continue; const [x, y] = world(`g:${S.year}:${r}:${h}:${a}`, () => simGame(h, a)); record(h, a, x, y); } }
  function finishOurMatch(m, res, rep, featured, cup) {
    const side = m.us === 'home' ? 0 : 1, [h, a] = [m.home.id, m.away.id];
    if (!cup) record(h, a, res.score[0], res.score[1]);
    const st = S.season.st, opp = m.us === 'home' ? m.away : m.home;
    const line = { r: S.season.r, c: S.club, opp: opp.id, home: m.us === 'home', gf: res.score[side], ga: res.score[1 - side], sel: m.sel, rating: null, goals: 0, cup: cup ? m.comp : null };
    if (m.sel) {
      const rt = rateMatch(m, res);
      st.apps++; if (m.sel === 'start') st.starts++; if (cup) st.cupGoals += rt.goals; else st.goals += rt.goals; rep.goals += rt.goals; rep.apps++; st.assists += m.assists; st.ratings.push(rt.rating); st.chances += res.chances.length;
      line.rating = rt.rating; line.goals = rt.goals; line.assists = m.assists;
      S.form.push(rt.rating); if (S.form.length > 6) S.form.shift();
      S.mgr = clamp(S.mgr + (rt.rating - 6.6) * 4, 0, 100);
      S.morale = clamp(S.morale + (rt.rating - 6.5) * 3 + (line.gf > line.ga ? 2 : line.gf < line.ga ? -2 : 0), 0, 100);
      S.fame = clamp(S.fame + rt.goals * 0.18 * (0.5 + myClub().q / 100) * (1 - S.fame / 105), 0, 100);
      S.energy = clamp(S.energy - (m.sel === 'start' ? 20 : 9), 0, 100);
      S.money += rt.goals * Math.round(S.contract.wage * 0.25);
      // match experience
      for (const s of Object.keys(SKILLS)) trainGain(s, 0.12);
      // injury risk
      if (rnd() < 0.012) { rt.rating = Math.max(4.5, rt.rating - 1.6); line.rating = rt.rating; S.form[S.form.length - 1] = rt.rating; S.ban = 3; S.mgr = clamp(S.mgr - 6, 0, 100); rep.red = opp.name; rep.lines.push(`Sent off against ${opp.name}. A three-match ban.`); }
      const late = (res.chances || []).filter((x) => x.goal && x.min >= 85);
      if (late.length && line.gf - line.ga === 1 && !rep.late) rep.late = opp.name;
      if (rnd() < 0.015 + (S.energy < 30 ? 0.08 : 0)) { S.injury = 1 + ((rnd() * 6) | 0); rep.lines.push(`Injured in the ${opp.name} game: out for ${S.injury} week${S.injury > 1 ? 's' : ''}.`); rep.injured = true; }
    }
    S.season.results.push(line);
    if (featured) rep.featured.push({ m, res, line });
    else rep.results.push(line);
  }
  function upkeep(rep) {
    S.money += weekly().net;
    S.energy = clamp(S.energy + 13 + perk('energy'), 0, 100);
    S.morale = clamp(S.morale + perk('morale') + (S.rel && S.rel.stage === 'married' ? 0.5 : 0) + (50 - S.morale) * 0.03, 0, 100);
    const C = S.career, fT = clamp((ovr() - 50) * 1.5 + (myClub().q - 50) * 0.5 + Math.min(C.caps, 60) * 0.35 + (C.trophies.length + C.awards.length) * 1.5, 0, 100);
    S.fame = clamp(S.fame + (fT - S.fame) * 0.02 + perk('fame') * 0.4, 0, 100);
    if (S.injury > 0) S.injury--;
    if (S.rel) {
      S.rel.weeks++;
      if (S.plan.eve !== 'date') S.rel.lvl = clamp(S.rel.lvl - 2 + perk('rel'), 0, 100);
      if (S.rel.lvl < 12 && S.rel.stage !== 'married') { rep.lines.push(`${S.rel.name} has ended things. "You're never here."`); S.rel = null; S.morale = clamp(S.morale - 15, 0, 100); }
    }
  }
  function cupTie(rep) {
    const cup = S.season.cup, n = S.season.rounds.length;
    if (cup.out || cup.won) return;
    const due = Math.floor((S.season.r / n) * 6);
    while (cup.round < due && !cup.out) {
      const lgQ = clubsIn(S.season.lg).reduce((a, c) => a + c.q, 0) / clubsIn(S.season.lg).length;
      const p = clamp(0.55 + (myClub().q - lgQ) / 40 - cup.round * 0.04, 0.12, 0.9);
      const names = ['Third round', 'Fourth round', 'Fifth round', 'Quarter-final', 'Semi-final', 'Final'];
      const sel = selection(), g = sel ? poisson((sel === 'start' ? 0.42 : 0.15) * (POS[S.p.pos].n / 3)) : 0;
      S.season.st.cupGoals += g;
      if (rnd() < p) { cup.round++; rep.lines.push(`${cup.name} ${names[cup.round - 1]}: through${g ? `, and you scored ${g}` : ''}.`); if (cup.round >= 6) { cup.won = true; rep.lines.push(`${cup.name} winners!`); break; } }
      else { cup.out = true; rep.lines.push(`Knocked out of the ${cup.name} in the ${names[cup.round].toLowerCase()}.`); }
    }
  }

  // The month's back page: a headline, your big match, the other results and the news.
  function headline(rep) {
    const L = S.p.last.toUpperCase(), C = myClub().short.toUpperCase(), d = rep.start.pos - rep.end.pos;
    if (rep.cupWon) return `${C} LIFT THE CUP`;
    if (rep.injured) return `BLOW FOR ${L}: INJURED`;
    if (rep.goals >= 4) return `${L} CAN'T STOP SCORING`;
    if (rep.goals >= 2) return pick([`${L} STRIKES AGAIN`, `DOUBLE TROUBLE FROM ${L}`, `${L} THE HERO`]);
    if (rep.goals === 1) return pick([`${L} ON TARGET`, `${L} DELIVERS`, `ONE FOR ${L}`]);
    if (!rep.apps) return `${L} LEFT OUT IN THE COLD`;
    if (d >= 3) return `${C} ON THE MARCH`;
    if (d <= -3) return `CRISIS AT ${C}`;
    return pick([`QUIET MONTH FOR ${L}`, `${L} STILL WAITING`, `NO JOY FOR ${L}`]);
  }
  function matchBox(f) {
    const L = f.line, res = L.gf > L.ga ? 'win' : L.gf < L.ga ? 'loss' : 'draw';
    const homeId = L.home ? S.club : L.opp, awayId = L.home ? L.opp : S.club;
    return `<div class="rep-match ${res}"><small class="rm-comp">${esc(f.m.comp)}</small><div class="rm-teams">${badge(club(homeId), 40)}<b>${L.home ? `${L.gf} – ${L.ga}` : `${L.ga} – ${L.gf}`}</b>${badge(club(awayId), 40)}</div><p>${L.home ? 'vs' : 'at'} ${esc(club(L.opp).name)}</p>
      ${L.rating ? `<div class="rm-rating"><span>Your rating</span><b>${L.rating.toFixed(1)}</b></div>` : '<p class="note">You didn\'t play.</p>'}
      <div class="rm-chances">${f.res.chances.map((c) => `<span class="ch ${c.goal ? 'g' : ''}" title="${esc(M.TYPES[c.type].name)}"><i>${c.goal ? 'Goal' : c.outcome === 'save' ? 'Saved' : c.outcome === 'post' ? 'Post' : c.outcome === 'blocked' ? 'Blocked' : 'Missed'}</i> <small>${esc(M.TYPES[c.type].name)}</small></span>`).join('') || (L.rating ? '<span class="note">No chances fell your way.</span>' : '')}${L.assists ? `<span class="ch a"><i>Assist</i> <small>${L.assists > 1 ? '×' + L.assists : ''}</small></span>` : ''}</div></div>`;
  }
  function weekReport(rep) {
    const dO = rep.end.ovr - rep.start.ovr, dM = rep.end.money - rep.start.money, pos = rep.end.pos, was = rep.start.pos;
    const gains = Object.entries(rep.gains).filter(([, v]) => v > 0.05).map(([k, v]) => `<span class="pill">+${v.toFixed(1)} ${SK_SHORT[k]}</span>`).join('');
    const res = rep.results.map((l) => `<li class="${l.gf > l.ga ? 'w' : l.gf < l.ga ? 'l' : 'd'}"><span>${l.gf > l.ga ? 'W' : l.gf < l.ga ? 'L' : 'D'}</span><div>${badge(club(l.opp), 18)} ${l.home ? '' : '@ '}${esc(club(l.opp).short)}${l.cup ? ' <em>cup</em>' : ''}</div><b>${l.gf}–${l.ga}</b><i>${l.rating ? l.rating.toFixed(1) + (l.goals ? ` · ${l.goals}g` : '') : '–'}</i></li>`).join('');
    const end = S.season.r >= S.season.rounds.length;
    $('#modal-body').innerHTML = `<div class="paper-mast"><b>The Back Page</b><span>${esc(rep.block)} · ${S.year}/${String((S.year + 1) % 100).padStart(2, '0')}</span></div>
      <h2 class="headline">${esc(headline(rep))}</h2>
      ${rep.featured.map(matchBox).join('')}
      ${res ? `<h4 class="rep-sub">The rest of the month</h4><ul class="rep-results">${res}</ul>` : ''}
      <p class="rep-table">${esc(D.LEAGUES[S.season.lg].name)}: <b>${ordinal(pos)}</b>${pos !== was ? ` <span class="${pos < was ? 'up' : 'down'}">${pos < was ? 'up' : 'down'} from ${ordinal(was)}</span>` : ''}</p>
      <div class="rep-row">${gains}<span class="pill ${dO >= 0 ? 'up' : 'down'}">OVR ${dO >= 0 ? '+' : ''}${dO.toFixed(1)}</span><span class="pill">${dM >= 0 ? '+' : ''}${money(dM)}</span></div>
      ${rep.lines.length ? `<ul class="rep-lines">${rep.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}
      ${pending().length ? `<p class="lead">Your phone: ${pending().length} message${pending().length > 1 ? 's' : ''} waiting for an answer.</p>` : ''}
      <div class="actions"><button class="btn" id="rep-ok">${end ? 'Season review' : pending().length ? 'Check your phone' : 'Continue'}</button></div>`;
    openModal(); $('#modal-body').scrollTop = 0;
    $('#rep-ok').onclick = () => { closeModal(); if (end) seasonEnd(); else { renderHub(); if (pending().length) setTab('phone'); } };
  }
  function openModal() { $('#modal').hidden = false; }
  function closeModal() { $('#modal').hidden = true; }

  // ---------------- season end ----------------
  function seasonEnd() {
    const sea = S.season, order = standings(), place = order.indexOf(S.club) + 1, L = D.LEAGUES[sea.lg], st = sea.st;
    const avg = st.ratings.length ? st.ratings.reduce((a, b) => a + b, 0) / st.ratings.length : 0;
    const honours = [], awards = [];
    if (place === 1) honours.push(L.name + ' champions');
    if (sea.cup.won) honours.push(sea.cup.name);
    if (place <= 4 && L.top && myClub().q >= 80 && rnd() < 0.12 + (myClub().q - 80) / 60) honours.push('Champions Cup');
    const topRival = Math.round((L.top ? 19 : 17) + rnd() * 9);
    if (st.goals > topRival) awards.push('Golden Boot');
    if (avg >= 7.35 && st.apps >= sea.rounds.length * 0.6) awards.push('Player of the Season');
    if (S.p.age <= 21 && avg >= 7.0 && st.apps >= sea.rounds.length * 0.5) awards.push('Young Player of the Year');
    const o = ovr();
    if (L.top && o >= 87 && st.goals + st.cupGoals >= 25 && rnd() < 0.25 + (o - 87) * 0.08 + honours.length * 0.1) awards.push('World Player of the Year');
    // promotion and relegation for your club
    let moved = '', moveRec = null;
    if (place <= 2 && L.up) { const up = D.LEAGUES[L.up]; const bottom = clubsIn(L.up).sort((a, b) => a.q - b.q)[0]; S.leagues[S.club] = L.up; if (bottom) S.leagues[bottom.id] = sea.lg; S.q[S.club] = Math.max(myClub().q, up.lo + 2); moveRec = { y: S.year, club: S.club, to: L.up, swap: bottom && bottom.id, swapTo: sea.lg, q: S.q[S.club] }; moved = `Promoted to the ${up.name}!`; honours.push(`Promotion to the ${up.name}`); }
    else if (place > order.length - 3 && L.down) { const dn = D.LEAGUES[L.down]; const best = clubsIn(L.down).sort((a, b) => b.q - a.q)[0]; S.leagues[S.club] = L.down; if (best) S.leagues[best.id] = sea.lg; moveRec = { y: S.year, club: S.club, to: L.down, swap: best && best.id, swapTo: sea.lg }; moved = `Relegated to the ${dn.name}.`; }
    // development
    const before = ovrOf(S.p), age = S.p.age, mins = st.apps / Math.max(1, sea.rounds.length);
    for (const k of Object.keys(SKILLS)) {
      let d = 0;
      if (age <= 26) d = Math.max(0, S.p.pot - before) * (age <= 19 ? 0.11 : age <= 23 ? 0.08 : 0.04) * (0.6 + mins * 0.6);
      else if (age >= 30) d = -(age - 29) * (k === 'pace' ? 1.1 : 0.55) * (S.flags.diet ? 0.6 : 1) * (0.7 + rnd() * 0.6);
      S.p.skills[k] = clamp(S.p.skills[k] + d + gauss() * 0.4, 20, 99);
    }
    const after = ovrOf(S.p);
    // international
    const n = nation(S.p.nat), called = S.p.age >= 18 && after >= n.q - 9;
    let caps = 0, ig = 0; if (called) { caps = 4 + ((rnd() * 5) | 0); ig = poisson(caps * 0.28 * (POS[S.p.pos].n / 3)); }
    const C = S.career;
    C.apps += st.apps; C.goals += st.goals + st.cupGoals; C.assists += st.assists; C.caps += caps; C.intGoals += ig;
    C.trophies.push(...honours.map((h) => ({ name: h, year: S.year }))); C.awards.push(...awards.map((a) => ({ name: a, year: S.year })));
    C.peak = Math.max(C.peak, Math.round(after));
    C.seasons.push({ year: S.year, club: S.club, lg: sea.lg, place, apps: st.apps, goals: st.goals + st.cupGoals, assists: st.assists, rating: Math.round(avg * 100) / 100, ovr: Math.round(after), honours: [...honours, ...awards] });
    S.fame = clamp(S.fame + honours.length * 4 + awards.length * 6 + (called ? 3 : 0), 0, 100);
    S.review = { place, size: order.length, lg: L.name, apps: st.apps, goals: st.goals + st.cupGoals, assists: st.assists, avg, d: after - before, ovr: after, honours, awards, moved, called, caps, ig, cup: sea.cup };
    if (S.online) { S.online.done++; S.online.moves = (S.online.moves || []).filter((m) => m.y >= S.year - 1); if (moveRec) S.online.moves.push(moveRec); }
    S.p.age++; S.contract.years--;
    S.phase = 'review'; save(); publish();
    if (place === 1) scene('title', `${L.name} champions`, `${S.year}/${String((S.year + 1) % 100).padStart(2, '0')}. They'll print this one on a mug.`);
    if (honours.includes('Champions Cup')) scene('cupwin', 'Champions Cup winners', 'The biggest night in club football, and you were there for all of it.');
    if (moved.startsWith('Promoted')) scene('promotion', moved.replace('!', ''), 'Open-top bus, the whole town out, and a scarf that isn\'t coming off.');
    if (moved.startsWith('Relegated')) scene('relegation', moved.replace('.', ''), 'Sat on the wet grass long after everyone else had gone in.');
    awards.forEach((a) => scene('award', a, a === 'Golden Boot' ? `${st.goals} league goals. Nobody scored more.` : 'Black tie, a short speech, and your mum crying at table nine.', { label: a }));
    if (C.seasons.filter((x) => x.club === S.club).length === 10 && !S.flags['tm' + S.club]) { S.flags['tm' + S.club] = true; scene('testimonial', `Ten years at ${myClub().name}`, 'A testimonial, a packed house and a guard of honour from both teams.'); }
    if (S.rel && S.rel.stage === 'married' && !S.flags.kidYear && rnd() < 0.45) { S.flags.kidYear = S.year; msg(S.rel.name, 'Big news', 'Sit down. We\'re having a baby.'); }
    if (called && C.caps === caps) scene('anthem', `Called up by ${nation(S.p.nat).name}`, 'Hand on your heart. You only mouth half the words.');
    playScenes().then(renderReview);
  }
  function renderReview() {
    const r = S.review;
    show('s-review');
    const zone = r.moved.startsWith('Promoted') || r.place === 1 ? 'top' : r.moved.startsWith('Relegated') ? 'drop' : r.place <= 4 ? 'good' : '';
    $('#review').innerHTML = `<div class="rev-head"><small>${S.year}/${String((S.year + 1) % 100).padStart(2, '0')} · ${esc(r.lg)}</small><h2>Season <em>review</em></h2></div>
      <div class="rev-grid"><div class="big-place ${zone}"><b>${ordinal(r.place)}</b><span>of ${r.size}</span></div>
      <div class="stat-tiles"><div><b>${r.apps}</b><small>Apps</small></div><div><b>${r.goals}</b><small>Goals</small></div><div><b>${r.assists}</b><small>Assists</small></div><div><b>${r.avg ? r.avg.toFixed(2) : '–'}</b><small>Avg rating</small></div><div><b class="${r.d >= 0 ? 'up' : 'down'}">${r.d >= 0 ? '+' : ''}${r.d.toFixed(1)}</b><small>OVR → ${Math.round(r.ovr)}</small></div><div><b>${r.caps}</b><small>Caps</small></div></div></div>
      <div class="honours">${r.honours.map((h) => `<span class="trophy">${esc(h)}</span>`).join('')}${r.awards.map((h) => `<span class="trophy award">${esc(h)}</span>`).join('')}${!r.honours.length && !r.awards.length ? '<p class="note">No silverware this year.</p>' : ''}</div>
      ${r.moved ? `<p class="lead">${esc(r.moved)}</p>` : ''}${r.called ? `<p class="lead">${flag(S.p.nat, 22)} ${r.caps} caps for ${esc(nation(S.p.nat).name)} this season${r.ig ? `, ${r.ig} goal${r.ig > 1 ? 's' : ''}` : ''}.</p>` : ''}
      <div class="actions"><button class="btn" id="rev-go">${tourneyName(S.year + 1) && r.called ? 'On to the summer tournament' : 'Open the transfer window'}</button></div>`;
    $('#rev-go').onclick = () => { if (tourneyName(S.year + 1) && r.called) startTourney(); else openWindow(); };
  }

  // ---------------- international tournaments ----------------
  function tourneyName(y) { return y % 4 === 2 ? 'World Cup' : y % 4 === 0 ? 'Continental Championship' : null; }
  function startTourney() {
    const n = nation(S.p.nat), opps = D.NATIONS.filter((x) => x.code !== n.code).sort(() => rnd() - 0.5);
    S.tour = { name: `${S.year + 1} ${tourneyName(S.year + 1)}`, stage: 0, opps: opps.slice(0, 7), log: [], out: false, goals: 0 };
    // group stage, simulated
    let ptsG = 0;
    for (let i = 0; i < 3; i++) { const o = S.tour.opps[i]; const a = poisson(lam(n.q, o.q, false)), b = poisson(lam(o.q, n.q, false)); const g = Math.min(a, poisson(0.35 * POS[S.p.pos].n / 3)); S.tour.goals += g; ptsG += a > b ? 3 : a === b ? 1 : 0; S.tour.log.push(`Group: ${n.name} ${a}–${b} ${o.name}${g ? ` (you ${g})` : ''}`); }
    if (ptsG < 4 && rnd() < 0.7) { S.tour.out = true; S.tour.log.push('Out in the group stage.'); }
    S.phase = 'tour'; save(); renderTourney();
  }
  function renderTourney() {
    const T = S.tour, n = nation(S.p.nat), stages = ['Round of 16', 'Quarter-final', 'Semi-final', 'Final'];
    show('s-tour');
    const next = !T.out && !T.won ? stages[T.stage] : null, opp = next ? T.opps[3 + T.stage] : null;
    $('#tour').innerHTML = `<div class="rev-head"><small>${flag(S.p.nat, 22)} ${esc(n.name)}</small><h2>${esc(T.name)}</h2></div>
      <ul class="rep-lines">${T.log.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
      ${next ? `<div class="next-tie"><small>${next}</small><div class="rm-teams">${flag(n.code, 46)}<b>v</b>${flag(opp.code, 46)}</div><p>${esc(n.name)} v ${esc(opp.name)}</p><div class="actions"><button class="btn" id="t-play">Play your chances</button><button class="btn ghost" id="t-sim">Simulate</button></div></div>`
        : `<p class="lead">${T.won ? `${esc(n.name)} win the ${esc(tourneyName(S.year + 1))}!` : 'The tournament is over for you.'}</p><div class="actions"><button class="btn" id="t-done">Open the transfer window</button></div>`}`;
    if (next) {
      const go = (mode) => {
        const m = buildMatch({ home: natTeam(n.code), away: natTeam(opp.code), us: 'home', comp: `${T.name} · ${next}`, sel: rnd() < 0.85 ? 'start' : 'sub' });
        runMatch(m, mode, (res) => {
          const goals = res.chances.filter((c) => c.goal).length; T.goals += goals; S.career.intGoals += goals; S.career.caps++;
          let [a, b] = res.score; let line = `${next}: ${n.name} ${a}–${b} ${opp.name}${goals ? ` (you ${goals})` : ''}`;
          let win = a > b;
          if (a === b) { win = rnd() < clamp(0.5 + (n.q - opp.q) / 40, 0.25, 0.75); line += win ? ', won on penalties' : ', lost on penalties'; }
          T.log.push(line);
          if (!win) T.out = true; else if (T.stage === 3) { T.won = true; scene('intlwin', `${n.name} win the ${tourneyName(S.year + 1)}`, 'A whole country singing your name. Remember every second.'); S.career.trophies.push({ name: tourneyName(S.year + 1), year: S.year + 1 }); S.fame = clamp(S.fame + 12, 0, 100); } else T.stage++;
          save(); playScenes().then(renderTourney);
        });
      };
      $('#t-play').onclick = () => go('play'); $('#t-sim').onclick = () => go('auto');
    } else $('#t-done').onclick = openWindow;
  }

  // ---------------- transfer window ----------------
  function openWindow() {
    const o = ovr(), cur = myClub(), offers = [], age = S.p.age + 1;
    // turning 18 on a scholarship: the club either offers your first pro deal or lets you go
    const firstPro = S.p.age < 18 && age >= 18;
    if (firstPro) { S.contract.years = 0; if (S.mgr >= 30 || o >= cur.q - 20) offers.push({ id: cur.id, kind: 'renew', first: true, years: 2 + ((rnd() * 2) | 0), wage: wageFor(o, cur.q, age) }); }
    else if (S.contract.years <= 0 || rnd() < 0.5) {
      if (S.mgr >= 35 || o >= cur.q - 3) offers.push({ id: cur.id, kind: 'renew', years: 2 + ((rnd() * 3) | 0), wage: Math.max(S.contract.wage, Math.round(wageFor(o, cur.q, age) * (1 + S.fame / 200) / 50) * 50) });
    }
    const pool = D.CLUBS.map((c) => club(c.id)).filter((c) => c.id !== cur.id && c.q >= o - 11 && c.q <= o + 3 + S.fame / 12);
    const homeC = D.LEAGUES[cur.league].c, big = ['ENG', 'ESP', 'ITA', 'GER', 'FRA'];
    const appeal = (c) => c.q + (D.LEAGUES[c.league].c === homeC ? 6 : 0) + (big.includes(D.LEAGUES[c.league].c) ? 5 : 0) + (D.LEAGUES[c.league].top ? 3 : 0) + rnd() * 10;
    pool.forEach((c) => c._a = appeal(c)); pool.sort((a, b) => b._a - a._a);
    const want = 2 + (S.fame > 30 ? 1 : 0) + (S.flags.agent ? 1 : 0);
    for (const c of pool.slice(0, want)) offers.push({ id: c.id, kind: 'transfer', years: 2 + ((rnd() * 4) | 0), wage: Math.round(wageFor(o, c.q, age) * (1 + S.fame / 220) * (0.9 + rnd() * 0.3) / 50) * 50 });
    if (S.p.age <= 21 && S.role !== 'starter') { const lo = D.CLUBS.map((c) => club(c.id)).filter((c) => c.q <= o + 2 && c.q >= o - 8 && c.id !== cur.id).sort(() => rnd() - 0.5)[0]; if (lo) offers.push({ id: lo.id, kind: 'loan', years: 1, wage: S.contract.wage }); }
    if (S.preAgree) { offers.unshift({ ...S.preAgree, kind: 'pre' }); S.preAgree = null; }
    S.window = { offers }; S.phase = 'window'; save();
    const bids = offers.filter((x) => x.kind === 'transfer').length;
    if (bids >= 2 && S.fame >= 18 && !S.flags['dl' + S.year]) { S.flags['dl' + S.year] = true; scene('deadline', 'Deadline day', `${bids} clubs on the phone to your agent. Sky's parked outside the gates.`); }
    playScenes().then(renderWindow);
  }
  function renderWindow() {
    const W = S.window, cur = myClub(), mustMove = S.contract.years <= 0 && !W.offers.some((x) => x.kind === 'renew');
    show('s-window');
    const row = (x, i) => { const c = club(x.id), role = roleFor(ovr(), c.q); const kind = x.kind === 'renew' ? 'stay' : x.kind, dW = x.wage - S.contract.wage;
      return `<button class="offer k-${kind}" data-i="${i}">${badge(c, 52)}<div><small class="o-kind">${x.first ? 'First professional contract' : x.kind === 'renew' ? 'New contract' : x.kind === 'pre' ? 'Agreed in January' : x.kind === 'loan' ? 'Season-long loan' : 'Transfer offer'}</small><b>${esc(c.name)}</b><span>${esc(D.LEAGUES[c.league].name)} · squad ${c.q}</span></div><div class="o-terms"><b>${money(x.wage)}<small>/wk</small></b><em class="${dW >= 0 ? 'up' : 'down'}">${dW >= 0 ? '+' : '−'}${money(Math.abs(dW))} on now</em><span>${x.years} yr${x.years > 1 ? 's' : ''}</span><i class="role r-${role}">${ROLES[role].name}</i></div></button>`; };
    $('#window').innerHTML = `<div class="rev-head"><small>Summer ${S.year + 1}</small><h2>Transfer <em>window</em></h2></div>
      <p class="lead">${S.contract.years > 0 ? `You have ${S.contract.years} year${S.contract.years > 1 ? 's' : ''} left at ${esc(cur.name)} on ${money(S.contract.wage)} a week.` : mustMove ? `Your contract at ${esc(cur.name)} has run out and they haven't offered a new one.` : `Your contract at ${esc(cur.name)} has run out.`}</p>
      <div class="offers">${W.offers.map(row).join('') || '<p class="note">No offers this summer.</p>'}</div>
      <div class="actions">${!mustMove ? `<button class="btn ghost" id="w-stay">${S.contract.years > 0 ? 'Stay where you are' : 'Sign a one-year deal'}</button>` : ''}${S.p.age >= 32 ? '<button class="btn ghost" id="w-retire">Retire</button>' : ''}</div>`;
    $$('#window .offer').forEach((b) => b.onclick = () => takeOffer(W.offers[+b.dataset.i]));
    const stay = $('#w-stay'); if (stay) stay.onclick = () => { if (S.contract.years <= 0) S.contract = { years: 1, wage: Math.round(wageFor(ovr(), cur.q, S.p.age + 1) * 0.85 / 50) * 50 }; nextSeason(); };
    const ret = $('#w-retire'); if (ret) ret.onclick = () => retire('You hung up your boots');
    if (mustMove && !W.offers.length) { $('#window .actions').innerHTML = '<button class="btn" id="w-retire2">Retire</button><button class="btn ghost" id="w-free">Sign for a lower-league club</button>'; $('#w-retire2').onclick = () => retire('No club came calling'); $('#w-free').onclick = () => { const c = D.CLUBS.map((x) => club(x.id)).filter((x) => x.q < ovr() - 6).sort(() => rnd() - 0.5)[0] || cur; takeOffer({ id: c.id, kind: 'transfer', years: 1, wage: wageFor(ovr(), c.q) }); }; }
  }
  function takeOffer(x) {
    if (x.kind === 'loan') { S.loanFrom = { id: S.club, years: S.contract.years, wage: S.contract.wage }; }
    else S.loanFrom = null;
    if (x.id !== S.club) { S.career.clubs.push(x.id); S.mates = null; S.flags.pens = false; S.flags.captain = false; S.mgr = 50; msg('New manager', `Welcome to ${club(x.id).name}`, 'Glad to have you. Show me what you can do in training this week.'); }
    const was = S.club;
    S.club = x.id; S.contract = { years: x.years, wage: Math.round(x.wage) };
    const c = club(x.id);
    if (x.kind === 'loan') scene('loan', `On loan at ${c.name}`, 'A season of proper football. Bring something back with you.');
    else if (x.id !== was) scene('unveil', `${S.p.first} ${S.p.last} signs for ${c.name}`, `${x.years}-year deal. The scarf goes up, the cameras go off.`);
    else scene('renew', `New ${x.years}-year deal at ${c.name}`, 'Pen on paper. The chairman insists on a photo with the handshake.');
    playScenes().then(nextSeason);
  }
  function nextSeason() {
    if (S.online) {
      if (!canGo()) { S.online.waitNext = true; save(); const b = $('#w-stay'); if (b) { b.disabled = true; b.textContent = `Waiting for ${rivalName()} · 1/2 ready`; } else toast(waitText(), 'warn'); return; }
      S.online.waitNext = false;
      const rv = rival();
      if (rv) for (const m of (rv.moves || []).filter((x) => x.y === S.year)) { S.leagues[m.club] = m.to; if (m.swap) S.leagues[m.swap] = m.swapTo; if (m.q) S.q[m.club] = m.q; }
      if (S.career.seasons.length >= S.online.len) { return retire('The final whistle on your careers'); }
    }
    if (S.loanBack) { S.club = S.loanBack.id; S.contract = { years: S.loanBack.years, wage: S.loanBack.wage }; S.loanBack = null; }
    if (S.loanFrom) { S.loanBack = S.loanFrom; S.loanFrom = null; }
    S.year++; S.energy = 92; S.injury = 0; S.window = null; S.review = null; S.tour = null; S.phase = null;
    S.role = roleFor(ovr(), myClub().q);
    if (S.p.age >= 39) return retire('Your body has had enough');
    startSeason(); save(); enterHub();
    toast(`${S.year}/${String((S.year + 1) % 100).padStart(2, '0')} season starts: ${ROLES[S.role].name} at ${esc(myClub().name)}`);
  }

  // ---------------- retirement and legacy ----------------
  function legacyScore() { const C = S.career; return Math.round(C.goals * 1.2 + C.apps * 0.15 + C.assists * 0.5 + C.trophies.length * 14 + C.awards.length * 18 + C.caps * 0.7 + C.intGoals * 1.6 + Math.max(0, C.peak - 70) * 3); }
  function retire(why, shown) {
    if (!shown && !(S.online && S.online.final)) { scene('retire', `Thank you, ${S.p.first}`, `${S.career.goals} goals, ${S.career.apps} games. One last lap.`); return playScenes().then(() => retire(why, true)); }
    const score = legacyScore(), C = S.career;
    if (S.online && !S.online.final) {
      S.online.final = { why, score, age: S.p.age, apps: C.apps, goals: C.goals, assists: C.assists, caps: C.caps, trophies: C.trophies.map((t) => t.name), awards: C.awards.length, peak: C.peak, clubs: [...new Set(C.clubs)] };
      const h = JSON.parse(localStorage.getItem(HOF) || '[]');
      h.push({ name: `${S.p.first} ${S.p.last}`, line: `${C.goals} goals · ${C.trophies.length} trophies · online v ${rivalName()}`, score });
      h.sort((a, b) => b.score - a.score); localStorage.setItem(HOF, JSON.stringify(h.slice(0, 20)));
      S.phase = 'final'; save(); publish(); return renderFinal();
    }
    if (S.online) return renderFinal();
    const h = JSON.parse(localStorage.getItem(HOF) || '[]');
    h.push({ name: `${S.p.first} ${S.p.last}`, line: `${C.goals} goals · ${C.trophies.length} trophies · peak ${C.peak}`, score });
    h.sort((a, b) => b.score - a.score); localStorage.setItem(HOF, JSON.stringify(h.slice(0, 20)));
    const tier = score >= 900 ? 'All-time great' : score >= 550 ? 'Club legend' : score >= 300 ? 'Fine career' : score >= 140 ? 'Journeyman' : 'What might have been';
    show('s-legacy');
    $('#legacy').innerHTML = `<div class="rev-head"><small>${esc(why)} · age ${S.p.age}</small><h2>${esc(S.p.first)} <em>${esc(S.p.last)}</em></h2><p class="tier">${tier}</p></div>
      <div class="leg-top">${avatar(S.p.look, kitOf(myClub()), S.p.num, 140)}<div class="leg-score"><b>${score}</b><span>Legacy score</span></div></div>
      <div class="stat-tiles"><div><b>${C.apps}</b><small>Apps</small></div><div><b>${C.goals}</b><small>Goals</small></div><div><b>${C.assists}</b><small>Assists</small></div><div><b>${C.caps}</b><small>Caps</small></div><div><b>${C.intGoals}</b><small>Int. goals</small></div><div><b>${C.peak}</b><small>Peak OVR</small></div></div>
      <div class="honours">${C.trophies.map((t) => `<span class="trophy">${esc(t.name)} <small>${t.year}</small></span>`).join('')}${C.awards.map((t) => `<span class="trophy award">${esc(t.name)} <small>${t.year}</small></span>`).join('')}</div>
      <h3>Clubs</h3><div class="club-trail">${[...new Set(C.clubs)].map((id) => badge(club(id), 40)).join('<span>→</span>')}</div>
      <div class="actions"><button class="btn" id="leg-new">Start a new career</button><button class="btn ghost" id="leg-home">Back to the title screen</button></div>`;
    localStorage.removeItem(slot); S = null;
    $('#leg-new').onclick = openBuilder; $('#leg-home').onclick = initTitle;
  }

  // ---------------- cutscenes ----------------
  // Big moments play as a cartoon frame with a caption. Small ones move on by themselves (tap to skip);
  // trophies, awards, weddings and endings wait for Continue so there's time for a screenshot.
  const SC = window.BTScenes, sceneQ = [];
  let sceneRun = Promise.resolve();
  const HOLD = new Set(['testimonial', 'mascot', 'title', 'cupwin', 'promotion', 'award', 'intlwin', 'retire', 'final', 'wedding']);
  const BUG = { deadline: 'Deadline day', lastminute: 'Late drama', redcard: 'Sent off', testimonial: 'Testimonial', captain: 'Captain', charity: 'Community', comeback: 'Comeback', mascot: 'Matchday', coach: 'Milestone', academy: 'Day one', debut: 'Debut', firstgoal: 'Goal', hattrick: 'Hat-trick', bench: 'The dugout', injury: 'Injury news', derby: 'Head to head', unveil: 'Here we go', loan: 'Loan move', renew: 'New deal',
    car: 'Treat yourself', house: 'Moving in', jet: 'Wheels up', dog: 'New arrival', partner: 'Night out', tabloid: 'Front page', wedding: 'Big day', sponsor: 'Boot deal', anthem: 'Call-up', intlwin: 'Champions',
    title: 'Champions', cupwin: 'Cup final', promotion: 'Promoted', relegation: 'Relegated', award: 'Awards night', retire: 'Farewell', final: 'Full time' };
  const CHEER = new Set(['lastminute', 'testimonial', 'coach', 'mascot', 'captain', 'firstgoal', 'hattrick', 'title', 'cupwin', 'promotion', 'intlwin', 'retire', 'debut', 'anthem']);
  function sceneCtx(extra) {
    const c = myClub();
    return { cp: c.p, cs: c.s, club: c.name, short: c.short, kit: kitOf(c), look: S.p.look, num: S.p.num, last: S.p.last, partner: S.rel && S.rel.name, natKit: natKitOf(S.p.nat), seed: hashStr(S.p.last + S.year + sceneQ.length), ...extra };
  }
  function scene(kind, title, sub, extra) { if (SC && S && SC.kinds.includes(kind)) sceneQ.push({ kind, title, sub, ctx: sceneCtx(extra) }); }
  function rivalCtx() { const rv = rival(); return rv ? { first: rv.first, kit: kitOf(club(rv.club)), look: rv.look, num: rv.num } : null; }
  function playScenes() { sceneRun = sceneRun.then(async () => { while (sceneQ.length) await showScene(sceneQ.shift()); }); return sceneRun; }
  function showScene(sc) {
    return new Promise((done) => {
      const hold = HOLD.has(sc.kind), dur = 4300;
      const el = document.createElement('div'); el.className = 'cut'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', sc.title);
      el.innerHTML = `<figure><div class="cut-art">${SC.svg(sc.kind, sc.ctx)}</div><figcaption><div class="bug">${esc(BUG[sc.kind] || 'Breakthrough')}</div><div class="cap"><b>${esc(sc.title)}</b>${sc.sub ? `<span>${esc(sc.sub)}</span>` : ''}</div></figcaption>${hold ? '<button class="btn hold-go">Continue ▸</button>' : `<div class="cut-bar" style="--dur:${dur}ms"></div>`}</figure>${hold ? '' : '<span class="tip">Tap to skip</span>'}`;
      let t = 0; const end = () => { clearTimeout(t); document.removeEventListener('keydown', key); el.remove(); done(); };
      const key = (e) => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') { e.preventDefault(); end(); } };
      if (hold) el.querySelector('.hold-go').onclick = (e) => { e.stopPropagation(); end(); };
      else { el.onclick = end; t = setTimeout(end, dur); }
      document.addEventListener('keydown', key);
      document.body.append(el);
      try { M.Sound.init(); if (CHEER.has(sc.kind)) M.Sound.roar(); else if (sc.kind === 'relegation' || sc.kind === 'injury') M.Sound.groan(); } catch { /* sound is optional */ }
      if (hold) setTimeout(() => { const b = el.querySelector('.hold-go'); if (b) b.focus({ preventScroll: true }); }, 60);
    });
  }

  // ---------------- online 1v1 ----------------
  // Two careers, one world. The room holds each player's published state; every month waits for both,
  // results between the two clubs are settled from both sides, and the other's results land in your table.
  const NET = window.DUGOUT_NET, LENS = { short: { name: 'Short', n: 6, note: 'Six seasons, 16 to 21.' }, standard: { name: 'Standard', n: 10, note: 'Ten seasons, 16 to 25.' }, full: { name: 'Full', n: 99, note: 'All the way to retirement.' } };
  let conn = null, room = null, pendingRoom = null, onLen = 'standard';
  const onSlot = (code, role) => `bt2:online:${code}:${role}`;
  const parseJ = (v) => { try { return typeof v === 'string' ? JSON.parse(v) : v || null; } catch { return null; } };
  function rival() { if (!S || !S.online || !room) return null; const side = room[S.online.role === 'host' ? 'guest' : 'host']; return side ? parseJ(side.s) : null; }
  const rivalName = () => (rival() && rival().first) || S.online.rivalName || 'your rival';
  const rivalClub = () => { const rv = S && S.online && rival(); return rv && !rv.final && rv.club !== S.club ? rv.club : null; };
  function canGo() { if (!S || !S.online) return true; const rv = rival(); return !!rv && (!!rv.final || rv.done >= S.online.done); }
  function waitText() {
    const rv = rival();
    if (!rv) return `Waiting for your mate to join. Send them the room code ${S.online.code}.`;
    return `You're ready. Waiting for ${rv.first} to catch up (1/2 ready).`;
  }
  function connect() {
    if (!S || !S.online || !NET) return;
    if (conn && conn.code === S.online.code) { publish(); return; }
    disconnect();
    const c = NET.open(S.online.code, (r) => { room = r; onRoom(); });
    conn = { write: c.write, close: c.close, code: S.online.code };
    publish();
  }
  function disconnect() { if (conn) conn.close(); conn = null; room = null; }
  function publish() {
    if (!conn || !S || !S.online) return;
    const C = S.career, st = S.season.st, o = S.online;
    const avg = st.ratings.length ? st.ratings.reduce((a, b) => a + b, 0) / st.ratings.length : 0;
    const out = { v: 1, first: S.p.first, name: `${S.p.first} ${S.p.last}`, look: S.p.look, num: S.p.num, pos: S.p.pos, nat: S.p.nat, club: S.club, lg: S.season.lg, year: S.year, age: S.p.age, ovr: ovr(),
      done: o.done, legacy: legacyScore(), pos2: standings().indexOf(S.club) + 1,
      car: { apps: C.apps + st.apps, goals: C.goals + st.goals + st.cupGoals, trophies: C.trophies.length, awards: C.awards.length, caps: C.caps },
      sea: { apps: st.apps, goals: st.goals + st.cupGoals, avg: Math.round(avg * 100) / 100 },
      lines: S.season.results.filter((l) => !l.cup).map((l) => [l.r, l.c, l.opp, l.home ? 1 : 0, l.gf, l.ga]),
      last: o.last || null, moves: o.moves || [], final: o.final || null };
    conn.write(`${o.role}/s`, JSON.stringify(out)).catch(() => toast('Could not reach the game server. It will try again next month.', 'warn'));
  }
  // Puts the rival's real results into your table and settles your head-to-heads.
  function syncRival() {
    const rv = rival(); if (!S || !S.online || !rv || rv.year !== S.year || rv.club === S.club) return false;
    const sea = S.season; let changed = false;
    sea.rec = sea.rec || {}; sea.applied = sea.applied || {};
    for (const [r, c, opp, home, gf, ga] of rv.lines || []) {
      if (r >= sea.r && !(sea.r === sea.rounds.length)) continue;
      if (c === S.club) continue;
      const h = home ? c : opp, a = home ? opp : c, key = `${r}:${h}:${a}`;
      if (sea.applied[key] || !sea.rec[key]) continue;
      let fin = home ? [gf, ga] : [ga, gf];
      if (opp === S.club) {
        // head-to-head: each side's goals come from the player on that side
        const mine = sea.results.find((l) => !l.cup && l.r === r && l.opp === c); if (!mine) continue;
        fin = home ? [gf, mine.gf] : [mine.gf, gf]; mine.ga = gf;
        const res = mine.gf > mine.ga ? 'w' : mine.gf < mine.ga ? 'l' : 'd'; S.online.h2h[res]++;
        msg(rv.first, `Full time: ${club(h).short} ${fin[0]}–${fin[1]} ${club(a).short}`, res === 'w' ? `Fair play. You got that one. Rematch is coming.` : res === 'l' ? `Have that! ${fin[0]}–${fin[1]}. Frame it.` : `${fin[0]}–${fin[1]}. Neither of us is letting that go.`);
      }
      unrecord(h, a, ...sea.rec[key]); record(h, a, fin[0], fin[1], r); sea.applied[key] = true; changed = true;
    }
    return changed;
  }
  function onRoom() {
    if (!S || !S.online) return;
    const rv = rival();
    if (rv) {
      S.online.rivalName = rv.first;
      if (rv.last && rv.last.n > (S.online.seen || 0)) {
        S.online.seen = rv.last.n; const L = rv.last;
        const t = L.goals >= 2 ? `${L.goals} goals this month. Your move.` : L.goals === 1 ? `Got one this month. Bet you didn't.` : L.apps ? `Quiet month. Don't say anything.` : `Didn't get a game all month. Gaffer's got it in for me.`;
        msg(rv.first, `${L.block}: ${club(rv.club).short}, ${ordinal(L.pos || 1)}`, t);
      }
      if (rv.final && !S.online.sawFinal) { S.online.sawFinal = true; msg(rv.first, 'That\'s me done', `Career over. Legacy ${rv.final.score}. Beat that.`); }
    }
    syncRival(); save();
    if (S.online.waitNext && canGo() && S.phase !== 'final') { nextSeason(); return; }
    const hub = $('#s-hub'); if (hub && hub.classList.contains('on') && $('#match').hidden && $('#modal').hidden) renderHub();
    if (S.phase === 'final') renderFinal();
  }
  function viewRival() {
    const rv = rival(), me = { first: S.p.first, name: `${S.p.first} ${S.p.last}`, club: S.club, ovr: ovr(), age: S.p.age, pos2: standings().indexOf(S.club) + 1, legacy: legacyScore(),
      car: { apps: S.career.apps + S.season.st.apps, goals: S.career.goals + S.season.st.goals + S.season.st.cupGoals, trophies: S.career.trophies.length, caps: S.career.caps }, sea: { apps: S.season.st.apps, goals: S.season.st.goals + S.season.st.cupGoals } };
    const col = (x) => x ? `<div class="vs-col">${badge(club(x.club), 46)}<b>${esc(x.name)}</b><span>${esc(club(x.club).name)} · ${ordinal(x.pos2 || 1)}</span></div>` : '<div class="vs-col"><b>Not joined yet</b><span>Room code ' + esc(S.online.code) + '</span></div>';
    const row = (label, a, b) => `<tr><td>${a ?? '–'}</td><th>${label}</th><td>${b ?? '–'}</td></tr>`;
    const H = S.online.h2h;
    $('#view').innerHTML = `<div class="hub-grid"><div class="col-main"><section class="panel"><h3>You v ${esc(rivalName())} · ${LENS[S.online.lenKey]?.name || ''} career</h3>
      <div class="vs">${col(me)}<em>v</em>${col(rv)}</div>
      <table class="tbl vs-tbl"><tbody>${row('Overall', me.ovr, rv?.ovr)}${row('Age', me.age, rv?.age)}${row('Apps this season', me.sea.apps, rv?.sea.apps)}${row('Goals this season', me.sea.goals, rv?.sea.goals)}${row('Career goals', me.car.goals, rv?.car.goals)}${row('Trophies', me.car.trophies, rv?.car.trophies)}${row('Caps', me.car.caps, rv?.car.caps)}${row('Legacy so far', me.legacy, rv?.legacy)}</tbody></table>
      <p class="note">Head to head: won ${H.w}, drawn ${H.d}, lost ${H.l}. Season ${S.career.seasons.length + 1} of ${S.online.len >= 99 ? 'a full career' : S.online.len}.</p></section></div>
      <aside class="col-side"><section class="panel"><h3>The room</h3><p class="code-big">${esc(S.online.code)}</p><p class="note">Give your mate this code. Each month waits for both of you, results between your clubs are settled from both sides, and your rival's results show in your table.</p></section></aside></div>`;
  }
  function renderFinal() {
    const me = S.online.final, rv = rival(), rf = rv && rv.final;
    const card = (name, f, clubId, still) => `<div class="fin-col ${f && rf && me && f.score === Math.max(me.score, rf.score) ? 'win' : ''}"><small>${f ? esc(f.why) : 'Still playing'}</small><h3>${esc(name)}</h3>${badge(club(clubId), 44)}
      ${f ? `<div class="leg-score"><b>${f.score}</b><span>Legacy</span></div><ul><li><b>${f.goals}</b> goals</li><li><b>${f.apps}</b> apps</li><li><b>${f.trophies.length}</b> trophies</li><li><b>${f.caps}</b> caps</li><li>peak <b>${f.peak}</b></li></ul><p>${f.trophies.slice(0, 6).map(esc).join(' · ')}</p>` : `<p class="note">${esc(still)}</p>`}</div>`;
    if (rf && me && !S.online.finalScene) { S.online.finalScene = true; save(); scene('final', 'The final whistle', `${me.score} to ${rf.score}. ${me.score >= rf.score ? 'Bragging rights are yours.' : `${rv.first} will never let you forget it.`}`, { rival: rivalCtx() }); playScenes(); }
    const verdict = rf ? (me.score > rf.score ? 'You win the careers.' : me.score < rf.score ? `${rv.first} wins the careers.` : 'Dead level. Nothing between you.') : `Waiting for ${rivalName()} to finish.`;
    show('s-legacy');
    $('#legacy').innerHTML = `<div class="rev-head"><small>Online · room ${esc(S.online.code)}</small><h2>Final <em>whistle</em></h2><p class="tier">${esc(verdict)}</p></div>
      <div class="fin">${card(`${S.p.first} ${S.p.last}`, me, S.club)}<em>v</em>${rv ? card(rv.name, rf, rv.club, `${rv.year}/${String((rv.year + 1) % 100).padStart(2, '0')} season, age ${rv.age}. The result comes in when they're done.`) : ''}</div>
      <p class="note">Head to head: won ${S.online.h2h.w}, drawn ${S.online.h2h.d}, lost ${S.online.h2h.l}.</p>
      <div class="actions"><button class="btn" id="leg-home">Back to the title screen</button><button class="btn ghost" id="leg-del">Delete this save</button></div>`;
    $('#leg-home').onclick = initTitle;
    $('#leg-del').onclick = () => { if (confirm('Delete this online career from this device?')) { localStorage.removeItem(slot); S = null; initTitle(); } };
  }
  // title page: create, join, resume
  function onlineSaves() { const out = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith('bt2:online:')) { try { const s = JSON.parse(localStorage.getItem(k)); if (s && s.v === 2) out.push({ k, s }); } catch { /* skip */ } } } return out; }
  function renderOnlineBox() {
    const box = $('#online-box'); if (!box) return;
    if (!NET) { box.hidden = true; return; }
    const saves = onlineSaves();
    box.innerHTML = `<h3>Online 1v1</h3><p>Start careers together with a mate. Same world, same fixtures: every month waits for both of you, and when your clubs meet it's head to head.</p>
      <div class="on-row"><div class="seg" id="len-seg">${Object.entries(LENS).map(([k, v]) => `<button class="seg-b ${onLen === k ? 'on' : ''}" data-len="${k}">${v.name}</button>`).join('')}</div><span class="note">${LENS[onLen].note}</span></div>
      <div class="on-row"><button class="btn" id="on-create">Create a room</button><span class="or">or</span><input id="on-code" maxlength="4" placeholder="CODE" autocomplete="off" spellcheck="false" aria-label="Room code"><button class="btn ghost" id="on-join">Join</button></div>
      ${saves.length ? `<ul class="on-saves">${saves.map(({ k, s }) => `<li><div><b>Room ${esc(s.online.code)} · ${esc(s.p.first)} ${esc(s.p.last)}</b><span>${esc(club(s.club).name)} · ${s.year}/${String((s.year + 1) % 100).padStart(2, '0')}${s.online.rivalName ? ` · v ${esc(s.online.rivalName)}` : ''}</span></div><button class="btn sm" data-resume="${esc(k)}">${s.phase === 'final' ? 'Result' : 'Resume'}</button></li>`).join('')}</ul>` : ''}`;
    $$('#len-seg [data-len]').forEach((b) => b.onclick = () => { onLen = b.dataset.len; renderOnlineBox(); });
    $('#on-create').onclick = async () => {
      const btn = $('#on-create'); btn.disabled = true; btn.textContent = 'Creating…';
      try {
        const seed = (Math.random() * 1e9) | 0, code = await NET.create({ game: 'bt', seed, len: LENS[onLen].n, lenKey: onLen });
        pendingRoom = { code, role: 'host', seed, len: LENS[onLen].n, lenKey: onLen };
        toast(`Room <b>${code}</b> made. Build your player, then send your mate the code.`); openBuilder();
      } catch (e) { toast(esc(e.message || 'Could not create a room'), 'warn'); btn.disabled = false; btn.textContent = 'Create a room'; }
    };
    $('#on-code').oninput = (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); };
    $('#on-join').onclick = async () => {
      const code = $('#on-code').value.trim().toUpperCase();
      if (!NET.valid(code)) return toast('Room codes are four letters.', 'warn');
      const have = saves.find((x) => x.s.online.code === code); if (have) return resumeOnline(have.k);
      try {
        const r = await NET.get(code);
        if (!r || r.game !== 'bt') return toast('No Breakthrough room with that code.', 'warn');
        if (r.guest && r.guest.s) return toast('That room already has two players.', 'warn');
        pendingRoom = { code, role: 'guest', seed: r.seed, len: r.len, lenKey: r.lenKey || 'standard' };
        toast(`Joined room <b>${code}</b>. Build your player.`); openBuilder();
      } catch (e) { toast(esc(e.message || 'Could not reach the game server'), 'warn'); }
    };
    $$('#online-box [data-resume]').forEach((b) => b.onclick = () => resumeOnline(b.dataset.resume));
  }
  function resumeOnline(k) { slot = k; S = load(); if (!S) { slot = KEY; return; } connect(); enterHub(); }

  // ---------------- the hub ----------------
  let tab = 'week';
  function enterHub() {
    if (S.online) publish();
    if (S.phase === 'final') return renderFinal();
    if (S.phase === 'review') return renderReview();
    if (S.phase === 'tour') return renderTourney();
    if (S.phase === 'window') return renderWindow();
    show('s-hub'); renderHub();
  }
  function setTab(t) { tab = t; renderHub(); }
  function renderHub() {
    if (!S) return;
    const c = myClub(), o = ovr(), sea = S.season, n = sea.rounds.length, wk = Math.min(sea.r + 1, n), cb = curBlock();
    $('#hud').innerHTML = `<div class="hud-id">${avatar(S.p.look, kitOf(c), S.p.num, 54)}<div><b>${esc(S.p.first)} ${esc(S.p.last)}</b><span>${badge(c, 18)} ${esc(c.name)} · ${POS[S.p.pos].name} · ${S.p.age}</span></div></div>
      <div class="hud-ovr"><b>${o}</b><span>OVR</span></div>
      <div class="hud-bars"><div class="bar" title="Energy"><span>Energy</span><i style="--v:${S.energy}%" class="${S.energy < 35 ? 'low' : ''}"></i></div><div class="bar" title="Morale"><span>Morale</span><i style="--v:${S.morale}%"></i></div><div class="bar" title="Manager rating"><span>Manager</span><i style="--v:${S.mgr}%"></i></div></div>
      <div class="hud-money"><b>${money(S.money)}</b><span>${money(S.contract.wage)}/wk</span></div>
      <div class="hud-week"><b>${S.year}/${String((S.year + 1) % 100).padStart(2, '0')}</b><span>${cb ? esc(cb.name) : 'Season over'}</span></div>`;
    const unread = pending().length;
    const TI = { week: '⚽', table: '☰', life: '£', phone: '✆', career: '★', rival: '⚔' };
    $('#tabs').innerHTML = [['week', S.pace === 'full' ? 'This week' : 'This month'], ['table', 'League'], ['life', 'Life'], ['phone', `Phone${unread ? ` <em>${unread}</em>` : ''}`], ['career', 'Career'], ...(S.online ? [['rival', 'Rival']] : [])].map(([k, l]) => `<button class="tab tab-${k} ${tab === k ? 'on' : ''}" data-tab="${k}"><i aria-hidden="true">${TI[k]}</i>${l}</button>`).join('');
    $$('#tabs [data-tab]').forEach((b) => b.onclick = () => setTab(b.dataset.tab));
    (({ week: viewWeek, table: viewTable, life: viewLife, phone: viewPhone, career: viewCareer, rival: viewRival })[tab] || viewWeek)();
    if (sceneQ.length && $('#modal').hidden && $('#match').hidden) playScenes();
  }

  function viewWeek() {
    const sea = S.season, c = myClub(), B = curBlock();
    let next = '<p class="note">Season complete.</p>', fixtures = '';
    if (B) {
      const order = standings(), bigR = bigOrder(B)[0], fx = bigR != null ? myFixture(bigR) : null;
      if (fx) {
        const home = fx[0] === S.club, opp = club(home ? fx[1] : fx[0]);
        next = `<div class="next"><div class="stub"><b>Admit one</b><span>${esc(B.name)}</span><span>${home ? 'Home' : 'Away'}</span><em>No. ${String(1000 + bigR * 37 % 900).padStart(4, '0')}</em></div><small>Big match · ${esc(D.LEAGUES[sea.lg].name)}</small><div class="nx-teams"><div>${badge(home ? c : opp, 58)}<b>${esc(home ? c.name : opp.name)}</b><span>${ordinal(order.indexOf(home ? c.id : opp.id) + 1)}</span></div><em>v</em><div>${badge(home ? opp : c, 58)}<b>${esc(home ? opp.name : c.name)}</b><span>${ordinal(order.indexOf(home ? opp.id : c.id) + 1)}</span></div></div>
          <p class="sel">${S.injury > 0 ? `Injured: ${S.injury} more week${S.injury > 1 ? 's' : ''}` : `Status: <b>${ROLES[S.role].name}</b>${S.energy < 35 ? ' · you look tired' : ''}`}</p></div>`;
      }
      const rows = []; for (let r = B.from; r < B.to; r++) { const f = myFixture(r); if (f) { const home = f[0] === S.club, o = club(home ? f[1] : f[0]); rows.push(`<li class="${r === bigR ? 'big' : ''}"><span>${home ? 'H' : 'A'}</span>${badge(o, 18)} ${esc(o.name)}<em>${ordinal(order.indexOf(o.id) + 1)}</em></li>`); } }
      const cupNext = !sea.cup.out && !sea.cup.won && sea.cup.round < Math.floor((B.to / sea.rounds.length) * 6) ? `<li class="cup"><span>Cup</span>${esc(sea.cup.name)} ${CUP_ROUNDS[sea.cup.round].toLowerCase()}<em>${sea.cup.round >= 3 ? 'yours to play' : 'simulated'}</em></li>` : '';
      if (S.pace !== 'full') fixtures = `<section class="panel step-fix"><h3>${esc(B.name)}: fixtures</h3><ul class="fixtures">${rows.join('')}${cupNext}</ul><p class="note">You play the biggest match you're picked for${cupNext && sea.cup.round >= 3 ? ', and the cup tie' : ''}. The rest are simulated.</p></section>`;
    }
    const ACC = ['#c8202f', '#1d4f9c', '#d99a1e', '#2f7a43', '#6b3fa0', '#1f8a8a', '#b4532a'];
    const tiles = (list, key, cur) => list.map((x, i) => { const off = (x.need === 'partner' && !S.rel) || (key === 'train' && S.injury > 0 && x.id !== 'rest'); return `<button class="tile ${cur === x.id ? 'on' : ''}" style="--ac:${ACC[i % ACC.length]}" data-${key}="${x.id}" ${off ? 'disabled' : ''} aria-pressed="${cur === x.id}"><span class="ti-i">${x.icon}</span><b>${x.name}</b><small>${x.text}</small>${key === 'train' ? `<em>${x.skill ? `+${SK_SHORT[x.skill]} · −${x.cost} energy` : `+${-x.cost} energy`}</em>` : ''}</button>`; }).join('');
    const st = sea.st, avg = st.ratings.length ? (st.ratings.reduce((a, b) => a + b, 0) / st.ratings.length).toFixed(2) : '–';
    const wait = S.online && !canGo();
    const onl = S.online ? `<section class="panel net ${wait ? 'wait' : ''}"><h3>Online · room ${esc(S.online.code)}</h3><p>${wait ? esc(waitText()) : `${esc(rivalName())} is ready. Play your month.`}</p><div class="ready"><span class="on">You</span><span class="${rival() && (rival().done >= S.online.done) ? 'on' : ''}">${esc(rivalName())}</span><em>${wait ? '1/2 ready' : '2/2 ready'}</em></div></section>` : '';
    $('#view').innerHTML = `<div class="hub-grid"><div class="col-main">${onl}${next}${fixtures}
      <section class="panel step step-train"><h3><span class="step-n">1</span>Training focus${B && S.pace !== 'full' ? ' for the month' : ''}<small>Pick one</small></h3><div class="tiles">${tiles(TRAINING, 'train', S.plan.train)}</div></section>
      <section class="panel step step-eve"><h3><span class="step-n">2</span>Your evenings<small>Pick one</small></h3><div class="tiles">${tiles(EVENING, 'eve', S.plan.eve)}</div></section>
      <div class="cta step-go"><span class="step-n">3</span><button class="btn big" id="go-play">▶ Play ${B ? esc(B.name) : 'on'}</button><button class="btn ghost" id="go-sim">Simulate</button></div></div>
      <aside class="col-side"><section class="panel"><h3>Form</h3><div class="form">${S.form.map((r) => `<span class="${r >= 7.5 ? 'hi' : r < 6.2 ? 'lo' : ''}">${r.toFixed(1)}</span>`).join('') || '<p class="note">No games yet.</p>'}</div>
        <div class="mini-stats"><div><b>${st.apps}</b><small>Apps</small></div><div><b>${st.goals + st.cupGoals}</b><small>Goals</small></div><div><b>${st.assists}</b><small>Assists</small></div><div><b>${avg}</b><small>Avg</small></div></div></section>
        <section class="panel"><h3>${esc(D.LEAGUES[sea.lg].name)}</h3>${tableHtml(true)}</section></aside></div>`;
    $$('#view [data-train]').forEach((b) => b.onclick = () => { S.plan.train = b.dataset.train; save(); renderHub(); });
    $$('#view [data-eve]').forEach((b) => b.onclick = () => { S.plan.eve = b.dataset.eve; save(); renderHub(); });
    $('#go-play').onclick = () => playBlock('play'); $('#go-sim').onclick = () => playBlock('auto');
    if (S.online && !canGo()) { $('#go-play').disabled = true; $('#go-sim').disabled = true; }
  }
  function tableHtml(mini) {
    const T = S.season.table, order = standings(), me = order.indexOf(S.club), L = D.LEAGUES[S.season.lg];
    let rows = order.map((id, i) => ({ id, i }));
    if (mini) { const a = clamp(me - 2, 0, Math.max(0, order.length - 5)); rows = rows.slice(a, a + 5); }
    return `<table class="tbl"><thead><tr><th>#</th><th>Club</th><th>P</th>${mini ? '' : '<th>W</th><th>D</th><th>L</th><th>GD</th>'}<th>Pts</th></tr></thead><tbody>${rows.map(({ id, i }) => { const r = T[id], c = club(id); const zone = i < 2 && L.up ? 'up' : i < 1 ? 'up' : i >= order.length - 3 && L.down ? 'dn' : ''; return `<tr class="${id === S.club ? 'me' : ''} ${zone}"><td>${i + 1}</td><td>${badge(c, 18)} ${esc(mini ? c.short : c.name)}</td><td>${r.p}</td>${mini ? '' : `<td>${r.w}</td><td>${r.d}</td><td>${r.gf - r.ga}</td>`}<td><b>${pts(r)}</b></td></tr>`; }).join('')}</tbody></table>`;
  }
  function viewTable() {
    const res = S.season.results.slice().reverse();
    $('#view').innerHTML = `<div class="hub-grid"><div class="col-main"><section class="panel"><h3>${esc(D.LEAGUES[S.season.lg].name)}</h3>${tableHtml(false)}</section></div>
      <aside class="col-side"><section class="panel"><h3>Your results</h3><ul class="results">${res.map((l) => `<li class="${l.gf > l.ga ? 'w' : l.gf < l.ga ? 'l' : 'd'}"><span>${l.home ? 'H' : 'A'}</span>${badge(club(l.opp), 18)} ${esc(club(l.opp).short)}${l.cup ? ' (cup)' : ''} <b>${l.gf}–${l.ga}</b><em>${l.rating ? l.rating.toFixed(1) + (l.goals ? ` · ${l.goals}g` : '') : '–'}</em></li>`).join('') || '<li class="note">No results yet.</li>'}</ul></section>
      <section class="panel"><h3>${esc(S.season.cup.name)}</h3><p class="note">${S.season.cup.won ? 'Winners!' : S.season.cup.out ? `Knocked out after round ${S.season.cup.round}.` : `Still in it: ${S.season.cup.round} round${S.season.cup.round === 1 ? '' : 's'} won.`}</p></section></aside></div>`;
  }
  function viewLife() {
    const R = S.rel, cats = [...new Set(SHOP.map((x) => x.cat))];
    const W = weekly();
    $('#view').innerHTML = `<div class="hub-grid"><div class="col-main">${cats.map((cat) => `<section class="panel"><h3>${cat}</h3><div class="shop">${SHOP.filter((x) => x.cat === cat).map((x) => `<div class="item ${owned(x.id) ? 'own' : ''}"><b>${x.name}</b><small>${x.note}${x.run ? ` <i class="run">${money(x.run)}/wk to run</i>` : ''}</small><button class="btn sm ${owned(x.id) ? 'ghost' : ''}" data-buy="${x.id}" ${owned(x.id) || S.money < x.price ? 'disabled' : ''}>${owned(x.id) ? 'Owned' : money(x.price)}</button></div>`).join('')}</div></section>`).join('')}</div>
      <aside class="col-side"><section class="panel"><h3>Bank</h3><div class="bank"><b>${money(S.money)}</b><span>${W.net >= 0 ? '+' : '−'}${money(Math.abs(W.net))} a week, after everything</span></div>
        <ul class="kv"><li><span>Wage${S.p.age < 18 ? ' (scholarship)' : ''}</span><b>${money(W.wage)}/wk</b></li>${S.sponsors.map((sp) => `<li><span>${esc(sp.name)}</span><b>${money(sponsorPay(sp))}/wk</b></li>`).join('')}
          <li class="neg"><span>Tax</span><b>−${money(W.tax)}</b></li>${W.agent ? `<li class="neg"><span>Agent (5%)</span><b>−${money(W.agent)}</b></li>` : ''}${W.rent ? `<li class="neg"><span>Rent</span><b>−${money(W.rent)}</b></li>` : ''}${W.run ? `<li class="neg"><span>Running costs</span><b>−${money(W.run)}</b></li>` : ''}
          <li><span>Contract</span><b>${S.contract.years} yr${S.contract.years === 1 ? '' : 's'}</b></li><li><span>Fame</span><b>${Math.round(S.fame)}/100</b></li></ul></section>
        <section class="panel"><h3>Relationship</h3>${R ? `<div class="rel"><b>${esc(R.name)}</b><span>${R.stage === 'married' ? 'Married' : R.stage === 'engaged' ? 'Engaged' : 'Dating'}</span><div class="bar"><span>Bond</span><i style="--v:${R.lvl}%" class="${R.lvl < 30 ? 'low' : ''}"></i></div><p class="note">Pick "Date night" some evenings, or they'll drift away.</p></div>` : '<p class="note">Single. You might meet someone on a night out.</p>'}</section></aside></div>`;
    $$('#view [data-buy]').forEach((b) => b.onclick = () => { const x = SHOP.find((y) => y.id === b.dataset.buy); if (S.money < x.price) return; S.money -= x.price; S.owned.push(x.id); M.Sound.coin && M.Sound.coin();
      if (x.cat === 'Cars') scene('car', `The ${x.name.toLowerCase()} is yours`, x.id === 'car1' ? 'Three previous owners and a cassette player. Still yours.' : x.id === 'car4' ? 'The training ground car park goes quiet.' : 'Keys in hand. Mind the speed bumps at the training ground.', { item: x.id });
      else if (x.cat === 'Homes') scene('house', x.id === 'home1' ? 'Your own place at last' : x.id === 'home2' ? 'A house with a garden' : 'The countryside mansion', S.rel ? `${S.rel.name} has already picked the paint colours.` : 'First night in, a takeaway on the floor.', { item: x.id });
      else if (x.id === 'jet') scene('jet', 'Wheels up', 'Away days will never be the same.');
      else if (x.id === 'dog') scene('dog', 'Meet the new arrival', 'Always happy to see you, whatever the score.');
      else toast(`You bought the ${x.name.toLowerCase()}.`);
      save(); renderHub(); });
  }
  function viewPhone() {
    const list = S.inbox;
    $('#view').innerHTML = `<div class="phone"><div class="ph-top"><span class="sig"><i></i><i></i><i></i><i></i></span><b>Messages</b><span class="batt"><i></i></span></div><div class="ph-list">${list.map((m, i) => {
      const ev = m.ev && (m.dyn || INBOX.find((x) => x.id === m.ev));
      const odds = (o) => o.outs.map((x) => `<li><b>${Math.round(x.p * 100)}%</b> ${esc(x.t)}</li>`).join('');
      return `<article class="sms ${m.ev && !m.answered ? 'new' : ''}"><header><b>${esc(m.from)}</b><small>${m.yr} · wk ${m.wk + 1}</small></header><h4>${esc(m.title)}</h4><p>${esc(m.text)}</p>
        ${ev && !m.answered ? `<div class="choices"><button class="choice" data-m="${i}" data-c="a"><b>${esc(ev.a.label)}</b><ul>${odds(ev.a)}</ul></button><button class="choice" data-m="${i}" data-c="b"><b>${esc(ev.b.label)}</b><ul>${odds(ev.b)}</ul></button></div>` : ''}
        ${m.answered ? `<p class="reply">You: ${esc(m.answered)} · <em>${esc(m.result)}</em></p>` : ''}</article>`;
    }).join('') || '<p class="note">No messages.</p>'}</div></div>`;
    $$('#view .choice').forEach((b) => b.onclick = () => {
      const m = S.inbox[+b.dataset.m], ev = m.dyn || INBOX.find((x) => x.id === m.ev), opt = ev[b.dataset.c];
      let r = rnd(), out = opt.outs[opt.outs.length - 1];
      for (const o of opt.outs) { if (r < o.p) { out = o; break; } r -= o.p; }
      applyEffects(out.e); m.answered = opt.label; m.result = out.t; save();
      toast(`${esc(out.t)}`, out.e && (out.e.mgr < 0 || out.e.fame < 0 || out.e.inj || out.e.rel < 0) ? 'warn' : '');
      renderHub();
    });
  }
  function viewCareer() {
    const C = S.career, p = S.p, c = myClub(), o = ovr();
    const bars = Object.entries(SKILLS).map(([k, n]) => `<div class="sk"><span>${n}</span><i style="--v:${p.skills[k]}%"></i><b>${Math.floor(p.skills[k])}</b></div>`).join('');
    const potHint = p.pot >= 90 ? 'World class' : p.pot >= 84 ? 'International level' : p.pot >= 77 ? 'Top-flight regular' : p.pot >= 70 ? 'Solid pro' : 'Lower league';
    const scout = p.age >= 31 ? ['Stage', o >= 82 ? 'Still a class act' : o >= 72 ? 'Wily old pro' : 'Winding down'] : p.age >= 24 && o >= p.pot - 2 ? ['Stage', 'At the peak'] : ['Potential', potHint];
    $('#view').innerHTML = `<div class="hub-grid"><div class="col-main"><section class="panel pcard-wide"><div class="pcard"><div class="pc-top"><b class="pc-ovr">${o}</b><span>${p.pos}</span></div>${avatar(p.look, kitOf(c), p.num, 150)}<h3>${esc(p.first)} <em>${esc(p.last)}</em></h3><p class="note">Age ${p.age} · ${esc(nation(p.nat).name)} · ${POS[p.pos].name}</p><p class="scout">${scout[0]}: <b>${scout[1]}</b></p></div><div class="skills">${bars}</div></section>
      <section class="panel"><h3>History</h3><table class="tbl"><thead><tr><th>Season</th><th>Club</th><th>Pos</th><th>Apps</th><th>G</th><th>A</th><th>Avg</th><th>OVR</th></tr></thead><tbody>${C.seasons.slice().reverse().map((s) => `<tr><td>${s.year}/${String((s.year + 1) % 100).padStart(2, '0')}</td><td>${badge(club(s.club), 18)} ${esc(club(s.club).short)}</td><td>${ordinal(s.place)}</td><td>${s.apps}</td><td>${s.goals}</td><td>${s.assists}</td><td>${s.rating ? s.rating.toFixed(2) : '–'}</td><td>${s.ovr}</td></tr>`).join('') || '<tr><td colspan="8" class="note">Your first season is under way.</td></tr>'}</tbody></table></section></div>
      <aside class="col-side"><section class="panel"><h3>Career totals</h3><div class="mini-stats"><div><b>${C.apps}</b><small>Apps</small></div><div><b>${C.goals}</b><small>Goals</small></div><div><b>${C.caps}</b><small>Caps</small></div><div><b>${legacyScore()}</b><small>Legacy</small></div></div></section>
        <section class="panel"><h3>Trophy cabinet</h3><div class="honours">${C.trophies.map((t) => `<span class="trophy">${esc(t.name)} <small>${t.year}</small></span>`).join('')}${C.awards.map((t) => `<span class="trophy award">${esc(t.name)} <small>${t.year}</small></span>`).join('') || ''}${!C.trophies.length && !C.awards.length ? '<p class="note">Empty, for now.</p>' : ''}</div></section>
        <section class="panel"><h3>Settings</h3><div class="seg">${Object.entries(PACE).map(([k, v]) => `<button class="seg-b ${S.pace === k ? 'on' : ''}" data-sp="${k}">${v.name}</button>`).join('')}</div><p class="note">${pace().note}</p>
          <div class="actions"><button class="btn ghost sm" id="c-title">Save and quit</button>${p.age >= 33 ? '<button class="btn ghost sm" id="c-retire">Retire now</button>' : ''}</div></section></aside></div>`;
    $$('#view [data-sp]').forEach((b) => b.onclick = () => { S.pace = b.dataset.sp; save(); renderHub(); });
    $('#c-title').onclick = () => { save(); initTitle(); };
    const r = $('#c-retire'); if (r) r.onclick = () => { if (confirm('Retire now? Your career will end and go into the hall of fame.')) retire('You chose to retire'); };
  }

  // ---------------- online: planned for later ----------------
  // Saves are plain JSON so they can sync later. The plan (chance of the week, penalty shoot-out rooms,
  // mates' leagues) is in docs/breakthrough-online.md; until then it's listed as "next issue" on the title page.
  window.BreakthroughOnline = { available: false, exportSave: () => (S ? JSON.stringify(S) : null) };

  // ---------------- boot ----------------
  function boot() {
    $('#new').onclick = openBuilder;
    $('#cont').onclick = () => { S = load(); if (S) enterHub(); };
    $('#drop').onclick = () => { if (confirm('Abandon this career? It can\'t be undone.')) { localStorage.removeItem(KEY); slot = KEY; S = null; initTitle(); } };
    $('#b-back').onclick = initTitle;
    $('#b-go').onclick = () => { if (!B.first || !B.last) return; showAcademies(); };
    $('#b-rand').onclick = () => { B = { ...B, first: pick(FIRST), last: pick(LAST), skin: pick(SKIN), hair: pick(HAIR), boots: pick(BOOTS), pos: pick(Object.keys(POS)), nat: pick(D.NATIONS).code, num: 1 + ((rnd() * 30) | 0) }; renderBuilder(); };
    $('#mute').onclick = () => { M.Sound.toggle(); $('#mute').textContent = M.Sound.muted ? 'Sound: off' : 'Sound: on'; };
    $('#help-open').onclick = () => $('#help').showModal(); $('#help-close').onclick = () => $('#help').close();
    $('#match-quit').onclick = () => { if (md) { md.skip ? md.skip() : null; } };
    $('#try').onclick = tryChance;
    initTitle();
    drawHero();
  }
  // a quick chance from the title screen, no career needed
  function tryChance() {
    const host = $('#match-host'); $('#match').hidden = false; document.body.classList.add('in-match');
    $('#match-title').textContent = 'Practice';
    const types = Object.keys(M.TYPES), type = pick(types);
    host.innerHTML = '<div class="md"><div class="md-stage"></div></div>';
    const stage = $('.md-stage', host);
    const ch = new M.Chance(stage, { type, skills: { finish: 70, volley: 70, comp: 70, power: 70, pace: 70 }, energy: 0.9, keeperQ: 70, kit: { shirt: '#c8102e', trim: '#ffffff', shorts: '#ffffff', socks: '#c8102e' }, oppKit: { shirt: '#f8fafc', trim: '#111827', shorts: '#f8fafc' }, keeperKit: { shirt: '#16a34a', trim: '#111827', shorts: '#111827' }, look: { skin: '#d7a27c', hair: '#2b2018', boots: '#facc15' }, num: 9, surname: 'You',
      onDone: () => { setTimeout(() => { ch.destroy(); closeMatch(); }, 300); } });
    md = { destroy: () => ch.destroy() };
  }
  // The title "photo": a floodlit ground printed as halftone dots, like a cheap programme cover.
  function drawHero() {
    const cv = $('#hero-cv'); if (!cv) return;
    const paint = () => {
      const W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return;
      const d = Math.min(2, devicePixelRatio || 1); cv.width = W * d; cv.height = H * d;
      const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0);
      g.fillStyle = '#ece3cc'; g.fillRect(0, 0, W, H);
      const lights = [[0.13, 0.13], [0.87, 0.13]];
      const ar = W / H;
      const inCap = (u, v, x1, y1, x2, y2, r) => { const dx = x2 - x1, dy = y2 - y1, t = clamp(((u - x1) * dx + (v - y1) * dy) / (dx * dx + dy * dy), 0, 1); return Math.hypot((u - x1 - dx * t) * ar, v - y1 - dy * t) < r; };
      // a player seen from behind, arms out, walking into the light
      const player = (u, v) => Math.hypot((u - 0.5) * ar, v - 0.6) < 0.045 || inCap(u, v, 0.5, 0.67, 0.5, 0.8, 0.07) || inCap(u, v, 0.48, 0.67, 0.39, 0.79, 0.024) || inCap(u, v, 0.52, 0.67, 0.61, 0.79, 0.024)
        || inCap(u, v, 0.485, 0.82, 0.47, 1.02, 0.03) || inCap(u, v, 0.515, 0.82, 0.535, 1.02, 0.03);
      const dark = (u, v) => {
        if (player(u, v)) return Math.abs((u - 0.5) * ar) < 0.02 && v > 0.71 && v < 0.77 ? 0.15 : 0.97;
        let k;
        if (v < 0.52) {
          k = 0.9 - v * 0.3;
          for (const [lx, ly] of lights) {
            const q = ((u - lx) * ar) ** 2 + (v - ly) ** 2; k -= 0.9 * Math.exp(-q / 0.014);
            if (Math.abs(u - lx) * ar < 0.075 && Math.abs(v - ly) < 0.04) k = (Math.floor((u - lx) * ar * 60) + Math.floor((v - ly) * 60)) % 2 ? 0 : 0.25;
            else if (Math.abs(u - lx) * ar < 0.008 && v > ly + 0.04) k = 0.97;
          }
          const roof = 0.33 - Math.abs(u - 0.5) * 0.05;
          if (v > roof) k = v < roof + 0.02 ? 0.98 : clamp(0.62 + 0.28 * Math.sin(u * 700) * Math.sin(v * 260 + u * 90), 0.3, 0.92);
        } else {
          const z = (v - 0.52) / 0.48, stripe = Math.floor(((u - 0.5) / (0.2 + z * 0.8) + 2) * 5) % 2;
          k = 0.2 + stripe * 0.1 + z * 0.12;
          if (Math.abs(v - 0.6) < 0.004) k = 0;
          const fx = (u - 0.5) / (0.2 + z * 0.8); if (Math.abs(Math.abs(fx) - 0.36) < 0.006 && v > 0.6) k = 0;
        }
        return clamp(k, 0, 1);
      };
      const step = 5.5;
      g.fillStyle = '#1b1a17';
      for (let y = step / 2, row = 0; y < H; y += step * 0.866, row++) {
        for (let x = (row % 2) * step / 2; x < W; x += step) {
          const k = dark(x / W, y / H); if (k < 0.04) continue;
          g.beginPath(); g.arc(x, y, step * 0.58 * Math.sqrt(k), 0, 6.3); g.fill();
        }
      }
      // second ink, slightly off register: the floodlight glow in mustard
      g.globalCompositeOperation = 'multiply'; g.fillStyle = 'rgba(224,165,38,.85)';
      for (const [lx, ly] of lights) { const gr = g.createRadialGradient(lx * W + 2, ly * H + 2, 0, lx * W + 2, ly * H + 2, H * 0.28); gr.addColorStop(0, 'rgba(224,165,38,.75)'); gr.addColorStop(1, 'rgba(224,165,38,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
      g.globalCompositeOperation = 'source-over';
    };
    paint(); let to = 0; addEventListener('resize', () => { clearTimeout(to); to = setTimeout(paint, 120); });
    new MutationObserver(paint).observe($('#s-title'), { attributes: true, attributeFilter: ['class'] });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();

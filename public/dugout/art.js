/* The Dugout — original competition artwork: league crests, trophies and flags.
   Everything here is drawn from scratch as SVG; no league, cup or federation logo is reproduced. */
(function () {
  // League crest colours, short mark and the trophy shape each title uses.
  const LEAGUE_ART = {
    ENG1: { a: '#3d195b', b: '#00ff87', mark: 'PL', trophy: 'crown' },
    ENG2: { a: '#0d2a5e', b: '#e2b007', mark: 'CH', trophy: 'classic' },
    ENG3: { a: '#c8102e', b: '#f1f1f1', mark: 'L1', trophy: 'classic' },
    ESP1: { a: '#ff4b44', b: '#ffd166', mark: 'LL', trophy: 'tall' },
    ESP2: { a: '#2e5aac', b: '#ff4b44', mark: 'LL2', trophy: 'classic' },
    ITA1: { a: '#0a2e7a', b: '#2ec4f0', mark: 'SA', trophy: 'tall' },
    ITA2: { a: '#0b6e4f', b: '#c7f464', mark: 'SB', trophy: 'classic' },
    GER1: { a: '#d20515', b: '#f4f4f4', mark: 'BL', trophy: 'plate' },
    GER2: { a: '#3c3f44', b: '#ff5a5f', mark: 'B2', trophy: 'plate' },
    FRA1: { a: '#091c3e', b: '#dae025', mark: 'L1', trophy: 'tall' },
    FRA2: { a: '#122b5c', b: '#ff8a00', mark: 'L2', trophy: 'classic' },
    POR1: { a: '#00366f', b: '#ffcc00', mark: 'LP', trophy: 'classic' },
    NED1: { a: '#e4002b', b: '#ff9f1c', mark: 'ED', trophy: 'plate' },
    TUR1: { a: '#b80d1a', b: '#ffffff', mark: 'SL', trophy: 'classic' },
    SCO1: { a: '#1e2a78', b: '#7cc0ff', mark: 'SP', trophy: 'classic' },
    BEL1: { a: '#1b1b1b', b: '#fdda24', mark: 'PL', trophy: 'classic' },
    GRE1: { a: '#0d5eaf', b: '#ffffff', mark: 'SL', trophy: 'classic' },
    USA1: { a: '#001f5b', b: '#e31937', mark: 'MLS', trophy: 'tall' },
    BRA1: { a: '#00843d', b: '#ffdd00', mark: 'BR', trophy: 'classic' },
    ARG1: { a: '#3d7cc9', b: '#ffffff', mark: 'LPF', trophy: 'classic' },
    MEX1: { a: '#0a2a1f', b: '#c8a24b', mark: 'MX', trophy: 'classic' },
    KSA1: { a: '#0b5d3b', b: '#c9a227', mark: 'SPL', trophy: 'tall' },
    JPN1: { a: '#d7000f', b: '#ffffff', mark: 'J1', trophy: 'classic' },
    ENG4: { a: '#5b2b82', b: '#f1f1f1', mark: 'L2', trophy: 'classic' },
    GER3: { a: '#1f2937', b: '#facc15', mark: '3L', trophy: 'classic' },
    AUT1: { a: '#c8102e', b: '#ffffff', mark: 'ÖBL', trophy: 'tall' },
    SUI1: { a: '#e30613', b: '#ffffff', mark: 'SSL', trophy: 'classic' },
    DEN1: { a: '#0b3d91', b: '#e4002b', mark: 'SL', trophy: 'classic' },
    NOR1: { a: '#002868', b: '#ef2b2d', mark: 'ES', trophy: 'tall' },
    SWE1: { a: '#005b99', b: '#fecc02', mark: 'AS', trophy: 'classic' },
    POL1: { a: '#1d2b4f', b: '#dc143c', mark: 'EK', trophy: 'plate' },
    CRO1: { a: '#171796', b: '#ff0000', mark: 'HNL', trophy: 'classic' },
    SRB1: { a: '#0c4076', b: '#c6363c', mark: 'SSL', trophy: 'classic' },
    UKR1: { a: '#0057b7', b: '#ffd700', mark: 'UPL', trophy: 'tall' },
    KOR1: { a: '#0f1e5a', b: '#e4002b', mark: 'K1', trophy: 'tall' },
    AUS1: { a: '#1a1a2e', b: '#f2c230', mark: 'AL', trophy: 'plate' },
    EGY1: { a: '#9b111e', b: '#f4c430', mark: 'EPL', trophy: 'classic' },
    MAR1: { a: '#006233', b: '#c1272d', mark: 'BP', trophy: 'classic' },
    COL1: { a: '#003893', b: '#fcd116', mark: 'COL', trophy: 'classic' },
    URU1: { a: '#3e7ec4', b: '#fcd116', mark: 'URU', trophy: 'classic' },
    CHI1: { a: '#0039a6', b: '#d52b1e', mark: 'CHI', trophy: 'classic' },
    ECU1: { a: '#1d3b8b', b: '#ffdd00', mark: 'LP', trophy: 'tall' },
    ESP3: { a: '#7b2d26', b: '#f4c430', mark: '1RF', trophy: 'classic' },
    ITA3: { a: '#0b4ea2', b: '#a7f3d0', mark: 'SC', trophy: 'classic' },
    FRA3: { a: '#1e3a8a', b: '#f87171', mark: 'NAT', trophy: 'classic' },
    BRA2: { a: '#14532d', b: '#fde047', mark: 'SB', trophy: 'classic' },
    CZE1: { a: '#11457e', b: '#d7141a', mark: 'CZE', trophy: 'classic' },
  };
  // Real competition names (text only), keyed by country.
  const CUPS = { ENG: 'FA Cup', ESP: 'Copa del Rey', ITA: 'Coppa Italia', GER: 'DFB-Pokal', FRA: 'Coupe de France', POR: 'Taça de Portugal', NED: 'KNVB Cup', TUR: 'Turkish Cup', SCO: 'Scottish Cup', BEL: 'Belgian Cup', GRE: 'Greek Cup', USA: 'US Open Cup', BRA: 'Copa do Brasil', ARG: 'Copa Argentina', MEX: 'Copa MX', KSA: "King's Cup", JPN: "Emperor's Cup", AUT: 'ÖFB Cup', SUI: 'Swiss Cup', DEN: 'Danish Cup', NOR: 'Norwegian Cup', SWE: 'Svenska Cupen', POL: 'Polish Cup', CRO: 'Croatian Cup', SRB: 'Serbian Cup', UKR: 'Ukrainian Cup', KOR: 'Korea Cup', AUS: 'Australia Cup', EGY: 'Egypt Cup', MAR: 'Throne Cup', COL: 'Copa Colombia', URU: 'Copa AUF Uruguay', CHI: 'Copa Chile', ECU: 'Copa Ecuador', CZE: 'MOL Cup' };
  const SOUTH = ['BRA', 'ARG', 'COL', 'URU', 'CHI', 'ECU'];
  const isSouth = c => SOUTH.includes(c);
  const continental = c => SOUTH.includes(c) ? 'Copa Libertadores' : 'Champions League';
  const secondTier = c => SOUTH.includes(c) ? 'Copa Sudamericana' : 'Europa League';

  // Country flags as emoji (subdivision flags for the home nations).
  const ISO = { ARG: 'AR', FRA: 'FR', ESP: 'ES', BRA: 'BR', POR: 'PT', GER: 'DE', NED: 'NL', BEL: 'BE', ITA: 'IT', CRO: 'HR', URU: 'UY', COL: 'CO', MAR: 'MA', USA: 'US', MEX: 'MX', JPN: 'JP', SUI: 'CH', DEN: 'DK', SEN: 'SN', TUR: 'TR', AUT: 'AT', KOR: 'KR', NOR: 'NO', IRL: 'IE', NGA: 'NG', EGY: 'EG', KSA: 'SA', IRQ: 'IQ', AUS: 'AU', CAN: 'CA', ECU: 'EC', CHI: 'CL', GRE: 'GR', POL: 'PL', SRB: 'RS', SWE: 'SE', UKR: 'UA', GHA: 'GH', CIV: 'CI', CZE: 'CZ' };
  const SUB = { ENG: 'gbeng', SCO: 'gbsct', WAL: 'gbwls' };
  function flag(code) {
    if (SUB[code]) return String.fromCodePoint(0x1F3F4, ...[...SUB[code]].map(ch => 0xE0000 + ch.charCodeAt(0)), 0xE007F);
    const iso = ISO[code]; if (!iso) return '🏳️';
    return String.fromCodePoint(...[...iso].map(ch => 0x1F1E6 + ch.charCodeAt(0) - 65));
  }

  let uid = 0;
  const metal = (id, kind) => kind === 'gold'
    ? `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff6c4"/><stop offset=".35" stop-color="#f7cf4a"/><stop offset=".7" stop-color="#d49a1c"/><stop offset="1" stop-color="#8a5a0b"/></linearGradient>`
    : `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".4" stop-color="#dfe5ec"/><stop offset=".75" stop-color="#a9b4c2"/><stop offset="1" stop-color="#5f6b7a"/></linearGradient>`;
  const base = (a, b) => `<path d="M11 40h18l2 6H9z" fill="#2b1d14"/><path d="M12 40h16v2.2H12z" fill="${a}"/><path d="M12 42.2h16v1.6H12z" fill="${b}"/>`;
  const ribbons = (a, b) => `<path d="M14 20c-4 5-5 10-3 15l3-2 1 3c1-5 1-10 1-15z" fill="${a}"/><path d="M26 20c4 5 5 10 3 15l-3-2-1 3c-1-5-1-10-1-15z" fill="${b}"/>`;

  // Each shape is a distinct silhouette so trophies read at a glance.
  const SHAPES = {
    classic: (g, a, b) => `${ribbons(a, b)}<path d="M10 6h20c0 9-3 15-10 17C13 21 10 15 10 6z" fill="url(#${g})"/><path d="M10 9C5 9 5 16 11 17M30 9c5 0 5 7-1 8" fill="none" stroke="url(#${g})" stroke-width="2.4"/><path d="M18 23h4v9h-4z" fill="url(#${g})"/><path d="M13 32h14v8H13z" fill="url(#${g})"/><path d="M13 7h3c0 7 1 11 4 14-5-1-7-7-7-14z" fill="#fff" opacity=".45"/>${base(a, b)}`,
    crown: (g, a, b) => `${ribbons(a, b)}<path d="M13 1l2.5 3L18 .5l2 3.5 2-3.5 2.5 3.5L27 1v5H13z" fill="url(#${g})"/><circle cx="20" cy="2.2" r="1.3" fill="${b}"/><path d="M10 7h20c0 9-3 14-10 16C13 21 10 16 10 7z" fill="url(#${g})"/><path d="M10 10C5 10 6 17 12 17M30 10c5 0 4 7-2 7" fill="none" stroke="url(#${g})" stroke-width="2.4"/><path d="M12 12h16" stroke="${a}" stroke-width="2"/><path d="M18 23h4v9h-4z" fill="url(#${g})"/><path d="M12 32h16v8H12z" fill="url(#${g})"/><path d="M13 8h3c0 6 1 10 4 13-5-1-7-6-7-13z" fill="#fff" opacity=".45"/>${base(a, b)}`,
    tall: (g, a, b) => `${ribbons(a, b)}<circle cx="20" cy="3" r="2.4" fill="url(#${g})"/><path d="M15 6h10l-1 4h-8z" fill="url(#${g})"/><path d="M13 10h14c0 8-2 13-7 15-5-2-7-7-7-15z" fill="url(#${g})"/><path d="M13 13c-3 1-3 6 1 8M27 13c3 1 3 6-1 8" fill="none" stroke="url(#${g})" stroke-width="2"/><path d="M18.5 25h3v6h-3z" fill="url(#${g})"/><path d="M15 31h10l2 9H13z" fill="url(#${g})"/><path d="M14 31h12" stroke="${a}" stroke-width="1.6"/><path d="M15 11h2.5c0 6 .6 9 2.5 12-3.6-1.4-5-5.4-5-12z" fill="#fff" opacity=".45"/>${base(a, b)}`,
    plate: (g, a, b) => `<ellipse cx="20" cy="19" rx="17" ry="16" fill="url(#${g})"/><ellipse cx="20" cy="19" rx="13" ry="12" fill="none" stroke="#ffffff" stroke-opacity=".55" stroke-width="1.2"/><ellipse cx="20" cy="19" rx="8.5" ry="8" fill="${a}" opacity=".85"/><ellipse cx="20" cy="19" rx="8.5" ry="8" fill="none" stroke="${b}" stroke-width="1.4"/><path d="M20 13.5l1.6 3.4 3.7.4-2.8 2.5.8 3.6-3.3-1.9-3.3 1.9.8-3.6-2.8-2.5 3.7-.4z" fill="${b}"/><path d="M8 10c3-4 8-6 12-6" stroke="#fff" stroke-opacity=".7" stroke-width="1.6" fill="none"/><path d="M16 35h8l3 8H13z" fill="url(#${g})"/>${base(a, b)}`,
    urn: (g, a, b) => `${ribbons(a, b)}<path d="M17 1h6v3h-6z" fill="url(#${g})"/><path d="M14 4h12l-1 3H15z" fill="url(#${g})"/><path d="M12 7h16c1 8-1 14-8 17-7-3-9-9-8-17z" fill="url(#${g})"/><path d="M12 9c-6-1-6 9 2 10M28 9c6-1 6 9-2 10" fill="none" stroke="url(#${g})" stroke-width="2.6"/><path d="M18 24h4v6h-4z" fill="url(#${g})"/><ellipse cx="20" cy="31.5" rx="6" ry="2" fill="url(#${g})"/><path d="M15 32h10l1.5 8h-13z" fill="url(#${g})"/><path d="M14 8h3c-.5 6 .5 11 3 14-4.6-1.4-6.4-6-6-14z" fill="#fff" opacity=".45"/>${base(a, b)}`,
    ears: (g, a, b) => `<path d="M12 6h16c0 10-2 16-8 19-6-3-8-9-8-19z" fill="url(#${g})"/><path d="M12 7C1 4 0 22 13 21M28 7c11-3 12 15-1 14" fill="none" stroke="url(#${g})" stroke-width="3.2"/><path d="M12 10h16" stroke="${a}" stroke-width="2.4"/>${[14, 17, 20, 23, 26].map(x => `<circle cx="${x}" cy="10" r=".75" fill="#fff"/>`).join('')}<path d="M18.5 25h3v6h-3z" fill="url(#${g})"/><path d="M14 31h12l1 9H13z" fill="url(#${g})"/><path d="M14 33h12" stroke="${a}" stroke-width="1.4"/><path d="M14 7h3c0 7 1 12 3.4 15.5C15.6 20.5 14 15 14 7z" fill="#fff" opacity=".5"/>${base(a, b)}`,
    ball: (g, a, b) => `${ribbons(a, b)}<circle cx="20" cy="6" r="5" fill="#fff" stroke="#1f2937" stroke-width=".8"/><path d="M20 3.4l2.2 1.6-.8 2.6h-2.8l-.8-2.6z" fill="#1f2937"/><path d="M15 11h10c0 7-2 11-5 13-3-2-5-6-5-13z" fill="url(#${g})"/><path d="M15 12c-4 0-4 6 1 7M25 12c4 0 4 6-1 7" fill="none" stroke="url(#${g})" stroke-width="2"/><path d="M18.5 24h3v7h-3z" fill="url(#${g})"/><path d="M14 31h12l1 9H13z" fill="url(#${g})"/>${base(a, b)}`,
    globe: (g, a, b) => `<circle cx="20" cy="10" r="8.5" fill="url(#${g})"/><path d="M11.5 10h17M20 1.5c-4 4-4 13 0 17M20 1.5c4 4 4 13 0 17M13 5.5c4 2 10 2 14 0M13 14.5c4-2 10-2 14 0" fill="none" stroke="#8a5a0b" stroke-opacity=".55" stroke-width=".8"/><path d="M14 16c1 6 3 9 6 11 3-2 5-5 6-11-2 3-4 4-6 4s-4-1-6-4z" fill="url(#${g})"/><path d="M16 27h8l2 13H14z" fill="url(#${g})"/><path d="M15 31h10M15 35h10" stroke="${a}" stroke-width="1.8"/><path d="M15 6c1-2 3-3 5-3" stroke="#fff" stroke-width="1.4" fill="none" opacity=".8"/>${base(a, b)}`,
  };

  // trophy: { type, name, league?, country? }
  function trophySvg(t, size = 28) {
    const L = t.league && LEAGUE_ART[t.league];
    let shape, kind, a, b;
    if (t.type === 'league') { shape = L ? L.trophy : 'classic'; kind = shape === 'plate' ? 'silver' : 'gold'; a = L ? L.a : '#1e3a8a'; b = L ? L.b : '#fbbf24'; }
    else if (t.type === 'cup') { shape = 'urn'; kind = 'silver'; a = L ? L.a : '#1e3a8a'; b = L ? L.b : '#e2e8f0'; }
    else if (t.type === 'continental') { const s = SOUTH.includes(t.country); shape = s ? 'ball' : 'ears'; kind = s ? 'gold' : 'silver'; a = s ? '#0b3d91' : '#0a1f5c'; b = s ? '#ffd400' : '#c6d4ff'; }
    else if (t.type === 'playoff') { shape = 'urn'; kind = 'silver'; a = '#e4002b'; b = '#0b1f4d'; }
    else if (t.type === 'shield') { shape = 'tall'; kind = 'silver'; a = '#f26b00'; b = '#1f1f1f'; }
    else if (t.name && t.name !== 'World Cup') { shape = 'urn'; kind = 'gold'; a = '#0f7a3b'; b = '#f4c430'; }
    else { shape = 'globe'; kind = 'gold'; a = '#0f7a3b'; b = '#f4c430'; }
    const g = 'dg' + (++uid);
    return `<svg class="trophy-svg" viewBox="0 0 40 48" width="${size}" height="${size * 1.2}" aria-hidden="true"><defs>${metal(g, kind)}</defs>${SHAPES[shape](g, a, b)}</svg>`;
  }

  function leagueBadgeSvg(key, size = 20) {
    const L = LEAGUE_ART[key] || { a: '#334155', b: '#e2e8f0', mark: '?' };
    const g = 'lg' + (++uid);
    const fs = L.mark.length > 2 ? 11 : 14;
    return `<svg class="league-svg" viewBox="0 0 40 40" width="${size}" height="${size}" aria-hidden="true"><defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${L.a}"/><stop offset="1" stop-color="${L.a}" stop-opacity=".78"/></linearGradient></defs><rect x="1.5" y="1.5" width="37" height="37" rx="10" fill="url(#${g})" stroke="${L.b}" stroke-width="2"/><path d="M20 6.5l1.5 3 3.3.4-2.4 2.3.6 3.3-3-1.6-3 1.6.6-3.3-2.4-2.3 3.3-.4z" fill="${L.b}"/><text x="20" y="31" text-anchor="middle" font-size="${fs}" font-weight="900" fill="#fff" font-family="system-ui,sans-serif" letter-spacing="-.3">${L.mark}</text></svg>`;
  }

  // National-team tournaments by confederation (real names, text only).
  const CONFED = { uefa: ['ENG', 'ESP', 'FRA', 'GER', 'POR', 'NED', 'BEL', 'ITA', 'CRO', 'SUI', 'DEN', 'TUR', 'AUT', 'NOR', 'SCO', 'WAL', 'IRL', 'GRE', 'POL', 'SRB', 'SWE', 'UKR', 'CZE'], conmebol: ['ARG', 'BRA', 'URU', 'COL', 'ECU', 'CHI'], caf: ['MAR', 'SEN', 'NGA', 'EGY', 'GHA', 'CIV'], afc: ['JPN', 'KOR', 'KSA', 'IRQ', 'AUS'], concacaf: ['USA', 'MEX', 'CAN'] };
  const REGIONAL = { uefa: 'European Championship', conmebol: 'Copa América', caf: 'Africa Cup of Nations', afc: 'Asian Cup', concacaf: 'Gold Cup' };
  const regionalCup = code => REGIONAL[Object.keys(CONFED).find(k => CONFED[k].includes(code))] || 'Nations Cup';
  const confedOf = code => Object.keys(CONFED).find(k => CONFED[k].includes(code)) || 'uefa';

  // Medals for individual awards: gold for world awards, silver-blue for league and international ones.
  function medalSvg(kind, size = 24) {
    const g = 'md' + (++uid);
    const world = kind === 'world';
    const ribbonA = world ? '#1d4ed8' : kind === 'intl' ? '#0f7a3b' : '#7c3aed', ribbonB = world ? '#facc15' : '#e2e8f0';
    return `<svg class="medal-svg" viewBox="0 0 40 48" width="${size}" height="${size * 1.2}" aria-hidden="true"><defs>${metal(g, world ? 'gold' : 'silver')}</defs><path d="M10 0h9l4 14h-9z" fill="${ribbonA}"/><path d="M30 0h-9l-4 14h9z" fill="${ribbonB}"/><path d="M12.5 0h3l3.8 13h-3z" fill="${ribbonB}" opacity=".7"/><circle cx="20" cy="30" r="14" fill="url(#${g})"/><circle cx="20" cy="30" r="10.5" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.2"/><path d="M20 22.5l2.3 4.7 5.1.6-3.8 3.5 1 5-4.6-2.6-4.6 2.6 1-5-3.8-3.5 5.1-.6z" fill="${world ? '#8a5a0b' : '#5f6b7a'}" opacity=".85"/></svg>`;
  }

  window.DUGOUT_ART = { trophySvg, leagueBadgeSvg, medalSvg, flag, CUPS, continental, secondTier, regionalCup, confedOf, CONFED, isSouth, LEAGUE_ART };
})();

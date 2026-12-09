/* Breakthrough — cutscenes.
   Cartoon frames for the big moments of a career, drawn as SVG in the same inked, grainy style as the matches.
   BTScenes.svg(kind, ctx) returns the picture; career.js decides when to show it and what the caption says.
   ctx: { kit, look, num, last, club, short, cp, cs, opp, partner, nat, label, item, rival, year } */
(function () {
  'use strict';
  const INK = '#15110b';
  let N = 0, R = Math.random;
  const seeded = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const shade = (hex, amt) => { const n = parseInt((hex || '#888888').slice(1), 16); const f = (c) => Math.max(0, Math.min(255, Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt))); return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((c) => f(c).toString(16).padStart(2, '0')).join(''); };
  const lum = (hex) => { const n = parseInt((hex || '#888888').slice(1), 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255; };
  const T = (x, y, t, size, fill, o = '') => `<text x="${x}" y="${y}" font-family="Anton, Impact, sans-serif" font-size="${size}" fill="${fill}" text-anchor="middle" ${o}>${esc(t)}</text>`;

  // ---------- the people ----------
  // A footballer, feet at (x, y), about 170 units tall at scale 1. Poses: stand, up, one, hold, wave, hands, kneel, sit, heart, walk, lie.
  function fig(x, y, sc, o = {}) {
    const k = o.kit || { shirt: '#b3202a', trim: '#ffffff', shorts: '#ffffff', socks: '#b3202a' };
    const shirt = o.suit ? (o.suit === true ? '#1d2230' : o.suit) : o.coat || k.shirt, trim = o.suit ? '#e8e4da' : k.trim || '#fff';
    const shorts = o.suit ? shade(shirt, -0.1) : k.shorts || '#fff', socks = o.suit ? '#111' : k.socks || k.shirt;
    const skin = (o.look && o.look.skin) || '#d7a27c', hair = (o.look && o.look.hair) || '#2b2018', pose = o.pose || 'stand';
    const sw = (w, c) => `stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" fill="none"`;
    const limb = (pts, w, c) => `<path d="M${pts.map((p) => p.join(' ')).join(' L')}" ${sw(w + 4, INK)}/><path d="M${pts.map((p) => p.join(' ')).join(' L')}" ${sw(w, c)}/>`;
    // arms: shoulder -> elbow -> hand
    const A = {
      stand: [[[-24, -136], [-30, -104], [-28, -78]], [[24, -136], [30, -104], [28, -78]]],
      up: [[[-24, -136], [-40, -160], [-46, -190]], [[24, -136], [40, -160], [46, -190]]],
      one: [[[-24, -136], [-30, -104], [-28, -78]], [[24, -136], [38, -162], [40, -194]]],
      hold: [[[-24, -136], [-34, -166], [-16, -196]], [[24, -136], [34, -166], [16, -196]]],
      wave: [[[-24, -136], [-30, -104], [-28, -78]], [[24, -136], [46, -150], [52, -182]]],
      hands: [[[-24, -136], [-38, -150], [-14, -170]], [[24, -136], [38, -150], [14, -170]]],
      heart: [[[-24, -136], [-30, -104], [-28, -78]], [[24, -136], [20, -112], [-6, -128]]],
      kneel: [[[-24, -136], [-56, -150], [-82, -166]], [[24, -136], [56, -150], [82, -166]]],
      sit: [[[-24, -136], [-28, -108], [-12, -92]], [[24, -136], [28, -108], [12, -92]]],
      walk: [[[-24, -136], [-34, -108], [-40, -84]], [[24, -136], [26, -106], [16, -82]]],
      hip: [[[-24, -136], [-40, -112], [-22, -92]], [[24, -136], [40, -112], [22, -92]]],
    }[pose === 'lie' ? 'stand' : pose] || [[[-24, -136], [-30, -104], [-28, -78]], [[24, -136], [30, -104], [28, -78]]];
    const arm = ([s, e, h]) => limb([s, e], 13, shirt) + limb([e, h], 10, skin) + `<circle cx="${h[0]}" cy="${h[1]}" r="6.5" fill="${o.gloves || skin}" stroke="${INK}" stroke-width="2"/>`;
    // legs
    let legs;
    if (pose === 'kneel') legs = limb([[-11, -84], [-18, -40], [-50, -34]], 14, skin) + limb([[11, -84], [18, -40], [52, -34]], 14, skin) + limb([[-18, -40], [-48, -34]], 12, socks) + limb([[18, -40], [50, -34]], 12, socks);
    else if (pose === 'sit') legs = limb([[-11, -84], [-24, -70], [-26, -30]], 14, o.suit ? shorts : skin) + limb([[11, -84], [24, -70], [26, -30]], 14, o.suit ? shorts : skin) + limb([[-25, -52], [-26, -8]], 12, socks) + limb([[25, -52], [26, -8]], 12, socks) + `<ellipse cx="-28" cy="-4" rx="11" ry="5" fill="${INK}"/><ellipse cx="28" cy="-4" rx="11" ry="5" fill="${INK}"/>`;
    else {
      const st = pose === 'walk' ? 10 : 0;
      legs = limb([[-11, -84], [-13 - st, -46], [-13 - st * 1.6, -8]], 14, o.suit ? shorts : skin) + limb([[11, -84], [13 + st, -46], [13 + st * 1.6, -8]], 14, o.suit ? shorts : skin)
        + limb([[-13 - st, -40], [-13 - st * 1.6, -9]], 12.5, socks) + limb([[13 + st, -40], [13 + st * 1.6, -9]], 12.5, socks)
        + `<ellipse cx="${-15 - st * 1.6}" cy="-4" rx="11" ry="5.5" fill="${o.boots || INK}" stroke="${INK}" stroke-width="2"/><ellipse cx="${15 + st * 1.6}" cy="-4" rx="11" ry="5.5" fill="${o.boots || INK}" stroke="${INK}" stroke-width="2"/>`;
    }
    const shortsP = o.dress ? '' : `<path d="M-24 -98 L24 -98 L27 -68 L3 -66 L0 -74 L-3 -66 L-27 -68z" fill="${shorts}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`;
    const torso = o.dress
      ? `<path d="M-20 -142 Q0 -148 20 -142 L24 -100 L40 -14 L-40 -14 L-24 -100z" fill="${o.dress}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`
      : `<path d="M-26 -140 Q0 -150 26 -140 L24 -96 L-24 -96z" fill="${shirt}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`;
    let deco = '';
    if (!o.dress && !o.suit && !o.coat) {
      deco += `<path d="M-24 -100 H24" stroke="${trim}" stroke-width="3"/>`;
      if (o.back) deco += T(0, -106, o.num ?? 9, 30, trim) + (o.name ? T(0, -126, String(o.name).toUpperCase().slice(0, 11), 9, trim, 'letter-spacing="1"') : '');
      else deco += `<path d="M-9 -145 L0 -134 L9 -145" stroke="${trim}" stroke-width="3" fill="none"/><rect x="8" y="-134" width="7" height="8" rx="1.5" fill="${trim}" opacity=".85"/>`;
    }
    if (o.suit) deco += `<path d="M-9 -146 L0 -128 L9 -146" fill="#e8e4da" stroke="${INK}" stroke-width="2"/><path d="M-3 -136 L3 -136 L4 -106 L0 -101 L-4 -106z" fill="${o.tie || '#b3202a'}" stroke="${INK}" stroke-width="1.5"/>`;
    if (o.coat) deco += `<path d="M0 -146 V-96" stroke="${shade(o.coat, 0.25)}" stroke-width="2.5"/><path d="M-24 -96 L-26 -66 L26 -66 L24 -96" fill="${o.coat}" stroke="${INK}" stroke-width="3"/>`;
    // head
    const hy = -160, mood = o.mood || (pose === 'up' || pose === 'kneel' || pose === 'hold' ? 'yell' : pose === 'hands' ? 'sad' : 'smile');
    let face = '';
    if (!o.back) {
      face = `<circle cx="-5.5" cy="${hy - 1}" r="1.9" fill="${INK}"/><circle cx="5.5" cy="${hy - 1}" r="1.9" fill="${INK}"/>`;
      face += mood === 'yell' ? `<ellipse cx="0" cy="${hy + 8}" rx="4.5" ry="5" fill="#4a1410" stroke="${INK}" stroke-width="1.5"/>`
        : mood === 'sad' ? `<path d="M-5 ${hy + 10} Q0 ${hy + 6} 5 ${hy + 10}" ${sw(2, INK)}/>` : `<path d="M-5 ${hy + 7} Q0 ${hy + 11} 5 ${hy + 7}" ${sw(2, INK)}/>`;
    }
    const hairP = o.long
      ? `<path d="M-17 ${hy + 16} Q-20 ${hy - 20} 0 ${hy - 18} Q20 ${hy - 20} 17 ${hy + 16} L12 ${hy - 2} Q0 ${hy - 10} -12 ${hy - 2}z" fill="${hair}" stroke="${INK}" stroke-width="2.5"/>`
      : o.back ? `<path d="M-15.5 ${hy + 4} Q-17 ${hy - 18} 0 ${hy - 17} Q17 ${hy - 18} 15.5 ${hy + 4} Q0 ${hy + 9} -15.5 ${hy + 4}z" fill="${hair}"/>`
      : `<path d="M-15.5 ${hy - 2} Q-15 ${hy - 19} 0 ${hy - 18} Q15 ${hy - 19} 15.5 ${hy - 2} Q6 ${hy - 10} -15.5 ${hy - 2}z" fill="${hair}"/>`;
    const head = `<rect x="-6" y="${hy + 10}" width="12" height="10" fill="${shade(skin, -0.2)}"/><circle cx="0" cy="${hy}" r="16" fill="${skin}" stroke="${INK}" stroke-width="3"/>${hairP}${face}`;
    const tilt = pose === 'hands' ? 'rotate(8 0 -150)' : pose === 'kneel' ? 'rotate(-10 0 -100)' : '';
    const prop = o.prop ? `<g transform="translate(${pose === 'hold' ? 0 : pose === 'one' ? 40 : pose === 'wave' ? 52 : 28} ${pose === 'hold' ? -204 : pose === 'one' ? -200 : -80})">${o.prop}</g>` : '';
    const band = o.armband ? (() => { const [sa, ea] = A[0]; const mx = (sa[0] + ea[0]) / 2, my = (sa[1] + ea[1]) / 2; return `<circle cx="${mx}" cy="${my}" r="8" fill="#e0c25a" stroke="${INK}" stroke-width="2"/>${T(mx, my + 3.5, 'C', 9, INK)}`; })() : '';
    const cap = o.cap ? `<path d="M-17 ${hy - 6} Q-16 ${hy - 22} 0 ${hy - 21} Q16 ${hy - 22} 18 ${hy - 7} L24 ${hy - 4} Q0 ${hy - 2} -17 ${hy - 6}z" fill="${o.cap}" stroke="${INK}" stroke-width="2.5"/>` : '';
    const body = `${legs}${shortsP}<g transform="${tilt}">${arm(A[0])}${band}${torso}${deco}${head}${cap}${arm(A[1])}${prop}</g>`;
    const shadow = `<ellipse cx="0" cy="0" rx="${pose === 'kneel' ? 62 : 34}" ry="6" fill="#000" opacity=".32"/>`;
    if (pose === 'lie') return `<g transform="translate(${x} ${y}) scale(${sc}) rotate(-90)">${body}</g>`;
    return `<g transform="translate(${x} ${y}) scale(${sc})">${shadow}${body}</g>`;
  }

  // ---------- scenery ----------
  const grad = (id, stops, vert = true) => `<linearGradient id="${id}${N}" x1="0" y1="0" x2="${vert ? 0 : 1}" y2="${vert ? 1 : 0}">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a != null ? ` stop-opacity="${a}"` : ''}/>`).join('')}</linearGradient>`;
  const U = (id) => `url(#${id}${N})`;
  function crowd(y0, rows, cols, w, o = {}) {
    let s = ''; const tones = ['#2a2420', '#3b332c', '#4a4038', '#2f3338', '#5b4a3c'], skins = ['#e3b48e', '#d7a27c', '#b47b55', '#8a5636', '#f1c7a8'];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x = (c + (r % 2) * 0.5) * (w / cols) + (R() - 0.5) * 4, y = y0 + r * 15 + (R() - 0.5) * 3, team = R() < (o.team ?? 0.35);
      const col = team ? (R() < 0.6 ? o.p || '#b3202a' : o.s || '#fff') : tones[(R() * tones.length) | 0];
      const up = o.arms && R() < 0.35;
      s += `<g class="${R() < 0.5 ? 'bob' : 'bob b2'}">${up ? `<path d="M${x - 6} ${y + 2} l-4 -14 M${x + 6} ${y + 2} l4 -14" stroke="${col}" stroke-width="3" stroke-linecap="round"/>` : ''}<path d="M${x - 9} ${y + 14} Q${x - 9} ${y + 1} ${x} ${y + 1} Q${x + 9} ${y + 1} ${x + 9} ${y + 14}z" fill="${col}"/><circle cx="${x}" cy="${y - 3}" r="5" fill="${skins[(R() * 5) | 0]}"/></g>`;
    }
    return s;
  }
  const flashes = (pts) => pts.map(([x, y], i) => `<g class="flash f${i % 3}"><circle cx="${x}" cy="${y}" r="26" fill="#fff" fill-opacity=".25"/><circle cx="${x}" cy="${y}" r="7" fill="#fff"/></g>`).join('');
  const confetti = (cols, n = 60) => { let s = ''; for (let i = 0; i < n; i++) { const x = R() * 640, y = -20 - R() * 220; s += `<rect class="tick t${i % 4}" x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${4 + R() * 4 | 0}" height="${8 + R() * 6 | 0}" fill="${cols[i % cols.length]}" transform="rotate(${(R() * 180) | 0} ${x.toFixed(0)} ${y.toFixed(0)})"/>`; } return s; };
  const rain = (n = 90, op = 0.45) => { let s = ''; for (let i = 0; i < n; i++) { const x = R() * 680, y = R() * 300; s += `<path class="rain r${i % 3}" d="M${x.toFixed(0)} ${y.toFixed(0)} l-5 16" stroke="#c9d4e2" stroke-opacity="${op}" stroke-width="1.4"/>`; } return s; };
  const pylon = (x, top) => `<g><path d="M${x - 10} 150 L${x} ${top + 26} L${x + 10} 150" stroke="#0c0d10" stroke-width="4" fill="none"/><rect x="${x - 32}" y="${top}" width="64" height="30" fill="#0e1013" stroke="${INK}" stroke-width="2"/>${[0, 1].map((r) => [0, 1, 2, 3, 4].map((c) => `<rect x="${x - 29 + c * 12}" y="${top + 3 + r * 13}" width="9" height="10" fill="#fff6d8"/>`).join('')).join('')}<circle class="glow" cx="${x}" cy="${top + 15}" r="60" fill="url(#lamp${N})"/></g>`;
  function stadium(o = {}) {
    const night = !!o.night;
    let s = `<defs>${grad('sky', night ? [[0, '#05070d'], [1, '#1c2536']] : [[0, '#8f9ba3'], [1, '#c9cdcd']])}<radialGradient id="lamp${N}"><stop offset="0" stop-color="#fff1c8" stop-opacity=".55"/><stop offset="1" stop-color="#fff1c8" stop-opacity="0"/></radialGradient></defs>
      <rect width="640" height="300" fill="${U('sky')}"/>`;
    if (night) s += pylon(60, 18) + pylon(580, 18);
    s += `<rect x="0" y="62" width="640" height="10" fill="${night ? '#22262c' : '#9da2a4'}"/><rect x="0" y="72" width="640" height="${o.standH || 130}" fill="${night ? '#14171b' : '#4b5054'}"/>`;
    s += crowd(84, o.rows || 8, 34, 640, { p: o.p, s: o.s, arms: o.arms, team: o.team });
    if (o.banner) s += `<g transform="rotate(-2 320 ${o.bannerY || 150})"><rect x="${320 - o.banner.length * 9}" y="${(o.bannerY || 150) - 20}" width="${o.banner.length * 18}" height="34" fill="${o.bannerBg || '#f2efe6'}" stroke="${INK}" stroke-width="3"/>${T(320, (o.bannerY || 150) + 7, o.banner, 24, o.bannerFg || '#b3202a')}</g>`;
    s += `<rect x="0" y="${72 + (o.standH || 130)}" width="640" height="8" fill="#6b4a30" stroke="${INK}" stroke-width="2"/>`;
    const gy = 80 + (o.standH || 130);
    s += `<rect x="0" y="${gy}" width="640" height="${300 - gy}" fill="${o.grass || (night ? '#2f6a28' : '#43792f')}"/>`;
    for (let i = 0; i < 6; i++) s += `<rect x="0" y="${gy + i * ((300 - gy) / 6)}" width="640" height="${(300 - gy) / 12}" fill="#000" opacity=".06"/>`;
    if (o.mud) s += `<ellipse cx="320" cy="${gy + 46}" rx="250" ry="34" fill="#5b4a2c" opacity=".55"/>`;
    return s;
  }
  // a club crest: simple shield in the club colours with its short name
  const crest = (x, y, sc, p, s2, txt) => `<g transform="translate(${x} ${y}) scale(${sc})"><path d="M-22 -26 H22 V2 Q22 22 0 30 Q-22 22 -22 2z" fill="${p}" stroke="${INK}" stroke-width="3"/><path d="M-22 -8 H22" stroke="${s2}" stroke-width="5"/>${T(0, 18, txt || '', 13, s2)}</g>`;
  const trophy = (kind = 'cup') => kind === 'plate'
    ? `<g><ellipse cx="0" cy="0" rx="26" ry="26" fill="#d9b44a" stroke="${INK}" stroke-width="3"/><ellipse cx="0" cy="0" rx="17" ry="17" fill="none" stroke="#8c6a1c" stroke-width="2"/></g>`
    : `<g><path d="M-16 -34 H16 Q18 -8 0 0 Q-18 -8 -16 -34z" fill="#e0c25a" stroke="${INK}" stroke-width="3"/><path d="M-16 -28 Q-30 -26 -24 -12 Q-20 -6 -12 -8 M16 -28 Q30 -26 24 -12 Q20 -6 12 -8" stroke="${INK}" stroke-width="3" fill="none"/><path d="M-5 0 h10 v10 h8 v8 h-26 v-8 h8z" fill="#b88d2b" stroke="${INK}" stroke-width="2.5"/><path d="M-9 -30 Q-8 -14 -2 -8" stroke="#fff6c9" stroke-width="2.5" fill="none" opacity=".8"/></g>`;
  const ball = `<g><circle r="11" fill="#f5f3ec" stroke="${INK}" stroke-width="2.5"/><path d="M0 -4 l4 3 -1.5 5 h-5 l-1.5 -5z" fill="${INK}"/></g>`;
  const scarf = (p, s2) => `<g><rect x="-48" y="-7" width="96" height="14" fill="${p}" stroke="${INK}" stroke-width="2.5"/>${[-36, -18, 0, 18, 36].map((x) => `<rect x="${x - 4}" y="-7" width="8" height="14" fill="${s2}"/>`).join('')}<path d="M-48 -7 l-6 26 M-44 -7 l-4 24 M48 -7 l6 26 M44 -7 l4 24" stroke="${p}" stroke-width="3"/></g>`;

  // ---------- the scenes ----------
  const S = {};
  S.academy = (c) => `<defs>${grad('sky', [[0, '#7d8890'], [1, '#b9bfbf']])}</defs><rect width="640" height="300" fill="${U('sky')}"/>
    <rect y="196" width="640" height="104" fill="#4e7a34"/><rect y="196" width="640" height="6" fill="#3a5c28"/>
    ${[...Array(9)].map((_, i) => `<rect x="${60 + i * 64}" y="120" width="5" height="80" fill="#2c3136"/>`).join('')}<path d="M40 128 H600 M40 160 H600" stroke="#3a4046" stroke-width="2"/>${[...Array(56)].map((_, i) => `<path d="M${40 + i * 10} 124 V196" stroke="#4a5158" stroke-width="1"/>`).join('')}
    <rect x="216" y="70" width="208" height="46" fill="${c.cp}" stroke="${INK}" stroke-width="3"/>${T(320, 92, c.club, 17, lum(c.cp) > 0.6 ? INK : '#fff')}${T(320, 110, 'ACADEMY · PLAYERS ONLY', 10, lum(c.cp) > 0.6 ? INK : c.cs, 'letter-spacing="2"')}
    <path d="M226 116 V200 M414 116 V200" stroke="#2c3136" stroke-width="6"/>
    ${[...Array(6)].map((_, i) => `<path d="M${140 + i * 70} 262 l8 -16 8 16z" fill="#f08a1c" stroke="${INK}" stroke-width="2"/>`).join('')}
    ${fig(320, 270, 0.82, { kit: { shirt: '#30353c', trim: '#ccc', shorts: '#30353c', socks: '#30353c' }, coat: '#30353c', look: c.look, pose: 'walk', prop: `<g transform="translate(-8 0)"><rect x="-30" y="-6" width="40" height="22" rx="6" fill="${c.cp}" stroke="${INK}" stroke-width="2.5"/><path d="M-22 -6 q10 -10 20 0" stroke="${INK}" stroke-width="3" fill="none"/></g>` })}
    ${rain(70, 0.35)}`;
  S.debut = (c) => `<defs>${grad('tun', [[0, '#0d0e10'], [1, '#22252a']])}<radialGradient id="mouth${N}" cx=".5" cy=".5" r=".6"><stop offset="0" stop-color="#fffbe8"/><stop offset=".6" stop-color="#d9e6b5"/><stop offset="1" stop-color="#7fa25a"/></radialGradient></defs>
    <rect width="640" height="300" fill="${U('tun')}"/>
    <path d="M0 0 L250 90 L390 90 L640 0 L640 300 L390 210 L250 210 L0 300z" fill="#1a1c20"/>
    <rect x="250" y="90" width="140" height="120" fill="url(#mouth${N})"/><rect class="glow" x="250" y="90" width="140" height="120" fill="#fff" opacity=".25"/>
    ${[...Array(6)].map((_, i) => `<path d="M${30 + i * 36} ${12 + i * 13} V${288 - i * 13}" stroke="#2c3036" stroke-width="3"/><path d="M${610 - i * 36} ${12 + i * 13} V${288 - i * 13}" stroke="#2c3036" stroke-width="3"/>`).join('')}
    <path d="M250 210 L390 210 L640 300 L0 300z" fill="#2a2d31"/>
    <rect x="96" y="40" width="96" height="40" fill="${c.cp}" stroke="${INK}" stroke-width="2" transform="skewY(20)"/>
    ${fig(300, 300, 1.05, { kit: c.kit, look: c.look, back: true, num: c.num, name: c.last, pose: 'stand' })}
    ${fig(372, 286, 0.5, { kit: { shirt: c.cp, trim: c.cs, shorts: c.cs, socks: c.cp }, look: { skin: '#f1c7a8', hair: '#8c6a43' }, back: true, num: '', pose: 'stand' })}`;
  S.firstgoal = (c) => stadium({ p: c.opp || '#2a3d6b', s: '#f2f2ee', arms: false, team: 0.6, rows: 8 }) + flashes([[90, 120], [210, 100], [470, 110], [560, 130], [330, 96]]) + `
    <path d="M0 268 Q320 250 640 268" stroke="#f2f2ee" stroke-width="3" fill="none" opacity=".6"/>
    <path d="M140 284 L230 270" stroke="#2e5a22" stroke-width="10" stroke-linecap="round" opacity=".7"/>
    ${fig(330, 286, 0.95, { kit: c.kit, look: c.look, num: c.num, pose: 'kneel' })}`;
  S.hattrick = (c) => stadium({ p: c.cp, s: c.cs, arms: true, team: 0.6, night: true }) + flashes([[120, 130], [520, 120], [330, 110]]) + fig(320, 290, 0.95, { kit: c.kit, look: c.look, num: c.num, pose: 'hold', prop: ball }) + T(320, 40, 'HAT-TRICK', 34, '#fff6d8', 'class="pop" stroke="#15110b" stroke-width="2"');
  S.bench = (c) => stadium({ p: c.cp, s: c.cs, rows: 6, standH: 100, night: true }) + `
    <rect x="80" y="150" width="480" height="150" fill="#1a1d22" opacity=".85"/><path d="M70 150 Q320 112 570 150 L570 162 Q320 126 70 162z" fill="#a9c2d0" opacity=".45" stroke="${INK}" stroke-width="2"/>
    ${[...Array(7)].map((_, i) => `<rect x="${100 + i * 64}" y="226" width="54" height="34" rx="4" fill="${c.cp}" stroke="${INK}" stroke-width="2"/>`).join('')}
    ${fig(196, 290, 0.66, { coat: '#262a30', look: { skin: '#e3b48e', hair: '#5a3d26' }, pose: 'sit', mood: 'smile' })}
    ${fig(324, 290, 0.66, { coat: '#262a30', look: c.look, pose: 'sit', mood: 'sad' })}
    ${fig(452, 290, 0.66, { coat: '#262a30', look: { skin: '#8a5636', hair: '#141414' }, pose: 'sit', mood: 'smile' })}${rain(110, 0.5)}`;
  S.injury = (c) => stadium({ p: c.cp, s: c.cs, rows: 7 }) + `
    <g transform="translate(330 262)"><rect x="-120" y="-10" width="240" height="16" rx="3" fill="#e9e3d2" stroke="${INK}" stroke-width="3"/><path d="M-130 -2 H-100 M100 -2 H130" stroke="#7a7f86" stroke-width="5"/></g>
    ${fig(432, 246, 0.74, { kit: c.kit, look: c.look, pose: 'lie', mood: 'sad' })}
    ${fig(470, 290, 0.75, { kit: { shirt: '#1d2b48', trim: '#fff', shorts: '#1d2b48', socks: '#1d2b48' }, look: { skin: '#d7a27c', hair: '#8c6a43' }, pose: 'hip', mood: 'sad', prop: `<rect x="-10" y="-10" width="20" height="14" rx="5" fill="#f2d04a" stroke="${INK}" stroke-width="2"/>` })}
    ${fig(150, 290, 0.75, { kit: { shirt: '#1d2b48', trim: '#fff', shorts: '#1d2b48', socks: '#1d2b48' }, look: { skin: '#b47b55', hair: '#141414' }, pose: 'stand', mood: 'sad' })}`;
  S.derby = (c) => { const rv = c.rival || {}; return `<defs>${grad('tun', [[0, '#0d0e10'], [1, '#24272c']])}</defs><rect width="640" height="300" fill="${U('tun')}"/>
    <path d="M0 0 L240 80 L400 80 L640 0" fill="#16181c"/><rect x="240" y="80" width="160" height="110" fill="#e9f0d6" opacity=".9"/><path d="M240 190 L400 190 L640 300 L0 300z" fill="#2a2d31"/>
    <rect x="18" y="16" width="150" height="34" fill="#c8202f" stroke="${INK}" stroke-width="3"/>${T(93, 41, 'HEAD TO HEAD', 20, '#fff')}
    ${fig(230, 296, 0.98, { kit: c.kit, look: c.look, num: c.num, pose: 'stand', mood: 'smile' })}
    ${fig(410, 296, 0.98, { kit: rv.kit, look: rv.look, num: rv.num, pose: 'stand', mood: 'smile' })}
    <g transform="translate(230 112)"><rect x="-44" y="-12" width="88" height="22" rx="11" fill="#0f1115" stroke="#8a8f99"/>${T(0, 5, 'YOU', 13, '#fff')}</g>
    <g transform="translate(410 112)"><rect x="-54" y="-12" width="108" height="22" rx="11" fill="#7f1d1d" stroke="#fca5a5"/>${T(0, 5, String(rv.first || 'RIVAL').toUpperCase(), 13, '#fff')}</g>
    ${flashes([[60, 240], [590, 230]])}`; };
  S.unveil = (c) => { let wall = ''; for (let r = 0; r < 5; r++) for (let k = 0; k < 8; k++) wall += crest(40 + k * 82 + (r % 2) * 41, 30 + r * 58, 0.75, c.cp, c.cs, c.short); return `<rect width="640" height="300" fill="${shade(c.cp, -0.35)}"/>${wall}<rect width="640" height="300" fill="#000" opacity=".25"/>
    ${fig(320, 300, 1.05, { kit: c.kit, look: c.look, num: c.num, pose: 'hold', prop: scarf(c.cp, c.cs) })}
    <rect x="160" y="236" width="320" height="64" fill="#15171b" stroke="${INK}" stroke-width="3"/>${crest(320, 268, 0.8, c.cp, c.cs, c.short)}
    ${[210, 250, 390, 430].map((x) => `<rect x="${x - 3}" y="214" width="6" height="24" fill="${INK}"/><rect x="${x - 7}" y="206" width="14" height="14" rx="7" fill="#22252b"/>`).join('')}
    ${flashes([[70, 80], [560, 60], [600, 190], [40, 210], [480, 140]])}`; };
  S.loan = (c) => `<defs>${grad('sky', [[0, '#8a949b'], [1, '#c9cccb']])}</defs><rect width="640" height="300" fill="${U('sky')}"/>
    <rect x="60" y="90" width="300" height="110" fill="#c9c3b4" stroke="${INK}" stroke-width="3"/>${[...Array(5)].map((_, i) => `<rect x="${80 + i * 56}" y="110" width="40" height="30" fill="#5d7381" stroke="${INK}" stroke-width="2"/>`).join('')}
    <rect x="96" y="60" width="228" height="34" fill="${c.cp}" stroke="${INK}" stroke-width="3"/>${T(210, 84, c.club + ' TRAINING GROUND', 13, lum(c.cp) > 0.6 ? INK : '#fff')}
    <rect y="200" width="640" height="100" fill="#55595d"/>${[...Array(5)].map((_, i) => `<path d="M${40 + i * 130} 250 h70" stroke="#e8e4da" stroke-width="4"/>`).join('')}
    <g transform="translate(470 238)"><rect x="-80" y="-34" width="160" height="40" rx="8" fill="#7a2027" stroke="${INK}" stroke-width="3"/><path d="M-56 -34 L-40 -60 H36 L56 -34" fill="#7a2027" stroke="${INK}" stroke-width="3"/><path d="M-36 -56 H-4 V-36 H-50z M4 -56 H32 L48 -36 H4z" fill="#a8c0cf"/><circle cx="-48" cy="8" r="13" fill="${INK}"/><circle cx="48" cy="8" r="13" fill="${INK}"/></g>
    ${fig(250, 282, 0.82, { coat: '#2b3036', look: c.look, pose: 'walk', prop: `<g transform="translate(-6 4)"><rect x="-28" y="-4" width="44" height="22" rx="6" fill="#1f2328" stroke="${INK}" stroke-width="2.5"/><path d="M-20 -4 q12 -10 24 0" stroke="${INK}" stroke-width="3" fill="none"/></g>` })}`;
  S.renew = (c) => { let wall = ''; for (let r = 0; r < 4; r++) for (let k = 0; k < 8; k++) wall += crest(40 + k * 82 + (r % 2) * 41, 30 + r * 58, 0.6, c.cp, c.cs, c.short); return `<rect width="640" height="300" fill="${shade(c.cp, -0.4)}"/>${wall}<rect width="640" height="300" fill="#000" opacity=".3"/>
    ${fig(220, 262, 0.85, { suit: '#22262e', tie: c.cp, look: { skin: '#f1c7a8', hair: '#bfbfbf' }, pose: 'sit', mood: 'smile' })}
    ${fig(420, 262, 0.85, { kit: c.kit, look: c.look, pose: 'sit', mood: 'smile' })}
    <rect x="110" y="210" width="420" height="22" fill="#6b4a30" stroke="${INK}" stroke-width="3"/><rect x="130" y="232" width="380" height="68" fill="#5a3d26" stroke="${INK}" stroke-width="3"/>
    <g transform="translate(330 204) rotate(-4)"><rect x="-38" y="-8" width="76" height="12" fill="#f4f0e4" stroke="${INK}" stroke-width="2"/><path class="pen" d="M20 -4 l30 -26" stroke="${INK}" stroke-width="4" stroke-linecap="round"/></g>
    ${flashes([[80, 70], [560, 80], [600, 200]])}`; };
  const CARS = {
    car1: { body: 'M-90 0 V-30 Q-86 -40 -70 -42 L-44 -70 H40 Q58 -70 70 -44 L92 -38 V0z', win: 'M-38 -64 H-2 V-44 H-56z M6 -64 H36 Q48 -62 58 -44 H6z', col: '#8f2a2a' },
    car2: { body: 'M-120 0 V-24 Q-116 -36 -96 -38 L-60 -62 H44 Q66 -62 84 -40 L118 -34 Q124 -30 124 -18 V0z', win: 'M-52 -56 H-6 V-40 H-76z M2 -56 H40 Q56 -56 70 -40 H2z', col: '#232c3a' },
    car3: { body: 'M-130 0 V-18 Q-126 -28 -100 -30 L-40 -50 Q0 -56 40 -48 L112 -28 Q130 -24 130 -12 V0z', win: 'M-34 -46 Q0 -52 34 -44 L60 -32 H-50z', col: '#d4202a' },
    car4: { body: 'M-140 0 V-12 Q-136 -24 -110 -26 L-30 -44 Q10 -48 50 -40 L126 -22 Q140 -18 140 -8 V0z', win: 'M-26 -40 Q10 -44 46 -36 L70 -26 H-50z', col: '#e0a526', wing: true },
  };
  S.car = (c) => { const k = CARS[c.item] || CARS.car1; return `<defs>${grad('sky', [[0, '#a8b2b6'], [1, '#e1ddd2']])}</defs><rect width="640" height="300" fill="${U('sky')}"/>
    <rect x="0" y="40" width="640" height="150" fill="#d8d2c2"/>${[...Array(6)].map((_, i) => `<rect x="${20 + i * 106}" y="56" width="88" height="110" fill="#9fb4c0" stroke="${INK}" stroke-width="3"/>`).join('')}
    <rect x="200" y="14" width="240" height="34" fill="#15171b" stroke="${INK}" stroke-width="2"/>${T(320, 39, c.item === 'car1' ? 'USED CARS · BARGAINS' : 'PRESTIGE MOTORS', 18, '#e0a526')}
    <rect y="190" width="640" height="110" fill="#bdb6a6"/><path d="M0 190 H640" stroke="${INK}" stroke-width="3"/>
    <g transform="translate(250 262)"><ellipse cx="0" cy="4" rx="140" ry="10" fill="#000" opacity=".3"/><path d="${k.body}" fill="${k.col}" stroke="${INK}" stroke-width="3.5" stroke-linejoin="round"/><path d="${k.win}" fill="#b8ccd6" stroke="${INK}" stroke-width="2.5"/>${k.wing ? `<path d="M100 -30 L128 -42 L138 -42 L132 -28" fill="${INK}"/>` : ''}<path class="shine" d="M-60 -20 H60" stroke="#fff" stroke-width="3" opacity=".5"/><circle cx="-72" cy="0" r="20" fill="${INK}"/><circle cx="-72" cy="0" r="9" fill="#9aa0a6"/><circle cx="76" cy="0" r="20" fill="${INK}"/><circle cx="76" cy="0" r="9" fill="#9aa0a6"/></g>
    ${fig(470, 286, 0.88, { kit: { shirt: '#2b3036', trim: '#ddd', shorts: '#2b3036', socks: '#2b3036' }, coat: '#3a3f46', look: c.look, pose: 'one', mood: 'smile', prop: `<g><circle r="7" fill="none" stroke="#c9c9c9" stroke-width="3"/><rect x="4" y="-3" width="14" height="6" fill="#c9c9c9" stroke="${INK}" stroke-width="1.5"/></g>` })}
    <g class="pop" transform="translate(120 70) rotate(-8)"><rect x="-56" y="-20" width="112" height="40" fill="#e0a526" stroke="${INK}" stroke-width="3"/>${T(0, 10, 'SOLD', 26, INK)}</g>`; };
  const HOUSES = {
    home1: `<rect x="300" y="40" width="200" height="190" fill="#a89a86" stroke="${INK}" stroke-width="3"/>${[...Array(4)].map((_, r) => [0, 1, 2].map((k) => `<rect x="${318 + k * 62}" y="${56 + r * 42}" width="40" height="28" fill="${r === 2 && k === 1 ? '#f6dc8a' : '#5d7381'}" stroke="${INK}" stroke-width="2"/>`).join('')).join('')}`,
    home2: `<path d="M260 120 L380 50 L500 120z" fill="#6b3a2c" stroke="${INK}" stroke-width="3"/><rect x="270" y="120" width="220" height="110" fill="#c9b79a" stroke="${INK}" stroke-width="3"/><rect x="360" y="170" width="40" height="60" fill="#2f4a3a" stroke="${INK}" stroke-width="2.5"/>${[290, 430].map((x) => `<rect x="${x}" y="140" width="44" height="34" fill="#f6dc8a" stroke="${INK}" stroke-width="2"/>`).join('')}<rect x="440" y="60" width="20" height="40" fill="#6b3a2c" stroke="${INK}" stroke-width="2"/>`,
    home3: `<path d="M200 100 L380 40 L560 100z" fill="#5a5f63" stroke="${INK}" stroke-width="3"/><rect x="210" y="100" width="340" height="130" fill="#e6ddc8" stroke="${INK}" stroke-width="3"/>${[...Array(6)].map((_, i) => `<rect x="${236 + i * 52}" y="104" width="12" height="126" fill="#f4efe2" stroke="${INK}" stroke-width="2"/>`).join('')}${[...Array(5)].map((_, i) => `<rect x="${252 + i * 52}" y="130" width="28" height="40" fill="#f6dc8a" stroke="${INK}" stroke-width="2"/>`).join('')}<path d="M40 230 V160 M120 230 V160" stroke="#15110b" stroke-width="6"/>${[...Array(8)].map((_, i) => `<path d="M${46 + i * 9} 230 V176" stroke="#15110b" stroke-width="2.5"/>`).join('')}`,
  };
  S.house = (c) => `<defs>${grad('sky', [[0, '#5d6f86'], [1, '#e7c58f']])}</defs><rect width="640" height="300" fill="${U('sky')}"/><circle cx="560" cy="80" r="30" fill="#ffe3a1" opacity=".8"/>
    ${HOUSES[c.item] || HOUSES.home1}<rect y="230" width="640" height="70" fill="#46713a"/><path d="M380 230 L360 300 H440 L410 230z" fill="#b9b09c"/>
    ${fig(200, 290, 0.9, { kit: { shirt: '#2b3036' }, coat: '#3a3f46', look: c.look, pose: 'one', mood: 'smile', prop: `<g class="swing"><circle r="7" fill="none" stroke="#e0c25a" stroke-width="3"/><path d="M5 2 l14 8 M14 7 l3 -4" stroke="#e0c25a" stroke-width="3"/></g>` })}
    ${c.partner ? fig(120, 290, 0.84, { dress: '#7a2a4a', look: { skin: '#e3b48e', hair: '#5a3d26' }, long: true, pose: 'wave', mood: 'smile' }) : ''}`;
  S.jet = (c) => `<defs>${grad('sky', [[0, '#5b7da3'], [1, '#d9e3ea']])}</defs><rect width="640" height="300" fill="${U('sky')}"/><rect y="220" width="640" height="80" fill="#6d7074"/><path d="M0 250 H640" stroke="#e0a526" stroke-width="4" stroke-dasharray="30 20"/>
    <g transform="translate(330 196)"><path d="M-260 0 Q-270 -40 -200 -46 L220 -46 Q290 -40 300 -10 Q290 10 220 10 L-200 10 Q-250 10 -260 0z" fill="#f2f0ea" stroke="${INK}" stroke-width="3.5"/><path d="M-230 -46 L-280 -110 L-240 -110 L-170 -46z" fill="#f2f0ea" stroke="${INK}" stroke-width="3"/>${[...Array(9)].map((_, i) => `<circle cx="${-120 + i * 34}" cy="-24" r="8" fill="#5d7381" stroke="${INK}" stroke-width="2"/>`).join('')}<path d="M-200 -16 H240" stroke="${c.cp}" stroke-width="6"/><path d="M-60 -6 L40 50 L90 50 L20 -6z" fill="#dedad0" stroke="${INK}" stroke-width="3"/></g>
    <path d="M140 190 L60 252 M170 190 L90 252" stroke="#9aa0a6" stroke-width="5"/>${[...Array(6)].map((_, i) => `<path d="M${136 - i * 13} ${200 + i * 10} h30" stroke="#9aa0a6" stroke-width="4"/>`).join('')}
    ${fig(150, 186, 0.62, { kit: { shirt: '#2b3036' }, coat: '#2b3036', look: c.look, pose: 'wave', mood: 'smile' })}`;
  S.dog = (c) => `<defs>${grad('sky', [[0, '#9fb0bb'], [1, '#e1ddd2']])}</defs><rect width="640" height="300" fill="${U('sky')}"/><rect y="210" width="640" height="90" fill="#5c8a3d"/>${[...Array(14)].map((_, i) => `<path d="M${i * 50} 210 V160" stroke="#7a5a3a" stroke-width="5"/>`).join('')}<path d="M0 172 H640 M0 196 H640" stroke="#7a5a3a" stroke-width="5"/>
    ${fig(300, 286, 0.95, { kit: c.kit, look: c.look, num: c.num, pose: 'stand', mood: 'smile' })}
    <g transform="translate(400 284)"><ellipse cx="0" cy="2" rx="40" ry="5" fill="#000" opacity=".3"/><path d="M-34 -10 Q-36 -40 0 -40 Q30 -40 30 -16 L28 0 M-30 -10 L-32 0 M-8 -12 L-8 0 M16 -12 L16 0" stroke="${INK}" stroke-width="4" fill="#b07a3e" stroke-linecap="round"/><g transform="translate(24 -46)"><circle r="16" fill="#b07a3e" stroke="${INK}" stroke-width="3"/><path d="M-10 -10 L-16 6 M8 -12 L16 4" stroke="#6b4423" stroke-width="7" stroke-linecap="round"/><circle cx="-4" cy="-2" r="2" fill="${INK}"/><circle cx="6" cy="-2" r="2" fill="${INK}"/><ellipse cx="2" cy="6" rx="4" ry="3" fill="${INK}"/><path d="M2 10 q0 8 4 8" stroke="#d84a5a" stroke-width="4" stroke-linecap="round"/></g><path class="wag" d="M-34 -30 q-16 -12 -10 -26" stroke="${INK}" stroke-width="6" stroke-linecap="round" fill="none"/></g>`;
  S.partner = (c) => `<defs>${grad('sky', [[0, '#090812'], [1, '#231a2e']])}</defs><rect width="640" height="300" fill="${U('sky')}"/>
    <rect x="80" y="40" width="480" height="210" fill="#1a1620"/><rect x="230" y="120" width="180" height="130" fill="#0e0c12" stroke="#2c2634" stroke-width="3"/>
    <g class="neon">${T(320, 96, c.venue || 'PALACE', 46, '#ff5fa8', 'stroke="#ffd1e6" stroke-width="1.5"')}</g>
    <rect y="250" width="640" height="50" fill="#26232b"/>${[...Array(8)].map((_, i) => `<path d="M${i * 90} 280 h40" stroke="#d6d0c4" stroke-width="3" opacity=".3"/>`).join('')}
    <path d="M226 252 C226 230 414 230 414 252" stroke="#c9a54a" stroke-width="3" fill="none"/>${[240, 400].map((x) => `<rect x="${x - 3}" y="226" width="6" height="28" fill="#c9a54a"/>`).join('')}
    ${fig(270, 290, 0.86, { kit: { shirt: '#1f2328' }, coat: '#1f2328', look: c.look, pose: 'stand', mood: 'smile' })}
    ${fig(372, 290, 0.82, { dress: '#c8202f', look: { skin: '#d7a27c', hair: '#2b2018' }, long: true, pose: 'wave', mood: 'smile' })}
    <path class="heart" d="M320 150 c-8 -12 -24 -4 -16 8 l16 14 16 -14 c8 -12 -8 -20 -16 -8z" fill="#ff5fa8" stroke="${INK}" stroke-width="2"/>`;
  S.tabloid = (c) => `<rect width="640" height="300" fill="#2b2620"/><g transform="rotate(-3 320 150)"><rect x="110" y="18" width="420" height="268" fill="#f4efe2" stroke="${INK}" stroke-width="3"/>
    <rect x="110" y="18" width="420" height="52" fill="#c8202f"/>${T(320, 58, 'THE SUNDAY SCOOP', 38, '#fff')}
    ${T(320, 104, `${String(c.last).toUpperCase()}'S BIG NIGHT OUT`, 30, INK)}
    <rect x="128" y="116" width="210" height="150" fill="#1a1620" stroke="${INK}" stroke-width="2"/>
    <g clip-path="inset(0)">${fig(234, 262, 0.62, { kit: { shirt: '#1f2328' }, coat: '#1f2328', look: c.look, pose: 'hands', mood: 'yell' })}</g>
    <circle class="flash f0" cx="300" cy="140" r="30" fill="#fff" fill-opacity=".5"/>
    ${[...Array(9)].map((_, i) => `<rect x="352" y="${122 + i * 15}" width="${150 - (i % 3) * 22}" height="6" fill="#8a8274"/>`).join('')}
    <rect x="352" y="262" width="160" height="4" fill="#8a8274"/>${T(430, 252, 'EXCLUSIVE', 16, '#c8202f')}</g>`;
  S.wedding = (c) => `<defs>${grad('sky', [[0, '#a8bccc'], [1, '#eee6d6']])}</defs><rect width="640" height="300" fill="${U('sky')}"/>
    <path d="M190 260 V110 Q320 10 450 110 V260z" fill="#b9ad99" stroke="${INK}" stroke-width="3"/><path d="M250 260 V150 Q320 90 390 150 V260z" fill="#4a3020" stroke="${INK}" stroke-width="3"/>
    <rect y="260" width="640" height="40" fill="#9d9483"/>${[...Array(3)].map((_, i) => `<rect x="${170 - i * 20}" y="${260 + i * 12}" width="${300 + i * 40}" height="12" fill="#b3aa98" stroke="${INK}" stroke-width="1.5"/>`).join('')}
    ${fig(285, 292, 0.95, { suit: '#22262e', tie: c.cp, look: c.look, pose: 'stand', mood: 'smile' })}
    ${fig(360, 292, 0.9, { dress: '#fbfaf6', look: { skin: '#e3b48e', hair: '#5a3d26' }, long: true, pose: 'wave', mood: 'smile', prop: `<g>${['#e8a0b4', '#f6dc8a', '#fff'].map((col, i) => `<circle cx="${(i - 1) * 7}" cy="${i % 2 * 4}" r="6" fill="${col}" stroke="${INK}" stroke-width="1.5"/>`).join('')}</g>` })}
    ${confetti(['#fff', '#f6dc8a', '#e8a0b4', '#b9d6c2'], 70)}`;
  S.sponsor = (c) => `<rect width="640" height="300" fill="#e9e5dc"/><path d="M0 220 Q320 200 640 220 V300 H0z" fill="#d9d3c6"/>
    <g transform="translate(450 190) rotate(-12)"><path d="M-110 0 Q-120 -40 -80 -50 L10 -60 Q40 -90 80 -70 L110 -30 Q120 0 90 10 L-100 14z" fill="${c.cp}" stroke="${INK}" stroke-width="4"/><path d="M-60 -20 L60 -40" stroke="${c.cs}" stroke-width="10"/>${[...Array(6)].map((_, i) => `<rect x="${-90 + i * 34}" y="10" width="8" height="12" fill="${INK}"/>`).join('')}</g>
    ${fig(210, 286, 0.95, { kit: c.kit, look: c.look, num: c.num, pose: 'one', mood: 'smile', boots: c.cp })}
    ${T(450, 60, 'NEW BOOT DEAL', 32, INK)}${flashes([[60, 60], [600, 80], [560, 250]])}`;
  S.anthem = (c) => { const k = c.natKit || c.kit; let row = ''; [-3, -2, -1, 1, 2, 3].forEach((i) => { row += fig(320 + i * 82, 280 - Math.abs(i) * 4, 0.68, { kit: k, look: { skin: ['#f1c7a8', '#b47b55', '#d7a27c', '#8a5636', '#e3b48e', '#5e3a24'][(i + 3) % 6], hair: ['#2b2018', '#141414', '#8c6a43'][(i + 3) % 3] }, pose: 'heart', mood: 'smile' }); });
    return stadium({ p: k.shirt, s: k.trim, arms: true, team: 0.7, night: true, rows: 7 }) + `<g class="flag"><rect x="230" y="66" width="180" height="60" fill="${k.shirt}" stroke="${INK}" stroke-width="3"/><rect x="230" y="86" width="180" height="20" fill="${k.trim}"/></g>${row}${fig(320, 290, 0.78, { kit: k, look: c.look, pose: 'heart', mood: 'smile' })}`; };
  S.intlwin = (c) => { const k = c.natKit || c.kit; return stadium({ p: k.shirt, s: k.trim, arms: true, team: 0.75, night: true }) + fig(320, 290, 1, { kit: k, look: c.look, pose: 'hold', prop: trophy() }) + confetti([k.shirt, k.trim, '#e0c25a', '#fff'], 80); };
  S.title = (c) => stadium({ p: c.cp, s: c.cs, arms: true, team: 0.7 }) + fig(320, 290, 1, { kit: c.kit, look: c.look, num: c.num, pose: 'hold', prop: trophy() }) + confetti([c.cp, c.cs, '#e0c25a', '#fff'], 80) + T(320, 44, 'CHAMPIONS', 38, '#fff', 'class="pop" stroke="#15110b" stroke-width="2"');
  S.cupwin = (c) => `${stadium({ p: c.cp, s: c.cs, arms: true, team: 0.6, night: true, rows: 7 })}<path d="M120 70 Q320 -60 520 70" stroke="#e9e6dc" stroke-width="12" fill="none" opacity=".9"/><path d="M120 70 Q320 -60 520 70" stroke="${INK}" stroke-width="2" fill="none"/>` + fig(320, 290, 1, { kit: c.kit, look: c.look, num: c.num, pose: 'hold', prop: trophy() }) + confetti([c.cp, c.cs, '#e0c25a'], 70);
  S.promotion = (c) => { let st = ''; for (let k = 0; k < 12; k++) { const bx = k * 56, bh = 60 + ((k * 37) % 70); st += `<rect x="${bx}" y="${170 - bh}" width="50" height="${bh}" fill="#6b5f55" stroke="${INK}" stroke-width="2"/>${[...Array(3)].map((_, w) => `<rect x="${bx + 10}" y="${180 - bh + w * 22}" width="10" height="12" fill="#f6dc8a"/><rect x="${bx + 30}" y="${180 - bh + w * 22}" width="10" height="12" fill="#5d7381"/>`).join('')}`; }
    return `<defs>${grad('sky', [[0, '#7d8fa6'], [1, '#e8c79a']])}</defs><rect width="640" height="300" fill="${U('sky')}"/>${st}<rect y="170" width="640" height="130" fill="#3d3f44"/>
    <g class="drive"><rect x="150" y="150" width="340" height="96" rx="10" fill="${c.cp}" stroke="${INK}" stroke-width="3.5"/><rect x="150" y="150" width="340" height="14" fill="${c.cs}"/>${[...Array(5)].map((_, i) => `<rect x="${170 + i * 62}" y="176" width="50" height="30" rx="4" fill="#1d2430" stroke="${INK}" stroke-width="2"/>`).join('')}${T(320, 236, 'PROMOTED', 22, c.cs)}<circle cx="210" cy="246" r="18" fill="${INK}"/><circle cx="430" cy="246" r="18" fill="${INK}"/>
    ${[-2, -1, 1, 2].map((i) => fig(320 + i * 58, 152, 0.44, { kit: c.kit, look: { skin: ['#f1c7a8', '#b47b55', '#d7a27c', '#8a5636'][(i + 2) % 4] }, pose: 'up' })).join('')}${fig(320, 152, 0.5, { kit: c.kit, look: c.look, pose: 'hold', prop: scarf(c.cp, c.cs) })}</g>
    ${crowd(256, 3, 34, 640, { p: c.cp, s: c.cs, arms: true, team: 0.8 })}${confetti([c.cp, c.cs], 40)}`; };
  S.relegation = (c) => stadium({ p: '#3a3f46', s: '#555', rows: 3, team: 0.1, grass: '#3d5f2c' }) + `<rect x="0" y="72" width="640" height="${130 - 45}" fill="#2a2e33" opacity=".85"/>` + fig(320, 284, 0.95, { kit: c.kit, look: c.look, pose: 'hands', mood: 'sad' }) + rain(140, 0.5);
  S.award = (c) => `<defs><linearGradient id="beam${N}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff7d6" stop-opacity=".55"/><stop offset="1" stop-color="#fff7d6" stop-opacity="0"/></linearGradient></defs>
    <rect width="640" height="300" fill="#140f1e"/><path d="M0 0 C40 60 30 200 60 300 H0z M640 0 C600 60 610 200 580 300 H640z" fill="#6b1d24"/>
    <path class="beam" d="M280 0 L360 0 L450 300 L190 300z" fill="url(#beam${N})"/>
    <rect x="170" y="22" width="300" height="46" fill="#e0c25a" stroke="${INK}" stroke-width="3"/>${T(320, 56, String(c.label || 'PLAYER OF THE SEASON').toUpperCase(), String(c.label || '').length > 20 ? 18 : 22, INK)}
    <rect y="250" width="640" height="50" fill="#2a1b3a"/>
    ${fig(320, 262, 0.95, { suit: '#16171c', tie: '#e0c25a', look: c.look, pose: 'one', mood: 'smile', prop: c.label && /boot/i.test(c.label) ? `<path d="M-14 0 Q-16 -14 -4 -16 L8 -20 Q16 -24 20 -14 L22 0z" fill="#e0c25a" stroke="${INK}" stroke-width="2.5"/>` : `<g transform="translate(0 6)"><rect x="-8" y="-30" width="16" height="30" fill="#e0c25a" stroke="${INK}" stroke-width="2.5"/><rect x="-12" y="0" width="24" height="8" fill="#5a3d26" stroke="${INK}" stroke-width="2"/></g>` })}
    ${[...Array(24)].map((_, i) => `<circle class="spark s${i % 3}" cx="${(i * 67) % 600 + 20}" cy="${(i * 31) % 150 + 80}" r="${1.5 + (i % 3)}" fill="#f6dc8a"/>`).join('')}`;
  S.retire = (c) => stadium({ p: c.cp, s: c.cs, arms: true, team: 0.75, banner: `THANK YOU ${String(c.last).toUpperCase()}`, bannerY: 100, night: true }) + fig(320, 292, 1, { kit: c.kit, look: c.look, num: c.num, pose: 'wave', mood: 'smile' }) + fig(380, 290, 0.5, { kit: c.kit, look: c.look, pose: 'up' }) + flashes([[90, 150], [560, 160]]);
  S.final = (c) => { const rv = c.rival || {}; return stadium({ p: c.cp, s: rv.kit ? rv.kit.shirt : '#fff', arms: true, team: 0.5, night: true }) + `
    <rect x="200" y="22" width="240" height="40" fill="#0f1115" stroke="${INK}" stroke-width="3"/>${T(320, 51, 'FULL TIME', 26, '#e0a526')}
    ${fig(260, 290, 0.95, { kit: c.kit, look: c.look, num: c.num, pose: 'wave', mood: 'smile' })}${fig(380, 290, 0.95, { kit: rv.kit, look: rv.look, num: rv.num, pose: 'wave', mood: 'smile' })}`; };

  const clock = (t) => `<g><rect x="18" y="16" width="118" height="34" fill="#0f1115" stroke="${INK}" stroke-width="3"/><rect x="18" y="16" width="34" height="34" fill="#c8202f"/>${T(35, 40, '⏱', 16, '#fff')}${T(94, 41, t, 22, '#e0a526')}</g>`;
  const mic = `<g><rect x="-3" y="0" width="6" height="22" fill="${INK}"/><circle r="7" fill="#3a3f46" stroke="${INK}" stroke-width="2"/><rect x="-8" y="8" width="16" height="8" fill="#c8202f"/></g>`;
  S.deadline = (c) => `<defs>${grad('sky', [[0, '#05070d'], [1, '#1d2433']])}</defs><rect width="640" height="300" fill="${U('sky')}"/>
    <rect x="300" y="70" width="320" height="140" fill="#2a2e35" stroke="${INK}" stroke-width="3"/>${[...Array(4)].map((_, i) => `<rect x="${320 + i * 74}" y="92" width="50" height="34" fill="${i === 2 ? '#f6dc8a' : '#3e4652'}" stroke="${INK}" stroke-width="2"/>`).join('')}
    <rect x="330" y="40" width="260" height="32" fill="${c.cp}" stroke="${INK}" stroke-width="3"/>${T(460, 63, c.club + ' TRAINING GROUND', 13, lum(c.cp) > 0.6 ? INK : '#fff')}
    <rect y="210" width="640" height="90" fill="#2c2f34"/>
    <g transform="translate(470 262)"><path d="M-120 0 V-24 Q-116 -36 -96 -38 L-60 -62 H44 Q66 -62 84 -40 L118 -34 Q124 -30 124 -18 V0z" fill="#16181c" stroke="${INK}" stroke-width="3.5"/><path d="M-52 -56 H-6 V-40 H-76z M2 -56 H40 Q56 -56 70 -40 H2z" fill="#2c3440" stroke="${INK}" stroke-width="2"/><circle cx="20" cy="-46" r="9" fill="${(c.look && c.look.skin) || '#d7a27c'}"/><path class="glow" d="M124 -20 L200 -40 L200 10z" fill="#fff6c9" opacity=".35"/><circle cx="-72" cy="0" r="18" fill="${INK}"/><circle cx="76" cy="0" r="18" fill="${INK}"/></g>
    ${fig(150, 290, 0.95, { suit: '#2b3140', tie: '#f2d04a', look: { skin: '#e3b48e', hair: '#5a3d26' }, pose: 'one', mood: 'yell', prop: mic })}
    <g transform="translate(40 230)"><rect x="0" y="0" width="44" height="30" fill="#1a1c20" stroke="#555"/><circle cx="44" cy="15" r="10" fill="#333"/><path d="M20 30 l-10 40 M20 30 l10 40" stroke="#333" stroke-width="3"/></g>
    ${clock('23:01')}${flashes([[560, 230], [600, 180]])}`;
  S.lastminute = (c) => stadium({ p: c.cp, s: c.cs, arms: true, team: 0.7, night: true }) + clock("90+3'") + `
    ${fig(230, 288, 0.8, { kit: c.kit, look: { skin: '#b47b55', hair: '#141414' }, pose: 'up' })}${fig(420, 288, 0.8, { kit: c.kit, look: { skin: '#f1c7a8', hair: '#c9a45a' }, pose: 'up' })}
    ${fig(325, 292, 1, { kit: c.kit, look: c.look, num: c.num, pose: 'kneel' })}${flashes([[90, 130], [540, 120], [330, 100]])}${confetti([c.cp, c.cs], 30)}`;
  S.redcard = (c) => stadium({ p: c.opp || '#2a3d6b', s: '#f2f2ee', rows: 8, team: 0.5, arms: true }) + `
    ${fig(420, 288, 0.95, { kit: { shirt: '#15171b', trim: '#e0c25a', shorts: '#15171b', socks: '#15171b' }, look: { skin: '#e3b48e', hair: '#3a3a3a' }, pose: 'one', mood: 'smile', prop: `<rect class="pop" x="-9" y="-14" width="18" height="26" rx="2" fill="#d4202a" stroke="${INK}" stroke-width="2.5"/>` })}
    ${fig(230, 290, 0.95, { kit: c.kit, look: c.look, num: c.num, pose: 'hands', mood: 'sad' })}`;
  S.testimonial = (c) => stadium({ p: c.cp, s: c.cs, arms: true, team: 0.85, banner: `${String(c.last).toUpperCase()} · 10 YEARS`, bannerY: 50, bannerBg: c.cp, bannerFg: c.cs }) + fig(320, 292, 1, { kit: c.kit, look: c.look, num: c.num, pose: 'hold', prop: `<g><rect x="-26" y="-22" width="52" height="40" fill="#e0c25a" stroke="${INK}" stroke-width="3"/>${T(0, 6, '10', 22, INK)}</g>` }) + flashes([[100, 160], [540, 150]]) + confetti([c.cp, c.cs], 40);
  S.captain = (c) => `<rect width="640" height="300" fill="#3a3630"/><rect y="0" width="640" height="190" fill="#5b5247"/>${[...Array(8)].map((_, i) => `<g transform="translate(${50 + i * 78} 40)"><circle cx="0" cy="0" r="4" fill="#bbb"/><path d="M-22 6 L22 6 L26 70 L-26 70z" fill="${c.cp}" stroke="${INK}" stroke-width="2.5"/>${T(0, 50, (i * 3 + 2) % 23 + 1, 20, c.cs)}</g>`).join('')}
    <rect y="190" width="640" height="26" fill="#6b4a30" stroke="${INK}" stroke-width="3"/><rect y="216" width="640" height="84" fill="#2a2622"/>
    ${fig(330, 290, 1, { kit: c.kit, look: c.look, num: c.num, pose: 'one', mood: 'yell', armband: true })}
    ${fig(170, 286, 0.78, { coat: '#22262e', look: { skin: '#f1c7a8', hair: '#bfbfbf' }, pose: 'hip', mood: 'smile' })}`;
  S.charity = (c) => `<rect width="640" height="300" fill="#dfe6e3"/><rect y="0" width="640" height="40" fill="#b9cdc8"/>${[...Array(3)].map((_, i) => `<rect x="${60 + i * 200}" y="60" width="110" height="70" fill="#a9c6d6" stroke="${INK}" stroke-width="3"/>`).join('')}
    <rect y="200" width="640" height="100" fill="#c9d3cf"/>
    <g transform="translate(420 236)"><rect x="-90" y="-30" width="180" height="40" fill="#f4f4f0" stroke="${INK}" stroke-width="3"/><rect x="-96" y="-70" width="10" height="90" fill="#9aa0a6"/><rect x="86" y="-50" width="10" height="70" fill="#9aa0a6"/><rect x="-80" y="-44" width="40" height="16" rx="6" fill="#fff" stroke="${INK}" stroke-width="2"/></g>
    ${fig(380, 214, 0.42, { kit: { shirt: c.cp, trim: c.cs, shorts: c.cs, socks: c.cp }, look: { skin: '#f1c7a8', hair: '#c9a45a' }, pose: 'up' })}
    ${fig(230, 292, 0.95, { kit: c.kit, look: c.look, num: c.num, pose: 'one', mood: 'smile', prop: `<g transform="translate(0 6)"><path d="M-16 -14 L16 -14 L18 10 L-18 10z" fill="${c.cp}" stroke="${INK}" stroke-width="2"/><path d="M-6 -2 q6 6 12 -4" stroke="${INK}" stroke-width="2" fill="none"/></g>` })}
    <path class="heart" d="M520 90 c-8 -12 -24 -4 -16 8 l16 14 16 -14 c8 -12 -8 -20 -16 -8z" fill="#d84a5a" stroke="${INK}" stroke-width="2"/>`;
  S.comeback = (c) => `<defs>${grad('sky', [[0, '#9fb7c9'], [1, '#e6e1cf']])}</defs><rect width="640" height="300" fill="${U('sky')}"/><circle cx="540" cy="60" r="28" fill="#ffe3a1"/>
    <rect y="170" width="640" height="130" fill="#4e8236"/>${[...Array(6)].map((_, i) => `<rect y="${170 + i * 22}" width="640" height="11" fill="#000" opacity=".05"/>`).join('')}
    ${[...Array(7)].map((_, i) => `<path d="M${90 + i * 75} ${250 - (i % 2) * 20} l8 -16 8 16z" fill="#f08a1c" stroke="${INK}" stroke-width="2"/>`).join('')}
    ${fig(330, 284, 0.95, { kit: { shirt: '#3c4350', trim: '#e0a526', shorts: '#15171b', socks: '#3c4350' }, look: c.look, pose: 'walk', mood: 'smile' })}
    ${fig(150, 284, 0.82, { kit: { shirt: '#1d2b48', trim: '#fff', shorts: '#1d2b48', socks: '#1d2b48' }, look: { skin: '#d7a27c', hair: '#8c6a43' }, pose: 'up', mood: 'smile' })}`;
  S.mascot = (c) => stadium({ p: c.cp, s: c.cs, arms: true, team: 0.6, night: true }) + `
    ${[-2, -1, 1, 2].map((i) => fig(320 + i * 96, 286, 0.76, { kit: c.kit, look: { skin: ['#f1c7a8', '#b47b55', '#d7a27c', '#8a5636'][(i + 2) % 4], hair: '#2b2018' }, pose: 'stand' })).join('')}
    ${fig(300, 292, 0.95, { kit: c.kit, look: c.look, num: c.num, pose: 'stand', mood: 'smile' })}
    ${fig(350, 292, 0.48, { kit: c.kit, look: { skin: (c.look && c.look.skin) || '#d7a27c', hair: (c.look && c.look.hair) || '#2b2018' }, pose: 'wave', mood: 'smile' })}
    <path d="M325 214 Q333 222 338 238" stroke="${(c.look && c.look.skin) || '#d7a27c'}" stroke-width="6" stroke-linecap="round" fill="none"/>${flashes([[90, 140], [560, 130]])}`;
  S.coach = (c) => stadium({ p: c.cp, s: c.cs, arms: true, team: 0.6, rows: 9, standH: 150 }) + `
    ${fig(470, 296, 0.5, { kit: c.kit, look: c.look, num: c.num, pose: 'one', mood: 'yell' })}
    <rect x="0" y="180" width="300" height="120" fill="#3a3f46" opacity=".9"/>
    ${fig(150, 300, 1.15, { coat: '#4a4238', look: { skin: '#e3b48e', hair: '#bfbfbf' }, cap: '#5a5045', pose: 'up', mood: 'smile' })}
    ${crowd(236, 3, 10, 300, { p: c.cp, s: c.cs, team: 0.5 })}${T(470, 60, '100', 60, '#fff6d8', 'class="pop" stroke="#15110b" stroke-width="2.5"')}`;

  // the finishing layer: grain and a vignette over every scene
  function svg(kind, ctx = {}) {
    N++; R = seeded((ctx.seed || 7) + N * 101);
    const f = S[kind]; if (!f) return '';
    const body = f({ cp: '#b3202a', cs: '#ffffff', club: 'United', short: 'UTD', last: 'Player', num: 9, ...ctx });
    return `<svg class="cut-svg" viewBox="0 0 640 300" aria-hidden="true">${body}
      <defs><filter id="gr${N}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .55 0"/></filter>
      <radialGradient id="vig${N}" cx=".5" cy=".5" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></radialGradient></defs>
      <rect width="640" height="300" filter="url(#gr${N})" opacity=".35" style="mix-blend-mode:multiply" pointer-events="none"/><rect width="640" height="300" fill="url(#vig${N})" pointer-events="none"/></svg>`;
  }
  window.BTScenes = { svg, kinds: Object.keys(S) };
})();

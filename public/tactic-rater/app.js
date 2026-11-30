/* Tactic Rater FM27 — UI. Lays out the tactics screen like the FM26/FM27 Tactics Planner (green header,
 * Team Shape with pitch + selection table, Team Instructions with Visualiser, tiles and Overview) and
 * renders the analysis from TR_ENGINE as a plain-English report. */
(function () {
  'use strict';
  var D = window.TR_DATA, E = window.TR_ENGINE, S = D.SLOTS;
  var STORE_KEY = 'ztb:tactic-rater';
  var HANDOFF_KEY = 'ztb:dugout-handoff';
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  var state, ui = { screen: 'shape', view: 'ip', selected: 'p0', lanes: false, tiPhase: 'ip', tiGroup: 0, openTile: null, respTab: 'ip', rtab: 'advice' };

  // Instructions shared between OOP phases, as on the in-game screen.
  var SHARED = { 'oop:High Press': ['pressTrap', 'preventShort'], 'oop:Mid Block': ['pressTrap', 'crossEngage'], 'oop:Low Block': ['crossEngage'] };
  var GROUP_DESC = {
    'ip:Overview': 'Team-wide settings for when you have the ball.',
    'ip:Build-Up': 'How you play out from the back, in your own third.',
    'ip:Progression': 'How you move the ball through midfield.',
    'ip:Final Third': 'How you create and finish chances.',
    'oop:Overview': 'Team-wide settings for when you do not have the ball.',
    'oop:High Press': 'How you defend in the opponent\'s third.',
    'oop:Mid Block': 'How you defend in midfield.',
    'oop:Low Block': 'How you defend in your own third.'
  };

  /* ---------- persistence ---------- */
  function valid(s) {
    if (!s || !Array.isArray(s.players) || s.players.length !== 11 || typeof s.ti !== 'object') return false;
    var ipSeen = {}, oopSeen = {};
    return s.players.every(function (p) {
      if (!S[p.ipSlot] || !S[p.oopSlot] || ipSeen[p.ipSlot] || oopSeen[p.oopSlot]) return false;
      ipSeen[p.ipSlot] = oopSeen[p.oopSlot] = true;
      return E.validRole('ip', p.ipSlot, p.ipRole) && E.validRole('oop', p.oopSlot, p.oopRole);
    }) && s.mentality >= 0 && s.mentality < D.MENTALITIES.length;
  }
  function normalise(s) {
    var def = E.defaultTI(), ti = {};
    Object.keys(def).forEach(function (k) {
      var it = E.INSTR_BY_ID[k], v = s.ti[k];
      ti[k] = typeof v === 'number' && v >= 0 && v < it.options.length ? v : def[k];
    });
    s.ti = ti;
    if (!(s.strength >= 0 && s.strength < D.STRENGTH.length)) s.strength = 2;
    s.players.forEach(function (p) {
      p.name = String(p.name || '').slice(0, 24);
      var b = p.box || {};
      p.box = E.boxEligible(p.ipSlot) ? { run: b.run >= 0 && b.run <= 2 ? b.run : 0, target: b.target >= 0 && b.target <= 3 ? b.target : 0 } : { run: 0, target: 0 };
    });
    s.name = String(s.name || 'New tactic').slice(0, 40);
    if (!D.STYLES.some(function (x) { return x.id === s.style; })) s.style = 'clean';
    return s;
  }
  function encode(s) { return btoa(unescape(encodeURIComponent(JSON.stringify(s)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function decode(str) { try { return JSON.parse(decodeURIComponent(escape(atob(str.replace(/-/g, '+').replace(/_/g, '/'))))); } catch (e) { return null; } }
  function load() {
    var m = location.hash.match(/^#t=(.+)$/);
    if (m) { var s = decode(m[1]); if (valid(s)) return normalise(s); }
    try { var raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); if (valid(raw)) return normalise(raw); } catch (e) { /* storage blocked */ }
    return normalise(E.createState('gegenpress'));
  }
  function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) { /* storage blocked */ } }

  /* ---------- helpers ---------- */
  function player(id) { return state.players.filter(function (p) { return p.id === id; })[0]; }
  function nm(id) { var p = player(id); return p ? p.name : '?'; }
  var yOf = function (row) { return 92 - row * 14.4; };
  function note(msg) { $('action-note').textContent = msg; clearTimeout(note.t); note.t = setTimeout(function () { $('action-note').textContent = ''; }, 3500); }
  function changed() { save(); render(); }
  function starsHTML(n) {
    var out = '';
    for (var i = 1; i <= 5; i++) out += n >= i ? '★' : n >= i - 0.5 ? '<span class="half">★</span>' : '<span class="off">★</span>';
    return '<span class="stars" role="img" aria-label="' + n + ' out of 5 stars">' + out + '</span>';
  }
  function gradeClass(g) { return g[0] === 'A' ? 'gr-a' : g[0] === 'B' ? 'gr-b' : g[0] === 'C' ? 'gr-c' : 'gr-d'; }
  // Position-group colour, as on the in-game position and role pills.
  function gcls(slotId) {
    var g = S[slotId].group;
    return g === 'GK' ? 'g-gk' : (g === 'CB' || g === 'FB' || g === 'WB') ? 'g-d' : g === 'DM' ? 'g-dm' : (g === 'CM' || g === 'WM') ? 'g-m' : (g === 'AM' || g === 'W') ? 'g-am' : 'g-st';
  }
  function shortPos(slotId) { return S[slotId].label.replace(/\s+/g, ' '); }
  function pct(v, max) { return Math.max(0, Math.min(100, v / max * 100)); }

  /* ---------- planner header ---------- */
  function renderHead(a) {
    if (document.activeElement !== $('t-name')) $('t-name').value = state.name;
    $('t-shape').textContent = state.ipFormation + (state.oopFormation !== state.ipFormation ? ' (out of possession: ' + state.oopFormation + ')' : '') + ' · ' + a.style.name;
    $('t-style').innerHTML = D.STYLES.map(function (s) { return '<option value="' + s.id + '"' + (s.id === state.style ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('');
    $('t-mentality').innerHTML = D.MENTALITIES.map(function (m, i) { return '<option value="' + i + '"' + (i === state.mentality ? ' selected' : '') + '>' + esc(m) + '</option>'; }).join('');
    $('t-strength').innerHTML = D.STRENGTH.map(function (s, i) { return '<option value="' + i + '"' + (i === state.strength ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('');
    $('t-meters').innerHTML = [['Intensity', a.intensity, 9], ['Complexity', a.complexity, 20]].map(function (m) {
      return '<div class="hmeter" title="' + m[0] + ': ' + esc(m[1].label) + '"><span>' + m[0] + ' <b>' + esc(m[1].label) + '</b></span><i style="--w:' + pct(m[1].value, m[2]) + '%"></i></div>';
    }).join('');
    var R = a.rating, nBad = a.suggestions.filter(function (s) { return s.sev === 'bad'; }).length;
    $('jump-report').innerHTML = starsHTML(R.stars) + '<span>' + R.grade + '</span><span class="lbl">· ' + (nBad ? nBad + ' to fix' : R.problems ? R.problems + ' to check' : 'No warnings') + ' ↓</span>';
    $('jump-report').setAttribute('aria-label', 'Rating ' + R.grade + ', ' + R.overall + ' out of 100. Jump to the report.');
    document.querySelectorAll('.screen-tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.screen === ui.screen); b.setAttribute('aria-selected', b.dataset.screen === ui.screen); });
    $('screen-shape').hidden = ui.screen !== 'shape';
    $('screen-instructions').hidden = ui.screen !== 'instructions';
  }

  /* ---------- Team Shape: selection table ---------- */
  function roleSelect(phase, p) {
    var slot = phase === 'ip' ? p.ipSlot : p.oopSlot, cur = phase === 'ip' ? p.ipRole : p.oopRole, roles = phase === 'ip' ? D.IP_ROLES : D.OOP_ROLES;
    return '<select class="' + gcls(slot) + '" data-roleselect="' + phase + '" data-pid="' + p.id + '" aria-label="' + esc(p.name) + ' ' + (phase === 'ip' ? 'in possession' : 'out of possession') + ' role">'
      + E.rolesFor(phase, slot).map(function (id) { return '<option value="' + id + '"' + (id === cur ? ' selected' : '') + '>' + esc(roles[id].name) + ' (' + esc(roles[id].abbr) + ')</option>'; }).join('') + '</select>';
  }
  function renderSquad(a) {
    var order = state.players.slice().sort(function (x, y) { return S[x.ipSlot].row - S[y.ipSlot].row || S[x.ipSlot].x - S[y.ipSlot].x; });
    $('squad').innerHTML = '<div class="tr th" role="row"><span>Pos</span><span>In Possession role</span><span>OOP Pos</span><span>Out of Possession role</span><span>Player</span><span title="Distance between the two shapes">Moves</span><span title="Teammates within short passing range in possession">Options</span></div>'
      + order.map(function (p) {
        var i = state.players.indexOf(p), m = a.transition.list[i].metres, op = a.lanes.options[i].short;
        return '<div class="tr row' + (p.id === ui.selected ? ' sel' : '') + '" role="row" data-player="' + p.id + '">'
          + '<span class="pos ' + gcls(p.ipSlot) + '">' + shortPos(p.ipSlot) + '</span>'
          + roleSelect('ip', p)
          + '<span class="pos ' + gcls(p.oopSlot) + (p.oopSlot === p.ipSlot ? ' same' : '') + '" title="Out of possession position">' + shortPos(p.oopSlot) + '</span>'
          + roleSelect('oop', p)
          + '<input data-name="' + p.id + '" maxlength="24" value="' + esc(p.name) + '" aria-label="Player name">'
          + '<span class="num' + (m >= 40 ? ' hot' : '') + '">' + m + ' m</span>'
          + '<span class="num' + (op < 2 ? ' cold' : '') + '">' + op + '</span></div>';
      }).join('');
  }

  /* ---------- Team Shape: pitches ---------- */
  var LINES = '<svg viewBox="0 0 68 100" preserveAspectRatio="none" aria-hidden="true"><g fill="none" stroke="var(--chalk)" stroke-width=".3">'
    + '<rect x="2" y="2" width="64" height="96"/><line x1="2" y1="50" x2="66" y2="50"/><circle cx="34" cy="50" r="8.7"/>'
    + '<rect x="13.8" y="2" width="40.4" height="15.7"/><rect x="24.8" y="2" width="18.4" height="5.2"/><rect x="13.8" y="82.3" width="40.4" height="15.7"/><rect x="24.8" y="92.8" width="18.4" height="5.2"/>'
    + '<path d="M26.7 17.7 A8.7 8.7 0 0 0 41.3 17.7"/><path d="M26.7 82.3 A8.7 8.7 0 0 1 41.3 82.3"/></g>'
    + '<g fill="var(--chalk)"><circle cx="34" cy="50" r=".6"/><circle cx="34" cy="12" r=".5"/><circle cx="34" cy="88" r=".5"/></g></svg>';

  function chip(p, x, row, pills, extraCls) {
    return '<button type="button" class="chip' + (S[p.ipSlot].group === 'GK' ? ' gk' : '') + (p.id === ui.selected ? ' sel' : '') + (extraCls || '') + '" data-player="' + p.id + '" style="left:' + (x * 100) + '%;top:' + yOf(row) + '%" aria-label="' + esc(p.name) + ', ' + esc(pills.map(function (r) { return r[0]; }).join(' / ')) + '">'
      + '<span class="roles">' + pills.map(function (r) { return '<span class="rp ' + r[1] + '">' + esc(r[0]) + '</span>'; }).join('') + '</span>'
      + '<span class="shirt">' + p.number + '</span><span class="pname">' + esc(p.name) + '</span></button>';
  }
  function pitchHTML(phase, a) {
    var html;
    if (phase === 'combined') {
      html = '<div class="pitch-card"><div class="pitch-head"><span class="tag combined">Combined · average position</span></div><div class="pitch combined">' + LINES;
      state.players.forEach(function (p, i) { html += chip(p, a.combPos[i].x, a.combPos[i].row, [[D.IP_ROLES[p.ipRole].abbr, gcls(p.ipSlot)], [D.OOP_ROLES[p.oopRole].abbr, gcls(p.oopSlot)]]); });
      return html + '</div><p class="pitch-legend">Each player is placed halfway between where they end up with and without the ball. Change shapes in the other views.</p></div>';
    }
    var key = phase === 'ip' ? 'ipSlot' : 'oopSlot', roleKey = phase === 'ip' ? 'ipRole' : 'oopRole';
    var roles = phase === 'ip' ? D.IP_ROLES : D.OOP_ROLES, pos = phase === 'ip' ? a.ipPos : a.oopPos;
    var fname = phase === 'ip' ? state.ipFormation : state.oopFormation;
    var opts = D.FORMATIONS.map(function (f) { return '<option' + (f.name === fname ? ' selected' : '') + '>' + esc(f.name) + '</option>'; }).join('');
    if (fname === 'Custom') opts = '<option selected>Custom</option>' + opts;
    var showLanes = phase === 'ip' && ui.lanes;
    html = '<div class="pitch-card"><div class="pitch-head"><span class="tag ' + phase + '">' + (phase === 'ip' ? 'In Possession' : 'Out of Possession') + '</span>'
      + '<select aria-label="' + (phase === 'ip' ? 'In possession' : 'Out of possession') + ' formation" data-formation="' + phase + '">' + opts + '</select>'
      + (phase === 'ip' ? '<label class="toggle"><input type="checkbox" data-lanes="1"' + (ui.lanes ? ' checked' : '') + '> Passing lanes</label>' : '') + '</div>';
    html += '<div class="pitch ' + phase + '">' + LINES;
    var svg = '', col = phase === 'ip' ? '#bff5e8' : '#f6c8ff';
    if (showLanes) {
      a.lanes.lanes.forEach(function (l) {
        var i = state.players.indexOf(player(l.a)), j = state.players.indexOf(player(l.b));
        svg += '<line x1="' + pos[i].x * 68 + '" y1="' + yOf(pos[i].row) + '" x2="' + pos[j].x * 68 + '" y2="' + yOf(pos[j].row) + '" stroke="' + (l.kind === 'short' ? '#7ff0d6' : '#ffd36b') + '" stroke-opacity="' + (l.kind === 'short' ? 0.8 : 0.5) + '" stroke-width="' + (l.kind === 'short' ? 0.6 : 0.4) + '"' + (l.kind === 'short' ? '' : ' stroke-dasharray="1.4 1"') + '/>';
      });
    } else {
      state.players.forEach(function (p, i) {
        var sl = S[p[key]], x1 = sl.x * 68, y1 = yOf(sl.row), x2 = pos[i].x * 68, y2 = yOf(pos[i].row);
        if (Math.abs(x1 - x2) + Math.abs(y1 - y2) < 2) return;
        svg += '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + col + '" stroke-width=".6" stroke-dasharray="1.6 1.2" marker-end="url(#ah-' + phase + ')"/>';
      });
    }
    html += '<svg viewBox="0 0 68 100" preserveAspectRatio="none" aria-hidden="true"><defs><marker id="ah-' + phase + '" viewBox="0 0 6 6" refX="4" refY="3" markerWidth="4" markerHeight="4" orient="auto"><path d="M0 0L6 3L0 6z" fill="' + col + '"/></marker></defs>' + svg + '</svg>';
    var sp = player(ui.selected);
    if (sp && !showLanes && S[sp[key]].group !== 'GK') {
      var taken = {};
      state.players.forEach(function (p) { taken[p[key]] = true; });
      Object.keys(S).forEach(function (id) {
        if (taken[id] || S[id].group === 'GK') return;
        html += '<button type="button" class="slot-target" data-move="' + phase + '" data-slot="' + id + '" style="left:' + (S[id].x * 100) + '%;top:' + yOf(S[id].row) + '%" aria-label="Move ' + esc(sp.name) + ' to ' + S[id].label + '" title="Move here: ' + S[id].label + '"></button>';
      });
    }
    state.players.forEach(function (p, i) {
      var x = showLanes ? pos[i].x : S[p[key]].x, row = showLanes ? pos[i].row : S[p[key]].row;
      html += chip(p, x, row, [[roles[p[roleKey]].abbr, gcls(p[key])]]);
    });
    var legend = showLanes ? 'Players at the spots their roles take them. Solid: short passes (up to 22 m). Dashed: longer passes (up to 36 m).' : 'Arrows show where each role moves. Pick a player, then a dashed circle, to build a custom shape.';
    return html + '</div><p class="pitch-legend">' + legend + '</p></div>';
  }
  function renderPitches(a) {
    var phases = ui.view === 'both' ? ['ip', 'oop'] : [ui.view];
    document.querySelectorAll('#pitch-panel .view-tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.view === ui.view); b.setAttribute('aria-selected', b.dataset.view === ui.view); });
    $('screen-shape').classList.toggle('both', ui.view === 'both');
    $('pitches').className = 'pitches' + (ui.view === 'both' ? ' both' : '');
    $('pitches').innerHTML = phases.map(function (ph) { return pitchHTML(ph, a); }).join('');
  }

  /* ---------- Team Shape: role card ---------- */
  function roleBlock(phase, p) {
    var r = phase === 'ip' ? D.IP_ROLES[p.ipRole] : D.OOP_ROLES[p.oopRole], slot = phase === 'ip' ? p.ipSlot : p.oopSlot;
    return '<div class="rc-block"><h4><span class="dot ' + gcls(slot) + '"></span>' + (phase === 'ip' ? 'In Possession' : 'Out of Possession') + ' · ' + S[slot].label + '</h4>'
      + '<div class="rc-role">' + esc(r.name) + '</div>'
      + (r.tags.length ? '<div class="chips tags">' + r.tags.map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</div>' : '')
      + '<p>' + esc(r.desc) + '</p>'
      + (r.pi.length ? '<div class="rc-label">Player instructions set by the role</div><div class="chips pis">' + r.pi.map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</div>' : '')
      + '<div class="rc-label">Key attributes</div><div class="chips">' + r.attrs.map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</div></div>';
  }
  function renderRoleCard(a) {
    var p = player(ui.selected);
    if (!p) { $('rolecard').innerHTML = ''; return; }
    var i = state.players.indexOf(p), sc = a.playerScores[i], tr = a.transition.list[i], op = a.lanes.options[i];
    var box = '';
    if (E.boxEligible(p.ipSlot)) {
      box = '<div class="rc-block"><h4>New in FM27 · Attacking the box</h4>'
        + ['run', 'target'].map(function (k) {
          return '<label class="field"><span>' + esc(D.BOX_PI[k].name) + '</span><select data-box="' + k + '">' + D.BOX_PI[k].options.map(function (o, j) { return '<option value="' + j + '"' + (p.box[k] === j ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select></label>';
        }).join('') + '<p class="note">Attacking the line adds penetration; arriving late adds support. Spread targets so runners do not crowd one area.</p></div>';
    }
    $('rolecard').innerHTML = '<div class="rc-top"><div><h3>' + p.number + '. ' + esc(p.name) + '</h3>'
      + '<p>Ends up in <b>' + E.ZONES[E.zoneOf(a.ipPos[i])].toLowerCase() + '</b> with the ball and <b>' + E.ZONES[E.zoneOf(a.oopPos[i])].toLowerCase() + '</b> without it.</p></div>'
      + '<div class="rc-stats"><span class="rc-stat" title="How much this player gets forward"><b>' + sc.pen.toFixed(1) + '</b>penetration</span><span class="rc-stat" title="How much this player stays behind the ball"><b>' + sc.sol.toFixed(1) + '</b>solidity</span><span class="rc-stat" title="How much this player supports the ball"><b>' + sc.sup.toFixed(1) + '</b>support</span>'
      + '<span class="rc-stat"><b>' + tr.metres + ' m</b>between shapes</span><span class="rc-stat"><b>' + op.short + '</b>passing options (' + op.forward + ' forward)</span></div></div>'
      + '<div class="rc-grid">' + roleBlock('ip', p) + roleBlock('oop', p) + box + '</div>';
  }

  /* ---------- Team Instructions ---------- */
  function groupItems(phase, gi) {
    var g = D.INSTRUCTIONS[phase][gi], shared = SHARED[phase + ':' + g.group];
    return shared ? shared.map(function (id) { return E.INSTR_BY_ID[id]; }) : g.items;
  }
  function renderVisualiser(a) {
    var phase = ui.tiPhase, pos = phase === 'ip' ? a.ipPos : a.oopPos, groups = D.INSTRUCTIONS[phase];
    var html = '<div class="vis-tabs"><div class="view-tabs" role="tablist" aria-label="Phase"><button type="button" role="tab" data-tiphase="ip" class="' + (phase === 'ip' ? 'on' : '') + '">In Possession</button><button type="button" role="tab" data-tiphase="oop" class="' + (phase === 'oop' ? 'on' : '') + '">Out of Possession</button></div></div>';
    html += '<div class="vis-pitch"><div class="vis-labels">';
    [2, 1, 0].forEach(function (t) {
      var g = groups.filter(function (x) { return x.third === t; })[0];
      html += '<span>' + (g ? esc(g.group) : '') + '</span>';
    });
    html += '</div><div class="pitch ' + phase + '">' + LINES;
    html += '<svg viewBox="0 0 68 100" preserveAspectRatio="none" aria-hidden="true"><g stroke="#ffffff33" stroke-width=".3" stroke-dasharray="1 1"><line x1="2" y1="33.3" x2="66" y2="33.3"/><line x1="2" y1="66.7" x2="66" y2="66.7"/></g></svg>';
    groups.forEach(function (g, gi) {
      if (g.third === null) return;
      var top = [66.7, 33.3, 0][g.third];
      html += '<button type="button" class="third' + (gi === ui.tiGroup ? ' on' : '') + '" data-tigroup="' + gi + '" style="top:' + top + '%;height:33.3%" aria-label="Show ' + esc(g.group) + ' instructions"></button>';
    });
    state.players.forEach(function (p, i) {
      var slot = phase === 'ip' ? p.ipSlot : p.oopSlot;
      html += chip(p, pos[i].x, pos[i].row, [[(phase === 'ip' ? D.IP_ROLES[p.ipRole] : D.OOP_ROLES[p.oopRole]).abbr, gcls(slot)]], ' vis');
    });
    $('visualiser').innerHTML = html + '</div></div><p class="pitch-legend">Pick a third of the pitch to see its instructions. Players are shown where their roles take them.</p>';
  }
  function gauge(v, n, isChanged) {
    var f = n > 1 ? v / (n - 1) : 0, ang = Math.PI * f, x = 35 - 30 * Math.cos(ang), y = 36 - 30 * Math.sin(ang);
    var nx = 35 - 21 * Math.cos(ang), ny = 36 - 21 * Math.sin(ang), c = isChanged ? 'var(--pink)' : '#cfd6e4';
    return '<svg viewBox="0 0 70 40" aria-hidden="true"><path d="M5 36 A30 30 0 0 1 65 36" fill="none" stroke="#ffffff1f" stroke-width="6" stroke-linecap="round"/>'
      + (f > 0 ? '<path d="M5 36 A30 30 0 0 1 ' + x.toFixed(2) + ' ' + y.toFixed(2) + '" fill="none" stroke="' + c + '" stroke-width="6" stroke-linecap="round"/>' : '')
      + '<line x1="35" y1="36" x2="' + nx.toFixed(2) + '" y2="' + ny.toFixed(2) + '" stroke="#fff" stroke-width="2" stroke-linecap="round"/><circle cx="35" cy="36" r="3" fill="#fff"/></svg>';
  }
  function tileHTML(it) {
    var v = state.ti[it.id], isChanged = v !== it.def, open = ui.openTile === it.id;
    var h = '<div class="tile' + (isChanged ? ' changed' : '') + (open ? ' open' : '') + '"><div class="tile-name">' + esc(it.name) + '</div>'
      + '<button type="button" class="gauge" data-opentile="' + it.id + '" aria-label="Show all options for ' + esc(it.name) + '">' + gauge(v, it.options.length, isChanged) + '</button>'
      + '<div class="tile-row"><button type="button" class="tile-step" data-step="-1" data-ti="' + it.id + '" aria-label="Lower ' + esc(it.name) + '"' + (v === 0 ? ' disabled' : '') + '>‹</button>'
      + '<button type="button" class="tile-val" data-opentile="' + it.id + '">' + esc(it.options[v]) + '</button>'
      + '<button type="button" class="tile-step" data-step="1" data-ti="' + it.id + '" aria-label="Raise ' + esc(it.name) + '"' + (v === it.options.length - 1 ? ' disabled' : '') + '>›</button></div></div>';
    if (open) {
      h += '<div class="tile-card"><h4>' + esc(it.name) + '</h4><div class="seg" role="radiogroup" aria-label="' + esc(it.name) + '">'
        + it.options.map(function (o, i) { return '<button type="button" role="radio" aria-checked="' + (i === v) + '" data-ti="' + it.id + '" data-v="' + i + '" class="' + (i === v ? 'on' : '') + '">' + esc(o) + (i === it.def ? ' <small>(default)</small>' : '') + '</button>'; }).join('')
        + '</div>' + (it.hint ? '<p>' + esc(it.hint) + '</p>' : '') + '</div>';
    }
    return h;
  }
  function renderTICentre() {
    var phase = ui.tiPhase, groups = D.INSTRUCTIONS[phase];
    if (ui.tiGroup >= groups.length) ui.tiGroup = 0;
    var g = groups[ui.tiGroup], items = groupItems(phase, ui.tiGroup);
    var html = '<div class="ti-head"><h3>Instructions<span>' + (phase === 'ip' ? 'In Possession' : 'Out of Possession') + ' · ' + esc(g.group) + '</span></h3>'
      + '<select data-tigroupselect="1" aria-label="Phase of play">' + groups.map(function (x, gi) { return '<option value="' + gi + '"' + (gi === ui.tiGroup ? ' selected' : '') + '>' + esc(x.group) + '</option>'; }).join('') + '</select></div>'
      + '<p class="ti-group-desc">' + esc(GROUP_DESC[phase + ':' + g.group] || '') + (SHARED[phase + ':' + g.group] ? ' These settings are shared with another block.' : '') + '</p>';
    html += items.length ? '<div class="tiles">' + items.map(tileHTML).join('') + '</div>' : '<div class="ti-empty">No instructions of its own here.</div>';
    $('ti-centre').innerHTML = html;
  }
  function renderTIOverview() {
    var phase = ui.tiPhase, html = '';
    D.INSTRUCTIONS[phase].forEach(function (g, gi) {
      var items = groupItems(phase, gi);
      html += '<div class="ov-sec"><div class="ov-sec-head"><h4>' + esc(g.group) + '</h4><button type="button" class="sel-btn' + (gi === ui.tiGroup ? ' on' : '') + '" data-tigroup="' + gi + '">' + (gi === ui.tiGroup ? 'Selected' : 'Select') + '</button></div>'
        + (items.length ? items.map(function (it) { var v = state.ti[it.id]; return '<div class="ov-row' + (v !== it.def ? ' changed' : '') + '"><span>' + esc(it.name) + '</span><b>' + esc(it.options[v]) + '</b></div>'; }).join('') : '<div class="ov-row"><span>Nothing set here.</span></div>') + '</div>';
    });
    $('ti-overview').innerHTML = html;
  }

  /* ---------- Report ---------- */
  var SEV = { bad: { word: 'Fix', group: 'Fix these first', icon: '!' }, warn: { word: 'Check', group: 'Worth checking', icon: '?' }, info: { word: 'Note', group: 'Good to know', icon: 'i' } };
  function headline(s) {
    switch (s.kind) {
      case 'forward': return 'Attacking movement';
      case 'responsibility': return s.sev === 'bad' ? 'A job is not covered' : 'Covered, but by the wrong roles';
      case 'partnership': return 'Partnerships';
      case 'overlap': return 'Supporting runs';
      case 'risk': return 'Risk balance';
      case 'transition': return 'Transition';
      case 'shape': return 'Defensive shape';
      case 'clash': return s.area === 'Transition' ? 'Transition' : s.area === 'In possession' ? 'Shape in possession' : 'Settings clash';
      case 'box': return 'Attacking the box';
      case 'lanes': return 'Passing lanes';
      default: return s.area;
    }
  }
  // Where the fix lives in the planner.
  function target(s) {
    if (s.kind === 'lanes') return { screen: 'shape', view: 'ip', lanes: true, label: 'Show passing lanes' };
    if (s.kind === 'shape' || (s.kind === 'responsibility' && s.area === 'Out of possession')) return { screen: 'shape', view: 'oop', label: 'Open the out of possession shape' };
    if (s.kind === 'forward' || s.kind === 'responsibility' || s.kind === 'partnership' || s.kind === 'box') return { screen: 'shape', view: 'ip', label: 'Open the in possession shape' };
    if (s.kind === 'clash' && /Keeper|Centre-Back|holds in central|defender pushes|covers about|shapes are far/.test(s.text)) return { screen: 'shape', view: 'both', label: 'Open Team Shape' };
    if (/^Out of possession|High Press|Low Block|defensive line|Offside|Counter-Press|Regroup|Pressing|Prevent Short/.test(s.text)) return { screen: 'instructions', tiPhase: 'oop', tiGroup: 0, label: 'Open out of possession instructions' };
    if (s.kind === 'intensity' || s.area === 'Intensity' || s.area === 'Complexity') return { screen: 'shape', view: 'ip', label: 'Open Team Shape' };
    return { screen: 'instructions', tiPhase: 'ip', tiGroup: 0, label: 'Open in possession instructions' };
  }
  var GO = [];
  function adviceHTML(s) {
    var t = target(s), gi = GO.push(t) - 1;
    return '<div class="advice ' + s.sev + '"><span class="ico" aria-hidden="true">' + SEV[s.sev].icon + '</span><div class="advice-body">'
      + '<div class="advice-head"><b>' + esc(headline(s)) + '</b><span class="area">' + SEV[s.sev].word + ' · ' + esc(s.area) + '</span></div>'
      + '<p>' + esc(s.text) + '</p><button type="button" class="goto" data-go="' + gi + '">' + esc(t.label) + ' →</button></div></div>';
  }
  function adviceGroups(list, collapseInfo) {
    if (!list.length) return '<div class="all-clear">' + starsHTML(5) + ' Nothing to flag here.</div>';
    return ['bad', 'warn', 'info'].map(function (sev) {
      var l = list.filter(function (s) { return s.sev === sev; });
      if (!l.length) return '';
      var head = '<i class="dot ' + (sev === 'info' ? '' : sev) + '" style="' + (sev === 'info' ? 'background:var(--info)' : '') + '"></i>' + SEV[sev].group + ' (' + l.length + ')';
      var body = '<div class="sev-list">' + l.map(adviceHTML).join('') + '</div>';
      return sev === 'info' && collapseInfo ? '<details class="sev-group"><summary>' + head + '</summary>' + body + '</details>' : '<div class="sev-group"><h4>' + head + '</h4>' + body + '</div>';
    }).join('');
  }
  var TABS = [
    ['advice', 'All advice', function () { return true; }],
    ['movement', 'Attacking movement', function (s) { return s.kind === 'forward'; }],
    ['jobs', 'Jobs covered', function (s) { return s.kind === 'responsibility'; }],
    ['partners', 'Partnerships', function (s) { return s.kind === 'partnership' || s.kind === 'overlap'; }],
    ['defending', 'Defending', function (s) { return s.kind === 'shape' && s.area === 'Out of possession'; }],
    ['passing', 'Passing & box', function (s) { return s.kind === 'lanes' || s.kind === 'box'; }],
    ['risk', 'Risk & transition', function (s) { return s.kind === 'risk' || s.area === 'Transition'; }]
  ];
  function tabDot(list) {
    if (list.some(function (s) { return s.sev === 'bad'; })) return 'bad';
    if (list.some(function (s) { return s.sev === 'warn'; })) return 'warn';
    return 'good';
  }
  function bandStatus(b) {
    return b === 'bad' ? ['bad', 'Below target'] : (b === 'low' || b === 'lowmod') ? ['warn', 'Just enough'] : (b === 'moderate' || b === 'modhigh') ? ['good', 'Good'] : ['info', 'Plenty'];
  }
  function scoreRow(label, v, t, max, desc) {
    var c = !t ? '' : v >= t ? 'good' : v >= t * 0.85 ? 'warn' : 'bad';
    return '<div class="score-row"><div class="head"><span>' + label + (t ? ' <small>· target ' + t + '</small>' : '') + '</span><b>' + v + '</b></div><div class="bar ' + c + '"><i style="width:' + pct(v, max) + '%"></i>' + (t ? '<span class="tgt" style="left:' + pct(t, max) + '%"></span>' : '') + '</div>' + (desc ? '<p>' + desc + '</p>' : '') + '</div>';
  }

  function tabMovement(a) {
    var fm = a.forward, MEAN = {
      penetration: ['Penetration', 'Players running beyond the ball and into the box.'],
      solidity: ['Solidity', 'Players staying behind the ball, ready for a turnover.'],
      support: ['Support', 'Players near the ball, giving short options.']
    };
    var h = '<div class="explain">How many players <b>get forward</b>, <b>stay back</b> and <b>support the ball</b> once roles move them. Wide players count double for their own flank, so the left and right targets are higher. The white line on each bar is the target.</div><div class="grid2">';
    ['penetration', 'solidity', 'support'].forEach(function (k) {
      var f = fm[k], st = bandStatus(f.band), max = Math.max(f.target, f.sideTargetL, f.sideTargetR) * 1.5;
      h += '<div class="mv"><div class="mv-head"><b>' + MEAN[k][0] + '</b><span class="status ' + st[0] + '">' + st[1] + '</span></div><p class="note" style="margin-bottom:8px">' + MEAN[k][1] + '</p><div class="mv-bars">'
        + [['Overall', f.score, f.band, f.target], ['Left', f.left, f.bandL, f.sideTargetL], ['Right', f.right, f.bandR, f.sideTargetR]].map(function (r) {
          return '<span>' + r[0] + '</span><div class="bar"><i class="band-' + r[2] + '" style="width:' + pct(r[1], max) + '%"></i><span class="tgt" style="left:' + pct(r[3], max) + '%"></span></div><b>' + r[1].toFixed(1) + '</b>';
        }).join('') + '</div></div>';
    });
    h += '</div><div class="legend-bands" aria-label="Colour key">' + [['bad', 'Below target'], ['low', 'Just above'], ['moderate', 'Comfortably above'], ['high', 'Well above'], ['vhigh', 'Far above']].map(function (b) { return '<span><i class="band-' + b[0] + '"></i>' + b[1] + '</span>'; }).join('') + '</div>';
    return h;
  }
  function tabJobs(a) {
    var RR = a.responsibilities[ui.respTab];
    var h = '<div class="card-title" style="margin-bottom:10px"><span class="subtabs"><button type="button" data-resp="ip" class="' + (ui.respTab === 'ip' ? 'on' : '') + '">In possession</button><button type="button" data-resp="oop" class="' + (ui.respTab === 'oop' ? 'on' : '') + '">Out of possession</button></span><span class="note">' + RR.met + ' of ' + RR.total + ' required jobs covered</span></div>'
      + '<div class="explain">Each zone needs certain jobs done. A player who <b>performs</b> a job counts 1; one who <b>contributes</b> counts ½ (shown greyed). Amber names do the job <b>atypically</b>, which works less reliably.</div><div class="grid4">';
    RR.zones.forEach(function (z) {
      if (!z.rows.length) return;
      var miss = z.rows.filter(function (r) { return r.required && !r.ok; }).length;
      h += '<div class="zone"><h4>' + esc(z.label) + '<small>' + (miss ? miss + ' missing' : 'All covered') + '</small></h4>'
        + z.rows.map(function (r) {
          var st = !r.required ? ['opt', '–', 'Optional'] : !r.ok ? ['no', '✗', 'Not covered'] : r.caveat ? ['cav', '!', 'Covered atypically'] : ['ok', '✓', 'Covered'];
          return '<div class="job"><span class="st ' + st[0] + '" title="' + st[2] + '">' + st[1] + '</span><div><div class="job-name">' + esc(r.label) + '</div>'
            + (r.who.length ? '<div class="job-who">' + r.who.map(function (w) { return '<span class="who' + (w.lvl === 'C' ? ' c' : '') + (w.atypical ? ' a' : '') + '">' + esc(nm(w.id)) + '</span>'; }).join('') + '</div>' : '<div class="job-who"><span class="who c">Nobody</span></div>')
            + '</div><span class="job-count">' + (r.required ? r.have + '<small> / ' + r.need + '</small>' : '<small>optional</small>') + '</span></div>';
        }).join('') + '</div>';
    });
    return h + '</div>';
  }
  function tabPartners(a) {
    var zoneNames = { ca: ['Central attack', 'Aim: get in behind'], cm: ['Central midfield', 'Aim: stay solid'], left: ['Left flank', 'Aim: get in behind'], right: ['Right flank', 'Aim: get in behind'] };
    var h = '<div class="explain">Neighbouring players are paired up and typed as <b>direct</b>, <b>overlapping</b> or <b>interchanging</b>. A good pair serves its zone\'s aim and suits your passing style and mentality (' + esc(a.style.label) + ').</div><div class="grid4">';
    Object.keys(zoneNames).forEach(function (z) {
      var list = a.partnerships[z];
      h += '<div class="zone"><h4>' + zoneNames[z][0] + '<small>' + list.length + ' pair' + (list.length === 1 ? '' : 's') + '</small></h4><p class="zone-aim">' + zoneNames[z][1] + '</p>'
        + (list.length ? list.map(function (pr) {
          var pa = player(pr.a), pb = player(pr.b), v = !pr.objective ? ['info', 'Doesn\'t serve this aim'] : pr.suitable ? ['good', 'Good fit'] : ['warn', 'Doesn\'t suit your style'];
          return '<div class="pair"><div class="pair-who">' + esc(pa.name) + ' <small>' + esc(D.IP_ROLES[pa.ipRole].abbr) + '</small> + ' + esc(pb.name) + ' <small>' + esc(D.IP_ROLES[pb.ipRole].abbr) + '</small></div>'
            + '<div class="pair-meta"><span class="status ' + v[0] + '">' + v[1] + '</span><span>' + esc(pr.label) + '</span></div></div>';
        }).join('') : '<p class="note">No partnerships here.</p>') + '</div>';
    });
    return h + '</div>';
  }
  function tabDefending(a) {
    var o = a.oop;
    return '<div class="explain">How the team defends without the ball, judged against your <b>' + esc(['Low Block', 'Mid Block', 'High Press'][state.ti.loe]) + '</b> line of engagement.</div><div class="grid2"><div>'
      + scoreRow('Pressing', o.press, o.targets.press, 18, 'Pressing roles and Trigger Press add to this.')
      + scoreRow('Bodies behind the ball', o.block, o.targets.block, 25, 'Players who drop into the block when you lose the ball.')
      + '</div><div>'
      + scoreRow('Counter threat', o.counter, o.targets.counter, 6, o.outlets + ' outlet role' + (o.outlets === 1 ? '' : 's') + ' stay high, ready to break.')
      + '<div class="score-row"><div class="head"><span>Flank cover <small>· at least 1 per side</small></span></div><div class="sides"><div><span>Left</span><b class="' + (o.track.L < 1 ? 'low' : '') + '">' + o.track.L + '</b></div><div><span>Right</span><b class="' + (o.track.R < 1 ? 'low' : '') + '">' + o.track.R + '</b></div></div><p>Players who track back down each wing.</p></div></div></div>';
  }
  function tabPassing(a) {
    var L = a.lanes, avg = (L.options.reduce(function (s, x) { return s + x.short; }, 0) / 11).toFixed(1);
    return '<div class="explain">Measured between the spots players reach in possession, with Attacking Width applied. A lane is open within 36 m; a triangle needs three players all within 30 m of each other. <button type="button" class="link" data-showlanes="1">Show lanes on the pitch</button></div><div class="grid2"><div>'
      + scoreRow('Passing triangles', L.triangles, L.triTarget, Math.max(L.triTarget * 2, L.triangles), 'Shorter passing needs more triangles.')
      + scoreRow('Line-breaking lanes', L.vertical, state.ti.passing >= 3 ? 3 : 0, Math.max(10, L.vertical), 'Lanes from the back line straight into the front line.')
      + '</div><div>'
      + '<div class="kv"><span>Average passing options per player</span><b>' + avg + '</b></div>'
      + '<div class="kv"><span>Isolated (under 2 options)</span><b>' + (L.isolated.length ? L.isolated.map(function (id) { return esc(nm(id)); }).join(', ') : 'None') + '</b></div>'
      + '<div class="kv"><span>No forward option</span><b>' + (L.noForward.length ? L.noForward.map(function (id) { return esc(nm(id)); }).join(', ') : 'None') + '</b></div></div></div>';
  }
  function tabRisk(a) {
    var rk = a.risk, lo = -20, hi = 20, pos = function (v) { return (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * 100; };
    var maxM = Math.max(40, Math.max.apply(null, a.transition.list.map(function (x) { return x.metres; })));
    return '<div class="explain">Every instruction, the mentality and some roles add <b>risk</b>. The teal box is the range that suits a side that is <b>' + esc(D.STRENGTH[state.strength].toLowerCase()) + '</b>; you are <b>' + (rk.within ? 'inside it' : 'outside it') + '</b>.</div>'
      + '<div class="risk-scale"><div class="track"></div><div class="band" style="left:' + pos(rk.band[0]) + '%;width:' + (pos(rk.band[1]) - pos(rk.band[0])) + '%"></div>'
      + [['With ball', rk.ip, 'var(--ip)'], ['Without', rk.oop, 'var(--oop)'], ['Total', rk.total, '#fff']].map(function (m) { return '<div class="mk" style="left:' + pos(m[1]) + '%;color:' + m[2] + '"><span>' + m[0] + '</span><i style="background:' + m[2] + '"></i></div>'; }).join('')
      + '<div class="ends"><span>Safer</span><span>Riskier</span></div></div>'
      + '<div class="grid2" style="margin-bottom:14px"><div><div class="kv"><span>In possession</span><b>' + rk.ip + '</b></div><div class="kv"><span>Out of possession</span><b>' + rk.oop + '</b></div></div><div><div class="kv"><span>Total</span><b>' + rk.total + '</b></div><div class="kv"><span>Suits your strength</span><b>' + rk.band[0] + ' to ' + rk.band[1] + '</b></div></div></div>'
      + '<div class="card-title" style="font-size:14px">Distance between the two shapes <span class="note">average ' + a.transition.average + ' m per player</span></div>'
      + '<p class="card-sub">Players who travel far between the in and out of possession shapes get caught out when the ball changes hands.</p><div class="trans-grid">'
      + a.transition.list.map(function (x) {
        var p = player(x.id);
        return '<div class="trans-row"><span>' + p.number + '. ' + esc(p.name) + '</span><div class="bar ' + (x.metres >= 40 ? 'bad' : x.metres >= 30 ? 'warn' : 'good') + '"><i style="width:' + pct(x.metres, maxM) + '%"></i></div><b>' + x.metres + ' m</b></div>';
      }).join('') + '</div>';
  }

  function renderReport(a) {
    GO = [];
    var R = a.rating, sugg = a.suggestions;
    var n = { bad: 0, warn: 0, info: 0 };
    sugg.forEach(function (s) { n[s.sev]++; });
    var PARTS = [
      ['inPossession', 'Attacking movement', 'Getting forward, staying solid, supporting the ball'],
      ['outOfPossession', 'Defending', 'Pressing, bodies behind the ball, flank cover'],
      ['responsibilities', 'Jobs covered', 'Each zone has players doing the jobs it needs'],
      ['partnerships', 'Partnerships', 'Pairs of players that work well together'],
      ['passingLanes', 'Passing lanes', 'Options, triangles and forward passes'],
      ['coherence', 'Settings fit together', 'Instructions and roles do not contradict each other']
    ];
    var h = '<div class="card hero"><div class="hero-main"><div class="grade ' + gradeClass(R.grade) + '" aria-label="Grade ' + R.grade + '">' + R.grade + '</div><div class="hero-text"><h2>Tactic rating · ' + esc(state.name) + '</h2>'
      + '<div class="hero-score"><b>' + R.overall + '<small> / 100</small></b>' + starsHTML(R.stars) + '</div><p class="hero-verdict">' + esc(R.verdict) + '</p>'
      + '<div class="counts">' + (n.bad ? '<button type="button" class="count bad" data-rtab="advice"><i></i>' + n.bad + ' to fix</button>' : '') + (n.warn ? '<button type="button" class="count warn" data-rtab="advice"><i></i>' + n.warn + ' to check</button>' : '') + (n.info ? '<button type="button" class="count info" data-rtab="advice"><i></i>' + n.info + ' note' + (n.info === 1 ? '' : 's') + '</button>' : '') + (!n.bad && !n.warn ? '<span class="count good"><i></i>No warnings</span>' : '') + '</div></div></div>'
      + '<div class="parts">' + PARTS.map(function (p) {
        var v = R.parts[p[0]];
        return '<div class="part"><div class="part-head"><span>' + p[1] + '</span><b>' + v + '</b></div><div class="bar ' + (v >= 85 ? 'good' : v >= 65 ? 'warn' : 'bad') + '"><i style="width:' + v + '%"></i></div><small>' + p[2] + '</small></div>';
      }).join('') + '</div></div>';

    // Start here: the most important few items.
    var top = sugg.filter(function (s) { return s.sev === 'bad'; }).concat(sugg.filter(function (s) { return s.sev === 'warn'; })).slice(0, 3);
    h += '<div class="card"><div class="card-title">Start here</div><p class="card-sub">' + (top.length ? 'The ' + (top.length === 1 ? 'biggest issue' : top.length + ' biggest issues') + ' with this tactic. Each one links to where you can fix it.' : 'Nothing important to fix.') + '</p>'
      + (top.length ? '<div class="fix-list">' + top.map(adviceHTML).join('') + '</div>' : '<div class="all-clear">' + starsHTML(5) + ' No warnings. This tactic is coherent and well balanced.</div>') + '</div>';

    // Detail tabs.
    if (!TABS.some(function (t) { return t[0] === ui.rtab; })) ui.rtab = 'advice';
    h += '<div class="card"><div class="dtabs" role="tablist" aria-label="Report sections">' + TABS.map(function (t) {
      var list = sugg.filter(t[2]), d = t[0] === 'advice' ? '' : '<span class="dot ' + tabDot(list) + '" aria-hidden="true"></span>';
      return '<button type="button" role="tab" data-rtab="' + t[0] + '" class="' + (ui.rtab === t[0] ? 'on' : '') + '" aria-selected="' + (ui.rtab === t[0]) + '">' + d + t[1] + (t[0] === 'advice' ? ' (' + sugg.length + ')' : '') + '</button>';
    }).join('') + '</div>';
    var tab = TABS.filter(function (t) { return t[0] === ui.rtab; })[0], own = sugg.filter(tab[2]);
    if (ui.rtab === 'advice') h += '<p class="card-sub">Every point the rater raised, most serious first. Notes are minor and hidden until you open them.</p>' + adviceGroups(sugg, true);
    else {
      h += { movement: tabMovement, jobs: tabJobs, partners: tabPartners, defending: tabDefending, passing: tabPassing, risk: tabRisk }[ui.rtab](a);
      h += '<div class="card-title" style="margin-top:18px;font-size:14px">Advice for this area</div>' + adviceGroups(own, false);
    }
    h += '</div>';
    $('report').innerHTML = h;
  }

  function render() {
    if (!player(ui.selected)) ui.selected = state.players[0].id;
    var a = E.analyse(state);
    renderHead(a);
    if (ui.screen === 'shape') { renderSquad(a); renderPitches(a); renderRoleCard(a); }
    else { renderVisualiser(a); renderTICentre(); renderTIOverview(); }
    renderReport(a);
  }

  /* ---------- events ---------- */
  function bind() {
    $('t-name').addEventListener('input', function (e) { state.name = e.target.value.slice(0, 40); save(); });
    $('t-name').addEventListener('change', render);
    $('t-style').addEventListener('change', function (e) {
      var keep = state.name;
      state = normalise(E.createState(e.target.value));
      if (keep && keep !== 'New tactic' && !D.STYLES.some(function (s) { return s.name === keep; })) state.name = keep;
      ui.selected = state.players[0].id; changed();
      note('Loaded the ' + D.STYLES.filter(function (s) { return s.id === state.style; })[0].name + ' template.');
    });
    $('t-mentality').addEventListener('change', function (e) { state.mentality = +e.target.value; changed(); });
    $('t-strength').addEventListener('change', function (e) { state.strength = +e.target.value; changed(); });
    $('jump-report').addEventListener('click', function () { $('report').scrollIntoView({ behavior: 'smooth', block: 'start' }); });

    document.addEventListener('click', function (e) {
      var t = e.target.closest('button, [data-player]');
      if (!t) return;
      var d = t.dataset;
      if (d.screen) { ui.screen = d.screen; render(); return; }
      if (d.view) { ui.view = d.view; render(); return; }
      if (d.move) { E.moveTo(state, d.move, ui.selected, d.slot); changed(); return; }
      if (d.step) { var it = E.INSTR_BY_ID[d.ti]; state.ti[d.ti] = Math.max(0, Math.min(it.options.length - 1, state.ti[d.ti] + +d.step)); changed(); return; }
      if (d.ti && d.v !== undefined) { state.ti[d.ti] = +d.v; changed(); return; }
      if (d.opentile) { ui.openTile = ui.openTile === d.opentile ? null : d.opentile; render(); return; }
      if (d.tiphase) { ui.tiPhase = d.tiphase; ui.tiGroup = 0; ui.openTile = null; render(); return; }
      if (d.tigroup !== undefined) { ui.tiGroup = +d.tigroup; ui.openTile = null; render(); return; }
      if (d.resp) { ui.respTab = d.resp; render(); return; }
      if (d.rtab) { ui.rtab = d.rtab; render(); return; }
      if (d.showlanes) { ui.screen = 'shape'; ui.view = 'ip'; ui.lanes = true; render(); document.querySelector('.planner').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
      if (d.go !== undefined) {
        var g = GO[+d.go];
        if (!g) return;
        ui.screen = g.screen;
        if (g.view) ui.view = g.view;
        if (g.lanes) ui.lanes = true;
        if (g.tiPhase) { ui.tiPhase = g.tiPhase; ui.tiGroup = g.tiGroup; ui.openTile = null; }
        render(); document.querySelector('.planner').scrollIntoView({ behavior: 'smooth', block: 'start' }); return;
      }
      if (d.player) {
        if (e.target.closest('select, input')) return;
        if (ui.selected === d.player) return;
        ui.selected = d.player; render(); return;
      }
    });
    document.addEventListener('change', function (e) {
      var t = e.target, d = t.dataset || {};
      if (d.formation && t.value !== 'Custom') { E.setFormation(state, d.formation, t.value); changed(); return; }
      if (d.roleselect) { var p = player(d.pid); if (d.roleselect === 'ip') p.ipRole = t.value; else p.oopRole = t.value; ui.selected = p.id; changed(); return; }
      if (d.box) { player(ui.selected).box[d.box] = +t.value; changed(); return; }
      if (d.lanes) { ui.lanes = t.checked; render(); return; }
      if (d.tigroupselect) { ui.tiGroup = +t.value; ui.openTile = null; render(); return; }
      if (d.name) { render(); return; }
    });
    document.addEventListener('input', function (e) {
      var id = e.target.dataset && e.target.dataset.name;
      if (id) {
        player(id).name = e.target.value.slice(0, 24); save();
        document.querySelectorAll('[data-player="' + id + '"] .pname').forEach(function (n) { n.textContent = player(id).name; });
      }
    });

    $('share').addEventListener('click', function () {
      var hash = '#t=' + encode(state), url = location.origin + location.pathname + hash;
      history.replaceState(null, '', hash);
      if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { note('Share link copied.'); }, function () { note('Link is in the address bar.'); });
      else note('Link is in the address bar.');
    });
    $('to-board').addEventListener('click', function () {
      var f = E.formation(state.ipFormation);
      try { localStorage.setItem(HANDOFF_KEY, JSON.stringify({ formation: f ? f.board : '4-3-3', teamName: state.name, shortName: state.name.slice(0, 3).toUpperCase() })); } catch (err) { /* storage blocked */ }
      location.href = '../#board';
    });
    $('reset').addEventListener('click', function () { var name = state.name; state = normalise(E.createState(state.style)); state.name = name; changed(); note('Reset to the template.'); });
    var help = $('help');
    $('help-open').addEventListener('click', function () { help.showModal(); });
    $('help-close').addEventListener('click', function () { help.close(); });
  }

  document.addEventListener('DOMContentLoaded', function () {
    state = load();
    bind();
    render();
  });
  window.__tacticRater = { get state() { return state; }, analyse: function () { return E.analyse(state); }, ui: ui };
})();

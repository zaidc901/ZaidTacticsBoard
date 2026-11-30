/* Tactic Rater FM27 — UI. Lays out the tactics screen like FM26/FM27 (slot bar, Team Shape,
 * Team Instructions) and renders the analysis from TR_ENGINE. */
(function () {
  'use strict';
  var D = window.TR_DATA, E = window.TR_ENGINE, S = D.SLOTS;
  var STORE_KEY = 'ztb:tactic-rater';
  var HANDOFF_KEY = 'ztb:dugout-handoff';
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  var state, ui = { screen: 'shape', view: 'ip', selected: 'p0', lanes: false, tiPhase: 'ip', tiGroup: 0, openTile: null, respTab: 'ip' };

  // Instructions shared between OOP phases, as on the in-game screen.
  var SHARED = { 'oop:High Press': ['pressTrap', 'preventShort'], 'oop:Mid Block': ['pressTrap', 'crossEngage'], 'oop:Low Block': ['crossEngage'] };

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
  var yOf = function (row) { return 92 - row * 14.4; };
  function note(msg) { $('action-note').textContent = msg; clearTimeout(note.t); note.t = setTimeout(function () { $('action-note').textContent = ''; }, 3500); }
  function changed() { save(); render(); }
  function starsHTML(n) {
    var out = '';
    for (var i = 1; i <= 5; i++) out += n >= i ? '★' : n >= i - 0.5 ? '<span class="half">★</span>' : '<span class="off">★</span>';
    return '<span class="stars" aria-label="' + n + ' out of 5 stars">' + out + '</span>';
  }
  function gradeClass(g) { return g[0] === 'A' ? 'g-a' : g[0] === 'B' ? 'g-b' : g[0] === 'C' ? 'g-c' : 'g-d'; }

  /* ---------- slot bar ---------- */
  function renderSlotBar(a) {
    if (document.activeElement !== $('t-name')) $('t-name').value = state.name;
    $('t-shape').textContent = state.ipFormation + (state.oopFormation !== state.ipFormation ? ' · ' + state.oopFormation + ' out of possession' : '') + ' · ' + a.style.name;
    $('t-style').innerHTML = D.STYLES.map(function (s) { return '<option value="' + s.id + '"' + (s.id === state.style ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('');
    $('t-mentality').innerHTML = D.MENTALITIES.map(function (m, i) { return '<option value="' + i + '"' + (i === state.mentality ? ' selected' : '') + '>' + esc(m) + '</option>'; }).join('');
    $('t-strength').innerHTML = D.STRENGTH.map(function (s, i) { return '<option value="' + i + '"' + (i === state.strength ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('');
    $('t-summary').innerHTML = starsHTML(a.rating.stars) + '<span class="gradechip ' + gradeClass(a.rating.grade) + '">' + a.rating.grade + ' · ' + a.rating.overall + '</span>';
    document.querySelectorAll('.screen-tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.screen === ui.screen); b.setAttribute('aria-selected', b.dataset.screen === ui.screen); });
    $('screen-shape').hidden = ui.screen !== 'shape';
    $('screen-instructions').hidden = ui.screen !== 'instructions';
  }

  /* ---------- Team Shape: squad list ---------- */
  function roleSelect(phase, p) {
    var slot = phase === 'ip' ? p.ipSlot : p.oopSlot, cur = phase === 'ip' ? p.ipRole : p.oopRole, roles = phase === 'ip' ? D.IP_ROLES : D.OOP_ROLES;
    return '<select class="' + phase + ' ' + (phase === 'ip' ? 'sq-sel' : 'sq-sel2') + '" data-roleselect="' + phase + '" data-pid="' + p.id + '" aria-label="' + esc(p.name) + ' ' + (phase === 'ip' ? 'in possession' : 'out of possession') + ' role">'
      + E.rolesFor(phase, slot).map(function (id) { return '<option value="' + id + '"' + (id === cur ? ' selected' : '') + '>' + esc(roles[id].abbr + ' · ' + roles[id].name) + '</option>'; }).join('') + '</select>';
  }
  function renderSquad() {
    var order = state.players.slice().sort(function (a, b) { return S[a.ipSlot].row - S[b.ipSlot].row || S[a.ipSlot].x - S[b.ipSlot].x; });
    $('squad').innerHTML = '<div class="panel-title">Positions &amp; roles</div><div class="sq-head"><span>#</span><span>IP role</span><span>OOP role</span></div>'
      + order.map(function (p) {
        return '<div class="sq-row' + (p.id === ui.selected ? ' sel' : '') + '" data-player="' + p.id + '"><span class="sq-num">' + p.number + '</span>'
          + '<span class="sq-name">' + esc(p.name) + ' <small>' + S[p.ipSlot].label + (p.oopSlot !== p.ipSlot ? ' → ' + S[p.oopSlot].label : '') + '</small></span>'
          + '<span></span>' + roleSelect('ip', p) + roleSelect('oop', p) + '</div>';
      }).join('');
  }

  /* ---------- Team Shape: pitches ---------- */
  var LINES = '<svg viewBox="0 0 68 100" preserveAspectRatio="none" aria-hidden="true"><g fill="none" stroke="var(--chalk)" stroke-width=".35">'
    + '<rect x="2" y="2" width="64" height="96"/><line x1="2" y1="50" x2="66" y2="50"/><circle cx="34" cy="50" r="8.7"/>'
    + '<rect x="13.8" y="2" width="40.4" height="15.7"/><rect x="24.8" y="2" width="18.4" height="5.2"/><rect x="13.8" y="82.3" width="40.4" height="15.7"/><rect x="24.8" y="92.8" width="18.4" height="5.2"/>'
    + '<path d="M26.7 17.7 A8.7 8.7 0 0 0 41.3 17.7"/><path d="M26.7 82.3 A8.7 8.7 0 0 1 41.3 82.3"/></g>'
    + '<g fill="var(--chalk)"><circle cx="34" cy="50" r=".6"/><circle cx="34" cy="12" r=".5"/><circle cx="34" cy="88" r=".5"/></g></svg>';

  function chip(p, x, row, abbr, extraCls) {
    return '<button type="button" class="chip' + (S[p.ipSlot].group === 'GK' ? ' gk' : '') + (p.id === ui.selected ? ' sel' : '') + (extraCls || '') + '" data-player="' + p.id + '" style="left:' + (x * 100) + '%;top:' + yOf(row) + '%" aria-label="' + esc(p.name) + ', ' + esc(abbr) + '">'
      + '<span class="shirt">' + p.number + '</span><span class="role">' + esc(abbr) + '</span><span class="pname">' + esc(p.name) + '</span></button>';
  }
  function pitchHTML(phase, a) {
    var html;
    if (phase === 'combined') {
      html = '<div class="pitch-card"><div class="pitch-head"><span class="tag combined">Combined · average position</span></div><div class="pitch combined">' + LINES;
      state.players.forEach(function (p, i) { html += chip(p, a.combPos[i].x, a.combPos[i].row, D.IP_ROLES[p.ipRole].abbr + '/' + D.OOP_ROLES[p.oopRole].abbr); });
      return html + '</div><div class="pitch-legend">Average of where each player ends up with and without the ball. Change shapes in the other views.</div></div>';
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
    var svg = '';
    var col = phase === 'ip' ? '#bfdbfe' : '#fbcfe8';
    if (showLanes) {
      a.lanes.lanes.forEach(function (l) {
        var i = state.players.indexOf(player(l.a)), j = state.players.indexOf(player(l.b));
        svg += '<line x1="' + pos[i].x * 68 + '" y1="' + yOf(pos[i].row) + '" x2="' + pos[j].x * 68 + '" y2="' + yOf(pos[j].row) + '" stroke="' + (l.kind === 'short' ? '#5eead4' : '#fde68a') + '" stroke-opacity="' + (l.kind === 'short' ? 0.75 : 0.45) + '" stroke-width="' + (l.kind === 'short' ? 0.6 : 0.4) + '"' + (l.kind === 'short' ? '' : ' stroke-dasharray="1.4 1"') + '/>';
      });
    } else {
      state.players.forEach(function (p, i) {
        var sl = S[p[key]], x1 = sl.x * 68, y1 = yOf(sl.row), x2 = pos[i].x * 68, y2 = yOf(pos[i].row);
        if (Math.abs(x1 - x2) + Math.abs(y1 - y2) < 2) return;
        svg += '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + col + '" stroke-width=".7" stroke-dasharray="1.6 1.2" marker-end="url(#ah-' + phase + ')"/>';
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
      html += chip(p, x, row, roles[p[roleKey]].abbr);
    });
    var legend = showLanes ? 'Players at the spots their roles take them. Teal: short lanes (≤22 m). Gold dashed: longer lanes (≤36 m).' : 'Dashed arrows: where each role moves. Dashed circles: move the selected player to make a custom shape.';
    return html + '</div><div class="pitch-legend">' + legend + '</div></div>';
  }
  function renderPitches(a) {
    var phases = ui.view === 'both' ? ['ip', 'oop'] : [ui.view];
    document.querySelectorAll('.view-tabs button').forEach(function (b) { b.classList.toggle('on', b.dataset.view === ui.view); b.setAttribute('aria-selected', b.dataset.view === ui.view); });
    $('pitches').className = 'pitches' + (ui.view === 'both' ? ' both' : '');
    $('pitches').innerHTML = phases.map(function (ph) { return pitchHTML(ph, a); }).join('');
  }

  /* ---------- Team Shape: role card ---------- */
  function roleBlock(phase, p) {
    var r = phase === 'ip' ? D.IP_ROLES[p.ipRole] : D.OOP_ROLES[p.oopRole];
    return '<div class="rc-block ' + phase + '"><h4>' + (phase === 'ip' ? 'In Possession' : 'Out of Possession') + ' · ' + S[phase === 'ip' ? p.ipSlot : p.oopSlot].label + '</h4>'
      + '<div class="rc-role">' + esc(r.name) + ' (' + esc(r.abbr) + ')</div>'
      + (r.tags.length ? '<div class="chips tags">' + r.tags.map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</div>' : '')
      + '<p>' + esc(r.desc) + '</p>'
      + (r.pi.length ? '<div class="rc-label">Locked player instructions</div><div class="chips pis">' + r.pi.map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</div>' : '')
      + '<div class="rc-label">Key attributes</div><div class="chips">' + r.attrs.map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</div></div>';
  }
  function renderRoleCard(a) {
    var p = player(ui.selected);
    if (!p) { $('rolecard').innerHTML = '<div class="panel-title">Role</div><p class="muted">Select a player on the pitch or in the list.</p>'; return; }
    var i = state.players.indexOf(p), sc = a.playerScores[i], tr = a.transition.list[i], op = a.lanes.options[i];
    var box = '';
    if (E.boxEligible(p.ipSlot)) {
      box = '<div class="rc-block ip"><h4>FM27 · Attacking the box</h4>'
        + ['run', 'target'].map(function (k) {
          return '<label class="field" style="margin-bottom:6px"><span>' + esc(D.BOX_PI[k].name) + '</span><select data-box="' + k + '">' + D.BOX_PI[k].options.map(function (o, j) { return '<option value="' + j + '"' + (p.box[k] === j ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') + '</select></label>';
        }).join('') + '<p class="note">New player instructions in FM27. Attacking the line adds penetration; arriving late adds support.</p></div>';
    }
    $('rolecard').innerHTML = '<div class="panel-title">Role details</div>'
      + '<label class="field" style="margin-bottom:8px"><span>Player name</span><input id="pl-name" maxlength="24" value="' + esc(p.name) + '"></label>'
      + '<div class="minis"><div class="mini"><b>' + sc.pen.toFixed(1) + '</b><span>Penetr.</span></div><div class="mini"><b>' + sc.sol.toFixed(1) + '</b><span>Solidity</span></div><div class="mini"><b>' + sc.sup.toFixed(1) + '</b><span>Support</span></div></div>'
      + '<p class="note" style="margin-bottom:10px">Ends up in <b>' + E.ZONES[E.zoneOf(a.ipPos[i])].toLowerCase() + '</b> with the ball and <b>' + E.ZONES[E.zoneOf(a.oopPos[i])].toLowerCase() + '</b> without it. About <b>' + tr.metres + ' m</b> between the shapes, <b>' + op.short + '</b> passing options (' + op.forward + ' forward).</p>'
      + roleBlock('ip', p) + roleBlock('oop', p) + box;
  }

  /* ---------- Team Instructions ---------- */
  function groupItems(phase, gi) {
    var g = D.INSTRUCTIONS[phase][gi], shared = SHARED[phase + ':' + g.group];
    return shared ? shared.map(function (id) { return E.INSTR_BY_ID[id]; }) : g.items;
  }
  function renderVisualiser(a) {
    var phase = ui.tiPhase, pos = phase === 'ip' ? a.ipPos : a.oopPos, groups = D.INSTRUCTIONS[phase];
    var html = '<div class="panel-title">Visualiser · ' + (phase === 'ip' ? 'In Possession' : 'Out of Possession') + '</div><div class="pitch ' + phase + ' vis-grid">' + LINES;
    html += '<svg viewBox="0 0 68 100" preserveAspectRatio="none" aria-hidden="true"><g stroke="#ffffff44" stroke-width=".3" stroke-dasharray="1 1"><line x1="22.7" y1="2" x2="22.7" y2="98"/><line x1="45.3" y1="2" x2="45.3" y2="98"/></g></svg>';
    groups.forEach(function (g, gi) {
      if (g.third === null) return;
      var top = [66.7, 33.3, 0][g.third];
      html += '<button type="button" class="third' + (gi === ui.tiGroup ? ' on' : '') + '" data-tigroup="' + gi + '" style="top:' + top + '%;height:33.3%" aria-label="' + esc(g.group) + '"><span>' + esc(g.group) + '</span></button>';
    });
    state.players.forEach(function (p, i) { html += chip(p, pos[i].x, pos[i].row, (phase === 'ip' ? D.IP_ROLES[p.ipRole] : D.OOP_ROLES[p.oopRole]).abbr, ' vis'); });
    $('visualiser').innerHTML = html + '</div><p class="pitch-legend">Click a third to see its instructions. Players are shown where their roles take them.</p>';
  }
  function tileHTML(it) {
    var v = state.ti[it.id], isChanged = v !== it.def, open = ui.openTile === it.id;
    var h = '<div class="tile' + (isChanged ? ' changed' : '') + (open ? ' open' : '') + '"><div class="tile-name">' + esc(it.name) + '</div>'
      + '<div class="tile-row"><button type="button" class="tile-step" data-step="-1" data-ti="' + it.id + '" aria-label="Lower ' + esc(it.name) + '"' + (v === 0 ? ' disabled' : '') + '>‹</button>'
      + '<button type="button" class="tile-val" data-opentile="' + it.id + '">' + esc(it.options[v]) + '</button>'
      + '<button type="button" class="tile-step" data-step="1" data-ti="' + it.id + '" aria-label="Raise ' + esc(it.name) + '"' + (v === it.options.length - 1 ? ' disabled' : '') + '>›</button></div>'
      + '<div class="tile-dots">' + it.options.map(function (_, i) { return '<i class="' + (i === v ? 'on' : '') + '"></i>'; }).join('') + '</div></div>';
    if (open) {
      h += '<div class="tile-card"><h4>' + esc(it.name) + '</h4><div class="seg" role="radiogroup" aria-label="' + esc(it.name) + '">'
        + it.options.map(function (o, i) { return '<button type="button" role="radio" aria-checked="' + (i === v) + '" data-ti="' + it.id + '" data-v="' + i + '" class="' + (i === v ? 'on' : '') + (isChanged ? ' changed' : '') + '">' + esc(o) + '</button>'; }).join('')
        + '</div>' + (it.hint ? '<p>' + esc(it.hint) + '</p>' : '') + '</div>';
    }
    return h;
  }
  function renderTICentre() {
    var phase = ui.tiPhase, groups = D.INSTRUCTIONS[phase];
    if (ui.tiGroup >= groups.length) ui.tiGroup = 0;
    var html = '<div class="phase-switch"><div class="seg" role="radiogroup" aria-label="Phase"><button type="button" data-tiphase="ip" class="' + (phase === 'ip' ? 'on' : '') + '">In Possession</button><button type="button" data-tiphase="oop" class="' + (phase === 'oop' ? 'on' : '') + '">Out of Possession</button></div>'
      + '<select data-tigroupselect="1" aria-label="Phase of play">' + groups.map(function (g, gi) { return '<option value="' + gi + '"' + (gi === ui.tiGroup ? ' selected' : '') + '>' + esc(g.group) + '</option>'; }).join('') + '</select></div>';
    var items = groupItems(phase, ui.tiGroup);
    html += '<div class="tiles">' + items.map(tileHTML).join('') + '</div>';
    $('ti-centre').innerHTML = html;
  }
  function renderTIOverview() {
    var html = '<div class="panel-title">Overview</div>';
    ['ip', 'oop'].forEach(function (ph) {
      html += '<div class="ov-group ' + ph + '"><h4>' + (ph === 'ip' ? 'In Possession' : 'Out of Possession') + '</h4>';
      D.INSTRUCTIONS[ph].forEach(function (g) {
        g.items.forEach(function (it) {
          var v = state.ti[it.id];
          html += '<div class="ov-row' + (v !== it.def ? ' changed' : '') + '"><span>' + esc(it.name) + '</span><b>' + esc(it.options[v]) + '</b></div>';
        });
      });
      html += '</div>';
    });
    $('ti-overview').innerHTML = html;
  }

  /* ---------- analysis ---------- */
  function bandCell(v, b) { return '<span class="bandv band-' + b + '">' + v.toFixed(2) + '</span>'; }
  function simpleRow(label, v, t, max, extra) {
    var pct = Math.min(100, v / max * 100), tp = Math.min(100, t / max * 100), c = !t ? '' : v >= t ? 'good' : v >= t * 0.85 ? 'warn' : 'bad';
    return '<div class="score-row"><div class="head"><span>' + label + (t ? ' <small>target ' + t + '</small>' : '') + '</span><b>' + v + '</b></div><div class="bar ' + c + '"><i style="width:' + pct + '%"></i>' + (t ? '<span class="tgt" style="left:' + tp + '%"></span>' : '') + '</div>' + (extra || '') + '</div>';
  }
  function renderAnalysis(a) {
    var h = '', R = a.rating, tpl = D.STYLES.filter(function (s) { return s.id === state.style; })[0];

    // Rating
    h += '<div class="panel span4"><div class="panel-title">Tactic rating</div><div class="rating"><div class="grade ' + gradeClass(R.grade) + '">' + R.grade + '</div><div>' + starsHTML(R.stars) + '<div class="num">' + R.overall + '<small> / 100</small></div><p class="muted">' + esc(R.verdict) + '</p></div></div>'
      + [['In possession', R.parts.inPossession], ['Out of possession', R.parts.outOfPossession], ['Responsibilities', R.parts.responsibilities], ['Partnerships', R.parts.partnerships], ['Passing lanes', R.parts.passingLanes], ['Coherence', R.parts.coherence]].map(function (x) {
        return '<div class="kv"><span>' + x[0] + '</span><b>' + x[1] + '</b></div><div class="bar ' + (x[1] >= 85 ? 'good' : x[1] >= 65 ? 'warn' : 'bad') + '" style="margin-bottom:4px"><i style="width:' + x[1] + '%"></i></div>';
      }).join('')
      + '<div class="kv" style="margin-top:8px"><span>Tactical style</span><b>' + esc(a.style.name) + '</b></div>'
      + '<div class="kv"><span>Closest FM27 style</span><b>' + esc(a.style.closest) + '</b></div>'
      + '<div class="kv"><span>Intensity</span><b>' + a.intensity.label + (tpl && tpl.intensity !== '—' ? ' <span class="note">(' + esc(tpl.name) + ': ' + tpl.intensity + ')</span>' : '') + '</b></div>'
      + '<div class="kv"><span>Tactical Complexity</span><b>' + a.complexity.label + (tpl && tpl.complexity !== '—' ? ' <span class="note">(' + esc(tpl.name) + ': ' + tpl.complexity + ')</span>' : '') + '</b></div></div>';

    // Forward movement scores
    var fm = a.forward;
    h += '<div class="panel span4"><div class="panel-title">Forward movement scores</div><table class="fm-table"><thead><tr><th>Score</th><th>Total</th><th>Left</th><th>Right</th><th>Target</th></tr></thead><tbody>'
      + [['Penetration', fm.penetration], ['Solidity', fm.solidity], ['Support', fm.support]].map(function (r) {
        var f = r[1];
        return '<tr><td><b>' + r[0] + '</b></td><td>' + bandCell(f.score, f.band) + '</td><td>' + bandCell(f.left, f.bandL) + '</td><td>' + bandCell(f.right, f.bandR) + '</td><td class="note">' + f.target + '</td></tr>';
      }).join('') + '</tbody></table>'
      + '<p class="note" style="margin-top:8px">Colours show how far each score sits above its target, in half-point steps from red (below) to teal (well above). Left and right weigh that side\'s players more, so their targets are higher.</p></div>';

    // Relative risk
    var rk = a.risk, lo = -20, hi = 20, pos = function (v) { return (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * 100; };
    h += '<div class="panel span4"><div class="panel-title">Relative risk</div>'
      + '<div class="risk-scale"><div class="track"></div><div class="band" style="left:' + pos(rk.band[0]) + '%;width:' + (pos(rk.band[1]) - pos(rk.band[0])) + '%"></div>'
      + [['IP', rk.ip, 'var(--ip)'], ['OOP', rk.oop, 'var(--oop)'], ['Total', rk.total, '#fff']].map(function (m) { return '<div class="mk" style="left:' + pos(m[1]) + '%;color:' + m[2] + '"><i style="background:' + m[2] + '"></i><span>' + m[0] + '</span></div>'; }).join('')
      + '<div class="ends"><span>Low risk</span><span>High risk</span></div></div>'
      + '<div class="kv"><span>In possession</span><b>' + rk.ip + '</b></div><div class="kv"><span>Out of possession</span><b>' + rk.oop + '</b></div><div class="kv"><span>Total</span><b>' + rk.total + '</b></div>'
      + '<p class="note" style="margin-top:6px">The teal box is the range that suits a side that is ' + esc(D.STRENGTH[state.strength].toLowerCase()) + '. ' + (rk.within ? 'You are inside it.' : 'You are outside it.') + '</p></div>';

    // Suggestions
    var sugg = a.suggestions, order = { bad: 0, warn: 1, info: 2 };
    var areas = ['Forward movement', 'In possession', 'Out of possession', 'Partnerships', 'Instructions', 'Risk', 'Transition', 'Final third', 'Passing lanes', 'Intensity', 'Complexity'];
    h += '<div class="panel span8"><div class="panel-title">Suggestions <span class="note">' + sugg.filter(function (s) { return s.sev === 'bad'; }).length + ' problems · ' + sugg.filter(function (s) { return s.sev === 'warn'; }).length + ' warnings · ' + sugg.filter(function (s) { return s.sev === 'info'; }).length + ' notes</span></div>';
    if (!R.problems) h += '<div class="no-warn">' + starsHTML(5) + ' No warnings</div>';
    areas.forEach(function (area) {
      var list = sugg.filter(function (s) { return s.area === area; }).sort(function (x, y) { return order[x.sev] - order[y.sev]; });
      if (!list.length) return;
      h += '<div class="sugg-group"><h4>' + esc(area) + '</h4><ul class="sugg">' + list.map(function (s) { return '<li class="' + s.sev + '"><span class="pill ' + s.sev + '">' + (s.sev === 'bad' ? 'FIX' : s.sev === 'warn' ? 'CHECK' : 'NOTE') + '</span><div>' + esc(s.text) + '</div></li>'; }).join('') + '</ul></div>';
    });
    h += '</div>';

    // Defensive shape
    var o = a.oop;
    h += '<div class="panel span4"><div class="panel-title">Defensive shape · out of possession</div>'
      + simpleRow('Pressing', o.press, o.targets.press, 18)
      + simpleRow('Bodies behind the ball', o.block, o.targets.block, 25)
      + simpleRow('Counter threat', o.counter, o.targets.counter, 6, '<p class="note" style="margin-top:4px">' + o.outlets + ' outlet role' + (o.outlets === 1 ? '' : 's') + ' stay high.</p>')
      + '<div class="score-row"><div class="head"><span>Flank tracking <small>target 1 each</small></span></div><div class="sides"><div><span>Left</span><b class="' + (o.track.L < 1 ? 'low' : '') + '">' + o.track.L + '</b></div><div><span>Right</span><b class="' + (o.track.R < 1 ? 'low' : '') + '">' + o.track.R + '</b></div></div></div></div>';

    // Partnerships
    var zoneNames = { ca: 'Central attack', cm: 'Central midfield', left: 'Left flank', right: 'Right flank' };
    h += '<div class="panel span12"><div class="panel-title">Partnerships · in possession</div><div class="pt-grid">';
    Object.keys(zoneNames).forEach(function (z) {
      var counts = a.partnershipCounts[z], list = a.partnerships[z];
      h += '<div class="pt-zone"><h4>' + zoneNames[z] + '<span class="note">' + (z === 'cm' ? 'retain solidity' : 'penetrate space') + '</span></h4>'
        + Object.keys(E.PARTNERSHIP_TYPES).map(function (t) { return '<div class="pt-row' + (counts[t] ? '' : ' zero') + '"><span>' + E.PARTNERSHIP_TYPES[t] + '</span><b>' + (counts[t] || '–') + '</b></div>'; }).join('')
        + '<div class="pt-pairs">' + (list.length ? list.map(function (pr) {
          var pa = player(pr.a), pb = player(pr.b), cls = !pr.objective ? 'info' : pr.suitable ? 'good' : 'warn';
          return '<div><span class="pill ' + cls + '">' + (!pr.objective ? 'OFF-AIM' : pr.suitable ? 'SUITS' : 'STYLE') + '</span> ' + esc(D.IP_ROLES[pa.ipRole].abbr) + ' ' + esc(pa.name) + ' + ' + esc(D.IP_ROLES[pb.ipRole].abbr) + ' ' + esc(pb.name) + ' <span class="note">· ' + esc(pr.label.toLowerCase()) + '</span></div>';
        }).join('') : '<span class="note">No partnerships here.</span>') + '</div></div>';
    });
    h += '</div><p class="note" style="margin-top:8px">SUITS: serves the zone\'s aim and suits your style. STYLE: serves the aim but not your playing style. OFF-AIM: does not serve the zone\'s aim.</p></div>';

    // Responsibilities
    var RR = a.responsibilities[ui.respTab];
    h += '<div class="panel span6"><div class="panel-title">Positional responsibilities <span class="subtabs"><button type="button" data-resp="ip" class="' + (ui.respTab === 'ip' ? 'on' : '') + '">In possession</button><button type="button" data-resp="oop" class="' + (ui.respTab === 'oop' ? 'on' : '') + '">Out of possession</button></span></div>'
      + '<p class="note" style="margin-bottom:8px">Prf performs (counts 1), Ctr contributes (counts ½), (a) atypically. ' + RR.met + ' of ' + RR.total + ' required jobs covered.</p>';
    RR.zones.forEach(function (z) {
      if (!z.rows.length) return;
      h += '<div class="zone-title">' + esc(z.label) + '</div><table><thead><tr><th>Responsibility</th><th class="n">Prf (a)</th><th class="n">Ctr (a)</th><th class="n">Need</th><th class="n"></th></tr></thead><tbody>'
        + z.rows.map(function (r) {
          var aP = r.who.filter(function (w) { return w.lvl === 'P' && w.atypical; }).length, aC = r.who.filter(function (w) { return w.lvl === 'C' && w.atypical; }).length;
          var status = !r.required ? '' : !r.ok ? '<span class="no">✗</span>' : r.caveat ? '<span class="cav">!</span>' : '<span class="ok">✓</span>';
          return '<tr><td>' + esc(r.label) + '<div class="note">' + r.who.map(function (w) { return esc(player(w.id).name) + (w.lvl === 'C' ? ' (c)' : '') + (w.atypical ? ' (a)' : ''); }).join(', ') + '</div></td><td class="n">' + r.P + ' (' + (aP || '–') + ')</td><td class="n">' + r.C + ' (' + (aC || '–') + ')</td><td class="n">' + (r.required ? r.need : '<span class="opt">–</span>') + '</td><td class="n">' + status + '</td></tr>';
        }).join('') + '</tbody></table>';
    });
    h += '</div>';

    // Passing lanes
    var L = a.lanes, avg = (L.options.reduce(function (s, x) { return s + x.short; }, 0) / 11).toFixed(1);
    h += '<div class="panel span6"><div class="panel-title">Passing lanes · in possession <button type="button" class="text-button" data-showlanes="1">Show on pitch</button></div>'
      + simpleRow('Passing triangles', L.triangles, L.triTarget, Math.max(L.triTarget * 2, L.triangles))
      + simpleRow('Line-breaking lanes (back line to front line)', L.vertical, state.ti.passing >= 3 ? 3 : 0, Math.max(10, L.vertical))
      + '<div class="kv"><span>Average passing options per player</span><b>' + avg + '</b></div>'
      + '<div class="kv"><span>Isolated players (under 2 options)</span><b>' + (L.isolated.length ? L.isolated.map(function (id) { return esc(player(id).name); }).join(', ') : 'None') + '</b></div>'
      + '<div class="kv"><span>No forward option</span><b>' + (L.noForward.length ? L.noForward.map(function (id) { return esc(player(id).name); }).join(', ') : 'None') + '</b></div>'
      + '<p class="note" style="margin-top:8px">Measured between the spots players reach in possession, with Attacking Width applied. A lane is open within 36 m; a triangle needs three players all within 30 m of each other. The target rises as passing gets shorter.</p></div>';

    // Transition
    var maxM = Math.max(40, Math.max.apply(null, a.transition.list.map(function (x) { return x.metres; })));
    h += '<div class="panel span12"><div class="panel-title">Transition · distance between the two shapes <span class="note">average ' + a.transition.average + ' m per player</span></div>'
      + '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:0 18px">'
      + a.transition.list.map(function (x) {
        var p = player(x.id);
        return '<div class="trans-row"><span>' + p.number + '. ' + esc(p.name) + '</span><div class="bar ' + (x.metres >= 40 ? 'bad' : x.metres >= 30 ? 'warn' : 'good') + '"><i style="width:' + (x.metres / maxM * 100) + '%"></i></div><b>' + x.metres + ' m</b></div>';
      }).join('') + '</div></div>';

    $('analysis').innerHTML = h;
  }

  function render() {
    if (!player(ui.selected)) ui.selected = state.players[0].id;
    var a = E.analyse(state);
    renderSlotBar(a);
    if (ui.screen === 'shape') { renderSquad(); renderPitches(a); renderRoleCard(a); }
    else { renderVisualiser(a); renderTICentre(); renderTIOverview(); }
    renderAnalysis(a);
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

    document.addEventListener('click', function (e) {
      var t = e.target.closest('button, .sq-row, [data-player]');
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
      if (d.showlanes) { ui.screen = 'shape'; ui.view = 'ip'; ui.lanes = true; render(); $('pitches').scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
      if (d.player) {
        if (e.target.closest('select')) return;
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
    });
    document.addEventListener('input', function (e) {
      if (e.target.id === 'pl-name') {
        player(ui.selected).name = e.target.value.slice(0, 24); save();
        document.querySelectorAll('[data-player="' + ui.selected + '"] .pname').forEach(function (n) { n.textContent = player(ui.selected).name; });
      }
    });
    document.addEventListener('focusout', function (e) { if (e.target.id === 'pl-name') render(); });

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
    [$('help-open'), $('help-open-2')].forEach(function (b) { b.addEventListener('click', function () { help.showModal(); }); });
    $('help-close').addEventListener('click', function () { help.close(); });
  }

  document.addEventListener('DOMContentLoaded', function () {
    state = load();
    bind();
    render();
  });
  window.__tacticRater = { get state() { return state; }, analyse: function () { return E.analyse(state); }, ui: ui };
})();

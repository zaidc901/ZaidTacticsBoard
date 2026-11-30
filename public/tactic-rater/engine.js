/* Tactic Rater FM27 — rating engine.
 * Pure functions: state in, analysis out. No DOM.
 *
 * The structure follows the FM24-era Rate My Tactic method (forward movement scores, positional
 * responsibilities, partnerships, relative risk, transition consistency), rebuilt for FM26/FM27's
 * separate In Possession and Out of Possession roles. All numbers are this tool's own model:
 * Sports Interactive does not publish its match engine maths. */
(function (root) {
  'use strict';
  var D = root.TR_DATA;
  var S = D.SLOTS;

  var clamp = function (v, lo, hi) { return Math.max(lo, Math.min(hi, v)); };
  var round = function (v, n) { var p = Math.pow(10, n === undefined ? 2 : n); return Math.round(v * p) / p; };
  var DEF_PLAYER_NAMES = ['Keeper', 'Left back', 'Centre back', 'Centre back', 'Right back', 'Midfielder', 'Midfielder', 'Midfielder', 'Forward', 'Forward', 'Striker'];

  /* ---------- instructions ---------- */
  var INSTR = [];
  ['ip', 'oop'].forEach(function (phase) {
    D.INSTRUCTIONS[phase].forEach(function (g) { g.items.forEach(function (it) { INSTR.push({ phase: phase, group: g.group, item: it }); }); });
  });
  var INSTR_BY_ID = {};
  INSTR.forEach(function (x) { INSTR_BY_ID[x.item.id] = x.item; });
  function defaultTI() { var o = {}; INSTR.forEach(function (x) { o[x.item.id] = x.item.def; }); return o; }

  /* ---------- formations & players ---------- */
  function formation(name) { return D.FORMATIONS.filter(function (f) { return f.name === name; })[0] || null; }
  function rolesFor(phase, slotId) {
    var group = S[slotId].group, roles = phase === 'ip' ? D.IP_ROLES : D.OOP_ROLES;
    return Object.keys(roles).filter(function (id) { return roles[id].groups.indexOf(group) >= 0; });
  }
  function defaultRole(phase, slotId) { return rolesFor(phase, slotId)[0]; }
  function validRole(phase, slotId, roleId) { return rolesFor(phase, slotId).indexOf(roleId) >= 0; }
  function boxEligible(slotId) { return S[slotId].row >= 3; }

  function remap(fromSlots, toSlots) {
    var pairs = [];
    fromSlots.forEach(function (a, i) {
      toSlots.forEach(function (b, j) {
        var A = S[a], B = S[b];
        var d = (A.group === 'GK') !== (B.group === 'GK') ? 1e9 : Math.pow((A.x - B.x) * 4, 2) + Math.pow(A.row - B.row, 2);
        pairs.push([d, i, j]);
      });
    });
    pairs.sort(function (p, q) { return p[0] - q[0] || p[1] - q[1] || p[2] - q[2]; });
    var out = new Array(fromSlots.length), usedTo = {};
    pairs.forEach(function (p) {
      if (out[p[1]] !== undefined || usedTo[p[2]]) return;
      out[p[1]] = toSlots[p[2]]; usedTo[p[2]] = true;
    });
    return out;
  }

  function createState(styleId) {
    var style = D.STYLES.filter(function (s) { return s.id === styleId; })[0] || D.STYLES[0];
    var ipF = formation(style.ip), oopF = formation(style.oop);
    var oopForPlayer = remap(ipF.slots, oopF.slots);
    var ti = defaultTI();
    Object.keys(style.set).forEach(function (k) { ti[k] = style.set[k]; });
    var players = ipF.slots.map(function (slotId, i) {
      var oopSlot = oopForPlayer[i];
      var ipRole = style.ipRoles ? style.ipRoles[i] : defaultRole('ip', slotId);
      var oopRole = style.oopRoles ? style.oopRoles[oopF.slots.indexOf(oopSlot)] : defaultRole('oop', oopSlot);
      if (!validRole('ip', slotId, ipRole)) ipRole = defaultRole('ip', slotId);
      if (!validRole('oop', oopSlot, oopRole)) oopRole = defaultRole('oop', oopSlot);
      return { id: 'p' + i, name: DEF_PLAYER_NAMES[i] + ' ' + (i + 1), number: i + 1, ipSlot: slotId, oopSlot: oopSlot, ipRole: ipRole, oopRole: oopRole, box: { run: 0, target: 0 } };
    });
    return { v: 2, name: style.id === 'clean' ? 'New tactic' : style.name, style: style.id, mentality: style.mentality, ipFormation: ipF.name, oopFormation: oopF.name, players: players, ti: ti, strength: 2 };
  }

  function formationNameFor(players, key) {
    var slots = players.map(function (p) { return p[key]; }).slice().sort().join(',');
    var hit = D.FORMATIONS.filter(function (f) { return f.slots.slice().sort().join(',') === slots; })[0];
    return hit ? hit.name : 'Custom';
  }
  function fixPlayer(p, phase) {
    var key = phase === 'ip' ? 'ipSlot' : 'oopSlot', roleKey = phase === 'ip' ? 'ipRole' : 'oopRole';
    if (!validRole(phase, p[key], p[roleKey])) p[roleKey] = defaultRole(phase, p[key]);
    if (phase === 'ip' && !boxEligible(p.ipSlot)) p.box = { run: 0, target: 0 };
  }
  function setFormation(state, phase, name) {
    var f = formation(name);
    if (!f) return state;
    var key = phase === 'ip' ? 'ipSlot' : 'oopSlot';
    var mapped = remap(state.players.map(function (p) { return p[key]; }), f.slots);
    state.players.forEach(function (p, i) { p[key] = mapped[i]; fixPlayer(p, phase); });
    state[phase === 'ip' ? 'ipFormation' : 'oopFormation'] = f.name;
    return state;
  }
  function moveTo(state, phase, playerId, slotId) {
    var key = phase === 'ip' ? 'ipSlot' : 'oopSlot';
    var p = state.players.filter(function (x) { return x.id === playerId; })[0];
    if (!p || !S[slotId]) return state;
    if ((S[slotId].group === 'GK') !== (S[p[key]].group === 'GK')) return state;
    var other = state.players.filter(function (x) { return x[key] === slotId; })[0];
    if (other) { other[key] = p[key]; fixPlayer(other, phase); }
    p[key] = slotId;
    fixPlayer(p, phase);
    state[phase === 'ip' ? 'ipFormation' : 'oopFormation'] = formationNameFor(state.players, key);
    return state;
  }

  /* ---------- positions in each phase ---------- */
  function shiftOf(role, group) {
    if (typeof role.shift === 'number') return role.shift;
    return role.shift && role.shift[group] !== undefined ? role.shift[group] : 0;
  }
  function sideOfX(x) { return x < 0.45 ? 'L' : x > 0.55 ? 'R' : 'C'; }
  function ipPosition(p) {
    var sl = S[p.ipSlot], role = D.IP_ROLES[p.ipRole];
    var row = clamp(sl.row + shiftOf(role, sl.group), sl.row === 0 ? 0 : 1, 5);
    if (p.box && p.box.run === 2) row = clamp(row + 0.25, 1, 5);
    var x = sl.x;
    if (role.lane === 'in') x = sl.x < 0.5 ? Math.min(0.32, sl.x + 0.22) : sl.x > 0.5 ? Math.max(0.68, sl.x - 0.22) : 0.5;
    if (role.lane === 'drift') x = sl.x < 0.5 ? 0.14 : sl.x > 0.5 ? 0.86 : 0.5;
    return { row: row, x: x, side: sideOfX(sl.x), flank: x <= 0.2 || x >= 0.8 };
  }
  function oopPosition(p) {
    var sl = S[p.oopSlot], role = D.OOP_ROLES[p.oopRole];
    var row = clamp(sl.row - (role.drop || 0), sl.row === 0 ? 0 : 0.75, 5);
    var x = sl.x;
    if (p.oopRole === 'ddm') x = 0.5;
    if (p.oopRole === 'tw' || p.oopRole === 'twm') x = sl.x < 0.5 ? 0.12 : 0.88;
    if (p.oopRole === 'soam' || p.oopRole === 'socf') x = sl.x <= 0.5 ? 0.25 : 0.75;
    return { row: row, x: x, side: sideOfX(sl.x), flank: x <= 0.2 || x >= 0.8 };
  }
  function zoneOf(pos) {
    if (pos.flank) return pos.side === 'L' ? 'left' : 'right';
    if (pos.row < 1.75) return 'cd';
    if (pos.row < 3.75) return 'cm';
    return 'ca';
  }
  function slotZone(slotId) {
    var sl = S[slotId];
    if (sl.side !== 'C' && sl.x !== 0.3 && sl.x !== 0.7) return sl.side === 'L' ? 'left' : 'right';
    return sl.row <= 1 ? 'cd' : sl.row <= 3 ? 'cm' : 'ca';
  }
  function resolveZone(ref, pos) {
    if (ref === 'own') return [zoneOf(pos)];
    if (ref === 'flank') return pos.side === 'L' ? ['left'] : pos.side === 'R' ? ['right'] : ['left', 'right'];
    return [ref];
  }

  /* ---------- forward movement (in possession) ---------- */
  function playerForward(p, pos, state) {
    var role = D.IP_ROLES[p.ipRole];
    if (S[p.ipSlot].group === 'GK') return { pen: 0, sol: 0, sup: 0 };
    var r = pos.row;
    var pen = clamp(r - 2, 0, 3), sol = clamp(4 - r, 0, 3), sup = clamp(3 - Math.abs(r - 3), 0, 3);
    pen += role.pen || 0; sol += role.sol || 0; sup += role.sup || 0;
    var m = state.mentality - 3;
    if (r >= 2.5) pen += 0.15 * m;
    if (r <= 3) sol -= 0.15 * m;
    var ti = state.ti;
    if (ti.runs === 2 && pos.flank && S[p.ipSlot].row <= 2) { pen += 0.25; sol -= 0.25; }
    if (ti.transition === 0 && r >= 4) pen += 0.25;
    if (ti.transition === 2 && r <= 3) sup += 0.25;
    if (ti.freedom === 2 && (role.move === 'roam' || role.move === 'run')) { pen += 0.25; sol -= 0.25; }
    if (p.box && p.box.run === 1) { pen += 0.25; sup += 0.25; }
    if (p.box && p.box.run === 2) { pen += 0.5; sup -= 0.25; }
    return { pen: clamp(pen, 0, 4), sol: clamp(sol, 0, 4), sup: clamp(sup, 0, 4) };
  }
  function weightFor(pos, side) {
    if (!side || pos.side !== side) return 1;
    return pos.flank ? 2 : 1.5;
  }
  // Colour band of a score against its target, in half-point steps (as Rate My Tactic did).
  function band(score, target) {
    var d = score - target, steps = [[0, 'bad'], [0.5, 'low'], [1, 'lowmod'], [1.5, 'moderate'], [2, 'modhigh'], [2.5, 'high']];
    for (var i = 0; i < steps.length; i++) if (d < steps[i][0]) return steps[i][1];
    return 'vhigh';
  }

  /* ---------- responsibilities ---------- */
  var ZONES = { ca: 'Central attack', cm: 'Central midfield', left: 'Left flank', right: 'Right flank', cd: 'Central defence' };
  var IN_ZONE = { ca: 'in central attack', cm: 'in central midfield', left: 'on the left flank', right: 'on the right flank', cd: 'in central defence' };
  var IP_RESP = { score: 'Taking chances', create: 'Creating chances', stretch: 'Stretching play', support: 'Providing attacking support', safe: 'Playing safe', rest: 'Providing defensive cover' };
  var OOP_RESP = { press: 'Applying defensive pressure', screen: 'Screening central space', track: 'Tracking runners', cover: 'Covering behind the line', outlet: 'Staying high as an outlet' };

  function ipRules() {
    return {
      ca: { score: 1, create: 1, stretch: 1 },
      cm: { safe: 1, create: 1, support: 1, rest: 1 },
      left: { stretch: 1, create: 1, support: 1 },
      right: { stretch: 1, create: 1, support: 1 },
      cd: { rest: 2, safe: 1 },
    };
  }
  function oopRules(state) {
    var loe = state.ti.loe, high = state.ti.dline >= 2;
    var r = { ca: {}, cm: { screen: 1 }, left: { track: 1 }, right: { track: 1 }, cd: { screen: 1.5 } };
    if (loe >= 1) { r.ca.press = 1; r.cm.press = 1; }
    if (loe === 2) { r.left.press = 0.5; r.right.press = 0.5; }
    if (high) r.cd.cover = 1;
    if (state.ti.transition === 0 && loe < 2) r.ca.outlet = 1;
    return r;
  }

  function countResponsibilities(state, phase, positions) {
    var roles = phase === 'ip' ? D.IP_ROLES : D.OOP_ROLES, key = phase === 'ip' ? 'ipRole' : 'oopRole', slotKey = phase === 'ip' ? 'ipSlot' : 'oopSlot';
    var tally = {};
    Object.keys(ZONES).forEach(function (z) { tally[z] = {}; });
    state.players.forEach(function (p, i) {
      var role = roles[p[key]], home = slotZone(p[slotKey]);
      (role.resp || []).forEach(function (rr) {
        resolveZone(rr[0], positions[i]).forEach(function (z, _, arr) {
          var t = tally[z][rr[1]] = tally[z][rr[1]] || { P: 0, C: 0, who: [] };
          var lvl = arr.length > 1 ? 'C' : rr[2];
          t[lvl] += 1;
          // Atypical: the role does this job unusually. Vacates: the player starts in this zone but the role takes them out of it.
          t.who.push({ id: p.id, lvl: lvl, atypical: rr[3] === 'a', vacates: home === z && zoneOf(positions[i]) !== z && rr[0] !== 'flank' });
        });
      });
    });
    var rules = phase === 'ip' ? ipRules(state) : oopRules(state);
    var labels = phase === 'ip' ? IP_RESP : OOP_RESP;
    var out = [], met = 0, total = 0;
    Object.keys(ZONES).forEach(function (z) {
      var rows = [];
      Object.keys(labels).filter(function (k) { return (rules[z] && rules[z][k]) || tally[z][k]; }).forEach(function (k) {
        var t = tally[z][k] || { P: 0, C: 0, who: [] }, rule = rules[z] && rules[z][k];
        var have = t.P + 0.5 * t.C, ok = !rule || have >= rule;
        // Discount atypical performers: if the job is only met thanks to them, flag a caveat.
        var typical = t.who.reduce(function (s, w) { return s + (w.atypical ? 0 : w.lvl === 'P' ? 1 : 0.5); }, 0);
        var caveat = ok && rule && typical < rule ? t.who.filter(function (w) { return w.atypical; }).length : 0;
        if (rule) { total++; if (ok) met++; }
        rows.push({ key: k, label: labels[k], P: t.P, C: t.C, have: have, who: t.who, required: !!rule, need: rule || 0, ok: ok, caveat: caveat });
      });
      out.push({ zone: z, label: ZONES[z], rows: rows });
    });
    return { zones: out, met: met, total: total };
  }

  /* ---------- partnerships (in possession) ---------- */
  // Types follow Rate My Tactic's vocabulary: direct (vertical), overlapping (around each other on a flank), interchanging (roaming).
  var PT = {
    lowRiskDirect: 'Low-risk direct', mediumRiskDirect: 'Medium-risk direct', highRiskDirect: 'High-risk direct',
    overloadingDirect: 'Overloading direct', mediumRiskOverlapping: 'Medium-risk overlapping', highRiskOverlapping: 'High-risk overlapping',
    balancedInterchanging: 'Balanced interchanging', overloadingInterchanging: 'Overloading interchanging',
  };
  var FORWARD = ['run', 'overlap', 'inside', 'roam'];
  function classifyPair(A, B, ra, rb, zone) {
    var fa = FORWARD.indexOf(ra.move) >= 0, fb = FORWARD.indexOf(rb.move) >= 0, movers = (fa ? 1 : 0) + (fb ? 1 : 0);
    var flank = zone === 'left' || zone === 'right';
    var m = [ra.move, rb.move].sort().join('+');
    if (ra.move === 'roam' || rb.move === 'roam') return ra.move === rb.move ? 'overloadingInterchanging' : 'balancedInterchanging';
    if (flank) {
      if (m === 'inside+overlap' || m === 'drop+overlap' || m === 'hold+overlap') return movers === 2 ? 'highRiskOverlapping' : 'mediumRiskOverlapping';
      if (m === 'inside+inside' || m === 'overlap+overlap' || (ra.lane === 'wide' && rb.lane === 'wide' && movers === 2)) return 'overloadingDirect';
    }
    if (m === 'drop+drop' || (m === 'run+run' && Math.abs(A.row - B.row) < 0.75)) return 'overloadingDirect';
    if (m === 'inside+overlap') return 'mediumRiskOverlapping';
    return ['lowRiskDirect', 'mediumRiskDirect', 'highRiskDirect'][movers];
  }
  // Which partnership types are suitable for the playing style (mentality bucket x passing bucket).
  function suitable(type, zone, core, att) {
    var overlap = function () { return core !== -1 || att === -1; };
    if (zone === 'ca') {
      if (type === 'mediumRiskDirect') return core !== 1 || att === 1;
      if (type === 'mediumRiskOverlapping' || type === 'highRiskOverlapping') return overlap();
      if (type === 'lowRiskDirect' || type === 'overloadingDirect') return false;
      return true;
    }
    if (zone === 'cm') {
      if (type === 'mediumRiskOverlapping' || type === 'highRiskOverlapping') return overlap();
      return type !== 'overloadingDirect' && type !== 'overloadingInterchanging';
    }
    if (type === 'mediumRiskOverlapping' || type === 'highRiskOverlapping') return overlap();
    return type !== 'lowRiskDirect' && type !== 'overloadingDirect';
  }
  // Each zone's objective: central attack and flanks penetrate space, central midfield retains solidity.
  function servesObjective(type, zone) {
    if (zone === 'cm') return type === 'lowRiskDirect' || type === 'mediumRiskDirect' || type === 'balancedInterchanging' || type === 'mediumRiskOverlapping';
    return type !== 'lowRiskDirect' && type !== 'overloadingDirect' && type !== 'overloadingInterchanging';
  }
  function partnerships(state, ipPos, styleKey) {
    var byZone = { ca: [], cm: [], left: [], right: [] };
    state.players.forEach(function (p, i) {
      if (S[p.ipSlot].group === 'GK') return;
      var pos = ipPos[i], role = D.IP_ROLES[p.ipRole], z = zoneOf(pos), slotSide = S[p.ipSlot].side;
      if (z !== 'cd') byZone[z].push(i);
      if (!pos.flank && slotSide !== 'C' && pos.row >= 1.5 && role.lane === 'in') byZone[slotSide === 'L' ? 'left' : 'right'].push(i);
    });
    var out = {};
    Object.keys(byZone).forEach(function (z) {
      var ids = byZone[z], list = [];
      for (var a = 0; a < ids.length; a++) for (var b = a + 1; b < ids.length; b++) {
        var pa = state.players[ids[a]], pb = state.players[ids[b]], A = ipPos[ids[a]], B = ipPos[ids[b]];
        if (Math.abs(A.row - B.row) > 2) continue;
        if ((z === 'ca' || z === 'cm') && Math.abs(A.x - B.x) > 0.45) continue;
        var type = classifyPair(A, B, D.IP_ROLES[pa.ipRole], D.IP_ROLES[pb.ipRole], z);
        list.push({ a: pa.id, b: pb.id, zone: z, type: type, label: PT[type], objective: servesObjective(type, z), suitable: suitable(type, z, styleKey.core, styleKey.att) });
      }
      out[z] = list;
    });
    return out;
  }

  /* ---------- out of possession shape ---------- */
  function oopScores(state, oopPos) {
    var press = 0, block = 0, counter = 0, track = { L: 0, R: 0 }, outlets = 0;
    state.players.forEach(function (p, i) {
      if (S[p.oopSlot].group === 'GK') return;
      var role = D.OOP_ROLES[p.oopRole], pos = oopPos[i], r = pos.row;
      press += role.press * (r >= 3 ? 1 : r >= 2 ? 0.75 : 0.5);
      if (role.outlet) { outlets++; counter += 1.5; }
      else {
        block += clamp(4 - r, 0, 3) + (role.press === 0 ? 0.25 : 0);
        if (r >= 4) counter += 0.5;
      }
      (role.resp || []).forEach(function (rr) {
        if (rr[1] !== 'track') return;
        resolveZone(rr[0], pos).forEach(function (z, _, arr) {
          var v = arr.length > 1 ? 0.5 : rr[2] === 'P' ? 1 : 0.5;
          if (z === 'left') track.L += v;
          if (z === 'right') track.R += v;
        });
      });
    });
    var ti = state.ti;
    press += (ti.trigger - 1) * 1.5 + (ti.loe - 1) * 1.5 + (ti.tackling === 2 ? 0.5 : 0);
    var targets = {
      press: [3, 6, 9][ti.loe],
      block: [17, 15, 13][ti.loe],
      counter: ti.transition === 0 && ti.loe < 2 ? 2.5 : ti.transition === 1 ? 1 : 0,
    };
    return { press: round(press), block: round(block), counter: round(counter), outlets: outlets, track: { L: round(track.L), R: round(track.R) }, targets: targets };
  }

  /* ---------- transition ---------- */
  var M_PER_ROW = 17, PITCH_W = 68;
  function transitions(state, ipPos, oopPos) {
    var list = state.players.map(function (p, i) {
      var a = ipPos[i], b = oopPos[i];
      var dy = (a.row - b.row) * M_PER_ROW, dx = (a.x - b.x) * PITCH_W;
      return { id: p.id, metres: Math.round(Math.sqrt(dx * dx + dy * dy)), back: Math.round(dy) };
    });
    var total = list.reduce(function (s, x) { return s + x.metres; }, 0);
    return { list: list, total: total, average: Math.round(total / 10), long: list.filter(function (x) { return x.metres >= 30; }) };
  }

  /* ---------- passing lanes (in possession shape) ---------- */
  var WIDTH_SCALE = [0.8, 0.9, 1, 1.08, 1.15];
  function metres(pos, state, isGK) {
    var s = isGK ? 1 : WIDTH_SCALE[state.ti.width];
    // A team in possession is compact: about 12 m between lines rather than the 17 m used for recovery runs.
    return { x: 34 + (pos.x - 0.5) * PITCH_W * s, y: 5 + pos.row * 12 };
  }
  function passingLanes(state, ipPos) {
    var pts = state.players.map(function (p, i) { return metres(ipPos[i], state, S[p.ipSlot].group === 'GK'); });
    var lanes = [], opts = state.players.map(function () { return { short: 0, forward: 0 }; });
    var near = {};
    for (var a = 0; a < 11; a++) for (var b = a + 1; b < 11; b++) {
      var dx = pts[a].x - pts[b].x, dy = pts[a].y - pts[b].y, d = Math.sqrt(dx * dx + dy * dy);
      if (d > 36) continue;
      var kind = d <= 22 ? 'short' : 'long';
      lanes.push({ a: state.players[a].id, b: state.players[b].id, metres: Math.round(d), kind: kind });
      near[a + ',' + b] = d <= 30;
      opts[a].short++; opts[b].short++;
      if (pts[b].y - pts[a].y >= 8) opts[a].forward++;
      if (pts[a].y - pts[b].y >= 8) opts[b].forward++;
    }
    var tri = 0;
    for (var i = 0; i < 11; i++) for (var j = i + 1; j < 11; j++) for (var k = j + 1; k < 11; k++) {
      if (near[i + ',' + j] && near[i + ',' + k] && near[j + ',' + k]) tri++;
    }
    var isolated = [], noForward = [];
    state.players.forEach(function (p, i) {
      if (S[p.ipSlot].group === 'GK') return;
      if (opts[i].short < 2) isolated.push(p.id);
      if (ipPos[i].row < 4.5 && opts[i].forward === 0) noForward.push(p.id);
    });
    // Line-breaking lanes: from the defence or holding midfield straight into the attacking line.
    var vertical = 0;
    state.players.forEach(function (p, i) {
      if (ipPos[i].row > 2.25) return;
      state.players.forEach(function (q, j) {
        if (ipPos[j].row < 4) return;
        var dx = pts[i].x - pts[j].x, dy = pts[j].y - pts[i].y;
        if (Math.sqrt(dx * dx + dy * dy) <= 55 && dy >= 22) vertical++;
      });
    });
    var triTarget = [12, 10, 8, 6, 5][state.ti.passing];
    return { lanes: lanes, options: opts, triangles: tri, triTarget: triTarget, isolated: isolated, noForward: noForward, vertical: vertical, points: pts };
  }

  /* ---------- risk ---------- */
  function riskProfile(state) {
    var b = { ip: { high: 0, low: 0, items: [] }, oop: { high: 0, low: 0, items: [] } };
    INSTR.forEach(function (x) {
      var v = state.ti[x.item.id], r = x.item.risk && x.item.risk[v];
      if (!r) return;
      b[x.phase].high += r[0]; b[x.phase].low += r[1];
      if (r[0] || r[1]) b[x.phase].items.push({ name: x.item.name, value: x.item.options[v], net: r[0] - r[1] });
    });
    var m = state.mentality - 3;
    if (m > 0) { b.ip.high += m; b.oop.high += Math.ceil(m / 2); }
    if (m < 0) { b.ip.low += -m; b.oop.low += Math.ceil(-m / 2); }
    state.players.forEach(function (p) {
      var ri = D.IP_ROLES[p.ipRole].risk || 0, ro = D.OOP_ROLES[p.oopRole].risk || 0;
      if (D.OOP_ROLES[p.oopRole].outlet) ro += 1;
      if (ri > 0) b.ip.high += ri * 0.5; else b.ip.low += -ri * 0.5;
      if (ro > 0) b.oop.high += ro * 0.5; else b.oop.low += -ro * 0.5;
    });
    var ipNet = round(b.ip.high - b.ip.low, 1), oopNet = round(b.oop.high - b.oop.low, 1), total = round(ipNet + oopNet, 1);
    var bands = [[-16, 0], [-12, 4], [-8, 8], [-4, 12], [0, 16]];
    var bandR = bands[state.strength];
    return { ip: ipNet, oop: oopNet, total: total, band: bandR, within: total >= bandR[0] && total <= bandR[1], breakdown: b };
  }

  /* ---------- intensity & complexity ---------- */
  function intensity(state, trans) {
    var v = 0;
    INSTR.forEach(function (x) { if (x.item.stam) v += x.item.stam[state.ti[x.item.id]] || 0; });
    state.players.forEach(function (p) {
      v += (D.IP_ROLES[p.ipRole].stamina || 0) + (D.OOP_ROLES[p.oopRole].stamina || 0);
      if (D.OOP_ROLES[p.oopRole].press === 2) v += 0.5;
      if (D.IP_ROLES[p.ipRole].shift >= 2) v += 0.5;
    });
    v += trans.average / 12;
    return { value: round(v, 1), label: v < 2 ? 'Low' : v < 4.5 ? 'Medium' : v < 7 ? 'High' : 'Very High' };
  }
  // FM27's Tactical Complexity measures the volume of team and player instructions.
  function complexity(state) {
    var v = 0;
    INSTR.forEach(function (x) { if (state.ti[x.item.id] !== x.item.def) v += 1; });
    state.players.forEach(function (p) {
      var ri = D.IP_ROLES[p.ipRole], ro = D.OOP_ROLES[p.oopRole];
      if (p.ipRole !== defaultRole('ip', p.ipSlot)) v += 0.4;
      if (p.oopRole !== defaultRole('oop', p.oopSlot)) v += 0.3;
      var sh = typeof ri.shift === 'number' ? ri.shift : 1;
      if (Math.abs(sh) >= 1 || ri.lane === 'in') v += 0.4;
      if (ro.outlet) v += 0.2;
      if (p.box) v += (p.box.run ? 0.5 : 0) + (p.box.target ? 0.5 : 0);
    });
    if (state.ipFormation !== state.oopFormation) v += 1.5;
    return { value: round(v, 1), label: v < 6 ? 'Low' : v < 11 ? 'Average' : v < 16 ? 'High' : 'Very High' };
  }

  /* ---------- style ---------- */
  function styleKeyOf(state) {
    return {
      core: state.mentality < 3 ? -1 : state.mentality > 3 ? 1 : 0,
      att: state.ti.passing <= 1 ? -1 : state.ti.passing >= 3 ? 1 : 0,
      def: (state.ti.loe - 1) + (state.ti.trigger - 1) >= 1 ? 1 : (state.ti.loe - 1) + (state.ti.trigger - 1) <= -1 ? -1 : 0,
    };
  }
  var STYLE_NOUNS = {
    '-1,-1': 'Controlled Defending', '-1,0': 'Compact Defending', '-1,1': 'Long-Ball Defending',
    '0,-1': 'Possession Football', '0,0': 'Balanced Football', '0,1': 'Direct Football',
    '1,-1': 'Attacking Possession', '1,0': 'Front-Foot Football', '1,1': 'Vertical Attacking',
  };
  function styleName(state) {
    var k = styleKeyOf(state);
    var name = (k.def === 1 ? 'High-Pressing ' : k.def === -1 ? 'Deep-Block ' : '') + STYLE_NOUNS[k.core + ',' + k.att];
    var best = null, bestD = Infinity, def0 = defaultTI();
    D.STYLES.forEach(function (s) {
      if (s.id === 'clean') return;
      var d = Math.abs(s.mentality - state.mentality) * 1.5;
      Object.keys(def0).forEach(function (key) {
        var want = s.set[key] !== undefined ? s.set[key] : def0[key];
        d += Math.abs(want - state.ti[key]) * (s.set[key] !== undefined ? 1 : 0.4);
      });
      if (d < bestD) { bestD = d; best = s; }
    });
    return { name: name, key: k, label: D.MENTALITIES[state.mentality] + ' · ' + (k.att === -1 ? 'Short passing' : k.att === 1 ? 'Direct' : 'Mixed passing') + ' · ' + ['Low block', 'Mid block', 'High press'][state.ti.loe], closest: best ? best.name : '—' };
  }

  /* ---------- feedback ---------- */
  function feedback(state, ctx) {
    var ti = state.ti, out = [];
    var add = function (sev, area, kind, text) { out.push({ sev: sev, area: area, kind: kind, text: text }); };
    var nm = function (id) { return state.players.filter(function (p) { return p.id === id; })[0].name; };
    var has = function (phase, ids) { var key = phase === 'ip' ? 'ipRole' : 'oopRole'; return state.players.filter(function (p) { return ids.indexOf(p[key]) >= 0; }); };
    var gk = state.players.filter(function (p) { return S[p.ipSlot].group === 'GK'; })[0];
    var fm = ctx.fm, effects = { penetration: 'penetrate space in the final third', solidity: 'stay solid when the ball is lost', support: 'give the ball carrier enough support' };

    // 1. Forward movement scores.
    Object.keys(fm).forEach(function (k) {
      var f = fm[k], cap = k.charAt(0).toUpperCase() + k.slice(1);
      if (f.score < f.target) add('bad', 'Forward movement', 'forward', cap + ' score is low (' + f.score + '), so the team will struggle to ' + effects[k] + '. Aim for at least ' + f.target + '.');
      if (f.left < f.sideTargetL * 0.92) add('warn', 'Forward movement', 'forward', cap + ' is low on the left (' + f.left + '). It may be hard to ' + effects[k] + ' on that side. Aim for about ' + f.sideTargetL + '.');
      if (f.right < f.sideTargetR * 0.92) add('warn', 'Forward movement', 'forward', cap + ' is low on the right (' + f.right + '). It may be hard to ' + effects[k] + ' on that side. Aim for about ' + f.sideTargetR + '.');
    });

    // 2. Positional responsibilities (both phases), with caveats.
    [['ip', 'In possession'], ['oop', 'Out of possession']].forEach(function (ph) {
      ctx.resp[ph[0]].zones.forEach(function (z) {
        z.rows.forEach(function (r) {
          if (r.required && !r.ok) add('bad', ph[1], 'responsibility', 'Not enough players are ' + r.label.toLowerCase() + ' ' + IN_ZONE[z.zone] + ' (' + r.have + ' of ' + r.need + ').');
          else if (r.caveat) add('warn', ph[1], 'responsibility', 'Enough players are ' + r.label.toLowerCase() + ' ' + IN_ZONE[z.zone] + ', but ' + r.caveat + (r.caveat === 1 ? ' does' : ' do') + ' so atypically. A role made for the job would be more reliable.');
        });
      });
    });

    // 3. Partnerships: missing for the zone objective, or none suited to the style.
    var objName = { ca: 'penetrating space', cm: 'retaining solidity', left: 'penetrating space', right: 'penetrating space' };
    Object.keys(ctx.parts).forEach(function (z) {
      var list = ctx.parts[z], onObj = list.filter(function (p) { return p.objective; });
      if (!onObj.length) add('warn', 'Partnerships', 'partnership', 'No forward movement partnerships ' + IN_ZONE[z] + ' focus on ' + objName[z] + '.');
      else if (!onObj.some(function (p) { return p.suitable; })) add('warn', 'Partnerships', 'partnership', onObj.length + (onObj.length > 1 ? ' partnerships ' : ' partnership ') + IN_ZONE[z] + (onObj.length > 1 ? ' focus on ' : ' focuses on ') + objName[z] + ', but none suit a ' + ctx.style.name.toLowerCase() + ' style.');
      list.filter(function (p) { return p.type === 'overloadingDirect' || p.type === 'overloadingInterchanging'; }).forEach(function (p) {
        add('info', 'Partnerships', 'partnership', nm(p.a) + ' and ' + nm(p.b) + ' want the same space ' + IN_ZONE[z] + ' (' + p.label.toLowerCase() + ').');
      });
    });
    // Supporting runs and progress-through need an effective flank partnership on that side.
    var flankOK = function (z) { return (ctx.parts[z] || []).some(function (p) { return p.objective && /Overlapping|Direct/.test(p.label) && p.type !== 'overloadingDirect'; }); };
    if (ti.runs === 2) ['left', 'right'].forEach(function (z) { if (!flankOK(z)) add('warn', 'Instructions', 'overlap', 'Supporting Runs is set to Both Flanks, but there is no effective overlapping or direct partnership ' + IN_ZONE[z] + '.'); });
    if (ti.runs === 1 && !flankOK('left') && !flankOK('right')) add('warn', 'Instructions', 'overlap', 'Supporting Runs is set to One Flank, but neither flank has an effective partnership.');
    if (ti.through !== 1) { var zz = ti.through === 0 ? 'left' : 'right'; if (!flankOK(zz)) add('warn', 'Instructions', 'overlap', 'Progress Through ' + (ti.through === 0 ? 'Left' : 'Right') + ' focuses play on a flank with no partnership that can break through.'); }

    // 4. Tactical risk balance within each phase.
    var bd = ctx.risk.breakdown;
    if (bd.ip.high >= bd.ip.low + 6) add('warn', 'Risk', 'risk', 'In possession there are many more high-risk than low-risk settings. The team may find it hard to keep the ball.');
    if (bd.ip.low >= bd.ip.high + 6) add('warn', 'Risk', 'risk', 'In possession there are many more low-risk than high-risk settings. The team may find it hard to create and penetrate space.');
    if (bd.oop.high >= bd.oop.low + 6) add('warn', 'Risk', 'risk', 'Out of possession there are many more high-risk than low-risk settings. The team may leave space and give away fouls.');
    if (bd.oop.low >= bd.oop.high + 6) add('warn', 'Risk', 'risk', 'Out of possession there are many more low-risk than high-risk settings. The team may find it hard to win the ball back.');
    if (!ctx.risk.within) add('warn', 'Risk', 'risk', 'Overall risk (' + ctx.risk.total + ') is ' + (ctx.risk.total > ctx.risk.band[1] ? 'higher' : 'lower') + ' than suits a side that is ' + D.STRENGTH[state.strength].toLowerCase() + ' (' + ctx.risk.band[0] + ' to ' + ctx.risk.band[1] + ').');

    // 5. Transition consistency.
    var all = [].concat.apply([], Object.keys(ctx.parts).map(function (z) { return ctx.parts[z]; }));
    var nDirect = all.filter(function (p) { return /Direct/.test(p.label); }).length, nOver = all.filter(function (p) { return /overlapping/i.test(p.label); }).length;
    if (ti.transition === 0 && nOver > nDirect) add('warn', 'Transition', 'transition', 'Counter-Attack is set, but most partnerships are overlapping. Overlaps take time to develop and can slow the break.');
    if (ti.transition === 2 && nDirect > nOver + 3) add('info', 'Transition', 'transition', 'Patient Build-Up with mostly direct partnerships gives away some of the advantage of quick vertical movement.');
    if (ti.transition === 0 && ctx.risk.ip < -3) add('warn', 'Transition', 'transition', 'Counter-Attack is set despite a low level of attacking risk. Slow, safe settings will hinder quick counters.');
    if (ti.dtransition === 2 && ctx.risk.oop < -3) add('warn', 'Transition', 'transition', 'Counter-Press is set despite a low level of defensive risk. A cautious block makes winning the ball back quickly harder.');
    if (ti.dtransition === 0 && ctx.risk.oop > 4) add('info', 'Transition', 'transition', 'Regroup with a high level of defensive risk: the team drops off at the moment it could win the ball back quickly.');
    if (ti.dtransition === 2 && ti.loe === 0) add('warn', 'Transition', 'transition', 'Counter-Press with a Low Block: the team presses for a few seconds, then has a long way to retreat.');
    if (ti.dtransition === 0 && ti.loe === 2) add('warn', 'Transition', 'transition', 'Regroup with a High Press: the team drops off after losing the ball, then must climb back up to press.');
    if (ti.transition === 0 && ti.loe < 2 && ctx.oop.outlets === 0 && ctx.oop.counter < 2) add('warn', 'Transition', 'transition', 'Counter-Attack is set, but nobody stays high when you defend. Give a forward an outlet role.');
    if (ti.transition === 2 && ctx.oop.outlets >= 2) add('info', 'Transition', 'transition', 'Patient Build-Up with two or more outlets: they will often wait for support instead of breaking.');

    // 6. Out of possession shape.
    var o = ctx.oop, loeName = ['low block', 'mid block', 'high press'][ti.loe];
    if (o.press < o.targets.press) add('warn', 'Out of possession', 'shape', 'Pressing (' + o.press + ') is light for a ' + loeName + '. Aim for ' + o.targets.press + '+, through pressing roles or Trigger Press.');
    if (ti.loe === 0 && o.press > 9) add('warn', 'Out of possession', 'shape', 'Several players press aggressively inside a low block and will be pulled out of the shape.');
    if (o.block < o.targets.block) add('bad', 'Out of possession', 'shape', 'Too few bodies behind the ball (' + o.block + '). A ' + loeName + ' needs about ' + o.targets.block + '.');
    if (o.targets.counter && o.counter < o.targets.counter) add('warn', 'Transition', 'shape', 'Little counter-attacking threat (' + o.counter + ') for the Attacking Transition you set.');
    if (o.outlets >= 3) add('bad', 'Out of possession', 'shape', o.outlets + ' players stay high without the ball. The block is too thin to defend in.');

    // 7. Instruction and role clashes (unsuitable instructions).
    if (ti.loe === 2 && ti.dline === 0) add('bad', 'Instructions', 'clash', 'High Press with a Deeper defensive line stretches the team vertically. Raise the line or drop the engagement.');
    if (ti.loe === 0 && ti.dline >= 2) add('bad', 'Instructions', 'clash', 'A Low Block with a high defensive line leaves space both behind and in front of the back line.');
    if (ti.dlbehaviour === 2 && ti.dline === 0) add('warn', 'Instructions', 'clash', 'Offside Trap works best with a standard or higher line. Deep lines rarely catch anyone offside.');
    if (ti.dline >= 2 && gk && gk.oopRole === 'lhk') add('bad', 'Instructions', 'clash', 'A Line-Holding Keeper behind a high line leaves the space behind uncovered. A Sweeper Keeper suits a high line.');
    if (ti.dline === 0 && gk && gk.oopRole === 'sk') add('info', 'Instructions', 'clash', 'A Sweeper Keeper has little to sweep behind a deep line.');
    if ((ti.buildup === 0 || ti.goalkicks === 0) && gk && gk.ipRole === 'nngk') add('bad', 'Instructions', 'clash', 'Playing out from the back clashes with a No-Nonsense Goalkeeper. Use a Goalkeeper or Ball-Playing Goalkeeper.');
    if (ti.buildup === 0 && has('ip', ['nncb']).length >= 2) add('warn', 'Instructions', 'clash', 'Two No-Nonsense Centre-Backs will not play through a press.');
    if (ti.passing <= 1 && (ti.goalkicks === 2 || ti.buildup === 2)) add('warn', 'Instructions', 'clash', 'Short passing with long goal kicks or a direct build-up sends mixed messages.');
    if (ti.reception === 1 && ti.passing >= 3) add('warn', 'Instructions', 'clash', 'Pass to Feet with direct passing is contradictory: direct balls are usually played into space.');
    if (ti.reception === 2 && fm.penetration.score < fm.penetration.target) add('warn', 'Instructions', 'clash', 'Pass into Space needs runners, but few players get forward.');
    if (ti.crossing === 2 && !has('ip', ['tf', 'cf', 'po']).length) add('warn', 'Instructions', 'clash', 'High Crosses without a Target Forward, Centre Forward or Poacher to aim at.');
    var widePlayers = has('ip', ['w', 'wb', 'awb', 'wf', 'wm', 'wcm', 'fb', 'chf', 'chm']).length;
    if (ti.width >= 3 && widePlayers < 2) add('warn', 'Instructions', 'clash', 'Wider attacking width, but almost nobody stays wide. Width comes from roles first.');
    if (ti.width === 0 && has('ip', ['w', 'wf', 'awb']).length >= 2) add('info', 'Instructions', 'clash', 'Much Narrower width pulls your wide players in. Inside roles fit a narrow plan better.');
    var expressive = has('ip', ['fr', 'mp', 'pw', 'ap', 'bgk', 'bpcb', 'dlp', 'pwb', 'acb']).length;
    if (ti.freedom === 0 && expressive >= 4) add('warn', 'Instructions', 'clash', 'More Disciplined, but ' + expressive + ' players have expressive roles.');
    if (ti.timewasting === 2 && state.mentality >= 5) add('warn', 'Instructions', 'clash', 'Time Wasting with an attacking mentality pulls in opposite directions.');
    if (ti.preventShort === 1 && ti.loe !== 2) add('info', 'Instructions', 'clash', 'Prevent Short GK Distribution only takes effect in the High Press phase.');
    if (ti.pressTrap === 1 && ti.loe === 0) add('info', 'Instructions', 'clash', 'Pressing Trap applies to the High Press and Mid Block; it does little in a low block.');
    var cmAny = state.players.filter(function (p, i) { return zoneOf(ctx.ipPos[i]) === 'cm'; });
    if (cmAny.length >= 2 && !cmAny.some(function (p) { return ['hold', 'drop'].indexOf(D.IP_ROLES[p.ipRole].move) >= 0; })) add('bad', 'In possession', 'clash', 'Nobody holds in central midfield. A turnover leaves the space in front of the defence open.');
    ['L', 'R'].forEach(function (side) {
      var name = side === 'L' ? 'left' : 'right';
      var fwdDef = state.players.filter(function (p) { return S[p.ipSlot].side === side && S[p.ipSlot].row <= 2 && ['wb', 'awb'].indexOf(p.ipRole) >= 0; });
      var outletWide = state.players.filter(function (p) { return S[p.oopSlot].side === side && D.OOP_ROLES[p.oopRole].outlet; });
      if (fwdDef.length && outletWide.length) add('warn', 'Transition', 'clash', 'On the ' + name + ', the defender pushes on and the wide player stays high without the ball. That flank is exposed on the counter.');
    });

    // 8. FM27 box-attacking player instructions.
    var boxers = state.players.filter(function (p) { return p.box && p.box.run === 2; });
    if (ti.crossing === 2 && !boxers.length && !has('ip', ['tf', 'po']).length) add('info', 'Final third', 'box', 'High Crosses, but nobody is told to attack the defensive line.');
    [1, 2, 3].forEach(function (t) {
      var same = state.players.filter(function (p) { return p.box && p.box.target === t; });
      if (same.length >= 3) add('warn', 'Final third', 'box', same.length + ' players attack the ' + D.BOX_PI.target.options[t].toLowerCase() + '. Spread the box targets so they do not crowd one area.');
    });
    if (state.players.filter(function (p) { return p.box && p.box.run === 1; }).length >= 3) add('info', 'Final third', 'box', 'Three or more players arrive late, so the box may be empty when the ball first goes in.');

    // 9. Passing lanes.
    var pl = ctx.lanes;
    if (pl.triangles < pl.triTarget) add(state.ti.passing <= 1 ? 'warn' : 'info', 'Passing lanes', 'lanes', 'Only ' + pl.triangles + ' passing triangles in the attacking shape. ' + (state.ti.passing <= 1 ? 'Short passing needs about ' : 'Aim for about ') + pl.triTarget + '.');
    pl.isolated.forEach(function (id) { add('warn', 'Passing lanes', 'lanes', nm(id) + ' has fewer than two teammates within passing range in possession.'); });
    if (state.ti.passing >= 3 && pl.vertical < 3) add('warn', 'Passing lanes', 'lanes', 'Direct passing, but only ' + pl.vertical + ' line-breaking lanes from the back into the front line.');

    // 10. Long journeys between the shapes.
    ctx.trans.long.forEach(function (x) { if (x.metres >= 40) add('warn', 'Transition', 'clash', nm(x.id) + ' covers about ' + x.metres + ' m between the two shapes, so is likely to be caught out of position.'); });
    if (state.ipFormation !== state.oopFormation && ctx.trans.average > 18) add('info', 'Transition', 'clash', 'The two shapes are far apart (' + ctx.trans.average + ' m per player). The team is vulnerable while it reshapes.');

    if (ctx.inten.label === 'Very High') add('warn', 'Intensity', 'other', 'Very high intensity. Expect tired legs late in games and more rotation.');
    if (ctx.cx.label === 'Very High') add('info', 'Complexity', 'other', 'Very high Tactical Complexity. Tactical Effectiveness will take longer to build.');
    return out;
  }

  /* ---------- main ---------- */
  function analyse(state) {
    var ipPos = state.players.map(ipPosition), oopPos = state.players.map(oopPosition);
    var combPos = ipPos.map(function (a, i) { var b = oopPos[i]; return { row: (a.row + b.row) / 2, x: (a.x + b.x) / 2 }; });
    var fmScores = state.players.map(function (p, i) { return playerForward(p, ipPos[i], state); });
    var sum = function (key, side) { return round(fmScores.reduce(function (s, v, i) { return s + v[key] * weightFor(ipPos[i], side); }, 0)); };
    var fm = {
      penetration: { score: sum('pen'), left: sum('pen', 'L'), right: sum('pen', 'R'), target: 9.5 },
      solidity: { score: sum('sol'), left: sum('sol', 'L'), right: sum('sol', 'R'), target: 15.5 },
      support: { score: sum('sup'), left: sum('sup', 'L'), right: sum('sup', 'R'), target: 12.5 + (2 - state.ti.passing) * 0.5 },
    };
    var extra = function (side) { return ipPos.reduce(function (s, pos, i) { return s + (weightFor(pos, side) - 1) * (S[state.players[i].ipSlot].group === 'GK' ? 0 : 1); }, 0); };
    var eL = extra('L'), eR = extra('R');
    Object.keys(fm).forEach(function (k) {
      var f = fm[k];
      f.sideTargetL = round(f.target * (1 + eL / 10));
      f.sideTargetR = round(f.target * (1 + eR / 10));
      f.band = band(f.score, f.target); f.bandL = band(f.left, f.sideTargetL); f.bandR = band(f.right, f.sideTargetR);
    });

    var style = styleName(state);
    var oop = oopScores(state, oopPos);
    var trans = transitions(state, ipPos, oopPos);
    var resp = { ip: countResponsibilities(state, 'ip', ipPos), oop: countResponsibilities(state, 'oop', oopPos) };
    var parts = partnerships(state, ipPos, style.key);
    var risk = riskProfile(state);
    var inten = intensity(state, trans);
    var cx = complexity(state);
    var lanes = passingLanes(state, ipPos);
    var ctx = { fm: fm, oop: oop, trans: trans, ipPos: ipPos, resp: resp, parts: parts, risk: risk, style: style, lanes: lanes, inten: inten, cx: cx };
    var suggestions = feedback(state, ctx);

    // Partnership counts per zone and type, as in Rate My Tactic's partnership table.
    var partCounts = {};
    Object.keys(parts).forEach(function (z) {
      partCounts[z] = {};
      Object.keys(PT).forEach(function (t) { partCounts[z][t] = 0; });
      parts[z].forEach(function (p) { partCounts[z][p.type]++; });
    });

    // Overall mark.
    var ratio = function (v, t) { return t ? clamp(v / t, 0, 1) : 1; };
    var ipScore = (ratio(fm.penetration.score, fm.penetration.target) + ratio(fm.solidity.score, fm.solidity.target) + ratio(fm.support.score, fm.support.target)) / 3;
    var sideBal = 1 - clamp(Math.abs(fm.penetration.left - fm.penetration.right) / 10 + Math.abs(fm.solidity.left - fm.solidity.right) / 12, 0, 0.5);
    var oopScore = (ratio(oop.press, oop.targets.press) + ratio(oop.block, oop.targets.block) + ratio(oop.counter, oop.targets.counter) + ratio(Math.min(oop.track.L, oop.track.R), 1)) / 4;
    var respScore = (resp.ip.met + resp.oop.met) / Math.max(1, resp.ip.total + resp.oop.total);
    var allParts = [].concat.apply([], Object.keys(parts).map(function (z) { return parts[z]; }));
    var partScore = allParts.length ? allParts.filter(function (p) { return p.objective && p.suitable; }).length / Math.max(4, allParts.length) * 1.4 : 0.4;
    partScore = clamp(partScore, 0, 1);
    var laneScore = clamp(lanes.triangles / lanes.triTarget, 0, 1) * (lanes.isolated.length ? 0.85 : 1);
    var clash = suggestions.filter(function (s) { return s.kind === 'clash'; });
    var coh = clamp(1 - clash.reduce(function (s, x) { return s + (x.sev === 'bad' ? 0.2 : x.sev === 'warn' ? 0.08 : 0.02); }, 0), 0, 1) * (risk.within ? 1 : 0.85);
    var base = 100 * (0.23 * ipScore * sideBal + 0.2 * oopScore + 0.22 * respScore + 0.1 * partScore + 0.08 * laneScore + 0.17 * coh);
    var penalty = suggestions.reduce(function (s, x) {
      var w = x.kind === 'clash' ? [10, 3, 0.3] : [3, 1.2, 0.2];
      return s + (x.sev === 'bad' ? w[0] : x.sev === 'warn' ? w[1] : w[2]);
    }, 0);
    var overall = Math.round(clamp(base - penalty, 0, 100));
    var grades = [[90, 'A+'], [82, 'A'], [75, 'B+'], [68, 'B'], [60, 'C+'], [52, 'C'], [44, 'D'], [0, 'F']];
    var grade = grades.filter(function (g) { return overall >= g[0]; })[0][1];
    var problems = suggestions.filter(function (s) { return s.sev !== 'info'; }).length;
    // Five stars only when there are no warnings at all, as in Rate My Tactic.
    var stars = problems ? Math.min(4.5, Math.round(overall / 10) / 2) : 5;
    var verdict = !problems ? 'No warnings. Coherent and well balanced.' : overall >= 82 ? 'Coherent, with a few details to tidy.' : overall >= 68 ? 'Solid, with some gaps to fix.' : overall >= 52 ? 'Workable, but the problems below will show.' : 'Likely to struggle. Start with the red items below.';

    return {
      ipPos: ipPos, oopPos: oopPos, combPos: combPos, playerScores: fmScores,
      forward: fm, oop: oop, transition: trans, responsibilities: resp,
      partnerships: parts, partnershipCounts: partCounts, risk: risk, intensity: inten, complexity: cx, style: style, lanes: lanes,
      suggestions: suggestions,
      rating: { overall: overall, grade: grade, stars: stars, verdict: verdict, problems: problems, parts: { inPossession: Math.round(ipScore * sideBal * 100), outOfPossession: Math.round(oopScore * 100), responsibilities: Math.round(respScore * 100), partnerships: Math.round(partScore * 100), passingLanes: Math.round(laneScore * 100), coherence: Math.round(coh * 100) } },
    };
  }

  root.TR_ENGINE = {
    createState: createState, analyse: analyse, setFormation: setFormation, moveTo: moveTo,
    rolesFor: rolesFor, defaultRole: defaultRole, validRole: validRole, defaultTI: defaultTI, boxEligible: boxEligible,
    formation: formation, ipPosition: ipPosition, oopPosition: oopPosition, zoneOf: zoneOf,
    INSTR_BY_ID: INSTR_BY_ID, ZONES: ZONES, PARTNERSHIP_TYPES: PT,
  };
})(typeof window !== 'undefined' ? window : globalThis);

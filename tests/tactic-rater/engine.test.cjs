// Headless checks for the Tactic Rater: run with `node --test tests/tactic-rater/engine.test.cjs`.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../../public/tactic-rater');

function load() {
  const window = {};
  const ctx = vm.createContext({ window, Math, JSON });
  for (const f of ['data.js', 'engine.js']) vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
  return { D: window.TR_DATA, E: window.TR_ENGINE };
}
const { D, E } = load();
const BOARD_KEYS = ['4-3-3', '4-2-3-1', '4-4-2', '4-1-4-1', '4-3-2-1', '3-4-3', '3-5-2', '3-4-2-1', '5-4-1', '5-3-2', '4-2-2-2'];

test('every formation has 11 distinct slots, one keeper, and a board key', () => {
  for (const f of D.FORMATIONS) {
    assert.equal(f.slots.length, 11, f.name);
    assert.equal(new Set(f.slots).size, 11, f.name);
    assert.equal(f.slots.filter(s => D.SLOTS[s].group === 'GK').length, 1, f.name);
    assert.ok(BOARD_KEYS.includes(f.board), `${f.name} board key ${f.board}`);
    for (const s of f.slots) {
      assert.ok(E.rolesFor('ip', s).length, `${f.name} ${s} needs IP roles`);
      assert.ok(E.rolesFor('oop', s).length, `${f.name} ${s} needs OOP roles`);
    }
  }
});

test('every style template builds a legal tactic', () => {
  for (const s of D.STYLES) {
    const st = E.createState(s.id);
    assert.equal(st.players.length, 11);
    assert.equal(new Set(st.players.map(p => p.oopSlot)).size, 11, `${s.id} OOP slots unique`);
    for (const p of st.players) {
      assert.ok(E.validRole('ip', p.ipSlot, p.ipRole), `${s.id} ${p.ipSlot} ${p.ipRole}`);
      assert.ok(E.validRole('oop', p.oopSlot, p.oopRole), `${s.id} ${p.oopSlot} ${p.oopRole}`);
    }
    if (s.ipRoles) assert.deepEqual(st.players.map(p => p.ipRole), s.ipRoles, `${s.id} keeps its IP roles`);
    const a = E.analyse(st);
    assert.ok(a.rating.overall >= 0 && a.rating.overall <= 100);
  }
});

test('changing formation keeps every role legal and slots unique', () => {
  const st = E.createState('gegenpress');
  for (const f of D.FORMATIONS) {
    E.setFormation(st, 'ip', f.name);
    E.setFormation(st, 'oop', D.FORMATIONS[(D.FORMATIONS.indexOf(f) + 7) % D.FORMATIONS.length].name);
    assert.equal(new Set(st.players.map(p => p.ipSlot)).size, 11);
    assert.equal(new Set(st.players.map(p => p.oopSlot)).size, 11);
    st.players.forEach(p => { assert.ok(E.validRole('ip', p.ipSlot, p.ipRole)); assert.ok(E.validRole('oop', p.oopSlot, p.oopRole)); });
    E.analyse(st);
  }
});

test('moving a player makes a custom shape and swaps when the slot is taken', () => {
  const st = E.createState('clean');
  const mover = st.players.find(p => p.ipSlot === 'MCL');
  E.moveTo(st, 'ip', mover.id, 'AMC');
  assert.equal(mover.ipSlot, 'AMC');
  assert.equal(st.ipFormation, 'Custom');
  const holder = st.players.find(p => p.ipSlot === 'ML');
  E.moveTo(st, 'ip', mover.id, 'ML');
  assert.equal(holder.ipSlot, 'AMC');
  const gk = st.players.find(p => p.ipSlot === 'GK');
  E.moveTo(st, 'ip', gk.id, 'DC');
  assert.equal(gk.ipSlot, 'GK', 'the keeper cannot leave goal');
});

test('role movement changes where a player ends up', () => {
  const st = E.createState('clean');
  const lb = st.players.find(p => p.ipSlot === 'DL');
  lb.ipRole = 'iwb';
  const pos = E.ipPosition(lb);
  assert.equal(pos.row, 2);
  assert.equal(E.zoneOf(pos), 'cm');
  const st2 = E.createState('clean');
  const fwd = st2.players.find(p => p.ipSlot === 'STCL');
  fwd.ipRole = 'f9';
  assert.equal(E.ipPosition(fwd).row, 4);
});

test('a coherent tactic outscores a contradictory one', () => {
  const good = E.analyse(E.createState('clean')).rating.overall;
  const st = E.createState('clean');
  st.ti.loe = 2; st.ti.dline = 0; st.ti.buildup = 0; st.players[0].ipRole = 'nngk'; st.mentality = 6; st.ti.timewasting = 2;
  const bad = E.analyse(st);
  assert.ok(bad.rating.overall < good - 25, `${bad.rating.overall} vs ${good}`);
  const texts = bad.suggestions.map(s => s.text).join(' ');
  assert.match(texts, /High Press with a Deeper defensive line/);
  assert.match(texts, /No-Nonsense Goalkeeper/);
});

test('pushing both full-backs on raises penetration and lowers solidity', () => {
  const base = E.analyse(E.createState('clean')).forward;
  const st = E.createState('clean');
  st.players.filter(p => p.ipSlot === 'DL' || p.ipSlot === 'DR').forEach(p => { p.ipRole = 'wb'; });
  const after = E.analyse(st).forward;
  assert.ok(after.solidity.score < base.solidity.score);
  assert.ok(after.support.score > base.support.score);
});

test('every role has verified metadata', () => {
  for (const [table, roles] of [['ip', D.IP_ROLES], ['oop', D.OOP_ROLES]]) {
    for (const [id, r] of Object.entries(roles)) {
      assert.ok(r.name && r.abbr && r.desc, `${table} ${id} needs name, abbr and description`);
      assert.ok(Array.isArray(r.attrs) && r.attrs.length >= 3, `${table} ${id} needs key attributes`);
      assert.ok(Array.isArray(r.pi) && Array.isArray(r.tags), `${table} ${id} needs pi and tags arrays`);
    }
  }
  assert.ok(!D.IP_ROLES.ocb, 'Overlapping Centre-Back is not a shipped role');
  assert.equal(D.IP_ROLES.bgk.abbr, 'BGK');
});

test('box-attacking player instructions change penetration and are limited to M, AM and ST', () => {
  const st = E.createState('clean');
  const fwd = st.players.find(p => p.ipSlot === 'STCL');
  const before = E.analyse(st).playerScores[st.players.indexOf(fwd)].pen;
  fwd.box = { run: 2, target: 1 };
  const after = E.analyse(st).playerScores[st.players.indexOf(fwd)].pen;
  assert.ok(after > before);
  const cb = st.players.find(p => p.ipSlot === 'DCL');
  assert.equal(E.boxEligible(cb.ipSlot), false);
});

test('five stars only without warnings, and partnerships use the expected types', () => {
  const a = E.analyse(E.createState('gegenpress'));
  assert.ok(a.rating.stars < 5);
  const types = Object.keys(E.PARTNERSHIP_TYPES);
  Object.values(a.partnerships).flat().forEach(p => assert.ok(types.includes(p.type), p.type));
  assert.ok(a.lanes.triangles >= 0 && a.lanes.lanes.length > 0);
});

test('three outlets out of possession is flagged as too thin', () => {
  const st = E.createState('fluidcounter');
  st.players.filter(p => ['ML', 'MR', 'AMC'].includes(p.oopSlot)).forEach(p => { p.oopRole = p.oopSlot === 'AMC' ? 'coam' : 'wowm'; });
  const a = E.analyse(st);
  assert.ok(a.oop.outlets >= 3);
  assert.ok(a.suggestions.some(s => /too thin/.test(s.text)));
});

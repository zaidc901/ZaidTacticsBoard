import test from 'node:test';
import assert from 'node:assert/strict';
const memory = new Map<string, string>();
(globalThis as any).sessionStorage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => { memory.set(k, v); }, removeItem: (k: string) => { memory.delete(k); }, clear: () => memory.clear(), key: () => null, get length() { return memory.size; } };
const { useTacticsStore } = await import('../src/store/tacticsStore');
import { assignGameweeks, goalsFrom, parseLineups, parseMatchBundle, parseMomentum, parseNetwork, parseShots, xgRace, type MatchSummary } from '../src/utils/matchCentre';
import { networkToBoard, teamPointToBoard } from '../src/utils/networkToBoard';

const match: MatchSummary = { id: 'm_ABC123', date: '2026-11-01', home_team: { id: 't_home', name: 'Arsenal' }, away_team: { id: 't_away', name: 'Chelsea' }, score_home: 2, score_away: 1 };
const shot = (o: Record<string, unknown>) => ({ id: Math.random().toString(36), player: { id: 'p_h9', name: 'Home Nine' }, team_id: 't_home', expected_goals: 0.2, is_on_target: false, is_blocked: false, situation: 'RegularPlay', event_type: 'Miss', x: 95, y: 34, minute: 10, ...o });

test('shots: periods are flattened and deduplicated, outcomes classified, own goals credited to the opponent', () => {
  const s1 = shot({ id: 's1', minute: 12, event_type: 'Goal', is_on_target: true, expected_goals: 0.4, expected_goals_on_target: 0.7 });
  const raw = { match_id: match.id, periods: [
    { period: 'FirstHalf', shots: [s1, s1, shot({ id: 's2', minute: 30, is_blocked: true })] },
    { period: 'SecondHalf', shots: [shot({ id: 's3', team_id: 't_away', player: { id: 'p_a1', name: 'Away One' }, minute: 60, is_on_target: true, event_type: 'AttemptSaved', x: 10, y: 30 }), shot({ id: 's4', team_id: 't_away', minute: 70, event_type: 'OwnGoal', x: 3, y: 34, expected_goals: null })] },
  ] };
  const shots = parseShots(raw, match);
  assert.deepEqual(shots.map(s => s.id), ['s1', 's2', 's3', 's4']);
  assert.deepEqual(shots.map(s => s.outcome), ['goal', 'blocked', 'saved', 'own-goal']);
  assert.equal(shots[0].xgot, 0.7); assert.equal(shots[1].xgot, 0);
  const own = shots[3]; assert.equal(own.side, 'home'); assert.equal(own.xgot, null);
  // Away shots taken at low x are flipped to attack towards 105.
  assert.ok(shots[2].x! > 90, `away shot oriented, got ${shots[2].x}`);
  assert.ok(own.x! > 90, 'own goal mirrored into the credited end');
  assert.equal(goalsFrom(shots).length, 2);
  assert.deepEqual(parseShots(null, match), []); assert.deepEqual(parseShots({ periods: 'x' }, match), []);
});

test('xG race is a cumulative step series from 0 to full time that ignores own-goal xG', () => {
  const shots = parseShots([shot({ id: 'a', minute: 5, expected_goals: 0.1 }), shot({ id: 'b', minute: 50, team_id: 't_away', expected_goals: 0.5 }), shot({ id: 'c', minute: 80, expected_goals: 0.3 }), shot({ id: 'd', minute: 85, event_type: 'OwnGoal', team_id: 't_away', expected_goals: 0.9 })], match);
  const race = xgRace(shots, 94);
  assert.deepEqual(race[0], { minute: 0, home: 0, away: 0 });
  const last = race.at(-1)!;
  assert.equal(last.minute, 94); assert.ok(Math.abs(last.home - 0.4) < 1e-9); assert.equal(last.away, 0.5);
  for (let i = 1; i < race.length; i++) assert.ok(race[i].minute >= race[i - 1].minute && race[i].home >= race[i - 1].home);
});

test('momentum accepts several shapes, clamps to ±100 and handles empty data', () => {
  assert.deepEqual(parseMomentum([]), []); assert.deepEqual(parseMomentum(null), []); assert.deepEqual(parseMomentum({ points: [] }), []);
  assert.deepEqual(parseMomentum([{ minute: 2, value: 150 }, { minute: 1, value: -20 }]), [{ minute: 1, value: -20 }, { minute: 2, value: 100 }]);
  assert.deepEqual(parseMomentum({ momentum: [10, -10] }), [{ minute: 1, value: 10 }, { minute: 2, value: -10 }]);
});

const lineupsRaw = { home: { confirmed: true, formation: '4-3-3', starters: [
  { player_id: 'p_gk', player_name: 'Keeper Home', shirt_number: 1, pitch_x: 0.05, pitch_y: 0.5, position: 'GK' },
  ...Array.from({ length: 10 }, (_, i) => ({ player_id: `p_${i}`, player_name: `Out Field${i}`, shirt_number: i === 3 ? 1 : i + 2, pitch_x: 0.3 + i * 0.05, pitch_y: (i + 1) / 11 })),
], subs: [{ player_id: 'p_sub', player_name: 'Sub Player', shirt_number: 20, position_id: 2 }, { player_id: 'p_unused', player_name: 'Unused', shirt_number: 30 }] } };
const networkRaw = { home: { nodes: [
  { player_id: 'p_gk', avg_x: 0.08, avg_y: 0.5, passes: 30 },
  ...Array.from({ length: 9 }, (_, i) => ({ player_id: `p_${i}`, avg_x: 0.3 + i * 0.05, avg_y: (i + 1) / 11, passes: 40 + i })),
  { player_id: 'p_sub', avg_x: 0.7, avg_y: 0.4, passes: 5 },
], edges: [{ from: 'p_0', to: 'p_1', count: 20 }, { from: 'p_1', to: 'p_0', count: 2 }, { from: 'p_gk', to: 'p_0', count: 12 }, { from: 'p_sub', to: 'p_0', count: 6 }, { from: 'p_0', to: 'p_x', count: 9 }] } };

test('network parsing merges edges, drops unknown players, and orients the keeper at the own goal', () => {
  const lineups = parseLineups(lineupsRaw, match);
  assert.equal(lineups[0].players.filter(p => p.starter).length, 11);
  const [net] = parseNetwork(networkRaw, match, lineups);
  assert.equal(net.side, 'home'); assert.equal(net.nodes.length, 11);
  assert.equal(net.edges[0].count, 20); assert.ok(!net.edges.some(e => e.to === 'p_x'));
  // Flipped feed (keeper at x≈0.92) is re-oriented.
  const flipped = { home: { nodes: networkRaw.home.nodes.map(n => ({ ...n, avg_x: 1 - n.avg_x })), edges: [] } };
  const [f] = parseNetwork(flipped, match, lineups);
  assert.ok(f.nodes.find(n => n.playerId === 'p_gk')!.x < 0.2);
  // Metres are scaled; involvement derived from edges when absent.
  const [m] = parseNetwork({ teams: [{ team_id: 't_home', players: [{ id: 'a', x: 52.5, y: 34 }, { id: 'b', x: 105, y: 68 }], links: [{ source: 'a', target: 'b', passes: 4 }] }] }, match);
  assert.deepEqual(m.nodes.map(n => [n.x, n.y, n.count]), [[0.5, 0.5, 4], [1, 1, 4]]);
  assert.deepEqual(parseNetwork(undefined, match), []);
});

test('network → board maps team space to both board formats with the keeper at the first team\'s goal', () => {
  assert.deepEqual(teamPointToBoard(0.1, 0.5, 'portrait'), { x: 0.5, y: 0.9 });
  assert.deepEqual(teamPointToBoard(0.1, 0.5, 'landscape'), { x: 0.1, y: 0.5 });
  assert.deepEqual(teamPointToBoard(1.2, -1, 'portrait'), { x: 0.96, y: 0.04 });
  const lineups = parseLineups(lineupsRaw, match);
  const [net] = parseNetwork(networkRaw, match, lineups);
  const load = networkToBoard(net, lineups[0], 'portrait', { teamName: 'Arsenal', topLinks: 2 });
  const starters = load.players.filter(p => p.starter);
  assert.equal(starters.length, 11);
  const gk = load.players.find(p => p.fullName === 'Keeper Home')!;
  assert.equal(gk.position, 'GK'); assert.equal(gk.number, 1); assert.ok(gk.y > 0.85);
  // Starter p_9 has no node: falls back to its lineup slot.
  const p9 = load.players.find(p => p.sourceId === 'p_9')!; assert.ok(p9.starter); assert.ok(Math.abs(p9.y - (1 - 0.75)) < 1e-9);
  // Duplicate shirt numbers are resolved so the board never shows two #1s.
  assert.equal(new Set(load.players.map(p => p.number)).size, load.players.length);
  // The whole lineup bench goes to the board's bench.
  assert.deepEqual(load.players.filter(p => !p.starter).map(p => p.fullName), ['Sub Player', 'Unused']);
  // Only links between starters, strongest first, above the minimum.
  assert.equal(load.arrows.length, 2);
  assert.equal(load.arrows[0].count, 20); assert.equal(load.arrows[1].count, 12);
  assert.equal(load.shortName, 'ARS'); assert.equal(load.formation, '4-3-3');
});

test('loadMatchTeam puts the XI on the board, benches the other team, draws passing links and is undoable', () => {
  const lineups = parseLineups(lineupsRaw, match);
  const [net] = parseNetwork(networkRaw, match, lineups);
  const store = useTacticsStore.getState();
  const format = store.project.settings.format;
  const load = networkToBoard(net, lineups[0], format, { teamName: 'Arsenal' });
  const before = store.historyPast.length;
  store.loadMatchTeam(load, { primaryColor: '#db0007', secondaryColor: '#ffffff' }, true);
  const { project, historyPast } = useTacticsStore.getState();
  const [team, other] = project.teams;
  assert.equal(team.name, 'Arsenal');
  assert.equal(team.squad.filter(p => p.starter).length, 11);
  assert.ok(other.squad.every(p => !p.starter));
  const gk = team.squad.find(p => p.position === 'GK')!; assert.equal(gk.color, '#f59e0b'); assert.equal(gk.displayName, 'HOME');
  // Passing links: one translucent band per pair of starters (both directions merged), tied to the players.
  const pairs = new Set(load.arrows.map(a => [a.from, a.to].sort((x, y) => x - y).join('|')));
  assert.equal(project.drawings.length, pairs.size);
  const ids = new Set(team.squad.map(p => p.id));
  assert.ok(project.drawings.every(d => d.type === 'pass-link' && d.points.every(v => v >= 0 && v <= 1) && d.linkedPlayerIds?.length === 2 && d.linkedPlayerIds.every(id => ids.has(id))));
  assert.ok(team.squad.every(p => typeof p.statsId === 'string'), 'players keep their PitchAPI id for exact stats matching');
  assert.equal(historyPast.length, before + 1);
  useTacticsStore.getState().loadMatchTeam(load, { primaryColor: '#db0007', secondaryColor: '#ffffff' }, false);
  assert.equal(useTacticsStore.getState().project.drawings.length, 0);
});

test('bundle parser rejects malformed bundles; gameweeks follow each club\'s match order', () => {
  assert.equal(parseMatchBundle({}), null);
  const b = parseMatchBundle({ match, shots: null, momentum: [], network: null, lineups: null })!;
  assert.deepEqual([b.shots, b.momentum, b.networks, b.lineups], [[], [], [], []]);
  const m = (id: string, h: string, a: string, date: string) => ({ ...match, id, date, home_team: { id: h, name: h }, away_team: { id: a, name: a } });
  const gw = assignGameweeks([m('3', 'A', 'C', '2026-08-20'), m('1', 'A', 'B', '2026-08-10'), m('2', 'C', 'D', '2026-08-11'), m('4', 'B', 'D', '2026-08-21')]);
  assert.deepEqual(gw.map(g => [g.id, g.gameweek]), [['1', 1], ['2', 1], ['3', 2], ['4', 2]]);
});

test('parses the live PitchAPI shapes (trimmed sample from a real 2026/27 match, names anonymised)', () => {
  const m: MatchSummary = { id: 'm_2KvD5f', date: '2026-11-01', home_team: { id: 't_1gkhxH', name: 'Arsenal' }, away_team: { id: 't_0C4xyR', name: 'Coventry City' }, score_home: 3, score_away: 0 };
  const raw = {
    match: m,
    shots: { match_id: 'm_2KvD5f', periods: [{ period: 'FirstHalf', shots: [
      { id: 's_0OtzAE', player: { id: 'p_A', name: 'Player A', position_id: null }, team_id: 't_1gkhxH', x: 89.7, y: 39.63, expected_goals: 0.09, expected_goals_on_target: 0, is_on_target: false, is_inside_box: true, shot_type: 'RightFoot', situation: 'RegularPlay', minute: 5, event_type: 'Miss' },
      { id: 's_4FYBa5', player: { id: 'p_B', name: 'Player B', position_id: null }, team_id: 't_1gkhxH', x: 96.22, y: 28.2, expected_goals: 0.09, expected_goals_on_target: 0, is_on_target: true, situation: 'RegularPlay', minute: 7, event_type: 'AttemptSaved', is_blocked: true, blocked_x: 98.54, blocked_y: 29.46 }] },
      { period: 'SecondHalf', shots: [{ id: 's_4QFYml', player: { id: 'p_C', name: 'Player C' }, team_id: 't_1gkhxH', x: 96.51, y: 26.77, expected_goals: 0.12, expected_goals_on_target: 0.15, is_on_target: true, situation: 'RegularPlay', minute: 52, event_type: 'Goal' }] }] },
    momentum: { match_id: 'm_2KvD5f', points: [{ minute: 0, value: 0 }, { minute: 1, value: -27 }] },
    network: { match_id: 'm_2KvD5f', networks: [{ team: { id: 't_1gkhxH', name: 'Arsenal' }, window: { kind: 'first_substitution', until_seconds: 4035 },
      nodes: [{ player: { id: 'p_R', name: 'Player R', shirt_number: 41 }, avg_x: 53.56, avg_y: 26.47, passes: 68, passes_received: 66 }, { player: { id: 'p_L', name: 'Player L', shirt_number: 49 }, avg_x: 55.36, avg_y: 33.49, passes: 54, passes_received: 52 }, { player: { id: 'p_GK', name: 'Keeper', shirt_number: 1 }, avg_x: 9, avg_y: 34, passes: 30, passes_received: 20 }],
      edges: [{ from: { id: 'p_L', name: 'Player L', shirt_number: 49 }, to: { id: 'p_R', name: 'Player R', shirt_number: 41 }, passes: 19 }, { from: { id: 'p_R' }, to: { id: 'p_O' }, passes: 14 }] }] },
    lineups: { match_id: 'm_2KvD5f', home: { formation: '4-3-3', confirmed: true, starters: [{ player_id: 'p_GK', name: 'Keeper', shirt_number: '1', position_id: 11, pitch_x: 0.1, pitch_y: 0.5 }, { player_id: 'p_R', name: 'Player R', shirt_number: '41', position_id: 32, pitch_x: 0.5, pitch_y: 0.4 }, { player_id: 'p_L', name: 'Player L', shirt_number: '49', pitch_x: 0.5, pitch_y: 0.6 }], subs: [{ player_id: 'p_S', name: 'Sub', shirt_number: '36', position_id: 2, pitch_x: 0, pitch_y: 0 }] } },
  };
  const b = parseMatchBundle(raw)!;
  assert.deepEqual(b.shots.map(s => [s.outcome, s.minute, s.side]), [['off-target', 5, 'home'], ['blocked', 7, 'home'], ['goal', 52, 'home']]);
  assert.equal(b.shots[0].x, 89.7); assert.equal(b.shots[0].y, 39.63);
  assert.deepEqual(b.momentum, [{ minute: 0, value: 0 }, { minute: 1, value: -27 }]);
  assert.equal(b.networks.length, 1);
  const net = b.networks[0];
  assert.deepEqual(net.nodes.map(n => [n.playerId, n.number, n.count]), [['p_R', 41, 134], ['p_L', 49, 106], ['p_GK', 1, 50]]);
  assert.ok(Math.abs(net.nodes[0].x - 53.56 / 105) < 1e-9 && Math.abs(net.nodes[0].y - 26.47 / 68) < 1e-9);
  assert.deepEqual(net.edges, [{ from: 'p_L', to: 'p_R', count: 19 }]);
  assert.deepEqual(b.lineups[0].players.map(p => [p.playerId, p.number, p.starter]), [['p_GK', 1, true], ['p_R', 41, true], ['p_L', 49, true], ['p_S', 36, false]]);
  const load = networkToBoard(net, b.lineups[0], 'portrait', { teamName: 'Arsenal', minLinkPasses: 1 });
  assert.equal(load.players.find(p => p.sourceId === 'p_GK')!.position, 'GK');
  assert.deepEqual(load.players.map(p => p.number).sort((a, b) => a - b), [1, 36, 41, 49]);
  assert.equal(load.arrows.length, 1);
});

test('lineup pitch_y is flipped to the shot/network convention (verified on live data: right-backs 0.88 in lineups, ~0.2 in networks)', () => {
  const [l] = parseLineups({ home: { starters: [{ player_id: 'p_rb', name: 'Right Back', shirt_number: '2', pitch_x: 0.36, pitch_y: 0.88 }] } }, match);
  assert.ok(Math.abs(l.players[0].y! - 0.12) < 1e-9);
  // …so on the board (portrait, attacking up) the right-back lands on the right.
  assert.ok(teamPointToBoard(l.players[0].x!, l.players[0].y!, 'portrait').x > 0.8);
});

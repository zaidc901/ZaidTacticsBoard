import test from 'node:test';
import assert from 'node:assert/strict';
import { clubMatches, clubsInMatches, matchLabel, matchToBoard, mirrorLoad, ownHalfDepth, startingLineupToBoard } from '../src/utils/matchLineups';
import { playerStatsFor, statsSourceFor, teamStatsKey } from '../src/store/boardStats';
import type { MatchBundle, MatchSummary, TeamLineup } from '../src/utils/matchCentre';
import type { Team } from '../src/types/domain';
import type { PlayerStats, StatsDataset } from '../src/types/stats';
import { emptyCoverage, emptyMetrics } from '../src/utils/statsMetrics';

const match = (id: string, home: string, away: string, date: string, sh: number | null = 1, sa: number | null = 0): MatchSummary =>
  ({ id, date, home_team: { id: home, name: home.toUpperCase() }, away_team: { id: away, name: away.toUpperCase() }, score_home: sh, score_away: sa });

const lineup: TeamLineup = {
  side: 'home', teamId: 'ars', formation: '4-3-3', confirmed: true,
  players: [
    { playerId: 'p1', name: 'Keeper One', number: 1, starter: true, x: 0.1, y: 0.5, position: null },
    ...Array.from({ length: 10 }, (_, i) => ({ playerId: `p${i + 2}`, name: `Out Field${i}`, number: i + 2, starter: true, x: i < 4 ? 0.29 : i < 7 ? 0.5 : 0.8, y: (i % 4 + 1) / 5, position: null })),
    { playerId: 's1', name: 'Sub Player', number: 12, starter: false, x: null, y: null, position: null },
  ],
};

test('starting XI sits in its own half with the keeper deepest; subs go to the bench', () => {
  const load = startingLineupToBoard(lineup, 'portrait', 'Arsenal');
  const starters = load.players.filter(p => p.starter);
  assert.equal(starters.length, 11);
  assert.ok(starters.every(p => p.y > 0.5), 'portrait: team 1 defends the bottom goal, so its half is y > 0.5');
  const keeper = load.players.find(p => p.sourceId === 'p1')!;
  assert.equal(keeper.position, 'GK');
  assert.ok(starters.every(p => p.y <= keeper.y));
  assert.equal(load.players.find(p => p.sourceId === 's1')!.starter, false);
  assert.equal(ownHalfDepth(0.1), 0.08);
  assert.ok(Math.abs(ownHalfDepth(0.9) - 0.48) < 1e-9);
});

test('team 2 is mirrored into the other half, pass links included', () => {
  const bundle: MatchBundle = { match: match('m1', 'ars', 'che', '2026-08-20'), shots: [], momentum: [], lineups: [lineup], warnings: [],
    networks: [{ teamId: 'ars', side: 'home', nodes: [], edges: [{ from: 'p2', to: 'p3', count: 9 }, { from: 'p3', to: 'p2', count: 3 }, { from: 'p1', to: 's1', count: 20 }] }] };
  const result = matchToBoard(bundle, 'home', 'average', 'portrait', { teamName: 'Arsenal', minLinkPasses: 4 })!;
  assert.equal(result.mode, 'starting', 'no average positions without network nodes');
  assert.ok(result.note);
  assert.equal(result.load.arrows.length, 1, 'two directions merge; links to a substitute are dropped');
  assert.equal(result.load.arrows[0].count, 12);
  const mirrored = mirrorLoad(result.load);
  assert.ok(mirrored.players.filter(p => p.starter).every(p => p.y < 0.5));
  assert.equal(mirrored.arrows[0].points[0], 1 - result.load.arrows[0].points[0]);
});

test('club match lists: clubs alphabetical, matches newest first, labels from the club’s side', () => {
  const list = [match('a', 'ars', 'che', '2026-08-20', 2, 1), match('b', 'liv', 'ars', '2026-09-01', 3, 0), match('c', 'che', 'liv', '2026-09-05')];
  assert.deepEqual(clubsInMatches(list).map(c => c.id), ['ars', 'che', 'liv']);
  assert.deepEqual(clubMatches(list, 'ars').map(m => m.id), ['b', 'a']);
  assert.equal(matchLabel(list[0], 'ars'), 'W 2–1 v CHE (H)');
  assert.equal(matchLabel(list[1], 'ars'), 'L 0–3 v LIV (A)');
  assert.equal(matchLabel(match('d', 'ars', 'liv', '2026-10-01', null, null), 'liv'), 'v ARS (A)');
});

const row = (id: string, name: string, club: string, teamId: string): PlayerStats => ({ id, name, club, teamId, role: 'MID', minutes: 900, appearances: 10, metrics: emptyMetrics(), coverage: emptyCoverage() });
const dataset: StatsDataset = { version: 1, source: 'PitchAPI', season: '2026/2027', updatedAt: '', matches: 10, players: [
  row('p_1', 'Bukayo Saka', 'Arsenal', 't_ars'), row('p_2', 'Ben White', 'Arsenal', 't_ars'), row('p_3', 'Ben White', 'Brighton', 't_bri'),
] };
const team = (patch: Partial<Team>): Team => ({ id: 'team-1', name: 'Arsenal', shortName: 'ARS', primaryColor: '#f00', secondaryColor: '#fff', goalkeeperColor: '#0f0', formation: '4-3-3', squad: [], ...patch });

test('board players match stats by PitchAPI id first, then by name within the club', () => {
  const arsenal = team({ matchSource: { provider: 'pl-snapshot', teamId: 't_ars', teamName: 'Arsenal', season: '2026/2027', matchId: 'm', matchLabel: '', mode: 'starting' } });
  assert.equal(playerStatsFor(dataset, { statsId: 'p_3', fullName: 'Anyone', displayName: '' }, arsenal)?.id, 'p_3', 'an exact id wins');
  assert.equal(playerStatsFor(dataset, { fullName: 'Ben White', displayName: 'WHITE' }, arsenal)?.id, 'p_2', 'the Brighton namesake is ignored');
  assert.equal(playerStatsFor(dataset, { fullName: 'Nobody Here', displayName: 'HERE' }, arsenal), undefined);
});

test('stats source: free snapshot for PL, key only when connected, and a new lineup invalidates loaded stats', () => {
  const pl = team({ matchSource: { provider: 'pl-snapshot', teamId: 't_ars', teamName: 'Arsenal', season: '2025/2026', matchId: 'm', matchLabel: '', mode: 'starting' } });
  const plSource = statsSourceFor(pl, false, null);
  assert.equal(plSource?.kind, 'snapshot');
  assert.equal(plSource?.kind === 'snapshot' && plSource.url, 'data/pl/2025-2026/players.json');
  const laLiga = team({ name: 'Real Madrid', matchSource: { provider: 'pitchapi', teamId: 't_rma', teamName: 'Real Madrid', season: '2025/2026', leagueId: 'l_es', leagueName: 'La Liga', matchId: 'm', matchLabel: '', mode: 'starting' } });
  assert.equal(statsSourceFor(laLiga, false, null), null);
  assert.equal(statsSourceFor(laLiga, true, null)?.kind, 'key-club');
  assert.equal(statsSourceFor(team({ name: 'Custom XI' }), false, dataset)?.kind, 'imported');
  const other = { ...pl, matchSource: { ...pl.matchSource!, teamId: 't_che', teamName: 'Chelsea' } };
  assert.notEqual(teamStatsKey(pl, plSource), teamStatsKey(other, statsSourceFor(other, false, null)));
});

test('substitutes take their role from the lineup code, not their empty slot', async () => {
  const { parseLineups } = await import('../src/utils/matchCentre');
  const m = match('m9', 'ars', 'che', '2026-08-20');
  const [home] = parseLineups({ home: {
    starters: [{ player_id: 'k', name: 'Keeper', shirt_number: '1', position_id: 11, pitch_x: 0.1, pitch_y: 0.5 }],
    subs: [{ player_id: 'g2', name: 'Back Up', shirt_number: '13', position_id: 0, pitch_x: 0, pitch_y: 0 }, { player_id: 'f2', name: 'Striker Two', shirt_number: '19', position_id: 3, pitch_x: 0, pitch_y: 0 }],
  } }, m);
  assert.deepEqual(home.players.filter(p => !p.starter).map(p => [p.position, p.x]), [['GK', null], ['FW', null]]);
  const board = startingLineupToBoard(home, 'portrait', 'Arsenal');
  assert.equal(board.players.find(p => p.sourceId === 'f2')!.position, 'FW', 'a substitute striker is not coloured as a goalkeeper');
});

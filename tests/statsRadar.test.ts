import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { percentileRank, buildRadar, comparisonPool, topStrengths, slicePath, sliceRadius, RADAR_MIN_MINUTES } from '../src/utils/statsRadar';
import { aggregatePlayers, matchPlayers } from '../src/utils/statsData';
import { emptyCoverage, emptyMetrics } from '../src/utils/statsMetrics';
import { parseSnapshot } from '../src/utils/statsSnapshot';
import type { MetricKey, PitchMatch, PlayerRole, PlayerStats } from '../src/types/stats';

const player = (id: string, role: PlayerRole, minutes: number, values: Partial<Record<MetricKey, number>>, personal = false): PlayerStats => {
  const metrics = emptyMetrics(); Object.assign(metrics, values);
  return { id, name: id, club: 'Club', teamId: 't', role, minutes, appearances: 10, metrics, coverage: emptyCoverage(), personal };
};

test('percentileRank uses mid-rank for ties and handles extremes and empty pools', () => {
  assert.equal(percentileRank(5, [1, 2, 3, 4]), 100);
  assert.equal(percentileRank(0, [1, 2, 3, 4]), 0);
  assert.equal(percentileRank(2, [1, 2, 3, 4]), 37.5); // 1 below + half of 1 tie, of 4
  assert.equal(percentileRank(0, [0, 0, 0, 0]), 50); // a pool of zeros is the middle, not the top
  assert.equal(percentileRank(1, []), null);
  assert.equal(percentileRank(Number.NaN, [1]), null);
  assert.equal(percentileRank(3, [1, Number.NaN, 5]), 50); // non-finite pool values are ignored
});

test('comparison pool: same role, ≥450 minutes, excluding the player and personal entries', () => {
  const me = player('me', 'MID', 900, {});
  const pool = comparisonPool(me, [me, player('a', 'MID', 450, {}), player('b', 'MID', 449, {}), player('c', 'FWD', 2000, {}), player('d', 'MID', 3000, {}, true)]);
  assert.deepEqual(pool.map(p => p.id), ['a']);
  assert.equal(RADAR_MIN_MINUTES, 450);
  const unknown = player('u', 'Unknown', 900, {});
  assert.equal(comparisonPool(unknown, [player('a', 'MID', 900, {}), player('c', 'FWD', 900, {})]).length, 2);
});

test('radar computes per-90 percentiles, drops uncovered metrics and keeps missing player values empty', () => {
  // xg totals over 900 minutes → per 90 = xg / 10
  const others = [1, 2, 3, 4, 5, 6, 7, 8].map(i => player(`p${i}`, 'FWD', 900, { npxg: i, shots: 10 * i, tackles: 1 }));
  const me = player('me', 'FWD', 1800, { npxg: 9, tackles: 4 }); // npxg 0.45/90 — between p4 (.4) and p5 (.5)
  const radar = buildRadar(me, [me, ...others]);
  const npxg = radar.slices.find(s => s.key === 'npxg')!;
  assert.equal(npxg.value, 0.45);
  assert.equal(npxg.percentile, 50);
  assert.equal(npxg.group, 'Shooting');
  assert.equal(radar.slices.find(s => s.key === 'shots')!.percentile, null); // pool has it, player does not
  assert.equal(radar.slices.find(s => s.key === 'tackles')!.percentile, 100);
  assert.ok(!radar.slices.some(s => s.key === 'xa')); // nobody has xA → not drawn at all
  assert.equal(radar.poolSize, 8);
  assert.equal(radar.roleLabel, 'forwards');
  assert.deepEqual(topStrengths(radar).map(s => s.key), ['tackles', 'npxg']);
});

test('radar slice geometry stays within the rings', () => {
  assert.equal(sliceRadius(10, 110, 50), 60);
  assert.equal(sliceRadius(10, 110, null), 10);
  assert.equal(sliceRadius(10, 110, 150), 110);
  assert.match(slicePath(100, 100, 10, 50, 0, Math.PI / 2), /^M100\.00 90\.00L100\.00 50\.00A50 50 0 0 1 150\.00 100\.00L110\.00 100\.00A10 10 0 0 0 100\.00 90\.00Z$/);
});

const match = { id: 'm_ABC123', date: '2026-10-01', status: 'finished', home_team: { id: 't_home', name: 'Home' }, away_team: { id: 't_away', name: 'Away' } } as PitchMatch;
const basic = (minutes = 90) => [{ player: { id: 'p_one', name: 'Player One' }, team_id: 't_home', stats: [{ stats: { m: { key: 'minutes_played', stat: { value: minutes } }, d: { key: 'duel_won', stat: { value: 7 } }, c: { key: 'clearances', stat: { value: 9 } } } }] }];
// Shape taken from a live /advanced/players response.
const advanced = { players: [{ player: { id: 'p_one' }, possession_value: { xt_total: 0.03, vaep_total: 0.92 }, carrying: { progressive_carries: 2, carries_into_box: 1, take_ons_won: 0 }, creation: { sca: 5, xg_chain: 1.27, xg_buildup: 0.4 }, defending: { tackles: 3, blocks: 1, clearances: 2, duels_won: 4, aerials_won: 0 } }] };
const lineups = { home: { confirmed: true, starters: [{ player_id: 'p_one', pitch_x: 0.36 }], subs: [] } };

test('advanced extras map from live provider paths, fall back to match stats, and stay null when absent', () => {
  const p = matchPlayers(match, basic(), advanced, lineups)[0];
  assert.deepEqual([p.metrics.xgChain, p.metrics.xgBuildup, p.metrics.vaep, p.metrics.carriesIntoBox, p.metrics.takeOnsWon, p.metrics.duelsWon, p.metrics.aerialsWon, p.metrics.clearances, p.metrics.blocks], [1.27, 0.4, 0.92, 1, 0, 4, 0, 2, 1]);
  const fallback = matchPlayers(match, basic(), null, lineups)[0];
  assert.equal(fallback.metrics.duelsWon, 7); assert.equal(fallback.metrics.clearances, 9);
  assert.equal(fallback.metrics.xgChain, null); assert.equal(fallback.metrics.blocks, null);
});

test('aggregation sums extras across appearances and nulls them when any appearance lacks the feed', () => {
  const a = matchPlayers(match, basic(90), advanced, lineups), b = matchPlayers({ ...match, id: 'm_DEF456' }, basic(60), advanced, lineups);
  const p = aggregatePlayers([a, b])[0];
  assert.equal(p.minutes, 150); assert.equal(p.metrics.xgChain, 2.54); assert.equal(p.metrics.duelsWon, 8); assert.equal(p.role, 'DEF');
  const partial = aggregatePlayers([a, matchPlayers(match, basic(60), null, lineups)])[0];
  assert.equal(partial.metrics.xgChain, null); assert.equal(partial.coverage.xgChain, 1);
  assert.equal(partial.metrics.duelsWon, 11); // match-stat fallback keeps coverage complete
});

test('snapshot parser accepts PitchAPI snapshots only and normalizes metrics', () => {
  const p = player('p', 'MID', 900, { xg: 1 }); delete (p.metrics as Partial<typeof p.metrics>).vaep;
  const parsed = parseSnapshot({ version: 1, source: 'PitchAPI', season: '2026/2027', updatedAt: 'x', matches: 3, players: [{ ...p, personal: true }, { id: 1 }] })!;
  assert.equal(parsed.players.length, 1); assert.equal(parsed.players[0].metrics.vaep, null); assert.equal(parsed.players[0].personal, undefined);
  assert.equal(parsed.snapshot?.seasonLabel, '2026/2027');
  for (const bad of [null, {}, { version: 1, source: 'Demo', season: 's', players: [p] }, { version: 1, source: 'PitchAPI', season: 's', players: [] }]) assert.equal(parseSnapshot(bad), null);
});

test('snapshot script: skips cleanly without key or cache, and rebuilds from the cache without a key', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'pl-')), cache = path.join(root, 'cache'), out = path.join(root, 'out');
  const run = () => execFileSync(process.execPath, ['--import', 'tsx', 'scripts/fetch-pl-stats.mjs'], { env: { ...process.env, PITCHAPI_KEY: '', PL_CACHE_DIR: cache, PL_OUT_DIR: out }, encoding: 'utf8' });
  assert.match(run(), /skipping/); assert.equal(existsSync(path.join(out, 'players.json')), false);
  mkdirSync(path.join(cache, '2026-2027'), { recursive: true });
  writeFileSync(path.join(cache, 'league.json'), JSON.stringify({ id: 'l_4WFCIZ', name: 'Premier League', country_code: 'ENG', seasons: ['2026/2027'] }));
  writeFileSync(path.join(cache, '2026-2027', 'index.json'), JSON.stringify({ season: '2026/2027', fetchedAt: '2026-11-28T04:30:00Z', matches: [match, { ...match, id: 'm_LATER1', status: 'scheduled' }] }));
  writeFileSync(path.join(cache, '2026-2027', `${match.id}.json`), JSON.stringify({ id: match.id, players: { data: basic() }, advanced: { data: advanced }, lineups: { data: lineups }, shots: { unavailable: true, checkedAt: 'x' }, momentum: { data: { match_id: match.id, points: [] } }, network: { unavailable: true, checkedAt: 'x' } }));
  run();
  const snapshot = JSON.parse(readFileSync(path.join(out, 'players.json'), 'utf8'));
  assert.equal(snapshot.season, '2026/2027'); assert.equal(snapshot.snapshot.seasonLabel, '2026/27'); assert.equal(snapshot.matches, 1);
  assert.equal(snapshot.players[0].metrics.xgChain, 1.27); assert.ok(parseSnapshot(snapshot));
  const index = JSON.parse(readFileSync(path.join(out, 'index.json'), 'utf8')); assert.equal(index.latest, '2026-2027');
  const bundle = JSON.parse(readFileSync(path.join(out, '2026-2027', 'matches', `${match.id}.json`), 'utf8'));
  assert.equal(bundle.shots, null); assert.deepEqual(bundle.momentum.points, []);
  assert.equal(JSON.parse(readFileSync(path.join(out, '2026-2027', 'matches.json'), 'utf8')).matches.length, 1);
});

test('xA is zero only when the provider omits it for a player with zero chances created', () => {
  const withChances = (n: number | null) => [{ player: { id: 'p_one', name: 'Player One' }, team_id: 't_home', stats: [{ stats: { m: { key: 'minutes_played', stat: { value: 90 } }, ...(n === null ? {} : { c: { key: 'chances_created', stat: { value: n } } }) } }] }];
  assert.equal(matchPlayers(match, withChances(0), null, lineups)[0].metrics.xa, 0);
  assert.equal(matchPlayers(match, withChances(2), null, lineups)[0].metrics.xa, null);
  assert.equal(matchPlayers(match, withChances(null), null, lineups)[0].metrics.xa, null);
});

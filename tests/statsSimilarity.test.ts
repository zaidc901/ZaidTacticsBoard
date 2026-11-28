import test from 'node:test';
import assert from 'node:assert/strict';
import type { PlayerRole, PlayerStats } from '../src/types/stats';
import { emptyCoverage, emptyMetrics } from '../src/utils/statsMetrics';
import { cosineSimilarity, similarPlayers } from '../src/utils/statsSimilarity';
import { dailyPlayer, hashString, hintsFor, judgeGuess, puzzleNumber, puzzlePool, recordResult, emptyStreak, seededRandom, shareText, utcDateKey, visibleStreak } from '../src/utils/dailyPuzzle';

function player(id: string, role: PlayerRole, minutes: number, shape: number[], club = 'Club ' + id): PlayerStats {
  const metrics = emptyMetrics();
  const keys = ['npxg', 'shots', 'xgot', 'xa', 'keyPasses', 'sca', 'passesIntoBox', 'progressivePasses', 'progressiveCarries', 'carriesIntoBox', 'xT', 'tackles', 'interceptions', 'duelsWon'] as const;
  keys.forEach((k, i) => { metrics[k] = (shape[i % shape.length]) * minutes / 90; });
  return { id, name: `Player ${id}`, club, teamId: 't_' + club, role, minutes, appearances: 10, metrics, coverage: emptyCoverage() };
}
const attackers = [1, 2, 3, 4, 5, 6, 7, 8].map(i => player(`a${i}`, 'FWD', 900 + i * 10, [i, i, i, i, 1, 1, 1, 1, 8 - i, 8 - i]));
const defenders = [1, 2, 3, 4, 5, 6, 7].map(i => player(`d${i}`, 'DEF', 1000, [1, 1, 1, 1, i, i, i, i, 9 - i, 9 - i]));
const all = [...attackers, ...defenders, player('short', 'FWD', 200, [7, 7, 7, 7, 1, 1, 1, 1, 1, 1]), { ...player('mine', 'FWD', 1200, [7, 7, 7, 7, 1, 1, 1, 1, 1, 1]), personal: true }];

test('cosine similarity is 1 for identical profiles, -1 for mirrored, null with too little overlap', () => {
  assert.equal(cosineSimilarity({ a: 90, b: 10, c: 70, d: 30 }, { a: 90, b: 10, c: 70, d: 30 }), 1);
  assert.ok(Math.abs(cosineSimilarity({ a: 90, b: 10, c: 70, d: 30 }, { a: 10, b: 90, c: 30, d: 70 })! + 1) < 1e-9);
  assert.equal(cosineSimilarity({ a: 90, b: null, c: 70 }, { a: 80, b: 20, c: 60 }), null);
  // Scale of deviation does not matter, only its direction.
  assert.ok(Math.abs(cosineSimilarity({ a: 100, b: 0, c: 75, d: 25 }, { a: 75, b: 25, c: 62.5, d: 37.5 })! - 1) < 1e-9);
});

test('similar players are same-role, ≥450 minutes, exclude self/personal, and rank nearest first', () => {
  const target = attackers[6];
  const result = similarPlayers(target, all);
  assert.equal(result.length, 5);
  assert.ok(result.every(r => r.player.role === 'FWD' && r.player.minutes >= 450 && !r.player.personal && r.player.id !== target.id));
  assert.ok(['a6', 'a8'].includes(result[0].player.id), `nearest neighbour should be adjacent, got ${result[0].player.id}`);
  assert.equal(result.at(-1)!.player.id === 'a1' || result.every(r => r.player.id !== 'a1'), true);
  for (let i = 1; i < result.length; i++) assert.ok(result[i - 1].similarity >= result[i].similarity);
  assert.ok(!result.some(r => r.player.id === 'short' || r.player.id === 'mine'));
});

test('daily seed is deterministic, date-dependent and independent of player order', () => {
  assert.equal(hashString('2026/2027|2026-12-03'), hashString('2026/2027|2026-12-03'));
  const r1 = seededRandom(42), r2 = seededRandom(42);
  assert.deepEqual([r1(), r1(), r1()], [r2(), r2(), r2()]);
  const pool = [...attackers, ...defenders];
  const a = dailyPlayer(pool, '2026-12-03', '2026/2027');
  const b = dailyPlayer([...pool].reverse(), '2026-12-03', '2026/2027');
  assert.ok(a); assert.equal(a!.id, b!.id);
  const picks = new Set(Array.from({ length: 30 }, (_, i) => dailyPlayer(pool, utcDateKey(new Date(Date.UTC(2026, 11, 1 + i))), '2026/2027')!.id));
  assert.ok(picks.size > 5, 'different days should give different players');
  assert.equal(dailyPlayer([], '2026-12-03', 'x'), null);
  assert.ok(puzzlePool(all).every(p => p.minutes >= 900 && !p.personal));
});

test('daily date key uses UTC and puzzle numbers count days', () => {
  assert.equal(utcDateKey(new Date('2026-12-03T23:30:00-05:00')), '2026-12-04');
  assert.equal(puzzleNumber('2026-11-28'), 1);
  assert.equal(puzzleNumber('2026-12-03'), 6);
});

test('hints unlock one per wrong guess and judge gives partial credit', () => {
  const answer = attackers[0];
  assert.deepEqual(hintsFor(answer, 0).map(h => h.kind), ['role']);
  assert.deepEqual(hintsFor(answer, 9).map(h => h.kind), ['role', 'club', 'minutes', 'initial']);
  assert.equal(judgeGuess(answer, answer), 'correct');
  assert.equal(judgeGuess({ ...attackers[1], club: answer.club, teamId: answer.teamId }, answer), 'club');
  assert.equal(judgeGuess(attackers[1], answer), 'role');
  assert.equal(judgeGuess(defenders[0], answer), 'miss');
  const text = shareText('2026-12-03', ['miss', 'role', 'correct']);
  assert.match(text, /#6 3\/5/); assert.match(text, /⬛🟦🟩⬜⬜/);
  assert.match(shareText('2026-12-03', ['miss', 'miss', 'miss', 'miss', 'miss']), /X\/5/);
});

test('streak continues on consecutive solved days, resets on a loss or gap, and is idempotent', () => {
  let s = recordResult(emptyStreak(), '2026-12-01', ['a'], true);
  s = recordResult(s, '2026-12-02', ['a'], true);
  assert.equal(s.current, 2);
  assert.equal(recordResult(s, '2026-12-02', ['a'], true).current, 2);
  assert.equal(visibleStreak(s, '2026-12-03'), 2);
  assert.equal(visibleStreak(s, '2026-12-05'), 0);
  assert.equal(recordResult(s, '2026-12-04', ['a'], true).current, 1);
  const lost = recordResult(s, '2026-12-03', ['a', 'b', 'c', 'd', 'e'], false);
  assert.equal(lost.current, 0); assert.equal(lost.best, 2);
});
test('daily answer survives the snapshot refresh adding or dropping other players', () => {
  const pool = [...attackers, ...defenders];
  const answer = dailyPlayer(pool, '2026-12-03', '2026/2027')!;
  const extra = player('new', 'MID', 950, [3, 3, 3, 3, 3, 3, 3, 3, 3, 3]);
  const others = pool.filter(p => p.id !== answer.id);
  const shrunk = [answer, ...others.slice(2)];
  for (const variant of [[...pool, extra], shrunk]) {
    const next = dailyPlayer(variant, '2026-12-03', '2026/2027')!;
    if (puzzlePool(variant).some(p => p.id === answer.id)) assert.equal(next.id, answer.id);
  }
});

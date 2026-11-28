import test from 'node:test';
import assert from 'node:assert/strict';
import { findPlayerRow, matchStatsToSquad, normalizePlayerName, parseStatsTable } from '../src/utils/boardStatsImport';
import { cardFromSnapshot, playerCardData, snapshotPlayerFor, statsPlayerHash } from '../src/utils/boardPlayerStats';
import { emptyCoverage, emptyMetrics } from '../src/utils/statsMetrics';
import type { Player } from '../src/types/domain';
import type { PlayerStats, StatsDataset } from '../src/types/stats';

const boardPlayer = (fullName: string, displayName = '', extra: Partial<Player> = {}) => ({
  id: `b-${fullName}`, teamId: 'team-1', fullName, displayName, number: 7, position: 'MF', x: 0.5, y: 0.5,
  color: '#db0007', secondaryColor: '#fff', outline: '#fff', opacity: 1, labelPosition: 'bottom', markerStyle: 'circle',
  starter: true, locked: false, hidden: false, zIndex: 1, flag: 'arsenal', ...extra,
}) as Player;

const statsPlayer = (id: string, name: string, club: string, role: PlayerStats['role'] = 'MID', metrics: Partial<PlayerStats['metrics']> = {}): PlayerStats => ({
  id, name, club, teamId: 't', role, minutes: 900, appearances: 10, metrics: { ...emptyMetrics(), ...metrics }, coverage: emptyCoverage(),
});

const dataset: StatsDataset = {
  version: 1, source: 'PitchAPI', season: '2026/2027', updatedAt: '2026-11-28T00:00:00Z', matches: 100,
  snapshot: { competition: 'Premier League', seasonLabel: '2026/27' },
  players: [
    statsPlayer('p_saka', 'Bukayo Saka', 'Arsenal', 'MID', { goals: 3, assists: 0, xa: 1.29, progressivePasses: 7, xg: 3.7 }),
    statsPlayer('p_gab', 'Gabriel dos Santos Magalhães', 'Arsenal', 'DEF', { goals: 1, assists: 0, tackles: 9, interceptions: 5 }),
    statsPlayer('p_ode', 'Martin Ødegaard', 'Arsenal', 'MID'),
    statsPlayer('p_jesus_ars', 'Gabriel Jesus', 'Arsenal', 'FWD'),
    statsPlayer('p_moved', 'Jack Grealish', 'Everton / Manchester City', 'MID'),
    statsPlayer('p_other_saka', 'Bukayo Saka', 'Chelsea', 'MID'),
    statsPlayer('p_raya', 'David Raya', 'Arsenal', 'GK', { goals: 0, assists: 0, passAccuracy: 61.86, touches: 568 }),
  ],
};

test('normalizes accents and punctuation for cross-source matching', () => {
  assert.equal(normalizePlayerName('Martin Ødegaard'), 'martin odegaard');
  assert.equal(normalizePlayerName("N'Golo Kanté"), 'n golo kante');
});

test('matches board players to the snapshot within their own club only', () => {
  assert.equal(snapshotPlayerFor(dataset, boardPlayer('Bukayo Saka', 'SAKA'))?.id, 'p_saka');
  assert.equal(snapshotPlayerFor(dataset, boardPlayer('Martin Odegaard', 'ODEGAARD'))?.id, 'p_ode');
  assert.equal(snapshotPlayerFor(dataset, boardPlayer('Jack Grealish', 'GREALISH', { flag: 'everton' }))?.id, 'p_moved', 'transferred players match either club');
  assert.equal(snapshotPlayerFor(dataset, boardPlayer('Jack Grealish', 'GREALISH', { flag: 'manchester-city' }))?.id, 'p_moved');
});

test('never guesses between two players who share a name part', () => {
  // "Gabriel" alone is ambiguous between Gabriel Magalhães and Gabriel Jesus.
  assert.equal(findPlayerRow(dataset.players.filter(p => p.club === 'Arsenal'), p => [p.name], { fullName: 'Gabriel', displayName: 'GABRIEL' }), undefined);
  // The surname still identifies the right one.
  assert.equal(snapshotPlayerFor(dataset, boardPlayer('Gabriel Magalhães', 'GABRIEL'))?.id, 'p_gab');
});

test('non-Premier-League presets and unnamed markers get no snapshot stats', () => {
  assert.equal(snapshotPlayerFor(dataset, boardPlayer('Bukayo Saka', 'SAKA', { flag: 'england' })), undefined);
  assert.equal(snapshotPlayerFor(dataset, boardPlayer('', '')), undefined);
  assert.equal(snapshotPlayerFor(null, boardPlayer('Bukayo Saka')), undefined);
});

test('cards show role-specific numbers and link to Stats Analysis', () => {
  const saka = cardFromSnapshot(dataset.players[0], dataset);
  assert.deepEqual(saka.tiles.map(t => t.label), ['Apps', 'Mins', 'Goals', 'Assists', 'xA', 'Prog. pass']);
  assert.equal(saka.tiles.find(t => t.label === 'xA')?.value, '1.3');
  assert.equal(saka.statsPlayerId, 'p_saka');
  assert.equal(saka.footer, 'PL 2026/27');
  const raya = cardFromSnapshot(dataset.players.at(-1)!, dataset);
  assert.deepEqual(raya.tiles.map(t => t.label), ['Apps', 'Mins', 'Pass %', 'Touches'], 'keepers skip zero goals/assists');
  assert.equal(statsPlayerHash('p_saka'), '#stats/player/p_saka');
});

test('pasted stats take priority over the snapshot', () => {
  const card = playerCardData(boardPlayer('Bukayo Saka', 'SAKA', { stats: { goals: 9, season: 'Custom' } }), dataset);
  assert.equal(card.live, false);
  assert.deepEqual(card.tiles, [{ label: 'Goals', value: '9' }]);
  assert.equal(card.statsPlayerId, undefined);
});

test('parses pasted CSV and spreadsheet tables with common header aliases', () => {
  const csv = parseStatsTable('﻿Player,MP,Gls,Ast,Min,xG\n"Saka, Bukayo",12,5,4,"1,080",3.2');
  assert.equal(csv.error, undefined);
  assert.deepEqual(csv.rows[0], { name: 'Saka, Bukayo', stats: { apps: 12, goals: 5, assists: 4, minutes: 1080, xg: 3.2 } });
  const tsv = parseStatsTable('Name\tApps\tNation\nMartin Odegaard\t10\tNorway');
  assert.deepEqual(tsv.rows[0].stats, { apps: 10, nationality: 'Norway' });
  assert.match(parseStatsTable('Goals,Apps\n1,2').error ?? '', /Name/);
  assert.match(parseStatsTable('Name').error ?? '', /header row and at least one/);
});

test('matches pasted rows to the squad, reporting only real matches', () => {
  const squad = [boardPlayer('Bukayo Saka', 'SAKA'), boardPlayer('Martin Ødegaard', 'ODEGAARD'), boardPlayer('David Raya', 'RAYA')];
  const { rows } = parseStatsTable('Name,Goals\nBukayo Saka,5\nMartin Odegaard,2\nNot A Player,1');
  const matched = matchStatsToSquad(rows, squad);
  assert.deepEqual(Object.keys(matched).sort(), ['b-Bukayo Saka', 'b-Martin Ødegaard']);
});

test('a surname never matches someone else\'s first name', () => {
  const rows = [{ name: 'Bradley Barcola' }, { name: 'Alisson Becker' }];
  assert.equal(findPlayerRow(rows, r => [r.name], { fullName: 'Conor Bradley', displayName: 'BRADLEY' }), undefined);
  assert.equal(findPlayerRow(rows, r => [r.name], { fullName: 'Alisson', displayName: 'ALISSON' })?.name, 'Alisson Becker');
});

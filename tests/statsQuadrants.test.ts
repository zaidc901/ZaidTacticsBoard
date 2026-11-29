import test from 'node:test';
import assert from 'node:assert/strict';
import { countQuadrants, linearFit, percentileRank, quadrantNames, quadrantOf, quantile, rankWording, splitValue } from '../src/utils/statsQuadrants';

test('split lines sit at the mean, median, top 25% or a custom value', () => {
  const values = [1, 2, 3, 4, 100];
  assert.equal(splitValue(values, 'mean'), 22);
  assert.equal(splitValue(values, 'median'), 3);
  assert.equal(splitValue(values, 'p75'), 4);
  assert.equal(splitValue(values, 'custom', 2.5), 2.5);
  assert.equal(splitValue(values, 'custom', null), 22, 'custom without a dragged value falls back to the mean');
  assert.equal(splitValue([], 'mean'), null);
  assert.equal(quantile([10], 0.75), 10);
  assert.equal(quantile([0, 10], 0.25), 2.5);
});

test('points on a split line count as high, and quadrants are counted', () => {
  assert.equal(quadrantOf(5, 5, 5, 5), 'tr');
  assert.equal(quadrantOf(4, 6, 5, 5), 'tl');
  assert.equal(quadrantOf(6, 4, 5, 5), 'br');
  assert.equal(quadrantOf(4, 4, 5, 5), 'bl');
  assert.deepEqual(countQuadrants([{ x: 9, y: 9 }, { x: 1, y: 9 }, { x: 9, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 2 }], 5, 5), { tr: 1, tl: 1, br: 1, bl: 2 });
});

test('quick views get football names, in either axis order', () => {
  const creators = quadrantNames('progressivePasses', 'xa', 'mean');
  assert.equal(creators.tr, 'Complete creators');
  assert.equal(creators.tl, 'Final-ball specialists');
  const swapped = quadrantNames('xa', 'progressivePasses', 'mean');
  assert.equal(swapped.tr, 'Complete creators');
  assert.equal(swapped.br, 'Final-ball specialists', 'high xA on the x axis is now bottom-right');
  assert.equal(swapped.tl, 'Deep progressors');
});

test('other axis pairs get generic names that follow the split', () => {
  assert.deepEqual(quadrantNames('touches', 'blocks', 'mean'), { tr: 'High on both', tl: 'High Blocks only', br: 'High Touches only', bl: 'Below on both' });
  assert.equal(quadrantNames('touches', 'blocks', 'p75').tr, 'Top 25% on both');
});

test('percentile wording reads naturally at both ends', () => {
  const values = Array.from({ length: 100 }, (_, i) => i);
  assert.equal(percentileRank(values, 95), 96);
  assert.equal(rankWording(percentileRank(values, 95)), 'Top 4%');
  assert.equal(rankWording(percentileRank(values, 3)), 'Bottom 4%');
  assert.equal(rankWording(100), 'Top 1%', 'never "Top 0%"');
  assert.equal(rankWording(null), '');
});

test('trend line is a least-squares fit and needs spread in x', () => {
  const fit = linearFit([{ x: 0, y: 1 }, { x: 1, y: 3 }, { x: 2, y: 5 }]);
  assert.ok(fit);
  assert.ok(Math.abs(fit.slope - 2) < 1e-9);
  assert.ok(Math.abs(fit.intercept - 1) < 1e-9);
  assert.equal(linearFit([{ x: 1, y: 1 }, { x: 1, y: 2 }, { x: 1, y: 3 }]), null);
  assert.equal(linearFit([{ x: 1, y: 1 }]), null);
});

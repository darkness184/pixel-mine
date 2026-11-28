import assert from 'node:assert/strict';
import test from 'node:test';
import { worldMode, worldRows, worldSlots } from '../mods/pixel-mine/world.js';

test('only a saved world preference selects World View', () => {
  assert.equal(worldMode('world'), 'world');
  for (const saved of ['cards', null, undefined, 'unknown']) assert.equal(worldMode(saved), 'cards');
});

test('initial positions are deterministic and survive agent reorder, removal and replacement', () => {
  const initial = worldSlots(['c', 'a', 'b', 'd']);
  assert.deepEqual([...initial], [['a', 0], ['b', 1], ['c', 2], ['d', 3]]);
  const retained = worldSlots(['d', 'e', 'a', 'c'], initial);
  assert.deepEqual([...retained].sort(), [['a', 0], ['c', 2], ['d', 3], ['e', 1]]);
  assert.equal(retained.has('b'), false);
});

test('1, 2, 4 and 7 characters fit three lanes at all supported widths', () => {
  for (const width of [350, 395, 450]) {
    for (const count of [1, 2, 4, 7]) {
      const ids = Array.from({ length: count }, (_, i) => String(i));
      const rows = worldRows(worldSlots(ids), width);
      assert.equal(rows.length, Math.ceil(count / 3));
      assert.deepEqual(rows.flat().filter(Boolean), ids);
      assert.ok(rows.every(row => row.length === 3));
    }
  }
});

test('the world uses fewer lanes below the target range and does not compact a live worker into a vacated slot', () => {
  const slots = worldSlots(['a', 'b', 'c', 'd']);
  assert.deepEqual(worldRows(worldSlots(['c', 'd'], slots), 280), [[null, null], ['c', 'd']]);
  assert.deepEqual(worldRows(worldSlots(['a', 'b']), 140), [['a'], ['b']]);
  assert.deepEqual(worldRows(worldSlots([]), 395), []);
});

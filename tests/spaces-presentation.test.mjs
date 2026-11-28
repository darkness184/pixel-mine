import assert from 'node:assert/strict';
import test from 'node:test';
import { describeSpaces, navigationTarget } from '../mods/pixel-mine-spaces/presentation.js';

test('generated automatic names use human-readable metadata and retain the original name and id', () => {
  const generated = 'mine-live-87a94916-9df0-47b5-a40c-3b172636eefe';
  const spaces = [
    { id: 'automatic', name: generated, folder: 'C:/projects/sakura', named: false },
    { id: 'explicit', name: generated, folder: 'C:/projects/sakura', named: true },
    { id: 'opaque', name: generated, folder: `C:/Temp/${generated}`, named: false },
  ];
  const rows = describeSpaces(spaces, new Map([['automatic', 'Sakura Night']]));
  assert.equal(rows.get('automatic').label, 'Sakura Night');
  assert.equal(rows.get('automatic').fullName, generated);
  assert.equal(rows.get('explicit').label, generated);
  assert.equal(rows.get('opaque').label, generated);
  assert.equal(spaces[0].name, generated);
});

test('duplicate display names receive unique stable suffixes independent of row order', () => {
  const spaces = [
    { id: 'space-1-aa001234', name: 'Moon Mine', named: true },
    { id: 'space-2-bb001234', name: 'moon mine', named: true },
    { id: 'space-3-001235', name: 'Independent', named: true },
  ];
  const rows = describeSpaces(spaces);
  assert.ok(rows.get(spaces[0].id).suffix);
  assert.notEqual(rows.get(spaces[0].id).suffix, rows.get(spaces[1].id).suffix);
  assert.equal(rows.get(spaces[2].id).suffix, '');
  assert.deepEqual(describeSpaces([...spaces].reverse()), rows);
});

test('keyboard movement follows visible order, stays within the list, and handles an empty list', () => {
  assert.equal(navigationTarget(['b', 'a', 'c'], 'b', 'up'), 'b');
  assert.equal(navigationTarget(['b', 'a', 'c'], 'b', 'down'), 'a');
  assert.equal(navigationTarget(['b', 'a', 'c'], 'c', 'home'), 'b');
  assert.equal(navigationTarget(['b', 'a', 'c'], 'a', 'end'), 'c');
  assert.equal(navigationTarget([], 'missing', 'down'), undefined);
});

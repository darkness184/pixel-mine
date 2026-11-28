import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { CHARACTER_NAME_KEY, characterNameKey, resolveCharacterName, submitCharacterName, validateCharacterName } from '../mods/pixel-mine/character-names.js';
import { cardTheme, cardThemeIds, cardLayout, cardRows } from '../mods/pixel-mine/card-theme.js';

const worker = { space: 'space-a', address: 'stable:7', name: 'OpenCode' };
const thunder = { id: 'thunder', name: 'Storm Weaver' };

test('alias validation trims Unicode, counts graphemes and rejects controls', () => {
  assert.deepEqual(validateCharacterName('  Điện 紫電 👩🏽‍💻  '), { value: 'Điện 紫電 👩🏽‍💻' });
  assert.equal(validateCharacterName('か\u3099'.repeat(32)).error, undefined);
  for (const name of ['', '  ', 'a'.repeat(33), 'bad\r', 'line\nbreak', 'Trojan\u202e', '\ud800']) {
    assert.ok(validateCharacterName(name).error, JSON.stringify(name));
  }
});

test('shared aliases persist by assignment identity and are independent of titles and characters', () => {
  const prefs = new Map();
  const read = key => prefs.get(key);
  const write = (key, value) => prefs.set(key, value);
  const duplicate = { ...worker, address: 'stable:8' };
  const elsewhere = { ...worker, space: 'space-b' };
  assert.equal(submitCharacterName('save', '  Code Weaver ', worker, write).error, undefined);
  assert.match(characterNameKey(worker), new RegExp('^' + CHARACTER_NAME_KEY));
  assert.equal(resolveCharacterName({ ...worker, name: 'Renamed terminal' }, { name: 'Solar Lantern' }, read), 'Code Weaver');
  assert.equal(resolveCharacterName(duplicate, thunder, read), thunder.name);
  assert.equal(resolveCharacterName(elsewhere, thunder, read), thunder.name);
  submitCharacterName('save', '星', duplicate, write);
  assert.equal(resolveCharacterName(duplicate, thunder, read), '星');
  submitCharacterName('cancel', 'Discard this', worker, write);
  assert.equal(resolveCharacterName(worker, thunder, read), 'Code Weaver');
  assert.ok(submitCharacterName('save', '', worker, write).error);
  submitCharacterName('reset', '', worker, write);
  assert.equal(resolveCharacterName(worker, thunder, read), thunder.name);
  assert.equal(resolveCharacterName(duplicate, thunder, read), '星');
});

test('malformed preferences and unavailable identity fall back safely', () => {
  assert.equal(resolveCharacterName(worker, thunder, () => ({ value: 'oops' })), thunder.name);
  assert.equal(resolveCharacterName(worker, thunder, () => 'garbled\u0000'), thunder.name);
  assert.equal(resolveCharacterName(worker, thunder, () => { throw Error('unavailable'); }), thunder.name);
  assert.notEqual(characterNameKey({ space: 'a.b', address: 'c' }), characterNameKey({ space: 'a', address: 'b.c' }));
  assert.ok(submitCharacterName('save', 'Nova', {}, () => assert.fail('must not write')).error);
});

test('all eight distinct card themes resolve packaged artwork with a safe fallback', () => {
  assert.deepEqual(cardThemeIds, ['thunder', 'golden', 'amber', 'lavender', 'sakura', 'nao-star', 'luna-moon', 'prism-hanfu']);
  assert.equal(new Set(cardThemeIds.map(id => cardTheme(id).art)).size, 8);
  for (const id of cardThemeIds) {
    for (const asset of [cardTheme(id).art, cardTheme(id).frame]) {
      assert.ok(existsSync(new URL('../' + asset, import.meta.url)));
    }
  }
  assert.equal(cardTheme('retired').art, null);
  assert.equal(cardTheme('retired').emblemIndex, -1);
  assert.equal(cardTheme('thunder'), cardTheme('thunder'));
  assert.equal(cardTheme('prism-hanfu').emblemIndex, 7);
});

test('Cards adapt to measured width with full-width hero and no filler cells', () => {
  assert.equal(cardLayout(244, 7).columns, 1);
  for (const width of [296, 326, 371, 426]) assert.equal(cardLayout(width, 7).columns, 2);
  assert.equal(cardLayout(496, 7).columns, 3);
  assert.equal(cardLayout(496, 1).columns, 1);
  assert.deepEqual(cardRows([1, 2, 3, 4, 5, 6, 7], 3), [[1, 2, 3], [4, 5, 6], [7]]);
  assert.equal(cardLayout(496, 7).cellWidth, 160);
});

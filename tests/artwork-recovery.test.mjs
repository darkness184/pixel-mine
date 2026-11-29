import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { walkSpec } from '../mods/pixel-mine/world-walk.js';

const manifest = JSON.parse(readFileSync(new URL('../docs/artwork-recovery.json', import.meta.url)));
const sha = path => createHash('sha256').update(readFileSync(new URL('../' + path, import.meta.url))).digest('hex').toUpperCase();

test('recovered original runtime PNGs retain the exact owner checkpoint bytes', () => {
  assert.equal(manifest.sourceCommit, 'a1785b96345e001ffa63558687d1b702c8fb1ac7');
  assert.equal(manifest.restoredOriginals.length, 35);
  for (const asset of manifest.restoredOriginals) assert.equal(sha(asset.path), asset.sha256, asset.path);
});

test('recovery preserves Solar Lantern, Prism Hanfu and their hybrid emblem registration', () => {
  assert.equal(manifest.retainedAlternatives.length, 8);
  for (const asset of [...manifest.retainedAlternatives, manifest.compositeEmblems]) assert.equal(sha(asset.path), asset.sha256, asset.path);
});

test('each character keeps the footing calibrated for its selected artwork', () => {
  for (const [id, offset] of Object.entries(manifest.footOffsets)) assert.equal(walkSpec(id).footOffset, offset, id);
});

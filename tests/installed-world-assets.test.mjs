import assert from 'node:assert/strict';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { ISLAND_OCCLUDERS, loadOcclusionAssets } from '../mods/pixel-mine/world-depth.js';
import { ISLAND_BACKGROUND_ASSETS, loadBackgroundAssets } from '../mods/pixel-mine/world-background.js';
import { recoverIslandAssets, SHIPPED_WORLD_DIGESTS } from '../mods/pixel-mine/world-asset-digests.js';

test('Windows digest fallback accepts exact shipped backdrop and foreground assets and rejects a changed PNG', async () => {
  const expected = [...ISLAND_OCCLUDERS, ...ISLAND_BACKGROUND_ASSETS];
  const digests = {};
  for (const { asset } of expected) {
    digests[asset] = createHash('sha256').update(await readFile(new URL('../' + asset, import.meta.url))).digest('hex');
    assert.equal(digests[asset], SHIPPED_WORLD_DIGESTS[asset].toLowerCase());
  }
  const broken = ISLAND_OCCLUDERS[0];
  digests[broken.asset] = '0000';
  const denied = () => { throw new Error('outside granted read root'); };
  const warn = () => {};
  const sky = await recoverIslandAssets(loadBackgroundAssets, ISLAND_BACKGROUND_ASSETS, denied, async () => digests, warn);
  const masks = await recoverIslandAssets(loadOcclusionAssets, ISLAND_OCCLUDERS, denied, async () => digests, warn);
  assert.equal(sky.size, ISLAND_BACKGROUND_ASSETS.length);
  assert.equal(masks.size, ISLAND_OCCLUDERS.length - 1);
  assert.ok(!masks.has(broken.id));
});

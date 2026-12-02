import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DEFAULT_INTERACT_IDS,
  INTERACT_ANIMATIONS,
  INTERACT_SHEET,
  SEATED_FERRY_SPRITE_SCALE,
  interactPose,
  loadInstalledInteractAssets,
  loadInteractAssets,
  resolveInteractPoseForActor,
  validInteractPng,
} from '../mods/pixel-mine/world-interact-art.js';
import { SHIPPED_WORLD_DIGESTS } from '../mods/pixel-mine/world-asset-digests.js';
import { FERRY_PASSENGER_SLOTS } from '../mods/pixel-mine/world-ferry.js';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const APPROVED_INTERACT_DIGESTS = Object.freeze({
  thunder: '7EC903C7022C82F9C4DE2CA9C64DFD96D2870AB7531CE4A685984D1134604F4B',
  golden: 'EACCD5CAD04804FECDF57A2B583BCEAE390BEB9AA7083E24AEBC75D4330E4C09',
  amber: '09DB52E5E4B233BB2222F3A0D4927F90CBBD4A367957C7B8CA9386CA2032CDAC',
  lavender: '7D2AB47077FF03392028E40ACD5130D32CE54B110DEDD373968D6C286820931C',
  sakura: 'E5EFDACA9663F0633B7BA23F3B0B1DE01B19A1466B9BC8D74BE73BD574949E20',
  'nao-star': '2CA12D94DC01429D093E9BA2691E9A7B5C3F9D2390E0851C7250CE1DEA0DA16B',
  'luna-moon': '0A08D7D563EDBA9C0FF5D53A20A9A43DF246731616263FE04FD7D5ADFB31BB8F',
  'prism-hanfu': 'F9372264B0187DF1F638926DD0086820BD9AD6FD45A4458D5BC583784520F006',
});

test('23H.2: all eight approved interact.png atlases exist with exact SHA-256 digests, valid 512x640 RGBA8 CRCs, and digest registry entries', async () => {
  assert.equal(DEFAULT_INTERACT_IDS.length, 8);
  for (const id of DEFAULT_INTERACT_IDS) {
    const rel = `mods/pixel-mine/sprites/chibi/${id}/interact.png`;
    const bytes = await fs.readFile(path.join(REPO, rel));
    const sha = crypto.createHash('sha256').update(bytes).digest('hex').toUpperCase();
    assert.equal(sha, APPROVED_INTERACT_DIGESTS[id], `SHA mismatch for ${id}`);
    assert.equal(SHIPPED_WORLD_DIGESTS[rel], APPROVED_INTERACT_DIGESTS[id], `Digest registry mismatch for ${id}`);
    assert.equal(validInteractPng(bytes, INTERACT_SHEET), true, `PNG/CRC validation failed for ${id}`);
  }

  const warnings = [];
  const loaded = await loadInteractAssets(rel => fs.readFile(path.join(REPO, rel)), { warn: m => warnings.push(m) });
  assert.equal(loaded.size, 8);
  assert.equal(warnings.length, 0);
});

test('23H.2: missing or corrupt optional interact.png degrades safely to character fallback without crashing or hiding actor', async () => {
  const warnings = [];
  const loaded = await loadInstalledInteractAssets(
    async rel => {
      if (rel.includes('thunder')) return new Uint8Array([1, 2, 3, 4]); // corrupt
      if (rel.includes('custom-ninth')) throw new Error('ENOENT'); // legacy/custom character without interact.png
      return fs.readFile(path.join(REPO, rel));
    },
    null,
    { ids: ['thunder', 'golden', 'custom-ninth'], warn: m => warnings.push(m) },
  );

  assert.equal(loaded.has('golden'), true);
  assert.equal(loaded.has('thunder'), false, 'Corrupt PNG must be rejected');
  assert.equal(loaded.has('custom-ninth'), false, 'Missing optional PNG must degrade gracefully');
  assert.equal(warnings.length, 2);

  // Fallback resolution returns undefined (so scene.js renders actor's own atlas.png/walk.png!)
  assert.equal(resolveInteractPoseForActor({ interactSpec: null, heldSample: { elapsedMs: 100 } }), undefined);
});

test('23H.2: pose selection follows exact row/column/timing contract, directional seating, waterline flag, and Blocked/Error priority', () => {
  // Held struggle: Row 0, 4 frames @ 140ms
  const held0 = resolveInteractPoseForActor({ interactSpec: INTERACT_SHEET, heldSample: { elapsedMs: 0 } });
  const held1 = resolveInteractPoseForActor({ interactSpec: INTERACT_SHEET, heldSample: { elapsedMs: 140 } });
  assert.equal(held0.row, 0);
  assert.equal(held0.index, 0);
  assert.equal(held1.index, 1);

  // Shy vs Pout refusal: Row 1 cols 0-1 vs cols 2-3
  const shy = resolveInteractPoseForActor({ interactSpec: INTERACT_SHEET, proximitySample: { reactionId: 'shy_blush', elapsedMs: 220 } });
  const pout = resolveInteractPoseForActor({ interactSpec: INTERACT_SHEET, proximitySample: { reactionId: 'pout', elapsedMs: 200 } });
  assert.equal(shy.row, 1);
  assert.equal(shy.index, 1);
  assert.equal(pout.row, 1);
  assert.equal(pout.index, 3);

  // Happy swim (Row 2) vs Fearful swim (Row 3), both marked preCroppedWaterline=true (no double-crop!)
  const happySwim = resolveInteractPoseForActor({ interactSpec: INTERACT_SHEET, swimSample: { panic: false, elapsedMs: 440 } });
  const fearfulSwim = resolveInteractPoseForActor({ interactSpec: INTERACT_SHEET, swimSample: { panic: true, elapsedMs: 280 } });
  assert.equal(happySwim.row, 2);
  assert.equal(happySwim.index, 2);
  assert.equal(happySwim.preCroppedWaterline, true);
  assert.equal(fearfulSwim.row, 3);
  assert.equal(fearfulSwim.index, 2);
  assert.equal(fearfulSwim.preCroppedWaterline, true);

  // Explicit East/West ferry seating (Row 4 cols 0-1 right, cols 2-3 left; zero unsupported mirroring)
  const sitRight = resolveInteractPoseForActor({ interactSpec: INTERACT_SHEET, aboard: true, facing: 'right', now: 320 });
  const sitLeft = resolveInteractPoseForActor({ interactSpec: INTERACT_SHEET, aboard: true, facing: 'left', now: 320 });
  assert.equal(sitRight.row, 4);
  assert.equal(sitRight.index, 1);
  assert.equal(sitLeft.row, 4);
  assert.equal(sitLeft.index, 3);
  assert.equal(SEATED_FERRY_SPRITE_SCALE, 0.84);
  assert.equal(Math.abs(FERRY_PASSENGER_SLOTS.right[1].dx - FERRY_PASSENGER_SLOTS.right[0].dx), 28);

  // Blocked / Error warnings NEVER overridden by decorative interact poses
  assert.equal(resolveInteractPoseForActor({ interactSpec: INTERACT_SHEET, statusKind: 'blocked', swimSample: { panic: true, elapsedMs: 100 } }), undefined);
  assert.equal(resolveInteractPoseForActor({ interactSpec: INTERACT_SHEET, statusKind: 'error', aboard: true, facing: 'right', now: 100 }), undefined);
  assert.equal(interactPose(INTERACT_SHEET, 'nonexistent', 0), undefined);
  assert.equal(Object.keys(INTERACT_ANIMATIONS).length, 7);
});

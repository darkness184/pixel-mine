import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DEFAULT_INTERACT_IDS,
  FERRY_BOAT_RENDER_SCALE,
  INTERACT_ANCHORS,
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
import { FERRY_PASSENGER_SLOTS, passengerSeatPosition } from '../mods/pixel-mine/world-ferry.js';
import { WorldMotion2D } from '../mods/pixel-mine/world-motion-2d.js';
import { WorldStageController } from '../mods/pixel-mine/world-stage.js';
import { layoutStageLabels } from '../mods/pixel-mine/world-ui-layout.js';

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
  assert.equal(FERRY_BOAT_RENDER_SCALE, 1.55);
  assert.equal(SEATED_FERRY_SPRITE_SCALE, 0.64);
  assert.equal(Math.abs(FERRY_PASSENGER_SLOTS.right[1].dx - FERRY_PASSENGER_SLOTS.right[0].dx), 50);
  assert.equal(Math.abs(FERRY_PASSENGER_SLOTS.left[1].dx - FERRY_PASSENGER_SLOTS.left[0].dx), 50);

  // Blocked / Error warnings NEVER overridden by decorative interact poses
  assert.equal(resolveInteractPoseForActor({ interactSpec: INTERACT_SHEET, statusKind: 'blocked', swimSample: { panic: true, elapsedMs: 100 } }), undefined);
  assert.equal(resolveInteractPoseForActor({ interactSpec: INTERACT_SHEET, statusKind: 'error', aboard: true, facing: 'right', now: 100 }), undefined);
  assert.equal(interactPose(INTERACT_SHEET, 'nonexistent', 0), undefined);
  assert.equal(Object.keys(INTERACT_ANIMATIONS).length, 7);
});

test('23H.3: WorldStageController propagates aboard/swimming and resolves dedicated seated frames with clean 2-passenger separation at 100% zoom', () => {
  const motion = new WorldMotion2D({ rng: () => 0.5 });
  const workers = [
    { key: 'a1', status: { label: 'Idle' }, character: { id: 'thunder' } },
    { key: 'a2', status: { label: 'Idle' }, character: { id: 'golden' } },
  ];
  motion.sync({ space: 's1', workers, now: 1000 });
  const boatX = 600;
  const boatY = 1220;

  for (const facing of ['right', 'left']) {
    const seat0 = passengerSeatPosition(boatX, boatY, facing, 0);
    const seat1 = passengerSeatPosition(boatX, boatY, facing, 1);
    assert.equal(motion.boardFerry('a1', seat0, 1100), true);
    assert.equal(motion.boardFerry('a2', seat1, 1100), true);
    motion.moveFerryPassenger('a1', seat0.x, seat0.y, facing);
    motion.moveFerryPassenger('a2', seat1.x, seat1.y, facing);

    const stage = new WorldStageController({ width: 430, height: 390, mode: 'explore', zoom: 1.0 });
    stage.setWorldBounds(1536, 1568);
    stage.sync({ space: 's1', keys: ['a1', 'a2'], width: 430, height: 390, motion });
    stage.locateActor('a1', { follow: false });
    const projected = stage.projected();
    assert.equal(projected.length, 2);

    // Depth ordering: rear seat (a2, smaller y) paints before front seat (a1, larger y)
    assert.equal(projected[0].key, 'a2');
    assert.equal(projected[1].key, 'a1');
    assert.equal(projected[0].aboard, true, 'WorldStageController must propagate aboard=true');
    assert.equal(projected[1].aboard, true, 'WorldStageController must propagate aboard=true');

    // Both passengers resolve dedicated Row 4 sit_right / sit_left frames (NOT standing atlas.png!)
    const expectedAnim = facing === 'left' ? 'sit_left' : 'sit_right';
    const expectedCols = facing === 'left' ? [2, 3] : [0, 1];
    for (const pos of projected) {
      const pose = resolveInteractPoseForActor({
        interactSpec: INTERACT_SHEET,
        statusKind: 'idle',
        aboard: pos.aboard,
        facing: pos.facing,
        now: 1200,
      });
      assert.equal(pose?.sheet, 'interact.png');
      assert.equal(pose?.row, 4);
      assert.equal(pose?.animId, expectedAnim);
      assert.equal(pose?.seated, true);
      assert.ok(expectedCols.includes(pose?.index));
    }

    // Visual separation at 100% zoom: horizontal separation >= 20px vs ~22px visible seated width (clear faces & bow lantern)
    const dxPx = Math.abs(projected[1].screenX - projected[0].screenX);
    const seatedCellPx = Math.round(stage.spriteSize * SEATED_FERRY_SPRITE_SCALE);
    const boatCellPx = Math.round(128 * stage.camera.scale * FERRY_BOAT_RENDER_SCALE);
    assert.ok(dxPx >= 20, `Expected >=20px horizontal seat separation at 100% zoom, got ${dxPx}`);
    assert.ok(seatedCellPx <= Math.round(boatCellPx * 0.5), `Seated cell (${seatedCellPx}px) must fit compactly inside boat (${boatCellPx}px)`);
    assert.equal(INTERACT_ANCHORS.seated[1], 118);
  }
});

test('23H.3: aboard Smart Labels stay compact even when active, while Blocked/Error warnings and intentional hover expand cleanly', () => {
  const projected = [
    { key: 'p1', visible: true, screenX: 200, screenY: 200, aboard: true, swimming: false, isFollowed: true },
    { key: 'p2', visible: true, screenX: 178, screenY: 198, aboard: true, swimming: false, isFollowed: false },
  ];
  const makeWorkers = ({ p2Status = { label: 'Idle', kind: 'idle' }, p2Hovered = false } = {}) => new Map([
    ['p1', { name: 'codex-1', displayName: 'Thunder Kimono', character: { id: 'thunder', name: 'Thunder Kimono' }, status: { label: 'Idle', kind: 'idle' }, active: false, hovered: false }],
    ['p2', { name: 'codex-2', displayName: 'Solar Lantern', character: { id: 'golden', name: 'Solar Lantern' }, status: p2Status, active: true, hovered: p2Hovered }],
  ]);

  // 1. Normal sailing (even with p2 active tab): neither passenger gets a full 2-line card!
  const normal = layoutStageLabels(projected, makeWorkers(), { stageWidth: 430, stageHeight: 390, spriteSize: 62, zoom: 1.0 });
  assert.notEqual(normal.get('p1')?.mode, 'full');
  assert.notEqual(normal.get('p2')?.mode, 'full');
  assert.ok(['compact', 'indicator'].includes(normal.get('p2')?.mode));

  // 2. Blocked / Error while aboard: warning priority ALWAYS preserves full/warning badge!
  const blocked = layoutStageLabels(projected, makeWorkers({ p2Status: { label: 'Blocked', kind: 'blocked' } }), { stageWidth: 430, stageHeight: 390, spriteSize: 62, zoom: 1.0 });
  assert.ok(['full', 'warning', 'warning-compact'].includes(blocked.get('p2')?.mode));

  // 3. Intentional hover inspection while aboard: expands cleanly to full!
  const hovered = layoutStageLabels(projected, makeWorkers({ p2Hovered: true }), { stageWidth: 430, stageHeight: 390, spriteSize: 62, zoom: 1.0 });
  assert.equal(hovered.get('p2')?.mode, 'full');
});

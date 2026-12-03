import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { WorldProximityController, projectProximityPixels } from '../mods/pixel-mine/world-proximity.js';
import { WorldReactionState } from '../mods/pixel-mine/world-reactions.js';
import { INTERACT_SHEET, resolveInteractPoseForActor } from '../mods/pixel-mine/world-interact-art.js';
import { WorldPickupController, DOUBLE_CLICK_WINDOW_MS, PICKUP_HOLD_MS } from '../mods/pixel-mine/world-pickup.js';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('23J.3A regression: WorldProximityController.sampleFor exposes reactionId & elapsedMs so dedicated shy_refuse/pout_refuse poses actually play', () => {
  const reactions = new WorldReactionState({ enabled: true });
  const personalityStore = {
    get: () => ({
      characterId: 'thunder',
      primaryTrait: 'shy',
      waterPreference: 'neutral',
      boatPreference: 'neutral',
      favoriteZones: [],
      dislikedZones: [],
      reactionIntensity: 'high',
    }),
  };
  const prox = new WorldProximityController({ reactions, personalityStore, enabled: true, rng: () => 0.1 });
  const stage = {
    width: 430,
    height: 390,
    camera: { mode: 'explore', scale: 0.44 },
    screenToMap: (x, y) => ({ x: 740, y: 520, insideMap: true }),
    position: () => ({ x: 736, y: 548, region: 'torii-courtyard', facing: 'right' }),
  };
  const workers = new Map([
    ['k1', { key: 'k1', character: { id: 'thunder' }, agentStatus: 'idle', verifiedAvailable: true }],
  ]);

  const res = prox.handlePointerMove({
    localPos: { x: 200, y: 200 },
    stage,
    workers,
    now: 1000,
  });
  assert.equal(res.triggered, true);

  const sample = prox.sampleFor('k1', 1220);
  assert.ok(sample, 'Expected active proximity sample');
  assert.equal(sample.reactionId, sample.id, 'sampleFor must expose reactionId matching id');
  assert.equal(sample.elapsedMs, 220, 'sampleFor must expose elapsedMs');

  const pose = resolveInteractPoseForActor({
    interactSpec: INTERACT_SHEET,
    statusKind: 'idle',
    proximitySample: sample,
    now: 1220,
  });
  assert.ok(pose, 'Dedicated Row 1 interact pose must resolve during proximity reaction');
  assert.equal(pose.sheet, 'interact.png');
  assert.equal(pose.row, 1);
  assert.ok(pose.animId === 'shy_refuse' || pose.animId === 'pout_refuse');

  // Also verify fallback compatibility if only .id is provided
  const idOnlyPose = resolveInteractPoseForActor({
    interactSpec: INTERACT_SHEET,
    statusKind: 'idle',
    proximitySample: { id: 'shy_blush', elapsedMs: 0 },
    now: 0,
  });
  assert.equal(idOnlyPose?.animId, 'shy_refuse');

  // Crisp contrast-backed proximity VFX pixels stay bounded (<= 12)
  const vfx = projectProximityPixels(sample, { visible: true, screenX: 200, screenY: 200 }, 62);
  assert.ok(vfx.length >= 3 && vfx.length <= 12);
});

test('23J.3A/3F regression: GPUI click-without-mouse-up focuses immediately on release, while dragging >= 6px picks up without focusing', async () => {
  // 1. Source contract check: scene.js bindCharacterPress passes click event to focusWorker; main.js resolves pressed immediately
  const sceneSrc = await fs.readFile(path.join(REPO, 'mods/pixel-mine/scene.js'), 'utf8');
  const mainSrc = await fs.readFile(path.join(REPO, 'mods/pixel-mine/main.js'), 'utf8');
  assert.match(sceneSrc, /focusWorker\(worker,\s*cx,\s*\{\s*fromLabel,\s*event\s*\}\)/);
  assert.match(mainSrc, /this\.worldPickup\?\.phase === 'pressed'/);

  // 2. Controller flow when release is delivered via on_click (no separate on_mouse_up)
  const pickup = new WorldPickupController({ enabled: true });
  const worker = { key: 'a1', pane: 'p1', character: { id: 'thunder' }, agentStatus: 'idle', verifiedAvailable: true };
  const stage = {
    camera: { scale: 1 },
    position: () => ({ x: 736, y: 548, region: 'torii-courtyard', facing: 'right' }),
    screenToMap: () => ({ x: 736, y: 548 }),
  };

  // Single click: down -> click-driven up (< 6px) -> immediate click-focus (zero timeout delay!)
  const d1 = pickup.onActorMouseDown({ actorKey: 'a1', worker, event: { position: { x: 200, y: 200 } }, stage, now: 1000 });
  assert.equal(d1.mode, 'pressed');
  assert.equal(pickup.phase, 'pressed');
  const u1 = pickup.onActorMouseUp({ actorKey: 'a1', event: { position: { x: 201, y: 201 } }, now: 1050 });
  assert.equal(u1.mode, 'click-focus');
  assert.equal(u1.worker.pane, 'p1');
  assert.equal(pickup.phase, 'idle');

  // Click-and-drag (>= 6px): down -> move >= 6px -> promotes directly to held (no terminal focus)
  pickup.onActorMouseDown({ actorKey: 'a1', worker, event: { position: { x: 200, y: 200 } }, stage, now: 2000 });
  const moveRes = pickup.onWindowMouseMove({ event: { position: { x: 212, y: 200 }, pressed_button: 'left' }, stage, motion: { beginHeld: () => true, moveHeld: () => true }, now: 2040 });
  assert.equal(pickup.isHeld('a1'), true);
  assert.equal(moveRes.action, 'drag');
});

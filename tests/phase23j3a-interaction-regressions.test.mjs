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

test('23J.3A regression: GPUI click-without-mouse-up advances first_down -> awaiting_second -> single-click focus, and still allows double-click-and-hold pickup', async () => {
  // 1. Source contract check: scene.js bindCharacterPress passes click event to focusWorker instead of relying on swallowed on_mouse_up
  const sceneSrc = await fs.readFile(path.join(REPO, 'mods/pixel-mine/scene.js'), 'utf8');
  const mainSrc = await fs.readFile(path.join(REPO, 'mods/pixel-mine/main.js'), 'utf8');
  assert.match(sceneSrc, /focusWorker\(worker,\s*cx,\s*\{\s*fromLabel,\s*event\s*\}\)/);
  assert.match(mainSrc, /this\.worldPickup\?\.phase === 'first_down'/);
  assert.match(mainSrc, /after\?\.\(ms,\s*timerCx\s*=>/);

  // 2. Controller flow when release is delivered via on_click (no separate on_mouse_up)
  const scheduled = [];
  const committed = [];
  const pickup = new WorldPickupController({
    enabled: true,
    scheduleDeadline: (ms, fn) => {
      const task = { ms, fn, cancelled: false, cancel() { this.cancelled = true; } };
      scheduled.push(task);
      return task;
    },
    onSingleClickCommit: worker => committed.push(worker),
  });
  const worker = { key: 'a1', pane: 'p1', character: { id: 'thunder' }, agentStatus: 'idle', verifiedAvailable: true };
  const stage = { position: () => ({ x: 736, y: 548, region: 'torii-courtyard', facing: 'right' }), screenToMap: () => ({ x: 736, y: 548 }) };

  // Single click: down -> click-driven up -> timer fires -> focus committed!
  const d1 = pickup.onActorMouseDown({ actorKey: 'a1', worker, event: { position: { x: 200, y: 200 }, click_count: 1 }, stage, now: 1000 });
  assert.equal(d1.mode, 'first-down');
  assert.equal(pickup.phase, 'first_down');
  const u1 = pickup.onActorMouseUp({ actorKey: 'a1', event: { position: { x: 200, y: 200 } }, now: 1050 });
  assert.equal(u1.mode, 'awaiting-second');
  assert.equal(scheduled.length, 1);
  assert.equal(scheduled[0].ms, DOUBLE_CLICK_WINDOW_MS);
  scheduled[0].fn();
  assert.equal(committed.length, 1);
  assert.equal(committed[0].pane, 'p1');
  assert.equal(pickup.phase, 'idle');

  // Double-click and hold: 1st down -> 1st click-up -> 2nd down within window -> cancels single-click focus & arms pickup!
  pickup.onActorMouseDown({ actorKey: 'a1', worker, event: { position: { x: 200, y: 200 }, click_count: 1 }, stage, now: 2000 });
  pickup.onActorMouseUp({ actorKey: 'a1', event: { position: { x: 200, y: 200 } }, now: 2040 });
  const clickTask = scheduled[scheduled.length - 1];
  const d2 = pickup.onActorMouseDown({ actorKey: 'a1', worker, event: { position: { x: 200, y: 200 }, click_count: 2 }, stage, now: 2120 });
  assert.equal(d2.mode, 'arming-pickup');
  assert.equal(clickTask.cancelled, true, '2nd press must cancel deferred single-click focus');
  assert.equal(scheduled[scheduled.length - 1].ms, PICKUP_HOLD_MS);
});

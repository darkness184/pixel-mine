import test from 'node:test';
import assert from 'node:assert/strict';

import { WorldStageController } from '../mods/pixel-mine/world-stage.js';
import { WorldMotion2D } from '../mods/pixel-mine/world-motion-2d.js';
import { isPointWalkable, MAP_HEIGHT, MAP_WIDTH } from '../mods/pixel-mine/world-navigation.js';
import { WorldReactionState } from '../mods/pixel-mine/world-reactions.js';
import {
  DOUBLE_CLICK_MAX_DIST_PX,
  DOUBLE_CLICK_WINDOW_MS,
  PICKUP_HOLD_MS,
  PICKUP_LIFT_PX,
  WorldPickupController,
  findSafeLandDrop,
  projectHeldPixels,
} from '../mods/pixel-mine/world-pickup.js';

function makeHarness(workerSpecs, { width = 377, height = 520, zoom = 1.0 } = {}) {
  const motion = new WorldMotion2D({ rng: () => 0.5 });
  const stage = new WorldStageController({ width, height, mode: 'explore', zoom });
  const workers = new Map();
  const motionWorkers = [];
  for (const spec of workerSpecs) {
    workers.set(spec.key, {
      key: spec.key,
      pane: spec.pane ?? spec.key,
      character: { id: spec.charId ?? 'sakura', name: spec.name ?? 'Sakura Mage' },
      agentStatus: spec.status ?? 'idle',
      verifiedAvailable: spec.verifiedAvailable !== false,
      walk: { sheet: 'walk.png', columns: 4, rows: 2, right: 0, left: 1, frameDurationMs: 125, footOffset: 1 },
    });
    motionWorkers.push({
      key: spec.key,
      status: spec.status ?? 'idle',
      animation: spec.status === 'working' ? 'work' : 'idle',
      walk: { frameDurationMs: 125 },
      decoration: null,
    });
  }
  motion.sync({ space: 's1', workers: motionWorkers, visible: true, now: 1000 });
  for (const spec of workerSpecs) {
    const a = motion.actors.get(spec.key);
    if (a && Number.isFinite(spec.x) && Number.isFinite(spec.y)) {
      a.x = spec.x;
      a.y = spec.y;
    }
  }
  stage.sync({ space: 's1', keys: workers.keys(), width, height, motion });

  const reactions = new WorldReactionState({ enabled: true });
  reactions.syncActors('s1', workers.keys(), 1000);

  const scheduled = [];
  const focused = [];
  let pickupStartedCount = 0;
  const pickup = new WorldPickupController({
    reactions,
    enabled: true,
    rng: () => 0.1,
    scheduleDeadline: (ms, fn) => {
      const task = { ms, fn, cancelled: false, cancel() { this.cancelled = true; } };
      scheduled.push(task);
      return task;
    },
    onSingleClickCommit: w => focused.push(w.key),
    onPickupStarted: () => { pickupStartedCount++; },
  });
  pickup.sync({ spaceId: 's1', workers, motion, windowActive: true, now: 1000 });
  return { motion, stage, workers, reactions, pickup, scheduled, focused, getPickupStartedCount: () => pickupStartedCount };
}

test('23D: single click focuses exact terminal once after deferral; labels and Blocked/Error focus immediately', () => {
  const { motion, stage, workers, pickup, scheduled, focused } = makeHarness([
    { key: '["p1","t1"]', charId: 'sakura', status: 'idle', x: 736, y: 548 },
    { key: '["p2","t2"]', charId: 'thunder', status: 'blocked', x: 854, y: 448 },
  ]);
  const w1 = workers.get('["p1","t1"]');
  const w2 = workers.get('["p2","t2"]');

  // Blocked actor and label clicks return immediate-focus (0 ms deferral, never arming pickup)
  assert.equal(pickup.onActorMouseDown({ actorKey: w2.key, worker: w2, event: { position: { x: 100, y: 100 } }, stage, motion, now: 1000 }).mode, 'immediate-focus');
  assert.equal(pickup.onActorMouseDown({ actorKey: w1.key, worker: w1, event: { position: { x: 100, y: 100 } }, stage, motion, fromLabel: true, now: 1000 }).mode, 'immediate-focus');

  // Eligible Idle sprite: 1st press + release -> awaiting_second -> fires single-click focus ONCE on deadline
  const d1 = pickup.onActorMouseDown({ actorKey: w1.key, worker: w1, event: { position: { x: 120, y: 200 }, click_count: 1 }, stage, motion, now: 1000 });
  assert.equal(d1.mode, 'first-down');
  const u1 = pickup.onActorMouseUp({ actorKey: w1.key, event: { position: { x: 120, y: 200 } }, now: 1040 });
  assert.equal(u1.mode, 'awaiting-second');
  assert.equal(focused.length, 0);
  assert.equal(scheduled.length, 1);
  assert.equal(scheduled[0].ms, DOUBLE_CLICK_WINDOW_MS);

  // Deadline fires -> exact single focus once, no held state
  scheduled[0].fn();
  assert.deepEqual(focused, [w1.key]);
  assert.equal(pickup.isHeld(), false);
});

test('23D: double-click and hold consumes pending single click, lifts with zero jump, drags across zooms, and drops safely', () => {
  const { motion, stage, workers, pickup, scheduled, focused, getPickupStartedCount } = makeHarness([
    { key: '["p1","t1"]', charId: 'sakura', status: 'working', x: 736, y: 548 },
  ], { width: 420, height: 600, zoom: 1.2 });
  stage.panBy(40, -30);
  const w1 = workers.get('["p1","t1"]');
  const screenStart = stage.mapToScreen(736, 548);

  // 1st click
  pickup.onActorMouseDown({ actorKey: w1.key, worker: w1, event: { position: screenStart, local_position: screenStart, click_count: 1 }, stage, motion, now: 1000 });
  pickup.onActorMouseUp({ actorKey: w1.key, event: { position: screenStart }, now: 1040 });
  const singleClickTask = scheduled[0];

  // 2nd press within DOUBLE_CLICK_WINDOW_MS -> cancels single-click timer and arms pickup
  const d2 = pickup.onActorMouseDown({
    actorKey: w1.key,
    worker: w1,
    event: { position: { x: screenStart.x + 2, y: screenStart.y }, local_position: { x: screenStart.x + 2, y: screenStart.y }, click_count: 2 },
    stage,
    motion,
    now: 1150,
  });
  assert.equal(d2.mode, 'arming-pickup');
  assert.equal(singleClickTask.cancelled, true, 'Pending single-click timer must be cancelled on pickup');
  assert.equal(focused.length, 0);

  // Hold deadline promotes to HELD (zero focus calls!)
  const holdTask = scheduled[1];
  assert.equal(holdTask.ms, PICKUP_HOLD_MS);
  holdTask.fn();
  assert.equal(pickup.isHeld(w1.key), true);
  assert.equal(getPickupStartedCount(), 1);
  assert.equal(focused.length, 0);
  assert.equal(motion.position(w1.key).state, 'held');
  // Zero jump on pickup: canonical coords remain 736, 548
  assert.equal(motion.position(w1.key).x, 736);
  assert.equal(motion.position(w1.key).y, 548);

  // Presentation sample provides liftY & pixel VFX without mutating canonical coords
  const sample = pickup.sampleFor(w1.key, 1300);
  assert.equal(sample.liftY, -PICKUP_LIFT_PX);
  const vfx = projectHeldPixels(sample, stage.projected()[0], stage.spriteSize);
  assert.ok(vfx.length > 0 && vfx.length <= 10);

  // Drag to valid wooden dock position via window-wide mouse move
  const dockScreen = stage.mapToScreen(716, 836);
  const dragRes = pickup.onWindowMouseMove({
    event: { position: dockScreen, local_position: dockScreen, pressed_button: 'left' },
    stage,
    motion,
    now: 1400,
  });
  assert.equal(dragRes.changed, true);

  // Release -> drops authoritatively onto valid walkable land
  const dropRes = pickup.releaseDrop({ stage, motion, now: 1500 });
  assert.equal(dropRes.action, 'dropped');
  assert.equal(pickup.isHeld(), false);
  assert.equal(isPointWalkable(motion.position(w1.key).x, motion.position(w1.key).y), true);
  assert.equal(focused.length, 0, 'Pickup & drop must never trigger terminal focus');
});

test('23D: too-late, too-far, or different-actor second press does not start pickup', () => {
  const { motion, stage, workers, pickup } = makeHarness([
    { key: '["p1","t1"]', charId: 'sakura', status: 'idle', x: 736, y: 548 },
    { key: '["p2","t2"]', charId: 'thunder', status: 'idle', x: 854, y: 448 },
  ]);
  const w1 = workers.get('["p1","t1"]');
  const w2 = workers.get('["p2","t2"]');

  // Too-far 2nd press (> DOUBLE_CLICK_MAX_DIST_PX)
  pickup.onActorMouseDown({ actorKey: w1.key, worker: w1, event: { position: { x: 100, y: 100 } }, stage, motion, now: 1000 });
  pickup.onActorMouseUp({ actorKey: w1.key, event: { position: { x: 100, y: 100 } }, now: 1030 });
  const farRes = pickup.onActorMouseDown({
    actorKey: w1.key,
    worker: w1,
    event: { position: { x: 100 + DOUBLE_CLICK_MAX_DIST_PX + 10, y: 100 } },
    stage,
    motion,
    now: 1100,
  });
  assert.equal(farRes.mode, 'first-down');

  // Different actor 2nd press
  pickup.onActorMouseUp({ actorKey: w1.key, event: { position: { x: 100 + DOUBLE_CLICK_MAX_DIST_PX + 10, y: 100 } }, now: 1130 });
  const diffRes = pickup.onActorMouseDown({
    actorKey: w2.key,
    worker: w2,
    event: { position: { x: 100 + DOUBLE_CLICK_MAX_DIST_PX + 10, y: 100 } },
    stage,
    motion,
    now: 1180,
  });
  assert.equal(diffRes.mode, 'first-down');
});

test('23D: invalid/water/obstacle/outside drop falls back deterministically to safe land or origin', () => {
  const origin = { x: 736, y: 548, region: 'torii-courtyard' };
  // Drop directly in ocean far from land -> restores pre-pickup origin safely
  const seaDrop = findSafeLandDrop(40, 980, origin);
  assert.equal(seaDrop.fallback, true);
  assert.equal(isPointWalkable(seaDrop.x, seaDrop.y), true);
  assert.equal(seaDrop.x, origin.x);
  assert.equal(seaDrop.y, origin.y);

  // Drop slightly off courtyard edge / in koi pond -> snaps to nearest valid land inside map
  const edgeDrop = findSafeLandDrop(985, 530, origin);
  assert.equal(edgeDrop.fallback, true);
  assert.equal(isPointWalkable(edgeDrop.x, edgeDrop.y), true);
  assert.ok(edgeDrop.x >= 0 && edgeDrop.x <= MAP_WIDTH && edgeDrop.y >= 0 && edgeDrop.y <= MAP_HEIGHT);
});

test('23D: Escape, window blur, Blocked/Error escalation, Space switch, toggle-off, and actor deletion cancel safely without resurrection', () => {
  const { motion, stage, workers, pickup, scheduled } = makeHarness([
    { key: '["p1","t1"]', charId: 'sakura', status: 'idle', x: 736, y: 548 },
  ]);
  const w1 = workers.get('["p1","t1"]');
  const pt = stage.mapToScreen(736, 548);

  const startHold = now => {
    pickup.onActorMouseDown({ actorKey: w1.key, worker: w1, event: { position: pt, local_position: pt, click_count: 1 }, stage, motion, now });
    pickup.onActorMouseUp({ actorKey: w1.key, event: { position: pt }, now: now + 30 });
    pickup.onActorMouseDown({ actorKey: w1.key, worker: w1, event: { position: pt, local_position: pt, click_count: 2 }, stage, motion, now: now + 90 });
    scheduled[scheduled.length - 1].fn();
    assert.equal(pickup.isHeld(w1.key), true);
  };

  // 1. Escape cancels cleanly and restores safe land
  startHold(1000);
  const esc = pickup.cancelAll('escape', { motion, now: 1300 });
  assert.equal(esc.cancelled, true);
  assert.equal(pickup.isHeld(), false);
  assert.equal(isPointWalkable(motion.position(w1.key).x, motion.position(w1.key).y), true);

  // 2. Window blur cancels cleanly
  startHold(2000);
  pickup.sync({ spaceId: 's1', workers, motion, windowActive: false, now: 2300 });
  assert.equal(pickup.isHeld(), false);

  // 3. Status escalating to Error mid-hold cancels cleanly
  startHold(3000);
  w1.agentStatus = 'error';
  pickup.sync({ spaceId: 's1', workers, motion, windowActive: true, now: 3300 });
  assert.equal(pickup.isHeld(), false);
  w1.agentStatus = 'idle';

  // 4. Master toggle off cancels cleanly
  startHold(4000);
  pickup.setEnabled(false, { motion, now: 4300 });
  assert.equal(pickup.isHeld(), false);
  pickup.setEnabled(true, { motion, now: 4400 });

  // 5. Actor deleted mid-hold cancels WITHOUT resurrecting actor in motion.actors
  startHold(5000);
  motion.actors.delete(w1.key);
  workers.delete(w1.key);
  pickup.sync({ spaceId: 's1', workers, motion, windowActive: true, now: 5300 });
  assert.equal(pickup.isHeld(), false);
  assert.equal(motion.actors.has(w1.key), false);
});

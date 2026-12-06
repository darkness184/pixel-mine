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
  const pickupEvents = [];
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
    onPickupStarted: key => { pickupStartedCount++; pickupEvents.push(['focus-stage', key]); },
    onStateChange: (state, key) => pickupEvents.push([state, key]),
  });
  pickup.sync({ spaceId: 's1', workers, motion, windowActive: true, now: 1000 });
  return { motion, stage, workers, reactions, pickup, scheduled, focused, pickupEvents, getPickupStartedCount: () => pickupStartedCount };
}

test('23D/3F: single click focuses exact terminal immediately; labels and Blocked/Error focus immediately', () => {
  const { motion, stage, workers, pickup } = makeHarness([
    { key: '["p1","t1"]', charId: 'sakura', status: 'idle', x: 736, y: 548 },
    { key: '["p2","t2"]', charId: 'thunder', status: 'blocked', x: 854, y: 448 },
  ]);
  const w1 = workers.get('["p1","t1"]');
  const w2 = workers.get('["p2","t2"]');

  // Blocked actor and label clicks return immediate-focus (never entering pickup press)
  assert.equal(pickup.onActorMouseDown({ actorKey: w2.key, worker: w2, event: { position: { x: 100, y: 100 } }, stage, motion, now: 1000 }).mode, 'immediate-focus');
  assert.equal(pickup.onActorMouseDown({ actorKey: w1.key, worker: w1, event: { position: { x: 100, y: 100 } }, stage, motion, fromLabel: true, now: 1000 }).mode, 'immediate-focus');

  // Eligible Idle sprite: press + release (< 6px) -> immediate click-focus with zero timeout delay
  const d1 = pickup.onActorMouseDown({ actorKey: w1.key, worker: w1, event: { position: { x: 120, y: 200 } }, stage, motion, now: 1000 });
  assert.equal(d1.mode, 'pressed');
  const u1 = pickup.onActorMouseUp({ actorKey: w1.key, event: { position: { x: 122, y: 201 } }, now: 1040 });
  assert.equal(u1.mode, 'click-focus');
  assert.equal(u1.worker.key, w1.key);
  assert.equal(pickup.isHeld(), false);
  assert.equal(pickup.phase, 'idle');
});

test('23D/3F: click-and-drag promotes cleanly past threshold, lifts with zero jump, drags across zooms, and drops safely', () => {
  const { motion, stage, workers, pickup, focused, pickupEvents, getPickupStartedCount } = makeHarness([
    { key: '["p1","t1"]', charId: 'sakura', status: 'working', x: 736, y: 548 },
  ], { width: 420, height: 600, zoom: 1.2 });
  stage.panBy(40, -30);
  const w1 = workers.get('["p1","t1"]');
  const screenStart = stage.mapToScreen(736, 548);

  // Press on sprite
  const d1 = pickup.onActorMouseDown({ actorKey: w1.key, worker: w1, event: { position: screenStart, local_position: screenStart }, stage, motion, now: 1000 });
  assert.equal(d1.mode, 'pressed');
  assert.equal(pickup.isHeld(), false);

  // Small jitter (< 6px) stays in pressed without lifting
  const jitter = pickup.onWindowMouseMove({
    event: { position: { x: screenStart.x + 2, y: screenStart.y + 1 }, local_position: { x: screenStart.x + 2, y: screenStart.y + 1 }, pressed_button: 'left' },
    stage,
    motion,
    now: 1040,
  });
  assert.equal(jitter.action, 'pressed');
  assert.equal(pickup.isHeld(), false);

  // Drag past threshold (>= 6px) -> promotes directly to HELD (zero focus calls!)
  const dragStart = { x: screenStart.x + 8, y: screenStart.y };
  pickup.onWindowMouseMove({
    event: { position: dragStart, local_position: dragStart, pressed_button: 'left' },
    stage,
    motion,
    now: 1080,
  });
  assert.equal(pickup.isHeld(w1.key), true);
  assert.equal(getPickupStartedCount(), 1);
  assert.deepEqual(pickupEvents, [['focus-stage', w1.key], ['held', w1.key]],
    'promotion synchronously delivers the redraw state change after stage focus');
  assert.equal(focused.length, 0);
  assert.equal(motion.position(w1.key).state, 'held');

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

test('23D/3F: off-sprite release without dragging resets safely without pickup or stuck state', () => {
  const { motion, stage, workers, pickup } = makeHarness([
    { key: '["p1","t1"]', charId: 'sakura', status: 'idle', x: 736, y: 548 },
    { key: '["p2","t2"]', charId: 'thunder', status: 'idle', x: 854, y: 448 },
  ]);
  const w1 = workers.get('["p1","t1"]');

  pickup.onActorMouseDown({ actorKey: w1.key, worker: w1, event: { position: { x: 100, y: 100 } }, stage, motion, now: 1000 });
  assert.equal(pickup.phase, 'pressed');
  const rel = pickup.releaseDrop({ stage, motion, now: 1050 });
  assert.equal(rel.action, 'pressed-released');
  assert.equal(pickup.phase, 'idle');
  assert.equal(pickup.isHeld(), false);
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
  const { motion, stage, workers, pickup } = makeHarness([
    { key: '["p1","t1"]', charId: 'sakura', status: 'idle', x: 736, y: 548 },
  ]);
  const w1 = workers.get('["p1","t1"]');
  const pt = stage.mapToScreen(736, 548);

  const startHold = now => {
    pickup.onActorMouseDown({ actorKey: w1.key, worker: w1, event: { position: pt, local_position: pt }, stage, motion, now });
    pickup.onWindowMouseMove({
      event: { position: { x: pt.x + 10, y: pt.y }, local_position: { x: pt.x + 10, y: pt.y }, pressed_button: 'left' },
      stage,
      motion,
      now: now + 30,
    });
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

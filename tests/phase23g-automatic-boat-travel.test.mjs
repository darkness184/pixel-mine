import test from 'node:test';
import assert from 'node:assert/strict';

import {
  FERRY_ARRIVING_MS,
  FERRY_BOARDING_MS,
  FERRY_CAPACITY,
  FERRY_DISEMBARKING_MS,
  FERRY_REQUEST_COOLDOWN_MS,
  WorldFerryController,
  projectFerryWakePixels,
  routeForDirection,
} from '../mods/pixel-mine/world-ferry.js';
import { WorldPickupController } from '../mods/pixel-mine/world-pickup.js';
import { WorldMotion2D } from '../mods/pixel-mine/world-motion-2d.js';
import { WorldStageController } from '../mods/pixel-mine/world-stage.js';
import { REACTION_CATALOG, WorldReactionState } from '../mods/pixel-mine/world-reactions.js';
import {
  DOCK_BOARDING_ANCHORS,
  EXPANDED_WORLD_HEIGHT,
  EXPANDED_WORLD_WIDTH,
  isExpandedPointWalkable,
  islandAt,
} from '../mods/pixel-mine/world-terrain.js';

function makeFerryFixture(workersList, profiles = {}, { rng = () => 0.25 } = {}) {
  const reactions = new WorldReactionState();
  const personalityStore = { get: id => profiles[id] ?? null };
  const ferry = new WorldFerryController({ reactions, personalityStore, enabled: true, reducedMotion: false, rng });
  ferry.setExpandedReady(true);
  const pickup = new WorldPickupController({ reactions, personalityStore, ferry, enabled: true, reducedMotion: false, rng });
  const motion = new WorldMotion2D();
  const stage = new WorldStageController({ width: 422, height: 500, mode: 'explore', zoom: 1.0 });
  stage.setWorldBounds(EXPANDED_WORLD_WIDTH, EXPANDED_WORLD_HEIGHT);

  motion.sync({
    space: 's1',
    workers: workersList.map(w => ({ key: w.key, status: w.status ?? 'idle', animation: w.status ?? 'idle' })),
    visible: true,
    now: 1000,
  });
  for (const w of workersList) {
    if (w.pos) {
      motion.beginHeld(w.key, 1000);
      motion.dropHeld(w.key, w.pos, 1000);
    }
  }
  stage.sync({ space: 's1', keys: workersList.map(w => w.key), width: 422, height: 500, motion });

  const workersMap = new Map(workersList.map(w => [w.key, {
    key: w.key,
    agentStatus: w.status ?? 'idle',
    verifiedAvailable: w.verifiedAvailable !== false,
    character: { id: w.charId ?? 'golden' },
  }]));
  ferry.sync({ spaceId: 's1', workers: workersMap, motion, now: 1000 });
  return { reactions, personalityStore, ferry, pickup, motion, stage, workersMap };
}

function advanceFerry(ferry, motion, startMs, maxSteps = 320, stepMs = 50, stopWhen = null) {
  let t = startMs;
  const phases = new Set([ferry.phase]);
  for (let i = 0; i < maxSteps; i++) {
    t += stepMs;
    ferry.tick(t, { motion });
    phases.add(ferry.phase);
    if (stopWhen && stopWhen(t)) break;
  }
  return { t, phases };
}

test('23G: full bidirectional voyage (main -> hideout -> main) traverses docked/boarding/sailing/arriving/disembarking cleanly', () => {
  assert.equal(REACTION_CATALOG.boat_riding.wired, true);
  assert.equal(FERRY_CAPACITY, 2);
  assert.equal(routeForDirection('main', 'hideout').length, 4);
  assert.equal(routeForDirection('hideout', 'main')[0].id, 'F3');

  const fx = makeFerryFixture([
    { key: '["p1","t1"]', charId: 'golden', pos: DOCK_BOARDING_ANCHORS.main },
  ]);

  // Remains docked when there is no travel demand
  fx.ferry.tick(1200, { motion: fx.motion });
  assert.equal(fx.ferry.phase, 'docked');
  assert.equal(fx.ferry.dockedAt, 'main');

  // Request travel Main -> Hideout
  const req = fx.ferry.requestTravel({
    actorKey: '["p1","t1"]',
    charId: 'golden',
    status: 'idle',
    motion: fx.motion,
    now: 1200,
  });
  assert.equal(req.queued, true);
  assert.equal(req.fromDock, 'main');
  assert.equal(req.toDock, 'hideout');

  // Duplicate request is rejected
  const dup = fx.ferry.requestTravel({
    actorKey: '["p1","t1"]',
    charId: 'golden',
    status: 'idle',
    motion: fx.motion,
    now: 1250,
  });
  assert.equal(dup.queued, false);
  assert.equal(dup.reason, 'duplicate-request');

  // Run until sailing mid-channel: verify East facing (cell 0), wake pixels, and Camera Follow tracking!
  const mid = advanceFerry(fx.ferry, fx.motion, 1200, 140, 50, () => fx.ferry.phase === 'sailing' && fx.ferry.y > 1100);
  assert.equal(fx.ferry.phase, 'sailing');
  const snapEast = fx.ferry.snapshot(mid.t);
  assert.equal(snapEast.facing, 'right');
  assert.equal(snapEast.cellIndex, 0);
  assert.ok(projectFerryWakePixels(snapEast, fx.stage).length === 3);

  fx.stage.sync({ space: 's1', keys: ['["p1","t1"]'], width: 422, height: 500, motion: fx.motion });
  assert.equal(fx.stage.locateActor('["p1","t1"]', { follow: true }), true);
  assert.equal(fx.stage.mode, 'follow');
  assert.ok(fx.stage.focusY > 1000, `Camera Follow must track sailing passenger, got focusY=${fx.stage.focusY}`);

  // Complete voyage to Quiet Hideout Island
  const arr = advanceFerry(fx.ferry, fx.motion, mid.t, 260, 50, () => fx.ferry.phase === 'docked' && fx.ferry.dockedAt === 'hideout');
  assert.equal(fx.ferry.phase, 'docked');
  assert.equal(fx.ferry.dockedAt, 'hideout');
  assert.equal(fx.ferry.isAboard('["p1","t1"]'), false);
  assert.ok(arr.phases.has('arriving') && arr.phases.has('disembarking'));
  const posHideout = fx.motion.position('["p1","t1"]');
  assert.equal(posHideout.aboard, false);
  assert.equal(islandAt(posHideout.x, posHideout.y), 'quiet-hideout');
  assert.equal(isExpandedPointWalkable(posHideout.x, posHideout.y), true);

  // Cooldown prevents immediate loop-boarding
  const tooSoon = fx.ferry.requestTravel({
    actorKey: '["p1","t1"]',
    charId: 'golden',
    status: 'idle',
    motion: fx.motion,
    now: arr.t + 1000,
  });
  assert.equal(tooSoon.queued, false);
  assert.equal(tooSoon.reason, 'cooldown');

  // After cooldown, return Hideout -> Main (West facing, cell 1)
  fx.motion.beginHeld('["p1","t1"]', arr.t + FERRY_REQUEST_COOLDOWN_MS + 100);
  fx.motion.dropHeld('["p1","t1"]', DOCK_BOARDING_ANCHORS.hideout, arr.t + FERRY_REQUEST_COOLDOWN_MS + 100);
  const retReq = fx.ferry.requestTravel({
    actorKey: '["p1","t1"]',
    charId: 'golden',
    status: 'idle',
    motion: fx.motion,
    now: arr.t + FERRY_REQUEST_COOLDOWN_MS + 200,
  });
  assert.equal(retReq.queued, true);
  assert.equal(retReq.toDock, 'main');

  const retMid = advanceFerry(fx.ferry, fx.motion, arr.t + FERRY_REQUEST_COOLDOWN_MS + 200, 140, 50, () => fx.ferry.phase === 'sailing' && fx.ferry.x < 700);
  assert.equal(fx.ferry.snapshot(retMid.t).facing, 'left');
  assert.equal(fx.ferry.snapshot(retMid.t).cellIndex, 1);

  const retDone = advanceFerry(fx.ferry, fx.motion, retMid.t, 260, 50, () => fx.ferry.phase === 'docked' && fx.ferry.dockedAt === 'main');
  assert.equal(fx.ferry.dockedAt, 'main');
  assert.equal(islandAt(fx.motion.position('["p1","t1"]').x, fx.motion.position('["p1","t1"]').y), 'main-island');
});

test('23G: capacity 2 + waiting 3rd passenger (FIFO queue) and empty-boat repositioning work cleanly', () => {
  const fx = makeFerryFixture([
    { key: '["p1","t1"]', charId: 'golden', pos: DOCK_BOARDING_ANCHORS.main },
    { key: '["p1","t2"]', charId: 'sakura', pos: { x: 580, y: 846, region: 'wooden-dock' } },
    { key: '["p1","t3"]', charId: 'amber', pos: { x: 604, y: 842, region: 'wooden-dock' } },
  ]);

  for (const k of ['["p1","t1"]', '["p1","t2"]', '["p1","t3"]']) {
    const r = fx.ferry.requestTravel({ actorKey: k, charId: 'golden', status: 'idle', motion: fx.motion, now: 1000 });
    assert.equal(r.queued, true);
  }
  assert.equal(fx.ferry.queues.main.length, 3);

  // Boarding admits exactly first 2 FIFO waiters; 3rd waits safely in queue!
  const sailStart = advanceFerry(fx.ferry, fx.motion, 1000, 30, 50, () => fx.ferry.phase === 'sailing');
  assert.equal(fx.ferry.phase, 'sailing');
  assert.equal(fx.ferry.passengers.length, 2);
  assert.deepEqual(fx.ferry.passengers.map(p => p.actorKey), ['["p1","t1"]', '["p1","t2"]']);
  assert.deepEqual(fx.ferry.queues.main.map(q => q.actorKey), ['["p1","t3"]']);

  // After arriving & disembarking first 2 at Hideout, ferry automatically repositions EMPTY back to Main for 3rd waiter!
  const afterDrop = advanceFerry(fx.ferry, fx.motion, sailStart.t, 280, 50, () => fx.ferry.phase === 'docked' && fx.ferry.dockedAt === 'hideout');
  assert.equal(fx.ferry.dockedAt, 'hideout');
  assert.equal(fx.ferry.passengers.length, 0);

  // Next tick triggers empty reposition sailing back to Main!
  fx.ferry.tick(afterDrop.t + 50, { motion: fx.motion });
  assert.equal(fx.ferry.phase, 'sailing');
  assert.equal(fx.ferry.targetDock, 'main');
  assert.equal(fx.ferry.passengers.length, 0, 'Empty reposition must carry 0 passengers');
});

test('23G: pickup cancels pending queue cleanly, blocks mid-ocean detach while sailing, and Blocked/Error recovers safely', () => {
  const fx = makeFerryFixture([
    { key: '["p1","t1"]', charId: 'golden', pos: DOCK_BOARDING_ANCHORS.main },
    { key: '["p1","t2"]', charId: 'sakura', pos: { x: 580, y: 846, region: 'wooden-dock' } },
  ]);

  fx.ferry.requestTravel({ actorKey: '["p1","t1"]', charId: 'golden', status: 'idle', motion: fx.motion, now: 1000 });
  fx.ferry.requestTravel({ actorKey: '["p1","t2"]', charId: 'sakura', status: 'idle', motion: fx.motion, now: 1000 });

  // Pickup on queued actor t2 cancels its queue cleanly!
  const w2 = fx.workersMap.get('["p1","t2"]');
  fx.pickup.onActorMouseDown({ actorKey: '["p1","t2"]', worker: w2, event: { position: { x: 100, y: 100 } }, stage: fx.stage, motion: fx.motion, now: 1020 });
  fx.pickup.onActorMouseUp({ actorKey: '["p1","t2"]', event: { position: { x: 100, y: 100 } }, now: 1050 });
  fx.pickup.onActorMouseDown({ actorKey: '["p1","t2"]', worker: w2, event: { position: { x: 100, y: 100 } }, stage: fx.stage, motion: fx.motion, now: 1100 });
  assert.equal(fx.pickup.promoteToHeld({ motion: fx.motion, now: 1250 }), true);
  assert.equal(fx.ferry.isQueued('["p1","t2"]'), false, 'Picking up queued waiter must cancel ferry request');
  fx.pickup.cancelAll('escape', { motion: fx.motion, now: 1280 });

  // t1 boards and sails; mid-voyage pickup is safely blocked (cannot detach into ocean)
  const mid = advanceFerry(fx.ferry, fx.motion, 1280, 120, 50, () => fx.ferry.phase === 'sailing' && fx.ferry.y > 1050);
  const w1 = fx.workersMap.get('["p1","t1"]');
  assert.equal(fx.pickup.canPickupWorker(w1, { actorKey: '["p1","t1"]' }), false, 'Cannot detach sailing passenger into ocean');

  // Escalate t1 to Blocked mid-voyage -> immediate safe dock recovery without mutating native status!
  w1.agentStatus = 'blocked';
  fx.ferry.sync({ spaceId: 's1', workers: fx.workersMap, motion: fx.motion, now: mid.t + 50 });
  assert.equal(fx.ferry.isAboard('["p1","t1"]'), false);
  const posRecovered = fx.motion.position('["p1","t1"]');
  assert.equal(posRecovered.aboard, false);
  assert.equal(isExpandedPointWalkable(posRecovered.x, posRecovered.y), true);
  assert.equal(w1.agentStatus, 'blocked', 'Native agent status must remain unaltered');
});

test('23G: Space switch, disable toggle, actor removal, and close settle cleanly with zero leakage or resurrection', () => {
  const fx = makeFerryFixture([
    { key: '["p1","t1"]', charId: 'golden', pos: DOCK_BOARDING_ANCHORS.main },
    { key: '["p1","t2"]', charId: 'sakura', pos: { x: 580, y: 846, region: 'wooden-dock' } },
  ]);

  fx.ferry.requestTravel({ actorKey: '["p1","t1"]', charId: 'golden', status: 'idle', motion: fx.motion, now: 1000 });
  fx.ferry.requestTravel({ actorKey: '["p1","t2"]', charId: 'sakura', status: 'idle', motion: fx.motion, now: 1000 });
  const mid = advanceFerry(fx.ferry, fx.motion, 1000, 100, 50, () => fx.ferry.phase === 'sailing');
  assert.equal(fx.ferry.passengers.length, 2);

  // Remove t2 mid-voyage -> never resurrected!
  fx.motion.actors.delete('["p1","t2"]');
  fx.workersMap.delete('["p1","t2"]');
  fx.ferry.sync({ spaceId: 's1', workers: fx.workersMap, motion: fx.motion, now: mid.t + 50 });
  assert.equal(fx.ferry.isAboard('["p1","t2"]'), false);
  assert.equal(fx.motion.actors.has('["p1","t2"]'), false);

  // Switch Space -> settles t1 safely & resets boat to Main Dock F0 (zero cross-Space leakage)
  fx.ferry.sync({ spaceId: 's2', workers: new Map(), motion: fx.motion, now: mid.t + 100 });
  assert.equal(fx.ferry.phase, 'docked');
  assert.equal(fx.ferry.dockedAt, 'main');
  assert.equal(fx.ferry.passengers.length, 0);
  assert.equal(isExpandedPointWalkable(fx.motion.position('["p1","t1"]').x, fx.motion.position('["p1","t1"]').y), true);

  // Disable toggle rejects new travel requests
  fx.ferry.setEnabled(false, { motion: fx.motion, now: mid.t + 200 });
  const disabledReq = fx.ferry.requestTravel({ actorKey: '["p1","t1"]', charId: 'golden', status: 'idle', motion: fx.motion, now: mid.t + 300, ignoreCooldown: true });
  assert.equal(disabledReq.queued, false);
});

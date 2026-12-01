import test from 'node:test';
import assert from 'node:assert/strict';

import { WorldStageController } from '../mods/pixel-mine/world-stage.js';
import { WorldMotion2D } from '../mods/pixel-mine/world-motion-2d.js';
import { isPointWalkable } from '../mods/pixel-mine/world-navigation.js';
import { ISLAND_OCCLUDERS } from '../mods/pixel-mine/world-depth.js';
import { PersonalityStore, normalizePersonalityProfile } from '../mods/pixel-mine/world-personality.js';
import { WorldReactionState } from '../mods/pixel-mine/world-reactions.js';
import {
  PROXIMITY_BODY_OFFSET_Y,
  PROXIMITY_ENTER_RADIUS,
  PROXIMITY_EXIT_RADIUS,
  PROXIMITY_GLOBAL_COOLDOWN_MS,
  VERIFIED_HIDE_SPOTS,
  WorldProximityController,
  findSafeAvoidDestination,
  findSafeHideDestination,
  projectProximityPixels,
} from '../mods/pixel-mine/world-proximity.js';

function makeStageAndMotion(workerSpecs, { width = 377, height = 520, zoom = 1.0 } = {}) {
  const motion = new WorldMotion2D({ rng: () => 0.5 });
  const stage = new WorldStageController({ width, height, mode: 'explore', zoom });
  const workers = new Map();
  const motionWorkers = [];
  for (const spec of workerSpecs) {
    workers.set(spec.key, {
      key: spec.key,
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
  return { stage, motion, workers };
}

test('23C: near/far boundary, hysteresis, stationary cursor non-retrigger, and pointer leave reset', () => {
  const { stage, motion, workers } = makeStageAndMotion([
    { key: '["p1","t1"]', charId: 'sakura', status: 'idle', x: 736, y: 548 },
  ]);
  const reactions = new WorldReactionState({ enabled: true });
  reactions.syncActors('s1', workers.keys(), 1000);
  const prox = new WorldProximityController({ reactions, enabled: true, rng: () => 0.05 });

  // Far pointer (> ENTER_RADIUS) does not trigger
  const farScreen = stage.mapToScreen(736 + PROXIMITY_ENTER_RADIUS + 40, 548 - PROXIMITY_BODY_OFFSET_Y);
  const rFar = prox.handlePointerMove({ localPos: farScreen, stage, workers, motion, now: 1000 });
  assert.equal(rFar.triggered, false);

  // Move inside ENTER_RADIUS -> triggers once
  const nearScreen = stage.mapToScreen(736 + 20, 548 - PROXIMITY_BODY_OFFSET_Y);
  const rEnter = prox.handlePointerMove({ localPos: nearScreen, stage, workers, motion, now: 1100 });
  assert.equal(rEnter.triggered, true);
  assert.equal(rEnter.actorKey, '["p1","t1"]');

  // Stationary pointer at exact same pixel never re-triggers even well after cooldown
  const rStationary = prox.handlePointerMove({ localPos: nearScreen, stage, workers, motion, now: 12000 });
  assert.equal(rStationary.triggered, false);
  assert.equal(rStationary.reason, 'stationary');

  // Slight move STILL inside EXIT_RADIUS (< 128) does NOT re-trigger due to hysteresis
  const midScreen = stage.mapToScreen(736 + PROXIMITY_ENTER_RADIUS + 10, 548 - PROXIMITY_BODY_OFFSET_Y);
  const rHyst = prox.handlePointerMove({ localPos: midScreen, stage, workers, motion, now: 15000 });
  assert.equal(rHyst.triggered, false);

  // Move outside EXIT_RADIUS (>= 128) clears hysteresis; re-entering after cooldown triggers again
  const exitScreen = stage.mapToScreen(736 + PROXIMITY_EXIT_RADIUS + 20, 548 - PROXIMITY_BODY_OFFSET_Y);
  prox.handlePointerMove({ localPos: exitScreen, stage, workers, motion, now: 16000 });
  const rReenter = prox.handlePointerMove({ localPos: nearScreen, stage, workers, motion, now: 20000 });
  assert.equal(rReenter.triggered, true);

  // Pointer leave also clears approach state safely
  prox.onPointerLeave();
  assert.equal(prox.insideRadius.size, 0);
});

test('23C: overlapping actors pick at most one closest actor deterministically and respect global cooldown', () => {
  const { stage, motion, workers } = makeStageAndMotion([
    { key: '["p2","t2"]', charId: 'thunder', status: 'idle', x: 752, y: 548 },
    { key: '["p1","t1"]', charId: 'sakura', status: 'idle', x: 736, y: 548 },
  ]);
  const reactions = new WorldReactionState({ enabled: true });
  reactions.syncActors('s1', workers.keys(), 1000);
  const prox = new WorldProximityController({ reactions, enabled: true, rng: () => 0.05 });

  // Pointer closer to p1 (736, 548) -> only p1 reacts; both marked inside hysteresis so next nudge doesn't burst
  const pt = stage.mapToScreen(738, 548 - PROXIMITY_BODY_OFFSET_Y);
  const r1 = prox.handlePointerMove({ localPos: pt, stage, workers, motion, now: 1000 });
  assert.equal(r1.triggered, true);
  assert.equal(r1.actorKey, '["p1","t1"]');
  assert.equal(reactions.active.size, 1);

  const r2 = prox.handlePointerMove({
    localPos: { x: pt.x + 2, y: pt.y },
    stage,
    workers,
    motion,
    now: 1000 + PROXIMITY_GLOBAL_COOLDOWN_MS + 100,
  });
  assert.equal(r2.triggered, false);
});

test('23C: avoidance submits validated bounded intent to WorldMotion2D; hide falls back to shy when no occluder route', () => {
  // All verified hide spots must be walkable and strictly behind their foreground occluder depthY
  for (const spot of VERIFIED_HIDE_SPOTS) {
    assert.equal(isPointWalkable(spot.x, spot.y), true, `Hide spot ${spot.id} must be walkable`);
    const occ = ISLAND_OCCLUDERS.find(o => o.id === spot.occluderId);
    assert.ok(occ && spot.y < occ.depthY, `Hide spot ${spot.id} must sit behind occluder ${spot.occluderId}`);
  }

  // Safe avoidance destination from wooden dock never lands in water or obstacles
  const dockActor = { key: '["p1","t1"]', x: 716, y: 836, facing: 'left' };
  const avoid = findSafeAvoidDestination(dockActor, { x: 720, y: 810 });
  assert.ok(avoid, 'Expected valid avoidance destination on dock');
  assert.equal(isPointWalkable(avoid.x, avoid.y), true);

  // WorldMotion2D.requestProximityStep accepts valid land target and rejects water/obstacle target
  const { stage, motion, workers } = makeStageAndMotion([
    { key: '["p1","t1"]', charId: 'sakura', status: 'idle', x: 736, y: 548 },
  ]);
  const badStep = motion.requestProximityStep('["p1","t1"]', { x: 100, y: 950 }, { now: 1000 });
  assert.equal(badStep.ok, false);
  const goodStep = motion.requestProximityStep('["p1","t1"]', { x: 680, y: 548 }, { now: 1000 });
  assert.equal(goodStep.ok, true);
  assert.equal(motion.position('["p1","t1"]').state, 'walk');

  // Hide spot far away (Workshop) with empty verifiedOccluders returns null -> falls back to shy stationary
  const farHide = findSafeHideDestination({ key: 'k', x: 286, y: 406 }, { verifiedOccluders: new Set() });
  assert.equal(farHide, null);
});

test('23C: Working is restrained (non-displacing), Blocked/Error preserve warnings, and HUD/pan/Overview/inactive are ignored', () => {
  const { stage, motion, workers } = makeStageAndMotion([
    { key: '["p1","t1"]', charId: 'amber', status: 'working', x: 599, y: 411 },
    { key: '["p2","t2"]', charId: 'thunder', status: 'blocked', x: 736, y: 548 },
    { key: '["p3","t3"]', charId: 'lavender', status: 'error', x: 854, y: 448 },
  ]);
  const reactions = new WorldReactionState({ enabled: true });
  reactions.syncActors('s1', workers.keys(), 1000);
  const prox = new WorldProximityController({ reactions, enabled: true, rng: () => 0.45 });

  // Working actor reacts briefly without displacement
  const ptWork = stage.mapToScreen(599, 411 - PROXIMITY_BODY_OFFSET_Y);
  const rWork = prox.handlePointerMove({ localPos: ptWork, stage, workers, motion, now: 1000 });
  assert.equal(rWork.triggered, true);
  assert.equal(rWork.moved, false);

  // Blocked actor reacts with warningPriority=true and zero displacement
  const ptBlk = stage.mapToScreen(736, 548 - PROXIMITY_BODY_OFFSET_Y);
  const rBlk = prox.handlePointerMove({ localPos: ptBlk, stage, workers, motion, now: 2000 });
  assert.equal(rBlk.triggered, true);
  assert.equal(rBlk.moved, false);
  assert.equal(prox.sampleFor('["p2","t2"]', 2050).warningPriority, true);

  // HUD rect blocks proximity trigger
  const hudRect = [{ x: ptBlk.x - 10, y: ptBlk.y - 10, w: 40, h: 40 }];
  prox.onPointerLeave();
  const rHud = prox.handlePointerMove({ localPos: ptBlk, stage, workers, motion, hudBounds: hudRect, now: 8000 });
  assert.equal(rHud.triggered, false);
  assert.equal(rHud.reason, 'over-hud');

  // Map dragging, menuOpen, Overview mode, and inactive world are all ignored
  assert.equal(prox.handlePointerMove({ localPos: ptBlk, stage, workers, motion, isDraggingMap: true, now: 9000 }).triggered, false);
  assert.equal(prox.handlePointerMove({ localPos: ptBlk, stage, workers, motion, menuOpen: true, now: 9000 }).triggered, false);
  assert.equal(prox.handlePointerMove({ localPos: ptBlk, stage, workers, motion, visible: false, now: 9000 }).triggered, false);
  stage.setMode('overview');
  assert.equal(prox.handlePointerMove({ localPos: ptBlk, stage, workers, motion, now: 9000 }).reason, 'overview-mode');
});

test('23C: camera zoom/pan screenToMap alignment, VFX pixel bounds, and Space/disable cleanup', () => {
  const { stage, motion, workers } = makeStageAndMotion([
    { key: '["p1","t1"]', charId: 'sakura', status: 'idle', x: 736, y: 548 },
  ], { width: 420, height: 600, zoom: 1.2 });
  stage.panBy(60, -40);
  const projected = stage.projected();
  const pos = projected[0];

  const reactions = new WorldReactionState({ enabled: true });
  reactions.syncActors('s1', workers.keys(), 1000);
  const prox = new WorldProximityController({ reactions, enabled: true, rng: () => 0.05 });

  const res = prox.handlePointerMove({
    localPos: { x: pos.screenX, y: pos.screenY - 10 },
    stage,
    workers,
    motion,
    now: 1000,
  });
  assert.equal(res.triggered, true);
  const sample = prox.sampleFor('["p1","t1"]', 1100);
  assert.ok(sample);
  const pixels = projectProximityPixels(sample, pos, stage.spriteSize);
  assert.ok(pixels.length > 0 && pixels.length <= 12);

  // Space switch & disable clean up cleanly
  prox.onSpaceSwitch('s2', 1200);
  reactions.onSpaceSwitch('s2', 1200);
  assert.equal(prox.insideRadius.size, 0);
  assert.equal(reactions.active.size, 0);
  prox.setEnabled(false, 1300);
  assert.equal(prox.nextFrameDelay(1300), null);
});

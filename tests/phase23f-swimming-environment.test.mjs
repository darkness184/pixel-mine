import test from 'node:test';
import assert from 'node:assert/strict';

import {
  SHORE_EXIT_DURATION_MS,
  SPLASH_DURATION_MS,
  SWIM_MAX_DISTANCE,
  SWIM_RECOVERY_BUDGET_MS,
  WATERLINE_CLIP_RATIO,
  WATER_PREF_PROFILES,
  WORKING_SWIM_CAP_MS,
  WorldSwimController,
  findIntraIslandDropMove,
  findReachableShoreAnchor,
  projectEnvironmentPixels,
  projectSwimPixels,
  resolveLandDropBehavior,
} from '../mods/pixel-mine/world-swim.js';
import { WorldPickupController } from '../mods/pixel-mine/world-pickup.js';
import { WorldMotion2D } from '../mods/pixel-mine/world-motion-2d.js';
import { WorldStageController } from '../mods/pixel-mine/world-stage.js';
import { WorldReactionState, REACTION_CATALOG } from '../mods/pixel-mine/world-reactions.js';
import {
  EXPANDED_WORLD_HEIGHT,
  EXPANDED_WORLD_WIDTH,
  isExpandedPointWalkable,
  islandAt,
} from '../mods/pixel-mine/world-terrain.js';

function makeStore(profilesByChar) {
  return {
    get: id => profilesByChar[id] ?? null,
  };
}

function makeFixture(profilesByChar = {}, { rng = () => 0.4, workersSpec = null } = {}) {
  const reactions = new WorldReactionState();
  const personalityStore = makeStore(profilesByChar);
  const swim = new WorldSwimController({ reactions, personalityStore, enabled: true, reducedMotion: false, rng });
  const pickup = new WorldPickupController({ reactions, personalityStore, swim, enabled: true, reducedMotion: false, rng });
  const motion = new WorldMotion2D();
  const stage = new WorldStageController({ width: 422, height: 500, mode: 'explore', zoom: 0.42 });
  stage.setWorldBounds(EXPANDED_WORLD_WIDTH, EXPANDED_WORLD_HEIGHT);

  const list = workersSpec ?? [
    { key: '["p1","t1"]', charId: 'golden', status: 'idle' },
  ];
  motion.sync({
    space: 's1',
    workers: list.map(w => ({ key: w.key, status: w.status, animation: w.status })),
    visible: true,
    now: 1000,
  });
  stage.sync({ space: 's1', keys: list.map(w => w.key), width: 422, height: 500, motion });

  const workersMap = new Map(list.map(w => [w.key, {
    key: w.key,
    agentStatus: w.status,
    verifiedAvailable: w.verifiedAvailable !== false,
    character: { id: w.charId },
  }]));
  swim.sync({ spaceId: 's1', workers: workersMap, motion, now: 1000 });
  pickup.sync({ spaceId: 's1', workers: workersMap, motion, now: 1000 });
  return { reactions, personalityStore, swim, pickup, motion, stage, workersMap };
}

function holdAndDragTo(pickup, motion, stage, worker, targetX, targetY, now = 1000) {
  const key = worker.key;
  const origin = motion.position(key);
  const scale = stage.camera.scale;
  pickup.onActorMouseDown({ actorKey: key, worker, event: { position: { x: 200, y: 300 } }, stage, motion, now });
  pickup.onActorMouseUp({ actorKey: key, event: { position: { x: 200, y: 300 } }, now: now + 40 });
  pickup.onActorMouseDown({ actorKey: key, worker, event: { position: { x: 200, y: 300 } }, stage, motion, now: now + 110 });
  assert.equal(pickup.promoteToHeld({ motion, now: now + 240 }), true);
  const dx = (targetX - origin.x) * scale;
  const dy = (targetY - origin.y) * scale;
  pickup.onWindowMouseMove({
    event: { position: { x: 200 + dx, y: 300 + dy }, pressed_button: 'left' },
    stage,
    motion,
    now: now + 300,
  });
  return pickup.releaseDrop({ stage, motion, now: now + 340 });
}

test('23F: valid water drop enters splash -> swim -> return -> exit -> safe shore recovery; bridge and dock remain land', () => {
  assert.equal(REACTION_CATALOG.splash.wired, true);
  assert.equal(REACTION_CATALOG.swimming.wired, true);
  assert.equal(REACTION_CATALOG.panic.wired, true);
  assert.equal(REACTION_CATALOG.rest.wired, true);

  const fx = makeFixture({
    golden: { trait: 'playful', waterPreference: 'lover', favoriteZones: ['wooden-dock'], dislikedZones: ['workshop-path'] },
  });
  const worker = fx.workersMap.get('["p1","t1"]');

  // 1. Bridge drop (1040, 492) and Dock drop (716, 836) must stay LAND, NEVER swim!
  const bridgeDrop = holdAndDragTo(fx.pickup, fx.motion, fx.stage, worker, 1040, 492, 1000);
  assert.equal(bridgeDrop.action, 'dropped');
  assert.equal(fx.swim.isSwimming('["p1","t1"]'), false);
  assert.equal(isExpandedPointWalkable(bridgeDrop.resolved.x, bridgeDrop.resolved.y), true);

  const dockDrop = holdAndDragTo(fx.pickup, fx.motion, fx.stage, worker, 716, 836, 2000);
  assert.equal(dockDrop.action, 'dropped');
  assert.equal(fx.swim.isSwimming('["p1","t1"]'), false);
  assert.equal(dockDrop.resolved.terrain, 'dock');

  // 2. Open water drop (620, 1080) enters splash -> swim -> return -> exit -> safe shore!
  const waterDrop = holdAndDragTo(fx.pickup, fx.motion, fx.stage, worker, 620, 1080, 3000);
  assert.equal(waterDrop.action, 'water-dropped');
  assert.equal(waterDrop.swim.entered, true);
  assert.equal(waterDrop.swim.waterPref, 'lover');
  assert.equal(fx.swim.isSwimming('["p1","t1"]'), true);
  assert.equal(fx.motion.position('["p1","t1"]').swimming, true);

  // Sample waterline presentation (does not mutate canonical coords)
  const beforePos = { x: fx.motion.position('["p1","t1"]').x, y: fx.motion.position('["p1","t1"]').y };
  const sample = fx.swim.sampleFor('["p1","t1"]', 3500);
  assert.equal(sample.phase, 'splash');
  assert.equal(sample.clipRatio, WATERLINE_CLIP_RATIO);
  const vfx = projectSwimPixels(sample, { screenX: 200, screenY: 300 }, 48);
  assert.ok(vfx.length >= 4, 'splash VFX must emit ripples + droplets');
  assert.deepEqual(
    { x: fx.motion.position('["p1","t1"]').x, y: fx.motion.position('["p1","t1"]').y },
    beforePos,
    'Presentation sampling must never mutate canonical coordinates',
  );

  // Advance clock smoothly until finite shore exit completes within SWIM_RECOVERY_BUDGET_MS
  let t = 3340;
  let sawSwim = false;
  let sawReturnOrExit = false;
  for (let i = 0; i < 240 && fx.swim.isSwimming('["p1","t1"]'); i++) {
    t += 50;
    fx.swim.tick(t, { motion: fx.motion });
    const s = fx.swim.sampleFor('["p1","t1"]', t);
    if (s?.phase === 'swim') sawSwim = true;
    if (s?.phase === 'return' || s?.phase === 'exit') sawReturnOrExit = true;
  }
  assert.equal(sawSwim, true, 'Water lover must enter playful swim phase');
  assert.equal(sawReturnOrExit, true, 'Swimmer must transition to return/exit phase');
  assert.equal(fx.swim.isSwimming('["p1","t1"]'), false, 'Swimmer must finish within recovery budget');
  assert.ok(t - 3340 <= SWIM_RECOVERY_BUDGET_MS + SHORE_EXIT_DURATION_MS + 100);
  const landed = fx.motion.position('["p1","t1"]');
  assert.equal(landed.swimming, false);
  assert.equal(isExpandedPointWalkable(landed.x, landed.y), true, 'Recovered actor must stand on validated walkable shore');
});

test('23F: all four water preferences behave distinctly (lover/neutral/shy/fearful) and Working caps swim duration', () => {
  for (const pref of ['lover', 'neutral', 'shy', 'fearful']) {
    const fx = makeFixture({
      tester: { trait: 'calm', waterPreference: pref, favoriteZones: [], dislikedZones: [] },
    }, { workersSpec: [{ key: '["p1","t1"]', charId: 'tester', status: 'idle' }] });

    const res = fx.swim.tryEnterWater({
      actorKey: '["p1","t1"]',
      charId: 'tester',
      status: 'idle',
      x: 684,
      y: 1316,
      originPos: { x: 736, y: 548, region: 'torii-courtyard' },
      motion: fx.motion,
      now: 1000,
    });
    assert.equal(res.entered, true);
    assert.equal(res.waterPref, pref);
    const prof = WATER_PREF_PROFILES[pref];
    assert.ok(res.swimDurationMs >= prof.swimMinMs && res.swimDurationMs <= prof.swimMaxMs);
    assert.equal(res.panic, prof.panic);

    // Advance past SPLASH_DURATION_MS: fearful/shy go straight to panic return, lover/neutral enter swim
    fx.swim.tick(1000 + SPLASH_DURATION_MS + 50, { motion: fx.motion });
    const afterSplash = fx.swim.sampleFor('["p1","t1"]', 1000 + SPLASH_DURATION_MS + 50);
    assert.equal(afterSplash.phase, prof.panic ? 'return' : 'swim');
  }

  // Working status caps recreational swim duration and keeps Working status unmodified
  const workFx = makeFixture({
    golden: { trait: 'playful', waterPreference: 'lover', favoriteZones: [], dislikedZones: [] },
  }, { workersSpec: [{ key: '["p1","t1"]', charId: 'golden', status: 'working' }] });
  const wRes = workFx.swim.tryEnterWater({
    actorKey: '["p1","t1"]',
    charId: 'golden',
    status: 'working',
    x: 684,
    y: 1316,
    originPos: { x: 736, y: 548, region: 'torii-courtyard' },
    motion: workFx.motion,
    now: 1000,
  });
  assert.equal(wRes.entered, true);
  assert.ok(wRes.swimDurationMs <= WORKING_SWIM_CAP_MS);
  assert.equal(workFx.workersMap.get('["p1","t1"]').agentStatus, 'working', 'Native agent status must never mutate');

  // Unreachable shore (maxDistance too small) rejects water entry cleanly so actor never gets trapped
  assert.equal(findReachableShoreAnchor(200, 1500, { maxDistance: 50 }), null);
});

test('23F: owner can re-pick up an eligible swimming actor cleanly without double ownership and camera Follow tracks swimmer', () => {
  const fx = makeFixture({
    golden: { trait: 'playful', waterPreference: 'lover', favoriteZones: ['hideout-garden'], dislikedZones: [] },
  });
  const worker = fx.workersMap.get('["p1","t1"]');

  // Drop into water near Quiet Hideout
  const drop1 = holdAndDragTo(fx.pickup, fx.motion, fx.stage, worker, 820, 1340, 1000);
  assert.equal(drop1.action, 'water-dropped');
  assert.equal(fx.swim.isSwimming('["p1","t1"]'), true);

  // Engage Camera Follow at 100% zoom on swimming actor -> tracks swimmer across water!
  fx.stage.setZoom(1.0);
  fx.stage.sync({ space: 's1', keys: ['["p1","t1"]'], width: 422, height: 500, motion: fx.motion });
  assert.equal(fx.stage.locateActor('["p1","t1"]', { follow: true }), true);
  assert.equal(fx.stage.mode, 'follow');
  assert.ok(fx.stage.focusY > 1050, `Follow must track swimmer in water, got focusY=${fx.stage.focusY}`);
  // Return to 42% zoom for cross-island drag to Quiet Hideout
  fx.stage.setZoom(0.42);
  fx.stage.sync({ space: 's1', keys: ['["p1","t1"]'], width: 422, height: 500, motion: fx.motion });

  // Re-pick up the swimming actor -> swim hands off cleanly, zero double ownership!
  const drop2 = holdAndDragTo(fx.pickup, fx.motion, fx.stage, worker, 1180, 1404, 2500);
  assert.equal(fx.swim.isSwimming('["p1","t1"]'), false, 'Swimming must release when re-picked up and dropped on land');
  assert.equal(fx.pickup.isHeld(), false);
  assert.equal(drop2.action, 'dropped');
  assert.equal(drop2.resolved.island, 'quiet-hideout');
  assert.equal(drop2.behavior.disposition, 'dwell_favorite');
  assert.equal(drop2.behavior.preference, 'favorite');
});

test('23F: Blocked/Error escalation, Escape, disable, Space switch, and actor removal settle swimmers safely', () => {
  const fx = makeFixture({
    golden: { trait: 'playful', waterPreference: 'lover', favoriteZones: [], dislikedZones: [] },
  });
  fx.swim.tryEnterWater({
    actorKey: '["p1","t1"]',
    charId: 'golden',
    status: 'idle',
    x: 684,
    y: 1316,
    originPos: { x: 736, y: 548, region: 'torii-courtyard' },
    motion: fx.motion,
    now: 1000,
  });
  assert.equal(fx.swim.isSwimming('["p1","t1"]'), true);

  // Escalate status to Blocked mid-swim -> immediate safe recovery to walkable land!
  fx.workersMap.get('["p1","t1"]').agentStatus = 'blocked';
  fx.swim.sync({ spaceId: 's1', workers: fx.workersMap, motion: fx.motion, now: 1200 });
  assert.equal(fx.swim.isSwimming('["p1","t1"]'), false);
  const posAfterBlocked = fx.motion.position('["p1","t1"]');
  assert.equal(isExpandedPointWalkable(posAfterBlocked.x, posAfterBlocked.y), true);

  // Blocked/Error cannot start a new swim
  const blockedEntry = fx.swim.tryEnterWater({
    actorKey: '["p1","t1"]',
    charId: 'golden',
    status: 'error',
    x: 684,
    y: 1316,
    originPos: posAfterBlocked,
    motion: fx.motion,
    now: 1300,
  });
  assert.equal(blockedEntry.entered, false);
  assert.equal(blockedEntry.reason, 'ineligible-status');

  // Re-enter as idle, then disable interactions -> settles cleanly
  fx.workersMap.get('["p1","t1"]').agentStatus = 'idle';
  fx.swim.tryEnterWater({
    actorKey: '["p1","t1"]',
    charId: 'golden',
    status: 'idle',
    x: 684,
    y: 1316,
    originPos: posAfterBlocked,
    motion: fx.motion,
    now: 1500,
  });
  assert.equal(fx.swim.isSwimming('["p1","t1"]'), true);
  fx.swim.setEnabled(false, { motion: fx.motion, now: 1600 });
  assert.equal(fx.swim.isSwimming('["p1","t1"]'), false);
  assert.equal(isExpandedPointWalkable(fx.motion.position('["p1","t1"]').x, fx.motion.position('["p1","t1"]').y), true);

  // Re-enable, enter water, then remove actor -> released without reviving
  fx.swim.setEnabled(true, { motion: fx.motion, now: 1700 });
  fx.swim.tryEnterWater({
    actorKey: '["p1","t1"]',
    charId: 'golden',
    status: 'idle',
    x: 684,
    y: 1316,
    originPos: posAfterBlocked,
    motion: fx.motion,
    now: 1750,
  });
  fx.motion.actors.delete('["p1","t1"]');
  fx.workersMap.delete('["p1","t1"]');
  fx.swim.sync({ spaceId: 's1', workers: fx.workersMap, motion: fx.motion, now: 1800 });
  assert.equal(fx.swim.isSwimming('["p1","t1"]'), false);
  assert.equal(fx.motion.actors.has('["p1","t1"]'), false, 'Removed swimmer must never be resurrected');
});

test('23F: favorite, disliked, and neutral land drops select zone-aware reactions and intra-island moves without sea walking', () => {
  const profile = {
    trait: 'shy',
    waterPreference: 'shy',
    favoriteZones: ['hideout-shelter', 'tea-house-patio'],
    dislikedZones: ['workshop-path', 'hideout-dock'],
  };

  // Favorite shelter -> dwell & rest/happy, stays put
  const fav = resolveLandDropBehavior({ zone: 'hideout-shelter', island: 'quiet-hideout', profile, status: 'idle', rng: () => 0.2 });
  assert.equal(fav.disposition, 'dwell_favorite');
  assert.equal(fav.envKind, 'shelter');
  assert.equal(fav.reactionId, 'rest');
  assert.equal(fav.shouldMove, false);
  assert.ok(projectEnvironmentPixels({ ...fav, elapsedMs: 100 }, { screenX: 200, screenY: 300 }, 48).length > 0);

  // Disliked hideout dock -> pout/head_shake and bounded intra-island move staying strictly on Quiet Hideout!
  const disliked = resolveLandDropBehavior({ zone: 'hideout-dock', island: 'quiet-hideout', profile, status: 'idle', rng: () => 0.3 });
  assert.equal(disliked.disposition, 'leave_disliked');
  assert.ok(disliked.reactionId === 'pout' || disliked.reactionId === 'head_shake');
  assert.equal(disliked.shouldMove, true);
  assert.ok(projectEnvironmentPixels({ ...disliked, elapsedMs: 100 }, { screenX: 200, screenY: 300 }, 48).length > 0);

  const hideoutMove = findIntraIslandDropMove({ x: 992, y: 1382 }, { island: 'quiet-hideout', away: true });
  assert.ok(hideoutMove, 'Disliked drop on Quiet Hideout must find valid intra-island destination');
  assert.equal(islandAt(hideoutMove.x, hideoutMove.y), 'quiet-hideout', 'Must never walk across sea to Main Island');

  // Working status on favorite zone stays non-displacing
  const workFav = resolveLandDropBehavior({ zone: 'tea-house-patio', island: 'main-island', profile, status: 'working' });
  assert.equal(workFav.disposition, 'stay_working');
  assert.equal(workFav.shouldMove, false);
  assert.equal(workFav.reactionId, 'happy');
});

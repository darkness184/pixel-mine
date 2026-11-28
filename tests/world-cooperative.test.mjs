import test from 'node:test';
import assert from 'node:assert/strict';

import {
  COOPERATIVE_ACTIVITY_SITES,
  COOP_APPROACH_MAX_MS,
  COOP_APPROACH_MIN_MS,
  COOP_COOLDOWN_MAX_MS,
  COOP_COOLDOWN_MIN_MS,
  COOP_DURATION_MAX_MS,
  COOP_DURATION_MIN_MS,
  COOP_INTERVAL_MAX_MS,
  COOP_INTERVAL_MIN_MS,
  MIN_COOP_PAIR_SPACING,
  WorldActivityController,
  validateCooperativeSite,
} from '../mods/pixel-mine/world-activities.js';
import {
  MEETUP_SPOT_BY_ID,
  WorldSocialController,
} from '../mods/pixel-mine/world-social.js';
import {
  computeCooperativeCueLayout,
  rectsOverlap,
} from '../mods/pixel-mine/world-expressions.js';
import {
  ACTOR_SEPARATION_RADIUS,
  MAX_CONCURRENT_MOVERS,
  WorldMotion2D,
} from '../mods/pixel-mine/world-motion-2d.js';
import {
  GROUND_FOOTPRINT_RADIUS,
  ISLAND_SPAWNS,
  UNAVAILABLE_REGIONS,
  findRoute,
  isPointWalkable,
  obstacleAt,
} from '../mods/pixel-mine/world-navigation.js';
import { corridorAt, physicalOccupantsInCorridor } from '../mods/pixel-mine/world-traffic.js';
import { WorldStageController } from '../mods/pixel-mine/world-stage.js';

function makeLcg(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

const dummyWalk = { frameDurationMs: 125 };
const SEVEN_IDS = ['thunder', 'golden', 'amber', 'lavender', 'sakura', 'nao-star', 'luna-moon'];

function makeWorkers(count, overrides = {}) {
  return SEVEN_IDS.slice(0, count).map((id, i) => {
    const key = `w-${i}-${id}`;
    return {
      key,
      status: 'idle',
      animation: 'idle',
      decoration: null,
      walk: dummyWalk,
      ...(overrides[key] ?? {}),
    };
  });
}

test('Task 17B: both COOPERATIVE_ACTIVITY_SITES are walkable, spaced >= 104, clear of corridors/obstacles/throats, and reachable from all spawns', () => {
  assert.equal(COOPERATIVE_ACTIVITY_SITES.length, 2);
  const ids = new Set(COOPERATIVE_ACTIVITY_SITES.map(s => s.id));
  assert.ok(ids.has('coop-tea-break'));
  assert.ok(ids.has('coop-harbor-watching'));

  for (const site of COOPERATIVE_ACTIVITY_SITES) {
    const check = validateCooperativeSite(site);
    assert.equal(check.ok, true, `Site ${site.id} invalid: ${check.reason}`);
    assert.ok(check.spacing >= MIN_COOP_PAIR_SPACING, `Spacing too tight for ${site.id}: ${check.spacing}`);
    for (const [label, pt] of [['a', site.a], ['b', site.b]]) {
      assert.equal(isPointWalkable(pt.x, pt.y, { clearance: GROUND_FOOTPRINT_RADIUS }), true);
      assert.equal(obstacleAt(pt.x, pt.y, GROUND_FOOTPRINT_RADIUS), null);
      assert.equal(corridorAt(pt.x, pt.y), null);
      for (const spawn of ISLAND_SPAWNS) {
        const r = findRoute({ x: spawn.x, y: spawn.y }, { x: pt.x, y: pt.y }, { step: 1 });
        assert.equal(r.valid, true, `${spawn.id} -> ${site.id}.${label} unreachable: ${r.reason}`);
      }
    }
  }

  // Harbor Watching endpoints stay clear of pier throat waypoints wp-dock-c (716,836) and wp-dock-top (736,790)
  const harbor = COOPERATIVE_ACTIVITY_SITES.find(s => s.id === 'coop-harbor-watching');
  for (const pt of [harbor.a, harbor.b]) {
    assert.ok(Math.hypot(pt.x - 716, pt.y - 836) >= ACTOR_SEPARATION_RADIUS, 'Harbor anchor too close to wp-dock-c');
    assert.ok(Math.hypot(pt.x - 736, pt.y - 790) >= ACTOR_SEPARATION_RADIUS, 'Harbor anchor too close to wp-dock-top');
  }

  // Shared Tea Break endpoints stay clear of tea-table obstacle & east patio mouth wp-tea-e (446, 672)
  const tea = COOPERATIVE_ACTIVITY_SITES.find(s => s.id === 'coop-tea-break');
  for (const pt of [tea.a, tea.b]) {
    assert.ok(Math.hypot(pt.x - 446, pt.y - 672) >= ACTOR_SEPARATION_RADIUS, 'Tea anchor too close to wp-tea-e');
  }

  // Disconnected mine trail & offshore islet remain rejected
  for (const unavail of UNAVAILABLE_REGIONS) {
    const bad = {
      id: `bad-${unavail.id}`,
      region: unavail.id,
      a: { x: unavail.samplePoint.x, y: unavail.samplePoint.y, facing: 'right' },
      b: { x: unavail.samplePoint.x + 110, y: unavail.samplePoint.y, facing: 'left' },
    };
    assert.equal(validateCooperativeSite(bad).ok, false);
  }
});

test('Task 17B: atomic cooperative reservation rolls back cleanly on conflict and blocks cross-type reservation overlap', () => {
  const motion = new WorldMotion2D({ rng: makeLcg(11) });
  const workers = makeWorkers(3);
  motion.sync({ space: 's1', workers, visible: true, now: 0 });
  const [k0, k1, k2] = workers.map(w => w.key);

  // Place k2 directly on coop-harbor-watching.b -> plan must reject atomically with zero reservations
  const harbor = COOPERATIVE_ACTIVITY_SITES.find(s => s.id === 'coop-harbor-watching');
  motion.actors.get(k2).x = harbor.b.x;
  motion.actors.get(k2).y = harbor.b.y;
  motion.actors.get(k2).region = 'wooden-dock';

  const blockedPlan = motion.evaluateCoopActivityPlan(k0, k1, harbor);
  assert.equal(blockedPlan.ok, false);
  assert.equal(blockedPlan.reason, 'site-occupied');
  assert.equal(motion.reservations.size, 0);

  // Place k0 on lower-landing and k1 in Torii Courtyard (staggered cleanly), move k2 to Gazebo Plaza
  motion.actors.get(k0).x = 650;
  motion.actors.get(k0).y = 724;
  motion.actors.get(k0).region = 'lower-landing';
  motion.actors.get(k1).x = 854;
  motion.actors.get(k1).y = 548;
  motion.actors.get(k1).region = 'torii-courtyard';
  motion.actors.get(k2).x = 1152;
  motion.actors.get(k2).y = 496;
  motion.actors.get(k2).region = 'gazebo-plaza';
  const okPlan = motion.evaluateCoopActivityPlan(k0, k1, harbor);
  assert.equal(okPlan.ok, true, `Harbor coop plan failed: ${okPlan.reason}`);
  const start = motion.startCoopActivityPair('coop-atom-1', okPlan, 100);
  assert.equal(start.ok, true);
  assert.equal(motion.reservations.has('coop:coop-harbor-watching:a'), true);
  assert.equal(motion.reservations.has('coop:coop-harbor-watching:b'), true);

  // Cross-type check: another pair (if 4 workers) cannot reserve overlapping meetup-dock
  const dockSpot = MEETUP_SPOT_BY_ID.get('meetup-dock');
  assert.equal(motion.isMeetupEndpointFree(dockSpot.a, 'meetup:meetup-dock:a', new Set([k2])), false);
});

test('Task 17B: full cooperative lifecycle (approach -> wait_partner -> verify both -> activity -> recover) with strict pre-arrival cue gating', () => {
  const motion = new WorldMotion2D({ rng: makeLcg(17) });
  const activities = new WorldActivityController({
    enabled: true,
    cooperativeEnabled: true,
    soloIntervalMinMs: 999999,
    soloIntervalMaxMs: 999999,
    multiIntervalMinMs: 999999,
    multiIntervalMaxMs: 999999,
    coopIntervalMinMs: 150,
    coopIntervalMaxMs: 150,
    coopDurationMinMs: 5500,
    coopDurationMaxMs: 5500,
    rng: makeLcg(19),
    coopRng: makeLcg(23),
    now: 0,
  });
  const workers = makeWorkers(2);
  motion.sync({ space: 's1', workers, visible: true, now: 0 });
  // Place k0 near tea house and k1 at courtyard so k0 arrives first (testing wait_partner!)
  motion.actors.get(workers[0].key).x = 264;
  motion.actors.get(workers[0].key).y = 670;
  motion.actors.get(workers[0].key).region = 'tea-house-patio';
  motion.actors.get(workers[1].key).x = 650;
  motion.actors.get(workers[1].key).y = 724;
  motion.actors.get(workers[1].key).region = 'lower-landing';

  activities.sync({ space: 's1', workers, motion, visible: true, enabled: true, now: 0 });

  const phases = [];
  let cueBeforeBoth = false;
  let actStart = null;
  let actEnd = null;

  for (let now = 50; now <= 30000; now += 50) {
    motion.tick(50, now);
    activities.sync({ space: 's1', workers, motion, visible: true, enabled: true, now });
    activities.tick(now, motion);

    const pres = activities.coopPresentationSnapshot(now);
    if (activities.coopActive) {
      if (phases[phases.length - 1] !== activities.coopActive.phase) phases.push(activities.coopActive.phase);
      if (activities.coopActive.phase !== 'activity' && pres) cueBeforeBoth = true;
      if (activities.coopActive.phase === 'activity' && actStart === null) {
        actStart = now;
        assert.ok(pres, 'Shared cue must render once both participants arrive');
        assert.equal(activities.coopActive.arrived.size, 2);
        const [kA, kB] = activities.coopActive.participants;
        const pA = motion.position(kA);
        const pB = motion.position(kB);
        assert.ok(Math.hypot(pB.x - pA.x, pB.y - pA.y) >= ACTOR_SEPARATION_RADIUS);
      }
    } else if (actStart !== null && actEnd === null) {
      actEnd = now;
      break;
    }
  }

  assert.equal(cueBeforeBoth, false, 'Shared cooperative cue must NEVER render during approach or wait_partner');
  assert.ok(phases.includes('approach'));
  assert.ok(phases.includes('wait_partner'), `Expected wait_partner phase, saw ${JSON.stringify(phases)}`);
  assert.ok(phases.includes('activity'));
  assert.notEqual(actStart, null);
  assert.notEqual(actEnd, null);
  const dur = actEnd - actStart;
  assert.ok(dur >= 5450 && dur <= 5600, `Expected ~5500ms coop duration, got ${dur}ms`);
  assert.equal(activities.telemetry().cooperative.completions, 1);
  assert.equal(activities.coopPresentationSnapshot(actEnd), null);
  assert.equal(motion.reservations.size, 0);
});

test('Task 17B: 0-worker and 1-worker spaces never start cooperative activities and schedule zero extra cooperative wakes', () => {
  for (const count of [0, 1]) {
    const motion = new WorldMotion2D({ rng: makeLcg(31) });
    const activities = new WorldActivityController({
      enabled: true,
      cooperativeEnabled: true,
      soloIntervalMinMs: 60000,
      soloIntervalMaxMs: 60000,
      coopIntervalMinMs: 100,
      coopIntervalMaxMs: 100,
      rng: makeLcg(37),
      coopRng: makeLcg(41),
      now: 0,
    });
    const workers = makeWorkers(count);
    motion.sync({ space: 's1', workers, visible: true, now: 0 });
    activities.sync({ space: 's1', workers, motion, visible: true, enabled: true, now: 0 });
    if (count === 0) {
      assert.equal(activities.nextFrameDelay(0), null);
    } else {
      // Must NOT wake at 100ms for coop when only 1 worker exists!
      assert.equal(activities.nextFrameDelay(0), 60000);
    }
    for (let now = 50; now <= 5000; now += 50) {
      motion.tick(50, now);
      activities.tick(now, motion);
      assert.equal(activities.coopActive, null);
    }
    assert.equal(activities.telemetry().cooperative.starts, 0);
  }
});

test('Task 17B: interruption at every phase for BOTH participants plus removal, Pomodoro, toggle OFF, reducedMotion, hidden, Space switch, timeout, and close', () => {
  function startCoop(phaseTarget = 'approach') {
    const motion = new WorldMotion2D({ rng: makeLcg(51) });
    const social = new WorldSocialController({ enabled: false, rng: makeLcg(53), now: 0 });
    const activities = new WorldActivityController({
      enabled: true,
      cooperativeEnabled: true,
      soloIntervalMinMs: 999999,
      soloIntervalMaxMs: 999999,
      multiIntervalMinMs: 999999,
      multiIntervalMaxMs: 999999,
      coopIntervalMinMs: 100,
      coopIntervalMaxMs: 100,
      coopDurationMinMs: 6000,
      coopDurationMaxMs: 6000,
      rng: makeLcg(59),
      coopRng: makeLcg(61),
      now: 0,
    });
    const workers = makeWorkers(2);
    motion.sync({ space: 's1', workers, visible: true, now: 0 });
    motion.actors.get(workers[0].key).x = 544; motion.actors.get(workers[0].key).y = 862; motion.actors.get(workers[0].key).region = 'wooden-dock';
    motion.actors.get(workers[1].key).x = 736; motion.actors.get(workers[1].key).y = 724; motion.actors.get(workers[1].key).region = 'lower-landing';
    activities.sync({ space: 's1', workers, motion, social, visible: true, enabled: true, now: 0 });

    let now = 0;
    for (let step = 0; step < 300; step++) {
      now += 50;
      motion.tick(50, now);
      activities.sync({ space: 's1', workers, motion, social, visible: true, enabled: true, now });
      activities.tick(now, motion, social);
      if (activities.coopActive) {
        if (phaseTarget === 'approach' && (activities.coopActive.phase === 'approach' || activities.coopActive.phase === 'wait_partner')) break;
        if (activities.coopActive.phase === phaseTarget) break;
      }
    }
    assert.ok(activities.coopActive, `Failed to reach phase ${phaseTarget}`);
    return { motion, social, activities, workers, now };
  }

  function assertCoopClean(motion, activities, prefix) {
    assert.equal(activities.coopActive, null);
    assert.equal(activities.coopState, 'idle');
    assert.equal(activities.coopPending, null);
    assert.equal(activities.coopPresentationSnapshot(999999), null);
    assert.equal(motion.socialSlotReserve, 0);
    for (const destId of motion.reservations.keys()) {
      assert.ok(!destId.startsWith('coop:'), `Stale coop reservation: ${destId}`);
    }
    const keys = Object.keys(activities.telemetry().cooperative.cancelReasons);
    assert.ok(keys.some(k => k.startsWith(prefix)), `Expected cancel '${prefix}*', got ${JSON.stringify(keys)}`);
  }

  // Interrupt EACH participant (index 0 and index 1) during wait_partner AND activity for Working/Blocked/Error/done
  for (const phase of ['wait_partner', 'activity']) {
    for (const pIdx of [0, 1]) {
      for (const [status, anim] of [['working', 'working'], ['blocked', 'blocked'], ['error', 'error'], ['done', 'happy']]) {
        const { motion, social, activities, workers, now } = startCoop(phase);
        const targetKey = activities.coopActive.participants[pIdx];
        const partnerKey = activities.coopActive.participants[1 - pIdx];
        const posBefore = { ...motion.position(targetKey) };
        const upd = workers.map(w => (w.key === targetKey ? { ...w, status, animation: anim } : w));
        motion.sync({ space: 's1', workers: upd, visible: true, now: now + 50 });
        activities.sync({ space: 's1', workers: upd, motion, social, visible: true, enabled: true, now: now + 50 });
        assertCoopClean(motion, activities, `participant-${status}`);
        // Busy actor stays in place, eligible partner released to rest with nextOpportunityAt
        const posAfter = motion.position(targetKey);
        assert.equal(posAfter.x, posBefore.x);
        assert.equal(posAfter.y, posBefore.y);
        assert.equal(motion.actors.get(partnerKey).activityHold, null);
      }
    }
  }

  // Pomodoro, disabled, reducedMotion, hidden, space-switch, timeout, participant-removed (preserving corridor occupancy), close
  {
    const { motion, social, activities, workers, now } = startCoop('activity');
    activities.sync({ space: 's1', workers, motion, social, visible: true, enabled: true, pomodoroActive: true, now: now + 50 });
    assertCoopClean(motion, activities, 'pomodoro-focus');
  }
  {
    const { motion, social, activities, now } = startCoop('activity');
    activities.setEnabled(false, now + 50, motion, social);
    assertCoopClean(motion, activities, 'disabled');
  }
  {
    const { motion, social, activities, workers, now } = startCoop('activity');
    activities.sync({ space: 's1', workers, motion, social, visible: true, enabled: true, reducedMotion: true, now: now + 50 });
    assertCoopClean(motion, activities, 'reduced-motion');
  }
  {
    const { motion, social, activities, workers, now } = startCoop('activity');
    activities.sync({ space: 's1', workers, motion, social, visible: false, enabled: true, now: now + 50 });
    assertCoopClean(motion, activities, 'hidden');
  }
  {
    const { motion, social, activities, workers, now } = startCoop('activity');
    activities.sync({ space: 's2', workers, motion, social, visible: true, enabled: true, now: now + 50 });
    assertCoopClean(motion, activities, 'space-switch');
  }
  {
    const { motion, social, activities } = startCoop('wait_partner');
    const dl = activities.coopActive.approachDeadlineAt;
    activities.tick(dl + 100, motion, social);
    assertCoopClean(motion, activities, 'approach-timeout');
  }
  {
    // Real participant removal while partner stands physically inside upper-stairs corridor
    const { motion, social, activities, workers, now } = startCoop('wait_partner');
    const [kA, kB] = activities.coopActive.participants;
    motion.actors.get(kB).x = 736;
    motion.actors.get(kB).y = 320;
    motion.actors.get(kB).region = 'upper-stairs';
    const rem = workers.filter(w => w.key !== kA);
    motion.sync({ space: 's1', workers: rem, visible: true, now: now + 50 });
    activities.sync({ space: 's1', workers: rem, motion, social, visible: true, enabled: true, now: now + 50 });
    assertCoopClean(motion, activities, 'participant-removed');
    const occ = physicalOccupantsInCorridor('upper-stairs', motion.actors);
    assert.equal(occ.length, 1);
    assert.equal(occ[0].key, kB);
  }
  {
    const { motion, social, activities } = startCoop('activity');
    activities.close(motion, social);
    assert.equal(activities.coopActive, null);
    assert.equal(activities.nextFrameDelay(999999), null);
  }
});

test('Task 17B: global single-pair and single-pending-admission invariants hold between social and cooperative controllers', () => {
  const motion = new WorldMotion2D({ rng: makeLcg(71) });
  const social = new WorldSocialController({ enabled: true, intervalMinMs: 100, intervalMaxMs: 100, rng: makeLcg(73), now: 0 });
  const activities = new WorldActivityController({
    enabled: true,
    cooperativeEnabled: true,
    soloIntervalMinMs: 100,
    soloIntervalMaxMs: 100,
    multiIntervalMinMs: 100,
    multiIntervalMaxMs: 100,
    coopIntervalMinMs: 100,
    coopIntervalMaxMs: 100,
    rng: makeLcg(79),
    coopRng: makeLcg(83),
    now: 0,
  });
  const workers = makeWorkers(7);
  motion.sync({ space: 's1', workers, visible: true, now: 0 });
  social.sync({ space: 's1', workers, motion, activities, visible: true, enabled: true, now: 0 });
  activities.sync({ space: 's1', workers, motion, social, visible: true, enabled: true, now: 0 });

  for (let now = 50; now <= 60000; now += 50) {
    motion.tick(50, now);
    social.sync({ space: 's1', workers, motion, activities, visible: true, enabled: true, now });
    activities.sync({ space: 's1', workers, motion, social, visible: true, enabled: true, now });
    social.tick(now, motion, activities);
    activities.tick(now, motion, social);

    // Never simultaneous pair events
    assert.equal(Boolean(social.active && activities.coopActive), false, 'Simultaneous social + cooperative pair event!');
    // Never simultaneous pending pair admissions
    assert.equal(Boolean(social.pendingOpportunity && activities.coopPending), false, 'Simultaneous pending admissions!');
    // Never exceed MAX_CONCURRENT_MOVERS
    assert.ok(motion.activeMoverCount() <= MAX_CONCURRENT_MOVERS);
    // Never double-own an actor between solo and cooperative or social
    if (activities.active && activities.coopActive) {
      assert.equal(activities.coopActive.participants.includes(activities.active.actorKey), false);
    }
  }
});

test('Task 17B: cooperative cue layout anchors to pair midpoint, gates full visibility on both participants, handles narrow/Overview/reducedMotion, and keeps canonical coords invariant', () => {
  const pres = {
    eventId: 'c1',
    activityId: 'coop-tea-break',
    label: 'Shared Tea Break',
    cueKind: 'coop_tea',
    participants: ['w0', 'w1'],
    phase: 'activity',
    cooperative: true,
    elapsedMs: 1200,
  };
  const cam = { mode: 'explore', scale: 0.44, offsetX: 0, offsetY: 0, mapW: 676, mapH: 450 };
  const bothOn = [
    { key: 'w0', x: 256, y: 636, screenX: 120, screenY: 240, visible: true },
    { key: 'w1', x: 420, y: 618, screenX: 200, screenY: 232, visible: true },
  ];

  const std = computeCooperativeCueLayout({ presentation: pres, projected: bothOn, stageWidth: 377, stageHeight: 400, spriteSize: 62, cam });
  assert.equal(std.render, true);
  assert.equal(std.height, 28);
  assert.equal(std.width, 38);
  assert.equal(std.visibility, 'full');
  assert.equal(std.bothVisible, true);
  assert.ok(Math.abs((std.x + std.width / 2) - 160) <= 2, 'Cue must anchor at pair horizontal midpoint');
  assert.ok(std.y + std.height + std.tailH <= 232 - 62, 'Cue must sit cleanly above both sprites');
  assert.equal(rectsOverlap(std, { x: 72, y: 242, width: 96, height: 32 }), false);

  const narrow = computeCooperativeCueLayout({ presentation: pres, projected: bothOn, stageWidth: 250, stageHeight: 400, spriteSize: 52, cam });
  assert.equal(narrow.render, true);
  assert.equal(narrow.height, 24);

  // Only one participant on screen -> partial (never full!)
  const oneOff = [
    { key: 'w0', screenX: -40, screenY: 240, visible: false },
    { key: 'w1', screenX: 60, screenY: 232, visible: true },
  ];
  const part = computeCooperativeCueLayout({ presentation: pres, projected: oneOff, stageWidth: 377, stageHeight: 400, spriteSize: 62, cam });
  assert.equal(part.visibility, 'partial');
  assert.equal(part.bothVisible, false);

  // Both participants offscreen -> suppressed (no floating edge cue)
  const bothOff = [
    { key: 'w0', screenX: -120, screenY: 240, visible: false },
    { key: 'w1', screenX: -40, screenY: 232, visible: false },
  ];
  const off = computeCooperativeCueLayout({ presentation: pres, projected: bothOff, stageWidth: 377, stageHeight: 400, spriteSize: 62, cam });
  assert.equal(off.render, false);
  assert.equal(off.missReason, 'pair-offscreen');

  // Reduced motion suppresses cue
  const red = computeCooperativeCueLayout({ presentation: pres, projected: bothOn, stageWidth: 377, stageHeight: 400, spriteSize: 62, cam, reducedMotion: true });
  assert.equal(red.render, false);
  assert.equal(red.missReason, 'reduced-motion');

  // Overview compact pip when both inside island rect
  const ov = computeCooperativeCueLayout({
    presentation: pres,
    projected: [
      { key: 'w0', screenX: 90, screenY: 210, displayX: 90, displayY: 210, visible: true },
      { key: 'w1', screenX: 130, screenY: 205, displayX: 130, displayY: 205, visible: true },
    ],
    stageWidth: 377,
    stageHeight: 400,
    spriteSize: 62,
    cam: { mode: 'overview', offsetX: 0, offsetY: 70, mapW: 377, mapH: 251 },
  });
  assert.equal(ov.render, true);
  assert.equal(ov.kind, 'overview_coop_pip');

  // Camera pan/zoom/mode invariance does not mutate canonical coordinates
  const stage = new WorldStageController({ width: 377, height: 400, mode: 'explore' });
  const motion = new WorldMotion2D({ rng: makeLcg(97) });
  const workers = makeWorkers(2);
  motion.sync({ space: 's1', workers, visible: true, now: 0 });
  const beforePos = workers.map(w => ({ ...motion.position(w.key) }));
  stage.setPreset('west');
  stage.setZoom(1.2);
  stage.sync({ space: 's1', keys: workers.map(w => w.key), motion });
  stage.setMode('overview');
  stage.sync({ space: 's1', keys: workers.map(w => w.key), motion });
  for (let i = 0; i < workers.length; i++) {
    assert.equal(motion.position(workers[i].key).x, beforePos[i].x);
    assert.equal(motion.position(workers[i].key).y, beforePos[i].y);
  }
});

test('Task 17B: matched 5-seed 180s simulations meet cooperative, social, solo, and safety acceptance thresholds while preserving disabled parity', () => {
  const seeds = [101, 202, 303, 404, 2026];
  const median = arr => [...arr].sort((a, b) => a - b)[Math.floor(arr.length / 2)];

  function runFive(workerCount, socialOn, actOn, coopOn) {
    return seeds.map(seed => {
      const motion = new WorldMotion2D({ rng: makeLcg(seed) });
      const social = new WorldSocialController({ enabled: socialOn, rng: makeLcg(seed ^ 0x51a7), now: 0 });
      const activities = new WorldActivityController({
        enabled: actOn,
        cooperativeEnabled: coopOn,
        rng: makeLcg(seed ^ 0x9b31),
        coopRng: makeLcg(seed ^ 0x3c7d),
        now: 0,
      });
      const workers = makeWorkers(workerCount);
      motion.sync({ space: 'sp1', workers, visible: true, now: 0 });
      social.sync({ space: 'sp1', workers, motion, activities, visible: true, enabled: socialOn, now: 0 });
      activities.sync({ space: 'sp1', workers, motion, social, visible: true, enabled: actOn, now: 0 });

      let minSep = Infinity;
      let committedInvalid = 0;
      for (let now = 50; now <= 180000; now += 50) {
        motion.tick(50, now);
        social.sync({ space: 'sp1', workers, motion, activities, visible: true, enabled: socialOn, now });
        activities.sync({ space: 'sp1', workers, motion, social, visible: true, enabled: actOn, now });
        social.tick(now, motion, activities);
        activities.tick(now, motion, social);
        const actors = [...motion.actors.values()];
        for (let i = 0; i < actors.length; i++) {
          if (!isPointWalkable(actors[i].x, actors[i].y, { clearance: GROUND_FOOTPRINT_RADIUS })) committedInvalid++;
          for (let j = i + 1; j < actors.length; j++) {
            const d = Math.hypot(actors[i].x - actors[j].x, actors[i].y - actors[j].y);
            if (d < minSep) minSep = d;
          }
        }
      }
      assert.equal(committedInvalid, 0, `${workerCount}w seed=${seed}: committed invalid step`);
      assert.ok(minSep >= ACTOR_SEPARATION_RADIUS - 0.5, `${workerCount}w seed=${seed}: minSep=${minSep}`);
      assert.ok(motion.telemetry().maxConcurrentObserved <= MAX_CONCURRENT_MOVERS);
      for (const destId of motion.reservations.keys()) {
        if (destId.startsWith('meetup:')) assert.ok(social.active, 'Stale meetup reservation');
        if (destId.startsWith('activity:')) assert.ok(activities.active, 'Stale solo reservation');
        if (destId.startsWith('coop:')) assert.ok(activities.coopActive, 'Stale coop reservation');
      }
      return { m: motion.telemetry(), s: social.telemetry(180000), a: activities.telemetry() };
    });
  }

  // Disabled parity
  const off7 = runFive(7, false, false, false);
  assert.equal(median(off7.map(r => r.m.routesCompleted)), 58);
  assert.equal(median(off7.map(r => r.m.blockedStops)), 59);
  assert.equal(median(off7.map(r => r.m.totalCanonicalDistance)), 38689);
  assert.equal(median(off7.map(r => r.a.cooperative.completions)), 0);

  // Post-gate baseline (Social+Solo ON, Coop OFF) vs Cooperative ON at 7w and 3w
  const base7 = runFive(7, true, true, false);
  const coop7 = runFive(7, true, true, true);
  const base7Ord = median(base7.map(r => r.m.ordinaryRoutesCompleted));
  const base7Blk = median(base7.map(r => r.m.blockedStops));
  const coop7Med = median(coop7.map(r => r.a.cooperative.completions));
  const coop7Sites = new Set(coop7.flatMap(r => Object.keys(r.a.cooperative.completionsBySite)));

  assert.ok(coop7Med >= 2, `7w cooperative median < 2: ${coop7.map(r => r.a.cooperative.completions)}`);
  assert.equal(coop7Sites.size, 2, `Expected both cooperative sites exercised across 7w seeds, got ${[...coop7Sites]}`);
  assert.ok(median(coop7.map(r => r.s.meetupsCompleted)) >= 4, `7w social median < 4: ${coop7.map(r => r.s.meetupsCompleted)}`);
  assert.ok(median(coop7.map(r => r.a.completions)) >= 3, `7w solo median < 3: ${coop7.map(r => r.a.completions)}`);
  assert.ok(median(coop7.map(r => r.m.ordinaryRoutesCompleted)) >= Math.floor(base7Ord * 0.9), `7w ordinary routes dropped below 90% of post-gate baseline`);
  assert.ok(median(coop7.map(r => r.m.blockedStops)) <= Math.ceil(base7Blk * 1.25), `7w blocked stops exceeded 125% of post-gate baseline`);

  const base3 = runFive(3, true, true, false);
  const coop3 = runFive(3, true, true, true);
  assert.ok(median(coop3.map(r => r.s.meetupsCompleted)) >= 3, `3w social median < 3: ${coop3.map(r => r.s.meetupsCompleted)}`);
  assert.ok(median(coop3.map(r => r.a.completions)) >= 3, `3w solo median < 3: ${coop3.map(r => r.a.completions)}`);
  assert.ok(median(coop3.map(r => r.m.ordinaryRoutesCompleted)) >= Math.floor(median(base3.map(r => r.m.ordinaryRoutesCompleted)) * 0.9));

  // Production timing constant bounds
  assert.ok(COOP_INTERVAL_MIN_MS >= 20000 && COOP_INTERVAL_MAX_MS <= 35000);
  assert.ok(COOP_DURATION_MIN_MS >= 5000 && COOP_DURATION_MAX_MS <= 7000);
  assert.ok(COOP_COOLDOWN_MIN_MS >= 30000 && COOP_COOLDOWN_MAX_MS <= 50000);
  assert.ok(COOP_APPROACH_MIN_MS >= 6000 && COOP_APPROACH_MAX_MS <= 18000);
});

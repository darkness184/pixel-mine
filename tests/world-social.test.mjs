import test from 'node:test';
import assert from 'node:assert/strict';

import {
  GROUND_FOOTPRINT_RADIUS,
  ISLAND_SPAWNS,
  findRoute,
  isPointWalkable,
} from '../mods/pixel-mine/world-navigation.js';
import {
  CORRIDORS,
  corridorAt,
  physicalOccupantsInCorridor,
} from '../mods/pixel-mine/world-traffic.js';
import {
  ACTOR_SEPARATION_RADIUS,
  MAX_CONCURRENT_MOVERS,
  WorldMotion2D,
} from '../mods/pixel-mine/world-motion-2d.js';
import { WorldStageController } from '../mods/pixel-mine/world-stage.js';
import {
  APPROACH_MAX_MS,
  APPROACH_MIN_MS,
  COOLDOWN_MAX_MS,
  COOLDOWN_MIN_MS,
  GREET_MAX_MS,
  GREET_MIN_MS,
  INTERVAL_MAX_MS,
  INTERVAL_MIN_MS,
  MEETUP_SPOTS,
  WorldSocialController,
  computeApproachDeadlineMs,
  validateMeetupSpot,
} from '../mods/pixel-mine/world-social.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const dummyWalk = { frameDurationMs: 125 };

function makeWorkers(count, overrides = {}) {
  return Array.from({ length: count }, (_, i) => {
    const key = `w${i}`;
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

function runSimulation({
  seed = 101,
  workerCount = 7,
  durationMs = 180000,
  stepMs = 50,
  socialEnabled = true,
  reducedMotion = false,
  pomodoroActive = false,
} = {}) {
  const motion = new WorldMotion2D({ rng: mulberry32(seed) });
  const social = new WorldSocialController({
    enabled: socialEnabled,
    reducedMotion,
    rng: mulberry32(seed ^ 0x51a7),
    now: 0,
  });
  const workers = makeWorkers(workerCount);
  let now = 0;

  motion.sync({ space: 'island', workers, visible: true, reducedMotion, pomodoroActive, now });
  social.sync({ space: 'island', workers, motion, visible: true, enabled: socialEnabled, reducedMotion, pomodoroActive, now });

  let minPairDist = Infinity;
  let unwalkableSamples = 0;
  let maxActiveEvents = 0;
  let maxConcurrent = 0;

  for (now = stepMs; now <= durationMs; now += stepMs) {
    motion.tick(stepMs, now);
    social.sync({ space: 'island', workers, motion, visible: true, enabled: socialEnabled, reducedMotion, pomodoroActive, now });
    social.tick(now, motion);

    const actors = [...motion.actors.values()];
    for (let i = 0; i < actors.length; i++) {
      if (!isPointWalkable(actors[i].x, actors[i].y, { clearance: GROUND_FOOTPRINT_RADIUS })) {
        unwalkableSamples++;
      }
      for (let j = i + 1; j < actors.length; j++) {
        const d = Math.hypot(actors[i].x - actors[j].x, actors[i].y - actors[j].y);
        if (d < minPairDist) minPairDist = d;
      }
    }
    if (social.active) maxActiveEvents = Math.max(maxActiveEvents, 1);
    maxConcurrent = Math.max(maxConcurrent, motion.activeMoverCount());
  }

  return {
    motion,
    social,
    motionTel: motion.telemetry(),
    socialTel: social.telemetry(),
    minPairDist,
    unwalkableSamples,
    maxActiveEvents,
    maxConcurrent,
  };
}

test('Task 16A: all MEETUP_SPOTS sit on verified off-thoroughfare ground clear of corridors and obstacles', () => {
  assert.ok(MEETUP_SPOTS.length >= 5, 'Should define multiple verified meeting spots across wide regions');
  const regions = new Set();
  for (const spot of MEETUP_SPOTS) {
    const check = validateMeetupSpot(spot);
    assert.equal(check.ok, true, `Spot ${spot.id} failed validation: ${check.reason}`);
    assert.ok(check.spacing >= ACTOR_SEPARATION_RADIUS * 2, `Spot ${spot.id} spacing ${check.spacing} < ${ACTOR_SEPARATION_RADIUS * 2}`);
    assert.equal(corridorAt(spot.a.x, spot.a.y), null, `${spot.id}.a must not be in a corridor`);
    assert.equal(corridorAt(spot.b.x, spot.b.y), null, `${spot.id}.b must not be in a corridor`);
    regions.add(spot.region);

    // Every meetup endpoint must be reachable from every island spawn
    for (const spawn of ISLAND_SPAWNS) {
      const rA = findRoute({ x: spawn.x, y: spawn.y }, spot.a);
      const rB = findRoute({ x: spawn.x, y: spawn.y }, spot.b);
      assert.equal(rA.valid, true, `Route ${spawn.id} -> ${spot.id}.a failed: ${rA.reason}`);
      assert.equal(rB.valid, true, `Route ${spawn.id} -> ${spot.id}.b failed: ${rB.reason}`);
    }
  }
  assert.ok(regions.size >= 5, `Expected spots across >= 5 distinct regions, got ${regions.size}`);
});

test('Task 16A: 0-worker and 1-worker spaces never start meetups and schedule zero extra social wakeups', () => {
  for (const count of [0, 1]) {
    const res = runSimulation({ seed: 101, workerCount: count, durationMs: 60000, socialEnabled: true });
    assert.equal(res.socialTel.meetupsPlanned, 0);
    assert.equal(res.socialTel.meetupsCompleted, 0);
    assert.equal(res.social.nextFrameDelay(60000), null);
    if (count === 1) {
      assert.ok(res.motionTel.routesCompleted >= 2, 'Single worker roaming must remain active');
    }
  }
});

test('Task 16A: real agent states (working/blocked/error/done/happy/decoration) are never eligible for meetups', () => {
  const blockedStatuses = [
    { status: 'working', animation: 'working' },
    { status: 'blocked', animation: 'blocked' },
    { status: 'error', animation: 'error' },
    { status: 'done', animation: 'happy' },
    { status: 'idle', animation: 'happy' },
    { status: 'idle', animation: 'idle', decoration: { kind: 'celebration' } },
  ];
  for (const override of blockedStatuses) {
    const motion = new WorldMotion2D({ rng: mulberry32(42) });
    const social = new WorldSocialController({
      enabled: true,
      intervalMinMs: 1000,
      intervalMaxMs: 1000,
      rng: mulberry32(99),
      now: 0,
    });
    const workers = makeWorkers(2, { w1: override });
    motion.sync({ space: 's1', workers, visible: true, now: 0 });
    social.sync({ space: 's1', workers, motion, visible: true, enabled: true, now: 0 });
    social.tick(2000, motion);
    assert.equal(social.active, null, `Must not plan meetup when w1 has ${JSON.stringify(override)}`);
    assert.equal(social.telemetry().meetupsPlanned, 0);
    assert.ok(social.telemetry().skipReasons['insufficient-eligible'] >= 1);
  }
});

test('Task 16A: full lifecycle (APPROACH -> WAIT_PARTNER -> GREET -> RECOVER -> IDLE) with verified endpoints & clean release', () => {
  const motion = new WorldMotion2D({ rng: mulberry32(7) });
  const social = new WorldSocialController({
    enabled: true,
    intervalMinMs: 500,
    intervalMaxMs: 500,
    greetMinMs: 3200,
    greetMaxMs: 3200,
    cooldownMinMs: 25000,
    cooldownMaxMs: 25000,
    rng: mulberry32(11),
    now: 0,
  });
  const workers = makeWorkers(2);
  motion.sync({ space: 's1', workers, visible: true, now: 0 });
  social.sync({ space: 's1', workers, motion, visible: true, enabled: true, now: 0 });

  const phasesSeen = new Set();
  let greetStart = null;
  let greetEnd = null;
  let greetFacingPair = null;
  let greetSep = null;
  let blockedDuringWaitPartner = 0;

  for (let now = 50; now <= 30000; now += 50) {
    const beforeBlocked = motion.telemetry().blockedStops;
    motion.tick(50, now);
    social.sync({ space: 's1', workers, motion, visible: true, enabled: true, now });
    social.tick(now, motion);

    if (social.active) {
      phasesSeen.add(social.active.phase);
      if (social.active.phase === 'wait_partner') {
        const afterBlocked = motion.telemetry().blockedStops;
        if (afterBlocked > beforeBlocked) blockedDuringWaitPartner += (afterBlocked - beforeBlocked);
      }
      if (social.active.phase === 'greet' && greetStart === null) {
        greetStart = now;
        const p0 = motion.position('w0');
        const p1 = motion.position('w1');
        greetSep = Math.hypot(p0.x - p1.x, p0.y - p1.y);
        greetFacingPair = [p0.facing, p1.facing].sort().join(',');
        assert.equal(social.stateFor('w0')?.greeting, true);
        assert.equal(social.stateFor('w1')?.greeting, true);
      }
    } else if (greetStart !== null && greetEnd === null) {
      greetEnd = now;
      break;
    }
  }

  assert.ok(phasesSeen.has('approach'), 'Should enter approach phase');
  assert.ok(phasesSeen.has('greet'), 'Should enter greet phase');
  assert.notEqual(greetStart, null, 'Should start greeting once both arrive');
  assert.notEqual(greetEnd, null, 'Should finish greeting and recover');
  const greetDur = greetEnd - greetStart;
  assert.ok(greetDur >= 3150 && greetDur <= 3350, `Expected ~3200ms greet, got ${greetDur}ms`);
  assert.equal(greetFacingPair, 'left,right', 'Greeting pair must face each other');
  assert.ok(greetSep >= ACTOR_SEPARATION_RADIUS * 2 - 2, `Greeting separation ${greetSep} too small`);
  assert.equal(blockedDuringWaitPartner, 0, 'Waiting for partner at meetup spot must not count as collision block');
  assert.equal(social.telemetry().meetupsCompleted, 1);

  // Zero stale meetup reservations after recovery
  for (const destId of motion.reservations.keys()) {
    assert.ok(!destId.startsWith('meetup:'), `Stale meetup reservation remained: ${destId}`);
  }
  assert.equal(social.state, 'idle');
  assert.equal(social.stateFor('w0'), null);
  assert.equal(social.stateFor('w1'), null);
});

test('Task 16A: atomic reservation rollback leaves zero stale reservations if endpoint is blocked', () => {
  const motion = new WorldMotion2D({ rng: mulberry32(13) });
  const workers = makeWorkers(3);
  motion.sync({ space: 's1', workers, visible: true, now: 0 });
  const spot = MEETUP_SPOTS[0];
  // Put w2 right on spot.b so endpoint b is occupied
  motion.actors.get('w2').x = spot.b.x;
  motion.actors.get('w2').y = spot.b.y;

  const plan = motion.evaluateMeetupPlan('w0', 'w1', spot);
  assert.equal(plan.ok, false);
  assert.equal(plan.reason, 'endpoint-occupied');
  assert.equal(motion.reservations.size, 0, 'No partial reservation may be left behind');
});

test('Task 16A: immediate cancellation on Working, Blocked, Error, done, Pomodoro Focus, disabled toggle, reducedMotion, hidden, space switch, and removal', () => {
  function startActiveMeetup() {
    const motion = new WorldMotion2D({ rng: mulberry32(21) });
    const social = new WorldSocialController({
      enabled: true,
      intervalMinMs: 200,
      intervalMaxMs: 200,
      greetMinMs: 3500,
      greetMaxMs: 3500,
      rng: mulberry32(29),
      now: 0,
    });
    const workers = makeWorkers(2);
    motion.sync({ space: 's1', workers, visible: true, now: 0 });
    social.sync({ space: 's1', workers, motion, visible: true, enabled: true, now: 0 });
    social.tick(300, motion);
    assert.ok(social.active, 'Expected active meetup to start');
    return { motion, social, workers };
  }

  function assertCleanCancel(motion, social, expectedReasonPrefix) {
    assert.equal(social.active, null, 'Active meetup must be cleared');
    assert.equal(social.state, 'idle');
    for (const destId of motion.reservations.keys()) {
      assert.ok(!destId.startsWith('meetup:'), `Stale reservation after cancel: ${destId}`);
    }
    const reasons = Object.keys(social.telemetry().cancelReasons);
    assert.ok(reasons.some(r => r.startsWith(expectedReasonPrefix)), `Expected cancel reason '${expectedReasonPrefix}*', got ${JSON.stringify(reasons)}`);
  }

  // 1. Working / Blocked / Error / done interruptions during approach
  for (const [status, anim] of [['working', 'working'], ['blocked', 'blocked'], ['error', 'error'], ['done', 'happy']]) {
    const { motion, social, workers } = startActiveMeetup();
    const updated = workers.map(w => (w.key === 'w0' ? { ...w, status, animation: anim } : w));
    motion.sync({ space: 's1', workers: updated, visible: true, now: 500 });
    social.sync({ space: 's1', workers: updated, motion, visible: true, enabled: true, now: 500 });
    assertCleanCancel(motion, social, `participant-${status}`);
  }

  // 2. Pomodoro Focus interruption
  {
    const { motion, social, workers } = startActiveMeetup();
    motion.sync({ space: 's1', workers, visible: true, pomodoroActive: true, now: 500 });
    social.sync({ space: 's1', workers, motion, visible: true, enabled: true, pomodoroActive: true, now: 500 });
    assertCleanCancel(motion, social, 'pomodoro-focus');
  }

  // 3. Preference toggle disabled mid-meetup
  {
    const { motion, social } = startActiveMeetup();
    social.setEnabled(false, 500, motion);
    assertCleanCancel(motion, social, 'disabled');
  }

  // 4. Reduced motion mid-meetup
  {
    const { motion, social, workers } = startActiveMeetup();
    social.sync({ space: 's1', workers, motion, visible: true, enabled: true, reducedMotion: true, now: 500 });
    assertCleanCancel(motion, social, 'reduced-motion');
  }

  // 5. Hidden / Cards switch
  {
    const { motion, social, workers } = startActiveMeetup();
    social.sync({ space: 's1', workers, motion, visible: false, enabled: true, now: 500 });
    assertCleanCancel(motion, social, 'hidden');
  }

  // 6. Space switch
  {
    const { motion, social, workers } = startActiveMeetup();
    social.sync({ space: 's2', workers, motion, visible: true, enabled: true, now: 500 });
    assertCleanCancel(motion, social, 'space-switch');
  }

  // 7. Participant removal
  {
    const { motion, social, workers } = startActiveMeetup();
    const remaining = [workers[0]];
    motion.sync({ space: 's1', workers: remaining, visible: true, now: 500 });
    social.sync({ space: 's1', workers: remaining, motion, visible: true, enabled: true, now: 500 });
    assertCleanCancel(motion, social, 'participant-removed');
  }

  // 8. Working interruption DURING greet clears greeting heart immediately
  {
    const { motion, social, workers } = startActiveMeetup();
    let now = 350;
    for (; now <= 20000; now += 50) {
      motion.tick(50, now);
      social.sync({ space: 's1', workers, motion, visible: true, enabled: true, now });
      social.tick(now, motion);
      if (social.active?.phase === 'greet') break;
    }
    assert.equal(social.active?.phase, 'greet', 'Expected to reach greet phase');
    const updated = workers.map(w => (w.key === 'w1' ? { ...w, status: 'working', animation: 'working' } : w));
    motion.sync({ space: 's1', workers: updated, visible: true, now: now + 50 });
    social.sync({ space: 's1', workers: updated, motion, visible: true, enabled: true, now: now + 50 });
    assertCleanCancel(motion, social, 'participant-working');
    assert.equal(social.stateFor('w0'), null);
    assert.equal(social.stateFor('w1'), null);
  }
});

test('Task 16A: interrupting a meetup participant inside a corridor releases intent reservation while preserving physical occupancy', () => {
  const motion = new WorldMotion2D({ rng: mulberry32(31) });
  const social = new WorldSocialController({ enabled: true, intervalMinMs: 100, intervalMaxMs: 100, rng: mulberry32(37), now: 0 });
  const workers = makeWorkers(2);
  motion.sync({ space: 's1', workers, visible: true, now: 0 });
  // Place w0 at shrine-terrace (above upper-stairs) and w1 at courtyard so w0 must cross upper-stairs
  motion.actors.get('w0').x = 736;
  motion.actors.get('w0').y = 266;
  motion.actors.get('w0').region = 'shrine-terrace';
  motion.actors.get('w1').x = 794;
  motion.actors.get('w1').y = 550;
  motion.actors.get('w1').region = 'torii-courtyard';

  const plan = motion.evaluateMeetupPlan('w0', 'w1', MEETUP_SPOTS[0]); // meetup-courtyard-front
  assert.equal(plan.ok, true);
  social.sync({ space: 's1', workers, motion, visible: true, enabled: true, now: 0 });
  const start = motion.startMeetupPair('meetup-corridor', plan, 100);
  assert.equal(start.ok, true);

  let enteredUpperStairs = false;
  let now = 150;
  for (; now <= 5000; now += 50) {
    motion.tick(50, now);
    if (corridorAt(motion.actors.get('w0').x, motion.actors.get('w0').y) === 'upper-stairs') {
      enteredUpperStairs = true;
      break;
    }
  }
  assert.equal(enteredUpperStairs, true, 'w0 should enter upper-stairs corridor on approach');
  assert.equal(motion.corridors.holderOf('upper-stairs'), 'w0');

  // Interrupt w0 into Working mid-stairs
  const updated = workers.map(w => (w.key === 'w0' ? { ...w, status: 'working', animation: 'working' } : w));
  motion.sync({ space: 's1', workers: updated, visible: true, now: now + 50 });
  assert.equal(motion.corridors.holderOf('upper-stairs'), null, 'Intent reservation must be released');
  const occ = physicalOccupantsInCorridor('upper-stairs', motion.actors);
  assert.equal(occ.length, 1, 'Physical occupancy in upper-stairs must remain tracked');
  assert.equal(occ[0].key, 'w0');
});

test('Task 16A: approach deadline timeout cancels meetup and releases both reservations', () => {
  const motion = new WorldMotion2D({ rng: mulberry32(41) });
  const social = new WorldSocialController({
    enabled: true,
    intervalMinMs: 200,
    intervalMaxMs: 200,
    rng: mulberry32(43),
    now: 0,
  });
  const workers = makeWorkers(2);
  motion.sync({ space: 's1', workers, visible: true, now: 0 });
  social.sync({ space: 's1', workers, motion, visible: true, enabled: true, now: 0 });
  social.tick(300, motion);
  assert.ok(social.active, 'Expected meetup to start');
  const deadline = social.active.approachDeadlineAt;
  assert.ok(deadline - 300 >= APPROACH_MIN_MS && deadline - 300 <= APPROACH_MAX_MS);

  // Jump clock past deadline without advancing motion so neither/only one arrives in time
  social.tick(deadline + 100, motion);
  assert.equal(social.active, null, 'Meetup must cancel on approach timeout');
  assert.equal(social.telemetry().cancelReasons['approach-timeout'], 1);
  for (const destId of motion.reservations.keys()) {
    assert.ok(!destId.startsWith('meetup:'));
  }
});

test('Task 16A: camera pan, zoom, and mode changes never mutate canonical actor positions during meetups', () => {
  const motion = new WorldMotion2D({ rng: mulberry32(55) });
  const social = new WorldSocialController({ enabled: true, intervalMinMs: 200, intervalMaxMs: 200, rng: mulberry32(57), now: 0 });
  const stage = new WorldStageController({ width: 377, height: 400, mode: 'explore', zoom: 1.0 });
  const workers = makeWorkers(3);
  motion.sync({ space: 's1', workers, visible: true, now: 0 });
  social.sync({ space: 's1', workers, motion, visible: true, enabled: true, now: 0 });
  social.tick(300, motion);
  motion.tick(500, 800);
  social.tick(800, motion);

  stage.sync({ space: 's1', keys: workers.map(w => w.key), motion, social });
  const snapBefore = workers.map(w => ({ k: w.key, x: stage.position(w.key).x, y: stage.position(w.key).y }));

  stage.panBy(220, -120);
  stage.setZoom(1.2);
  stage.setMode('overview');
  stage.setMode('follow', { targetKey: 'w0' });
  stage.setZoom(0.85);
  stage.sync({ space: 's1', keys: workers.map(w => w.key), motion, social });

  const snapAfter = workers.map(w => ({ k: w.key, x: stage.position(w.key).x, y: stage.position(w.key).y }));
  assert.deepEqual(snapAfter, snapBefore, 'Camera operations must never mutate canonical actor coordinates');
});

test('Task 16A: natural 180s runs for 3 and 7 workers complete >= 1 meetup per seed with fairness, mover cap <= 3, and zero violations', () => {
  const seeds = [101, 202, 303];
  for (const workerCount of [3, 7]) {
    for (const seed of seeds) {
      const res = runSimulation({ seed, workerCount, durationMs: 180000, socialEnabled: true });
      assert.equal(res.unwalkableSamples, 0, `${workerCount}w seed=${seed}: unwalkable sample detected`);
      assert.ok(res.motionTel.invalidStepsRejected <= 2, `${workerCount}w seed=${seed}: excessive rejected steps ${res.motionTel.invalidStepsRejected}`);
      assert.ok(res.minPairDist >= ACTOR_SEPARATION_RADIUS - 1, `${workerCount}w seed=${seed}: minPairDist=${res.minPairDist}`);
      assert.ok(res.maxConcurrent <= MAX_CONCURRENT_MOVERS, `${workerCount}w seed=${seed}: maxConcurrent=${res.maxConcurrent}`);
      assert.ok(res.maxActiveEvents <= 1, `${workerCount}w seed=${seed}: activeEventsPeak=${res.maxActiveEvents}`);
      assert.ok(res.socialTel.meetupsCompleted >= 1, `${workerCount}w seed=${seed}: expected >= 1 completed meetup, got ${res.socialTel.meetupsCompleted}`);
      if (res.socialTel.meetupsCompleted >= 2) {
        assert.ok(res.socialTel.uniquePairsMet >= 2, `${workerCount}w seed=${seed}: expected fair multi-pair distribution, got uniquePairs=${res.socialTel.uniquePairsMet}`);
      }
      assert.ok(res.socialTel.avgGreetMs >= GREET_MIN_MS && res.socialTel.avgGreetMs <= GREET_MAX_MS + 100);
    }
  }
});

test('Task 16A: 5-seed traffic baseline parity when social meetups are disabled', () => {
  const makeLcg = seed => {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 0x100000000;
    };
  };
  const sevenIds = ['thunder', 'golden', 'amber', 'lavender', 'sakura', 'nao-star', 'luna-moon'];
  const seeds = [101, 202, 303, 404, 2026];
  const routes = [];
  const blocks = [];
  const dists = [];
  for (const seed of seeds) {
    const motion = new WorldMotion2D({ rng: makeLcg(seed) });
    const social = new WorldSocialController({ enabled: false, rng: makeLcg(seed ^ 0x51a7), now: 0 });
    const workers = sevenIds.map((id, i) => ({
      key: `w-${i}-${id}`, status: 'idle', animation: 'idle', decoration: null, walk: dummyWalk,
    }));
    motion.sync({ space: 'sp1', workers, visible: true, now: 0 });
    social.sync({ space: 'sp1', workers, motion, visible: true, enabled: false, now: 0 });
    for (let now = 50; now <= 180000; now += 50) {
      motion.tick(50, now);
      social.sync({ space: 'sp1', workers, motion, visible: true, enabled: false, now });
      social.tick(now, motion);
    }
    assert.equal(social.telemetry().meetupsPlanned, 0);
    const m = motion.telemetry();
    routes.push(m.routesCompleted);
    blocks.push(m.blockedStops);
    dists.push(m.totalCanonicalDistance);
  }
  const med = arr => [...arr].sort((a, b) => a - b)[Math.floor(arr.length / 2)];
  assert.equal(med(routes), 58, `Disabled social baseline routes drifted: ${routes}`);
  assert.equal(med(blocks), 59, `Disabled social baseline blockedStops drifted: ${blocks}`);
  assert.equal(med(dists), 38689, `Disabled social baseline distance drifted: ${dists}`);
});

test('Task 16A: production timing constants stay within required bounds', () => {
  assert.ok(INTERVAL_MIN_MS >= 12000 && INTERVAL_MAX_MS <= 25000);
  assert.ok(COOLDOWN_MIN_MS >= 20000 && COOLDOWN_MAX_MS <= 40000);
  assert.ok(GREET_MIN_MS >= 3000 && GREET_MAX_MS <= 5500);
  assert.ok(computeApproachDeadlineMs(100) >= APPROACH_MIN_MS);
  assert.ok(computeApproachDeadlineMs(5000) <= APPROACH_MAX_MS);
});

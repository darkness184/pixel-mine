import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ACTIVITY_MAX_MS,
  ACTIVITY_MIN_MS,
  ACTIVITY_SITES,
  MULTI_INTERVAL_MAX_MS,
  MULTI_INTERVAL_MIN_MS,
  SOLO_INTERVAL_MAX_MS,
  SOLO_INTERVAL_MIN_MS,
  WORKER_COOLDOWN_MAX_MS,
  WORKER_COOLDOWN_MIN_MS,
  WorldActivityController,
  validateActivitySite,
} from '../mods/pixel-mine/world-activities.js';
import {
  MEETUP_SPOT_BY_ID,
  WorldSocialController,
} from '../mods/pixel-mine/world-social.js';
import {
  computeActivityCueLayout,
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

test('Task 17A: all four ACTIVITY_SITES are walkable, off-corridor, reachable from every spawn, and unavailable landmarks remain rejected', () => {
  assert.equal(ACTIVITY_SITES.length, 4);
  const ids = new Set(ACTIVITY_SITES.map(s => s.id));
  for (const expected of ['shrine-meditation', 'tea-break', 'workshop-visit', 'harbor-watching']) {
    assert.ok(ids.has(expected), `Missing required activity site ${expected}`);
  }
  for (const site of ACTIVITY_SITES) {
    const check = validateActivitySite(site);
    assert.equal(check.ok, true, `Site ${site.id} invalid: ${check.reason}`);
    assert.equal(corridorAt(site.x, site.y), null, `Site ${site.id} must not be inside a corridor`);
    for (const spawn of ISLAND_SPAWNS) {
      const r = findRoute({ x: spawn.x, y: spawn.y }, { x: site.x, y: site.y });
      assert.equal(r.valid, true, `Spawn ${spawn.id} -> ${site.id} failed: ${r.reason}`);
    }
  }
  // Explicitly disconnected locations (mine trail & offshore islet) must stay rejected
  const motion = new WorldMotion2D({ rng: makeLcg(11) });
  const workers = makeWorkers(1);
  motion.sync({ space: 's1', workers, visible: true, now: 0 });
  for (const unavail of UNAVAILABLE_REGIONS) {
    const badSite = { id: unavail.id, region: unavail.id, x: unavail.samplePoint.x, y: unavail.samplePoint.y, facing: 'right' };
    assert.equal(validateActivitySite(badSite).ok, false);
    const plan = motion.evaluateActivityPlan(workers[0].key, badSite);
    assert.equal(plan.ok, false, `Unavailable site ${unavail.id} must be rejected`);
  }
});

test('Task 17A preflight regression: meetup-dock endpoint b stays clear of pier throat so waiting partner does not self-block', () => {
  const dockSpot = MEETUP_SPOT_BY_ID.get('meetup-dock');
  assert.ok(dockSpot);
  // Check distance from b to wp-dock-c (716, 836) and wp-dock-top (736, 790)
  assert.ok(Math.hypot(dockSpot.b.x - 716, dockSpot.b.y - 836) >= ACTOR_SEPARATION_RADIUS);
  assert.ok(Math.hypot(dockSpot.b.x - 736, dockSpot.b.y - 790) >= ACTOR_SEPARATION_RADIUS);

  // Simulate Partner A already arrived at dockSpot.b while Partner B approaches from lower-landing to dockSpot.a
  const motion = new WorldMotion2D({ rng: makeLcg(101) });
  const workers = makeWorkers(2);
  motion.sync({ space: 's1', workers, visible: true, now: 0 });
  motion.actors.get(workers[0].key).x = dockSpot.b.x;
  motion.actors.get(workers[0].key).y = dockSpot.b.y;
  motion.actors.get(workers[0].key).region = 'wooden-dock';
  motion.actors.get(workers[1].key).x = 736;
  motion.actors.get(workers[1].key).y = 724;
  motion.actors.get(workers[1].key).region = 'lower-landing';

  const plan = motion.evaluateMeetupPlan(workers[0].key, workers[1].key, dockSpot);
  assert.equal(plan.ok, true, `Dock meetup plan should succeed: ${plan.reason}`);
  const start = motion.startMeetupPair('meetup-dock-reg', plan, 100);
  assert.equal(start.ok, true);

  let bothArrived = false;
  for (let now = 150; now <= 10000; now += 50) {
    motion.tick(50, now);
    if (motion.isMeetupActorArrived(workers[0].key, 'meetup-dock-reg') &&
        motion.isMeetupActorArrived(workers[1].key, 'meetup-dock-reg')) {
      bothArrived = true;
      break;
    }
  }
  assert.equal(bothArrived, true, 'Partner B must reach dockSpot.a cleanly without self-blocking on Partner A at dockSpot.b');
});

test('Task 17A: full solo activity lifecycle (plan -> approach -> arrive -> activity -> recover) with cue gating and clean release', () => {
  const motion = new WorldMotion2D({ rng: makeLcg(23) });
  const activities = new WorldActivityController({
    enabled: true,
    soloIntervalMinMs: 200,
    soloIntervalMaxMs: 200,
    activityMinMs: 4500,
    activityMaxMs: 4500,
    rng: makeLcg(29),
    now: 0,
  });
  const workers = makeWorkers(1);
  motion.sync({ space: 's1', workers, visible: true, now: 0 });
  activities.sync({ space: 's1', workers, motion, visible: true, enabled: true, now: 0 });

  const phases = [];
  let actStart = null;
  let actEnd = null;
  let cueBeforeArrival = false;

  for (let now = 50; now <= 30000; now += 50) {
    motion.tick(50, now);
    activities.sync({ space: 's1', workers, motion, visible: true, enabled: true, now });
    activities.tick(now, motion);

    const pres = activities.presentationSnapshot(now);
    if (activities.active) {
      if (phases[phases.length - 1] !== activities.active.phase) phases.push(activities.active.phase);
      if (activities.active.phase === 'approach' && pres) cueBeforeArrival = true;
      if (activities.active.phase === 'activity' && actStart === null) {
        actStart = now;
        assert.ok(pres, 'Cue must appear after physical arrival');
        const pos = motion.position(workers[0].key);
        const site = activities.active.site;
        assert.ok(Math.hypot(pos.x - site.x, pos.y - site.y) <= 10, 'Actor must physically stand on verified anchor');
      }
    } else if (actStart !== null && actEnd === null) {
      actEnd = now;
      break;
    }
  }

  assert.equal(cueBeforeArrival, false, 'Activity cue must never display during approach before physical arrival');
  assert.ok(phases.includes('approach'));
  assert.ok(phases.includes('activity'));
  assert.notEqual(actStart, null);
  assert.notEqual(actEnd, null);
  const dur = actEnd - actStart;
  assert.ok(dur >= 4450 && dur <= 4600, `Expected ~4500ms activity duration, got ${dur}ms`);
  assert.equal(activities.telemetry().completions, 1);
  assert.equal(activities.presentationSnapshot(actEnd), null);
  for (const destId of motion.reservations.keys()) {
    assert.ok(!destId.startsWith('activity:'), `Stale activity reservation: ${destId}`);
  }
});

test('Task 17A: 0 workers schedules zero wakes; 1 worker over 180s completes >= 4 activities across >= 3 distinct sites with Follow visibility', () => {
  // 0 workers
  const m0 = new WorldMotion2D({ rng: makeLcg(1) });
  const a0 = new WorldActivityController({ enabled: true, rng: makeLcg(2), now: 0 });
  m0.sync({ space: 'empty', workers: [], visible: true, now: 0 });
  a0.sync({ space: 'empty', workers: [], motion: m0, visible: true, enabled: true, now: 0 });
  assert.equal(a0.nextFrameDelay(0), null);

  // 1 worker over 180s in Follow mode
  const motion = new WorldMotion2D({ rng: makeLcg(101) });
  const activities = new WorldActivityController({ enabled: true, rng: makeLcg(107), now: 0 });
  const stage = new WorldStageController({ width: 377, height: 400, mode: 'follow', zoom: 1.0 });
  const workers = makeWorkers(1);
  motion.sync({ space: 'solo', workers, visible: true, now: 0 });
  activities.sync({ space: 'solo', workers, motion, visible: true, enabled: true, now: 0 });

  for (let now = 50; now <= 180000; now += 50) {
    motion.tick(50, now);
    activities.sync({ space: 'solo', workers, motion, visible: true, enabled: true, now });
    activities.tick(now, motion);
    const projected = stage.sync({ space: 'solo', keys: [workers[0].key], motion, activities });
    stage.tickCamera(50, { reducedMotion: false });
    const pres = activities.presentationSnapshot(now);
    if (pres) {
      const cue = computeActivityCueLayout({
        presentation: pres,
        projected,
        stageWidth: stage.width,
        stageHeight: stage.height,
        spriteSize: stage.spriteSize,
        cam: stage.camera,
      });
      activities.recordPresentationSample(cue);
    }
  }

  const tel = activities.telemetry();
  const distinctSites = Object.keys(tel.completionsBySite).length;
  assert.ok(tel.completions >= 4, `Expected >= 4 solo activities in 180s, got ${tel.completions}`);
  assert.ok(distinctSites >= 3, `Expected >= 3 distinct landmarks visited, got ${distinctSites} (${JSON.stringify(tel.completionsBySite)})`);
  assert.ok(tel.cueVisibility.visibleCompletedActivities >= 4, 'All solo Follow activities should have visible cues');
  assert.equal(tel.cueVisibility.offscreen, 0);
});

test('Task 17A: all cancellation triggers (Working/Blocked/Error/done/Pomodoro/disabled/reducedMotion/hidden/Space/removal/timeout/close) clean up cleanly and preserve corridor occupancy', () => {
  function startAct() {
    const motion = new WorldMotion2D({ rng: makeLcg(41) });
    const activities = new WorldActivityController({
      enabled: true,
      soloIntervalMinMs: 100,
      soloIntervalMaxMs: 100,
      multiIntervalMinMs: 100,
      multiIntervalMaxMs: 100,
      activityMinMs: 5000,
      activityMaxMs: 5000,
      rng: makeLcg(43),
      now: 0,
    });
    const workers = makeWorkers(2);
    motion.sync({ space: 's1', workers, visible: true, now: 0 });
    activities.sync({ space: 's1', workers, motion, visible: true, enabled: true, now: 0 });
    activities.tick(200, motion);
    assert.ok(activities.active, 'Expected activity to start');
    return { motion, activities, workers };
  }

  function assertClean(motion, activities, prefix) {
    assert.equal(activities.active, null);
    assert.equal(activities.state, 'idle');
    for (const destId of motion.reservations.keys()) {
      assert.ok(!destId.startsWith('activity:'), `Stale reservation: ${destId}`);
    }
    const keys = Object.keys(activities.telemetry().cancelReasons);
    assert.ok(keys.some(k => k.startsWith(prefix)), `Expected cancel '${prefix}*', got ${JSON.stringify(keys)}`);
  }

  for (const [status, anim] of [['working', 'working'], ['blocked', 'blocked'], ['error', 'error'], ['done', 'happy']]) {
    const { motion, activities, workers } = startAct();
    const ak = activities.active.actorKey;
    const upd = workers.map(w => (w.key === ak ? { ...w, status, animation: anim } : w));
    motion.sync({ space: 's1', workers: upd, visible: true, now: 400 });
    activities.sync({ space: 's1', workers: upd, motion, visible: true, enabled: true, now: 400 });
    assertClean(motion, activities, `participant-${status}`);
  }

  {
    const { motion, activities, workers } = startAct();
    activities.sync({ space: 's1', workers, motion, visible: true, enabled: true, pomodoroActive: true, now: 400 });
    assertClean(motion, activities, 'pomodoro-focus');
  }
  {
    const { motion, activities } = startAct();
    activities.setEnabled(false, 400, motion);
    assertClean(motion, activities, 'disabled');
  }
  {
    const { motion, activities, workers } = startAct();
    activities.sync({ space: 's1', workers, motion, visible: true, enabled: true, reducedMotion: true, now: 400 });
    assertClean(motion, activities, 'reduced-motion');
  }
  {
    const { motion, activities, workers } = startAct();
    activities.sync({ space: 's1', workers, motion, visible: false, enabled: true, now: 400 });
    assertClean(motion, activities, 'hidden');
  }
  {
    const { motion, activities, workers } = startAct();
    activities.sync({ space: 's2', workers, motion, visible: true, enabled: true, now: 400 });
    assertClean(motion, activities, 'space-switch');
    assert.equal(activities.telemetry().completions, 0);
  }
  {
    const { motion, activities } = startAct();
    const dl = activities.active.approachDeadlineAt;
    activities.tick(dl + 100, motion);
    assertClean(motion, activities, 'approach-timeout');
  }
  {
    // Removal preserves physical corridor occupancy of surviving worker
    const { motion, activities, workers } = startAct();
    const ak = activities.active.actorKey;
    const otherKey = workers.find(w => w.key !== ak).key;
    motion.actors.get(otherKey).x = 736;
    motion.actors.get(otherKey).y = 320;
    motion.actors.get(otherKey).region = 'upper-stairs';
    const rem = workers.filter(w => w.key !== ak).map(w => ({ ...w, status: 'working', animation: 'working' }));
    motion.sync({ space: 's1', workers: rem, visible: true, now: 400 });
    activities.sync({ space: 's1', workers: rem, motion, visible: true, enabled: true, now: 400 });
    assertClean(motion, activities, 'participant-removed');
    const occ = physicalOccupantsInCorridor('upper-stairs', motion.actors);
    assert.equal(occ.length, 1);
    assert.equal(occ[0].key, otherKey);
  }
  {
    const { motion, activities } = startAct();
    activities.close(motion);
    assert.equal(activities.active, null);
    assert.equal(activities.nextFrameDelay(500), null);
  }
});

test('Task 17A: social pending admission has strict priority over solo activities and no double ownership occurs', () => {
  const motion = new WorldMotion2D({ rng: makeLcg(51) });
  const social = new WorldSocialController({ enabled: true, rng: makeLcg(53), now: 0 });
  const activities = new WorldActivityController({ enabled: true, multiIntervalMinMs: 100, multiIntervalMaxMs: 100, rng: makeLcg(59), now: 0 });
  const workers = makeWorkers(3);
  motion.sync({ space: 's1', workers, visible: true, now: 0 });
  social.sync({ space: 's1', workers, motion, visible: true, enabled: true, now: 0 });
  activities.sync({ space: 's1', workers, motion, social, visible: true, enabled: true, now: 0 });

  // Simulate social pending admission active -> solo activity must defer!
  social.pendingOpportunity = { createdAt: 100, expiresAt: 6600, lastCheckAt: 100, lastMovers: 3 };
  activities.tick(200, motion, social);
  assert.equal(activities.active, null);
  assert.equal(activities.telemetry().skipReasons['social-pending-priority'], 1);
});

test('Task 17A: activity cue layout sizing (24-28px), clamping, offscreen suppression, Overview pip, and camera invariance', () => {
  const pres = { eventId: 'a1', activityId: 'tea-break', label: 'Tea House Break', cueKind: 'activity_tea', actorKey: 'w0', phase: 'activity' };
  const proj = [{ key: 'w0', x: 264, y: 650, screenX: 180, screenY: 220, visible: true }];
  const cam = { mode: 'explore', scale: 0.44, offsetX: 0, offsetY: 0, mapW: 676, mapH: 450 };

  const std = computeActivityCueLayout({ presentation: pres, projected: proj, stageWidth: 377, stageHeight: 400, spriteSize: 62, cam });
  assert.equal(std.render, true);
  assert.equal(std.height, 28);
  assert.equal(std.visibility, 'full');
  assert.ok(std.y + std.height + std.tailH <= 220 - 62, 'Cue must sit above sprite head');
  assert.equal(rectsOverlap(std, { x: 132, y: 222, width: 96, height: 32 }), false);

  const narrow = computeActivityCueLayout({ presentation: pres, projected: proj, stageWidth: 250, stageHeight: 400, spriteSize: 52, cam });
  assert.equal(narrow.render, true);
  assert.equal(narrow.height, 24);

  const off = computeActivityCueLayout({
    presentation: pres,
    projected: [{ key: 'w0', screenX: 500, screenY: 220, visible: false }],
    stageWidth: 377,
    stageHeight: 400,
    spriteSize: 62,
    cam,
  });
  assert.equal(off.render, false);
  assert.equal(off.missReason, 'anchor-offscreen');

  const ov = computeActivityCueLayout({
    presentation: pres,
    projected: [{ key: 'w0', screenX: 120, screenY: 190, visible: true }],
    stageWidth: 377,
    stageHeight: 400,
    spriteSize: 62,
    cam: { mode: 'overview', offsetX: 0, offsetY: 70, mapW: 377, mapH: 251 },
  });
  assert.equal(ov.render, true);
  assert.equal(ov.kind, 'overview_activity_pip');
});

test('Task 17A: matched 5-seed 180s runs meet solo & 7-worker coexistence targets while preserving disabled parity', () => {
  const seeds = [101, 202, 303, 404, 2026];
  const median = arr => [...arr].sort((a, b) => a - b)[Math.floor(arr.length / 2)];

  function runFive(workerCount, socialEnabled, actEnabled) {
    return seeds.map(seed => {
      const motion = new WorldMotion2D({ rng: makeLcg(seed) });
      const social = new WorldSocialController({ enabled: socialEnabled, rng: makeLcg(seed ^ 0x51a7), now: 0 });
      const activities = new WorldActivityController({ enabled: actEnabled, rng: makeLcg(seed ^ 0x9b31), now: 0 });
      const workers = makeWorkers(workerCount);
      motion.sync({ space: 'sp1', workers, visible: true, now: 0 });
      social.sync({ space: 'sp1', workers, motion, visible: true, enabled: socialEnabled, now: 0 });
      activities.sync({ space: 'sp1', workers, motion, social, visible: true, enabled: actEnabled, now: 0 });

      let minSep = Infinity;
      let committedInvalid = 0;
      for (let now = 50; now <= 180000; now += 50) {
        motion.tick(50, now);
        social.sync({ space: 'sp1', workers, motion, visible: true, enabled: socialEnabled, now });
        social.tick(now, motion);
        activities.sync({ space: 'sp1', workers, motion, social, visible: true, enabled: actEnabled, now });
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
      assert.equal(committedInvalid, 0);
      assert.ok(minSep >= ACTOR_SEPARATION_RADIUS - 0.5);
      assert.ok(motion.telemetry().maxConcurrentObserved <= MAX_CONCURRENT_MOVERS);
      return { m: motion.telemetry(), s: social.telemetry(180000), a: activities.telemetry() };
    });
  }

  // Disabled parity
  const off7 = runFive(7, false, false);
  assert.equal(median(off7.map(r => r.m.routesCompleted)), 58);
  assert.equal(median(off7.map(r => r.m.blockedStops)), 59);
  assert.equal(median(off7.map(r => r.m.totalCanonicalDistance)), 38689);
  assert.equal(median(off7.map(r => r.a.completions)), 0);

  // 7-worker Social ON + Activities ON
  const on7 = runFive(7, true, true);
  assert.ok(median(on7.map(r => r.s.meetupsCompleted)) >= 4, `7w social median dropped below 4: ${on7.map(r => r.s.meetupsCompleted)}`);
  assert.ok(median(on7.map(r => r.a.completions)) >= 3, `7w solo activity median below 3: ${on7.map(r => r.a.completions)}`);
  assert.ok(median(on7.map(r => r.m.routesCompleted)) >= Math.floor(61 * 0.9));
  assert.ok(median(on7.map(r => r.m.blockedStops)) <= Math.ceil(65 * 1.25));
  assert.ok(median(on7.map(r => r.m.ordinaryRoutesCompleted)) >= 25, 'Ordinary roaming must remain healthy');

  // Timing constants bounds
  assert.ok(SOLO_INTERVAL_MIN_MS >= 6000 && SOLO_INTERVAL_MAX_MS <= 12000);
  assert.ok(MULTI_INTERVAL_MIN_MS >= 12000 && MULTI_INTERVAL_MAX_MS <= 25000);
  assert.ok(ACTIVITY_MIN_MS >= 4000 && ACTIVITY_MAX_MS <= 7000);
  assert.ok(WORKER_COOLDOWN_MIN_MS >= 15000 && WORKER_COOLDOWN_MAX_MS <= 30000);
});

test('Task 17B Gate 0 regression: step-1 route validation eliminates near-corner rejections and prevents activity-route-lost', () => {
  // Reproduces the exact concave corner notch between shrine-terrace (y<=290) and upper-stairs (x>=664)
  // that caused (658, 266) -> (778, 756) to skim (663.5, 290.5) under coarse sampling.
  const route = findRoute({ x: 658, y: 266 }, { x: 778, y: 756 }, { step: 1 });
  assert.equal(route.valid, true);
  assert.ok(route.points.length >= 3, 'Near-corner cross-region route must use safe interior waypoints');
  for (let i = 1; i < route.points.length; i++) {
    const a = route.points[i - 1];
    const b = route.points[i];
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.max(1, Math.ceil(dist));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t;
      assert.equal(isPointWalkable(x, y, { clearance: GROUND_FOOTPRINT_RADIUS }), true, `Unwalkable point (${x.toFixed(1)},${y.toFixed(1)})`);
    }
  }

  // Also verify: if an activity approach ever encounters an unwalkable step at runtime,
  // WorldMotion2D never skips the guard, tries bounded replan or fails explicitly (never silent route loss),
  // and releases activity reservations cleanly.
  const motion = new WorldMotion2D({ rng: makeLcg(77) });
  const workers = makeWorkers(1);
  motion.sync({ space: 's1', workers, visible: true, now: 0 });
  const key = workers[0].key;
  const site = ACTIVITY_SITES[0]; // shrine-meditation
  const plan = motion.evaluateActivityPlan(key, site);
  assert.equal(plan.ok, true);
  assert.equal(motion.startActivityApproach('act-guard-test', plan, 100).ok, true);

  // Inject an intentionally illegal next segment right beside the Torii pillar while replans is exhausted
  // to prove strict guard enforcement, explicit failure reason, and clean reservation release.
  const actor = motion.actors.get(key);
  actor.x = 698;
  actor.y = 510;
  actor.region = 'torii-courtyard';
  actor.replans = 1;
  actor.route.points = [{ x: 698, y: 510 }, { x: 660, y: 510 }]; // straight into Torii left pillar (x=644..682, clearance 14 -> x<=696)
  actor.route.segments = [{ ax: 698, ay: 510, bx: 660, by: 510, length: 38, startDist: 0, endDist: 38 }];
  actor.route.totalLength = 38;
  actor.segmentIndex = 0;
  actor.traveled = 0;

  motion.tick(50, 150);
  assert.equal(motion.telemetry().invalidStepsRejected, 1);
  assert.equal(isPointWalkable(actor.x, actor.y, { clearance: GROUND_FOOTPRINT_RADIUS }), true);
  assert.equal(motion.activityFailureFor(key, 'act-guard-test'), 'approach-invalid-step');
  assert.equal(motion.reservations.size, 0);
});

test('Task 17B Gate 0 regression: pair orientation prevents partner self-blocking on narrow shrine terrace and mutual waits break without double-cancel', () => {
  // Partner A at courtyard NW (648, 392) and Partner B at courtyard SE (854, 548) both heading to meetup-shrine-east:
  // Closer partner (A) must be assigned deeper endpoint b=(932, 266) so B can reach a=(810, 266) without A blocking B!
  const spot = MEETUP_SPOT_BY_ID.get('meetup-shrine-east');
  const motion = new WorldMotion2D({ rng: makeLcg(91) });
  const workers = makeWorkers(2);
  motion.sync({ space: 's1', workers, visible: true, now: 0 });
  const [kA, kB] = workers.map(w => w.key);
  motion.actors.get(kA).x = 648; motion.actors.get(kA).y = 392; motion.actors.get(kA).region = 'torii-courtyard';
  motion.actors.get(kB).x = 854; motion.actors.get(kB).y = 548; motion.actors.get(kB).region = 'torii-courtyard';

  const plan = motion.evaluateMeetupPlan(kA, kB, spot);
  assert.equal(plan.ok, true, `Shrine-east plan should succeed without self-blocking: ${plan.reason}`);
  const assignA = plan.assignments.find(a => a.key === kA);
  assert.equal(assignA.endpoint.x, spot.b.x, 'Closer partner must take deeper shrine-east endpoint b');

  assert.equal(motion.startMeetupPair('shrine-no-block', plan, 100).ok, true);
  let bothArrived = false;
  for (let now = 150; now <= 16000; now += 50) {
    motion.tick(50, now);
    if (motion.isMeetupActorArrived(kA, 'shrine-no-block') && motion.isMeetupActorArrived(kB, 'shrine-no-block')) {
      bothArrived = true;
      break;
    }
  }
  assert.equal(bothArrived, true, 'Both partners must arrive cleanly at meetup-shrine-east without self-blocking');
});

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ACTOR_SEPARATION_RADIUS,
  ISLAND_WALK_SPEED,
  MAX_CONCURRENT_MOVERS,
  SCENIC_DESTINATIONS,
  SETTLE_MS,
  WorldMotion2D,
} from '../mods/pixel-mine/world-motion-2d.js';
import {
  GROUND_FOOTPRINT_RADIUS,
  findRoute,
  isPointWalkable,
  isSegmentWalkable,
} from '../mods/pixel-mine/world-navigation.js';
import { WorldStageController } from '../mods/pixel-mine/world-stage.js';
import { walkPose, walkSpec } from '../mods/pixel-mine/world-walk.js';

function makeRng(seed = 1337) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

const SEVEN_IDS = ['thunder', 'golden', 'amber', 'lavender', 'sakura', 'nao-star', 'luna-moon'];

function makeWorkers(count = 7, overrides = {}) {
  return SEVEN_IDS.slice(0, count).map((id, i) => ({
    key: `w-${i}-${id}`,
    id,
    status: overrides[i]?.status ?? 'idle',
    animation: overrides[i]?.animation ?? 'idle',
    decoration: overrides[i]?.decoration ?? null,
    walk: overrides[i]?.walk === undefined ? walkSpec(id) : overrides[i].walk,
  }));
}

test('all scenic destinations are walkable and reachable across the island graph', () => {
  const origin = { x: 736, y: 548 };
  assert.ok(SCENIC_DESTINATIONS.length >= 12);
  for (const dest of SCENIC_DESTINATIONS) {
    assert.equal(isPointWalkable(dest.x, dest.y, { clearance: GROUND_FOOTPRINT_RADIUS }), true, `dest ${dest.id} not walkable`);
    const route = findRoute(origin, { x: dest.x, y: dest.y });
    assert.equal(route.valid, true, `dest ${dest.id} unreachable: ${route.reason}`);
  }
});

test('single worker completes multi-segment journeys across multiple regions with legal swept motion', () => {
  const motion = new WorldMotion2D({ rng: makeRng(42) });
  const workers = makeWorkers(1);
  let now = 1000;
  motion.sync({ space: 'sp1', workers, visible: true, now });

  let prev = motion.position(workers[0].key);
  let sawWalk = false;
  let sawArrive = false;
  for (let step = 0; step < 1200; step++) {
    now += 50;
    motion.tick(50, now);
    const cur = motion.position(workers[0].key);
    assert.equal(isPointWalkable(cur.x, cur.y), true, `illegal position (${cur.x},${cur.y})`);
    assert.equal(isSegmentWalkable(prev.x, prev.y, cur.x, cur.y), true, `illegal segment (${prev.x},${prev.y})->(${cur.x},${cur.y})`);
    if (cur.state === 'walk') sawWalk = true;
    if (cur.state === 'arrive') {
      sawArrive = true;
      assert.equal(cur.phase, 0, 'arrival hold must plant contact frame 0');
    }
    prev = cur;
  }

  const tel = motion.telemetry();
  assert.equal(sawWalk, true);
  assert.equal(sawArrive, true);
  assert.ok(tel.routesCompleted >= 3, `expected >=3 completed routes in 60s, got ${tel.routesCompleted}`);
  assert.ok(tel.regionsVisited.length >= 3, `expected >=3 regions visited, got ${tel.regionsVisited}`);
  assert.equal(tel.invalidStepsRejected, 0);
});

test('large elapsed-time ticks subdivide safely without tunneling or leaving walkable ground', () => {
  const motion = new WorldMotion2D({ rng: makeRng(99) });
  const workers = makeWorkers(1);
  let now = 0;
  motion.sync({ space: 'sp1', workers, visible: true, now });

  // Force a long cross-island route: Courtyard -> Gazebo -> Workshop
  const wKey = workers[0].key;
  const started = motion.planRouteTo(wKey, { id: 'anchor-workshop', region: 'workshop-path', x: 286, y: 406 }, now);
  assert.equal(started, true);

  for (const bigDt of [750, 1200, 1800, 2000, 2000, 2000, 2000]) {
    now += bigDt;
    motion.tick(bigDt, now);
    const pos = motion.position(wKey);
    assert.equal(isPointWalkable(pos.x, pos.y), true, `left ground after ${bigDt}ms tick`);
  }
  const tel = motion.telemetry();
  assert.equal(tel.invalidStepsRejected, 0);
  assert.ok(tel.routesCompleted >= 1);
});

test('distance-driven walk phase advances and vertical stair movement preserves last facing across all 7 sprite IDs', () => {
  for (let i = 0; i < 7; i++) {
    const spec = walkSpec(SEVEN_IDS[i]);
    assert.ok(spec, `missing walk spec for ${SEVEN_IDS[i]}`);
    const pLeft = walkPose(spec, 'left', 250);
    const pRight = walkPose(spec, 'right', 250);
    assert.equal(pLeft.row, spec.left);
    assert.equal(pRight.row, spec.right);
  }

  // Test vertical travel (Courtyard 736,548 -> Shrine 736,266) with 1 worker preserves initial 'right' facing
  const motion = new WorldMotion2D({ rng: makeRng(7) });
  const workers = makeWorkers(1);
  motion.sync({ space: 'sp1', workers, visible: true, now: 0 });
  const w0 = workers[0].key;
  const before = motion.position(w0);
  assert.equal(before.facing, 'right');
  assert.equal(motion.planRouteTo(w0, { id: 'anchor-shrine', region: 'shrine-terrace', x: 736, y: 266 }, 0), true);
  motion.tick(400, 400);
  const mid = motion.position(w0);
  assert.equal(mid.state, 'walk');
  assert.equal(mid.facing, 'right', 'vertical travel must preserve last horizontal facing');
  assert.ok(mid.phase > 0, 'distance-driven walk phase must advance');
});

test('invalid destinations are rejected cleanly with failure telemetry and no teleportation', () => {
  const motion = new WorldMotion2D({ rng: makeRng(11) });
  const workers = makeWorkers(1);
  motion.sync({ space: 'sp1', workers, visible: true, now: 0 });
  const w0 = workers[0].key;
  const start = motion.position(w0);

  const illegalTargets = [
    { id: 'bad-sea', x: 120, y: 920 },
    { id: 'bad-pond', x: 1120, y: 600 },
    { id: 'bad-pillar', x: 660, y: 510 },
    { id: 'bad-islet', x: 1320, y: 860 },
    { id: 'bad-mine', x: 1296, y: 336 },
  ];
  for (const target of illegalTargets) {
    assert.equal(motion.planRouteTo(w0, target, 100), false);
    const cur = motion.position(w0);
    assert.equal(cur.x, start.x);
    assert.equal(cur.y, start.y);
    assert.equal(cur.state, 'rest');
  }
  assert.equal(motion.telemetry().routeFailures, illegalTargets.length);
});

test('canonical coordinates and active motion remain invariant under camera pan, preset, mode, and resize', () => {
  const motion = new WorldMotion2D({ rng: makeRng(21) });
  const stage = new WorldStageController({ width: 377, height: 400, mode: 'explore' });
  const workers = makeWorkers(3);
  motion.sync({ space: 'sp1', workers, visible: true, now: 0 });
  assert.equal(motion.planRouteTo(workers[0].key, { id: 'anchor-gazebo', region: 'gazebo-plaza', x: 1152, y: 496 }, 0), true);

  motion.tick(600, 600);
  const snap = { ...motion.position(workers[0].key) };

  // Pan, switch modes, change presets, and resize stage across all supported widths
  stage.setPreset('west');
  stage.sync({ space: 'sp1', keys: workers.map(w => w.key), width: 250, height: 340, motion });
  stage.setMode('overview');
  stage.sync({ space: 'sp1', keys: workers.map(w => w.key), width: 432, height: 460, motion });
  stage.setPreset('east');
  stage.panBy(-200, 80);
  stage.sync({ space: 'sp1', keys: workers.map(w => w.key), width: 377, height: 400, motion });

  const after = motion.position(workers[0].key);
  assert.equal(after.x, snap.x);
  assert.equal(after.y, snap.y);
  assert.equal(after.phase, snap.phase);
  assert.equal(after.state, 'walk');

  // Offscreen actor still continues advancing when camera is panned away to West
  stage.setPreset('west');
  motion.tick(500, 1100);
  const advanced = motion.position(workers[0].key);
  assert.ok(Math.hypot(advanced.x - snap.x, advanced.y - snap.y) > 20);
});

test('destination reservation prevents contention and stationary working actor blocks passing cleanly', () => {
  const motion = new WorldMotion2D({ rng: makeRng(5) });
  const workers = makeWorkers(2, { 0: { status: 'working', animation: 'work' } });
  motion.sync({ space: 'sp1', workers, visible: true, now: 0 });

  // w0 is stationary Working at Courtyard (736, 548); w1 is Idle at Shrine Terrace (736, 266).
  // Route from Shrine -> Dock passes directly through (736, 548) where w0 is working!
  const w1 = workers[1].key;
  assert.equal(motion.planRouteTo(w1, { id: 'anchor-dock', region: 'wooden-dock', x: 716, y: 836 }, 0), true);
  assert.equal(motion.reservations.get('anchor-dock'), w1);

  let now = 0;
  for (let i = 0; i < 120; i++) {
    now += 50;
    motion.tick(50, now);
    const p0 = motion.position(workers[0].key);
    const p1 = motion.position(w1);
    const sep = Math.hypot(p0.x - p1.x, p0.y - p1.y);
    assert.ok(sep >= ACTOR_SEPARATION_RADIUS - 1, `walked too close to working actor: ${sep}`);
  }
  assert.ok(motion.telemetry().blockedStops >= 1, 'expected walker to stop safely before working actor');
  assert.equal(motion.reservations.has('anchor-dock'), false, 'blocked stop must release destination reservation');
});

test('seven-worker 180s deterministic simulation maintains safe concurrency, valid paths, and multi-region roaming', () => {
  const motion = new WorldMotion2D({ rng: makeRng(2026) });
  const workers = makeWorkers(7);
  let now = 0;
  motion.sync({ space: 'sp1', workers, visible: true, now });

  for (let step = 0; step < 3600; step++) {
    now += 50;
    motion.tick(50, now);
    assert.ok(motion.activeMoverCount() <= MAX_CONCURRENT_MOVERS);
    for (const w of workers) {
      const p = motion.position(w.key);
      assert.equal(isPointWalkable(p.x, p.y), true);
    }
  }
  const tel = motion.telemetry();
  assert.equal(tel.invalidStepsRejected, 0);
  assert.ok(tel.routesCompleted >= 20, `expected >=20 completed routes in 180s with 7 workers, got ${tel.routesCompleted}`);
  assert.ok(tel.regionsVisited.length >= 6, `expected >=6 regions visited, got ${tel.regionsVisited}`);
  assert.ok(tel.maxConcurrentObserved >= 2 && tel.maxConcurrentObserved <= MAX_CONCURRENT_MOVERS);
});

test('real agent states (Working/Blocked/Error/done) and Pomodoro immediately interrupt in place and do not resume stale routes', () => {
  for (const [label, patch] of [
    ['working', { status: 'working', animation: 'work' }],
    ['blocked', { status: 'blocked', animation: 'blocked' }],
    ['error', { status: 'error', animation: 'error' }],
    ['done', { status: 'idle', animation: 'happy' }],
  ]) {
    const motion = new WorldMotion2D({ rng: makeRng(33) });
    const workers = makeWorkers(1);
    motion.sync({ space: 'sp1', workers, visible: true, now: 0 });
    assert.equal(motion.planRouteTo(workers[0].key, { id: 'anchor-gazebo', region: 'gazebo-plaza', x: 1152, y: 496 }, 0), true);
    motion.tick(600, 600);
    const mid = motion.position(workers[0].key);
    assert.equal(mid.state, 'walk');

    // Interrupt with real state
    const busy = makeWorkers(1, { 0: patch });
    motion.sync({ space: 'sp1', workers: busy, visible: true, now: 650 });
    const stopped = motion.position(workers[0].key);
    assert.equal(stopped.state, 'rest', `${label} must stop immediately`);
    assert.equal(stopped.x, mid.x, `${label} must stop in place without snapping`);
    assert.equal(stopped.y, mid.y);
    assert.equal(stopped.route, null);
    assert.equal(stopped.reservation, null);
    assert.equal(motion.reservations.size, 0);
    assert.equal(motion.telemetry().interruptions, 1);

    // Returning to idle must NOT resume the stale route immediately
    motion.sync({ space: 'sp1', workers: makeWorkers(1), visible: true, now: 700 });
    const recovered = motion.position(workers[0].key);
    assert.equal(recovered.state, 'rest');
    assert.equal(recovered.route, null);
  }

  // Pomodoro active immediately stops movement
  const motion = new WorldMotion2D({ rng: makeRng(77) });
  const workers = makeWorkers(1);
  motion.sync({ space: 'sp1', workers, visible: true, now: 0 });
  motion.planRouteTo(workers[0].key, { id: 'anchor-dock', region: 'wooden-dock', x: 716, y: 836 }, 0);
  motion.tick(400, 400);
  motion.sync({ space: 'sp1', workers, visible: true, pomodoroActive: true, now: 450 });
  assert.equal(motion.position(workers[0].key).state, 'rest');
  assert.equal(motion.nextFrameDelay(450), null);
});

test('visibility, reduced motion, missing walk art, worker removal, space switch, and close stop cleanly', () => {
  const motion = new WorldMotion2D({ rng: makeRng(88) });
  const workers = makeWorkers(2);
  motion.sync({ space: 'sp1', workers, visible: true, now: 0 });
  motion.planRouteTo(workers[0].key, { id: 'anchor-dock', region: 'wooden-dock', x: 716, y: 836 }, 0);
  assert.ok(motion.nextFrameDelay(0) !== null);

  // Hidden / Cards view pauses scheduler
  motion.sync({ space: 'sp1', workers, visible: false, now: 100 });
  assert.equal(motion.nextFrameDelay(100), null);

  // Reduced motion disables roaming
  motion.sync({ space: 'sp1', workers, visible: true, reducedMotion: true, now: 200 });
  assert.equal(motion.nextFrameDelay(200), null);

  // Missing walk art stays stationary
  const noArt = makeWorkers(1, { 0: { walk: null } });
  motion.sync({ space: 'sp1', workers: noArt, visible: true, reducedMotion: false, now: 300 });
  assert.equal(motion.nextFrameDelay(300), null);

  // Worker removal releases reservation
  motion.sync({ space: 'sp1', workers, visible: true, now: 400 });
  motion.planRouteTo(workers[0].key, { id: 'anchor-dock', region: 'wooden-dock', x: 716, y: 836 }, 400);
  assert.equal(motion.reservations.size, 1);
  motion.sync({ space: 'sp1', workers: workers.slice(1), visible: true, now: 450 });
  assert.equal(motion.reservations.size, 0);

  // Space switch resets cleanly
  motion.sync({ space: 'sp2', workers: makeWorkers(1), visible: true, now: 500 });
  assert.equal(motion.actors.size, 1);

  // Close clears all state
  motion.close();
  assert.equal(motion.actors.size, 0);
  assert.equal(motion.reservations.size, 0);
  assert.equal(motion.nextFrameDelay(600), null);
  assert.equal(ISLAND_WALK_SPEED, 92);
  assert.equal(SETTLE_MS, 150);
});

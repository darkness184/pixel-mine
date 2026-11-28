import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CORRIDORS,
  CorridorManager,
  corridorAt,
  findOpenAreaDetour,
  physicalOccupantsInCorridor,
  sweptPairMinDistance,
} from '../mods/pixel-mine/world-traffic.js';
import {
  ACTOR_SEPARATION_RADIUS,
  MAX_CONCURRENT_MOVERS,
  MAX_WAIT_MS,
  WorldMotion2D,
} from '../mods/pixel-mine/world-motion-2d.js';
import {
  GROUND_FOOTPRINT_RADIUS,
  isPointWalkable,
  isSegmentWalkable,
} from '../mods/pixel-mine/world-navigation.js';
import {
  WorldStageController,
  spreadOverviewMarkers,
  stageCameraTransform,
} from '../mods/pixel-mine/world-stage.js';
import { walkSpec } from '../mods/pixel-mine/world-walk.js';

function makeRng(seed = 777) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

const SEVEN_IDS = ['thunder', 'golden', 'amber', 'lavender', 'sakura', 'nao-star', 'luna-moon'];

function makeWorkers(count = 2, overrides = {}) {
  return SEVEN_IDS.slice(0, count).map((id, i) => ({
    key: `w-${i}-${id}`,
    id,
    status: overrides[i]?.status ?? 'idle',
    animation: overrides[i]?.animation ?? 'idle',
    decoration: overrides[i]?.decoration ?? null,
    walk: overrides[i]?.walk === undefined ? walkSpec(id) : overrides[i].walk,
  }));
}

test('all corridor definitions and wait spots are walkable and located outside corridor polygons', () => {
  assert.equal(CORRIDORS.length, 4);
  for (const c of CORRIDORS) {
    assert.equal(c.capacity, 1);
    const sides = Object.values(c.waitSpots);
    assert.equal(sides.length, 2);
    for (const spots of sides) {
      assert.ok(spots.length >= 2);
      for (const pt of spots) {
        assert.equal(isPointWalkable(pt.x, pt.y, { clearance: GROUND_FOOTPRINT_RADIUS }), true, `wait spot (${pt.x},${pt.y}) for ${c.id} not walkable`);
        assert.notEqual(corridorAt(pt.x, pt.y), c.id, `wait spot (${pt.x},${pt.y}) must lie outside ${c.id}`);
      }
    }
  }
});

test('sweptPairMinDistance catches diagonal X-crossing and head-on collisions even when endpoints are far apart', () => {
  // Diagonal X-crossing: endpoints are 100 apart, midpoints collide at (50, 50) -> distance 0
  const cross = sweptPairMinDistance({ x: 0, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }, { x: 100, y: 0 });
  assert.ok(cross < 1e-6, `expected ~0 crossing dist, got ${cross}`);

  // Head-on swap along x axis -> distance 0
  const headOn = sweptPairMinDistance({ x: 0, y: 50 }, { x: 80, y: 50 }, { x: 80, y: 50 }, { x: 0, y: 50 });
  assert.ok(headOn < 1e-6);

  // Parallel safe motion 60 apart -> distance 60
  const parallel = sweptPairMinDistance({ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 60 }, { x: 100, y: 60 });
  assert.ok(Math.abs(parallel - 60) < 1e-6);
});

test('head-on lower-stairs passage serializes cleanly with corridor reservation and zero pass-through', () => {
  const motion = new WorldMotion2D({ rng: makeRng(12), restMinMs: 20000, restMaxMs: 25000 });
  const workers = makeWorkers(2);
  motion.sync({ space: 'sp1', workers, visible: true, now: 0 });

  // Place w0 at Courtyard North of lower-stairs (736, 548) heading to Dock West (556, 846)
  // Place w1 at Lower Landing South of lower-stairs (736, 742) heading to Courtyard Northwest (600, 416)
  const a0 = motion.actors.get(workers[0].key);
  const a1 = motion.actors.get(workers[1].key);
  a0.x = 736; a0.y = 548; a0.region = 'torii-courtyard';
  a1.x = 736; a1.y = 742; a1.region = 'lower-landing';

  assert.equal(motion.planRouteTo(a0.key, { id: 'scenic-dock-w', region: 'wooden-dock', x: 556, y: 846 }, 0), true);
  assert.equal(motion.planRouteTo(a1.key, { id: 'scenic-court-nw', region: 'torii-courtyard', x: 600, y: 416 }, 0), true);

  let minDist = Infinity;
  let sawCorridorLock = false;
  let sawWait = false;
  let now = 0;
  for (let i = 0; i < 320; i++) {
    now += 50;
    motion.tick(50, now);
    const p0 = motion.position(a0.key);
    const p1 = motion.position(a1.key);
    const d = Math.hypot(p0.x - p1.x, p0.y - p1.y);
    if (d < minDist) minDist = d;
    if (motion.corridors.holderOf('lower-stairs')) sawCorridorLock = true;
    if (p0.state === 'wait' || p1.state === 'wait') sawWait = true;
  }

  assert.ok(minDist >= ACTOR_SEPARATION_RADIUS - 0.5, `head-on stairs violated separation: ${minDist}`);
  assert.equal(sawCorridorLock, true, 'expected lower-stairs reservation to be acquired');
  assert.equal(sawWait, true, 'expected opposing walker to wait safely');
  assert.equal(motion.telemetry().invalidStepsRejected, 0);
});

test('corridor wait queue grants passage fairly by oldest wait age and enforces single-corridor hold limit', () => {
  const cm = new CorridorManager();
  const actors = new Map([
    ['a', { key: 'a', x: 736, y: 548, state: 'walk' }],
    ['b', { key: 'b', x: 736, y: 742, state: 'walk' }],
    ['c', { key: 'c', x: 654, y: 742, state: 'walk' }],
  ]);

  // 'a' acquires lower-stairs at t=100
  assert.equal(cm.tryAcquire('lower-stairs', 'a', 'south', actors, 100).ok, true);
  // 'c' enqueues at t=200, 'b' enqueues at t=300
  assert.equal(cm.tryAcquire('lower-stairs', 'c', 'north', actors, 200).ok, false);
  assert.equal(cm.tryAcquire('lower-stairs', 'b', 'north', actors, 300).ok, false);

  // Release 'a' -> 'c' (older waiter) must win ahead of 'b'!
  cm.release('lower-stairs', 'a');
  const bTry = cm.tryAcquire('lower-stairs', 'b', 'north', actors, 400);
  assert.equal(bTry.ok, false);
  assert.equal(bTry.reason, 'corridor-queue-yield');
  const cTry = cm.tryAcquire('lower-stairs', 'c', 'north', actors, 400);
  assert.equal(cTry.ok, true);
  assert.equal(cm.holderOf('lower-stairs'), 'c');

  // Single-corridor hold-and-wait prevention: while 'c' is physically inside lower-stairs, it cannot hold a second corridor
  actors.get('c').x = 736; actors.get('c').y = 650;
  const second = cm.tryAcquire('red-bridge', 'c', 'east', actors, 500);
  assert.equal(second.ok, false);
  assert.equal(second.reason, 'corridor-hold-limit');
});

test('interrupted busy worker physically inside corridor keeps corridor blocked and is never pushed', () => {
  const motion = new WorldMotion2D({ rng: makeRng(55), restMinMs: 20000, restMaxMs: 25000 });
  const workers = makeWorkers(2);
  motion.sync({ space: 'sp1', workers, visible: true, now: 0 });

  const a0 = motion.actors.get(workers[0].key);
  const a1 = motion.actors.get(workers[1].key);
  // Place w0 physically inside upper-stairs (736, 320) and switch w0 to Working!
  a0.x = 736; a0.y = 320; a0.region = 'upper-stairs';
  a1.x = 584; a1.y = 266; a1.region = 'shrine-terrace';

  const busyWorkers = makeWorkers(2, { 0: { status: 'working', animation: 'work' } });
  motion.sync({ space: 'sp1', workers: busyWorkers, visible: true, now: 50 });

  // Intent reservation is released, yet physical occupant is still detected inside upper-stairs
  assert.equal(motion.corridors.holderOf('upper-stairs'), null);
  assert.equal(physicalOccupantsInCorridor('upper-stairs', motion.actors).length, 1);

  // w1 tries to go from Shrine Terrace down upper-stairs to Courtyard
  assert.equal(motion.planRouteTo(a1.key, { id: 'scenic-court-w', region: 'torii-courtyard', x: 596, y: 468 }, 50), true);

  let now = 50;
  for (let i = 0; i < 80; i++) {
    now += 50;
    motion.tick(50, now);
    const p0 = motion.position(a0.key);
    const p1 = motion.position(a1.key);
    // Busy worker MUST NOT move by a single pixel
    assert.equal(p0.x, 736);
    assert.equal(p0.y, 320);
    assert.ok(Math.hypot(p0.x - p1.x, p0.y - p1.y) >= ACTOR_SEPARATION_RADIUS - 0.5);
  }
  const tel = motion.telemetry();
  assert.ok(tel.blockedEpisodes >= 1);
  assert.equal(tel.invalidStepsRejected, 0);
});

test('open-area local detour curves cleanly around a stationary courtyard worker with valid clearance', () => {
  const blocker = { key: 'b', x: 726, y: 432, region: 'torii-courtyard', state: 'rest' };
  const actor = { key: 'a', x: 600, y: 432, region: 'torii-courtyard', state: 'walk' };
  const actors = new Map([['a', actor], ['b', blocker]]);

  const detour = findOpenAreaDetour(actor, { x: 854, y: 432 }, blocker, actors, ACTOR_SEPARATION_RADIUS);
  assert.ok(detour, 'expected a valid lateral detour in wide torii-courtyard');
  assert.equal(isPointWalkable(detour.x, detour.y), true);
  assert.equal(isSegmentWalkable(actor.x, actor.y, detour.x, detour.y), true);
  assert.equal(isSegmentWalkable(detour.x, detour.y, 854, 432), true);
  assert.ok(Math.hypot(detour.x - blocker.x, detour.y - blocker.y) >= ACTOR_SEPARATION_RADIUS);
});

test('seeded 180s replay is 100% deterministic with zero violations, bounded waits, and clean teardown', () => {
  const run = seed => {
    const m = new WorldMotion2D({ rng: makeRng(seed) });
    const ws = makeWorkers(7);
    let now = 0;
    m.sync({ space: 'sp1', workers: ws, visible: true, now });
    for (let i = 0; i < 3600; i++) {
      now += 50;
      m.tick(50, now);
      assert.ok(m.activeMoverCount() <= MAX_CONCURRENT_MOVERS);
    }
    const tel = m.telemetry();
    m.close();
    assert.equal(m.corridors.reservations.size, 0);
    assert.equal(m.corridors.waitQueues.size, 0);
    return tel;
  };

  const r1 = run(2026);
  const r2 = run(2026);
  assert.deepEqual(r1, r2, 'seeded replay must be byte-identical');
  assert.equal(r1.invalidStepsRejected, 0);
  assert.ok(r1.routesCompleted >= 45, `expected strong route throughput, got ${r1.routesCompleted}`);
  assert.ok(r1.longestWaitMs <= MAX_WAIT_MS + 100, `wait exceeded bound: ${r1.longestWaitMs}`);
  assert.equal(r1.regionsVisited.length, 12);
});

test('spreadOverviewMarkers de-clumps touching markers deterministically inside the island without mutating canonical coords', () => {
  const cam = stageCameraTransform({ viewWidth: 377, viewHeight: 400, mode: 'overview' });
  const stage = new WorldStageController({ width: 377, height: 400, mode: 'overview' });
  const s1 = stage.mapToScreen(736, 620, cam);
  const s2 = stage.mapToScreen(736, 635, cam); // Very close in overview (~3px apart)
  const input = [
    { key: 'a', x: 736, y: 620, screenX: s1.x, screenY: s1.y },
    { key: 'b', x: 736, y: 635, screenX: s2.x, screenY: s2.y },
  ];

  const out1 = spreadOverviewMarkers(input, cam, 22);
  const out2 = spreadOverviewMarkers(input, cam, 22);
  assert.deepEqual(out1, out2, 'marker spread must be deterministic');

  // Canonical (x, y) and projected (screenX, screenY) are untouched
  assert.equal(out1[0].x, 736);
  assert.equal(out1[0].y, 620);
  assert.equal(out1[0].screenX, s1.x);

  // Display coordinates separated cleanly and clamped inside island rect
  const dist = Math.hypot(out1[0].displayX - out1[1].displayX, out1[0].displayY - out1[1].displayY);
  assert.ok(dist >= 18, `expected markers separated, got ${dist}px`);
  for (const m of out1) {
    assert.ok(m.displayX >= cam.offsetX && m.displayX <= cam.offsetX + cam.mapW);
    assert.ok(m.displayY >= cam.offsetY && m.displayY <= cam.offsetY + cam.mapH);
  }
});

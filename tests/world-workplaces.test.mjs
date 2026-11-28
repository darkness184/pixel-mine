import assert from 'node:assert/strict';
import test from 'node:test';
import { WORKPLACES } from '../mods/pixel-mine/world-workplaces.js';
import { WorldMotion2D, ACTOR_SEPARATION_RADIUS, MAX_CONCURRENT_MOVERS } from '../mods/pixel-mine/world-motion-2d.js';
import { AnimController } from '../mods/pixel-mine/chibi-anim.js';
import { findRoute, isPointWalkable, regionAt, ISLAND_SPAWNS } from '../mods/pixel-mine/world-navigation.js';
import { corridorAt } from '../mods/pixel-mine/world-traffic.js';
import { WorldStageController } from '../mods/pixel-mine/world-stage.js';

const walk = { frameDurationMs: 125 };
const worker = (key, status = 'idle', animation = status === 'working' ? 'work' : status) => ({ key, status, animation, walk });
const sync = (motion, workers, now, options = {}) => motion.sync({
  space: 'island', workers, visible: true, workplaces: true, now, ...options,
});

test('workplace anchors are on connected clear ground outside corridors and separated', () => {
  const anchors = WORKPLACES.flatMap(place => {
    assert.equal(place.capacity, place.anchors.length);
    assert.ok(['left', 'right'].includes(place.facing));
    return place.anchors.map(point => ({ ...point, region: place.region }));
  });
  assert.deepEqual(WORKPLACES.map(place => place.id), ['workshop', 'torii', 'shrine', 'gazebo']);
  assert.ok(anchors.length >= 7);
  for (const [i, a] of anchors.entries()) {
    assert.equal(regionAt(a.x, a.y), a.region);
    assert.ok(isPointWalkable(a.x, a.y));
    assert.ok(!corridorAt(a.x, a.y), a.id);
    assert.ok(findRoute(ISLAND_SPAWNS[0], a, { step: 2 }).valid, a.id);
    for (const b of anchors.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= ACTOR_SEPARATION_RADIUS + 6);
  }
});

test('one skill burst precedes workplace travel, contact settle and sustained working', () => {
  const motion = new WorldMotion2D({ rng: () => .5 });
  const animation = new AnimController();
  let reactions = 0;
  animation.applyStatus('a', 'idle');
  sync(motion, [worker('a')], 0);
  animation.applyStatus('a', 'working', () => reactions++);
  sync(motion, [worker('a', 'working', 'skill')], 100);
  assert.equal(motion.position('a').workplace, 'pending');
  assert.equal(motion.position('a').state, 'rest');
  let arrived = false, traveled = false, settled = false;
  for (let now = 150; now < 16000; now += 50) {
    animation.tick(50);
    animation.applyStatus('a', 'working', () => reactions++);
    sync(motion, [worker('a', 'working', animation.stateFor('a'))], now);
    motion.tick(50, now);
    const actor = motion.position('a');
    if (actor.state === 'walk') {
      assert.equal(actor.route.purpose, 'workplace');
      assert.equal(actor.workplace, 'travel');
      traveled = true;
    }
    if (actor.state === 'arrive') settled = true;
    if (actor.workplace === 'station') {
      arrived = true;
      assert.equal(animation.stateFor('a'), 'work');
      assert.ok(motion.reservations.has(actor.reservation));
    }
  }
  assert.ok(traveled && settled && arrived);
  assert.equal(reactions, 1);
  assert.equal(motion.telemetry().workplaceRoutesCompleted, 1);
});

test('completion, blocked and error cancel travel at the current position', () => {
  for (const status of ['done', 'blocked', 'error']) {
    const motion = new WorldMotion2D();
    sync(motion, [worker('a')], 0);
    sync(motion, [worker('a', 'working')], 100);
    motion.tick(120, 220);
    const before = motion.position('a');
    assert.equal(before.workplace, 'travel');
    sync(motion, [worker('a', status)], 220);
    const after = motion.position('a');
    assert.deepEqual([after.x, after.y], [before.x, before.y]);
    assert.equal(after.state, 'rest');
    assert.equal(after.workplace, null);
    assert.equal(motion.reservations.size, 0);
  }
});

test('Pomodoro-only work, reduced motion and scope changes cannot leave workplace routes', () => {
  const motion = new WorldMotion2D();
  sync(motion, [worker('a', 'idle', 'work')], 0, { pomodoroActive: true });
  assert.equal(motion.position('a').workplace, null);
  sync(motion, [worker('a', 'working')], 50);
  assert.equal(motion.position('a').workplace, 'travel');
  motion.suspend(100);
  assert.equal(motion.reservations.size, 0);
  sync(motion, [worker('a', 'working')], 150);
  assert.equal(motion.position('a').workplace, 'fallback');
  sync(motion, [worker('a', 'idle')], 200);
  sync(motion, [worker('a', 'working')], 250, { reducedMotion: true });
  assert.equal(motion.position('a').state, 'rest');
  sync(motion, [], 300);
  assert.equal(motion.actors.size, 0);
  assert.equal(motion.reservations.size, 0);
});

test('seven simultaneous workers respect the mover cap and ground separation', () => {
  const motion = new WorldMotion2D({ rng: () => .5 });
  const ids = Array.from({ length: 7 }, (_, i) => String(i));
  sync(motion, ids.map(id => worker(id)), 0);
  const working = ids.map(id => worker(id, 'working'));
  for (let now = 50; now < 40000; now += 50) {
    sync(motion, working, now);
    motion.tick(50, now);
    const positions = ids.map(id => motion.position(id));
    assert.ok(motion.activeMoverCount() <= MAX_CONCURRENT_MOVERS);
    for (const [index, a] of positions.entries()) {
      assert.ok(isPointWalkable(a.x, a.y));
      for (const b of positions.slice(index + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= ACTOR_SEPARATION_RADIUS - .01);
    }
  }
  assert.ok(ids.every(id => ['station', 'fallback'].includes(motion.position(id).workplace)));
  assert.ok(motion.telemetry().workplaceRoutesCompleted >= 5);
  assert.equal(motion.reservations.size, ids.filter(id => motion.position(id).workplace === 'station').length);
  sync(motion, [], 40100, { space: 'other' });
  assert.equal(motion.reservations.size, 0);
});

test('Windows Walk verification only admits shipped atlas digests when native binary reads fail', async () => {
  const { createHash } = await import('node:crypto');
  const { loadInstalledWalkAssets } = await import('../mods/pixel-mine/world-walk.js');
  const hash = createHash('sha256').update(await (await import('node:fs/promises')).readFile(
    new URL('../mods/pixel-mine/sprites/chibi/thunder/walk.png', import.meta.url))).digest('hex');
  let checks = 0;
  const assets = await loadInstalledWalkAssets(() => { throw new Error('path denied'); }, async () => {
    checks++;
    return { thunder: hash, golden: 'bad', unknown: hash };
  }, () => {});
  assert.equal(checks, 1);
  assert.deepEqual([...assets.keys()], ['thunder']);
});

test('workplace capacity exhaustion and unreachable routes fall back once per working episode', () => {
  for (const obstacle of ['capacity', 'route']) {
    const motion = new WorldMotion2D({ rng: () => .5 });
    sync(motion, [worker('a')], 0);
    let plans = 0;
    if (obstacle === 'capacity') {
      for (const anchor of WORKPLACES.flatMap(place => place.anchors)) motion.reservations.set(anchor.id, 'other');
    } else {
      motion.routeHasStationaryBlocker = () => { plans++; return true; };
    }
    const before = motion.position('a');
    for (let now = 50; now <= 12000; now += 50) {
      sync(motion, [worker('a', 'working')], now);
      motion.tick(50, now);
    }
    const end = motion.position('a');
    assert.deepEqual([end.x, end.y], [before.x, before.y]);
    assert.equal(end.workplace, 'fallback');
    assert.equal(end.reservation, null);
    assert.equal(motion.telemetry().workplaceFallbacks, 1);
    assert.ok(plans <= 4);
  }
});

test('camera mode, zoom and viewport changes do not mutate a workplace route', () => {
  const motion = new WorldMotion2D();
  sync(motion, [worker('a')], 0);
  sync(motion, [worker('a', 'working')], 100);
  motion.tick(120, 220);
  const stage = new WorldStageController();
  const before = motion.position('a');
  for (const mode of ['explore', 'follow', 'overview']) {
    for (const width of [268, 320, 350, 395, 450]) {
      stage.sync({ space: 'island', keys: ['a'], width, height: 420, mode, motion });
      stage.setZoom(1.2);
      stage.tickCamera(50);
      assert.deepEqual(motion.position('a'), before);
      assert.deepEqual([stage.position('a').x, stage.position('a').y], [before.x, before.y]);
    }
  }
});

test('removing a worker frees an occupied workplace and a follow-up episode can reserve it', () => {
  const motion = new WorldMotion2D({ rng: () => .5 });
  sync(motion, [worker('a')], 0);
  sync(motion, [worker('a', 'working')], 100);
  for (let now = 150; now < 5000; now += 50) motion.tick(50, now);
  assert.equal(motion.position('a').workplace, 'station');
  const held = motion.position('a').reservation;
  sync(motion, [], 5000);
  assert.ok(!motion.reservations.has(held));
  sync(motion, [worker('b')], 5050);
  sync(motion, [worker('b', 'working')], 5100);
  assert.equal(motion.position('b').reservation, held);
  motion.close();
  assert.equal(motion.reservations.size, 0);
});

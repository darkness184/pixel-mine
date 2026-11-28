import assert from 'node:assert/strict';
import test from 'node:test';
import { EnvironmentController } from '../mods/pixel-mine/environment.js';
import { EnvironmentVisit, cooperativeStops } from '../mods/pixel-mine/environment-visit.js';
import { WORLD_LANE_GAP, WORLD_SPRITE_SIZE, WalkController, worldLaneBounds } from '../mods/pixel-mine/world-movement.js';

function fixture({ intervalMs = 40000, timeout = 8000, width = 395, count = 7 } = {}) {
  const motion = new WalkController();
  const environment = new EnvironmentController();
  const visits = new EnvironmentVisit(motion, environment, { intervalMs,
    cooperativeIntervalMs: 100, arrivalTimeoutMs: timeout, cooperativeHoldMs: 2400 });
  const workers = new Map(Array.from({ length: count }, (_, n) =>
    [String(n), { key: String(n), status: 'idle', animation: 'idle', walk: {} }]));
  const slots = new Map([...workers.keys()].map((key, index) => [key, index]));
  function sync(now, changes = {}) {
    const scope = { space: 'mine', width, now, visible: true, enabled: true,
      sakura: true, ambientEnabled: true, workers, slots, ...changes };
    environment.sync(scope);
    motion.sync({ ...scope, workers: [...workers.values()], limit: worldLaneBounds(scope.width).limit });
    visits.sync(scope);
  }
  sync(0);
  return { motion, environment, visits, workers, slots, sync };
}

test('both objects have spaced first-row viewing stops at supported widths with three occupied lanes', () => {
  const { environment, slots } = fixture();
  for (const width of [350, 395, 450]) {
    const groups = cooperativeStops(environment.objects, slots, width);
    assert.deepEqual(groups.map(group => group.id), ['lantern', 'sakura-tree']);
    for (const { participants } of groups) {
      assert.equal(participants.length, 2);
      assert.notEqual(participants[0].key, participants[1].key);
      assert.ok(participants.every(({ target, key }) => slots.get(key) < 3 && Math.abs(target) <= worldLaneBounds(width).limit));
      const x = ({ target, key }) => slots.get(key) * (worldLaneBounds(width).lane + WORLD_LANE_GAP) + target;
      assert.ok(Math.abs(x(participants[0]) - x(participants[1])) >= WORLD_SPRITE_SIZE + WORLD_LANE_GAP);
    }
  }
  assert.deepEqual(cooperativeStops(environment.objects, new Map([['a', 0], ['b', 3]]), 395), []);
  assert.deepEqual(cooperativeStops(environment.objects, slots, Infinity), []);
  assert.deepEqual(cooperativeStops(environment.objects.map(object => ({ ...object, watchReach: -1 })), slots, 395), []);
});

test('an unavailable second lane cannot partially reserve the first', () => {
  const { motion } = fixture();
  assert.equal(motion.reserveStop('2', 2), true);
  assert.equal(motion.reserveStops([{ key: '1', target: 3 }, { key: '2', target: -1 }]), false);
  assert.equal(motion.moveTo('1', 3), true);
});

test('a manually triggered shower keeps its cooldown and ownership during a pair visit', () => {
  const { motion, environment, visits, workers, sync } = fixture({ count: 2 });
  sync(100);
  motion.tick(1600);
  assert.equal(environment.activate('sakura-tree', 1699), true);
  sync(1700);
  assert.equal(visits.active.phase, 'interact');
  assert.equal(environment.particles('sakura-tree', 1700).length, 10);
  workers.get('1').status = 'blocked';
  sync(1750);
  assert.equal(visits.active, null);
  assert.equal(environment.particles('sakura-tree', 1750).length, 10);
});

test('two eligible characters reserve one object and wait for the partner before reacting together', () => {
  const { motion, visits, environment, sync } = fixture();
  environment.activate('lantern', 0);
  sync(100);
  const pair = visits.active.participants;
  assert.equal(visits.active.id, 'lantern');
  assert.equal(pair.length, 2);
  assert.equal(visits.active.phase, 'approach');
  for (const { key } of pair) assert.equal(motion.moveTo(key, 0), false);
  motion.tick(800);
  sync(900);
  assert.equal(visits.active.phase, 'wait');
  assert.equal(pair.filter(({ key }) => visits.reactionFor(key)?.waiting).length, 1);
  motion.tick(500);
  sync(1400);
  assert.equal(visits.active.phase, 'interact');
  for (const { key, target } of pair) {
    assert.equal(motion.position(key).x, target);
    assert.equal(visits.reactionFor(key).type, 'lantern');
    assert.equal(visits.reactionFor(key).cooperative, true);
  }
  assert.equal(environment.isLit('lantern'), false);
  sync(3800);
  assert.equal(visits.active.phase, 'recover');
  sync(4050);
  assert.equal(visits.active, null);
  for (const { key, target } of pair) assert.equal(motion.moveTo(key, target === 0 ? 1 : 0), true);
});

test('Sakura watching shares the bounded blossom pool and follows Ambient Effects', () => {
  for (const ambientEnabled of [true, false]) {
    const { motion, visits, environment, workers, sync } = fixture({ count: 2 });
    sync(100, { ambientEnabled });
    assert.equal(visits.active.id, 'sakura-tree');
    motion.tick(1600);
    sync(1700, { ambientEnabled });
    assert.equal(visits.active.phase, 'interact');
    assert.equal(environment.particles('sakura-tree', 1700).length, ambientEnabled ? 10 : 0);
    assert.equal(workers.get('0').status, 'idle');
    workers.get('1').status = 'working';
    sync(1750, { ambientEnabled });
    assert.equal(environment.particles('sakura-tree', 1750).length, 0);
  }
});

test('one idle worker skips cooperation and keeps the solo opportunity', () => {
  const { visits, sync } = fixture({ count: 1, intervalMs: 200 });
  sync(100);
  assert.equal(visits.active, null);
  sync(200);
  assert.equal(visits.active.id, 'sakura-tree');
  assert.equal(visits.active.participants.length, 1);
});

test('a cooperative opportunity releases a solo reservation before reserving both lanes', () => {
  const { motion, visits, sync } = fixture({ intervalMs: 50 });
  sync(50);
  assert.equal(visits.active.participants.length, 1);
  motion.tick(25);
  const position = motion.position('1').x;
  sync(100);
  assert.equal(visits.active.participants.length, 2);
  assert.equal(motion.position('1').x, position);
});

test('the deadline releases both reservations and leaves a delay before retrying', () => {
  const { motion, visits, sync } = fixture({ timeout: 850 });
  sync(100);
  const keys = visits.active.participants.map(({ key }) => key);
  assert.equal(visits.nextFrameDelay(100), 850);
  motion.tick(800);
  sync(900);
  assert.equal(visits.active.phase, 'wait');
  sync(950);
  assert.equal(visits.active, null);
  assert.ok(visits.nextFrameDelay(950) > 0);
  for (const key of keys) assert.equal(motion.moveTo(key, 1), true);
});

for (const [name, status, options] of [
  ['Working', 'working'], ['Blocked', 'blocked'], ['Error', 'error'], ['Completed', 'done'],
  ['peer reaction', null, { peerActive: true }], ['Pomodoro', null, { pomodoroActive: true }],
  ['Space', null, { space: 'other' }], ['theme', null, { sakura: false }],
  ['Cards or hidden window', null, { visible: false }], ['reduced motion', null, { reducedMotion: true }],
  ['disabled interactions', null, { enabled: false }], ['removed character', 'remove'],
]) {
  test(name + ' cancels the pair and frees the other participant', () => {
    const { motion, visits, workers, sync } = fixture();
    sync(100);
    const [a, b] = visits.active.participants;
    if (status === 'remove') workers.delete(a.key);
    else if (status) workers.get(a.key).status = status;
    sync(120, options);
    assert.equal(visits.active, null);
    assert.equal(motion.position(b.key).state, 'idle');
    sync(121);
    assert.equal(visits.active, null);
    assert.equal(motion.moveTo(b.key, 1), true);
  });
}

test('teardown releases both walkers without pending activity or new wakes', () => {
  const { motion, visits, sync } = fixture();
  sync(100);
  const keys = visits.active.participants.map(({ key }) => key);
  visits.close();
  assert.equal(visits.active, null);
  assert.equal(visits.nextFrameDelay(125), null);
  for (const key of keys) assert.equal(motion.moveTo(key, 1), true);
});

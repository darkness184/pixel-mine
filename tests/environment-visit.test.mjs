import assert from 'node:assert/strict';
import test from 'node:test';
import { EnvironmentController } from '../mods/pixel-mine/environment.js';
import { EnvironmentVisit, reachableStops } from '../mods/pixel-mine/environment-visit.js';
import { WalkController, worldLaneBounds } from '../mods/pixel-mine/world-movement.js';
import { walkSpec } from '../mods/pixel-mine/world-walk.js';

const worker = key => ({ key, status: 'idle', animation: 'idle', walk: walkSpec('thunder') });
function fixture() {
  const motion = new WalkController();
  const environment = new EnvironmentController();
  const visit = new EnvironmentVisit(motion, environment, { intervalMs: 100, holdMs: 1200, recoveryMs: 200 });
  const workers = new Map(['tree', 'lamp', 'below'].map(key => [key, worker(key)]));
  const slots = new Map([['tree', 0], ['lamp', 1], ['below', 3]]);
  function step(now, changes = {}) {
    const scope = { now, width: 395, space: 'mine', visible: true, enabled: true, sakura: true,
      ambientEnabled: true, workers, slots, ...changes };
    environment.sync(scope);
    motion.sync({ ...scope, limit: worldLaneBounds(scope.width).limit, workers: [...workers.values()] });
    visit.sync(scope);
  }
  step(0);
  return { motion, environment, visit, workers, slots, step };
}

test('first-row stops fit the original lanes at all requested widths', () => {
  const { environment, slots } = fixture();
  for (const width of [350, 395, 450]) {
    const stops = reachableStops(environment.objects, slots, width);
    assert.deepEqual(stops.map(({ key, id }) => [key, id]), [['lamp', 'lantern'], ['tree', 'sakura-tree']]);
    assert.ok(stops.every(({ target }) => Math.abs(target) <= worldLaneBounds(width).limit));
  }
  assert.deepEqual(reachableStops(environment.objects, new Map([['below', 3], ['right', 2]]), 395), []);
  assert.deepEqual(reachableStops(environment.objects, slots, 80), []);
});

test('lantern visit approaches smoothly, reacts without relighting it, and recovers', () => {
  const { motion, environment, visit, step } = fixture();
  environment.activate('lantern', 0);
  step(99);
  assert.equal(visit.active, null);
  step(100);
  assert.equal(visit.active.phase, 'approach');
  assert.equal(motion.position('lamp').x, 0);
  assert.equal(motion.position('lamp').facing, 'right');
  const target = motion.position('lamp').target;
  motion.tick(150);
  assert.ok(motion.position('lamp').x > 0 && motion.position('lamp').x < target);
  motion.tick(650);
  step(900);
  assert.equal(visit.reactionFor('lamp').type, 'lantern');
  assert.equal(motion.position('lamp').x, target);
  assert.equal(environment.isLit('lantern'), false);
  step(2100);
  assert.equal(visit.active.phase, 'recover');
  assert.equal(visit.reactionFor('lamp'), null);
  step(2300);
  assert.equal(visit.active, null);
  assert.equal(environment.isLit('lantern'), false);
});

test('Sakura uses the existing bounded blossom and respects Ambient Effects', () => {
  for (const ambientEnabled of [false, true]) {
    const { visit, motion, environment, workers, step } = fixture();
    workers.get('lamp').status = 'working';
    step(100, { ambientEnabled });
    assert.equal(visit.active.key, 'tree');
    motion.tick(1000);
    step(1100, { ambientEnabled });
    assert.equal(visit.reactionFor('tree').type, 'tree');
    assert.equal(environment.particles('sakura-tree', 1100).length, ambientEnabled ? 10 : 0);
    workers.get('tree').status = 'blocked';
    step(1150);
    assert.equal(visit.active, null);
    assert.deepEqual(environment.particles('sakura-tree', 1150), []);
  }
});

test('a manual petal shower survives interruption of a visitor', () => {
  const { visit, motion, environment, workers, step } = fixture();
  workers.get('lamp').status = 'working';
  step(100);
  motion.tick(1000);
  assert.equal(environment.activate('sakura-tree', 1099), true);
  step(1100);
  assert.equal(visit.reactionFor('tree').type, 'tree');
  step(1150, { peerActive: true });
  assert.equal(visit.active, null);
  assert.equal(environment.particles('sakura-tree', 1150).length, 10);
});

test('repeated opportunities alternate and cannot reserve a second character during a visit', () => {
  const { visit, motion, step } = fixture();
  step(100);
  step(300);
  assert.equal(visit.active.key, 'lamp');
  assert.equal(motion.position('tree').state, 'idle');
  motion.tick(1000);
  step(1300);
  step(2500);
  step(2700);
  step(2800);
  assert.equal(visit.active.key, 'tree');
});

test('a visit waits for the current step to settle before reversing direction', () => {
  const { motion } = fixture();
  assert.equal(motion.moveTo('lamp', -9), true);
  motion.tick(120);
  const before = motion.position('lamp');
  assert.equal(motion.reserveStop('lamp', 7), true);
  assert.deepEqual(motion.position('lamp'), before);
  motion.tick(550);
  assert.equal(motion.position('lamp').facing, 'right');
  assert.ok(motion.position('lamp').x < 0);
  motion.tick(1500);
  assert.equal(motion.position('lamp').x, 7);
  assert.equal(motion.position('lamp').state, 'idle');
});

test('a due opportunity can wait for a peer activity without creating a second wake', () => {
  const { visit, step } = fixture();
  step(100, { peerActive: true });
  assert.equal(visit.active, null);
  assert.equal(visit.nextFrameDelay(120), null);
  step(160);
  assert.equal(visit.active.key, 'lamp');
});

for (const [name, modify, scope] of [
  ['Working', w => { w.status = 'working'; }],
  ['Blocked', w => { w.status = 'blocked'; }],
  ['Error', w => { w.status = 'error'; }],
  ['agent completion', w => { w.animation = 'happy'; }],
  ['Pomodoro', null, { pomodoroActive: true }],
  ['character interaction', w => { w.decoration = { kind: 'greeting' }; }],
  ['Space', null, { space: 'another' }],
  ['theme', null, { sakura: false }],
  ['hidden or Cards', null, { visible: false }],
  ['reduced motion', null, { reducedMotion: true }],
  ['disabled interactions', null, { enabled: false }],
  ['resize', null, { width: 450 }],
]) {
  test(name + ' interrupts a visit without restarting from its old target', () => {
    const { workers, visit, motion, step } = fixture();
    step(100);
    motion.tick(80);
    const start = motion.position('lamp').x;
    modify?.(workers.get('lamp'));
    step(180, scope);
    assert.equal(visit.active, null);
    if (!scope?.space) {
      assert.equal(motion.position('lamp').state, 'idle');
      assert.equal(motion.position('lamp').x, start);
    }
    step(181);
    assert.equal(visit.active, null);
  });
}

test('removal and teardown release any reserved movement and future deadlines', () => {
  const { workers, visit, motion, step } = fixture();
  step(100);
  workers.delete('lamp');
  step(180);
  assert.equal(visit.active, null);
  step(280);
  assert.equal(visit.active.key, 'tree');
  visit.close();
  assert.equal(motion.position('tree').state, 'idle');
  assert.equal(visit.nextFrameDelay(300), null);
});

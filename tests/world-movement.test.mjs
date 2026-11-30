import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { WalkController, worldLaneBounds } from '../mods/pixel-mine/world-movement.js';
import { loadWalkAssets, walkPose, walkSpec } from '../mods/pixel-mine/world-walk.js';

const walk = { sheet: 'walk.png', columns: 4, rows: 2, frameDurationMs: 125, right: 0, left: 1, footOffset: 3 };
const idle = key => ({ key, status: 'idle', animation: 'idle', walk });
function engine(workers = [idle('a')]) {
  const motion = new WalkController({ speed: 20 });
  motion.sync({ space: 'mine', workers, limit: 12, visible: true, reducedMotion: false });
  return motion;
}

test('initial position and facing are stable across identity reorder', () => {
  const motion = engine([idle('a'), idle('b')]);
  assert.deepEqual(motion.position('a'), { x: 0, target: 0, state: 'idle', facing: 'right', speed: 20, animation: 'idle', elapsed: 0, phase: 0 });
  motion.moveTo('a', -8);
  motion.tick(100);
  motion.sync({ space: 'mine', workers: [idle('b'), idle('a')], limit: 12, visible: true });
  assert.ok(motion.position('a').x < 0 && motion.position('a').x > -2);
  assert.equal(motion.position('a').facing, 'left');
  assert.equal(motion.position('b').x, 0);
});

test('validated targets stay within lanes and arrival stops the scheduler', () => {
  const motion = engine();
  assert.equal(motion.moveTo('a', NaN), false);
  assert.equal(motion.moveTo('missing', 6), false);
  assert.equal(motion.moveTo('a', 500), true);
  assert.equal(motion.position('a').target, 12);
  assert.equal(motion.nextFrameDelay(), 50);
  motion.tick(200);
  motion.tick(850);
  assert.equal(motion.position('a').x, 12);
  assert.equal(motion.position('a').state, 'idle');
  assert.equal(motion.nextFrameDelay(), null);
});

test('frame subdivisions give the same interpolated position', () => {
  const a = engine(), b = engine();
  a.moveTo('a', 12);
  b.moveTo('a', 12);
  a.tick(275);
  for (const elapsed of [50, 75, 100, 50]) b.tick(elapsed);
  assert.equal(a.position('a').x, b.position('a').x);
});

test('walk eases in and out and holds a planted contact at the exact destination', () => {
  const motion = engine();
  motion.moveTo('a', 12);
  motion.tick(150);
  const early = motion.position('a').x;
  motion.tick(300);
  const midpoint = motion.position('a').x;
  motion.tick(300);
  const late = motion.position('a').x;
  assert.ok(early < 2 && midpoint === 6 && 12 - late < 2);
  motion.tick(150);
  assert.equal(motion.position('a').state, 'arrival');
  assert.equal(motion.position('a').x, 12);
  assert.equal(walkPose(walk, 'right', motion.position('a').phase).index, 2);
  motion.tick(100);
  assert.equal(motion.position('a').state, 'arrival');
  motion.tick(100);
  assert.equal(motion.position('a').state, 'idle');
  assert.equal(motion.nextFrameDelay(), null);
});

test('reversal waits for the planted arrival and preserves position and facing until then', () => {
  const motion = engine();
  motion.moveTo('a', 12);
  motion.tick(450);
  assert.equal(motion.moveTo('a', -12), true);
  assert.equal(motion.position('a').x, 6);
  assert.equal(motion.position('a').facing, 'right');
  motion.tick(450);
  assert.equal(motion.position('a').state, 'arrival');
  motion.tick(150);
  assert.equal(motion.position('a').state, 'moving');
  assert.equal(motion.position('a').facing, 'left');
  assert.equal(motion.position('a').x, 12);
});

test('simultaneous walkers keep separate progress and Blocked interrupts the arrival hold', () => {
  const motion = engine([idle('a'), idle('b')]);
  motion.moveTo('a', 12);
  motion.moveTo('b', -6);
  motion.tick(450);
  assert.equal(motion.position('a').x, 6);
  assert.equal(motion.position('b').state, 'arrival');
  assert.equal(motion.position('b').x, -6);
  motion.sync({ space: 'mine', workers: [idle('a'), { ...idle('b'), status: 'blocked', animation: 'blocked' }],
    limit: 12, visible: true });
  assert.equal(motion.position('b').state, 'idle');
  assert.equal(motion.position('b').animation, 'blocked');
  motion.tick(450);
  assert.equal(motion.position('a').x, 12);
  assert.equal(motion.position('b').x, -6);
});

test('a reversal uses the same elapsed time across separate scheduler wakes', () => {
  const world = { space: 'mine', workers: [idle('a')], limit: 12, visible: true };
  const a = engine(), b = engine();
  for (const motion of [a, b]) {
    motion.moveTo('a', 12);
    motion.moveTo('a', -12);
    motion.sync(world);
  }
  a.tick(1300);
  for (const elapsed of [600, 400, 300]) b.tick(elapsed);
  assert.deepEqual(a.position('a'), b.position('a'));
});

test('lane limits leave each sprite and status label separate at supported widths', () => {
  for (const width of [350, 395, 450]) {
    const { lane, limit } = worldLaneBounds(width);
    assert.ok(limit > 0);
    assert.ok(84 + 2 * limit < lane);
  }
  assert.equal(worldLaneBounds(44).limit, 0);
});

for (const [status, animation, decoration] of [
  ['working', 'work'], ['blocked', 'blocked'], ['error', 'error'],
  ['done', 'happy'], ['idle', 'work'], ['idle', 'idle', { kind: 'greeting' }],
]) {
  test(`${status}/${animation}/${decoration?.kind ?? 'none'} stops wandering at its current position`, () => {
    const motion = engine();
    motion.moveTo('a', 10);
    motion.tick(150);
    const stoppedAt = motion.position('a').x;
    motion.sync({ space: 'mine', workers: [{ ...idle('a'), status, animation, decoration }], limit: 12, visible: true });
    motion.tick(500);
    assert.equal(motion.position('a').x, stoppedAt);
    assert.equal(motion.position('a').target, stoppedAt);
    assert.equal(motion.position('a').animation, animation);
    assert.equal(motion.nextFrameDelay(), null);
  });
}

test('removal and Space changes clear stale workers', () => {
  const motion = engine([idle('a'), idle('b')]);
  motion.moveTo('a', 10);
  motion.sync({ space: 'mine', workers: [idle('b')], limit: 12, visible: true });
  assert.equal(motion.position('a'), undefined);
  assert.equal(motion.nextFrameDelay(), null);
  motion.sync({ space: 'next', workers: [idle('b')], limit: 12, visible: true });
  assert.equal(motion.position('b').x, 0);
});

test('Cards or hidden World pause motion and reduced motion safely stops it', () => {
  const motion = engine();
  motion.moveTo('a', 12);
  motion.tick(100);
  const pausedAt = motion.position('a').x;
  motion.setVisible(false);
  assert.equal(motion.nextFrameDelay(), null);
  assert.equal(motion.tick(1000), false);
  assert.equal(motion.position('a').x, pausedAt);
  motion.setVisible(true);
  motion.tick(100);
  const resumedAt = motion.position('a').x;
  assert.ok(resumedAt > pausedAt);
  motion.sync({ space: 'mine', workers: [idle('a')], limit: 12, visible: true, reducedMotion: true });
  assert.equal(motion.position('a').x, resumedAt);
  assert.equal(motion.nextFrameDelay(), null);
  assert.equal(motion.moveTo('a', 6), false);
});

test('resize clamps only positions outside the smaller lane and teardown clears pending work', () => {
  const motion = engine();
  motion.moveTo('a', 12);
  motion.tick(500);
  motion.sync({ space: 'mine', workers: [idle('a')], limit: 6, visible: true });
  assert.equal(motion.position('a').x, 6);
  assert.equal(motion.nextFrameDelay(), null);
  motion.moveTo('a', 1);
  motion.close();
  assert.equal(motion.position('a'), undefined);
  assert.equal(motion.nextFrameDelay(), null);
});

test('unregistered or invalid Walk art stays stationary and uses the existing portrait', () => {
  const motion = engine([{ ...idle('a'), walk: walkSpec('missing') }]);
  assert.equal(motion.moveTo('a', 10), false);
  assert.equal(walkPose(undefined, 'left', 250), undefined);
  assert.equal(walkSpec('a', { a: { ...walk, left: 2 } }), undefined);
});

test('all eight standalone Walk assets match walkSpec registration and pass package checks', async () => {
  const ids = ['thunder', 'golden', 'amber', 'lavender', 'sakura', 'nao-star', 'luna-moon', 'prism-hanfu'];
  for (const id of ids) {
    const spec = walkSpec(id);
    assert.ok(spec, `missing walkSpec for ${id}`);
    assert.equal(spec.columns, 4);
    assert.equal(spec.rows, 2);
    assert.equal(spec.frameDurationMs, 125);
    assert.equal(spec.right, 0);
    assert.equal(spec.left, 1);
    const expectedFooting = { thunder: 3, golden: 1, amber: 5, lavender: 0, sakura: 1, 'nao-star': 1, 'luna-moon': 1, 'prism-hanfu': 1 };
    assert.equal(spec.footOffset, expectedFooting[id], `expected selected artwork's calibrated footing (${id})`);
    const bytes = readFileSync(new URL(`../mods/pixel-mine/sprites/chibi/${id}/walk.png`, import.meta.url));
    assert.equal(bytes.readUInt32BE(16), 512);
    assert.equal(bytes.readUInt32BE(20), 256);
    assert.equal(bytes[24], 8);
    assert.equal(bytes[25], 6);
  }
  const installed = new URL('..', import.meta.url);
  const loaded = await loadWalkAssets(path => readFileSync(new URL(path, installed)));
  assert.deepEqual([...loaded.keys()].sort(), [...ids].sort());
});

test('missing, corrupt or truncated sheets keep their worker stationary and log once per asset', async () => {
  const root = new URL('..', import.meta.url);
  const warnings = [];
  const loaded = await loadWalkAssets(path => {
    if (path.includes('/thunder/')) throw new Error('missing');
    const bytes = readFileSync(new URL(path, root));
    if (path.includes('/amber/')) {
      bytes[45] ^= 0x80;
      return bytes;
    }
    return path.includes('/sakura/') ? bytes.subarray(0, 30) : bytes;
  }, message => warnings.push(message));
  assert.equal(loaded.size, 5);
  assert.equal(warnings.length, 3);
  const motion = engine([{ ...idle('a'), walk: loaded.get('thunder') }]);
  assert.equal(motion.moveTo('a', 8), false);
  assert.equal(motion.nextFrameDelay(), null);
});

test('optional wandering offers one destination during each eligible idle period', () => {
  const motion = new WalkController({ speed: 20, wander: true });
  const idleWorld = { space: 'mine', workers: [idle('a')], limit: 12, visible: true };
  motion.sync(idleWorld);
  assert.equal(motion.position('a').target, 12);
  motion.tick(1050);
  motion.sync(idleWorld);
  assert.equal(motion.nextFrameDelay(), null);
  motion.sync({ ...idleWorld, workers: [{ ...idle('a'), status: 'blocked' }] });
  motion.sync(idleWorld);
  assert.equal(motion.position('a').target, -12);
});

test('repeat wandering rests, survives a theme redraw, and alternates facing', () => {
  const motion = new WalkController({ speed: 28, wander: true, repeat: true });
  const world = { space: 'mine', workers: [idle('a')], limit: 6, visible: true };
  motion.sync({ ...world, now: 0 });
  assert.equal(motion.position('a').facing, 'right');
  motion.tick(230);
  assert.equal(walkPose(walk, 'right', motion.position('a').phase).index, 1);
  motion.sync({ ...world, now: 230, theme: 'another theme' });
  assert.equal(motion.position('a').elapsed, 230);
  motion.tick(260);
  assert.equal(motion.nextFrameDelay(), null);
  motion.sync({ ...world, now: 1000 });
  assert.equal(motion.position('a').state, 'idle');
  motion.sync({ ...world, now: 7000 });
  assert.equal(motion.position('a').facing, 'left');
  assert.equal(motion.nextFrameDelay(), 50);
  motion.close();
  assert.equal(motion.nextFrameDelay(), null);
});

test('Walk manifests use per-direction rows, timing, and optional shared facing', () => {
  const spec = walkSpec('a', { a: walk });
  assert.deepEqual(walkPose(spec, 'left', 375), { sheet: 'walk.png', row: 1, index: 3, columns: 4, rows: 2, footOffset: 3 });
  assert.equal(walkPose(spec, 'right', 500).index, 0);
  assert.equal(walkPose({ ...spec, left: undefined }, 'left', 125).row, 0);
});

test('the Mine shares one pending wake across visual controllers and suspends it when hidden', async t => {
  const host = 'agents spaces panes terminals machines run theme props settings openOverlay closeOverlay layout keys appHome checking exec readTextFile writeTextFile shared setShared';
  const modules = {
    'gpui-kit': 'export class View {} export const div = null, image = null;',
    'gpui-base': 'export const v_flex = null, h_flex = null, Popup = null, ScrollHandle = null;',
    herdr: host.split(' ').map(name => `export const ${name} = () => true;`).join(' '),
  };
  const hook = registerHooks({
    resolve(specifier, context, nextResolve) {
      return Object.hasOwn(modules, specifier)
        ? { url: 'data:text/javascript,' + encodeURIComponent(modules[specifier]), shortCircuit: true }
        : nextResolve(specifier, context);
    },
  });
  let Mine;
  try { ({ default: Mine } = await import('../mods/pixel-mine/main.js')); }
  finally { hook.deregister(); }

  const mine = Object.create(Mine.prototype);
  t.mock.method(Date, 'now', () => 100);
  mine.animation = { nextFrameDelay: () => 350, durations: { idle: 350 } };
  mine.worldMovement = engine();
  let visible = true;
  mine.windowIsActive = () => visible;
  mine.worldIsVisible = () => visible;
  const pending = new Map();
  const cx = { timer: { after(delay) {
    const handle = { cancel: () => pending.delete(handle) };
    pending.set(handle, delay);
    return handle;
  } } };
  mine.scheduleAnimation(cx);
  assert.deepEqual([...pending.values()], [350]);
  mine.worldMovement.moveTo('a', 10);
  mine.scheduleAnimation(cx);
  mine.scheduleAnimation(cx);
  assert.deepEqual([...pending.values()], [50]);
  let effectDelay = 45;
  mine.skillVFX = { nextFrameDelay: () => effectDelay, clear: () => { effectDelay = null; }, close: () => { effectDelay = null; } };
  mine.scheduleAnimation(cx);
  mine.scheduleAnimation(cx);
  assert.deepEqual([...pending.values()], [45]);
  let environmentDelay = 31;
  let released = false;
  mine.environment = { nextFrameDelay: () => environmentDelay, cancelBlossom: () => { environmentDelay = null; },
    close: () => { environmentDelay = null; } };
  mine.objectFocus = new Map([['lantern', { release: () => { released = true; } }]]);
  mine.scheduleAnimation(cx);
  mine.scheduleAnimation(cx);
  assert.deepEqual([...pending.values()], [31]);
  let visitDelay = 29;
  mine.environmentVisit = { nextFrameDelay: () => visitDelay, suspend: () => { visitDelay = null; },
    close: () => { visitDelay = null; } };
  mine.scheduleAnimation(cx);
  mine.scheduleAnimation(cx);
  assert.deepEqual([...pending.values()], [29]);
  let socialDelay = 27;
  mine.viewMode = 'world';
  mine.interactions = { isActive: () => false, nextWorldFrameDelay: () => socialDelay, reset: () => { socialDelay = null; } };
  mine.scheduleAnimation(cx);
  mine.scheduleAnimation(cx);
  assert.deepEqual([...pending.values()], [27]);

  // The ambient deadline competes with the existing one-shot wake, even when
  // the setting was changed by a callback outside the Mine view.
  mine.ambient = { enabled: true, visible: true,
    shouldRun() { return this.enabled && this.visible; },
    setEnabled(enabled) { this.enabled = enabled; return true; },
    setVisible(active) { const changed = active !== this.visible; this.visible = active; return changed; },
    tick(dt) { assert.equal(dt, 95); return true; },
    reset() {},
  };
  mine.setAmbientEnabled(false, { notify() {} });
  mine.setAmbientEnabled(true, { notify() {} });
  mine.ambientTime = 30;
  mine.scheduleAnimation(cx);
  assert.deepEqual([...pending.values()], [25]);
  mine.worldMotionTime = 100;
  assert.equal(mine.movementDelay(149), 1);
  assert.equal(mine.movementDelay(150), 0);
  assert.equal(mine.tickAmbient(125), true);
  assert.equal(mine.ambientTime, 125);
  visible = false;
  mine.scheduleAnimation(cx);
  assert.equal(pending.size, 0);
  assert.equal(mine.ambient.visible, false);

  visible = true;
  socialDelay = null;
  mine.scheduleAnimation(cx);
  assert.deepEqual([...pending.values()], [95]);
  await mine.close();
  assert.equal(pending.size, 0);
  assert.equal(mine.worldMovement.nextFrameDelay(), null);
  assert.equal(effectDelay, null);
  assert.equal(environmentDelay, null);
  assert.equal(visitDelay, null);
  assert.equal(socialDelay, null);
  assert.equal(released, true);
});

test('early visual wakes do not force movement redraws before the 50ms step deadline', async t => {
  const host = 'agents spaces panes terminals machines run theme props settings openOverlay closeOverlay layout keys appHome checking exec readTextFile writeTextFile shared setShared';
  const modules = {
    'gpui-kit': 'export class View {} export const div = null, image = null;',
    'gpui-base': 'export const v_flex = null, h_flex = null, Popup = null, ScrollHandle = null;',
    herdr: host.split(' ').map(name => `export const ${name} = () => true;`).join(' '),
  };
  const hook = registerHooks({
    resolve(specifier, context, nextResolve) {
      return Object.hasOwn(modules, specifier)
        ? { url: 'data:text/javascript,' + encodeURIComponent(modules[specifier]), shortCircuit: true }
        : nextResolve(specifier, context);
    },
  });
  let Mine;
  try { ({ default: Mine } = await import('../mods/pixel-mine/main.js')); }
  finally { hook.deregister(); }

  let now = 100;
  t.mock.method(Date, 'now', () => now);
  const mine = Object.create(Mine.prototype);
  mine.viewMode = 'world';
  mine.windowIsActive = () => true;
  mine.worldIsVisible = () => true;
  mine.animationTime = 100;
  mine.animation = { durations: { idle: 500, happy: 200 }, nextFrameDelay: () => null, tick: () => false };
  mine.worldMovement = engine();
  mine.worldMovement.moveTo('a', 10);
  mine.worldMotionTime = 100;
  mine.ambientTime = 30;
  mine.ambient = {
    enabled: true, visible: true,
    shouldRun() { return this.enabled && this.visible; },
    setEnabled(enabled) { this.enabled = enabled; return true; },
    setVisible(active) { const changed = active !== this.visible; this.visible = active; return changed; },
    tick: () => true,
    reset() {},
  };

  let notifications = 0;
  const pending = new Map();
  const cx = {
    notify() { notifications++; },
    timer: {
      after(delay, callback) {
        const handle = { cancel: () => pending.delete(handle) };
        pending.set(handle, { delay, callback });
        return handle;
      },
    },
  };

  // Re-enabling ambient from an external callback arms the 25ms ambient wake (due at 125).
  mine.setAmbientEnabled(false, { notify() {} });
  mine.setAmbientEnabled(true, { notify() {} });
  mine.ambientTime = 30;
  mine.scheduleAnimation(cx);
  assert.deepEqual([...pending.values()].map(entry => entry.delay), [25]);

  // At t=125, ambient ticks and notifies, while movement (due at 150) is NOT due yet
  // so scheduleAnimation re-arms for the remaining 25ms movement step.
  now = 125;
  const [[firstHandle, firstEntry]] = [...pending.entries()];
  pending.delete(firstHandle);
  firstEntry.callback(cx);
  assert.equal(notifications, 1);
  assert.equal(mine.ambientTime, 125);
  assert.equal(mine.movementDelay(125), 25);
  assert.deepEqual([...pending.values()].map(entry => entry.delay), [25]);

  // At t=150, movementDelay(150) === 0 (motionDue), so it notifies and leaves re-arming to render.
  now = 150;
  const [[secondHandle, secondEntry]] = [...pending.entries()];
  pending.delete(secondHandle);
  secondEntry.callback(cx);
  assert.equal(notifications, 2);
  assert.equal(pending.size, 0);
  await mine.close();
});

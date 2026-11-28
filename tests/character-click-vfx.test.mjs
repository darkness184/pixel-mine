import assert from 'node:assert/strict';
import test from 'node:test';
import { CharacterClickVFX, CharacterClickPress, CLICK_EFFECTS, projectClickPixels } from '../mods/pixel-mine/character-click-vfx.js';

const workers = new Map([['p1', { character: { id: 'thunder' } }]]);
const scope = { space: 'a', visible: true, enabled: true, workers };
const ready = () => {
  const vfx = new CharacterClickVFX();
  vfx.sync(scope);
  return vfx;
};

test('all eight character reactions have distinct bounded pixel shapes and short lifetimes', () => {
  const ids = ['thunder', 'golden', 'amber', 'lavender', 'sakura', 'nao-star', 'luna-moon', 'prism-hanfu'];
  assert.deepEqual(Object.keys(CLICK_EFFECTS), ids);
  const fingerprints = new Set();
  for (const id of ids) {
    const fx = CLICK_EFFECTS[id];
    assert.ok(fx.duration >= 450 && fx.duration <= 700);
    assert.ok(fx.particles.length >= 4 && fx.particles.length <= 8);
    const vfx = ready();
    assert.ok(vfx.trigger('p1', id, 100));
    const pixels = projectClickPixels(vfx.sample('p1', 175), { screenX: 100, screenY: 120 }, 62);
    assert.ok(pixels.length > 4 && pixels.length <= 36);
    fingerprints.add(JSON.stringify(pixels));
  }
  assert.equal(fingerprints.size, 8);
});

test('a press must stay within the drag threshold and end on the same character', () => {
  const press = new CharacterClickPress();
  assert.equal(press.confirm('a'), false);
  assert.equal(press.confirm(undefined), false);
  press.begin('a', { x: 20, y: 20 });
  press.move({ x: 22, y: 21 });
  assert.equal(press.confirm('a'), true);
  assert.equal(press.confirm('a'), false);
  press.begin('a', { x: 20, y: 20 });
  press.move({ x: 24, y: 20 });
  press.move({ x: 20, y: 20 });
  assert.equal(press.confirm('a'), false);
  press.begin('a', { x: 12, y: 24 });
  assert.equal(press.confirm('b'), false);
  press.begin('a', { x: 12, y: 24 });
  press.cancel();
  assert.equal(press.confirm('a'), false);
});

test('cooldown replaces effects at most once per character and expiration stops wakes', () => {
  const fx = ready();
  assert.ok(fx.trigger('p1', 'thunder', 100));
  assert.equal(fx.trigger('p1', 'thunder', 499), false);
  assert.ok(fx.trigger('p1', 'thunder', 500));
  assert.equal(fx.active.size, 1);
  assert.equal(fx.nextFrameDelay(510), 42);
  assert.equal(fx.tick(1200), true);
  assert.equal(fx.nextFrameDelay(1200), null);
  assert.equal(fx.sample('p1', 1200), undefined);
  assert.equal(fx.tick(1300), false);
});

test('effects are independent of workplace travel, work, social and cooperative activity', () => {
  for (const state of [
    { status: 'working', workplace: 'travel' },
    { status: 'working', workplace: 'station' },
    { status: 'blocked' },
    { status: 'error' },
    { status: 'idle', social: { eventId: 'greeting' } },
    { status: 'idle', activity: { eventId: 'tea', cooperative: true } },
  ]) {
    const worker = { ...state, character: { id: 'thunder' }, x: 208, y: 386 };
    const original = structuredClone(worker);
    const fx = ready();
    fx.sync({ ...scope, workers: new Map([['p1', worker]]) });
    fx.trigger('p1', 'thunder', 0);
    fx.tick(160);
    assert.ok(fx.sample('p1', 160));
    assert.deepEqual(worker, original);
  }
});

test('projection follows the current foot point and scales with the current portrait', () => {
  const fx = ready();
  fx.trigger('p1', 'thunder', 0);
  const sample = fx.sample('p1', 160);
  const a = projectClickPixels(sample, { screenX: 200, screenY: 170 }, 62);
  const b = projectClickPixels(sample, { screenX: 250, screenY: 140 }, 62);
  const c = projectClickPixels(sample, { screenX: 400, screenY: 340 }, 124);
  assert.equal(a.length, b.length);
  for (let i = 0; i < a.length; i++) {
    assert.equal(b[i].x - a[i].x, 50);
    assert.equal(b[i].y - a[i].y, -30);
    assert.ok(Math.abs(c[i].x - a[i].x * 2) <= 1);
    assert.ok(Math.abs(c[i].y - a[i].y * 2) <= 1);
  }
});

test('worker removal, space switches, reduced motion, preferences and teardown clear effects', () => {
  for (const patch of [{ workers: new Map() }, { space: 'b' }, { reducedMotion: true },
    { visible: false }, { enabled: false }]) {
    const fx = ready();
    fx.trigger('p1', 'thunder', 0);
    fx.sync({ ...scope, ...patch });
    assert.equal(fx.active.size, 0);
    if ('visible' in patch || 'enabled' in patch || 'reducedMotion' in patch) {
      assert.equal(fx.trigger('p1', 'thunder', 800), false);
    }
  }
  const fx = ready();
  fx.trigger('p1', 'thunder', 0);
  fx.close();
  assert.equal(fx.nextFrameDelay(1), null);
  assert.equal(fx.trigger('p1', 'thunder', 1000), false);
});

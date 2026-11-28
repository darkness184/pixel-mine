import assert from 'node:assert/strict';
import test from 'node:test';
import { registerHooks } from 'node:module';
import { ENVIRONMENT_OBJECTS, EnvironmentController, WORLD_SHELF_HEIGHT } from '../mods/pixel-mine/environment.js';

function world(controller, values) {
  controller.sync({ space: 'mine', sakura: true, visible: true, reducedMotion: false, ...values });
  return controller;
}

test('Sakura World registers two separate targets in the existing shelf', () => {
  const env = world(new EnvironmentController());
  assert.deepEqual(env.objects.map(object => object.id), ['lantern', 'sakura-tree']);
  assert.equal(env.isLit('lantern'), true);
  for (const width of [350, 395, 450]) {
    const [lamp, tree] = env.objects.map(({ bounds: [x, y, w, h] }) => [
      x * width / 100, y * 68 / 100, (x + w) * width / 100, (y + h) * 68 / 100,
    ]);
    assert.ok(tree[2] < lamp[0] && lamp[2] <= width);
    assert.ok([lamp, tree].every(box => box[0] >= 0 && box[1] >= 0 && box[3] <= 68));
  }
});

test('lantern has immediate on and off states without requesting an animation wake', () => {
  const env = world(new EnvironmentController());
  assert.equal(env.activate('lantern', 0), true);
  assert.equal(env.isLit('lantern'), false);
  assert.equal(env.nextFrameDelay(0), null);
  assert.equal(env.activate('lantern', 1), true);
  assert.equal(env.isLit('lantern'), true);
  assert.equal(env.activate('missing', 2), false);
});

test('one Sakura shower moves within the tree box, expires, and cannot stack', () => {
  const env = world(new EnvironmentController());
  const { duration, cooldown, count } = ENVIRONMENT_OBJECTS[1].animation;
  assert.equal(env.activate('sakura-tree', 0), true);
  assert.equal(env.nextFrameDelay(0), 64);
  const start = env.particles('sakura-tree', 240);
  const end = env.particles('sakura-tree', 650);
  assert.notDeepEqual(end, start);
  assert.equal(end.length, count);
  for (const p of [...start, ...end]) {
    assert.ok(p.x >= 0 && p.x < 95 && p.y >= 0 && p.y < 90);
    assert.ok(p.opacity > 0 && p.opacity <= 1);
  }
  assert.equal(env.activate('sakura-tree', 560), false);
  assert.equal(env.tick(duration), true);
  assert.equal(env.tick(duration + 1), false);
  assert.deepEqual(env.particles('sakura-tree', duration), []);
  assert.equal(env.nextFrameDelay(duration), null);
  assert.equal(env.activate('sakura-tree', duration + 75), false);
  assert.equal(env.activate('sakura-tree', duration + cooldown), true);
});

for (const [label, options] of [
  ['Cards or inactive window', { visible: false }],
  ['non-Sakura theme', { sakura: false }],
  ['Space change', { space: 'new' }],
  ['reduced motion', { reducedMotion: true }],
]) {
  test(label + ' clears blossoms and returning does not replay them', () => {
    const env = world(new EnvironmentController());
    env.activate('sakura-tree', 0);
    world(env, options);
    assert.deepEqual(env.particles('sakura-tree', 120), []);
    assert.equal(env.nextFrameDelay(120), null);
    if (options.visible === false || options.sakura === false) {
      assert.equal(env.activate('sakura-tree', 120), false);
      assert.equal(env.activate('lantern', 120), false);
    }
    if (options.sakura === false) assert.deepEqual(env.objects, []);
    world(env);
    assert.deepEqual(env.particles('sakura-tree', 180), []);
  });
}

test('reduced motion allows a static lantern and teardown disables all input', () => {
  const env = world(new EnvironmentController(), { reducedMotion: true });
  assert.equal(env.activate('sakura-tree', 0), false);
  assert.equal(env.activate('lantern', 0), true);
  env.close();
  world(env);
  assert.deepEqual(env.objects, []);
  assert.equal(env.activate('lantern', 1), false);
  assert.equal(env.nextFrameDelay(1), null);
});

test('a bounded native tab stop shares one click handler for pointer and keyboard activation', async () => {
  const mock = `export function div() {
    const methods = {};
    return new Proxy(methods, { get(target, key, element) {
      if (key === 'methods') return methods;
      return (...args) => { target[key] = args; return element; };
    } });
  }`;
  const hook = registerHooks({
    resolve(specifier, context, nextResolve) {
      return specifier === 'gpui-kit'
        ? { url: 'data:text/javascript,' + encodeURIComponent(mock), shortCircuit: true }
        : nextResolve(specifier, context);
    },
  });
  let environmentObject;
  try { ({ environmentObject } = await import('../mods/pixel-mine/environment-view.js')); }
  finally { hook.deregister(); }
  const calls = [];
  const cx = {};
  const focus = { focus: () => calls.push('focused') };
  const props = { lit: true, petals: [], focus, width: 450, activate: (id) => calls.push(id) };
  const lamp = environmentObject(ENVIRONMENT_OBJECTS[0], props, { accent: '#B77BEE' }).methods;
  assert.deepEqual([lamp.left[0], lamp.w[0]], ['45%', '13%']);
  assert.equal(lamp.top[0] + lamp.h[0], WORLD_SHELF_HEIGHT - 2);
  assert.deepEqual(lamp.tab_stop, [true]);
  assert.equal(lamp.on_key_down, undefined);
  lamp.on_click[0]({}, cx);
  assert.deepEqual(calls, ['focused', 'lantern']);
  const inactive = environmentObject(ENVIRONMENT_OBJECTS[0], { ...props, focus: null }, {}).methods;
  assert.equal(inactive.on_click, undefined);
  assert.equal(inactive.on_key_down, undefined);
});

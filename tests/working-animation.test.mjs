import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
const hook = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'gpui-kit') {
      return { url: 'data:text/javascript,export const div = () => null; export const image = () => null;', shortCircuit: true };
    }
    if (specifier === 'herdr') {
      return { url: 'data:text/javascript,export const shared = () => null; export const setShared = () => null;', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
const { AnimController } = await import('../mods/pixel-mine/chibi-anim.js');
const { spriteFrame } = await import('../mods/pixel-mine/chibi-sprites.js');
hook.deregister();
import { initialClock, transition } from '../mods/pixel-mine/timer.js';

function focus() {
  return transition(initialClock(), 'start', 0);
}

test('real Working plays one skill burst, then stays in the work loop through refreshes', () => {
  const anim = new AnimController({ frameDurations: { skill: 150, work: 240 } });
  anim.applyStatus('thunder', 'idle');
  anim.applyStatus('thunder', 'working');
  assert.equal(anim.stateFor('thunder'), 'skill');
  for (let refresh = 0; refresh < 10 && anim.stateFor('thunder') === 'skill'; refresh++) {
    anim.tick(150);
    anim.applyStatus('thunder', 'working');
  }
  assert.equal(anim.stateFor('thunder'), 'work');

  for (let refresh = 0; refresh < 40; refresh++) {
    anim.applyStatus('thunder', 'working');
    anim.tick(240);
  }
  assert.equal(anim.stateFor('thunder'), 'work');
  assert.equal(anim.frameFor('thunder'), 0);
});

test('Thunder uses dedicated calm work and one-shot skill sheets', () => {
  assert.equal(spriteFrame('thunder', 'work', 0).animation, 'work_loop');
  assert.equal(spriteFrame('thunder', 'skill', 0).animation, 'skill_burst');
});

test('all seven characters have a dedicated work loop', () => {
  for (const id of ['thunder', 'golden', 'amber', 'lavender', 'sakura', 'nao-star', 'luna-moon']) {
    assert.equal(spriteFrame(id, 'work', 0).animation, 'work_loop');
  }
});

test('Completed interrupts work, plays Happy once, then resolves to Idle', () => {
  const anim = new AnimController({ frameDurations: { skill: 100, work: 200, happy: 90 } });
  anim.applyStatus('worker', 'working');
  anim.tick(400);
  assert.equal(anim.stateFor('worker'), 'work');
  anim.applyStatus('worker', 'done');
  anim.applyStatus('worker', 'idle');
  assert.equal(anim.stateFor('worker'), 'happy');
  anim.tick(360);
  assert.equal(anim.stateFor('worker'), 'idle');
});

test('Blocked interrupts an in-flight skill and remains the resolved state', () => {
  const anim = new AnimController();
  anim.applyStatus('worker', 'idle');
  anim.applyStatus('worker', 'working');
  anim.tick(180);
  anim.applyStatus('worker', 'blocked');
  assert.equal(anim.stateFor('worker'), 'blocked');
  anim.tick(1000);
  assert.equal(anim.stateFor('worker'), 'blocked');
});


test('closing a pane during a skill removes it without affecting another worker', () => {
  const anim = new AnimController();
  anim.applyStatus('closed', 'idle');
  anim.applyStatus('live', 'idle');
  anim.applyStatus('closed', 'working');
  anim.applyStatus('live', 'working');
  anim.tick(300);
  anim.retain(new Set(['live']));
  assert.equal(anim.stateFor('closed'), 'idle');
  assert.equal(anim.stateFor('live'), 'skill');
});

test('Pomodoro Focus animates idle workers with the work loop and no skill burst', () => {
  const anim = new AnimController();
  anim.applyStatus('idle', 'idle');
  anim.applyPomodoro(focus(), 0);
  assert.equal(anim.stateFor('idle'), 'work');
});

test('a worker first observed mid-task goes directly to the work loop', () => {
  const anim = new AnimController();
  anim.applyStatus('worker', 'working');
  assert.equal(anim.stateFor('worker'), 'work');
});

test('independent work phases survive visibility and theme remounts', () => {
  let anim = new AnimController({ frameDurations: { skill: 300, work: 240 } });
  anim.applyStatus('a', 'idle');
  anim.applyStatus('a', 'working');
  anim.tick(1220);
  anim.applyStatus('b', 'idle');
  anim.applyStatus('b', 'working');
  anim.tick(180);
  anim.setVisible(new Set(['a']));
  const before = anim.frameFor('a');
  anim.tick(240);
  assert.notEqual(anim.frameFor('a'), before);
  assert.equal(anim.stateFor('b'), 'skill');

  anim = new AnimController({ snapshot: JSON.parse(JSON.stringify(anim.snapshot())) });
  anim.applyStatus('a', 'working');
  assert.equal(anim.stateFor('a'), 'work');
  assert.equal(anim.stateFor('b'), 'skill');
});

test('rapid agent state changes preserve the newest state priority', () => {
  const anim = new AnimController();
  anim.applyStatus('worker', 'working');
  anim.applyStatus('worker', 'blocked');
  anim.applyStatus('worker', 'working');
  assert.equal(anim.stateFor('worker'), 'work');
  anim.applyStatus('worker', 'error');
  assert.equal(anim.stateFor('worker'), 'error');
});

test('restoring an older active loop does not replay a skill burst', () => {
  const anim = new AnimController({ snapshot: { characters: [['worker', {
    state: 'skill', status: 'skill', skillLoop: true, frame: 2, elapsed: 100,
  }]] } });
  anim.applyStatus('worker', 'working');
  assert.equal(anim.stateFor('worker'), 'work');
});

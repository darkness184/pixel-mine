import assert from 'node:assert/strict';
import test from 'node:test';
import { AnimController } from '../mods/pixel-mine/chibi-anim.js';
import { initialClock, pomodoroMode, readClock, transition } from '../mods/pixel-mine/timer.js';

function focus() {
  return transition(initialClock(), 'start', 0);
}

test('starting Focus animates idle workers without changing their agent status', () => {
  const anim = new AnimController();
  for (const id of ['a', 'b']) anim.applyStatus(id, 'idle');
  anim.applyPomodoro(focus(), 0);
  assert.equal(anim.stateFor('a'), 'work');
  assert.equal(anim.stateFor('b'), 'work');
  assert.equal(anim.characters.get('a').status, 'idle');
  anim.tick(720);
  assert.equal(anim.stateFor('a'), 'work');
});

test('real work and blocked animations are uninterrupted when Focus starts', () => {
  const anim = new AnimController();
  anim.applyStatus('worker', 'idle');
  anim.applyStatus('worker', 'working');
  anim.applyStatus('waiting', 'blocked');
  anim.tick(260);
  anim.applyPomodoro(focus(), 260);
  assert.equal(anim.stateFor('worker'), 'skill');
  assert.equal(anim.frameFor('worker'), 1);
  assert.equal(anim.stateFor('waiting'), 'blocked');
  assert.equal(anim.frameFor('waiting'), 1);
});

test('pause, resume and reset resolve to the appropriate portrait without touching ore', () => {
  const anim = new AnimController();
  anim.applyStatus('worker', 'idle');
  let clock = focus();
  anim.applyPomodoro(clock, 0);
  clock = transition(clock, 'pause', 500);
  assert.equal(pomodoroMode(clock), 'paused');
  anim.applyPomodoro(clock, 500);
  assert.equal(anim.stateFor('worker'), 'idle');
  clock = transition(clock, 'resume', 700);
  anim.applyPomodoro(clock, 700);
  assert.equal(anim.stateFor('worker'), 'work');
  clock = transition(clock, 'reset', 800);
  anim.applyPomodoro(clock, 800);
  assert.equal(anim.stateFor('worker'), 'idle');
  assert.equal(clock.ore, 0);
});

test('Focus expiry celebrates idle workers once, preserves real work, and awards one ore', () => {
  const anim = new AnimController();
  anim.applyStatus('idle', 'idle');
  anim.applyStatus('busy', 'idle');
  anim.applyStatus('busy', 'working');
  const clock = focus();
  anim.applyPomodoro(clock, 0);
  const expired = transition(clock, 'tick', clock.deadline);
  assert.equal(pomodoroMode(expired), 'completed');
  assert.equal(expired.ore, 1);
  anim.applyPomodoro(expired, clock.deadline);
  assert.equal(anim.stateFor('idle'), 'happy');
  assert.equal(anim.stateFor('busy'), 'skill');
  anim.tick(320);
  const retried = transition(expired, 'tick', clock.deadline + 320);
  assert.equal(retried, expired);
  anim.applyPomodoro(retried, clock.deadline + 320);
  assert.equal(anim.frameFor('idle'), 2);
  anim.tick(320);
  anim.applyPomodoro(retried, clock.deadline + 640);
  assert.equal(anim.stateFor('idle'), 'idle');
  assert.equal(retried.ore, 1);
});

for (const [ore, mode] of [[0, 'short_break'], [3, 'long_break']]) {
  test(`entering ${mode} keeps real work active and restores idle after the celebration`, () => {
    const anim = new AnimController();
    anim.applyStatus('idle', 'idle');
    anim.applyStatus('working', 'working');
    const clock = { ...focus(), ore };
    const expired = transition(clock, 'tick', clock.deadline);
    anim.applyPomodoro(expired, clock.deadline);
    const rest = transition(expired, 'start', clock.deadline + 1);
    assert.equal(pomodoroMode(rest), mode);
    anim.applyPomodoro(rest, clock.deadline + 1);
    assert.equal(anim.stateFor('idle'), 'happy');
    anim.tick(640);
    assert.equal(anim.stateFor('idle'), 'idle');
    assert.equal(anim.stateFor('working'), 'work');
    assert.equal(rest.ore, ore + 1);
  });
}

test('an agent starting work during Focus keeps its skill frame when the clock pauses', () => {
  const anim = new AnimController();
  anim.applyStatus('worker', 'idle');
  const clock = focus();
  anim.applyPomodoro(clock, 0);
  anim.tick(180);
  anim.applyStatus('worker', 'working');
  assert.equal(anim.frameFor('worker'), 0);
  anim.applyPomodoro(transition(clock, 'pause', 180), 180);
  assert.equal(anim.stateFor('worker'), 'skill');
  assert.equal(anim.frameFor('worker'), 0);
});

test('agent completion during Focus takes priority and returns to the work loop', () => {
  const anim = new AnimController();
  anim.applyStatus('worker', 'working');
  anim.applyPomodoro(focus(), 0);
  anim.applyStatus('worker', 'done');
  anim.applyStatus('worker', 'idle');
  assert.equal(anim.stateFor('worker'), 'happy');
  anim.tick(640);
  assert.equal(anim.stateFor('worker'), 'work');
});

test('space switching preserves independent phases and does not move or replay a celebration', () => {
  const anim = new AnimController();
  for (const id of ['a', 'b']) anim.applyStatus(id, 'idle');
  anim.setVisible(new Set(['a']));
  const clock = focus();
  anim.applyPomodoro(clock, 0);
  anim.tick(300);
  anim.setVisible(new Set(['b']));
  anim.applyPomodoro(clock, 300);
  assert.equal(anim.frameFor('a'), 1);
  assert.equal(anim.frameFor('b'), 0);
  const expired = transition(clock, 'tick', clock.deadline);
  anim.applyPomodoro(expired, clock.deadline);
  assert.equal(anim.stateFor('b'), 'happy');
  anim.setVisible(new Set(['a']));
  anim.applyPomodoro(expired, clock.deadline + 10);
  assert.equal(anim.stateFor('a'), 'idle');
});

test('a restored view preserves Focus progress and never restarts a consumed celebration', () => {
  let anim = new AnimController();
  const clock = focus();
  anim.applyStatus('worker', 'idle');
  anim.applyPomodoro(clock, 0);
  anim.tick(360);
  anim = new AnimController({ snapshot: JSON.parse(JSON.stringify(anim.snapshot())) });
  anim.applyPomodoro(clock, 360);
  assert.equal(anim.frameFor('worker'), 1);
  const expired = transition(clock, 'tick', clock.deadline);
  anim.applyPomodoro(expired, clock.deadline);
  anim.tick(320);
  anim = new AnimController({ snapshot: JSON.parse(JSON.stringify(anim.snapshot())) });
  anim.applyPomodoro(expired, clock.deadline + 320);
  assert.equal(anim.frameFor('worker'), 2);
  anim.tick(320);
  anim.applyPomodoro(expired, clock.deadline + 640);
  assert.equal(anim.stateFor('worker'), 'idle');
  assert.equal(expired.ore, 1);
});

test('rapid real state changes override Pomodoro and closed panes drop their reaction', () => {
  const anim = new AnimController();
  const clock = focus();
  anim.applyStatus('worker', 'idle');
  const expired = transition(clock, 'tick', clock.deadline);
  anim.applyPomodoro(expired, clock.deadline);
  anim.applyStatus('worker', 'blocked');
  assert.equal(anim.stateFor('worker'), 'blocked');
  anim.applyStatus('worker', 'error');
  assert.equal(anim.stateFor('worker'), 'error');
  anim.applyStatus('worker', 'working');
  assert.equal(anim.stateFor('worker'), 'work');
  anim.retain(new Set());
  anim.applyPomodoro(expired, clock.deadline + 200);
  assert.equal(anim.characters.size, 0);
  assert.equal(anim.nextFrameDelay(), null);
});

test('reopening after an old completion preserves ore and skips the stale reaction', () => {
  const clock = focus();
  const expired = transition(clock, 'tick', clock.deadline);
  const restored = readClock(JSON.stringify(expired));
  const anim = new AnimController();
  anim.applyStatus('worker', 'idle');
  anim.applyPomodoro(restored, clock.deadline + 1500);
  assert.equal(anim.stateFor('worker'), 'idle');
  assert.equal(restored.ore, 1);
  assert.equal(transition(restored, 'tick', clock.deadline + 1600), restored);
});

test('reduced motion does not play a Focus completion reaction', () => {
  const anim = new AnimController({ reducedMotion: true });
  const clock = focus();
  anim.applyStatus('worker', 'idle');
  anim.applyPomodoro(clock, 0);
  anim.applyPomodoro(transition(clock, 'tick', clock.deadline), clock.deadline);
  assert.equal(anim.stateFor('worker'), 'idle');
  assert.equal(anim.nextFrameDelay(), null);
});

import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

const hook = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'gpui-kit') {
      return { url: 'data:text/javascript,export function div(){return {child(){return this},children(){return this},absolute(){return this},inset_0(){return this},overflow_hidden(){return this},bg(){return this},opacity(){return this},rounded(){return this},rounded_full(){return this},left(){return this},top(){return this},w(){return this},h(){return this}}} export function image(){return {size_full(){return {opacity(){return this}}}}}', shortCircuit: true };
    }
    if (specifier === 'herdr') {
      return { url: 'data:text/javascript,export const shared=()=>null;export const setShared=()=>null;export const theme=()=>({});', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
const { AmbientController, isSakuraTheme } = await import('../mods/pixel-mine/ambient.js');
const { AnimController } = await import('../mods/pixel-mine/chibi-anim.js');
const { initialClock, transition } = await import('../mods/pixel-mine/timer.js');
hook.deregister();

const sakuraTheme = { chrome: '#171326', accent: '#B77BEE' };
const classicTheme = { chrome: '#1e1e2e', accent: '#89b4fa' };

test('ambient controller initialization', () => {
  const a = new AmbientController({ seed: 42, enabled: true, isSakura: true });
  assert.ok(a.enabled);
  assert.ok(a.shouldRun());
  assert.ok(a.petalCount() >= 6 && a.petalCount() <= 12);
  const b = new AmbientController({ seed: 1, enabled: true, isSakura: false });
  assert.equal(b.petalCount(), 0);
  assert.equal(b.shouldRun(), false);
  const c = new AmbientController({ seed: 2, enabled: true, isSakura: true, reducedMotion: true });
  assert.equal(c.petalCount(), 0);
  assert.equal(c.shouldRun(), false);
});

test('particle count boundaries', () => {
  const a = new AmbientController({ seed: 99, enabled: true, isSakura: true });
  const initial = a.petalCount();
  assert.ok(initial >= 6 && initial <= 12);
  // drive far: counts stay bounded
  for (let i = 0; i < 200; i++) a.tick(95);
  assert.ok(a.petalCount() >= 6 && a.petalCount() <= 12);
  assert.ok(a.sparkleCount() <= 3);
});

test('particle movement and expiration', () => {
  const a = new AmbientController({ seed: 7, enabled: true, isSakura: true });
  const firstY = a.petals[0].y;
  a.tick(95);
  assert.notEqual(a.petals[0].y, firstY);
  // push one petal near bottom to test recycling
  a.petals[0].y = 107;
  a.tick(95);
  assert.ok(a.petals[0].y < 10, 'recycled to top');
  // sparkle expires
  if (a.sparkles.length === 0) a.sparkles.push({ x: 50, y: 20, size: 2, color: '#fff', life: 10, maxLife: 100, twinkleSpeed: 0.01, phase: 0 });
  const countBefore = a.sparkles.length;
  a.tick(20);
  assert.ok(a.sparkles.length <= countBefore, 'sparkle expires or persists bounded');
});

test('enable/disable setting', () => {
  const a = new AmbientController({ seed: 3, enabled: true, isSakura: true });
  assert.ok(a.shouldRun());
  a.setEnabled(false);
  assert.equal(a.shouldRun(), false);
  assert.equal(a.petalCount(), 0);
  a.setEnabled(true);
  assert.ok(a.shouldRun());
  assert.ok(a.petalCount() >= 6);
});

test('switching Sakura -> Classic -> Sakura', () => {
  const a = new AmbientController({ seed: 10, enabled: true, isSakura: true });
  assert.ok(a.petalCount() > 0);
  a.setSakura(false);
  assert.equal(a.petalCount(), 0);
  assert.equal(a.shouldRender(), false);
  a.setSakura(true);
  assert.ok(a.petalCount() > 0);
  assert.ok(a.shouldRun());
});

test('no duplicate schedulers: single controller governs run state', () => {
  const a = new AmbientController({ seed: 11, enabled: true, isSakura: true });
  assert.ok(a.shouldRun());
  a.setEnabled(false);
  assert.equal(a.shouldRun(), false);
  a.setEnabled(false);
  assert.equal(a.shouldRun(), false);
  a.setEnabled(true);
  assert.ok(a.shouldRun());
  // repeated setSakura to same value does not recreate
  assert.equal(a.setSakura(true), false);
  assert.equal(a.setEnabled(true), false);
});

test('cleanup on view teardown (reset)', () => {
  const a = new AmbientController({ seed: 12, enabled: true, isSakura: true });
  a.tick(200);
  assert.ok(a.petalCount() > 0);
  a.reset();
  assert.equal(a.petalCount(), 0);
  assert.equal(a.sparkleCount(), 0);
  assert.equal(a.time, 0);
});

test('no interference with Pomodoro', () => {
  const anim = new AnimController();
  anim.applyStatus('w', 'idle');
  const clock = transition(initialClock(), 'start', 0);
  anim.applyPomodoro(clock, 0);
  assert.equal(anim.stateFor('w'), 'work');
  const ambient = new AmbientController({ seed: 20, enabled: true, isSakura: true });
  for (let i = 0; i < 10; i++) { ambient.tick(95); anim.tick(95); }
  // Pomodoro state unchanged by ambient ticks
  assert.equal(anim.stateFor('w'), 'work');
  const expired = transition(clock, 'tick', clock.deadline);
  anim.applyPomodoro(expired, clock.deadline);
  assert.equal(anim.stateFor('w'), 'happy');
});

test('no interference with character animation', () => {
  const anim = new AnimController();
  anim.applyStatus('a', 'idle');
  anim.applyStatus('a', 'working');
  anim.applyStatus('b', 'blocked');
  const ambient = new AmbientController({ seed: 21, enabled: true, isSakura: true });
  anim.tick(90);
  ambient.tick(90);
  anim.tick(90);
  assert.equal(anim.frameFor('a'), 1);
  ambient.tick(200);
  anim.tick(200);
  // character frames still advance correctly regardless of ambient
  assert.ok([0, 1, 2, 3].includes(anim.frameFor('a')));
});

test('reduced-motion behavior when supported', () => {
  const a = new AmbientController({ seed: 5, enabled: true, isSakura: true, reducedMotion: true });
  assert.equal(a.shouldRun(), false);
  assert.equal(a.shouldRender(), false);
  assert.equal(a.tick(95), false);
  assert.equal(a.petalCount(), 0);
  a.setReducedMotion(false);
  assert.ok(a.shouldRun());
  assert.ok(a.petalCount() >= 6);
  a.setReducedMotion(true);
  assert.equal(a.shouldRun(), false);
  assert.equal(a.petalCount(), 0);
});

test('isSakuraTheme respects Sakura Night only', () => {
  assert.equal(isSakuraTheme(sakuraTheme), true);
  assert.equal(isSakuraTheme(classicTheme), false);
  assert.equal(isSakuraTheme({ chrome: '#171326' }), true);
  assert.equal(isSakuraTheme({ chrome: '#11111b' }), false);
  assert.equal(isSakuraTheme(null), false);
});

test('visibility suspends updates when hidden', () => {
  const a = new AmbientController({ seed: 30, enabled: true, isSakura: true });
  assert.ok(a.shouldRun());
  a.setVisible(false);
  assert.equal(a.shouldRun(), false);
  assert.equal(a.tick(95), false);
  a.setVisible(true);
  assert.ok(a.shouldRun());
  assert.equal(a.tick(95), true);
});

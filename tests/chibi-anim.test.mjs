import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { PACK_ANIMATIONS, PACK_FRAME_MS, PACK_SHEET } from '../mods/pixel-mine/character-pack.js';
import { agentAnimationStatus, AnimController, STATES, statusToState } from '../mods/pixel-mine/chibi-anim.js';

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
const { ANIMS, animFor, spriteFrame } = await import('../mods/pixel-mine/chibi-sprites.js');
hook.deregister();

test('each installed atlas matches animation geometry, PACK_ANIMATIONS contract, and 8-bit RGBA header', () => {
  const runtime = new URL('../mods/pixel-mine/sprites/chibi/', import.meta.url);
  const ids = ['thunder', 'golden', 'amber', 'lavender', 'sakura', 'nao-star', 'luna-moon', 'prism-hanfu'];
  assert.deepEqual(readdirSync(runtime).sort(), [...ids].sort());
  assert.deepEqual(ANIMS, ['idle', 'work_loop', 'skill_burst', 'happy', 'blocked', 'error']);
  const stateByAnimation = { idle: 'idle', work_loop: 'work', skill_burst: 'skill',
    happy: 'happy', blocked: 'blocked', error: 'error' };

  for (const id of ids) {
    const installed = readFileSync(new URL(id + '/atlas.png', runtime));
    assert.equal(installed.readUInt32BE(16), PACK_SHEET.frameSize * PACK_SHEET.columns);
    assert.equal(installed.readUInt32BE(20), PACK_SHEET.frameSize * PACK_SHEET.rows);
    assert.equal(installed[24], 8, 'PNG must be 8-bit per channel');
    assert.equal(installed[25], 6, 'PNG must have RGB and alpha');

    for (const [name, spec] of Object.entries(PACK_ANIMATIONS)) {
      assert.equal(PACK_FRAME_MS[stateByAnimation[name]], spec.duration);
      for (const [i, index] of spec.columns.entries()) {
        const frame = spriteFrame(id, stateByAnimation[name], i);
        assert.equal(frame.id, id);
        assert.equal(frame.index, index);
        assert.equal(frame.row, spec.row);
        assert.equal(frame.frameSize, PACK_SHEET.frameSize);
        assert.equal(frame.sheet, 'atlas.png');
      }
    }
    for (const state of [...STATES, 'working', 'done', 'unknown', 'unrecognized']) {
      assert.ok(spriteFrame(id, state, -1).row < PACK_SHEET.rows);
    }
  }
  assert.equal(spriteFrame('retired-character', 'sleep', Infinity).id, 'thunder');
  assert.equal(spriteFrame('retired-character', 'sleep', Infinity).animation, 'idle');
});

test('manifest durations govern the opening burst, work, blocked, error and completion', () => {
  const anim = new AnimController({ frameDurations: PACK_FRAME_MS });
  anim.applyStatus('lavender', 'idle');
  anim.applyStatus('lavender', 'working');
  anim.tick(679);
  assert.equal(anim.stateFor('lavender'), 'skill');
  assert.equal(anim.frameFor('lavender'), 3);
  anim.tick(1);
  assert.equal(anim.stateFor('lavender'), 'work');
  anim.tick(250);
  assert.equal(anim.frameFor('lavender'), 1);
  anim.applyStatus('lavender', 'blocked');
  anim.tick(1200);
  assert.equal(anim.stateFor('lavender'), 'blocked');
  assert.equal(anim.frameFor('lavender'), 0);
  anim.applyStatus('lavender', 'error');
  anim.tick(1519);
  assert.equal(anim.stateFor('lavender'), 'error');
  anim.tick(1);
  assert.equal(anim.stateFor('lavender'), 'idle');
  anim.applyStatus('lavender', 'done');
  anim.tick(800);
  assert.equal(anim.stateFor('lavender'), 'idle');
});

test('maps Herdr statuses to states and falls back to thinking', () => {
  const statuses = ['working', 'blocked', 'done', 'error', 'idle', 'unknown', 'unrecognized', 'constructor', undefined];
  assert.deepEqual(statuses.map(statusToState), [
    'working', 'blocked', 'happy', 'error', 'idle', 'thinking', 'thinking', 'thinking', 'thinking',
  ]);
});

test('delta time advances and wraps frames independently for each worker', () => {
  const anim = new AnimController();
  anim.applyStatus('mining', 'idle');
  anim.applyStatus('mining', 'working');
  anim.applyStatus('blocked', 'blocked');
  assert.equal(anim.tick(100), false);
  assert.equal(anim.tick(80), true);
  assert.equal(anim.frameFor('mining'), 1);
  assert.equal(anim.frameFor('blocked'), 0);
  assert.equal(anim.tick(540), true);
  assert.equal(anim.stateFor('mining'), 'work');
  assert.equal(anim.frameFor('mining'), 0);
  assert.equal(anim.frameFor('blocked'), 2);
  assert.equal(anim.nextFrameDelay(), 60);
});

for (const [state, duration] of [['skill', 150], ['happy', 160], ['error', 200]]) {
  test(`${state} finishes before returning to idle or entering a queued state`, () => {
    const anim = new AnimController();
    anim.trigger('worker', state);
    anim.setState('worker', 'blocked');
    assert.equal(anim.stateFor('worker'), state);
    anim.tick(duration * 4 - 1);
    assert.equal(anim.stateFor('worker'), state);
    assert.equal(anim.frameFor('worker'), 3);
    anim.tick(1);
    assert.equal(anim.stateFor('worker'), 'idle');
    assert.equal(anim.frameFor('worker'), 0);

    anim.trigger('worker', state);
    anim.setState('worker', 'mining', { queue: true });
    anim.tick(duration * 4 - 1);
    assert.equal(anim.stateFor('worker'), state);
    anim.tick(1);
    assert.equal(anim.stateFor('worker'), 'mining');
    assert.equal(anim.frameFor('worker'), 0);
    assert.equal(anim.nextFrameDelay(), 180);
  });
}

test('Working skill finishes once and resolves to the persistent work loop', () => {
  const anim = new AnimController({ frameDurations: { skill: 150, work: 200 } });
  anim.applyStatus('worker', 'idle');
  anim.applyStatus('worker', 'working');
  assert.equal(anim.nextFrameDelay(), 150);
  anim.tick(599);
  assert.equal(anim.frameFor('worker'), 3);
  anim.tick(1);
  assert.equal(anim.stateFor('worker'), 'work');
  anim.applyStatus('worker', 'working');
  anim.tick(800);
  assert.equal(anim.stateFor('worker'), 'work');
  assert.equal(anim.frameFor('worker'), 0);
});

test('idle loops with configured duration and real work uses a one-shot then loops calmly', () => {
  const anim = new AnimController({ frameDurations: { idle: 90, skill: 75, work: 90 } });
  anim.applyStatus('worker', 'idle');
  anim.tick(360);
  assert.equal(anim.frameFor('worker'), 0);
  anim.tick(90);
  assert.equal(anim.frameFor('worker'), 1);
  anim.applyStatus('worker', 'working');
  assert.equal(anim.stateFor('worker'), 'skill');
  anim.tick(300);
  assert.equal(anim.stateFor('worker'), 'work');
  anim.applyStatus('worker', 'working');
  assert.equal(anim.frameFor('worker'), 0);
  anim.tick(90);
  assert.equal(anim.frameFor('worker'), 1);
  anim.tick(270);
  assert.equal(anim.stateFor('worker'), 'work');
  assert.equal(anim.frameFor('worker'), 0);
});

test('the crew cadence can drive idle frames without a separate animation timer', () => {
  const anim = new AnimController();
  anim.applyStatus('idle', 'idle');
  assert.equal(anim.nextFrameDelay({ includeIdle: false }), null);
  anim.tick(500);
  assert.equal(anim.frameFor('idle'), 1);
  anim.applyStatus('active', 'idle');
  anim.applyStatus('active', 'working');
  assert.equal(anim.nextFrameDelay({ includeIdle: false }), 150);
});

test('explicit terminal errors interrupt working and play once', () => {
  const anim = new AnimController();
  anim.applyStatus('worker', 'working');
  anim.tick(180);
  anim.applyStatus('worker', agentAnimationStatus('blocked', 'error'));
  assert.equal(anim.stateFor('worker'), 'error');
  anim.tick(799);
  assert.equal(anim.frameFor('worker'), 3);
  anim.tick(1);
  anim.applyStatus('worker', 'error');
  assert.equal(anim.stateFor('worker'), 'idle');
});

test('blocked and working status override a celebration in rapid transitions', () => {
  const anim = new AnimController();
  anim.applyStatus('worker', 'working');
  anim.applyStatus('worker', 'blocked');
  assert.equal(anim.stateFor('worker'), 'blocked');
  anim.applyStatus('worker', agentAnimationStatus('idle', 'done'));
  anim.applyStatus('worker', 'idle');
  assert.equal(anim.stateFor('worker'), 'happy');
  anim.applyStatus('worker', agentAnimationStatus('working', 'done'));
  assert.equal(anim.stateFor('worker'), 'skill');
  anim.applyStatus('worker', 'done');
  anim.applyStatus('worker', agentAnimationStatus('blocked', 'done'));
  assert.equal(anim.stateFor('worker'), 'blocked');
  anim.tick(260);
  assert.equal(anim.frameFor('worker'), 1);
});

test('two working agents keep independent phases and removal stops their scheduling', () => {
  const anim = new AnimController();
  anim.applyStatus('pane-a:agent-a', 'idle');
  anim.applyStatus('pane-a:agent-a', 'working');
  anim.tick(90);
  anim.applyStatus('pane-b:agent-b', 'idle');
  anim.applyStatus('pane-b:agent-b', 'working');
  anim.tick(90);
  assert.equal(anim.frameFor('pane-a:agent-a'), 1);
  assert.equal(anim.frameFor('pane-b:agent-b'), 0);
  anim.setVisible(new Set(['pane-b:agent-b']));
  anim.tick(180);
  assert.equal(anim.frameFor('pane-a:agent-a'), 2);
  assert.equal(anim.frameFor('pane-b:agent-b'), 1);
  anim.retain(new Set(['pane-a:agent-a']));
  assert.equal(anim.frameFor('pane-b:agent-b'), 0);
  assert.equal(anim.nextFrameDelay(), null);
  anim.setVisible(new Set(['pane-a:agent-a']));
  anim.applyStatus('pane-a:agent-a', 'working');
  assert.equal(anim.frameFor('pane-a:agent-a'), 2);
});

test('unknown animation names safely fall back to idle', () => {
  assert.equal(animFor('unshipped-animation'), 'idle');
  assert.equal(animFor('error'), 'error');
});

test('reduced motion keeps the selected status and never schedules frames', () => {
  const anim = new AnimController({ reducedMotion: true });
  anim.applyStatus('worker', 'working');
  anim.tick(10000);
  assert.equal(anim.stateFor('worker'), 'work');
  assert.equal(anim.frameFor('worker'), 0);
  assert.equal(anim.nextFrameDelay(), null);
  anim.applyStatus('worker', 'blocked');
  assert.equal(anim.stateFor('worker'), 'blocked');
  assert.equal(anim.tick(260), false);
  assert.equal(anim.frameFor('worker'), 0);
});

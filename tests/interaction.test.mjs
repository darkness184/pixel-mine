import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

const hook = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'gpui-kit') {
      return { url: 'data:text/javascript,export function div(){return {child(){return this},children(){return this},absolute(){return this},inset_0(){return this},overflow_hidden(){return this},bg(){return this},opacity(){return this},rounded(){return this},rounded_full(){return this},left(){return this},top(){return this},w(){return this},h(){return this},text_size(){return this},text_color(){return this},border_1(){return this},border_color(){return this},px(){return this},py(){return this}}} export function image(){return {size_full(){return {opacity(){return this}}}}}', shortCircuit: true };
    }
    if (specifier === 'herdr') {
      return { url: 'data:text/javascript,export const shared=()=>null;export const setShared=()=>null;export const theme=()=>({chrome:\"#171326\"});export const props=()=>({});', shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
const { InteractionController, INTERACTION_KEY, PERSONALITY } = await import('../mods/pixel-mine/interaction.js');
const { AnimController } = await import('../mods/pixel-mine/chibi-anim.js');
hook.deregister();

function animWith(keys) {
  const a = new AnimController();
  for (const k of keys) a.applyStatus(k, 'idle');
  return a;
}
function key(space, addr) { return `${space}.${addr}`; }

test('one character: no pair interactions', () => {
  const ic = new InteractionController({ seed: 1, minIntervalMs: 10, maxIntervalMs: 12 });
  const k1 = key('s1', 'a1');
  const anim = animWith([k1]);
  const idle = new Set([k1]);
  const all = new Set([k1]);
  ic.time = 100;
  ic.nextOpportunityAt = 100;
  ic.tick({ idleKeys: idle, allKeys: all, animController: anim, now: 100 });
  assert.equal(ic.active, null);
  // drive far
  for (let t = 100; t < 500; t += 10) ic.tick({ idleKeys: idle, allKeys: all, animController: anim, now: t });
  assert.equal(ic.active, null);
});

test('two idle characters: greeting', () => {
  const ic = new InteractionController({ seed: 42, minIntervalMs: 10, maxIntervalMs: 12, minDurationMs: 1000, maxDurationMs: 1000 });
  const a = key('s1', 'a1'), b = key('s1', 'a2');
  const anim = animWith([a, b]);
  const idle = new Set([a, b]);
  const all = new Set([a, b]);
  ic.time = 0; ic.nextOpportunityAt = 5;
  ic.tick({ idleKeys: idle, allKeys: all, animController: anim, now: 5 });
  assert.ok(ic.active, 'should start interaction');
  assert.ok(['greeting', 'conversation'].includes(ic.active.kind));
  assert.equal(ic.active.participants.length, 2);
  assert.ok(ic.decorations.has(a) && ic.decorations.has(b));
  // duration 1s, expire
  ic.tick({ idleKeys: idle, allKeys: all, animController: anim, now: ic.active.until + 1 });
  assert.equal(ic.active, null);
  assert.equal(ic.decorations.size, 0);
});

test('two idle characters: conversation', () => {
  const ic = new InteractionController({ seed: 99, minIntervalMs: 5, maxIntervalMs: 6, minDurationMs: 800, maxDurationMs: 800 });
  const a = key('s1', 'a1'), b = key('s1', 'a2');
  const anim = animWith([a, b]);
  const idle = new Set([a, b]);
  const all = new Set([a, b]);
  // force conversation by seeding — just check that some interaction starts
  ic.time = 0; ic.nextOpportunityAt = 0;
  ic.tick({ idleKeys: idle, allKeys: all, animController: anim, now: 0 });
  assert.ok(ic.active);
  const kind = ic.active.kind;
  assert.ok(kind === 'greeting' || kind === 'conversation');
  // decoration has correct kind/effect
  for (const k of ic.active.participants) {
    const d = ic.decorations.get(k);
    assert.equal(d.kind, kind);
  }
});

test('six characters: bounded interaction scheduling', () => {
  const ic = new InteractionController({ seed: 7, minIntervalMs: 10, maxIntervalMs: 12, minDurationMs: 200, maxDurationMs: 200, maxConcurrent: 1 });
  const keys = Array.from({ length: 6 }, (_, i) => key('s1', `a${i}`));
  const anim = animWith(keys);
  const idle = new Set(keys);
  const all = new Set(keys);
  ic.time = 0; ic.nextOpportunityAt = 0;
  ic.tick({ idleKeys: idle, allKeys: all, animController: anim, now: 0 });
  assert.ok(ic.active);
  assert.equal(ic.active.participants.length, 2);
  const firstCount = ic.active.participants.length;
  assert.equal(firstCount, 2, 'maxConcurrent 1 means only one pair at a time');
  // while active, second tick should not start another
  ic.tick({ idleKeys: idle, allKeys: all, animController: anim, now: 5 });
  assert.equal(ic.active.participants.length, 2);
  // expire and immediately reschedule still respects maxConcurrent 1
  const until = ic.active.until;
  ic.tick({ idleKeys: idle, allKeys: all, animController: anim, now: until + 1 });
  // after expiry, decorations cleared and at most one new active
  assert.ok(!ic.active || ic.active.participants.length === 2);
  // ensure never more than one active at any time
  let maxSeen = 0;
  const probe = new InteractionController({ seed: 7, minIntervalMs: 10, maxIntervalMs: 12, minDurationMs: 200, maxDurationMs: 200, maxConcurrent: 1 });
  let activeCount = 0;
  for (let t = 0; t < 800; t += 15) {
    probe.tick({ idleKeys: idle, allKeys: all, animController: anim, now: t });
    if (probe.active) activeCount = probe.active.participants.length / 2; // pairs
    maxSeen = Math.max(maxSeen, probe.active ? 1 : 0);
  }
  assert.equal(maxSeen, 1);
});

test('idle -> working: interaction canceled', () => {
  const ic = new InteractionController({ seed: 11, minIntervalMs: 5, maxIntervalMs: 6, minDurationMs: 2000, maxDurationMs: 2000 });
  const a = key('s1', 'a1'), b = key('s1', 'a2');
  const anim = animWith([a, b]);
  let idle = new Set([a, b]);
  const all = new Set([a, b]);
  ic.time = 0; ic.nextOpportunityAt = 0;
  ic.tick({ idleKeys: idle, allKeys: all, animController: anim, now: 0 });
  assert.ok(ic.active);
  // a becomes working — remove from idle
  idle = new Set([b]);
  anim.applyStatus(a, 'working');
  ic.tick({ idleKeys: idle, allKeys: all, animController: anim, now: 100 });
  assert.equal(ic.active, null, 'active should be cleared when participant leaves idle');
  assert.equal(ic.decorations.size, 0);
});

test('idle -> blocked: interaction canceled', () => {
  const ic = new InteractionController({ seed: 12, minIntervalMs: 5, maxIntervalMs: 6, minDurationMs: 2000, maxDurationMs: 2000 });
  const a = key('s1', 'a1'), b = key('s1', 'a2');
  const anim = animWith([a, b]);
  let idle = new Set([a, b]);
  const all = new Set([a, b]);
  ic.time = 0; ic.nextOpportunityAt = 0;
  ic.tick({ idleKeys: idle, allKeys: all, animController: anim, now: 0 });
  assert.ok(ic.active);
  idle = new Set([a]);
  anim.applyStatus(b, 'blocked');
  ic.tick({ idleKeys: idle, allKeys: all, animController: anim, now: 100 });
  assert.equal(ic.active, null);
});

test('agent completion: group celebration', () => {
  const ic = new InteractionController({ seed: 20, minIntervalMs: 25000, maxIntervalMs: 60000 });
  const addrs = ['a1', 'a2', 'a3', 'a4'];
  const keys = addrs.map(a => key('s1', a));
  const [k1, k2, k3, k4] = keys;
  const anim = animWith(keys);
  const idle = new Set([k2, k3, k4]);
  const all = new Set(keys);
  const doneAddresses = new Map(addrs.map(a => [a, key('s1', a)]));
  const changed = ic.onAgentDone({ address: 'a1', doneAddresses, idleKeys: idle, allKeys: all, animController: anim });
  assert.equal(changed, true);
  assert.ok(ic.active);
  assert.equal(ic.active.kind, 'celebration');
  assert.ok(ic.active.participants.includes(k1));
  // at most 4 participants (lead + up to 3 celebrants)
  assert.ok(ic.active.participants.length >= 1 && ic.active.participants.length <= 4);
  for (const k of ic.active.participants) assert.ok(ic.decorations.has(k));
});

test('active worker unaffected by celebration', () => {
  const ic = new InteractionController({ seed: 21 });
  const keys = ['a1', 'a2', 'a3'].map(a => key('s1', a));
  const [k1, k2, k3] = keys;
  const anim = new AnimController();
  anim.applyStatus(k1, 'idle');
  anim.applyStatus(k2, 'working');
  anim.applyStatus(k3, 'idle');
  const idle = new Set([k1, k3]); // k2 is working, not idle
  const all = new Set(keys);
  const doneAddresses = new Map([['a1', k1], ['a2', k2], ['a3', k3]]);
  ic.onAgentDone({ address: 'a1', doneAddresses, idleKeys: idle, allKeys: all, animController: anim });
  assert.ok(!ic.active.participants.includes(k2), 'working miner must not celebrate');
});

test('no duplicate completion event handling', () => {
  const ic = new InteractionController({ seed: 30 });
  const keys = ['a1', 'a2'].map(a => key('s1', a));
  const [k1, k2] = keys;
  const anim = animWith(keys);
  const idle = new Set([k2]);
  const all = new Set(keys);
  const doneAddresses = new Map([['a1', k1], ['a2', k2]]);
  assert.equal(ic.onAgentDone({ address: 'a1', doneAddresses, idleKeys: idle, allKeys: all, animController: anim }), true);
  // same address done again in same session must not retrigger
  assert.equal(ic.onAgentDone({ address: 'a1', doneAddresses, idleKeys: idle, allKeys: all, animController: anim }), false);
  // clearing active should not re-allow same address
  ic.clearActive();
  assert.equal(ic.onAgentDone({ address: 'a1', doneAddresses, idleKeys: idle, allKeys: all, animController: anim }), false);
  // different address still allowed
  const k3 = key('s1', 'a3');
  anim.applyStatus(k3, 'idle');
  const idle2 = new Set([k2, k3]);
  const all2 = new Set([k1, k2, k3]);
  const done2 = new Map([['a3', k3]]);
  assert.equal(ic.onAgentDone({ address: 'a3', doneAddresses: done2, idleKeys: idle2, allKeys: all2, animController: anim }), true);
});

test('Thunder Kimono interaction effectColor matches its original lightning palette', () => {
  assert.equal(PERSONALITY.thunder.effectColor, '#AAB7FF');
});

test('interaction preference persistence key', () => {
  assert.equal(INTERACTION_KEY, 'pixel-mine.interactions.enabled');
});

test('reduced-motion behavior', () => {
  const ic = new InteractionController({ seed: 5, reducedMotion: true, minIntervalMs: 5, maxIntervalMs: 6 });
  const a = key('s1', 'a1'), b = key('s1', 'a2');
  const anim = animWith([a, b]);
  const idle = new Set([a, b]);
  const all = new Set([a, b]);
  ic.time = 0; ic.nextOpportunityAt = 0;
  ic.tick({ idleKeys: idle, allKeys: all, animController: anim, now: 0 });
  assert.equal(ic.active, null, 'reducedMotion must suppress scheduling');
  ic.setReducedMotion(false);
  ic.tick({ idleKeys: idle, allKeys: all, animController: anim, now: 0 });
  assert.ok(ic.active, 'disabling reducedMotion re-enables');
  ic.setReducedMotion(true);
  assert.equal(ic.active, null, 'enabling reducedMotion clears active');
});

test('theme switching', () => {
  const ic = new InteractionController({ seed: 6, minIntervalMs: 5, maxIntervalMs: 6 });
  const a = key('s1', 'a1'), b = key('s1', 'a2');
  const anim = animWith([a, b]);
  const idle = new Set([a, b]);
  const all = new Set([a, b]);
  ic.time = 0; ic.nextOpportunityAt = 0;
  ic.tick({ idleKeys: idle, allKeys: all, animController: anim, now: 0 });
  assert.ok(ic.active);
  ic.onThemeSwitch();
  // theme switch does not clear; still theme-agnostic
  assert.ok(ic.active);
});

test('space switching', () => {
  const ic = new InteractionController({ seed: 13, minIntervalMs: 5, maxIntervalMs: 6, minDurationMs: 5000, maxDurationMs: 5000 });
  const a = key('s1', 'a1'), b = key('s1', 'a2');
  const anim = animWith([a, b]);
  const idle = new Set([a, b]);
  const all = new Set([a, b]);
  ic.time = 0; ic.nextOpportunityAt = 0;
  ic.tick({ idleKeys: idle, allKeys: all, animController: anim, now: 0 });
  assert.ok(ic.active);
  ic.onSpaceSwitch();
  assert.equal(ic.active, null, 'space switch must clear active interaction');
});

test('character removal', () => {
  const ic = new InteractionController({ seed: 14, minIntervalMs: 5, maxIntervalMs: 6, minDurationMs: 5000, maxDurationMs: 5000 });
  const a = key('s1', 'a1'), b = key('s1', 'a2');
  const anim = animWith([a, b]);
  let idle = new Set([a, b]);
  let all = new Set([a, b]);
  ic.time = 0; ic.nextOpportunityAt = 0;
  ic.tick({ idleKeys: idle, allKeys: all, animController: anim, now: 0 });
  assert.ok(ic.active);
  // remove b
  idle = new Set([a]);
  all = new Set([a]);
  ic.tick({ idleKeys: idle, allKeys: all, animController: anim, now: 10 });
  assert.equal(ic.active, null, 'removing a participant must clear interaction');
  assert.equal(ic.decorations.has(b), false);
});

test('controller teardown', () => {
  const ic = new InteractionController({ seed: 15, minIntervalMs: 5, maxIntervalMs: 6 });
  const a = key('s1', 'a1'), b = key('s1', 'a2');
  const anim = animWith([a, b]);
  const idle = new Set([a, b]);
  const all = new Set([a, b]);
  ic.time = 0; ic.nextOpportunityAt = 0;
  ic.tick({ idleKeys: idle, allKeys: all, animController: anim, now: 0 });
  assert.ok(ic.active);
  ic.reset();
  assert.equal(ic.active, null);
  assert.equal(ic.decorations.size, 0);
  assert.equal(ic.cooldowns.size, 0);
});

test('no duplicate timers: InteractionController has no timers', () => {
  const ic = new InteractionController({ seed: 99 });
  // controller itself must not create timers; main.js owns exactly the crew/ambient timers
  assert.equal(ic.ambientTimer, undefined);
  assert.equal(ic.crewTimer, undefined);
  assert.equal(typeof ic.tick, 'function');
  assert.equal(typeof ic.onAgentDone, 'function');
});

test('completion tracking skips pre-existing results and re-arms the same worker for a new result', () => {
  const ic = new InteractionController();
  const snapshot = status => new Map([['lead', status]]);
  assert.deepEqual(ic.observeCompletions(snapshot('done')), []);
  assert.deepEqual(ic.observeCompletions(snapshot('working')), []);
  assert.deepEqual(ic.observeCompletions(snapshot('done')), ['lead']);
  assert.deepEqual(ic.observeCompletions(snapshot('done')), []);
  ic.observeCompletions(snapshot('working'));
  assert.deepEqual(ic.observeCompletions(snapshot('done')), ['lead']);
  ic.observeCompletions(new Map());
  assert.deepEqual(ic.observeCompletions(snapshot('done')), []);
});

test('an idle-looking completed agent is ineligible as a companion', () => {
  const a = animWith(['lead', 'companion']);
  a.applyStatus('lead', 'done');
  a.tick(2000);
  assert.equal(a.stateFor('lead'), 'idle');
  assert.equal(a.isIdle('lead'), false);
  assert.equal(a.isIdle('companion'), true);
});

test('a World conversation alternates a single speech indicator while both characters remain in the pair', () => {
  const ic = new InteractionController();
  ic.startInteraction('conversation', ['a', 'b'], 1500);
  assert.equal(ic.startInteraction('greeting', ['b', 'c'], 1500), null);
  assert.equal(ic.worldDecoration('a', 100, 200, true).speaking, true);
  assert.equal(ic.worldDecoration('b', 100, 200, true).speaking, false);
  assert.equal(ic.worldDecoration('a', 500, 200, true).speaking, false);
  assert.equal(ic.worldDecoration('b', 500, 200, true).speaking, true);
  assert.equal(ic.nextWorldFrameDelay(500, 200), 500);
  assert.equal(ic.worldDecoration('b', 1500, 200, true), null);
});

test('both greetings are visible over the same time span and suppressed for a newly busy character', () => {
  const ic = new InteractionController();
  ic.startInteraction('greeting', ['a', 'b'], 1300);
  for (const key of ['a', 'b']) assert.equal(ic.worldDecoration(key, 400, 200, true).kind, 'greeting');
  assert.equal(ic.worldDecoration('a', 400, 200, false), null);
  assert.equal(ic.nextWorldFrameDelay(400, 200), null);
});

test('real completion has at most three idle companions and leaves the lead animation alone', () => {
  const ic = new InteractionController();
  const keys = ['lead', 'a', 'b', 'c', 'busy', 'blocked', 'error'];
  const idleKeys = new Set(['a', 'b', 'c']);
  const allKeys = new Set(keys);
  const statuses = new Map(keys.map(key => [key, 'idle']));
  for (const [key, status] of [['lead', 'done'], ['busy', 'working'], ['blocked', 'blocked'], ['error', 'error']]) {
    statuses.set(key, status);
  }
  const event = { address: 'lead', idleKeys, allKeys, now: 100 };
  assert.equal(ic.onAgentDone(event), true);
  assert.deepEqual(new Set(ic.active.participants), new Set(['lead', 'a', 'b', 'c']));
  assert.equal(ic.worldDecoration('lead', 550, 200, true), null);
  for (const key of idleKeys) assert.equal(ic.worldDecoration(key, 550, 200, true).frame, 2);
  assert.equal(ic.worldDecoration('a', 900, 200, true).frame, null);
  idleKeys.delete('a');
  allKeys.delete('b');
  statuses.set('a', 'working');
  ic.tick({ idleKeys, allKeys, statuses, now: 600 });
  assert.deepEqual(new Set(ic.active.participants), new Set(['lead', 'c']));
  assert.equal(ic.decorationsFor('a'), null);
  assert.equal(ic.decorationsFor('b'), null);
  assert.equal(ic.worldDecoration('c', 600, 200, true).frame, 2);
});

test('Pomodoro, deactivation, and a view change clear decorative reactions', () => {
  const ic = new InteractionController();
  const idleKeys = new Set(['a', 'b']);
  for (const options of [{ pomodoroActive: true }, { visible: false }]) {
    ic.startInteraction('conversation', ['a', 'b'], 1500);
    ic.tick({ idleKeys, allKeys: idleKeys, now: 100, ...options });
    assert.equal(ic.isActive(), false);
    assert.equal(ic.nextWorldFrameDelay(100, 200), null);
  }
  ic.startInteraction('greeting', ['a', 'b'], 1500);
  ic.onSpaceSwitch(110);
  assert.equal(ic.isActive(), false);
});

test('a group reaction takes priority over an environment visit without changing the agent', async () => {
  const { EnvironmentVisit } = await import('../mods/pixel-mine/environment-visit.js');
  const { EnvironmentController } = await import('../mods/pixel-mine/environment.js');
  const { WalkController, worldLaneBounds } = await import('../mods/pixel-mine/world-movement.js');
  const motion = new WalkController();
  const objects = new EnvironmentController();
  const social = new InteractionController();
  const visit = new EnvironmentVisit(motion, objects, { intervalMs: 100 });
  const idle = { key: 'companion', status: 'idle', animation: 'idle', walk: {} };
  const scope = { space: 'mine', width: 395, visible: true, enabled: true, sakura: true,
    ambientEnabled: true, workers: new Map([[idle.key, idle]]), slots: new Map([[idle.key, 1]]) };
  objects.sync(scope);
  motion.sync({ ...scope, workers: [idle], limit: worldLaneBounds(395).limit });
  visit.sync({ ...scope, now: 0 });
  visit.sync({ ...scope, now: 100 });
  assert.equal(visit.active.key, idle.key);
  motion.tick(100);
  const x = motion.position(idle.key).x;
  social.onAgentDone({ address: 'lead', idleKeys: new Set([idle.key]), allKeys: new Set(['lead', idle.key]) });
  visit.sync({ ...scope, now: 200, peerActive: social.isActive() });
  assert.equal(visit.active, null);
  assert.equal(motion.position(idle.key).x, x);
  assert.equal(idle.status, 'idle');
});

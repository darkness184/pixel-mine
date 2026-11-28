import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';
import { crewFor } from '../mods/pixel-mine/crew.js';

const hook = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier !== 'herdr') return nextResolve(specifier, context);
    return { url: 'data:text/javascript,export const shared = key => globalThis.testPicks.get(key); export const setShared = (key, value) => globalThis.testPicks.set(key, value);', shortCircuit: true };
  },
});
const { assignCharacters, pickChibi, pruneStalePicks, setPick } = await import('../mods/pixel-mine/chibi-roster.js');
hook.deregister();

const worker = (address, space = 'mine') => ({ space, address });
const picked = address => pickChibi('mine', address).id;

test('workers from any provider receive unused characters and keep existing picks', () => {
  globalThis.testPicks = new Map();
  setPick('mine', 'manual', 'amber');
  setPick('other-mine', 'elsewhere', 'golden');

  const crew = crewFor([
    { ...worker('manual'), pane: 'p1', app: 'opencode' },
    { ...worker('codex'), pane: 'p2', app: 'codex' },
    { ...worker('claude'), pane: 'p3', app: 'claude-code' },
    { ...worker('custom'), pane: 'p4' },
  ], 'mine');
  assignCharacters(crew, () => assert.fail('unused characters should be preferred'));
  assert.equal(picked('manual'), 'amber');
  assert.equal(picked('codex'), 'thunder');
  assert.equal(picked('claude'), 'golden');
  assert.equal(picked('custom'), 'lavender');
  assert.equal(globalThis.testPicks.get('pixel-mine.pick.mine.codex'), 'thunder');
});

test('fallback uses randomness once and a manual choice still wins', () => {
  globalThis.testPicks = new Map();
  const crew = Array.from({ length: 9 }, (_, n) => worker(String(n)));
  assignCharacters(crew, () => 0.99);
  assert.equal(picked('5'), 'nao-star');
  assert.equal(picked('6'), 'luna-moon');
  assert.equal(picked('7'), 'prism-hanfu');
  assert.equal(picked('8'), 'prism-hanfu');
  assignCharacters(crew, () => assert.fail('saved characters should not be redrawn'));
  setPick('mine', '8', 'thunder');
  assignCharacters(crew, () => assert.fail('manual character should not be overwritten'));
  assert.equal(picked('8'), 'thunder');
});

test('prunes picks for closed panes and removed spaces, preserving live terminals in every space', () => {
  globalThis.testPicks = new Map([
    ['pixel-mine.pick.mine.agent', 'amber'],
    ['pixel-mine.pick.mine.shell', 'sakura'],
    ['pixel-mine.pick.mine.closed', 'golden'],
    ['pixel-mine.pick.removed.shell', 'thunder'],
    ['pixel-mine.pick.remote.host/mine.remote.host/t1', 'lavender'],
    ['other-mod.pick.mine.closed', 'keep'],
  ]);
  pruneStalePicks([...globalThis.testPicks.keys()], [
    { id: 'mine', tabs: [{ id: 'tab-a' }] },
    { id: 'remote.host/mine', tabs: [{ id: 'remote.host/tab-b' }] },
  ], [
    worker('agent'),
  ], [
    { pane: 'shell-pane', tab: 'tab-a', terminal: 'shell' },
    { pane: 'remote-pane', tab: 'remote.host/tab-b', terminal: 'remote.host/t1' },
  ]);
  assert.equal(globalThis.testPicks.get('pixel-mine.pick.mine.agent'), 'amber');
  assert.equal(globalThis.testPicks.get('pixel-mine.pick.mine.shell'), 'sakura');
  assert.equal(globalThis.testPicks.get('pixel-mine.pick.remote.host/mine.remote.host/t1'), 'lavender');
  assert.equal(globalThis.testPicks.get('pixel-mine.pick.mine.closed'), null);
  assert.equal(globalThis.testPicks.get('pixel-mine.pick.removed.shell'), null);
  assert.equal(globalThis.testPicks.get('other-mod.pick.mine.closed'), 'keep');
});

test('repeated cleanup writes only once and skips null or undefined picks', t => {
  const closed = 'pixel-mine.pick.mine.closed';
  const cleared = 'pixel-mine.pick.mine.cleared';
  const missing = 'pixel-mine.pick.mine.missing';
  globalThis.testPicks = new Map([[closed, 'golden'], [cleared, null]]);
  const writes = t.mock.method(globalThis.testPicks, 'set');
  const keys = [closed, cleared, missing];

  pruneStalePicks(keys, [], [], []);
  pruneStalePicks(keys, [], [], []);

  assert.deepEqual(writes.mock.calls.map(call => call.arguments), [[closed, null]]);
});

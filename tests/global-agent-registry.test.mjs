import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { projectAgentRegistry } from '../mods/pixel-mine-spaces/agent-registry.js';
import { crewFor } from '../mods/pixel-mine/crew.js';

const file = path => readFileSync(new URL('../mods/' + path, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const key = (...parts) => JSON.stringify(parts);
const space = (id, machine, tab, active = false) => ({ id, machine, tabs: [{ id: tab }], active });
const agent = (space, tab, pane, address) => ({ space, tab, pane, address, app: 'codex', title: 'Same',
  status: 'blocked', model: 'unverified', effort: 'unverified' });
function fixture() {
  const spaces = [space('repo', null, 'tab1', true), space('tree', null, 'tab2'),
    space('repo', 'box', 'tab1'), space('empty', null, 'tab4')];
  const agents = [agent('tree', 'tab2', 'p2', 't2'), agent('repo', 'tab1', 'p1', 't1'),
    agent('tree', 'tab2', 'p3', 't3'), agent('repo', 'tab1', 'p1', 'box/t1')];
  const panes = agents.map(a => ({ tab: a.tab, pane: a.pane, terminal: a.address }));
  panes.push({ tab: 'tab1', pane: 'shell', terminal: 'shell' });
  const terminals = panes.map(p => ({ address: p.terminal, state: 'live' }));
  const machines = [null, 'box'].map(name => ({ name, layout: 'ready' }));
  return { spaces, agents, panes, terminals, machines };
}
function snapshot(f, lookup = () => ({})) {
  return projectAgentRegistry(f.spaces, f.agents, f.panes, f.terminals, f.machines, lookup);
}

test('inactive worktree membership, native order, qualified identities and totals', () => {
  const f = fixture();
  f.agents.push({ ...f.agents[0] });
  const groups = snapshot(f);
  assert.deepEqual([...groups.keys()], f.spaces.map(s => key(s.machine, s.id)));
  const tree = groups.get(key(null, 'tree'));
  assert.deepEqual(tree.rows.map(r => r.nativeOrder), [0, 2]);
  assert.deepEqual(tree.rows.map(r => r.provider), ['codex', 'codex']);
  for (const row of tree.rows) {
    assert.equal('model' in row || 'effort' in row, false);
    assert.equal(row.lifecycle, 'live');
  }
  assert.equal(tree.counts.blocked, 2);
  assert.deepEqual([...groups.values()].map(g => g.rows.length), [1, 2, 1, 0]);
  const [local,, remote] = groups.values();
  assert.equal(local.rows[0].agentKey, key(null, 't1'));
  assert.equal(remote.rows[0].agentKey, key('box', 'box/t1'));
});

test('rebuild handles creation, move, status, disappearance and conflicting live locators', () => {
  const f = fixture();
  const rows = id => snapshot(f).get(key(null, id)).rows;
  const a = f.agents.shift();
  assert.equal(rows('tree').length, 1);
  f.agents.push(a);
  assert.equal(rows('tree').length, 2);
  const moved = { ...a, space: 'repo', tab: 'tab1', pane: 'p4', status: 'working' };
  f.panes.push({ tab: moved.tab, pane: moved.pane, terminal: moved.address });
  f.agents.push(moved);
  assert.equal(rows('repo').length, 1);
  assert.equal(rows('tree').length, 1);
  f.agents.splice(f.agents.indexOf(a), 1);
  assert.equal(rows('repo')[1].agentKey, key(null, 't2'));
  assert.equal(rows('repo')[1].status, 'working');
  f.terminals.find(t => t.address === 't2').state = 'finished';
  assert.equal(rows('repo').length, 1);
  f.spaces.shift();
  assert.equal(snapshot(f).has(key(null, 'repo')), false);
});

test('machine availability and missing evidence cannot retain active counts', () => {
  const f = fixture();
  const group = () => snapshot(f).get(key('box', 'repo'));
  for (const layout of ['loading', 'unavailable']) {
    f.machines[1].layout = layout;
    assert.equal(group().availability, layout);
    assert.equal(group().counts.blocked, 0);
  }
  f.machines.pop();
  assert.equal(group().availability, 'unknown');
  f.agents[0].status = 'unexpected';
  f.terminals.find(t => t.address === 't3').status = 'error';
  const tree = snapshot(f).get(key(null, 'tree'));
  assert.equal(tree.counts.unknown, 1);
  assert.equal(tree.counts.error, 1);
  assert.equal(tree.rows[1].reportedStatus, 'blocked');
  f.terminals = [];
  assert.deepEqual(snapshot(f).get(key(null, 'tree')).rows, []);
});

test('character lookups use canonical read-only source and shared keys', async () => {
  const lookup = file('pixel-mine-spaces/character-lookup.js');
  const roster = file('pixel-mine/chibi-roster.js');
  const names = file('pixel-mine/character-names.js');
  assert.ok(lookup.includes(roster.slice(roster.indexOf('export const ROSTER'), roster.indexOf('export function setPick')).trim()));
  assert.ok(lookup.includes(names.split('export function submitCharacterName')[0].trim()));
  const hook = registerHooks({ resolve(id, ctx, next) {
    return id === 'herdr' ? { url: 'data:text/javascript,export const shared=k=>k.endsWith(".tree.t2")?"amber":undefined', shortCircuit: true } : next(id, ctx);
  } });
  let helpers;
  try { helpers = await import('../mods/pixel-mine-spaces/character-lookup.js'); } finally { hook.deregister(); }
  assert.deepEqual(helpers.monitorCharacter({space:'tree',address:'t2'}), {characterId:'amber',characterName:'Amber Swordplay'});
  assert.deepEqual(helpers.monitorCharacter({space:'tree',address:'t3'}), {characterId:undefined,characterName:'Agent'});
  const rows = snapshot(fixture(), a => {
    const c = helpers.pickChibi(a.space, a.address);
    return { characterId: c.id, characterName: helpers.resolveCharacterName(a, c, k =>
      k.endsWith(JSON.stringify(['tree','t2'])) ? 'Ruby' : undefined) };
  }).get(key(null, 'tree')).rows;
  assert.deepEqual(rows.map(r => [r.characterId, r.characterName]), [['amber','Ruby'], ['thunder','Thunder Kimono']]);
});

test('snapshot leaves current-Space crew and native sources unchanged, with zero scheduled work', () => {
  const f = fixture();
  const inputs = structuredClone(f);
  const crew = () => crewFor(f.agents, 'tree', f.panes, f.spaces[1].tabs);
  const before = crew();
  snapshot(f);
  assert.deepEqual(crew(), before);
  assert.deepEqual(crew().map(a => a.address), ['t2', 't3']);
  assert.deepEqual(f, inputs);
  assert.doesNotMatch(file('pixel-mine-spaces/agent-registry.js'), /setInterval|setTimeout|timer\.|setShared|setAgentOrder/);
  assert.equal((file('pixel-mine-spaces/main.js').match(/cx\.timer\.every\(/g) ?? []).length, 2);
  assert.doesNotMatch(file('pixel-mine/main.js'), /projectAgentRegistry|agentRegistry/);
});
test('session model is scoped to the matching live Codex terminal label', () => {
  const f = fixture();
  const t = f.terminals.find(t => t.address === 't2');
  const a = f.agents.find(a => a.address === 't2');
  const row = () => snapshot(f).get(key(null, 'tree')).rows.find(r => r.terminalId === 't2');
  t.labels = { 'codex.model': 'fixture-model', 'agy.model': 'private', effort: 'high' };
  assert.equal(row().model, 'fixture-model');
  assert.equal('effort' in row(), false);
  t.labels['codex.model'] = 'updated-model';
  assert.equal(row().model, 'updated-model');
  for (const provider of ['pi','claude-code','opencode','antigravity']) {
    a.app = provider;
    assert.equal('model' in row(), false);
  }
  a.app = 'codex';
  for (const invalid of ['', 'codex', ' padded', 'a\nb', 'x'.repeat(65), null]) {
    t.labels['codex.model'] = invalid;
    assert.equal('model' in row(), false);
  }
  t.state = 'finished';
  assert.equal(row(), undefined);
});

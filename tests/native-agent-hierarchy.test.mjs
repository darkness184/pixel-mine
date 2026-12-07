import assert from 'node:assert/strict';
import test from 'node:test';
import { projectAgentRegistry } from '../mods/pixel-mine-spaces/agent-registry.js';
import { projectNativeAgentHierarchy } from '../mods/pixel-mine-spaces/native-agent-hierarchy.js';

function fixture() {
  const spaces = [
    { id: 'build', machine: null, tabs: [{ id: 'build-tab' }] },
    { id: 'research', machine: null, tabs: [{ id: 'research-tab' }] },
    { id: 'build', machine: 'lab', tabs: [{ id: 'build-tab' }] },
  ];
  const machines = [null, 'lab'].map(name => ({ name, layout: 'ready' }));
  const agents = [], panes = [], terminals = [];
  const terminal = (address, parent, status = 'working') => {
    const record = { address, parent, status, state: 'live' };
    terminals.push(record);
    return record;
  };
  const pane = (address, space, parent) => {
    const locator = { tab: space + '-tab', pane: 'pane-' + address };
    panes.push({ ...locator, terminal: address });
    agents.push({ ...locator, address, space, status: 'idle' });
    return terminal(address, parent);
  };
  const project = () => projectNativeAgentHierarchy(
    projectAgentRegistry(spaces, agents, panes, terminals, machines, () => ({})),
    { agents, panes, terminals });
  return { agents, panes, terminals, pane, terminal, project };
}
const group = (forest, space = 'build', machine = null) => forest.get(JSON.stringify([machine, space]));
const entry = (group, terminal) => [...group.nodes.values()].find(node => node.terminalId === terminal);
const roots = group => group.roots.map(key => group.nodes.get(key).terminalId);

test('native-order roots and nested workers coexist, with independent status and no invented Space', () => {
  const f = fixture();
  f.pane('build', 'build');
  f.pane('notes', 'build');
  f.terminal('test', 'build', 'blocked');
  f.terminal('lint', 'test');
  f.terminal('details', 'lint', 'idle');
  f.terminal('external-tool', 'test', 'custom').reported = true;
  f.terminal('shell', 'build', null);
  const before = JSON.stringify([f.agents, f.panes, f.terminals]);
  const g = group(f.project());
  assert.deepEqual(roots(g), ['build', 'notes']);
  assert.deepEqual(entry(g, 'build').children, [entry(g, 'test').key]);
  assert.equal(entry(g, 'details').parentKey, entry(g, 'lint').key);
  assert.equal(entry(g, 'test').nativeSpaceKey, null);
  assert.equal(entry(g, 'test').paneId, null);
  assert.equal(entry(g, 'test').reportedStatus, 'blocked');
  assert.equal(entry(g, 'build').reportedStatus, 'idle');
  assert.equal(entry(g, 'external-tool').reportedStatus, 'unknown');
  assert.equal(entry(g, 'shell'), undefined);
  assert.equal(JSON.stringify([f.agents, f.panes, f.terminals]), before);
});

test('cycles, missing parents and foreign links do not hide pane-bound agents or place orphans', () => {
  const f = fixture();
  f.pane('a', 'build', 'b');
  f.pane('b', 'build', 'a');
  f.pane('self', 'build', 'self');
  f.pane('orphan', 'build', 'gone');
  f.pane('foreign', 'research', 'a');
  f.terminal('child', 'foreign');
  f.terminal('lost', 'gone');
  f.terminal('cycle1', 'cycle2');
  f.terminal('cycle2', 'cycle1');
  const forest = f.project(), g = group(forest), research = group(forest, 'research');
  assert.deepEqual(roots(g), ['a', 'b', 'self', 'orphan']);
  assert.equal(g.nodes.size, 4);
  assert.equal(entry(g, 'a').launchParentKey, entry(g, 'b').key);
  assert.deepEqual(roots(research), ['foreign']);
  assert.equal(entry(research, 'foreign').launchParentKey, entry(g, 'a').key);
  assert.equal(entry(research, 'child').parentKey, entry(research, 'foreign').key);
});

test('qualified addresses isolate machines and conflicting snapshots cannot create phantom workers', () => {
  const f = fixture();
  f.pane('t1', 'build');
  f.pane('lab/t1', 'build');
  f.terminal('lab/good', 'lab/t1');
  f.terminal('lab/foreign', 't1');
  f.terminal('dupe', 't1');
  f.terminal('dupe', 't1');
  f.terminal('unmatched', 't1');
  f.panes.push({ terminal: 'unmatched' });
  const forest = f.project();
  assert.equal(group(forest).nodes.size, 1);
  assert.equal(group(forest, 'build', 'lab').nodes.size, 2);
});

test('replacement uses fresh discovery and does not inherit a prior terminal hierarchy', () => {
  const f = fixture();
  f.pane('root', 'build');
  const old = f.terminal('t2', 'root');
  const prior = group(f.project());
  old.state = 'finished';
  f.terminal('t3', 'root', 'idle');
  const next = group(f.project());
  assert.equal(entry(prior, 't2').reportedStatus, 'working');
  assert.equal(entry(next, 't2'), undefined);
  assert.equal(entry(next, 't3').reportedStatus, 'idle');
  assert.notEqual(entry(prior, 't2').key, entry(next, 't3').key);
});

test('deep reversed snapshots are handled iteratively without limiting native population', () => {
  const f = fixture();
  f.pane('root', 'build');
  const depth = 12000;
  for (let i = depth; i > 0; i--) f.terminal('t' + i, i === 1 ? 'root' : 't' + (i - 1));
  const g = group(f.project());
  assert.equal(g.nodes.size, depth + 1);
  assert.deepEqual(roots(g), ['root']);
  assert.equal(entry(g, 't12000').parentKey, entry(g, 't11999').key);
});

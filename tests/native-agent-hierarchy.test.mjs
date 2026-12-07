import assert from 'node:assert/strict';
import test from 'node:test';
import { projectAgentRegistry } from '../mods/pixel-mine-spaces/agent-registry.js';
import { hierarchyAction, hierarchyRows, projectNativeAgentHierarchy, terminalIncarnation } from '../mods/pixel-mine-spaces/native-agent-hierarchy.js';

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
test('cached visible rows hide descendants, preserve ordering and mark a focused descendant', () => {
  const f = fixture();
  f.pane('root', 'build');
  f.pane('independent', 'build');
  f.terminal('child', 'root');
  f.terminal('leaf', 'child');
  const g = group(f.project());
  const parent = entry(g, 'root').key, child = entry(g, 'child').key, leaf = entry(g, 'leaf').key;
  const collapsed = hierarchyRows(g, new Set(), leaf);
  assert.deepEqual(collapsed.map(row => row.node.terminalId), ['root', 'independent']);
  assert.equal(collapsed[0].hidesSelection, true);
  const opened = hierarchyRows(g, new Set([parent, child]), leaf);
  assert.deepEqual(opened.map(row => row.node.terminalId), ['root', 'child', 'leaf', 'independent']);
  assert.equal(opened[2].selected, true);
  assert.equal(hierarchyRows(g, new Set([parent]), leaf)[1].hidesSelection, true);
  assert.equal(hierarchyRows(g, new Set(), leaf)[0].open, false);
});

test('deep visible rows retain navigation with bounded indentation', () => {
  const f = fixture();
  f.pane('root', 'build');
  for (let i = 1; i <= 9; i++) f.terminal('t' + i, i === 1 ? 'root' : 't' + (i - 1));
  const g = group(f.project());
  const visible = hierarchyRows(g, new Set(g.nodes.keys()));
  assert.equal(visible.length, 10);
  assert.equal(visible.at(-1).depth, 4);
  assert.equal(visible.at(-1).deep, true);
});

test('hierarchy actions require the exact fresh local terminal incarnation and pane', () => {
  const f = fixture();
  Object.assign(f.pane('root', 'build'), { created_ms: 10, pid: 123 });
  const child = Object.assign(f.terminal('child', 'root'), { created_ms: 11, pid: 124 });
  const g = group(f.project()), spaceKey = JSON.stringify([null, 'build']);
  const target = (address, tabId) => {
    const node = entry(g, address);
    return { agentKey: node.key, terminalId: address, spaceKey, paneId: node.paneId, tabId,
      incarnation: terminalIncarnation(f.terminals.find(t => t.address === address)) };
  };
  const root = target('root', 'build-tab'), peek = target('child');
  assert.deepEqual(hierarchyAction(root, g, f), ['pane.focus', { pane: 'pane-root' }]);
  assert.deepEqual(hierarchyAction(peek, g, f), ['terminal.peek', { terminal: 'child' }]);
  assert.equal(hierarchyAction({ ...peek, spaceKey: '["lab","build"]' }, g, f), null);
  assert.equal(hierarchyAction({ ...root, tabId: 'other' }, g, f), null);
  f.panes.push({ terminal: 'child', pane: 'new', tab: 'build-tab' });
  assert.equal(hierarchyAction(peek, g, f), null);
  f.panes.pop();
  child.pid++;
  assert.equal(hierarchyAction(peek, g, f), null);
  child.state = 'finished';
  assert.equal(hierarchyAction(peek, g, f), null);
});

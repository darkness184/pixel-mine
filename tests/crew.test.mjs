import test from 'node:test';
import assert from 'node:assert/strict';
import { crewFor, focusTarget } from '../mods/pixel-mine/crew.js';

const worker = { space: 'mine', pane: 'p1', address: 't1', status: 'idle' };

test('crew only includes agents attached to terminal panes in the requested space', () => {
  const crew = crewFor([
    worker,
    { ...worker, space: 'another-mine', address: 't2' },
    { ...worker, pane: null, address: 't3' },
    { ...worker, pane: 'p4', address: null },
    { ...worker, pane: 'p5', address: 't5', status: null, program: { agent: false, shell: true } },
  ], 'mine');
  assert.deepEqual(crew.map(row => row.address), ['t1']);
});

test('detects Codex and OpenCode from app, program key, or program name', () => {
  const cases = [
    [{ app: 'CODEX' }, [true, false]],
    [{ program: { key: 'codex' } }, [true, false]],
    [{ program: { name: 'Codex CLI' } }, [true, false]],
    [{ app: 'OpenCode' }, [false, true]],
    [{ program: { key: 'opencode' } }, [false, true]],
    [{ program: { name: 'OpenCode CLI' } }, [false, true]],
    [{ app: 'opencodehelper', title: 'Codex notes' }, [false, false]],
  ];
  for (const [identity, expected] of cases) {
    const [row] = crewFor([{ ...worker, ...identity }], 'mine');
    assert.deepEqual([row.isCodex, row.isOpenCode], expected, JSON.stringify(identity));
  }
});

test('falls back from terminal title to program name, tab name, and Miner', () => {
  const identity = { title: 'Terminal title', program: { name: 'Program name' }, tab_name: 'Tab name' };
  const rows = crewFor([
    { ...worker, ...identity },
    { ...worker, ...identity, title: '' },
    { ...worker, tab_name: identity.tab_name },
    worker,
  ], 'mine');
  assert.deepEqual(rows.map(row => row.name), ['Terminal title', 'Program name', 'Tab name', 'Miner']);
});

test('labels unrecognized statuses as Status unknown', () => {
  const rows = crewFor(['working', 'blocked', 'idle', 'done', 'paused', 'constructor'].map(status => ({
    ...worker, status,
  })), 'mine');
  assert.deepEqual(rows.map(row => row.label), [
    'Mining', 'Needs you', 'Idle', 'Finished', 'Status unknown', 'Status unknown',
  ]);
});

test('stale clicks cannot focus a closed pane or a pane now showing another address', () => {
  const [row] = crewFor([worker], 'mine');
  assert.equal(focusTarget(row, [row]), 'p1');
  assert.equal(focusTarget(row, []), undefined);
  assert.equal(focusTarget(row, [{ ...row, pane: 'replacement' }]), undefined);
  assert.equal(focusTarget(row, [{ ...row, address: 't2' }]), undefined);
  assert.equal(focusTarget(row, [{ ...row, space: 'another-mine' }]), undefined);
});

test('shows OpenCode panes without a status and reconciles later reports by pane and address', () => {
  const tabs = [{ id: 'new-tab', name: '2' }];
  const shell = { pane: 'p2', terminal: 't2', tab: 'new-tab', status: null,
    app: null, program: { agent: false, shell: true, key: 'shell', name: 'pwsh' } };
  const openCode = { ...shell, title: 'OC | Greeting' };
  const panes = [
    openCode,
    { ...shell, pane: 'p3', terminal: 't3', title: 'OpenCode' },
    { ...shell, pane: 'p4', terminal: 't4', title: 'OpenCode notes' },
    { ...shell, pane: 'p5', terminal: 't5', tab: 'other-tab', title: 'OC | Elsewhere' },
    { ...shell, pane: 'p6', terminal: null, title: 'OpenCode' },
    { ...shell, pane: 'p7', terminal: 't7', title: 'pwsh' },
  ];
  const before = crewFor([worker], 'mine', panes, tabs);
  assert.deepEqual(before.map(row => row.address), ['t1', 't2', 't3']);
  assert.equal(before[1].isOpenCode, true);
  assert.equal(before[1].label, 'Status unknown');
  assert.equal(focusTarget(before[1], before), 'p2');

  const report = { space: 'mine', pane: 'p2', address: 't2', app: 'opencode', status: 'working' };
  const after = crewFor([worker, report], 'mine', panes, tabs);
  assert.deepEqual(after.map(row => row.address), ['t1', 't2', 't3']);
  assert.equal(after[1].status, 'working');
  assert.equal(focusTarget(before[1], after), 'p2');

  const closed = crewFor([worker], 'mine', panes.slice(1), tabs);
  assert.equal(focusTarget(before[1], closed), undefined);
});

test('quota provider detection gates Antigravity off in public release builds while preserving private mode and Codex', () => {
  const members = [{ app: 'agy' }, { program: { key: 'agy.exe' } },
    { program: { name: 'Antigravity CLI' } }, { app: 'codex' },
    { app: 'opencode', title: 'Antigravity' }, { app: 'agyshell' }];
  // Public release default: Antigravity agents still appear in crew, but agy CLI quota probing is gated off.
  assert.deepEqual(crewFor(members.map(row => ({ ...worker, ...row })), 'mine')
    .map(row => row.quotaProvider), [null, null, null, 'codex', null, null]);
  // Explicit private-dev flag retains Antigravity CLI quota provider detection.
  assert.deepEqual(crewFor(members.map(row => ({ ...worker, ...row })), 'mine', [], [], { allowAntigravityQuota: true })
    .map(row => row.quotaProvider), ['agy', 'agy', 'agy', 'codex', null, null]);
});

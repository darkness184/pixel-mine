const statuses = new Set(['working', 'blocked', 'idle', 'done', 'error']);
const validAddress = value => typeof value === 'string' && /^[^/\s]+(?:\/[^/\s]+)?$/.test(value);
const machineOf = address => address.includes('/') ? address.split('/')[0] : null;
const runtimeKey = address => JSON.stringify([machineOf(address), address]);

// The Classic registry is the authority for pane-bound agent membership.
// Unmatched pane or agent records must not be mistaken for pane-less workers.
export function projectNativeAgentHierarchy(registry, { agents, panes, terminals }) {
  const records = new Map();
  for (const terminal of terminals) {
    if (!validAddress(terminal?.address)) continue;
    const { address } = terminal;
    records.set(address, records.has(address) ? null : terminal);
  }
  const bound = new Set([...agents.map(agent => agent?.address), ...panes.map(pane => pane?.terminal)]);
  const forest = new Map();
  const nodes = new Map();

  for (const group of registry.values()) {
    forest.set(group.spaceKey, { roots: [], nodes: new Map() });
    if (group.availability !== 'ready') continue;
    for (const row of group.rows) {
      if (records.get(row.terminalId)?.state !== 'live' ||
          machineOf(row.terminalId) !== group.machine) continue;
      nodes.set(row.terminalId, makeNode(row.terminalId, row.spaceKey, row.paneId, row.reportedStatus));
    }
  }
  for (const [address, record] of records) {
    if (bound.has(address) || nodes.has(address) || record?.state !== 'live') continue;
    if (record.reported !== true && !statuses.has(record.status)) continue;
    nodes.set(address, makeNode(address, null, null, record.status));
  }

  for (const [address, node] of nodes) {
    const parent = records.get(address).parent;
    if (!validAddress(parent)) continue;
    node.launchParentKey = runtimeKey(parent);
    if (machineOf(address) === machineOf(parent) && nodes.has(parent)) node.parent = parent;
  }

  // Each node has at most one parent. Walk each path once and suppress all
  // cycle edges before resolving which Space can display a pane-less node.
  const checked = new Set();
  for (const address of nodes.keys()) {
    const path = new Set();
    let cursor = address;
    while (cursor !== null && !checked.has(cursor) && !path.has(cursor)) {
      path.add(cursor);
      cursor = nodes.get(cursor).parent;
    }
    if (path.has(cursor)) {
      const cycleStart = cursor;
      do {
        const member = nodes.get(cursor);
        cursor = member.parent;
        member.parent = null;
      } while (cursor !== cycleStart);
    }
    for (const member of path) checked.add(member);
  }

  const owners = new Map();
  for (const [address, node] of nodes) {
    if (node.nativeSpaceKey !== null) owners.set(address, node.nativeSpaceKey);
  }
  for (const address of nodes.keys()) {
    const path = [];
    let cursor = address;
    while (cursor !== null && !owners.has(cursor)) {
      path.push(cursor);
      cursor = nodes.get(cursor).parent;
    }
    const owner = owners.get(cursor) ?? null;
    for (const member of path) owners.set(member, owner);
  }

  for (const [address, node] of nodes) {
    const owner = owners.get(address);
    if (owner === null) continue;
    const group = forest.get(owner);
    const { parent, ...entry } = node;
    const parentKey = parent !== null && owners.get(parent) === owner ? runtimeKey(parent) : null;
    group.nodes.set(entry.key, { ...entry, parentKey, children: [] });
    if (parentKey === null) group.roots.push(entry.key);
  }
  for (const group of forest.values()) {
    for (const entry of group.nodes.values()) {
      if (entry.parentKey !== null) group.nodes.get(entry.parentKey).children.push(entry.key);
    }
  }
  return forest;
}

function makeNode(address, nativeSpaceKey, paneId, status) {
  return {
    key: runtimeKey(address),
    terminalId: address,
    paneId,
    nativeSpaceKey,
    reportedStatus: statuses.has(status) ? status : 'unknown',
    lifecycle: 'live',
    launchParentKey: null,
    parent: null,
  };
}
export function hierarchyRows(group, expanded, selected) {
  if (!group) return [];
  const ancestors = new Set();
  let parent = group.nodes.get(selected)?.parentKey;
  while (parent && !ancestors.has(parent)) {
    ancestors.add(parent);
    parent = group.nodes.get(parent)?.parentKey;
  }
  const visible = [];
  const pending = [...group.roots].reverse().map(key => [key, 0]);
  while (pending.length) {
    const [key, depth] = pending.pop();
    const node = group.nodes.get(key);
    const open = expanded.has(key);
    visible.push({ node, depth: Math.min(depth, 4), deep: depth > 4, open,
      selected: key === selected, hidesSelection: !open && ancestors.has(key) });
    if (open) {
      for (let i = node.children.length - 1; i >= 0; i--) pending.push([node.children[i], depth + 1]);
    }
  }
  return visible;
}

export function terminalIncarnation(record) {
  return record?.state === 'live' && !record.reason && Number.isSafeInteger(record.created_ms) &&
    Number.isSafeInteger(record.pid) && record.pid > 0 ? JSON.stringify([record.created_ms, record.pid]) : null;
}

export function hierarchyAction(target, group, snapshot) {
  if (!group || JSON.parse(target.spaceKey)[0] !== null || !target.incarnation) return null;
  const node = group.nodes.get(target.agentKey);
  const records = snapshot.terminals.filter(record => record.address === target.terminalId);
  if (!node || node.terminalId !== target.terminalId || node.paneId !== target.paneId ||
      records.length !== 1 || terminalIncarnation(records[0]) !== target.incarnation) return null;
  const panes = snapshot.panes.filter(pane => pane.terminal === node.terminalId ||
    (node.paneId !== null && pane.pane === node.paneId));
  if (node.paneId === null) return panes.length ? null : ['terminal.peek', { terminal: node.terminalId }];
  if (panes.length !== 1 || panes[0].terminal !== node.terminalId ||
      panes[0].pane !== node.paneId || panes[0].tab !== target.tabId) return null;
  return ['pane.focus', { pane: node.paneId }];
}

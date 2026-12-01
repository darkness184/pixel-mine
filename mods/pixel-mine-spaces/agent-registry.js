const key = (...parts) => JSON.stringify(parts);
const validId = value => typeof value === 'string' && value.trim().length > 0;
const statuses = new Set(['working', 'blocked', 'idle', 'done', 'error']);
const layouts = new Set(['ready', 'loading', 'unavailable']);

// A conflicting join is unusable until a subsequent coherent native snapshot.
function indexUnique(records, identify) {
  const index = new Map();
  for (const record of records) {
    if (!record) continue;
    const id = identify(record);
    index.set(id, index.has(id) ? null : record);
  }
  return index;
}

export function projectAgentRegistry(spaces, agents, panes, terminals, machines, lookupCharacter) {
  const machineByName = indexUnique(machines, m => m.name);
  const terminalByAddress = indexUnique(terminals, t => t.address);
  const paneByLocator = indexUnique(panes, p => key(p.tab, p.pane, p.terminal));
  const groups = new Map();
  const owners = new Map();
  const uniqueSpaces = indexUnique(spaces, s => key(s.machine, s.id));
  for (const space of uniqueSpaces.values()) {
    if (!space) continue;
    if (!validId(space.id) || !(space.machine === null || validId(space.machine))) continue;
    const spaceKey = key(space.machine, space.id);
    const layout = machineByName.get(space.machine)?.layout;
    const group = { spaceKey, spaceId: space.id, machine: space.machine,
      availability: layouts.has(layout) ? layout : 'unknown', rows: [],
      counts: { working: 0, blocked: 0, idle: 0, done: 0, error: 0, unknown: 0 } };
    groups.set(spaceKey, group);
    for (const tab of space.tabs ?? []) {
      if (!validId(tab?.id)) continue;
      const locator = key(space.id, tab.id, space.machine);
      owners.set(locator, owners.has(locator) ? null : group);
    }
  }

  const candidates = new Map();
  for (const [nativeOrder, a] of agents.entries()) {
    if (!a || ![a.space, a.tab, a.pane, a.address].every(validId)) continue;
    // Local addresses are bare; remote addresses carry their native machine prefix.
    const slash = a.address.indexOf('/');
    const machine = slash < 0 ? null : a.address.slice(0, slash);
    const group = owners.get(key(a.space, a.tab, machine));
    if (group?.availability !== 'ready') continue;
    const pane = paneByLocator.get(key(a.tab, a.pane, a.address));
    const terminal = terminalByAddress.get(a.address);
    if (!pane || terminal?.state !== 'live') continue;
    const agentKey = key(machine, a.address);
    const previous = candidates.get(agentKey);
    if (previous === null) continue;
    if (previous) {
      if (previous.a.space !== a.space || previous.a.tab !== a.tab || previous.a.pane !== a.pane ||
          previous.a.status !== a.status || previous.a.app !== a.app) candidates.set(agentKey, null);
      continue;
    }
    candidates.set(agentKey, { group, a, terminal, nativeOrder });
  }

  for (const [agentKey, candidate] of candidates) {
    if (!candidate) continue;
    const { group, a, terminal, nativeOrder } = candidate;
    const reportedStatus = statuses.has(a.status) ? a.status : 'unknown';
    const status = terminal.status === 'error' ? 'error' : reportedStatus;
    const provider = validId(a.app) ? a.app : a.program?.agent && a.program.key;
    const row = { agentKey, spaceKey: group.spaceKey, terminalId: a.address, paneId: a.pane,
      tabId: a.tab, nativeOrder, reportedStatus, status, lifecycle: terminal.state,
      ...lookupCharacter(a) };
    if (validId(provider) && provider !== 'agent') row.provider = provider;
    // Cards accepts the explicit per-terminal label. Never carry it across
    // providers or use Cards' screen-derived, current-Space-only cache.
    const model = terminal.labels?.['codex.model'];
    if (/^codex$/i.test(row.provider ?? '') && typeof model === 'string' &&
        /^[\w][\w .()+/-]{1,63}$/.test(model) && model === model.trim() &&
        !/^(codex|agy|antigravity)$/i.test(model)) row.model = model;
    group.rows.push(row);
    group.counts[status]++;
  }
  return groups;
}

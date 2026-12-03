import { ENABLE_ANTIGRAVITY_QUOTA } from './provider-scope.js';

const labels = { working: 'Mining', blocked: 'Needs you', idle: 'Idle', done: 'Finished' };

export function crewFor(agents, space, panes = [], tabs = [], { allowAntigravityQuota = ENABLE_ANTIGRAVITY_QUOTA } = {}) {
  const members = agents
    .filter(a => a.space === space && a.pane && a.address)
    .filter(a => a.program?.agent !== false || a.app || a.status != null);
  const reportedPanes = new Set(members.map(agent => agent.pane));
  const tabsById = new Map(tabs.map(tab => [tab.id, tab]));
  for (const pane of panes) {
    const tab = tabsById.get(pane.tab);
    if (!tab || !pane.pane || !pane.terminal || reportedPanes.has(pane.pane)) continue;
    // OpenCode's TUI sets these titles even when Herdr only detects the surrounding shell.
    if (pane.app || pane.status != null || !/^(?:OpenCode$|OC \| \S)/.test(pane.title?.trim() ?? '')) continue;
    members.push({
      pane: pane.pane, address: pane.terminal, app: 'opencode', status: null,
      title: pane.title, tab_name: tab.name,
    });
  }

  return members.map(a => {
    const identity = [a.app, a.program?.key, a.program?.name];
    const isCodex = identity.some(value => /^codex\b/i.test(value ?? ''));
    const isAgy = identity.some(value => /^(?:antigravity|agy)(?:\.exe)?(?:$|[ -])/i.test(value ?? ''));
    const isClaude = identity.some(value => /^claude\b/i.test(value ?? ''));
    const isGemini = identity.some(value => /^gemini\b/i.test(value ?? ''));
    const isOpenCode = identity.some(value => /^opencode\b/i.test(value ?? ''));
    const provider = isCodex ? 'codex'
      : isAgy ? 'antigravity'
      : isClaude ? 'claude'
      : isGemini ? 'gemini'
      : isOpenCode ? 'opencode'
      : null;
    return {
      pane: a.pane, address: a.address, space, status: a.status,
      provider,
      isCodex, quotaProvider: isCodex ? 'codex' : (allowAntigravityQuota && isAgy) ? 'agy' : null,
      isOpenCode,
      name: a.title || a.program?.name || a.tab_name || 'Miner',
      label: Object.hasOwn(labels, a.status) ? labels[a.status] : 'Status unknown',
    };
  });
}

export function focusTarget(worker, live) {
  return live.find(a => a.space === worker.space && a.address === worker.address && a.pane === worker.pane)?.pane;
}

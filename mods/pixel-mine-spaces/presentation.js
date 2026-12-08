const generated = /(?:^|[-_])(?:[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}|[\da-f]{20,})$|^(?:sp|space-)[\da-f]{20,}$/i;

function nameFromFolder(folder) {
  return folder?.split(/[\\/]/).filter(Boolean).at(-1) ?? '';
}

const MAX_SPACES_HEIGHT = 360;
const DEFAULT_SPACES_WEIGHT = 100;

export function spacesPanelHeight(rowCount) {
  return Math.max(84, Math.min(156, 43 + Math.max(1, rowCount) * 30));
}

export function spacesExpandedSize(savedSize) {
  if (savedSize?.startsWith('weight:')) {
    const weight = Number(savedSize.slice(7));
    if (Number.isFinite(weight) && weight > 0) return { weight };
  }
  const px = Number(savedSize);
  if (Number.isFinite(px) && px >= 84 && px <= MAX_SPACES_HEIGHT) return { px: Math.round(px) };
  return { weight: DEFAULT_SPACES_WEIGHT };
}

export function describeSpaces(spaces, repoNames = new Map()) {
  const result = new Map();
  const groups = new Map();
  for (const space of spaces) {
    const fullName = space.name;
    const name = fullName.trim().replace(/\s+/g, ' ');
    const candidate = [repoNames.get(space.id), nameFromFolder(space.folder)]
      .find(text => text && text !== '~' && !generated.test(text));
    const label = (!space.named && (!name || generated.test(name)) && candidate) || name || 'Space';
    result.set(space.id, { label, fullName, suffix: '' });
    const key = label.toLowerCase();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(space.id);
  }

  for (const ids of groups.values()) {
    if (ids.length === 1) continue;
    let width = 5;
    while (new Set(ids.map(id => id.slice(-width))).size < ids.length) width++;
    for (const id of ids) result.get(id).suffix = '#' + id.slice(-width);
  }
  return result;
}

export function navigationTarget(ids, focused, key) {
  if (!ids.length) return undefined;
  if (key === 'home') return ids[0];
  if (key === 'end') return ids.at(-1);
  if (key !== 'up' && key !== 'down') return undefined;
  const index = ids.indexOf(focused);
  if (index === -1) return ids[0];
  const next = index + (key === 'up' ? -1 : 1);
  return ids[Math.max(0, Math.min(ids.length - 1, next))];
}

// Separate shared keys allow independent Space updates without rewriting a global map.
export const treePreferenceKey = spaceKey => 'pixel-mine.space-tree-preferences.v1.' + spaceKey;

export function treePreference(raw) {
  return {
    expanded: raw?.version === 1 && raw.expanded === true,
    hierarchy: raw?.version === 1 && raw.hierarchy === true,
    sort: raw?.version === 1 && raw.sort === 'attention' ? 'attention' : 'native',
  };
}

export function sortedAgentRows(rows, mode) {
  if (mode !== 'attention') return rows;
  const priority = { error: 0, blocked: 1, working: 2, idle: 3 };
  const rank = row => priority[row.status] ?? 4;
  return [...rows].sort((a, b) => rank(a) - rank(b) || a.nativeOrder - b.nativeOrder);
}
function labelText(value, limit) {
  // At most two UTF-16 code units per scalar. Bound work before scanning.
  if (typeof value !== 'string' || value.length > limit * 2 ||
      /[\p{Cc}\p{Cs}\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069]/u.test(value)) return undefined;
  const text = value.trim();
  return text && [...text].length <= limit ? text : undefined;
}

export function terminalDisplayLabels(labels) {
  const displayName = labelText(labels?.['pixel-mine.v1.display-name'], 96);
  const role = labelText(labels?.['pixel-mine.v1.role'], 48);
  return { ...(displayName && { displayName }), ...(role && { role }) };
}

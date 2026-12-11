// Pure, deterministic native GPUI-kit layout and screen-space nameplate placement helpers
// for Sakura Island V3 (Task 18B). Never mutates canonical actor map coordinates.

export const WORLD_SHELF_COMPACT_KEY = 'pixel-mine.world-shelf-compact.v1';
export const SPACES_EXPANDED_HEIGHT_KEY = 'pixel-mine.spaces-expanded-height.v1';
export const WORLD_LABEL_MODE_KEY = 'pixel-mine.world-labels.mode';
export const WORLD_LABEL_MODES = Object.freeze(['minimal', 'hidden', 'full']);
export const DEFAULT_WORLD_LABEL_MODE = 'minimal';
export const COMPACT_SHELF_HEIGHT = 28;
export const CAMERA_ROW_HEIGHT = 28;
export const CAMERA_EXPANDED_HEIGHT = 56;

export function normalizeWorldLabelMode(value, fallback = DEFAULT_WORLD_LABEL_MODE) {
  if (typeof value === 'string') {
    const v = value.trim().toLowerCase();
    if (v === 'minimal' || v === 'hidden' || v === 'full') return v;
  }
  return fallback;
}

const PROVIDER_IDENTITIES = Object.freeze({
  codex: Object.freeze({
    id: 'codex', label: 'Codex', short: 'CX',
    accent: '#7CD4FF', badgeBg: '#0E2A3D', badgeBorder: '#4FB8F0',
    lightBg: '#E3F5FF', lightFg: '#0B4D75', lightBorder: '#2E8BC0',
  }),
  claude: Object.freeze({
    id: 'claude', label: 'Claude', short: 'CL',
    accent: '#FFB074', badgeBg: '#3B2312', badgeBorder: '#E8924F',
    lightBg: '#FFF0E3', lightFg: '#8C420E', lightBorder: '#C76A24',
  }),
  gemini: Object.freeze({
    id: 'gemini', label: 'Gemini', short: 'GM',
    accent: '#C6A4FF', badgeBg: '#271944', badgeBorder: '#9D75EE',
    lightBg: '#F1E8FF', lightFg: '#542A9E', lightBorder: '#7D4FD1',
  }),
  antigravity: Object.freeze({
    id: 'antigravity', label: 'Antigravity', short: 'AG',
    accent: '#FF8AC8', badgeBg: '#3D1530', badgeBorder: '#F264B0',
    lightBg: '#FFE8F5', lightFg: '#9E1E63', lightBorder: '#D44292',
  }),
  opencode: Object.freeze({
    id: 'opencode', label: 'OpenCode', short: 'OC',
    accent: '#7CE8A8', badgeBg: '#123322', badgeBorder: '#47C97E',
    lightBg: '#E6FAEE', lightFg: '#136339', lightBorder: '#2C9960',
  }),
  neutral: Object.freeze({
    id: 'neutral', label: 'Agent', short: '?',
    accent: '#D4CBE8', badgeBg: '#241D35', badgeBorder: '#8D80AD',
    lightBg: '#EFEBF7', lightFg: '#4B3E6B', lightBorder: '#7D6FA3',
  }),
});

// Resolve a compact public provider identity badge from trusted worker metadata without
// exposing any private integration paths, credentials, or quota details.
export function resolveWorkerProviderIdentity(worker) {
  if (!worker || typeof worker !== 'object') return PROVIDER_IDENTITIES.neutral;
  if (typeof worker.provider === 'string') {
    const p = worker.provider.trim().toLowerCase();
    if (p === 'codex') return PROVIDER_IDENTITIES.codex;
    if (p === 'antigravity' || p === 'agy') return PROVIDER_IDENTITIES.antigravity;
    if (p === 'claude') return PROVIDER_IDENTITIES.claude;
    if (p === 'gemini') return PROVIDER_IDENTITIES.gemini;
    if (p === 'opencode') return PROVIDER_IDENTITIES.opencode;
  }
  if (worker.isCodex) return PROVIDER_IDENTITIES.codex;
  if (worker.quotaProvider === 'agy') return PROVIDER_IDENTITIES.antigravity;
  if (worker.isOpenCode) return PROVIDER_IDENTITIES.opencode;
  const hay = [
    worker.agent,
    worker.app,
    worker.program?.key,
    worker.program?.name,
    worker.agentType,
    worker.tool,
    worker.command,
    worker.title,
    worker.name,
  ]
    .filter(v => typeof v === 'string' && v.trim())
    .join(' ')
    .toLowerCase();
  if (!hay) return PROVIDER_IDENTITIES.neutral;
  if (/\bcodex\b|openai/.test(hay)) return PROVIDER_IDENTITIES.codex;
  if (/antigravity|\bagy\b/.test(hay)) return PROVIDER_IDENTITIES.antigravity;
  if (/\bclaude\b|anthropic/.test(hay)) return PROVIDER_IDENTITIES.claude;
  if (/\bgemini\b/.test(hay)) return PROVIDER_IDENTITIES.gemini;
  if (/opencode/.test(hay)) return PROVIDER_IDENTITIES.opencode;
  return PROVIDER_IDENTITIES.neutral;
}

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

function parseBoolFlag(value) {
  if (typeof value === 'boolean') return value;
  if (value === '1' || value === 'true') return true;
  if (value === '0' || value === 'false') return false;
  return undefined;
}

export function isCompactShelfEnabled({ options, readShared, readLocal, experimentalStage = false } = {}) {
  const fromOpt = parseBoolFlag(options?.compactShelf);
  if (fromOpt !== undefined) return fromOpt;
  if (typeof readShared === 'function') {
    try {
      const fromShared = parseBoolFlag(readShared(WORLD_SHELF_COMPACT_KEY));
      if (fromShared !== undefined) return fromShared;
    } catch {}
  }
  if (typeof readLocal === 'function') {
    try {
      const fromLocal = parseBoolFlag(readLocal(WORLD_SHELF_COMPACT_KEY));
      if (fromLocal !== undefined) return fromLocal;
    } catch {}
  }
  // Default to compact shelf in experimental Sakura Island mode to maximize usable stage area;
  // preserve full decorative shelf in Phase 2 legacy World view.
  return !!experimentalStage;
}

export function computeHeaderLayout(width) {
  const w = Number.isFinite(width) ? width : 395;
  if (w < 160) {
    return {
      mode: 'rail',
      showTitle: false,
      showSubtitle: false,
      logoSize: 32,
      titleSize: 14,
      padX: 6,
      gap: 4,
      btnH: 26,
      btnPadX: 6,
      btnTextSize: 11,
      themeLabel: null,
      effectsLabel: '✦',
      settingsSize: 26,
    };
  }
  if (w < 310) {
    // Guarantees one-line "Pixel Mine" title + accessible Theme, FX, Settings controls at 268 px
    return {
      mode: 'compact',
      showTitle: true,
      showSubtitle: false,
      logoSize: 28,
      titleSize: 14,
      padX: 8,
      gap: 4,
      btnH: 26,
      btnPadX: 6,
      btnTextSize: 11,
      themeLabel: 'Theme',
      effectsLabel: 'FX',
      settingsSize: 26,
    };
  }
  if (w < 345) {
    return {
      mode: 'medium',
      showTitle: true,
      showSubtitle: false,
      logoSize: 30,
      titleSize: 15,
      padX: 10,
      gap: 5,
      btnH: 28,
      btnPadX: 7,
      btnTextSize: 11,
      themeLabel: 'Theme',
      effectsLabel: 'Effects',
      settingsSize: 28,
    };
  }
  return {
    mode: 'full',
    showTitle: true,
    showSubtitle: true,
    logoSize: 34,
    titleSize: 16,
    padX: 12,
    gap: 6,
    btnH: 28,
    btnPadX: 8,
    btnTextSize: 12,
    themeLabel: 'Theme',
    effectsLabel: 'Effects',
    settingsSize: 28,
  };
}

export function computeCompactSpacesHeight(rowCount, {
  minPx = 84,
  maxCompactPx = 156,
  headerPx = 31,
  rowPx = 30,
  padPx = 12,
} = {}) {
  const rows = Math.max(1, Math.floor(Number.isFinite(rowCount) ? rowCount : 1));
  return clamp(headerPx + rows * rowPx + padPx, minPx, maxCompactPx);
}

export function computeCameraToolbarLayout(stageWidth, mode = 'explore', panExpanded = false) {
  const w = Number.isFinite(stageWidth) ? stageWidth : 377;
  const isOverview = mode === 'overview';
  const showSecondary = !isOverview && !!panExpanded;
  return {
    compact: w < 355,
    narrow: w < 285,
    fitInPrimaryRow: w >= 365,
    showSecondary,
    rows: showSecondary ? 2 : 1,
    height: showSecondary ? CAMERA_EXPANDED_HEIGHT : CAMERA_ROW_HEIGHT,
  };
}

// Pure hover/selection visual contract for Sakura Island characters:
// Sprites NEVER show circular or rectangular hover fills/rings; selection highlight lives on the nameplate.
export function stageCharacterVisualState(worker, pos) {
  const selected = !!worker?.active;
  const followed = !!pos?.isFollowed;
  return {
    spriteHoverBackground: false,
    spriteHoverRing: false,
    spriteHoverOpacityChange: false,
    nameplateSelectedHighlight: selected,
    nameplateFollowAccent: followed,
    nameplateHoverAccent: true,
  };
}

// Derive canonical logical stage dimensions from measured GPUI container size (via on_size_change)
// when available, or fall back gracefully before the first layout measurement pass.
export function computeStageDimensions({
  measuredBox = null,
  fallbackWidth = 395,
  spacesH = 184,
  toolbarH = CAMERA_ROW_HEIGHT,
  shelfH = COMPACT_SHELF_HEIGHT,
  mode = 'explore',
} = {}) {
  const measuredW = Number.isFinite(measuredBox?.width) && measuredBox.width > 0
    ? Math.round(measuredBox.width)
    : null;
  const measuredH = Number.isFinite(measuredBox?.height) && measuredBox.height > 0
    ? Math.round(measuredBox.height)
    : null;

  const width = measuredW ?? Math.max(120, Math.round((Number.isFinite(fallbackWidth) ? fallbackWidth : 395) - 18));
  // Fallback when on_size_change hasn't fired yet (frame 0 or unit tests)
  const fallbackAvailH = Math.max(
    180,
    Math.round(470 - toolbarH - shelfH - Math.max(0, spacesH - 184)),
  );
  const availH = measuredH ?? fallbackAvailH;

  if (mode === 'overview') {
    // Contain-fit panel sized sensibly around the 3:2 island so Overview avoids giant vertical letterbox bars
    const idealOverviewH = Math.max(168, Math.round((width * 2) / 3) + 16);
    const height = Math.max(1, Math.min(availH, idealOverviewH));
    return { width, height, availableHeight: availH, measured: measuredW !== null && measuredH !== null };
  }

  return {
    width,
    height: Math.max(1, availH),
    availableHeight: availH,
    measured: measuredW !== null && measuredH !== null,
  };
}

export function computeWorldHudBounds(width, height) {
  const short = height < 88;
  const inset = short ? 4 : 8;
  const size = short ? 28 : 32;
  const topRightWidth = 52 + 4 + size;
  const bottomLeftWidth = 2 * size + 4;
  const bottom = height - inset - size;
  return {
    map: { x: inset, y: inset, w: size, h: size },
    zoom: { x: width - inset - topRightWidth, y: inset, w: topRightWidth, h: size },
    shelf: { x: inset, y: bottom, w: bottomLeftWidth, h: size },
    crosshair: { x: width - inset - size, y: bottom, w: size, h: size },
  };
}

// Screen-space UI can shift to the nearest clear position without moving its actor or map anchor.
export function avoidWorldHud(rect, bounds, width, height, geometry = null) {
  const regions = geometry ?? bounds.flatMap(b => [[b.x - 2, b.x + b.w + 2, b.y - 2, b.y + b.h + 2]]);
  const blocked = (x, y) => {
    const left = x - 2, right = x + rect.w + 2, top = y - 2, bottom = y + rect.h + 2;
    for (let i = 0; i < regions.length; i++) {
      const b = regions[i];
      const ix = Math.min(right, b[1]) - Math.max(left, b[0]);
      if (ix <= 0) continue;
      const iy = Math.min(bottom, b[3]) - Math.max(top, b[2]);
      if (iy > 0 && ix * iy) return true;
    }
    return false;
  };
  if (!blocked(rect.x, rect.y)) return rect;
  const maxX = width - rect.w - 4;
  const maxY = height - rect.h - 4;
  if (maxX < 4 || maxY < 4) return null;
  const xChoices = [rect.x, ...bounds.flatMap(b => [b.x - rect.w - 4, b.x + b.w + 4])].map(x => clamp(x, 4, maxX));
  const yChoices = [rect.y, ...bounds.flatMap(b => [b.y - rect.h - 4, b.y + b.h + 4])].map(y => clamp(y, 4, maxY));
  let nearest = null;
  let distance = Infinity;
  for (const x of xChoices) {
    for (const y of yChoices) {
      const shift = (x - rect.x) ** 2 + (y - rect.y) ** 2;
      // A tie or farther candidate cannot replace the current nearest result.
      if (shift >= distance || blocked(x, y)) continue;
      nearest = { ...rect, x, y };
      distance = shift;
    }
  }
  return nearest;
}

function rectOverlapArea(a, b, pad = 2) {
  const ix = Math.min(a.x + a.w + pad, b.x + b.w + pad) - Math.max(a.x - pad, b.x - pad);
  if (ix <= 0) return 0;
  const iy = Math.min(a.y + a.h + pad, b.y + b.h + pad) - Math.max(a.y - pad, b.y - pad);
  if (iy <= 0) return 0;
  return ix * iy;
}

export const LABEL_MAX_DISPLACEMENT = Object.freeze({
  indicator: 68,
  compact: 52,
  warning: 72,
  full: 80,
  hudEscape: 84,
});

function statusKindOf(worker) {
  const raw = (worker?.status?.kind ?? worker?.status?.label ?? '').toLowerCase();
  if (raw === 'error') return 'error';
  if (raw === 'blocked' || raw === 'needs you') return 'blocked';
  if (raw === 'working' || raw === 'mining') return 'working';
  if (raw === 'done' || raw === 'completed' || raw === 'finished') return 'done';
  return 'idle';
}

function labelPriority(pos, worker) {
  const kind = statusKindOf(worker);
  if (kind === 'error' || kind === 'blocked') return 5;
  if (worker.active) return 4;
  if (worker.hovered) return 3;
  if (kind === 'working') return 2;
  return 1;
}

function cleanTruncate(text, maxChars) {
  const chars = Array.from(String(text || ''));
  if (chars.length <= maxChars) return chars.join('');
  return chars.slice(0, Math.max(1, maxChars - 1)).join('') + '…';
}

function buildDuplicateDisambiguators(items) {
  const groups = new Map();
  for (const item of items) {
    const base = (item.worker.displayName ?? item.worker.character?.name ?? 'Miner').trim() || 'Miner';
    const norm = base.toLowerCase();
    if (!groups.has(norm)) groups.set(norm, []);
    groups.get(norm).push(item);
  }
  const map = new Map();
  for (const group of groups.values()) {
    if (group.length <= 1) continue;
    const sorted = [...group].sort((a, b) => a.pos.key.localeCompare(b.pos.key));
    sorted.forEach((item, idx) => {
      map.set(item.pos.key, idx + 1);
    });
  }
  return map;
}

function resolveNames(worker, duplicateIndex) {
  const rawFull = (worker.displayName ?? worker.character?.name ?? 'Miner').trim() || 'Miner';
  const words = rawFull.split(/\s+/);
  const rawFirst = (words[0].length <= 2 && words.length > 1) ? `${words[0]} ${words[1]}` : (words[0] || rawFull);
  const suffix = duplicateIndex ? ` #${duplicateIndex}` : '';
  const fullName = rawFull + suffix;
  const shortName = rawFirst + suffix;
  return { rawFull, fullName, shortName };
}

function estimateLabelBox(mode, names, statusKind, statusLabel, maxTileW) {
  if (mode === 'minimal') {
    // Fixed logical-pixel footprint (independent of world zoom) for crisp CX/AG/CL/GM/OC/? + status dot
    return { w: 36, h: 18, text: '' };
  }
  if (mode === 'indicator') {
    return { w: 14, h: 14, text: '' };
  }
  if (mode === 'warning-compact') {
    const text = statusKind === 'error' ? '! Error' : '! Blocked';
    const estW = clamp(18 + text.length * 6.5, 56, 78);
    return { w: Math.round(estW), h: 19, text };
  }
  if (mode === 'warning') {
    const tag = statusKind === 'error' ? 'Error' : 'Blocked';
    const shortPart = cleanTruncate(names.shortName, 11);
    const text = `! ${tag} · ${shortPart}`;
    const estW = clamp(20 + text.length * 6.0, 82, Math.max(104, Math.min(148, maxTileW + 46)));
    return { w: Math.round(estW), h: 20, text };
  }
  if (mode === 'compact') {
    const text = cleanTruncate(names.shortName, 12);
    const estW = clamp(20 + text.length * 6.3, 46, Math.max(76, Math.min(96, maxTileW)));
    return { w: Math.round(estW), h: 18, text };
  }
  // Full two-line details are reserved for selected or hovered characters.
  const display = cleanTruncate(names.fullName, 22);
  const line1 = 18 + display.length * 6.3;
  const line2 = 24 + (statusLabel || '').length * 6.2;
  const estW = clamp(Math.max(line1, line2), 72, Math.max(94, Math.min(156, maxTileW + 58)));
  return { w: Math.round(estW), h: 32, text: display };
}

function anchorDistanceOf(rect, pos) {
  const cx = rect.x + rect.w / 2;
  const cy = rect.y + rect.h / 2;
  return Math.hypot(cx - pos.screenX, cy - pos.screenY);
}

// Deterministic bounded screen-space label placement with adaptive density.
// Sparse scenes retain readable names; crowded screen regions degrade ordinary Idle/Working
// labels to tight status indicators while preserving clear amber/red warnings and full
// details on selected or hovered characters. Never mutates canonical actor coords.
export function layoutStageLabels(projected, workers, {
  stageWidth = 377,
  stageHeight = 400,
  spriteSize = 62,
  tileW = 96,
  zoom = 1.0,
  occupiedRects = [],
  hudBounds = [],
  previousLabels = null,
  labelMode = 'full',
} = {}) {
  const effectiveLabelMode = normalizeWorldLabelMode(labelMode, 'full');
  const margin = 4;
  const items = [];
  for (const pos of projected) {
    if (!pos?.visible) continue;
    if (!Number.isFinite(pos.screenX) || !Number.isFinite(pos.screenY)) continue;
    // Never render floating labels for actors whose projected anchor is outside the viewport.
    if (pos.screenX < -spriteSize * 0.5 || pos.screenX > stageWidth + spriteSize * 0.5 ||
        pos.screenY < -4 || pos.screenY > stageHeight + spriteSize * 0.6) {
      continue;
    }
    const worker = workers.get(pos.key);
    if (!worker) continue;
    const kind = statusKindOf(worker);
    const prio = labelPriority(pos, worker);
    const isWarning = kind === 'error' || kind === 'blocked';
    const compactContext = !!(pos.aboard || pos.swimming);
    // Normal swimming/aboard passengers stay compact even if their tab is active;
    // intentional hover inspection and Blocked/Error warnings always preserve full visibility.
    const fullRequired = !!worker.hovered || (!!worker.active && (!compactContext || isWarning));
    items.push({ pos, worker, kind, prio, fullRequired, isWarning, compactContext, localNeighbors: 0 });
  }

  // Measure actual screen-space congestion rather than total registered worker count alone.
  const crowdRadiusX = Math.max(66, Math.round(spriteSize * 1.45));
  const crowdRadiusY = Math.max(46, Math.round(spriteSize * 1.05));
  for (let i = 0; i < items.length; i++) {
    let neighbors = 0;
    const a = items[i].pos;
    for (let j = 0; j < items.length; j++) {
      if (i === j) continue;
      const b = items[j].pos;
      if (Math.abs(a.screenX - b.screenX) <= crowdRadiusX && Math.abs(a.screenY - b.screenY) <= crowdRadiusY) {
        neighbors++;
      }
    }
    items[i].localNeighbors = neighbors;
  }

  const stageArea = Math.max(1, stageWidth * stageHeight);
  const labelFootprintRatio = (items.length * 68 * 24) / stageArea;
  const denseViewport = items.length >= 7 && labelFootprintRatio >= 0.08;
  const duplicateIndexByKey = buildDuplicateDisambiguators(items);

  // Warnings, selected, hovered, working, idle; deterministic tie-break by key.
  items.sort((a, b) => (b.prio - a.prio) || a.pos.key.localeCompare(b.pos.key));

  const placedRects = occupiedRects
    .filter(r => r && Number.isFinite(r.x) && Number.isFinite(r.y) && r.w > 0 && r.h > 0)
    .map(r => ({ x: r.x, y: r.y, w: r.w, h: r.h, prio: 6 }));

  // Geometry belongs only to this placement pass; preserve arithmetic order.
  const padded = r => [r.x - 2, r.x + r.w + 2, r.y - 2, r.y + r.h + 2];
  const hudGeometry = hudBounds.filter(() => true).map(padded);
  const placedGeometry = placedRects.map(padded);

  const byLeft = (a, b) => a[0] - b[0];
  // Maintain a single incrementally sorted obstacle list across the pass (A1) so radial
  // searches avoid repeated concat/filter/sort allocations while preserving exact order.
  const sortedGeometry = [];
  for (let i = 0; i < hudGeometry.length; i++) {
    const b = hudGeometry[i];
    if (b[1] > b[0] && b[3] > b[2]) sortedGeometry.push(b);
  }
  for (let i = 0; i < placedGeometry.length; i++) {
    const b = placedGeometry[i];
    if (b[1] > b[0] && b[3] > b[2]) sortedGeometry.push(b);
  }
  sortedGeometry.sort(byLeft);
  const insertSortedGeometry = b => {
    if (!(b[1] > b[0] && b[3] > b[2])) return;
    let lo = 0;
    let hi = sortedGeometry.length;
    const left = b[0];
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (sortedGeometry[mid][0] <= left) lo = mid + 1;
      else hi = mid;
    }
    sortedGeometry.splice(lo, 0, b);
  };
  const radialRow = [];
  const results = new Map();

  const tryPlace = (item, mode, w, h, avoidRects) => {
    const { pos, worker } = item;
    const maxX = Math.max(margin, stageWidth - w - margin);
    const maxY = Math.max(margin, stageHeight - h - margin);
    const isIndicator = mode === 'indicator' || mode === 'minimal';
    const baseX = Math.round(pos.screenX - w / 2);
    const baseY = isIndicator ? Math.round(pos.screenY + 1) : Math.round(pos.screenY + 2);
    const aboveY = Math.round(pos.screenY - spriteSize - h - 2);
    const shoulderY = Math.round(pos.screenY - Math.round(spriteSize * 0.55) - h / 2);

    const hudAtAnchor = hudBounds.some(b => rectOverlapArea({ x: clamp(baseX, margin, maxX), y: clamp(baseY, margin, maxY), w, h }, b, 2) > 0);
    const baseLimit = isIndicator
      ? LABEL_MAX_DISPLACEMENT.indicator
      : mode === 'compact'
        ? LABEL_MAX_DISPLACEMENT.compact
        : (mode === 'warning' || mode === 'warning-compact')
          ? LABEL_MAX_DISPLACEMENT.warning
          : LABEL_MAX_DISPLACEMENT.full;
    const maxDist = hudAtAnchor ? Math.max(baseLimit, LABEL_MAX_DISPLACEMENT.hudEscape) : baseLimit;

    const candidates = isIndicator ? [
      { x: baseX, y: baseY, penalty: 0 },
      { x: baseX + 16, y: baseY, penalty: 3 },
      { x: baseX - 16, y: baseY, penalty: 3 },
      { x: baseX, y: baseY + 14, penalty: 5 },
      { x: baseX + 18, y: shoulderY, penalty: 6 },
      { x: baseX - 18, y: shoulderY, penalty: 6 },
      { x: baseX, y: aboveY, penalty: 8 },
      { x: baseX + 26, y: baseY + 10, penalty: 10 },
      { x: baseX - 26, y: baseY + 10, penalty: 10 },
    ] : [
      { x: baseX, y: baseY, penalty: 0 },
      { x: baseX, y: aboveY, penalty: 5 },
      { x: baseX, y: baseY + 18, penalty: 6 },
      { x: baseX - 22, y: baseY, penalty: 7 },
      { x: baseX + 22, y: baseY, penalty: 7 },
      { x: baseX - 26, y: aboveY, penalty: 10 },
      { x: baseX + 26, y: aboveY, penalty: 10 },
      { x: baseX - 32, y: baseY + 14, penalty: 12 },
      { x: baseX + 32, y: baseY + 14, penalty: 12 },
      { x: baseX, y: baseY + 30, penalty: 15 },
    ];

    const previous = previousLabels?.get(pos.key);
    const prevNear = previous && Math.abs(pos.screenX - previous.anchorX) < 8 && Math.abs(pos.screenY - previous.anchorY) < 8;
    if (prevNear) {
      if (worker.hovered && previous.mode !== 'full' && mode === 'full') {
        // Keep the expanded hover card centered directly over the hovered compact/indicator label
        // so the pointer never slips off the target during expansion.
        const pcx = previous.left + previous.width / 2;
        const pcy = previous.top + previous.height / 2;
        candidates.unshift({ x: Math.round(pcx - w / 2), y: Math.round(pcy - h / 2), penalty: -4, keepUnderPointer: true });
      } else if (previous.mode === mode) {
        candidates.unshift({ x: previous.left, y: previous.top, penalty: -3, isPrevious: true });
      }
    }

    let best = null;
    for (const c of candidates) {
      const clamped = { x: clamp(c.x, margin, maxX), y: clamp(c.y, margin, maxY), w, h };
      const rect = avoidWorldHud(clamped, hudBounds, stageWidth, stageHeight, hudGeometry);
      if (!rect) continue;
      const dist = anchorDistanceOf(rect, pos);
      const limit = c.isPrevious ? maxDist + 8 : maxDist;
      if (dist > limit && !c.keepUnderPointer) continue;

      let overlap = 0;
      let hitsHighPrio = false;
      const left = rect.x - 2, right = rect.x + rect.w + 2;
      const top = rect.y - 2, bottom = rect.y + rect.h + 2;
      for (let i = 0; i < avoidRects.length; i++) {
        const other = avoidRects[i], b = placedGeometry[i];
        const ix = Math.min(right, b[1]) - Math.max(left, b[0]);
        if (ix <= 0) continue;
        const iy = Math.min(bottom, b[3]) - Math.max(top, b[2]);
        const area = iy <= 0 ? 0 : ix * iy;
        if (area > 0) {
          overlap += area * (other.prio >= 2 ? 4 : 1);
          if (other.prio >= 2) hitsHighPrio = true;
        }
      }
      const edgeShift = Math.abs(rect.x - c.x) + Math.abs(rect.y - c.y);
      const score = overlap * 12 + c.penalty + dist * 0.22 + edgeShift * 0.2;
      if (!best || score < best.score) {
        best = { x: rect.x, y: rect.y, w, h, overlap, hitsHighPrio, dist, score };
      }
      if (overlap === 0 && c.penalty <= 0 && edgeShift === 0) break;
    }

    // Tight local radial search strictly within maxDist (NEVER scans across the viewport or ocean).
    if (!best || best.overlap > 0) {
      const stepX = isIndicator ? 6 : 12;
      const stepY = isIndicator ? 6 : 12;
      const minX = clamp(Math.floor(pos.screenX - maxDist - w / 2), margin, maxX);
      const endX = clamp(Math.ceil(pos.screenX + maxDist - w / 2), margin, maxX);
      const minY = clamp(Math.floor(pos.screenY - maxDist - h / 2), margin, maxY);
      const endY = clamp(Math.ceil(pos.screenY + maxDist - h / 2), margin, maxY);
      let localFree = null;
      // Exact row projection: include every padded rectangle intersecting this
      // candidate row, then sweep its horizontal intervals in candidate order.
      // No quantization, cross-frame state or change to weighted candidate scoring.
      const geometry = sortedGeometry;
      const row = radialRow;
      for (let y = minY; y <= endY; y += stepY) {
        const top = y - 2, bottom = y + h + 2;
        row.length = 0;
        for (let i = 0; i < geometry.length; i++) {
          const bounds = geometry[i];
          if (bottom > bounds[2] && bounds[3] > top) row.push(bounds);
        }
        let first = 0;
        for (let x = minX; x <= endX; x += stepX) {
          const left = x - 2, right = x + w + 2;
          while (first < row.length && row[first][1] <= left) first++;
          if (first < row.length && right > row[first][0]) {
            // Every remaining lattice point before this interval's right edge
            // is blocked by that same rectangle. Skip only proven collisions.
            const skip = Math.floor((row[first][1] + 2 - x) / stepX);
            if (skip > 1) x += (skip - 1) * stepX;
            continue;
          }
          const dist = Math.hypot(x + w / 2 - pos.screenX, y + h / 2 - pos.screenY);
          if (dist > maxDist || (localFree && dist >= localFree.dist)) continue;
          if (!localFree || dist < localFree.dist) {
            localFree = { x, y, w, h, overlap: 0, hitsHighPrio: false, dist, score: dist };
          }
        }
      }
      if (localFree) return localFree;
    }

    return best;
  };

  for (const item of items) {
    const { pos, worker, kind, prio, fullRequired, isWarning, compactContext, localNeighbors } = item;
    const dupIdx = duplicateIndexByKey.get(pos.key) ?? null;
    const names = resolveNames(worker, dupIdx);
    const crowded = denseViewport || localNeighbors >= 1;

    // Choose desired mode sequence based on priority + actual screen-space congestion:
    // - Selected / Hovered: full name + status (degrades only if physically impossible)
    // - Blocked / Error: clear amber/red warning (degrades to warning-compact "! Blocked" / "! Error", never "! A...er")
    // - Swimming / Aboard (normal): compact single-line pill or dot indicator (never giant 2-line card)
    // - Crowded Idle / Working: compact status indicator directly beside actor (neutral for Idle, purple for Working)
    // - Sparse Idle / Working: readable short name pill (degrades to indicator on local collision)
    let modeOrder;
    if (effectiveLabelMode === 'hidden') {
      if (worker.hovered) {
        modeOrder = isWarning ? ['full', 'warning', 'warning-compact'] : ['full', 'compact', 'indicator'];
      } else if (isWarning) {
        modeOrder = ['warning', 'warning-compact'];
      } else {
        continue;
      }
    } else if (effectiveLabelMode === 'minimal') {
      if (worker.hovered) {
        modeOrder = isWarning ? ['full', 'warning', 'warning-compact'] : ['full', 'compact', 'indicator'];
      } else if (isWarning) {
        modeOrder = ['warning', 'warning-compact'];
      } else {
        modeOrder = ['minimal', 'indicator'];
      }
    } else if (fullRequired) {
      modeOrder = isWarning ? ['full', 'warning', 'warning-compact'] : ['full', 'compact', 'indicator'];
    } else if (isWarning) {
      modeOrder = ['warning', 'warning-compact'];
    } else if (compactContext) {
      modeOrder = ['compact', 'indicator'];
    } else if (crowded) {
      modeOrder = ['indicator'];
    } else {
      modeOrder = ['compact', 'indicator'];
    }

    let chosenMode = modeOrder[0];
    let chosenBox = null;
    let chosen = null;

    for (const candidateMode of modeOrder) {
      const box = estimateLabelBox(candidateMode, names, kind, worker.status?.label, tileW);
      const placed = tryPlace(item, candidateMode, box.w, box.h, placedRects);
      if (!placed) continue;
      if (!chosen || (chosen.overlap > 0 && placed.overlap < chosen.overlap)) {
        chosenMode = candidateMode;
        chosenBox = box;
        chosen = placed;
      }
      if (placed.overlap === 0) {
        chosenMode = candidateMode;
        chosenBox = box;
        chosen = placed;
        break;
      }
    }

    // Critical warnings & active/hovered labels must always stay visible near their actor even if
    // a physically packed cluster causes minor overlap; ordinary labels yield cleanly instead of colliding.
    if (!chosen) continue;
    if (!isWarning && !fullRequired && chosen.overlap > 0) {
      continue;
    }

    const previous = previousLabels?.get(pos.key);
    const retained = previous && previous.left === chosen.x && previous.top === chosen.y &&
      previous.width === chosen.w && previous.height === chosen.h && previous.mode === chosenMode;

    placedRects.push({ x: chosen.x, y: chosen.y, w: chosen.w, h: chosen.h, prio });
    const placedGeom = padded(placedRects[placedRects.length - 1]);
    placedGeometry.push(placedGeom);
    insertSortedGeometry(placedGeom);
    results.set(pos.key, {
      key: pos.key,
      mode: chosenMode,
      left: chosen.x,
      top: chosen.y,
      width: chosen.w,
      height: chosen.h,
      shortText: chosenBox.text,
      displayName: names.fullName,
      duplicateIndex: dupIdx,
      statusKind: kind,
      crowded,
      anchorDistance: Math.round(chosen.dist * 10) / 10,
      overlapped: chosen.overlap > 0,
      priority: prio,
      anchorX: retained ? previous.anchorX : pos.screenX,
      anchorY: retained ? previous.anchorY : pos.screenY,
    });
  }

  return results;
}

function cloneLabelMap(map) {
  const out = new Map();
  for (const [key, entry] of map.entries()) {
    out.set(key, { ...entry });
  }
  return out;
}

function captureLabelLayoutInput(projected, workers, {
  stageWidth = 377,
  stageHeight = 400,
  spriteSize = 62,
  tileW = 96,
  zoom = 1.0,
  occupiedRects = [],
  hudBounds = [],
  previousLabels = null,
  labelMode = 'full',
} = {}) {
  const effectiveLabelMode = normalizeWorldLabelMode(labelMode, 'full');
  const hud = [];
  for (let i = 0; i < hudBounds.length; i++) {
    const b = hudBounds[i];
    hud.push(b.x, b.y, b.w, b.h);
  }
  const occ = [];
  for (let i = 0; i < occupiedRects.length; i++) {
    const r = occupiedRects[i];
    if (r && Number.isFinite(r.x) && Number.isFinite(r.y) && r.w > 0 && r.h > 0) {
      occ.push(r.x, r.y, r.w, r.h);
    }
  }
  const actors = [];
  const prev = [];
  for (const pos of projected) {
    if (!pos?.visible) continue;
    if (!Number.isFinite(pos.screenX) || !Number.isFinite(pos.screenY)) continue;
    if (pos.screenX < -spriteSize * 0.5 || pos.screenX > stageWidth + spriteSize * 0.5 ||
        pos.screenY < -4 || pos.screenY > stageHeight + spriteSize * 0.6) {
      continue;
    }
    const worker = workers.get(pos.key);
    if (!worker) continue;
    const statusKind = statusKindOf(worker);
    const statusLabel = worker.status?.label ?? '';
    const displayName = (worker.displayName ?? worker.character?.name ?? 'Miner').trim() || 'Miner';
    const compactContext = !!(pos.aboard || pos.swimming);
    actors.push(
      pos.key,
      pos.screenX,
      pos.screenY,
      compactContext,
      statusKind,
      statusLabel,
      displayName,
      !!worker.active,
      !!worker.hovered,
    );
    const p = previousLabels?.get(pos.key);
    if (p) {
      prev.push(true, p.left, p.top, p.width, p.height, p.mode, p.anchorX, p.anchorY);
    } else {
      prev.push(false, 0, 0, 0, 0, '', 0, 0);
    }
  }
  return { stageWidth, stageHeight, spriteSize, tileW, zoom, effectiveLabelMode, hud, occ, actors, prev };
}

function flatArraysEqual(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (!Object.is(a[i], b[i])) return false;
  }
  return true;
}

function labelInputsEqual(a, b) {
  return Object.is(a.stageWidth, b.stageWidth) &&
    Object.is(a.stageHeight, b.stageHeight) &&
    Object.is(a.spriteSize, b.spriteSize) &&
    Object.is(a.tileW, b.tileW) &&
    Object.is(a.zoom, b.zoom) &&
    a.effectiveLabelMode === b.effectiveLabelMode &&
    flatArraysEqual(a.hud, b.hud) &&
    flatArraysEqual(a.occ, b.occ) &&
    flatArraysEqual(a.actors, b.actors) &&
    flatArraysEqual(a.prev, b.prev);
}

// Single-slot bounded exact-input cache for plain-JS layoutStageLabels results (A2).
// Never retains GPUI elements, never relies on a collision-prone hash alone, and clones
// returned Maps/entries so caller mutations cannot corrupt cached state.
export class StageLabelLayoutCache {
  constructor() {
    this._entry = null;
    this.stats = { hits: 0, misses: 0 };
  }

  clear() {
    this._entry = null;
  }

  resolve(projected, workers, options = {}, compute = layoutStageLabels) {
    const snap = captureLabelLayoutInput(projected, workers, options);
    if (this._entry && labelInputsEqual(this._entry.snap, snap)) {
      this.stats.hits++;
      return cloneLabelMap(this._entry.result);
    }
    this.stats.misses++;
    const computed = compute(projected, workers, options);
    this._entry = { snap, result: cloneLabelMap(computed) };
    return computed;
  }
}

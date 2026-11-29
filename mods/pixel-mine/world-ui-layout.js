// Pure, deterministic native GPUI-kit layout and screen-space nameplate placement helpers
// for Sakura Island V3 (Task 18B). Never mutates canonical actor map coordinates.

export const WORLD_SHELF_COMPACT_KEY = 'pixel-mine.world-shelf-compact.v1';
export const SPACES_EXPANDED_HEIGHT_KEY = 'pixel-mine.spaces-expanded-height.v1';
export const COMPACT_SHELF_HEIGHT = 28;
export const CAMERA_ROW_HEIGHT = 28;
export const CAMERA_EXPANDED_HEIGHT = 56;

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
  const measuredW = Number.isFinite(measuredBox?.width) && measuredBox.width >= 120
    ? Math.floor(measuredBox.width)
    : null;
  const measuredH = Number.isFinite(measuredBox?.height) && measuredBox.height >= 120
    ? Math.floor(measuredBox.height)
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
    const height = Math.max(120, Math.min(availH, idealOverviewH));
    return { width, height, availableHeight: availH, measured: measuredW !== null && measuredH !== null };
  }

  return {
    width,
    height: Math.max(120, availH),
    availableHeight: availH,
    measured: measuredW !== null && measuredH !== null,
  };
}

export function computeWorldHudBounds(width, height) {
  const inset = 8;
  const size = 32;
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
export function avoidWorldHud(rect, bounds, width, height) {
  if (!bounds.some(bound => rectOverlapArea(rect, bound, 2))) return rect;
  const maxX = width - rect.w - 4;
  const maxY = height - rect.h - 4;
  if (maxX < 4 || maxY < 4) return null;
  const xChoices = [rect.x, ...bounds.flatMap(b => [b.x - rect.w - 4, b.x + b.w + 4])];
  const yChoices = [rect.y, ...bounds.flatMap(b => [b.y - rect.h - 4, b.y + b.h + 4])];
  let nearest = null;
  let distance = Infinity;
  for (const x of xChoices) {
    for (const y of yChoices) {
      const candidate = { ...rect, x: clamp(x, 4, maxX), y: clamp(y, 4, maxY) };
      if (bounds.some(bound => rectOverlapArea(candidate, bound, 2))) continue;
      const shift = (candidate.x - rect.x) ** 2 + (candidate.y - rect.y) ** 2;
      if (shift >= distance) continue;
      nearest = candidate;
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

function labelPriority(pos, worker) {
  const kind = (worker.status?.kind ?? worker.status?.label ?? '').toLowerCase();
  if (kind === 'error' || kind === 'blocked') return 5;
  if (worker.active) return 4;
  if (worker.hovered) return 3;
  if (kind === 'working') return 2;
  return 1;
}

function estimateLabelBox(mode, characterName, statusLabel, maxTileW, customName) {
  const firstName = (characterName || 'Miner').split(' ')[0];
  if (mode === 'mini') {
    return { w: 28, h: 17, text: Array.from(firstName)[0].toUpperCase() };
  }
  if (mode === 'compact') {
    const text = firstName;
    const estW = clamp(20 + text.length * 6, 48, Math.min(82, maxTileW));
    return { w: estW, h: 18, text };
  }
  // Full two-line details are reserved for selected or hovered characters.
  const line1 = 16 + (characterName || '').length * 6;
  const line2 = 22 + (statusLabel || '').length * 6;
  const estW = clamp(Math.max(line1, line2), 68, Math.max(88, Math.min(148, maxTileW + 52)));
  return { w: estW, h: 32, text: characterName || firstName };
}

// Deterministic bounded screen-space label placement.
// Keeps warnings and selected/hovered details readable, clamps labels inside stage bounds,
// avoids active cues and higher-priority nameplates, and never mutates canonical actor coords.
export function layoutStageLabels(projected, workers, {
  stageWidth = 377,
  stageHeight = 400,
  spriteSize = 62,
  tileW = 96,
  zoom = 1.0,
  occupiedRects = [],
  hudBounds = [],
  previousLabels = null,
} = {}) {
  const margin = 4;
  const items = [];
  for (const pos of projected) {
    if (!pos.visible) continue;
    const worker = workers.get(pos.key);
    if (!worker) continue;
    const prio = labelPriority(pos, worker);
    const fullRequired = !!worker.active || !!worker.hovered;
    items.push({ pos, worker, prio, fullRequired });
  }

  // Warnings, selection, hover, work, idle; deterministic tie-break by key.
  items.sort((a, b) => (b.prio - a.prio) || a.pos.key.localeCompare(b.pos.key));

  const placedRects = occupiedRects
    .filter(r => r && Number.isFinite(r.x) && Number.isFinite(r.y) && r.w > 0 && r.h > 0)
    .map(r => ({ x: r.x, y: r.y, w: r.w, h: r.h, prio: 6 }));

  const results = new Map();

  const tryPlace = (pos, w, h, avoidRects) => {
    const maxX = Math.max(margin, stageWidth - w - margin);
    const maxY = Math.max(margin, stageHeight - h - margin);
    const baseX = Math.round(pos.screenX - w / 2);
    const baseY = Math.round(pos.screenY + 2);
    const aboveY = Math.round(pos.screenY - spriteSize - h - 2);
    const candidates = [
      { x: baseX, y: baseY, penalty: 0 },
      { x: baseX, y: baseY + 18, penalty: 6 },
      { x: baseX - 24, y: baseY, penalty: 8 },
      { x: baseX + 24, y: baseY, penalty: 8 },
      { x: baseX, y: aboveY, penalty: 12 },
      { x: baseX - 36, y: baseY + 16, penalty: 14 },
      { x: baseX + 36, y: baseY + 16, penalty: 14 },
      { x: baseX, y: baseY + 34, penalty: 18 },
    ];
    const previous = previousLabels?.get(pos.key);
    if (previous && Math.abs(pos.screenX - previous.anchorX) < 8 && Math.abs(pos.screenY - previous.anchorY) < 8) {
      candidates.unshift({ x: previous.left, y: previous.top, penalty: -2 });
    }
    let best = null;
    for (const c of candidates) {
      const rect = avoidWorldHud({ x: clamp(c.x, margin, maxX), y: clamp(c.y, margin, maxY), w, h },
        hudBounds, stageWidth, stageHeight);
      if (!rect) continue;
      const { x: cx, y: cy } = rect;
      let overlap = 0;
      let hitsHighPrio = false;
      for (const other of avoidRects) {
        const area = rectOverlapArea(rect, other, 2);
        if (area > 0) {
          overlap += area * (other.prio >= 2 ? 4 : 1);
          if (other.prio >= 2) hitsHighPrio = true;
        }
      }
      const edgeShift = Math.abs(cx - c.x) + Math.abs(cy - c.y);
      const score = overlap * 10 + c.penalty + edgeShift * 0.25;
      if (!best || score < best.score) {
        best = { x: cx, y: cy, w, h, overlap, hitsHighPrio, score };
      }
      if (overlap === 0 && c.penalty === 0 && edgeShift === 0) break;
    }
    // Bounded fallback in screen space; canonical actor and navigation coordinates stay untouched.
    if (best?.overlap > 0) {
      let attempts = 0;
      let nearest = null;
      for (let y = margin; y <= maxY && attempts < 96; y += h + 4) {
        for (let x = margin; x <= maxX && attempts < 96; x += w + 4) {
          attempts++;
          const rect = { x, y, w, h };
          if (hudBounds.some(b => rectOverlapArea(rect, b, 2)) || avoidRects.some(b => rectOverlapArea(rect, b, 2))) continue;
          const distance = (x - baseX) ** 2 + (y - baseY) ** 2;
          if (!nearest || distance < nearest.score) nearest = { ...rect, overlap: 0, hitsHighPrio: false, score: distance };
        }
      }
      if (nearest) return nearest;
    }
    return best;
  };

  for (const item of items) {
    const { pos, worker, prio, fullRequired } = item;
    let mode = fullRequired ? 'full' : 'compact';
    const name = worker.displayName ?? worker.character?.name;
    const customName = name === worker.character?.name ? undefined : worker.displayName;
    let box = estimateLabelBox(mode, name, worker.status?.label, tileW, customName);
    let chosen = tryPlace(pos, box.w, box.h, placedRects);

    // Dense areas use compact or semantic mini fallbacks before omitting ordinary labels.
    if (!chosen) continue;
    if (chosen.overlap > 0 && mode === 'full') {
      mode = 'compact';
      box = estimateLabelBox(mode, name, worker.status?.label, tileW);
      chosen = tryPlace(pos, box.w, box.h, placedRects);
    }
    if (mode !== 'mini' && chosen.overlap > 0) {
      const miniBox = estimateLabelBox('mini', name, worker.status?.label, tileW);
      const miniChosen = tryPlace(pos, miniBox.w, miniBox.h, placedRects);
      if (miniChosen && miniChosen.overlap < chosen.overlap) {
        mode = 'mini';
        box = miniBox;
        chosen = miniChosen;
      }
    }

    // Critical warnings remain visible even when a physically overfull viewport
    // cannot accommodate every label. Ordinary labels yield to higher priorities.
    if (prio < 5 && chosen.overlap > 0) {
      continue;
    }

    const previous = previousLabels?.get(pos.key);
    const retained = previous && previous.left === chosen.x && previous.top === chosen.y &&
      previous.width === chosen.w && previous.height === chosen.h;
    placedRects.push({ x: chosen.x, y: chosen.y, w: chosen.w, h: chosen.h, prio });
    results.set(pos.key, {
      key: pos.key,
      mode,
      left: chosen.x,
      top: chosen.y,
      width: chosen.w,
      height: chosen.h,
      shortText: prio === 5 && mode !== 'full'
        ? (mode === 'mini' ? ((worker.status?.kind ?? worker.status?.label ?? '').toLowerCase() === 'error' ? '!E' : '!B') : '! ' + box.text)
        : box.text,
      overlapped: chosen.overlap > 0,
      priority: prio,
      anchorX: retained ? previous.anchorX : pos.screenX,
      anchorY: retained ? previous.anchorY : pos.screenY,
    });
  }

  return results;
}

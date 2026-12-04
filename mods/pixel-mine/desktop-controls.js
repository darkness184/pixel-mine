// Renderer-independent desktop usability controllers & window appearance model (Task 23L).
// - Global UI zoom via Ctrl + mouse wheel (delegates strictly to native Herdr app.zoom_in / app.zoom_out).
// - Empty header-bar right-click -> native new-menu popup (deduplicated, reuses + button menu).
// - Persistent Window Appearance (Transparency 40-100%, native window_blur, theme-aware alpha layout colors).
// Zero periodic timers, zero upstream mod modifications, zero binary patches.

export const APPEARANCE_KEY = 'pixel-mine.appearance.v1';
export const APPEARANCE_MIN_OPACITY = 40;
export const APPEARANCE_MAX_OPACITY = 100;
export const APPEARANCE_DEFAULT_ENABLED_OPACITY = 85;
export const APPEARANCE_STEP_OPACITY = 5;
export const APPEARANCE_PRESETS = Object.freeze([40, 70, 85, 100]);

export const DEFAULT_APPEARANCE = Object.freeze({
  enabled: false,
  opacity: APPEARANCE_DEFAULT_ENABLED_OPACITY,
  blur: true,
});

export const WINDOWS_TRANSPARENCY_UNSUPPORTED_REASON =
  'Unavailable on Windows in current Herdr Desktop (upstream opaque root canvas). Saved preferences are preserved for future host support.';

// Conservative capability detection for genuine desktop window transparency & blur.
// Never assumes future Herdr versions support Windows transparency solely from version numbers;
// requires an explicit future native host capability flag on Windows.
export function detectDesktopTransparencyCapability({ platform = null, hostCapabilities = null } = {}) {
  const plat = typeof platform === 'string' ? platform.trim().toLowerCase() : null;
  if (plat === 'windows') {
    if (hostCapabilities && hostCapabilities.desktopTransparency === true) {
      return Object.freeze({ supported: true, platform: 'windows', reason: null });
    }
    return Object.freeze({
      supported: false,
      platform: 'windows',
      reason: WINDOWS_TRANSPARENCY_UNSUPPORTED_REASON,
    });
  }
  return Object.freeze({ supported: true, platform: plat ?? 'unknown', reason: null });
}

export const GLOBAL_ZOOM_WHEEL_COOLDOWN_MS = 90;
export const GLOBAL_ZOOM_WHEEL_STEP_PX = 24;
export const HEADER_NEW_MENU_DEBOUNCE_MS = 220;

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

export function normalizeAppearance(raw) {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_APPEARANCE };
  }
  const enabled = raw.enabled === true;
  const rawOpacity = Number(raw.opacity);
  const opacity = Number.isFinite(rawOpacity)
    ? Math.round(clamp(rawOpacity, APPEARANCE_MIN_OPACITY, APPEARANCE_MAX_OPACITY))
    : APPEARANCE_DEFAULT_ENABLED_OPACITY;
  const blur = raw.blur === undefined ? true : Boolean(raw.blur);
  return { enabled, opacity, blur };
}

export function readAppearance(readShared) {
  if (typeof readShared !== 'function') return { ...DEFAULT_APPEARANCE };
  try {
    return normalizeAppearance(readShared(APPEARANCE_KEY));
  } catch {
    return { ...DEFAULT_APPEARANCE };
  }
}

// Convert a 3/6/8-digit hex color to #RRGGBBAA with the requested opacity percent (0..100).
// Returns the original string unchanged if not a hex color.
export function withHexAlpha(color, opacityPct) {
  if (typeof color !== 'string') return color;
  const trimmed = color.trim();
  let hex = null;
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    hex = trimmed[1] + trimmed[1] + trimmed[2] + trimmed[2] + trimmed[3] + trimmed[3];
  } else if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    hex = trimmed.slice(1);
  } else if (/^#[0-9a-fA-F]{8}$/.test(trimmed)) {
    hex = trimmed.slice(1, 7);
  }
  if (!hex) return color;
  const pct = clamp(Number.isFinite(Number(opacityPct)) ? Number(opacityPct) : 100, 0, 100);
  const alpha = Math.round((pct / 100) * 255).toString(16).padStart(2, '0');
  return `#${hex.toLowerCase()}${alpha}`;
}

// Compute translucent chrome surface color for mod interiors when transparency is active and supported.
// Returns opaque theme color when transparency is disabled, 100%, or unsupported on the current host.
export function surfaceBackground(baseColor, appearance, capability = null) {
  if (capability && capability.supported === false) return baseColor;
  if (!appearance?.enabled || appearance.opacity >= 100) return baseColor;
  // Let layout block's translucent background carry the desktop glass without double-darkening.
  return '#00000000';
}

const isAlphaHexColor = value => typeof value === 'string' && /^#[0-9a-fA-F]{8}$/.test(value.trim());

// Restore only appearance-managed fields. Theme-generated alpha colors return to
// semantic tokens; custom colors retain their RGB. Explicitly opaque colors are no-ops.
export function restoreOpaqueLayout(currentLayout, themeColors = {}) {
  if (!currentLayout || typeof currentLayout !== 'object') return { layout: null, changed: false };
  const next = deepClone(currentLayout);
  const opaque = (value, token, base) => {
    if (!isAlphaHexColor(value) || value.trim().slice(-2).toLowerCase() === 'ff') return value;
    const rgb = value.trim().slice(0, 7);
    const themeRgb = typeof base === 'string' ? withHexAlpha(base, 100).slice(0, 7) : null;
    return themeRgb && rgb.toLowerCase() === themeRgb.toLowerCase() ? token : rgb;
  };
  if (next.window_blur === true) delete next.window_blur;
  if (Number.isFinite(next.terminal_opacity) && next.terminal_opacity < 1) next.terminal_opacity = 1;
  next.background = opaque(next.background, 'canvas', themeColors.canvas ?? themeColors.background);
  // Do not add absent background properties during an already-opaque inspection.
  if (!Object.hasOwn(currentLayout, 'background')) delete next.background;
  for (const id of ['sidebar', 'tabs', 'status']) {
    const node = findNode(next, id);
    if (node && Object.hasOwn(node, 'background')) node.background = opaque(node.background, 'chrome', themeColors.chrome ?? themeColors.surface);
  }
  const pane = findNode(next, 'main')?.content?.pane;
  if (pane && Object.hasOwn(pane, 'background')) pane.background = opaque(pane.background, 'background', themeColors.background);
  return { layout: next, changed: JSON.stringify(currentLayout) !== JSON.stringify(next) };
}

function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function findNode(node, id) {
  if (!node || typeof node !== 'object') return null;
  if (node.id === id) return node;
  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      const found = findNode(child, id);
      if (found) return found;
    }
  }
  return null;
}

// Pure layout transformer for Pixel Mine's personal layout (layouts/pixel-mine.json).
// Applies native Herdr `window_blur`, `terminal_opacity`, and alpha-enabled `#RRGGBBAA`
// backgrounds derived from the active theme (preserving all 16 themes + Light/Dark/System).
// When disabled, restores the exact opaque semantic layout fields.
export function applyAppearanceToLayout(currentLayout, appearance, themeColors = {}, { capability = null } = {}) {
  if (!currentLayout || typeof currentLayout !== 'object') {
    return { layout: null, changed: false };
  }
  if (capability && capability.supported === false) {
    // Never repeatedly apply unsupported transparency settings on confirmed unsupported hosts.
    return { layout: deepClone(currentLayout), changed: false };
  }
  const app = normalizeAppearance(appearance);
  if (!app.enabled || app.opacity >= 100) {
    const result = restoreOpaqueLayout(currentLayout, themeColors);
    // Supported-host Reset retains its existing semantic default (no blur field).
    if (result.layout && Object.hasOwn(result.layout, 'window_blur')) {
      delete result.layout.window_blur;
      result.changed = JSON.stringify(currentLayout) !== JSON.stringify(result.layout);
    }
    return result;
  }
  const next = deepClone(currentLayout);

  const sidebar = findNode(next, 'sidebar');
  const tabs = findNode(next, 'tabs');
  const status = findNode(next, 'status');
  const main = findNode(next, 'main');

  const canvasBase = themeColors.canvas ?? themeColors.background ?? '#14101e';
  const chromeBase = themeColors.chrome ?? themeColors.surface ?? '#1a1426';
  const bgBase = themeColors.background ?? '#14101e';
  // Root canvas slightly more transparent than chrome blocks so rounded glass cards read crisply
  const canvasOpacity = clamp(app.opacity - 8, 28, 96);
  next.window_blur = !!app.blur;
  next.background = withHexAlpha(canvasBase, canvasOpacity);
  // Setting terminal_opacity to 0 lets the pane's alpha-tinted background provide single-pass
  // desktop transparency while terminal text glyphs remain 100% opaque and crisp.
  next.terminal_opacity = 0;
  if (sidebar) sidebar.background = withHexAlpha(chromeBase, app.opacity);
  if (tabs) tabs.background = withHexAlpha(chromeBase, app.opacity);
  if (status) status.background = withHexAlpha(chromeBase, app.opacity);
  if (main?.content?.pane) main.content.pane.background = withHexAlpha(bgBase, app.opacity);

  const changed = JSON.stringify(currentLayout) !== JSON.stringify(next);
  return { layout: next, changed };
}

// Pure Ctrl + mouse wheel handler for global Herdr UI zoom (app.zoom_in / app.zoom_out).
// Returns true if the event was consumed as a global zoom gesture (caller should stop_propagation);
// returns false for unmodified wheel input so existing scrolling / tab switching / World camera zoom stay intact.
export function createGlobalZoomWheelHandler({
  runCommand,
  cooldownMs = GLOBAL_ZOOM_WHEEL_COOLDOWN_MS,
  stepPx = GLOBAL_ZOOM_WHEEL_STEP_PX,
  nowFn = () => Date.now(),
} = {}) {
  let acc = 0;
  let lastAt = 0;
  let eventAt = 0;

  return function handleGlobalZoomWheel(event) {
    const mods = event?.modifiers;
    if (!mods || !mods.control || mods.alt) return false;

    const now = nowFn();
    const linesY = event?.delta_lines?.y;
    if (Number.isFinite(linesY) && linesY !== 0) {
      if (now - lastAt < cooldownMs) return true;
      lastAt = now;
      acc = 0;
      runCommand?.(linesY > 0 ? 'app.zoom_in' : 'app.zoom_out');
      return true;
    }

    const deltaY = event?.delta?.y;
    if (!Number.isFinite(deltaY) || deltaY === 0) return true;
    if (event?.touch_phase === 'started' || now - eventAt > 250 || deltaY * acc < 0) {
      acc = 0;
    }
    eventAt = now;
    acc += deltaY;
    if (Math.abs(acc) < stepPx || now - lastAt < cooldownMs) return true;

    const zoomIn = acc > 0;
    acc = 0;
    lastAt = now;
    runCommand?.(zoomIn ? 'app.zoom_in' : 'app.zoom_out');
    return true;
  };
}

// Pure right-click empty header-bar handler that reuses Herdr's native `new-menu` popup
// at the pointer with debounce to prevent duplicate menus.
export function createHeaderNewMenuController({
  openOverlayFn,
  debounceMs = HEADER_NEW_MENU_DEBOUNCE_MS,
  nowFn = () => Date.now(),
} = {}) {
  let lastOpenedAt = -Infinity;

  return function openHeaderNewMenu() {
    const now = nowFn();
    if (now - lastOpenedAt < debounceMs) return false;
    lastOpenedAt = now;
    openOverlayFn?.({ mod: 'new-menu', kind: 'popup', width: 250, height: 512 });
    return true;
  };
}

// Herdr event/size callbacks use window pixels (OS DPI is already removed).
// Element sizes and World camera projection use layout pixels. Never apply DPI here.
function applicationZoom(zoom) {
  return Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
}
export function layoutSize(size, zoom = 1) {
  if (!size) return null;
  const scale = applicationZoom(zoom);
  return { width: size.width / scale, height: size.height / scale };
}
export function layoutPointerEvent(event, zoom = 1) {
  if (!event) return event;
  const scale = applicationZoom(zoom);
  const point = value => value ? { ...value, x: value.x / scale, y: value.y / scale } : value;
  return { ...event, position: point(event.position), local_position: point(event.local_position),
    bounds: event.bounds ? { ...point(event.bounds), ...layoutSize(event.bounds, scale) } : event.bounds };
}

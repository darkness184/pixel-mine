// Renderer-independent camera model for Sakura Island V3 (1536 x 1024 canonical map space).
// Manages Explore, Overview, and Follow modes, extended zoom presets (50%–150%) plus Fit Island,
// dead-zone Follow smoothing, manual pan/drag override, cursor-centered wheel zoom, bounds clamping, and Locate.
// Camera state is strictly view state: it NEVER mutates canonical actor coordinates,
// routes, reservations, RNG state, or agent/Pomodoro status.

import { MAP_HEIGHT, MAP_WIDTH } from './world-navigation.js';

export const CAMERA_MODES = Object.freeze(['explore', 'overview', 'follow']);
export const ZOOM_LEVELS = Object.freeze([0.5, 0.65, 0.85, 1.0, 1.2, 1.5]);
export const DEFAULT_ZOOM = 1.0;
export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 1.5;
export const MIN_FIT_ZOOM = 0.25;
export const WORLD_STAGE_ZOOM_KEY = 'pixel-mine.world-stage-zoom.v1';
export const WORLD_STAGE_VIEWPORT_KEY = 'pixel-mine.world-stage-viewport.v1';

export function cameraSnapshot(stage, space) {
  return { space, mode: stage.mode, zoom: stage.zoom,
    centerX: Math.round(stage.focusX * 1000) / 1000,
    centerY: Math.round(stage.focusY * 1000) / 1000, followedKey: stage.followedKey };
}

export function restoreCameraSnapshot(stage, snapshot, space) {
  if (!snapshot || snapshot.space !== space || !normalizeCameraMode(snapshot.mode) ||
      !Number.isFinite(snapshot.centerX) || !Number.isFinite(snapshot.centerY) ||
      !Number.isFinite(snapshot.zoom) || snapshot.zoom < MIN_FIT_ZOOM || snapshot.zoom > MAX_ZOOM) return false;
  stage.setZoom(snapshot.zoom, { allowFitRange: true });
  stage.setMode(snapshot.mode, { explicit: true, targetKey: snapshot.followedKey });
  stage.focusX = snapshot.centerX;
  stage.focusY = snapshot.centerY;
  stage.cam.recompute();
  return true;
}
export const DRAG_THRESHOLD_PX = 4;
export const WHEEL_STEP_PX = 24;
export const WHEEL_COOLDOWN_MS = 90;
export const CAMERA_STEP_MS = 50;
const FOLLOW_SMOOTH_TAU_MS = 180;
const FOLLOW_SETTLE_EPS = 0.75; // Canonical map units
const FOLLOW_LARGE_TICK_MS = 600;
const FOLLOW_HEAD_BIAS_Y = 16; // Bias camera slightly above foot anchor so sprite + label stay centered
const DEAD_ZONE_FRACTION = 0.16; // Half-width/height fraction of viewport (~32% central safe zone)

export const CAMERA_PRESETS = Object.freeze({
  west: Object.freeze({ x: 340, y: 520, label: 'West' }),
  courtyard: Object.freeze({ x: 736, y: 512, label: 'Center' }),
  east: Object.freeze({ x: 1140, y: 500, label: 'East' }),
});

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function normalizeCameraMode(value) {
  if (value === 'overview' || value === 'explore' || value === 'follow') return value;
  if (value === 'courtyard') return 'explore'; // Legacy Step 1.2 migration
  return undefined;
}

export function clampZoom(zoom, { min = MIN_ZOOM, max = MAX_ZOOM } = {}) {
  if (!Number.isFinite(zoom)) return DEFAULT_ZOOM;
  return Math.round(clamp(zoom, min, max) * 100) / 100;
}

// Compute the exact Explore zoom ratio that fits the full navigable world inside the given stage viewport
// without stretching the artwork or clipping either axis.
// Scale reference stays anchored to the original 1536x1024 main island so explicit zoom presets keep 0% shrinkage.
export function computeFitIslandZoom({
  viewWidth,
  viewHeight,
  mapWidth = MAP_WIDTH,
  mapHeight = MAP_HEIGHT,
} = {}) {
  const vw = Math.max(120, Math.round(Number.isFinite(viewWidth) ? viewWidth : 377));
  const vh = Math.max(120, Math.round(Number.isFinite(viewHeight) ? viewHeight : 400));
  const refAspect = MAP_WIDTH / MAP_HEIGHT;
  const targetH = Math.max(vh, Math.round(vw / refAspect));
  const baseScale = (targetH * 1.15) / MAP_HEIGHT;
  const fitScale = Math.min(vw / mapWidth, vh / mapHeight);
  const rawZoom = baseScale > 0 ? fitScale / baseScale : MIN_ZOOM;
  // Floor to 2 decimals so rounded mapW/mapH never exceed vw/vh by a stray pixel
  const floored = Math.floor(rawZoom * 100) / 100;
  return clampZoom(floored, { min: MIN_FIT_ZOOM, max: MAX_ZOOM });
}

export function nextZoomLevel(currentZoom, direction) {
  const cur = clampZoom(currentZoom, { min: MIN_FIT_ZOOM, max: MAX_ZOOM });
  if (direction > 0) {
    for (const lvl of ZOOM_LEVELS) {
      if (lvl > cur + 0.005) return lvl;
    }
    return ZOOM_LEVELS[ZOOM_LEVELS.length - 1];
  }
  if (direction < 0) {
    for (let i = ZOOM_LEVELS.length - 1; i >= 0; i--) {
      if (ZOOM_LEVELS[i] < cur - 0.005) return ZOOM_LEVELS[i];
    }
    return ZOOM_LEVELS[0];
  }
  return DEFAULT_ZOOM;
}

export function resolveSavedStageZoom({ options, readShared, readLocal } = {}) {
  const parse = raw => {
    const n = typeof raw === 'number' ? raw : (typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : NaN);
    return Number.isFinite(n) && n >= MIN_FIT_ZOOM && n <= MAX_ZOOM ? clampZoom(n, { min: MIN_FIT_ZOOM, max: MAX_ZOOM }) : undefined;
  };
  const fromOpt = parse(options?.stageZoom);
  if (fromOpt !== undefined) return fromOpt;
  if (typeof readShared === 'function') {
    try {
      const fromShared = parse(readShared(WORLD_STAGE_ZOOM_KEY));
      if (fromShared !== undefined) return fromShared;
    } catch {}
  }
  if (typeof readLocal === 'function') {
    try {
      const fromLocal = parse(readLocal(WORLD_STAGE_ZOOM_KEY));
      if (fromLocal !== undefined) return fromLocal;
    } catch {}
  }
  return undefined;
}

// Single canonical projection shared by base artwork, foreground masks, shadows, sprites,
// VFX, hit targets, Overview markers, and debug overlays.
export function computeCameraTransform({
  viewWidth,
  viewHeight,
  mapWidth = MAP_WIDTH,
  mapHeight = MAP_HEIGHT,
  mode = 'explore',
  focusX = CAMERA_PRESETS.courtyard.x,
  focusY = CAMERA_PRESETS.courtyard.y,
  zoom = DEFAULT_ZOOM,
}) {
  const vw = Math.max(120, Math.round(viewWidth));
  const vh = Math.max(120, Math.round(viewHeight));
  const aspect = mapWidth / mapHeight;

  if (mode === 'overview') {
    const scale = Math.min(vw / mapWidth, vh / mapHeight);
    const mapW = Math.round(mapWidth * scale);
    const mapH = Math.round(mapHeight * scale);
    const offsetX = Math.round((vw - mapW) / 2);
    const offsetY = Math.round((vh - mapH) / 2);
    return {
      mode: 'overview',
      viewWidth: vw,
      viewHeight: vh,
      mapW,
      mapH,
      offsetX,
      offsetY,
      scale,
      zoom: DEFAULT_ZOOM,
      focusX: mapWidth / 2,
      focusY: mapHeight / 2,
      minFocusX: mapWidth / 2,
      maxFocusX: mapWidth / 2,
      minFocusY: mapHeight / 2,
      maxFocusY: mapHeight / 2,
      deadZoneHalfX: 0,
      deadZoneHalfY: 0,
    };
  }

  const effectiveZoom = clampZoom(zoom, { min: MIN_FIT_ZOOM, max: MAX_ZOOM });
  // Anchor Explore/Follow scale to original 1536x1024 main island height so vertical world expansion
  // preserves 100% of RC.4 main-island zoom readability while expanding pan/Fit bounds to mapWidth x mapHeight.
  const refAspect = MAP_WIDTH / MAP_HEIGHT;
  const targetH = Math.max(vh, Math.round(vw / refAspect));
  const refMapH = Math.max(1, Math.round(targetH * 1.15 * effectiveZoom));
  const refMapW = Math.max(1, Math.round(refMapH * refAspect));
  const scale = refMapW / MAP_WIDTH;
  const mapW = Math.max(1, Math.round(mapWidth * scale));
  const mapH = Math.max(1, Math.round(mapHeight * scale));

  const halfViewMapX = (vw / 2) / scale;
  const halfViewMapY = (vh / 2) / scale;
  const minFocusX = mapW <= vw ? mapWidth / 2 : halfViewMapX;
  const maxFocusX = mapW <= vw ? mapWidth / 2 : mapWidth - halfViewMapX;
  const minFocusY = mapH <= vh ? mapHeight / 2 : halfViewMapY;
  const maxFocusY = mapH <= vh ? mapHeight / 2 : mapHeight - halfViewMapY;

  const clampedFocusX = clamp(Number.isFinite(focusX) ? focusX : CAMERA_PRESETS.courtyard.x, minFocusX, maxFocusX);
  const clampedFocusY = clamp(Number.isFinite(focusY) ? focusY : CAMERA_PRESETS.courtyard.y, minFocusY, maxFocusY);

  const offsetX = mapW <= vw ? Math.round((vw - mapW) / 2) : clamp(Math.round(vw / 2 - clampedFocusX * scale), vw - mapW, 0);
  const offsetY = mapH <= vh ? Math.round((vh - mapH) / 2) : clamp(Math.round(vh / 2 - clampedFocusY * scale), vh - mapH, 0);

  return {
    mode: mode === 'follow' ? 'follow' : 'explore',
    viewWidth: vw,
    viewHeight: vh,
    mapW,
    mapH,
    offsetX,
    offsetY,
    scale,
    zoom: effectiveZoom,
    focusX: Math.round(clampedFocusX),
    focusY: Math.round(clampedFocusY),
    centerX: clampedFocusX,
    centerY: clampedFocusY,
    minFocusX,
    maxFocusX,
    minFocusY,
    maxFocusY,
    deadZoneHalfX: Math.min(halfViewMapX * 0.55, (vw / scale) * DEAD_ZONE_FRACTION),
    deadZoneHalfY: Math.min(halfViewMapY * 0.55, (vh / scale) * DEAD_ZONE_FRACTION),
  };
}

export class IslandCamera {
  constructor({ width = 377, height = 400, mode = 'explore', zoom = DEFAULT_ZOOM, mapWidth = MAP_WIDTH, mapHeight = MAP_HEIGHT } = {}) {
    this.width = Math.max(120, Math.round(width));
    this.height = Math.max(120, Math.round(height));
    this.mapWidth = Number.isFinite(mapWidth) && mapWidth >= MAP_WIDTH ? Math.round(mapWidth) : MAP_WIDTH;
    this.mapHeight = Number.isFinite(mapHeight) && mapHeight >= MAP_HEIGHT ? Math.round(mapHeight) : MAP_HEIGHT;
    this.mode = normalizeCameraMode(mode) ?? 'explore';
    this.zoom = clampZoom(zoom, { min: MIN_FIT_ZOOM, max: MAX_ZOOM });
    this.fitActive = false;
    // Authoritative floating map-space camera center (avoid smoothing against rounded pixels).
    this.centerX = CAMERA_PRESETS.courtyard.x;
    this.centerY = CAMERA_PRESETS.courtyard.y;
    this.followedKey = null;
    this.explicitMode = false;
    this.visible = true;
    this.smoothingActive = false;
    this.transform = this.recompute();
    this.resetStats();
  }

  resetStats() {
    this.stats = {
      cameraUpdates: 0,
      followTargetSamples: 0,
      followTargetVisibleSamples: 0,
      followLabelVisibleSamples: 0,
      overshootCount: 0,
      settledStops: 0,
      panOverrides: 0,
      locateCount: 0,
    };
  }

  setVisible(visible) {
    this.visible = !!visible;
    if (!this.visible) this.smoothingActive = false;
  }

  setWorldBounds(mapWidth, mapHeight) {
    const nextW = Number.isFinite(mapWidth) && mapWidth >= MAP_WIDTH ? Math.round(mapWidth) : MAP_WIDTH;
    const nextH = Number.isFinite(mapHeight) && mapHeight >= MAP_HEIGHT ? Math.round(mapHeight) : MAP_HEIGHT;
    if (nextW === this.mapWidth && nextH === this.mapHeight) return false;
    this.mapWidth = nextW;
    this.mapHeight = nextH;
    if (this.fitActive && this.mode !== 'overview') {
      this.zoom = computeFitIslandZoom({ viewWidth: this.width, viewHeight: this.height, mapWidth: this.mapWidth, mapHeight: this.mapHeight });
    }
    this.recompute();
    return true;
  }

  recompute() {
    this.transform = computeCameraTransform({
      viewWidth: this.width,
      viewHeight: this.height,
      mapWidth: this.mapWidth,
      mapHeight: this.mapHeight,
      mode: this.mode,
      focusX: this.centerX,
      focusY: this.centerY,
      zoom: this.zoom,
    });
    if (this.mode !== 'overview') {
      this.centerX = this.transform.centerX;
      this.centerY = this.transform.centerY;
    }
    return this.transform;
  }

  resize(width, height) {
    const nextW = Number.isFinite(width) ? Math.max(120, Math.round(width)) : this.width;
    const nextH = Number.isFinite(height) ? Math.max(120, Math.round(height)) : this.height;
    if (nextW === this.width && nextH === this.height) return false;
    this.width = nextW;
    this.height = nextH;
    if (this.fitActive && this.mode !== 'overview') {
      this.zoom = computeFitIslandZoom({ viewWidth: this.width, viewHeight: this.height, mapWidth: this.mapWidth, mapHeight: this.mapHeight });
    }
    this.recompute();
    return true;
  }

  resetForSpace({ savedMode = undefined } = {}) {
    this.followedKey = null;
    this.explicitMode = savedMode !== undefined;
    this.mode = savedMode ?? 'explore';
    this.centerX = CAMERA_PRESETS.courtyard.x;
    this.centerY = CAMERA_PRESETS.courtyard.y;
    this.smoothingActive = false;
    this.recompute();
  }

  setMode(mode, { explicit = true, targetKey = null, actors = null } = {}) {
    const next = normalizeCameraMode(mode);
    if (!next) return false;
    if (explicit) this.explicitMode = true;
    if (next === 'follow') {
      const resolvedKey = targetKey && actors?.has(targetKey)
        ? targetKey
        : (this.followedKey && actors?.has(this.followedKey) ? this.followedKey : actors?.keys().next().value ?? null);
      if (!resolvedKey) {
        this.mode = 'explore';
        this.followedKey = null;
        this.smoothingActive = false;
        this.recompute();
        return false;
      }
      this.mode = 'follow';
      this.followedKey = resolvedKey;
      const actor = actors?.get(resolvedKey);
      if (actor) {
        // Immediate acquisition if switching from Overview or target is far outside dead zone
        const cam = this.recompute();
        const tx = actor.x;
        const ty = actor.y - FOLLOW_HEAD_BIAS_Y;
        const dx = Math.abs(tx - this.centerX);
        const dy = Math.abs(ty - this.centerY);
        if (dx > cam.deadZoneHalfX || dy > cam.deadZoneHalfY) {
          this.smoothingActive = true;
        }
      }
      this.recompute();
      return true;
    }
    this.mode = next;
    if (next !== 'follow') {
      this.followedKey = null;
      this.smoothingActive = false;
    }
    this.recompute();
    return true;
  }

  // Manual pan ALWAYS exits Follow without snapping back.
  panBy(dxMap, dyMap) {
    if (this.mode === 'follow') {
      this.stats.panOverrides++;
    }
    this.explicitMode = true;
    this.mode = 'explore';
    this.followedKey = null;
    this.smoothingActive = false;
    this.centerX = clamp(this.centerX + dxMap, 0, this.mapWidth);
    this.centerY = clamp(this.centerY + dyMap, 0, this.mapHeight);
    this.stats.cameraUpdates++;
    return this.recompute();
  }

  // Region preset ALWAYS exits Follow and switches to Explore.
  setPreset(name) {
    const preset = CAMERA_PRESETS[name];
    if (!preset) return false;
    if (this.mode === 'follow') this.stats.panOverrides++;
    this.explicitMode = true;
    this.mode = 'explore';
    this.followedKey = null;
    this.smoothingActive = false;
    this.centerX = preset.x;
    this.centerY = preset.y;
    this.stats.cameraUpdates++;
    this.recompute();
    return true;
  }

  // Zoom with anchor preservation:
  // - If cursorLocal ({x, y} in viewport px) is provided, keeps that canonical map point anchored under the cursor.
  // - Otherwise anchors to followed actor in Follow mode, or current viewport center in Explore.
  // Zooming from Overview switches explicitly to Explore at the requested zoom level.
  setZoom(nextZoom, { actors = null, cursorLocal = null, allowFitRange = false } = {}) {
    const targetZoom = clampZoom(nextZoom, { min: allowFitRange ? MIN_FIT_ZOOM : MIN_ZOOM, max: MAX_ZOOM });
    const wasOverview = this.mode === 'overview';
    const prevTransform = this.transform;
    if (wasOverview) {
      this.explicitMode = true;
      this.mode = 'explore';
      this.followedKey = null;
    }
    if (Math.abs(targetZoom - this.zoom) < 1e-4 && !wasOverview) return false;

    this.fitActive = false;
    let anchorX;
    let anchorY;
    if (cursorLocal && Number.isFinite(cursorLocal.x) && Number.isFinite(cursorLocal.y) && prevTransform?.scale > 0) {
      // Cursor-centered zoom: keep the canonical map point under the pointer stationary in viewport space.
      const mapUnderCursorX = (cursorLocal.x - prevTransform.offsetX) / prevTransform.scale;
      const mapUnderCursorY = (cursorLocal.y - prevTransform.offsetY) / prevTransform.scale;
      const preview = computeCameraTransform({
        viewWidth: this.width,
        viewHeight: this.height,
        mode: this.mode === 'follow' ? 'follow' : 'explore',
        focusX: this.centerX,
        focusY: this.centerY,
        zoom: targetZoom,
      });
      if (preview.scale > 0) {
        // If wheel-zooming off-center in Follow mode, keep Follow unless user drags; anchor to cursor in Explore.
        if (this.mode === 'follow' && this.followedKey && actors?.has(this.followedKey)) {
          const anchorActor = actors.get(this.followedKey);
          anchorX = anchorActor.x;
          anchorY = anchorActor.y - FOLLOW_HEAD_BIAS_Y;
        } else {
          anchorX = mapUnderCursorX + (this.width / 2 - cursorLocal.x) / preview.scale;
          anchorY = mapUnderCursorY + (this.height / 2 - cursorLocal.y) / preview.scale;
        }
      }
    }
    if (!Number.isFinite(anchorX) || !Number.isFinite(anchorY)) {
      const anchorActor = this.mode === 'follow' && this.followedKey ? actors?.get(this.followedKey) : null;
      anchorX = anchorActor ? anchorActor.x : this.centerX;
      anchorY = anchorActor ? (anchorActor.y - FOLLOW_HEAD_BIAS_Y) : this.centerY;
    }

    this.zoom = targetZoom;
    this.centerX = anchorX;
    this.centerY = anchorY;
    this.stats.cameraUpdates++;
    this.recompute();
    return true;
  }

  zoomIn(opts) {
    return this.setZoom(nextZoomLevel(this.zoom, +1), opts);
  }

  zoomOut(opts) {
    return this.setZoom(nextZoomLevel(this.zoom, -1), opts);
  }

  resetZoom(opts) {
    return this.setZoom(DEFAULT_ZOOM, opts);
  }

  // Fit the entire 3:2 island inside the Explore stage viewport while preserving live sprites & occlusion.
  // Distinct from Overview (which uses lightweight markers and a compact contain-fit panel height).
  fitIsland() {
    const fitZoom = computeFitIslandZoom({ viewWidth: this.width, viewHeight: this.height, mapWidth: this.mapWidth, mapHeight: this.mapHeight });
    if (this.mode === 'follow') this.stats.panOverrides++;
    this.explicitMode = true;
    this.mode = 'explore';
    this.followedKey = null;
    this.smoothingActive = false;
    this.fitActive = true;
    this.zoom = fitZoom;
    this.centerX = this.mapWidth / 2;
    this.centerY = this.mapHeight / 2;
    this.stats.cameraUpdates++;
    this.recompute();
    return true;
  }

  // Locate a specific worker by canonical position; optionally enables Follow mode.
  locateActor(key, actors, { follow = false } = {}) {
    const actor = actors?.get(key);
    if (!actor) return false;
    this.explicitMode = true;
    this.mode = follow ? 'follow' : 'explore';
    this.followedKey = follow ? key : null;
    this.centerX = actor.x;
    this.centerY = actor.y - FOLLOW_HEAD_BIAS_Y;
    this.smoothingActive = false;
    this.stats.locateCount++;
    this.stats.cameraUpdates++;
    this.recompute();
    return true;
  }

  // Reconcile worker list changes:
  // - Single worker with no explicit preference auto-enters Follow cleanly.
  // - Removed followed target falls back safely to Explore at current clamped center.
  reconcileActors(actors, { savedPreference = undefined } = {}) {
    const count = actors.size;
    if (count === 0) {
      if (this.mode === 'follow' && (this.followedKey || savedPreference !== 'follow')) {
        this.mode = 'explore';
        this.followedKey = null;
        this.smoothingActive = false;
        this.recompute();
      }
      return;
    }

    if (this.mode === 'follow' && !this.followedKey) {
      // Saved explicit Follow preference restored on restart or Space switch before a target was bound:
      // bind the first available actor cleanly without overriding the user's saved camera preference.
      const firstKey = actors.keys().next().value;
      const actor = actors.get(firstKey);
      this.followedKey = firstKey;
      this.centerX = actor.x;
      this.centerY = actor.y - FOLLOW_HEAD_BIAS_Y;
      this.smoothingActive = false;
      this.recompute();
      return;
    }

    if (this.mode === 'follow' && !actors.has(this.followedKey)) {
      // Followed target disappeared: fallback to Explore at current clamped center (no stale key).
      this.mode = 'explore';
      this.followedKey = null;
      this.smoothingActive = false;
      this.recompute();
      return;
    }

    if (count === 1 && !this.explicitMode && savedPreference === undefined && this.mode !== 'follow') {
      const onlyKey = actors.keys().next().value;
      const actor = actors.get(onlyKey);
      this.mode = 'follow';
      this.followedKey = onlyKey;
      this.centerX = actor.x;
      this.centerY = actor.y - FOLLOW_HEAD_BIAS_Y;
      this.smoothingActive = false;
      this.recompute();
    }
  }

  // Compute clamped Follow desired center respecting dead zone.
  followDesiredCenter(actor) {
    const cam = this.transform;
    const tx = actor.x;
    const ty = actor.y - FOLLOW_HEAD_BIAS_Y;
    let desX = this.centerX;
    let desY = this.centerY;

    if (tx < this.centerX - cam.deadZoneHalfX) desX = tx + cam.deadZoneHalfX;
    else if (tx > this.centerX + cam.deadZoneHalfX) desX = tx - cam.deadZoneHalfX;

    if (ty < this.centerY - cam.deadZoneHalfY) desY = ty + cam.deadZoneHalfY;
    else if (ty > this.centerY + cam.deadZoneHalfY) desY = ty - cam.deadZoneHalfY;

    return {
      x: clamp(desX, cam.minFocusX, cam.maxFocusX),
      y: clamp(desY, cam.minFocusY, cam.maxFocusY),
    };
  }

  // Advance Follow camera smoothly using elapsed time (ms). No-op in Explore/Overview or hidden view.
  tick(elapsedMs, actors, { reducedMotion = false } = {}) {
    if (!this.visible || this.mode !== 'follow' || !this.followedKey) {
      this.smoothingActive = false;
      return false;
    }
    const actor = actors?.get(this.followedKey);
    if (!actor) {
      this.mode = 'explore';
      this.followedKey = null;
      this.smoothingActive = false;
      this.recompute();
      return true;
    }

    const desired = this.followDesiredCenter(actor);
    const dx = desired.x - this.centerX;
    const dy = desired.y - this.centerY;
    const dist = Math.hypot(dx, dy);

    let changed = false;
    if (dist <= FOLLOW_SETTLE_EPS) {
      if (this.smoothingActive) {
        this.centerX = desired.x;
        this.centerY = desired.y;
        this.smoothingActive = false;
        this.stats.settledStops++;
        this.recompute();
        changed = true;
      }
    } else if (reducedMotion || !Number.isFinite(elapsedMs) || elapsedMs >= FOLLOW_LARGE_TICK_MS) {
      // Snap safely under reduced motion or long frame hitch without overshoot.
      this.centerX = desired.x;
      this.centerY = desired.y;
      this.smoothingActive = false;
      this.stats.cameraUpdates++;
      this.stats.settledStops++;
      this.recompute();
      changed = true;
    } else if (elapsedMs > 0) {
      const alpha = 1 - Math.exp(-elapsedMs / FOLLOW_SMOOTH_TAU_MS);
      const nextX = this.centerX + dx * alpha;
      const nextY = this.centerY + dy * alpha;
      // Guard against any overshoot past desired target
      if ((nextX - desired.x) * (this.centerX - desired.x) < -1e-4 ||
          (nextY - desired.y) * (this.centerY - desired.y) < -1e-4) {
        this.stats.overshootCount++;
      }
      this.centerX = nextX;
      this.centerY = nextY;
      this.smoothingActive = Math.hypot(desired.x - this.centerX, desired.y - this.centerY) > FOLLOW_SETTLE_EPS;
      if (!this.smoothingActive) {
        this.centerX = desired.x;
        this.centerY = desired.y;
        this.stats.settledStops++;
      }
      this.stats.cameraUpdates++;
      this.recompute();
      changed = true;
    }

    // Record live Follow visibility telemetry (canonical foot + label bounds in current transform)
    this.recordFollowVisibility(actor);
    return changed;
  }

  recordFollowVisibility(actor) {
    if (!actor || this.mode !== 'follow') return;
    const cam = this.transform;
    const sx = Math.round(cam.offsetX + actor.x * cam.scale);
    const sy = Math.round(cam.offsetY + actor.y * cam.scale);
    this.stats.followTargetSamples++;
    const footVisible = sx >= 0 && sx <= this.width && sy >= 0 && sy <= this.height;
    if (footVisible) this.stats.followTargetVisibleSamples++;
    const labelVisible = footVisible && (sy + 20 <= this.height + 6);
    if (labelVisible) this.stats.followLabelVisibleSamples++;
  }

  // Returns CAMERA_STEP_MS only while Follow camera needs smoothing; null when settled or hidden.
  nextFrameDelay(actors) {
    if (!this.visible || this.mode !== 'follow' || !this.followedKey) return null;
    const actor = actors?.get(this.followedKey);
    if (!actor) return null;
    if (this.smoothingActive) return CAMERA_STEP_MS;
    const desired = this.followDesiredCenter(actor);
    const dist = Math.hypot(desired.x - this.centerX, desired.y - this.centerY);
    if (dist > FOLLOW_SETTLE_EPS) {
      this.smoothingActive = true;
      return CAMERA_STEP_MS;
    }
    return null;
  }

  mapToScreen(mx, my, cam = this.transform) {
    return {
      x: Math.round(cam.offsetX + mx * cam.scale),
      y: Math.round(cam.offsetY + my * cam.scale),
    };
  }

  screenToMap(sx, sy, cam = this.transform) {
    const insideMap =
      sx >= cam.offsetX && sx <= cam.offsetX + cam.mapW &&
      sy >= cam.offsetY && sy <= cam.offsetY + cam.mapH;
    const x = cam.scale > 0 ? (sx - cam.offsetX) / cam.scale : 0;
    const y = cam.scale > 0 ? (sy - cam.offsetY) / cam.scale : 0;
    return { x: Math.round(x), y: Math.round(y), insideMap };
  }

  telemetry() {
    const s = this.stats;
    return {
      mode: this.mode,
      width: this.width,
      height: this.height,
      zoom: this.zoom,
      scale: Math.round(this.transform.scale * 1000) / 1000,
      centerX: Math.round(this.centerX),
      centerY: Math.round(this.centerY),
      followedKey: this.followedKey,
      smoothingActive: this.smoothingActive,
      cameraUpdates: s.cameraUpdates,
      followTargetSamples: s.followTargetSamples,
      followTargetVisibleSamples: s.followTargetVisibleSamples,
      followTargetVisiblePct: s.followTargetSamples > 0
        ? Math.round((s.followTargetVisibleSamples / s.followTargetSamples) * 1000) / 10
        : null,
      followLabelVisiblePct: s.followTargetSamples > 0
        ? Math.round((s.followLabelVisibleSamples / s.followTargetSamples) * 1000) / 10
        : null,
      overshootCount: s.overshootCount,
      settledStops: s.settledStops,
      panOverrides: s.panOverrides,
      locateCount: s.locateCount,
      fitActive: this.fitActive,
    };
  }
}

// Renderer-independent pointer drag & scroll-wheel gesture controller for Sakura Island map navigation.
// Distinguishes click vs drag via DRAG_THRESHOLD_PX, converts pixel deltas into canonical map pan deltas,
// debounces wheel zoom notches, and releases state cleanly on view switches or window exit.
export class MapPointerController {
  constructor({ thresholdPx = DRAG_THRESHOLD_PX, wheelStepPx = WHEEL_STEP_PX, wheelCooldownMs = WHEEL_COOLDOWN_MS } = {}) {
    this.thresholdPx = thresholdPx;
    this.wheelStepPx = wheelStepPx;
    this.wheelCooldownMs = wheelCooldownMs;
    this.drag = null;
    this.wheelAcc = 0;
    this.wheelLastAt = 0;
    this.wheelEventAt = 0;
  }

  isActive() {
    return !!this.drag;
  }

  isDragging() {
    return !!this.drag?.dragging;
  }

  beginDrag(x, y, { mode = 'explore' } = {}) {
    if (mode === 'overview' || !Number.isFinite(x) || !Number.isFinite(y)) {
      this.drag = null;
      return false;
    }
    this.drag = {
      startX: x,
      startY: y,
      lastX: x,
      lastY: y,
      dragging: false,
    };
    return true;
  }

  moveDrag(x, y, { pressedButton = 'left', scale = 1 } = {}) {
    if (!this.drag) return null;
    if (pressedButton !== undefined && pressedButton !== 'left') {
      this.drag = null;
      return { cancelled: true, dragging: false };
    }
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(scale) || scale <= 0) return null;
    const totalDist = Math.hypot(x - this.drag.startX, y - this.drag.startY);
    if (!this.drag.dragging && totalDist < this.thresholdPx) {
      return null;
    }
    const started = !this.drag.dragging;
    const prevX = started ? this.drag.startX : this.drag.lastX;
    const prevY = started ? this.drag.startY : this.drag.lastY;
    this.drag.dragging = true;
    this.drag.lastX = x;
    this.drag.lastY = y;
    const dxPx = x - prevX;
    const dyPx = y - prevY;
    if (dxPx === 0 && dyPx === 0) return null;
    return {
      dragging: true,
      started,
      dxPx,
      dyPx,
      dxMap: -dxPx / scale,
      dyMap: -dyPx / scale,
    };
  }

  endDrag() {
    const wasDragging = !!this.drag?.dragging;
    this.drag = null;
    return { wasDragging };
  }

  // Returns +1 (zoom in), -1 (zoom out), or 0 (accumulating / cooled down).
  handleWheel({ deltaY = 0, deltaLinesY = null, touchPhase = null, now = Date.now() } = {}) {
    if (Number.isFinite(deltaLinesY) && deltaLinesY !== 0) {
      if (now - this.wheelLastAt < this.wheelCooldownMs) return 0;
      this.wheelLastAt = now;
      this.wheelAcc = 0;
      return deltaLinesY > 0 ? +1 : -1;
    }
    if (!Number.isFinite(deltaY) || deltaY === 0) return 0;
    if (touchPhase === 'started' || now - this.wheelEventAt > 250 || deltaY * this.wheelAcc < 0) {
      this.wheelAcc = 0;
    }
    this.wheelEventAt = now;
    this.wheelAcc += deltaY;
    if (Math.abs(this.wheelAcc) < this.wheelStepPx || now - this.wheelLastAt < this.wheelCooldownMs) {
      return 0;
    }
    const dir = this.wheelAcc > 0 ? +1 : -1;
    this.wheelAcc = 0;
    this.wheelLastAt = now;
    return dir;
  }

  cancel() {
    this.drag = null;
    this.wheelAcc = 0;
  }
}

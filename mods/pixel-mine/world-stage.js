import { WORLD_SPRITE_SIZE } from './world-movement.js';
import {
  ANCHORS,
  GROUND_FOOTPRINT_RADIUS,
  ISLAND_SPAWNS,
  MAP_HEIGHT,
  MAP_WIDTH,
  WALKABLE_REGIONS,
  isPointWalkable,
  regionAt,
} from './world-navigation.js';
import {
  CAMERA_MODES,
  CAMERA_PRESETS,
  DEFAULT_ZOOM,
  IslandCamera,
  MAX_ZOOM,
  MIN_FIT_ZOOM,
  MIN_ZOOM,
  WORLD_STAGE_ZOOM_KEY,
  ZOOM_LEVELS,
  computeCameraTransform,
  computeFitIslandZoom,
  normalizeCameraMode,
  resolveSavedStageZoom,
} from './world-camera.js';

export const WORLD_STAGE_KEY = 'pixel-mine.world-stage.v1';
export const WORLD_STAGE_CAMERA_KEY = 'pixel-mine.world-stage-camera.v1';
export const WORLD_STAGE_DEBUG_KEY = 'pixel-mine.world-stage-debug.v1';
export const ISLAND_MAP_WIDTH = MAP_WIDTH;
export const ISLAND_MAP_HEIGHT = MAP_HEIGHT;
export const STAGE_SPRITE_SIZE = WORLD_SPRITE_SIZE;
export const STAGE_NAMEPLATE_WIDTH = 96;
export const STAGE_NAMEPLATE_HEIGHT = 32;

export {
  CAMERA_MODES,
  CAMERA_PRESETS,
  DEFAULT_ZOOM,
  MAX_ZOOM,
  MIN_FIT_ZOOM,
  MIN_ZOOM,
  WORLD_STAGE_ZOOM_KEY,
  ZOOM_LEVELS,
  computeFitIslandZoom,
  resolveSavedStageZoom,
};

function parseFlag(value) {
  if (typeof value === 'boolean') return value;
  if (value === '1' || value === 'true') return true;
  if (value === '0' || value === 'false') return false;
  return undefined;
}

export function isExperimentalStageEnabled({ options, readShared, readLocal } = {}) {
  // Scene choice is independent of application colors. Legacy remains an explicit preference.
  const fromOpt = parseFlag(options?.experimentalStage);
  if (fromOpt !== undefined) return fromOpt;
  if (typeof readShared === 'function') {
    try {
      const fromShared = parseFlag(readShared(WORLD_STAGE_KEY));
      if (fromShared !== undefined) return fromShared;
    } catch {}
  }
  if (typeof readLocal === 'function') {
    try {
      const fromLocal = parseFlag(readLocal(WORLD_STAGE_KEY));
      if (fromLocal !== undefined) return fromLocal;
    } catch {}
  }
  // Default to the recovered island when no explicit scene preference is saved.
  return true;
}

export function isStageDebugEnabled({ options, readShared, readLocal } = {}) {
  const fromOpt = parseFlag(options?.debugNavigation);
  if (fromOpt !== undefined) return fromOpt;
  if (typeof readShared === 'function') {
    try {
      const fromShared = parseFlag(readShared(WORLD_STAGE_DEBUG_KEY));
      if (fromShared !== undefined) return fromShared;
    } catch {}
  }
  if (typeof readLocal === 'function') {
    try {
      const fromLocal = parseFlag(readLocal(WORLD_STAGE_DEBUG_KEY));
      if (fromLocal !== undefined) return fromLocal;
    } catch {}
  }
  return false;
}

// Returns explicit saved camera mode preference if present, or undefined when none is saved.
export function resolveExplicitStageCameraMode({ options, readShared, readLocal } = {}) {
  const fromOpt = normalizeCameraMode(options?.stageCamera);
  if (fromOpt) return fromOpt;
  if (typeof readShared === 'function') {
    try {
      const fromShared = normalizeCameraMode(readShared(WORLD_STAGE_CAMERA_KEY));
      if (fromShared) return fromShared;
    } catch {}
  }
  if (typeof readLocal === 'function') {
    try {
      const fromLocal = normalizeCameraMode(readLocal(WORLD_STAGE_CAMERA_KEY));
      if (fromLocal) return fromLocal;
    } catch {}
  }
  return undefined;
}

export function resolveStageCameraMode(sources = {}) {
  return resolveExplicitStageCameraMode(sources) ?? 'explore';
}

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

// Single canonical projection shared by artwork, occluders, shadows, actors, markers, hit targets, and debug overlay.
export function stageCameraTransform(params) {
  return computeCameraTransform(params);
}

export class WorldStageController {
  constructor({ width = 377, height = 400, mode = 'explore', zoom = DEFAULT_ZOOM } = {}) {
    this.width = Math.max(120, Math.round(width));
    this.height = Math.max(120, Math.round(height));
    this.cam = new IslandCamera({ width: this.width, height: this.height, mode, zoom });
    this.spriteSize = this.computeSpriteSize();
    this.space = null;
    this.slots = new Map();     // key -> spawn index
    this.actors = new Map();    // key -> canonical map-space actor state
  }

  get mode() { return this.cam.mode; }
  set mode(value) {
    const next = normalizeCameraMode(value) ?? 'explore';
    this.cam.mode = next;
    this.cam.recompute();
  }

  get camera() { return this.cam.transform; }
  get zoom() { return this.cam.zoom; }
  get followedKey() { return this.cam.followedKey; }
  get focusX() { return this.cam.centerX; }
  set focusX(v) { this.cam.centerX = v; }
  get focusY() { return this.cam.centerY; }
  set focusY(v) { this.cam.centerY = v; }

  setVisible(visible) {
    this.cam.setVisible(visible);
  }

  setWorldBounds(mapWidth, mapHeight) {
    const changed = this.cam.setWorldBounds(mapWidth, mapHeight);
    if (changed) this.spriteSize = this.computeSpriteSize();
    return changed;
  }

  computeSpriteSize() {
    const base = this.width < 300 ? 52 : 62;
    const z = this.cam.mode === 'overview' ? 1 : this.cam.zoom;
    return clamp(Math.round(base * z), 24, 96);
  }

  tileWidth() {
    return Math.min(STAGE_NAMEPLATE_WIDTH, Math.max(Math.min(this.spriteSize, 66) + 8, this.width - 12));
  }

  setMode(mode, { explicit = true, targetKey = null } = {}) {
    const changed = this.cam.setMode(mode, { explicit, targetKey, actors: this.actors });
    this.spriteSize = this.computeSpriteSize();
    return changed;
  }

  setPreset(name) {
    const changed = this.cam.setPreset(name);
    this.spriteSize = this.computeSpriteSize();
    return changed;
  }

  panBy(dxMap, dyMap) {
    const t = this.cam.panBy(dxMap, dyMap);
    this.spriteSize = this.computeSpriteSize();
    return t;
  }

  setZoom(nextZoom, opts = {}) {
    const changed = this.cam.setZoom(nextZoom, { ...opts, actors: this.actors });
    this.spriteSize = this.computeSpriteSize();
    return changed;
  }

  zoomIn(opts = {}) {
    const changed = this.cam.zoomIn({ ...opts, actors: this.actors });
    this.spriteSize = this.computeSpriteSize();
    return changed;
  }

  zoomOut(opts = {}) {
    const changed = this.cam.zoomOut({ ...opts, actors: this.actors });
    this.spriteSize = this.computeSpriteSize();
    return changed;
  }

  resetZoom(opts = {}) {
    const changed = this.cam.resetZoom({ ...opts, actors: this.actors });
    this.spriteSize = this.computeSpriteSize();
    return changed;
  }

  fitIsland() {
    const changed = this.cam.fitIsland();
    this.spriteSize = this.computeSpriteSize();
    return changed;
  }

  locateActor(key, { follow = false } = {}) {
    const changed = this.cam.locateActor(key, this.actors, { follow });
    this.spriteSize = this.computeSpriteSize();
    return changed;
  }

  focusActor(key) {
    return this.locateActor(key, { follow: false });
  }

  updateCamera() {
    this.cam.resize(this.width, this.height);
    this.cam.recompute();
    this.spriteSize = this.computeSpriteSize();
  }

  tickCamera(elapsedMs, { reducedMotion = false } = {}) {
    return this.cam.tick(elapsedMs, this.actors, { reducedMotion });
  }

  cameraNextFrameDelay() {
    return this.cam.nextFrameDelay(this.actors);
  }

  cameraTelemetry() {
    return this.cam.telemetry();
  }

  mapToScreen(mx, my, camera = this.camera) {
    return this.cam.mapToScreen(mx, my, camera);
  }

  screenToMap(sx, sy, camera = this.camera) {
    return this.cam.screenToMap(sx, sy, camera);
  }

  // Sync worker registrations in canonical map space; camera pan/zoom/resize NEVER mutates worker (x, y).
  sync({ space, keys, width, height, mode, motion, social, activities, savedPreference } = {}) {
    const nextWidth = Number.isFinite(width) ? Math.max(120, Math.round(width)) : this.width;
    const nextHeight = Number.isFinite(height) ? Math.max(120, Math.round(height)) : this.height;
    if (this.space !== space) {
      this.slots.clear();
      this.actors.clear();
      this.space = space;
      this.cam.resetForSpace({ savedMode: savedPreference });
    }
    const resized = this.width !== nextWidth || this.height !== nextHeight;
    this.width = nextWidth;
    this.height = nextHeight;
    if (resized) this.cam.resize(this.width, this.height);
    if (mode) this.cam.setMode(mode, { explicit: true, actors: this.actors });

    const live = new Set(keys);
    for (const key of this.slots.keys()) {
      if (!live.has(key)) {
        this.slots.delete(key);
        this.actors.delete(key);
      }
    }
    const occupied = new Set(this.slots.values());
    let nextFree = 0;
    for (const key of [...live].sort()) {
      const liveMotion = motion?.position?.(key);
      const liveSocial = social?.stateFor?.(key) ?? null;
      const liveActivity = activities?.stateFor?.(key) ?? null;
      if (!this.slots.has(key)) {
        while (occupied.has(nextFree)) nextFree++;
        this.slots.set(key, nextFree);
        occupied.add(nextFree);
        const spawn = ISLAND_SPAWNS[nextFree % ISLAND_SPAWNS.length];
        this.actors.set(key, {
          key,
          slot: nextFree,
          x: liveMotion?.x ?? spawn.x,
          y: liveMotion?.y ?? spawn.y,
          region: liveMotion?.region ?? spawn.region,
          facing: liveMotion?.facing ?? spawn.facing,
          state: liveMotion?.state ?? 'rest',
          phase: liveMotion?.phase ?? 0,
          route: liveMotion?.route ?? null,
          reservation: liveMotion?.reservation ?? null,
          waitReason: liveMotion?.waitReason ?? null,
          waitingForCorridor: liveMotion?.waitingForCorridor ?? null,
          corridorHeld: liveMotion?.corridorHeld ?? null,
          held: !!liveMotion?.held,
          swimming: !!liveMotion?.swimming,
          aboard: !!liveMotion?.aboard,
          social: liveSocial,
          activity: liveActivity,
        });
      } else if (liveMotion) {
        const actor = this.actors.get(key);
        actor.x = liveMotion.x;
        actor.y = liveMotion.y;
        actor.region = liveMotion.region;
        actor.facing = liveMotion.facing;
        actor.state = liveMotion.state;
        actor.phase = liveMotion.phase;
        actor.route = liveMotion.route;
        actor.reservation = liveMotion.reservation;
        actor.waitReason = liveMotion.waitReason ?? null;
        actor.waitingForCorridor = liveMotion.waitingForCorridor ?? null;
        actor.corridorHeld = liveMotion.corridorHeld ?? null;
        actor.held = !!liveMotion.held;
        actor.swimming = !!liveMotion.swimming;
        actor.aboard = !!liveMotion.aboard;
        actor.social = liveSocial;
        actor.activity = liveActivity;
      } else {
        const actor = this.actors.get(key);
        if (actor) {
          actor.social = liveSocial;
          actor.activity = liveActivity;
        }
      }
    }

    this.cam.reconcileActors(this.actors, { savedPreference });
    this.spriteSize = this.computeSpriteSize();
    return this.projected();
  }

  // Canonical map-space position (invariant under camera pan/zoom/mode/resize).
  position(key) {
    return this.actors.get(key);
  }

  // Depth-sorted projected actors with explicit viewport visibility culling for Explore/Follow mode.
  projected() {
    const cam = this.camera;
    const halfTile = Math.ceil(this.tileWidth() / 2);
    const ordered = [...this.actors.values()].sort((a, b) => a.y - b.y || a.key.localeCompare(b.key));
    return ordered.map(actor => {
      const screen = this.mapToScreen(actor.x, actor.y, cam);
      const visible = cam.mode === 'overview'
        ? (screen.x >= cam.offsetX && screen.x <= cam.offsetX + cam.mapW &&
           screen.y >= cam.offsetY && screen.y <= cam.offsetY + cam.mapH)
        : (screen.x + halfTile >= 0 && screen.x - halfTile <= this.width &&
           screen.y + STAGE_NAMEPLATE_HEIGHT >= 0 && screen.y - this.spriteSize <= this.height);
      const footVisible = screen.x >= 0 && screen.x <= this.width && screen.y >= 0 && screen.y <= this.height;
      return {
        ...actor,
        screenX: screen.x,
        screenY: screen.y,
        visible,
        footVisible,
        isFollowed: cam.mode === 'follow' && actor.key === this.cam.followedKey,
      };
    });
  }

  close() {
    this.cam.setVisible(false);
    this.cam.followedKey = null;
    this.slots.clear();
    this.actors.clear();
    this.space = null;
  }
}

// Deterministic presentation-only micro-offset for clustered Overview markers.
// Never mutates canonical (x, y) or screen (screenX, screenY); clamps strictly inside the island rect.
export function spreadOverviewMarkers(projected, cam, markerSize = 22) {
  const r = Math.ceil(markerSize / 2);
  const minGap = markerSize + 2;
  const maxShift = 14;
  const minX = cam.offsetX + r;
  const maxX = cam.offsetX + cam.mapW - r;
  const minY = cam.offsetY + r;
  const maxY = cam.offsetY + cam.mapH - r;

  const items = projected.map(p => ({
    ...p,
    displayX: clamp(p.screenX, minX, maxX),
    displayY: clamp(p.screenY, minY, maxY),
  }));

  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        const a = items[i];
        const b = items[j];
        let dx = b.displayX - a.displayX;
        let dy = b.displayY - a.displayY;
        let d = Math.hypot(dx, dy);
        if (d >= minGap) continue;
        if (d < 0.01) {
          const angle = ((i * 2.39996 + j * 1.1) % (Math.PI * 2));
          dx = Math.cos(angle);
          dy = Math.sin(angle);
          d = 1;
        }
        const push = (minGap - d) * 0.55;
        const ux = dx / d;
        const uy = dy / d;
        a.displayX = clamp(a.displayX - ux * push, Math.max(minX, a.screenX - maxShift), Math.min(maxX, a.screenX + maxShift));
        a.displayY = clamp(a.displayY - uy * push, Math.max(minY, a.screenY - maxShift), Math.min(maxY, a.screenY + maxShift));
        b.displayX = clamp(b.displayX + ux * push, Math.max(minX, b.screenX - maxShift), Math.min(maxX, b.screenX + maxShift));
        b.displayY = clamp(b.displayY + uy * push, Math.max(minY, b.screenY - maxShift), Math.min(maxY, b.screenY + maxShift));
      }
    }
  }
  return items.map(it => ({ ...it, displayX: Math.round(it.displayX), displayY: Math.round(it.displayY) }));
}

export { ANCHORS, GROUND_FOOTPRINT_RADIUS, ISLAND_SPAWNS, WALKABLE_REGIONS, isPointWalkable, regionAt };

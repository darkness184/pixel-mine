// Renderer-independent 2.5D depth model, foreground occluder metadata, mask verification,
// and ground contact shadow geometry for Sakura Island V3 (1536 x 1024 canonical map space).

import { MAP_HEIGHT, MAP_WIDTH, isPointWalkable } from './world-navigation.js';
import { isExpandedPointWalkable } from './world-terrain.js';

export const WORLD_STAGE_DEPTH_KEY = 'pixel-mine.world-stage-depth.v1';
export const OCCLUSION_ART_DIR = 'mods/pixel-mine/art/experimental/island-occlusion/';

// Tightly cropped RGBA foreground occluders extracted directly from sakura-island-v3.png.
// Every depthY is anchored to the object's ground contact line in canonical 1536 x 1024 coordinates:
//   actor.y < occluder.depthY  -> actor is BEHIND occluder (occluder renders over overlapping pixels)
//   actor.y >= occluder.depthY -> actor is IN FRONT of occluder (actor & shadow render over occluder)
export const ISLAND_OCCLUDERS = Object.freeze([
  Object.freeze({
    id: 'courtyard-west-sakura',
    label: 'West Sakura Canopy',
    asset: OCCLUSION_ART_DIR + 'courtyard-west-sakura.png',
    x: 438,
    y: 340,
    w: 186,
    h: 108,
    depthY: 474,
    order: 10,
    regions: Object.freeze(['west-upper-path', 'torii-courtyard']),
  }),
  Object.freeze({
    id: 'red-bridge-railing',
    label: 'Red Bridge Front Railing',
    asset: OCCLUSION_ART_DIR + 'red-bridge-railing.png',
    x: 982,
    y: 470,
    w: 149,
    h: 70,
    depthY: 516,
    order: 20,
    regions: Object.freeze(['red-bridge']),
  }),
  Object.freeze({
    id: 'torii-arch',
    label: 'Torii Roof & Shimenawa',
    asset: OCCLUSION_ART_DIR + 'torii-arch.png',
    x: 590,
    y: 326,
    w: 292,
    h: 138,
    depthY: 522,
    order: 30,
    regions: Object.freeze(['upper-stairs', 'torii-courtyard']),
  }),
  Object.freeze({
    id: 'torii-left-pillar',
    label: 'Torii Left Pillar',
    asset: OCCLUSION_ART_DIR + 'torii-left-pillar.png',
    x: 642,
    y: 404,
    w: 40,
    h: 124,
    depthY: 525,
    order: 31,
    regions: Object.freeze(['torii-courtyard']),
  }),
  Object.freeze({
    id: 'torii-right-pillar',
    label: 'Torii Right Pillar',
    asset: OCCLUSION_ART_DIR + 'torii-right-pillar.png',
    x: 790,
    y: 404,
    w: 40,
    h: 124,
    depthY: 525,
    order: 32,
    regions: Object.freeze(['torii-courtyard']),
  }),
]);

// Deferred occluders audited and intentionally excluded because no valid walkable route crosses behind them
// or flat raster separation is unnecessary in Task 15B.4.
export const DEFERRED_OCCLUDERS = Object.freeze([
  Object.freeze({ id: 'courtyard-bench', reason: 'no-walkable-ground-behind' }),
  Object.freeze({ id: 'tea-table', reason: 'patio-route-passes-south-only' }),
  Object.freeze({ id: 'dock-crates', reason: 'dock-route-passes-south-only' }),
  Object.freeze({ id: 'buildings-roofs', reason: 'no-walkable-ground-behind' }),
]);

function parseFlag(value) {
  if (typeof value === 'boolean') return value;
  if (value === '1' || value === 'true') return true;
  if (value === '0' || value === 'false') return false;
  return undefined;
}

export function isStageDepthEnabled({ options, readShared, readLocal } = {}) {
  const fromOpt = parseFlag(options?.stageDepth);
  if (fromOpt !== undefined) return fromOpt;
  if (typeof readShared === 'function') {
    try {
      const fromShared = parseFlag(readShared(WORLD_STAGE_DEPTH_KEY));
      if (fromShared !== undefined) return fromShared;
    } catch {}
  }
  if (typeof readLocal === 'function') {
    try {
      const fromLocal = parseFlag(readLocal(WORLD_STAGE_DEPTH_KEY));
      if (fromLocal !== undefined) return fromLocal;
    } catch {}
  }
  return true;
}

// Project a canonical occluder crop rectangle using the exact same stageCameraTransform as the base map.
// Uses edge-to-edge rounding so projected overlays align cleanly with zero rounding seam.
export function projectOccluder(occluder, cam) {
  if (!occluder || !cam || cam.mode === 'overview') {
    return { left: 0, top: 0, width: 0, height: 0, depthScreenY: 0, visible: false };
  }
  const left = Math.round(cam.offsetX + occluder.x * cam.scale);
  const top = Math.round(cam.offsetY + occluder.y * cam.scale);
  const right = Math.round(cam.offsetX + (occluder.x + occluder.w) * cam.scale);
  const bottom = Math.round(cam.offsetY + (occluder.y + occluder.h) * cam.scale);
  const width = Math.max(1, right - left);
  const height = Math.max(1, bottom - top);
  const depthScreenY = Math.round(cam.offsetY + occluder.depthY * cam.scale);
  const visible =
    left + width >= 0 && left <= cam.viewWidth &&
    top + height >= 0 && top <= cam.viewHeight;
  return { left, top, width, height, depthScreenY, visible };
}

// Deterministic world-space depth ordering interleaving visible actors and visible foreground occluders.
// Rule:
//   - Lower canonical depthY renders first (farther back).
//   - On exact tie (actor.y === occluder.depthY), occluder renders BEFORE actor so footY >= depthY is in front.
//   - Actor vs actor tie-break: stable worker key.
//   - Occluder vs occluder tie-break: declarative order, then id.
export function buildDepthOrder(projectedActors, cam, { occluders = ISLAND_OCCLUDERS, verifiedIds = null } = {}) {
  if (!cam || cam.mode === 'overview') return [];
  const items = [];
  for (const pos of projectedActors) {
    if (!pos.visible) continue;
    items.push({ kind: 'actor', depthY: pos.y, tie: 1, sortId: pos.key, order: 0, pos });
  }
  for (const occ of occluders) {
    if (verifiedIds && !verifiedIds.has(occ.id)) continue;
    const proj = projectOccluder(occ, cam);
    if (!proj.visible) continue;
    items.push({ kind: 'occluder', depthY: occ.depthY, tie: 0, sortId: occ.id, order: occ.order ?? 0, occluder: occ, proj });
  }
  items.sort((a, b) =>
    a.depthY - b.depthY ||
    a.tie - b.tie ||
    a.order - b.order ||
    a.sortId.localeCompare(b.sortId)
  );
  return items;
}

export const SMART_OCCLUSION_MIN_OVERLAP = 0.08;
export const SMART_OCCLUSION_BUSY_OPACITY = 0.84;
export const SMART_OCCLUSION_FOCUS_OPACITY = 0.74;

// Determine whether a worker qualifies for smart foreground occlusion visibility enhancement.
// Ordinary unfocused, unfollowed Idle workers (including decorative roaming/social/activities)
// return null and retain full 2.5D foreground occlusion.
export function occlusionVisibilityPriority(worker, pos, animationState = null) {
  if (!worker || !pos) return null;
  const statusKind = worker.agentStatus;
  const anim = animationState ?? worker.animationState ?? null;
  const isBusy =
    statusKind === 'working' ||
    statusKind === 'blocked' ||
    statusKind === 'error' ||
    statusKind === 'done' ||
    anim === 'work' ||
    anim === 'skill' ||
    anim === 'blocked' ||
    anim === 'error' ||
    anim === 'happy' ||
    worker.decoration?.kind === 'celebration';
  if (isBusy) return { priority: 'busy', opacity: SMART_OCCLUSION_BUSY_OPACITY };
  if (worker.active || pos.isFollowed) {
    return { priority: 'focus', opacity: SMART_OCCLUSION_FOCUS_OPACITY };
  }
  return null;
}

// Compute which verified foreground occluders meaningfully overlap an actor's projected sprite rect
// while standing strictly in front of the actor (actor.y < occluder.depthY).
export function detectActorOcclusion(pos, spriteSize, footShift, cam, {
  occluders = ISLAND_OCCLUDERS,
  verifiedIds = null,
  minOverlapRatio = SMART_OCCLUSION_MIN_OVERLAP,
} = {}) {
  if (!pos || !pos.visible || !cam || cam.mode === 'overview' || spriteSize <= 0) {
    return { occluded: false, overlapRatio: 0, occluderIds: [] };
  }
  const ax1 = Math.round(pos.screenX - spriteSize / 2);
  const ay1 = Math.round(pos.screenY - spriteSize + (footShift ?? 0));
  const ax2 = ax1 + spriteSize;
  const ay2 = ay1 + spriteSize;
  const spriteArea = spriteSize * spriteSize;
  const occluderIds = [];
  let maxOverlap = 0;

  for (const occ of occluders) {
    if (verifiedIds && !verifiedIds.has(occ.id)) continue;
    // Actor is in front of or tied with this occluder -> not occluded by it.
    if (pos.y >= occ.depthY) continue;
    const proj = projectOccluder(occ, cam);
    if (!proj.visible) continue;
    const ix = Math.min(ax2, proj.left + proj.width) - Math.max(ax1, proj.left);
    if (ix <= 0) continue;
    const iy = Math.min(ay2, proj.top + proj.height) - Math.max(ay1, proj.top);
    if (iy <= 0) continue;
    const ratio = (ix * iy) / spriteArea;
    if (ratio >= minOverlapRatio) {
      occluderIds.push(occ.id);
      if (ratio > maxOverlap) maxOverlap = ratio;
    }
  }

  return {
    occluded: occluderIds.length > 0,
    overlapRatio: Math.round(maxOverlap * 1000) / 1000,
    occluderIds,
  };
}

// Plan bounded, per-actor smart visibility overlays for workers behind foreground occluders.
// Normal idle workers stay 100% occluded; active busy or focused/followed workers receive a
// subtle pointer-transparent visibility pass over the occluder so they remain clearly recognizable
// while preserving 2.5D depth perception and untouched base artwork.
export function planSmartOcclusionVisibility(projectedActors, workers, cam, {
  spriteSize = 62,
  footOffsetFor = () => 0,
  animationStateFor = () => null,
  occluders = ISLAND_OCCLUDERS,
  verifiedIds = null,
  depthEnabled = true,
} = {}) {
  const overlays = new Map();
  if (!depthEnabled || !cam || cam.mode === 'overview') return overlays;
  for (const pos of projectedActors) {
    if (!pos?.visible) continue;
    const worker = workers?.get?.(pos.key);
    if (!worker) continue;
    const boost = occlusionVisibilityPriority(worker, pos, animationStateFor(pos.key));
    if (!boost) continue;
    const footShift = footOffsetFor(pos, worker);
    const hit = detectActorOcclusion(pos, spriteSize, footShift, cam, { occluders, verifiedIds });
    if (hit.occluded) {
      overlays.set(pos.key, {
        key: pos.key,
        priority: boost.priority,
        opacity: boost.opacity,
        overlapRatio: hit.overlapRatio,
        occluderIds: hit.occluderIds,
      });
    }
  }
  return overlays;
}

// Subtle, pixel-compatible dark ground contact shadow geometry anchored to canonical foot position.
// Returns null if in Overview mode, offscreen, or not on valid walkable ground.
export function groundShadowGeometry(pos, spriteSize, cam) {
  if (!pos || !pos.visible || !cam || cam.mode === 'overview') return null;
  if (!isExpandedPointWalkable(pos.x, pos.y)) return null;
  const width = Math.max(18, Math.round(spriteSize * 0.46));
  const height = Math.max(6, Math.round(spriteSize * 0.14));
  const innerWidth = Math.max(10, Math.round(width * 0.62));
  const innerHeight = Math.max(4, Math.round(height * 0.56));
  const left = Math.round(pos.screenX - width / 2);
  const top = Math.round(pos.screenY - Math.round(height * 0.58));
  return {
    left,
    top,
    width,
    height,
    innerLeft: Math.round((width - innerWidth) / 2),
    innerTop: Math.round((height - innerHeight) / 2),
    innerWidth,
    innerHeight,
  };
}

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

export function validOcclusionPng(bytes, occluder) {
  if (!bytes || bytes.length < 33 || !occluder) return false;
  if (!PNG_SIGNATURE.every((b, i) => bytes[i] === b)) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // IHDR chunk: length 13, type 'IHDR', exact width & height, 8-bit RGBA (color type 6)
  if (view.getUint32(8) !== 13 || view.getUint32(12) !== 0x49484452) return false;
  if (view.getUint32(16) !== occluder.w || view.getUint32(20) !== occluder.h) return false;
  if (bytes[24] !== 8 || bytes[25] !== 6) return false;
  return true;
}

// Validate canonical metadata bounds against the 1536 x 1024 base map.
export function validOccluderMetadata(occluder) {
  return !!occluder &&
    typeof occluder.id === 'string' && occluder.id.length > 0 &&
    typeof occluder.asset === 'string' && occluder.asset.endsWith('.png') &&
    Number.isInteger(occluder.x) && occluder.x >= 0 &&
    Number.isInteger(occluder.y) && occluder.y >= 0 &&
    Number.isInteger(occluder.w) && occluder.w > 0 && occluder.x + occluder.w <= MAP_WIDTH &&
    Number.isInteger(occluder.h) && occluder.h > 0 && occluder.y + occluder.h <= MAP_HEIGHT &&
    Number.isFinite(occluder.depthY) && occluder.depthY >= 0 && occluder.depthY <= MAP_HEIGHT;
}

// Verify that ground-standing occluders align their depthY with their visible base (y + h)
// and that workplace anchors (especially Torii Courtyard) stand cleanly in front of Torii masks.
export function checkOccluderGroundAlignment(occluders = ISLAND_OCCLUDERS, {
  courtyardAnchorY = 548,
  maxBaseDriftPx = 10,
} = {}) {
  const issues = [];
  for (const occ of occluders) {
    if (!validOccluderMetadata(occ)) {
      issues.push({ id: occ?.id ?? 'unknown', reason: 'invalid-metadata' });
      continue;
    }
    const bottom = occ.y + occ.h;
    if (occ.id === 'torii-left-pillar' || occ.id === 'torii-right-pillar') {
      const drift = Math.abs(bottom - occ.depthY);
      if (drift > maxBaseDriftPx) {
        issues.push({ id: occ.id, reason: 'pillar-base-depth-drift', bottom, depthY: occ.depthY, drift });
      }
      if (occ.depthY >= courtyardAnchorY) {
        issues.push({ id: occ.id, reason: 'pillar-occludes-courtyard-anchor', depthY: occ.depthY, courtyardAnchorY });
      }
    }
    if (occ.id === 'torii-arch') {
      if (occ.depthY >= courtyardAnchorY) {
        issues.push({ id: occ.id, reason: 'arch-occludes-courtyard-anchor', depthY: occ.depthY, courtyardAnchorY });
      }
      // Arch lower beam must stay well above a standing character's face at courtyardAnchorY
      if (bottom > 470) {
        issues.push({ id: occ.id, reason: 'arch-beam-too-low', bottom, maxAllowedBottom: 470 });
      }
    }
  }
  return { ok: issues.length === 0, issues };
}

export async function loadOcclusionAssets(read, warn = msg => console.warn(msg), occluders = ISLAND_OCCLUDERS) {
  const verified = new Set();
  await Promise.all(occluders.map(async occ => {
    try {
      if (validOccluderMetadata(occ) && validOcclusionPng(await read(occ.asset), occ)) {
        verified.add(occ.id);
        return;
      }
    } catch {}
    warn('Pixel Mine occlusion mask unavailable for ' + occ.id + '. Rendering without that overlay.');
  }));
  return verified;
}

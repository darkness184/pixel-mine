// Optional 4x5 dedicated character interaction atlas loader & pose resolver (Task 23H.2).
// - Implements exact MANIFEST.json / ANIMATION-SPEC.md contract: 512 x 640 RGBA8, 4 cols x 5 rows of 128 x 128.
// - Never mutates or replaces existing atlas.png or walk.png; missing or corrupt optional interact.png
//   degrades cleanly to the actor's own atlas.png/walk.png + shared motion/VFX without hiding the actor.
// - Zero cross-character substitution; zero new timers.

import { SHIPPED_WORLD_DIGESTS } from './world-asset-digests.js';

export const DEFAULT_INTERACT_IDS = Object.freeze([
  'thunder',
  'golden',
  'amber',
  'lavender',
  'sakura',
  'nao-star',
  'luna-moon',
  'prism-hanfu',
]);

export const INTERACT_SHEET = Object.freeze({
  sheet: 'interact.png',
  columns: 4,
  rows: 5,
  frameSize: 128,
  width: 512,
  height: 640,
});

export const INTERACT_ANCHORS = Object.freeze({
  held: Object.freeze([64, 24]),
  standingBaselineY: 122,
  happyWaterlineY: 82,
  fearfulWaterlineY: 80,
  seated: Object.freeze([64, 118]),
});

export const INTERACT_ANIMATIONS = Object.freeze({
  held_struggle: Object.freeze({ row: 0, columns: Object.freeze([0, 1, 2, 3]), duration: 140, loop: true }),
  shy_refuse: Object.freeze({ row: 1, columns: Object.freeze([0, 1]), duration: 220, loop: true }),
  pout_refuse: Object.freeze({ row: 1, columns: Object.freeze([2, 3]), duration: 200, loop: true }),
  swim_happy: Object.freeze({ row: 2, columns: Object.freeze([0, 1, 2, 3]), duration: 220, loop: true }),
  swim_fearful: Object.freeze({ row: 3, columns: Object.freeze([0, 1, 2, 3]), duration: 140, loop: true }),
  sit_right: Object.freeze({ row: 4, columns: Object.freeze([0, 1]), duration: 320, loop: true }),
  sit_left: Object.freeze({ row: 4, columns: Object.freeze([2, 3]), duration: 320, loop: true }),
});

// Presentation-only ferry projection & seated passenger scales (Task 23H.3):
// Projects approved 128x128 ferry-boat.png cells at 1.55x and seated passengers at 0.64x
// so two seated passengers sit clearly side-by-side inside the wooden cockpit without
// overlapping faces or obscuring the bow lantern (zero artwork pixel modification).
export const FERRY_BOAT_RENDER_SCALE = 1.55;
export const SEATED_FERRY_SPRITE_SCALE = 0.64;

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0);
  return n;
});

export function validInteractPng(bytes, spec = INTERACT_SHEET) {
  if (!bytes || bytes.length < 45 || !PNG_SIGNATURE.every((byte, i) => bytes[i] === byte)) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(8) !== 13 || view.getUint32(12) !== 0x49484452 ||
      view.getUint32(16) !== spec.width || view.getUint32(20) !== spec.height ||
      bytes[24] !== 8 || bytes[25] !== 6) return false;
  let hasPixels = false;
  for (let offset = 8; offset + 12 <= bytes.length;) {
    const length = view.getUint32(offset);
    const end = offset + length + 8;
    if (end + 4 > bytes.length) return false;
    let crc = -1;
    for (let i = offset + 4; i < end; i++) crc = (crc >>> 8) ^ CRC_TABLE[(crc ^ bytes[i]) & 255];
    if ((~crc >>> 0) !== view.getUint32(end)) return false;
    const type = view.getUint32(offset + 4);
    if (type === 0x49444154 && length > 0) hasPixels = true;
    if (type === 0x49454e44) return hasPixels && length === 0 && end + 4 === bytes.length;
    offset = end + 4;
  }
  return false;
}

export async function loadInteractAssets(
  read,
  { ids = DEFAULT_INTERACT_IDS, warn = message => console.warn(message) } = {},
) {
  const assets = new Map();
  await Promise.all(ids.map(async id => {
    const rel = 'mods/pixel-mine/sprites/chibi/' + id + '/' + INTERACT_SHEET.sheet;
    try {
      const bytes = await read(rel);
      if (validInteractPng(bytes, INTERACT_SHEET)) {
        assets.set(id, INTERACT_SHEET);
        return;
      }
    } catch {}
    warn('Pixel Mine optional interact asset unavailable for ' + id + '. Using character fallback.');
  }));
  return assets;
}

export async function loadInstalledInteractAssets(
  read,
  getDigests,
  { ids = DEFAULT_INTERACT_IDS, warn = message => console.warn(message) } = {},
) {
  const assets = await loadInteractAssets(read, { ids, warn: () => {} });
  if (assets.size < ids.length && getDigests) {
    let digests;
    try { digests = await getDigests(); } catch {}
    for (const id of ids) {
      if (assets.has(id)) continue;
      const rel = 'mods/pixel-mine/sprites/chibi/' + id + '/' + INTERACT_SHEET.sheet;
      const expected = SHIPPED_WORLD_DIGESTS[rel];
      const actual = digests?.[rel];
      if (expected && typeof actual === 'string' && actual.toUpperCase() === expected) {
        assets.set(id, INTERACT_SHEET);
      }
    }
  }
  for (const id of ids) {
    if (!assets.has(id)) {
      warn('Pixel Mine optional interact asset unavailable for ' + id + '. Using character fallback.');
    }
  }
  return assets;
}

// Resolve a single frame descriptor for atlasSprite({ id, index, sheet, row, rows, columns }, size).
export function interactPose(spec, animId, elapsedMs = 0) {
  if (!spec || !Object.hasOwn(INTERACT_ANIMATIONS, animId)) return undefined;
  const def = INTERACT_ANIMATIONS[animId];
  const count = def.columns.length;
  const step = Math.floor(Math.max(0, elapsedMs) / def.duration);
  const colIdx = def.loop ? (step % count) : Math.min(count - 1, step);
  return {
    sheet: spec.sheet,
    row: def.row,
    index: def.columns[colIdx],
    columns: spec.columns,
    rows: spec.rows,
    animId,
    preCroppedWaterline: animId === 'swim_happy' || animId === 'swim_fearful',
    seated: animId === 'sit_right' || animId === 'sit_left',
  };
}

// Select the appropriate dedicated interaction pose for an actor based on live interaction state.
// Priority: held_struggle > swim_fearful/swim_happy > aboard sit_right/sit_left > env rest > shy/pout refusal.
// Returns undefined when no dedicated interact pose applies or when interactSpec is absent (clean fallback!).
export function resolveInteractPoseForActor({
  interactSpec = null,
  statusKind = 'idle',
  heldSample = null,
  swimSample = null,
  proximitySample = null,
  envSample = null,
  aboard = false,
  facing = 'right',
  now = 0,
} = {}) {
  if (!interactSpec) return undefined;
  // Never override Blocked/Error alert animations with decorative poses!
  if (statusKind === 'blocked' || statusKind === 'error') return undefined;

  if (heldSample) {
    return interactPose(interactSpec, 'held_struggle', heldSample.elapsedMs ?? now);
  }
  if (swimSample) {
    const animId = swimSample.panic ? 'swim_fearful' : 'swim_happy';
    return interactPose(interactSpec, animId, swimSample.elapsedMs ?? now);
  }
  if (aboard) {
    const animId = facing === 'left' ? 'sit_left' : 'sit_right';
    return interactPose(interactSpec, animId, now);
  }
  if (envSample?.reactionId === 'rest') {
    const animId = facing === 'left' ? 'sit_left' : 'sit_right';
    return interactPose(interactSpec, animId, envSample.elapsedMs ?? now);
  }
  if (envSample?.reactionId === 'pout' || envSample?.reactionId === 'head_shake') {
    return interactPose(interactSpec, 'pout_refuse', envSample.elapsedMs ?? now);
  }
  if (proximitySample) {
    const id = proximitySample.reactionId ?? proximitySample.id;
    if (id === 'shy_blush' || id === 'hide') {
      return interactPose(interactSpec, 'shy_refuse', proximitySample.elapsedMs ?? now);
    }
    if (id === 'startled' || id === 'avoid' || id === 'pout' || id === 'head_shake') {
      return interactPose(interactSpec, 'pout_refuse', proximitySample.elapsedMs ?? now);
    }
  }
  return undefined;
}

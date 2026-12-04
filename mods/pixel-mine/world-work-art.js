// Optional dedicated Working Atlas loader & Working Aura procedural presentation layer (Task 23J.3H.1-H.2).
// - Validates optional 512x128 RGBA8 sprites/chibi/<id>/work.png (4 x 128x128 cells, 220ms/frame, anchor [64, 123]).
// - Missing/corrupt work.png safely falls back to the same character's existing atlas.png work_loop (zero cross-character substitution).
// - Working Aura is a separate pointer-transparent procedural layer driven strictly by the shared animation clock (zero new timers).

import { SHIPPED_WORLD_DIGESTS } from './world-asset-digests.js';

export const WORK_ATLAS_WIDTH = 512;
export const WORK_ATLAS_HEIGHT = 128;
export const WORK_ATLAS_COLS = 4;
export const WORK_ATLAS_ROWS = 1;
export const WORK_CELL_SIZE = 128;
export const WORK_FRAME_DURATION_MS = 220;
export const WORK_ANCHOR = Object.freeze([64, 123]);

export const WORKING_AURA_ENABLED_KEY = 'pixel-mine.working-aura.enabled';
export const WORKING_AURA_INTENSITY_KEY = 'pixel-mine.working-aura.intensity';
export const WORKING_AURA_INTENSITIES = Object.freeze(['subtle', 'balanced', 'strong']);
export const DEFAULT_WORKING_AURA_INTENSITY = 'balanced';
export const MAX_AURA_PARTICLES = 6;

export const CHARACTER_AURA_COLORS = Object.freeze({
  thunder: '#A78BFA',
  golden: '#FBBF24',
  amber: '#FB923C',
  lavender: '#67E8F9',
  sakura: '#F472B6',
  'nao-star': '#FDE047',
  'luna-moon': '#818CF8',
  'prism-hanfu': '#6EE7B7',
});
export const FALLBACK_AURA_COLOR = '#C4B5FD';

const PNG_SIG = [137, 80, 78, 71, 13, 10, 26, 10];
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes, start, length) {
  let c = 0xffffffff;
  for (let i = start; i < start + length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export function normalizeWorkingAuraIntensity(value, fallback = DEFAULT_WORKING_AURA_INTENSITY) {
  if (typeof value === 'string') {
    const v = value.trim().toLowerCase();
    if (v === 'subtle' || v === 'balanced' || v === 'strong') return v;
  }
  return fallback;
}

export function auraColorForCharacter(charId) {
  if (typeof charId === 'string' && Object.hasOwn(CHARACTER_AURA_COLORS, charId)) {
    return CHARACTER_AURA_COLORS[charId];
  }
  return FALLBACK_AURA_COLOR;
}

export function workAssetPath(charId) {
  return `mods/pixel-mine/sprites/chibi/${charId}/work.png`;
}

// Validate PNG signature, 512x128 RGBA8 IHDR, and chunk CRCs without external decoding.
export function validWorkPng(bytes) {
  if (!bytes || bytes.length < 45) return false;
  for (let i = 0; i < 8; i++) if (bytes[i] !== PNG_SIG[i]) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(8) !== 13 || view.getUint32(12) !== 0x49484452) return false;
  if (view.getUint32(16) !== WORK_ATLAS_WIDTH || view.getUint32(20) !== WORK_ATLAS_HEIGHT) return false;
  if (bytes[24] !== 8 || bytes[25] !== 6) return false; // 8-bit RGBA only
  // Verify chunk CRCs & IEND presence
  let off = 8;
  let sawIend = false;
  while (off + 12 <= bytes.length) {
    const len = view.getUint32(off);
    if (off + 12 + len > bytes.length) return false;
    const expectedCrc = view.getUint32(off + 8 + len);
    const actualCrc = crc32(bytes, off + 4, 4 + len);
    if (expectedCrc !== actualCrc) return false;
    const type = view.getUint32(off + 4);
    if (type === 0x49454e44) {
      sawIend = true;
      break;
    }
    off += 12 + len;
  }
  return sawIend;
}

// Load optional work.png assets once at mount (zero per-frame decoding, zero cross-character substitution).
// Supports Windows native digest fallback when binary readFile is sandbox-denied.
export async function loadInstalledWorkAssets(characters, read, warn = () => {}, getDigests = null) {
  const loaded = new Map();
  if (!Array.isArray(characters) || typeof read !== 'function') return loaded;
  const ids = characters.map(ch => (typeof ch === 'string' ? ch : ch?.id)).filter(Boolean);
  const makeEntry = (id, asset) => Object.freeze({
    id,
    asset,
    cols: WORK_ATLAS_COLS,
    rows: WORK_ATLAS_ROWS,
    frameWidth: WORK_CELL_SIZE,
    frameHeight: WORK_CELL_SIZE,
    frameDurationMs: WORK_FRAME_DURATION_MS,
    anchor: WORK_ANCHOR,
  });
  await Promise.all(ids.map(async id => {
    const asset = workAssetPath(id);
    try {
      const bytes = await read(asset);
      if (validWorkPng(bytes)) {
        loaded.set(id, makeEntry(id, asset));
      }
    } catch {}
  }));
  if (loaded.size < ids.length && typeof getDigests === 'function') {
    let hashes;
    try { hashes = await getDigests(); } catch {}
    if (hashes && typeof hashes === 'object') {
      for (const id of ids) {
        if (loaded.has(id)) continue;
        const asset = workAssetPath(id);
        const expected = SHIPPED_WORLD_DIGESTS[asset];
        const actual = typeof hashes[asset] === 'string' ? hashes[asset].toUpperCase() : null;
        if (expected && actual && actual === expected.toUpperCase()) {
          loaded.set(id, makeEntry(id, asset));
        }
      }
    }
  }
  return loaded;
}

// Resolve dedicated work.png pose ONLY when genuinely Working and settled (never while walking, held, swimming, aboard, or socializing).
export function resolveWorkPoseForActor({
  workSpec = null,
  statusKind = 'idle',
  state = 'rest',
  held = false,
  swimming = false,
  aboard = false,
  socialActive = false,
  now = 0,
  reducedMotion = false,
} = {}) {
  if (!workSpec || statusKind !== 'working') return null;
  if (state === 'walk' || held || swimming || aboard || socialActive) return null;
  const col = reducedMotion
    ? 0
    : Math.floor(Math.max(0, Number(now) || 0) / (workSpec.frameDurationMs ?? WORK_FRAME_DURATION_MS)) % WORK_ATLAS_COLS;
  return {
    sheet: 'work.png',
    asset: workSpec.asset,
    index: col,
    col,
    row: 0,
    rows: WORK_ATLAS_ROWS,
    columns: WORK_ATLAS_COLS,
    cols: WORK_ATLAS_COLS,
    frameWidth: WORK_CELL_SIZE,
    frameHeight: WORK_CELL_SIZE,
    anchor: workSpec.anchor ?? WORK_ANCHOR,
    dedicatedWork: true,
  };
}

const INTENSITY_PROFILES = Object.freeze({
  subtle: Object.freeze({
    haloScale: 1.16,
    haloOpacity: 0.14,
    innerOpacity: 0.18,
    ringScale: 1.0,
    ringOpacity: 0.42,
    particleCount: 3,
    particleOpacity: 0.72,
  }),
  balanced: Object.freeze({
    haloScale: 1.28,
    haloOpacity: 0.22,
    innerOpacity: 0.28,
    ringScale: 1.08,
    ringOpacity: 0.62,
    particleCount: 5,
    particleOpacity: 0.88,
  }),
  strong: Object.freeze({
    haloScale: 1.38,
    haloOpacity: 0.30,
    innerOpacity: 0.36,
    ringScale: 1.15,
    ringOpacity: 0.78,
    particleCount: 6,
    particleOpacity: 0.96,
  }),
});

// Pure procedural Working Aura layout (shared animation clock, zero new timers, bounded <= 6 particles).
// Appears ONLY for genuine native Working status; suppressed during held, swimming, aboard, social, Blocked/Error, Idle/unknown.
export function computeWorkingAuraLayout(pos, {
  charId = null,
  statusKind = 'idle',
  enabled = true,
  intensity = DEFAULT_WORKING_AURA_INTENSITY,
  spriteSize = 62,
  held = false,
  swimming = false,
  aboard = false,
  socialActive = false,
  reducedMotion = false,
  now = 0,
} = {}) {
  if (!enabled || statusKind !== 'working') return null;
  if (held || swimming || aboard || socialActive) return null;
  if (!pos || !Number.isFinite(pos.screenX) || !Number.isFinite(pos.screenY)) return null;

  const prof = INTENSITY_PROFILES[normalizeWorkingAuraIntensity(intensity)] ?? INTENSITY_PROFILES.balanced;
  const color = auraColorForCharacter(charId);
  const pulse = reducedMotion ? 0 : Math.sin(((Number(now) || 0) / 720) * Math.PI * 2);
  const pulseMul = reducedMotion ? 1 : (1 + pulse * 0.12);

  // Soft 2-band halo behind the character (1.2-1.35x visible width at Balanced)
  const haloW = Math.round(spriteSize * prof.haloScale);
  const haloH = Math.round(spriteSize * (prof.haloScale * 0.92));
  const haloLeft = Math.round(pos.screenX - haloW / 2);
  const haloTop = Math.round(pos.screenY - spriteSize * 0.52 - haloH / 2);

  const innerW = Math.round(haloW * 0.74);
  const innerH = Math.round(haloH * 0.74);
  const innerLeft = Math.round(pos.screenX - innerW / 2);
  const innerTop = Math.round(pos.screenY - spriteSize * 0.52 - innerH / 2);

  // Thin ground-contact energy ring near foot anchor (1.0-1.15x visible width)
  const ringW = Math.round(spriteSize * prof.ringScale);
  const ringH = Math.max(8, Math.round(spriteSize * 0.24));
  const ringLeft = Math.round(pos.screenX - ringW / 2);
  const ringTop = Math.round(pos.screenY - Math.round(ringH * 0.45));

  // Rising square pixel particles just outside silhouette (capped at MAX_AURA_PARTICLES = 6; none in reducedMotion)
  const particles = [];
  if (!reducedMotion) {
    const count = Math.min(MAX_AURA_PARTICLES, prof.particleCount);
    const pSize = Math.max(2, Math.round((spriteSize / 62) * 3));
    const tSec = ((Number(now) || 0) % 2400) / 2400;
    const slots = [-0.46, 0.44, -0.34, 0.36, -0.52, 0.50];
    for (let i = 0; i < count; i++) {
      const phase = (tSec + i / count) % 1;
      const px = Math.round(pos.screenX + slots[i] * spriteSize);
      const py = Math.round(pos.screenY - spriteSize * (0.14 + phase * 0.78));
      const fade = phase < 0.2 ? phase / 0.2 : (phase > 0.75 ? (1 - phase) / 0.25 : 1);
      particles.push({
        x: px,
        y: py,
        w: pSize,
        h: pSize,
        color: i % 3 === 0 ? '#FFFFFF' : color,
        opacity: Math.round(prof.particleOpacity * fade * 100) / 100,
      });
    }
  }

  return {
    color,
    halo: {
      left: haloLeft,
      top: haloTop,
      width: haloW,
      height: haloH,
      opacity: Math.round(Math.min(0.45, prof.haloOpacity * pulseMul) * 100) / 100,
    },
    innerHalo: {
      left: innerLeft,
      top: innerTop,
      width: innerW,
      height: innerH,
      opacity: Math.round(Math.min(0.50, prof.innerOpacity * pulseMul) * 100) / 100,
    },
    ring: {
      left: ringLeft,
      top: ringTop,
      width: ringW,
      height: ringH,
      opacity: Math.round(Math.min(0.90, prof.ringOpacity * (reducedMotion ? 0.75 : pulseMul)) * 100) / 100,
    },
    particles,
  };
}

import { SHIPPED_WORLD_DIGESTS } from './world-asset-digests.js';

// Standalone 4x2 Walk sprite registration and foot baseline offsets for all Pixel Mine characters.
const SHEET = { sheet: 'walk.png', columns: 4, rows: 2, right: 0, left: 1, frameDurationMs: 125 };
const WALK_ART = Object.fromEntries(Object.entries({
  thunder: 1, golden: 1, amber: 1, lavender: 1, sakura: 1, 'nao-star': 1, 'luna-moon': 1, 'prism-hanfu': 1,
}).map(([id, footOffset]) => [id, { ...SHEET, footOffset }]));

export function walkSpec(id, registry = WALK_ART) {
  if (!Object.hasOwn(registry, id)) return undefined;
  const spec = registry[id];
  if (!spec || !/^[a-z0-9_-]+\.png$/i.test(spec.sheet) ||
      !Number.isInteger(spec.columns) || spec.columns < 2 ||
      !Number.isInteger(spec.rows) || spec.rows < 1 ||
      !Number.isFinite(spec.frameDurationMs) || spec.frameDurationMs <= 0 ||
      !Number.isFinite(spec.footOffset) || Math.abs(spec.footOffset) > 5) return undefined;
  const validRow = row => Number.isInteger(row) && row >= 0 && row < spec.rows;
  if (!validRow(spec.right) || (spec.left != null && !validRow(spec.left))) return undefined;
  return spec;
}

export function walkPose(spec, facing, elapsed) {
  if (!spec) return undefined;
  return {
    sheet: spec.sheet, row: facing === 'left' ? spec.left ?? spec.right : spec.right,
    index: Math.floor(elapsed / spec.frameDurationMs) % spec.columns,
    columns: spec.columns, rows: spec.rows, footOffset: spec.footOffset,
  };
}

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0);
  return n;
});

function validWalkPng(bytes, spec) {
  if (!bytes || bytes.length < 45 || !PNG_SIGNATURE.every((byte, i) => bytes[i] === byte)) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(8) !== 13 || view.getUint32(12) !== 0x49484452 ||
      view.getUint32(16) !== spec.columns * 128 || view.getUint32(20) !== spec.rows * 128 ||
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

export async function loadWalkAssets(read, warn = message => console.warn(message)) {
  const assets = new Map();
  await Promise.all(Object.keys(WALK_ART).map(async id => {
    const spec = walkSpec(id);
    try {
      if (spec && validWalkPng(await read('mods/pixel-mine/sprites/chibi/' + id + '/' + spec.sheet), spec)) {
        assets.set(id, spec);
        return;
      }
    } catch {}
    warn('Pixel Mine Walk asset unavailable for ' + id + '. Using the stationary portrait.');
  }));
  return assets;
}

export async function loadInstalledWalkAssets(read, getDigests, warn = message => console.warn(message)) {
  const assets = await loadWalkAssets(read, () => {});
  if (assets.size < Object.keys(WALK_ART).length && getDigests) {
    let digests;
    try { digests = await getDigests(); } catch {}
    for (const id of Object.keys(WALK_ART)) {
      const spec = walkSpec(id);
      const expected = SHIPPED_WORLD_DIGESTS['mods/pixel-mine/sprites/chibi/' + id + '/' + spec.sheet];
      if (!assets.has(id) && expected && typeof digests?.[id] === 'string' &&
          digests[id].toUpperCase() === expected) assets.set(id, spec);
    }
  }
  for (const id of Object.keys(WALK_ART)) {
    if (!assets.has(id)) warn('Pixel Mine Walk asset unavailable for ' + id + '. Using the stationary portrait.');
  }
  return assets;
}

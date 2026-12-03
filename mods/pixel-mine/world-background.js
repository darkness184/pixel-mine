// Renderer-independent seamless background layout & asset verification for Sakura Island V3.
// Computes static decorative sky, ocean, and horizontal horizon extension placements strictly
// BEHIND sakura-island-v3.png whenever the camera transform leaves uncovered viewport margins
// (low zoom 50%/65%/85%, Fit Island, wide Overview, or tall sidebar viewports).
//
// Invariants:
// - Pure view calculation: NEVER mutates camera state, canonical 1536 x 1024 coordinates,
//   walkable geometry, anchors, spawns, routes, reservations, or Overview container height.
// - Zero extra nodes when the map already covers the full viewport (e.g. high zoom 100%-150%).
// - Preserves exact canonical aspect ratios (zero stretching or distortion) and aligns in
//   lockstep with camera panning, Follow movement, zoom changes, and sidebar resizing.
// - Static assets loaded and verified once at mount (zero timers, zero per-frame decoding).

import { MAP_HEIGHT, MAP_WIDTH } from './world-navigation.js';

export const ISLAND_BACKGROUND_DIR = 'mods/pixel-mine/art/experimental/island-background/';
export const ISLAND_HORIZON_Y = 194; // Canonical Y where V3 sky meets sea horizon at left/right edges
export const SKY_DEEP_FILL = '#0b0c28';
export const OCEAN_DEEP_FILL = '#07163b';
export const SKY_SEAM_BLEND = '#1a1b52';
export const OCEAN_SEAM_BLEND = '#0f2d6d';
const SEAM_STRIP_WEIGHTS = Object.freeze([0.07, 0.15, 0.26, 0.38, 0.26, 0.15, 0.07]);

export const ISLAND_BACKGROUND_ASSETS = Object.freeze([
  Object.freeze({
    id: 'sky',
    asset: ISLAND_BACKGROUND_DIR + 'sky.png',
    w: MAP_WIDTH,
    h: MAP_HEIGHT,
  }),
  Object.freeze({
    id: 'ocean',
    asset: ISLAND_BACKGROUND_DIR + 'ocean.png',
    w: MAP_WIDTH,
    h: MAP_HEIGHT,
  }),
  Object.freeze({
    id: 'horizon',
    asset: ISLAND_BACKGROUND_DIR + 'horizon.png',
    w: 512,
    h: MAP_HEIGHT,
  }),
]);

const ASSET_BY_ID = Object.freeze(Object.fromEntries(ISLAND_BACKGROUND_ASSETS.map(a => [a.id, a])));
const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const MAX_TILES_PER_BAND = 8;

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function validBackgroundPng(bytes, spec) {
  if (!bytes || bytes.length < 33 || !spec) return false;
  if (!PNG_SIGNATURE.every((b, i) => bytes[i] === b)) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // IHDR chunk: length 13, type 'IHDR', exact width & height, 8-bit RGB (2) or RGBA (6)
  if (view.getUint32(8) !== 13 || view.getUint32(12) !== 0x49484452) return false;
  if (view.getUint32(16) !== spec.w || view.getUint32(20) !== spec.h) return false;
  if (bytes[24] !== 8 || (bytes[25] !== 2 && bytes[25] !== 6)) return false;
  return true;
}

export async function loadBackgroundAssets(
  read,
  warn = msg => console.warn(msg),
  assets = ISLAND_BACKGROUND_ASSETS,
) {
  const verified = new Set();
  await Promise.all(assets.map(async spec => {
    try {
      if (spec && typeof spec.asset === 'string' && validBackgroundPng(await read(spec.asset), spec)) {
        verified.add(spec.id);
        return;
      }
    } catch {}
    warn('Pixel Mine island background asset unavailable for ' + (spec?.id ?? 'unknown') + '. Falling back to matched backdrop.');
  }));
  return verified;
}

function tileSpanHorizontal(anchorLeft, tileW, viewWidth) {
  const w = Math.max(1, tileW);
  const step = Math.max(1, w - 1); // 1 px overlap avoids integer-rounding hairline gaps
  let start = anchorLeft;
  let guard = 0;
  while (start > 0 && guard < MAX_TILES_PER_BAND) {
    start -= step;
    guard++;
  }
  const xs = [];
  let x = start;
  while (x < viewWidth && xs.length < MAX_TILES_PER_BAND) {
    if (x + w > 0) xs.push(x);
    x += step;
  }
  return xs;
}

// Derive pointer-transparent decorative background rectangles strictly behind sakura-island-v3.png.
// Returns { visible, gaps, fills, pieces }. When the map fully covers the viewport, visible is false
// and both fills and pieces are empty so high-zoom views incur zero extra scene nodes.
export function computeBackgroundLayout(cam, { verifiedAssets = null } = {}) {
  const empty = {
    visible: false,
    gaps: { top: 0, bottom: 0, left: 0, right: 0 },
    fills: [],
    pieces: [],
    seamBlends: [],
  };
  if (!cam) return empty;

  const vw = Math.round(Number(cam.viewWidth));
  const vh = Math.round(Number(cam.viewHeight));
  const mapW = Math.round(Number(cam.mapW));
  const mapH = Math.round(Number(cam.mapH));
  const mapLeft = Math.round(Number(cam.offsetX));
  const mapTop = Math.round(Number(cam.offsetY));

  if (!Number.isFinite(vw) || !Number.isFinite(vh) || vw <= 0 || vh <= 0 ||
      !Number.isFinite(mapW) || !Number.isFinite(mapH) || mapW <= 0 || mapH <= 0 ||
      !Number.isFinite(mapLeft) || !Number.isFinite(mapTop)) {
    return empty;
  }

  const mapRight = mapLeft + mapW;
  const mapBottom = mapTop + mapH;

  const topGap = Math.max(0, mapTop);
  const bottomGap = Math.max(0, vh - mapBottom);
  const leftGap = Math.max(0, mapLeft);
  const rightGap = Math.max(0, vw - mapRight);

  if (topGap === 0 && bottomGap === 0 && leftGap === 0 && rightGap === 0) {
    return empty;
  }

  const scale = Number.isFinite(cam.scale) && cam.scale > 0 ? cam.scale : (mapW / MAP_WIDTH);
  const baseTileW = Math.max(1, Math.round(MAP_WIDTH * scale));
  const baseTileH = Math.max(1, Math.round(MAP_HEIGHT * scale));
  const horizonY = clamp(Math.round(mapTop + ISLAND_HORIZON_Y * scale), 0, vh);
  const fills = [];

  if ((topGap > 0 || leftGap > 0 || rightGap > 0) && horizonY > 0) {
    fills.push({
      id: 'world-bg-fill-sky',
      region: 'sky',
      left: 0,
      top: 0,
      width: vw,
      height: Math.min(vh, horizonY + 1),
      color: SKY_DEEP_FILL,
    });
  }
  if ((bottomGap > 0 || leftGap > 0 || rightGap > 0) && horizonY < vh) {
    fills.push({
      id: 'world-bg-fill-ocean',
      region: 'ocean',
      left: 0,
      top: horizonY,
      width: vw,
      height: Math.max(0, vh - horizonY),
      color: OCEAN_DEEP_FILL,
    });
  }

  const hasAsset = id => (verifiedAssets == null ? true : verifiedAssets.has(id));
  const pieces = [];

  // 1. Horizontal horizon flanks (beside base 1536x1024 sakura-island-v3.png; keep exact 1024-tall ratio)
  if ((leftGap > 0 || rightGap > 0) && hasAsset('horizon')) {
    const spec = ASSET_BY_ID.horizon;
    const horW = Math.max(1, Math.round(spec.w * scale));
    const step = Math.max(1, horW - 1);
    if (leftGap > 0) {
      let x = mapLeft - horW + 1;
      let idx = 0;
      while (x + horW > 0 && idx < MAX_TILES_PER_BAND) {
        if (x < vw) {
          pieces.push({
            id: 'world-bg-horizon-l-' + idx,
            kind: 'horizon',
            asset: spec.asset,
            left: x,
            top: mapTop,
            width: horW,
            height: baseTileH,
          });
        }
        x -= step;
        idx++;
      }
    }
    if (rightGap > 0) {
      let x = mapRight - 1;
      let idx = 0;
      while (x < vw && idx < MAX_TILES_PER_BAND) {
        if (x + horW > 0) {
          pieces.push({
            id: 'world-bg-horizon-r-' + idx,
            kind: 'horizon',
            asset: spec.asset,
            left: x,
            top: mapTop,
            width: horW,
            height: baseTileH,
          });
        }
        x += step;
        idx++;
      }
    }
  }

  // 2. Sky extension above sakura-island-v3.png (exact 1536x1024 tile aspect, 1 px underlap)
  if (topGap > 0 && hasAsset('sky')) {
    const spec = ASSET_BY_ID.sky;
    const skyW = baseTileW;
    const skyH = baseTileH;
    const skyTop = mapTop - skyH + 1;
    const xs = tileSpanHorizontal(mapLeft, skyW, vw);
    for (let i = 0; i < xs.length; i++) {
      pieces.push({
        id: 'world-bg-sky-' + i,
        kind: 'sky',
        asset: spec.asset,
        left: xs[i],
        top: skyTop,
        width: skyW,
        height: skyH,
      });
    }
  }

  // 3. Ocean extension below base y=1024 (single vertical gradient row: top #0d2b6c matches
  // sakura-island-v3.png & horizon.png bottom; bottom #07163b matches OCEAN_DEEP_FILL seamlessly).
  // Never tile ocean.png vertically a second time, because its bright top reflections would
  // create a hard horizontal discontinuity against its dark deep-ocean bottom.
  const isExpandedMap = mapH > baseTileH + 2;
  const oceanStartY = isExpandedMap ? (mapTop + baseTileH - 1) : (mapBottom - 1);
  if ((bottomGap > 0 || (isExpandedMap && oceanStartY < vh && (leftGap > 0 || rightGap > 0))) && hasAsset('ocean')) {
    const spec = ASSET_BY_ID.ocean;
    const oceanW = isExpandedMap ? baseTileW : mapW;
    const oceanH = isExpandedMap ? baseTileH : mapH;
    const xs = tileSpanHorizontal(mapLeft, oceanW, vw);
    for (let i = 0; i < xs.length; i++) {
      pieces.push({
        id: 'world-bg-ocean-' + i,
        kind: 'ocean',
        asset: spec.asset,
        left: xs[i],
        top: oceanStartY,
        width: oceanW,
        height: oceanH,
      });
    }
  }

  // 4. Soft vertical atmospheric feather bands at mapLeft / mapRight joins whenever horizontal
  // flanks are visible. Rendered above sakura-island-v3.png and below Quiet Hideout / characters
  // so edge luminance steps between sakura-island-v3.png, horizon.png, and ocean.png never read
  // as a hard vertical cut at Fit / 50% / 65% / 75% zoom without modifying any approved PNG.
  const seamBlends = [];
  const halfBand = Math.max(8, Math.min(20, Math.round(48 * scale)));
  const stripCount = SEAM_STRIP_WEIGHTS.length;
  const stripW = Math.max(2, Math.ceil((halfBand * 2) / stripCount));
  const addVerticalFeather = (seamX, side) => {
    const startX = Math.round(seamX - (stripCount * stripW) / 2);
    const skyTop = Math.max(0, mapTop);
    const skyH = Math.max(0, Math.min(vh, horizonY) - skyTop);
    const oceanTop = Math.max(0, horizonY);
    const oceanBottom = Math.min(vh, isExpandedMap ? Math.max(mapBottom, oceanStartY + baseTileH) : mapBottom);
    const oceanH = Math.max(0, oceanBottom - oceanTop);
    for (let i = 0; i < stripCount; i++) {
      const left = startX + i * stripW;
      if (left + stripW <= 0 || left >= vw) continue;
      const opacity = SEAM_STRIP_WEIGHTS[i];
      if (skyH > 0) {
        seamBlends.push({
          id: `world-bg-seam-${side}-sky-${i}`,
          side,
          region: 'sky',
          left,
          top: skyTop,
          width: stripW + 1,
          height: skyH + 1,
          color: SKY_SEAM_BLEND,
          opacity,
        });
      }
      if (oceanH > 0) {
        seamBlends.push({
          id: `world-bg-seam-${side}-ocean-${i}`,
          side,
          region: 'ocean',
          left,
          top: oceanTop,
          width: stripW + 1,
          height: oceanH,
          color: OCEAN_SEAM_BLEND,
          opacity,
        });
      }
    }
  };
  if (leftGap > 0) addVerticalFeather(mapLeft, 'left');
  if (rightGap > 0) addVerticalFeather(mapRight, 'right');

  return {
    visible: true,
    gaps: { top: topGap, bottom: bottomGap, left: leftGap, right: rightGap },
    fills,
    pieces,
    seamBlends,
  };
}

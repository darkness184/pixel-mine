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
export const ISLAND_PANORAMA_ASSET = 'mods/pixel-mine/art/experimental/sakura-island-v3-panorama.png';
export const ISLAND_PANORAMA_FLANK_WIDTH = 512;
export const ISLAND_PANORAMA_WIDTH = MAP_WIDTH + ISLAND_PANORAMA_FLANK_WIDTH * 2; // 2560
export const ISLAND_PANORAMA_HEIGHT = MAP_HEIGHT; // 1024
export const ISLAND_HORIZON_Y = 194; // Canonical Y where V3 sky meets sea horizon at left/right edges
export const SKY_DEEP_FILL = '#0b0c28';
export const OCEAN_DEEP_FILL = '#07163b';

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
  Object.freeze({
    id: 'horizon-left',
    asset: ISLAND_BACKGROUND_DIR + 'horizon-left.png',
    w: 512,
    h: MAP_HEIGHT,
    optional: true,
  }),
  Object.freeze({
    id: 'horizon-right',
    asset: ISLAND_BACKGROUND_DIR + 'horizon-right.png',
    w: 512,
    h: MAP_HEIGHT,
    optional: true,
  }),
  Object.freeze({
    id: 'panorama',
    asset: ISLAND_PANORAMA_ASSET,
    w: ISLAND_PANORAMA_WIDTH,
    h: ISLAND_PANORAMA_HEIGHT,
    optional: true,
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

function tileSpanHorizontal(anchorLeft, tileW, viewWidth, overlap = 4) {
  const w = Math.max(1, tileW);
  const step = Math.max(1, w - Math.min(overlap, Math.max(0, w - 1))); // >= 4 px overlap eliminates fractional-DPI seams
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

// Compute placement for the deterministic continuous 2560x1024 panorama composed from
// [horizon-left | sakura-island-v3 | horizon-right]. Eliminates internal texture boundaries
// at mapLeft/mapRight across all zooms and fractional Windows DPI scales while preserving exact
// canonical 1536x1024 gameplay coordinates. Falls back cleanly when unavailable.
export function computeIslandPanoramaPlacement(cam, { verifiedAssets = null } = {}) {
  const hasPanorama = verifiedAssets == null ? false : verifiedAssets.has('panorama');
  if (!hasPanorama || !cam) return { usePanorama: false };
  const mapW = Math.round(Number(cam.mapW));
  const mapH = Math.round(Number(cam.mapH));
  const mapLeft = Math.round(Number(cam.offsetX));
  const mapTop = Math.round(Number(cam.offsetY));
  if (!Number.isFinite(mapW) || !Number.isFinite(mapH) || mapW <= 0 || mapH <= 0 ||
      !Number.isFinite(mapLeft) || !Number.isFinite(mapTop)) {
    return { usePanorama: false };
  }
  const scale = Number.isFinite(cam.scale) && cam.scale > 0 ? cam.scale : (mapW / MAP_WIDTH);
  const baseMapW = Math.max(1, Math.round(MAP_WIDTH * scale));
  const baseMapH = Math.max(1, Math.round(MAP_HEIGHT * scale));
  const flankW = Math.max(1, Math.round(ISLAND_PANORAMA_FLANK_WIDTH * scale));
  return {
    usePanorama: true,
    asset: ISLAND_PANORAMA_ASSET,
    left: mapLeft - flankW,
    top: mapTop,
    width: baseMapW + flankW * 2,
    height: baseMapH,
    flankW,
    baseMapW,
    baseMapH,
  };
}

// Derive pointer-transparent decorative background rectangles strictly behind sakura-island-v3.png.
// Returns { visible, usePanorama, gaps, fills, pieces }. When the map fully covers the viewport, visible is false
// and both fills and pieces are empty so high-zoom views incur zero extra scene nodes.
export function computeBackgroundLayout(cam, { verifiedAssets = null } = {}) {
  const usePanorama = verifiedAssets != null && verifiedAssets.has('panorama');
  const empty = {
    visible: false,
    usePanorama,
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
  const UNDERLAP_PX = 2; // 2 logical px underlap (>= 3 device px at 150% DPI) strictly behind foreground layer

  // 1. Horizontal horizon flanks (beside base 1536x1024 sakura-island-v3.png; keep exact 1024-tall ratio).
  // When the deterministic 2560x1024 continuous panorama is active, the immediate left/right 512px
  // flanks are baked seamlessly inside the panorama with ZERO internal texture boundary; only outward
  // tiles beyond +/-512 map units are needed (underlapped 2px behind the panorama's outer edges).
  // When falling back without the panorama, underlap flanks 2px behind sakura-island-v3.png to prevent
  // fractional-DPI subpixel dark seams.
  if ((leftGap > 0 || rightGap > 0) && (hasAsset('horizon') || hasAsset('horizon-left') || hasAsset('horizon-right'))) {
    const baseSpec = ASSET_BY_ID.horizon;
    const leftSpec = hasAsset('horizon-left') ? ASSET_BY_ID['horizon-left'] : (hasAsset('horizon') ? baseSpec : null);
    const rightSpec = hasAsset('horizon-right') ? ASSET_BY_ID['horizon-right'] : (hasAsset('horizon') ? baseSpec : null);
    // Native images contain-fit their boxes. Widening a box for overlap creates
    // pillarboxing: overlap the actual aspect-correct images by placement instead.
    // Derive width from the already projected height so independent rounding cannot
    // introduce side margins at application zoom or fractional device scales.
    const horW = baseTileH * baseSpec.w / baseSpec.h;
    const horStep = Math.max(1, horW - UNDERLAP_PX);
    const panoramaFlankW = Math.max(1, Math.round(baseSpec.w * scale));
    if (usePanorama) {
      if (leftGap > horW && hasAsset('horizon')) {
        let x = mapLeft - panoramaFlankW - horW + UNDERLAP_PX;
        let idx = 1;
        while (x + horW > 0 && idx < MAX_TILES_PER_BAND) {
          if (x < vw) {
            pieces.push({
              id: 'world-bg-horizon-l-' + idx,
              kind: 'horizon',
              asset: baseSpec.asset,
              left: x,
              top: mapTop,
              width: horW,
              height: baseTileH,
            });
          }
          x -= horStep;
          idx++;
        }
      }
      if (rightGap > horW && hasAsset('horizon')) {
        let x = mapRight + panoramaFlankW - UNDERLAP_PX;
        let idx = 1;
        while (x < vw && idx < MAX_TILES_PER_BAND) {
          if (x + horW > 0) {
            pieces.push({
              id: 'world-bg-horizon-r-' + idx,
              kind: 'horizon',
              asset: baseSpec.asset,
              left: x,
              top: mapTop,
              width: horW,
              height: baseTileH,
            });
          }
          x += horStep;
          idx++;
        }
      }
    } else {
      if (leftGap > 0 && leftSpec) {
        let x = mapLeft - horW + UNDERLAP_PX;
        let idx = 0;
        while (x + horW > 0 && idx < MAX_TILES_PER_BAND) {
          const useSpec = idx === 0 ? leftSpec : (hasAsset('horizon') ? baseSpec : null);
          if (!useSpec) break;
          if (x < vw) {
            pieces.push({
              id: 'world-bg-horizon-l-' + idx,
              kind: 'horizon',
              asset: useSpec.asset,
              left: x,
              top: mapTop,
              width: horW,
              height: baseTileH,
            });
          }
          x -= horStep;
          idx++;
        }
      }
      if (rightGap > 0 && rightSpec) {
        let x = mapRight - UNDERLAP_PX;
        let idx = 0;
        while (x < vw && idx < MAX_TILES_PER_BAND) {
          const useSpec = idx === 0 ? rightSpec : (hasAsset('horizon') ? baseSpec : null);
          if (!useSpec) break;
          if (x + horW > 0) {
            pieces.push({
              id: 'world-bg-horizon-r-' + idx,
              kind: 'horizon',
              asset: useSpec.asset,
              left: x,
              top: mapTop,
              width: horW,
              height: baseTileH,
            });
          }
          x += horStep;
          idx++;
        }
      }
    }
  }

  // 2. Sky extension above sakura-island-v3.png (exact 1536x1024 3:2 aspect ratio, 2 px vertical underlap,
  //    4 px horizontal tile overlap to prevent fractional-DPI seams without GPUI contain-fit letterboxing)
  if (topGap > 0 && hasAsset('sky')) {
    const spec = ASSET_BY_ID.sky;
    const skyW = baseTileW;
    const skyH = baseTileH;
    const skyTop = mapTop - skyH + UNDERLAP_PX;
    const xs = tileSpanHorizontal(mapLeft, skyW, vw, 4);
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

  // 3. Ocean extension below base y=1024 (exact 1536x1024 3:2 aspect ratio, single vertical gradient row,
  //    2 px vertical underlap, 4 px horizontal tile overlap to eliminate fractional-DPI vertical seams).
  // Never tile ocean.png vertically a second time, because its bright top reflections would
  // create a hard horizontal discontinuity against its dark deep-ocean bottom.
  const isExpandedMap = mapH > baseTileH + 2;
  const oceanStartY = isExpandedMap ? (mapTop + baseTileH - UNDERLAP_PX) : (mapBottom - UNDERLAP_PX);
  if ((bottomGap > 0 || (isExpandedMap && oceanStartY < vh && (leftGap > 0 || rightGap > 0))) && hasAsset('ocean')) {
    const spec = ASSET_BY_ID.ocean;
    const oceanW = isExpandedMap ? baseTileW : mapW;
    const oceanH = isExpandedMap ? baseTileH : mapH;
    const xs = tileSpanHorizontal(mapLeft, oceanW, vw, 4);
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

  return {
    visible: true,
    usePanorama,
    gaps: { top: topGap, bottom: bottomGap, left: leftGap, right: rightGap },
    fills,
    pieces,
    seamBlends: [],
  };
}

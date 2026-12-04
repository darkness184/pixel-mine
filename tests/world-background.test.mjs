import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  ISLAND_BACKGROUND_ASSETS,
  ISLAND_HORIZON_Y,
  OCEAN_DEEP_FILL,
  SKY_DEEP_FILL,
  computeBackgroundLayout,
  loadBackgroundAssets,
  validBackgroundPng,
} from '../mods/pixel-mine/world-background.js';
import {
  IslandCamera,
  MapPointerController,
  ZOOM_LEVELS,
  computeCameraTransform,
  computeFitIslandZoom,
} from '../mods/pixel-mine/world-camera.js';
import { WorldStageController } from '../mods/pixel-mine/world-stage.js';
import { MAP_HEIGHT, MAP_WIDTH, isPointWalkable } from '../mods/pixel-mine/world-navigation.js';
import { computeStageDimensions } from '../mods/pixel-mine/world-ui-layout.js';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const EXPECTED_V3_SHA256 = '41F041CA14D21A1AB7DAF089E76921476BA82FCB4D65151008359B63C1084AD4';

test('background assets exist as valid PNGs and Sakura Island V3 remains byte-identical', async () => {
  const v3Bytes = await fs.readFile(path.join(REPO_ROOT, 'mods/pixel-mine/art/experimental/sakura-island-v3.png'));
  const digest = crypto.createHash('sha256').update(v3Bytes).digest('hex').toUpperCase();
  assert.equal(digest, EXPECTED_V3_SHA256);

  const warnings = [];
  const verified = await loadBackgroundAssets(
    rel => fs.readFile(path.join(REPO_ROOT, rel)),
    msg => warnings.push(msg),
  );
  assert.equal(warnings.length, 0);
  assert.deepEqual([...verified].sort(), ['horizon', 'horizon-left', 'horizon-right', 'ocean', 'panorama', 'sky']);

  for (const spec of ISLAND_BACKGROUND_ASSETS) {
    const bytes = await fs.readFile(path.join(REPO_ROOT, spec.asset));
    assert.equal(validBackgroundPng(bytes, spec), true, `${spec.id} PNG must match expected dimensions`);
    assert.equal(validBackgroundPng(bytes, { ...spec, w: spec.w + 1 }), false);
  }
});

test('loadBackgroundAssets degrades gracefully when assets are missing or corrupt', async () => {
  const warnings = [];
  const verified = await loadBackgroundAssets(
    async rel => {
      if (rel.endsWith('sky.png')) return new Uint8Array([0, 1, 2, 3]);
      if (rel.endsWith('ocean.png')) throw new Error('ENOENT');
      return fs.readFile(path.join(REPO_ROOT, rel));
    },
    msg => warnings.push(msg),
  );
  assert.deepEqual([...verified].sort(), ['horizon', 'horizon-left', 'horizon-right', 'panorama']);
  assert.equal(warnings.length, 2);

  // Even with empty verifiedAssets, fills still cover gaps cleanly with no negative dimensions
  const cam = computeCameraTransform({ viewWidth: 377, viewHeight: 560, mode: 'explore', zoom: 0.65 });
  const layout = computeBackgroundLayout(cam, { verifiedAssets: new Set() });
  assert.equal(layout.visible, true);
  assert.equal(layout.pieces.length, 0);
  assert.ok(layout.fills.length >= 2);
  assert.equal(layout.fills[0].color, SKY_DEEP_FILL);
  assert.equal(layout.fills[1].color, OCEAN_DEEP_FILL);
});

test('high zoom covering viewport emits zero decorative background nodes', () => {
  for (const zoom of [1.0, 1.2, 1.5]) {
    for (const vw of [250, 302, 332, 377, 432]) {
      const cam = computeCameraTransform({ viewWidth: vw, viewHeight: 520, mode: 'explore', zoom });
      assert.ok(cam.offsetX <= 0 && cam.offsetX + cam.mapW >= vw);
      assert.ok(cam.offsetY <= 0 && cam.offsetY + cam.mapH >= 520);
      const layout = computeBackgroundLayout(cam);
      assert.equal(layout.visible, false, `zoom ${zoom} at width ${vw} should skip background`);
      assert.equal(layout.fills.length, 0);
      assert.equal(layout.pieces.length, 0);
      assert.deepEqual(layout.gaps, { top: 0, bottom: 0, left: 0, right: 0 });
    }
  }
});

test('low zoom (50%, 65%, Fit Island) covers top and bottom gaps seamlessly across all widths', () => {
  const widths = [250, 302, 332, 377, 432];
  const heights = [480, 560, 640];
  const verified = new Set(['sky', 'ocean', 'horizon']);

  for (const vw of widths) {
    for (const vh of heights) {
      const fitZoom = computeFitIslandZoom({ viewWidth: vw, viewHeight: vh });
      for (const zoom of [0.5, 0.65, fitZoom]) {
        const cam = computeCameraTransform({ viewWidth: vw, viewHeight: vh, mode: 'explore', zoom });
        const layout = computeBackgroundLayout(cam, { verifiedAssets: verified });
        assert.equal(layout.visible, true, `expected visible bg at ${vw}x${vh} zoom=${zoom}`);
        assert.ok(layout.gaps.top > 0, `expected top gap at ${vw}x${vh} zoom=${zoom}`);
        assert.ok(layout.gaps.bottom > 0, `expected bottom gap at ${vw}x${vh} zoom=${zoom}`);

        const skies = layout.pieces.filter(p => p.kind === 'sky');
        const oceans = layout.pieces.filter(p => p.kind === 'ocean');
        assert.ok(skies.length >= 1, 'sky piece required');
        assert.ok(oceans.length >= 1, 'ocean piece required');

        // 2 px underlap behind sakura-island-v3.png / panorama eliminates fractional-DPI rounding cracks
        for (const s of skies) {
          assert.equal(s.top + s.height, cam.offsetY + 2);
          assert.equal(s.width, cam.mapW);
          assert.equal(s.height, cam.mapH);
          assert.ok(s.width > 0 && s.height > 0);
        }
        for (const o of oceans) {
          assert.equal(o.top, cam.offsetY + cam.mapH - 2);
          assert.equal(o.width, cam.mapW);
          assert.equal(o.height, cam.mapH);
          assert.ok(o.width > 0 && o.height > 0);
        }

        // Full horizontal coverage for sky and ocean bands across [0, vw]
        assert.ok(Math.min(...skies.map(s => s.left)) <= 0);
        assert.ok(Math.max(...skies.map(s => s.left + s.width)) >= vw);
        assert.ok(Math.min(...oceans.map(o => o.left)) <= 0);
        assert.ok(Math.max(...oceans.map(o => o.left + o.width)) >= vw);

        // Fallback fills always cover 100% of vertical range with non-negative dimensions
        const fillTop = Math.min(...layout.fills.map(f => f.top));
        const fillBottom = Math.max(...layout.fills.map(f => f.top + f.height));
        assert.equal(fillTop, 0);
        assert.equal(fillBottom, vh);
        for (const f of layout.fills) {
          assert.ok(f.width > 0 && f.height > 0);
        }
      }
    }
  }
});

test('horizontal margins (wide Overview or short/wide Fit) emit seamless left & right horizon flanks', () => {
  const verified = new Set(['sky', 'ocean', 'horizon']);
  const cases = [
    computeCameraTransform({ viewWidth: 432, viewHeight: 220, mode: 'overview' }),
    computeCameraTransform({
      viewWidth: 432,
      viewHeight: 220,
      mode: 'explore',
      zoom: computeFitIslandZoom({ viewWidth: 432, viewHeight: 220 }),
    }),
  ];

  for (const cam of cases) {
    assert.ok(cam.offsetX > 0, 'expected horizontal margins');
    const layout = computeBackgroundLayout(cam, { verifiedAssets: verified });
    assert.equal(layout.visible, true);
    assert.ok(layout.gaps.left > 0 && layout.gaps.right > 0);

    const flanks = layout.pieces.filter(p => p.kind === 'horizon');
    assert.ok(flanks.length >= 2, 'expected left and right horizon flanks');
    const leftFlanks = flanks.filter(p => p.left < cam.offsetX);
    const rightFlanks = flanks.filter(p => p.left >= cam.offsetX + cam.mapW - 2);
    assert.ok(leftFlanks.length >= 1 && rightFlanks.length >= 1);
    assert.ok(Math.min(...leftFlanks.map(p => p.left)) <= 0);
    assert.ok(Math.max(...rightFlanks.map(p => p.left + p.width)) >= cam.viewWidth);

    // Horizon flanks match map height and 512:1024 aspect ratio without distortion
    for (const f of flanks) {
      assert.equal(f.top, cam.offsetY);
      assert.equal(f.height, cam.mapH);
      assert.ok(f.width > 0 && f.height > 0);
      const expectedRatio = 512 / MAP_HEIGHT;
      assert.ok(Math.abs((f.width / f.height) - expectedRatio) < 0.03);
    }
  }
});

test('background alignment tracks camera panning and sidebar resizing in lockstep without mutating cam', () => {
  const verified = new Set(['sky', 'ocean', 'horizon']);
  const camCtrl = new IslandCamera({ width: 377, height: 580, mode: 'explore', zoom: 0.65 });
  const t0 = { ...camCtrl.transform };
  const l0 = computeBackgroundLayout(camCtrl.transform, { verifiedAssets: verified });
  assert.deepEqual(camCtrl.transform, t0, 'computeBackgroundLayout must not mutate cam');

  const sky0 = l0.pieces.find(p => p.kind === 'sky');
  const ocean0 = l0.pieces.find(p => p.kind === 'ocean');
  assert.equal(sky0.left, camCtrl.transform.offsetX);
  assert.equal(ocean0.left, camCtrl.transform.offsetX);

  // Pan horizontally and verify sky/ocean shift identically with cam.offsetX
  camCtrl.panBy(240, 0);
  const l1 = computeBackgroundLayout(camCtrl.transform, { verifiedAssets: verified });
  const sky1 = l1.pieces.find(p => p.kind === 'sky');
  const ocean1 = l1.pieces.find(p => p.kind === 'ocean');
  assert.notEqual(sky1.left, sky0.left);
  assert.equal(sky1.left, camCtrl.transform.offsetX);
  assert.equal(ocean1.left, camCtrl.transform.offsetX);

  // Resize sidebar narrower and taller -> bounds stay valid and non-negative
  camCtrl.resize(250, 660);
  const l2 = computeBackgroundLayout(camCtrl.transform, { verifiedAssets: verified });
  assert.equal(l2.visible, true);
  for (const p of l2.pieces) {
    assert.ok(p.width > 0 && p.height > 0);
  }
});

test('Overview preserves compact layout height and never inflates container for decorative background', () => {
  for (const width of [268, 320, 350, 395, 450]) {
    const dims = computeStageDimensions({
      measuredBox: { width: width - 18, height: 640 },
      mode: 'overview',
    });
    const ideal = Math.max(168, Math.round(((width - 18) * 2) / 3) + 16);
    assert.equal(dims.height, ideal);
    assert.ok(dims.height < 320, `Overview height at ${width}px must remain compact`);
  }
});

test('canonical coordinates, navigation validity, and pointer drag/wheel remain invariant at low zoom', () => {
  const stage = new WorldStageController({ width: 377, height: 580, mode: 'explore', zoom: 0.65 });
  const keys = ['a', 'b', 'c'];
  const p1 = stage.sync({ space: 's1', keys, width: 377, height: 580 });
  const canonicalBefore = p1.map(a => ({ key: a.key, x: a.x, y: a.y }));

  // Compute background layout and drag map via MapPointerController
  const bg = computeBackgroundLayout(stage.camera);
  assert.equal(bg.visible, true);
  assert.ok(ISLAND_HORIZON_Y > 0 && ISLAND_HORIZON_Y < MAP_HEIGHT);

  const pointer = new MapPointerController();
  assert.equal(pointer.beginDrag(180, 280, { mode: stage.mode }), true);
  const moved = pointer.moveDrag(120, 280, { pressedButton: 'left', scale: stage.camera.scale });
  assert.equal(moved.dragging, true);
  stage.panBy(moved.dxMap, moved.dyMap);
  pointer.endDrag();

  const p2 = stage.sync({ space: 's1', keys, width: 377, height: 580 });
  const canonicalAfter = p2.map(a => ({ key: a.key, x: a.x, y: a.y }));
  assert.deepEqual(canonicalAfter, canonicalBefore, 'canonical actor coordinates must not change');
  for (const a of canonicalAfter) {
    assert.equal(isPointWalkable(a.x, a.y), true);
  }

  // Wheel zoom preset cycling works across full ZOOM_LEVELS
  assert.equal(ZOOM_LEVELS[0], 0.5);
  assert.equal(stage.zoomOut(), true);
  assert.equal(stage.zoom, 0.5);
  assert.equal(computeBackgroundLayout(stage.camera).visible, true);
});

test('computeBackgroundLayout handles null or degenerate camera transforms safely', () => {
  assert.equal(computeBackgroundLayout(null).visible, false);
  assert.equal(computeBackgroundLayout({ viewWidth: 0, viewHeight: 400, mapW: 300, mapH: 200, offsetX: 0, offsetY: 0 }).visible, false);
  assert.equal(computeBackgroundLayout({ viewWidth: 300, viewHeight: -10, mapW: 300, mapH: 200, offsetX: 0, offsetY: 0 }).visible, false);
  assert.equal(computeBackgroundLayout({ viewWidth: 300, viewHeight: 400, mapW: NaN, mapH: 200, offsetX: 0, offsetY: 0 }).visible, false);
});

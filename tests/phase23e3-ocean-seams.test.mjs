import test from 'node:test';
import assert from 'node:assert/strict';

import {
  OCEAN_DEEP_FILL,
  SKY_DEEP_FILL,
  computeBackgroundLayout,
} from '../mods/pixel-mine/world-background.js';
import {
  EXPANDED_WORLD_HEIGHT,
  EXPANDED_WORLD_WIDTH,
} from '../mods/pixel-mine/world-terrain.js';
import {
  MIN_FIT_ZOOM,
  computeCameraTransform,
  computeFitIslandZoom,
  restoreCameraSnapshot,
} from '../mods/pixel-mine/world-camera.js';
import { WorldStageController } from '../mods/pixel-mine/world-stage.js';
import { WorldMotion2D } from '../mods/pixel-mine/world-motion-2d.js';
import { WorldPickupController } from '../mods/pixel-mine/world-pickup.js';
import { MAP_HEIGHT, MAP_WIDTH } from '../mods/pixel-mine/world-navigation.js';

const VERIFIED_ALL = new Set(['sky', 'ocean', 'horizon']);

test('23E.3: expanded world emits at most a single vertical row of ocean.png so bottom gradient meets OCEAN_DEEP_FILL without horizontal seams', () => {
  const viewports = [
    [350, 700],
    [395, 760],
    [450, 820],
    [600, 900],
    [450, 320],
    [680, 960],
  ];

  for (const [vw, vh] of viewports) {
    const fitZoom = computeFitIslandZoom({
      viewWidth: vw,
      viewHeight: vh,
      mapWidth: EXPANDED_WORLD_WIDTH,
      mapHeight: EXPANDED_WORLD_HEIGHT,
    });
    for (const zoom of [MIN_FIT_ZOOM, fitZoom, 0.5, 0.65]) {
      const cam = computeCameraTransform({
        viewWidth: vw,
        viewHeight: vh,
        mapWidth: EXPANDED_WORLD_WIDTH,
        mapHeight: EXPANDED_WORLD_HEIGHT,
        mode: 'explore',
        zoom,
      });
      const layout = computeBackgroundLayout(cam, { verifiedAssets: VERIFIED_ALL });
      const oceans = layout.pieces.filter(p => p.kind === 'ocean');
      const baseTileH = Math.max(1, Math.round(MAP_HEIGHT * cam.scale));
      const baseTileW = Math.max(1, Math.round(MAP_WIDTH * cam.scale));

      if (oceans.length > 0) {
        // Every ocean tile must share the exact single top coordinate (no second stacked row!)
        const uniqueTops = new Set(oceans.map(o => o.top));
        assert.equal(uniqueTops.size, 1, `Multiple vertical ocean rows at ${vw}x${vh} zoom=${zoom}: ${[...uniqueTops]}`);
        assert.equal(oceans[0].top, Math.round(cam.offsetY) + baseTileH - 2);
        assert.equal(oceans[0].width, baseTileW);
        assert.equal(oceans[0].height, baseTileH);
        assert.ok(Math.min(...oceans.map(o => o.left)) <= 0, 'ocean band must cover left edge');
        assert.ok(Math.max(...oceans.map(o => o.left + o.width)) >= vw, 'ocean band must cover right edge');
      }

      if (layout.visible) {
        const oceanFill = layout.fills.find(f => f.region === 'ocean');
        assert.ok(oceanFill, `ocean deep fill required at ${vw}x${vh} zoom=${zoom}`);
        assert.equal(oceanFill.color, OCEAN_DEEP_FILL);
        assert.equal(oceanFill.top + oceanFill.height, vh);
      }
    }
  }
});

test('23E.3: horizon flanks align with base 1024 island height and meet single-row ocean tiles with 1 px underlap during panning', () => {
  const cam = computeCameraTransform({
    viewWidth: 680,
    viewHeight: 720,
    mapWidth: EXPANDED_WORLD_WIDTH,
    mapHeight: EXPANDED_WORLD_HEIGHT,
    mode: 'explore',
    zoom: MIN_FIT_ZOOM,
    focusX: 768,
    focusY: 784,
  });
  const layout = computeBackgroundLayout(cam, { verifiedAssets: VERIFIED_ALL });
  assert.equal(layout.visible, true);

  const baseTileH = Math.max(1, Math.round(MAP_HEIGHT * cam.scale));
  const horizons = layout.pieces.filter(p => p.kind === 'horizon');
  const oceans = layout.pieces.filter(p => p.kind === 'ocean');
  const skies = layout.pieces.filter(p => p.kind === 'sky');

  assert.ok(horizons.length >= 2, 'left and right horizon flanks expected at minimum zoom');
  assert.ok(oceans.length >= 1, 'ocean band expected at minimum zoom');
  assert.ok(skies.length >= 1, 'sky band expected at minimum zoom');

  for (const h of horizons) {
    assert.equal(h.top, Math.round(cam.offsetY));
    assert.equal(h.height, baseTileH, 'horizon flank must preserve 1024-tall canonical ratio');
  }
  for (const o of oceans) {
    assert.equal(o.top, Math.round(cam.offsetY) + baseTileH - 2, 'ocean must underlap base island & horizon by 2 px');
    assert.equal(o.height, baseTileH);
  }
  for (const s of skies) {
    assert.equal(s.top + s.height, Math.round(cam.offsetY) + 2, 'sky must underlap base island by 2 px');
  }
  const skyFill = layout.fills.find(f => f.region === 'sky');
  assert.ok(skyFill && skyFill.color === SKY_DEEP_FILL);
});

test('23E.3: restoring a Quiet Hideout camera snapshot after setWorldBounds(1536, 1568) preserves Hideout centerY', () => {
  const stage = new WorldStageController({ width: 422, height: 500, mode: 'explore', zoom: 1.0 });
  const snap = { space: 's1', mode: 'explore', zoom: 1.0, centerX: 1180, centerY: 1344, followedKey: null };
  // Before expanded bounds are active, centerY clamps to 1024-height bounds
  restoreCameraSnapshot(stage, snap, 's1');
  assert.ok(stage.focusY < 1024);
  // Once expanded bounds activate, re-restoring reaches Quiet Hideout Island cleanly
  stage.setWorldBounds(EXPANDED_WORLD_WIDTH, EXPANDED_WORLD_HEIGHT);
  assert.equal(restoreCameraSnapshot(stage, snap, 's1'), true);
  assert.ok(stage.focusY > 1100, `Expected Hideout focusY > 1100, got ${stage.focusY}`);
  assert.ok(stage.focusX > 1000, `Expected Hideout focusX > 1000, got ${stage.focusX}`);
});

test('23E.3: window-space onWindowMouseMove drags held actor cleanly to Quiet Hideout Island without local_position', () => {
  const stage = new WorldStageController({ width: 422, height: 500, mode: 'explore', zoom: 0.42 });
  stage.setWorldBounds(EXPANDED_WORLD_WIDTH, EXPANDED_WORLD_HEIGHT);
  const motion = new WorldMotion2D();
  const key = '["p1","t1"]';
  motion.sync({ space: 's1', workers: [{ key, status: 'idle', animation: 'idle' }], visible: true, now: 1000 });
  stage.sync({ space: 's1', keys: [key], width: 422, height: 500, motion });

  const pickup = new WorldPickupController({ enabled: true, reducedMotion: false });
  const worker = { key, agentStatus: 'idle', character: { id: 'thunder' }, verifiedAvailable: true };
  const origin = motion.position(key);
  const scale = stage.camera.scale;

  // 1st click down & up
  pickup.onActorMouseDown({ actorKey: key, worker, event: { position: { x: 200, y: 300 }, local_position: { x: 10, y: 10 } }, stage, motion, now: 1000 });
  pickup.onActorMouseUp({ actorKey: key, event: { position: { x: 200, y: 300 } }, now: 1040 });
  // 2nd press & hold
  pickup.onActorMouseDown({ actorKey: key, worker, event: { position: { x: 200, y: 300 }, local_position: { x: 10, y: 10 } }, stage, motion, now: 1120 });
  assert.equal(pickup.promoteToHeld({ motion, now: 1250 }), true);

  // Drag using ONLY window-space event.position (no local_position, matching Herdr 0.1.18 on_window_mouse_move)
  const dxScreen = (1180 - origin.x) * scale;
  const dyScreen = (1404 - origin.y) * scale;
  const moveRes = pickup.onWindowMouseMove({
    event: { position: { x: 200 + dxScreen, y: 300 + dyScreen }, pressed_button: 'left' },
    stage,
    motion,
    now: 1300,
  });
  assert.equal(moveRes.action, 'drag');
  assert.ok(Math.abs(moveRes.x - 1180) <= 2 && Math.abs(moveRes.y - 1404) <= 2);

  const dropRes = pickup.releaseDrop({ stage, motion, now: 1350 });
  assert.equal(dropRes.action, 'dropped');
  assert.equal(dropRes.resolved.island, 'quiet-hideout');
  assert.equal(dropRes.resolved.fallback, false);
});

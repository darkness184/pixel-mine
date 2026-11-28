import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CAMERA_PRESETS,
  DEFAULT_ZOOM,
  IslandCamera,
  MAX_ZOOM,
  MIN_ZOOM,
  ZOOM_LEVELS,
  clampZoom,
  computeCameraTransform,
  nextZoomLevel,
} from '../mods/pixel-mine/world-camera.js';
import {
  WORLD_STAGE_CAMERA_KEY,
  WorldStageController,
  resolveExplicitStageCameraMode,
  resolveStageCameraMode,
} from '../mods/pixel-mine/world-stage.js';
import { WorldMotion2D } from '../mods/pixel-mine/world-motion-2d.js';
import {
  ISLAND_OCCLUDERS,
  buildDepthOrder,
  groundShadowGeometry,
  projectOccluder,
} from '../mods/pixel-mine/world-depth.js';
import { walkSpec } from '../mods/pixel-mine/world-walk.js';

function makeRng(seed = 1500) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

test('camera transforms stay bounded with exact 3:2 aspect across all 5 widths, short/tall heights, and all zoom levels', () => {
  for (const sidebarW of [268, 320, 350, 395, 450]) {
    const vw = sidebarW - 18;
    for (const vh of [200, 380, 720]) {
      const ov = computeCameraTransform({ viewWidth: vw, viewHeight: vh, mode: 'overview' });
      assert.ok(ov.mapW <= vw && ov.mapH <= vh);
      assert.ok(Math.abs(ov.mapW / ov.mapH - 1.5) < 0.02);
      assert.ok(ov.offsetX >= 0 && ov.offsetY >= 0);

      for (const zoom of ZOOM_LEVELS) {
        for (const preset of Object.values(CAMERA_PRESETS)) {
          const ex = computeCameraTransform({ viewWidth: vw, viewHeight: vh, mode: 'explore', focusX: preset.x, focusY: preset.y, zoom });
          assert.ok(Math.abs(ex.mapW / ex.mapH - 1.5) < 0.02, `aspect distortion w=${vw} h=${vh} z=${zoom}`);
          if (ex.mapW > vw) {
            assert.ok(ex.offsetX <= 0 && ex.offsetX >= vw - ex.mapW);
          } else {
            assert.equal(ex.offsetX, Math.round((vw - ex.mapW) / 2));
          }
          if (ex.mapH > vh) {
            assert.ok(ex.offsetY <= 0 && ex.offsetY >= vh - ex.mapH);
          } else {
            assert.equal(ex.offsetY, Math.round((vh - ex.mapH) / 2));
          }
        }
      }
    }
  }
});

test('zoom clamps finite values, steps through 50% / 65% / 85% / 100% / 120% / 150%, preserves anchor, and exits Overview cleanly', () => {
  assert.equal(clampZoom(NaN), DEFAULT_ZOOM);
  assert.equal(clampZoom(Infinity), DEFAULT_ZOOM);
  assert.equal(clampZoom(0.2), MIN_ZOOM);
  assert.equal(clampZoom(5.0), MAX_ZOOM);
  assert.equal(nextZoomLevel(1.0, +1), 1.2);
  assert.equal(nextZoomLevel(1.2, +1), 1.5);
  assert.equal(nextZoomLevel(1.5, +1), 1.5);
  assert.equal(nextZoomLevel(1.0, -1), 0.85);
  assert.equal(nextZoomLevel(0.85, -1), 0.65);
  assert.equal(nextZoomLevel(0.65, -1), 0.5);
  assert.equal(nextZoomLevel(0.5, -1), 0.5);

  const stage = new WorldStageController({ width: 377, height: 400, mode: 'explore' });
  stage.sync({ space: 'sp1', keys: ['a', 'b'], width: 377, height: 400 });
  const beforeCenter = { x: stage.camera.focusX, y: stage.camera.focusY };

  assert.equal(stage.zoomIn(), true);
  assert.equal(stage.zoom, 1.2);
  assert.ok(Math.abs(stage.camera.focusX - beforeCenter.x) <= 2, 'zoom in must preserve center anchor X');
  assert.equal(stage.zoomIn(), true);
  assert.equal(stage.zoom, 1.5);
  assert.equal(stage.zoomIn(), false); // already at max

  assert.equal(stage.zoomOut(), true);
  assert.equal(stage.zoom, 1.2);
  assert.equal(stage.zoomOut(), true);
  assert.equal(stage.zoom, 1.0);
  assert.equal(stage.zoomOut(), true);
  assert.equal(stage.zoom, 0.85);
  assert.equal(stage.zoomOut(), true);
  assert.equal(stage.zoom, 0.65);
  assert.equal(stage.zoomOut(), true);
  assert.equal(stage.zoom, 0.5);
  assert.equal(stage.zoomOut(), false); // already at min

  assert.equal(stage.resetZoom(), true);
  assert.equal(stage.zoom, 1.0);

  // Zooming from Overview explicitly switches to Explore
  stage.setMode('overview');
  assert.equal(stage.mode, 'overview');
  assert.equal(stage.zoomIn(), true);
  assert.equal(stage.mode, 'explore');
  assert.equal(stage.zoom, 1.2);
});

test('Follow dead zone, smooth interpolation, long ticks, settling, and reduced-motion snap behave deterministically', () => {
  const cam = new IslandCamera({ width: 377, height: 400, mode: 'explore' });
  const actors = new Map([['w0', { key: 'w0', x: 736, y: 548 }]]);
  cam.locateActor('w0', actors, { follow: true });
  assert.equal(cam.mode, 'follow');
  assert.equal(cam.nextFrameDelay(actors), null, 'already centered -> settled with no wake');

  // Move target slightly INSIDE dead zone -> camera stays completely still, zero wakes
  actors.get('w0').x = 750;
  actors.get('w0').y = 552;
  assert.equal(cam.nextFrameDelay(actors), null, 'inside dead zone must not wake camera');
  assert.equal(cam.tick(50, actors), false);

  // Move target FAR outside dead zone (east to Gazebo x=1152) -> smooth interpolation without overshoot
  actors.get('w0').x = 1152;
  actors.get('w0').y = 496;
  assert.equal(cam.nextFrameDelay(actors), 50);
  const startX = cam.centerX;
  cam.tick(50, actors);
  assert.ok(cam.centerX > startX && cam.centerX < 1152, '50ms tick should smoothly advance toward target');

  // Advance until settled -> nextFrameDelay returns null and zero overshoot
  for (let i = 0; i < 60; i++) cam.tick(50, actors);
  assert.equal(cam.nextFrameDelay(actors), null, 'camera must stop waking once settled');
  assert.equal(cam.telemetry().overshootCount, 0);

  // Reduced motion snaps immediately in a single tick
  actors.get('w0').x = 286;
  actors.get('w0').y = 406;
  cam.tick(50, actors, { reducedMotion: true });
  assert.equal(cam.nextFrameDelay(actors), null, 'reduced motion must snap immediately without smoothing');

  // Long tick (>= 600ms) also snaps safely without overshoot
  actors.get('w0').x = 1152;
  actors.get('w0').y = 496;
  cam.tick(1200, actors, { reducedMotion: false });
  assert.equal(cam.nextFrameDelay(actors), null, 'long tick must snap cleanly');
  assert.equal(cam.telemetry().overshootCount, 0);
});

test('single-worker auto-follow default, explicit preference precedence, manual pan override, and target removal fallback', () => {
  // 1. Single worker with no explicit saved preference auto-enters Follow
  const s1 = new WorldStageController({ width: 377, height: 400 });
  s1.sync({ space: 'sp-one', keys: ['solo'], width: 377, height: 400, savedPreference: undefined });
  assert.equal(s1.mode, 'follow');
  assert.equal(s1.followedKey, 'solo');

  // 2. Manual pan immediately cancels Follow -> Explore, with NO snap-back on subsequent sync/tick
  s1.panBy(-180, 0);
  assert.equal(s1.mode, 'explore');
  assert.equal(s1.followedKey, null);
  const pannedX = s1.camera.focusX;
  s1.sync({ space: 'sp-one', keys: ['solo'], width: 377, height: 400, savedPreference: undefined });
  s1.tickCamera(50);
  assert.equal(s1.mode, 'explore', 'must stay in Explore after manual pan override');
  assert.equal(s1.camera.focusX, pannedX, 'must not snap back after manual pan');

  // 3. Explicit saved preference 'explore' overrides single-worker auto-follow
  const s2 = new WorldStageController({ width: 377, height: 400 });
  s2.sync({ space: 'sp-pref', keys: ['solo'], width: 377, height: 400, savedPreference: 'explore' });
  assert.equal(s2.mode, 'explore');
  assert.equal(s2.followedKey, null);

  // 4. Multi-worker Space defaults to Explore
  const s3 = new WorldStageController({ width: 377, height: 400 });
  s3.sync({ space: 'sp-many', keys: ['a', 'b', 'c'], width: 377, height: 400, savedPreference: undefined });
  assert.equal(s3.mode, 'explore');

  // 5. Removing followed worker falls back safely to Explore at current clamped center (no stale key)
  s3.locateActor('b', { follow: true });
  assert.equal(s3.mode, 'follow');
  assert.equal(s3.followedKey, 'b');
  s3.sync({ space: 'sp-many', keys: ['a', 'c'], width: 377, height: 400 });
  assert.equal(s3.mode, 'explore');
  assert.equal(s3.followedKey, null);

  // 6. Preset cancels Follow cleanly
  s3.locateActor('a', { follow: true });
  assert.equal(s3.mode, 'follow');
  s3.setPreset('east');
  assert.equal(s3.mode, 'explore');
  assert.equal(s3.followedKey, null);

  // 7. Preference resolver supports explore / overview / follow and legacy courtyard
  assert.equal(resolveExplicitStageCameraMode({}), undefined);
  assert.equal(resolveExplicitStageCameraMode({ readShared: k => (k === WORLD_STAGE_CAMERA_KEY ? 'follow' : undefined) }), 'follow');
  assert.equal(resolveStageCameraMode({ options: { stageCamera: 'follow' } }), 'follow');
  assert.equal(resolveStageCameraMode({ options: { stageCamera: 'courtyard' } }), 'explore');
});

test('Locate centers offscreen actors and depth/shadow/occluder projections remain aligned across all zoom scales', () => {
  const stage = new WorldStageController({ width: 377, height: 400, mode: 'explore' });
  const keys = Array.from({ length: 7 }, (_, i) => `w-${i}`);
  stage.sync({ space: 'sp1', keys, width: 377, height: 400 });

  // Pan to West -> w-6 (Gazebo x=1152) is offscreen
  stage.setPreset('west');
  assert.equal(stage.projected().find(p => p.key === 'w-6').footVisible, false);

  // Locate w-6 -> brings w-6 cleanly on screen
  assert.equal(stage.locateActor('w-6'), true);
  assert.equal(stage.projected().find(p => p.key === 'w-6').footVisible, true);

  // Verify uniform zoom scaling & occluder/shadow alignment at 85%, 100%, 120%
  stage.setPreset('courtyard');
  const spriteSizes = [];
  for (const zoom of ZOOM_LEVELS) {
    stage.setZoom(zoom);
    spriteSizes.push(stage.spriteSize);
    const cam = stage.camera;
    const projActors = stage.projected();
    const order = buildDepthOrder(projActors, cam);
    assert.ok(order.length > 0);
    for (const occ of ISLAND_OCCLUDERS) {
      const p = projectOccluder(occ, cam);
      const tl = stage.mapToScreen(occ.x, occ.y, cam);
      assert.equal(p.left, tl.x);
      assert.equal(p.top, tl.y);
    }
    const front = projActors.find(a => a.key === 'w-0');
    const sh = groundShadowGeometry(front, stage.spriteSize, cam);
    assert.ok(sh && Math.abs((sh.left + sh.width / 2) - front.screenX) <= 1);
  }
  assert.ok(spriteSizes[0] < spriteSizes[1] && spriteSizes[1] < spriteSizes[2], `sprite size must scale with zoom: ${spriteSizes}`);

  // Hidden view and close produce null camera wakes
  stage.setVisible(false);
  assert.equal(stage.cameraNextFrameDelay(), null);
  stage.close();
  assert.equal(stage.followedKey, null);
  assert.equal(stage.cameraNextFrameDelay(), null);
});

test('180-second single-worker natural Follow simulation maintains >=99% target visibility and zero camera mutation of actor routes', () => {
  for (const sidebarW of [268, 395]) {
    const motion = new WorldMotion2D({ rng: makeRng(2026) });
    const stage = new WorldStageController({ width: sidebarW - 18, height: 376 });
    const workers = [{ key: 'solo-thunder', status: 'idle', animation: 'idle', decoration: null, walk: walkSpec('thunder') }];
    let now = 0;
    motion.sync({ space: 'solo-space', workers, visible: true, now });
    stage.sync({ space: 'solo-space', keys: ['solo-thunder'], width: sidebarW - 18, height: 376, motion, savedPreference: undefined });
    assert.equal(stage.mode, 'follow');

    for (let i = 0; i < 3600; i++) {
      now += 50;
      motion.tick(50, now);
      stage.sync({ space: 'solo-space', keys: ['solo-thunder'], width: sidebarW - 18, height: 376, motion, savedPreference: undefined });
      stage.tickCamera(50);
    }

    const camTel = stage.cameraTelemetry();
    const motTel = motion.telemetry();
    assert.ok(motTel.routesCompleted >= 6, `expected active roaming in 180s, got ${motTel.routesCompleted}`);
    assert.equal(motTel.invalidStepsRejected, 0);
    assert.ok(camTel.followTargetVisiblePct >= 99.0, `expected >=99% foot visibility at ${sidebarW}px, got ${camTel.followTargetVisiblePct}%`);
    assert.equal(camTel.overshootCount, 0);
  }
});

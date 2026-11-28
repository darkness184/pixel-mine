import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CAMERA_PRESETS,
  ISLAND_MAP_HEIGHT,
  ISLAND_MAP_WIDTH,
  ISLAND_SPAWNS,
  STAGE_NAMEPLATE_HEIGHT,
  WORLD_STAGE_CAMERA_KEY,
  WORLD_STAGE_DEBUG_KEY,
  WORLD_STAGE_KEY,
  WorldStageController,
  isExperimentalStageEnabled,
  isPointWalkable,
  isStageDebugEnabled,
  resolveStageCameraMode,
  stageCameraTransform,
} from '../mods/pixel-mine/world-stage.js';

test('overview and explore camera transforms preserve exact 3:2 map aspect and stay bounded', () => {
  for (const vw of [250, 302, 332, 377, 432]) {
    const ov = stageCameraTransform({ viewWidth: vw, viewHeight: 400, mode: 'overview' });
    assert.equal(ov.mapW, vw);
    assert.equal(ov.mapH, Math.round(vw * ISLAND_MAP_HEIGHT / ISLAND_MAP_WIDTH));
    assert.equal(ov.offsetX, 0);
    assert.ok(ov.offsetY >= 0);

    for (const preset of Object.values(CAMERA_PRESETS)) {
      const ex = stageCameraTransform({ viewWidth: vw, viewHeight: 400, mode: 'explore', focusX: preset.x, focusY: preset.y });
      assert.ok(Math.abs(ex.mapW / ex.mapH - 1.5) < 0.01);
      assert.ok(ex.offsetX <= 0 && ex.offsetX >= vw - ex.mapW, `offsetX out of bounds for vw=${vw}`);
      assert.ok(ex.offsetY <= 0 && ex.offsetY >= 400 - ex.mapH, `offsetY out of bounds for vw=${vw}`);
    }
  }
});

test('mapToScreen and screenToMap round-trip accurately in both overview and explore modes', () => {
  for (const mode of ['overview', 'explore']) {
    for (const vw of [250, 377, 432]) {
      const stage = new WorldStageController({ width: vw, height: 400, mode });
      for (const spawn of ISLAND_SPAWNS) {
        const screen = stage.mapToScreen(spawn.x, spawn.y);
        const back = stage.screenToMap(screen.x, screen.y);
        assert.ok(Math.abs(back.x - spawn.x) <= 4, `x drift mode=${mode} vw=${vw}: ${back.x} vs ${spawn.x}`);
        assert.ok(Math.abs(back.y - spawn.y) <= 4, `y drift mode=${mode} vw=${vw}: ${back.y} vs ${spawn.y}`);
        assert.equal(back.insideMap, true);
      }
    }
  }
});

test('overview mode rejects letterbox clicks as outside map and grounds all 7 actors inside the island rect', () => {
  for (const sidebarW of [268, 320, 350, 395, 450]) {
    const stageW = sidebarW - 18;
    const stage = new WorldStageController({ width: stageW, height: 400, mode: 'overview' });
    const keys = Array.from({ length: 7 }, (_, i) => `worker-${i}`);
    const projected = stage.sync({ space: 'sp1', keys, width: stageW, height: 400, mode: 'overview' });
    const cam = stage.camera;

    assert.equal(projected.length, 7);
    if (cam.offsetY > 4) {
      assert.equal(stage.screenToMap(Math.round(stageW / 2), 2).insideMap, false);
      assert.equal(stage.screenToMap(Math.round(stageW / 2), 398).insideMap, false);
    }

    for (const actor of projected) {
      assert.equal(actor.visible, true);
      assert.equal(isPointWalkable(actor.x, actor.y), true);
      assert.ok(actor.screenX >= cam.offsetX && actor.screenX <= cam.offsetX + cam.mapW, `actor ${actor.key} x outside island in overview`);
      assert.ok(actor.screenY >= cam.offsetY && actor.screenY <= cam.offsetY + cam.mapH, `actor ${actor.key} y outside island in overview`);
    }
  }
});

test('canonical map-space worker coordinates remain invariant under camera pan, preset, mode, and resize', () => {
  const stage = new WorldStageController({ width: 377, height: 400, mode: 'explore' });
  const keys = Array.from({ length: 7 }, (_, i) => `worker-${i}`);
  stage.sync({ space: 'sp1', keys, width: 377, height: 400 });
  const baseline = new Map(keys.map(k => [k, { ...stage.position(k) }]));

  stage.panBy(-260, 80);
  stage.panBy(420, -120);
  stage.setPreset('west');
  stage.setPreset('east');
  stage.setMode('overview');
  stage.sync({ space: 'sp1', keys, width: 250, height: 320 });
  stage.setMode('explore');
  stage.sync({ space: 'sp1', keys: [...keys].reverse(), width: 432, height: 460 });

  for (const k of keys) {
    assert.deepEqual(stage.position(k), baseline.get(k), `canonical position mutated for ${k}`);
  }
});

test('bounded camera panning shifts projected screen positions while keeping actors culled when offscreen', () => {
  const stage = new WorldStageController({ width: 377, height: 400, mode: 'explore' });
  const keys = Array.from({ length: 7 }, (_, i) => `worker-${i}`);
  stage.sync({ space: 'sp1', keys, width: 377, height: 400 });

  stage.setPreset('west');
  const westProj = stage.projected();
  const westByKey = new Map(westProj.map(p => [p.key, p]));
  // worker-3 (tea house x=264) and worker-4 (workshop x=286) must be visible in West crop; worker-6 (gazebo x=1152) offscreen.
  assert.equal(westByKey.get('worker-3').visible, true);
  assert.equal(westByKey.get('worker-4').visible, true);
  assert.equal(westByKey.get('worker-6').visible, false);

  stage.setPreset('east');
  const eastProj = stage.projected();
  const eastByKey = new Map(eastProj.map(p => [p.key, p]));
  // worker-6 (gazebo x=1152) must be visible in East crop; worker-3/4 offscreen.
  assert.equal(eastByKey.get('worker-6').visible, true);
  assert.equal(eastByKey.get('worker-3').visible, false);
  assert.equal(eastByKey.get('worker-4').visible, false);

  // Focusing any actor brings it into view in Explore mode.
  assert.equal(stage.focusActor('worker-2'), true);
  const focused = stage.projected().find(p => p.key === 'worker-2');
  assert.equal(focused.visible, true);

  // Extreme pan stays strictly clamped inside [viewW - mapW, 0] x [viewH - mapH, 0].
  const camLeft = stage.panBy(-5000, -5000);
  assert.equal(camLeft.offsetX, 0);
  assert.equal(camLeft.offsetY, 0);
  const camRight = stage.panBy(5000, 5000);
  assert.equal(camRight.offsetX, stage.width - camRight.mapW);
  assert.equal(camRight.offsetY, stage.height - camRight.mapH);
});

test('depth sorting orders by canonical map foot y ascending and breaks ties by stable worker key', () => {
  const stage = new WorldStageController({ width: 377, height: 400, mode: 'explore' });
  const ordered = stage.sync({
    space: 'sp1',
    keys: ['z-worker', 'a-worker', 'm-worker', 'b-worker', 'c-worker', 'd-worker', 'e-worker'],
    width: 377,
    height: 400,
  });
  for (let i = 1; i < ordered.length; i++) {
    const prev = ordered[i - 1];
    const curr = ordered[i];
    assert.ok(prev.y < curr.y || (prev.y === curr.y && prev.key.localeCompare(curr.key) < 0));
  }
});

test('slot assignment is deterministic, survives redraws, and recycles freed slots cleanly', () => {
  const stage = new WorldStageController({ width: 377, height: 400, mode: 'explore' });
  stage.sync({ space: 'sp1', keys: ['c', 'a', 'b'], width: 377, height: 400 });
  const a0 = stage.position('a');
  const b0 = stage.position('b');
  const c0 = stage.position('c');

  stage.sync({ space: 'sp1', keys: ['b', 'c', 'a'], width: 377, height: 400 });
  assert.deepEqual(stage.position('a'), a0);
  assert.deepEqual(stage.position('b'), b0);
  assert.deepEqual(stage.position('c'), c0);

  stage.sync({ space: 'sp1', keys: ['a', 'c'], width: 377, height: 400 });
  assert.equal(stage.position('b'), undefined);

  stage.sync({ space: 'sp1', keys: ['a', 'c', 'd'], width: 377, height: 400 });
  assert.equal(stage.position('d').x, b0.x);
  assert.equal(stage.position('d').y, b0.y);
});

test('stage, camera mode, and debug overlay flags default safely and honor options, shared, localStorage, and theme fallback', () => {
  // Phase 3 default on Sakura Night: enabled when unset; explicit opt-out preserved; non-Sakura always falls back.
  assert.equal(isExperimentalStageEnabled({}), true);
  assert.equal(isExperimentalStageEnabled({ sakuraTheme: true }), true);
  assert.equal(isExperimentalStageEnabled({ sakuraTheme: false }), false);
  assert.equal(isExperimentalStageEnabled({ options: { experimentalStage: true }, sakuraTheme: false }), false);
  assert.equal(isExperimentalStageEnabled({ readShared: k => (k === WORLD_STAGE_KEY ? true : undefined), sakuraTheme: false }), false);

  // Precedence: 1. layout option > 2. shared > 3. localStorage > 4. Sakura Night default
  assert.equal(isExperimentalStageEnabled({ options: { experimentalStage: false }, readShared: () => true, readLocal: () => '1' }), false);
  assert.equal(isExperimentalStageEnabled({ options: { experimentalStage: true }, readShared: () => false, readLocal: () => '0' }), true);
  assert.equal(isExperimentalStageEnabled({ readShared: k => (k === WORLD_STAGE_KEY ? false : undefined), readLocal: () => '1' }), false);
  assert.equal(isExperimentalStageEnabled({ readShared: () => undefined, readLocal: k => (k === WORLD_STAGE_KEY ? '0' : undefined) }), false);
  assert.equal(isExperimentalStageEnabled({ readShared: k => (k === WORLD_STAGE_KEY ? true : undefined) }), true);
  assert.equal(isExperimentalStageEnabled({ readLocal: k => (k === WORLD_STAGE_KEY ? '1' : undefined) }), true);

  assert.equal(isStageDebugEnabled({}), false);
  assert.equal(isStageDebugEnabled({ options: { debugNavigation: true } }), true);
  assert.equal(isStageDebugEnabled({ readShared: k => (k === WORLD_STAGE_DEBUG_KEY ? true : undefined) }), true);
  assert.equal(isStageDebugEnabled({ readLocal: k => (k === WORLD_STAGE_DEBUG_KEY ? '1' : undefined) }), true);

  assert.equal(resolveStageCameraMode({}), 'explore');
  assert.equal(resolveStageCameraMode({ options: { stageCamera: 'overview' } }), 'overview');
  assert.equal(resolveStageCameraMode({ options: { stageCamera: 'courtyard' } }), 'explore');
  assert.equal(resolveStageCameraMode({ readShared: k => (k === WORLD_STAGE_CAMERA_KEY ? 'overview' : undefined) }), 'overview');
  assert.equal(resolveStageCameraMode({ readLocal: k => (k === WORLD_STAGE_CAMERA_KEY ? 'overview' : undefined) }), 'overview');
  assert.equal(resolveStageCameraMode({ options: { stageCamera: 'invalid' } }), 'explore');
  assert.ok(STAGE_NAMEPLATE_HEIGHT > 0);
});

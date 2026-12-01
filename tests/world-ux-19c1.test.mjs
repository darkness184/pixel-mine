import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  DEFAULT_ZOOM,
  DRAG_THRESHOLD_PX,
  MAX_ZOOM,
  MIN_FIT_ZOOM,
  MIN_ZOOM,
  MapPointerController,
  WORLD_STAGE_ZOOM_KEY,
  ZOOM_LEVELS,
  computeCameraTransform,
  computeFitIslandZoom,
  resolveSavedStageZoom,
} from '../mods/pixel-mine/world-camera.js';
import {
  ISLAND_OCCLUDERS,
  SMART_OCCLUSION_BUSY_OPACITY,
  SMART_OCCLUSION_FOCUS_OPACITY,
  detectActorOcclusion,
  occlusionVisibilityPriority,
  planSmartOcclusionVisibility,
} from '../mods/pixel-mine/world-depth.js';
import { WorldStageController } from '../mods/pixel-mine/world-stage.js';
import {
  computeCameraToolbarLayout,
  layoutStageLabels,
  stageCharacterVisualState,
} from '../mods/pixel-mine/world-ui-layout.js';

const REPO = path.resolve(import.meta.dirname, '..');

test('Fix A: hover vs selection visual contract eliminates sprite hover boxes/rings while keeping nameplate highlights', () => {
  const idle = stageCharacterVisualState({ active: false }, { isFollowed: false });
  assert.equal(idle.spriteHoverBackground, false);
  assert.equal(idle.spriteHoverRing, false);
  assert.equal(idle.spriteHoverOpacityChange, false);
  assert.equal(idle.nameplateSelectedHighlight, false);
  assert.equal(idle.nameplateHoverAccent, true);

  const selected = stageCharacterVisualState({ active: true }, { isFollowed: true });
  assert.equal(selected.spriteHoverBackground, false);
  assert.equal(selected.spriteHoverRing, false);
  assert.equal(selected.nameplateSelectedHighlight, true);
  assert.equal(selected.nameplateFollowAccent, true);

  // Source contract: world-worker- sprite wrapper must NOT attach .hover(...) or .rounded(...)
  const sceneSrc = fs.readFileSync(path.join(REPO, 'mods/pixel-mine/scene.js'), 'utf8');
  const spriteFnMatch = sceneSrc.match(/function stageActorSprite\([\s\S]*?\n\}/);
  assert.ok(spriteFnMatch, 'stageActorSprite function must exist');
  assert.equal(/\.hover\(/.test(spriteFnMatch[0]), false, 'stageActorSprite must not apply .hover() styling');
  assert.equal(/\.rounded/.test(spriteFnMatch[0]), false, 'stageActorSprite must not apply .rounded() ring/box');
});

test('Fix B: smart occlusion prioritizes Working/Blocked/Error/Completed/Focused/Followed and restores normal depth for Idle', () => {
  const stage = new WorldStageController({ width: 381, height: 560, mode: 'explore' });
  const verifiedIds = new Set(ISLAND_OCCLUDERS.map(o => o.id));

  // Verify priority classification
  assert.equal(occlusionVisibilityPriority({ agentStatus: 'idle', active: false }, { isFollowed: false }, 'idle'), null);
  assert.equal(occlusionVisibilityPriority({ agentStatus: 'working', active: false }, { isFollowed: false }, 'work').opacity, SMART_OCCLUSION_BUSY_OPACITY);
  assert.equal(occlusionVisibilityPriority({ agentStatus: 'blocked', active: false }, { isFollowed: false }, 'blocked').priority, 'busy');
  assert.equal(occlusionVisibilityPriority({ agentStatus: 'error', active: false }, { isFollowed: false }, 'error').priority, 'busy');
  assert.equal(occlusionVisibilityPriority({ agentStatus: 'done', active: false }, { isFollowed: false }, 'happy').priority, 'busy');
  assert.equal(occlusionVisibilityPriority({ agentStatus: 'idle', active: true }, { isFollowed: false }, 'idle').opacity, SMART_OCCLUSION_FOCUS_OPACITY);
  assert.equal(occlusionVisibilityPriority({ agentStatus: 'idle', active: false }, { isFollowed: true }, 'idle').opacity, SMART_OCCLUSION_FOCUS_OPACITY);

  // Test across Torii (736, 465), Red Bridge (1040, 492), and West Sakura Canopy (500, 445) at ALL zoom levels
  const cases = [
    { name: 'torii', x: 736, y: 465, preset: 'courtyard', expectedOcc: 'torii-arch' },
    { name: 'bridge', x: 1040, y: 492, preset: 'east', expectedOcc: 'red-bridge-railing' },
    { name: 'canopy', x: 500, y: 445, preset: 'west', expectedOcc: 'courtyard-west-sakura' },
  ];

  for (const zoom of ZOOM_LEVELS) {
    stage.setZoom(zoom);
    for (const c of cases) {
      stage.setPreset(c.preset);
      const cam = stage.camera;
      const scr = stage.mapToScreen(c.x, c.y, cam);
      const behindPos = { key: 'w-busy', x: c.x, y: c.y, screenX: scr.x, screenY: scr.y, visible: true, isFollowed: false };
      const idlePos = { key: 'w-idle', x: c.x, y: c.y, screenX: scr.x, screenY: scr.y, visible: true, isFollowed: false };
      const frontScr = stage.mapToScreen(c.x, 560, cam);
      const frontPos = { key: 'w-front', x: c.x, y: 560, screenX: frontScr.x, screenY: frontScr.y, visible: true, isFollowed: false };

      const hit = detectActorOcclusion(behindPos, stage.spriteSize, 3, cam, { verifiedIds });
      assert.equal(hit.occluded, true, `${c.name} should detect occlusion at zoom=${zoom}`);
      assert.ok(hit.occluderIds.includes(c.expectedOcc), `${c.name} should hit ${c.expectedOcc} at zoom=${zoom}`);

      const workers = new Map([
        ['w-busy', { agentStatus: 'working', active: false, character: { id: 'thunder' } }],
        ['w-idle', { agentStatus: 'idle', active: false, character: { id: 'sakura' } }],
        ['w-front', { agentStatus: 'working', active: true, character: { id: 'golden' } }],
      ]);
      const plan = planSmartOcclusionVisibility([behindPos, idlePos, frontPos], workers, cam, {
        spriteSize: stage.spriteSize,
        footOffsetFor: () => 3,
        animationStateFor: k => (k === 'w-idle' ? 'idle' : 'work'),
        verifiedIds,
      });

      assert.equal(plan.has('w-busy'), true, `working actor behind ${c.name} gets visibility pass at zoom=${zoom}`);
      assert.equal(plan.has('w-idle'), false, `unfocused idle actor behind ${c.name} keeps full 2.5D occlusion at zoom=${zoom}`);
      assert.equal(plan.has('w-front'), false, `actor in front of ${c.name} needs no visibility pass at zoom=${zoom}`);
    }
  }

  // Restoration check: when worker finishes working and returns to unfocused Idle, overlay disappears immediately
  stage.setZoom(1.0);
  stage.setPreset('courtyard');
  const cam = stage.camera;
  const s = stage.mapToScreen(736, 465, cam);
  const actor = { key: 'w-restore', x: 736, y: 465, screenX: s.x, screenY: s.y, visible: true, isFollowed: false };
  const busyPlan = planSmartOcclusionVisibility([actor], new Map([['w-restore', { agentStatus: 'working', active: false }]]), cam, {
    spriteSize: stage.spriteSize, verifiedIds, animationStateFor: () => 'work',
  });
  assert.equal(busyPlan.has('w-restore'), true);
  const restoredPlan = planSmartOcclusionVisibility([actor], new Map([['w-restore', { agentStatus: 'idle', active: false }]]), cam, {
    spriteSize: stage.spriteSize, verifiedIds, animationStateFor: () => 'idle',
  });
  assert.equal(restoredPlan.has('w-restore'), false, 'returning to idle must restore full normal occlusion');
});

test('Fix C: extended zoom presets, Fit Island scale, saved zoom restoration, transform invariance, and low-zoom label density', () => {
  assert.deepEqual([...ZOOM_LEVELS], [0.5, 0.65, 0.85, 1.0, 1.2, 1.5]);
  assert.equal(DEFAULT_ZOOM, 1.0);
  assert.equal(MIN_ZOOM, 0.5);
  assert.equal(MAX_ZOOM, 1.5);

  // Saved zoom resolution preserves existing & extended values
  assert.equal(resolveSavedStageZoom({ readShared: k => (k === WORLD_STAGE_ZOOM_KEY ? 0.85 : undefined) }), 0.85);
  assert.equal(resolveSavedStageZoom({ readShared: k => (k === WORLD_STAGE_ZOOM_KEY ? 0.5 : undefined) }), 0.5);
  assert.equal(resolveSavedStageZoom({ readShared: k => (k === WORLD_STAGE_ZOOM_KEY ? 1.5 : undefined) }), 1.5);
  assert.equal(resolveSavedStageZoom({ readShared: k => (k === WORLD_STAGE_ZOOM_KEY ? 0.39 : undefined) }), 0.39);
  assert.equal(resolveSavedStageZoom({ readShared: () => 'invalid' }), undefined);

  // Fit Island across all 5 sidebar widths and short/tall heights: full map fits, centered, zero stretch, distinct from Overview
  for (const sidebarW of [268, 320, 350, 395, 450]) {
    const vw = sidebarW - 14;
    for (const vh of [240, 348, 560]) {
      const fitZ = computeFitIslandZoom({ viewWidth: vw, viewHeight: vh });
      assert.ok(fitZ >= MIN_FIT_ZOOM && fitZ <= MAX_ZOOM, `fitZ=${fitZ} out of bounds`);
      const stage = new WorldStageController({ width: vw, height: vh, mode: 'follow' });
      stage.sync({ space: 'sp1', keys: ['a', 'b', 'c'], width: vw, height: vh });
      const canonBefore = stage.position('a');
      const beforeCoords = { x: canonBefore.x, y: canonBefore.y };

      assert.equal(stage.fitIsland(), true);
      assert.equal(stage.mode, 'explore', 'Fit Island keeps Explore mode (distinct from Overview)');
      assert.equal(stage.cam.fitActive, true);
      const cam = stage.camera;
      assert.ok(cam.mapW <= vw + 1, `Fit mapW ${cam.mapW} must fit viewWidth ${vw}`);
      assert.ok(cam.mapH <= vh + 1, `Fit mapH ${cam.mapH} must fit viewHeight ${vh}`);
      assert.ok(Math.abs(cam.mapW / cam.mapH - 1.5) < 0.03, 'Fit Island must never stretch 3:2 artwork');
      assert.equal(cam.offsetX, Math.round((vw - cam.mapW) / 2), 'Fit Island centers X');
      assert.equal(cam.offsetY, Math.round((vh - cam.mapH) / 2), 'Fit Island centers Y');
      // Canonical coordinates strictly invariant under Fit Island & zoom
      assert.deepEqual({ x: stage.position('a').x, y: stage.position('a').y }, beforeCoords);
    }
  }

  // Toolbar responsive layout places Fit in row 1 at >=365px and row 2 on narrow widths
  assert.equal(computeCameraToolbarLayout(381, 'explore', false).fitInPrimaryRow, true);
  assert.equal(computeCameraToolbarLayout(254, 'explore', true).fitInPrimaryRow, false);

  // Low-zoom decorative label density: busy/focused stay full, clustered idle labels degrade or gracefully omit on overlap
  const denseProj = [
    { key: 'busy', screenX: 160, screenY: 200, visible: true, isFollowed: false },
    { key: 'idle1', screenX: 162, screenY: 204, visible: true, isFollowed: false },
    { key: 'idle2', screenX: 165, screenY: 206, visible: true, isFollowed: false },
    { key: 'idleFar', screenX: 300, screenY: 320, visible: true, isFollowed: false },
  ];
  const denseWorkers = new Map([
    ['busy', { active: true, character: { name: 'Storm Weaver' }, status: { label: 'Working' } }],
    ['idle1', { active: false, character: { name: 'Sakura Mage' }, status: { label: 'Idle' } }],
    ['idle2', { active: false, character: { name: 'Luna Moon' }, status: { label: 'Idle' } }],
    ['idleFar', { active: false, character: { name: 'Nao Star' }, status: { label: 'Idle' } }],
  ]);
  const lowLabels = layoutStageLabels(denseProj, denseWorkers, { stageWidth: 381, stageHeight: 400, spriteSize: 31, zoom: 0.5 });
  assert.equal(lowLabels.get('busy')?.mode, 'full', 'busy focused label stays full at low zoom');
  assert.equal(lowLabels.get('idleFar')?.mode, 'compact', 'uncollided idle label retains its short name at low zoom');
  // Every retained label at low zoom must have zero overlap with the busy label
  for (const [k, placed] of lowLabels) {
    if (k !== 'busy') assert.equal(placed.overlapped, false, `low-zoom idle label ${k} must not overlap`);
  }
});

test('Fix D: MapPointerController discriminates click vs drag, cancels Follow without snap-back, handles cursor-centered wheel zoom, and cleans up', () => {
  const ptr = new MapPointerController();
  const stage = new WorldStageController({ width: 381, height: 560 });
  stage.sync({ space: 'sp1', keys: ['solo'], width: 381, height: 560, savedPreference: undefined });
  assert.equal(stage.mode, 'follow');
  assert.equal(stage.followedKey, 'solo');

  // Small sub-threshold jitter (< 4 px) must NOT start drag or cancel Follow
  assert.equal(ptr.beginDrag(200, 300, { mode: stage.mode }), true);
  assert.equal(ptr.moveDrag(202, 301, { pressedButton: 'left', scale: stage.camera.scale }), null);
  assert.equal(ptr.isDragging(), false);
  assert.equal(stage.mode, 'follow', 'sub-threshold click must not cancel Follow');
  assert.deepEqual(ptr.endDrag(), { wasDragging: false });

  // Dragging past threshold pans camera, cancels Follow -> Explore, and stays put without snap-back
  assert.equal(ptr.beginDrag(200, 300, { mode: stage.mode }), true);
  const move1 = ptr.moveDrag(260, 330, { pressedButton: 'left', scale: stage.camera.scale });
  assert.ok(move1 && move1.dragging && move1.started);
  assert.ok(move1.dxMap < 0 && move1.dyMap < 0, 'dragging pointer right/down pans camera west/north');
  const startFocusX = stage.camera.focusX;
  stage.panBy(move1.dxMap, move1.dyMap);
  assert.equal(stage.mode, 'explore', 'manual drag must cancel Follow');
  assert.equal(stage.followedKey, null);
  assert.ok(stage.camera.focusX < startFocusX);
  const afterDragX = stage.camera.focusX;
  stage.tickCamera(50);
  assert.equal(stage.camera.focusX, afterDragX, 'no snap-back after drag');
  assert.deepEqual(ptr.endDrag(), { wasDragging: true });
  assert.equal(ptr.isActive(), false);

  // Overview ignores drag start cleanly
  assert.equal(ptr.beginDrag(100, 100, { mode: 'overview' }), false);

  // Non-left button release cancels drag safely
  assert.equal(ptr.beginDrag(100, 100, { mode: 'explore' }), true);
  assert.deepEqual(ptr.moveDrag(150, 150, { pressedButton: 'right', scale: 1 }), { cancelled: true, dragging: false });
  assert.equal(ptr.isActive(), false);

  // Wheel zoom: discrete line notch & pixel accumulation + cursor-centered anchor
  assert.equal(ptr.handleWheel({ deltaLinesY: 1, now: 1000 }), +1);
  assert.equal(ptr.handleWheel({ deltaLinesY: 1, now: 1020 }), 0, 'cooldown prevents runaway double-step');
  assert.equal(ptr.handleWheel({ deltaLinesY: -1, now: 1200 }), -1);
  assert.equal(ptr.handleWheel({ deltaY: 10, now: 1400 }), 0, 'small trackpad delta accumulates');
  assert.equal(ptr.handleWheel({ deltaY: 16, now: 1420 }), +1, 'crossing threshold steps once');

  // Cursor-centered zoom keeps canonical map coordinate under cursor steady
  stage.setPreset('courtyard');
  stage.setZoom(1.0);
  const cursor = { x: 110, y: 180 };
  const mapBefore = stage.screenToMap(cursor.x, cursor.y);
  stage.zoomIn({ cursorLocal: cursor });
  assert.equal(stage.zoom, 1.2);
  const mapAfter = stage.screenToMap(cursor.x, cursor.y);
  assert.ok(Math.abs(mapAfter.x - mapBefore.x) <= 6, `cursor X anchor drifted: ${mapBefore.x} -> ${mapAfter.x}`);
  assert.ok(Math.abs(mapAfter.y - mapBefore.y) <= 6, `cursor Y anchor drifted: ${mapBefore.y} -> ${mapAfter.y}`);

  // Cancel cleans up active drag & wheel accumulator unconditionally (e.g. view switch)
  ptr.beginDrag(50, 50, { mode: 'explore' });
  ptr.cancel();
  assert.equal(ptr.isActive(), false);
  assert.equal(ptr.isDragging(), false);
});

test('Fix E: pixel-mine layout enables native window_drag on brand and tabs blocks while keeping titlebar none', () => {
  const layout = JSON.parse(fs.readFileSync(path.join(REPO, 'layouts/pixel-mine.json'), 'utf8'));
  assert.equal(layout.titlebar, 'none');
  const findNode = (node, id) => {
    if (node?.id === id) return node;
    for (const c of node?.children ?? []) {
      const hit = findNode(c, id);
      if (hit) return hit;
    }
    return null;
  };
  assert.equal(findNode(layout, 'brand')?.window_drag, true, 'brand block must enable window_drag');
  assert.equal(findNode(layout, 'tabs')?.window_drag, true, 'tabs block must enable window_drag');
});

test('World canvas uses verified Herdr 0.1.18 pointer/window events and ends a pan when the pointer leaves', () => {
  const sceneSrc = fs.readFileSync(path.join(REPO, 'mods/pixel-mine/scene.js'), 'utf8');
  const canvas = sceneSrc.slice(sceneSrc.indexOf("id('pixel-mine-stage-canvas')"));
  assert.match(canvas, /\.on_window_mouse_move\(/);
  assert.match(canvas, /\.on_window_mouse_up\('left'/);
  assert.match(canvas, /\.on_mouse_move\(/);
  assert.match(canvas, /\.on_mouse_up\('left'/);
  assert.match(canvas, /\.on_hover\(\(hovered, cx\) => \{\s*if \(!hovered\) onStageMouseUp\(/);
});

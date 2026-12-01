import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

import {
  BASE_MAP_HEIGHT,
  BASE_MAP_WIDTH,
  DOCK_BOARDING_ANCHORS,
  EXPANDED_WORLD_ASSETS,
  EXPANDED_WORLD_HEIGHT,
  EXPANDED_WORLD_WIDTH,
  FERRY_BOAT_SPEC,
  FERRY_ROUTE_WAYPOINTS,
  HIDEOUT_INTERACTION_ANCHORS,
  HIDEOUT_OBSTACLES,
  HIDEOUT_WALKABLE_REGIONS,
  HIDEOUT_WAYPOINTS,
  MAIN_DOCK_WATER_PATCH,
  OCEAN_SEAM_BLEND_BANDS,
  QUIET_HIDEOUT_PLACEMENT,
  SHORE_EXIT_ANCHORS,
  classifyTerrain,
  findExpandedRoute,
  isExpandedPointWalkable,
  isExpandedWorldReady,
  islandAt,
  validExpandedAssetPng,
  validateFerryRouteClearance,
} from '../mods/pixel-mine/world-terrain.js';
import { MAP_HEIGHT, MAP_WIDTH, isPointWalkable } from '../mods/pixel-mine/world-navigation.js';
import { IslandCamera, ZOOM_LEVELS, computeCameraTransform, computeFitIslandZoom } from '../mods/pixel-mine/world-camera.js';
import { WorldStageController } from '../mods/pixel-mine/world-stage.js';
import { WorldMotion2D } from '../mods/pixel-mine/world-motion-2d.js';
import { findSafeLandDrop } from '../mods/pixel-mine/world-pickup.js';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const APPROVED_DIGESTS = {
  'mods/pixel-mine/art/experimental/quiet-hideout-island.png': '371F6360D0E9AC8AF9FE5FC97AF015EE965708082D284567D0B92AF5A8B4AEED',
  'mods/pixel-mine/art/experimental/ferry-boat.png': '3265B5291ECD4D16ABFA710B666F596F68794E2E6AB970040196E4360034AAA0',
  'mods/pixel-mine/art/experimental/main-dock-water-patch.png': 'CB806332BAB276E4DA509FC0DCD116C578730499694DCEF7D6E8BDE3B2EAB823',
};

test('23E.2: approved expanded world PNGs exist with exact owner-approved SHA-256 digests and valid RGBA headers', () => {
  assert.equal(BASE_MAP_WIDTH, 1536);
  assert.equal(BASE_MAP_HEIGHT, 1024);
  assert.equal(EXPANDED_WORLD_WIDTH, 1536);
  assert.equal(EXPANDED_WORLD_HEIGHT, 1568);
  assert.equal(QUIET_HIDEOUT_PLACEMENT.x, 928);
  assert.equal(QUIET_HIDEOUT_PLACEMENT.y, 1168);
  assert.equal(MAIN_DOCK_WATER_PATCH.x, 324);
  assert.equal(MAIN_DOCK_WATER_PATCH.y, 838);

  const verified = new Set();
  for (const spec of EXPANDED_WORLD_ASSETS) {
    const abs = path.join(REPO, spec.asset);
    const buf = fs.readFileSync(abs);
    const sha = crypto.createHash('sha256').update(buf).digest('hex').toUpperCase();
    assert.equal(sha, APPROVED_DIGESTS[spec.asset], `SHA-256 mismatch for ${spec.asset}`);
    assert.equal(validExpandedAssetPng(buf, spec), true, `PNG IHDR check failed for ${spec.asset}`);
    verified.add(spec.id);
  }
  assert.equal(isExpandedWorldReady(verified), true);
  assert.equal(isExpandedWorldReady(new Set(['quiet-hideout-island'])), false, 'Incomplete set must trigger legacy fallback');
});

test('23E.2: terrain classification enforces bridge/dock > land/shore > water precedence and blocks obstacles & cross-island walking', () => {
  // Bridge over water takes precedence over water
  const bridge = classifyTerrain(1040, 492);
  assert.equal(bridge.kind, 'bridge');
  assert.equal(bridge.walkable, true);
  assert.equal(bridge.island, 'main-island');

  // Both docks take precedence over water
  const mainDock = classifyTerrain(716, 836);
  assert.equal(mainDock.kind, 'dock');
  assert.equal(mainDock.walkable, true);
  assert.equal(mainDock.island, 'main-island');

  const hideoutDock = classifyTerrain(992, 1382);
  assert.equal(hideoutDock.kind, 'dock');
  assert.equal(hideoutDock.walkable, true);
  assert.equal(hideoutDock.island, 'quiet-hideout');

  // Quiet Hideout garden & shelter are walkable; obstacles block land walking
  assert.equal(classifyTerrain(1160, 1404).walkable, true);
  assert.equal(classifyTerrain(1300, 1362).walkable, true);
  assert.equal(classifyTerrain(1160, 1326).kind, 'obstacle');
  assert.equal(classifyTerrain(1160, 1326).walkable, false);

  // Open sea & koi pond are water (swimmable, not walkable); sky above horizon is non-navigable
  const sea = classifyTerrain(684, 1316);
  assert.equal(sea.kind, 'water');
  assert.equal(sea.walkable, false);
  assert.equal(sea.swimmable, true);
  assert.equal(classifyTerrain(1100, 620).kind, 'water');
  assert.equal(classifyTerrain(736, 80).kind, 'sky');
  assert.equal(classifyTerrain(-10, 500).kind, 'out-of-bounds');
  assert.equal(classifyTerrain(500, 1600).kind, 'out-of-bounds');

  // Disconnected island reachability: intra-island works, cross-island land routing is rejected!
  const intraHideout = findExpandedRoute({ x: 992, y: 1382 }, { x: 1300, y: 1362 });
  assert.equal(intraHideout.valid, true);
  const crossIsland = findExpandedRoute({ x: 716, y: 836 }, { x: 992, y: 1382 });
  assert.equal(crossIsland.valid, false);
  assert.equal(crossIsland.reason, 'disconnected-island-water-barrier');

  // Original main-island navigation preserved 100%
  assert.equal(isPointWalkable(736, 548), true);
  assert.equal(islandAt(736, 548), 'main-island');
  assert.equal(islandAt(1160, 1404), 'quiet-hideout');
});

test('23E.2: dock boarding anchors, shore exits, hideout interaction anchors, and ferry hull clearance validate cleanly', () => {
  assert.equal(isExpandedPointWalkable(DOCK_BOARDING_ANCHORS.main.x, DOCK_BOARDING_ANCHORS.main.y), true);
  assert.equal(isExpandedPointWalkable(DOCK_BOARDING_ANCHORS.hideout.x, DOCK_BOARDING_ANCHORS.hideout.y), true);
  for (const s of SHORE_EXIT_ANCHORS) {
    assert.equal(isExpandedPointWalkable(s.x, s.y), true, `Shore anchor ${s.id} must be walkable`);
  }
  for (const a of HIDEOUT_INTERACTION_ANCHORS) {
    assert.equal(isExpandedPointWalkable(a.x, a.y), true, `Hideout anchor ${a.id} must be walkable`);
  }
  const ferryCheck = validateFerryRouteClearance(FERRY_ROUTE_WAYPOINTS);
  assert.equal(ferryCheck.ok, true, `Ferry clearance failed: ${JSON.stringify(ferryCheck.issues)}`);
  assert.equal(OCEAN_SEAM_BLEND_BANDS.length, 5);
});

test('23E.2: expanded camera preserves 0% main-island shrinkage across Fit and all zoom presets, and reaches Quiet Hideout via Pan/Follow/Locate', () => {
  for (const [vw, vh] of [[350, 520], [395, 560], [450, 600], [600, 720]]) {
    // Compare explicit zoom presets (50..150%) between 1536x1024 and 1536x1568 -> identical scale!
    for (const z of ZOOM_LEVELS) {
      const baseT = computeCameraTransform({ viewWidth: vw, viewHeight: vh, mapWidth: MAP_WIDTH, mapHeight: MAP_HEIGHT, zoom: z });
      const expT = computeCameraTransform({ viewWidth: vw, viewHeight: vh, mapWidth: EXPANDED_WORLD_WIDTH, mapHeight: EXPANDED_WORLD_HEIGHT, zoom: z });
      assert.equal(expT.scale, baseT.scale, `Scale drifted at ${vw}x${vh} zoom ${z}`);
    }

    // Fit Island fits the full 1536x1568 world without clipping either axis
    const fitZ = computeFitIslandZoom({ viewWidth: vw, viewHeight: vh, mapWidth: EXPANDED_WORLD_WIDTH, mapHeight: EXPANDED_WORLD_HEIGHT });
    const fitT = computeCameraTransform({ viewWidth: vw, viewHeight: vh, mapWidth: EXPANDED_WORLD_WIDTH, mapHeight: EXPANDED_WORLD_HEIGHT, zoom: fitZ });
    assert.ok(fitT.mapW <= vw + 2 && fitT.mapH <= vh + 2, `Fit overflowed ${vw}x${vh}: ${fitT.mapW}x${fitT.mapH}`);
  }

  // Locate & Follow a disposable actor placed on Quiet Hideout Island
  const stage = new WorldStageController({ width: 395, height: 560, mode: 'explore', zoom: 1.0 });
  stage.setWorldBounds(EXPANDED_WORLD_WIDTH, EXPANDED_WORLD_HEIGHT);
  const motion = new WorldMotion2D();
  motion.sync({ space: 's1', workers: [{ key: '["p1","t1"]', status: 'idle', animation: 'idle' }], visible: true, now: 1000 });
  motion.beginHeld('["p1","t1"]', 1000);
  motion.dropHeld('["p1","t1"]', { x: 1180, y: 1404 }, 1100);
  stage.sync({ space: 's1', keys: ['["p1","t1"]'], width: 395, height: 560, motion });

  assert.equal(stage.locateActor('["p1","t1"]', { follow: true }), true);
  assert.equal(stage.mode, 'follow');
  const proj = stage.projected();
  assert.equal(proj[0].visible, true, 'Actor on Quiet Hideout must be visible after Locate/Follow');
  assert.ok(stage.focusY > 1100, `Camera must pan down to Quiet Hideout, got focusY=${stage.focusY}`);
});

test('23E.2: safe land drop reaches Quiet Hideout Island and marks water drops for 23F without stranding', () => {
  const origin = { x: 736, y: 548, region: 'torii-courtyard' };
  const hideoutDrop = findSafeLandDrop(1180, 1404, origin, null, null, { expanded: true });
  assert.equal(hideoutDrop.fallback, false);
  assert.equal(hideoutDrop.island, 'quiet-hideout');
  assert.equal(hideoutDrop.region, 'hideout-garden');

  const waterDrop = findSafeLandDrop(684, 1316, origin, null, null, { expanded: true });
  assert.equal(waterDrop.waterCandidate, true);
  assert.equal(waterDrop.fallback, true);
  assert.equal(isExpandedPointWalkable(waterDrop.x, waterDrop.y), true);
});

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  WorldActivityController,
  reconcileEventWindow,
} from '../mods/pixel-mine/world-activities.js';
import { WorldSocialController } from '../mods/pixel-mine/world-social.js';
import { loadWalkAssets, walkSpec } from '../mods/pixel-mine/world-walk.js';
import { PACK_SHEET } from '../mods/pixel-mine/character-pack.js';
import { ISLAND_OCCLUDERS } from '../mods/pixel-mine/world-depth.js';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const SEVEN_IDS = ['thunder', 'golden', 'amber', 'lavender', 'sakura', 'nao-star', 'luna-moon'];
import {
  CAMERA_EXPANDED_HEIGHT,
  CAMERA_ROW_HEIGHT,
  COMPACT_SHELF_HEIGHT,
  computeCameraToolbarLayout,
  computeCompactSpacesHeight,
  computeHeaderLayout,
  computeStageDimensions,
  isCompactShelfEnabled,
  layoutStageLabels,
} from '../mods/pixel-mine/world-ui-layout.js';
import { WorldStageController } from '../mods/pixel-mine/world-stage.js';
import { MAX_TICK_ELAPSED_MS, WorldMotion2D } from '../mods/pixel-mine/world-motion-2d.js';
import { isPointWalkable } from '../mods/pixel-mine/world-navigation.js';

test('Task 18A: reconcileEventWindow separates carry-in, started-in-window cohort, and censored carry-out with exact conservation', () => {
  const log = [
    // Carry-in event (started before window, completed inside window)
    { id: 'activity-1', kind: 'solo', startedAt: 5000, arrivedAt: 8000, endedAt: 14000, outcome: 'completed', cancelReason: null },
    // Cohort events started inside [10000, 195000]
    { id: 'activity-2', kind: 'solo', startedAt: 35000, arrivedAt: 37000, endedAt: 42000, outcome: 'completed', cancelReason: null },
    { id: 'activity-3', kind: 'solo', startedAt: 75000, arrivedAt: 78000, endedAt: 84000, outcome: 'completed', cancelReason: null },
    { id: 'activity-4', kind: 'solo', startedAt: 115000, arrivedAt: 119000, endedAt: 125000, outcome: 'completed', cancelReason: null },
    { id: 'activity-5', kind: 'solo', startedAt: 155000, arrivedAt: null, endedAt: 157000, outcome: 'cancelled', cancelReason: 'approach-simultaneous-crossing' },
    // Carry-out / censored (started inside window, still active at windowEndMs)
    { id: 'activity-6', kind: 'solo', startedAt: 192000, arrivedAt: 194000, endedAt: 198000, outcome: 'completed', cancelReason: null },
  ];

  const rec = reconcileEventWindow(log, 10000, 195000);
  assert.equal(rec.conservationOk, true);
  assert.equal(rec.carryInCount, 1);
  assert.deepEqual(rec.carryInIds, ['activity-1']);
  assert.equal(rec.carryInCompletedInWindow, 1);
  assert.equal(rec.startedInWindowCount, 5);
  assert.equal(rec.cohortCompleted, 3);
  assert.equal(rec.cohortCancelled, 1);
  assert.equal(rec.cohortCensored, 1);
  assert.equal(rec.resolvedCohortCompletionRatePct, 75.0);
  assert.equal(rec.cohortCompletionRatePct, 60.0);
  assert.equal(rec.windowResolvedCompleted, 4); // activity-1 + activity-2,3,4
  assert.equal(rec.windowResolvedCancelled, 1); // activity-5
});

test('Task 18B: header layout stays single-line and keeps all controls accessible from 268px to 450px', () => {
  const rail = computeHeaderLayout(120);
  assert.equal(rail.mode, 'rail');
  assert.equal(rail.showTitle, false);

  const narrow = computeHeaderLayout(268);
  assert.equal(narrow.mode, 'compact');
  assert.equal(narrow.showTitle, true);
  assert.equal(narrow.showSubtitle, false);
  assert.equal(narrow.themeLabel, 'Theme');
  assert.equal(narrow.effectsLabel, 'FX');
  // Estimated non-title width must leave >= 90px for one-line "Pixel Mine" at 268px
  const chromeW = narrow.padX * 2 + narrow.logoSize + narrow.gap * 4 + 44 + 28 + narrow.settingsSize;
  assert.ok(268 - chromeW >= 95, `268px header leaves only ${268 - chromeW}px for title`);

  const mid = computeHeaderLayout(320);
  assert.equal(mid.mode, 'medium');
  assert.equal(mid.effectsLabel, 'Effects');
  assert.equal(mid.showSubtitle, false);

  const wide = computeHeaderLayout(395);
  assert.equal(wide.mode, 'full');
  assert.equal(wide.showSubtitle, true);
  assert.equal(wide.effectsLabel, 'Effects');
});

test('Task 18B: compact Spaces height stays bounded within [84, 156] and never shrinks below minPx', () => {
  assert.equal(computeCompactSpacesHeight(0), 84);
  assert.equal(computeCompactSpacesHeight(1), 84);
  assert.equal(computeCompactSpacesHeight(2), 103);
  assert.equal(computeCompactSpacesHeight(3), 133);
  assert.equal(computeCompactSpacesHeight(8), 156);
});

test('Task 18B: camera toolbar collapses to 1 row by default and expands to at most 2 rows', () => {
  const col395 = computeCameraToolbarLayout(377, 'explore', false);
  assert.equal(col395.rows, 1);
  assert.equal(col395.height, CAMERA_ROW_HEIGHT);
  assert.equal(col395.compact, false);

  const exp395 = computeCameraToolbarLayout(377, 'explore', true);
  assert.equal(exp395.rows, 2);
  assert.equal(exp395.height, CAMERA_EXPANDED_HEIGHT);

  const ov = computeCameraToolbarLayout(377, 'overview', true);
  assert.equal(ov.rows, 1);
  assert.equal(ov.showSecondary, false);

  const col268 = computeCameraToolbarLayout(250, 'explore', false);
  assert.equal(col268.compact, true);
  assert.equal(col268.narrow, true);
  assert.equal(col268.rows, 1);
});

test('Task 18B: stage dimensions reclaim measured container height (+>=15% Explore area at 395px) and size Overview sensibly', () => {
  // Reference 17B stage area at 395px was 377 x 376 = 141,752 px^2
  const refArea17B = 377 * 376;
  const exploreMeasured = computeStageDimensions({
    measuredBox: { width: 377, height: 556 },
    fallbackWidth: 395,
    spacesH: 184,
    toolbarH: CAMERA_ROW_HEIGHT,
    shelfH: COMPACT_SHELF_HEIGHT,
    mode: 'explore',
  });
  assert.equal(exploreMeasured.measured, true);
  assert.equal(exploreMeasured.width, 377);
  assert.equal(exploreMeasured.height, 556);
  const gainPct = ((exploreMeasured.width * exploreMeasured.height) - refArea17B) / refArea17B * 100;
  assert.ok(gainPct >= 15, `Expected >=15% Explore area gain, got ${gainPct.toFixed(1)}%`);

  // Overview avoids massive empty vertical letterbox bars on tall windows while keeping 3:2 aspect fit
  const overviewMeasured = computeStageDimensions({
    measuredBox: { width: 377, height: 556 },
    fallbackWidth: 395,
    mode: 'overview',
  });
  assert.equal(overviewMeasured.width, 377);
  assert.ok(overviewMeasured.height <= 280 && overviewMeasured.height >= 250, `Overview height ${overviewMeasured.height}`);

  // Short window clamps safely
  const shortWin = computeStageDimensions({
    measuredBox: { width: 377, height: 220 },
    fallbackWidth: 395,
    mode: 'explore',
  });
  assert.equal(shortWin.height, 220);
});

test('Task 18B: compact shelf preference defaults true in experimental stage, false in legacy World, and honors saved flag', () => {
  assert.equal(isCompactShelfEnabled({ experimentalStage: true }), true);
  assert.equal(isCompactShelfEnabled({ experimentalStage: false }), false);
  assert.equal(isCompactShelfEnabled({ experimentalStage: true, readShared: () => false }), false);
  assert.equal(isCompactShelfEnabled({ experimentalStage: false, readShared: () => true }), true);
});

test('Task 18B: deterministic nameplate layout clamps edge labels, resolves overlaps, prioritizes busy/focused, and preserves canonical coords', () => {
  const stage = new WorldStageController({ width: 377, height: 500, mode: 'explore' });
  const projected = [
    // Near left edge (would clip "ender" previously)
    { key: 'w-lav', x: 350, y: 500, screenX: 10, screenY: 220, visible: true, isFollowed: false },
    // Near right edge focused working worker (would clip "Luna Mo" previously)
    { key: 'w-luna', x: 1100, y: 500, screenX: 368, screenY: 220, visible: true, isFollowed: false },
    // Two idle workers right next to a busy working worker at center
    { key: 'w-work', x: 736, y: 520, screenX: 188, screenY: 260, visible: true, isFollowed: false },
    { key: 'w-idle1', x: 740, y: 522, screenX: 192, screenY: 264, visible: true, isFollowed: false },
    { key: 'w-idle2', x: 732, y: 524, screenX: 184, screenY: 266, visible: true, isFollowed: false },
  ];
  const workers = new Map([
    ['w-lav', { character: { name: 'Lavender Hacker' }, status: { label: 'Idle' }, active: false }],
    ['w-luna', { character: { name: 'Luna Moon' }, status: { label: 'Working' }, active: true }],
    ['w-work', { character: { name: 'Storm Weaver' }, status: { label: 'Blocked' }, active: false }],
    ['w-idle1', { character: { name: 'Sakura Mage' }, status: { label: 'Idle' }, active: false }],
    ['w-idle2', { character: { name: 'Amber Swordplay' }, status: { label: 'Idle' }, active: false }],
  ]);
  const snapBefore = projected.map(p => ({ x: p.x, y: p.y, screenX: p.screenX, screenY: p.screenY }));
  const placed = layoutStageLabels(projected, workers, {
    stageWidth: stage.width,
    stageHeight: stage.height,
    spriteSize: 62,
    tileW: stage.tileWidth(),
    occupiedRects: [{ x: 170, y: 185, w: 38, h: 33 }],
  });

  // Canonical and projected actor positions must NEVER be mutated
  assert.deepEqual(projected.map(p => ({ x: p.x, y: p.y, screenX: p.screenX, screenY: p.screenY })), snapBefore);

  // Every label must be clamped strictly within [4, stageWidth - 4] x [4, stageHeight - 4]
  for (const [, p] of placed) {
    assert.ok(p.left >= 4 && p.left + p.width <= stage.width - 4, `X out of bounds for ${p.key}: ${p.left}..${p.left + p.width}`);
    assert.ok(p.top >= 4 && p.top + p.height <= stage.height - 4, `Y out of bounds for ${p.key}: ${p.top}..${p.top + p.height}`);
  }

  // Focused + Busy labels stay 'full' mode and never overlap each other
  const luna = placed.get('w-luna');
  const work = placed.get('w-work');
  const idle1 = placed.get('w-idle1');
  const idle2 = placed.get('w-idle2');
  assert.equal(luna.mode, 'full');
  assert.equal(work.mode, 'warning');
  // Idle neighbors must not overlap the Blocked worker's full nameplate
  const intersects = (a, b) => !(a.left + a.width <= b.left || b.left + b.width <= a.left || a.top + a.height <= b.top || b.top + b.height <= a.top);
  assert.equal(intersects(work, idle1), false, 'Idle1 should not overlap Blocked worker label');
  assert.equal(intersects(work, idle2), false, 'Idle2 should not overlap Blocked worker label');
  // Deterministic replay produces identical placement
  const placed2 = layoutStageLabels(projected, workers, {
    stageWidth: stage.width,
    stageHeight: stage.height,
    spriteSize: 62,
    tileW: stage.tileWidth(),
    occupiedRects: [{ x: 170, y: 185, w: 38, h: 33 }],
  });
  assert.deepEqual([...placed.entries()], [...placed2.entries()]);
});

test('Task 18C: long sleep/hitch tick is bounded by MAX_TICK_ELAPSED_MS and cameraTelemetry exposes exact logical stage size', () => {
  let s = 42;
  const rng = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 0x100000000; };
  const motion = new WorldMotion2D({ rng });
  const workers = Array.from({ length: 7 }, (_, i) => ({
    key: `w${i}`, status: 'idle', animation: 'idle',
  }));
  motion.sync({ space: 'sp1', workers, visible: true, now: 0 });
  // Simulate a 12-minute sleep/hitch (720,000 ms) in a single tick call
  const t0 = Date.now();
  motion.tick(720000, 720000);
  const elapsedWall = Date.now() - t0;
  assert.ok(elapsedWall < 500, `Bounded long-pause tick took ${elapsedWall}ms (expected < 500ms)`);
  const tel = motion.telemetry();
  assert.equal(tel.invalidStepsRejected, 0);
  // Bounded by MAX_TICK_ELAPSED_MS (<= 2000ms -> <= 200 map units per mover, far below 12-minute runaway)
  assert.ok(tel.totalCanonicalDistance <= 1200, `Distance ${tel.totalCanonicalDistance} should stay bounded by MAX_TICK_ELAPSED_MS=${MAX_TICK_ELAPSED_MS}`);
  for (const a of tel.actors) {
    assert.equal(isPointWalkable(a.x, a.y), true, `Actor ${a.key} left walkable ground after long pause`);
  }

  const stage = new WorldStageController({ width: 377, height: 612, mode: 'explore' });
  const camTel = stage.cameraTelemetry();
  assert.equal(camTel.width, 377);
  assert.equal(camTel.height, 612);

  // Saved explicit Follow preference persists across fresh Space / restart (even when Space boots with 0 workers first)
  const restored = new WorldStageController({ width: 377, height: 560, mode: 'explore' });
  restored.sync({ space: 'sp-restored', keys: [], width: 377, height: 560, savedPreference: 'follow' });
  restored.sync({ space: 'sp-restored', keys: ['a', 'b', 'c'], width: 377, height: 560, savedPreference: 'follow' });
  assert.equal(restored.mode, 'follow');
  assert.equal(restored.followedKey, 'a');
});

test('Task 19A: theme fallback suspends Island controllers unconditionally and return to Sakura Night never replays stale routes', () => {
  let s = 101;
  const rng = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 0x100000000; };
  const motion = new WorldMotion2D({ rng });
  const social = new WorldSocialController({ enabled: true, rng, now: 0 });
  const activities = new WorldActivityController({ enabled: true, rng, now: 0 });
  const workers = Array.from({ length: 7 }, (_, i) => ({
    key: `w${i}`, status: 'idle', animation: 'idle', walk: walkSpec(SEVEN_IDS[i]),
  }));

  let now = 0;
  motion.sync({ space: 'sp1', workers, visible: true, now });
  social.sync({ space: 'sp1', workers, motion, activities, visible: true, enabled: true, now });
  activities.sync({ space: 'sp1', workers, motion, social, visible: true, enabled: true, now });

  // Advance until movers and routes/reservations are active
  for (let i = 0; i < 120; i++) {
    now += 50;
    motion.tick(50, now);
    social.tick(now, motion, activities);
    activities.tick(now, motion, social);
  }
  assert.ok(motion.activeMoverCount() > 0, 'expected active movers before theme fallback');

  // Simulate non-Sakura theme fallback even if visible was already flipped false first
  motion.setVisible(false);
  activities.cancelAll('theme-fallback', now, motion, { interrupted: false, social });
  activities.visible = false;
  social.cancelActive('theme-fallback', now, motion, { interrupted: false });
  social.visible = false;
  motion.suspend(now);

  assert.equal(motion.visible, false);
  assert.equal(motion.activeMoverCount(), 0);
  assert.equal(motion.reservations.size, 0);
  assert.equal(motion.socialSlotReserve, 0);
  assert.equal(motion.corridors.snapshot(motion.actors).some(c => c.holder || c.waiters.length), false);
  assert.equal(social.active, null);
  assert.equal(social.pendingOpportunity, null);
  assert.equal(activities.active, null);
  assert.equal(activities.coopActive, null);
  assert.equal(activities.coopPending, null);
  for (const a of motion.actors.values()) {
    assert.equal(a.state, 'rest');
    assert.equal(a.route, null);
    assert.equal(a.reservation, null);
  }

  // Return to Sakura Night: does not replay old routes on immediate re-sync
  now += 500;
  motion.sync({ space: 'sp1', workers, visible: true, now });
  assert.equal(motion.activeMoverCount(), 0, 'must not replay stale routes immediately on return');
});

test('Task 19A: runtime asset verification confirms all 7 portrait/walk atlases, 5 occluders, zero single-frame dependencies, and safe corrupted-atlas fallback', async () => {
  // 1. chibi-sprites.js exclusively resolves atlas.png (zero single-frame PNG dependencies)
  const spritesSrc = await readFile(resolve('mods/pixel-mine/chibi-sprites.js'), 'utf8');
  assert.ok(spritesSrc.includes("sheet: 'atlas.png'"));
  assert.equal(/idle-0|mining-0|blocked-0|happy-0/.test(spritesSrc), false);
  assert.ok(PACK_SHEET.columns === 4 && PACK_SHEET.rows === 6);
  for (const id of SEVEN_IDS) {
    const atlasBuf = await readFile(resolve(`mods/pixel-mine/sprites/chibi/${id}/atlas.png`));
    assert.ok(atlasBuf.length > 1024 && atlasBuf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])));
  }
  const allLoaded = await loadWalkAssets(p => readFile(resolve(p)));
  assert.equal(allLoaded.size, 8, 'all 8 shipped walk.png atlases must validate and load');

  // 2. Missing or corrupted walk atlas falls back safely without throwing
  const loadedWithFault = await loadWalkAssets(async p => {
    if (p.includes('/thunder/walk.png')) return Buffer.from('not-a-png');
    if (p.includes('/golden/walk.png')) throw new Error('ENOENT');
    return readFile(resolve(p));
  });
  assert.equal(loadedWithFault.has('thunder'), false, 'corrupted walk atlas must be skipped');
  assert.equal(loadedWithFault.has('golden'), false, 'missing walk atlas must be skipped');
  assert.equal(loadedWithFault.size, 6, 'remaining 6 valid walk atlases must load cleanly');

  // 3. All 5 occlusion masks and legacy fallback + V3 art exist as valid PNGs
  for (const occ of ISLAND_OCCLUDERS) {
    const buf = await readFile(resolve(occ.asset));
    assert.ok(buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), `${occ.asset} PNG signature`);
  }
  for (const rel of [
    'mods/pixel-mine/art/sakura-night.png',
    'mods/pixel-mine/art/sakura-shelf.png',
    'mods/pixel-mine/art/experimental/sakura-island-v3.png',
  ]) {
    const buf = await readFile(resolve(rel));
    assert.ok(buf.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])), `${rel} PNG signature`);
  }
});

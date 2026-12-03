import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

import { computeCameraTransform, computeFitIslandZoom } from '../mods/pixel-mine/world-camera.js';
import { computeBackgroundLayout } from '../mods/pixel-mine/world-background.js';
import { WorldMotion2D } from '../mods/pixel-mine/world-motion-2d.js';
import { WorldFerryController, FERRY_WAIT_TIMEOUT_MS } from '../mods/pixel-mine/world-ferry.js';
import { WorldPickupController, PICKUP_DRAG_THRESHOLD_PX } from '../mods/pixel-mine/world-pickup.js';
import {
  DEFAULT_WORLD_LABEL_MODE,
  WORLD_LABEL_MODES,
  layoutStageLabels,
  normalizeWorldLabelMode,
  resolveWorkerProviderIdentity,
} from '../mods/pixel-mine/world-ui-layout.js';
import { WORLD_LOCATIONS, projectWorkingPixels } from '../mods/pixel-mine/world-workplaces.js';
import { EXPANDED_WORLD_HEIGHT, EXPANDED_WORLD_WIDTH, isExpandedPointWalkable, islandAt } from '../mods/pixel-mine/world-terrain.js';

const REPO = path.resolve(import.meta.dirname, '..');

test('23J.3F #1: computeBackgroundLayout adds soft vertical seam blends whenever horizontal flanks are visible and zero blends at high zoom', () => {
  const verified = new Set(['sky', 'ocean', 'horizon']);
  for (const [vw, vh] of [[360, 420], [500, 460], [600, 420]]) {
    const fitZoom = computeFitIslandZoom({ viewWidth: vw, viewHeight: vh, mapWidth: EXPANDED_WORLD_WIDTH, mapHeight: EXPANDED_WORLD_HEIGHT });
    for (const zoom of [fitZoom, 0.5]) {
      const cam = computeCameraTransform({
        viewWidth: vw,
        viewHeight: vh,
        mapWidth: EXPANDED_WORLD_WIDTH,
        mapHeight: EXPANDED_WORLD_HEIGHT,
        mode: 'explore',
        zoom,
      });
      const layout = computeBackgroundLayout(cam, { verifiedAssets: verified });
      if (layout.gaps.right > 0) {
        assert.ok(layout.seamBlends.some(s => s.side === 'right' && s.region === 'ocean'), 'right flank must include ocean seam blend');
        assert.ok(layout.seamBlends.some(s => s.side === 'right' && s.region === 'sky'), 'right flank must include sky seam blend');
      }
      if (layout.gaps.left > 0) {
        assert.ok(layout.seamBlends.some(s => s.side === 'left'), 'left flank must include seam blend');
      }
    }
  }
  const highZoomCam = computeCameraTransform({
    viewWidth: 360,
    viewHeight: 420,
    mapWidth: EXPANDED_WORLD_WIDTH,
    mapHeight: EXPANDED_WORLD_HEIGHT,
    mode: 'explore',
    zoom: 1.2,
  });
  const highLayout = computeBackgroundLayout(highZoomCam, { verifiedAssets: verified });
  assert.equal(highLayout.visible, false);
  assert.equal(highLayout.seamBlends.length, 0);
});

test('23J.3F #2: manually placed character on Quiet Hideout dispatches empty ferry from Sakura Island, boards, returns, disembarks, and resumes walking', () => {
  const motion = new WorldMotion2D({ rng: () => 0.4 });
  motion.setVisible(true);
  const ferry = new WorldFerryController({ enabled: true, reducedMotion: false, rng: () => 0.1 });
  ferry.setExpandedReady(true);

  const workers = new Map([
    ['w1', { key: 'w1', character: { id: 'thunder' }, agentStatus: 'idle', verifiedAvailable: true }],
  ]);
  motion.sync({ space: 's1', visible: true, enabled: true, keys: ['w1'], workers: [{ key: 'w1', status: 'idle', animation: 'idle', walk: { asset: 'walk.png', cols: 4, rows: 2 } }], now: 1000 });
  // Simulate manual drop onto Quiet Hideout while ferry is docked at Sakura Island ('main')
  motion.beginHeld('w1', 1000);
  motion.moveHeld('w1', 1122, 1384);
  motion.dropHeld('w1', { x: 1122, y: 1384, region: 'hideout-garden' }, 1050);
  ferry.clearCooldown('w1');
  assert.equal(islandAt(motion.position('w1').x, motion.position('w1').y, { expanded: true }), 'quiet-hideout');
  assert.equal(ferry.dockedAt, 'main');
  assert.equal(ferry.phase, 'docked');

  // Demand-driven request from Quiet Hideout dispatches empty ferry automatically
  const req = ferry.requestTravel({ actorKey: 'w1', charId: 'thunder', status: 'idle', motion, now: 1100 });
  assert.equal(req.queued, true);
  assert.equal(req.fromDock, 'hideout');
  assert.equal(req.toDock, 'main');

  let sawEmptyDispatch = false;
  let sawBoarded = false;
  let sawReturnDisembark = false;
  let t = 1100;
  for (let i = 0; i < 650; i++) {
    t += 50;
    motion.tick(t);
    ferry.sync({ spaceId: 's1', workers, motion, now: t });
    ferry.tick(t, { motion });
    if (ferry.phase === 'sailing' && ferry.targetDock === 'hideout' && ferry.passengers.length === 0) {
      sawEmptyDispatch = true;
    }
    if (ferry.isAboard('w1') && ferry.targetDock === 'main') {
      sawBoarded = true;
    }
    if (sawBoarded && !ferry.isAboard('w1') && ferry.dockedAt === 'main' && ferry.phase === 'docked') {
      sawReturnDisembark = true;
      break;
    }
  }
  assert.equal(sawEmptyDispatch, true, 'empty ferry must dispatch to Quiet Hideout on demand');
  assert.equal(sawBoarded, true, 'character on Quiet Hideout must board the arrived ferry');
  assert.equal(sawReturnDisembark, true, 'character must disembark cleanly at Sakura Island');

  const afterPos = motion.position('w1');
  assert.equal(islandAt(afterPos.x, afterPos.y, { expanded: true }), 'main-island');
  assert.equal(isExpandedPointWalkable(afterPos.x, afterPos.y), true);
  // Confirm resumed movement after disembarkation
  const startX = afterPos.x;
  const startY = afterPos.y;
  for (let i = 0; i < 40; i++) {
    t += 50;
    motion.tick(t);
  }
  const movedPos = motion.position('w1');
  assert.ok(Math.hypot(movedPos.x - startX, movedPos.y - startY) > 6, 'disembarked character must resume walking');
  assert.ok(FERRY_WAIT_TIMEOUT_MS >= 30000);
});

test('23J.3F #3: Minimal, Hidden, and Full world label modes respect hover inspection, Blocked/Error alerts, and public provider identity', () => {
  assert.equal(DEFAULT_WORLD_LABEL_MODE, 'minimal');
  assert.deepEqual(WORLD_LABEL_MODES, ['minimal', 'hidden', 'full']);
  assert.equal(normalizeWorldLabelMode('invalid'), 'minimal');
  assert.equal(normalizeWorldLabelMode('HIDDEN'), 'hidden');

  assert.equal(resolveWorkerProviderIdentity({ title: 'OpenAI Codex' }).id, 'codex');
  assert.equal(resolveWorkerProviderIdentity({ command: 'claude' }).id, 'claude');
  assert.equal(resolveWorkerProviderIdentity({ name: 'Gemini CLI' }).id, 'gemini');
  assert.equal(resolveWorkerProviderIdentity({ provider: 'antigravity' }).id, 'antigravity');
  assert.equal(resolveWorkerProviderIdentity({ title: 'bash' }).id, 'neutral');

  const projected = [
    { key: 'a', visible: true, screenX: 120, screenY: 180 },
    { key: 'b', visible: true, screenX: 250, screenY: 180 },
    { key: 'c', visible: true, screenX: 180, screenY: 280 },
  ];
  const workers = new Map([
    ['a', { key: 'a', active: true, hovered: false, displayName: 'Thunder Kimono', title: 'Codex', status: { kind: 'idle', label: 'Idle' } }],
    ['b', { key: 'b', active: false, hovered: true, displayName: 'Solar Lantern', title: 'Claude', status: { kind: 'working', label: 'Working' } }],
    ['c', { key: 'c', active: false, hovered: false, displayName: 'Sakura Mage', title: 'bash', status: { kind: 'blocked', label: 'Blocked' } }],
  ]);

  const minLayout = layoutStageLabels(projected, workers, { labelMode: 'minimal' });
  assert.equal(minLayout.get('a')?.mode, 'minimal', 'Minimal mode renders compact provider+status indicator even for active worker');
  assert.equal(minLayout.get('b')?.mode, 'full', 'Hover reveals full details in Minimal mode');
  assert.equal(minLayout.get('c')?.mode, 'warning', 'Blocked warning remains full-size in Minimal mode');

  const hiddenLayout = layoutStageLabels(projected, workers, { labelMode: 'hidden' });
  assert.equal(hiddenLayout.has('a'), false, 'Hidden mode hides normal labels');
  assert.equal(hiddenLayout.get('b')?.mode, 'full', 'Hover reveals full details in Hidden mode');
  assert.equal(hiddenLayout.get('c')?.mode, 'warning', 'Blocked warning remains visible in Hidden mode');

  const fullLayout = layoutStageLabels(projected, workers, { labelMode: 'full' });
  assert.equal(fullLayout.get('a')?.mode, 'full', 'Full mode preserves active full nameplate');
});

test('23J.3F #4, #6, #7: distinct Working pixel effect, functional World Locations, and stationary Social pose contract', async () => {
  // #4 Working pixel effect
  const animPixels = projectWorkingPixels({ screenX: 200, screenY: 200, facing: 'right' }, 62, 360, { reducedMotion: false });
  const reducedPixels = projectWorkingPixels({ screenX: 200, screenY: 200, facing: 'right' }, 62, 360, { reducedMotion: true });
  assert.ok(animPixels.length >= 3 && animPixels.length <= 6);
  assert.equal(reducedPixels.length, 2);

  // #6 Functional world locations cover Working, Rest, Social, Exploration, Ferry Dock, Quiet Hideout
  const categories = new Set(WORLD_LOCATIONS.map(l => l.category));
  for (const cat of ['work', 'rest', 'social', 'explore', 'ferry', 'hideout']) {
    assert.ok(categories.has(cat), `missing world location category: ${cat}`);
  }

  // #7 Social interaction animation NEVER uses walkPose when stationary
  const sceneSrc = await fs.readFile(path.join(REPO, 'mods/pixel-mine/scene.js'), 'utf8');
  assert.match(sceneSrc, /const walk = pos\.state === 'walk'\s*\?\s*walkPose\(/, 'walkPose must only render when pos.state === "walk"');
  assert.ok(PICKUP_DRAG_THRESHOLD_PX >= 5 && PICKUP_DRAG_THRESHOLD_PX <= 10);
});

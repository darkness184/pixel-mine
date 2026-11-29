import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import {
  DEFERRED_OCCLUDERS,
  ISLAND_OCCLUDERS,
  WORLD_STAGE_DEPTH_KEY,
  buildDepthOrder,
  checkOccluderGroundAlignment,
  groundShadowGeometry,
  isStageDepthEnabled,
  loadOcclusionAssets,
  projectOccluder,
  validOccluderMetadata,
  validOcclusionPng,
} from '../mods/pixel-mine/world-depth.js';
import { WorldStageController, stageCameraTransform } from '../mods/pixel-mine/world-stage.js';

const REPO = path.resolve(import.meta.dirname, '..');
const EXPECTED_V3_SHA256 = '41F041CA14D21A1AB7DAF089E76921476BA82FCB4D65151008359B63C1084AD4';

test('approved Sakura Island V3 base artwork remains byte-for-byte unchanged', async () => {
  const bytes = await fs.readFile(path.join(REPO, 'mods/pixel-mine/art/experimental/sakura-island-v3.png'));
  const hash = crypto.createHash('sha256').update(bytes).digest('hex').toUpperCase();
  assert.equal(hash, EXPECTED_V3_SHA256);
});

test('all foreground occlusion masks have valid canonical metadata and matching 8-bit RGBA PNG files on disk', async () => {
  assert.equal(ISLAND_OCCLUDERS.length, 5);
  assert.ok(DEFERRED_OCCLUDERS.length >= 3);
  for (const occ of ISLAND_OCCLUDERS) {
    assert.equal(validOccluderMetadata(occ), true, `invalid metadata for ${occ.id}`);
    const bytes = await fs.readFile(path.join(REPO, occ.asset));
    assert.equal(validOcclusionPng(bytes, occ), true, `invalid RGBA PNG header/size for ${occ.id}`);
  }
  const warnings = [];
  const verified = await loadOcclusionAssets(rel => fs.readFile(path.join(REPO, rel)), m => warnings.push(m));
  assert.equal(warnings.length, 0);
  assert.equal(verified.size, ISLAND_OCCLUDERS.length);
});

test('missing or corrupt occlusion assets degrade gracefully without throwing', async () => {
  const warnings = [];
  const verified = await loadOcclusionAssets(
    async rel => (rel.includes('torii-arch') ? new Uint8Array([1, 2, 3, 4]) : fs.readFile(path.join(REPO, rel))),
    m => warnings.push(m)
  );
  assert.equal(verified.has('torii-arch'), false);
  assert.equal(verified.has('torii-left-pillar'), true);
  assert.equal(verified.size, ISLAND_OCCLUDERS.length - 1);
  assert.equal(warnings.length, 1);
});

test('occluder projection aligns with stageCameraTransform across all supported widths and culls offscreen masks', () => {
  for (const sidebarW of [268, 320, 350, 395, 450]) {
    const stageW = sidebarW - 18;
    const stage = new WorldStageController({ width: stageW, height: 400, mode: 'explore' });
    const cam = stage.camera;
    for (const occ of ISLAND_OCCLUDERS) {
      const proj = projectOccluder(occ, cam);
      const tl = stage.mapToScreen(occ.x, occ.y, cam);
      assert.equal(proj.left, tl.x);
      assert.equal(proj.top, tl.y);
      assert.ok(proj.width >= 1 && proj.height >= 1);
    }

    // West camera preset must cull Red Bridge Railing on <=395px (peeks in slightly at 450px wide since bridge begins at x=946);
    // East preset culls West Sakura on <=395px (peeks in at 450px wide).
    stage.setPreset('west');
    const bridgeWest = projectOccluder(ISLAND_OCCLUDERS.find(o => o.id === 'red-bridge-railing'), stage.camera);
    if (sidebarW <= 395) {
      assert.equal(bridgeWest.visible, false, `bridge should be culled on west preset at ${sidebarW}px`);
    }
    const farEast = projectOccluder({ x: 1470, y: 470, w: 60, h: 60, depthY: 516 }, stage.camera);
    assert.equal(farEast.visible, false, `far-east box must be culled on west preset at ${sidebarW}px`);

    stage.setPreset('east');
    const sakuraEast = projectOccluder(ISLAND_OCCLUDERS.find(o => o.id === 'courtyard-west-sakura'), stage.camera);
    if (sidebarW <= 395) {
      assert.equal(sakuraEast.visible, false, `west sakura should be culled on east preset at ${sidebarW}px`);
    }
    const farWest = projectOccluder({ x: 0, y: 0, w: 60, h: 60, depthY: 60 }, stage.camera);
    assert.equal(farWest.visible, false, `far-west box must be culled on east preset at ${sidebarW}px`);
  }
});

test('depth ordering sandwiches Torii, Bridge Railing, and Sakura Canopy accurately with deterministic tie-breaking', () => {
  const stage = new WorldStageController({ width: 377, height: 400, mode: 'explore' });
  const cam = stage.camera;
  const makeActor = (key, x, y) => {
    const s = stage.mapToScreen(x, y, cam);
    return { key, x, y, screenX: s.x, screenY: s.y, visible: true };
  };

  // Actors on opposite sides of Torii (behind y=440, exact tie y=522, in front y=548),
  // plus one on Red Bridge (y=492 < 516) and one under West Sakura (y=422 < 474).
  const actors = [
    makeActor('w-front', 736, 548),
    makeActor('w-behind', 736, 440),
    makeActor('w-tie', 736, 522),
    makeActor('w-bridge', 1040, 492),
    makeActor('w-sakura', 454, 422),
  ];

  const order = buildDepthOrder(actors, cam);
  const idx = id => order.findIndex(it => (it.kind === 'actor' ? it.pos.key : it.occluder.id) === id);

  assert.ok(idx('w-behind') < idx('torii-arch'), 'behind actor must render before Torii arch');
  assert.ok(idx('w-behind') < idx('torii-left-pillar'), 'behind actor must render before Torii left pillar');
  assert.ok(idx('torii-arch') < idx('w-tie'), 'exact tie at depthY must render actor in front of Torii arch');
  assert.ok(idx('torii-left-pillar') < idx('w-front'), 'front actor must render after Torii pillars');
  assert.ok(idx('torii-right-pillar') < idx('w-front'), 'front actor must render after Torii right pillar');
  assert.ok(idx('w-bridge') < idx('red-bridge-railing'), 'bridge walker must render behind front bridge railing');
  assert.ok(idx('w-sakura') < idx('courtyard-west-sakura'), 'west path walker must render behind sakura canopy');
});

test('overview mode bypasses depth interleaving, occluders, and ground shadows completely', () => {
  const cam = stageCameraTransform({ viewWidth: 377, viewHeight: 400, mode: 'overview' });
  const actor = { key: 'a', x: 736, y: 548, screenX: 180, screenY: 200, visible: true };
  assert.deepEqual(buildDepthOrder([actor], cam), []);
  assert.equal(projectOccluder(ISLAND_OCCLUDERS[0], cam).visible, false);
  assert.equal(groundShadowGeometry(actor, 62, cam), null);
});

test('ground contact shadow stays grounded on walkable terrain and rejects water or invalid ground', () => {
  const stage = new WorldStageController({ width: 377, height: 400, mode: 'explore' });
  const cam = stage.camera;
  // Valid walkable stair & courtyard foot positions
  for (const [x, y] of [[736, 332], [736, 548], [736, 650], [716, 836], [1040, 492]]) {
    const s = stage.mapToScreen(x, y, cam);
    const sh = groundShadowGeometry({ x, y, screenX: s.x, screenY: s.y, visible: true }, 62, cam);
    assert.ok(sh, `expected shadow at walkable (${x},${y})`);
    assert.ok(Math.abs((sh.left + sh.width / 2) - s.x) <= 1, 'shadow must stay centered on canonical foot X');
    assert.ok(sh.top <= s.y && sh.top + sh.height >= s.y, 'shadow must straddle canonical foot Y');
  }
  // Open water & koi pond must NOT receive a ground shadow
  assert.equal(groundShadowGeometry({ x: 120, y: 920, screenX: 40, screenY: 350, visible: true }, 62, cam), null);
  assert.equal(groundShadowGeometry({ x: 1120, y: 600, screenX: 300, screenY: 240, visible: true }, 62, cam), null);
  // Offscreen actor receives no shadow
  assert.equal(groundShadowGeometry({ x: 736, y: 548, screenX: 180, screenY: 200, visible: false }, 62, cam), null);
});

test('shipped ISLAND_OCCLUDERS satisfy ground alignment, Torii clearance, and monotonic moving-actor crossing', () => {
  assert.deepEqual(checkOccluderGroundAlignment(ISLAND_OCCLUDERS), { ok: true, issues: [] });

  const stage = new WorldStageController({ width: 377, height: 460, mode: 'explore' });
  const cam = stage.camera;
  // Walk an actor smoothly south through Torii courtyard (y=390 -> y=560) and verify single monotonic flip at depthY=530
  let flips = 0;
  let prevFront = false;
  for (let y = 390; y <= 560; y += 5) {
    const s = stage.mapToScreen(664, y, cam);
    const order = buildDepthOrder([{ key: 'mover', x: 664, y, screenX: s.x, screenY: s.y, visible: true }], cam);
    const iActor = order.findIndex(it => it.kind === 'actor' && it.pos.key === 'mover');
    const iPillar = order.findIndex(it => it.kind === 'occluder' && it.occluder.id === 'torii-left-pillar');
    const isFront = iActor > iPillar;
    if (y > 390 && isFront !== prevFront) flips++;
    prevFront = isFront;
    assert.equal(isFront, y >= 525, `Torii left pillar depth sort mismatch at y=${y}`);
  }
  assert.equal(flips, 1, 'moving actor crossing Torii pillar line must flip depth exactly once');

  // Walk an actor west-to-east across Red Bridge (y=492 < 516) -> remains behind front railing across entire span
  for (let x = 960; x <= 1120; x += 16) {
    const s = stage.mapToScreen(x, 492, cam);
    const order = buildDepthOrder([{ key: 'bridge-mover', x, y: 492, screenX: s.x, screenY: s.y, visible: true }], cam);
    const iActor = order.findIndex(it => it.kind === 'actor' && it.pos.key === 'bridge-mover');
    const iRail = order.findIndex(it => it.kind === 'occluder' && it.occluder.id === 'red-bridge-railing');
    assert.ok(iActor < iRail, `bridge walker at x=${x} must stay behind front railing`);
  }
});

test('checkOccluderGroundAlignment detects Torii pillar-base depth drift and low arch beams while passing aligned geometry', () => {
  const aligned = [
    { id: 'torii-arch', asset: 'a.png', x: 618, y: 326, w: 236, h: 120, depthY: 522, order: 30 },
    { id: 'torii-left-pillar', asset: 'b.png', x: 650, y: 376, w: 38, h: 150, depthY: 525, order: 31 },
    { id: 'torii-right-pillar', asset: 'c.png', x: 786, y: 376, w: 38, h: 150, depthY: 525, order: 32 },
  ];
  assert.deepEqual(checkOccluderGroundAlignment(aligned), { ok: true, issues: [] });

  const drifted = [
    { id: 'torii-arch', asset: 'a.png', x: 632, y: 390, w: 250, h: 128, depthY: 522, order: 30 },
    { id: 'torii-left-pillar', asset: 'b.png', x: 669, y: 440, w: 38, h: 151, depthY: 525, order: 31 },
    { id: 'torii-right-pillar', asset: 'c.png', x: 806, y: 440, w: 38, h: 151, depthY: 525, order: 32 },
  ];
  const res = checkOccluderGroundAlignment(drifted);
  assert.equal(res.ok, false);
  assert.ok(res.issues.some(i => i.id === 'torii-left-pillar' && i.reason === 'pillar-base-depth-drift'));
  assert.ok(res.issues.some(i => i.id === 'torii-right-pillar' && i.reason === 'pillar-base-depth-drift'));
  assert.ok(res.issues.some(i => i.id === 'torii-arch' && i.reason === 'arch-beam-too-low'));
});

test('isStageDepthEnabled defaults true and honors options, shared, and localStorage overrides', () => {
  assert.equal(isStageDepthEnabled({}), true);
  assert.equal(isStageDepthEnabled({ options: { stageDepth: false } }), false);
  assert.equal(isStageDepthEnabled({ readShared: k => (k === WORLD_STAGE_DEPTH_KEY ? false : undefined) }), false);
  assert.equal(isStageDepthEnabled({ readLocal: k => (k === WORLD_STAGE_DEPTH_KEY ? '0' : undefined) }), false);
  assert.equal(isStageDepthEnabled({ readLocal: k => (k === WORLD_STAGE_DEPTH_KEY ? '1' : undefined) }), true);
});

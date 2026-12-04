import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

import { crewFor } from '../mods/pixel-mine/crew.js';
import { computeCameraTransform } from '../mods/pixel-mine/world-camera.js';
import {
  ISLAND_PANORAMA_ASSET,
  ISLAND_PANORAMA_FLANK_WIDTH,
  ISLAND_PANORAMA_HEIGHT,
  ISLAND_PANORAMA_WIDTH,
  computeBackgroundLayout,
  computeIslandPanoramaPlacement,
  validBackgroundPng,
} from '../mods/pixel-mine/world-background.js';
import { EXPANDED_WORLD_HEIGHT, EXPANDED_WORLD_WIDTH } from '../mods/pixel-mine/world-terrain.js';
import {
  layoutStageLabels,
  resolveWorkerProviderIdentity,
} from '../mods/pixel-mine/world-ui-layout.js';
import {
  DEFAULT_WORKING_AURA_INTENSITY,
  MAX_AURA_PARTICLES,
  computeWorkingAuraLayout,
} from '../mods/pixel-mine/world-work-art.js';
import { SHIPPED_WORLD_DIGESTS } from '../mods/pixel-mine/world-asset-digests.js';

const REPO = path.resolve(import.meta.dirname, '..');

test('23J.3J: deterministic 2560x1024 panorama eliminates internal mapLeft/mapRight texture seams while preserving canonical coordinates', async () => {
  const panoPath = path.join(REPO, ISLAND_PANORAMA_ASSET);
  const bytes = await fs.readFile(panoPath);
  const sha = crypto.createHash('sha256').update(bytes).digest('hex').toUpperCase();
  assert.equal(sha, SHIPPED_WORLD_DIGESTS[ISLAND_PANORAMA_ASSET]);
  assert.equal(validBackgroundPng(bytes, { w: ISLAND_PANORAMA_WIDTH, h: ISLAND_PANORAMA_HEIGHT }), true);

  // Owner's ~409x389 logical viewport at 50% zoom
  const cam = computeCameraTransform({
    viewWidth: 409,
    viewHeight: 389,
    mapWidth: EXPANDED_WORLD_WIDTH,
    mapHeight: EXPANDED_WORLD_HEIGHT,
    mode: 'explore',
    zoom: 0.5,
  });

  const verifiedWithPano = new Set(['sky', 'ocean', 'horizon', 'horizon-left', 'horizon-right', 'panorama']);
  const pano = computeIslandPanoramaPlacement(cam, { verifiedAssets: verifiedWithPano });
  assert.equal(pano.usePanorama, true);
  assert.equal(pano.asset, ISLAND_PANORAMA_ASSET);
  assert.equal(pano.left, Math.round(cam.offsetX) - Math.max(1, Math.round(ISLAND_PANORAMA_FLANK_WIDTH * cam.scale)));
  assert.equal(pano.top, Math.round(cam.offsetY));
  assert.equal(pano.width, pano.baseMapW + pano.flankW * 2);
  assert.equal(pano.height, pano.baseMapH);

  // When panorama is active and covers leftGap/rightGap, zero separate inner horizon-left/right quads are emitted
  const bg = computeBackgroundLayout(cam, { verifiedAssets: verifiedWithPano });
  assert.equal(bg.usePanorama, true);
  assert.equal(bg.pieces.filter(p => p.kind === 'horizon').length, 0);

  // Fallback without panorama still works cleanly
  const noPano = computeIslandPanoramaPlacement(cam, { verifiedAssets: new Set(['sky', 'ocean', 'horizon']) });
  assert.equal(noPano.usePanorama, false);
});

test('23J.3J: Minimal provider badges resolve exact abbreviated codes (CX/AG/CL/GM/OC/?) from real crew metadata with zoom-independent footprint', () => {
  const space = 'sp-test';
  const liveAgents = [
    { space, pane: 'p1', address: 't1', app: 'codex', status: 'working', title: 'Codex Session' },
    { space, pane: 'p2', address: 't2', app: 'antigravity', status: 'working', title: 'Antigravity Session' },
    { space, pane: 'p3', address: 't3', app: 'claude', status: 'idle', title: 'Claude Session' },
    { space, pane: 'p4', address: 't4', app: 'gemini', status: 'idle', title: 'Gemini Session' },
    { space, pane: 'p5', address: 't5', app: 'opencode', status: 'done', title: 'OpenCode Session' },
    { space, pane: 'p6', address: 't6', program: { key: 'bash', name: 'Bash', agent: true }, status: 'idle', title: 'Custom Shell' },
  ];

  // Public release boundary: allowAntigravityQuota=false still exposes display provider 'antigravity' while keeping quotaProvider=null
  const crewPublic = crewFor(liveAgents, space, [], [], { allowAntigravityQuota: false });
  const expectedCodes = ['CX', 'AG', 'CL', 'GM', 'OC', '?'];
  const expectedProviders = ['codex', 'antigravity', 'claude', 'gemini', 'opencode', null];
  crewPublic.forEach((member, idx) => {
    assert.equal(member.provider, expectedProviders[idx]);
    const id = resolveWorkerProviderIdentity(member);
    assert.equal(id.short, expectedCodes[idx]);
    assert.ok(id.badgeBg && id.accent && id.lightBg && id.lightFg);
  });
  assert.equal(crewPublic[0].quotaProvider, 'codex');
  assert.equal(crewPublic[1].quotaProvider, null, 'public build must keep Antigravity quotaProvider null');

  // Zoom-independent logical badge box across 50%, 75%, 100%, 150%
  const workers = new Map([
    ['k1', { ...crewPublic[0], displayName: 'Amber', character: { name: 'Amber' }, status: { kind: 'working', label: 'Mining' } }],
    ['k2', { ...crewPublic[1], displayName: 'Sakura', character: { name: 'Sakura' }, status: { kind: 'idle', label: 'Idle' } }],
  ]);
  const projected = [
    { key: 'k1', visible: true, screenX: 120, screenY: 160 },
    { key: 'k2', visible: true, screenX: 260, screenY: 200 },
  ];
  for (const zoom of [0.5, 0.75, 1.0, 1.5]) {
    const placed = layoutStageLabels(projected, workers, { stageWidth: 409, stageHeight: 389, zoom, labelMode: 'minimal' });
    assert.equal(placed.get('k1').mode, 'minimal');
    assert.equal(placed.get('k1').width, 36);
    assert.equal(placed.get('k1').height, 18);
    assert.equal(placed.get('k2').width, 36);
    assert.equal(placed.get('k2').height, 18);
  }
});

test('23J.3J: Enhanced Working Aura has visibly stronger Balanced profile, contrast ground ring, and dark-rimmed particles', () => {
  const pos = { screenX: 200, screenY: 220 };
  const sub = computeWorkingAuraLayout(pos, { charId: 'thunder', statusKind: 'working', intensity: 'subtle', spriteSize: 62, now: 200 });
  const bal = computeWorkingAuraLayout(pos, { charId: 'thunder', statusKind: 'working', intensity: DEFAULT_WORKING_AURA_INTENSITY, spriteSize: 62, now: 200 });
  const str = computeWorkingAuraLayout(pos, { charId: 'thunder', statusKind: 'working', intensity: 'strong', spriteSize: 62, now: 200 });

  assert.ok(sub && bal && str);
  // Balanced visibly stronger than old Balanced (old haloOpacity=0.22, ringOpacity=0.62)
  assert.ok(bal.halo.opacity >= 0.30, `Balanced halo opacity too low: ${bal.halo.opacity}`);
  assert.ok(bal.ring.opacity >= 0.80, `Balanced ring opacity too low: ${bal.ring.opacity}`);
  assert.ok(bal.ring.fillOpacity >= 0.22, `Balanced ring fill opacity too low: ${bal.ring.fillOpacity}`);
  assert.ok(bal.ringContrast && bal.ringContrast.opacity >= 0.30, 'Ground ring must include dark contrast backing');
  assert.ok(sub.halo.opacity < bal.halo.opacity && bal.halo.opacity < str.halo.opacity);
  assert.ok(sub.ring.opacity < bal.ring.opacity && bal.ring.opacity < str.ring.opacity);
  assert.ok(bal.particles.length > 0 && bal.particles.length <= MAX_AURA_PARTICLES);
  assert.ok(bal.particles[0].w >= 3 && bal.particles[0].borderColor, 'Rising particles must be >=3px with contrast rim');

  // Reduced motion: static halo + ring, 0 particles
  const rm = computeWorkingAuraLayout(pos, { charId: 'amber', statusKind: 'working', reducedMotion: true, spriteSize: 40, now: 200 });
  assert.ok(rm && rm.ringContrast && rm.particles.length === 0);
});

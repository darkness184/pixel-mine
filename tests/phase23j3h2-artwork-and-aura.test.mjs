import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

import { computeCameraTransform } from '../mods/pixel-mine/world-camera.js';
import { computeBackgroundLayout, ISLAND_BACKGROUND_ASSETS } from '../mods/pixel-mine/world-background.js';
import {
  CHARACTER_AURA_COLORS,
  DEFAULT_WORKING_AURA_INTENSITY,
  FALLBACK_AURA_COLOR,
  MAX_AURA_PARTICLES,
  WORKING_AURA_INTENSITIES,
  auraColorForCharacter,
  computeWorkingAuraLayout,
  loadInstalledWorkAssets,
  normalizeWorkingAuraIntensity,
  resolveWorkPoseForActor,
  validWorkPng,
} from '../mods/pixel-mine/world-work-art.js';
import { EXPANDED_WORLD_HEIGHT, EXPANDED_WORLD_WIDTH } from '../mods/pixel-mine/world-terrain.js';

const REPO = path.resolve(import.meta.dirname, '..');
const BUILTIN_IDS = ['thunder', 'golden', 'amber', 'lavender', 'sakura', 'nao-star', 'luna-moon', 'prism-hanfu'];

test('23J.3H.2: edge-matched horizon-left and horizon-right flanks place once immediately adjacent to base map and fall back cleanly', () => {
  const ids = ISLAND_BACKGROUND_ASSETS.map(a => a.id);
  assert.ok(ids.includes('horizon-left'));
  assert.ok(ids.includes('horizon-right'));

  const cam = computeCameraTransform({
    viewWidth: 680,
    viewHeight: 440,
    mapWidth: EXPANDED_WORLD_WIDTH,
    mapHeight: EXPANDED_WORLD_HEIGHT,
    mode: 'explore',
    zoom: 0.5,
  });

  // With matched flanks verified: idx=0 uses horizon-left/horizon-right, outward idx>=1 uses original horizon.png
  const verifiedAll = new Set(['sky', 'ocean', 'horizon', 'horizon-left', 'horizon-right']);
  const layout = computeBackgroundLayout(cam, { verifiedAssets: verifiedAll });
  const leftFlanks = layout.pieces.filter(p => p.id.startsWith('world-bg-horizon-l-'));
  const rightFlanks = layout.pieces.filter(p => p.id.startsWith('world-bg-horizon-r-'));
  assert.ok(leftFlanks.length >= 1 && rightFlanks.length >= 1);
  assert.match(leftFlanks[0].asset, /horizon-left\.png$/);
  assert.match(rightFlanks[0].asset, /horizon-right\.png$/);
  // Fallback flank underlap behind sakura-island-v3.png prevents fractional-DPI dark seams
  assert.equal(leftFlanks[0].left + leftFlanks[0].width, Math.round(cam.offsetX) + 2);
  assert.equal(rightFlanks[0].left, Math.round(cam.offsetX) + Math.round(cam.mapW) - 2);
  for (const extra of [...leftFlanks.slice(1), ...rightFlanks.slice(1)]) {
    assert.match(extra.asset, /\/horizon\.png$/, 'outward tiles must use original horizon.png');
  }

  // Fallback when optional flanks are missing/corrupt: uses original horizon.png seamlessly
  const fallbackLayout = computeBackgroundLayout(cam, { verifiedAssets: new Set(['sky', 'ocean', 'horizon']) });
  const fbLeft = fallbackLayout.pieces.find(p => p.id === 'world-bg-horizon-l-0');
  const fbRight = fallbackLayout.pieces.find(p => p.id === 'world-bg-horizon-r-0');
  assert.match(fbLeft.asset, /\/horizon\.png$/);
  assert.match(fbRight.asset, /\/horizon\.png$/);
});

test('23J.3H.2: all eight optional work.png atlases pass strict PNG/CRC validation and reject corrupt or cross-character fallback', async () => {
  const loaded = await loadInstalledWorkAssets(
    [...BUILTIN_IDS, 'custom-ninth-no-work'],
    rel => fs.readFile(path.join(REPO, rel)),
  );
  assert.equal(loaded.size, 8);
  for (const id of BUILTIN_IDS) {
    const spec = loaded.get(id);
    assert.ok(spec, `missing loaded work.png for ${id}`);
    assert.equal(spec.cols, 4);
    assert.equal(spec.rows, 1);
    assert.equal(spec.frameDurationMs, 220);
  }
  assert.equal(loaded.has('custom-ninth-no-work'), false, 'missing optional work.png must not substitute another character');
  assert.equal(validWorkPng(new Uint8Array([1, 2, 3, 4])), false);

  const thunderWork = loaded.get('thunder');
  // Settled genuine Working actor gets dedicated work.png pose
  const p0 = resolveWorkPoseForActor({ workSpec: thunderWork, statusKind: 'working', state: 'rest', now: 0 });
  const p1 = resolveWorkPoseForActor({ workSpec: thunderWork, statusKind: 'working', state: 'rest', now: 220 });
  assert.equal(p0.col, 0);
  assert.equal(p1.col, 1);
  // Walking, held, swimming, aboard, socializing, or non-working status NEVER shows workbench pose
  assert.equal(resolveWorkPoseForActor({ workSpec: thunderWork, statusKind: 'working', state: 'walk', now: 220 }), null);
  assert.equal(resolveWorkPoseForActor({ workSpec: thunderWork, statusKind: 'working', state: 'rest', held: true, now: 220 }), null);
  assert.equal(resolveWorkPoseForActor({ workSpec: thunderWork, statusKind: 'working', state: 'rest', swimming: true, now: 220 }), null);
  assert.equal(resolveWorkPoseForActor({ workSpec: thunderWork, statusKind: 'working', state: 'rest', aboard: true, now: 220 }), null);
  assert.equal(resolveWorkPoseForActor({ workSpec: thunderWork, statusKind: 'idle', state: 'rest', now: 220 }), null);
});

test('23J.3H.2: Working Aura respects Balanced default, Subtle/Strong scaling, reduced motion, suppression states, and custom fallback color', () => {
  assert.equal(DEFAULT_WORKING_AURA_INTENSITY, 'balanced');
  assert.deepEqual(WORKING_AURA_INTENSITIES, ['subtle', 'balanced', 'strong']);
  assert.equal(normalizeWorkingAuraIntensity('invalid'), 'balanced');
  assert.equal(auraColorForCharacter('thunder'), CHARACTER_AURA_COLORS.thunder);
  assert.equal(auraColorForCharacter('custom-char'), FALLBACK_AURA_COLOR);

  const pos = { screenX: 200, screenY: 220 };
  const bal = computeWorkingAuraLayout(pos, { charId: 'thunder', statusKind: 'working', spriteSize: 62, now: 300 });
  const sub = computeWorkingAuraLayout(pos, { charId: 'thunder', statusKind: 'working', intensity: 'subtle', spriteSize: 62, now: 300 });
  const str = computeWorkingAuraLayout(pos, { charId: 'thunder', statusKind: 'working', intensity: 'strong', spriteSize: 62, now: 300 });
  assert.ok(bal && sub && str);
  assert.ok(bal.halo.width >= 62 * 1.2 && bal.halo.width <= 62 * 1.35);
  assert.ok(bal.particles.length > 0 && bal.particles.length <= MAX_AURA_PARTICLES);
  assert.ok(sub.halo.width < bal.halo.width && bal.halo.width < str.halo.width);

  // Reduced motion: static faint halo/ring with zero moving particles
  const rm = computeWorkingAuraLayout(pos, { charId: 'golden', statusKind: 'working', reducedMotion: true, now: 300 });
  assert.ok(rm);
  assert.equal(rm.particles.length, 0);

  // Suppressed on Idle, Blocked, Error, unknown, disabled, held, swimming, aboard, social
  for (const opts of [
    { statusKind: 'idle' },
    { statusKind: 'blocked' },
    { statusKind: 'error' },
    { statusKind: 'unknown' },
    { statusKind: 'working', enabled: false },
    { statusKind: 'working', held: true },
    { statusKind: 'working', swimming: true },
    { statusKind: 'working', aboard: true },
    { statusKind: 'working', socialActive: true },
  ]) {
    assert.equal(computeWorkingAuraLayout(pos, { charId: 'thunder', ...opts }), null);
  }
});

test('23J.3H.2: WorldFerryController queues two idle actors together and redirects queued waiters that wander away from dock', async () => {
  const { WorldFerryController } = await import('../mods/pixel-mine/world-ferry.js');
  const ferry = new WorldFerryController({ rng: () => 0.05 });
  ferry.setExpandedReady(true);

  const proximityCalls = [];
  const motion = {
    actors: new Map([
      ['a1', { x: 590, y: 850, state: 'idle', held: false, swimming: false, aboard: false, path: [] }],
      ['a2', { x: 545, y: 848, state: 'idle', held: false, swimming: false, aboard: false, path: [] }],
    ]),
    requestProximityStep(key, target, opts) {
      proximityCalls.push({ key, target, opts });
      return { ok: true };
    },
  };
  const workers = new Map([
    ['a1', { agentStatus: 'idle', character: { id: 'thunder' } }],
    ['a2', { agentStatus: 'idle', character: { id: 'golden' } }],
  ]);

  ferry.sync({ spaceId: 's1', workers, motion, now: 10000 });
  assert.equal(ferry.queues.main.length, 2, 'both idle actors should queue in the same auto-poll');

  // Simulate queued actor a2 wandering away from dock while ferry is away
  const a2 = motion.actors.get('a2');
  a2.x = 736;
  a2.y = 520;
  a2.state = 'walk';
  a2.path = [{ x: 736, y: 266 }];
  ferry.sync({ spaceId: 's1', workers, motion, now: 11000 });
  assert.ok(
    proximityCalls.some(c => c.key === 'a2' && c.opts?.purpose === 'ferry-approach'),
    'queued waiter walking away from dock must be redirected back to dock',
  );
});

import test from 'node:test';
import assert from 'node:assert/strict';

import { crewFor } from '../mods/pixel-mine/crew.js';
import { resolveWorkerProviderIdentity } from '../mods/pixel-mine/world-ui-layout.js';
import { WorldPickupController, PICKUP_DRAG_THRESHOLD_PX } from '../mods/pixel-mine/world-pickup.js';
import { WorldMotion2D } from '../mods/pixel-mine/world-motion-2d.js';
import { WorldFerryController } from '../mods/pixel-mine/world-ferry.js';
import { WORLD_LOCATIONS } from '../mods/pixel-mine/world-workplaces.js';
import { islandAt, isExpandedPointWalkable } from '../mods/pixel-mine/world-terrain.js';

test('23J.3H #2: releaseDrop resolves short click (< threshold) into immediate click-focus even when window_mouse_up fires before on_click', () => {
  const pickup = new WorldPickupController({ enabled: true });
  const worker = { key: 'a1', pane: 'p1', character: { id: 'thunder' }, agentStatus: 'idle', verifiedAvailable: true };
  const stage = {
    camera: { scale: 1 },
    position: () => ({ x: 736, y: 548, region: 'torii-courtyard', facing: 'right' }),
    screenToMap: () => ({ x: 736, y: 548 }),
  };

  // Press + slight natural jitter (3px < 6px threshold) -> window_mouse_up returns click-focus!
  pickup.onActorMouseDown({ actorKey: 'a1', worker, event: { position: { x: 200, y: 200 } }, stage, now: 1000 });
  const rel = pickup.releaseDrop({ event: { position: { x: 202, y: 202 } }, stage, now: 1060 });
  assert.equal(rel.action, 'click-focus');
  assert.equal(rel.worker.pane, 'p1');
  assert.equal(pickup.phase, 'idle');

  // Press + drag >= threshold -> promotes to held and releaseDrop drops WITHOUT click-focus!
  pickup.onActorMouseDown({ actorKey: 'a1', worker, event: { position: { x: 200, y: 200 } }, stage, now: 2000 });
  const mv = pickup.onWindowMouseMove({
    event: { position: { x: 200 + PICKUP_DRAG_THRESHOLD_PX + 4, y: 200 }, pressed_button: 'left' },
    stage,
    motion: { beginHeld: () => true, moveHeld: () => true },
    now: 2040,
  });
  assert.equal(mv.action, 'drag');
  assert.equal(pickup.isHeld('a1'), true);
});

test('23J.3H #3: crewFor and resolveWorkerProviderIdentity distinguish Codex, Antigravity, Claude, Gemini, OpenCode, and unknown without leaking quota scope', () => {
  const rawAgents = [
    { space: 's1', pane: 'p1', address: 't1', app: 'codex', title: 'workspace', status: 'idle' },
    { space: 's1', pane: 'p2', address: 't2', app: 'antigravity', title: 'pomodoro-hr', status: 'working' },
    { space: 's1', pane: 'p3', address: 't3', program: { key: 'claude', name: 'Claude Code' }, title: 'repo', status: 'idle' },
    { space: 's1', pane: 'p4', address: 't4', program: { key: 'gemini', name: 'Gemini CLI' }, title: 'notes', status: 'idle' },
    { space: 's1', pane: 'p5', address: 't5', app: 'opencode', title: 'OC | main', status: 'idle' },
    { space: 's1', pane: 'p6', address: 't6', program: { key: 'pwsh', name: 'PowerShell' }, title: 'shell', status: 'idle' },
  ];
  const publicCrew = crewFor(rawAgents, 's1', [], [], { allowAntigravityQuota: false });
  const ids = publicCrew.map(w => resolveWorkerProviderIdentity(w).id);
  assert.deepEqual(ids, ['codex', 'antigravity', 'claude', 'gemini', 'opencode', 'neutral']);
  // Public quota boundary strictly preserved: Antigravity display identity works while quotaProvider remains null in public mode
  assert.equal(publicCrew[1].quotaProvider, null);
  assert.equal(publicCrew[0].quotaProvider, 'codex');
});

test('23J.3H #5: WORLD_LOCATIONS have concise two-line tooltip metadata', () => {
  for (const loc of WORLD_LOCATIONS) {
    assert.ok(loc.name.length <= 20, `location name too long: ${loc.name}`);
    assert.ok(loc.role.length <= 26, `location role too long: ${loc.role}`);
    assert.equal(loc.role.includes('—'), false);
  }
});

test('23J.3H #6: deterministic two-passenger natural ferry boarding, simultaneous sailing, safe disembarkation, and resumed walking', () => {
  const motion = new WorldMotion2D({ rng: () => 0.4 });
  const ferry = new WorldFerryController({
    enabled: true,
    reducedMotion: false,
    rng: () => 0.05, // deterministic eager roll
    personalityStore: {
      get: () => ({ boatPreference: 'eager', favoriteZones: ['hideout-garden'] }),
    },
  });
  ferry.setExpandedReady(true);

  const workers = new Map([
    ['w1', { key: 'w1', character: { id: 'thunder' }, agentStatus: 'idle', verifiedAvailable: true }],
    ['w2', { key: 'w2', character: { id: 'golden' }, agentStatus: 'idle', verifiedAvailable: true }],
  ]);
  const walkSpec = { asset: 'walk.png', cols: 4, rows: 2 };
  motion.sync({
    space: 's1',
    visible: true,
    enabled: true,
    keys: ['w1', 'w2'],
    workers: [
      { key: 'w1', status: 'idle', animation: 'idle', walk: walkSpec },
      { key: 'w2', status: 'idle', animation: 'idle', walk: walkSpec },
    ],
    now: 1000,
  });
  // Place both eligible actors near Sakura Island main dock (valid walkable land)
  motion.beginHeld('w1', 1000);
  motion.dropHeld('w1', { x: 456, y: 868, region: 'wooden-dock' }, 1010);
  motion.beginHeld('w2', 1000);
  motion.dropHeld('w2', { x: 520, y: 856, region: 'wooden-dock' }, 1010);

  let maxSimultaneousAboard = 0;
  let sawBothSailing = false;
  let sawBothDisembarkedHideout = false;
  let t = 8000;
  for (let i = 0; i < 450; i++) {
    t += 50;
    motion.tick(t);
    ferry.sync({ spaceId: 's1', workers, motion, now: t });
    ferry.tick(t, { motion });
    const count = ferry.passengers.length;
    if (count > maxSimultaneousAboard) maxSimultaneousAboard = count;
    if (ferry.phase === 'sailing' && count === 2 && ferry.targetDock === 'hideout') {
      sawBothSailing = true;
    }
    if (sawBothSailing && count === 0 && ferry.dockedAt === 'hideout' && ferry.phase === 'docked') {
      sawBothDisembarkedHideout = true;
      break;
    }
  }
  assert.equal(maxSimultaneousAboard, 2, 'both eligible characters must board the same ferry naturally');
  assert.equal(sawBothSailing, true, 'both characters must sail together to Quiet Hideout');
  assert.equal(sawBothDisembarkedHideout, true, 'both characters must disembark safely on Quiet Hideout');

  const p1 = motion.position('w1');
  const p2 = motion.position('w2');
  assert.equal(islandAt(p1.x, p1.y, { expanded: true }), 'quiet-hideout');
  assert.equal(islandAt(p2.x, p2.y, { expanded: true }), 'quiet-hideout');
  assert.equal(isExpandedPointWalkable(p1.x, p1.y), true);
  assert.equal(isExpandedPointWalkable(p2.x, p2.y), true);

  // Confirm both resume walking on Quiet Hideout
  for (let i = 0; i < 40; i++) {
    t += 50;
    motion.tick(t);
  }
  const p1After = motion.position('w1');
  const p2After = motion.position('w2');
  assert.ok(Math.hypot(p1After.x - p1.x, p1After.y - p1.y) > 5, 'passenger 1 must resume walking');
  assert.ok(Math.hypot(p2After.x - p2.x, p2After.y - p2.y) > 5, 'passenger 2 must resume walking');
});

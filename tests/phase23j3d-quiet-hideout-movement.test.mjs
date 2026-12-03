import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DOCK_BOARDING_ANCHORS,
  HIDEOUT_SCENIC_DESTINATIONS,
  findExpandedRoute,
  isExpandedPointWalkable,
  isExpandedSegmentWalkable,
  islandAt,
} from '../mods/pixel-mine/world-terrain.js';
import { WorldMotion2D } from '../mods/pixel-mine/world-motion-2d.js';
import { findSafeAvoidDestination } from '../mods/pixel-mine/world-proximity.js';

test('23J.3D: findExpandedRoute routes cleanly within Quiet Hideout Island and strictly blocks cross-water routes between islands', () => {
  for (const dest of HIDEOUT_SCENIC_DESTINATIONS) {
    assert.equal(isExpandedPointWalkable(dest.x, dest.y), true, `Hideout destination ${dest.id} must be walkable`);
    assert.equal(islandAt(dest.x, dest.y), 'quiet-hideout');
  }

  // Dock -> Shelter on Quiet Hideout Island
  const route = findExpandedRoute(
    { x: DOCK_BOARDING_ANCHORS.hideout.x, y: DOCK_BOARDING_ANCHORS.hideout.y },
    { x: 1300, y: 1362 },
  );
  assert.equal(route.valid, true, 'Must find valid route across Quiet Hideout Island');
  assert.ok(route.points.length >= 2);
  for (let i = 1; i < route.points.length; i++) {
    assert.equal(
      isExpandedSegmentWalkable(route.points[i - 1].x, route.points[i - 1].y, route.points[i].x, route.points[i].y),
      true,
      'Every segment on Quiet Hideout route must stay on walkable hideout land',
    );
  }

  // Cross-island route (Quiet Hideout -> Main Island) MUST be rejected (zero walking across water!)
  const cross = findExpandedRoute(
    { x: DOCK_BOARDING_ANCHORS.hideout.x, y: DOCK_BOARDING_ANCHORS.hideout.y },
    { x: DOCK_BOARDING_ANCHORS.main.x, y: DOCK_BOARDING_ANCHORS.main.y },
  );
  assert.equal(cross.valid, false, 'Must NEVER route across water between islands');
  assert.equal(isExpandedSegmentWalkable(992, 1382, 556, 846), false);
});

test('23J.3D: disembarked actors on Quiet Hideout Island explore normally, stay on valid hideout land, and can walk back to hideout-dock', () => {
  let seed = 42;
  const rng = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const motion = new WorldMotion2D({ rng, restMinMs: 200, restMaxMs: 400 });
  const walkSpec = { sheet: 'walk.png', columns: 4, rows: 2, frameSize: 128 };
  const workers = [
    { key: 'p1', status: 'idle', decoration: null, animation: 'idle', walk: walkSpec },
    { key: 'p2', status: 'idle', decoration: null, animation: 'idle', walk: walkSpec },
  ];
  motion.sync({ space: 's1', workers, visible: true, now: 1000 });

  // Disembark both passengers onto Quiet Hideout dock
  assert.equal(motion.disembarkFerry('p1', { x: 992, y: 1382, region: 'hideout-dock' }, 1100), true);
  assert.equal(motion.disembarkFerry('p2', { x: 1036, y: 1384, region: 'hideout-dock' }, 1100), true);

  const visitedRegions = new Set();
  let sawWalking = false;
  let now = 1100;
  for (let step = 0; step < 260; step++) {
    now += 50;
    motion.sync({ space: 's1', workers, visible: true, now });
    motion.tick(50, now);
    for (const key of ['p1', 'p2']) {
      const pos = motion.position(key);
      assert.equal(isExpandedPointWalkable(pos.x, pos.y), true, `Actor ${key} left walkable hideout land at (${pos.x},${pos.y})`);
      assert.equal(islandAt(pos.x, pos.y), 'quiet-hideout', `Actor ${key} teleported off Quiet Hideout!`);
      visitedRegions.add(pos.region);
      if (pos.state === 'walk') sawWalking = true;
    }
  }

  assert.equal(sawWalking, true, 'Disembarked Quiet Hideout actors must resume normal walking');
  assert.ok(visitedRegions.size >= 2, `Expected exploration across multiple hideout regions, visited: ${[...visitedRegions].join(', ')}`);
  assert.equal(motion.stats.invalidStepsRejected, 0, 'Zero invalid steps on Quiet Hideout');

  // Verify proximity avoid step and ferry-approach walk back to hideout-dock both succeed on Quiet Hideout!
  const p1Pos = motion.position('p1');
  const avoid = findSafeAvoidDestination({ key: 'p1', x: 1156, y: 1404 }, { x: 1170, y: 1404 }, null);
  assert.ok(avoid, 'Mouse proximity avoid must find valid walkable hideout step');
  assert.equal(islandAt(avoid.x, avoid.y), 'quiet-hideout');

  const approach = motion.requestProximityStep('p1', { x: DOCK_BOARDING_ANCHORS.hideout.x, y: DOCK_BOARDING_ANCHORS.hideout.y }, {
    purpose: 'ferry-approach',
    now: now + 50,
  });
  assert.equal(approach.ok || Math.hypot(p1Pos.x - DOCK_BOARDING_ANCHORS.hideout.x, p1Pos.y - DOCK_BOARDING_ANCHORS.hideout.y) <= 2, true,
    'Actor on Quiet Hideout must be able to walk back to hideout-dock for return ferry');
});

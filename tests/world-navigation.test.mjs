import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ANCHORS,
  GROUND_FOOTPRINT_RADIUS,
  ISLAND_SPAWNS,
  MAP_HEIGHT,
  MAP_WIDTH,
  OBSTACLES,
  UNAVAILABLE_REGIONS,
  WALKABLE_REGIONS,
  WAYPOINT_EDGES,
  WAYPOINTS,
  debugSampleRoutes,
  findRoute,
  isPointWalkable,
  isSegmentWalkable,
  obstacleAt,
  regionAt,
} from '../mods/pixel-mine/world-navigation.js';

test('map dimensions and navigation collections are well-formed', () => {
  assert.equal(MAP_WIDTH, 1536);
  assert.equal(MAP_HEIGHT, 1024);
  assert.ok(GROUND_FOOTPRINT_RADIUS >= 12);
  assert.ok(WALKABLE_REGIONS.length >= 10);
  assert.ok(OBSTACLES.length >= 8);
  assert.equal(ISLAND_SPAWNS.length, 7);
  assert.equal(ANCHORS.length, 7);
  assert.ok(WAYPOINTS.length >= 20);
  assert.ok(WAYPOINT_EDGES.length >= 20);
  assert.equal(UNAVAILABLE_REGIONS.length, 2);
});

test('all 7 island spawns are grounded on valid walkable regions, obstacle-free, and distributed across the island', () => {
  const regions = new Set();
  for (const spawn of ISLAND_SPAWNS) {
    assert.equal(regionAt(spawn.x, spawn.y), spawn.region, `${spawn.id} region mismatch`);
    assert.equal(obstacleAt(spawn.x, spawn.y, GROUND_FOOTPRINT_RADIUS), null, `${spawn.id} collides with obstacle`);
    assert.equal(isPointWalkable(spawn.x, spawn.y), true, `${spawn.id} not walkable`);
    regions.add(spawn.region);
  }
  assert.ok(regions.size >= 5, `expected spawns distributed across >=5 regions, got ${regions.size}`);

  for (let i = 0; i < ISLAND_SPAWNS.length; i++) {
    for (let j = i + 1; j < ISLAND_SPAWNS.length; j++) {
      const a = ISLAND_SPAWNS[i];
      const b = ISLAND_SPAWNS[j];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      assert.ok(dist >= 100, `spawns ${a.id} and ${b.id} too close (${Math.round(dist)}px)`);
    }
  }
});

test('all 7 anchors and approach points are walkable and reachable from Torii Courtyard', () => {
  const origin = { x: 736, y: 548 };
  for (const anchor of ANCHORS) {
    assert.equal(regionAt(anchor.x, anchor.y), anchor.region, `anchor ${anchor.id} region mismatch`);
    assert.equal(isPointWalkable(anchor.x, anchor.y), true, `anchor ${anchor.id} not walkable`);
    for (const pt of anchor.approach) {
      assert.equal(isPointWalkable(pt.x, pt.y), true, `anchor ${anchor.id} approach not walkable`);
      const route = findRoute(origin, pt);
      assert.equal(route.valid, true, `anchor ${anchor.id} unreachable: ${route.reason}`);
    }
  }
});

test('all waypoints and waypoint edges pass point and continuous segment walkability with ground footprint clearance', () => {
  const byId = new Map(WAYPOINTS.map(wp => [wp.id, wp]));
  for (const wp of WAYPOINTS) {
    assert.equal(isPointWalkable(wp.x, wp.y), true, `waypoint ${wp.id} (${wp.x},${wp.y}) not walkable (region=${regionAt(wp.x, wp.y)}, obs=${obstacleAt(wp.x, wp.y, GROUND_FOOTPRINT_RADIUS)})`);
  }
  for (const [aId, bId] of WAYPOINT_EDGES) {
    const a = byId.get(aId);
    const b = byId.get(bId);
    assert.ok(a && b, `missing waypoint in edge ${aId} -> ${bId}`);
    assert.equal(
      isSegmentWalkable(a.x, a.y, b.x, b.y),
      true,
      `edge ${aId} (${a.x},${a.y}) -> ${bId} (${b.x},${b.y}) failed segment walkability`
    );
  }
});

test('obstacles and ground footprint clearance reject interior points and near-edge collisions', () => {
  // Torii left pillar: x 644..682, y 492..526
  assert.equal(obstacleAt(660, 510, 0), 'torii-left-pillar');
  assert.equal(isPointWalkable(660, 510), false);
  assert.equal(isPointWalkable(636, 510), false); // 8px from pillar < 14px clearance
  assert.equal(isPointWalkable(620, 510), true);  // 24px from pillar > 14px clearance

  // Koi pond water
  assert.equal(obstacleAt(1120, 600, 0), 'koi-pond');
  assert.equal(isPointWalkable(1120, 600), false);

  // Sea, sky, out-of-bounds
  assert.equal(isPointWalkable(120, 920), false);
  assert.equal(isPointWalkable(768, 40), false);
  assert.equal(isPointWalkable(-10, 500), false);
  assert.equal(isPointWalkable(1600, 500), false);
});

test('continuous segment validation rejects straight shortcuts crossing obstacles or non-walkable gaps', () => {
  // Straight line across Torii left pillar between two walkable courtyard points
  assert.equal(isPointWalkable(600, 510), true);
  assert.equal(isPointWalkable(720, 510), true);
  assert.equal(isSegmentWalkable(600, 510, 720, 510), false);

  // Straight line from Workshop directly to Shrine Terrace crosses non-walkable cliff/trees
  assert.equal(isPointWalkable(286, 406), true);
  assert.equal(isPointWalkable(736, 266), true);
  assert.equal(isSegmentWalkable(286, 406, 736, 266), false);
});

test('deterministic routing connects across stairs, west paths, and red bridge with every segment walkable', () => {
  const workshopToGazebo = findRoute({ x: 286, y: 406 }, { x: 1152, y: 496 });
  assert.equal(workshopToGazebo.valid, true, `Workshop -> Gazebo failed: ${workshopToGazebo.reason}`);
  assert.ok(workshopToGazebo.points.length >= 6);
  assert.ok(workshopToGazebo.regions.includes('workshop-path'));
  assert.ok(workshopToGazebo.regions.includes('west-path'));
  assert.ok(workshopToGazebo.regions.includes('torii-courtyard'));
  assert.ok(workshopToGazebo.regions.includes('red-bridge'));
  assert.ok(workshopToGazebo.regions.includes('gazebo-plaza'));

  for (let i = 1; i < workshopToGazebo.points.length; i++) {
    const a = workshopToGazebo.points[i - 1];
    const b = workshopToGazebo.points[i];
    assert.equal(isSegmentWalkable(a.x, a.y, b.x, b.y), true, `route segment ${i - 1}->${i} failed walkability`);
  }

  // Deterministic check: repeated call produces identical points and distance.
  const repeat = findRoute({ x: 286, y: 406 }, { x: 1152, y: 496 });
  assert.deepEqual(repeat, workshopToGazebo);

  const shrineToDock = findRoute({ x: 736, y: 266 }, { x: 716, y: 836 });
  assert.equal(shrineToDock.valid, true, `Shrine -> Dock failed: ${shrineToDock.reason}`);
  assert.ok(shrineToDock.regions.includes('shrine-terrace'));
  assert.ok(shrineToDock.regions.includes('upper-stairs'));
  assert.ok(shrineToDock.regions.includes('torii-courtyard'));
  assert.ok(shrineToDock.regions.includes('lower-stairs'));
  assert.ok(shrineToDock.regions.includes('wooden-dock'));
});

test('routing explicitly rejects water, obstacles, decorative offshore islet, and disconnected mine trail', () => {
  const origin = { x: 736, y: 548 };
  const blockedTargets = [
    { label: 'sea', x: 120, y: 920 },
    { label: 'koi-pond', x: 1120, y: 600 },
    { label: 'torii-pillar', x: 660, y: 510 },
    { label: 'offshore-islet', x: 1320, y: 860 },
    { label: 'mine-trail', x: 1296, y: 336 },
  ];
  for (const target of blockedTargets) {
    const res = findRoute(origin, { x: target.x, y: target.y });
    assert.equal(res.valid, false, `expected route to ${target.label} to be rejected`);
    assert.ok(typeof res.reason === 'string' && res.reason.length > 0);
  }
});

test('debugSampleRoutes returns verified valid and rejected sample sets', () => {
  const samples = debugSampleRoutes();
  assert.equal(samples.valid.length, 2);
  assert.equal(samples.rejected.length, 3);
  for (const s of samples.valid) {
    assert.equal(s.route.valid, true, `sample ${s.id} should be valid`);
  }
  for (const s of samples.rejected) {
    assert.equal(s.route.valid, false, `sample ${s.id} should be rejected`);
  }
});

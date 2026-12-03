// Versioned expanded world geometry, terrain classification, Quiet Hideout Island navigation,
// dock/shore anchors, and ferry channel clearance validation for Phase 23 (Task 23E.2).
// Anchors original sakura-island-v3.png (1536 x 1024) untouched at (0, 0) inside the
// 1536 x 1568 navigable world (Option 2 — Bottom-Right). Zero main-island coordinate shift.

import {
  GROUND_FOOTPRINT_RADIUS,
  MAP_HEIGHT,
  MAP_WIDTH,
  OBSTACLES,
  WALKABLE_REGIONS,
  findRoute,
  isPointWalkable,
  obstacleAt,
  pointInPolygon,
  regionAt,
} from './world-navigation.js';
import { ISLAND_HORIZON_Y } from './world-background.js';

export const TERRAIN_SCHEMA_VERSION = 1;
export const BASE_MAP_WIDTH = MAP_WIDTH;   // 1536
export const BASE_MAP_HEIGHT = MAP_HEIGHT; // 1024
export const EXPANDED_WORLD_WIDTH = 1536;
export const EXPANDED_WORLD_HEIGHT = 1568;

export const EXPANDED_ART_DIR = 'mods/pixel-mine/art/experimental/';

export const QUIET_HIDEOUT_PLACEMENT = Object.freeze({
  id: 'quiet-hideout-island',
  asset: EXPANDED_ART_DIR + 'quiet-hideout-island.png',
  x: 928,
  y: 1168,
  w: 512,
  h: 352,
});

export const MAIN_DOCK_WATER_PATCH = Object.freeze({
  id: 'main-dock-water-patch',
  asset: EXPANDED_ART_DIR + 'main-dock-water-patch.png',
  x: 324,
  y: 838,
  w: 216,
  h: 166,
});

export const FERRY_BOAT_SPEC = Object.freeze({
  id: 'ferry-boat',
  asset: EXPANDED_ART_DIR + 'ferry-boat.png',
  w: 256,
  h: 128,
  cellW: 128,
  cellH: 128,
  pivotX: 64,
  pivotY: 92,
  hullRx: 64,
  hullRy: 36,
});

export const EXPANDED_WORLD_ASSETS = Object.freeze([
  QUIET_HIDEOUT_PLACEMENT,
  MAIN_DOCK_WATER_PATCH,
  FERRY_BOAT_SPEC,
]);

// Seamless ocean blend strips across y = 1024 (between sakura-island-v3.png #0D2B6E and ocean.png #0D2B6C).
// Zero modification to source PNGs; pure translucent composition bands.
export const OCEAN_SEAM_BLEND_BANDS = Object.freeze([
  Object.freeze({ y: 1014, h: 4, color: '#0D2B6D', opacity: 0.14 }),
  Object.freeze({ y: 1018, h: 4, color: '#0D2B6D', opacity: 0.24 }),
  Object.freeze({ y: 1022, h: 4, color: '#0D2B6D', opacity: 0.28 }),
  Object.freeze({ y: 1026, h: 4, color: '#0D2B6D', opacity: 0.20 }),
  Object.freeze({ y: 1030, h: 4, color: '#0D2B6D', opacity: 0.10 }),
]);

// Walkable polygons aligned directly to approved quiet-hideout-island.png at (928, 1168).
export const HIDEOUT_WALKABLE_REGIONS = Object.freeze([
  Object.freeze({
    id: 'hideout-dock',
    label: 'Hideout Wooden Dock',
    island: 'quiet-hideout',
    terrain: 'dock',
    zone: 'hideout-dock',
    polygon: [[948, 1362], [1074, 1362], [1074, 1402], [948, 1402]],
  }),
  Object.freeze({
    id: 'hideout-garden',
    label: 'Hideout Sakura Garden',
    island: 'quiet-hideout',
    terrain: 'land',
    zone: 'hideout-garden',
    polygon: [[1072, 1354], [1310, 1354], [1310, 1436], [1072, 1436]],
  }),
  Object.freeze({
    id: 'hideout-shelter',
    label: 'Quiet Wooden Shelter',
    island: 'quiet-hideout',
    terrain: 'land',
    zone: 'hideout-shelter',
    polygon: [[1262, 1344], [1352, 1344], [1352, 1374], [1262, 1374]],
  }),
]);

// Static ground obstacle footprints on Quiet Hideout Island.
export const HIDEOUT_OBSTACLES = Object.freeze([
  Object.freeze({
    id: 'hideout-sakura-trunk',
    label: 'Hideout Sakura Trunk',
    polygon: [[1136, 1302], [1192, 1302], [1192, 1354], [1136, 1354]],
  }),
  Object.freeze({
    id: 'hideout-lantern',
    label: 'Hideout Stone Lantern',
    polygon: [[1104, 1312], [1142, 1312], [1142, 1366], [1104, 1366]],
  }),
  Object.freeze({
    id: 'hideout-bench',
    label: 'Hideout Wooden Bench',
    polygon: [[1204, 1338], [1264, 1338], [1264, 1378], [1204, 1378]],
  }),
]);

// Disconnected Quiet Hideout waypoint graph (zero land edges to Main Island).
export const HIDEOUT_WAYPOINTS = Object.freeze([
  Object.freeze({ id: 'wp-hideout-dock', x: 992, y: 1382, region: 'hideout-dock' }),
  Object.freeze({ id: 'wp-hideout-dock-east', x: 1068, y: 1382, region: 'hideout-dock' }),
  Object.freeze({ id: 'wp-hideout-garden-w', x: 1126, y: 1396, region: 'hideout-garden' }),
  Object.freeze({ id: 'wp-hideout-garden-c', x: 1216, y: 1404, region: 'hideout-garden' }),
  Object.freeze({ id: 'wp-hideout-rest', x: 1236, y: 1396, region: 'hideout-garden' }),
  Object.freeze({ id: 'wp-hideout-garden-e', x: 1296, y: 1398, region: 'hideout-garden' }),
  Object.freeze({ id: 'wp-hideout-shelter', x: 1300, y: 1362, region: 'hideout-shelter' }),
]);

export const HIDEOUT_WAYPOINT_EDGES = Object.freeze([
  ['wp-hideout-dock', 'wp-hideout-dock-east'],
  ['wp-hideout-dock-east', 'wp-hideout-garden-w'],
  ['wp-hideout-garden-w', 'wp-hideout-garden-c'],
  ['wp-hideout-garden-c', 'wp-hideout-rest'],
  ['wp-hideout-rest', 'wp-hideout-garden-e'],
  ['wp-hideout-garden-c', 'wp-hideout-garden-e'],
  ['wp-hideout-garden-e', 'wp-hideout-shelter'],
]);

// Dock boarding & shore transition anchors (used by 23E.2 validation, 23F swimming, 23G ferry).
export const DOCK_BOARDING_ANCHORS = Object.freeze({
  main: Object.freeze({ id: 'dock-main-board', island: 'main-island', region: 'wooden-dock', x: 556, y: 846, facing: 'left' }),
  hideout: Object.freeze({ id: 'dock-hideout-board', island: 'quiet-hideout', region: 'hideout-dock', x: 992, y: 1382, facing: 'left' }),
});

export const SHORE_EXIT_ANCHORS = Object.freeze([
  Object.freeze({ id: 'shore-main-dock-w', island: 'main-island', region: 'wooden-dock', x: 556, y: 846 }),
  Object.freeze({ id: 'shore-main-dock-c', island: 'main-island', region: 'wooden-dock', x: 716, y: 836 }),
  Object.freeze({ id: 'shore-main-tea', island: 'main-island', region: 'tea-house-patio', x: 264, y: 650 }),
  Object.freeze({ id: 'shore-main-gazebo', island: 'main-island', region: 'gazebo-plaza', x: 1152, y: 496 }),
  Object.freeze({ id: 'shore-hideout-dock', island: 'quiet-hideout', region: 'hideout-dock', x: 992, y: 1382 }),
  Object.freeze({ id: 'shore-hideout-garden', island: 'quiet-hideout', region: 'hideout-garden', x: 1180, y: 1404 }),
]);

export const HIDEOUT_INTERACTION_ANCHORS = Object.freeze([
  Object.freeze({ id: 'hideout-anchor-dock', zone: 'hideout-dock', region: 'hideout-dock', x: 992, y: 1382, facing: 'left' }),
  Object.freeze({ id: 'hideout-anchor-garden', zone: 'hideout-garden', region: 'hideout-garden', x: 1156, y: 1404, facing: 'right' }),
  Object.freeze({ id: 'hideout-anchor-rest', zone: 'hideout-rest', region: 'hideout-garden', x: 1236, y: 1396, facing: 'right' }),
  Object.freeze({ id: 'hideout-anchor-shelter', zone: 'hideout-shelter', region: 'hideout-shelter', x: 1300, y: 1362, facing: 'left' }),
]);

// Scenic local exploration destinations on Quiet Hideout Island (all verified inside HIDEOUT_WALKABLE_REGIONS).
export const HIDEOUT_SCENIC_DESTINATIONS = Object.freeze([
  Object.freeze({ id: 'hideout-dock-west', x: 992, y: 1382, region: 'hideout-dock', offThoroughfare: true }),
  Object.freeze({ id: 'hideout-dock-east', x: 1068, y: 1382, region: 'hideout-dock', offThoroughfare: false }),
  Object.freeze({ id: 'hideout-garden-west', x: 1126, y: 1396, region: 'hideout-garden', offThoroughfare: true }),
  Object.freeze({ id: 'hideout-garden-center', x: 1156, y: 1404, region: 'hideout-garden', offThoroughfare: true }),
  Object.freeze({ id: 'hideout-garden-rest', x: 1236, y: 1396, region: 'hideout-garden', offThoroughfare: true }),
  Object.freeze({ id: 'hideout-shelter-porch', x: 1300, y: 1362, region: 'hideout-shelter', offThoroughfare: true }),
]);

// Bidirectional open-sea ferry route waypoints (validated for Rx=64, Ry=36 hull clearance).
// Docked-only in 23E.2; live ferry motion follows in 23G.
export const FERRY_ROUTE_WAYPOINTS = Object.freeze([
  Object.freeze({ id: 'F0', role: 'main-mooring', x: 424, y: 932 }),
  Object.freeze({ id: 'F1', role: 'south-channel', x: 468, y: 1124 }),
  Object.freeze({ id: 'F2', role: 'mid-channel', x: 684, y: 1316 }),
  Object.freeze({ id: 'F3', role: 'hideout-mooring', x: 880, y: 1396 }),
]);

// Approximate main-island & hideout landmass bounding exclusions for hull clearance verification.
const FERRY_EXCLUSION_POLYGONS = Object.freeze([
  // Preserved decorative offshore islet
  [[1156, 742], [1476, 742], [1476, 992], [1156, 992]],
  // Main wooden dock pilings/planks east of mooring
  [[504, 788], [792, 788], [792, 876], [504, 876]],
  // Quiet Hideout rock mass east of its dock mooring
  [[1024, 1240], [1428, 1240], [1428, 1510], [1024, 1510]],
]);

export const SEMANTIC_ZONE_BY_REGION = Object.freeze({
  'shrine-terrace': 'shrine-terrace',
  'upper-stairs': 'transit',
  'torii-courtyard': 'torii-courtyard',
  'lower-stairs': 'transit',
  'lower-landing': 'lower-landing',
  'wooden-dock': 'wooden-dock',
  'west-path': 'transit',
  'tea-house-patio': 'tea-house-patio',
  'west-upper-path': 'transit',
  'workshop-path': 'workshop-path',
  'red-bridge': 'red-bridge',
  'gazebo-plaza': 'gazebo-plaza',
  'hideout-dock': 'hideout-dock',
  'hideout-garden': 'hideout-garden',
  'hideout-shelter': 'hideout-shelter',
});

export function worldBounds({ expanded = true } = {}) {
  return expanded
    ? { width: EXPANDED_WORLD_WIDTH, height: EXPANDED_WORLD_HEIGHT }
    : { width: BASE_MAP_WIDTH, height: BASE_MAP_HEIGHT };
}

function pointToSegmentDistSq(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq)) : 0;
  return (px - (ax + t * dx)) ** 2 + (py - (ay + t * dy)) ** 2;
}

function distToPolygon(x, y, polygon) {
  if (pointInPolygon(x, y, polygon)) return 0;
  let minSq = Infinity;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [ax, ay] = polygon[j];
    const [bx, by] = polygon[i];
    const dSq = pointToSegmentDistSq(x, y, ax, ay, bx, by);
    if (dSq < minSq) minSq = dSq;
  }
  return Math.sqrt(minSq);
}

export function hideoutRegionAt(x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  for (const reg of HIDEOUT_WALKABLE_REGIONS) {
    if (pointInPolygon(x, y, reg.polygon)) return reg.id;
  }
  return null;
}

export function hideoutObstacleAt(x, y, clearance = 0) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  for (const obs of HIDEOUT_OBSTACLES) {
    if (distToPolygon(x, y, obs.polygon) <= clearance) return obs.id;
  }
  return null;
}

export function expandedRegionAt(x, y, { expanded = true } = {}) {
  const main = regionAt(x, y);
  if (main) return main;
  if (!expanded) return null;
  return hideoutRegionAt(x, y);
}

export function islandAt(x, y, { expanded = true } = {}) {
  if (regionAt(x, y)) return 'main-island';
  if (expanded && hideoutRegionAt(x, y)) return 'quiet-hideout';
  return null;
}

export function isExpandedPointWalkable(x, y, { clearance = GROUND_FOOTPRINT_RADIUS, expanded = true } = {}) {
  if (isPointWalkable(x, y, { clearance })) return true;
  if (!expanded) return false;
  if (!hideoutRegionAt(x, y)) return false;
  if (hideoutObstacleAt(x, y, clearance)) return false;
  return true;
}

// Swept segment walkability across either Main Island or Quiet Hideout Island.
// Enforces same-island endpoints so characters can NEVER walk across ocean water between islands.
export function isExpandedSegmentWalkable(ax, ay, bx, by, { clearance = GROUND_FOOTPRINT_RADIUS, step = 4, expanded = true } = {}) {
  const islandA = islandAt(ax, ay, { expanded });
  const islandB = islandAt(bx, by, { expanded });
  if (!islandA || !islandB || islandA !== islandB) return false;
  if (!isExpandedPointWalkable(ax, ay, { clearance, expanded }) ||
      !isExpandedPointWalkable(bx, by, { clearance, expanded })) return false;
  const dist = Math.hypot(bx - ax, by - ay);
  const steps = Math.max(1, Math.ceil(dist / Math.max(1, step)));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const sx = ax + (bx - ax) * t;
    const sy = ay + (by - ay) * t;
    if (!isExpandedPointWalkable(sx, sy, { clearance, expanded })) return false;
  }
  return true;
}

// Versioned terrain classification with strict precedence:
// bridge/dock > land/shore > water; obstacles block walking; out-of-bounds & sky are non-navigable.
export function classifyTerrain(x, y, { expanded = true, clearance = GROUND_FOOTPRINT_RADIUS } = {}) {
  const bounds = worldBounds({ expanded });
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > bounds.width || y < 0 || y > bounds.height) {
    return Object.freeze({ kind: 'out-of-bounds', walkable: false, swimmable: false, island: null, region: null, zone: null });
  }

  // 1. Bridge & Dock take explicit precedence over water
  const reg = expandedRegionAt(x, y, { expanded });
  if (reg === 'red-bridge') {
    const obs = obstacleAt(x, y, clearance);
    if (!obs) {
      return Object.freeze({ kind: 'bridge', walkable: true, swimmable: false, island: 'main-island', region: reg, zone: 'red-bridge' });
    }
  }
  if (reg === 'wooden-dock' || reg === 'hideout-dock') {
    const island = reg === 'wooden-dock' ? 'main-island' : 'quiet-hideout';
    const obs = island === 'main-island' ? obstacleAt(x, y, clearance) : hideoutObstacleAt(x, y, clearance);
    if (!obs) {
      return Object.freeze({ kind: 'dock', walkable: true, swimmable: false, island, region: reg, zone: reg });
    }
  }

  // 2. Obstacles (koi-pond classified as water, other obstacles block land)
  const mainObs = obstacleAt(x, y, clearance);
  if (mainObs === 'koi-pond') {
    return Object.freeze({ kind: 'water', walkable: false, swimmable: true, island: null, region: null, zone: 'koi-pond' });
  }
  if (mainObs) {
    return Object.freeze({ kind: 'obstacle', walkable: false, swimmable: false, island: mainObs === 'offshore-islet' ? null : 'main-island', region: null, zone: mainObs });
  }
  if (expanded) {
    const hObs = hideoutObstacleAt(x, y, clearance);
    if (hObs) {
      return Object.freeze({ kind: 'obstacle', walkable: false, swimmable: false, island: 'quiet-hideout', region: null, zone: hObs });
    }
  }

  // 3. Walkable Land / Shore
  if (reg) {
    const island = regionAt(x, y) ? 'main-island' : 'quiet-hideout';
    const isShore = reg === 'lower-landing' || reg === 'tea-house-patio' || reg === 'gazebo-plaza' || reg === 'hideout-garden';
    return Object.freeze({
      kind: isShore ? 'shore' : 'land',
      walkable: true,
      swimmable: false,
      island,
      region: reg,
      zone: SEMANTIC_ZONE_BY_REGION[reg] ?? reg,
    });
  }

  // 4. Sky above horizon vs navigable sea water
  if (y < ISLAND_HORIZON_Y) {
    return Object.freeze({ kind: 'sky', walkable: false, swimmable: false, island: null, region: null, zone: null });
  }
  return Object.freeze({ kind: 'water', walkable: false, swimmable: true, island: null, region: null, zone: 'sea' });
}

// Land-only route finder across Main Island or Quiet Hideout Island.
// Explicitly refuses cross-island land routes so no actor ever walks across open water.
export function findExpandedRoute(start, goal, { clearance = GROUND_FOOTPRINT_RADIUS, step = 6, expanded = true } = {}) {
  const startIsland = islandAt(start?.x, start?.y, { expanded });
  const goalIsland = islandAt(goal?.x, goal?.y, { expanded });
  if (!startIsland || !goalIsland) {
    return { valid: false, reason: 'off-ground', points: [] };
  }
  if (startIsland !== goalIsland) {
    return { valid: false, reason: 'disconnected-island-water-barrier', points: [] };
  }
  if (startIsland === 'main-island') {
    return findRoute(start, goal, { clearance, step });
  }

  // Quiet Hideout intra-island route (small connected graph)
  if (!isExpandedPointWalkable(start.x, start.y, { clearance, expanded }) ||
      !isExpandedPointWalkable(goal.x, goal.y, { clearance, expanded })) {
    return { valid: false, reason: 'hideout-obstacle', points: [] };
  }
  const segClear = (ax, ay, bx, by) => {
    const dist = Math.hypot(bx - ax, by - ay);
    const steps = Math.max(1, Math.ceil(dist / step));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (!isExpandedPointWalkable(ax + (bx - ax) * t, ay + (by - ay) * t, { clearance, expanded })) return false;
    }
    return true;
  };
  if (segClear(start.x, start.y, goal.x, goal.y)) {
    return {
      valid: true,
      points: [{ x: start.x, y: start.y }, { x: goal.x, y: goal.y }],
      distance: Math.round(Math.hypot(goal.x - start.x, goal.y - start.y)),
      regions: [...new Set([hideoutRegionAt(start.x, start.y), hideoutRegionAt(goal.x, goal.y)].filter(Boolean))],
    };
  }
  // Route via nearest Quiet Hideout waypoints (BFS/Dijkstra on 6-node graph)
  const wpById = new Map(HIDEOUT_WAYPOINTS.map(w => [w.id, w]));
  const adj = new Map(HIDEOUT_WAYPOINTS.map(w => [w.id, []]));
  for (const [a, b] of HIDEOUT_WAYPOINT_EDGES) {
    const wa = wpById.get(a), wb = wpById.get(b);
    const d = Math.hypot(wb.x - wa.x, wb.y - wa.y);
    adj.get(a).push({ id: b, cost: d });
    adj.get(b).push({ id: a, cost: d });
  }
  const nearest = pt => [...HIDEOUT_WAYPOINTS].sort((a, b) => Math.hypot(a.x - pt.x, a.y - pt.y) - Math.hypot(b.x - pt.x, b.y - pt.y))[0];
  const sWp = nearest(start);
  const gWp = nearest(goal);
  const dist = new Map([[sWp.id, 0]]);
  const prev = new Map();
  const seen = new Set();
  while (seen.size < HIDEOUT_WAYPOINTS.length) {
    let cur = null, bestD = Infinity;
    for (const [id, d] of dist) {
      if (!seen.has(id) && d < bestD) { bestD = d; cur = id; }
    }
    if (!cur || cur === gWp.id) break;
    seen.add(cur);
    for (const nb of adj.get(cur) ?? []) {
      const nd = bestD + nb.cost;
      if (nd < (dist.get(nb.id) ?? Infinity)) {
        dist.set(nb.id, nd);
        prev.set(nb.id, cur);
      }
    }
  }
  if (!dist.has(gWp.id)) return { valid: false, reason: 'no-hideout-path', points: [] };
  const chain = [];
  for (let cur = gWp.id; cur; cur = prev.get(cur)) chain.push(wpById.get(cur));
  chain.reverse();
  const pts = [{ x: start.x, y: start.y }, ...chain.map(w => ({ x: w.x, y: w.y })), { x: goal.x, y: goal.y }];
  let total = 0;
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  return {
    valid: true,
    points: pts,
    distance: Math.round(total),
    regions: [...new Set(pts.map(p => hideoutRegionAt(p.x, p.y)).filter(Boolean))],
  };
}

// Validate that the two-way ferry route maintains hull clearance from rocks, docks, and islets.
export function validateFerryRouteClearance(waypoints = FERRY_ROUTE_WAYPOINTS) {
  const issues = [];
  for (let i = 0; i < waypoints.length; i++) {
    const p = waypoints[i];
    if (p.x < FERRY_BOAT_SPEC.hullRx || p.x > EXPANDED_WORLD_WIDTH - FERRY_BOAT_SPEC.hullRx ||
        p.y < ISLAND_HORIZON_Y + FERRY_BOAT_SPEC.hullRy || p.y > EXPANDED_WORLD_HEIGHT - FERRY_BOAT_SPEC.hullRy) {
      issues.push({ id: p.id, reason: 'out-of-sea-bounds' });
    }
    if (classifyTerrain(p.x, p.y, { expanded: true }).kind !== 'water') {
      issues.push({ id: p.id, reason: 'waypoint-not-water' });
    }
    for (const poly of FERRY_EXCLUSION_POLYGONS) {
      if (distToPolygon(p.x, p.y, poly) < FERRY_BOAT_SPEC.hullRy) {
        issues.push({ id: p.id, reason: 'hull-too-close-to-land' });
      }
    }
  }
  return { ok: issues.length === 0, issues };
}

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

export function validExpandedAssetPng(bytes, spec) {
  if (!bytes || bytes.length < 33 || !spec) return false;
  if (!PNG_SIGNATURE.every((b, i) => bytes[i] === b)) return false;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(8) !== 13 || view.getUint32(12) !== 0x49484452) return false;
  if (view.getUint32(16) !== spec.w || view.getUint32(20) !== spec.h) return false;
  if (bytes[24] !== 8 || bytes[25] !== 6) return false;
  return true;
}

export async function loadExpandedWorldAssets(
  read,
  warn = msg => console.warn(msg),
  assets = EXPANDED_WORLD_ASSETS,
) {
  const verified = new Set();
  await Promise.all(assets.map(async spec => {
    try {
      if (spec && typeof spec.asset === 'string' && validExpandedAssetPng(await read(spec.asset), spec)) {
        verified.add(spec.id);
        return;
      }
    } catch {}
    warn('Pixel Mine expanded world asset unavailable for ' + (spec?.id ?? 'unknown') + '. Falling back to main island bounds.');
  }));
  return verified;
}

export function isExpandedWorldReady(verifiedSet) {
  return !!verifiedSet &&
    verifiedSet.has(QUIET_HIDEOUT_PLACEMENT.id) &&
    verifiedSet.has(MAIN_DOCK_WATER_PATCH.id) &&
    verifiedSet.has(FERRY_BOAT_SPEC.id);
}

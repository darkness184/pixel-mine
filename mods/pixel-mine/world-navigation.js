// Renderer-independent navigation model for Sakura Island V3 (1536 x 1024 canonical map space).
// All coordinates are source-image pixels (0..1536 x 0..1024), completely independent of camera
// mode, pan offset, or sidebar width.

export const MAP_WIDTH = 1536;
export const MAP_HEIGHT = 1024;
export const GROUND_FOOTPRINT_RADIUS = 14; // Map-space ground collision clearance (~28px diameter)

// Precise connected walkable polygons derived directly from mods/pixel-mine/art/experimental/sakura-island-v3.png.
export const WALKABLE_REGIONS = Object.freeze([
  Object.freeze({
    id: 'shrine-terrace',
    label: 'Shrine Terrace',
    polygon: [[518, 244], [946, 244], [946, 290], [518, 290]],
  }),
  Object.freeze({
    id: 'upper-stairs',
    label: 'Upper Stairs',
    polygon: [[664, 282], [804, 282], [804, 360], [664, 360]],
  }),
  Object.freeze({
    id: 'torii-courtyard',
    label: 'Torii Courtyard',
    polygon: [[546, 352], [958, 352], [958, 540], [912, 604], [562, 604], [546, 540]],
  }),
  Object.freeze({
    id: 'lower-stairs',
    label: 'Lower Stairs',
    polygon: [[676, 596], [796, 596], [796, 712], [676, 712]],
  }),
  Object.freeze({
    id: 'lower-landing',
    label: 'Lower Landing',
    polygon: [[632, 704], [810, 704], [810, 792], [632, 792]],
  }),
  Object.freeze({
    id: 'wooden-dock',
    label: 'Wooden Dock',
    polygon: [[504, 788], [792, 788], [792, 876], [504, 876]],
  }),
  Object.freeze({
    id: 'west-path',
    label: 'West Stone Path',
    polygon: [[432, 650], [648, 706], [648, 742], [418, 686]],
  }),
  Object.freeze({
    id: 'tea-house-patio',
    label: 'Tea House Patio',
    polygon: [[216, 604], [488, 604], [488, 684], [216, 684]],
  }),
  Object.freeze({
    id: 'west-upper-path',
    label: 'West Upper Path',
    polygon: [[352, 412], [442, 412], [492, 500], [472, 614], [408, 614], [420, 508], [344, 444]],
  }),
  Object.freeze({
    id: 'workshop-path',
    label: 'Workshop Path',
    polygon: [[208, 376], [404, 376], [404, 438], [208, 438]],
  }),
  Object.freeze({
    id: 'red-bridge',
    label: 'Red Arched Bridge',
    polygon: [[946, 468], [1132, 468], [1132, 514], [946, 514]],
  }),
  Object.freeze({
    id: 'gazebo-plaza',
    label: 'Gazebo Plaza',
    polygon: [[1122, 462], [1302, 462], [1302, 518], [1122, 518]],
  }),
]);

// Static ground obstacle footprints (map-space polygons).
// Elevated canopies/roofs above walkable ground are rendering occlusion concerns, not ground blocks.
export const OBSTACLES = Object.freeze([
  Object.freeze({ id: 'torii-left-pillar', label: 'Torii Left Pillar', polygon: [[644, 492], [682, 492], [682, 526], [644, 526]] }),
  Object.freeze({ id: 'torii-right-pillar', label: 'Torii Right Pillar', polygon: [[790, 492], [828, 492], [828, 526], [790, 526]] }),
  Object.freeze({ id: 'courtyard-bench', label: 'Courtyard Bench', polygon: [[884, 412], [968, 412], [968, 470], [884, 470]] }),
  Object.freeze({ id: 'courtyard-sw-lantern', label: 'SW Lantern', polygon: [[572, 558], [620, 558], [620, 598], [572, 598]] }),
  Object.freeze({ id: 'courtyard-se-lantern', label: 'SE Lantern', polygon: [[874, 558], [922, 558], [922, 598], [874, 598]] }),
  Object.freeze({ id: 'dock-crates', label: 'Dock Crates', polygon: [[538, 788], [658, 788], [658, 824], [538, 824]] }),
  Object.freeze({ id: 'tea-table', label: 'Tea Table', polygon: [[318, 594], [402, 594], [402, 650], [318, 650]] }),
  Object.freeze({ id: 'gazebo-building', label: 'Gazebo Base', polygon: [[1182, 410], [1292, 410], [1292, 480], [1182, 480]] }),
  Object.freeze({ id: 'koi-pond', label: 'Koi Pond Water', polygon: [[980, 524], [1346, 524], [1346, 704], [980, 704]] }),
  Object.freeze({ id: 'offshore-islet', label: 'Decorative Offshore Islet', polygon: [[1156, 742], [1476, 742], [1476, 992], [1156, 992]] }),
]);

// Explicitly documented unavailable / disconnected regions (no fabricated bridge/cliff jumps).
export const UNAVAILABLE_REGIONS = Object.freeze([
  Object.freeze({
    id: 'mine-trail',
    label: 'Mine Trail (Disconnected by Cliff/Fence)',
    reason: 'disconnected-cliff',
    samplePoint: { x: 1296, y: 336 },
  }),
  Object.freeze({
    id: 'offshore-islet',
    label: 'Decorative Offshore Islet (Surrounded by Sea)',
    reason: 'water-barrier',
    samplePoint: { x: 1320, y: 860 },
  }),
]);

// Grounded interaction approach anchors (definitions only; no activity behaviors in Step 2).
export const ANCHORS = Object.freeze([
  Object.freeze({ id: 'anchor-shrine', label: 'Shrine Terrace', region: 'shrine-terrace', x: 736, y: 266, facing: 'right', capacity: 2, clearance: 24, approach: [{ x: 736, y: 268 }] }),
  Object.freeze({ id: 'anchor-torii', label: 'Torii Courtyard', region: 'torii-courtyard', x: 736, y: 548, facing: 'right', capacity: 3, clearance: 28, approach: [{ x: 736, y: 548 }] }),
  Object.freeze({ id: 'anchor-bench', label: 'Courtyard Bench', region: 'torii-courtyard', x: 854, y: 448, facing: 'right', capacity: 1, clearance: 22, approach: [{ x: 854, y: 448 }] }),
  Object.freeze({ id: 'anchor-tea-house', label: 'Tea House Patio', region: 'tea-house-patio', x: 264, y: 650, facing: 'right', capacity: 2, clearance: 22, approach: [{ x: 264, y: 650 }] }),
  Object.freeze({ id: 'anchor-workshop', label: 'Workshop Front', region: 'workshop-path', x: 286, y: 406, facing: 'right', capacity: 2, clearance: 22, approach: [{ x: 286, y: 406 }] }),
  Object.freeze({ id: 'anchor-dock', label: 'Wooden Dock', region: 'wooden-dock', x: 716, y: 836, facing: 'left', capacity: 2, clearance: 24, approach: [{ x: 716, y: 836 }] }),
  Object.freeze({ id: 'anchor-gazebo', label: 'Gazebo Bridge', region: 'gazebo-plaza', x: 1152, y: 496, facing: 'right', capacity: 2, clearance: 20, approach: [{ x: 1152, y: 496 }] }),
]);

// Seven verified, grounded map-space spawns distributed across the full island (not packed into one crop).
export const ISLAND_SPAWNS = Object.freeze([
  Object.freeze({ id: 'spawn-0', x: 736, y: 548, region: 'torii-courtyard', facing: 'right' }),
  Object.freeze({ id: 'spawn-1', x: 736, y: 266, region: 'shrine-terrace', facing: 'left' }),
  Object.freeze({ id: 'spawn-2', x: 716, y: 836, region: 'wooden-dock', facing: 'left' }),
  Object.freeze({ id: 'spawn-3', x: 264, y: 650, region: 'tea-house-patio', facing: 'right' }),
  Object.freeze({ id: 'spawn-4', x: 286, y: 406, region: 'workshop-path', facing: 'right' }),
  Object.freeze({ id: 'spawn-5', x: 854, y: 448, region: 'torii-courtyard', facing: 'left' }),
  Object.freeze({ id: 'spawn-6', x: 1152, y: 496, region: 'gazebo-plaza', facing: 'left' }),
]);

// Deterministic navigation waypoint graph covering all verified connected regions.
export const WAYPOINTS = Object.freeze([
  Object.freeze({ id: 'wp-shrine-w', x: 584, y: 266, region: 'shrine-terrace' }),
  Object.freeze({ id: 'wp-shrine-c', x: 736, y: 266, region: 'shrine-terrace' }),
  Object.freeze({ id: 'wp-shrine-e', x: 884, y: 266, region: 'shrine-terrace' }),
  Object.freeze({ id: 'wp-ustairs-mid', x: 736, y: 332, region: 'upper-stairs' }),
  Object.freeze({ id: 'wp-court-n', x: 736, y: 392, region: 'torii-courtyard' }),
  Object.freeze({ id: 'wp-court-w', x: 596, y: 468, region: 'torii-courtyard' }),
  Object.freeze({ id: 'wp-court-c', x: 736, y: 548, region: 'torii-courtyard' }),
  Object.freeze({ id: 'wp-court-se', x: 854, y: 548, region: 'torii-courtyard' }),
  Object.freeze({ id: 'wp-court-e', x: 854, y: 492, region: 'torii-courtyard' }),
  Object.freeze({ id: 'wp-court-ebridge', x: 928, y: 492, region: 'torii-courtyard' }),
  Object.freeze({ id: 'wp-bridge-mid', x: 1040, y: 492, region: 'red-bridge' }),
  Object.freeze({ id: 'wp-gazebo-w', x: 1152, y: 496, region: 'gazebo-plaza' }),
  Object.freeze({ id: 'wp-gazebo-s', x: 1246, y: 498, region: 'gazebo-plaza' }),
  Object.freeze({ id: 'wp-lstairs-top', x: 736, y: 596, region: 'lower-stairs' }),
  Object.freeze({ id: 'wp-lstairs-bot', x: 736, y: 724, region: 'lower-landing' }),
  Object.freeze({ id: 'wp-landing-w', x: 650, y: 724, region: 'lower-landing' }),
  Object.freeze({ id: 'wp-dock-top', x: 736, y: 790, region: 'lower-landing' }),
  Object.freeze({ id: 'wp-dock-c', x: 716, y: 836, region: 'wooden-dock' }),
  Object.freeze({ id: 'wp-dock-w', x: 556, y: 846, region: 'wooden-dock' }),
  Object.freeze({ id: 'wp-wpath-mid', x: 528, y: 694, region: 'west-path' }),
  Object.freeze({ id: 'wp-tea-e', x: 446, y: 672, region: 'tea-house-patio' }),
  Object.freeze({ id: 'wp-tea-s', x: 356, y: 674, region: 'tea-house-patio' }),
  Object.freeze({ id: 'wp-tea-w', x: 264, y: 670, region: 'tea-house-patio' }),
  Object.freeze({ id: 'wp-wup-s', x: 444, y: 596, region: 'west-upper-path' }),
  Object.freeze({ id: 'wp-wup-mid', x: 454, y: 504, region: 'west-upper-path' }),
  Object.freeze({ id: 'wp-wup-n', x: 386, y: 422, region: 'west-upper-path' }),
  Object.freeze({ id: 'wp-workshop-c', x: 286, y: 406, region: 'workshop-path' }),
]);

export const WAYPOINT_EDGES = Object.freeze([
  ['wp-shrine-w', 'wp-shrine-c'],
  ['wp-shrine-c', 'wp-shrine-e'],
  ['wp-shrine-c', 'wp-ustairs-mid'],
  ['wp-ustairs-mid', 'wp-court-n'],
  ['wp-court-n', 'wp-court-w'],
  ['wp-court-n', 'wp-court-c'],
  ['wp-court-n', 'wp-court-e'],
  ['wp-court-c', 'wp-court-se'],
  ['wp-court-se', 'wp-court-e'],
  ['wp-court-e', 'wp-court-ebridge'],
  ['wp-court-ebridge', 'wp-bridge-mid'],
  ['wp-bridge-mid', 'wp-gazebo-w'],
  ['wp-gazebo-w', 'wp-gazebo-s'],
  ['wp-court-c', 'wp-lstairs-top'],
  ['wp-lstairs-top', 'wp-lstairs-bot'],
  ['wp-lstairs-bot', 'wp-landing-w'],
  ['wp-lstairs-bot', 'wp-dock-top'],
  ['wp-dock-top', 'wp-dock-c'],
  ['wp-dock-c', 'wp-dock-w'],
  ['wp-landing-w', 'wp-wpath-mid'],
  ['wp-wpath-mid', 'wp-tea-e'],
  ['wp-tea-e', 'wp-tea-s'],
  ['wp-tea-s', 'wp-tea-w'],
  ['wp-tea-e', 'wp-wup-s'],
  ['wp-wup-s', 'wp-wup-mid'],
  ['wp-wup-mid', 'wp-wup-n'],
  ['wp-wup-n', 'wp-workshop-c'],
]);

const WAYPOINT_BY_ID = new Map(WAYPOINTS.map(wp => [wp.id, wp]));

function polyBounds(poly) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [x, y] of poly) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { minX, maxX, minY, maxY };
}

const REGION_BOUNDS = WALKABLE_REGIONS.map(r => polyBounds(r.polygon));
const OBSTACLE_BOUNDS = OBSTACLES.map(o => polyBounds(o.polygon));

export function pointInPolygon(x, y, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    const onSegment =
      Math.abs((xj - xi) * (y - yi) - (yj - yi) * (x - xi)) < 1e-6 &&
      x >= Math.min(xi, xj) - 1e-6 && x <= Math.max(xi, xj) + 1e-6 &&
      y >= Math.min(yi, yj) - 1e-6 && y <= Math.max(yi, yj) + 1e-6;
    if (onSegment) return true;
    const intersect = ((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointToSegmentDistSq(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  const t = lenSq > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq)) : 0;
  const cx = ax + t * dx;
  const cy = ay + t * dy;
  return (px - cx) ** 2 + (py - cy) ** 2;
}

function distanceToPolygon(x, y, polygon) {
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

export function obstacleAt(x, y, clearance = 0) {
  for (let i = 0; i < OBSTACLES.length; i++) {
    const b = OBSTACLE_BOUNDS[i];
    if (x < b.minX - clearance || x > b.maxX + clearance || y < b.minY - clearance || y > b.maxY + clearance) continue;
    if (distanceToPolygon(x, y, OBSTACLES[i].polygon) <= clearance) return OBSTACLES[i].id;
  }
  return null;
}

export function regionAt(x, y) {
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > MAP_WIDTH || y < 0 || y > MAP_HEIGHT) {
    return null;
  }
  for (let i = 0; i < WALKABLE_REGIONS.length; i++) {
    const b = REGION_BOUNDS[i];
    if (x < b.minX || x > b.maxX || y < b.minY || y > b.maxY) continue;
    if (pointInPolygon(x, y, WALKABLE_REGIONS[i].polygon)) return WALKABLE_REGIONS[i].id;
  }
  return null;
}

export function isPointWalkable(x, y, { clearance = GROUND_FOOTPRINT_RADIUS } = {}) {
  if (!regionAt(x, y)) return false;
  if (obstacleAt(x, y, clearance)) return false;
  return true;
}

// Continuous dense segment test: validates intermediate points every `step` map pixels.
// Pre-filters region and obstacle polygons against the segment's bounding box once per call
// (mathematically identical to calling isPointWalkable at every sample, ~8-12x faster in QuickJS).
export function isSegmentWalkable(ax, ay, bx, by, { clearance = GROUND_FOOTPRINT_RADIUS, step = 6 } = {}) {
  if (!isPointWalkable(ax, ay, { clearance }) || !isPointWalkable(bx, by, { clearance })) return false;
  const dist = Math.hypot(bx - ax, by - ay);
  if (dist <= 1e-6) return true;

  const segMinX = Math.min(ax, bx);
  const segMaxX = Math.max(ax, bx);
  const segMinY = Math.min(ay, by);
  const segMaxY = Math.max(ay, by);

  const candRegions = [];
  for (let i = 0; i < WALKABLE_REGIONS.length; i++) {
    const b = REGION_BOUNDS[i];
    if (segMaxX < b.minX || segMinX > b.maxX || segMaxY < b.minY || segMinY > b.maxY) continue;
    candRegions.push(i);
  }
  if (candRegions.length === 0) return false;

  const candObstacles = [];
  for (let i = 0; i < OBSTACLES.length; i++) {
    const b = OBSTACLE_BOUNDS[i];
    if (segMaxX < b.minX - clearance || segMinX > b.maxX + clearance ||
        segMaxY < b.minY - clearance || segMinY > b.maxY + clearance) continue;
    candObstacles.push(i);
  }

  let lastRegion = candRegions[0];
  const sampleWalkable = (x, y) => {
    let inReg = false;
    const lb = REGION_BOUNDS[lastRegion];
    if (x >= lb.minX && x <= lb.maxX && y >= lb.minY && y <= lb.maxY &&
        pointInPolygon(x, y, WALKABLE_REGIONS[lastRegion].polygon)) {
      inReg = true;
    } else {
      for (let k = 0; k < candRegions.length; k++) {
        const ri = candRegions[k];
        if (ri === lastRegion) continue;
        const b = REGION_BOUNDS[ri];
        if (x < b.minX || x > b.maxX || y < b.minY || y > b.maxY) continue;
        if (pointInPolygon(x, y, WALKABLE_REGIONS[ri].polygon)) {
          lastRegion = ri;
          inReg = true;
          break;
        }
      }
    }
    if (!inReg) return false;
    for (let k = 0; k < candObstacles.length; k++) {
      const oi = candObstacles[k];
      const b = OBSTACLE_BOUNDS[oi];
      if (x < b.minX - clearance || x > b.maxX + clearance || y < b.minY - clearance || y > b.maxY + clearance) continue;
      if (distanceToPolygon(x, y, OBSTACLES[oi].polygon) <= clearance) return false;
    }
    return true;
  };

  if (step < 6 && dist > 12) {
    const coarseSteps = Math.max(1, Math.ceil(dist / 6));
    for (let i = 1; i < coarseSteps; i++) {
      const t = i / coarseSteps;
      if (!sampleWalkable(ax + (bx - ax) * t, ay + (by - ay) * t)) return false;
    }
  }
  const steps = Math.max(1, Math.ceil(dist / step));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (!sampleWalkable(ax + (bx - ax) * t, ay + (by - ay) * t)) return false;
  }
  return true;
}

const ADJACENCY_CACHE = new Map();
function buildAdjacency(clearance) {
  if (ADJACENCY_CACHE.has(clearance)) return ADJACENCY_CACHE.get(clearance);
  const adj = new Map(WAYPOINTS.map(wp => [wp.id, []]));
  for (const [aId, bId] of WAYPOINT_EDGES) {
    const a = WAYPOINT_BY_ID.get(aId);
    const b = WAYPOINT_BY_ID.get(bId);
    if (!a || !b) continue;
    if (!isSegmentWalkable(a.x, a.y, b.x, b.y, { clearance, step: 2 })) continue;
    const cost = Math.hypot(b.x - a.x, b.y - a.y);
    adj.get(aId).push({ id: bId, cost });
    adj.get(bId).push({ id: aId, cost });
  }
  ADJACENCY_CACHE.set(clearance, adj);
  return adj;
}

function collectRouteRegions(points) {
  const seen = new Set();
  for (let i = 0; i < points.length; i++) {
    const r0 = regionAt(points[i].x, points[i].y);
    if (r0) seen.add(r0);
    if (i > 0) {
      const a = points[i - 1], b = points[i];
      const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 24));
      for (let s = 1; s < steps; s++) {
        const r = regionAt(a.x + (b.x - a.x) * (s / steps), a.y + (b.y - a.y) * (s / steps));
        if (r) seen.add(r);
      }
    }
  }
  return [...seen];
}

function nearestWaypoints(x, y, limit = 6) {
  const best = [];
  for (let i = 0; i < WAYPOINTS.length; i++) {
    const wp = WAYPOINTS[i];
    const dx = wp.x - x;
    const dy = wp.y - y;
    const d2 = dx * dx + dy * dy;
    let pos = best.length;
    if (pos < limit) {
      best.push({ wp, d2 });
    } else if (d2 < best[limit - 1].d2) {
      best[limit - 1] = { wp, d2 };
      pos = limit - 1;
    } else {
      continue;
    }
    while (pos > 0 && best[pos].d2 < best[pos - 1].d2) {
      const tmp = best[pos - 1];
      best[pos - 1] = best[pos];
      best[pos] = tmp;
      pos--;
    }
  }
  return best;
}

export function findRoute(start, goal, { clearance = GROUND_FOOTPRINT_RADIUS, step = 6 } = {}) {
  if (!start || !goal || !Number.isFinite(start.x) || !Number.isFinite(start.y) ||
      !Number.isFinite(goal.x) || !Number.isFinite(goal.y)) {
    return { valid: false, reason: 'invalid-coordinates', points: [] };
  }
  if (!isPointWalkable(start.x, start.y, { clearance })) {
    const obs = obstacleAt(start.x, start.y, clearance);
    return { valid: false, reason: obs ? `start-in-obstacle:${obs}` : 'start-off-ground', points: [start, goal] };
  }
  if (!isPointWalkable(goal.x, goal.y, { clearance })) {
    const obs = obstacleAt(goal.x, goal.y, clearance);
    return { valid: false, reason: obs ? `goal-in-obstacle:${obs}` : 'goal-off-ground', points: [start, goal] };
  }
  if (isSegmentWalkable(start.x, start.y, goal.x, goal.y, { clearance, step })) {
    const points = [{ x: start.x, y: start.y }, { x: goal.x, y: goal.y }];
    return {
      valid: true,
      points,
      distance: Math.round(Math.hypot(goal.x - start.x, goal.y - start.y)),
      regions: collectRouteRegions(points),
    };
  }

  const adj = buildAdjacency(clearance);
  const startLinks = [];
  const goalLinks = [];
  const nearStart = nearestWaypoints(start.x, start.y, 6);
  const nearGoal = nearestWaypoints(goal.x, goal.y, 6);
  for (let i = 0; i < nearStart.length; i++) {
    const { wp, d2 } = nearStart[i];
    if (isSegmentWalkable(start.x, start.y, wp.x, wp.y, { clearance, step })) {
      startLinks.push({ id: wp.id, cost: Math.sqrt(d2) });
    }
  }
  for (let i = 0; i < nearGoal.length; i++) {
    const { wp, d2 } = nearGoal[i];
    if (isSegmentWalkable(wp.x, wp.y, goal.x, goal.y, { clearance, step })) {
      goalLinks.push({ id: wp.id, cost: Math.sqrt(d2) });
    }
  }
  if (startLinks.length === 0 || goalLinks.length === 0) {
    return { valid: false, reason: 'no-connected-path', points: [start, goal] };
  }

  const dist = new Map([['__start__', 0]]);
  const prev = new Map();
  const visited = new Set();
  const goalMap = new Map(goalLinks.map(g => [g.id, g.cost]));

  const queue = [{ id: '__start__', d: 0 }];
  while (queue.length > 0) {
    queue.sort((a, b) => a.d - b.d || a.id.localeCompare(b.id));
    const { id, d } = queue.shift();
    if (visited.has(id)) continue;
    visited.add(id);
    if (id === '__goal__') break;

    const neighbors = id === '__start__' ? startLinks : (adj.get(id) ?? []);
    for (const next of neighbors) {
      const nd = d + next.cost;
      if (nd < (dist.get(next.id) ?? Infinity)) {
        dist.set(next.id, nd);
        prev.set(next.id, id);
        queue.push({ id: next.id, d: nd });
      }
    }
    if (goalMap.has(id)) {
      const nd = d + goalMap.get(id);
      if (nd < (dist.get('__goal__') ?? Infinity)) {
        dist.set('__goal__', nd);
        prev.set('__goal__', id);
        queue.push({ id: '__goal__', d: nd });
      }
    }
  }

  if (!prev.has('__goal__')) {
    return { valid: false, reason: 'disconnected-region', points: [start, goal] };
  }

  const ids = [];
  let cur = prev.get('__goal__');
  while (cur && cur !== '__start__') {
    ids.unshift(cur);
    cur = prev.get(cur);
  }
  const points = [
    { x: start.x, y: start.y },
    ...ids.map(id => { const wp = WAYPOINT_BY_ID.get(id); return { x: wp.x, y: wp.y }; }),
    { x: goal.x, y: goal.y },
  ];
  return { valid: true, points, distance: Math.round(dist.get('__goal__')), regions: collectRouteRegions(points) };
}

// Curated debug sample routes demonstrating valid connected paths and explicit rejections.
let cachedDebugSamples = null;
export function debugSampleRoutes() {
  if (!cachedDebugSamples) {
    cachedDebugSamples = {
      valid: [
        { id: 'workshop-to-gazebo', label: 'Workshop → Gazebo', route: findRoute({ x: 286, y: 406 }, { x: 1152, y: 496 }) },
        { id: 'shrine-to-dock', label: 'Shrine → Dock', route: findRoute({ x: 736, y: 266 }, { x: 716, y: 836 }) },
      ],
      rejected: [
        { id: 'courtyard-to-islet', label: 'Courtyard → Offshore Islet (Blocked)', route: findRoute({ x: 736, y: 548 }, { x: 1320, y: 860 }) },
        { id: 'courtyard-to-pond', label: 'Courtyard → Koi Pond (Blocked)', route: findRoute({ x: 736, y: 548 }, { x: 1120, y: 600 }) },
        { id: 'courtyard-to-mine', label: 'Courtyard → Mine Trail (Disconnected)', route: findRoute({ x: 736, y: 548 }, { x: 1296, y: 336 }) },
      ],
    };
  }
  return cachedDebugSamples;
}

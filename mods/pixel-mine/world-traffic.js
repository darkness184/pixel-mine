// Renderer-independent dynamic collision avoidance & corridor traffic management for Sakura Island V3.
// Operates strictly in canonical 1536 x 1024 map-space units.

import {
  GROUND_FOOTPRINT_RADIUS,
  WALKABLE_REGIONS,
  isPointWalkable,
  isSegmentWalkable,
  pointInPolygon,
} from './world-navigation.js';

const REGION_BY_ID = new Map(WALKABLE_REGIONS.map(r => [r.id, r]));

// Verified narrow bottleneck corridors derived directly from WALKABLE_REGIONS.
// Each corridor supports single-direction-at-a-time passage (capacity 1) with verified walkable
// waiting positions on both ends clear of corridor mouths and obstacles.
export const CORRIDORS = Object.freeze([
  Object.freeze({
    id: 'upper-stairs',
    label: 'Upper Stairs',
    regionId: 'upper-stairs',
    polygon: REGION_BY_ID.get('upper-stairs').polygon,
    capacity: 1,
    axis: 'y',
    waitSpots: Object.freeze({
      north: Object.freeze([
        Object.freeze({ x: 656, y: 266 }),
        Object.freeze({ x: 816, y: 266 }),
      ]),
      south: Object.freeze([
        Object.freeze({ x: 652, y: 392 }),
        Object.freeze({ x: 820, y: 392 }),
      ]),
    }),
  }),
  Object.freeze({
    id: 'lower-stairs',
    label: 'Lower Stairs',
    regionId: 'lower-stairs',
    polygon: REGION_BY_ID.get('lower-stairs').polygon,
    capacity: 1,
    axis: 'y',
    waitSpots: Object.freeze({
      north: Object.freeze([
        Object.freeze({ x: 646, y: 552 }),
        Object.freeze({ x: 828, y: 552 }),
      ]),
      south: Object.freeze([
        Object.freeze({ x: 654, y: 742 }),
        Object.freeze({ x: 786, y: 742 }),
      ]),
    }),
  }),
  Object.freeze({
    id: 'red-bridge',
    label: 'Red Arched Bridge',
    regionId: 'red-bridge',
    polygon: REGION_BY_ID.get('red-bridge').polygon,
    capacity: 1,
    axis: 'x',
    waitSpots: Object.freeze({
      west: Object.freeze([
        Object.freeze({ x: 854, y: 516 }),
        Object.freeze({ x: 854, y: 548 }),
      ]),
      east: Object.freeze([
        Object.freeze({ x: 1208, y: 498 }),
        Object.freeze({ x: 1262, y: 498 }),
      ]),
    }),
  }),
  Object.freeze({
    id: 'west-upper-path',
    label: 'West Upper Path',
    regionId: 'west-upper-path',
    polygon: REGION_BY_ID.get('west-upper-path').polygon,
    capacity: 1,
    axis: 'y',
    waitSpots: Object.freeze({
      north: Object.freeze([
        Object.freeze({ x: 320, y: 406 }),
        Object.freeze({ x: 256, y: 406 }),
      ]),
      south: Object.freeze([
        Object.freeze({ x: 446, y: 672 }),
        Object.freeze({ x: 374, y: 672 }),
      ]),
    }),
  }),
]);

export const CORRIDOR_BY_ID = new Map(CORRIDORS.map(c => [c.id, c]));

// Regions wide enough to support bounded lateral local detours around another actor.
export const OPEN_DETOUR_REGIONS = new Set([
  'torii-courtyard',
  'shrine-terrace',
  'wooden-dock',
  'lower-landing',
  'tea-house-patio',
  'workshop-path',
  'gazebo-plaza',
]);

// Exact analytic minimum Euclidean distance between two simultaneously moving points
// A(t) = a0 + t*(a1 - a0) and B(t) = b0 + t*(b1 - b0) for t in [0, 1].
export function sweptPairMinDistance(a0, a1, b0, b1) {
  const rx = a0.x - b0.x;
  const ry = a0.y - b0.y;
  const vx = (a1.x - a0.x) - (b1.x - b0.x);
  const vy = (a1.y - a0.y) - (b1.y - b0.y);
  const vSq = vx * vx + vy * vy;
  const t = vSq > 1e-9 ? Math.max(0, Math.min(1, -(rx * vx + ry * vy) / vSq)) : 0;
  return Math.hypot(rx + t * vx, ry + t * vy);
}

// Distance from static point P to segment A->B.
export function pointToSegmentDistance(p, a, b) {
  return sweptPairMinDistance(a, b, p, p);
}

export function corridorAt(x, y) {
  for (const c of CORRIDORS) {
    if (pointInPolygon(x, y, c.polygon)) return c.id;
  }
  return null;
}

// Identify all corridors a polyline route passes through, in traversal order.
export function corridorsAlongRoute(points) {
  const found = [];
  const seen = new Set();
  for (let i = 0; i < points.length; i++) {
    const c0 = corridorAt(points[i].x, points[i].y);
    if (c0 && !seen.has(c0)) { seen.add(c0); found.push(c0); }
    if (i > 0) {
      const a = points[i - 1];
      const b = points[i];
      const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 16));
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        const c = corridorAt(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
        if (c && !seen.has(c)) { seen.add(c); found.push(c); }
      }
    }
  }
  return found;
}

// Compute the corridor an actor is about to enter on segment a -> b (if any).
export function corridorEnteredOnSegment(a, b) {
  const startCorridor = corridorAt(a.x, a.y);
  const endCorridor = corridorAt(b.x, b.y);
  if (endCorridor && endCorridor !== startCorridor) return endCorridor;
  const dist = Math.hypot(b.x - a.x, b.y - a.y);
  const steps = Math.max(1, Math.ceil(dist / 12));
  for (let s = 1; s <= steps; s++) {
    const t = s / steps;
    const c = corridorAt(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
    if (c && c !== startCorridor) return c;
  }
  return null;
}

// Check whether a corridor currently contains a stationary or busy actor (distinct from intent reservation).
export function physicalOccupantsInCorridor(corridorId, actors, excludeKey = null) {
  const c = CORRIDOR_BY_ID.get(corridorId);
  if (!c) return [];
  const list = [];
  for (const actor of actors.values()) {
    if (actor.key === excludeKey) continue;
    if (pointInPolygon(actor.x, actor.y, c.polygon)) {
      list.push(actor);
    }
  }
  return list;
}

// Choose an available verified waiting spot on the actor's side of a corridor.
export function pickWaitSpot(corridorId, actor, actors, separationRadius) {
  const c = CORRIDOR_BY_ID.get(corridorId);
  if (!c) return null;
  let candidates;
  if (c.axis === 'x') {
    const centerX = (c.polygon[0][0] + c.polygon[1][0]) / 2;
    candidates = actor.x < centerX ? c.waitSpots.west : c.waitSpots.east;
  } else {
    const centerY = (c.polygon[0][1] + c.polygon[2][1]) / 2;
    candidates = actor.y < centerY ? c.waitSpots.north : c.waitSpots.south;
  }
  for (const spot of candidates) {
    if (!isPointWalkable(spot.x, spot.y, { clearance: GROUND_FOOTPRINT_RADIUS })) continue;
    let free = true;
    for (const other of actors.values()) {
      if (other.key === actor.key) continue;
      if (Math.hypot(other.x - spot.x, other.y - spot.y) < separationRadius) {
        free = false;
        break;
      }
    }
    if (free) return spot;
  }
  return null;
}

// Deterministic actor priority comparison for fair arbitration (lower return value = higher priority).
// Order: 1) active corridor holder, 2) older wait age, 3) active walker over resting, 4) stable key.
export function compareActorPriority(a, b, corridorManager) {
  const aHolds = corridorManager?.holdsAnyCorridor(a.key) ? 1 : 0;
  const bHolds = corridorManager?.holdsAnyCorridor(b.key) ? 1 : 0;
  if (aHolds !== bHolds) return bHolds - aHolds;
  const aWait = a.waitingSince ?? Infinity;
  const bWait = b.waitingSince ?? Infinity;
  if (aWait !== bWait) return aWait - bWait;
  const aWalk = a.state === 'walk' ? 1 : 0;
  const bWalk = b.state === 'walk' ? 1 : 0;
  if (aWalk !== bWalk) return bWalk - aWalk;
  return a.key.localeCompare(b.key);
}

// Bounded local lateral detour around a blocker inside wide open walkable regions.
// Returns a single verified intermediate waypoint { x, y } or null if no legal safe detour exists.
export function findOpenAreaDetour(actor, targetPoint, blocker, actors, separationRadius, { step = 4 } = {}) {
  if (!OPEN_DETOUR_REGIONS.has(actor.region)) return null;
  const dx = targetPoint.x - actor.x;
  const dy = targetPoint.y - actor.y;
  const len = Math.hypot(dx, dy);
  if (len < 24) return null;
  // Unit perpendicular vector
  const px = -dy / len;
  const py = dx / len;
  // Midpoint anchored near the blocker projection along the travel vector
  const proj = Math.max(0.2, Math.min(0.8, ((blocker.x - actor.x) * dx + (blocker.y - actor.y) * dy) / (len * len)));
  const baseX = actor.x + dx * proj;
  const baseY = actor.y + dy * proj;

  // Try deterministic offsets preferring the side away from the blocker
  const blockerSide = (blocker.x - baseX) * px + (blocker.y - baseY) * py;
  const signs = blockerSide >= 0 ? [-1, 1] : [1, -1];
  const magnitudes = [separationRadius + 14, separationRadius + 34];

  for (const mag of magnitudes) {
    for (const sign of signs) {
      const cand = {
        x: Math.round(baseX + px * mag * sign),
        y: Math.round(baseY + py * mag * sign),
      };
      if (!isPointWalkable(cand.x, cand.y, { clearance: GROUND_FOOTPRINT_RADIUS })) continue;
      if (!isSegmentWalkable(actor.x, actor.y, cand.x, cand.y, { clearance: GROUND_FOOTPRINT_RADIUS, step })) continue;
      if (!isSegmentWalkable(cand.x, cand.y, targetPoint.x, targetPoint.y, { clearance: GROUND_FOOTPRINT_RADIUS, step })) continue;
      // Must avoid all other actors along both detour legs
      let clear = true;
      for (const other of actors.values()) {
        if (other.key === actor.key) continue;
        const d1 = pointToSegmentDistance(other, actor, cand);
        const d2 = pointToSegmentDistance(other, cand, targetPoint);
        if (d1 < separationRadius || d2 < separationRadius) {
          clear = false;
          break;
        }
      }
      if (clear) return cand;
    }
  }
  return null;
}

// Fair, deadlock-free corridor reservation manager.
// Invariant: an actor may hold at most ONE corridor reservation at a time (prevents hold-and-wait cycles).
// Physical occupancy is always checked live against actor positions so releasing an intent reservation
// never falsely marks a corridor empty when a stationary/interrupted worker remains inside it.
export class CorridorManager {
  constructor() {
    this.reservations = new Map(); // corridorId -> { holderKey, direction, acquiredAt }
    this.waitQueues = new Map();   // corridorId -> Map<workerKey, waitingSince>
    this.acquisitions = 0;
  }

  holderOf(corridorId) {
    return this.reservations.get(corridorId)?.holderKey ?? null;
  }

  holdsAnyCorridor(workerKey) {
    for (const res of this.reservations.values()) {
      if (res.holderKey === workerKey) return true;
    }
    return false;
  }

  corridorHeldBy(workerKey) {
    for (const [id, res] of this.reservations.entries()) {
      if (res.holderKey === workerKey) return id;
    }
    return null;
  }

  enqueueWait(corridorId, workerKey, now) {
    let q = this.waitQueues.get(corridorId);
    if (!q) {
      q = new Map();
      this.waitQueues.set(corridorId, q);
    }
    if (!q.has(workerKey)) q.set(workerKey, now);
  }

  dequeueWait(corridorId, workerKey) {
    const q = this.waitQueues.get(corridorId);
    if (q) {
      q.delete(workerKey);
      if (q.size === 0) this.waitQueues.delete(corridorId);
    }
  }

  removeFromAllQueues(workerKey) {
    for (const [id, q] of this.waitQueues.entries()) {
      q.delete(workerKey);
      if (q.size === 0) this.waitQueues.delete(id);
    }
  }

  // Returns the highest-priority waiter (oldest waitingSince, tie-break stable workerKey).
  nextWaiter(corridorId) {
    const q = this.waitQueues.get(corridorId);
    if (!q || q.size === 0) return null;
    let bestKey = null;
    let bestTime = Infinity;
    for (const [key, since] of q.entries()) {
      if (since < bestTime || (since === bestTime && (bestKey === null || key.localeCompare(bestKey) < 0))) {
        bestKey = key;
        bestTime = since;
      }
    }
    return bestKey;
  }

  // Attempt to acquire a single-direction reservation for `corridorId`.
  // Checks: (1) no conflicting intent holder, (2) no physical occupant inside corridor,
  // (3) fair FIFO ordering if others are already waiting, (4) single-corridor hold-and-wait rule.
  tryAcquire(corridorId, workerKey, direction, actors, now) {
    const c = CORRIDOR_BY_ID.get(corridorId);
    if (!c) return { ok: true };

    const existing = this.reservations.get(corridorId);
    if (existing?.holderKey === workerKey) {
      this.dequeueWait(corridorId, workerKey);
      return { ok: true };
    }
    if (existing) {
      this.enqueueWait(corridorId, workerKey, now);
      return { ok: false, reason: 'corridor-busy', holder: existing.holderKey };
    }

    // Physical occupancy check: even if intent reservation was released (e.g. worker interrupted into Working),
    // a physically present worker inside the corridor blocks entry!
    const occupants = physicalOccupantsInCorridor(corridorId, actors, workerKey);
    if (occupants.length > 0) {
      const hasStationary = occupants.some(o => o.state !== 'walk');
      this.enqueueWait(corridorId, workerKey, now);
      return {
        ok: false,
        reason: hasStationary ? 'corridor-physical-occupant' : 'corridor-busy',
        occupant: occupants[0].key,
        stationary: hasStationary,
      };
    }

    // Fair queue check: if someone else has been waiting longer for this corridor, let them go first.
    const head = this.nextWaiter(corridorId);
    if (head && head !== workerKey && actors.has(head)) {
      this.enqueueWait(corridorId, workerKey, now);
      return { ok: false, reason: 'corridor-queue-yield', head };
    }

    // Enforce single-corridor-at-a-time rule (prevents hold-and-wait deadlock cycles).
    const otherHeld = this.corridorHeldBy(workerKey);
    if (otherHeld && otherHeld !== corridorId) {
      // Release previous corridor only if worker has physically exited it.
      if (corridorAt(actors.get(workerKey)?.x ?? -1, actors.get(workerKey)?.y ?? -1) === otherHeld) {
        return { ok: false, reason: 'corridor-hold-limit' };
      }
      this.release(otherHeld, workerKey);
    }

    this.dequeueWait(corridorId, workerKey);
    this.reservations.set(corridorId, { holderKey: workerKey, direction, acquiredAt: now });
    this.acquisitions++;
    return { ok: true };
  }

  release(corridorId, workerKey) {
    const existing = this.reservations.get(corridorId);
    if (existing && existing.holderKey === workerKey) {
      this.reservations.delete(corridorId);
    }
    this.dequeueWait(corridorId, workerKey);
  }

  releaseAllFor(workerKey) {
    for (const [id, res] of this.reservations.entries()) {
      if (res.holderKey === workerKey) this.reservations.delete(id);
    }
    this.removeFromAllQueues(workerKey);
  }

  // Release any corridor reservations whose holder has physically left the corridor and is no longer approaching it.
  releaseDeparted(actors) {
    for (const [id, res] of this.reservations.entries()) {
      const actor = actors.get(res.holderKey);
      if (!actor || actor.state === 'rest') {
        this.reservations.delete(id);
        continue;
      }
      const curCorridor = corridorAt(actor.x, actor.y);
      if (curCorridor === id) continue;
      // If the remaining segments of the actor's route no longer pass through `id`, release promptly!
      const remaining = actor.route?.points?.slice(actor.segmentIndex) ?? [];
      if (remaining.length < 2 || !corridorsAlongRoute(remaining).includes(id)) {
        this.reservations.delete(id);
      }
    }
  }

  snapshot(actors) {
    return CORRIDORS.map(c => {
      const res = this.reservations.get(c.id);
      const occupants = actors ? physicalOccupantsInCorridor(c.id, actors).map(a => a.key) : [];
      const waiters = this.waitQueues.get(c.id) ? [...this.waitQueues.get(c.id).keys()] : [];
      return {
        id: c.id,
        holder: res?.holderKey ?? null,
        direction: res?.direction ?? null,
        occupants,
        waiters,
      };
    });
  }

  clear() {
    this.reservations.clear();
    this.waitQueues.clear();
  }
}

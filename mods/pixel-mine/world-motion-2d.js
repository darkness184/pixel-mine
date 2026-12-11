// Renderer-independent autonomous 2D movement controller for Sakura Island V3.
// Operates strictly in canonical 1536 x 1024 map-space units, independent of camera pan,
// mode (Explore/Overview), or sidebar width. Integrates corridor traffic management,
// exact swept-pair collision avoidance, open-area local detours, and fair wait/replan logic.

import {
  ANCHORS,
  GROUND_FOOTPRINT_RADIUS,
  ISLAND_SPAWNS,
  findRoute,
  isPointWalkable,
  isSegmentWalkable,
  regionAt,
} from './world-navigation.js';
import {
  CorridorManager,
  compareActorPriority,
  corridorAt,
  corridorEnteredOnSegment,
  corridorsAlongRoute,
  findOpenAreaDetour,
  physicalOccupantsInCorridor,
  pointToSegmentDistance,
  sweptPairMinDistance,
} from './world-traffic.js';
import { WORKPLACE_ANCHORS } from './world-workplaces.js';
import {
  EXPANDED_WORLD_HEIGHT,
  EXPANDED_WORLD_WIDTH,
  HIDEOUT_SCENIC_DESTINATIONS,
  expandedRegionAt,
  findExpandedRoute,
  isExpandedPointWalkable,
  isExpandedSegmentWalkable,
  islandAt,
} from './world-terrain.js';

export const ISLAND_WALK_SPEED = 92; // Canonical map units/sec (~40 screen px/s at 395px Explore)
export const STEP_MS = 50;
export const SETTLE_MS = 150;
export const REST_MIN_MS = 3000;
export const REST_MAX_MS = 7000;
export const INITIAL_STAGGER_MIN_MS = 1200;
export const INITIAL_STAGGER_MAX_MS = 3400;
export const RETRY_MIN_MS = 1200;
export const RETRY_MAX_MS = 2600;
export const MAX_CONCURRENT_MOVERS = 3;
export const ACTOR_SEPARATION_RADIUS = 52; // Canonical map units (distinct from 14-unit static ground footprint)
export const CONTACT_STEP_UNITS = 28; // Canonical map units per 2-frame walk contact stride
export const MAX_WAIT_MS = 2600;
export const CORRIDOR_APPROACH_WAIT_MS = 3400;
export const MUTUAL_WAIT_YIELD_MS = 1100;
export const STATIONARY_BLOCK_WAIT_MS = 750;
export const MAX_REPLANS_PER_TRIP = 2;
const MAX_SUBSTEP_MS = 80;
export const MAX_TICK_ELAPSED_MS = 2000;
const EASE_DISTANCE_UNITS = 36;
const MIN_DEST_DISTANCE = 100;

function distToClearEndpoint(endpoint, routePoints, separationRadius) {
  if (!endpoint || !Array.isArray(routePoints) || routePoints.length < 2) return null;
  const threshold = separationRadius + 4;
  let traveled = 0;
  let clearDist = null;
  for (let i = 1; i < routePoints.length; i++) {
    const a = routePoints[i - 1];
    const b = routePoints[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (pointToSegmentDistance(endpoint, a, b) < threshold) {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const t = len > 1e-6 ? Math.max(0, Math.min(1, ((endpoint.x - a.x) * dx + (endpoint.y - a.y) * dy) / (len * len))) : 0;
      clearDist = traveled + t * len + threshold;
    }
    traveled += len;
  }
  return clearDist;
}

// Detect whether either partner's reserved endpoint lies along the other partner's route
// such that the earlier-arriving partner would physically block the later partner's arrival.
export function pairOrientationSelfBlocks(assignments, separationRadius) {
  if (!Array.isArray(assignments) || assignments.length !== 2) return false;
  const [a0, a1] = assignments;
  const clear0 = a0.routePoints ? distToClearEndpoint(a1.endpoint, a0.routePoints, separationRadius) : null;
  if (clear0 !== null && (a1.alreadyAtEndpoint || a1.distance <= clear0 + 20)) return true;
  const clear1 = a1.routePoints ? distToClearEndpoint(a0.endpoint, a1.routePoints, separationRadius) : null;
  if (clear1 !== null && (a0.alreadyAtEndpoint || a0.distance <= clear1 + 20)) return true;
  return false;
}

// Verified scenic destinations across all connected island regions.
// `offThoroughfare: true` spots sit beside stairs/bridge mouths rather than on single-file centerlines,
// so resting idle characters do not unnecessarily plug bottleneck arteries.
export const SCENIC_DESTINATIONS = Object.freeze([
  ...ANCHORS.map(a => Object.freeze({
    id: a.id,
    label: a.label,
    region: a.region,
    x: a.x,
    y: a.y,
    offThoroughfare: a.id !== 'anchor-shrine' && a.id !== 'anchor-torii' && a.id !== 'anchor-gazebo',
  })),
  Object.freeze({ id: 'scenic-shrine-w', label: 'Shrine West Lantern', region: 'shrine-terrace', x: 584, y: 266, offThoroughfare: true }),
  Object.freeze({ id: 'scenic-shrine-e', label: 'Shrine East Lantern', region: 'shrine-terrace', x: 884, y: 266, offThoroughfare: true }),
  Object.freeze({ id: 'scenic-court-nw', label: 'Courtyard Northwest', region: 'torii-courtyard', x: 600, y: 416, offThoroughfare: true }),
  Object.freeze({ id: 'scenic-court-w', label: 'Courtyard West', region: 'torii-courtyard', x: 596, y: 468, offThoroughfare: true }),
  Object.freeze({ id: 'scenic-court-sw', label: 'Courtyard Southwest', region: 'torii-courtyard', x: 622, y: 530, offThoroughfare: true }),
  Object.freeze({ id: 'scenic-landing-se', label: 'Lower Landing East', region: 'lower-landing', x: 778, y: 756, offThoroughfare: true }),
  Object.freeze({ id: 'scenic-dock-w', label: 'Dock West', region: 'wooden-dock', x: 556, y: 846, offThoroughfare: true }),
  Object.freeze({ id: 'scenic-gazebo-s', label: 'Gazebo East', region: 'gazebo-plaza', x: 1246, y: 498, offThoroughfare: true }),
  Object.freeze({ id: 'scenic-workshop-w', label: 'Workshop West', region: 'workshop-path', x: 244, y: 406, offThoroughfare: true }),
]);

function buildRouteMetrics(points) {
  const segments = [];
  let totalLength = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (length <= 1e-6) continue;
    segments.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y, length, startDist: totalLength, endDist: totalLength + length });
    totalLength += length;
  }
  return { points, segments, totalLength };
}

function sampleRoute(route, dist) {
  const clamped = Math.max(0, Math.min(route.totalLength, dist));
  for (let i = 0; i < route.segments.length; i++) {
    const seg = route.segments[i];
    if (clamped <= seg.endDist || i === route.segments.length - 1) {
      const t = seg.length > 0 ? Math.max(0, Math.min(1, (clamped - seg.startDist) / seg.length)) : 1;
      return {
        x: seg.ax + (seg.bx - seg.ax) * t,
        y: seg.ay + (seg.by - seg.ay) * t,
        segmentIndex: i,
        dx: seg.bx - seg.ax,
        dy: seg.by - seg.ay,
      };
    }
  }
  const last = route.points[route.points.length - 1];
  return { x: last.x, y: last.y, segmentIndex: Math.max(0, route.segments.length - 1), dx: 0, dy: 0 };
}

export const DEFAULT_POST_COMMIT_ROUTE_BUDGET_MS = 6;
export const DEFAULT_POST_COMMIT_ROUTE_MAX_OPS = 2;
export const DEFAULT_POST_COMMIT_DEFERRED_WAKE_MS = 16;

// Bounded per-Render post-commit route budget shared across Idle, Social, and Activity
// planning (Phase 29I.4 Step B). Never attaches to cold WorldStartup drafts and adds
// zero recurring timers; deferred opportunities keep their live due timestamps so
// oldest-due fairness, cancellation, and live revalidation happen naturally.
export class PostCommitRouteBudget {
  constructor({
    softBudgetMs = DEFAULT_POST_COMMIT_ROUTE_BUDGET_MS,
    maxOpsPerFrame = DEFAULT_POST_COMMIT_ROUTE_MAX_OPS,
    deferredWakeMs = DEFAULT_POST_COMMIT_DEFERRED_WAKE_MS,
    now = () => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now()),
  } = {}) {
    this.softBudgetMs = Math.max(0.5, Number(softBudgetMs) || DEFAULT_POST_COMMIT_ROUTE_BUDGET_MS);
    this.maxOpsPerFrame = Math.max(1, Math.floor(Number(maxOpsPerFrame) || DEFAULT_POST_COMMIT_ROUTE_MAX_OPS));
    this.deferredWakeMs = Math.max(1, Math.floor(Number(deferredWakeMs) || DEFAULT_POST_COMMIT_DEFERRED_WAKE_MS));
    this.now = now;
    this.active = false;
    this.opsInFrame = 0;
    this.msInFrame = 0;
    this.deferredInFrame = new Map();
    this.lastDeferredKinds = new Set();
    this.subsystemTurn = 0;
    this.stats = {
      frames: 0,
      totalOps: 0,
      maxOpsInFrame: 0,
      maxOpMs: 0,
      opDurationsMs: [],
      deferredEvents: 0,
      maxPendingCount: 0,
      maxDelayMs: 0,
      delaysMs: [],
      byKind: { idle: 0, social: 0, activity: 0, coop: 0 },
      deferredByKind: { idle: 0, social: 0, activity: 0, coop: 0 },
    };
  }

  beginFrame() {
    this.active = true;
    this.opsInFrame = 0;
    this.msInFrame = 0;
    this.deferredInFrame.clear();
    this.stats.frames++;
  }

  endFrame() {
    this.active = false;
    if (this.opsInFrame > this.stats.maxOpsInFrame) this.stats.maxOpsInFrame = this.opsInFrame;
    if (this.deferredInFrame.size > this.stats.maxPendingCount) {
      this.stats.maxPendingCount = this.deferredInFrame.size;
    }
    this.lastDeferredKinds = new Set();
    for (const item of this.deferredInFrame.values()) {
      this.lastDeferredKinds.add(item.kind);
    }
    if (this.lastDeferredKinds.size > 0) this.subsystemTurn = (this.subsystemTurn + 1) % 3;
  }

  clearDeferred() {
    this.active = false;
    this.opsInFrame = 0;
    this.msInFrame = 0;
    this.deferredInFrame.clear();
    this.lastDeferredKinds.clear();
  }

  isOverSoftBudget() {
    return this.active && (this.opsInFrame >= this.maxOpsPerFrame || this.msInFrame >= this.softBudgetMs);
  }

  canStart() {
    if (!this.active) return true;
    return this.opsInFrame < this.maxOpsPerFrame && this.msInFrame < this.softBudgetMs;
  }

  run(kind, fn) {
    if (!this.active) return fn();
    const t0 = this.now();
    try {
      return fn();
    } finally {
      const dt = Math.max(0, this.now() - t0);
      this.opsInFrame++;
      this.msInFrame += dt;
      this.stats.totalOps++;
      if (dt > this.stats.maxOpMs) this.stats.maxOpMs = dt;
      if (this.stats.opDurationsMs.length < 512) this.stats.opDurationsMs.push(dt);
      if (Object.hasOwn(this.stats.byKind, kind)) this.stats.byKind[kind]++;
    }
  }

  recordDefer(kind, id, delayMs = 0) {
    if (!this.active) return;
    const dedupKey = `${kind}:${id}`;
    const safeDelay = Number.isFinite(delayMs) ? Math.max(0, delayMs) : 0;
    if (!this.deferredInFrame.has(dedupKey)) {
      this.deferredInFrame.set(dedupKey, { kind, id, delayMs: safeDelay });
      this.stats.deferredEvents++;
      if (Object.hasOwn(this.stats.deferredByKind, kind)) this.stats.deferredByKind[kind]++;
      if (safeDelay > this.stats.maxDelayMs) this.stats.maxDelayMs = safeDelay;
      if (this.stats.delaysMs.length < 512) this.stats.delaysMs.push(safeDelay);
    }
  }

  hasDeferred() {
    return this.lastDeferredKinds.size > 0 || this.deferredInFrame.size > 0;
  }
}

export class WorldMotion2D {
  constructor({
    speed = ISLAND_WALK_SPEED,
    maxConcurrent = MAX_CONCURRENT_MOVERS,
    separationRadius = ACTOR_SEPARATION_RADIUS,
    restMinMs = REST_MIN_MS,
    restMaxMs = REST_MAX_MS,
    rng = Math.random,
  } = {}) {
    this.speed = speed;
    this.maxConcurrent = Math.max(1, maxConcurrent);
    this.separationRadius = separationRadius;
    this.restMinMs = restMinMs;
    this.restMaxMs = Math.max(restMinMs, restMaxMs);
    this.rng = typeof rng === 'function' ? rng : Math.random;
    this.space = null;
    this.visible = false;
    this.slots = new Map();
    this.actors = new Map();
    this.reservations = new Map(); // destinationId -> workerKey
    this.corridors = new CorridorManager();
    this.socialSlotReserve = 0; // Bounded temporary admission reservation (never raises maxConcurrent)
    this.resetStats();
  }

  resetStats() {
    this.stats = {
      routesStarted: 0,
      routesCompleted: 0,
      ordinaryRoutesCompleted: 0,
      workplaceRoutesCompleted: 0,
      workplaceFallbacks: 0,
      socialRoutesCompleted: 0,
      activityRoutesCompleted: 0,
      coopActivityRoutesCompleted: 0,
      routeFailures: 0,
      blockedStops: 0,       // Raw stop/yield events (comparable to Task 15B.2 baseline)
      blockedEpisodes: 0,    // Distinct blocked episodes (walking -> waiting/abandoned)
      abandonedRoutes: 0,
      detoursUsed: 0,
      replansUsed: 0,
      interruptions: 0,
      invalidStepsRejected: 0,
      maxConcurrentObserved: 0,
      minSeparationObserved: Infinity,
      totalCanonicalDistance: 0,
      totalWaitMs: 0,
      longestWaitMs: 0,
      blockedReasons: {},
      regionsVisited: new Set(),
    };
  }

  recordBlockedReason(reason) {
    if (!reason) return;
    this.stats.blockedReasons[reason] = (this.stats.blockedReasons[reason] ?? 0) + 1;
  }

  randRange(min, max) {
    const u = Math.max(0, Math.min(0.999999, this.rng()));
    return Math.round(min + (max - min) * u);
  }

  setVisible(visible) {
    this.visible = !!visible;
  }

  // Suspend 2D Island motion cleanly (e.g. theme fallback or view hide): stops all active movers
  // in place and clears stale routes, reservations, corridor locks, and pending slot reserves.
  suspend(now = 0) {
    this.setVisible(false);
    this.socialSlotReserve = 0;
    for (const actor of this.actors.values()) {
      this.stopActorInPlace(actor, now, { interrupted: false });
    }
    this.reservations.clear();
    this.corridors.clear();
    this._routeBudget?.clearDeferred();
  }

  ensureRouteBudget(options) {
    if (!this._routeBudget) this._routeBudget = new PostCommitRouteBudget(options);
    return this._routeBudget;
  }

  beginRenderRouteBudget(options) {
    return this.ensureRouteBudget(options).beginFrame();
  }

  endRenderRouteBudget() {
    this._routeBudget?.endFrame();
  }

  canPlanPostCommitRoute() {
    return !this._routeBudget || this._routeBudget.canStart();
  }

  measurePostCommitRoute(kind, fn) {
    return this._routeBudget ? this._routeBudget.run(kind, fn) : fn();
  }

  recordDeferredRoute(kind, id, delayMs = 0) {
    this._routeBudget?.recordDefer(kind, id, delayMs);
  }

  hadDeferredSubsystem(kind) {
    return !!this._routeBudget?.lastDeferredKinds?.has(kind);
  }

  routeBudgetStats() {
    return this._routeBudget?.stats ?? null;
  }

  activeMoverCount() {
    let count = 0;
    for (const actor of this.actors.values()) {
      if (actor.state === 'walk' || actor.state === 'wait' || actor.state === 'arrive') count++;
    }
    return count;
  }

  releaseReservation(actor) {
    if (actor?.reservation && this.reservations.get(actor.reservation) === actor.key) {
      this.reservations.delete(actor.reservation);
    }
    if (actor) actor.reservation = null;
  }

  stopActorInPlace(actor, now, { interrupted = false } = {}) {
    const wasActive = actor.state === 'walk' || actor.state === 'wait' || actor.state === 'arrive';
    this.releaseReservation(actor);
    // Release intent reservations; physical occupancy in any corridor remains tracked live via actor (x, y).
    this.corridors.releaseAllFor(actor.key);
    actor.route = null;
    actor.segmentIndex = 0;
    actor.traveled = 0;
    actor.phase = 0;
    actor.settleRemaining = 0;
    actor.waitingSince = null;
    actor.waitElapsed = 0;
    actor.waitingForCorridor = null;
    actor.waitReason = null;
    actor.stationaryWait = false;
    actor.mutualWait = false;
    actor.mutualWaitPriorityYield = false;
    actor.detouredSeg = -1;
    actor.replans = 0;
    actor.socialHold = null;
    actor.socialEventId = null;
    actor.socialFailed = null;
    actor.activityHold = null;
    actor.activityEventId = null;
    actor.activityFailed = null;
    if (actor.workplace) actor.workplace = 'fallback';
    actor.state = 'rest';
    actor.region = regionAt(actor.x, actor.y) ?? actor.region;
    if (interrupted && wasActive) this.stats.interruptions++;
    actor.nextOpportunityAt = now + this.randRange(this.restMinMs, this.restMaxMs);
  }

  scheduleOpportunity(actor, now, min, max) {
    if (this.coldDeadlines) {
      const entry = { actor, min, max };
      this.coldDeadlines.push(entry);
      actor.nextOpportunityAt = Infinity;
    } else {
      actor.nextOpportunityAt = now + this.randRange(min, max);
    }
  }

  coldDraft(input) {
    const motion = new WorldMotion2D({
      speed: this.speed, maxConcurrent: this.maxConcurrent,
      separationRadius: this.separationRadius, restMinMs: this.restMinMs,
      restMaxMs: this.restMaxMs, rng: this.rng,
    });
    motion.stats = { ...this.stats, regionsVisited: new Set(this.stats.regionsVisited) };
    motion.coldDeadlines = [];
    let ready = false;
    const steps = (function* () {
      motion.sync({ ...input, now: 0, deferPlanning: true });
      if (motion.visible) {
        yield* motion.workplaceSteps(0);
        motion.planEligible(0);
      }
      ready = true;
    })();
    return {
      steps,
      complete(now) {
        if (!ready || !motion.coldDeadlines) throw new Error('World draft is unavailable');
        const deadlines = motion.coldDeadlines;
        delete motion.coldDeadlines;
        const latest = new Map();
        // Consume every original draw in order, even when a later assignment
        // overwrote it or cleared the actor's deadline.
        for (const { actor, min, max } of deadlines) {
          latest.set(actor, now + motion.randRange(min, max));
        }
        for (const [actor, deadline] of latest) {
          if (actor.nextOpportunityAt === Infinity) actor.nextOpportunityAt = deadline;
        }
        return motion;
      },
    };
  }

  sync({ space, workers = [], visible = false, reducedMotion = false, pomodoroActive = false, workplaces = false, now = 0, deferPlanning = false }) {
    if (this.space !== space) {
      this.slots.clear();
      this.actors.clear();
      this.reservations.clear();
      this.corridors.clear();
      this.socialSlotReserve = 0;
      this.space = space;
    }
    this.setVisible(visible);

    const live = new Set(workers.map(w => w.key));
    for (const [key, actor] of this.actors.entries()) {
      if (!live.has(key)) {
        this.releaseReservation(actor);
        this.corridors.releaseAllFor(key);
        this.actors.delete(key);
        this.slots.delete(key);
      }
    }

    const occupied = new Set(this.slots.values());
    let nextFree = 0;
    for (const worker of [...workers].sort((a, b) => a.key.localeCompare(b.key))) {
      let actor = this.actors.get(worker.key);
      if (!actor) {
        while (occupied.has(nextFree)) nextFree++;
        this.slots.set(worker.key, nextFree);
        occupied.add(nextFree);
        const spawn = ISLAND_SPAWNS[nextFree % ISLAND_SPAWNS.length];
        actor = {
          key: worker.key,
          slot: nextFree,
          x: spawn.x,
          y: spawn.y,
          region: spawn.region,
          facing: spawn.facing,
          speed: this.speed,
          state: 'rest', // 'rest' | 'walk' | 'wait' | 'arrive'
          route: null,
          segmentIndex: 0,
          traveled: 0,
          phase: 0,
          settleRemaining: 0,
          frameMs: worker.walk?.frameDurationMs ?? 125,
          reservation: null,
          waitingSince: null,
          waitElapsed: 0,
          waitingForCorridor: null,
          waitReason: null,
          stationaryWait: false,
          detouredSeg: -1,
          replans: 0,
          nextOpportunityAt: undefined,
          retries: 0,
          eligible: false,
          workplace: null,
          workplaceReady: false,
          socialHold: null,
          socialEventId: null,
          socialFailed: null,
          activityHold: null,
          activityEventId: null,
          activityFailed: null,
        };
        this.scheduleOpportunity(actor, now, INITIAL_STAGGER_MIN_MS, INITIAL_STAGGER_MAX_MS);
        this.actors.set(worker.key, actor);
        this.stats.regionsVisited.add(actor.region);
      }

      if (actor.held || actor.swimming || actor.aboard) {
        actor.eligible = false;
        actor.workplaceReady = false;
        continue;
      }
      actor.frameMs = worker.walk?.frameDurationMs ?? 125;
      const isEligible =
        this.visible &&
        !reducedMotion &&
        !pomodoroActive &&
        !!worker.walk &&
        worker.status === 'idle' &&
        worker.animation === 'idle' &&
        !worker.decoration;

      const wasEligible = actor.eligible;
      actor.eligible = isEligible;
      const realWork = workplaces && worker.status === 'working';
      const canTravel = this.visible && !reducedMotion;
      actor.workplaceReady = realWork && canTravel && !!worker.walk && worker.animation !== 'skill';

      if (realWork) {
        if (actor.workplace === null || !canTravel && actor.workplace !== 'fallback') {
          if (actor.state !== 'rest' || actor.reservation || actor.socialHold || actor.activityHold ||
              this.corridors.holdsAnyCorridor(actor.key)) this.stopActorInPlace(actor, now, { interrupted: true });
          actor.workplace = canTravel ? 'pending' : 'fallback';
        }
        actor.nextOpportunityAt = undefined;
      } else {
        if (actor.workplace || !isEligible &&
            (actor.state !== 'rest' || actor.reservation || actor.socialHold || actor.activityHold ||
              this.corridors.holdsAnyCorridor(actor.key))) {
          this.stopActorInPlace(actor, now, { interrupted: true });
        }
        actor.workplace = null;
        if (!isEligible) actor.nextOpportunityAt = undefined;
        else if (!actor.socialHold && !actor.activityHold && (!wasEligible || actor.nextOpportunityAt === undefined)) {
          this.scheduleOpportunity(actor, now, this.restMinMs, this.restMaxMs);
        }
      }
    }

    if (this.visible && !deferPlanning) {
      this.planWorkplaces(now);
      this.planEligible(now);
    }
  }

  isDestinationFree(dest, requesterKey) {
    const holder = this.reservations.get(dest.id);
    if (holder && holder !== requesterKey) return false;
    for (const other of this.actors.values()) {
      if (other.key === requesterKey) continue;
      if (Math.hypot(other.x - dest.x, other.y - dest.y) < this.separationRadius + 6) return false;
      if ((dest.id?.startsWith('workplace:') || other.route?.purpose === 'workplace' ||
          other.route?.purpose === 'meetup' || other.route?.purpose === 'activity') && other.route?.points?.length) {
        const end = other.route.points[other.route.points.length - 1];
        if (Math.hypot(end.x - dest.x, end.y - dest.y) < this.separationRadius + 6) return false;
      }
    }
    return true;
  }

  // Check if a planned polyline is currently clear of stationary blockers (especially in corridors).
  routeHasStationaryBlocker(points, requesterKey) {
    const corridors = corridorsAlongRoute(points);
    for (const cId of corridors) {
      const occ = physicalOccupantsInCorridor(cId, this.actors, requesterKey);
      if (occ.some(o => o.state !== 'walk')) return true;
      const holder = this.corridors.holderOf(cId);
      if (holder && holder !== requesterKey) return true;
    }
    for (const other of this.actors.values()) {
      if (other.key === requesterKey || other.state === 'walk') continue;
      for (let i = 1; i < points.length; i++) {
        if (pointToSegmentDistance(other, points[i - 1], points[i]) < this.separationRadius) {
          return true;
        }
      }
    }
    return false;
  }

  chooseDestination(actor, { excludeDestId = null } = {}) {
    const onHideout = islandAt(actor.x, actor.y, { expanded: true }) === 'quiet-hideout';
    const pool = onHideout ? HIDEOUT_SCENIC_DESTINATIONS : SCENIC_DESTINATIONS;
    const minDist = onHideout ? 42 : MIN_DEST_DISTANCE;
    const valid = pool.filter(dest => {
      if (excludeDestId && dest.id === excludeDestId) return false;
      if (!isExpandedPointWalkable(dest.x, dest.y)) return false;
      if (Math.hypot(dest.x - actor.x, dest.y - actor.y) < minDist) return false;
      return this.isDestinationFree(dest, actor.key);
    });
    if (valid.length === 0) return null;

    // Prefer off-thoroughfare scenic destinations so resting workers don't plug narrow corridor mouths.
    const offRoad = valid.filter(d => d.offThoroughfare);
    const basePool = offRoad.length > 0 ? offRoad : valid;
    const otherRegion = basePool.filter(d => d.region !== actor.region);
    const primaryPool = otherRegion.length > 0 ? otherRegion : basePool;

    // Sample up to 6 candidates deterministically via rng and prefer one with no stationary corridor blocker!
    const shuffled = [...primaryPool];
    const startIdx = Math.floor(Math.max(0, Math.min(0.999999, this.rng())) * shuffled.length);
    const tries = Math.min(shuffled.length, 6);
    let fallback = null;
    for (let k = 0; k < tries; k++) {
      const cand = shuffled[(startIdx + k) % shuffled.length];
      if (!fallback) fallback = cand;
      const route = findExpandedRoute({ x: actor.x, y: actor.y }, { x: cand.x, y: cand.y });
      if (!route.valid || !route.points || route.points.length < 2) continue;
      if (!this.routeHasStationaryBlocker(route.points, actor.key)) return cand;
    }
    // Also check same-region scenic spots if all cross-region routes are currently plugged by stationary workers.
    if (otherRegion.length > 0 && basePool.length > otherRegion.length && !this._routeBudget?.isOverSoftBudget()) {
      for (const cand of basePool) {
        if (cand.region === actor.region) {
          const route = findExpandedRoute({ x: actor.x, y: actor.y }, { x: cand.x, y: cand.y });
          if (route.valid && route.points?.length >= 2 && !this.routeHasStationaryBlocker(route.points, actor.key)) {
            return cand;
          }
          if (this._routeBudget?.isOverSoftBudget()) break;
        }
      }
    }
    return fallback;
  }

  planWorkplaces(now) {
    for (const _ of this.workplaceSteps(now)) {}
  }

  *workplaceSteps(now) {
    if (this.activeMoverCount() >= this.maxConcurrent) return;
    // Actor insertion order is stable for the lifetime of a Space.
    for (const actor of this.actors.values()) {
      if (actor.workplace !== 'pending' || !actor.workplaceReady) continue;
      if (this.activeMoverCount() >= this.maxConcurrent) break;
      const candidates = [];
      for (const anchor of WORKPLACE_ANCHORS) {
        if (this.isDestinationFree(anchor, actor.key)) {
          candidates.push({ anchor, distance: Math.hypot(anchor.x - actor.x, anchor.y - actor.y) });
        }
      }
      candidates.sort((a, b) => a.distance - b.distance);
      // Bound planning to the nearest available stations. Busy actors work in
      // place for the rest of the episode if every candidate is blocked.
      let assigned = false;
      for (let i = 0; i < Math.min(4, candidates.length); i++) {
        const assignedRoute = this.planRouteTo(actor.key, candidates[i].anchor, now, { purpose: 'workplace' });
        yield;
        if (assignedRoute) {
          assigned = true;
          break;
        }
      }
      if (!assigned) {
        actor.workplace = 'fallback';
        this.stats.workplaceFallbacks++;
      }
    }
  }

  planRouteTo(key, destination, now = 0, { allowFromWait = false, purpose } = {}) {
    const actor = this.actors.get(key);
    const workplace = purpose === 'workplace';
    if (!actor || (workplace ? !actor.workplaceReady || actor.workplace !== 'pending' : !actor.eligible)) return false;
    if (!allowFromWait && actor.state !== 'rest') return false;
    if (allowFromWait && actor.state !== 'wait' && actor.state !== 'rest') return false;

    if (!destination || !Number.isFinite(destination.x) || !Number.isFinite(destination.y)) {
      this.stats.routeFailures++;
      return false;
    }
    if (destination.id && !this.isDestinationFree(destination, key)) {
      this.stats.routeFailures++;
      return false;
    }
    if (workplace && Math.hypot(actor.x - destination.x, actor.y - destination.y) <= 1) {
      this.reservations.set(destination.id, actor.key);
      actor.reservation = destination.id;
      actor.workplace = 'station';
      actor.facing = destination.facing;
      return true;
    }
    const result = findExpandedRoute({ x: actor.x, y: actor.y }, { x: destination.x, y: destination.y },
      workplace ? { step: 2 } : undefined);
    if (!result.valid || !result.points || result.points.length < 2) {
      this.stats.routeFailures++;
      actor.retries = Math.min(actor.retries + 1, 5);
      this.scheduleOpportunity(actor, now, RETRY_MIN_MS, RETRY_MAX_MS);
      return false;
    }
    if (workplace && this.routeHasStationaryBlocker(result.points, key)) return false;

    // Validate every segment of the planned route continuously before starting.
    for (let i = 1; i < result.points.length; i++) {
      const a = result.points[i - 1];
      const b = result.points[i];
      // Main-island success proves the expanded check too. Keep expanded
      // validation for failures, including routes on the hideout.
      const mainIslandClear = workplace && isSegmentWalkable(a.x, a.y, b.x, b.y, { step: 2 });
      if (!mainIslandClear && !isExpandedSegmentWalkable(a.x, a.y, b.x, b.y, { step: workplace ? 2 : 4 })) {
        this.stats.routeFailures++;
        actor.retries = Math.min(actor.retries + 1, 5);
        this.scheduleOpportunity(actor, now, RETRY_MIN_MS, RETRY_MAX_MS);
        return false;
      }
    }

    const metrics = buildRouteMetrics(result.points);
    if (metrics.totalLength <= 1) {
      this.stats.routeFailures++;
      this.scheduleOpportunity(actor, now, this.restMinMs, this.restMaxMs);
      return false;
    }

    if (allowFromWait) {
      this.releaseReservation(actor);
      this.corridors.removeFromAllQueues(actor.key);
    }
    if (destination.id) {
      this.reservations.set(destination.id, actor.key);
      actor.reservation = destination.id;
    }
    actor.route = {
      ...metrics,
      destinationId: destination.id ?? null,
      destinationRegion: destination.region ?? expandedRegionAt(destination.x, destination.y),
      ...(workplace ? { purpose, holdFacing: destination.facing } : {}),
    };
    if (workplace) actor.workplace = 'travel';
    actor.segmentIndex = 0;
    actor.traveled = 0;
    actor.phase = 0;
    actor.settleRemaining = 0;
    actor.waitingSince = null;
    actor.waitElapsed = 0;
    actor.waitingForCorridor = null;
    actor.waitReason = null;
    actor.stationaryWait = false;
    actor.mutualWait = false;
    actor.mutualWaitPriorityYield = false;
    actor.detouredSeg = -1;
    actor.state = 'walk';
    actor.retries = 0;
    const firstDx = metrics.segments[0]?.bx - metrics.segments[0]?.ax;
    if (Math.abs(firstDx) > 1.5) actor.facing = firstDx < 0 ? 'left' : 'right';
    this.stats.routesStarted++;
    this.stats.maxConcurrentObserved = Math.max(this.stats.maxConcurrentObserved, this.activeMoverCount());
    return true;
  }

  setSocialSlotReserve(slots = 0) {
    this.socialSlotReserve = Math.max(0, Math.min(this.maxConcurrent - 1, Math.floor(slots)));
  }

  planEligible(now) {
    if (!this.visible) return;
    const roamCap = Math.max(1, this.maxConcurrent - this.socialSlotReserve);
    const budget = this._routeBudget?.active ? this._routeBudget : null;
    if (!budget) {
      const ordered = [...this.actors.values()].sort((a, b) => a.key.localeCompare(b.key));
      for (const actor of ordered) {
        if (!actor.eligible || actor.state !== 'rest' || actor.socialHold || actor.activityHold) continue;
        if (actor.nextOpportunityAt === undefined || now < actor.nextOpportunityAt) continue;
        if (this.activeMoverCount() >= roamCap) {
          actor.nextOpportunityAt = now + this.randRange(RETRY_MIN_MS, RETRY_MAX_MS);
          continue;
        }
        const dest = this.chooseDestination(actor);
        if (!dest) {
          this.stats.routeFailures++;
          actor.nextOpportunityAt = now + this.randRange(RETRY_MIN_MS, RETRY_MAX_MS);
          continue;
        }
        this.planRouteTo(actor.key, dest, now);
      }
      return;
    }

    // Oldest-due fairness (deterministic tie-break by key): deferred actors keep their live
    // nextOpportunityAt untouched (zero RNG draws, zero duplicate queue entries, bounded by
    // live actors) so they run first on the next animation wake without starvation.
    const due = [];
    for (const actor of this.actors.values()) {
      if (!actor.eligible || actor.state !== 'rest' || actor.socialHold || actor.activityHold) continue;
      if (actor.nextOpportunityAt === undefined || now < actor.nextOpportunityAt) continue;
      due.push(actor);
    }
    due.sort((a, b) => (a.nextOpportunityAt - b.nextOpportunityAt) || a.key.localeCompare(b.key));
    for (const actor of due) {
      if (this.activeMoverCount() >= roamCap) {
        actor.nextOpportunityAt = now + this.randRange(RETRY_MIN_MS, RETRY_MAX_MS);
        continue;
      }
      if (!budget.canStart()) {
        budget.recordDefer('idle', actor.key, now - actor.nextOpportunityAt);
        continue;
      }
      budget.run('idle', () => {
        const dest = this.chooseDestination(actor);
        if (!dest) {
          this.stats.routeFailures++;
          actor.nextOpportunityAt = now + this.randRange(RETRY_MIN_MS, RETRY_MAX_MS);
          return;
        }
        this.planRouteTo(actor.key, dest, now);
      });
    }
  }

  // Exact analytic swept-pair clearance check against all other actors (including committed
  // simultaneous moves of higher-priority actors in the same substep).
  checkSweptClearance(actor, ax, ay, bx, by, committedMoves) {
    let minDist = Infinity;
    const a0 = { x: ax, y: ay };
    const a1 = { x: bx, y: by };
    for (const other of this.actors.values()) {
      if (other.key === actor.key) continue;
      const move = committedMoves.get(other.key);
      const b0 = move ? move.from : { x: other.x, y: other.y };
      const b1 = move ? move.to : { x: other.x, y: other.y };
      const swept = sweptPairMinDistance(a0, a1, b0, b1);
      if (swept < minDist) minDist = swept;
      const before = Math.hypot(b0.x - ax, b0.y - ay);
      const after = Math.hypot(b1.x - bx, b1.y - by);
      // Block if entering separation radius or getting closer while already within separation radius.
      if (swept < this.separationRadius && (before >= this.separationRadius || after < before - 0.5)) {
        return { ok: false, minDist: swept, blocker: other };
      }
    }
    if (minDist < this.stats.minSeparationObserved) this.stats.minSeparationObserved = minDist;
    return { ok: true, minDist };
  }

  enterWaitState(actor, now, reason, { corridorId = null, stationary = false, mutualWait = false, mutualWaitPriorityYield = false } = {}) {
    if (actor.state !== 'wait') {
      this.stats.blockedEpisodes++;
      this.stats.blockedStops++;
      this.recordBlockedReason(reason);
      actor.waitingSince = now;
      actor.waitElapsed = 0;
    }
    actor.state = 'wait';
    actor.waitingForCorridor = corridorId;
    actor.waitReason = reason;
    actor.stationaryWait = stationary;
    actor.mutualWait = mutualWait;
    actor.mutualWaitPriorityYield = mutualWaitPriorityYield;
    actor.phase = 0; // Planted standing pose while waiting
  }

  // Bounded 1-time safe replan for an active activity/meetup approach if a runtime step guard
  // rejects a candidate substep. Never weakens the movement guard or fabricates paths.
  tryBoundedApproachReplan(actor) {
    if (!actor.route?.points?.length || actor.replans >= 1) return false;
    if (corridorAt(actor.x, actor.y) !== null || this.corridors.holdsAnyCorridor(actor.key)) return false;
    const endPt = actor.route.points[actor.route.points.length - 1];
    const route = findRoute({ x: actor.x, y: actor.y }, { x: endPt.x, y: endPt.y }, { step: 1 });
    if (!route.valid || !route.points || route.points.length < 2) return false;
    for (let i = 1; i < route.points.length; i++) {
      if (!isSegmentWalkable(route.points[i - 1].x, route.points[i - 1].y, route.points[i].x, route.points[i].y, { clearance: GROUND_FOOTPRINT_RADIUS, step: 1 })) {
        return false;
      }
    }
    const metrics = buildRouteMetrics(route.points);
    if (metrics.totalLength <= 1) return false;
    actor.route = {
      ...metrics,
      destinationId: actor.route.destinationId,
      destinationRegion: actor.route.destinationRegion,
      purpose: actor.route.purpose,
      cooperative: !!actor.route.cooperative,
      socialEventId: actor.route.socialEventId ?? null,
      activityEventId: actor.route.activityEventId ?? null,
      holdFacing: actor.route.holdFacing ?? null,
    };
    actor.segmentIndex = 0;
    actor.traveled = 0;
    actor.detouredSeg = -1;
    actor.replans += 1;
    this.stats.replansUsed++;
    return true;
  }

  trySpliceDetour(actor, blocker) {
    if (!actor.route || actor.detouredSeg === actor.segmentIndex) return false;
    const seg = actor.route.segments[actor.segmentIndex];
    if (!seg) return false;
    const isApproach = actor.route.purpose === 'meetup' || actor.route.purpose === 'activity';
    let targetIndex = actor.segmentIndex + 1;
    let targetPt = { x: seg.bx, y: seg.by };
    // For approach routes stopped right before an intermediate waypoint in an open plaza,
    // look ahead one waypoint so findOpenAreaDetour has enough vector length to curve cleanly.
    if (isApproach && Math.hypot(targetPt.x - actor.x, targetPt.y - actor.y) < 36 && targetIndex + 1 < actor.route.points.length) {
      targetIndex += 1;
      targetPt = actor.route.points[targetIndex];
    }
    const detour = findOpenAreaDetour(actor, targetPt, blocker, this.actors, this.separationRadius, { step: isApproach ? 1 : 4 });
    if (!detour) return false;

    // Rebuild route from current position -> detour -> remaining original waypoints
    const tail = actor.route.points.slice(targetIndex);
    const nextPoints = [{ x: actor.x, y: actor.y }, detour, ...tail];
    const metrics = buildRouteMetrics(nextPoints);
    if (metrics.totalLength <= 1) return false;
    actor.route = {
      ...metrics,
      destinationId: actor.route.destinationId,
      destinationRegion: actor.route.destinationRegion,
      purpose: actor.route.purpose ?? 'roam',
      cooperative: !!actor.route.cooperative,
      socialEventId: actor.route.socialEventId ?? null,
      activityEventId: actor.route.activityEventId ?? null,
      holdFacing: actor.route.holdFacing ?? null,
    };
    actor.segmentIndex = 0;
    actor.traveled = 0;
    actor.detouredSeg = 0;
    this.stats.detoursUsed++;
    return true;
  }

  tryReplanOrAbandon(actor, now) {
    if (actor.route?.purpose === 'workplace') {
      this.stats.abandonedRoutes++;
      this.stats.workplaceFallbacks++;
      this.recordBlockedReason('workplace-abandon');
      this.stopActorInPlace(actor, now);
      return false;
    }
    if (actor.route?.purpose === 'meetup') {
      const eventId = actor.route.socialEventId ?? actor.socialEventId;
      const failReason = actor.waitReason ? `approach-${actor.waitReason}` : 'approach-blocked';
      this.stats.abandonedRoutes++;
      this.recordBlockedReason('meetup-approach-abandon');
      this.stopActorInPlace(actor, now);
      actor.socialEventId = eventId;
      actor.socialFailed = failReason;
      return false;
    }
    if (actor.route?.purpose === 'activity') {
      const eventId = actor.route.activityEventId ?? actor.activityEventId;
      const failReason = actor.waitReason ? `approach-${actor.waitReason}` : 'approach-blocked';
      this.stats.abandonedRoutes++;
      this.recordBlockedReason('activity-approach-abandon');
      this.stopActorInPlace(actor, now);
      actor.activityEventId = eventId;
      actor.activityFailed = failReason;
      return false;
    }
    if (actor.replans < MAX_REPLANS_PER_TRIP) {
      const prevDest = actor.route?.destinationId ?? null;
      const alt = this.chooseDestination(actor, { excludeDestId: prevDest });
      if (alt) {
        const nextReplans = actor.replans + 1;
        if (this.planRouteTo(actor.key, alt, now, { allowFromWait: true })) {
          actor.replans = nextReplans;
          this.stats.replansUsed++;
          return true;
        }
      }
    }
    this.stats.abandonedRoutes++;
    this.recordBlockedReason('impossible-or-timeout-abandon');
    this.stopActorInPlace(actor, now);
    actor.nextOpportunityAt = now + this.randRange(RETRY_MIN_MS, RETRY_MAX_MS);
    return false;
  }

  advanceSubstep(dtMs, now) {
    let changed = false;
    const committedMoves = new Map();
    // Deterministic fair priority order: corridor holders > oldest waiters > walkers > stable key
    const ordered = [...this.actors.values()].sort((a, b) => compareActorPriority(a, b, this.corridors));

    for (const actor of ordered) {
      if (actor.state === 'wait' && actor.route) {
        actor.waitElapsed += dtMs;
        this.stats.totalWaitMs += dtMs;
        if (actor.waitElapsed > this.stats.longestWaitMs) this.stats.longestWaitMs = actor.waitElapsed;

        // Try resuming if corridor or path ahead has cleared
        let canResume = false;
        const curSeg = actor.route.segments[actor.segmentIndex];
        const segCap = curSeg && actor.traveled < curSeg.endDist - 1e-3 ? curSeg.endDist : actor.route.totalLength;
        const probeDist = Math.min(actor.route.totalLength, segCap, actor.traveled + (actor.speed * dtMs) / 1000);
        const probe = sampleRoute(actor.route, probeDist);

        if (actor.waitingForCorridor) {
          const dir = Math.abs(probe.dx) > Math.abs(probe.dy)
            ? (probe.dx >= 0 ? 'east' : 'west')
            : (probe.dy >= 0 ? 'south' : 'north');
          const acq = this.corridors.tryAcquire(actor.waitingForCorridor, actor.key, dir, this.actors, now);
          if (acq.ok) {
            const clr = this.checkSweptClearance(actor, actor.x, actor.y, probe.x, probe.y, committedMoves);
            if (clr.ok) {
              actor.waitingForCorridor = null;
              actor.waitReason = null;
              actor.waitingSince = null;
              actor.waitElapsed = 0;
              actor.stationaryWait = false;
              actor.mutualWait = false;
              actor.mutualWaitPriorityYield = false;
              actor.state = 'walk';
              canResume = true;
            }
          } else {
            actor.stationaryWait = !!acq.stationary;
            actor.mutualWait = false;
            actor.mutualWaitPriorityYield = false;
          }
        } else {
          const clr = this.checkSweptClearance(actor, actor.x, actor.y, probe.x, probe.y, committedMoves);
          if (clr.ok) {
            actor.waitReason = null;
            actor.waitingSince = null;
            actor.waitElapsed = 0;
            actor.stationaryWait = false;
            actor.mutualWait = false;
            actor.mutualWaitPriorityYield = false;
            actor.state = 'walk';
            canResume = true;
          } else if (clr.blocker && this.trySpliceDetour(actor, clr.blocker)) {
            actor.waitReason = null;
            actor.waitingSince = null;
            actor.waitElapsed = 0;
            actor.stationaryWait = false;
            actor.mutualWait = false;
            actor.mutualWaitPriorityYield = false;
            actor.state = 'walk';
            canResume = true;
          } else if (clr.blocker) {
            const isApproach = actor.route?.purpose === 'meetup' || actor.route?.purpose === 'activity';
            if (!isApproach) {
              actor.stationaryWait = clr.blocker.state !== 'walk';
              actor.mutualWait = false;
              actor.mutualWaitPriorityYield = false;
            } else {
              // Approaches only treat a resting actor as truly stationary; another waiting mover is a
              // mutual wait broken deterministically so roaming/lower-priority actors yield first.
              actor.stationaryWait = clr.blocker.state === 'rest';
              if (clr.blocker.state === 'wait') {
                actor.mutualWait = true;
                const bSpec = clr.blocker.route?.purpose === 'meetup' || clr.blocker.route?.purpose === 'activity';
                actor.mutualWaitPriorityYield = bSpec && compareActorPriority(actor, clr.blocker, this.corridors) > 0;
              } else {
                actor.mutualWait = false;
                actor.mutualWaitPriorityYield = false;
              }
            }
          }
        }

        if (!canResume) {
          const isApproach = actor.route?.purpose === 'meetup' || actor.route?.purpose === 'activity';
          let limitMs = MAX_WAIT_MS;
          if (actor.stationaryWait) {
            limitMs = STATIONARY_BLOCK_WAIT_MS;
          } else if (isApproach && actor.mutualWait && actor.mutualWaitPriorityYield) {
            limitMs = MUTUAL_WAIT_YIELD_MS;
          } else if (isApproach && actor.waitingForCorridor) {
            limitMs = CORRIDOR_APPROACH_WAIT_MS;
          }
          if (actor.waitElapsed >= limitMs) {
            this.tryReplanOrAbandon(actor, now);
            changed = true;
          }
          continue;
        }
      }

      if (actor.state === 'walk' && actor.route) {
        const total = actor.route.totalLength;
        const edgeDist = Math.min(actor.traveled, Math.max(0, total - actor.traveled));
        const easeFactor = edgeDist < EASE_DISTANCE_UNITS ? 0.55 + 0.45 * (edgeDist / EASE_DISTANCE_UNITS) : 1;
        const stepDist = (actor.speed * easeFactor * dtMs) / 1000;
        const curSeg = actor.route.segments[actor.segmentIndex];
        const segCap = curSeg && actor.traveled < curSeg.endDist - 1e-3 ? curSeg.endDist : total;
        const nextDist = Math.min(total, segCap, actor.traveled + stepDist);
        const sample = sampleRoute(actor.route, nextDist);

        // 1. Continuous static ground & obstacle swept validation (strict guard, never bypassed)
        const isApproachStep = actor.route?.purpose === 'meetup' || actor.route?.purpose === 'activity' ||
          actor.route?.purpose === 'workplace';
        if (!isExpandedPointWalkable(sample.x, sample.y, { clearance: GROUND_FOOTPRINT_RADIUS }) ||
            !isExpandedSegmentWalkable(actor.x, actor.y, sample.x, sample.y, { clearance: GROUND_FOOTPRINT_RADIUS, step: isApproachStep ? 1 : 6 })) {
          this.stats.invalidStepsRejected++;
          const purpose = actor.route?.purpose;
          if ((purpose === 'activity' || purpose === 'meetup' || purpose === 'workplace') && this.tryBoundedApproachReplan(actor)) {
            changed = true;
            continue;
          }
          const socialId = purpose === 'meetup' ? (actor.route.socialEventId ?? actor.socialEventId) : null;
          const actId = purpose === 'activity' ? (actor.route.activityEventId ?? actor.activityEventId) : null;
          this.stopActorInPlace(actor, now);
          if (socialId) {
            actor.socialEventId = socialId;
            actor.socialFailed = 'approach-invalid-step';
          } else if (actId) {
            actor.activityEventId = actId;
            actor.activityFailed = 'approach-invalid-step';
          }
          changed = true;
          continue;
        }

        // 2. Corridor reservation before entering a single-file bottleneck
        const enteringCorridor = corridorEnteredOnSegment({ x: actor.x, y: actor.y }, { x: sample.x, y: sample.y });
        if (enteringCorridor) {
          const dir = Math.abs(sample.dx) > Math.abs(sample.dy)
            ? (sample.dx >= 0 ? 'east' : 'west')
            : (sample.dy >= 0 ? 'south' : 'north');
          const acq = this.corridors.tryAcquire(enteringCorridor, actor.key, dir, this.actors, now);
          if (!acq.ok) {
            this.enterWaitState(actor, now, acq.reason, { corridorId: enteringCorridor, stationary: !!acq.stationary });
            changed = true;
            continue;
          }
        }

        // 3. Exact analytic swept-pair dynamic clearance (handles simultaneous & diagonal crossings)
        const clearance = this.checkSweptClearance(actor, actor.x, actor.y, sample.x, sample.y, committedMoves);
        if (!clearance.ok) {
          // In open areas, attempt a bounded lateral local detour before waiting!
          if (clearance.blocker && this.trySpliceDetour(actor, clearance.blocker)) {
            const dSample = sampleRoute(actor.route, Math.min(actor.route.totalLength, stepDist));
            const dClr = this.checkSweptClearance(actor, actor.x, actor.y, dSample.x, dSample.y, committedMoves);
            if (dClr.ok && isExpandedSegmentWalkable(actor.x, actor.y, dSample.x, dSample.y, { clearance: GROUND_FOOTPRINT_RADIUS, step: 1 })) {
              const moved = Math.hypot(dSample.x - actor.x, dSample.y - actor.y);
              committedMoves.set(actor.key, { from: { x: actor.x, y: actor.y }, to: { x: dSample.x, y: dSample.y } });
              actor.x = dSample.x;
              actor.y = dSample.y;
              actor.traveled = Math.min(actor.route.totalLength, stepDist);
              actor.segmentIndex = dSample.segmentIndex;
              if (Math.abs(dSample.dx) > 1.5) actor.facing = dSample.dx < 0 ? 'left' : 'right';
              actor.phase = (actor.traveled / CONTACT_STEP_UNITS) * 2 * actor.frameMs;
              actor.region = expandedRegionAt(actor.x, actor.y) ?? actor.region;
              this.stats.regionsVisited.add(actor.region);
              this.stats.totalCanonicalDistance += moved;
              changed = true;
              continue;
            }
          }
          const isApproach = actor.route?.purpose === 'meetup' || actor.route?.purpose === 'activity';
          const isStationary = isApproach
            ? (clearance.blocker && clearance.blocker.state === 'rest')
            : (clearance.blocker && clearance.blocker.state !== 'walk');
          const isMutual = isApproach && clearance.blocker && clearance.blocker.state === 'wait';
          const reason = isStationary ? 'actor-ahead' : 'simultaneous-crossing';
          let mutualYield = false;
          if (isMutual) {
            const bSpec = clearance.blocker.route?.purpose === 'meetup' || clearance.blocker.route?.purpose === 'activity';
            mutualYield = bSpec && compareActorPriority(actor, clearance.blocker, this.corridors) > 0;
          }
          this.enterWaitState(actor, now, reason, {
            stationary: !!isStationary,
            mutualWait: !!isMutual,
            mutualWaitPriorityYield: mutualYield,
          });
          changed = true;
          continue;
        }

        const moved = Math.hypot(sample.x - actor.x, sample.y - actor.y);
        committedMoves.set(actor.key, { from: { x: actor.x, y: actor.y }, to: { x: sample.x, y: sample.y } });
        actor.x = sample.x;
        actor.y = sample.y;
        actor.traveled = nextDist;
        actor.segmentIndex = sample.segmentIndex;
        if (Math.abs(sample.dx) > 1.5) actor.facing = sample.dx < 0 ? 'left' : 'right';
        actor.phase = (actor.traveled / CONTACT_STEP_UNITS) * 2 * actor.frameMs;
        actor.region = expandedRegionAt(actor.x, actor.y) ?? actor.region;
        this.stats.regionsVisited.add(actor.region);
        this.stats.totalCanonicalDistance += moved;
        changed = true;

        const workplaceTrip = actor.route.purpose === 'workplace';
        if (actor.traveled >= total - (workplaceTrip ? 0 : 0.5)) {
          const endPt = actor.route.points[actor.route.points.length - 1];
          // A workplace settles only after its exact endpoint passes the existing swept guard.
          if (!workplaceTrip && isExpandedSegmentWalkable(actor.x, actor.y, endPt.x, endPt.y)) {
            actor.x = endPt.x;
            actor.y = endPt.y;
          }
          actor.region = expandedRegionAt(actor.x, actor.y) ?? actor.region;
          this.stats.regionsVisited.add(actor.region);
          actor.state = 'arrive';
          actor.settleRemaining = SETTLE_MS;
          actor.phase = 0;
        }
      } else if (actor.state === 'arrive') {
        actor.settleRemaining = Math.max(0, actor.settleRemaining - dtMs);
        if (actor.settleRemaining === 0) {
          const isMeetup = actor.route?.purpose === 'meetup' && !!actor.route?.socialEventId;
          const isActivity = actor.route?.purpose === 'activity' && !!actor.route?.activityEventId;
          const isWorkplace = actor.route?.purpose === 'workplace';
          const isCoop = isActivity && !!actor.route?.cooperative;
          const holdFacing = actor.route?.holdFacing ?? actor.facing;
          const socialEventId = actor.route?.socialEventId ?? null;
          const activityEventId = actor.route?.activityEventId ?? null;
          const destId = actor.reservation;
          if (!isMeetup && !isActivity && !isWorkplace) this.releaseReservation(actor);
          this.corridors.releaseAllFor(actor.key);
          actor.route = null;
          actor.segmentIndex = 0;
          actor.traveled = 0;
          actor.phase = 0;
          actor.replans = 0;
          actor.detouredSeg = -1;
          actor.state = 'rest';
          if (isWorkplace) {
            actor.facing = holdFacing;
            actor.workplace = 'station';
            actor.nextOpportunityAt = undefined;
            this.stats.workplaceRoutesCompleted++;
          } else if (isMeetup) {
            actor.facing = holdFacing;
            actor.socialEventId = socialEventId;
            actor.socialHold = { eventId: socialEventId, destId, facing: holdFacing };
            actor.nextOpportunityAt = undefined;
            this.stats.socialRoutesCompleted++;
          } else if (isActivity) {
            actor.facing = holdFacing;
            actor.activityEventId = activityEventId;
            actor.activityHold = { eventId: activityEventId, destId, facing: holdFacing, cooperative: isCoop };
            actor.nextOpportunityAt = undefined;
            if (isCoop) this.stats.coopActivityRoutesCompleted++;
            else this.stats.activityRoutesCompleted++;
          } else {
            actor.nextOpportunityAt = now + this.randRange(this.restMinMs, this.restMaxMs);
            this.stats.ordinaryRoutesCompleted++;
          }
          this.stats.routesCompleted++;
          changed = true;
        }
      }
    }

    // Promptly release any corridor whose holder has physically departed it.
    this.corridors.releaseDeparted(this.actors);
    return changed;
  }

  tick(elapsedMs, now = 0) {
    if (!this.visible || !Number.isFinite(elapsedMs) || elapsedMs < 0) return false;
    let changed = false;
    const bounded = Math.min(elapsedMs, MAX_TICK_ELAPSED_MS);
    let remaining = bounded;
    let cursorNow = now - bounded;
    while (remaining > 0) {
      const dt = Math.min(remaining, MAX_SUBSTEP_MS);
      cursorNow += dt;
      if (this.advanceSubstep(dt, cursorNow)) changed = true;
      remaining -= dt;
    }
    const before = this.stats.routesStarted;
    this.planWorkplaces(now);
    this.planEligible(now);
    if (this.stats.routesStarted !== before) changed = true;
    return changed;
  }

  nextFrameDelay(now = 0) {
    if (!this.visible || this.actors.size === 0) return null;
    let delay = Infinity;
    for (const actor of this.actors.values()) {
      if (actor.state === 'walk' || actor.state === 'wait') {
        delay = Math.min(delay, STEP_MS);
      } else if (actor.state === 'arrive') {
        delay = Math.min(delay, Math.max(1, actor.settleRemaining));
      } else if (actor.eligible && actor.nextOpportunityAt !== undefined) {
        delay = Math.min(delay, Math.max(STEP_MS, actor.nextOpportunityAt - now));
      }
    }
    if (this._routeBudget?.hasDeferred()) {
      delay = Math.min(delay, this._routeBudget.deferredWakeMs);
    }
    return delay === Infinity ? null : delay;
  }

  // ---- Coordinated social meetup hooks (WorldMotion2D remains sole position writer) ----

  canParticipateInMeetup(key, { allowOpenWalkRetask = false } = {}) {
    const actor = this.actors.get(key);
    if (!actor || !actor.eligible) return { ok: false, reason: 'ineligible' };
    if (actor.socialHold || actor.route?.purpose === 'meetup') return { ok: false, reason: 'already-in-meetup' };
    if (actor.activityHold || actor.route?.purpose === 'activity') return { ok: false, reason: 'in-activity' };
    if (corridorAt(actor.x, actor.y) !== null || this.corridors.holdsAnyCorridor(actor.key)) {
      return { ok: false, reason: 'in-corridor' };
    }
    if (actor.state === 'rest') return { ok: true, mode: 'rest' };
    if (allowOpenWalkRetask && actor.state === 'walk' && !actor.waitingForCorridor) {
      return { ok: true, mode: 'walk' };
    }
    return { ok: false, reason: 'busy-moving' };
  }

  isMeetupEndpointFree(pt, destId, participantKeys) {
    if (!isPointWalkable(pt.x, pt.y, { clearance: GROUND_FOOTPRINT_RADIUS })) return false;
    if (corridorAt(pt.x, pt.y) !== null) return false;
    const holder = this.reservations.get(destId);
    if (holder && !participantKeys.has(holder)) return false;
    for (const other of this.actors.values()) {
      if (participantKeys.has(other.key)) continue;
      if (Math.hypot(other.x - pt.x, other.y - pt.y) < this.separationRadius + 6) return false;
      if (other.route?.points?.length) {
        const end = other.route.points[other.route.points.length - 1];
        if (Math.hypot(end.x - pt.x, end.y - pt.y) < this.separationRadius + 6) return false;
      }
    }
    return true;
  }

  evaluateMeetupPlan(keyA, keyB, spot, { maxRouteDist = 1100, allowOpenWalkRetask = false } = {}) {
    if (!this.visible || !spot?.a || !spot?.b || keyA === keyB) return { ok: false, reason: 'invalid-args' };
    const pA = this.canParticipateInMeetup(keyA, { allowOpenWalkRetask });
    if (!pA.ok) return { ok: false, reason: pA.reason };
    const pB = this.canParticipateInMeetup(keyB, { allowOpenWalkRetask });
    if (!pB.ok) return { ok: false, reason: pB.reason };

    const participants = new Set([keyA, keyB]);
    const destIdA = `meetup:${spot.id}:a`;
    const destIdB = `meetup:${spot.id}:b`;
    if (!this.isMeetupEndpointFree(spot.a, destIdA, participants) ||
        !this.isMeetupEndpointFree(spot.b, destIdB, participants)) {
      return { ok: false, reason: 'endpoint-occupied' };
    }

    const actorA = this.actors.get(keyA);
    const actorB = this.actors.get(keyB);
    const baseMovers = this.activeMoverCount();
    const retaskedCount = (pA.mode === 'walk' ? 1 : 0) + (pB.mode === 'walk' ? 1 : 0);

    // Try the shorter Euclidean non-crossing orientation first to avoid redundant Dijkstra calls.
    const dStraight = Math.max(
      Math.hypot(spot.a.x - actorA.x, spot.a.y - actorA.y),
      Math.hypot(spot.b.x - actorB.x, spot.b.y - actorB.y),
    );
    const dCross = Math.max(
      Math.hypot(spot.b.x - actorA.x, spot.b.y - actorA.y),
      Math.hypot(spot.a.x - actorB.x, spot.a.y - actorB.y),
    );
    const pairStraight = [
      { key: keyA, actor: actorA, mode: pA.mode, endpoint: spot.a, destId: destIdA },
      { key: keyB, actor: actorB, mode: pB.mode, endpoint: spot.b, destId: destIdB },
    ];
    const pairCross = [
      { key: keyA, actor: actorA, mode: pA.mode, endpoint: spot.b, destId: destIdB },
      { key: keyB, actor: actorB, mode: pB.mode, endpoint: spot.a, destId: destIdA },
    ];
    const orientations = dStraight <= dCross ? [pairStraight, pairCross] : [pairCross, pairStraight];

    let best = null;
    let sawBlocked = false;
    let sawCap = false;

    for (const pair of orientations) {
      let valid = true;
      let newlyMoving = 0;
      const assignments = [];
      for (const item of pair) {
        const directDist = Math.hypot(item.endpoint.x - item.actor.x, item.endpoint.y - item.actor.y);
        if (directDist <= 8) {
          assignments.push({
            key: item.key,
            endpoint: item.endpoint,
            destId: item.destId,
            region: spot.region,
            distance: 0,
            routePoints: null,
            alreadyAtEndpoint: true,
          });
          continue;
        }
        if (item.mode === 'rest') newlyMoving++;
      }
      if (baseMovers + newlyMoving > this.maxConcurrent) {
        sawCap = true;
        continue;
      }
      for (const item of pair) {
        if (assignments.some(a => a.key === item.key)) continue;
        const route = findRoute({ x: item.actor.x, y: item.actor.y }, { x: item.endpoint.x, y: item.endpoint.y }, { step: 2 });
        if (!route.valid || !route.points || route.points.length < 2) {
          valid = false;
          break;
        }
        if (route.distance > maxRouteDist) {
          valid = false;
          break;
        }
        if (this.routeHasStationaryBlocker(route.points, item.key)) {
          sawBlocked = true;
          valid = false;
          break;
        }
        assignments.push({
          key: item.key,
          endpoint: item.endpoint,
          destId: item.destId,
          region: spot.region,
          distance: route.distance,
          routePoints: route.points,
          alreadyAtEndpoint: false,
        });
      }
      if (!valid || assignments.length !== 2) continue;
      // Reject any endpoint assignment where the earlier-arriving partner would park directly on
      // the later partner's approach path (e.g. narrow terraces, patios, or pier throats).
      if (pairOrientationSelfBlocks(assignments, this.separationRadius)) {
        sawBlocked = true;
        continue;
      }
      const maxDist = Math.max(assignments[0].distance, assignments[1].distance);
      const totalDist = assignments[0].distance + assignments[1].distance;
      best = { ok: true, spotId: spot.id, region: spot.region, assignments, maxDist, totalDist, retaskedCount };
      break;
    }

    if (best) return best;
    if (sawCap) return { ok: false, reason: 'mover-cap' };
    if (sawBlocked) return { ok: false, reason: 'route-blocked' };
    return { ok: false, reason: 'no-valid-route' };
  }

  startMeetupPair(eventId, plan, now = 0) {
    if (!this.visible || !eventId || !plan?.ok || !Array.isArray(plan.assignments) || plan.assignments.length !== 2) {
      return { ok: false, reason: 'invalid-plan' };
    }
    const keys = plan.assignments.map(a => a.key);
    const participants = new Set(keys);
    // Final atomic verification before mutating any state
    for (const a of plan.assignments) {
      const actor = this.actors.get(a.key);
      if (!actor || !actor.eligible || corridorAt(actor.x, actor.y) !== null || this.corridors.holdsAnyCorridor(a.key)) {
        return { ok: false, reason: 'participant-changed' };
      }
      if (!this.isMeetupEndpointFree(a.endpoint, a.destId, participants)) {
        return { ok: false, reason: 'endpoint-occupied' };
      }
    }

    const applied = [];
    for (const a of plan.assignments) {
      const actor = this.actors.get(a.key);
      // Release any prior roaming destination reservation & wait queues before taking meetup endpoint
      this.releaseReservation(actor);
      this.corridors.removeFromAllQueues(actor.key);
      actor.socialFailed = null;
      actor.socialEventId = eventId;

      if (a.alreadyAtEndpoint || !a.routePoints) {
        this.reservations.set(a.destId, actor.key);
        actor.reservation = a.destId;
        actor.route = null;
        actor.state = 'rest';
        actor.phase = 0;
        actor.facing = a.endpoint.facing;
        actor.socialHold = { eventId, destId: a.destId, facing: a.endpoint.facing };
        actor.nextOpportunityAt = undefined;
        applied.push(actor.key);
        continue;
      }

      const metrics = buildRouteMetrics(a.routePoints);
      if (metrics.totalLength <= 1) {
        // Rollback everything applied so far
        for (const k of applied) this.releaseMeetupActor(k, now, { interrupted: false });
        actor.socialEventId = null;
        return { ok: false, reason: 'degenerate-route' };
      }

      this.reservations.set(a.destId, actor.key);
      actor.reservation = a.destId;
      actor.socialHold = null;
      actor.route = {
        ...metrics,
        destinationId: a.destId,
        destinationRegion: a.region ?? regionAt(a.endpoint.x, a.endpoint.y),
        purpose: 'meetup',
        socialEventId: eventId,
        holdFacing: a.endpoint.facing,
      };
      actor.segmentIndex = 0;
      actor.traveled = 0;
      actor.phase = 0;
      actor.settleRemaining = 0;
      actor.waitingSince = null;
      actor.waitElapsed = 0;
      actor.waitingForCorridor = null;
      actor.waitReason = null;
      actor.stationaryWait = false;
      actor.detouredSeg = -1;
      actor.replans = 0;
      actor.state = 'walk';
      actor.retries = 0;
      const firstDx = metrics.segments[0]?.bx - metrics.segments[0]?.ax;
      if (Math.abs(firstDx) > 1.5) actor.facing = firstDx < 0 ? 'left' : 'right';
      this.stats.routesStarted++;
      this.stats.maxConcurrentObserved = Math.max(this.stats.maxConcurrentObserved, this.activeMoverCount());
      applied.push(actor.key);
    }

    return { ok: true, eventId };
  }

  isMeetupActorArrived(key, eventId) {
    const actor = this.actors.get(key);
    return !!actor && actor.socialHold?.eventId === eventId;
  }

  meetupFailureFor(key, eventId) {
    const actor = this.actors.get(key);
    if (!actor) return 'participant-removed';
    if (!actor.eligible) return 'participant-ineligible';
    if (actor.socialFailed && actor.socialEventId === eventId) return actor.socialFailed;
    // Detect if actor lost its meetup walk or hold unexpectedly
    if (actor.socialHold?.eventId !== eventId && actor.route?.socialEventId !== eventId) {
      return 'meetup-route-lost';
    }
    return null;
  }

  setMeetupFacing(key, eventId, facing) {
    const actor = this.actors.get(key);
    if (!actor || actor.socialHold?.eventId !== eventId) return false;
    if (facing === 'left' || facing === 'right') {
      actor.facing = facing;
      actor.socialHold.facing = facing;
      return true;
    }
    return false;
  }

  releaseMeetupActor(key, now = 0, { interrupted = false } = {}) {
    const actor = this.actors.get(key);
    if (!actor) return false;
    const wasMeetupWalk = actor.route?.purpose === 'meetup';
    const wasHold = !!actor.socialHold;
    const hadMeetupRes = typeof actor.reservation === 'string' && actor.reservation.startsWith('meetup:');

    if (wasMeetupWalk) {
      this.stopActorInPlace(actor, now, { interrupted });
      return true;
    }
    if (wasHold || hadMeetupRes || actor.socialEventId) {
      if (hadMeetupRes) this.releaseReservation(actor);
      actor.socialHold = null;
      actor.socialEventId = null;
      actor.socialFailed = null;
      if (actor.eligible && actor.state === 'rest') {
        actor.nextOpportunityAt = now + this.randRange(this.restMinMs, this.restMaxMs);
      }
      return true;
    }
    return false;
  }

  // ---- Coordinated solo landmark activity hooks (WorldMotion2D remains sole position writer) ----

  canParticipateInActivity(key, { allowOpenWalkRetask = false } = {}) {
    const actor = this.actors.get(key);
    if (!actor || !actor.eligible) return { ok: false, reason: 'ineligible' };
    if (actor.socialHold || actor.route?.purpose === 'meetup') return { ok: false, reason: 'in-meetup' };
    if (actor.activityHold || actor.route?.purpose === 'activity') return { ok: false, reason: 'already-in-activity' };
    if (corridorAt(actor.x, actor.y) !== null || this.corridors.holdsAnyCorridor(actor.key)) {
      return { ok: false, reason: 'in-corridor' };
    }
    if (actor.state === 'rest') return { ok: true, mode: 'rest' };
    if (allowOpenWalkRetask && actor.state === 'walk' && !actor.waitingForCorridor) {
      return { ok: true, mode: 'walk' };
    }
    return { ok: false, reason: 'busy-moving' };
  }

  isActivitySiteFree(site, destId, requesterKeyOrSet) {
    if (!isPointWalkable(site.x, site.y, { clearance: GROUND_FOOTPRINT_RADIUS })) return false;
    if (corridorAt(site.x, site.y) !== null) return false;
    const isSelf = key => (requesterKeyOrSet instanceof Set ? requesterKeyOrSet.has(key) : key === requesterKeyOrSet);
    const holder = this.reservations.get(destId);
    if (holder && !isSelf(holder)) return false;
    for (const other of this.actors.values()) {
      if (isSelf(other.key)) continue;
      if (Math.hypot(other.x - site.x, other.y - site.y) < this.separationRadius + 6) return false;
      if (other.route?.points?.length) {
        const end = other.route.points[other.route.points.length - 1];
        if (Math.hypot(end.x - site.x, end.y - site.y) < this.separationRadius + 6) return false;
      }
    }
    return true;
  }

  evaluateActivityPlan(key, site, { maxRouteDist = 1200, allowOpenWalkRetask = false, reserveOrdinarySlot = false } = {}) {
    if (!this.visible || !site || !Number.isFinite(site.x) || !Number.isFinite(site.y)) {
      return { ok: false, reason: 'invalid-args' };
    }
    const cap = this.canParticipateInActivity(key, { allowOpenWalkRetask });
    if (!cap.ok) return { ok: false, reason: cap.reason };
    const destId = `activity:${site.id}`;
    if (!this.isActivitySiteFree(site, destId, key)) {
      return { ok: false, reason: 'site-occupied' };
    }

    const actor = this.actors.get(key);
    const directDist = Math.hypot(site.x - actor.x, site.y - actor.y);
    if (directDist <= 8) {
      return {
        ok: true,
        key,
        site,
        destId,
        distance: 0,
        routePoints: null,
        alreadyAtSite: true,
      };
    }

    const newlyMoving = cap.mode === 'rest' ? 1 : 0;
    const effectiveCap = (newlyMoving > 0 && reserveOrdinarySlot && this.maxConcurrent >= 3)
      ? Math.max(1, this.maxConcurrent - 1)
      : this.maxConcurrent;
    if (this.activeMoverCount() + newlyMoving > effectiveCap) {
      return { ok: false, reason: 'mover-cap' };
    }

    const route = findRoute({ x: actor.x, y: actor.y }, { x: site.x, y: site.y }, { step: 2 });
    if (!route.valid || !route.points || route.points.length < 2) {
      return { ok: false, reason: 'no-valid-route' };
    }
    if (route.distance > maxRouteDist) {
      return { ok: false, reason: 'route-too-long' };
    }
    if (this.routeHasStationaryBlocker(route.points, key)) {
      return { ok: false, reason: 'route-blocked' };
    }
    return {
      ok: true,
      key,
      site,
      destId,
      distance: route.distance,
      routePoints: route.points,
      alreadyAtSite: false,
    };
  }

  startActivityApproach(eventId, plan, now = 0) {
    if (!this.visible || !eventId || !plan?.ok || !plan.key || !plan.site) {
      return { ok: false, reason: 'invalid-plan' };
    }
    const actor = this.actors.get(plan.key);
    if (!actor || !actor.eligible || corridorAt(actor.x, actor.y) !== null || this.corridors.holdsAnyCorridor(plan.key)) {
      return { ok: false, reason: 'participant-changed' };
    }
    if (actor.socialHold || actor.route?.purpose === 'meetup') {
      return { ok: false, reason: 'in-meetup' };
    }
    if (!this.isActivitySiteFree(plan.site, plan.destId, plan.key)) {
      return { ok: false, reason: 'site-occupied' };
    }

    this.releaseReservation(actor);
    this.corridors.removeFromAllQueues(actor.key);
    actor.activityFailed = null;
    actor.activityEventId = eventId;

    if (plan.alreadyAtSite || !plan.routePoints) {
      this.reservations.set(plan.destId, actor.key);
      actor.reservation = plan.destId;
      actor.route = null;
      actor.state = 'rest';
      actor.phase = 0;
      actor.facing = plan.site.facing;
      actor.activityHold = { eventId, destId: plan.destId, facing: plan.site.facing };
      actor.nextOpportunityAt = undefined;
      return { ok: true, eventId };
    }

    const metrics = buildRouteMetrics(plan.routePoints);
    if (metrics.totalLength <= 1) {
      actor.activityEventId = null;
      return { ok: false, reason: 'degenerate-route' };
    }

    this.reservations.set(plan.destId, actor.key);
    actor.reservation = plan.destId;
    actor.activityHold = null;
    actor.route = {
      ...metrics,
      destinationId: plan.destId,
      destinationRegion: plan.site.region ?? regionAt(plan.site.x, plan.site.y),
      purpose: 'activity',
      activityEventId: eventId,
      holdFacing: plan.site.facing,
    };
    actor.segmentIndex = 0;
    actor.traveled = 0;
    actor.phase = 0;
    actor.settleRemaining = 0;
    actor.waitingSince = null;
    actor.waitElapsed = 0;
    actor.waitingForCorridor = null;
    actor.waitReason = null;
    actor.stationaryWait = false;
    actor.mutualWait = false;
    actor.mutualWaitPriorityYield = false;
    actor.detouredSeg = -1;
    actor.replans = 0;
    actor.state = 'walk';
    actor.retries = 0;
    const firstDx = metrics.segments[0]?.bx - metrics.segments[0]?.ax;
    if (Math.abs(firstDx) > 1.5) actor.facing = firstDx < 0 ? 'left' : 'right';
    this.stats.routesStarted++;
    this.stats.maxConcurrentObserved = Math.max(this.stats.maxConcurrentObserved, this.activeMoverCount());
    return { ok: true, eventId };
  }

  isActivityActorArrived(key, eventId) {
    const actor = this.actors.get(key);
    return !!actor && actor.activityHold?.eventId === eventId;
  }

  activityFailureFor(key, eventId) {
    const actor = this.actors.get(key);
    if (!actor) return 'participant-removed';
    if (!actor.eligible) return 'participant-ineligible';
    if (actor.activityFailed && actor.activityEventId === eventId) return actor.activityFailed;
    if (actor.activityHold?.eventId !== eventId && actor.route?.activityEventId !== eventId) {
      return 'activity-route-lost';
    }
    return null;
  }

  // ---- Coordinated cooperative pair landmark activity hooks (reuses WorldMotion2D traffic & pair safety) ----

  evaluateCoopActivityPlan(keyA, keyB, site, { maxRouteDist = 1150, allowOpenWalkRetask = false } = {}) {
    if (!this.visible || !site?.a || !site?.b || keyA === keyB) return { ok: false, reason: 'invalid-args' };
    const pA = this.canParticipateInActivity(keyA, { allowOpenWalkRetask });
    if (!pA.ok) return { ok: false, reason: pA.reason };
    const pB = this.canParticipateInActivity(keyB, { allowOpenWalkRetask });
    if (!pB.ok) return { ok: false, reason: pB.reason };

    const participants = new Set([keyA, keyB]);
    const destIdA = `coop:${site.id}:a`;
    const destIdB = `coop:${site.id}:b`;
    if (!this.isActivitySiteFree(site.a, destIdA, participants) ||
        !this.isActivitySiteFree(site.b, destIdB, participants)) {
      return { ok: false, reason: 'site-occupied' };
    }

    const actorA = this.actors.get(keyA);
    const actorB = this.actors.get(keyB);
    const baseMovers = this.activeMoverCount();
    const retaskedCount = (pA.mode === 'walk' ? 1 : 0) + (pB.mode === 'walk' ? 1 : 0);

    const dStraight = Math.max(
      Math.hypot(site.a.x - actorA.x, site.a.y - actorA.y),
      Math.hypot(site.b.x - actorB.x, site.b.y - actorB.y),
    );
    const dCross = Math.max(
      Math.hypot(site.b.x - actorA.x, site.b.y - actorA.y),
      Math.hypot(site.a.x - actorB.x, site.a.y - actorB.y),
    );
    const pairStraight = [
      { key: keyA, actor: actorA, mode: pA.mode, endpoint: site.a, destId: destIdA },
      { key: keyB, actor: actorB, mode: pB.mode, endpoint: site.b, destId: destIdB },
    ];
    const pairCross = [
      { key: keyA, actor: actorA, mode: pA.mode, endpoint: site.b, destId: destIdB },
      { key: keyB, actor: actorB, mode: pB.mode, endpoint: site.a, destId: destIdA },
    ];
    const orientations = dStraight <= dCross ? [pairStraight, pairCross] : [pairCross, pairStraight];

    let best = null;
    let sawBlocked = false;
    let sawCap = false;

    for (const pair of orientations) {
      let valid = true;
      let newlyMoving = 0;
      const assignments = [];
      for (const item of pair) {
        const directDist = Math.hypot(item.endpoint.x - item.actor.x, item.endpoint.y - item.actor.y);
        if (directDist <= 8) {
          assignments.push({
            key: item.key,
            endpoint: item.endpoint,
            destId: item.destId,
            region: site.region,
            distance: 0,
            routePoints: null,
            alreadyAtEndpoint: true,
          });
          continue;
        }
        if (item.mode === 'rest') newlyMoving++;
      }
      if (baseMovers + newlyMoving > this.maxConcurrent) {
        sawCap = true;
        continue;
      }
      for (const item of pair) {
        if (assignments.some(a => a.key === item.key)) continue;
        const route = findRoute({ x: item.actor.x, y: item.actor.y }, { x: item.endpoint.x, y: item.endpoint.y }, { step: 2 });
        if (!route.valid || !route.points || route.points.length < 2) {
          valid = false;
          break;
        }
        if (route.distance > maxRouteDist) {
          valid = false;
          break;
        }
        if (this.routeHasStationaryBlocker(route.points, item.key)) {
          sawBlocked = true;
          valid = false;
          break;
        }
        assignments.push({
          key: item.key,
          endpoint: item.endpoint,
          destId: item.destId,
          region: site.region,
          distance: route.distance,
          routePoints: route.points,
          alreadyAtEndpoint: false,
        });
      }
      if (!valid || assignments.length !== 2) continue;
      if (pairOrientationSelfBlocks(assignments, this.separationRadius)) {
        sawBlocked = true;
        continue;
      }
      const maxDist = Math.max(assignments[0].distance, assignments[1].distance);
      const totalDist = assignments[0].distance + assignments[1].distance;
      best = { ok: true, site, siteId: site.id, region: site.region, assignments, maxDist, totalDist, retaskedCount };
      break;
    }

    if (best) return best;
    if (sawCap) return { ok: false, reason: 'mover-cap' };
    if (sawBlocked) return { ok: false, reason: 'route-blocked' };
    return { ok: false, reason: 'no-valid-route' };
  }

  startCoopActivityPair(eventId, plan, now = 0) {
    if (!this.visible || !eventId || !plan?.ok || !Array.isArray(plan.assignments) || plan.assignments.length !== 2) {
      return { ok: false, reason: 'invalid-plan' };
    }
    const keys = plan.assignments.map(a => a.key);
    const participants = new Set(keys);
    // Final atomic verification before mutating either participant
    for (const a of plan.assignments) {
      const actor = this.actors.get(a.key);
      if (!actor || !actor.eligible || corridorAt(actor.x, actor.y) !== null || this.corridors.holdsAnyCorridor(a.key)) {
        return { ok: false, reason: 'participant-changed' };
      }
      if (actor.socialHold || actor.route?.purpose === 'meetup' || actor.activityHold || actor.route?.purpose === 'activity') {
        return { ok: false, reason: 'participant-busy' };
      }
      if (!this.isActivitySiteFree(a.endpoint, a.destId, participants)) {
        return { ok: false, reason: 'site-occupied' };
      }
    }

    const applied = [];
    for (const a of plan.assignments) {
      const actor = this.actors.get(a.key);
      this.releaseReservation(actor);
      this.corridors.removeFromAllQueues(actor.key);
      actor.activityFailed = null;
      actor.activityEventId = eventId;

      if (a.alreadyAtEndpoint || !a.routePoints) {
        this.reservations.set(a.destId, actor.key);
        actor.reservation = a.destId;
        actor.route = null;
        actor.state = 'rest';
        actor.phase = 0;
        actor.facing = a.endpoint.facing;
        actor.activityHold = { eventId, destId: a.destId, facing: a.endpoint.facing, cooperative: true };
        actor.nextOpportunityAt = undefined;
        applied.push(actor.key);
        continue;
      }

      const metrics = buildRouteMetrics(a.routePoints);
      if (metrics.totalLength <= 1) {
        for (const k of applied) this.releaseActivityActor(k, now, { interrupted: false });
        actor.activityEventId = null;
        return { ok: false, reason: 'degenerate-route' };
      }

      this.reservations.set(a.destId, actor.key);
      actor.reservation = a.destId;
      actor.activityHold = null;
      actor.route = {
        ...metrics,
        destinationId: a.destId,
        destinationRegion: a.region ?? regionAt(a.endpoint.x, a.endpoint.y),
        purpose: 'activity',
        cooperative: true,
        activityEventId: eventId,
        holdFacing: a.endpoint.facing,
      };
      actor.segmentIndex = 0;
      actor.traveled = 0;
      actor.phase = 0;
      actor.settleRemaining = 0;
      actor.waitingSince = null;
      actor.waitElapsed = 0;
      actor.waitingForCorridor = null;
      actor.waitReason = null;
      actor.stationaryWait = false;
      actor.mutualWait = false;
      actor.mutualWaitPriorityYield = false;
      actor.detouredSeg = -1;
      actor.replans = 0;
      actor.state = 'walk';
      actor.retries = 0;
      const firstDx = metrics.segments[0]?.bx - metrics.segments[0]?.ax;
      if (Math.abs(firstDx) > 1.5) actor.facing = firstDx < 0 ? 'left' : 'right';
      this.stats.routesStarted++;
      this.stats.maxConcurrentObserved = Math.max(this.stats.maxConcurrentObserved, this.activeMoverCount());
      applied.push(actor.key);
    }

    return { ok: true, eventId };
  }

  releaseActivityActor(key, now = 0, { interrupted = false } = {}) {
    const actor = this.actors.get(key);
    if (!actor) return false;
    const wasActivityWalk = actor.route?.purpose === 'activity';
    const wasHold = !!actor.activityHold;
    const hadActRes = typeof actor.reservation === 'string' &&
      (actor.reservation.startsWith('activity:') || actor.reservation.startsWith('coop:'));

    if (wasActivityWalk) {
      this.stopActorInPlace(actor, now, { interrupted });
      return true;
    }
    if (wasHold || hadActRes || actor.activityEventId) {
      if (hadActRes) this.releaseReservation(actor);
      actor.activityHold = null;
      actor.activityEventId = null;
      actor.activityFailed = null;
      if (actor.eligible && actor.state === 'rest') {
        actor.nextOpportunityAt = now + this.randRange(this.restMinMs, this.restMaxMs);
      }
      return true;
    }
    return false;
  }

  // Bounded short proximity step intent (Task 23C): sole canonical position writer validates
  // destination walkability, path clearance, and eligibility before starting a short walk.
  requestProximityStep(key, target, { purpose = 'proximity-avoid', now = 0 } = {}) {
    if (!this.visible || !target || !Number.isFinite(target.x) || !Number.isFinite(target.y)) {
      return { ok: false, reason: 'invalid-target' };
    }
    const actor = this.actors.get(key);
    if (!actor || !actor.eligible || actor.workplace || actor.socialHold || actor.activityHold) {
      return { ok: false, reason: 'actor-ineligible' };
    }
    if (corridorAt(actor.x, actor.y) !== null || this.corridors.holdsAnyCorridor(key)) {
      return { ok: false, reason: 'in-corridor' };
    }
    if (!isExpandedPointWalkable(target.x, target.y)) {
      return { ok: false, reason: 'target-not-walkable' };
    }
    const route = findExpandedRoute({ x: actor.x, y: actor.y }, { x: target.x, y: target.y }, { step: 4 });
    if (!route.valid || !route.points || route.points.length < 2) {
      return { ok: false, reason: 'no-valid-route' };
    }
    const metrics = buildRouteMetrics(route.points);
    if (metrics.totalLength <= 2) {
      return { ok: false, reason: 'degenerate-route' };
    }
    this.releaseReservation(actor);
    this.corridors.removeFromAllQueues(actor.key);
    actor.route = {
      ...metrics,
      destinationId: `${purpose}:${Math.round(target.x)},${Math.round(target.y)}`,
      destinationRegion: expandedRegionAt(target.x, target.y) ?? actor.region,
      purpose,
    };
    actor.segmentIndex = 0;
    actor.traveled = 0;
    actor.phase = 0;
    actor.settleRemaining = 0;
    actor.waitingSince = null;
    actor.waitElapsed = 0;
    actor.waitingForCorridor = null;
    actor.waitReason = null;
    actor.stationaryWait = false;
    actor.mutualWait = false;
    actor.mutualWaitPriorityYield = false;
    actor.detouredSeg = -1;
    actor.replans = 0;
    actor.state = 'walk';
    actor.retries = 0;
    const firstDx = metrics.segments[0]?.bx - metrics.segments[0]?.ax;
    if (Math.abs(firstDx) > 1.5) actor.facing = firstDx < 0 ? 'left' : 'right';
    else if (target.facing) actor.facing = target.facing;
    this.stats.routesStarted++;
    this.stats.maxConcurrentObserved = Math.max(this.stats.maxConcurrentObserved, this.activeMoverCount());
    return { ok: true, distance: route.distance, points: route.points };
  }

  // Authoritative pickup/drag/drop intents (Task 23D): WorldMotion2D remains sole canonical (x, y) writer.
  beginHeld(key, now = 0) {
    const actor = this.actors.get(key);
    if (!actor) return false;
    this.stopActorInPlace(actor, now, { interrupted: true });
    actor.swimming = false;
    actor.held = true;
    actor.state = 'held';
    actor.nextOpportunityAt = undefined;
    return true;
  }

  moveHeld(key, x, y) {
    const actor = this.actors.get(key);
    if (!actor || !actor.held || !Number.isFinite(x) || !Number.isFinite(y)) return false;
    const nx = Math.max(0, Math.min(EXPANDED_WORLD_WIDTH, Math.round(x)));
    const ny = Math.max(0, Math.min(EXPANDED_WORLD_HEIGHT, Math.round(y)));
    if (nx === actor.x && ny === actor.y) return false;
    if (Math.abs(nx - actor.x) >= 2) actor.facing = nx < actor.x ? 'left' : 'right';
    actor.x = nx;
    actor.y = ny;
    actor.region = expandedRegionAt(nx, ny) ?? actor.region;
    return true;
  }

  dropHeld(key, pos, now = 0) {
    const actor = this.actors.get(key);
    if (!actor) return false;
    if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.y) && isExpandedPointWalkable(pos.x, pos.y)) {
      actor.x = Math.round(pos.x);
      actor.y = Math.round(pos.y);
      actor.region = expandedRegionAt(actor.x, actor.y) ?? pos.region ?? actor.region;
    }
    actor.held = false;
    actor.swimming = false;
    actor.state = 'rest';
    actor.phase = 0;
    actor.route = null;
    actor.nextOpportunityAt = now + this.randRange(this.restMinMs, this.restMaxMs);
    return true;
  }

  // Authoritative swimming intents (Task 23F): WorldMotion2D remains sole canonical (x, y) writer.
  beginSwim(key, waterPos, now = 0) {
    const actor = this.actors.get(key);
    if (!actor || !waterPos || !Number.isFinite(waterPos.x) || !Number.isFinite(waterPos.y)) return false;
    this.stopActorInPlace(actor, now, { interrupted: true });
    actor.held = false;
    actor.swimming = true;
    actor.state = 'swim';
    actor.x = Math.max(0, Math.min(EXPANDED_WORLD_WIDTH, Math.round(waterPos.x)));
    actor.y = Math.max(0, Math.min(EXPANDED_WORLD_HEIGHT, Math.round(waterPos.y)));
    actor.region = 'water';
    actor.route = null;
    actor.phase = 0;
    actor.nextOpportunityAt = undefined;
    return true;
  }

  stepSwim(key, x, y, facing = null) {
    const actor = this.actors.get(key);
    if (!actor || !actor.swimming || !Number.isFinite(x) || !Number.isFinite(y)) return false;
    const nx = Math.max(0, Math.min(EXPANDED_WORLD_WIDTH, Math.round(x)));
    const ny = Math.max(0, Math.min(EXPANDED_WORLD_HEIGHT, Math.round(y)));
    if (nx === actor.x && ny === actor.y) return false;
    if (facing === 'left' || facing === 'right') actor.facing = facing;
    else if (Math.abs(nx - actor.x) >= 2) actor.facing = nx < actor.x ? 'left' : 'right';
    actor.x = nx;
    actor.y = ny;
    actor.region = 'water';
    return true;
  }

  finishSwim(key, landPos, now = 0) {
    const actor = this.actors.get(key);
    if (!actor) return false;
    if (landPos && Number.isFinite(landPos.x) && Number.isFinite(landPos.y) && isExpandedPointWalkable(landPos.x, landPos.y)) {
      actor.x = Math.round(landPos.x);
      actor.y = Math.round(landPos.y);
      actor.region = expandedRegionAt(actor.x, actor.y) ?? landPos.region ?? actor.region;
    }
    actor.swimming = false;
    actor.held = false;
    actor.state = 'rest';
    actor.phase = 0;
    actor.route = null;
    actor.nextOpportunityAt = now + this.randRange(this.restMinMs, this.restMaxMs);
    return true;
  }

  // Authoritative ferry passenger intents (Task 23G): WorldMotion2D remains sole canonical (x, y) writer.
  boardFerry(key, seatPos, now = 0) {
    const actor = this.actors.get(key);
    if (!actor || !seatPos || !Number.isFinite(seatPos.x) || !Number.isFinite(seatPos.y)) return false;
    this.stopActorInPlace(actor, now, { interrupted: true });
    actor.held = false;
    actor.swimming = false;
    actor.aboard = true;
    actor.state = 'boat';
    actor.x = Math.max(0, Math.min(EXPANDED_WORLD_WIDTH, Math.round(seatPos.x)));
    actor.y = Math.max(0, Math.min(EXPANDED_WORLD_HEIGHT, Math.round(seatPos.y)));
    actor.region = 'ferry';
    actor.route = null;
    actor.phase = 0;
    actor.nextOpportunityAt = undefined;
    return true;
  }

  moveFerryPassenger(key, x, y, facing = null) {
    const actor = this.actors.get(key);
    if (!actor || !actor.aboard || !Number.isFinite(x) || !Number.isFinite(y)) return false;
    const nx = Math.max(0, Math.min(EXPANDED_WORLD_WIDTH, Math.round(x)));
    const ny = Math.max(0, Math.min(EXPANDED_WORLD_HEIGHT, Math.round(y)));
    if (nx === actor.x && ny === actor.y && (!facing || facing === actor.facing)) return false;
    if (facing === 'left' || facing === 'right') actor.facing = facing;
    actor.x = nx;
    actor.y = ny;
    actor.region = 'ferry';
    return true;
  }

  disembarkFerry(key, landPos, now = 0) {
    const actor = this.actors.get(key);
    if (!actor) return false;
    if (landPos && Number.isFinite(landPos.x) && Number.isFinite(landPos.y) && isExpandedPointWalkable(landPos.x, landPos.y)) {
      actor.x = Math.round(landPos.x);
      actor.y = Math.round(landPos.y);
      actor.region = expandedRegionAt(actor.x, actor.y) ?? landPos.region ?? actor.region;
    }
    actor.aboard = false;
    actor.held = false;
    actor.swimming = false;
    actor.socialHold = false;
    actor.activityHold = false;
    actor.state = 'rest';
    actor.phase = 0;
    actor.route = null;
    actor.nextOpportunityAt = now + this.randRange(1200, 2600);
    return true;
  }

  position(key) {
    const actor = this.actors.get(key);
    if (!actor) return undefined;
    return {
      key: actor.key,
      slot: actor.slot,
      x: actor.x,
      y: actor.y,
      region: actor.region,
      facing: actor.facing,
      speed: actor.speed,
      state: actor.state,
      phase: actor.phase,
      segmentIndex: actor.segmentIndex,
      route: actor.route,
      reservation: actor.reservation,
      waitReason: actor.waitReason,
      waitingForCorridor: actor.waitingForCorridor,
      corridorHeld: this.corridors.corridorHeldBy(actor.key),
      eligible: actor.eligible,
      workplace: actor.workplace,
      swimming: !!actor.swimming,
      aboard: !!actor.aboard,
    };
  }

  telemetry() {
    return {
      routesStarted: this.stats.routesStarted,
      routesCompleted: this.stats.routesCompleted,
      ordinaryRoutesCompleted: this.stats.ordinaryRoutesCompleted,
      workplaceRoutesCompleted: this.stats.workplaceRoutesCompleted,
      workplaceFallbacks: this.stats.workplaceFallbacks,
      socialRoutesCompleted: this.stats.socialRoutesCompleted,
      activityRoutesCompleted: this.stats.activityRoutesCompleted,
      coopActivityRoutesCompleted: this.stats.coopActivityRoutesCompleted,
      routeFailures: this.stats.routeFailures,
      blockedStops: this.stats.blockedStops,
      blockedEpisodes: this.stats.blockedEpisodes,
      abandonedRoutes: this.stats.abandonedRoutes,
      detoursUsed: this.stats.detoursUsed,
      replansUsed: this.stats.replansUsed,
      corridorAcquisitions: this.corridors.acquisitions,
      interruptions: this.stats.interruptions,
      invalidStepsRejected: this.stats.invalidStepsRejected,
      activeMovers: this.activeMoverCount(),
      maxConcurrentObserved: this.stats.maxConcurrentObserved,
      minSeparationObserved: Number.isFinite(this.stats.minSeparationObserved) ? Math.round(this.stats.minSeparationObserved) : null,
      totalCanonicalDistance: Math.round(this.stats.totalCanonicalDistance),
      totalWaitMs: Math.round(this.stats.totalWaitMs),
      longestWaitMs: Math.round(this.stats.longestWaitMs),
      blockedReasons: { ...this.stats.blockedReasons },
      corridors: this.corridors.snapshot(this.actors),
      regionsVisited: [...this.stats.regionsVisited].sort(),
      actors: [...this.actors.values()].map(a => ({
        key: a.key,
        x: Math.round(a.x),
        y: Math.round(a.y),
        region: a.region,
        state: a.state,
        facing: a.facing,
        reservation: a.reservation,
        workplace: a.workplace,
        waitReason: a.waitReason,
        corridorHeld: this.corridors.corridorHeldBy(a.key),
      })),
    };
  }

  close() {
    this.setVisible(false);
    this.socialSlotReserve = 0;
    this.slots.clear();
    this.actors.clear();
    this.reservations.clear();
    this.corridors.clear();
    this.space = null;
  }
}

// Renderer-independent solo & cooperative landmark activity controller for Sakura Island V3.
// Coordinates:
//   - Solo landmark activities (4 sites: shrine-meditation, tea-break, workshop-visit, harbor-watching)
//   - Cooperative pair landmark activities (2 sites: coop-tea-break, coop-harbor-watching)
// WorldMotion2D remains the sole canonical position writer and traffic arbiter.
// Shares global single-pair and single-pending-admission invariants with WorldSocialController.

import {
  GROUND_FOOTPRINT_RADIUS,
  isPointWalkable,
  regionAt,
} from './world-navigation.js';
import { corridorAt } from './world-traffic.js';
import {
  ACTOR_SEPARATION_RADIUS,
  ISLAND_WALK_SPEED,
} from './world-motion-2d.js';

export const ACTIVITY_STATES = Object.freeze([
  'idle',
  'plan',
  'approach',
  'arrive',
  'activity',
  'recover',
]);

export const COOP_ACTIVITY_STATES = Object.freeze([
  'idle',
  'plan_pair',
  'approach',
  'wait_partner',
  'activity',
  'recover',
]);

// Solo production timing targets (Task 17A)
export const SOLO_INTERVAL_MIN_MS = 6000;
export const SOLO_INTERVAL_MAX_MS = 12000;
export const MULTI_INTERVAL_MIN_MS = 12000;
export const MULTI_INTERVAL_MAX_MS = 25000;
export const ACTIVITY_MIN_MS = 4000;
export const ACTIVITY_MAX_MS = 7000;
export const WORKER_COOLDOWN_MIN_MS = 15000;
export const WORKER_COOLDOWN_MAX_MS = 30000;
export const SOLO_WORKER_COOLDOWN_MIN_MS = 15000;
export const SOLO_WORKER_COOLDOWN_MAX_MS = 20000;
export const APPROACH_MIN_MS = 6000;
export const APPROACH_MAX_MS = 18000;
export const RETRY_BACKOFF_MIN_MS = 5000;
export const RETRY_BACKOFF_MAX_MS = 9000;
export const MAX_ACTIVITY_ROUTE_DIST = 1200;
export const ARRIVAL_VERIFY_TOLERANCE = 10;

// Cooperative production timing targets (Task 17B)
export const COOP_INTERVAL_MIN_MS = 20000;
export const COOP_INTERVAL_MAX_MS = 35000;
export const COOP_DURATION_MIN_MS = 5000;
export const COOP_DURATION_MAX_MS = 7000;
export const COOP_COOLDOWN_MIN_MS = 30000;
export const COOP_COOLDOWN_MAX_MS = 50000;
export const COOP_APPROACH_MIN_MS = 6000;
export const COOP_APPROACH_MAX_MS = 18000;
export const COOP_PENDING_ADMISSION_MAX_MS = 6500;
export const COOP_PENDING_RECHECK_MS = 250;
export const COOP_MAX_ROUTE_DIST = 1150;
export const MIN_COOP_PAIR_SPACING = ACTOR_SEPARATION_RADIUS * 2; // >= 104 canonical units
export const MAX_EVENT_LOG_ENTRIES = 64;

// Reconcile unique lifecycle event records against a [windowStartMs, windowEndMs] window.
// Separates carry-in events from the cohort started inside the window so completion rates
// never double-count carry-in outcomes or hide carry-out (censored) events.
export function reconcileEventWindow(eventLog = [], windowStartMs = 0, windowEndMs = Infinity) {
  const byId = new Map();
  for (const rec of eventLog) {
    if (rec && rec.id) byId.set(rec.id, rec);
  }
  const records = [...byId.values()].sort((a, b) => (a.startedAt ?? 0) - (b.startedAt ?? 0));
  const carryIn = [];
  const startedInWindow = [];
  let cohortCompleted = 0;
  let cohortCancelled = 0;
  let cohortCensored = 0;
  let carryInCompletedInWindow = 0;
  let carryInCancelledInWindow = 0;
  let windowResolvedCompleted = 0;
  let windowResolvedCancelled = 0;

  for (const r of records) {
    const s = r.startedAt ?? 0;
    const e = r.endedAt;
    const endedInWindow = e != null && e >= windowStartMs && e <= windowEndMs;
    if (endedInWindow) {
      if (r.outcome === 'completed') windowResolvedCompleted++;
      else if (r.outcome === 'cancelled') windowResolvedCancelled++;
    }
    if (s < windowStartMs) {
      if (e == null || e >= windowStartMs) {
        carryIn.push(r);
        if (endedInWindow) {
          if (r.outcome === 'completed') carryInCompletedInWindow++;
          else if (r.outcome === 'cancelled') carryInCancelledInWindow++;
        }
      }
      continue;
    }
    if (s <= windowEndMs) {
      startedInWindow.push(r);
      if (endedInWindow && r.outcome === 'completed') cohortCompleted++;
      else if (endedInWindow && r.outcome === 'cancelled') cohortCancelled++;
      else cohortCensored++;
    }
  }

  const resolvedCohort = cohortCompleted + cohortCancelled;
  return {
    windowStartMs,
    windowEndMs,
    carryInCount: carryIn.length,
    carryInIds: carryIn.map(r => r.id),
    carryInCompletedInWindow,
    carryInCancelledInWindow,
    startedInWindowCount: startedInWindow.length,
    startedInWindowIds: startedInWindow.map(r => r.id),
    cohortCompleted,
    cohortCancelled,
    cohortCensored,
    cohortCompletionRatePct: startedInWindow.length > 0
      ? Math.round((1000 * cohortCompleted) / startedInWindow.length) / 10
      : null,
    resolvedCohortCompletionRatePct: resolvedCohort > 0
      ? Math.round((1000 * cohortCompleted) / resolvedCohort) / 10
      : null,
    windowResolvedCompleted,
    windowResolvedCancelled,
    conservationOk: cohortCompleted + cohortCancelled + cohortCensored === startedInWindow.length,
  };
}

// Four verified solo landmark anchors on Sakura Island V3 (canonical 1536 x 1024 map space).
// All anchors sit on verified walkable ground with >= 14-unit obstacle clearance, strictly
// outside narrow corridors and clear of stair/bridge/pier mouths. Mine trail and offshore
// islet remain explicitly excluded and unreachable.
export const ACTIVITY_SITES = Object.freeze([
  Object.freeze({
    id: 'shrine-meditation',
    label: 'Shrine Meditation',
    locationLabel: 'Shrine Terrace',
    region: 'shrine-terrace',
    x: 846,
    y: 266,
    facing: 'right',
    cueKind: 'activity_shrine',
    tooltip: 'Shrine meditation (decorative)',
  }),
  Object.freeze({
    id: 'tea-break',
    label: 'Tea House Break',
    locationLabel: 'Tea House Patio',
    region: 'tea-house-patio',
    x: 264,
    y: 650,
    facing: 'right',
    cueKind: 'activity_tea',
    tooltip: 'Tea house break (decorative)',
  }),
  Object.freeze({
    id: 'workshop-visit',
    label: 'Workshop Visit',
    locationLabel: 'Workshop Path',
    region: 'workshop-path',
    x: 286,
    y: 406,
    facing: 'right',
    cueKind: 'activity_workshop',
    tooltip: 'Workshop visit (decorative)',
  }),
  Object.freeze({
    id: 'harbor-watching',
    label: 'Harbor Watching',
    locationLabel: 'Wooden Dock',
    region: 'wooden-dock',
    x: 560,
    y: 854,
    facing: 'left',
    cueKind: 'activity_dock',
    tooltip: 'Harbor watching (decorative)',
  }),
]);

export const ACTIVITY_SITE_BY_ID = new Map(ACTIVITY_SITES.map(s => [s.id, s]));

// Two verified cooperative pair landmark sites on Sakura Island V3 (Task 17B).
// Both endpoints are separated by >= 106 canonical units (>= 2 * ACTOR_SEPARATION_RADIUS),
// grounded with >= 14-unit static obstacle clearance, strictly outside narrow corridors,
// and clear of through-paths and pier throats.
export const COOPERATIVE_ACTIVITY_SITES = Object.freeze([
  Object.freeze({
    id: 'coop-tea-break',
    label: 'Shared Tea Break',
    locationLabel: 'Tea House Patio',
    region: 'tea-house-patio',
    cueKind: 'coop_tea',
    tooltip: 'Shared tea break (decorative)',
    a: Object.freeze({ x: 256, y: 636, facing: 'right' }),
    b: Object.freeze({ x: 420, y: 618, facing: 'left' }),
  }),
  Object.freeze({
    id: 'coop-harbor-watching',
    label: 'Harbor Watching Together',
    locationLabel: 'Wooden Dock',
    region: 'wooden-dock',
    cueKind: 'coop_harbor',
    tooltip: 'Harbor watching together (decorative)',
    a: Object.freeze({ x: 544, y: 862, facing: 'left' }),
    b: Object.freeze({ x: 650, y: 862, facing: 'left' }),
  }),
]);

export const COOPERATIVE_ACTIVITY_SITE_BY_ID = new Map(COOPERATIVE_ACTIVITY_SITES.map(s => [s.id, s]));

function canonicalPairKey(a, b) {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function makeDerivedRng(seed = 0x5c3a1d7b) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

export function isWorkerActivityEligible(worker) {
  if (!worker) return false;
  return (
    worker.status === 'idle' &&
    worker.animation === 'idle' &&
    !worker.decoration &&
    !!worker.walk
  );
}

export function computeActivityDeadlineMs(routeDist, speed = ISLAND_WALK_SPEED) {
  const travelMs = (Math.max(0, routeDist) / Math.max(1, speed)) * 1000;
  return Math.max(APPROACH_MIN_MS, Math.min(APPROACH_MAX_MS, Math.round(travelMs * 1.9 + 3000)));
}

export function computeCoopDeadlineMs(maxRouteDist, speed = ISLAND_WALK_SPEED) {
  const travelMs = (Math.max(0, maxRouteDist) / Math.max(1, speed)) * 1000;
  return Math.max(COOP_APPROACH_MIN_MS, Math.min(COOP_APPROACH_MAX_MS, Math.round(travelMs * 1.9 + 3000)));
}

export function validateActivitySite(site) {
  if (!site || !Number.isFinite(site.x) || !Number.isFinite(site.y)) {
    return { ok: false, reason: 'invalid-coordinates' };
  }
  if (!isPointWalkable(site.x, site.y, { clearance: GROUND_FOOTPRINT_RADIUS })) {
    return { ok: false, reason: 'unwalkable' };
  }
  if (corridorAt(site.x, site.y) !== null) {
    return { ok: false, reason: 'in-corridor' };
  }
  if (site.region && regionAt(site.x, site.y) !== site.region) {
    return { ok: false, reason: 'wrong-region' };
  }
  return { ok: true };
}

export function validateCooperativeSite(site) {
  if (!site || !site.a || !site.b) return { ok: false, reason: 'missing-endpoints' };
  if (!Number.isFinite(site.a.x) || !Number.isFinite(site.a.y) ||
      !Number.isFinite(site.b.x) || !Number.isFinite(site.b.y)) {
    return { ok: false, reason: 'invalid-coordinates' };
  }
  const spacing = Math.hypot(site.b.x - site.a.x, site.b.y - site.a.y);
  if (spacing < MIN_COOP_PAIR_SPACING) {
    return { ok: false, reason: 'spacing-too-tight', spacing };
  }
  for (const [label, pt] of [['a', site.a], ['b', site.b]]) {
    if (!isPointWalkable(pt.x, pt.y, { clearance: GROUND_FOOTPRINT_RADIUS })) {
      return { ok: false, reason: `${label}-unwalkable` };
    }
    if (corridorAt(pt.x, pt.y) !== null) {
      return { ok: false, reason: `${label}-in-corridor` };
    }
    if (site.region && regionAt(pt.x, pt.y) !== site.region) {
      return { ok: false, reason: `${label}-wrong-region` };
    }
  }
  return { ok: true, spacing: Math.round(spacing) };
}

export class WorldActivityController {
  constructor({
    enabled = true,
    cooperativeEnabled = true,
    reducedMotion = false,
    soloIntervalMinMs = SOLO_INTERVAL_MIN_MS,
    soloIntervalMaxMs = SOLO_INTERVAL_MAX_MS,
    multiIntervalMinMs = MULTI_INTERVAL_MIN_MS,
    multiIntervalMaxMs = MULTI_INTERVAL_MAX_MS,
    activityMinMs = ACTIVITY_MIN_MS,
    activityMaxMs = ACTIVITY_MAX_MS,
    cooldownMinMs = WORKER_COOLDOWN_MIN_MS,
    cooldownMaxMs = WORKER_COOLDOWN_MAX_MS,
    maxRouteDist = MAX_ACTIVITY_ROUTE_DIST,
    coopIntervalMinMs = COOP_INTERVAL_MIN_MS,
    coopIntervalMaxMs = COOP_INTERVAL_MAX_MS,
    coopDurationMinMs = COOP_DURATION_MIN_MS,
    coopDurationMaxMs = COOP_DURATION_MAX_MS,
    coopCooldownMinMs = COOP_COOLDOWN_MIN_MS,
    coopCooldownMaxMs = COOP_COOLDOWN_MAX_MS,
    coopPendingAdmissionMaxMs = COOP_PENDING_ADMISSION_MAX_MS,
    coopMaxRouteDist = COOP_MAX_ROUTE_DIST,
    rng = Math.random,
    coopRng = null,
    now = 0,
  } = {}) {
    this.enabled = !!enabled;
    this.cooperativeEnabled = !!cooperativeEnabled;
    this.reducedMotion = !!reducedMotion;
    this.soloIntervalMinMs = soloIntervalMinMs;
    this.soloIntervalMaxMs = Math.max(soloIntervalMinMs, soloIntervalMaxMs);
    this.multiIntervalMinMs = multiIntervalMinMs;
    this.multiIntervalMaxMs = Math.max(multiIntervalMinMs, multiIntervalMaxMs);
    this.activityMinMs = activityMinMs;
    this.activityMaxMs = Math.max(activityMinMs, activityMaxMs);
    this.cooldownMinMs = cooldownMinMs;
    this.cooldownMaxMs = Math.max(cooldownMinMs, cooldownMaxMs);
    this.maxRouteDist = maxRouteDist;

    this.coopIntervalMinMs = coopIntervalMinMs;
    this.coopIntervalMaxMs = Math.max(coopIntervalMinMs, coopIntervalMaxMs);
    this.coopDurationMinMs = coopDurationMinMs;
    this.coopDurationMaxMs = Math.max(coopDurationMinMs, coopDurationMaxMs);
    this.coopCooldownMinMs = coopCooldownMinMs;
    this.coopCooldownMaxMs = Math.max(coopCooldownMinMs, coopCooldownMaxMs);
    this.coopPendingAdmissionMaxMs = Math.max(0, coopPendingAdmissionMaxMs);
    this.coopMaxRouteDist = coopMaxRouteDist;

    this.rng = typeof rng === 'function' ? rng : Math.random;
    this.coopRng = typeof coopRng === 'function'
      ? coopRng
      : (this.rng === Math.random ? Math.random : makeDerivedRng(0x5c3a1d7b));

    this.space = null;
    this.visible = false;
    this.pomodoroActive = false;
    this.state = 'idle';
    this.active = null;
    this.workers = new Map();
    this.cooldowns = new Map();       // workerKey -> untilMs
    this.siteHistory = new Map();     // siteId -> { count, lastAt }
    this.workerHistory = new Map();   // workerKey -> count
    this.lastSiteId = null;
    this.nextEventSeq = 1;
    this.lastTickNow = now;
    this.nextOpportunityAt = now + this.randRange(this.soloIntervalMinMs, this.soloIntervalMaxMs);

    // Cooperative activity state (isolated from solo RNG stream)
    this.coopState = 'idle';
    this.coopActive = null;
    this.coopPending = null;
    this.coopCooldowns = new Map();     // workerKey -> untilMs
    this.coopSiteHistory = new Map();   // siteId -> { count, lastAt }
    this.coopPairHistory = new Map();   // pairKey -> { count, lastAt }
    this.coopWorkerHistory = new Map(); // workerKey -> count
    this.lastCoopSiteId = null;
    this.nextCoopSeq = 1;
    this.coopNextOpportunityAt = this.cooperativeEnabled
      ? now + this.coopRandRange(this.coopIntervalMinMs, this.coopIntervalMaxMs)
      : null;

    this.resetStats();
  }

  resetStats() {
    this.stats = {
      attempts: 0,
      starts: 0,
      arrivals: 0,
      completions: 0,
      cancels: 0,
      skips: 0,
      skipReasons: {},
      cancelReasons: {},
      completionsBySite: {},
      startsBySite: {},
      uniqueActors: new Set(),
      totalApproachMs: 0,
      approachSamples: 0,
      totalActivityMs: 0,
      activitySamples: 0,
      activeEventsPeak: 0,
      cueSamplesTotal: 0,
      cueFullVisible: 0,
      cuePartialVisible: 0,
      cueOffscreen: 0,
      cueMissReasons: {},
      visibleCompletedActivities: 0,
      eventLog: [],
    };
    this.coopStats = {
      attempts: 0,
      starts: 0,
      arrivals: 0,
      completions: 0,
      cancels: 0,
      skips: 0,
      pendingCreated: 0,
      pendingAdmitted: 0,
      pendingExpired: 0,
      pendingCancelled: 0,
      skipReasons: {},
      cancelReasons: {},
      startsBySite: {},
      completionsBySite: {},
      uniquePairs: new Set(),
      pairCounts: {},
      totalApproachMs: 0,
      approachSamples: 0,
      totalActivityMs: 0,
      activitySamples: 0,
      activeEventsPeak: 0,
      cueSamplesTotal: 0,
      cueFullVisible: 0,
      cuePartialVisible: 0,
      cueOffscreen: 0,
      cueMissReasons: {},
      visibleCompletedActivities: 0,
      recentEvents: [],
      eventLog: [],
    };
  }

  pushEventLog(log, entry) {
    log.push(entry);
    if (log.length > MAX_EVENT_LOG_ENTRIES) log.shift();
  }

  updateEventLog(log, id, patch) {
    for (let i = log.length - 1; i >= 0; i--) {
      if (log[i].id === id) {
        Object.assign(log[i], patch);
        return;
      }
    }
  }

  randRange(min, max) {
    const u = Math.max(0, Math.min(0.999999, this.rng()));
    return Math.round(min + (max - min) * u);
  }

  coopRandRange(min, max) {
    const u = Math.max(0, Math.min(0.999999, this.coopRng()));
    return Math.round(min + (max - min) * u);
  }

  eligibleCount() {
    let n = 0;
    for (const w of this.workers.values()) {
      if (isWorkerActivityEligible(w)) n++;
    }
    return n;
  }

  nextIntervalMs() {
    const count = this.eligibleCount();
    if (count <= 1) {
      return this.randRange(this.soloIntervalMinMs, this.soloIntervalMaxMs);
    }
    if (this.cooperativeEnabled && count <= 3 && this.multiIntervalMinMs >= MULTI_INTERVAL_MIN_MS) {
      return this.randRange(
        Math.max(this.multiIntervalMinMs, 20000),
        Math.max(this.multiIntervalMaxMs, 30000),
      );
    }
    return this.randRange(this.multiIntervalMinMs, this.multiIntervalMaxMs);
  }

  workerCooldownMs() {
    if (this.eligibleCount() <= 1) {
      return this.randRange(
        Math.min(this.cooldownMinMs, SOLO_WORKER_COOLDOWN_MIN_MS),
        Math.min(this.cooldownMaxMs, SOLO_WORKER_COOLDOWN_MAX_MS),
      );
    }
    return this.randRange(this.cooldownMinMs, this.cooldownMaxMs);
  }

  recordSkip(reason) {
    this.stats.skips++;
    this.stats.skipReasons[reason] = (this.stats.skipReasons[reason] ?? 0) + 1;
  }

  recordCancel(reason) {
    this.stats.cancels++;
    this.stats.cancelReasons[reason] = (this.stats.cancelReasons[reason] ?? 0) + 1;
  }

  recordCoopSkip(reason) {
    this.coopStats.skips++;
    this.coopStats.skipReasons[reason] = (this.coopStats.skipReasons[reason] ?? 0) + 1;
  }

  recordCoopCancel(reason) {
    this.coopStats.cancels++;
    this.coopStats.cancelReasons[reason] = (this.coopStats.cancelReasons[reason] ?? 0) + 1;
  }

  canRun() {
    return this.enabled && !this.reducedMotion && this.visible && !this.pomodoroActive;
  }

  canRunCoop() {
    return this.canRun() && this.cooperativeEnabled;
  }

  clearCoopPending(reason, now = 0, motion = null, { social = null, reschedule = false, expired = false } = {}) {
    if (!this.coopActive) this.coopState = 'idle';
    if (!this.coopPending) {
      if (!social?.pendingOpportunity) motion?.setSocialSlotReserve?.(0);
      return false;
    }
    this.coopPending = null;
    if (!social?.pendingOpportunity) motion?.setSocialSlotReserve?.(0);
    if (expired) {
      this.coopStats.pendingExpired++;
      this.recordCoopSkip(reason || 'mover-cap');
    } else if (reason && reason !== 'admitted') {
      this.coopStats.pendingCancelled++;
    }
    if (reschedule && this.cooperativeEnabled) {
      this.coopNextOpportunityAt = now + this.coopRandRange(this.coopIntervalMinMs, this.coopIntervalMaxMs);
    }
    return true;
  }

  setEnabled(enabled, now = 0, motion = null, social = null) {
    const next = !!enabled;
    if (this.enabled === next) return false;
    this.enabled = next;
    if (!next) {
      this.clearCoopPending('disabled', now, motion, { social });
      this.cancelCoopActive('disabled', now, motion, { interrupted: true, social });
      this.cancelActive('disabled', now, motion, { interrupted: true });
    } else {
      this.nextOpportunityAt = now + this.nextIntervalMs();
      if (this.cooperativeEnabled) {
        this.coopNextOpportunityAt = now + this.coopRandRange(this.coopIntervalMinMs, this.coopIntervalMaxMs);
      }
    }
    return true;
  }

  setReducedMotion(reduced, now = 0, motion = null, social = null) {
    const next = !!reduced;
    if (this.reducedMotion === next) return false;
    this.reducedMotion = next;
    if (next) {
      this.clearCoopPending('reduced-motion', now, motion, { social });
      this.cancelCoopActive('reduced-motion', now, motion, { interrupted: true, social });
      this.cancelActive('reduced-motion', now, motion, { interrupted: true });
    }
    return true;
  }

  cancelActive(reason, now = 0, motion = null, { applyBackoff = false, interrupted = true } = {}) {
    if (!this.active) {
      this.state = 'idle';
      return false;
    }
    const ev = this.active;
    this.active = null;
    this.state = 'idle';
    this.recordCancel(reason);
    this.updateEventLog(this.stats.eventLog, ev.id, { endedAt: now, outcome: 'cancelled', cancelReason: reason });
    motion?.releaseActivityActor?.(ev.actorKey, now, { interrupted });
    if (applyBackoff) {
      const until = now + this.randRange(RETRY_BACKOFF_MIN_MS, RETRY_BACKOFF_MAX_MS);
      this.cooldowns.set(ev.actorKey, Math.max(this.cooldowns.get(ev.actorKey) ?? 0, until));
    }
    this.nextOpportunityAt = now + this.nextIntervalMs();
    return true;
  }

  cancelCoopActive(reason, now = 0, motion = null, { applyBackoff = false, interrupted = true, social = null } = {}) {
    this.clearCoopPending(reason, now, motion, { social });
    if (!this.coopActive) {
      this.coopState = 'idle';
      return false;
    }
    const ev = this.coopActive;
    this.coopActive = null;
    this.coopState = 'idle';
    this.recordCoopCancel(reason);
    this.updateEventLog(this.coopStats.eventLog, ev.id, { endedAt: now, outcome: 'cancelled', cancelReason: reason });
    if (motion) {
      for (const key of ev.participants) {
        motion.releaseActivityActor?.(key, now, { interrupted });
      }
    }
    if (applyBackoff) {
      const until = now + this.coopRandRange(RETRY_BACKOFF_MIN_MS, RETRY_BACKOFF_MAX_MS);
      for (const key of ev.participants) {
        this.coopCooldowns.set(key, Math.max(this.coopCooldowns.get(key) ?? 0, until));
      }
    }
    if (this.cooperativeEnabled) {
      this.coopNextOpportunityAt = now + this.coopRandRange(this.coopIntervalMinMs, this.coopIntervalMaxMs);
    }
    return true;
  }

  cancelAll(reason, now = 0, motion = null, { interrupted = true, social = null } = {}) {
    const a = this.cancelActive(reason, now, motion, { interrupted });
    const c = this.cancelCoopActive(reason, now, motion, { interrupted, social });
    return a || c;
  }

  sync({
    space,
    workers = [],
    motion = null,
    social = null,
    visible = false,
    enabled = this.enabled,
    reducedMotion = this.reducedMotion,
    pomodoroActive = false,
    now = 0,
  } = {}) {
    this.lastTickNow = now;
    if (this.space !== space) {
      const hadActive = !!this.active;
      const hadCoop = !!this.coopActive;
      const hadCoopPending = !!this.coopPending;
      if (hadActive) this.cancelActive('space-switch', now, motion, { interrupted: false });
      if (hadCoop) this.cancelCoopActive('space-switch', now, motion, { interrupted: false, social });
      else if (hadCoopPending) this.clearCoopPending('space-switch', now, motion, { social });
      this.space = space;
      this.workers.clear();
      this.cooldowns.clear();
      this.siteHistory.clear();
      this.workerHistory.clear();
      this.lastSiteId = null;
      this.coopCooldowns.clear();
      this.coopSiteHistory.clear();
      this.coopPairHistory.clear();
      this.coopWorkerHistory.clear();
      this.lastCoopSiteId = null;
      this.resetStats();
      if (hadActive) this.recordCancel('space-switch');
      if (hadCoop) this.recordCoopCancel('space-switch');
      this.nextOpportunityAt = now + this.randRange(this.soloIntervalMinMs, this.soloIntervalMaxMs);
      this.coopNextOpportunityAt = this.cooperativeEnabled
        ? now + this.coopRandRange(this.coopIntervalMinMs, this.coopIntervalMaxMs)
        : null;
    }

    const prevCount = this.workers.size;
    this.visible = !!visible;
    this.pomodoroActive = !!pomodoroActive;
    this.setEnabled(enabled, now, motion, social);
    this.setReducedMotion(reducedMotion, now, motion, social);

    const nextWorkers = new Map();
    for (const w of workers) {
      if (w?.key) nextWorkers.set(w.key, w);
    }
    this.workers = nextWorkers;
    if (prevCount === 0 && nextWorkers.size > 0 && !this.active) {
      this.nextOpportunityAt = now + this.nextIntervalMs();
    }
    if (prevCount < 2 && nextWorkers.size >= 2 && this.cooperativeEnabled && !this.coopActive && this.coopNextOpportunityAt == null) {
      this.coopNextOpportunityAt = now + this.coopRandRange(this.coopIntervalMinMs, this.coopIntervalMaxMs);
    }

    for (const key of this.cooldowns.keys()) {
      if (!nextWorkers.has(key)) this.cooldowns.delete(key);
    }
    for (const key of this.coopCooldowns.keys()) {
      if (!nextWorkers.has(key)) this.coopCooldowns.delete(key);
    }

    // Immediate cancellation checks for active solo activity
    if (this.active) {
      if (!this.visible) {
        this.cancelActive('hidden', now, motion, { interrupted: false });
      } else if (this.pomodoroActive) {
        this.cancelActive('pomodoro-focus', now, motion, { interrupted: true });
      } else if (!this.enabled) {
        this.cancelActive('disabled', now, motion, { interrupted: true });
      } else if (this.reducedMotion) {
        this.cancelActive('reduced-motion', now, motion, { interrupted: true });
      } else {
        const w = nextWorkers.get(this.active.actorKey);
        if (!w) {
          this.cancelActive('participant-removed', now, motion, { interrupted: false });
        } else if (!isWorkerActivityEligible(w)) {
          const reason = w.status && w.status !== 'idle'
            ? `participant-${w.status}`
            : (w.animation && w.animation !== 'idle' ? `participant-${w.animation}` : 'participant-ineligible');
          this.cancelActive(reason, now, motion, { interrupted: true });
        } else if (social?.stateFor?.(this.active.actorKey, now)) {
          this.cancelActive('social-priority', now, motion, { interrupted: false });
        }
      }
    }

    // Immediate cancellation checks for pending cooperative pair admission
    if (this.coopPending) {
      if (!this.canRunCoop()) {
        const reason = !this.enabled ? 'disabled'
          : this.reducedMotion ? 'reduced-motion'
            : this.pomodoroActive ? 'pomodoro-focus' : 'hidden';
        this.clearCoopPending(reason, now, motion, { social, reschedule: true });
      } else if (social?.active || social?.pendingOpportunity) {
        this.clearCoopPending('social-priority', now, motion, { social, reschedule: true });
      } else {
        let readyCount = 0;
        for (const [key, w] of nextWorkers.entries()) {
          if (isWorkerActivityEligible(w) && now >= (this.coopCooldowns.get(key) ?? 0)) readyCount++;
        }
        if (readyCount < 2) {
          this.clearCoopPending('insufficient-eligible', now, motion, { social, reschedule: true });
        }
      }
    }

    // Immediate cancellation checks for active cooperative pair activity (either participant!)
    if (this.coopActive) {
      if (!this.visible) {
        this.cancelCoopActive('hidden', now, motion, { interrupted: false, social });
      } else if (this.pomodoroActive) {
        this.cancelCoopActive('pomodoro-focus', now, motion, { interrupted: true, social });
      } else if (!this.enabled || !this.cooperativeEnabled) {
        this.cancelCoopActive('disabled', now, motion, { interrupted: true, social });
      } else if (this.reducedMotion) {
        this.cancelCoopActive('reduced-motion', now, motion, { interrupted: true, social });
      } else {
        for (const key of this.coopActive.participants) {
          const w = nextWorkers.get(key);
          if (!w) {
            this.cancelCoopActive('participant-removed', now, motion, { interrupted: false, social });
            break;
          }
          if (!isWorkerActivityEligible(w)) {
            const reason = w.status && w.status !== 'idle'
              ? `participant-${w.status}`
              : (w.animation && w.animation !== 'idle' ? `participant-${w.animation}` : 'participant-ineligible');
            this.cancelCoopActive(reason, now, motion, { interrupted: true, social });
            break;
          }
          if (social?.stateFor?.(key, now)) {
            this.cancelCoopActive('social-priority', now, motion, { interrupted: false, social });
            break;
          }
        }
      }
    }

    if (this.active && motion) {
      this.updateActive(now, motion);
    }
    if (this.coopActive && motion) {
      this.updateCoopActive(now, motion, social);
    }
  }

  verifyArrivalGeometry(ev, motion) {
    const pos = motion.position?.(ev.actorKey);
    if (!pos) return { ok: false, reason: 'actor-missing' };
    if (!isPointWalkable(pos.x, pos.y, { clearance: GROUND_FOOTPRINT_RADIUS })) {
      return { ok: false, reason: 'arrival-unwalkable' };
    }
    const distToAnchor = Math.hypot(pos.x - ev.site.x, pos.y - ev.site.y);
    if (distToAnchor > ARRIVAL_VERIFY_TOLERANCE) {
      return { ok: false, reason: 'arrival-off-anchor' };
    }
    if (motion.actors) {
      for (const other of motion.actors.values()) {
        if (other.key === ev.actorKey) continue;
        if (Math.hypot(other.x - pos.x, other.y - pos.y) < ACTOR_SEPARATION_RADIUS - 1) {
          return { ok: false, reason: 'arrival-crowded' };
        }
      }
    }
    return { ok: true };
  }

  verifyCoopArrivalGeometry(ev, motion) {
    const [kA, kB] = ev.participants;
    const posA = motion.position?.(kA);
    const posB = motion.position?.(kB);
    if (!posA || !posB) return { ok: false, reason: 'participant-missing' };
    const epA = ev.endpoints.get(kA);
    const epB = ev.endpoints.get(kB);
    for (const [pos, ep] of [[posA, epA], [posB, epB]]) {
      if (!isPointWalkable(pos.x, pos.y, { clearance: GROUND_FOOTPRINT_RADIUS })) {
        return { ok: false, reason: 'arrival-unwalkable' };
      }
      if (corridorAt(pos.x, pos.y) !== null) {
        return { ok: false, reason: 'arrival-in-corridor' };
      }
      if (Math.hypot(pos.x - ep.x, pos.y - ep.y) > ARRIVAL_VERIFY_TOLERANCE) {
        return { ok: false, reason: 'arrival-off-anchor' };
      }
    }
    if (Math.hypot(posB.x - posA.x, posB.y - posA.y) < ACTOR_SEPARATION_RADIUS - 1) {
      return { ok: false, reason: 'arrival-pair-too-close' };
    }
    if (motion.actors) {
      for (const other of motion.actors.values()) {
        if (other.key === kA || other.key === kB) continue;
        if (Math.hypot(other.x - posA.x, other.y - posA.y) < ACTOR_SEPARATION_RADIUS - 1 ||
            Math.hypot(other.x - posB.x, other.y - posB.y) < ACTOR_SEPARATION_RADIUS - 1) {
          return { ok: false, reason: 'arrival-crowded' };
        }
      }
    }
    return { ok: true };
  }

  updateActive(now, motion) {
    this.lastTickNow = now;
    const ev = this.active;
    if (!ev || !motion) return false;

    if (ev.phase === 'approach' || ev.phase === 'arrive') {
      const failure = motion.activityFailureFor?.(ev.actorKey, ev.id);
      if (failure) {
        this.cancelActive(failure, now, motion, { applyBackoff: true, interrupted: false });
        return true;
      }
      if (motion.isActivityActorArrived?.(ev.actorKey, ev.id)) {
        ev.phase = 'arrive';
        this.state = 'arrive';
        const check = this.verifyArrivalGeometry(ev, motion);
        if (!check.ok) {
          this.cancelActive(check.reason, now, motion, { applyBackoff: true, interrupted: false });
          return true;
        }
        this.stats.arrivals++;
        ev.phase = 'activity';
        this.state = 'activity';
        ev.activityStartedAt = now;
        ev.activityDurationMs = this.randRange(this.activityMinMs, this.activityMaxMs);
        ev.activityEndsAt = now + ev.activityDurationMs;
        ev.sawVisibleCue = false;
        this.stats.totalApproachMs += Math.max(0, now - ev.startedAt);
        this.stats.approachSamples++;
        this.updateEventLog(this.stats.eventLog, ev.id, { arrivedAt: now });
        return true;
      }
      if (now >= ev.approachDeadlineAt) {
        this.cancelActive('approach-timeout', now, motion, { applyBackoff: true, interrupted: false });
        return true;
      }
      return false;
    }

    if (ev.phase === 'activity') {
      if (now >= ev.activityEndsAt) {
        ev.phase = 'recover';
        this.state = 'recover';
        const prevSite = this.siteHistory.get(ev.site.id) ?? { count: 0, lastAt: -Infinity };
        this.siteHistory.set(ev.site.id, { count: prevSite.count + 1, lastAt: now });
        this.workerHistory.set(ev.actorKey, (this.workerHistory.get(ev.actorKey) ?? 0) + 1);
        this.lastSiteId = ev.site.id;

        this.stats.completions++;
        this.stats.completionsBySite[ev.site.id] = (this.stats.completionsBySite[ev.site.id] ?? 0) + 1;
        this.stats.uniqueActors.add(ev.actorKey);
        this.stats.totalActivityMs += Math.max(0, now - (ev.activityStartedAt ?? now));
        this.stats.activitySamples++;
        if (ev.sawVisibleCue) this.stats.visibleCompletedActivities++;
        this.updateEventLog(this.stats.eventLog, ev.id, { endedAt: now, outcome: 'completed' });

        this.cooldowns.set(ev.actorKey, now + this.workerCooldownMs());
        motion.releaseActivityActor?.(ev.actorKey, now, { interrupted: false });
        this.active = null;
        this.state = 'idle';
        this.nextOpportunityAt = now + this.nextIntervalMs();
        return true;
      }
    }

    return false;
  }

  updateCoopActive(now, motion, social = null) {
    this.lastTickNow = now;
    const ev = this.coopActive;
    if (!ev || !motion) return false;
    let changed = false;

    if (ev.phase === 'approach' || ev.phase === 'wait_partner') {
      for (const key of ev.participants) {
        const failure = motion.activityFailureFor?.(key, ev.id);
        if (failure) {
          this.cancelCoopActive(failure, now, motion, { applyBackoff: true, interrupted: false, social });
          return true;
        }
        if (!ev.arrived.has(key) && motion.isActivityActorArrived?.(key, ev.id)) {
          ev.arrived.add(key);
          changed = true;
        }
      }

      if (ev.arrived.size === 2) {
        const check = this.verifyCoopArrivalGeometry(ev, motion);
        if (!check.ok) {
          this.cancelCoopActive(check.reason, now, motion, { applyBackoff: true, interrupted: false, social });
          return true;
        }
        this.coopStats.arrivals++;
        ev.phase = 'activity';
        this.coopState = 'activity';
        ev.activityStartedAt = now;
        ev.activityDurationMs = this.coopRandRange(this.coopDurationMinMs, this.coopDurationMaxMs);
        ev.activityEndsAt = now + ev.activityDurationMs;
        ev.sawVisibleCue = false;
        this.coopStats.totalApproachMs += Math.max(0, now - ev.startedAt);
        this.coopStats.approachSamples++;
        this.updateEventLog(this.coopStats.eventLog, ev.id, { arrivedAt: now });
        return true;
      }

      if (ev.arrived.size === 1 && ev.phase !== 'wait_partner') {
        ev.phase = 'wait_partner';
        this.coopState = 'wait_partner';
        changed = true;
      }

      if (now >= ev.approachDeadlineAt) {
        this.cancelCoopActive('approach-timeout', now, motion, { applyBackoff: true, interrupted: false, social });
        return true;
      }
      return changed;
    }

    if (ev.phase === 'activity') {
      if (now >= ev.activityEndsAt) {
        ev.phase = 'recover';
        this.coopState = 'recover';
        const [kA, kB] = ev.participants;
        const pKey = canonicalPairKey(kA, kB);
        const prevPair = this.coopPairHistory.get(pKey) ?? { count: 0, lastAt: -Infinity };
        this.coopPairHistory.set(pKey, { count: prevPair.count + 1, lastAt: now });
        const prevSite = this.coopSiteHistory.get(ev.site.id) ?? { count: 0, lastAt: -Infinity };
        this.coopSiteHistory.set(ev.site.id, { count: prevSite.count + 1, lastAt: now });
        this.coopWorkerHistory.set(kA, (this.coopWorkerHistory.get(kA) ?? 0) + 1);
        this.coopWorkerHistory.set(kB, (this.coopWorkerHistory.get(kB) ?? 0) + 1);
        this.lastCoopSiteId = ev.site.id;

        const actElapsed = Math.max(0, now - (ev.activityStartedAt ?? now));
        this.coopStats.completions++;
        this.coopStats.completionsBySite[ev.site.id] = (this.coopStats.completionsBySite[ev.site.id] ?? 0) + 1;
        this.coopStats.uniquePairs.add(pKey);
        this.coopStats.pairCounts[pKey] = prevPair.count + 1;
        this.coopStats.totalActivityMs += actElapsed;
        this.coopStats.activitySamples++;
        if (ev.sawVisibleCue) this.coopStats.visibleCompletedActivities++;
        this.updateEventLog(this.coopStats.eventLog, ev.id, { endedAt: now, outcome: 'completed' });
        this.coopStats.recentEvents.push({
          id: ev.id,
          activityId: ev.site.id,
          region: ev.site.region,
          pairKey: pKey,
          completedAt: now,
          approachMs: Math.max(0, (ev.activityStartedAt ?? now) - ev.startedAt),
          activityMs: actElapsed,
          sawVisibleCue: !!ev.sawVisibleCue,
        });
        if (this.coopStats.recentEvents.length > 24) this.coopStats.recentEvents.shift();

        for (const key of ev.participants) {
          this.coopCooldowns.set(key, now + this.coopRandRange(this.coopCooldownMinMs, this.coopCooldownMaxMs));
          motion.releaseActivityActor?.(key, now, { interrupted: false });
        }
        this.coopActive = null;
        this.coopState = 'idle';
        const smallSpace = this.eligibleCount() <= 3;
        if (this.cooperativeEnabled) {
          const minInt = smallSpace ? Math.max(this.coopIntervalMinMs, 30000) : this.coopIntervalMinMs;
          const maxInt = smallSpace ? Math.max(minInt, 38000) : Math.max(minInt, this.coopIntervalMaxMs);
          this.coopNextOpportunityAt = now + this.coopRandRange(minInt, maxInt);
        }
        // Give ordinary roaming & social meetups breathing room after a cooperative landmark activity
        if (!this.active) {
          this.nextOpportunityAt = Math.max(this.nextOpportunityAt ?? 0, now + this.nextIntervalMs());
        }
        if (smallSpace && social && !social.active && !social.pendingOpportunity) {
          social.nextOpportunityAt = Math.max(social.nextOpportunityAt ?? 0, now + 15000);
        }
        return true;
      }
    }

    return changed;
  }

  evaluateOpportunity(now, motion, social = null) {
    this.lastTickNow = now;
    this.stats.attempts++;
    if (!this.canRun()) {
      const reason = !this.enabled ? 'disabled'
        : this.reducedMotion ? 'reduced-motion'
          : this.pomodoroActive ? 'pomodoro-focus' : 'hidden';
      this.recordSkip(reason);
      this.nextOpportunityAt = now + this.nextIntervalMs();
      return false;
    }
    if (!motion || this.workers.size === 0) {
      this.recordSkip('no-workers');
      this.nextOpportunityAt = now + this.nextIntervalMs();
      return false;
    }
    // Pending pair admission (social or cooperative) has strict priority over starting a new solo activity
    if (social?.pendingOpportunity) {
      this.recordSkip('social-pending-priority');
      this.nextOpportunityAt = now + this.randRange(RETRY_BACKOFF_MIN_MS, RETRY_BACKOFF_MAX_MS);
      return false;
    }
    if (this.coopPending) {
      this.recordSkip('coop-pending-priority');
      this.nextOpportunityAt = now + this.randRange(RETRY_BACKOFF_MIN_MS, RETRY_BACKOFF_MAX_MS);
      return false;
    }

    const readyKeys = [];
    let eligibleAny = 0;
    for (const [key, worker] of this.workers.entries()) {
      if (!isWorkerActivityEligible(worker)) continue;
      eligibleAny++;
      if (social?.stateFor?.(key, now)) continue;
      if (this.coopActive?.participants.includes(key)) continue;
      if (now >= (this.cooldowns.get(key) ?? 0)) readyKeys.push(key);
    }
    if (eligibleAny === 0) {
      this.recordSkip('no-eligible-workers');
      this.nextOpportunityAt = now + this.randRange(RETRY_BACKOFF_MIN_MS, RETRY_BACKOFF_MAX_MS);
      return false;
    }
    if (readyKeys.length === 0) {
      this.recordSkip('all-on-cooldown');
      this.nextOpportunityAt = now + this.randRange(RETRY_BACKOFF_MIN_MS, RETRY_BACKOFF_MAX_MS);
      return false;
    }
    readyKeys.sort((a, b) => a.localeCompare(b));

    const reserveOrdinarySlot = eligibleAny >= 2;

    if (motion.canPlanPostCommitRoute && !motion.canPlanPostCommitRoute('activity', now, this.nextOpportunityAt)) {
      motion.recordDeferredRoute?.('activity', 'solo', Math.max(0, now - (this.nextOpportunityAt ?? now)));
      return false;
    }

    this.state = 'plan';
    let best = null;
    let sawMoverCap = false;
    let sawOccupied = false;
    let sawBlocked = false;

    for (const allowOpenWalkRetask of [false, true]) {
      const actors = [];
      for (const key of readyKeys) {
        const cap = motion.canParticipateInActivity?.(key, { allowOpenWalkRetask });
        if (cap?.ok) {
          const pos = motion.position?.(key);
          if (pos) actors.push({ key, mode: cap.mode, x: pos.x, y: pos.y });
        } else if (cap?.reason === 'in-corridor') {
          sawBlocked = true;
        }
      }
      if (actors.length === 0) continue;

      const candidates = [];
      for (const actor of actors) {
        const wCount = this.workerHistory.get(actor.key) ?? 0;
        const retaskPenalty = actor.mode === 'walk' ? 140 : 0;
        for (const site of ACTIVITY_SITES) {
          const dist = Math.hypot(site.x - actor.x, site.y - actor.y);
          if (dist > this.maxRouteDist) continue;
          const sHist = this.siteHistory.get(site.id) ?? { count: 0, lastAt: -Infinity };
          const repeatPenalty = this.lastSiteId === site.id ? 600 : 0;
          const score =
            sHist.count * 1600 +
            repeatPenalty +
            wCount * 420 +
            retaskPenalty +
            dist * 1.1 +
            this.rng() * 40;
          candidates.push({ key: actor.key, site, score });
        }
      }

      candidates.sort((a, b) => a.score - b.score);
      const maxChecks = Math.min(candidates.length, 3);
      for (let i = 0; i < maxChecks; i++) {
        if (i > 0 && motion.canPlanPostCommitRoute && !motion.canPlanPostCommitRoute('activity', now, this.nextOpportunityAt)) {
          motion.recordDeferredRoute?.('activity', 'solo-next', Math.max(0, now - (this.nextOpportunityAt ?? now)));
          break;
        }
        const cand = candidates[i];
        const plan = motion.measurePostCommitRoute
          ? motion.measurePostCommitRoute('activity', () => motion.evaluateActivityPlan?.(cand.key, cand.site, {
              maxRouteDist: this.maxRouteDist,
              allowOpenWalkRetask,
              reserveOrdinarySlot,
            }))
          : motion.evaluateActivityPlan?.(cand.key, cand.site, {
              maxRouteDist: this.maxRouteDist,
              allowOpenWalkRetask,
              reserveOrdinarySlot,
            });
        if (!plan || !plan.ok) {
          if (plan?.reason === 'mover-cap') sawMoverCap = true;
          else if (plan?.reason === 'site-occupied') sawOccupied = true;
          else if (plan?.reason === 'in-corridor' || plan?.reason === 'route-blocked') sawBlocked = true;
          continue;
        }
        best = { key: cand.key, site: cand.site, plan };
        break;
      }
      if (best) break;
    }

    if (!best) {
      this.state = 'idle';
      const skipReason = sawMoverCap ? 'mover-cap'
        : sawBlocked ? 'corridor-blocked'
          : sawOccupied ? 'site-occupied' : 'no-reachable-site';
      this.recordSkip(skipReason);
      this.nextOpportunityAt = now + this.randRange(RETRY_BACKOFF_MIN_MS, RETRY_BACKOFF_MAX_MS);
      return false;
    }

    const eventId = `activity-${this.nextEventSeq++}`;
    const dispatch = motion.startActivityApproach?.(eventId, best.plan, now);
    if (!dispatch?.ok) {
      this.state = 'idle';
      this.recordSkip(dispatch?.reason ?? 'dispatch-failed');
      this.nextOpportunityAt = now + this.randRange(RETRY_BACKOFF_MIN_MS, RETRY_BACKOFF_MAX_MS);
      return false;
    }

    const deadlineMs = computeActivityDeadlineMs(best.plan.distance, motion.speed ?? ISLAND_WALK_SPEED);
    this.active = {
      id: eventId,
      actorKey: best.key,
      site: best.site,
      destId: best.plan.destId,
      phase: 'approach',
      startedAt: now,
      approachDeadlineAt: now + deadlineMs,
      activityStartedAt: null,
      activityDurationMs: 0,
      activityEndsAt: null,
      sawVisibleCue: false,
    };
    this.state = 'approach';
    this.stats.starts++;
    this.stats.startsBySite[best.site.id] = (this.stats.startsBySite[best.site.id] ?? 0) + 1;
    this.stats.activeEventsPeak = Math.max(this.stats.activeEventsPeak, 1);
    this.pushEventLog(this.stats.eventLog, {
      id: eventId,
      kind: 'solo',
      activityId: best.site.id,
      region: best.site.region,
      participants: [best.key],
      startedAt: now,
      arrivedAt: null,
      endedAt: null,
      outcome: 'active',
      cancelReason: null,
    });

    if (motion.isActivityActorArrived?.(best.key, eventId)) {
      this.updateActive(now, motion);
    }
    return true;
  }

  evaluateCoopOpportunity(now, motion, social = null, { fromPending = false } = {}) {
    this.lastTickNow = now;
    if (!fromPending) this.coopStats.attempts++;
    if (!this.canRunCoop()) {
      const reason = !this.enabled || !this.cooperativeEnabled ? 'disabled'
        : this.reducedMotion ? 'reduced-motion'
          : this.pomodoroActive ? 'pomodoro-focus' : 'hidden';
      if (fromPending) this.clearCoopPending(reason, now, motion, { social, reschedule: true });
      else {
        this.recordCoopSkip(reason);
        if (this.cooperativeEnabled) {
          this.coopNextOpportunityAt = now + this.coopRandRange(this.coopIntervalMinMs, this.coopIntervalMaxMs);
        }
      }
      return false;
    }
    if (!motion || this.workers.size < 2) {
      if (fromPending) this.clearCoopPending('too-few-workers', now, motion, { social, reschedule: true });
      else {
        this.recordCoopSkip('too-few-workers');
        this.coopNextOpportunityAt = now + this.coopRandRange(this.coopIntervalMinMs, this.coopIntervalMaxMs);
      }
      return false;
    }
    // Global single-pair & single-pending-admission invariant with WorldSocialController
    if (social?.active || social?.pendingOpportunity) {
      const reason = social.active ? 'social-active' : 'social-pending-priority';
      if (fromPending) this.clearCoopPending(reason, now, motion, { social, reschedule: true });
      else {
        this.recordCoopSkip(reason);
        this.coopNextOpportunityAt = now + this.coopRandRange(RETRY_BACKOFF_MIN_MS, RETRY_BACKOFF_MAX_MS);
      }
      return false;
    }

    const eligibleKeys = [];
    let cooledCount = 0;
    for (const [key, worker] of this.workers.entries()) {
      if (!isWorkerActivityEligible(worker)) continue;
      if (social?.stateFor?.(key, now)) continue;
      if (this.active?.actorKey === key) continue;
      eligibleKeys.push(key);
      if (now >= (this.coopCooldowns.get(key) ?? 0)) cooledCount++;
    }
    if (eligibleKeys.length < 2) {
      if (fromPending) this.clearCoopPending('insufficient-eligible', now, motion, { social, reschedule: true });
      else {
        this.recordCoopSkip('insufficient-eligible');
        this.coopNextOpportunityAt = now + this.coopRandRange(RETRY_BACKOFF_MIN_MS, RETRY_BACKOFF_MAX_MS);
      }
      return false;
    }
    if (cooledCount < 2) {
      if (fromPending) this.clearCoopPending('all-on-cooldown', now, motion, { social, reschedule: true });
      else {
        this.recordCoopSkip('all-on-cooldown');
        this.coopNextOpportunityAt = now + this.coopRandRange(RETRY_BACKOFF_MIN_MS, RETRY_BACKOFF_MAX_MS);
      }
      return false;
    }

    const readyKeys = eligibleKeys
      .filter(k => now >= (this.coopCooldowns.get(k) ?? 0))
      .sort((a, b) => a.localeCompare(b));

    this.coopState = 'plan_pair';
    let best = null;
    let sawMoverCap = false;
    let sawOccupied = false;
    let sawBlocked = false;
    const checkedKeys = new Set();
    let routeEvaluations = 0;
    const maxRouteEvaluations = 4;

    // In small (<= 3 worker) spaces, prefer resting actors so cooperative activities do not hijack
    // in-progress ordinary walks mid-route.
    if (motion.canPlanPostCommitRoute && !motion.canPlanPostCommitRoute('coop', now, this.nextCoopOpportunityAt)) {
      motion.recordDeferredRoute?.('coop', 'coop', Math.max(0, now - (this.nextCoopOpportunityAt ?? now)));
      return false;
    }
    const retaskPasses = eligibleKeys.length <= 3 ? [false] : [false, true];
    try {
      for (const allowOpenWalkRetask of retaskPasses) {
        if (routeEvaluations >= maxRouteEvaluations) break;
        const actors = [];
        for (const key of readyKeys) {
          const cap = motion.canParticipateInActivity?.(key, { allowOpenWalkRetask });
          if (cap?.ok) {
            const pos = motion.position?.(key);
            if (pos) actors.push({ key, mode: cap.mode, x: pos.x, y: pos.y });
          } else if (cap?.reason === 'in-corridor') {
            sawBlocked = true;
          }
        }
        if (actors.length < 2) continue;

        const candidates = [];
        for (let i = 0; i < actors.length; i++) {
          for (let j = i + 1; j < actors.length; j++) {
            const a = actors[i];
            const b = actors[j];
            const pKey = canonicalPairKey(a.key, b.key);
            const pCount = this.coopPairHistory.get(pKey)?.count ?? 0;
            const wSum = (this.coopWorkerHistory.get(a.key) ?? 0) + (this.coopWorkerHistory.get(b.key) ?? 0);
            const retaskPenalty = ((a.mode === 'walk' ? 1 : 0) + (b.mode === 'walk' ? 1 : 0)) * 140;

            for (const site of COOPERATIVE_ACTIVITY_SITES) {
              const candKey = `${pKey}@${site.id}`;
              if (checkedKeys.has(candKey)) continue;
              const d1 = Math.max(Math.hypot(site.a.x - a.x, site.a.y - a.y), Math.hypot(site.b.x - b.x, site.b.y - b.y));
              const d2 = Math.max(Math.hypot(site.b.x - a.x, site.b.y - a.y), Math.hypot(site.a.x - b.x, site.a.y - b.y));
              const estMax = Math.min(d1, d2);
              if (estMax > this.coopMaxRouteDist) continue;
              const sHist = this.coopSiteHistory.get(site.id) ?? { count: 0, lastAt: -Infinity };
              const repeatPenalty = this.lastCoopSiteId === site.id ? 900 : 0;
              const score =
                sHist.count * 2600 +
                repeatPenalty +
                pCount * 1600 +
                wSum * 420 +
                retaskPenalty +
                estMax * 1.2 +
                this.coopRng() * 40;
              candidates.push({ kA: a.key, kB: b.key, site, candKey, score });
            }
          }
        }

        candidates.sort((u, v) => u.score - v.score);
        // Bound route searches per opportunity (O(1) mover-cap/occupied rejections do not consume route budget)
        const passLimit = Math.min(candidates.length, 3);
        for (let idx = 0; idx < passLimit && routeEvaluations < maxRouteEvaluations; idx++) {
          if (idx > 0 && motion.canPlanPostCommitRoute && !motion.canPlanPostCommitRoute('coop', now, this.nextCoopOpportunityAt)) {
            motion.recordDeferredRoute?.('coop', 'coop-next', Math.max(0, now - (this.nextCoopOpportunityAt ?? now)));
            break;
          }
          const cand = candidates[idx];
          if (checkedKeys.has(cand.candKey)) continue;
          checkedKeys.add(cand.candKey);
          const plan = motion.measurePostCommitRoute
            ? motion.measurePostCommitRoute('coop', () => motion.evaluateCoopActivityPlan?.(cand.kA, cand.kB, cand.site, {
                maxRouteDist: this.coopMaxRouteDist,
                allowOpenWalkRetask,
              }))
            : motion.evaluateCoopActivityPlan?.(cand.kA, cand.kB, cand.site, {
                maxRouteDist: this.coopMaxRouteDist,
                allowOpenWalkRetask,
              });
          if (!plan || !plan.ok) {
            if (plan?.reason === 'mover-cap') sawMoverCap = true;
            else if (plan?.reason === 'site-occupied') sawOccupied = true;
            else {
              routeEvaluations++;
              if (plan?.reason === 'in-corridor' || plan?.reason === 'route-blocked') sawBlocked = true;
            }
            continue;
          }
          routeEvaluations++;
          best = { kA: cand.kA, kB: cand.kB, site: cand.site, plan };
          break;
        }
        if (best) break;
      }
    } finally {
      if (!best) this.coopState = 'idle';
    }

    if (!best) {
      this.coopState = 'idle';
      // Single global bounded pending admission (only if social has no active/pending pair)
      if (sawMoverCap && this.coopPendingAdmissionMaxMs > 0 && !social?.active && !social?.pendingOpportunity) {
        if (!fromPending && !this.coopPending) {
          this.coopPending = {
            createdAt: now,
            expiresAt: now + this.coopPendingAdmissionMaxMs,
            lastCheckAt: now,
            lastMovers: motion.activeMoverCount?.() ?? 3,
          };
          motion.setSocialSlotReserve?.(2);
          this.coopStats.pendingCreated++;
          return false;
        }
        if (fromPending && this.coopPending) {
          this.coopPending.lastCheckAt = now;
          this.coopPending.lastMovers = motion.activeMoverCount?.() ?? 3;
          return false;
        }
      }
      const skipReason = sawMoverCap ? 'mover-cap'
        : sawBlocked ? 'corridor-blocked'
          : sawOccupied ? 'site-occupied' : 'no-reachable-pair';
      if (fromPending) {
        this.clearCoopPending(skipReason, now, motion, { social, reschedule: true, expired: true });
      } else {
        this.recordCoopSkip(skipReason);
        this.coopNextOpportunityAt = now + this.coopRandRange(RETRY_BACKOFF_MIN_MS, RETRY_BACKOFF_MAX_MS);
      }
      return false;
    }

    const eventId = `coop-${this.nextCoopSeq++}`;
    const dispatch = motion.startCoopActivityPair?.(eventId, best.plan, now);
    if (!dispatch?.ok) {
      this.coopState = 'idle';
      if (fromPending) {
        this.clearCoopPending(dispatch?.reason ?? 'dispatch-failed', now, motion, { social, reschedule: true, expired: true });
      } else {
        this.recordCoopSkip(dispatch?.reason ?? 'dispatch-failed');
        this.coopNextOpportunityAt = now + this.coopRandRange(RETRY_BACKOFF_MIN_MS, RETRY_BACKOFF_MAX_MS);
      }
      return false;
    }

    if (fromPending || this.coopPending) {
      this.coopStats.pendingAdmitted++;
      this.clearCoopPending('admitted', now, motion, { social });
    }

    const deadlineMs = computeCoopDeadlineMs(best.plan.maxDist, motion.speed ?? ISLAND_WALK_SPEED);
    const endpoints = new Map();
    const routeDistances = new Map();
    for (const assignment of best.plan.assignments) {
      endpoints.set(assignment.key, {
        x: assignment.endpoint.x,
        y: assignment.endpoint.y,
        facing: assignment.endpoint.facing,
        destId: assignment.destId,
      });
      routeDistances.set(assignment.key, assignment.distance);
    }

    const arrived = new Set();
    for (const key of [best.kA, best.kB]) {
      if (motion.isActivityActorArrived?.(key, eventId)) arrived.add(key);
    }

    this.coopActive = {
      id: eventId,
      site: best.site,
      participants: [best.kA, best.kB],
      endpoints,
      arrived,
      phase: arrived.size === 1 ? 'wait_partner' : 'approach',
      startedAt: now,
      approachDeadlineAt: now + deadlineMs,
      activityStartedAt: null,
      activityDurationMs: 0,
      activityEndsAt: null,
      routeDistances,
      sawVisibleCue: false,
    };
    this.coopState = this.coopActive.phase;
    this.coopStats.starts++;
    this.coopStats.startsBySite[best.site.id] = (this.coopStats.startsBySite[best.site.id] ?? 0) + 1;
    this.coopStats.activeEventsPeak = Math.max(this.coopStats.activeEventsPeak, 1);
    this.pushEventLog(this.coopStats.eventLog, {
      id: eventId,
      kind: 'cooperative',
      activityId: best.site.id,
      region: best.site.region,
      participants: [best.kA, best.kB],
      startedAt: now,
      arrivedAt: null,
      endedAt: null,
      outcome: 'active',
      cancelReason: null,
    });

    if (arrived.size === 2) {
      this.updateCoopActive(now, motion, social);
    }
    return true;
  }

  tick(now = 0, motion = null, social = null) {
    this.lastTickNow = now;
    if (!this.canRun()) {
      let changed = false;
      const reason = !this.enabled ? 'disabled'
        : this.reducedMotion ? 'reduced-motion'
          : this.pomodoroActive ? 'pomodoro-focus' : 'hidden';
      if (this.coopPending) changed = this.clearCoopPending(reason, now, motion, { social }) || changed;
      if (this.coopActive) changed = this.cancelCoopActive(reason, now, motion, { interrupted: true, social }) || changed;
      if (this.active) changed = this.cancelActive(reason, now, motion, { interrupted: true }) || changed;
      return changed;
    }

    let changed = false;

    // 1. Update active solo & cooperative events first
    if (this.coopActive) {
      changed = this.updateCoopActive(now, motion, social) || changed;
    }
    if (this.active) {
      changed = this.updateActive(now, motion) || changed;
    }

    // 2. Advance pending cooperative pair admission if active
    if (this.canRunCoop() && !this.coopActive) {
      if (this.coopPending && motion) {
        if (social?.active || social?.pendingOpportunity) {
          this.clearCoopPending('social-priority', now, motion, { social, reschedule: true });
          changed = true;
        } else if (now >= this.coopPending.expiresAt) {
          this.clearCoopPending('mover-cap', now, motion, { social, reschedule: true, expired: true });
          changed = true;
        } else {
          const curMovers = motion.activeMoverCount?.() ?? 3;
          const cap = motion.maxConcurrent ?? 3;
          const slotOpened = curMovers < this.coopPending.lastMovers || curMovers <= cap - 2;
          if (slotOpened || now - this.coopPending.lastCheckAt >= COOP_PENDING_RECHECK_MS) {
            changed = this.evaluateCoopOpportunity(now, motion, social, { fromPending: true }) || changed;
          }
        }
      } else if (this.workers.size >= 2 && this.coopNextOpportunityAt != null && now >= this.coopNextOpportunityAt) {
        changed = this.evaluateCoopOpportunity(now, motion, social, { fromPending: false }) || changed;
      }
    }

    // 3. Evaluate solo activity opportunity
    if (!this.active && this.workers.size > 0 && now >= this.nextOpportunityAt) {
      changed = this.evaluateOpportunity(now, motion, social) || changed;
    }

    return changed;
  }

  nextFrameDelay(now = 0) {
    if (!this.canRun() || this.workers.size === 0) return null;
    let delay = null;
    const consider = d => {
      if (d == null) return;
      const clamped = Math.max(0, d);
      delay = delay === null ? clamped : Math.min(delay, clamped);
    };

    // Solo deadlines
    if (this.active) {
      if (this.active.phase === 'activity' && this.active.activityEndsAt != null) {
        consider(this.active.activityEndsAt - now);
      } else if (this.active.approachDeadlineAt != null) {
        consider(Math.min(250, this.active.approachDeadlineAt - now));
      } else {
        consider(250);
      }
    } else if (this.nextOpportunityAt != null) {
      consider(this.nextOpportunityAt - now);
    }

    // Cooperative deadlines (strictly no-op when disabled or < 2 workers)
    if (this.canRunCoop() && this.workers.size >= 2) {
      if (this.coopActive) {
        if (this.coopActive.phase === 'activity' && this.coopActive.activityEndsAt != null) {
          consider(this.coopActive.activityEndsAt - now);
        } else if (this.coopActive.approachDeadlineAt != null) {
          consider(Math.min(250, this.coopActive.approachDeadlineAt - now));
        } else {
          consider(250);
        }
      } else if (this.coopPending) {
        consider(Math.min(COOP_PENDING_RECHECK_MS, this.coopPending.expiresAt - now));
      } else if (this.coopNextOpportunityAt != null) {
        consider(this.coopNextOpportunityAt - now);
      }
    }

    return delay;
  }

  presentationSnapshot(now = this.lastTickNow) {
    if (!this.active || this.active.phase !== 'activity') return null;
    return {
      eventId: this.active.id,
      activityId: this.active.site.id,
      label: this.active.site.label,
      region: this.active.site.region,
      cueKind: this.active.site.cueKind,
      tooltip: this.active.site.tooltip,
      actorKey: this.active.actorKey,
      phase: 'activity',
      elapsedMs: Math.max(0, now - (this.active.activityStartedAt ?? now)),
      durationMs: this.active.activityDurationMs,
    };
  }

  coopPresentationSnapshot(now = this.lastTickNow) {
    if (!this.coopActive || this.coopActive.phase !== 'activity') return null;
    return {
      eventId: this.coopActive.id,
      activityId: this.coopActive.site.id,
      label: this.coopActive.site.label,
      region: this.coopActive.site.region,
      cueKind: this.coopActive.site.cueKind,
      tooltip: this.coopActive.site.tooltip,
      participants: [...this.coopActive.participants],
      phase: 'activity',
      cooperative: true,
      elapsedMs: Math.max(0, now - (this.coopActive.activityStartedAt ?? now)),
      durationMs: this.coopActive.activityDurationMs,
    };
  }

  recordPresentationSample(layout) {
    if (!layout || layout.visibility === 'none') return;
    this.stats.cueSamplesTotal++;
    if (layout.visibility === 'full') {
      this.stats.cueFullVisible++;
      if (this.active?.id === layout.eventId) this.active.sawVisibleCue = true;
    } else if (layout.visibility === 'partial') {
      this.stats.cuePartialVisible++;
      if (this.active?.id === layout.eventId) this.active.sawVisibleCue = true;
    } else {
      this.stats.cueOffscreen++;
      const reason = layout.missReason || 'offscreen';
      this.stats.cueMissReasons[reason] = (this.stats.cueMissReasons[reason] ?? 0) + 1;
    }
  }

  recordCoopPresentationSample(layout) {
    if (!layout || layout.visibility === 'none') return;
    this.coopStats.cueSamplesTotal++;
    if (layout.visibility === 'full') {
      this.coopStats.cueFullVisible++;
      if (this.coopActive?.id === layout.eventId) this.coopActive.sawVisibleCue = true;
    } else if (layout.visibility === 'partial') {
      this.coopStats.cuePartialVisible++;
      if (this.coopActive?.id === layout.eventId) this.coopActive.sawVisibleCue = true;
    } else {
      this.coopStats.cueOffscreen++;
      const reason = layout.missReason || 'offscreen';
      this.coopStats.cueMissReasons[reason] = (this.coopStats.cueMissReasons[reason] ?? 0) + 1;
    }
  }

  stateFor(key) {
    if (this.coopActive && this.coopActive.participants.includes(key)) {
      const ep = this.coopActive.endpoints.get(key);
      return {
        eventId: this.coopActive.id,
        activityId: this.coopActive.site.id,
        label: this.coopActive.site.label,
        region: this.coopActive.site.region,
        cueKind: this.coopActive.site.cueKind,
        phase: this.coopActive.phase,
        cooperative: true,
        performing: this.coopActive.phase === 'activity',
        waitingPartner: this.coopActive.phase === 'wait_partner' && this.coopActive.arrived.has(key),
        facing: ep?.facing ?? 'right',
        anchor: ep ? { x: ep.x, y: ep.y } : null,
      };
    }
    if (!this.active || this.active.actorKey !== key) return null;
    return {
      eventId: this.active.id,
      activityId: this.active.site.id,
      label: this.active.site.label,
      region: this.active.site.region,
      cueKind: this.active.site.cueKind,
      phase: this.active.phase,
      cooperative: false,
      performing: this.active.phase === 'activity',
      waitingPartner: false,
      facing: this.active.site.facing,
      anchor: { x: this.active.site.x, y: this.active.site.y },
    };
  }

  debugSnapshot() {
    if (!this.active) return null;
    return {
      id: this.active.id,
      activityId: this.active.site.id,
      region: this.active.site.region,
      phase: this.active.phase,
      actorKey: this.active.actorKey,
      anchor: { x: this.active.site.x, y: this.active.site.y },
    };
  }

  coopDebugSnapshot() {
    if (!this.coopActive) return null;
    return {
      id: this.coopActive.id,
      activityId: this.coopActive.site.id,
      region: this.coopActive.site.region,
      phase: this.coopActive.phase,
      participants: [...this.coopActive.participants],
      endpoints: this.coopActive.participants.map(k => ({
        key: k,
        ...this.coopActive.endpoints.get(k),
        arrived: this.coopActive.arrived.has(k),
      })),
    };
  }

  telemetry() {
    return {
      enabled: this.enabled,
      state: this.state,
      active: this.active ? {
        id: this.active.id,
        activityId: this.active.site.id,
        region: this.active.site.region,
        phase: this.active.phase,
        actorKey: this.active.actorKey,
      } : null,
      attempts: this.stats.attempts,
      starts: this.stats.starts,
      arrivals: this.stats.arrivals,
      completions: this.stats.completions,
      cancels: this.stats.cancels,
      skips: this.stats.skips,
      skipReasons: { ...this.stats.skipReasons },
      cancelReasons: { ...this.stats.cancelReasons },
      startsBySite: { ...this.stats.startsBySite },
      completionsBySite: { ...this.stats.completionsBySite },
      uniqueActors: this.stats.uniqueActors.size,
      avgApproachMs: this.stats.approachSamples > 0
        ? Math.round(this.stats.totalApproachMs / this.stats.approachSamples) : null,
      avgActivityMs: this.stats.activitySamples > 0
        ? Math.round(this.stats.totalActivityMs / this.stats.activitySamples) : null,
      activeEventsPeak: this.stats.activeEventsPeak,
      cueVisibility: {
        samples: this.stats.cueSamplesTotal,
        full: this.stats.cueFullVisible,
        partial: this.stats.cuePartialVisible,
        offscreen: this.stats.cueOffscreen,
        missReasons: { ...this.stats.cueMissReasons },
        visibleCompletedActivities: this.stats.visibleCompletedActivities,
      },
      eventLog: this.stats.eventLog.slice(-16),
      cooperative: {
        enabled: this.enabled && this.cooperativeEnabled,
        state: this.coopState,
        pending: !!this.coopPending,
        active: this.coopActive ? {
          id: this.coopActive.id,
          activityId: this.coopActive.site.id,
          region: this.coopActive.site.region,
          phase: this.coopActive.phase,
          participants: [...this.coopActive.participants],
          arrived: [...this.coopActive.arrived],
        } : null,
        attempts: this.coopStats.attempts,
        starts: this.coopStats.starts,
        arrivals: this.coopStats.arrivals,
        completions: this.coopStats.completions,
        cancels: this.coopStats.cancels,
        skips: this.coopStats.skips,
        pendingCreated: this.coopStats.pendingCreated,
        pendingAdmitted: this.coopStats.pendingAdmitted,
        pendingExpired: this.coopStats.pendingExpired,
        pendingCancelled: this.coopStats.pendingCancelled,
        skipReasons: { ...this.coopStats.skipReasons },
        cancelReasons: { ...this.coopStats.cancelReasons },
        startsBySite: { ...this.coopStats.startsBySite },
        completionsBySite: { ...this.coopStats.completionsBySite },
        uniquePairs: this.coopStats.uniquePairs.size,
        pairCounts: { ...this.coopStats.pairCounts },
        avgApproachMs: this.coopStats.approachSamples > 0
          ? Math.round(this.coopStats.totalApproachMs / this.coopStats.approachSamples) : null,
        avgActivityMs: this.coopStats.activitySamples > 0
          ? Math.round(this.coopStats.totalActivityMs / this.coopStats.activitySamples) : null,
        activeEventsPeak: this.coopStats.activeEventsPeak,
        cueVisibility: {
          samples: this.coopStats.cueSamplesTotal,
          full: this.coopStats.cueFullVisible,
          partial: this.coopStats.cuePartialVisible,
          offscreen: this.coopStats.cueOffscreen,
          missReasons: { ...this.coopStats.cueMissReasons },
          visibleCompletedActivities: this.coopStats.visibleCompletedActivities,
        },
        recentEvents: this.coopStats.recentEvents.slice(-8),
        eventLog: this.coopStats.eventLog.slice(-16),
      },
    };
  }

  close(motion = null, social = null) {
    if (this.coopPending) this.clearCoopPending('close', 0, motion, { social });
    if (this.coopActive) this.cancelCoopActive('close', 0, motion, { interrupted: false, social });
    if (this.active) this.cancelActive('close', 0, motion, { interrupted: false });
    this.visible = false;
    this.workers.clear();
    this.cooldowns.clear();
    this.siteHistory.clear();
    this.workerHistory.clear();
    this.lastSiteId = null;
    this.coopCooldowns.clear();
    this.coopSiteHistory.clear();
    this.coopPairHistory.clear();
    this.coopWorkerHistory.clear();
    this.lastCoopSiteId = null;
    this.space = null;
  }
}

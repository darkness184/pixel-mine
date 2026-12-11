// Renderer-independent physical social meetup controller for Sakura Island V3.
// Coordinates two eligible idle workers to intentionally approach separate verified
// off-thoroughfare endpoints, face each other, play readable expression subphases
// (greet heart -> alternating speaker conversation -> friendly sparkle reaction),
// and resume independent roaming.
// WorldMotion2D remains the sole canonical position writer and traffic arbiter.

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
import {
  EXPRESSION_KINDS,
  EXPRESSION_SUBPHASES,
} from './world-expressions.js';

export const SOCIAL_STATES = Object.freeze([
  'idle',
  'plan_pair',
  'approach',
  'wait_partner',
  'greet',
  'recover',
]);

// Production timing targets (Task 16A + Task 16B extended expression sequence)
export const INTERVAL_MIN_MS = 12000;
export const INTERVAL_MAX_MS = 25000;
export const COOLDOWN_MIN_MS = 20000;
export const COOLDOWN_MAX_MS = 40000;
export const GREET_MIN_MS = 4600;
export const GREET_MAX_MS = 5200;
export const APPROACH_MIN_MS = 6000;
export const APPROACH_MAX_MS = 18000;
export const RETRY_SKIP_MIN_MS = 5000;
export const RETRY_SKIP_MAX_MS = 9000;
export const PENDING_ADMISSION_MAX_MS = 6500;
export const PENDING_RECHECK_MS = 250;
export const MAX_MEETUP_ROUTE_DIST = 1100;
export const MIN_MEETUP_PAIR_SPACING = ACTOR_SEPARATION_RADIUS * 2; // >= 104 canonical units

export { EXPRESSION_KINDS, EXPRESSION_SUBPHASES };

// Verified off-thoroughfare paired meeting spots across wide walkable Sakura Island regions.
// Every endpoint is validated to sit inside walkable ground with >= 14-unit obstacle clearance,
// strictly outside narrow corridors and clear of corridor mouths, with >= 106-unit separation
// between paired endpoints so both sprites and status labels remain clearly readable side-by-side.
export const MEETUP_SPOTS = Object.freeze([
  Object.freeze({
    id: 'meetup-courtyard-front',
    label: 'Torii Courtyard Plaza',
    region: 'torii-courtyard',
    a: Object.freeze({ x: 648, y: 550, facing: 'right' }),
    b: Object.freeze({ x: 794, y: 550, facing: 'left' }),
  }),
  Object.freeze({
    id: 'meetup-shrine-west',
    label: 'Shrine West Terrace',
    region: 'shrine-terrace',
    a: Object.freeze({ x: 534, y: 266, facing: 'right' }),
    b: Object.freeze({ x: 658, y: 266, facing: 'left' }),
  }),
  Object.freeze({
    id: 'meetup-shrine-east',
    label: 'Shrine East Terrace',
    region: 'shrine-terrace',
    a: Object.freeze({ x: 810, y: 266, facing: 'right' }),
    b: Object.freeze({ x: 932, y: 266, facing: 'left' }),
  }),
  Object.freeze({
    id: 'meetup-dock',
    label: 'Wooden Dock Pier',
    region: 'wooden-dock',
    a: Object.freeze({ x: 612, y: 854, facing: 'right' }),
    b: Object.freeze({ x: 770, y: 854, facing: 'left' }),
  }),
  Object.freeze({
    id: 'meetup-tea-patio',
    label: 'Tea House Patio',
    region: 'tea-house-patio',
    a: Object.freeze({ x: 246, y: 670, facing: 'right' }),
    b: Object.freeze({ x: 386, y: 670, facing: 'left' }),
  }),
  Object.freeze({
    id: 'meetup-workshop',
    label: 'Workshop Clearing',
    region: 'workshop-path',
    a: Object.freeze({ x: 218, y: 404, facing: 'right' }),
    b: Object.freeze({ x: 332, y: 404, facing: 'left' }),
  }),
  Object.freeze({
    id: 'meetup-gazebo',
    label: 'Gazebo Overlook',
    region: 'gazebo-plaza',
    a: Object.freeze({ x: 1188, y: 502, facing: 'right' }),
    b: Object.freeze({ x: 1294, y: 502, facing: 'left' }),
  }),
]);

export const MEETUP_SPOT_BY_ID = new Map(MEETUP_SPOTS.map(s => [s.id, s]));

export function canonicalPairKey(a, b) {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function isWorkerSociallyEligible(worker) {
  if (!worker) return false;
  return (
    worker.status === 'idle' &&
    worker.animation === 'idle' &&
    !worker.decoration &&
    !!worker.walk
  );
}

export function computeApproachDeadlineMs(maxRouteDist, speed = ISLAND_WALK_SPEED) {
  const travelMs = (Math.max(0, maxRouteDist) / Math.max(1, speed)) * 1000;
  return Math.max(APPROACH_MIN_MS, Math.min(APPROACH_MAX_MS, Math.round(travelMs * 1.9 + 3000)));
}

export function computeSubphaseBoundaries(startMs, totalMs) {
  const dur = Math.max(400, Math.round(totalMs));
  const t1 = startMs + Math.round(dur * 0.25); // end of greet heart (~1.2s)
  const t2 = startMs + Math.round(dur * 0.50); // end of speaker A dots (~1.2s)
  const t3 = startMs + Math.round(dur * 0.75); // end of speaker B dots (~1.2s)
  const t4 = startMs + dur;                    // end of friendly sparkle react (~1.2s)
  return Object.freeze([t1, t2, t3, t4]);
}

export function resolveGreetSubphase(ev, now) {
  if (!ev || ev.phase !== 'greet' || ev.greetStartedAt == null) return null;
  const bounds = ev.subphaseBoundaries;
  if (!bounds || bounds.length < 4) {
    return { subphase: 'greet', kind: EXPRESSION_KINDS.greet, speakerKey: null };
  }
  const [t1, t2, t3] = bounds;
  const speakers = ev.speakerOrder ?? ev.participants;
  if (now < t1) {
    return { subphase: 'greet', kind: EXPRESSION_KINDS.greet, speakerKey: null };
  }
  if (now < t2) {
    return { subphase: 'converse_a', kind: EXPRESSION_KINDS.converse_a, speakerKey: speakers[0] };
  }
  if (now < t3) {
    return { subphase: 'converse_b', kind: EXPRESSION_KINDS.converse_b, speakerKey: speakers[1] };
  }
  return { subphase: 'react', kind: EXPRESSION_KINDS.react, speakerKey: null };
}

export function validateMeetupSpot(spot) {
  if (!spot || !spot.a || !spot.b) return { ok: false, reason: 'missing-endpoints' };
  const spacing = Math.hypot(spot.b.x - spot.a.x, spot.b.y - spot.a.y);
  if (spacing < MIN_MEETUP_PAIR_SPACING) return { ok: false, reason: 'spacing-too-tight', spacing };
  for (const [label, pt] of [['a', spot.a], ['b', spot.b]]) {
    if (!isPointWalkable(pt.x, pt.y, { clearance: GROUND_FOOTPRINT_RADIUS })) {
      return { ok: false, reason: `${label}-unwalkable` };
    }
    if (corridorAt(pt.x, pt.y) !== null) {
      return { ok: false, reason: `${label}-in-corridor` };
    }
    if (spot.region && regionAt(pt.x, pt.y) !== spot.region) {
      return { ok: false, reason: `${label}-wrong-region` };
    }
  }
  return { ok: true, spacing: Math.round(spacing) };
}

export class WorldSocialController {
  constructor({
    enabled = true,
    reducedMotion = false,
    intervalMinMs = INTERVAL_MIN_MS,
    intervalMaxMs = INTERVAL_MAX_MS,
    cooldownMinMs = COOLDOWN_MIN_MS,
    cooldownMaxMs = COOLDOWN_MAX_MS,
    greetMinMs = GREET_MIN_MS,
    greetMaxMs = GREET_MAX_MS,
    pendingAdmissionMaxMs = PENDING_ADMISSION_MAX_MS,
    maxRouteDist = MAX_MEETUP_ROUTE_DIST,
    rng = Math.random,
    now = 0,
  } = {}) {
    this.enabled = !!enabled;
    this.reducedMotion = !!reducedMotion;
    this.intervalMinMs = intervalMinMs;
    this.intervalMaxMs = Math.max(intervalMinMs, intervalMaxMs);
    this.cooldownMinMs = cooldownMinMs;
    this.cooldownMaxMs = Math.max(cooldownMinMs, cooldownMaxMs);
    this.greetMinMs = greetMinMs;
    this.greetMaxMs = Math.max(greetMinMs, greetMaxMs);
    this.pendingAdmissionMaxMs = Math.max(0, pendingAdmissionMaxMs);
    this.maxRouteDist = maxRouteDist;
    this.rng = typeof rng === 'function' ? rng : Math.random;

    this.space = null;
    this.visible = false;
    this.pomodoroActive = false;
    this.state = 'idle';
    this.active = null;
    this.pendingOpportunity = null;
    this.workers = new Map();
    this.cooldowns = new Map();       // workerKey -> untilMs
    this.pairHistory = new Map();     // pairKey -> { count, lastMetAt }
    this.workerMeetCount = new Map(); // workerKey -> count
    this.nextEventSeq = 1;
    this.lastTickNow = now;
    this.nextOpportunityAt = now + this.randRange(this.intervalMinMs, this.intervalMaxMs);
    this.resetStats();
  }

  resetStats() {
    this.stats = {
      opportunitiesEvaluated: 0,
      opportunitiesSkipped: 0,
      skipReasons: {},
      pendingCreated: 0,
      pendingAdmitted: 0,
      pendingExpired: 0,
      pendingCancelled: 0,
      meetupsPlanned: 0,
      meetupsCompleted: 0,
      meetupsCancelled: 0,
      cancelReasons: {},
      uniquePairsMet: new Set(),
      pairCounts: {},
      regionsUsed: {},
      totalApproachMs: 0,
      approachSamples: 0,
      totalGreetMs: 0,
      greetSamples: 0,
      activeEventsPeak: 0,
      cueSamplesTotal: 0,
      cueFullVisible: 0,
      cuePartialVisible: 0,
      cueOffscreen: 0,
      cueMissReasons: {},
      visibleCompletedGreetings: 0,
      recentEvents: [],
      eventLog: [],
    };
  }

  pushEventLog(entry) {
    this.stats.eventLog.push(entry);
    if (this.stats.eventLog.length > 64) this.stats.eventLog.shift();
  }

  updateEventLog(id, patch) {
    const log = this.stats.eventLog;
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

  recordSkip(reason) {
    this.stats.opportunitiesSkipped++;
    this.stats.skipReasons[reason] = (this.stats.skipReasons[reason] ?? 0) + 1;
  }

  recordCancel(reason) {
    this.stats.meetupsCancelled++;
    this.stats.cancelReasons[reason] = (this.stats.cancelReasons[reason] ?? 0) + 1;
  }

  canRun() {
    return this.enabled && !this.reducedMotion && this.visible && !this.pomodoroActive;
  }

  clearPending(reason, now = 0, motion = null, { reschedule = false, expired = false } = {}) {
    if (!this.pendingOpportunity) {
      motion?.setSocialSlotReserve?.(0);
      return false;
    }
    this.pendingOpportunity = null;
    motion?.setSocialSlotReserve?.(0);
    if (expired) {
      this.stats.pendingExpired++;
      this.recordSkip(reason || 'mover-cap');
    } else if (reason && reason !== 'admitted') {
      this.stats.pendingCancelled++;
    }
    if (reschedule) {
      this.nextOpportunityAt = now + this.randRange(this.intervalMinMs, this.intervalMaxMs);
    }
    return true;
  }

  setEnabled(enabled, now = 0, motion = null) {
    const next = !!enabled;
    if (this.enabled === next) return false;
    this.enabled = next;
    if (!next) {
      this.clearPending('disabled', now, motion);
      this.cancelActive('disabled', now, motion);
    } else {
      this.nextOpportunityAt = now + this.randRange(this.intervalMinMs, this.intervalMaxMs);
    }
    return true;
  }

  setReducedMotion(reduced, now = 0, motion = null) {
    const next = !!reduced;
    if (this.reducedMotion === next) return false;
    this.reducedMotion = next;
    if (next) {
      this.clearPending('reduced-motion', now, motion);
      this.cancelActive('reduced-motion', now, motion);
    }
    return true;
  }

  cancelActive(reason, now = 0, motion = null, { applyShortCooldown = false, interrupted = true } = {}) {
    this.clearPending(reason, now, motion);
    if (!this.active) {
      this.state = 'idle';
      return false;
    }
    const ev = this.active;
    this.active = null;
    this.state = 'idle';
    this.recordCancel(reason);
    this.updateEventLog(ev.id, { endedAt: now, outcome: 'cancelled', cancelReason: reason });
    if (motion) {
      for (const key of ev.participants) {
        motion.releaseMeetupActor?.(key, now, { interrupted });
      }
    }
    if (applyShortCooldown) {
      const until = now + this.randRange(RETRY_SKIP_MIN_MS, RETRY_SKIP_MAX_MS);
      for (const key of ev.participants) {
        this.cooldowns.set(key, Math.max(this.cooldowns.get(key) ?? 0, until));
      }
    }
    this.nextOpportunityAt = now + this.randRange(this.intervalMinMs, this.intervalMaxMs);
    return true;
  }

  sync({
    space,
    workers = [],
    motion = null,
    activities = null,
    visible = false,
    enabled = this.enabled,
    reducedMotion = this.reducedMotion,
    pomodoroActive = false,
    now = 0,
  } = {}) {
    this.lastTickNow = now;
    if (this.space !== space) {
      const hadActive = !!this.active;
      const hadPending = !!this.pendingOpportunity;
      if (hadActive) this.cancelActive('space-switch', now, motion, { interrupted: false });
      else if (hadPending) this.clearPending('space-switch', now, motion);
      this.space = space;
      this.workers.clear();
      this.cooldowns.clear();
      this.pairHistory.clear();
      this.workerMeetCount.clear();
      this.resetStats();
      if (hadActive) this.recordCancel('space-switch');
      this.nextOpportunityAt = now + this.randRange(this.intervalMinMs, this.intervalMaxMs);
    }

    this.visible = !!visible;
    this.pomodoroActive = !!pomodoroActive;
    this.setEnabled(enabled, now, motion);
    this.setReducedMotion(reducedMotion, now, motion);

    const nextWorkers = new Map();
    for (const w of workers) {
      if (w?.key) nextWorkers.set(w.key, w);
    }
    this.workers = nextWorkers;

    // Prune cooldowns for removed workers
    for (const key of this.cooldowns.keys()) {
      if (!nextWorkers.has(key)) this.cooldowns.delete(key);
    }

    // Immediate cancellation checks for pending opportunity
    if (this.pendingOpportunity) {
      if (!this.canRun()) {
        const reason = !this.enabled ? 'disabled'
          : this.reducedMotion ? 'reduced-motion'
            : this.pomodoroActive ? 'pomodoro-focus' : 'hidden';
        this.clearPending(reason, now, motion, { reschedule: true });
      } else if (activities?.coopActive || activities?.coopPending) {
        this.clearPending('coop-active', now, motion, { reschedule: true });
      } else {
        let readyCount = 0;
        for (const [key, w] of nextWorkers.entries()) {
          if (isWorkerSociallyEligible(w) && now >= (this.cooldowns.get(key) ?? 0)) readyCount++;
        }
        if (readyCount < 2) {
          this.clearPending('insufficient-eligible', now, motion, { reschedule: true });
        }
      }
    }

    // Immediate cancellation checks for active meetup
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
        for (const key of this.active.participants) {
          const w = nextWorkers.get(key);
          if (!w) {
            this.cancelActive('participant-removed', now, motion, { interrupted: false });
            break;
          }
          if (!isWorkerSociallyEligible(w)) {
            const reason = w.status && w.status !== 'idle'
              ? `participant-${w.status}`
              : (w.animation && w.animation !== 'idle' ? `participant-${w.animation}` : 'participant-ineligible');
            this.cancelActive(reason, now, motion, { interrupted: true });
            break;
          }
        }
      }
    }

    if (this.active && motion) {
      this.updateActive(now, motion);
    }
  }

  updateActive(now, motion) {
    this.lastTickNow = now;
    const ev = this.active;
    if (!ev || !motion) return false;
    let changed = false;

    if (ev.phase === 'approach' || ev.phase === 'wait_partner') {
      for (const key of ev.participants) {
        const failure = motion.meetupFailureFor?.(key, ev.id);
        if (failure) {
          this.cancelActive(failure, now, motion, { applyShortCooldown: true, interrupted: false });
          return true;
        }
        if (!ev.arrived.has(key) && motion.isMeetupActorArrived?.(key, ev.id)) {
          ev.arrived.add(key);
          changed = true;
        }
      }

      if (ev.arrived.size === 2) {
        const [kA, kB] = ev.participants;
        const posA = motion.position?.(kA);
        const posB = motion.position?.(kB);
        let speakerOrder = [kA, kB];
        if (posA && posB) {
          const faceA = posB.x >= posA.x ? 'right' : 'left';
          const faceB = posA.x >= posB.x ? 'right' : 'left';
          motion.setMeetupFacing?.(kA, ev.id, faceA);
          motion.setMeetupFacing?.(kB, ev.id, faceB);
          ev.endpoints.get(kA).facing = faceA;
          ev.endpoints.get(kB).facing = faceB;
          // Left-standing character starts speaking first for natural left-to-right readability.
          speakerOrder = posA.x <= posB.x ? [kA, kB] : [kB, kA];
        }
        ev.phase = 'greet';
        this.state = 'greet';
        ev.greetStartedAt = now;
        ev.greetDurationMs = this.randRange(this.greetMinMs, this.greetMaxMs);
        ev.greetEndsAt = now + ev.greetDurationMs;
        ev.subphaseBoundaries = computeSubphaseBoundaries(now, ev.greetDurationMs);
        ev.speakerOrder = speakerOrder;
        ev.subphase = 'greet';
        ev.sawVisibleCue = false;
        this.stats.totalApproachMs += Math.max(0, now - ev.startedAt);
        this.stats.approachSamples++;
        this.updateEventLog(ev.id, { arrivedAt: now });
        return true;
      }

      if (ev.arrived.size === 1 && ev.phase !== 'wait_partner') {
        ev.phase = 'wait_partner';
        this.state = 'wait_partner';
        changed = true;
      }

      if (now >= ev.approachDeadlineAt) {
        this.cancelActive('approach-timeout', now, motion, { applyShortCooldown: true, interrupted: false });
        return true;
      }
      return changed;
    }

    if (ev.phase === 'greet') {
      const resolved = resolveGreetSubphase(ev, now);
      if (resolved && resolved.subphase !== ev.subphase) {
        ev.subphase = resolved.subphase;
        changed = true;
      }
      if (now >= ev.greetEndsAt) {
        ev.phase = 'recover';
        this.state = 'recover';
        const [kA, kB] = ev.participants;
        const pKey = canonicalPairKey(kA, kB);
        const prev = this.pairHistory.get(pKey) ?? { count: 0, lastMetAt: -Infinity };
        this.pairHistory.set(pKey, { count: prev.count + 1, lastMetAt: now });
        this.workerMeetCount.set(kA, (this.workerMeetCount.get(kA) ?? 0) + 1);
        this.workerMeetCount.set(kB, (this.workerMeetCount.get(kB) ?? 0) + 1);
        this.stats.uniquePairsMet.add(pKey);
        this.stats.pairCounts[pKey] = prev.count + 1;
        this.stats.regionsUsed[ev.region] = (this.stats.regionsUsed[ev.region] ?? 0) + 1;
        const greetElapsed = Math.max(0, now - (ev.greetStartedAt ?? now));
        this.stats.totalGreetMs += greetElapsed;
        this.stats.greetSamples++;
        this.stats.meetupsCompleted++;
        if (ev.sawVisibleCue) this.stats.visibleCompletedGreetings++;
        this.updateEventLog(ev.id, { endedAt: now, outcome: 'completed' });
        this.stats.recentEvents.push({
          id: ev.id,
          pairKey: pKey,
          region: ev.region,
          completedAt: now,
          approachMs: Math.max(0, (ev.greetStartedAt ?? now) - ev.startedAt),
          greetMs: greetElapsed,
          sawVisibleCue: !!ev.sawVisibleCue,
        });
        if (this.stats.recentEvents.length > 32) this.stats.recentEvents.shift();

        for (const key of ev.participants) {
          this.cooldowns.set(key, now + this.randRange(this.cooldownMinMs, this.cooldownMaxMs));
          motion.releaseMeetupActor?.(key, now, { interrupted: false });
        }
        this.active = null;
        this.state = 'idle';
        this.nextOpportunityAt = now + this.randRange(this.intervalMinMs, this.intervalMaxMs);
        return true;
      }
    }

    return changed;
  }

  evaluateOpportunity(now, motion, { fromPending = false, activities = null } = {}) {
    this.lastTickNow = now;
    if (!fromPending) this.stats.opportunitiesEvaluated++;
    if (!this.canRun()) {
      const reason = !this.enabled ? 'disabled'
        : this.reducedMotion ? 'reduced-motion'
          : this.pomodoroActive ? 'pomodoro-focus' : 'hidden';
      if (fromPending) this.clearPending(reason, now, motion, { reschedule: true });
      else {
        this.recordSkip(reason);
        this.nextOpportunityAt = now + this.randRange(this.intervalMinMs, this.intervalMaxMs);
      }
      return false;
    }
    // Global single-pair & single-pending invariant: never run simultaneously with cooperative pair activity.
    if (activities?.coopActive || activities?.coopPending) {
      const reason = activities.coopActive ? 'coop-active' : 'coop-pending-priority';
      if (fromPending) this.clearPending(reason, now, motion, { reschedule: true });
      else {
        this.recordSkip(reason);
        this.nextOpportunityAt = now + this.randRange(RETRY_SKIP_MIN_MS, RETRY_SKIP_MAX_MS);
      }
      return false;
    }
    if (!motion || this.workers.size < 2) {
      if (fromPending) this.clearPending('too-few-workers', now, motion, { reschedule: true });
      else {
        this.recordSkip('too-few-workers');
        this.nextOpportunityAt = now + this.randRange(this.intervalMinMs, this.intervalMaxMs);
      }
      return false;
    }

    const eligibleKeys = [];
    let cooledDownCount = 0;
    for (const [key, worker] of this.workers.entries()) {
      if (!isWorkerSociallyEligible(worker)) continue;
      eligibleKeys.push(key);
      if (now >= (this.cooldowns.get(key) ?? 0)) cooledDownCount++;
    }
    if (eligibleKeys.length < 2) {
      if (fromPending) this.clearPending('insufficient-eligible', now, motion, { reschedule: true });
      else {
        this.recordSkip('insufficient-eligible');
        this.nextOpportunityAt = now + this.randRange(RETRY_SKIP_MIN_MS, RETRY_SKIP_MAX_MS);
      }
      return false;
    }
    if (cooledDownCount < 2) {
      if (fromPending) this.clearPending('all-on-cooldown', now, motion, { reschedule: true });
      else {
        this.recordSkip('all-on-cooldown');
        this.nextOpportunityAt = now + this.randRange(RETRY_SKIP_MIN_MS, RETRY_SKIP_MAX_MS);
      }
      return false;
    }

    const readyKeys = eligibleKeys
      .filter(key => now >= (this.cooldowns.get(key) ?? 0))
      .sort((a, b) => a.localeCompare(b));

    if (motion.canPlanPostCommitRoute && !motion.canPlanPostCommitRoute('social', now, this.nextOpportunityAt)) {
      motion.recordDeferredRoute?.('social', 'meetup', Math.max(0, now - (this.nextOpportunityAt ?? now)));
      return false;
    }

    this.state = 'plan_pair';
    let best = null;
    let sawMoverCap = false;
    let sawNoSpot = false;
    let sawCorridor = false;

    // Fast O(1) Euclidean pre-ranking before running Dijkstra pathfinding so QuickJS frame time stays < 2 ms.
    for (const allowOpenWalkRetask of [false, true]) {
      const participating = [];
      for (const key of readyKeys) {
        const cap = motion.canParticipateInMeetup?.(key, { allowOpenWalkRetask });
        if (cap?.ok) {
          const pos = motion.position?.(key);
          if (pos) participating.push({ key, mode: cap.mode, x: pos.x, y: pos.y });
        } else if (cap?.reason === 'in-corridor') {
          sawCorridor = true;
        }
      }
      if (participating.length < 2) continue;

      const candidates = [];
      for (let i = 0; i < participating.length; i++) {
        for (let j = i + 1; j < participating.length; j++) {
          const a = participating[i];
          const b = participating[j];
          const pKey = canonicalPairKey(a.key, b.key);
          const pairCount = this.pairHistory.get(pKey)?.count ?? 0;
          const workerSum = (this.workerMeetCount.get(a.key) ?? 0) + (this.workerMeetCount.get(b.key) ?? 0);
          const retaskPenalty = ((a.mode === 'walk' ? 1 : 0) + (b.mode === 'walk' ? 1 : 0)) * 140;

          for (const spot of MEETUP_SPOTS) {
            const d1 = Math.max(Math.hypot(spot.a.x - a.x, spot.a.y - a.y), Math.hypot(spot.b.x - b.x, spot.b.y - b.y));
            const d2 = Math.max(Math.hypot(spot.b.x - a.x, spot.b.y - a.y), Math.hypot(spot.a.x - b.x, spot.a.y - b.y));
            const estMaxDist = Math.min(d1, d2);
            if (estMaxDist > this.maxRouteDist) continue;
            const score =
              pairCount * 2200 +
              workerSum * 420 +
              retaskPenalty +
              estMaxDist * 1.3 +
              this.rng() * 35;
            candidates.push({ kA: a.key, kB: b.key, spot, score });
          }
        }
      }

      candidates.sort((u, v) => u.score - v.score);
      const maxRouteChecks = Math.min(candidates.length, 3);
      for (let idx = 0; idx < maxRouteChecks; idx++) {
        if (idx > 0 && motion.canPlanPostCommitRoute && !motion.canPlanPostCommitRoute('social', now, this.nextOpportunityAt)) {
          motion.recordDeferredRoute?.('social', 'meetup-next', Math.max(0, now - (this.nextOpportunityAt ?? now)));
          break;
        }
        const cand = candidates[idx];
        const plan = motion.measurePostCommitRoute
          ? motion.measurePostCommitRoute('social', () => motion.evaluateMeetupPlan?.(cand.kA, cand.kB, cand.spot, {
              maxRouteDist: this.maxRouteDist,
              allowOpenWalkRetask,
            }))
          : motion.evaluateMeetupPlan?.(cand.kA, cand.kB, cand.spot, {
              maxRouteDist: this.maxRouteDist,
              allowOpenWalkRetask,
            });
        if (!plan || !plan.ok) {
          if (plan?.reason === 'mover-cap') sawMoverCap = true;
          else if (plan?.reason === 'endpoint-occupied') sawNoSpot = true;
          else if (plan?.reason === 'in-corridor' || plan?.reason === 'route-blocked') sawCorridor = true;
          continue;
        }
        best = { kA: cand.kA, kB: cand.kB, spot: cand.spot, plan };
        break;
      }
      if (best) break;
    }

    if (!best) {
      this.state = 'idle';
      // Bounded pending admission: if eligible idle pairs are only waiting on temporary mover-cap
      // fullness (without increasing MAX_CONCURRENT_MOVERS or reserving endpoints prematurely),
      // hold one bounded pending slot-admission window so finishing walkers yield a fair slot.
      if (sawMoverCap && this.pendingAdmissionMaxMs > 0) {
        if (!fromPending && !this.pendingOpportunity) {
          this.pendingOpportunity = {
            createdAt: now,
            expiresAt: now + this.pendingAdmissionMaxMs,
            lastCheckAt: now,
            lastMovers: motion.activeMoverCount?.() ?? 3,
          };
          motion.setSocialSlotReserve?.(2);
          this.stats.pendingCreated++;
          return false;
        }
        if (fromPending && this.pendingOpportunity) {
          this.pendingOpportunity.lastCheckAt = now;
          this.pendingOpportunity.lastMovers = motion.activeMoverCount?.() ?? 3;
          return false;
        }
      }
      const skipReason = sawMoverCap ? 'mover-cap'
        : sawCorridor ? 'corridor-blocked'
          : sawNoSpot ? 'no-free-spot' : 'no-reachable-pair';
      if (fromPending) {
        this.clearPending(skipReason, now, motion, { reschedule: true, expired: true });
      } else {
        this.recordSkip(skipReason);
        this.nextOpportunityAt = now + this.randRange(RETRY_SKIP_MIN_MS, RETRY_SKIP_MAX_MS);
      }
      return false;
    }

    const eventId = `meetup-${this.nextEventSeq++}`;
    const dispatch = motion.startMeetupPair?.(eventId, best.plan, now);
    if (!dispatch?.ok) {
      this.state = 'idle';
      if (fromPending) {
        this.clearPending(dispatch?.reason ?? 'dispatch-failed', now, motion, { reschedule: true, expired: true });
      } else {
        this.recordSkip(dispatch?.reason ?? 'dispatch-failed');
        this.nextOpportunityAt = now + this.randRange(RETRY_SKIP_MIN_MS, RETRY_SKIP_MAX_MS);
      }
      return false;
    }

    if (fromPending || this.pendingOpportunity) {
      this.stats.pendingAdmitted++;
      this.clearPending('admitted', now, motion);
    }

    const deadlineMs = computeApproachDeadlineMs(best.plan.maxDist, motion.speed ?? ISLAND_WALK_SPEED);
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
      if (motion.isMeetupActorArrived?.(key, eventId)) arrived.add(key);
    }

    this.active = {
      id: eventId,
      spotId: best.spot.id,
      spotLabel: best.spot.label,
      region: best.spot.region,
      phase: arrived.size === 1 ? 'wait_partner' : 'approach',
      subphase: null,
      subphaseBoundaries: null,
      speakerOrder: [best.kA, best.kB],
      participants: [best.kA, best.kB],
      endpoints,
      arrived,
      startedAt: now,
      approachDeadlineAt: now + deadlineMs,
      greetStartedAt: null,
      greetDurationMs: 0,
      greetEndsAt: null,
      routeDistances,
      sawVisibleCue: false,
    };
    this.state = this.active.phase;
    this.stats.meetupsPlanned++;
    this.stats.activeEventsPeak = Math.max(this.stats.activeEventsPeak, 1);
    this.pushEventLog({
      id: eventId,
      kind: 'social',
      spotId: best.spot.id,
      region: best.spot.region,
      participants: [best.kA, best.kB],
      startedAt: now,
      arrivedAt: null,
      endedAt: null,
      outcome: 'active',
      cancelReason: null,
    });

    if (arrived.size === 2) {
      this.updateActive(now, motion);
    }
    return true;
  }

  tick(now = 0, motion = null, activities = null) {
    this.lastTickNow = now;
    if (!this.canRun()) {
      let changed = false;
      if (this.pendingOpportunity) changed = this.clearPending('inactive', now, motion) || changed;
      if (this.active) {
        const reason = !this.enabled ? 'disabled'
          : this.reducedMotion ? 'reduced-motion'
            : this.pomodoroActive ? 'pomodoro-focus' : 'hidden';
        changed = this.cancelActive(reason, now, motion) || changed;
      }
      return changed;
    }
    if (this.active) {
      return this.updateActive(now, motion);
    }
    if (this.pendingOpportunity && motion) {
      if (activities?.coopActive || activities?.coopPending) {
        this.clearPending('coop-active', now, motion, { reschedule: true });
        return true;
      }
      if (now >= this.pendingOpportunity.expiresAt) {
        this.clearPending('mover-cap', now, motion, { reschedule: true, expired: true });
        return true;
      }
      const curMovers = motion.activeMoverCount?.() ?? 3;
      const cap = motion.maxConcurrent ?? 3;
      const slotOpened = curMovers < this.pendingOpportunity.lastMovers || curMovers <= cap - 2;
      if (slotOpened || now - this.pendingOpportunity.lastCheckAt >= PENDING_RECHECK_MS) {
        return this.evaluateOpportunity(now, motion, { fromPending: true, activities });
      }
      return false;
    }
    if (this.workers.size >= 2 && now >= this.nextOpportunityAt) {
      return this.evaluateOpportunity(now, motion, { fromPending: false, activities });
    }
    return false;
  }

  nextFrameDelay(now = 0) {
    if (!this.canRun() || this.workers.size < 2) return null;
    if (this.active) {
      if (this.active.phase === 'greet') {
        const bounds = this.active.subphaseBoundaries ?? [];
        for (const b of bounds) {
          if (b > now) return Math.max(0, b - now);
        }
        return Math.max(0, (this.active.greetEndsAt ?? now) - now);
      }
      if (this.active.approachDeadlineAt != null) {
        return Math.max(0, Math.min(250, this.active.approachDeadlineAt - now));
      }
      return 250;
    }
    if (this.pendingOpportunity) {
      return Math.max(0, Math.min(PENDING_RECHECK_MS, this.pendingOpportunity.expiresAt - now));
    }
    if (this.nextOpportunityAt == null) return null;
    return Math.max(0, this.nextOpportunityAt - now);
  }

  presentationSnapshot(now = this.lastTickNow) {
    if (!this.active || this.active.phase !== 'greet') return null;
    const resolved = resolveGreetSubphase(this.active, now);
    if (!resolved) return null;
    return {
      eventId: this.active.id,
      spotId: this.active.spotId,
      region: this.active.region,
      phase: 'greet',
      subphase: resolved.subphase,
      kind: resolved.kind,
      participants: [...this.active.participants],
      speakerKey: resolved.speakerKey,
      elapsedMs: Math.max(0, now - (this.active.greetStartedAt ?? now)),
      durationMs: this.active.greetDurationMs,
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

  stateFor(key, now = this.lastTickNow) {
    if (!this.active || !this.active.participants.includes(key)) return null;
    const partnerKey = this.active.participants[0] === key
      ? this.active.participants[1]
      : this.active.participants[0];
    const ep = this.active.endpoints.get(key);
    const resolved = this.active.phase === 'greet' ? resolveGreetSubphase(this.active, now) : null;
    return {
      eventId: this.active.id,
      spotId: this.active.spotId,
      region: this.active.region,
      phase: this.active.phase,
      subphase: resolved?.subphase ?? null,
      cueKind: resolved?.kind ?? null,
      speaking: resolved?.speakerKey === key,
      partnerKey,
      greeting: this.active.phase === 'greet',
      waitingPartner: this.active.phase === 'wait_partner' && this.active.arrived.has(key),
      facing: ep?.facing ?? 'right',
      endpoint: ep ? { x: ep.x, y: ep.y } : null,
    };
  }

  debugSnapshot(now = this.lastTickNow) {
    if (!this.active) {
      return this.pendingOpportunity
        ? { id: null, phase: 'pending', pending: true, endpoints: [] }
        : null;
    }
    const resolved = this.active.phase === 'greet' ? resolveGreetSubphase(this.active, now) : null;
    return {
      id: this.active.id,
      spotId: this.active.spotId,
      region: this.active.region,
      phase: this.active.phase,
      subphase: resolved?.subphase ?? null,
      speakerKey: resolved?.speakerKey ?? null,
      participants: [...this.active.participants],
      endpoints: this.active.participants.map(k => ({
        key: k,
        ...this.active.endpoints.get(k),
        arrived: this.active.arrived.has(k),
      })),
    };
  }

  telemetry(now = this.lastTickNow) {
    const resolved = this.active?.phase === 'greet' ? resolveGreetSubphase(this.active, now) : null;
    return {
      enabled: this.enabled,
      state: this.state,
      pendingAdmission: !!this.pendingOpportunity,
      active: this.active ? {
        id: this.active.id,
        spotId: this.active.spotId,
        region: this.active.region,
        phase: this.active.phase,
        subphase: resolved?.subphase ?? null,
        cueKind: resolved?.kind ?? null,
        speakerKey: resolved?.speakerKey ?? null,
        participants: [...this.active.participants],
        arrivedCount: this.active.arrived.size,
      } : null,
      opportunitiesEvaluated: this.stats.opportunitiesEvaluated,
      opportunitiesSkipped: this.stats.opportunitiesSkipped,
      skipReasons: { ...this.stats.skipReasons },
      pendingCreated: this.stats.pendingCreated,
      pendingAdmitted: this.stats.pendingAdmitted,
      pendingExpired: this.stats.pendingExpired,
      pendingCancelled: this.stats.pendingCancelled,
      meetupsPlanned: this.stats.meetupsPlanned,
      meetupsCompleted: this.stats.meetupsCompleted,
      meetupsCancelled: this.stats.meetupsCancelled,
      cancelReasons: { ...this.stats.cancelReasons },
      uniquePairsMet: this.stats.uniquePairsMet.size,
      pairCounts: { ...this.stats.pairCounts },
      regionsUsed: { ...this.stats.regionsUsed },
      avgApproachMs: this.stats.approachSamples > 0
        ? Math.round(this.stats.totalApproachMs / this.stats.approachSamples) : null,
      avgGreetMs: this.stats.greetSamples > 0
        ? Math.round(this.stats.totalGreetMs / this.stats.greetSamples) : null,
      activeEventsPeak: this.stats.activeEventsPeak,
      cueVisibility: {
        samples: this.stats.cueSamplesTotal,
        full: this.stats.cueFullVisible,
        partial: this.stats.cuePartialVisible,
        offscreen: this.stats.cueOffscreen,
        missReasons: { ...this.stats.cueMissReasons },
        visibleCompletedGreetings: this.stats.visibleCompletedGreetings,
      },
      eventLog: this.stats.eventLog.slice(-16),
    };
  }

  close(motion = null) {
    this.clearPending('close', 0, motion);
    if (this.active) this.cancelActive('close', 0, motion, { interrupted: false });
    this.visible = false;
    this.workers.clear();
    this.cooldowns.clear();
    this.pairHistory.clear();
    this.workerMeetCount.clear();
    this.space = null;
  }
}

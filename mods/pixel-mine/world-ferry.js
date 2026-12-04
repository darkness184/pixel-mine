// Automatic Two-Way Ferry Transport Controller for Phase 23 (Task 23G).
// - Manages exactly one automatic ferry per active Space along the approved 4-waypoint sea channel
//   F0(424,932) <-> F1(468,1124) <-> F2(684,1316) <-> F3(880,1396) (length ~698 units, hull Rx=64, Ry=36).
// - State machine: docked -> boarding -> sailing -> arriving -> disembarking -> docked
//   (with automatic empty-boat repositioning when the opposite dock has waiting passengers).
// - WorldMotion2D remains the sole canonical actor-position writer via boardFerry/moveFerryPassenger/disembarkFerry.
// - Zero new periodic timers: plugs nextFrameDelay(now) into Mine's existing coalesced animationTimer.
// - Scoped strictly per Space; never persists in-flight state; recovers safely on Blocked/Error,
//   disable toggle, reduced motion, removal, Space switch, Escape, or unmount.

import {
  DOCK_BOARDING_ANCHORS,
  EXPANDED_WORLD_HEIGHT,
  EXPANDED_WORLD_WIDTH,
  FERRY_ROUTE_WAYPOINTS,
  HIDEOUT_INTERACTION_ANCHORS,
  expandedRegionAt,
  isExpandedPointWalkable,
  islandAt,
} from './world-terrain.js';
import { evaluateInteractionEligibility } from './world-reactions.js';

// Documented ferry timing, capacity, and geometry constants (tested in tests/phase23g-automatic-boat-travel.test.mjs)
export const FERRY_CAPACITY = 2; // Two natural cockpit seats verified against approved 256x128 ferry-boat.png
export const FERRY_FRAME_MS = 50;
export const FERRY_SPEED = 78; // Canonical map units/sec (~8.9s full voyage across ~698-unit channel)
export const FERRY_BOARDING_MS = 900;
export const FERRY_BOARDING_WAIT_SECOND_MS = 7500;
export const FERRY_ARRIVING_MS = 450;
export const FERRY_DISEMBARKING_MS = 650;
export const FERRY_WAIT_TIMEOUT_MS = 36000;
export const FERRY_REQUEST_COOLDOWN_MS = 22000;
export const FERRY_AUTO_POLL_MS = 6500;
export const FERRY_DOCK_ARRIVAL_RADIUS = 64;

// Passenger seat offsets relative to ferry mooring pivot (64, 92) inside the open wooden cockpit.
// Cell 0 (right/East): lantern on right bow, cockpit on left; Cell 1 (left/West): lantern on left bow, cockpit on right.
// 50-unit horizontal separation pairs with FERRY_BOAT_RENDER_SCALE (1.55x) and SEATED_FERRY_SPRITE_SCALE (0.64x)
// so both passengers are individually recognizable inside the cockpit with zero face occlusion and clear bow lantern.
export const FERRY_PASSENGER_SLOTS = Object.freeze({
  right: Object.freeze([
    Object.freeze({ dx: -16, dy: -20 }),
    Object.freeze({ dx: -66, dy: -24 }),
  ]),
  left: Object.freeze([
    Object.freeze({ dx: 16, dy: -20 }),
    Object.freeze({ dx: 66, dy: -24 }),
  ]),
});

// Deterministic disembark offsets at each dock so 2 disembarking passengers never overlap.
const DISEMBARK_OFFSETS = Object.freeze({
  main: Object.freeze([
    Object.freeze({ dx: 0, dy: 0 }),
    Object.freeze({ dx: 36, dy: -6 }),
  ]),
  hideout: Object.freeze([
    Object.freeze({ dx: 0, dy: 0 }),
    Object.freeze({ dx: 44, dy: 2 }),
  ]),
});

const HIDEOUT_ZONES = new Set(['hideout-dock', 'hideout-garden', 'hideout-shelter']);
const BOAT_PREF_WEIGHT = Object.freeze({ eager: 1.5, neutral: 1.0, reluctant: 0.45 });

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

function safeUnitRng(rng) {
  if (typeof rng !== 'function') return Math.random();
  const n = Number(rng());
  if (!Number.isFinite(n) || n <= 0) return 0;
  if (n >= 1) return 0.999999999999;
  return n;
}

export function dockForIsland(island) {
  return island === 'quiet-hideout' ? 'hideout' : 'main';
}

export function oppositeDock(dock) {
  return dock === 'main' ? 'hideout' : 'main';
}

export function mooringForDock(dock) {
  return dock === 'hideout'
    ? FERRY_ROUTE_WAYPOINTS[FERRY_ROUTE_WAYPOINTS.length - 1]
    : FERRY_ROUTE_WAYPOINTS[0];
}

export function routeForDirection(fromDock, toDock) {
  if (fromDock === 'main' && toDock === 'hideout') {
    return [...FERRY_ROUTE_WAYPOINTS];
  }
  if (fromDock === 'hideout' && toDock === 'main') {
    return [...FERRY_ROUTE_WAYPOINTS].reverse();
  }
  return [mooringForDock(fromDock)];
}

export function passengerSeatPosition(boatX, boatY, facing, slotIndex) {
  const table = facing === 'left' ? FERRY_PASSENGER_SLOTS.left : FERRY_PASSENGER_SLOTS.right;
  const slot = table[clamp(slotIndex, 0, table.length - 1)];
  return {
    x: clamp(Math.round(boatX + slot.dx), 16, EXPANDED_WORLD_WIDTH - 16),
    y: clamp(Math.round(boatY + slot.dy), 200, EXPANDED_WORLD_HEIGHT - 16),
  };
}

export function nearestDockForPoint(x, y) {
  const m = DOCK_BOARDING_ANCHORS.main;
  const h = DOCK_BOARDING_ANCHORS.hideout;
  return Math.hypot(x - h.x, y - h.y) < Math.hypot(x - m.x, y - m.y) ? 'hideout' : 'main';
}

function safeDisembarkPoint(dock, slotIndex = 0) {
  const anchor = DOCK_BOARDING_ANCHORS[dock] ?? DOCK_BOARDING_ANCHORS.main;
  const offsets = DISEMBARK_OFFSETS[dock] ?? DISEMBARK_OFFSETS.main;
  const off = offsets[slotIndex % offsets.length];
  const cx = Math.round(anchor.x + off.dx);
  const cy = Math.round(anchor.y + off.dy);
  if (isExpandedPointWalkable(cx, cy, { expanded: true })) {
    return { x: cx, y: cy, region: expandedRegionAt(cx, cy, { expanded: true }) ?? anchor.region };
  }
  return { x: anchor.x, y: anchor.y, region: anchor.region };
}

export class WorldFerryController {
  constructor({
    reactions = null,
    personalityStore = null,
    enabled = true,
    reducedMotion = false,
    rng = Math.random,
    onStateChange = null,
  } = {}) {
    this.reactions = reactions;
    this.personalityStore = personalityStore;
    this.enabled = !!enabled;
    this.reducedMotion = !!reducedMotion;
    this.rng = typeof rng === 'function' ? rng : Math.random;
    this.onStateChange = typeof onStateChange === 'function' ? onStateChange : null;

    this.spaceId = null;
    this.expandedReady = false;
    this.phase = 'docked'; // 'docked' | 'boarding' | 'sailing' | 'arriving' | 'disembarking'
    this.dockedAt = 'main'; // 'main' | 'hideout'
    this.targetDock = 'main';
    this.facing = 'right'; // 'right' (Cell 0 East) | 'left' (Cell 1 West)

    const f0 = mooringForDock('main');
    this.x = f0.x;
    this.y = f0.y;
    this.route = [];
    this.routeIndex = 0;

    this.phaseStartedAt = 0;
    this.lastTickAt = 0;
    this.lastAutoPollAt = 0;

    // Fair FIFO queues per dock: { actorKey, charId, fromDock, toDock, requestedAt, walkedToDock }
    this.queues = { main: [], hideout: [] };
    // Active aboard passengers: { actorKey, charId, slotIndex, fromDock, toDock }
    this.passengers = [];
    // Cooldown map per actorKey to prevent repeated boarding loops
    this.lastTripAt = new Map();
  }

  setExpandedReady(ready) {
    this.expandedReady = !!ready;
  }

  clearCooldown(actorKey) {
    if (!actorKey) return;
    this.lastTripAt.delete(actorKey);
  }

  isAboard(actorKey = null) {
    if (actorKey == null) return this.passengers.length > 0;
    return this.passengers.some(p => p.actorKey === actorKey);
  }

  isQueued(actorKey) {
    return this.queues.main.some(q => q.actorKey === actorKey) ||
      this.queues.hideout.some(q => q.actorKey === actorKey);
  }

  isActive() {
    return this.phase !== 'docked' || this.passengers.length > 0 ||
      this.queues.main.length > 0 || this.queues.hideout.length > 0;
  }

  nextFrameDelay() {
    if (!this.expandedReady || !this.enabled || this.reducedMotion) return null;
    if (this.phase !== 'docked' || this.passengers.length > 0) return FERRY_FRAME_MS;
    if (this.queues.main.length > 0 || this.queues.hideout.length > 0) return 150;
    return null;
  }

  setEnabled(enabled, { motion = null, now = Date.now() } = {}) {
    const next = !!enabled;
    if (this.enabled === next) return;
    this.enabled = next;
    if (!next) this.settleAll('disabled', { motion, now });
  }

  setReducedMotion(reducedMotion, { motion = null, now = Date.now() } = {}) {
    const next = !!reducedMotion;
    if (this.reducedMotion === next) return;
    this.reducedMotion = next;
    if (next) this.settleAll('reduced-motion', { motion, now });
  }

  // Request automatic cross-island travel for an eligible Idle actor.
  // Deduplicates requests, enforces cooldown, and walks actor to the departure dock anchor.
  requestTravel({
    actorKey,
    charId,
    status = 'idle',
    verifiedAvailable = true,
    toDock = null,
    motion = null,
    now = Date.now(),
    ignoreCooldown = false,
  } = {}) {
    if (!actorKey || !motion || !this.enabled || this.reducedMotion || !this.expandedReady) {
      return { queued: false, reason: 'disabled-or-unready' };
    }
    const elig = evaluateInteractionEligibility({
      status,
      verifiedAvailable,
      enabled: this.enabled,
      reducedMotion: this.reducedMotion,
    });
    if (!elig.canBoardBoat) {
      return { queued: false, reason: 'ineligible-status' };
    }
    const actor = motion.actors?.get(actorKey);
    if (!actor || actor.held || actor.swimming || actor.aboard) {
      return { queued: false, reason: 'actor-busy' };
    }
    if (this.isAboard(actorKey) || this.isQueued(actorKey)) {
      return { queued: false, reason: 'duplicate-request' };
    }
    const lastTrip = this.lastTripAt.get(actorKey) ?? -Infinity;
    if (!ignoreCooldown && now - lastTrip < FERRY_REQUEST_COOLDOWN_MS) {
      return { queued: false, reason: 'cooldown' };
    }

    const currentIsland = islandAt(actor.x, actor.y, { expanded: true });
    if (!currentIsland) {
      return { queued: false, reason: 'not-on-island' };
    }
    const fromDock = dockForIsland(currentIsland);
    const destDock = (toDock === 'main' || toDock === 'hideout') ? toDock : oppositeDock(fromDock);
    if (destDock === fromDock) {
      return { queued: false, reason: 'already-on-target-island' };
    }

    const dockAnchor = DOCK_BOARDING_ANCHORS[fromDock];
    const dist = Math.hypot(actor.x - dockAnchor.x, actor.y - dockAnchor.y);
    let walkedToDock = dist <= FERRY_DOCK_ARRIVAL_RADIUS;
    if (!walkedToDock && motion.requestProximityStep) {
      const stepRes = motion.requestProximityStep(actorKey, { x: dockAnchor.x, y: dockAnchor.y }, {
        purpose: 'ferry-approach',
        now,
      });
      walkedToDock = !!stepRes?.ok;
    }

    const entry = {
      actorKey,
      charId,
      fromDock,
      toDock: destDock,
      requestedAt: now,
      walkedToDock,
    };
    this.queues[fromDock].push(entry);
    this.onStateChange?.('queued', actorKey);
    return { queued: true, fromDock, toDock: destDock, queuePosition: this.queues[fromDock].length };
  }

  // Cancel pending queue/boarding safely (e.g. when picked up on dock or status escalates).
  cancelQueueOrBoarding(actorKey, reason = 'cancelled', now = Date.now()) {
    let removed = false;
    for (const dock of ['main', 'hideout']) {
      const before = this.queues[dock].length;
      this.queues[dock] = this.queues[dock].filter(q => q.actorKey !== actorKey);
      if (this.queues[dock].length !== before) removed = true;
    }
    if (removed) {
      this.reactions?.interruptActor(actorKey, reason, now);
      this.onStateChange?.('queue-cancelled', actorKey);
    }
    return removed;
  }

  // Immediately recover a single aboard passenger to the nearest validated safe dock.
  recoverPassenger(actorKey, { motion = null, reason = 'interrupted', now = Date.now(), removeOnly = false } = {}) {
    const idx = this.passengers.findIndex(p => p.actorKey === actorKey);
    if (idx < 0) return false;
    const [p] = this.passengers.splice(idx, 1);

    if (!removeOnly && motion?.actors?.has(actorKey)) {
      const nearest = nearestDockForPoint(this.x, this.y);
      const landPos = safeDisembarkPoint(nearest, p.slotIndex);
      motion.disembarkFerry?.(actorKey, landPos, now);
    }
    this.reactions?.interruptActor(actorKey, reason, now);
    this.lastTripAt.set(actorKey, now);
    this.onStateChange?.(reason, actorKey);
    return true;
  }

  // Sync Space isolation, actor removal, Blocked/Error escalation, and periodic automatic travel requests.
  sync({ spaceId = null, workers = null, motion = null, now = Date.now() } = {}) {
    if (spaceId && this.spaceId && spaceId !== this.spaceId) {
      this.settleAll('space-switch', { motion, now });
    }
    this.spaceId = spaceId;

    // 1. Prune removed or escalated waiters in both dock queues
    for (const dock of ['main', 'hideout']) {
      const ferryEnRoute = (this.phase === 'sailing' || this.phase === 'arriving') && this.targetDock === dock;
      const dockAnchor = DOCK_BOARDING_ANCHORS[dock];
      const kept = [];
      for (const q of this.queues[dock]) {
        const worker = workers?.get?.(q.actorKey);
        const actor = motion?.actors?.get(q.actorKey);
        const status = worker?.agentStatus ?? 'unknown';
        const expired = !ferryEnRoute && (now - q.requestedAt >= FERRY_WAIT_TIMEOUT_MS);
        if (!worker || !actor || expired || actor.held || actor.swimming ||
            status !== 'idle' || worker.verifiedAvailable === false) {
          this.reactions?.interruptActor(q.actorKey, expired ? 'queue-timeout' : 'queue-interrupted', now);
          continue;
        }
        // If a queued passenger paused/stopped or started wandering away from the dock,
        // gently re-issue the approach step so they reliably wait and arrive for boarding.
        if (motion?.requestProximityStep) {
          const distToDock = Math.hypot(actor.x - dockAnchor.x, actor.y - dockAnchor.y);
          const lastWp = Array.isArray(actor.path) && actor.path.length > 0 ? actor.path[actor.path.length - 1] : null;
          const headingToDock = actor.state === 'walk' && lastWp &&
            Math.hypot(lastWp.x - dockAnchor.x, lastWp.y - dockAnchor.y) <= FERRY_DOCK_ARRIVAL_RADIUS;
          if (distToDock > FERRY_DOCK_ARRIVAL_RADIUS && !headingToDock) {
            const stepRes = motion.requestProximityStep(q.actorKey, { x: dockAnchor.x, y: dockAnchor.y }, {
              purpose: 'ferry-approach',
              now,
            });
            if (stepRes?.ok) q.walkedToDock = true;
          }
        }
        kept.push(q);
      }
      this.queues[dock] = kept;
    }

    // 2. Validate every aboard passenger against removal & Blocked/Error/Working escalation
    for (const p of [...this.passengers]) {
      const worker = workers?.get?.(p.actorKey);
      const actor = motion?.actors?.get(p.actorKey);
      if (!worker || !actor) {
        // Deleted actor: release slot cleanly without resurrecting!
        this.recoverPassenger(p.actorKey, { motion, reason: 'actor-removed', now, removeOnly: true });
        continue;
      }
      const status = worker.agentStatus ?? 'unknown';
      if (status === 'blocked' || status === 'error' || status === 'unknown' || worker.verifiedAvailable === false) {
        // Immediate safe dock recovery so Blocked/Error warnings stay visible and prioritized!
        this.recoverPassenger(p.actorKey, { motion, reason: 'status-' + status, now });
      }
    }

    // 3. Personality-driven automatic travel opportunity (bounded poll, zero extra timers)
    if (this.enabled && !this.reducedMotion && this.expandedReady && workers && motion &&
        now - this.lastAutoPollAt >= FERRY_AUTO_POLL_MS) {
      this.lastAutoPollAt = now;
      this._considerAutoTravel(workers, motion, now);
    }
  }

  _considerAutoTravel(workers, motion, now) {
    // Cap total pending requests so the ferry never gets flooded
    if (this.queues.main.length + this.queues.hideout.length >= FERRY_CAPACITY * 2) return;
    for (const [key, worker] of workers.entries()) {
      if (worker.agentStatus !== 'idle' || worker.verifiedAvailable === false) continue;
      if (this.isAboard(key) || this.isQueued(key)) continue;
      const actor = motion.actors?.get(key);
      if (!actor || actor.held || actor.swimming || actor.aboard) continue;
      const curIsland = islandAt(actor.x, actor.y, { expanded: true });
      if (!curIsland) continue;
      const lastTrip = this.lastTripAt.get(key) ?? -Infinity;
      if (now - lastTrip < FERRY_REQUEST_COOLDOWN_MS) continue;

      const charId = worker.character?.id ?? 'unknown';
      const profile = this.personalityStore?.get?.(charId) ?? null;

      const prefWeight = BOAT_PREF_WEIGHT[profile?.boatPreference] ?? 1.0;
      const wantsHideout = Array.isArray(profile?.favoriteZones) && profile.favoriteZones.some(z => HIDEOUT_ZONES.has(z));
      const baseChance = curIsland === 'quiet-hideout'
        ? 0.42 // Strong return bias regardless of arrival method (ferry or manual drag-and-drop)
        : (wantsHideout ? 0.22 : 0.10);
      if (safeUnitRng(this.rng) < baseChance * prefWeight) {
        this.requestTravel({
          actorKey: key,
          charId,
          status: worker.agentStatus,
          verifiedAvailable: worker.verifiedAvailable !== false,
          motion,
          now,
        });
        if (this.queues.main.length + this.queues.hideout.length >= FERRY_CAPACITY * 2) break;
      }
    }
  }

  // Advance ferry state machine & move passengers via WorldMotion2D (sole authoritative writer).
  tick(now = Date.now(), { motion = null } = {}) {
    if (!motion || !this.expandedReady || !this.enabled || this.reducedMotion) return false;
    if (this.lastTickAt === 0) this.lastTickAt = now;
    const dtMs = Math.max(0, Math.min(250, now - this.lastTickAt));
    this.lastTickAt = now;
    let changed = false;

    if (this.phase === 'docked') {
      const localQ = this.queues[this.dockedAt];
      const remoteDock = oppositeDock(this.dockedAt);
      const remoteQ = this.queues[remoteDock];

      const readyLocal = localQ.some(q => this._isWaiterAtDock(q, motion));
      if (readyLocal) {
        this.phase = 'boarding';
        this.targetDock = remoteDock;
        this.phaseStartedAt = now;
        this.onStateChange?.('boarding', this.dockedAt);
        changed = true;
      } else if (localQ.length === 0 && remoteQ.length > 0) {
        // Empty-boat repositioning to pick up waiting passengers on the opposite island!
        this._beginSailing(this.dockedAt, remoteDock, now);
        changed = true;
      }
      return changed;
    }

    if (this.phase === 'boarding') {
      // Admit ready FIFO waiters up to FERRY_CAPACITY (2)
      const q = this.queues[this.dockedAt];
      while (this.passengers.length < FERRY_CAPACITY && q.length > 0) {
        const readyIdx = q.findIndex(item => this._isWaiterAtDock(item, motion));
        if (readyIdx < 0) break;
        const [waiter] = q.splice(readyIdx, 1);
        const slotIndex = this._nextFreeSlot();
        const seatPos = passengerSeatPosition(this.x, this.y, this.facing, slotIndex);
        if (motion.boardFerry?.(waiter.actorKey, seatPos, now)) {
          this.passengers.push({
            actorKey: waiter.actorKey,
            charId: waiter.charId,
            slotIndex,
            fromDock: waiter.fromDock,
            toDock: waiter.toDock,
          });
          const profile = this.personalityStore?.get?.(waiter.charId) ?? null;
          this.reactions?.triggerEvent(waiter.actorKey, {
            trigger: 'boat',
            reactionId: 'boat_riding',
            profile,
            status: 'idle',
            verifiedAvailable: true,
            zone: 'ferry',
            reducedMotion: this.reducedMotion,
            now,
            rng: this.rng,
          });
          changed = true;
        }
      }

      const full = this.passengers.length >= FERRY_CAPACITY;
      const elapsed = now - this.phaseStartedAt;
      // When a 2nd waiter is already walking to this dock, allow a brief natural boarding window
      // so two passengers can board the same ferry without delaying solo departures.
      const waitingForSecond = this.passengers.length > 0 && !full && q.length > 0;
      const departMs = waitingForSecond ? FERRY_BOARDING_WAIT_SECOND_MS : FERRY_BOARDING_MS;
      if (this.passengers.length > 0 && (full || elapsed >= departMs)) {
        this._beginSailing(this.dockedAt, this.targetDock, now);
        changed = true;
      } else if (this.passengers.length === 0 && elapsed >= FERRY_BOARDING_MS) {
        // All waiters cancelled or left before boarding completed -> stay cleanly docked
        this.phase = 'docked';
        this.phaseStartedAt = now;
        changed = true;
      }
      return changed;
    }

    if (this.phase === 'sailing') {
      if (this.route.length === 0 || this.routeIndex >= this.route.length) {
        this.phase = 'arriving';
        this.phaseStartedAt = now;
        return true;
      }
      const target = this.route[this.routeIndex];
      const dx = target.x - this.x;
      const dy = target.y - this.y;
      const dist = Math.hypot(dx, dy);
      const step = (FERRY_SPEED * dtMs) / 1000;

      if (Math.abs(dx) >= 2) {
        this.facing = dx < 0 ? 'left' : 'right';
      }

      if (dist <= Math.max(2, step)) {
        this.x = target.x;
        this.y = target.y;
        this.routeIndex++;
        if (this.routeIndex >= this.route.length) {
          this.dockedAt = this.targetDock;
          this.facing = this.dockedAt === 'hideout' ? 'left' : 'right';
          this.phase = 'arriving';
          this.phaseStartedAt = now;
          this.onStateChange?.('arriving', this.dockedAt);
        }
        changed = true;
      } else if (step > 0) {
        this.x = Math.round((this.x + (dx / dist) * step) * 100) / 100;
        this.y = Math.round((this.y + (dy / dist) * step) * 100) / 100;
        changed = true;
      }

      // Authoritatively update every passenger's canonical position via WorldMotion2D
      for (const p of this.passengers) {
        const seat = passengerSeatPosition(this.x, this.y, this.facing, p.slotIndex);
        if (motion.moveFerryPassenger?.(p.actorKey, seat.x, seat.y, this.facing)) {
          changed = true;
        }
      }
      return changed;
    }

    if (this.phase === 'arriving') {
      if (now - this.phaseStartedAt >= FERRY_ARRIVING_MS) {
        if (this.passengers.length > 0) {
          this.phase = 'disembarking';
          this.phaseStartedAt = now;
          this.onStateChange?.('disembarking', this.dockedAt);
        } else {
          // Empty-boat reposition arrived -> docked & ready to board remote waiters!
          this.phase = 'docked';
          this.phaseStartedAt = now;
          this.onStateChange?.('docked', this.dockedAt);
        }
        changed = true;
      }
      return changed;
    }

    if (this.phase === 'disembarking') {
      if (now - this.phaseStartedAt >= FERRY_DISEMBARKING_MS) {
        const exiting = [...this.passengers];
        this.passengers = [];
        for (const p of exiting) {
          const landPos = safeDisembarkPoint(this.dockedAt, p.slotIndex);
          motion.disembarkFerry?.(p.actorKey, landPos, now);
          this.reactions?.interruptActor(p.actorKey, 'disembarked', now);
          this.lastTripAt.set(p.actorKey, now);

          // Gentle post-disembark walk onto the destination island so passengers clear the dock
          if (motion.requestProximityStep) {
            const exploreTarget = this.dockedAt === 'hideout'
              ? HIDEOUT_INTERACTION_ANCHORS[1 + (p.slotIndex % 2)] // hideout-garden or hideout-rest
              : { x: 736 + (p.slotIndex === 0 ? -24 : 28), y: 560 };
            motion.requestProximityStep(p.actorKey, { x: exploreTarget.x, y: exploreTarget.y }, {
              purpose: 'post-ferry-explore',
              now,
            });
          }
        }
        this.phase = 'docked';
        this.phaseStartedAt = now;
        this.onStateChange?.('docked', this.dockedAt);
        changed = true;
      }
      return changed;
    }

    return changed;
  }

  _isWaiterAtDock(waiter, motion) {
    const actor = motion.actors?.get(waiter.actorKey);
    if (!actor || actor.held || actor.swimming || actor.aboard) return false;
    const anchor = DOCK_BOARDING_ANCHORS[waiter.fromDock];
    return Math.hypot(actor.x - anchor.x, actor.y - anchor.y) <= FERRY_DOCK_ARRIVAL_RADIUS;
  }

  _nextFreeSlot() {
    const used = new Set(this.passengers.map(p => p.slotIndex));
    for (let i = 0; i < FERRY_CAPACITY; i++) {
      if (!used.has(i)) return i;
    }
    return 0;
  }

  _beginSailing(fromDock, toDock, now) {
    this.route = routeForDirection(fromDock, toDock);
    this.routeIndex = this.route.length > 1 ? 1 : 0;
    this.targetDock = toDock;
    this.facing = toDock === 'hideout' ? 'right' : 'left';
    this.phase = 'sailing';
    this.phaseStartedAt = now;
    this.onStateChange?.('sailing', toDock);
  }

  // Presentation-only snapshot for scene.js (never mutates canonical actor coords).
  snapshot(now = Date.now()) {
    const moving = this.phase === 'sailing';
    const bobY = this.reducedMotion
      ? 0
      : Math.round(Math.sin((now / (moving ? 360 : 620)) * Math.PI) * (moving ? 2 : 1));
    return {
      x: this.x,
      y: this.y,
      facing: this.facing,
      cellIndex: this.facing === 'left' ? 1 : 0, // Cell 0 = East/right, Cell 1 = West/left
      phase: this.phase,
      dockedAt: this.dockedAt,
      targetDock: this.targetDock,
      moving,
      bobY,
      wakeStep: Math.floor(now / 180) % 3,
      passengerCount: this.passengers.length,
      queueCounts: { main: this.queues.main.length, hideout: this.queues.hideout.length },
    };
  }

  // Safely settle all passengers & queues and return boat to Main Dock F0.
  settleAll(reason = 'settled', { motion = null, now = Date.now() } = {}) {
    let settled = 0;
    for (const p of [...this.passengers]) {
      if (this.recoverPassenger(p.actorKey, { motion, reason, now })) settled++;
    }
    for (const dock of ['main', 'hideout']) {
      for (const q of this.queues[dock]) {
        this.reactions?.interruptActor(q.actorKey, reason, now);
      }
      this.queues[dock] = [];
    }
    const f0 = mooringForDock('main');
    this.x = f0.x;
    this.y = f0.y;
    this.dockedAt = 'main';
    this.targetDock = 'main';
    this.facing = 'right';
    this.phase = 'docked';
    this.route = [];
    this.routeIndex = 0;
    this.phaseStartedAt = now;
    return settled;
  }

  close({ motion = null, now = Date.now() } = {}) {
    this.settleAll('close', { motion, now });
    this.lastTripAt.clear();
    this.spaceId = null;
  }
}

// Pure pixel-art water wake & ripple trails rendered behind the sailing ferry stern.
export function projectFerryWakePixels(snap, stage) {
  if (!snap || !stage || !snap.moving) return [];
  const dir = snap.facing === 'left' ? 1 : -1; // Trail behind stern
  const step = snap.wakeStep ?? 0;
  const out = [];
  for (let i = 0; i < 3; i++) {
    const dist = 34 + i * 24 + step * 5;
    const p = stage.mapToScreen(snap.x + dir * dist, snap.y + 8 + i * 3);
    const w = Math.max(4, Math.round((26 - i * 6) * (stage.camera?.scale ?? 1)));
    out.push({
      x: Math.round(p.x - w / 2),
      y: Math.round(p.y),
      w,
      h: 2,
      color: i === 0 ? '#C8F4FF' : '#7AD7FF',
      opacity: Math.max(0.28, 0.78 - i * 0.2),
    });
  }
  return out;
}

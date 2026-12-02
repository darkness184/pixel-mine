// Swimming & Environment Interaction controller for Phase 23 (Task 23F).
// - Converts valid waterCandidate drops into bounded splash -> swim -> return -> exit -> recovery states.
// - Never mutates canonical actor (x, y) directly; submits bounded beginSwim/stepSwim/finishSwim intents
//   to WorldMotion2D (sole authoritative position writer).
// - Presentation offsets (bobY, waterline 62% overflow_hidden clip, splash/ripple/rest VFX) are view-only.
// - Zero new periodic timers: plugs nextFrameDelay(now) into Mine's existing coalesced animationTimer.
// - Enforces finite durations, reachable shore validation, hard recovery budget, Blocked/Error priority,
//   and clean handoff when re-picked up by WorldPickupController.

import { GROUND_FOOTPRINT_RADIUS } from './world-navigation.js';
import {
  EXPANDED_WORLD_HEIGHT,
  EXPANDED_WORLD_WIDTH,
  HIDEOUT_INTERACTION_ANCHORS,
  SEMANTIC_ZONE_BY_REGION,
  SHORE_EXIT_ANCHORS,
  classifyTerrain,
  expandedRegionAt,
  isExpandedPointWalkable,
  islandAt,
} from './world-terrain.js';
import { corridorAt } from './world-traffic.js';
import { evaluateInteractionEligibility } from './world-reactions.js';

// Documented finite swimming constants & safety budgets (tested in tests/phase23f-swimming-environment.test.mjs)
export const SWIM_FRAME_MS = 50;
export const SPLASH_DURATION_MS = 650;
export const SHORE_EXIT_DURATION_MS = 450;
export const SWIM_RECOVERY_BUDGET_MS = 9500;
export const SWIM_MAX_DISTANCE = 620;
export const WATER_CLEARANCE = 14;
export const SWIM_ACTOR_SEPARATION = 42;
export const WATERLINE_CLIP_RATIO = 0.62; // Verified native GPUI overflow_hidden waterline crop (Task 23A)
export const WORKING_SWIM_CAP_MS = 1200;

export const WATER_PREF_PROFILES = Object.freeze({
  lover: Object.freeze({
    pref: 'lover',
    swimMinMs: 2800,
    swimMaxMs: 4200,
    speed: 46,
    bobAmp: 3,
    panic: false,
    wanderRadius: 96,
    reactionId: 'swimming',
  }),
  neutral: Object.freeze({
    pref: 'neutral',
    swimMinMs: 1600,
    swimMaxMs: 2400,
    speed: 52,
    bobAmp: 2,
    panic: false,
    wanderRadius: 48,
    reactionId: 'swimming',
  }),
  shy: Object.freeze({
    pref: 'shy',
    swimMinMs: 900,
    swimMaxMs: 1400,
    speed: 62,
    bobAmp: 3,
    panic: true,
    wanderRadius: 18,
    reactionId: 'panic',
  }),
  fearful: Object.freeze({
    pref: 'fearful',
    swimMinMs: 600,
    swimMaxMs: 1000,
    speed: 74,
    bobAmp: 4,
    panic: true,
    wanderRadius: 0,
    reactionId: 'panic',
  }),
});

// Semantic environment behavior categories mapped strictly to real verified zones.
export const ZONE_ENVIRONMENT_KINDS = Object.freeze({
  'hideout-garden': 'garden',
  'tea-house-patio': 'garden',
  'hideout-shelter': 'shelter',
  'torii-courtyard': 'shelter',
  'wooden-dock': 'shore_rest',
  'hideout-dock': 'shore_rest',
  'gazebo-plaza': 'shore_rest',
  'red-bridge': 'bridge_path',
  'shrine-terrace': 'bridge_path',
  'lower-landing': 'shore_rest',
  'workshop-path': 'bridge_path',
});

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

function safeUnitRng(rng) {
  if (typeof rng !== 'function') return Math.random();
  const n = Number(rng());
  if (!Number.isFinite(n) || n <= 0) return 0;
  if (n >= 1) return 0.999999999999;
  return n;
}

export function waterProfileFor(profile) {
  const pref = profile?.waterPreference;
  return WATER_PREF_PROFILES[pref] ?? WATER_PREF_PROFILES.neutral;
}

export function isSwimmableWater(x, y, { expanded = true, clearance = WATER_CLEARANCE } = {}) {
  const t = classifyTerrain(x, y, { expanded, clearance });
  return t.kind === 'water' && t.swimmable === true;
}

function isClearOfActors(x, y, actors, selfKey, minDist = SWIM_ACTOR_SEPARATION) {
  if (!actors) return true;
  for (const other of actors.values()) {
    if (!other || other.key === selfKey) continue;
    if (Math.hypot(other.x - x, other.y - y) < minDist) return false;
  }
  return true;
}

// Find a validated water-edge approach point near a walkable shore exit anchor.
function findWaterApproachForShore(shore, fromX, fromY, { expanded = true } = {}) {
  const dx = fromX - shore.x;
  const dy = fromY - shore.y;
  const baseAngle = Math.atan2(dy, dx);
  const radii = [28, 44, 60, 76, 96];
  const angleOffsets = [0, 0.35, -0.35, 0.7, -0.7, 1.1, -1.1, Math.PI * 0.5, -Math.PI * 0.5];
  for (const r of radii) {
    for (const off of angleOffsets) {
      const wx = clamp(Math.round(shore.x + Math.cos(baseAngle + off) * r), 16, EXPANDED_WORLD_WIDTH - 16);
      const wy = clamp(Math.round(shore.y + Math.sin(baseAngle + off) * r), 200, EXPANDED_WORLD_HEIGHT - 16);
      if (isSwimmableWater(wx, wy, { expanded })) {
        return { x: wx, y: wy };
      }
    }
  }
  return null;
}

// Locate the nearest validated reachable shore exit anchor within SWIM_MAX_DISTANCE.
// Returns { shore, waterEdge, dist } or null if no reachable shore exists within budget.
export function findReachableShoreAnchor(x, y, {
  expanded = true,
  actors = null,
  selfKey = null,
  maxDistance = SWIM_MAX_DISTANCE,
} = {}) {
  const candidates = [];
  for (const anchor of SHORE_EXIT_ANCHORS) {
    if (!expanded && anchor.island === 'quiet-hideout') continue;
    if (!isExpandedPointWalkable(anchor.x, anchor.y, { expanded })) continue;
    if (corridorAt(anchor.x, anchor.y) !== null) continue;
    const dist = Math.hypot(anchor.x - x, anchor.y - y);
    if (dist > maxDistance) continue;
    const clear = isClearOfActors(anchor.x, anchor.y, actors, selfKey, GROUND_FOOTPRINT_RADIUS * 2.5);
    const waterEdge = findWaterApproachForShore(anchor, x, y, { expanded });
    if (!waterEdge) continue;
    candidates.push({
      shore: anchor,
      waterEdge,
      dist,
      clear,
    });
  }
  if (candidates.length === 0) return null;
  // Prefer clear shore anchors first, then nearest distance, then deterministic anchor ID
  candidates.sort((a, b) =>
    (a.clear === b.clear ? 0 : (a.clear ? -1 : 1)) ||
    (a.dist - b.dist) ||
    a.shore.id.localeCompare(b.shore.id),
  );
  return candidates[0];
}

// Find a valid playful water wander point around (x, y) strictly inside swimmable water.
function pickWaterWanderTarget(x, y, radius, rng, { expanded = true, actors = null, selfKey = null } = {}) {
  if (radius <= 8) return { x, y };
  const startAngle = safeUnitRng(rng) * Math.PI * 2;
  for (let attempt = 0; attempt < 8; attempt++) {
    const angle = startAngle + (attempt * Math.PI) / 4;
    const dist = Math.max(18, Math.round(radius * (0.55 + 0.45 * safeUnitRng(rng))));
    const tx = clamp(Math.round(x + Math.cos(angle) * dist), 24, EXPANDED_WORLD_WIDTH - 24);
    const ty = clamp(Math.round(y + Math.sin(angle) * dist), 210, EXPANDED_WORLD_HEIGHT - 24);
    if (isSwimmableWater(tx, ty, { expanded }) && isClearOfActors(tx, ty, actors, selfKey, SWIM_ACTOR_SEPARATION)) {
      return { x: tx, y: ty };
    }
  }
  return { x, y };
}

// Evaluate personality-aware environment behavior after a valid land drop (bridge, dock, garden, shelter, path).
// Never forces cross-island sea walking; respects Working limited scope and real zone tags.
export function resolveLandDropBehavior({
  zone,
  island,
  profile = null,
  status = 'idle',
  reducedMotion = false,
  rng = Math.random,
} = {}) {
  const semanticZone = SEMANTIC_ZONE_BY_REGION[zone] ?? zone ?? null;
  const envKind = ZONE_ENVIRONMENT_KINDS[zone] ?? 'neutral';
  const isFavorite = !!(semanticZone && Array.isArray(profile?.favoriteZones) && profile.favoriteZones.includes(semanticZone));
  const isDisliked = !!(semanticZone && Array.isArray(profile?.dislikedZones) && profile.dislikedZones.includes(semanticZone));

  if (status === 'blocked' || status === 'error') {
    return Object.freeze({
      disposition: 'warning_hold',
      preference: isFavorite ? 'favorite' : (isDisliked ? 'disliked' : 'neutral'),
      envKind,
      reactionId: null,
      shouldMove: false,
      dwellMs: 0,
      island,
    });
  }

  // Working actors only perform brief non-displacing reactions on land drop.
  if (status === 'working') {
    return Object.freeze({
      disposition: 'stay_working',
      preference: isFavorite ? 'favorite' : (isDisliked ? 'disliked' : 'neutral'),
      envKind,
      reactionId: isFavorite ? 'happy' : 'landing',
      shouldMove: false,
      dwellMs: isFavorite ? 1200 : 700,
      island,
    });
  }

  // Idle actors: personality-aware favorite / disliked / neutral behavior
  if (isFavorite) {
    const restBias = envKind === 'shelter' || envKind === 'shore_rest' || envKind === 'garden';
    const reactionId = (restBias && (profile?.trait === 'calm' || profile?.trait === 'shy' || safeUnitRng(rng) < 0.55))
      ? 'rest'
      : 'happy';
    return Object.freeze({
      disposition: 'dwell_favorite',
      preference: 'favorite',
      envKind,
      reactionId,
      shouldMove: false,
      dwellMs: reactionId === 'rest' ? 3200 : 1800,
      island,
    });
  }

  if (isDisliked) {
    const reactionId = (profile?.trait === 'grumpy' || safeUnitRng(rng) < 0.5) ? 'pout' : 'head_shake';
    return Object.freeze({
      disposition: 'leave_disliked',
      preference: 'disliked',
      envKind,
      reactionId,
      shouldMove: !reducedMotion,
      dwellMs: 1100,
      island,
    });
  }

  // Neutral zone: calm/shy/timid may rest at garden/shelter/shore; curious/playful may explore within bounded radius
  const canExplore = !reducedMotion && (profile?.trait === 'curious' || profile?.trait === 'playful' || safeUnitRng(rng) < 0.35);
  const preferRest = !canExplore && (envKind === 'garden' || envKind === 'shelter' || envKind === 'shore_rest');
  return Object.freeze({
    disposition: canExplore ? 'explore_neutral' : (preferRest ? 'rest_neutral' : 'stay_neutral'),
    preference: 'neutral',
    envKind,
    reactionId: preferRest ? 'rest' : 'landing',
    shouldMove: canExplore,
    dwellMs: preferRest ? 2600 : 900,
    island,
  });
}

// Find a bounded intra-island land destination for post-drop leave/explore (never crosses water!).
export function findIntraIslandDropMove(originPos, {
  island = null,
  actors = null,
  selfKey = null,
  away = false,
  expanded = true,
  rng = Math.random,
} = {}) {
  const srcIsland = island ?? islandAt(originPos.x, originPos.y, { expanded }) ?? 'main-island';
  if (srcIsland === 'quiet-hideout') {
    const pool = HIDEOUT_INTERACTION_ANCHORS.filter(a =>
      Math.hypot(a.x - originPos.x, a.y - originPos.y) >= 48 &&
      isExpandedPointWalkable(a.x, a.y, { expanded }) &&
      isClearOfActors(a.x, a.y, actors, selfKey, 36),
    );
    if (pool.length === 0) return null;
    pool.sort((a, b) => away
      ? (Math.hypot(b.x - originPos.x, b.y - originPos.y) - Math.hypot(a.x - originPos.x, a.y - originPos.y))
      : (Math.hypot(a.x - originPos.x, a.y - originPos.y) - Math.hypot(b.x - originPos.x, b.y - originPos.y)),
    );
    const chosen = pool[0];
    return { x: chosen.x, y: chosen.y, region: chosen.region };
  }

  // Main island bounded radial search strictly on main-island walkable ground outside corridors
  const radii = away ? [96, 128, 72] : [64, 88, 48];
  const baseAngle = safeUnitRng(rng) * Math.PI * 2;
  for (const r of radii) {
    for (let i = 0; i < 12; i++) {
      const a = baseAngle + (i * Math.PI * 2) / 12;
      const tx = clamp(Math.round(originPos.x + Math.cos(a) * r), 24, EXPANDED_WORLD_WIDTH - 24);
      const ty = clamp(Math.round(originPos.y + Math.sin(a) * r), 210, 960);
      if (islandAt(tx, ty, { expanded }) !== 'main-island') continue;
      if (!isExpandedPointWalkable(tx, ty, { expanded })) continue;
      if (corridorAt(tx, ty) !== null) continue;
      if (!isClearOfActors(tx, ty, actors, selfKey, 40)) continue;
      return { x: tx, y: ty, region: expandedRegionAt(tx, ty, { expanded }) };
    }
  }
  return null;
}

export class WorldSwimController {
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
    this.swimmers = new Map(); // actorKey -> swim state record
    this.envStates = new Map(); // actorKey -> transient environment dwell/rest state
  }

  isSwimming(actorKey = null) {
    if (actorKey == null) return this.swimmers.size > 0;
    return this.swimmers.has(actorKey);
  }

  hasActiveVisuals(now = Date.now()) {
    if (this.swimmers.size > 0) return true;
    for (const env of this.envStates.values()) {
      if (env && now < env.until) return true;
    }
    return false;
  }

  nextFrameDelay(now = Date.now()) {
    if (this.swimmers.size > 0) return SWIM_FRAME_MS;
    for (const env of this.envStates.values()) {
      if (env && now < env.until) return 120;
    }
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

  // Record a brief bounded land environment reaction (garden/shelter/rest/favorite/disliked).
  recordEnvironmentState(actorKey, behavior, now = Date.now()) {
    if (!actorKey || !behavior || !behavior.dwellMs || behavior.dwellMs <= 0) return;
    this.envStates.set(actorKey, {
      actorKey,
      disposition: behavior.disposition,
      preference: behavior.preference,
      envKind: behavior.envKind,
      reactionId: behavior.reactionId,
      startedAt: now,
      until: now + behavior.dwellMs,
    });
  }

  environmentSampleFor(actorKey, now = Date.now()) {
    const rec = this.envStates.get(actorKey);
    if (!rec) return null;
    if (now >= rec.until) {
      this.envStates.delete(actorKey);
      return null;
    }
    return {
      disposition: rec.disposition,
      preference: rec.preference,
      envKind: rec.envKind,
      reactionId: rec.reactionId,
      elapsedMs: Math.max(0, now - rec.startedAt),
      durationMs: Math.max(1, rec.until - rec.startedAt),
    };
  }

  // Attempt to enter swimming state on a water drop.
  // Rejects bridge/dock/land/sky/unreachable-shore/ineligible actors so caller falls back safely to land.
  tryEnterWater({
    actorKey,
    charId,
    status = 'idle',
    verifiedAvailable = true,
    x,
    y,
    originPos = null,
    motion = null,
    expanded = true,
    now = Date.now(),
  } = {}) {
    if (!actorKey || !motion || !this.enabled || this.reducedMotion) {
      return { entered: false, reason: 'disabled-or-reduced-motion' };
    }

    const elig = evaluateInteractionEligibility({
      status,
      verifiedAvailable,
      enabled: this.enabled,
      reducedMotion: this.reducedMotion,
    });
    if (!elig.canSwim) {
      return { entered: false, reason: 'ineligible-status' };
    }

    // Strict terrain precedence: bridge & dock are LAND, never swim!
    const terrain = classifyTerrain(x, y, { expanded, clearance: WATER_CLEARANCE });
    if (terrain.kind !== 'water' || !terrain.swimmable) {
      return { entered: false, reason: 'not-swimmable-water', terrain: terrain.kind };
    }

    // Always validate a reachable shore exit anchor before entering water (never enter trapped water!)
    const shorePlan = findReachableShoreAnchor(x, y, {
      expanded,
      actors: motion.actors,
      selfKey: actorKey,
    });
    const lastSafeLand = (originPos && isExpandedPointWalkable(originPos.x, originPos.y, { expanded }))
      ? { x: Math.round(originPos.x), y: Math.round(originPos.y), region: originPos.region ?? expandedRegionAt(originPos.x, originPos.y, { expanded }) }
      : (shorePlan ? { x: shorePlan.shore.x, y: shorePlan.shore.y, region: shorePlan.shore.region } : null);

    if (!shorePlan || !lastSafeLand) {
      return { entered: false, reason: 'unreachable-shore' };
    }

    const profile = this.personalityStore?.get?.(charId) ?? null;
    const wProf = waterProfileFor(profile);

    // Event-time random duration choice within water preference bounds (never per-frame)
    let swimDurationMs = Math.round(
      wProf.swimMinMs + safeUnitRng(this.rng) * (wProf.swimMaxMs - wProf.swimMinMs),
    );
    if (status === 'working') {
      swimDurationMs = Math.min(swimDurationMs, WORKING_SWIM_CAP_MS);
    }

    const entryX = clamp(Math.round(x), 16, EXPANDED_WORLD_WIDTH - 16);
    const entryY = clamp(Math.round(y), 200, EXPANDED_WORLD_HEIGHT - 16);
    const wanderTarget = (wProf.wanderRadius > 0 && status === 'idle')
      ? pickWaterWanderTarget(entryX, entryY, wProf.wanderRadius, this.rng, { expanded, actors: motion.actors, selfKey: actorKey })
      : { x: entryX, y: entryY };

    const began = motion.beginSwim?.(actorKey, { x: entryX, y: entryY }, now);
    if (!began) {
      return { entered: false, reason: 'motion-rejected' };
    }

    this.envStates.delete(actorKey);
    const rec = {
      actorKey,
      charId,
      status,
      expanded,
      phase: 'splash', // splash -> swim -> return -> exit
      waterPref: wProf.pref,
      panic: wProf.panic,
      speed: wProf.speed,
      bobAmp: wProf.bobAmp,
      reactionId: wProf.reactionId,
      startedAt: now,
      phaseStartedAt: now,
      lastTickAt: now,
      swimDurationMs,
      deadlineAt: now + SWIM_RECOVERY_BUDGET_MS,
      distanceTraveled: 0,
      wanderTarget,
      shore: shorePlan.shore,
      waterEdge: shorePlan.waterEdge,
      lastSafeLand,
    };
    this.swimmers.set(actorKey, rec);

    // Trigger splash reaction on entry
    this.reactions?.triggerEvent(actorKey, {
      trigger: 'water',
      reactionId: 'splash',
      profile,
      status,
      verifiedAvailable,
      zone: 'water',
      reducedMotion: this.reducedMotion,
      now,
      rng: this.rng,
    });
    this.onStateChange?.('splash', actorKey);
    return {
      entered: true,
      phase: 'splash',
      waterPref: wProf.pref,
      panic: wProf.panic,
      swimDurationMs,
      shoreId: shorePlan.shore.id,
    };
  }

  // Clean handoff when owner re-picks up an eligible swimming actor (zero double ownership).
  releaseForPickup(actorKey, now = Date.now()) {
    const rec = this.swimmers.get(actorKey);
    if (!rec) return null;
    this.swimmers.delete(actorKey);
    this.reactions?.interruptActor(actorKey, 're-pickup', now);
    this.onStateChange?.('picked-up-from-water', actorKey);
    return rec.lastSafeLand;
  }

  // Deterministic safe shore/land recovery for a single swimmer.
  finishToSafeLand(actorKey, { motion = null, reason = 'shore-exit', now = Date.now() } = {}) {
    const rec = this.swimmers.get(actorKey);
    if (!rec) return false;
    this.swimmers.delete(actorKey);

    // Prefer validated shore anchor; fall back to lastSafeLand if shore is unavailable
    let target = null;
    if (rec.shore && isExpandedPointWalkable(rec.shore.x, rec.shore.y, { expanded: rec.expanded })) {
      target = { x: rec.shore.x, y: rec.shore.y, region: rec.shore.region };
    } else if (rec.lastSafeLand && isExpandedPointWalkable(rec.lastSafeLand.x, rec.lastSafeLand.y, { expanded: rec.expanded })) {
      target = rec.lastSafeLand;
    }

    if (target && motion?.finishSwim) {
      motion.finishSwim(actorKey, target, now);
    }
    this.reactions?.interruptActor(actorKey, reason, now);
    this.onStateChange?.(reason, actorKey);
    return true;
  }

  // Sync space, actor availability, and Blocked/Error escalation.
  sync({ spaceId = null, workers = null, motion = null, now = Date.now() } = {}) {
    if (spaceId && this.spaceId && spaceId !== this.spaceId) {
      this.settleAll('space-switch', { motion, now });
    }
    this.spaceId = spaceId;

    // Prune expired environment dwell states or states for removed/escalated workers
    for (const [key, env] of [...this.envStates.entries()]) {
      const worker = workers?.get?.(key);
      const status = worker?.agentStatus ?? 'unknown';
      if (!worker || now >= env.until || status === 'blocked' || status === 'error') {
        this.envStates.delete(key);
      }
    }

    // Validate every active swimmer against live worker status & removal
    for (const [key, rec] of [...this.swimmers.entries()]) {
      const worker = workers?.get?.(key);
      if (!worker || !motion?.actors?.has(key)) {
        // Deleted actor: release ownership without reviving!
        this.swimmers.delete(key);
        this.reactions?.interruptActor(key, 'actor-removed', now);
        continue;
      }
      const status = worker.agentStatus ?? 'unknown';
      rec.status = status;
      if (status === 'blocked' || status === 'error' || status === 'unknown' || worker.verifiedAvailable === false) {
        // Immediate safe recovery so Blocked/Error warnings stay visible and prioritized!
        this.finishToSafeLand(key, { motion, reason: 'status-' + status, now });
      }
    }
  }

  // Advance all active swimmers by elapsed wall time (called inside coalesced animationTimer / render).
  tick(now = Date.now(), { motion = null } = {}) {
    if (!motion || this.swimmers.size === 0) return false;
    let changed = false;

    for (const [key, rec] of [...this.swimmers.entries()]) {
      const actor = motion.actors?.get(key);
      if (!actor || !actor.swimming) {
        this.swimmers.delete(key);
        changed = true;
        continue;
      }

      const dtMs = Math.max(0, Math.min(250, now - rec.lastTickAt));
      rec.lastTickAt = now;

      // Hard recovery ceiling: never trap or endlessly swim!
      if (now >= rec.deadlineAt || rec.distanceTraveled >= SWIM_MAX_DISTANCE) {
        this.finishToSafeLand(key, { motion, reason: 'budget-recovery', now });
        changed = true;
        continue;
      }

      if (rec.phase === 'splash') {
        if (now - rec.phaseStartedAt >= SPLASH_DURATION_MS) {
          rec.phase = rec.panic ? 'return' : 'swim';
          rec.phaseStartedAt = now;
          const profile = this.personalityStore?.get?.(rec.charId) ?? null;
          this.reactions?.triggerEvent(key, {
            trigger: 'water',
            reactionId: rec.panic ? 'panic' : 'swimming',
            profile,
            status: rec.status,
            verifiedAvailable: true,
            zone: 'water',
            reducedMotion: this.reducedMotion,
            now,
            rng: this.rng,
          });
          this.onStateChange?.(rec.phase, key);
          changed = true;
        }
        continue;
      }

      if (rec.phase === 'swim') {
        const elapsed = now - rec.phaseStartedAt;
        if (elapsed >= rec.swimDurationMs) {
          rec.phase = 'return';
          rec.phaseStartedAt = now;
          // Refresh nearest shore anchor from current water position
          const refreshed = findReachableShoreAnchor(actor.x, actor.y, {
            expanded: rec.expanded,
            actors: motion.actors,
            selfKey: key,
          });
          if (refreshed) {
            rec.shore = refreshed.shore;
            rec.waterEdge = refreshed.waterEdge;
          }
          changed = true;
          continue;
        }
        if (dtMs > 0) {
          const moved = this._stepToward(actor, rec, rec.wanderTarget, dtMs, motion);
          if (moved) changed = true;
        }
        continue;
      }

      if (rec.phase === 'return') {
        const distToEdge = Math.hypot(rec.waterEdge.x - actor.x, rec.waterEdge.y - actor.y);
        const distToShore = Math.hypot(rec.shore.x - actor.x, rec.shore.y - actor.y);
        if (distToEdge <= 18 || distToShore <= 36) {
          rec.phase = 'exit';
          rec.phaseStartedAt = now;
          changed = true;
          continue;
        }
        if (dtMs > 0) {
          const moved = this._stepToward(actor, rec, rec.waterEdge, dtMs, motion);
          if (moved) {
            changed = true;
          } else {
            // Water obstacle blocked straight-line return -> resolve cleanly via exit phase
            rec.phase = 'exit';
            rec.phaseStartedAt = now;
            changed = true;
          }
        }
        continue;
      }

      if (rec.phase === 'exit') {
        if (now - rec.phaseStartedAt >= SHORE_EXIT_DURATION_MS) {
          this.finishToSafeLand(key, { motion, reason: 'shore-exit', now });
          changed = true;
        }
      }
    }

    return changed;
  }

  _stepToward(actor, rec, target, dtMs, motion) {
    const dx = target.x - actor.x;
    const dy = target.y - actor.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 2) return false;
    const step = Math.min(dist, (rec.speed * dtMs) / 1000);
    if (step < 0.5) return false;
    const nx = clamp(Math.round(actor.x + (dx / dist) * step), 16, EXPANDED_WORLD_WIDTH - 16);
    const ny = clamp(Math.round(actor.y + (dy / dist) * step), 200, EXPANDED_WORLD_HEIGHT - 16);
    if (!isSwimmableWater(nx, ny, { expanded: rec.expanded })) return false;
    if (!isClearOfActors(nx, ny, motion.actors, rec.actorKey, SWIM_ACTOR_SEPARATION * 0.75)) return false;
    const facing = Math.abs(dx) >= 2 ? (dx < 0 ? 'left' : 'right') : actor.facing;
    const moved = motion.stepSwim?.(rec.actorKey, nx, ny, facing) ?? false;
    if (moved) {
      rec.distanceTraveled += Math.hypot(nx - actor.x, ny - actor.y);
    }
    return moved;
  }

  // Presentation-only sampling for waterline clipping, bobbing, and ripple/splash VFX.
  sampleFor(actorKey, now = Date.now()) {
    const rec = this.swimmers.get(actorKey);
    if (!rec) return null;
    const elapsed = Math.max(0, now - rec.startedAt);
    const phaseElapsed = Math.max(0, now - rec.phaseStartedAt);
    const freq = rec.panic ? 160 : 320;
    const bobY = this.reducedMotion ? 0 : Math.round(Math.sin((elapsed / freq) * Math.PI) * rec.bobAmp);
    return {
      phase: rec.phase,
      waterPref: rec.waterPref,
      panic: rec.panic,
      bobY,
      clipRatio: rec.phase === 'exit' ? 0.82 : WATERLINE_CLIP_RATIO,
      rippleStep: Math.floor(elapsed / (rec.panic ? 140 : 240)) % 3,
      elapsedMs: elapsed,
      phaseElapsedMs: phaseElapsed,
      shoreId: rec.shore?.id ?? null,
    };
  }

  settleAll(reason = 'settled', { motion = null, now = Date.now() } = {}) {
    let count = 0;
    for (const key of [...this.swimmers.keys()]) {
      if (this.finishToSafeLand(key, { motion, reason, now })) count++;
    }
    this.envStates.clear();
    return count;
  }

  close({ motion = null, now = Date.now() } = {}) {
    this.settleAll('close', { motion, now });
    this.spaceId = null;
  }
}

// Pure pixel-art presentation VFX for swimming waterlines, ripples, entry splashes, and panic droplets.
export function projectSwimPixels(sample, pos, spriteSize) {
  if (!sample || !pos) return [];
  const cx = Math.round(pos.screenX);
  const waterlineY = Math.round(pos.screenY - Math.round(spriteSize * 0.12));
  const step = sample.rippleStep ?? 0;
  const out = [];

  // Base concentric pixel water ripple ellipse around the waterline
  const rw = Math.round(spriteSize * (0.48 + step * 0.08));
  const rim = sample.panic ? '#DDF7FF' : '#8BE2FF';
  const mid = sample.panic ? '#9AE6FF' : '#56B8F5';
  out.push({ x: cx - Math.round(rw / 2), y: waterlineY, w: rw, h: 2, color: rim, opacity: 0.82 });
  out.push({ x: cx - Math.round(rw * 0.36), y: waterlineY + 3, w: Math.round(rw * 0.72), h: 2, color: mid, opacity: 0.62 });

  // Splash burst droplets on water entry or fearful/shy panic
  if (sample.phase === 'splash' || sample.panic) {
    const spread = Math.round(spriteSize * (sample.phase === 'splash' ? 0.38 : 0.30));
    const lift = Math.round(spriteSize * (0.28 + (step === 1 ? 0.08 : 0)));
    out.push({ x: cx - spread, y: waterlineY - lift, w: 3, h: 3, color: '#E8FAFF', opacity: 0.92 });
    out.push({ x: cx + spread - 3, y: waterlineY - lift + 2, w: 3, h: 3, color: '#E8FAFF', opacity: 0.90 });
    out.push({ x: cx - Math.round(spread * 0.65), y: waterlineY - Math.round(lift * 1.25), w: 2, h: 2, color: '#8BE2FF', opacity: 0.84 });
    out.push({ x: cx + Math.round(spread * 0.65), y: waterlineY - Math.round(lift * 1.15), w: 2, h: 2, color: '#8BE2FF', opacity: 0.84 });
  }

  return out;
}

// Subtle pixel-art presentation VFX for land environment reactions (favorite sparkle, rest note, disliked pout).
export function projectEnvironmentPixels(sample, pos, spriteSize) {
  if (!sample || !pos) return [];
  const cx = Math.round(pos.screenX);
  const topY = Math.round(pos.screenY - spriteSize - 4);
  const pulse = Math.floor((sample.elapsedMs ?? 0) / 320) % 2;

  if (sample.preference === 'favorite' && sample.reactionId === 'happy') {
    return [
      { x: cx - 8, y: topY - pulse * 2, w: 3, h: 3, color: '#FF9AD0', opacity: 0.90 },
      { x: cx + 6, y: topY - 3 + pulse * 2, w: 3, h: 3, color: '#FFE082', opacity: 0.88 },
    ];
  }
  if (sample.reactionId === 'rest') {
    return [
      { x: cx + 6, y: topY - pulse * 2, w: 3, h: 2, color: '#D8C6FF', opacity: 0.82 },
      { x: cx + 10, y: topY - 4 - pulse * 2, w: 2, h: 2, color: '#B3E5FC', opacity: 0.72 },
    ];
  }
  if (sample.preference === 'disliked') {
    return [
      { x: cx - 9, y: topY + 2, w: 3, h: 3, color: '#FF8A80', opacity: 0.86 },
      { x: cx + 7, y: topY + 1, w: 2, h: 3, color: '#FF8A80', opacity: 0.82 },
    ];
  }
  return [];
}

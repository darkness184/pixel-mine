// Bounded mouse-proximity interaction controller for Sakura Island V3 (Task 23C).
// Converts verified canvas-local pointer coordinates via camera screenToMap, enforces entry/exit
// hysteresis and cooldowns, selects at most one overlapping actor per move, submits bounded
// avoidance/hide intents to WorldMotion2D (never mutating coordinates directly), and provides
// presentation-only pixel VFX and micro-offsets while keeping labels and warnings unobstructed.

import {
  GROUND_FOOTPRINT_RADIUS,
  findRoute,
  isPointWalkable,
} from './world-navigation.js';
import {
  isExpandedPointWalkable,
  isExpandedSegmentWalkable,
} from './world-terrain.js';
import { ISLAND_OCCLUDERS } from './world-depth.js';
import { corridorAt } from './world-traffic.js';
import { evaluateInteractionEligibility } from './world-reactions.js';

// Internal tuning constants (canonical map-space units & ms; intentionally not UI sliders).
export const PROXIMITY_ENTER_RADIUS = 88;
export const PROXIMITY_EXIT_RADIUS = 128;
export const PROXIMITY_GLOBAL_COOLDOWN_MS = 450;
export const PROXIMITY_MAX_REACTORS_PER_MOVE = 1;
export const PROXIMITY_BODY_OFFSET_Y = 26; // Center proximity check near chibi torso above foot anchor
export const AVOID_MIN_STEP = 44;
export const AVOID_MAX_STEP = 96;
export const HIDE_MAX_ROUTE_DIST = 220;
export const PROXIMITY_VFX_FRAME_MS = 50;

// Verified safe hiding anchors strictly BEHIND real foreground RGBA occluder masks
// (actor.y < occluder.depthY AND isPointWalkable(x, y) === true).
// Never fakes hiding behind flat painted background objects.
export const VERIFIED_HIDE_SPOTS = Object.freeze([
  Object.freeze({
    id: 'hide-west-sakura',
    occluderId: 'courtyard-west-sakura', // depthY = 474
    x: 560,
    y: 418,
    facing: 'right',
  }),
  Object.freeze({
    id: 'hide-torii-arch',
    occluderId: 'torii-arch', // depthY = 522
    x: 736,
    y: 454,
    facing: 'right',
  }),
]);

function pointInAnyRect(x, y, rects) {
  if (!Array.isArray(rects)) return false;
  for (const r of rects) {
    if (!r) continue;
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return true;
  }
  return false;
}

// Compute a bounded walkable avoidance destination stepping away from the pointer in canonical map space.
// Validates point walkability, segment clearance, corridor exclusion, and separation from other actors.
export function findSafeAvoidDestination(actor, pointerMap, allActors = null, {
  minStep = AVOID_MIN_STEP,
  maxStep = AVOID_MAX_STEP,
  clearance = GROUND_FOOTPRINT_RADIUS,
} = {}) {
  if (!actor || !pointerMap || !Number.isFinite(actor.x) || !Number.isFinite(actor.y)) return null;
  const dx = actor.x - pointerMap.x;
  const dy = actor.y - pointerMap.y;
  const baseAngle = (Math.hypot(dx, dy) > 1e-3) ? Math.atan2(dy, dx) : (actor.facing === 'left' ? Math.PI : 0);

  // Fan out angles away from pointer (0 deg, +/-30 deg, +/-60 deg, +/-90 deg) and step lengths
  const angleOffsets = [0, 0.52, -0.52, 1.05, -1.05, 1.57, -1.57];
  const radii = [Math.round((minStep + maxStep) / 2), maxStep, minStep];

  for (const radius of radii) {
    for (const offset of angleOffsets) {
      const a = baseAngle + offset;
      const tx = Math.round(actor.x + Math.cos(a) * radius);
      const ty = Math.round(actor.y + Math.sin(a) * radius);
      if (!isExpandedPointWalkable(tx, ty, { clearance })) continue;
      if (corridorAt(tx, ty) !== null) continue;
      if (!isExpandedSegmentWalkable(actor.x, actor.y, tx, ty, { clearance, step: 4 })) continue;

      let crowded = false;
      if (allActors) {
        for (const other of allActors.values()) {
          if (!other || other.key === actor.key) continue;
          if (Math.hypot(other.x - tx, other.y - ty) < 46) {
            crowded = true;
            break;
          }
        }
      }
      if (crowded) continue;
      return { x: tx, y: ty, facing: tx < actor.x ? 'left' : 'right' };
    }
  }
  return null;
}

// Find a verified occlusion-backed hide destination reachable from actor's current position.
// Returns null if no verified occluder spot is reachable within HIDE_MAX_ROUTE_DIST.
export function findSafeHideDestination(actor, {
  verifiedOccluders = null,
  maxDist = HIDE_MAX_ROUTE_DIST,
  allActors = null,
} = {}) {
  if (!actor || !Number.isFinite(actor.x) || !Number.isFinite(actor.y)) return null;
  let best = null;
  for (const spot of VERIFIED_HIDE_SPOTS) {
    if (verifiedOccluders && !verifiedOccluders.has(spot.occluderId)) continue;
    const occ = ISLAND_OCCLUDERS.find(o => o.id === spot.occluderId);
    if (!occ || spot.y >= occ.depthY) continue;
    if (!isPointWalkable(spot.x, spot.y)) continue;

    let occupied = false;
    if (allActors) {
      for (const other of allActors.values()) {
        if (!other || other.key === actor.key) continue;
        if (Math.hypot(other.x - spot.x, other.y - spot.y) < 46) {
          occupied = true;
          break;
        }
      }
    }
    if (occupied) continue;

    const route = findRoute({ x: actor.x, y: actor.y }, { x: spot.x, y: spot.y }, { step: 4 });
    if (!route.valid || route.distance > maxDist) continue;
    if (!best || route.distance < best.distance) {
      best = { ...spot, distance: route.distance, points: route.points };
    }
  }
  return best;
}

export class WorldProximityController {
  constructor({
    reactions,
    personalityStore = null,
    enabled = true,
    reducedMotion = false,
    rng = Math.random,
  } = {}) {
    this.reactions = reactions;
    this.personalityStore = personalityStore;
    this.enabled = !!enabled;
    this.reducedMotion = !!reducedMotion;
    this.rng = typeof rng === 'function' ? rng : Math.random;
    this.space = null;
    this.insideRadius = new Set(); // actorKeys currently inside hysteresis zone
    this.lastPointer = null; // { x, y } in canvas-local px (guards against stationary repeats)
    this.lastGlobalTriggerAt = -Infinity;
    this.activeLookAway = new Map(); // actorKey -> { facing, until }
  }

  setEnabled(enabled, now = 0) {
    const next = !!enabled;
    if (this.enabled === next) return;
    this.enabled = next;
    if (!next) this.clearApproachState(now);
  }

  setReducedMotion(reducedMotion, now = 0) {
    const next = !!reducedMotion;
    if (this.reducedMotion === next) return;
    this.reducedMotion = next;
    if (next) this.activeLookAway.clear();
  }

  onSpaceSwitch(spaceId, now = 0) {
    if (this.space === spaceId) return;
    this.space = spaceId;
    this.clearApproachState(now);
  }

  clearApproachState() {
    this.insideRadius.clear();
    this.lastPointer = null;
    this.activeLookAway.clear();
  }

  onPointerLeave() {
    this.insideRadius.clear();
    this.lastPointer = null;
  }

  syncActors(spaceId, liveKeys, now = 0) {
    if (this.space !== spaceId) {
      this.onSpaceSwitch(spaceId, now);
    }
    const live = liveKeys instanceof Set ? liveKeys : new Set(liveKeys);
    for (const key of [...this.insideRadius]) {
      if (!live.has(key)) this.insideRadius.delete(key);
    }
    for (const [key, entry] of [...this.activeLookAway.entries()]) {
      if (!live.has(key) || now >= entry.until) this.activeLookAway.delete(key);
    }
  }

  // Handle a canvas-local pointer move. Purely event-driven; stationary cursor never re-triggers.
  // Returns { triggered: boolean, actorKey?, reactionId?, moved? } for deterministic testing & telemetry.
  handlePointerMove({
    localPos,
    stage,
    workers,
    motion = null,
    hudBounds = null,
    verifiedOccluders = null,
    visible = true,
    isDraggingMap = false,
    menuOpen = false,
    now = Date.now(),
  } = {}) {
    if (!this.enabled || !visible || isDraggingMap || menuOpen || !stage || !localPos || !workers) {
      return { triggered: false, reason: 'inactive-or-blocked' };
    }
    const cam = stage.camera;
    if (!cam || cam.mode === 'overview') {
      return { triggered: false, reason: 'overview-mode' };
    }
    if (!Number.isFinite(localPos.x) || !Number.isFinite(localPos.y)) {
      return { triggered: false, reason: 'invalid-pos' };
    }
    if (localPos.x < 0 || localPos.x > stage.width || localPos.y < 0 || localPos.y > stage.height) {
      this.onPointerLeave();
      return { triggered: false, reason: 'outside-canvas' };
    }
    if (pointInAnyRect(localPos.x, localPos.y, hudBounds)) {
      return { triggered: false, reason: 'over-hud' };
    }

    // Reject stationary pointer (same logical pixel) so repeated identical events never re-trigger.
    if (this.lastPointer && Math.hypot(localPos.x - this.lastPointer.x, localPos.y - this.lastPointer.y) < 1) {
      return { triggered: false, reason: 'stationary' };
    }
    this.lastPointer = { x: localPos.x, y: localPos.y };

    const mapPt = stage.screenToMap(localPos.x, localPos.y, cam);
    if (!mapPt.insideMap) {
      return { triggered: false, reason: 'outside-map' };
    }

    // 1. Update exit hysteresis for actors currently inside approach zone
    const candidates = [];
    for (const [key, worker] of workers.entries()) {
      const actor = motion?.position?.(key) ?? stage.position?.(key);
      if (!actor || !Number.isFinite(actor.x) || !Number.isFinite(actor.y)) {
        this.insideRadius.delete(key);
        continue;
      }
      const dist = Math.hypot(mapPt.x - actor.x, mapPt.y - (actor.y - PROXIMITY_BODY_OFFSET_Y));
      if (this.insideRadius.has(key)) {
        if (dist >= PROXIMITY_EXIT_RADIUS) {
          this.insideRadius.delete(key);
        }
        continue; // Already approached; wait until exit hysteresis clears
      }
      if (dist <= PROXIMITY_ENTER_RADIUS) {
        candidates.push({ key, worker, actor, dist });
      }
    }

    if (candidates.length === 0) {
      return { triggered: false, reason: 'none-in-range' };
    }

    // Mark all newly entered actors inside hysteresis zone immediately so overlapping actors
    // don't fire sequentially on the very next 1px mouse nudge.
    for (const c of candidates) this.insideRadius.add(c.key);

    if (now - this.lastGlobalTriggerAt < PROXIMITY_GLOBAL_COOLDOWN_MS) {
      return { triggered: false, reason: 'global-cooldown' };
    }

    // Deterministic bounded selection: closest actor first, tie-break by stable actor key.
    candidates.sort((a, b) => (a.dist - b.dist) || a.key.localeCompare(b.key));

    let triggeredCount = 0;
    for (const cand of candidates) {
      if (triggeredCount >= PROXIMITY_MAX_REACTORS_PER_MOVE) break;
      const { key, worker, actor } = cand;
      const status = worker.agentStatus ?? worker.status?.kind ?? 'unknown';
      const elig = evaluateInteractionEligibility({
        status,
        verifiedAvailable: worker.verifiedAvailable !== false,
        enabled: this.enabled,
        reducedMotion: this.reducedMotion,
      });
      if (!elig.canReact) continue;

      const charId = worker.character?.id;
      const profile = this.personalityStore?.get?.(charId) ?? null;

      let record = this.reactions?.triggerEvent(key, {
        trigger: 'proximity',
        profile,
        status,
        verifiedAvailable: worker.verifiedAvailable !== false,
        zone: actor.region ?? null,
        capabilities: worker.capabilities ?? null,
        reducedMotion: this.reducedMotion,
        now,
        rng: this.rng,
      });
      if (!record) continue;

      let moved = false;
      let effectiveId = record.reaction.id;
      const allActors = motion?.actors ?? stage.actors;

      // Bounded movement intents for Idle displacing reactions (avoid / hide)
      if (!this.reducedMotion && record.reaction.displacing && elig.canDisplace && motion?.requestProximityStep) {
        if (record.reaction.id === 'hide') {
          const hideSpot = findSafeHideDestination(actor, { verifiedOccluders, allActors });
          if (hideSpot) {
            const step = motion.requestProximityStep(key, hideSpot, { purpose: 'proximity-hide', now });
            moved = !!step?.ok;
          }
          // If no verified occlusion hide path exists, downgrade cleanly to shy stationary fallback!
          if (!moved) {
            effectiveId = 'shy_blush';
            record = Object.freeze({
              ...record,
              reaction: Object.freeze({
                ...record.reaction,
                id: 'shy_blush',
                displacing: false,
                motionIntent: 'none',
                effect: 'blush_spark',
              }),
            });
            this.reactions.active.set(key, record);
          }
        } else if (record.reaction.id === 'avoid') {
          const avoidTarget = findSafeAvoidDestination(actor, mapPt, allActors);
          if (avoidTarget) {
            const step = motion.requestProximityStep(key, avoidTarget, { purpose: 'proximity-avoid', now });
            moved = !!step?.ok;
          }
        }
      }

      // Subtle look-away facing for shy/avoid/startled when stationary
      if (!moved && (effectiveId === 'shy_blush' || effectiveId === 'avoid' || effectiveId === 'startled')) {
        const awayFacing = mapPt.x >= actor.x ? 'left' : 'right';
        this.activeLookAway.set(key, { facing: awayFacing, until: record.until });
      }

      this.lastGlobalTriggerAt = now;
      triggeredCount++;
      return { triggered: true, actorKey: key, reactionId: effectiveId, moved };
    }

    return { triggered: false, reason: 'none-eligible' };
  }

  sampleFor(actorKey, now = Date.now()) {
    const rec = this.reactions?.stateFor(actorKey, now);
    if (!rec || rec.reaction.trigger !== 'proximity') return null;
    const elapsed = Math.max(0, now - rec.startedAt);
    const progress = rec.reaction.durationMs > 0 ? Math.min(1, elapsed / rec.reaction.durationMs) : 1;
    const look = this.activeLookAway.get(actorKey);
    const lookAwayFacing = (look && now < look.until) ? look.facing : null;
    // Presentation-only micro-offset (0..4 px hop for startled; never mutates canonical coords)
    let offsetY = 0;
    if (!this.reducedMotion && rec.reaction.motionIntent === 'hop_in_place') {
      offsetY = progress < 0.35 ? -Math.round(Math.sin((progress / 0.35) * Math.PI) * 4) : 0;
    }
    return {
      id: rec.reaction.id,
      reactionId: rec.reaction.id,
      elapsedMs: elapsed,
      effect: rec.reaction.effect,
      progress,
      offsetY,
      lookAwayFacing,
      warningPriority: rec.reaction.warningPriority,
    };
  }

  nextFrameDelay(now) {
    if (!this.enabled) return null;
    const rxDelay = this.reactions?.nextFrameDelay(now) ?? null;
    if (rxDelay === null) return null;
    return Math.min(PROXIMITY_VFX_FRAME_MS, rxDelay);
  }

  close(now = 0) {
    this.clearApproachState(now);
    this.space = null;
  }
}

// Project crisp pixel-art proximity reaction cues anchored above the actor sprite (below labels/HUD).
// Bounded to <= 12 tiny pixel rects per active actor.
export function projectProximityPixels(sample, pos, spriteSize) {
  if (!sample || !pos || !pos.visible) return [];
  const scale = Math.max(0.5, spriteSize / 62);
  const fade = sample.progress > 0.78 ? Math.max(0, (1 - sample.progress) / 0.22) : 1;
  const alpha = 0.94 * fade;
  if (alpha <= 0.05) return [];

  const driftY = Math.round(sample.progress * 6 * scale);
  const baseX = pos.screenX;
  const baseY = Math.round(pos.screenY - spriteSize * 0.86) - driftY;
  const px = (ox, oy, w, h, color, op = alpha) => ({
    x: Math.round(baseX + ox * scale),
    y: Math.round(baseY + oy * scale),
    w: Math.max(2, Math.round(w * scale)),
    h: Math.max(2, Math.round(h * scale)),
    color,
    opacity: op,
  });

  switch (sample.effect) {
    case 'blush_spark':
    case 'blush_static':
      return [
        px(-13, 15, 6, 4, '#2A1230', alpha * 0.72),
        px(7, 15, 6, 4, '#2A1230', alpha * 0.72),
        px(-12, 16, 4, 2, '#FF7EC4', alpha * 0.96),
        px(8, 16, 4, 2, '#FF7EC4', alpha * 0.96),
        px(-6, -12, 6, 6, '#2A1230', alpha * 0.78),
        px(-5, -11, 4, 4, '#FF9AD0'),
        px(2, -14, 5, 5, '#2A1230', alpha * 0.78),
        px(3, -13, 3, 3, '#FFE0F0'),
      ];
    case 'sweat_drop':
    case 'sweat_static':
      return [
        px(11, -7, 7, 12, '#1A1228', alpha * 0.8),
        px(12, -5, 5, 7, '#7AD7FF'),
        px(13, -6, 3, 2, '#E0F7FF'),
        px(12, 2, 5, 2, '#4BA8E8'),
      ];
    case 'exclaim_spark':
    case 'exclaim_static':
      return [
        px(-3, -16, 7, 16, '#1E122B', alpha * 0.82),
        px(-1, -15, 3, 8, '#FFE066'),
        px(-1, -5, 3, 3, '#FFF6C8'),
        px(-9, -12, 3, 3, '#FFB74D'),
        px(7, -12, 3, 3, '#FFB74D'),
      ];
    case 'question_spark':
    case 'question_static':
      return [
        px(-4, -16, 9, 15, '#1E122B', alpha * 0.82),
        px(-2, -14, 5, 2, '#D7C4FF'),
        px(1, -12, 2, 3, '#D7C4FF'),
        px(-1, -9, 3, 2, '#EFE6FF'),
        px(-1, -5, 2, 2, '#FFFFFF'),
      ];
    case 'leaf_puff':
      return [
        px(-10, -8, 6, 6, '#1E122B', alpha * 0.75),
        px(-9, -7, 4, 4, '#FF9AD0'),
        px(5, -11, 6, 5, '#1E122B', alpha * 0.75),
        px(6, -10, 4, 3, '#72FF9F'),
        px(-1, -14, 4, 4, '#FFE0F0'),
      ];
    default:
      return [];
  }
}

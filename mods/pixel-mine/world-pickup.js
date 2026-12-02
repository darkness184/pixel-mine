// Double-Click & Hold pickup, struggle presentation, window-wide drag, and safe land drop
// controller for Sakura Island V3 (Task 23D).
// - Preserves exact single-click terminal focus (deferred only for eligible Idle/Working sprites).
// - Submits bounded beginHeld/moveHeld/dropHeld intents to WorldMotion2D (sole position writer).
// - Interim 23D water/invalid drop falls back to nearest safe land or pre-pickup anchor (water swimming follows in 23F).

import {
  GROUND_FOOTPRINT_RADIUS,
  MAP_HEIGHT,
  MAP_WIDTH,
  isPointWalkable,
  regionAt,
} from './world-navigation.js';
import {
  EXPANDED_WORLD_HEIGHT,
  EXPANDED_WORLD_WIDTH,
  classifyTerrain,
  expandedRegionAt,
  isExpandedPointWalkable,
} from './world-terrain.js';
import { DRAG_THRESHOLD_PX } from './world-camera.js';
import { corridorAt } from './world-traffic.js';
import { evaluateInteractionEligibility } from './world-reactions.js';
import { findSafeAvoidDestination } from './world-proximity.js';
import { findIntraIslandDropMove, resolveLandDropBehavior } from './world-swim.js';

// Documented gesture & presentation thresholds
export const DOUBLE_CLICK_WINDOW_MS = 260;
export const DOUBLE_CLICK_MAX_DIST_PX = 18;
export const PICKUP_HOLD_MS = 110;
export const PICKUP_LIFT_PX = 14;
export const PICKUP_FRAME_MS = 50;
export const DROP_ACTOR_CLEARANCE = 46;

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

function isClearOfOtherActors(x, y, allActors, selfKey, minDist = DROP_ACTOR_CLEARANCE) {
  if (!allActors) return true;
  for (const other of allActors.values()) {
    if (!other || other.key === selfKey) continue;
    if (Math.hypot(other.x - x, other.y - y) < minDist) return false;
  }
  return true;
}

// Deterministic bounded spiral search for a valid walkable non-corridor landing position.
// Supports both Main Island and Quiet Hideout Island when `expanded: true`.
// Distinguishes water drops (for 23F swimming) while retaining safe land fallback in 23E.2.
export function findSafeLandDrop(targetX, targetY, originPos, allActors = null, selfKey = null, {
  clearance = GROUND_FOOTPRINT_RADIUS,
  expanded = true,
} = {}) {
  const maxW = expanded ? EXPANDED_WORLD_WIDTH : MAP_WIDTH;
  const maxH = expanded ? EXPANDED_WORLD_HEIGHT : MAP_HEIGHT;
  const cx = clamp(Number.isFinite(targetX) ? Math.round(targetX) : (originPos?.x ?? 736), 0, maxW);
  const cy = clamp(Number.isFinite(targetY) ? Math.round(targetY) : (originPos?.y ?? 548), 0, maxH);
  const terrainAtTarget = classifyTerrain(cx, cy, { expanded, clearance });

  if (isExpandedPointWalkable(cx, cy, { clearance, expanded }) &&
      corridorAt(cx, cy) === null &&
      isClearOfOtherActors(cx, cy, allActors, selfKey)) {
    return {
      x: cx,
      y: cy,
      region: expandedRegionAt(cx, cy, { expanded }),
      terrain: terrainAtTarget.kind,
      island: terrainAtTarget.island,
      waterCandidate: false,
      fallback: false,
      reason: 'exact-land',
    };
  }

  // Deterministic bounded radial search (10 rings x 16 fixed angles)
  const radii = [16, 32, 48, 64, 80, 96, 112, 128, 144, 160];
  for (const r of radii) {
    let best = null;
    for (let i = 0; i < 16; i++) {
      const angle = (i * Math.PI * 2) / 16;
      const sx = clamp(Math.round(cx + Math.cos(angle) * r), 0, maxW);
      const sy = clamp(Math.round(cy + Math.sin(angle) * r), 0, maxH);
      if (!isExpandedPointWalkable(sx, sy, { clearance, expanded })) continue;
      if (corridorAt(sx, sy) !== null) continue;
      if (!isClearOfOtherActors(sx, sy, allActors, selfKey)) continue;
      const dist = Math.hypot(sx - cx, sy - cy);
      if (!best || dist < best.dist || (dist === best.dist && (sx < best.x || (sx === best.x && sy < best.y)))) {
        best = { x: sx, y: sy, dist };
      }
    }
    if (best) {
      const landed = classifyTerrain(best.x, best.y, { expanded, clearance });
      return {
        x: best.x,
        y: best.y,
        region: expandedRegionAt(best.x, best.y, { expanded }),
        terrain: landed.kind,
        island: landed.island,
        waterCandidate: terrainAtTarget.kind === 'water',
        fallback: true,
        reason: terrainAtTarget.kind === 'water' ? 'water-fallback-nearest-land' : 'nearest-safe-land-interim',
      };
    }
  }

  // Final deterministic fallback: restore pre-pickup safe anchor
  const ox = originPos?.x ?? 736;
  const oy = originPos?.y ?? 548;
  const originTerrain = classifyTerrain(ox, oy, { expanded, clearance });
  return {
    x: ox,
    y: oy,
    region: expandedRegionAt(ox, oy, { expanded }) ?? originPos?.region ?? 'torii-courtyard',
    terrain: originTerrain.kind,
    island: originTerrain.island,
    waterCandidate: terrainAtTarget.kind === 'water',
    fallback: true,
    reason: 'restored-origin-safe',
  };
}

export class WorldPickupController {
  constructor({
    reactions = null,
    personalityStore = null,
    swim = null,
    ferry = null,
    enabled = true,
    reducedMotion = false,
    rng = Math.random,
    scheduleDeadline = null,
    onSingleClickCommit = null,
    onPickupStarted = null,
    onStateChange = null,
  } = {}) {
    this.reactions = reactions;
    this.personalityStore = personalityStore;
    this.swim = swim;
    this.ferry = ferry;
    this.enabled = !!enabled;
    this.reducedMotion = !!reducedMotion;
    this.rng = typeof rng === 'function' ? rng : Math.random;
    this.scheduleDeadline = typeof scheduleDeadline === 'function' ? scheduleDeadline : null;
    this.onSingleClickCommit = typeof onSingleClickCommit === 'function' ? onSingleClickCommit : null;
    this.onPickupStarted = typeof onPickupStarted === 'function' ? onPickupStarted : null;
    this.onStateChange = typeof onStateChange === 'function' ? onStateChange : null;

    this.space = null;
    this.phase = 'idle'; // 'idle' | 'first_down' | 'awaiting_second' | 'arming' | 'held'
    this.candidate = null; // { actorKey, worker, pressPos, pressAt, upAt }
    this.held = null; // { actorKey, charId, status, originPos, anchorOffset, startedAt, reactionId, effect }
    this.singleClickTask = null;
    this.holdTask = null;
  }

  isHeld(actorKey = null) {
    if (!this.held) return false;
    return actorKey == null ? true : this.held.actorKey === actorKey;
  }

  isGestureActive() {
    return this.phase === 'arming' || this.phase === 'held';
  }

  cancelTimers() {
    if (this.singleClickTask) {
      try { this.singleClickTask.cancel?.(); } catch {}
      this.singleClickTask = null;
    }
    if (this.holdTask) {
      try { this.holdTask.cancel?.(); } catch {}
      this.holdTask = null;
    }
  }

  setEnabled(enabled, { motion = null, now = Date.now() } = {}) {
    const next = !!enabled;
    if (this.enabled === next) return;
    this.enabled = next;
    if (!next) this.cancelAll('disabled', { motion, now });
  }

  setReducedMotion(reducedMotion) {
    this.reducedMotion = !!reducedMotion;
  }

  canPickupWorker(worker, { isOverview = false, fromLabel = false, actorKey = null } = {}) {
    if (!this.enabled || isOverview || fromLabel || !worker) return false;
    const key = actorKey ?? worker.key ?? null;
    if (key && this.ferry?.isAboard?.(key)) return false; // Never detach sailing passenger mid-ocean
    const status = worker.agentStatus ?? worker.status?.kind ?? 'unknown';
    const elig = evaluateInteractionEligibility({
      status,
      verifiedAvailable: worker.verifiedAvailable !== false,
      enabled: this.enabled,
      reducedMotion: this.reducedMotion,
    });
    return elig.canPickup;
  }

  // Handle left mouse down on a character sprite (or label).
  // Returns { mode: 'immediate-focus' | 'first-down' | 'arming-pickup' | 'ignored' }.
  onActorMouseDown({
    actorKey,
    worker,
    event,
    stage,
    motion,
    isOverview = false,
    fromLabel = false,
    now = Date.now(),
  } = {}) {
    if (!actorKey || !worker) return { mode: 'ignored' };
    if (this.held) {
      // One held actor at a time; ignore nested presses while holding
      return { mode: 'ignored' };
    }
    if (!this.canPickupWorker(worker, { isOverview, fromLabel, actorKey })) {
      this.cancelPendingClickOnly();
      return { mode: 'immediate-focus' };
    }

    const pos = event?.position ?? event?.local_position ?? { x: 0, y: 0 };
    const localPos = event?.local_position ?? null;
    const clickCount = Number.isFinite(event?.click_count) ? event.click_count : 1;

    // Check if this is the 2nd press of a double-click on the SAME actor within time & distance bounds
    const isSecondPress = (
      (this.phase === 'awaiting_second' &&
        this.candidate?.actorKey === actorKey &&
        now - this.candidate.upAt <= DOUBLE_CLICK_WINDOW_MS &&
        Math.hypot(pos.x - this.candidate.pressPos.x, pos.y - this.candidate.pressPos.y) <= DOUBLE_CLICK_MAX_DIST_PX) ||
      (clickCount >= 2 && this.candidate?.actorKey === actorKey &&
        now - (this.candidate?.pressAt ?? 0) <= DOUBLE_CLICK_WINDOW_MS * 1.5 &&
        Math.hypot(pos.x - (this.candidate?.pressPos?.x ?? pos.x), pos.y - (this.candidate?.pressPos?.y ?? pos.y)) <= DOUBLE_CLICK_MAX_DIST_PX)
    );

    if (isSecondPress) {
      // Consume pending single-click focus so pickup NEVER triggers terminal focus
      this.cancelTimers();
      const actor = motion?.position?.(actorKey) ?? stage?.position?.(actorKey);
      if (!actor) {
        this.resetGestureState();
        return { mode: 'ignored' };
      }

      // Compute anchor offset so lifting causes zero coordinate jump
      let anchorOffset = { x: 0, y: 0 };
      if (localPos && stage?.screenToMap) {
        const pt = stage.screenToMap(localPos.x, localPos.y);
        anchorOffset = { x: actor.x - pt.x, y: actor.y - pt.y };
      }

      this.phase = 'arming';
      this.candidate = {
        actorKey,
        worker,
        pressPos: { x: pos.x, y: pos.y },
        pressAt: now,
        originPos: { x: actor.x, y: actor.y, region: actor.region, facing: actor.facing },
        anchorOffset,
      };

      if (this.scheduleDeadline) {
        this.holdTask = this.scheduleDeadline(PICKUP_HOLD_MS, () => {
          this.holdTask = null;
          if (this.phase === 'arming' && this.candidate?.actorKey === actorKey) {
            this.promoteToHeld({ motion, now: Date.now() });
          }
        });
      }
      return { mode: 'arming-pickup' };
    }

    // 1st press on an eligible actor: start ambiguity resolution window
    this.cancelTimers();
    this.phase = 'first_down';
    this.candidate = {
      actorKey,
      worker,
      pressPos: { x: pos.x, y: pos.y },
      pressAt: now,
      upAt: 0,
    };
    return { mode: 'first-down' };
  }

  // Handle left mouse up on an actor during 1st click or quick double-click release.
  onActorMouseUp({ actorKey, event, now = Date.now() } = {}) {
    if (this.phase === 'first_down' && this.candidate?.actorKey === actorKey) {
      const pos = event?.position ?? this.candidate.pressPos;
      const moved = Math.hypot(pos.x - this.candidate.pressPos.x, pos.y - this.candidate.pressPos.y);
      if (moved >= DRAG_THRESHOLD_PX) {
        this.resetGestureState();
        return { mode: 'cancelled-moved' };
      }
      this.phase = 'awaiting_second';
      this.candidate.upAt = now;
      const commitWorker = this.candidate.worker;
      if (this.scheduleDeadline) {
        this.singleClickTask = this.scheduleDeadline(DOUBLE_CLICK_WINDOW_MS, () => {
          this.singleClickTask = null;
          if (this.phase === 'awaiting_second' && this.candidate?.actorKey === actorKey) {
            this.resetGestureState();
            this.onSingleClickCommit?.(commitWorker);
          }
        });
      }
      return { mode: 'awaiting-second' };
    }

    // Released 2nd press BEFORE hold threshold & without dragging -> quick double-click, not hold
    if (this.phase === 'arming' && this.candidate?.actorKey === actorKey) {
      const commitWorker = this.candidate.worker;
      this.cancelTimers();
      this.resetGestureState();
      this.onSingleClickCommit?.(commitWorker);
      return { mode: 'quick-double-click-focus' };
    }

    return { mode: 'noop' };
  }

  // Promote an armed 2nd press into active HELD state.
  promoteToHeld({ motion, now = Date.now() } = {}) {
    if (this.phase !== 'arming' || !this.candidate) return false;
    const { actorKey, worker, originPos, anchorOffset } = this.candidate;
    if (!this.canPickupWorker(worker, { actorKey })) {
      this.cancelTimers();
      this.resetGestureState();
      return false;
    }
    // Cancel any pending dock queue/boarding if picked up on dock; hand off swimming cleanly if in water.
    this.ferry?.cancelQueueOrBoarding?.(actorKey, 'pickup', now);
    const waterSafeLand = this.swim?.releaseForPickup?.(actorKey, now) ?? null;
    const effectiveOrigin = waterSafeLand ?? originPos;
    if (motion && !motion.beginHeld?.(actorKey, now)) {
      this.cancelTimers();
      this.resetGestureState();
      return false;
    }

    this.cancelTimers();
    const charId = worker.character?.id;
    const status = worker.agentStatus ?? worker.status?.kind ?? 'idle';
    const profile = this.personalityStore?.get?.(charId) ?? null;
    const rec = this.reactions?.triggerEvent(actorKey, {
      trigger: 'held',
      profile,
      status,
      verifiedAvailable: worker.verifiedAvailable !== false,
      zone: effectiveOrigin.region ?? null,
      reducedMotion: this.reducedMotion,
      now,
      rng: this.rng,
    });

    this.phase = 'held';
    this.held = {
      actorKey,
      charId,
      status,
      originPos: effectiveOrigin,
      dragStartPos: { x: originPos.x, y: originPos.y },
      pressPos: this.candidate?.pressPos ? { x: this.candidate.pressPos.x, y: this.candidate.pressPos.y } : null,
      anchorOffset,
      startedAt: now,
      reactionId: rec?.reaction?.id ?? 'held',
      effect: rec?.reaction?.effect ?? 'dangle_soft',
      motionIntent: rec?.reaction?.motionIntent ?? 'sway_held_gentle',
    };
    this.candidate = null;
    this.onPickupStarted?.(actorKey);
    this.onStateChange?.('held', actorKey);
    return true;
  }

  // Window-wide passive pointer move handler (supports dragging outside canvas bounds cleanly).
  onWindowMouseMove({ event, stage, motion, now = Date.now() } = {}) {
    if (this.phase === 'arming' && this.candidate) {
      const pos = event?.position;
      if (event?.pressed_button !== undefined && event.pressed_button !== 'left') {
        this.cancelTimers();
        this.resetGestureState();
        return { changed: true, action: 'cancelled-button' };
      }
      if (pos && Math.hypot(pos.x - this.candidate.pressPos.x, pos.y - this.candidate.pressPos.y) >= DRAG_THRESHOLD_PX) {
        const promoted = this.promoteToHeld({ motion, now });
        if (!promoted) return { changed: false, action: 'promote-failed' };
      } else {
        return { changed: false, action: 'arming' };
      }
    }

    if (this.phase !== 'held' || !this.held || !stage || !motion) {
      return { changed: false, action: 'noop' };
    }

    if (event?.pressed_button !== undefined && event.pressed_button !== 'left') {
      return this.releaseDrop({ stage, motion, now, reason: 'button-released' });
    }

    const boundsW = stage.cam?.mapWidth ?? EXPANDED_WORLD_WIDTH;
    const boundsH = stage.cam?.mapHeight ?? EXPANDED_WORLD_HEIGHT;
    const local = event?.local_position;
    const winPos = event?.position;
    let targetX;
    let targetY;
    if (winPos && Number.isFinite(winPos.x) && Number.isFinite(winPos.y) && this.held.pressPos) {
      // Prefer window-space event.position delta (shared identically by on_mouse_down and on_window_mouse_move
      // in Herdr 0.1.18; immune to child-div vs stage-canvas local_position frame-of-reference mismatch).
      const scale = stage.camera?.scale > 0 ? stage.camera.scale : 1;
      const startPos = this.held.dragStartPos ?? this.held.originPos;
      targetX = clamp(Math.round(startPos.x + (winPos.x - this.held.pressPos.x) / scale), 0, boundsW);
      targetY = clamp(Math.round(startPos.y + (winPos.y - this.held.pressPos.y) / scale), 0, boundsH);
    } else if (local && Number.isFinite(local.x) && Number.isFinite(local.y)) {
      const mapPt = stage.screenToMap(local.x, local.y);
      targetX = clamp(Math.round(mapPt.x + (this.held.anchorOffset?.x ?? 0)), 0, boundsW);
      targetY = clamp(Math.round(mapPt.y + (this.held.anchorOffset?.y ?? 0)), 0, boundsH);
    } else {
      return { changed: false, action: 'no-local-pos' };
    }
    const moved = motion.moveHeld?.(this.held.actorKey, targetX, targetY) ?? false;
    return { changed: moved, action: 'drag', x: targetX, y: targetY };
  }

  // Window-wide passive mouse up: drops held actor onto nearest validated safe land (interim 23D).
  releaseDrop({ stage = null, motion = null, now = Date.now(), reason = 'drop' } = {}) {
    if (this.phase === 'arming') {
      const commitWorker = this.candidate?.worker;
      this.cancelTimers();
      this.resetGestureState();
      if (reason === 'drop' && commitWorker) this.onSingleClickCommit?.(commitWorker);
      return { changed: true, action: 'arming-released' };
    }
    if (this.phase !== 'held' || !this.held) {
      return { changed: false, action: 'noop' };
    }

    const { actorKey, charId, status, originPos } = this.held;
    this.held = null;
    this.phase = 'idle';
    this.cancelTimers();

    const actor = motion?.actors?.get(actorKey);
    if (!actor) {
      // Actor was deleted while held -> never resurrect!
      this.reactions?.interruptActor(actorKey, 'actor-removed', now);
      this.onStateChange?.('dropped-missing', actorKey);
      return { changed: true, action: 'actor-removed' };
    }

    const expanded = (stage?.cam?.mapHeight ?? EXPANDED_WORLD_HEIGHT) > MAP_HEIGHT;
    const terrainAtDrop = classifyTerrain(actor.x, actor.y, { expanded });

    // Task 23F: Valid water drop transitions into splash -> swim -> exit (bridge & dock remain land!)
    if (terrainAtDrop.kind === 'water' && terrainAtDrop.swimmable && this.swim) {
      this.reactions?.interruptActor(actorKey, 'water-entry', now);
      const waterRes = this.swim.tryEnterWater({
        actorKey,
        charId,
        status,
        verifiedAvailable: true,
        x: actor.x,
        y: actor.y,
        originPos,
        motion,
        expanded,
        now,
      });
      if (waterRes.entered) {
        this.onStateChange?.('water-dropped', actorKey);
        return { changed: true, action: 'water-dropped', swim: waterRes };
      }
    }

    const resolved = findSafeLandDrop(actor.x, actor.y, originPos, motion.actors, actorKey, { expanded });
    motion.dropHeld?.(actorKey, resolved, now);

    // Clear held reaction & evaluate personality-aware land/zone behavior (favorite/disliked/neutral)
    this.reactions?.interruptActor(actorKey, reason, now);
    const profile = this.personalityStore?.get?.(charId) ?? null;
    const behavior = resolveLandDropBehavior({
      zone: resolved.region,
      island: resolved.island,
      profile,
      status,
      reducedMotion: this.reducedMotion,
      rng: this.rng,
    });
    if (behavior.reactionId) {
      this.reactions?.triggerEvent(actorKey, {
        trigger: behavior.reactionId === 'rest' ? 'environment' : 'drop',
        reactionId: behavior.reactionId,
        profile,
        status,
        verifiedAvailable: true,
        zone: resolved.region ?? null,
        reducedMotion: this.reducedMotion,
        now,
        rng: this.rng,
      });
    }
    this.swim?.recordEnvironmentState?.(actorKey, behavior, now);

    // Personality-based post-drop intra-island move (never crosses water by land walk!)
    if (behavior.shouldMove && status === 'idle' && !this.reducedMotion && motion.requestProximityStep) {
      const nextSpot = findIntraIslandDropMove(
        { x: resolved.x, y: resolved.y },
        {
          island: resolved.island,
          actors: motion.actors,
          selfKey: actorKey,
          away: behavior.disposition === 'leave_disliked',
          expanded,
          rng: this.rng,
        },
      ) ?? findSafeAvoidDestination(
        { key: actorKey, x: resolved.x, y: resolved.y, facing: actor.facing },
        { x: resolved.x + (behavior.disposition === 'leave_disliked' ? 12 : -12), y: resolved.y },
        motion.actors,
      );
      if (nextSpot) {
        motion.requestProximityStep(actorKey, nextSpot, { purpose: 'post-drop-move', now });
      }
    }

    this.onStateChange?.('dropped', actorKey);
    return { changed: true, action: 'dropped', resolved, behavior };
  }

  // Cancel active hold/gesture safely (Escape, blur, Space/view switch, toggle-off, Blocked/Error, removal).
  cancelAll(reason = 'cancelled', { motion = null, now = Date.now() } = {}) {
    this.cancelTimers();
    this.candidate = null;
    if (!this.held) {
      this.phase = 'idle';
      return { cancelled: false };
    }
    const { actorKey, originPos } = this.held;
    this.held = null;
    this.phase = 'idle';

    const actor = motion?.actors?.get(actorKey);
    let resolved = null;
    if (actor) {
      resolved = findSafeLandDrop(originPos.x, originPos.y, originPos, motion.actors, actorKey);
      motion.dropHeld?.(actorKey, resolved, now);
    }
    this.reactions?.interruptActor(actorKey, reason, now);
    this.onStateChange?.('cancelled', actorKey);
    return { cancelled: true, actorKey, reason, resolved };
  }

  // Reconcile live Space/workers/status/window-active changes (never resurrects deleted actors).
  sync({ spaceId, workers, motion, windowActive = true, now = Date.now() } = {}) {
    if (this.space !== spaceId) {
      this.space = spaceId;
      this.cancelAll('space-switch', { motion, now });
      return;
    }
    if (!windowActive && (this.held || this.phase === 'arming')) {
      this.cancelAll('window-blur', { motion, now });
      return;
    }
    if (this.held) {
      const worker = workers?.get?.(this.held.actorKey);
      if (!worker) {
        this.cancelAll('actor-removed', { motion, now });
        return;
      }
      const status = worker.agentStatus ?? worker.status?.kind ?? 'unknown';
      if (status === 'blocked' || status === 'error' || status === 'unknown' || worker.verifiedAvailable === false) {
        this.cancelAll('status-' + status, { motion, now });
        return;
      }
      this.held.status = status;
      this.held.charId = worker.character?.id ?? this.held.charId;
    }
  }

  cancelPendingClickOnly() {
    if (this.phase === 'first_down' || this.phase === 'awaiting_second') {
      this.cancelTimers();
      this.resetGestureState();
    }
  }

  resetGestureState() {
    this.phase = 'idle';
    this.candidate = null;
  }

  // Presentation-only visual lift, sway/shake offset, and VFX cue for the currently held actor.
  sampleFor(actorKey, now = Date.now()) {
    if (!this.held || this.held.actorKey !== actorKey) return null;
    const elapsed = Math.max(0, now - this.held.startedAt);
    let offsetX = 0;
    if (!this.reducedMotion) {
      if (this.held.motionIntent === 'sway_held_fast' || this.held.motionIntent === 'shake_held') {
        offsetX = Math.round(Math.sin(elapsed / 55) * 4);
      } else if (this.held.motionIntent === 'sway_held_gentle') {
        offsetX = Math.round(Math.sin(elapsed / 120) * 2);
      }
    }
    return {
      held: true,
      liftY: -PICKUP_LIFT_PX,
      offsetX,
      reactionId: this.held.reactionId,
      effect: this.held.effect,
      elapsed,
    };
  }

  nextFrameDelay() {
    if (this.held && !this.reducedMotion) return PICKUP_FRAME_MS;
    return null;
  }

  close(motion = null, now = Date.now()) {
    this.cancelAll('close', { motion, now });
    this.space = null;
  }
}

// Project crisp pixel-art struggle/pout/dangle VFX around a lifted actor (<= 10 pixel rects).
export function projectHeldPixels(sample, pos, spriteSize) {
  if (!sample || !sample.held || !pos || !pos.visible) return [];
  const scale = Math.max(0.5, spriteSize / 62);
  const pulse = Math.floor((sample.elapsed ?? 0) / 140) % 2;
  const baseX = pos.screenX + (sample.offsetX ?? 0);
  const baseY = Math.round(pos.screenY - spriteSize + (sample.liftY ?? -PICKUP_LIFT_PX));
  const px = (ox, oy, w, h, color, opacity = 0.92) => ({
    x: Math.round(baseX + ox * scale),
    y: Math.round(baseY + oy * scale),
    w: Math.max(2, Math.round(w * scale)),
    h: Math.max(2, Math.round(h * scale)),
    color,
    opacity,
  });

  if (sample.effect === 'flail_lines') {
    return [
      px(-22 - pulse * 2, 18, 4, 2, '#FFE066'),
      px(18 + pulse * 2, 18, 4, 2, '#FFE066'),
      px(-20, 26 + pulse * 2, 3, 2, '#FF9AD0'),
      px(17, 26 - pulse * 2, 3, 2, '#FF9AD0'),
      px(12, 4 + pulse, 3, 4, '#7AD7FF'),
    ];
  }
  if (sample.effect === 'pout_puff') {
    return [
      px(-11, 20, 4, 2, '#FF8AC8', 0.88),
      px(7, 20, 4, 2, '#FF8AC8', 0.88),
      px(-16 - pulse, 6, 4, 3, '#FFB74D'),
      px(-12, 3, 3, 2, '#FFE066'),
    ];
  }
  if (sample.effect === 'sweat_drop') {
    return [
      px(13, 6 + pulse * 2, 3, 5, '#7AD7FF'),
      px(14, 4 + pulse * 2, 2, 2, '#E0F7FF'),
      px(-14, 16, 3, 2, '#FF8AC8', 0.82),
      px(11, 16, 3, 2, '#FF8AC8', 0.82),
    ];
  }
  return [
    px(-8, 2 + pulse, 2, 2, '#E8DCFF', 0.85),
    px(7, 0 - pulse, 2, 2, '#FFE0F0', 0.85),
  ];
}

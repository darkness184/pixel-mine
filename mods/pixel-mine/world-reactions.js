// Shared Phase 23 character reaction catalog, context-aware eligibility, weighted event selection,
// optional dedicated asset fallback resolution, and bounded per-Space/per-actor transient state.
// Pure selection and state logic: never mutates native agent status, never adds per-character timers.

export const INTERACTION_TRIGGERS = Object.freeze([
  'proximity',
  'held',
  'drop',
  'water',
  'environment',
  'boat',
  'status',
]);

export const AGENT_STATUS_KINDS = Object.freeze([
  'idle',
  'working',
  'blocked',
  'error',
  'done',
  'unknown',
]);

const INTENSITY_MULTIPLIER = Object.freeze({
  low: 0.75,
  medium: 1.0,
  high: 1.35,
});

// Shared reaction catalog covering all approved Phase 23 reaction IDs.
// `wired` honestly tracks which triggers have live runtime controllers attached (updated in 23C–23G).
export const REACTION_CATALOG = Object.freeze({
  shy_blush: Object.freeze({
    id: 'shy_blush',
    trigger: 'proximity',
    eligibility: Object.freeze(['idle', 'working', 'blocked', 'error', 'done']),
    displacing: false,
    priority: 20,
    durationMs: 1400,
    cooldownMs: 3200,
    baseWeight: 32,
    traitWeights: Object.freeze({ shy: 2.2, timid: 1.7, calm: 0.9, playful: 0.8, curious: 0.9, grumpy: 0.6 }),
    motionIntent: 'none',
    effect: 'blush_spark',
    dedicatedAsset: Object.freeze({ sheet: 'interact.png', group: 'shy_refuse', row: 1 }),
    fallbackPose: Object.freeze({ sheet: 'atlas.png', animation: 'idle', frame: 0 }),
    reducedMotionFallback: Object.freeze({ effect: 'blush_static', motionIntent: 'none' }),
    wired: false, // Wired in 23C
  }),
  avoid: Object.freeze({
    id: 'avoid',
    trigger: 'proximity',
    eligibility: Object.freeze(['idle']),
    displacing: true,
    priority: 25,
    durationMs: 1600,
    cooldownMs: 3800,
    baseWeight: 28,
    traitWeights: Object.freeze({ shy: 1.9, timid: 2.3, grumpy: 1.5, calm: 0.8, curious: 0.6, playful: 0.7 }),
    motionIntent: 'step_away',
    effect: 'sweat_drop',
    dedicatedAsset: Object.freeze({ sheet: 'interact.png', group: 'shy_refuse', row: 1 }),
    fallbackPose: Object.freeze({ sheet: 'walk.png', animation: 'walk', frame: 0 }),
    reducedMotionFallback: Object.freeze({ effect: 'sweat_static', motionIntent: 'none' }),
    wired: false, // Wired in 23C
  }),
  startled: Object.freeze({
    id: 'startled',
    trigger: 'proximity',
    eligibility: Object.freeze(['idle', 'working', 'blocked', 'error', 'done']),
    displacing: false,
    priority: 30,
    durationMs: 1000,
    cooldownMs: 3400,
    baseWeight: 24,
    traitWeights: Object.freeze({ timid: 2.2, shy: 1.6, grumpy: 1.3, curious: 1.0, calm: 0.6, playful: 0.8 }),
    motionIntent: 'hop_in_place',
    effect: 'exclaim_spark',
    dedicatedAsset: Object.freeze({ sheet: 'interact.png', group: 'shy_refuse', row: 1 }),
    fallbackPose: Object.freeze({ sheet: 'atlas.png', animation: 'blocked', frame: 0 }),
    reducedMotionFallback: Object.freeze({ effect: 'exclaim_static', motionIntent: 'none' }),
    wired: false, // Wired in 23C
  }),
  hide: Object.freeze({
    id: 'hide',
    trigger: 'proximity',
    eligibility: Object.freeze(['idle']),
    displacing: true,
    priority: 26,
    durationMs: 2000,
    cooldownMs: 4500,
    baseWeight: 22,
    traitWeights: Object.freeze({ timid: 2.4, shy: 2.0, calm: 0.7, grumpy: 0.8, curious: 0.5, playful: 0.6 }),
    motionIntent: 'tuck_hide',
    effect: 'leaf_puff',
    dedicatedAsset: Object.freeze({ sheet: 'interact.png', group: 'shy_refuse', row: 1 }),
    fallbackPose: Object.freeze({ sheet: 'atlas.png', animation: 'idle', frame: 2 }),
    reducedMotionFallback: Object.freeze({ effect: 'blush_static', motionIntent: 'none' }),
    wired: false, // Wired in 23C
  }),
  curious: Object.freeze({
    id: 'curious',
    trigger: 'proximity',
    eligibility: Object.freeze(['idle', 'working']),
    displacing: false,
    priority: 15,
    durationMs: 1400,
    cooldownMs: 3500,
    baseWeight: 12,
    traitWeights: Object.freeze({ curious: 2.2, playful: 1.6, calm: 1.1, shy: 0.4, timid: 0.3, grumpy: 0.3 }),
    motionIntent: 'none',
    effect: 'question_spark',
    dedicatedAsset: null,
    fallbackPose: Object.freeze({ sheet: 'atlas.png', animation: 'idle', frame: 1 }),
    reducedMotionFallback: Object.freeze({ effect: 'question_static', motionIntent: 'none' }),
    wired: false, // Wired in 23C
  }),
  struggle: Object.freeze({
    id: 'struggle',
    trigger: 'held',
    eligibility: Object.freeze(['idle', 'working']),
    displacing: true,
    priority: 60,
    durationMs: 2400,
    cooldownMs: 0,
    baseWeight: 32,
    traitWeights: Object.freeze({ grumpy: 2.2, timid: 1.8, playful: 1.4, shy: 1.2, curious: 1.0, calm: 0.5 }),
    motionIntent: 'sway_held_fast',
    effect: 'flail_lines',
    dedicatedAsset: Object.freeze({ sheet: 'interact.png', group: 'held_struggle', row: 0 }),
    fallbackPose: Object.freeze({ sheet: 'atlas.png', animation: 'blocked', frame: 1 }),
    reducedMotionFallback: Object.freeze({ effect: 'flail_static', motionIntent: 'none' }),
    wired: false, // Wired in 23D
  }),
  held: Object.freeze({
    id: 'held',
    trigger: 'held',
    eligibility: Object.freeze(['idle', 'working']),
    displacing: true,
    priority: 55,
    durationMs: 2400,
    cooldownMs: 0,
    baseWeight: 24,
    traitWeights: Object.freeze({ calm: 2.2, curious: 1.6, playful: 1.2, shy: 1.0, timid: 0.8, grumpy: 0.6 }),
    motionIntent: 'sway_held_gentle',
    effect: 'dangle_soft',
    dedicatedAsset: Object.freeze({ sheet: 'interact.png', group: 'held_struggle', row: 0 }),
    fallbackPose: Object.freeze({ sheet: 'atlas.png', animation: 'idle', frame: 0 }),
    reducedMotionFallback: Object.freeze({ effect: 'none', motionIntent: 'none' }),
    wired: false, // Wired in 23D
  }),
  pout: Object.freeze({
    id: 'pout',
    trigger: 'held',
    eligibility: Object.freeze(['idle', 'working']),
    displacing: true,
    priority: 56,
    durationMs: 2200,
    cooldownMs: 0,
    baseWeight: 22,
    traitWeights: Object.freeze({ grumpy: 2.4, shy: 1.5, playful: 1.1, timid: 1.0, curious: 0.7, calm: 0.6 }),
    motionIntent: 'sway_held_gentle',
    effect: 'pout_puff',
    dedicatedAsset: Object.freeze({ sheet: 'interact.png', group: 'shy_refuse', row: 1 }),
    fallbackPose: Object.freeze({ sheet: 'atlas.png', animation: 'blocked', frame: 0 }),
    reducedMotionFallback: Object.freeze({ effect: 'pout_static', motionIntent: 'none' }),
    wired: false, // Wired in 23D
  }),
  head_shake: Object.freeze({
    id: 'head_shake',
    trigger: 'held',
    eligibility: Object.freeze(['idle', 'working']),
    displacing: true,
    priority: 57,
    durationMs: 1800,
    cooldownMs: 0,
    baseWeight: 20,
    traitWeights: Object.freeze({ shy: 2.0, timid: 1.9, grumpy: 1.5, calm: 0.8, curious: 0.7, playful: 0.6 }),
    motionIntent: 'shake_held',
    effect: 'sweat_drop',
    dedicatedAsset: Object.freeze({ sheet: 'interact.png', group: 'shy_refuse', row: 1 }),
    fallbackPose: Object.freeze({ sheet: 'atlas.png', animation: 'blocked', frame: 2 }),
    reducedMotionFallback: Object.freeze({ effect: 'sweat_static', motionIntent: 'none' }),
    wired: false, // Wired in 23D
  }),
  landing: Object.freeze({
    id: 'landing',
    trigger: 'drop',
    eligibility: Object.freeze(['idle', 'working']),
    displacing: false,
    priority: 45,
    durationMs: 700,
    cooldownMs: 400,
    baseWeight: 30,
    traitWeights: Object.freeze({ calm: 1.4, shy: 1.2, timid: 1.2, curious: 1.1, playful: 1.0, grumpy: 1.1 }),
    motionIntent: 'settle_land',
    effect: 'dust_puff',
    dedicatedAsset: null,
    fallbackPose: Object.freeze({ sheet: 'atlas.png', animation: 'idle', frame: 0 }),
    reducedMotionFallback: Object.freeze({ effect: 'none', motionIntent: 'none' }),
    wired: false, // Wired in 23D
  }),
  happy: Object.freeze({
    id: 'happy',
    trigger: 'drop',
    eligibility: Object.freeze(['idle', 'working', 'done']),
    displacing: false,
    priority: 46,
    durationMs: 1400,
    cooldownMs: 1200,
    baseWeight: 22,
    traitWeights: Object.freeze({ playful: 2.1, curious: 1.6, calm: 1.2, shy: 0.9, timid: 0.7, grumpy: 0.5 }),
    motionIntent: 'hop_in_place',
    effect: 'sparkle_burst',
    dedicatedAsset: null,
    fallbackPose: Object.freeze({ sheet: 'atlas.png', animation: 'happy', frame: 0 }),
    reducedMotionFallback: Object.freeze({ effect: 'sparkle_static', motionIntent: 'none' }),
    wired: false, // Wired in 23D
  }),
  splash: Object.freeze({
    id: 'splash',
    trigger: 'water',
    eligibility: Object.freeze(['idle', 'working']),
    displacing: false,
    priority: 70,
    durationMs: 750,
    cooldownMs: 300,
    baseWeight: 30,
    traitWeights: Object.freeze({ playful: 1.8, curious: 1.4, calm: 1.1, shy: 1.0, timid: 1.0, grumpy: 1.0 }),
    motionIntent: 'water_entry',
    effect: 'water_splash',
    dedicatedAsset: Object.freeze({ sheet: 'interact.png', group: 'swim', row: 2 }),
    fallbackPose: Object.freeze({ sheet: 'atlas.png', animation: 'happy', frame: 1 }),
    reducedMotionFallback: Object.freeze({ effect: 'water_ring_static', motionIntent: 'none' }),
    wired: false, // Wired in 23F
  }),
  swimming: Object.freeze({
    id: 'swimming',
    trigger: 'water',
    eligibility: Object.freeze(['idle', 'working']),
    displacing: true,
    priority: 65,
    durationMs: 4500,
    cooldownMs: 0,
    baseWeight: 28,
    traitWeights: Object.freeze({ playful: 1.8, calm: 1.5, curious: 1.4, shy: 0.8, grumpy: 0.7, timid: 0.5 }),
    motionIntent: 'swim_bob',
    effect: 'water_ripple',
    dedicatedAsset: Object.freeze({ sheet: 'interact.png', group: 'swim', row: 2 }),
    fallbackPose: Object.freeze({ sheet: 'atlas.png', animation: 'idle', frame: 0 }),
    reducedMotionFallback: Object.freeze({ effect: 'water_ring_static', motionIntent: 'none' }),
    wired: false, // Wired in 23F
  }),
  panic: Object.freeze({
    id: 'panic',
    trigger: 'water',
    eligibility: Object.freeze(['idle', 'working']),
    displacing: true,
    priority: 72,
    durationMs: 2600,
    cooldownMs: 0,
    baseWeight: 24,
    traitWeights: Object.freeze({ timid: 2.4, shy: 1.7, grumpy: 1.4, curious: 0.7, calm: 0.5, playful: 0.4 }),
    motionIntent: 'swim_return_fast',
    effect: 'water_panic_splash',
    dedicatedAsset: Object.freeze({ sheet: 'interact.png', group: 'swim', row: 2 }),
    fallbackPose: Object.freeze({ sheet: 'atlas.png', animation: 'blocked', frame: 0 }),
    reducedMotionFallback: Object.freeze({ effect: 'water_ring_static', motionIntent: 'none' }),
    wired: false, // Wired in 23F
  }),
  rest: Object.freeze({
    id: 'rest',
    trigger: 'environment',
    eligibility: Object.freeze(['idle']),
    displacing: false,
    priority: 18,
    durationMs: 4000,
    cooldownMs: 5000,
    baseWeight: 26,
    traitWeights: Object.freeze({ calm: 2.1, shy: 1.6, timid: 1.5, grumpy: 1.2, curious: 0.9, playful: 0.8 }),
    motionIntent: 'sit_rest',
    effect: 'calm_note',
    dedicatedAsset: Object.freeze({ sheet: 'interact.png', group: 'sit_rest', row: 3 }),
    fallbackPose: Object.freeze({ sheet: 'atlas.png', animation: 'idle', frame: 0 }),
    reducedMotionFallback: Object.freeze({ effect: 'none', motionIntent: 'none' }),
    wired: false, // Wired in 23F
  }),
  boat_riding: Object.freeze({
    id: 'boat_riding',
    trigger: 'boat',
    eligibility: Object.freeze(['idle']),
    displacing: true,
    priority: 62,
    durationMs: 6000,
    cooldownMs: 0,
    baseWeight: 30,
    traitWeights: Object.freeze({ curious: 1.7, playful: 1.5, calm: 1.4, shy: 1.1, timid: 0.8, grumpy: 0.7 }),
    motionIntent: 'boat_seat',
    effect: 'boat_wake',
    dedicatedAsset: Object.freeze({ sheet: 'interact.png', group: 'sit_rest', row: 3 }),
    fallbackPose: Object.freeze({ sheet: 'atlas.png', animation: 'idle', frame: 0 }),
    reducedMotionFallback: Object.freeze({ effect: 'none', motionIntent: 'none' }),
    wired: false, // Wired in 23G
  }),
});

export const REACTION_IDS = Object.freeze(Object.keys(REACTION_CATALOG));

export function normalizeAgentStatus(status) {
  const s = typeof status === 'string' ? status.toLowerCase() : '';
  return AGENT_STATUS_KINDS.includes(s) ? s : 'unknown';
}

// Pure context-aware eligibility evaluation (never mutates reported status).
export function evaluateInteractionEligibility({
  status = 'unknown',
  verifiedAvailable = false,
  enabled = true,
  reducedMotion = false,
} = {}) {
  const kind = normalizeAgentStatus(status);
  if (!enabled || !verifiedAvailable || kind === 'unknown') {
    return Object.freeze({
      status: kind,
      canReact: false,
      canDisplace: false,
      canPickup: false,
      canSwim: false,
      canBoardBoat: false,
      warningPriority: kind === 'blocked' || kind === 'error',
      reducedMotion: !!reducedMotion,
    });
  }

  if (kind === 'blocked' || kind === 'error') {
    return Object.freeze({
      status: kind,
      canReact: true, // Non-displacing visual reactions only; warning always takes priority
      canDisplace: false,
      canPickup: false,
      canSwim: false,
      canBoardBoat: false,
      warningPriority: true,
      reducedMotion: !!reducedMotion,
    });
  }

  if (kind === 'working') {
    return Object.freeze({
      status: kind,
      canReact: true,
      canDisplace: false,
      canPickup: true,
      canSwim: true, // Only if explicitly dropped into water
      canBoardBoat: false,
      warningPriority: false,
      reducedMotion: !!reducedMotion,
    });
  }

  if (kind === 'done') {
    return Object.freeze({
      status: kind,
      canReact: true,
      canDisplace: false,
      canPickup: false,
      canSwim: false,
      canBoardBoat: false,
      warningPriority: false,
      reducedMotion: !!reducedMotion,
    });
  }

  // Idle & verified available: full interaction scope
  return Object.freeze({
    status: 'idle',
    canReact: true,
    canDisplace: !reducedMotion,
    canPickup: true,
    canSwim: true,
    canBoardBoat: !reducedMotion,
    warningPriority: false,
    reducedMotion: !!reducedMotion,
  });
}

// Resolve whether an actor can use a dedicated optional interact sprite group or falls back safely.
export function resolveReactionAsset(descriptor, capabilities = null) {
  if (!descriptor) return null;
  const ded = descriptor.dedicatedAsset;
  const supportedGroups = capabilities?.interactGroups;
  const hasDedicated = !!(
    ded &&
    capabilities?.interactSheet &&
    (supportedGroups instanceof Set
      ? supportedGroups.has(ded.group)
      : Array.isArray(supportedGroups) && supportedGroups.includes(ded.group))
  );
  if (hasDedicated) {
    return Object.freeze({
      mode: 'dedicated',
      sheet: ded.sheet,
      group: ded.group,
      row: ded.row,
    });
  }
  const fb = descriptor.fallbackPose ?? { sheet: 'atlas.png', animation: 'idle', frame: 0 };
  return Object.freeze({
    mode: 'fallback',
    sheet: fb.sheet,
    animation: fb.animation,
    frame: fb.frame,
  });
}

function safeUnit(rng) {
  if (typeof rng !== 'function') return Math.random();
  const n = Number(rng());
  if (!Number.isFinite(n) || n <= 0) return 0;
  if (n >= 1) return 0.999999999999;
  return n;
}

function waterWeightModifier(reactionId, waterPref) {
  if (reactionId === 'panic') {
    if (waterPref === 'fearful') return 3.2;
    if (waterPref === 'shy') return 1.8;
    if (waterPref === 'neutral') return 0.7;
    if (waterPref === 'lover') return 0.15;
  }
  if (reactionId === 'swimming') {
    if (waterPref === 'lover') return 2.8;
    if (waterPref === 'neutral') return 1.3;
    if (waterPref === 'shy') return 0.65;
    if (waterPref === 'fearful') return 0.25;
  }
  return 1.0;
}

function zoneWeightModifier(reactionId, zone, profile) {
  if (!zone || !profile) return 1.0;
  const isFav = Array.isArray(profile.favoriteZones) && profile.favoriteZones.includes(zone);
  const isDisliked = Array.isArray(profile.dislikedZones) && profile.dislikedZones.includes(zone);
  if (isFav && (reactionId === 'happy' || reactionId === 'rest' || reactionId === 'curious')) return 1.65;
  if (isDisliked && (reactionId === 'avoid' || reactionId === 'pout' || reactionId === 'hide' || reactionId === 'startled')) return 1.5;
  return 1.0;
}

// Event-based weighted reaction selection (call ONCE per event, never per render frame).
export function selectReaction({
  trigger,
  profile,
  status = 'idle',
  verifiedAvailable = true,
  zone = null,
  capabilities = null,
  enabled = true,
  reducedMotion = false,
  cooldownUntilById = null,
  now = 0,
  rng = Math.random,
} = {}) {
  const elig = evaluateInteractionEligibility({ status, verifiedAvailable, enabled, reducedMotion });
  if (!elig.canReact) return null;
  if (trigger === 'held' && !elig.canPickup) return null;
  if (trigger === 'water' && !elig.canSwim) return null;
  if (trigger === 'boat' && !elig.canBoardBoat) return null;

  const trait = profile?.trait ?? 'shy';
  const waterPref = profile?.waterPreference ?? 'neutral';
  const intensity = profile?.reactionIntensity ?? 'medium';
  const intensityMult = INTENSITY_MULTIPLIER[intensity] ?? 1.0;

  const candidates = [];
  let totalWeight = 0;
  for (const desc of Object.values(REACTION_CATALOG)) {
    if (desc.trigger !== trigger) continue;
    if (!desc.eligibility.includes(elig.status)) continue;
    if (elig.warningPriority && desc.displacing) continue;
    if (elig.status === 'working' && trigger === 'proximity' && desc.displacing) continue;
    if (cooldownUntilById && (cooldownUntilById.get(desc.id) ?? 0) > now) continue;

    const traitMult = desc.traitWeights?.[trait] ?? 1.0;
    const wMod = trigger === 'water' ? waterWeightModifier(desc.id, waterPref) : 1.0;
    const zMod = zoneWeightModifier(desc.id, zone, profile);
    const weight = Math.max(0.01, desc.baseWeight * traitMult * wMod * zMod * intensityMult);
    candidates.push({ desc, weight });
    totalWeight += weight;
  }

  if (candidates.length === 0 || totalWeight <= 0) return null;

  const roll = safeUnit(rng) * totalWeight;
  let acc = 0;
  let chosen = candidates[candidates.length - 1].desc;
  for (const item of candidates) {
    acc += item.weight;
    if (roll < acc) {
      chosen = item.desc;
      break;
    }
  }

  const asset = resolveReactionAsset(chosen, capabilities);
  const useReduced = !!reducedMotion && !!chosen.reducedMotionFallback;
  return Object.freeze({
    id: chosen.id,
    trigger: chosen.trigger,
    priority: chosen.priority,
    displacing: useReduced ? false : chosen.displacing,
    durationMs: Math.round(chosen.durationMs * (intensity === 'high' ? 1.1 : (intensity === 'low' ? 0.85 : 1.0))),
    cooldownMs: chosen.cooldownMs,
    motionIntent: useReduced ? chosen.reducedMotionFallback.motionIntent : chosen.motionIntent,
    effect: useReduced ? chosen.reducedMotionFallback.effect : chosen.effect,
    asset,
    warningPriority: elig.warningPriority,
    wired: chosen.wired,
  });
}

// Bounded per-Space, per-actor transient interaction state manager.
// Same character definition ID on different agents or Spaces NEVER shares transient state.
export class WorldReactionState {
  constructor({ enabled = true, reducedMotion = false } = {}) {
    this.enabled = !!enabled;
    this.reducedMotion = !!reducedMotion;
    this.space = null;
    this.active = new Map(); // actorKey -> { reaction, startedAt, until, mode }
    this.cooldowns = new Map(); // actorKey -> Map(reactionId -> untilMs)
  }

  setEnabled(enabled, now = 0) {
    const next = !!enabled;
    if (this.enabled === next) return [];
    this.enabled = next;
    if (!next) return this.settleAll('disabled', now);
    return [];
  }

  setReducedMotion(reducedMotion, now = 0) {
    const next = !!reducedMotion;
    if (this.reducedMotion === next) return [];
    this.reducedMotion = next;
    if (next) return this.settleAll('reduced-motion', now);
    return [];
  }

  onSpaceSwitch(spaceId, now = 0) {
    if (this.space === spaceId) return [];
    const settled = this.settleAll('space-switch', now);
    this.cooldowns.clear();
    this.space = spaceId;
    return settled;
  }

  syncActors(spaceId, liveKeys, now = 0) {
    const settled = [];
    if (this.space !== spaceId) {
      settled.push(...this.onSpaceSwitch(spaceId, now));
    }
    const live = liveKeys instanceof Set ? liveKeys : new Set(liveKeys);
    for (const key of [...this.active.keys()]) {
      if (!live.has(key)) {
        settled.push(this.interruptActor(key, 'actor-removed', now));
      }
    }
    for (const key of [...this.cooldowns.keys()]) {
      if (!live.has(key)) this.cooldowns.delete(key);
    }
    return settled.filter(Boolean);
  }

  // Trigger a single event-driven reaction for an actor (never called per render frame).
  triggerEvent(actorKey, context) {
    if (!this.enabled || !actorKey) return null;
    const now = context?.now ?? 0;
    const current = this.active.get(actorKey);
    const cdMap = this.cooldowns.get(actorKey) ?? null;

    const selected = selectReaction({
      ...context,
      enabled: this.enabled,
      reducedMotion: this.reducedMotion || context?.reducedMotion,
      cooldownUntilById: cdMap,
      now,
    });
    if (!selected) return null;
    if (current && current.until > now && current.reaction.priority > selected.priority) {
      return null;
    }

    const record = Object.freeze({
      actorKey,
      space: this.space,
      reaction: selected,
      startedAt: now,
      until: now + selected.durationMs,
    });
    this.active.set(actorKey, record);

    if (selected.cooldownMs > 0) {
      let map = this.cooldowns.get(actorKey);
      if (!map) {
        map = new Map();
        this.cooldowns.set(actorKey, map);
      }
      map.set(selected.id, now + selected.durationMs + selected.cooldownMs);
    }
    return record;
  }

  stateFor(actorKey, now = Date.now()) {
    const rec = this.active.get(actorKey);
    if (!rec) return null;
    if (now >= rec.until) {
      this.active.delete(actorKey);
      return null;
    }
    return rec;
  }

  // Deterministic interruption & recovery interface (used on Blocked/Error, removal, disable, Escape, Space switch).
  interruptActor(actorKey, reason = 'interrupted', now = 0) {
    const rec = this.active.get(actorKey);
    if (!rec) return null;
    this.active.delete(actorKey);
    const trigger = rec.reaction.trigger;
    let recovery = 'settle_in_place';
    if (trigger === 'water') recovery = 'return_to_safe_land';
    else if (trigger === 'boat') recovery = 'disembark_safe';
    else if (trigger === 'held') recovery = 'drop_or_restore_safe';
    return Object.freeze({
      actorKey,
      reason,
      at: now,
      previousReactionId: rec.reaction.id,
      previousTrigger: trigger,
      recovery,
    });
  }

  settleAll(reason = 'settled', now = 0) {
    const recoveries = [];
    for (const key of [...this.active.keys()]) {
      const r = this.interruptActor(key, reason, now);
      if (r) recoveries.push(r);
    }
    return recoveries;
  }

  tick(now) {
    let changed = false;
    for (const [key, rec] of this.active.entries()) {
      if (now >= rec.until) {
        this.active.delete(key);
        changed = true;
      }
    }
    return changed;
  }

  nextFrameDelay(now) {
    let soonest = Infinity;
    for (const rec of this.active.values()) {
      const rem = Math.max(0, rec.until - now);
      if (rem < soonest) soonest = rem;
    }
    return Number.isFinite(soonest) ? soonest : null;
  }

  close(now = 0) {
    this.settleAll('close', now);
    this.cooldowns.clear();
    this.space = null;
  }
}

// InteractionController: decorative greetings, conversations, group celebrations.
// No per-character timers. Driven by existing crew refresh tick (~500ms).
// Deterministic via mulberry32 seeded PRNG. Bounded state. Theme-agnostic.

import { FRAME_COUNT } from './chibi-anim.js';

export const INTERACTION_KEY = 'pixel-mine.interactions.enabled';

const SPEECH_TURN_MS = 500;

const DEFAULT_CONFIG = {
  minIntervalMs: 25000,
  maxIntervalMs: 60000,
  minDurationMs: 1200,
  maxDurationMs: 3000,
  maxConcurrent: 1,
  seed: 0x9e37,
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return function() {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function mulberry32Bounded(n, rng) { return n ? Math.floor(rng() * n) : 0; }

// Per-character personality (reuse roster id, no new atlases)
export const PERSONALITY = {
  sakura:   { preferredInteraction: 'greeting', reactionStyle: 'flower', effectColor: '#F29AC7', skillEffect: 'petal' },
  thunder:  { preferredInteraction: 'greeting', reactionStyle: 'zap',    effectColor: '#38BDF8', skillEffect: 'lightning' },
  golden:   { preferredInteraction: 'conversation', reactionStyle: 'spark', effectColor: '#FFCF9F', skillEffect: 'sparkle' },
  amber:    { preferredInteraction: 'conversation', reactionStyle: 'sword', effectColor: '#FFBE73', skillEffect: 'glint' },
  lavender: { preferredInteraction: 'conversation', reactionStyle: 'code',  effectColor: '#B77BEE', skillEffect: 'glyph' },
  'nao-star': { preferredInteraction: 'greeting', reactionStyle: 'star', effectColor: '#FFE593', skillEffect: 'starlight' },
  'luna-moon': { preferredInteraction: 'greeting', reactionStyle: 'moon', effectColor: '#D5C5FF', skillEffect: 'crescent' },
  'prism-hanfu': { preferredInteraction: 'greeting', reactionStyle: 'butterfly', effectColor: '#F472B6', skillEffect: 'prism' },
};

export function personalityFor(id) {
  return PERSONALITY[id] ?? { preferredInteraction: 'greeting', reactionStyle: 'idle', effectColor: '#F5F0FF', skillEffect: 'idle' };
}

// A decoration attached to one card key (animationKey)
function decoration(kind, key, extra, until) {
  return { kind, key, extra, until };
}

export class InteractionController {
  constructor({ enabled = true, reducedMotion = false, seed, minIntervalMs, maxIntervalMs, minDurationMs, maxDurationMs, maxConcurrent, now = 0 } = {}) {
    this.enabled = !!enabled;
    this.reducedMotion = !!reducedMotion;
    this.config = {
      minIntervalMs: minIntervalMs ?? DEFAULT_CONFIG.minIntervalMs,
      maxIntervalMs: maxIntervalMs ?? DEFAULT_CONFIG.maxIntervalMs,
      minDurationMs: minDurationMs ?? DEFAULT_CONFIG.minDurationMs,
      maxDurationMs: maxDurationMs ?? DEFAULT_CONFIG.maxDurationMs,
      maxConcurrent: maxConcurrent ?? DEFAULT_CONFIG.maxConcurrent,
    };
    this.seed = (seed ?? DEFAULT_CONFIG.seed) >>> 0;
    this.rng = mulberry32(this.seed);
    this.time = now;
    this.nextOpportunityAt = this.time + this.nextInterval();
    this.active = null; // { kind, participants:[key], decorations, startedAt, until } | { kind:'celebration', ... } | null
    this.decorations = new Map(); // key -> decoration
    this.cooldowns = new Map(); // key -> until ms (avoid rapid re-picks)
    this.seenDoneAddresses = new Set(); // dedup group celebration per real completion event
    this.previousStatuses = new Map();
  }

  nextInterval() {
    const { minIntervalMs, maxIntervalMs } = this.config;
    const spread = Math.max(0, maxIntervalMs - minIntervalMs);
    return minIntervalMs + mulberry32Bounded(spread, this.rng);
  }

  nextDuration() {
    const { minDurationMs, maxDurationMs } = this.config;
    const spread = Math.max(0, maxDurationMs - minDurationMs);
    return minDurationMs + mulberry32Bounded(spread, this.rng);
  }

  setEnabled(v, now = this.time) {
    const next = !!v;
    if (this.enabled === next) return false;
    this.enabled = next;
    this.time = now;
    if (!next) this.clearActive();
    else {
      this.nextOpportunityAt = this.time + this.nextInterval();
    }
    return true;
  }

  setReducedMotion(v) {
    const next = !!v;
    if (this.reducedMotion === next) return false;
    this.reducedMotion = next;
    if (next) this.clearActive();
    return true;
  }

  shouldRun() {
    return this.enabled && !this.reducedMotion;
  }

  isActive() { return this.active != null; }

  decorationsFor(key) {
    return this.decorations.get(key) ?? null;
  }

  hasDecoration(key) { return this.decorations.has(key); }

  // eligible keys: idle only (real idle, not pomodoro-forced skill)
  static eligible(key, idleSet, cooldowns, time) {
    if (!idleSet.has(key)) return false;
    const until = cooldowns.get(key);
    if (until != null && time < until) return false;
    return true;
  }

  worldDecoration(key, now, happyFrameMs, eligible) {
    const decoration = this.decorations.get(key);
    if (!eligible || !decoration || now >= decoration.until || decoration.extra.lead) return null;
    const elapsed = Math.max(0, now - this.active.startedAt);
    if (decoration.kind === 'conversation') {
      return { ...decoration, speaking: Math.floor(elapsed / SPEECH_TURN_MS) % 2 === decoration.extra.turn };
    }
    if (decoration.kind === 'celebration') {
      const frame = Math.floor(elapsed / happyFrameMs);
      return { ...decoration, frame: frame < FRAME_COUNT ? frame : null };
    }
    return decoration;
  }

  nextWorldFrameDelay(now, happyFrameMs) {
    const active = this.active;
    if (!active || now >= active.until || active.kind === 'greeting') return null;
    const elapsed = Math.max(0, now - active.startedAt);
    if (active.kind === 'conversation') return Math.min(active.until - now, SPEECH_TURN_MS - elapsed % SPEECH_TURN_MS);
    if (active.participants.every(key => key === active.lead)) return null;
    return Math.min(active.until - now,
      elapsed < FRAME_COUNT * happyFrameMs ? happyFrameMs - elapsed % happyFrameMs : Infinity);
  }

  observeCompletions(statuses) {
    const events = [];
    for (const [key, status] of statuses) {
      const previous = this.previousStatuses.get(key);
      if (status !== 'done') this.seenDoneAddresses.delete(key);
      else if (previous !== undefined && previous !== 'done') events.push(key);
    }
    for (const key of this.previousStatuses.keys()) {
      if (!statuses.has(key)) this.seenDoneAddresses.delete(key);
    }
    this.previousStatuses = statuses;
    return events;
  }

  tick({ idleKeys, allKeys, statuses, roster, now, visible = true, pomodoroActive = false }) {
    if (now != null) this.time = now;
    let changed = false;

    if (!this.shouldRun() || !visible || pomodoroActive) {
      if (!this.active) return false;
      this.onSpaceSwitch(this.time);
      return true;
    }
    if (this.active && this.time >= this.active.until) {
      this.onSpaceSwitch(this.time);
      changed = true;
    }
    for (const key of this.active?.participants ?? []) {
      const eligible = key === this.active?.lead ? !statuses || statuses.get(key) === 'done' : idleKeys.has(key);
      if ((!allKeys.has(key) || !eligible) && this.cancelForKey(key)) changed = true;
    }
    for (const key of this.cooldowns.keys()) {
      if (!allKeys.has(key)) this.cooldowns.delete(key);
    }

    if (!this.active && this.time >= this.nextOpportunityAt) {
      const eligibles = [...idleKeys].filter(key => InteractionController.eligible(key, idleKeys, this.cooldowns, this.time));
      if (eligibles.length < 2) {
        this.nextOpportunityAt = this.time + this.nextInterval();
      } else {
        const a = eligibles.splice(mulberry32Bounded(eligibles.length, this.rng), 1)[0];
        const b = eligibles[mulberry32Bounded(eligibles.length, this.rng)];
        this.startInteraction(this.pickPairKind(roster?.get(a)), [a, b], this.nextDuration());
        changed = true;
      }
    }
    return changed;
  }

  pickPairKind(character) {
    const preferred = personalityFor(character).preferredInteraction;
    return this.rng() < 0.62 ? preferred : this.rng() < 0.5 ? 'greeting' : 'conversation';
  }

  startInteraction(kind, participantKeys, durationMs) {
    if (!this.shouldRun() || this.active || participantKeys.length !== 2 ||
        participantKeys[0] === participantKeys[1]) return null;
    const until = this.time + durationMs;
    const participants = [...participantKeys];
    this.active = { kind, participants, startedAt: this.time, until };
    for (const [turn, k] of participants.entries()) {
      const extra = kind === 'greeting' ? { effect: 'heart' } : { effect: 'speech', bubble: '…', turn };
      this.decorations.set(k, decoration(kind, k, extra, until));
      this.cooldowns.set(k, until + 4000 + mulberry32Bounded(4000, this.rng));
    }
    return this.active;
  }

  onAgentDone({ address, doneAddresses, idleKeys, allKeys, now = this.time }) {
    if (!this.shouldRun() || !address || this.seenDoneAddresses.has(address)) return false;
    const lead = doneAddresses?.get(address) ?? [...allKeys].find(key => key === address || key.endsWith(`.${address}`));
    if (lead === undefined || !allKeys.has(lead)) return false;
    this.seenDoneAddresses.add(address);
    this.clearActive();
    this.time = now;
    const idlePool = [...idleKeys].filter(key => key !== lead && allKeys.has(key));
    for (let i = idlePool.length - 1; i > 0; i--) {
      const j = mulberry32Bounded(i + 1, this.rng);
      [idlePool[i], idlePool[j]] = [idlePool[j], idlePool[i]];
    }
    const participants = [lead, ...idlePool.slice(0, 3)];
    const until = now + 1100 + mulberry32Bounded(1400, this.rng);
    this.active = { kind: 'celebration', participants, startedAt: now, until, lead };
    for (const key of participants) {
      this.decorations.set(key, decoration('celebration', key, { effect: 'aura', lead: key === lead }, until));
      this.cooldowns.set(key, until + 7000);
    }
    return true;
  }

  clearActive() {
    if (this.active) {
      for (const k of this.active.participants) this.decorations.delete(k);
      this.active = null;
    }
  }

  // Inform controller that an agent's status changed away from idle (cancel decorative effect for that key only)
  cancelForKey(key) {
    if (!key) return false;
    let changed = false;
    if (this.decorations.has(key)) { this.decorations.delete(key); changed = true; }
    if (this.active && this.active.participants.includes(key)) {
      // Remove that participant; if greeting/conversation loses a member, clear whole active
      const remaining = this.active.participants.filter(k => k !== key);
      if (remaining.length < (this.active.kind === 'celebration' ? 1 : 2)) {
        this.clearActive();
        changed = true;
      } else {
        this.active.participants = remaining;
        changed = true;
      }
      this.nextOpportunityAt = this.time + this.nextInterval();
    }
    return changed;
  }

  onSpaceSwitch(now = this.time) {
    this.time = now;
    this.clearActive();
    this.nextOpportunityAt = this.time + this.nextInterval();
  }

  onThemeSwitch() {
    // interactions are theme-agnostic; nothing to clear
  }

  reset() {
    this.active = null;
    this.decorations.clear();
    this.cooldowns.clear();
    this.seenDoneAddresses.clear();
    this.previousStatuses.clear();
    this.time = 0;
    this.nextOpportunityAt = this.nextInterval();
    this.rng = mulberry32(this.seed);
  }

  snapshot() {
    return {
      enabled: this.enabled, reducedMotion: this.reducedMotion, time: this.time,
      active: this.active ? { ...this.active } : null,
      decorations: [...this.decorations.entries()].map(([k, v]) => [k, { ...v }]),
      cooldowns: [...this.cooldowns.entries()],
      seenDoneAddresses: [...this.seenDoneAddresses],
    };
  }
}

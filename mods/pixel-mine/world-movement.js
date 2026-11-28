import { worldColumns } from './world.js';

export const WORLD_SPRITE_SIZE = 84;
export const WORLD_LANE_GAP = 4;
const WORLD_LANE_INSETS = 32;
const STEP_MS = 50;
const SETTLE_MS = 150;
const CONTACT_SPACING = 10;
const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value));
const strollInterval = key => {
  let hash = 0;
  for (const char of key) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return 3000 + hash % 2600;
};

export function worldLaneBounds(width) {
  const count = worldColumns(width);
  // Reserve the mine's padding, scrollbar, row gaps and a gutter around each sprite.
  const lane = Math.max(0, (width - WORLD_LANE_INSETS - WORLD_LANE_GAP * (count - 1)) / count);
  return { lane, limit: Math.max(0, Math.floor((lane - WORLD_SPRITE_SIZE) / 2 - 3)) };
}

export class WalkController {
  constructor({ speed = 28, wander = false, repeat = false } = {}) {
    this.speed = speed;
    this.wander = wander;
    this.repeat = repeat;
    this.characters = new Map();
    this.visible = false;
  }

  sync({ space, workers, limit, visible, reducedMotion = false, now = 0 }) {
    if (this.space !== space) {
      this.characters.clear();
      this.space = space;
    }
    this.setVisible(visible);
    this.limit = Number.isFinite(limit) ? Math.max(0, limit) : 0;
    const live = new Set(workers.map(worker => worker.key));
    for (const key of this.characters.keys()) {
      if (!live.has(key)) this.characters.delete(key);
    }
    for (const worker of workers) {
      let character = this.characters.get(worker.key);
      if (!character) {
        character = { x: 0, target: 0, state: 'idle', facing: 'right', speed: this.speed, elapsed: 0, phase: 0 };
        this.characters.set(worker.key, character);
      }
      const x = clamp(character.x, this.limit);
      const target = clamp(character.target, this.limit);
      const reflow = x !== character.x || target !== character.target;
      character.x = x;
      character.target = target;
      character.animation = worker.animation;
      character.frameMs = worker.walk?.frameDurationMs ?? 125;
      character.eligible = !!worker.walk && worker.status === 'idle' &&
        worker.animation === 'idle' && !worker.decoration && !reducedMotion;
      if (!character.eligible) {
        character.offered = false;
        character.nextOffer = undefined;
        character.target = character.x;
        character.state = 'idle';
        character.queued = undefined;
      } else if (reflow && character.state === 'moving') {
        if (x === target) character.state = 'idle';
        else this.startWalk(character, target);
      }
      const ready = !character.offered || (this.repeat && now >= character.nextOffer);
      if (this.wander && character.eligible && !character.reserved && ready &&
          character.state === 'idle' && this.limit > 0 && this.visible) {
        const target = character.x > 0 ? -this.limit : this.limit;
        character.offered = true;
        character.nextOffer = now + strollInterval(worker.key);
        this.startWalk(character, target);
      }
    }
  }

  moveTo(key, target) {
    const character = this.characters.get(key);
    if (!this.visible || !character?.eligible || character.reserved || !Number.isFinite(target)) return false;
    target = clamp(target, this.limit);
    if (character.state !== 'idle') {
      character.queued = target === character.target ? undefined : target;
      return character.queued !== undefined;
    }
    if (target === character.x) return false;
    this.startWalk(character, target);
    return true;
  }

  reserveStop(key, target) {
    return this.reserveStops([{ key, target }]);
  }

  reserveStops(stops) {
    if (!this.visible || new Set(stops.map(({ key }) => key)).size !== stops.length ||
        !stops.every(({ key, target }) => this.canReserveStop(key, target))) return false;
    for (const { key, target } of stops) {
      const character = this.characters.get(key);
      character.reserved = true;
      character.queued = character.state !== 'idle' && target !== character.target ? target : undefined;
      if (character.state === 'idle' && target !== character.x) this.startWalk(character, target);
    }
    return true;
  }

  canReserveStop(key, target) {
    const character = this.characters.get(key);
    return !!character?.eligible && !character.reserved &&
      Number.isFinite(target) && Math.abs(target) <= this.limit;
  }

  releaseStop(key, now) {
    const character = this.characters.get(key);
    if (!character?.reserved) return;
    character.reserved = false;
    character.queued = undefined;
    character.target = character.x;
    character.state = 'idle';
    character.offered = true;
    character.nextOffer = now + strollInterval(key);
  }

  startWalk(character, target) {
    const distance = Math.abs(target - character.x);
    // End on a two-frame contact boundary. A short lane uses one step instead
    // of advancing a full walk cycle at nearly the same ground position.
    character.phaseLength = 2 * character.frameMs * Math.max(1, Math.round(distance / CONTACT_SPACING));
    character.duration = Math.max(distance * 1500 / character.speed, character.phaseLength, 340);
    character.from = character.x;
    character.target = target;
    character.state = 'moving';
    character.facing = target < character.x ? 'left' : 'right';
    character.elapsed = 0;
    character.phase = 0;
  }

  tick(elapsed) {
    if (!this.visible || !Number.isFinite(elapsed) || elapsed <= 0) return false;
    let changed = false;
    for (const character of this.characters.values()) {
      let remaining = elapsed;
      while (remaining > 0 && character.state !== 'idle') {
        if (character.state === 'moving') {
          const step = Math.min(remaining, character.duration - character.elapsed);
          character.elapsed += step;
          remaining -= step;
          const progress = character.elapsed / character.duration;
          const eased = progress * progress * (3 - 2 * progress);
          character.x = character.from + (character.target - character.from) * eased;
          character.phase = character.phaseLength * eased;
          changed = true;
          if (character.elapsed === character.duration) {
            character.x = character.target;
            character.state = 'arrival';
            character.settle = SETTLE_MS;
          }
        } else {
          const step = Math.min(remaining, character.settle);
          character.settle -= step;
          remaining -= step;
          if (character.settle === 0) {
            const queued = character.queued;
            character.queued = undefined;
            character.state = 'idle';
            changed = true;
            if (queued !== undefined) {
              const target = clamp(queued, this.limit);
              if (target !== character.x) this.startWalk(character, target);
            }
          }
        }
      }
    }
    return changed;
  }

  position(key) {
    const character = this.characters.get(key);
    if (!character) return undefined;
    const { x, target, state, facing, speed, animation, elapsed, phase } = character;
    return { x, target, state, facing, speed, animation, elapsed, phase };
  }

  setVisible(visible) { this.visible = visible; }

  nextFrameDelay() {
    if (!this.visible) return null;
    let delay = Infinity;
    for (const character of this.characters.values()) {
      if (character.state === 'moving') delay = Math.min(delay, STEP_MS);
      else if (character.state === 'arrival') delay = Math.min(delay, character.settle);
    }
    return delay === Infinity ? null : delay;
  }

  close() {
    this.setVisible(false);
    this.characters.clear();
  }
}

import { WORLD_LANE_GAP, WORLD_SPRITE_SIZE, worldLaneBounds } from './world-movement.js';
import { worldColumns } from './world.js';

export function reachableStops(objects, slots, width) {
  const columns = worldColumns(width);
  const { lane, limit } = worldLaneBounds(width);
  if (!Number.isFinite(lane) || !limit) return [];
  const span = lane * columns + WORLD_LANE_GAP * (columns - 1);
  // Only the first platform is adjacent to the shelf. Intersect each object's
  // horizontal footprint with the existing safe offsets for its lane.
  const occupants = new Map([...slots].filter(([, slot]) => slot < columns).map(([key, slot]) => [slot, key]));
  const stops = [];
  for (const { id, type, bounds: [left, , objectWidth], visitX } of objects) {
    if (!Number.isFinite(visitX)) continue;
    const preferred = span * visitX / 100;
    const column = Math.min(columns - 1, Math.floor(preferred / (lane + WORLD_LANE_GAP)));
    const key = occupants.get(column);
    if (key === undefined) continue;
    const center = column * (lane + WORLD_LANE_GAP) + lane / 2;
    const low = Math.max(-limit, Math.ceil(span * left / 100 - center));
    const high = Math.min(limit, Math.floor(span * (left + objectWidth) / 100 - center));
    if (low > high) continue;
    const target = Math.max(low, Math.min(high, Math.round(preferred - center)));
    const facing = center + target > span * (left + objectWidth / 2) / 100 ? 'left' : 'right';
    stops.push({ id, type, key, target, facing });
  }
  return stops;
}

function eligible(worker) {
  return (worker?.visitStatus ?? worker?.status) === 'idle' &&
    worker.animation === 'idle' && !!worker.walk && !worker.decoration;
}


export function cooperativeStops(objects, slots, width, accept = () => true) {
  const columns = worldColumns(width);
  const { lane, limit } = worldLaneBounds(width);
  if (columns < 2 || !Number.isFinite(lane) || !limit) return [];
  const stride = lane + WORLD_LANE_GAP;
  const span = stride * columns - WORLD_LANE_GAP;
  const stops = reachableStops(objects, slots, width);
  const groups = [];
  for (const primary of stops) {
    const object = objects.find(({ id }) => id === primary.id);
    if (object.watchReach < 0 || !Number.isFinite(object.watchReach) || !accept(primary.key)) continue;
    const [left, , objectWidth] = object.bounds;
    const start = span * left / 100;
    const end = span * (left + objectWidth) / 100;
    const middle = (start + end) / 2;
    const primarySlot = slots.get(primary.key);
    const primaryX = primarySlot * stride + lane / 2 + primary.target;
    let closest;
    for (const [key, slot] of slots) {
      if (slot >= columns || Math.abs(slot - primarySlot) !== 1 || !accept(key)) continue;
      const center = slot * stride + lane / 2;
      const target = Math.max(-limit, Math.min(limit, Math.round(middle - center)));
      const x = center + target;
      // A neighbor can watch from its own lane if it is within one portrait
      // and gutter of the actual object footprint, with room for both sprites.
      if (Math.max(start - x, x - end, 0) > object.watchReach ||
          Math.abs(x - primaryX) < WORLD_SPRITE_SIZE + WORLD_LANE_GAP) continue;
      const distance = Math.abs(x - middle);
      if (!closest || distance < closest.distance || distance === closest.distance && slot < closest.slot) {
        closest = { key, target, facing: x > middle ? 'left' : 'right', distance, slot };
      }
    }
    if (closest) {
      const { key, target, facing } = closest;
      groups.push({ ...primary, participants: [primary, { key, target, facing }] });
    }
  }
  return groups;
}

function nextAfterLast(options, last) {
  const index = options.findIndex(({ id }) => id === last);
  return [...options.slice(index + 1), ...options.slice(0, index + 1)];
}

export class EnvironmentVisit {
  constructor(movement, environment, { intervalMs = 40000, holdMs = 1200, recoveryMs = 250,
    cooperativeIntervalMs = 75000, cooperativeHoldMs = 2600, arrivalTimeoutMs = 8000 } = {}) {
    this.movement = movement;
    this.environment = environment;
    this.intervalMs = intervalMs;
    this.holdMs = holdMs;
    this.recoveryMs = recoveryMs;
    this.cooperativeIntervalMs = cooperativeIntervalMs;
    this.cooperativeHoldMs = cooperativeHoldMs;
    this.arrivalTimeoutMs = arrivalTimeoutMs;
    this.active = null;
  }

  sync({ now, width, space, visible, enabled, sakura, reducedMotion, ambientEnabled,
    pomodoroActive, peerActive, workers, slots }) {
    const ready = !this.closed && visible && enabled && sakura && !reducedMotion && space && workers.size > 0;
    const changedScope = this.space !== space || this.width !== width;
    this.space = space;
    this.width = width;
    if (!ready || changedScope) this.suspend(now);
    if (!ready) return;
    this.priorityPaused = pomodoroActive || peerActive;
    if (this.priorityPaused && this.active) this.releaseActive(now);
    this.nextOpportunity ??= now + this.intervalMs;
    if (workers.size < 2) this.nextCooperative = undefined;
    else this.nextCooperative ??= now + this.cooperativeIntervalMs;
    if (this.priorityPaused) return;

    const objects = this.environment.objects;
    const available = key => eligible(workers.get(key));
    if (this.active && (!this.active.participants.every(({ key }) => available(key) && this.movement.position(key)) ||
        !this.stopsStillReachable(objects, slots, width))) {
      this.releaseActive(now);
      return;
    }
    if (!this.active?.cooperative && this.nextCooperative !== undefined && now >= this.nextCooperative) {
      this.nextCooperative = now + this.cooperativeIntervalMs;
      const options = cooperativeStops(objects, slots, width, available);
      for (const option of nextAfterLast(options, this.lastCooperative)) {
        if (!option.participants.every(({ key, target }) => this.active?.key === key ||
            this.movement.canReserveStop(key, target))) continue;
        this.releaseActive(now);
        if (this.begin(option, option.participants, now, true)) {
          this.lastCooperative = option.id;
          return;
        }
      }
    }
    if (!this.active) {
      if (now < this.nextOpportunity) return;
      this.nextOpportunity = now + this.intervalMs;
      for (const stop of nextAfterLast(reachableStops(objects, slots, width), this.lastObject)) {
        if (available(stop.key) && this.begin(stop, [stop], now, false)) {
          this.lastObject = stop.id;
          break;
        }
      }
      return;
    }
    this.advance(now, ambientEnabled);
  }

  begin(stop, participants, now, cooperative) {
    if (!this.movement.reserveStops(participants)) return false;
    this.active = { ...stop, participants, cooperative, phase: 'approach',
      until: cooperative ? now + this.arrivalTimeoutMs : undefined };
    return true;
  }

  stopsStillReachable(objects, slots, width) {
    const visit = this.active;
    if (!visit.cooperative) return reachableStops(objects, slots, width).some(stop =>
      stop.id === visit.id && stop.key === visit.key && stop.target === visit.target);
    const participants = visit.participants;
    const stops = cooperativeStops(objects, slots, width, key => participants.some(stop => stop.key === key));
    return stops.some(pair => pair.id === visit.id && pair.participants.every((stop, index) =>
      stop.key === participants[index].key && stop.target === participants[index].target));
  }

  arrived({ key, target }) {
    const position = this.movement.position(key);
    return position?.state === 'idle' && position.x === target;
  }

  advance(now, ambientEnabled) {
    const visit = this.active;
    if (!ambientEnabled) this.environment.cancelOwnedBlossom(visit);
    if (visit.phase === 'approach' || visit.phase === 'wait') {
      const arrived = visit.participants.filter(stop => this.arrived(stop)).length;
      if (arrived === visit.participants.length) {
        visit.phase = 'interact';
        visit.until = now + (visit.cooperative ? this.cooperativeHoldMs : this.holdMs);
        if (ambientEnabled && visit.type === 'tree') this.environment.startBlossom(visit.id, now, visit);
      } else if (visit.cooperative && now >= visit.until) {
        this.releaseActive(now);
      } else if (arrived > 0) {
        visit.phase = 'wait';
      }
    } else if (visit.phase === 'interact' && now >= visit.until) {
      visit.phase = 'recover';
      visit.until = now + this.recoveryMs;
      this.environment.cancelOwnedBlossom(visit);
    } else if (visit.phase === 'recover' && now >= visit.until) {
      this.releaseActive(now);
    }
  }

  reactionFor(key) {
    const visit = this.active;
    if (!visit || (visit.phase !== 'interact' && visit.phase !== 'wait')) return null;
    const stop = visit.participants.find(participant => participant.key === key);
    if (!stop || visit.phase === 'wait' && !this.arrived(stop)) return null;
    return { type: visit.type, facing: stop.facing, cooperative: visit.cooperative, waiting: visit.phase === 'wait' };
  }

  nextFrameDelay(now) {
    if (this.priorityPaused) return null;
    const visit = this.active;
    const due = Math.min(visit?.until ?? Infinity, visit?.cooperative ? Infinity : this.nextCooperative ?? Infinity,
      !visit ? this.nextOpportunity ?? Infinity : Infinity);
    return Number.isFinite(due) ? Math.max(0, due - now) : null;
  }

  releaseActive(now) {
    const visit = this.active;
    if (!visit) return;
    for (const { key } of visit.participants) this.movement.releaseStop(key, now);
    this.environment.cancelOwnedBlossom(visit);
    this.active = null;
    if (visit.cooperative) this.nextCooperative = now + this.cooperativeIntervalMs;
    else this.nextOpportunity = now + this.intervalMs;
  }

  suspend(now) {
    this.releaseActive(now);
    this.nextOpportunity = undefined;
    this.nextCooperative = undefined;
  }

  close() {
    this.suspend(Date.now());
    this.closed = true;
  }
}

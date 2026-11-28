import { pomodoroMode } from './timer.js';

const DUR = { idle: 500, walk: 160, mining: 180, thinking: 300, work: 280, skill: 150, happy: 160, blocked: 260, error: 200, sleep: 400 };
export const STATES = Object.keys(DUR);
export const FRAME_COUNT = 4;
const ONE_SHOT = new Set(['skill', 'happy', 'error']);
const RESTING = new Set(['thinking', 'sleep']);

export const STATUS_MAP = { working: 'working', blocked: 'blocked', done: 'happy', error: 'error', idle: 'idle', unknown: 'thinking' };

export function statusToState(status) {
  return Object.hasOwn(STATUS_MAP, status) ? STATUS_MAP[status] : 'thinking';
}

export function agentAnimationStatus(status, terminalStatus) {
  if (status === 'error' || terminalStatus === 'error') return 'error';
  if (status === 'blocked' || status === 'working') return status;
  return terminalStatus === 'done' ? 'done' : status;
}

function oneShot(character) { return ONE_SHOT.has(character.state); }

function resolvedState(character, mode) {
  const status = character.status;
  if (status === 'blocked') return status;
  if (character.reaction) return character.reaction;
  if (status === 'thinking') return status;
  if (status === 'working' || status === 'idle' && mode === 'focus') return 'work';
  return 'idle';
}

export class AnimController {
  constructor({ reducedMotion = false, frameDurations, snapshot } = {}) {
    this.reducedMotion = reducedMotion;
    this.durations = { ...DUR };
    for (const state of STATES) {
      const duration = frameDurations?.[state];
      if (Number.isFinite(duration) && duration > 0) this.durations[state] = duration;
    }
    this.characters = new Map((snapshot?.characters ?? []).map(([id, value]) => [id, { ...value }]));
    this.visible = snapshot?.visible ? new Set(snapshot.visible) : null;
    this.idleElapsed = snapshot?.idleElapsed ?? 0;
    this.pomodoro = snapshot?.pomodoro ?? 'idle';
    this.completedOre = snapshot?.completedOre ?? 0;
    for (const [id, character] of this.characters) {
      if (character.skillLoop) {
        if (character.status === 'skill') character.status = 'working';
        delete character.skillLoop;
        this.resolve(id, character);
      }
      if (this.reducedMotion) {
        character.reaction = null;
        this.resolve(id, character, true);
      }
    }
  }

  ensure(id, initialState = 'idle') {
    if (!this.characters.has(id)) {
      this.characters.set(id, { state: initialState, status: null, reaction: null, nextState: null,
        frame: 0, elapsed: 0 });
    }
    return this.characters.get(id);
  }

  setState(id, state, { force = false, queue = false } = {}) {
    if (!Object.hasOwn(DUR, state)) state = 'idle';
    const character = this.ensure(id, state);
    if (character.state === state && !force) return;
    if (!force && oneShot(character) && !this.reducedMotion) {
      if (queue) character.nextState = state;
      return;
    }
    Object.assign(character, { state, nextState: null, frame: 0, elapsed: 0 });
  }

  resolve(id, character, restart = false) {
    const state = resolvedState(character, this.pomodoro);
    const changed = restart || character.state !== state;
    if (changed) this.setState(id, state, { force: true });
    return changed;
  }

  applyStatus(id, status, onReaction) {
    const state = statusToState(status);
    const character = this.ensure(id, state);
    if (character.status === state) return;
    const previous = character.status;
    character.status = state;
    const reaction = !this.reducedMotion && (state === 'happy' || state === 'error');
    if (reaction) character.reaction = state;
    else if (state === 'working') character.reaction = !this.reducedMotion && previous === 'idle' ? 'skill' : null;
    else if (state === 'blocked' || character.reaction === 'skill') character.reaction = null;
    const changed = this.resolve(id, character, reaction);
    if (changed && (character.state === 'skill' || (character.state === 'happy' && previous === 'working'))) {
      onReaction?.(character.state);
    }
    return changed;
  }

  applyPomodoro(clock, now) {
    const mode = pomodoroMode(clock);
    const changedMode = mode !== this.pomodoro;
    this.pomodoro = mode;
    const newCompletion = clock.ore > this.completedOre;
    if (newCompletion) this.completedOre = clock.ore;
    if (!changedMode && !newCompletion) return false;

    // A redraw or a reopened mine should not play a celebration from an old session.
    const age = now - clock.focusCompletedAt;
    const celebrate = newCompletion && !this.reducedMotion && age >= 0 && age <= 1000;
    let changed = false;
    for (const [id, character] of this.characters) {
      if (celebrate && (!this.visible || this.visible.has(id)) &&
          character.status === 'idle' && !character.reaction) {
        character.reaction = 'happy';
      }
      // Existing one-shots finish on their own. Real status changes can still preempt them.
      if (oneShot(character) && !character.reaction && !this.reducedMotion) continue;
      if (this.resolve(id, character)) changed = true;
    }
    return changed;
  }

  trigger(id, state, options) {
    this.setState(id, state, options);
  }

  retain(ids) {
    for (const id of this.characters.keys()) {
      if (!ids.has(id)) this.characters.delete(id);
    }
  }

  setVisible(ids) {
    this.visible = ids;
  }

  playing(id, character) {
    return (!this.visible || this.visible.has(id)) && !RESTING.has(character.state);
  }

  nextFrameDelay({ includeIdle = true } = {}) {
    if (this.reducedMotion) return null;
    let delay = Infinity;
    for (const [id, character] of this.characters) {
      if (!includeIdle && character.state === 'idle') continue;
      if (this.playing(id, character)) {
        const elapsed = character.state === 'idle' ? this.idleElapsed : character.elapsed;
        delay = Math.min(delay, this.durations[character.state] - elapsed);
      }
    }
    return Number.isFinite(delay) ? delay : null;
  }

  tick(dtMs) {
    if (this.reducedMotion || !Number.isFinite(dtMs) || dtMs <= 0) return false;
    let changed = false;
    // Share the idle cadence so a crowded idle mine needs only one redraw per idle frame.
    const idleElapsed = this.idleElapsed + dtMs;
    const idleSteps = Math.floor(idleElapsed / this.durations.idle);
    this.idleElapsed = idleElapsed % this.durations.idle;
    for (const [id, character] of this.characters) {
      const visible = this.playing(id, character);
      if (!visible && !character.reaction) continue;
      const duration = this.durations[character.state];
      const elapsed = character.elapsed + dtMs;
      const steps = character.state === 'idle' ? idleSteps : Math.floor(elapsed / duration);
      character.elapsed = elapsed % duration;
      if (!steps) continue;
      if (visible) changed = true;
      const frame = character.frame + steps;
      if (oneShot(character) && frame >= FRAME_COUNT) {
        const next = character.nextState;
        character.reaction = null;
        if (next) this.setState(id, next, { force: true });
        else this.resolve(id, character);
      } else {
        character.frame = frame % FRAME_COUNT;
      }
    }
    return changed;
  }

  frameFor(id) { return this.characters.get(id)?.frame ?? 0; }
  stateFor(id) { return this.characters.get(id)?.state ?? 'idle'; }
  isIdle(id) {
    const character = this.characters.get(id);
    return character?.status === 'idle' && character.state === 'idle';
  }
  progressFor(id) {
    const character = this.characters.get(id);
    if (!character) return 0;
    return (character.frame + character.elapsed / this.durations[character.state]) / FRAME_COUNT;
  }
  snapshot() {
    return {
      characters: [...this.characters], visible: this.visible ? [...this.visible] : null,
      idleElapsed: this.idleElapsed, pomodoro: this.pomodoro, completedOre: this.completedOre,
    };
  }
  reset() {
    this.characters.clear();
    this.visible = null;
    this.idleElapsed = 0;
    this.pomodoro = 'idle';
    this.completedOre = 0;
  }
}


const minutes = { Focus: 25, 'Short break': 5, 'Long break': 15 };

function ready(phase, ore, focusCompletedAt) {
  return {
    phase, ore, state: 'ready', remaining: minutes[phase] * 60000, deadline: null,
    ...(Number.isFinite(focusCompletedAt) ? { focusCompletedAt } : {}),
  };
}

export function initialClock() {
  return ready('Focus', 0);
}

export function readClock(saved) {
  try {
    const clock = JSON.parse(saved);
    if (clock && Object.hasOwn(minutes, clock.phase) &&
        ['ready', 'running', 'paused'].includes(clock.state)) return clock;
  } catch {}
  return initialClock();
}

export function pomodoroMode(clock) {
  if (clock.state === 'paused') return 'paused';
  if (clock.state === 'running') {
    if (clock.phase === 'Focus') return 'focus';
    return clock.phase === 'Long break' ? 'long_break' : 'short_break';
  }
  return clock.phase !== 'Focus' && Number.isFinite(clock.focusCompletedAt) ? 'completed' : 'idle';
}

export function transition(clock, action, now) {
  if (clock.state === 'running' && now >= clock.deadline) {
    if (clock.phase !== 'Focus') return ready('Focus', clock.ore, clock.focusCompletedAt);
    const ore = clock.ore + 1;
    return ready(ore % 4 === 0 ? 'Long break' : 'Short break', ore, now);
  }
  if (action === 'reset') return ready(clock.phase, clock.ore, clock.focusCompletedAt);
  if (action === 'pause' && clock.state === 'running') {
    return { ...clock, state: 'paused', remaining: clock.deadline - now, deadline: null };
  }
  if ((action === 'start' && clock.state === 'ready') ||
      (action === 'resume' && clock.state === 'paused')) {
    return { ...clock, state: 'running', deadline: now + clock.remaining };
  }
  return clock;
}

function remainingMs(clock, now) {
  return clock.state === 'running' ? clock.deadline - now : clock.remaining;
}

export function remainingFraction(clock, now) {
  return Math.max(0, Math.min(1, remainingMs(clock, now) / (minutes[clock.phase] * 60000)));
}

export function displayTime(clock, now) {
  const ms = remainingMs(clock, now);
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { initialClock, transition, displayTime, remainingFraction } from '../mods/pixel-mine/timer.js';
import { crewFor, focusTarget } from '../mods/pixel-mine/crew.js';

test('pause preserves the last millisecond, resume restores it, reset starts fresh', () => {
  const running = transition(initialClock(), 'start', 100);
  const paused = transition(running, 'pause', running.deadline - 1);
  assert.equal(displayTime(paused, 9900000), '00:01');
  const resumed = transition(paused, 'resume', 9900000);
  assert.equal(resumed.deadline, 9900001);
  assert.deepEqual(transition(resumed, 'reset', 9900000), initialClock());
});

test('expiry wins over clicks, late updates earn one ore, every fourth break is long', () => {
  let clock = initialClock();
  for (let shift = 1; shift <= 8; shift++) {
    clock = transition(clock, 'start', 0);
    clock = transition(clock, 'reset', clock.deadline);
    assert.equal(clock.ore, shift);
    assert.equal(clock.state, 'ready');
    assert.equal(displayTime(clock, 0), shift % 4 === 0 ? '15:00' : '05:00');
    assert.deepEqual(transition(clock, 'tick', 99999999), clock);
    clock = transition(clock, 'start', 0);
    clock = transition(clock, 'tick', 99999999);
    assert.equal(clock.ore, shift);
    assert.equal(displayTime(clock, 0), '25:00');
  }
});

test('crew filters by space and stale clicks cannot focus a replacement', () => {
  const worker = { space: 'a', pane: '1', address: 'x', title: 'Miner', status: 'blocked' };
  const rows = crewFor([worker, {...worker, space: 'b'}], 'a');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].label, 'Needs you');
  assert.equal(focusTarget(rows[0], rows), '1');
  assert.equal(focusTarget(rows[0], crewFor([{...worker, address: 'y'}], 'a')), undefined);
  assert.equal(crewFor([{...worker, status: 'new'}], 'a')[0].label, 'Status unknown');
});

test('sleep across a focus deadline prepares one break and waits for Start', () => {
  const running = transition(initialClock(), 'start', 0);
  const late = transition(running, 'tick', running.deadline + 600000);
  assert.equal(late.focusCompletedAt, running.deadline + 600000);
  assert.deepEqual(transition(running, 'pause', running.deadline), { ...late, focusCompletedAt: running.deadline });
  assert.equal(late.ore, 1);
  assert.equal(late.phase, 'Short break');
  assert.equal(late.state, 'ready');
  assert.equal(displayTime(late, 99999999), '05:00');
  const reset = transition(transition(late, 'start', 0), 'reset', 5000);
  assert.deepEqual(reset, late);
});
test('focus dial follows the current phase and freezes when paused', () => {
  const ready = initialClock();
  const started = transition(ready, 'start', 0);
  const paused = transition(started, 'pause', 750000);
  assert.equal(remainingFraction(ready, 0), 1);
  assert.equal(remainingFraction(started, 750000), 0.5);
  assert.equal(remainingFraction(paused, 1000000), 0.5);
  assert.equal(remainingFraction(started, 1510000), 0);
  const breakClock = transition(started, 'tick', 1500000);
  assert.equal(remainingFraction(breakClock, 1500000), 1);
});

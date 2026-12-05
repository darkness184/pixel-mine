import assert from 'node:assert/strict';
import test from 'node:test';
import { WorldMotion2D } from '../mods/pixel-mine/world-motion-2d.js';
import { WorldMotion2D as Reference } from './reference/world-motion-2d-24b2.mjs';

test('workplace optimization preserves ordered actors, routes, reservations and retry state', () => {
  for (const count of [1, 8, 16, 20, 24, 28, 32, 64]) {
    const controllers = [Reference, WorldMotion2D].map(Type => {
      let seed = count;
      return new Type({ rng: () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 2 ** 32) });
    });
    for (let frame = 0; frame < 36; frame++) {
      const workers = Array.from({ length: count + (frame === 14 ? 1 : frame === 15 ? -1 : 0) }, (_, i) => {
        const status = frame < 6 ? 'working' : ['idle', 'working', 'blocked', 'error'][(i + Math.floor(frame / 6)) % 4];
        return { key: String(i), status, animation: status === 'working' ? 'work' : status, walk: { frameDurationMs: 125 } };
      });
      for (const motion of controllers) {
        const now = frame * 100;
        motion.sync({ space: frame < 22 ? 'first' : 'second', workers, visible: true, workplaces: true, now });
        if (frame === 9) motion.beginHeld('0', now);
        if (frame === 10) motion.dropHeld('0', { x: 232, y: 406 }, now);
        if (frame === 18) motion.beginSwim('0', { x: 100, y: 910 }, now);
        if (frame === 19) motion.finishSwim('0', { x: 232, y: 406 }, now);
        if (frame === 26) motion.boardFerry('0', { x: 760, y: 1030 }, now);
        if (frame === 27) motion.disembarkFerry('0', { x: 232, y: 406 }, now);
        motion.tick(50, now);
      }
      const snapshot = m => [m.actors, m.reservations, m.stats];
      assert.deepEqual(snapshot(controllers[1]), snapshot(controllers[0]), 'count=' + count + ' frame=' + frame);
    }
  }
});

test('an exception before route validation leaves both planners equally retryable', () => {
  const workers = Array.from({ length: 8 }, (_, i) => ({
    key: String(i), status: 'working', animation: 'work', walk: { frameDurationMs: 125 },
  }));
  const snapshots = [Reference, WorldMotion2D].map(Type => {
    const motion = new Type({ rng: () => .5 });
    const sync = now => motion.sync({ space: 'test', workers, visible: true, workplaces: true, now });
    const check = motion.routeHasStationaryBlocker;
    motion.routeHasStationaryBlocker = () => { throw new Error('diagnostic interruption'); };
    assert.throws(() => sync(0), /diagnostic interruption/);
    const partial = structuredClone([motion.actors, motion.reservations, motion.stats]);
    motion.routeHasStationaryBlocker = check;
    sync(1);
    return [partial, motion.actors, motion.reservations, motion.stats];
  });
  assert.deepEqual(snapshots[1], snapshots[0]);
});

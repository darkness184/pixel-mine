import test from 'node:test';
import assert from 'node:assert/strict';
import { WorldMotion2D } from '../mods/pixel-mine/world-motion-2d.js';

function rng(seed) {
  let draws = 0;
  const random = () => {
    draws++;
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  return { random, draws: () => draws };
}

function input(count, mixed) {
  return { space: 'bench', visible: true, workplaces: true, workers: Array.from({ length: count }, (_, i) => ({
    key: 'agent-' + i, status: mixed && i % 4 ? 'idle' : 'working',
    animation: mixed && i % 4 ? 'idle' : 'work', walk: { frameDurationMs: 125 },
  })) };
}

function state(motion) {
  return { actors: [...motion.actors], reservations: [...motion.reservations], stats: motion.stats };
}

test('cold drafts preserve RC.7 draw order and start relative movement deadlines at publication', () => {
  for (const count of [1, 4, 8, 16, 32]) for (const mixed of [false, true]) {
    for (let seed = 31; seed < 55; seed++) {
      const originalRng = rng(seed);
      const stagedRng = rng(seed);
      const original = new WorldMotion2D({ rng: originalRng.random });
      const owner = new WorldMotion2D({ rng: stagedRng.random });
      const inputs = input(count, mixed);
      original.sync({ ...inputs, now: 1234 });
      const abandoned = owner.coldDraft(inputs);
      abandoned.steps.next();
      assert.equal(stagedRng.draws(), 0);
      assert.equal(owner.actors.size, 0);
      const draft = owner.coldDraft(inputs);
      for (const _ of draft.steps) {}
      assert.equal(stagedRng.draws(), 0);
      const motion = draft.complete(1234);
      assert.equal(stagedRng.draws(), originalRng.draws());
      assert.deepEqual(state(motion), state(original));
      motion.tick(250, 1484);
      original.tick(250, 1484);
      assert.deepEqual(state(motion), state(original));
      assert.throws(() => draft.complete(2000));
    }
  }
});

test('unfinished drafts cannot publish or consume draws', () => {
  const random = rng(1);
  const owner = new WorldMotion2D({ rng: random.random });
  const draft = owner.coldDraft(input(32, true));
  assert.throws(() => draft.complete(100));
  assert.equal(random.draws(), 0);
  assert.equal(owner.actors.size, 0);
});

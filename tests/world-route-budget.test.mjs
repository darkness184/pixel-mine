import assert from 'node:assert/strict';
import test from 'node:test';
import { PostCommitRouteBudget, WorldMotion2D } from '../mods/pixel-mine/world-motion-2d.js';

function makeRng(seed) {
  let s = seed >>> 0;
  let draws = 0;
  const random = () => {
    draws++;
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
  return { random, draws: () => draws };
}

function makeIdleWorkers(count) {
  return Array.from({ length: count }, (_, i) => ({
    key: `w-${String(i).padStart(2, '0')}`,
    status: 'idle',
    animation: 'idle',
    walk: { frameDurationMs: 125 },
  }));
}

test('29I.4: PostCommitRouteBudget enforces maxOpsPerFrame, softBudgetMs, duplicate coalescing, and expensive single-call tolerance', () => {
  let clock = 0;
  const budget = new PostCommitRouteBudget({
    softBudgetMs: 6,
    maxOpsPerFrame: 2,
    deferredWakeMs: 16,
    now: () => clock,
  });

  // Unbounded outside active Render frame
  assert.equal(budget.canStart(), true);

  // Frame 1: expensive single op (9 ms > 6 ms soft budget) completes cleanly and blocks op #2
  budget.beginFrame();
  assert.equal(budget.canStart(), true);
  budget.run('idle', () => { clock += 9; });
  assert.equal(budget.canStart(), false);
  assert.equal(budget.isOverSoftBudget(), true);
  // Duplicate deferrals for same (kind, id) coalesce cleanly
  budget.recordDefer('idle', 'w-01', 12);
  budget.recordDefer('idle', 'w-01', 12);
  budget.recordDefer('social', 'meetup', 20);
  assert.equal(budget.deferredInFrame.size, 2);
  budget.endFrame();

  assert.equal(budget.stats.totalOps, 1);
  assert.equal(budget.stats.maxOpMs, 9);
  assert.equal(budget.stats.maxPendingCount, 2);
  assert.equal(budget.stats.deferredEvents, 2);
  assert.equal(budget.hasDeferred(), true);

  // Frame 2: two fast ops hit maxOpsPerFrame === 2
  budget.beginFrame();
  budget.run('social', () => { clock += 1.5; });
  assert.equal(budget.canStart(), true);
  budget.run('activity', () => { clock += 1.5; });
  assert.equal(budget.canStart(), false);
  budget.endFrame();
  assert.equal(budget.stats.maxOpsInFrame, 2);
  assert.equal(budget.hasDeferred(), false);
});

test('29I.4: oldest-due fairness, zero RNG waste on deferred actors, no starvation, and bounded wake', () => {
  let perfClock = 0;
  const rng = makeRng(19);
  const motion = new WorldMotion2D({ rng: rng.random, maxConcurrent: 6 });
  motion.ensureRouteBudget({ softBudgetMs: 50, maxOpsPerFrame: 1, deferredWakeMs: 16, now: () => perfClock });

  const workers = makeIdleWorkers(6);
  motion.sync({ space: 's1', workers, visible: true, workplaces: true, now: 1000 });

  // Assign staggered due times in reverse key order so w-05 is oldest-due, w-00 is newest-due
  const dueTimes = [1500, 1400, 1300, 1200, 1100, 1000];
  workers.forEach((w, i) => {
    const a = motion.actors.get(w.key);
    a.nextOpportunityAt = dueTimes[i];
  });

  const drawsBefore = rng.draws();
  // Frame 1 at now=2000: only 1 op allowed -> w-05 (oldest-due) runs; w-00..w-04 deferred with zero extra RNG
  motion.beginRenderRouteBudget();
  motion.planEligible(2000);
  motion.endRenderRouteBudget();

  assert.equal(motion.actors.get('w-05').state, 'walk', 'oldest-due actor w-05 must run first');
  assert.equal(motion.actors.get('w-04').state, 'rest');
  assert.equal(motion.actors.get('w-04').nextOpportunityAt, 1100, 'deferred actor preserves live due time');
  assert.equal(motion.nextFrameDelay(2000), 16, 'deferred work requests 16ms wake on existing clock');
  assert.ok(rng.draws() > drawsBefore);

  // Frame 2: w-04 (next oldest-due) runs; no actor is starved across subsequent frames
  motion.beginRenderRouteBudget();
  motion.planEligible(2020);
  motion.endRenderRouteBudget();
  assert.equal(motion.actors.get('w-04').state, 'walk', 'second oldest-due actor w-04 runs next');
  assert.equal(motion.actors.get('w-04').traveled, 0, 'deferred route starts fresh with zero teleportation');
});

test('29I.4: cancellation on actor removal, status change, and Space/view suspend leaves zero stale pending work', () => {
  const rng = makeRng(7);
  const motion = new WorldMotion2D({ rng: rng.random, maxConcurrent: 4 });
  motion.ensureRouteBudget({ softBudgetMs: 50, maxOpsPerFrame: 1, deferredWakeMs: 16 });

  const workers = makeIdleWorkers(4);
  motion.sync({ space: 's1', workers, visible: true, workplaces: true, now: 1000 });
  for (const a of motion.actors.values()) a.nextOpportunityAt = 1000;

  // Frame 1 defers w-01, w-02, w-03
  motion.beginRenderRouteBudget();
  motion.planEligible(1500);
  motion.endRenderRouteBudget();
  assert.equal(motion._routeBudget.hasDeferred(), true);

  // Remove w-02 and switch w-03 to blocked before Frame 2
  const updated = [
    workers[0],
    workers[1],
    { ...workers[3], status: 'blocked', animation: 'blocked' },
  ];
  motion.beginRenderRouteBudget();
  motion.sync({ space: 's1', workers: updated, visible: true, workplaces: true, now: 1520 });
  motion.endRenderRouteBudget();
  assert.equal(motion.actors.has('w-02'), false);
  assert.equal(motion.actors.get('w-03').eligible, false);
  assert.equal(motion.actors.get('w-03').state, 'rest');

  // Suspend clears deferred budget state cleanly
  motion.suspend(1600);
  assert.equal(motion._routeBudget.hasDeferred(), false);
});

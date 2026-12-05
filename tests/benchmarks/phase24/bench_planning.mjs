import { WorldMotion2D } from '../../../mods/pixel-mine/world-motion-2d.js';
import { WorldMotion2D as Reference } from '../../reference/world-motion-2d-24b2.mjs';
import { performance } from 'node:perf_hooks';

const rows = [];
for (const count of [1, 8, 16, 20, 24, 28, 32, 64]) {
  const workers = Array.from({length: count}, (_, i) => ({
    key: String(i), status: 'working', animation: 'work', walk: {frameDurationMs: 125},
  }));
  for (const [variant, Type] of [['24B.2', Reference], ['candidate', WorldMotion2D]]) {
    const samples = {initial: [], unchanged: [], dirty: []};
    for (let trial = 0; trial < 25; trial++) {
      const motion = new Type({rng: () => .5});
      const sync = (workers, now) => motion.sync({space: 'bench', workers, visible: true, workplaces: true, now});
      const plan = motion.planWorkplaces.bind(motion);
      let elapsed = 0, attempts = 0;
      const route = motion.planRouteTo.bind(motion);
      motion.planRouteTo = (...args) => { attempts++; return route(...args); };
      motion.planWorkplaces = now => {
        const start = performance.now();
        plan(now);
        elapsed += performance.now() - start;
      };
      for (const [phase, apply] of [
        ['initial', () => sync(workers, 0)],
        ['unchanged', () => sync(workers, 1)],
        ['dirty', () => {
          sync(workers.map(worker => ({...worker, status: 'idle', animation: 'idle'})), 2);
          elapsed = attempts = 0;
          sync(workers, 3);
        }],
      ]) {
        elapsed = attempts = 0;
        apply();
        if (trial >= 5) samples[phase].push({ms: elapsed, attempts});
      }
    }
    rows.push({count,variant,samples});
  }
}
console.log(JSON.stringify(rows, null, 2));

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  StageLabelLayoutCache,
  computeWorldHudBounds,
  layoutStageLabels,
} from '../mods/pixel-mine/world-ui-layout.js';

function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makePopulation(count, seed, { mode = 'mixed', jitter = 0 } = {}) {
  const rand = makeRng(seed);
  const statuses = mode === 'working'
    ? ['working']
    : mode === 'warning'
      ? ['blocked', 'error']
      : ['working', 'idle', 'blocked', 'error'];
  const names = ['Thunder Kimono', 'Solar Lantern', 'Amber Swordplay', 'Lavender Hacker', 'Sakura Mage', 'Nao Star', 'Luna Moon', 'Prism Hanfu'];
  const projected = [];
  const workers = new Map();
  for (let i = 0; i < count; i++) {
    const key = `w-${String(i).padStart(2, '0')}`;
    const st = statuses[i % statuses.length];
    // Cluster actors tightly in the central island band to force dense radial searches & HUD collisions.
    const screenX = Math.round(90 + rand() * 240 + (jitter ? (rand() - 0.5) * jitter : 0));
    const screenY = Math.round(55 + rand() * 190 + (jitter ? (rand() - 0.5) * jitter : 0));
    projected.push({
      key,
      visible: true,
      screenX,
      screenY,
      aboard: i === 2 && mode === 'mixed',
      swimming: i === 5 && mode === 'mixed',
    });
    workers.set(key, {
      displayName: names[i % names.length],
      character: { name: names[i % names.length] },
      status: { kind: st, label: st === 'blocked' ? 'Needs you' : st === 'error' ? 'Error' : st === 'working' ? 'Mining' : 'Idle' },
      active: i === 0,
      hovered: false,
    });
  }
  return { projected, workers };
}

function mapEntries(map) {
  return [...map.entries()].map(([k, v]) => [k, { ...v }]);
}

test('29I.3 A1+A2: exact placement equivalence across Working, Mixed, Warning, HUD collisions, moving actors, and label modes', () => {
  const stageWidth = 437;
  const stageHeight = 282;
  const hudBounds = Object.values(computeWorldHudBounds(stageWidth, stageHeight));
  const occupiedRects = [{ x: 180, y: 120, w: 36, h: 24 }];

  for (const labelMode of ['minimal', 'full', 'hidden']) {
    for (const popMode of ['working', 'mixed', 'warning']) {
      const cache = new StageLabelLayoutCache();
      let prevDirect = null;
      let prevCached = null;

      // Step 1: Cold frame (seed 11) + 4 stationary frames + 3 moving frames
      let { projected, workers } = makePopulation(32, 11, { mode: popMode });
      for (let frame = 0; frame < 8; frame++) {
        if (frame >= 5) {
          // Move 3 actors each frame
          for (let k = 0; k < 3; k++) {
            projected[k] = { ...projected[k], screenX: projected[k].screenX + 4, screenY: projected[k].screenY - 2 };
          }
        }
        const optsDirect = { stageWidth, stageHeight, spriteSize: 32, tileW: 72, zoom: 0.5, hudBounds, occupiedRects, previousLabels: prevDirect, labelMode };
        const optsCached = { stageWidth, stageHeight, spriteSize: 32, tileW: 72, zoom: 0.5, hudBounds, occupiedRects, previousLabels: prevCached, labelMode };

        const direct = layoutStageLabels(projected, workers, optsDirect);
        const cached = cache.resolve(projected, workers, optsCached);
        assert.deepEqual(mapEntries(cached), mapEntries(direct), `Mismatch at mode=${labelMode} pop=${popMode} frame=${frame}`);

        prevDirect = direct;
        prevCached = cached;
      }

      // Stationary frames 2..4 must produce exact cache hits after the fixed-point frame 1.
      assert.ok(cache.stats.hits >= 2, `Expected stationary hits for ${labelMode}/${popMode}, got ${JSON.stringify(cache.stats)}`);
    }
  }
});

test('29I.3 A2: invalidates on every placement-affecting dependency (hover, active, status, name, reorder, zoom, viewport, occupied, clear)', () => {
  const stageWidth = 437;
  const stageHeight = 282;
  const hudBounds = Object.values(computeWorldHudBounds(stageWidth, stageHeight));
  const { projected, workers } = makePopulation(16, 23, { mode: 'mixed' });
  const cache = new StageLabelLayoutCache();
  let prev = null;

  const run = (proj, wrk, extra = {}) => {
    const opts = { stageWidth, stageHeight, spriteSize: 32, tileW: 72, zoom: 0.5, hudBounds, occupiedRects: [], previousLabels: prev, labelMode: 'minimal', ...extra };
    const direct = layoutStageLabels(proj, wrk, opts);
    const cached = cache.resolve(proj, wrk, opts);
    assert.deepEqual(mapEntries(cached), mapEntries(direct));
    prev = cached;
    return cached;
  };

  // Frame 0 (cold miss) + Frame 1 (prevLabels settles -> miss) + Frame 2 (exact hit)
  run(projected, workers);
  run(projected, workers);
  const hitsBefore = cache.stats.hits;
  run(projected, workers);
  assert.equal(cache.stats.hits, hitsBefore + 1);

  const expectMiss = (label, fn) => {
    const missesBefore = cache.stats.misses;
    fn();
    assert.equal(cache.stats.misses, missesBefore + 1, `Expected cache miss on ${label}`);
  };

  // Hover change
  expectMiss('hover', () => {
    workers.get('w-01').hovered = true;
    run(projected, workers);
  });
  workers.get('w-01').hovered = false;
  run(projected, workers);
  run(projected, workers);

  // Active/focus change
  expectMiss('active', () => {
    workers.get('w-00').active = false;
    workers.get('w-02').active = true;
    run(projected, workers);
  });

  // Status change (w-01 is 'idle' -> 'error')
  expectMiss('status', () => {
    workers.get('w-01').status = { kind: 'error', label: 'Error' };
    run(projected, workers);
  });

  // Display name change
  expectMiss('displayName', () => {
    workers.get('w-03').displayName = 'Renamed Mage';
    run(projected, workers);
  });

  // Actor reordering
  expectMiss('reorder', () => {
    const reordered = [projected[1], projected[0], ...projected.slice(2)];
    run(reordered, workers);
  });

  // Actor removal & insertion
  expectMiss('removal', () => {
    run(projected.slice(0, 15), workers);
  });
  expectMiss('insertion', () => {
    run(projected, workers);
  });

  // Viewport & zoom & occupiedRects changes
  expectMiss('stageWidth', () => run(projected, workers, { stageWidth: 420 }));
  expectMiss('zoom', () => run(projected, workers, { zoom: 0.75 }));
  expectMiss('occupiedRects', () => run(projected, workers, { occupiedRects: [{ x: 100, y: 100, w: 30, h: 20 }] }));
  expectMiss('labelMode', () => run(projected, workers, { labelMode: 'full' }));

  // Space/view lifecycle clear()
  run(projected, workers);
  run(projected, workers);
  cache.clear();
  expectMiss('clear()', () => run(projected, workers));
});

test('29I.3 A2: mutable input and returned result isolation cannot corrupt cached entries', () => {
  const stageWidth = 437;
  const stageHeight = 282;
  const hudBounds = Object.values(computeWorldHudBounds(stageWidth, stageHeight));
  const { projected, workers } = makePopulation(8, 7, { mode: 'mixed' });
  const cache = new StageLabelLayoutCache();

  const opts = { stageWidth, stageHeight, spriteSize: 32, tileW: 72, zoom: 0.5, hudBounds, occupiedRects: [], previousLabels: null, labelMode: 'minimal' };
  const r1 = cache.resolve(projected, workers, opts);
  const origLeft = r1.get('w-00').left;

  // Corrupt the returned Map and entry object in place.
  r1.get('w-00').left = -9999;
  r1.set('injected', { left: 1, top: 2 });

  // Next call with identical inputs (previousLabels: null) must hit cache and return uncorrupted values.
  const r2 = cache.resolve(projected, workers, opts);
  assert.equal(cache.stats.hits, 1);
  assert.equal(r2.get('w-00').left, origLeft);
  assert.equal(r2.has('injected'), false);

  // Mutating input array objects in place must trigger a miss, not a false hit.
  projected[0].screenX += 15;
  const r3 = cache.resolve(projected, workers, opts);
  assert.equal(cache.stats.misses, 2);
  const direct = layoutStageLabels(projected, workers, opts);
  assert.deepEqual(mapEntries(r3), mapEntries(direct));
});

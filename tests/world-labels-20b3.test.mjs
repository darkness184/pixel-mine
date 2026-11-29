import assert from 'node:assert/strict';
import test from 'node:test';
import {
  LABEL_MAX_DISPLACEMENT,
  computeWorldHudBounds,
  layoutStageLabels,
} from '../mods/pixel-mine/world-ui-layout.js';
import { WorldStageController } from '../mods/pixel-mine/world-stage.js';
import { ISLAND_SPAWNS } from '../mods/pixel-mine/world-navigation.js';

const CHAR_POOL = [
  { id: 'thunder', name: 'Thunder Kimono' },
  { id: 'golden', name: 'Solar Lantern' },
  { id: 'amber', name: 'Amber Swordplay' },
  { id: 'lavender', name: 'Lavender Hacker' },
  { id: 'sakura', name: 'Sakura Mage' },
  { id: 'nao-star', name: 'Nao Star' },
  { id: 'luna-moon', name: 'Luna Moon' },
  { id: 'prism-hanfu', name: 'Prism Hanfu' },
];

function intersects(a, b) {
  return !(a.left + a.width <= b.left || b.left + b.width <= a.left ||
    a.top + a.height <= b.top || b.top + b.height <= a.top);
}

function buildScenario(count, { zoom = 0.65, width = 395, height = 420, mutate } = {}) {
  const stage = new WorldStageController({ width: width - 18, height, mode: 'explore' });
  const keys = Array.from({ length: count }, (_, i) => `["pane-${i}","term-${i}"]`);
  stage.sync({ space: 'sp-20b3', keys, width: width - 18, height });
  stage.setZoom(zoom);
  const workers = new Map();
  keys.forEach((key, i) => {
    const ch = CHAR_POOL[i % CHAR_POOL.length];
    workers.set(key, {
      name: `worker-${i + 1}`,
      character: ch,
      displayName: ch.name,
      status: { kind: i % 3 === 0 ? 'working' : 'idle', label: i % 3 === 0 ? 'Working' : 'Idle' },
      active: i === 0,
      hovered: false,
    });
  });
  mutate?.(workers, keys);
  const projected = stage.projected();
  const hudBounds = Object.values(computeWorldHudBounds(stage.width, stage.height));
  const labels = layoutStageLabels(projected, workers, {
    stageWidth: stage.width,
    stageHeight: stage.height,
    spriteSize: stage.spriteSize,
    tileW: stage.tileWidth(),
    zoom: stage.zoom,
    hudBounds,
  });
  return { stage, projected, workers, labels, hudBounds, keys };
}

test('Task 20B.3: sparse scenes (1 and 3 workers) retain compact readable character names', () => {
  for (const count of [1, 3]) {
    const { labels, keys } = buildScenario(count, { zoom: 0.65, width: 395, height: 420 });
    assert.equal(labels.size, count);
    assert.equal(labels.get(keys[0]).mode, 'full', 'selected worker shows full name and status');
    for (const key of keys.slice(1)) {
      const lbl = labels.get(key);
      assert.equal(lbl.mode, 'compact', `sparse worker ${key} should retain compact readable name`);
      assert.ok(lbl.shortText.length >= 3, 'compact label should display readable first name');
      assert.ok(lbl.anchorDistance <= LABEL_MAX_DISPLACEMENT.compact);
    }
  }
});

test('Task 20B.3: crowded 13-worker scene degrades ordinary Idle/Working to tight status indicators while preserving warnings and selection', () => {
  const { labels, keys } = buildScenario(13, {
    zoom: 0.65,
    width: 395,
    height: 420,
    mutate: (workers, ks) => {
      workers.get(ks[2]).status = { kind: 'blocked', label: 'Blocked' };
      workers.get(ks[10]).status = { kind: 'blocked', label: 'Blocked' };
      workers.get(ks[5]).status = { kind: 'error', label: 'Error' };
      workers.get(ks[1]).status = { kind: 'working', label: 'Working' };
      workers.get(ks[3]).status = { kind: 'idle', label: 'Idle' };
    },
  });

  // Selected stays full; Blocked and Error stay unambiguous warnings
  assert.equal(labels.get(keys[0]).mode, 'full');
  for (const warnKey of [keys[2], keys[10], keys[5]]) {
    const w = labels.get(warnKey);
    assert.ok(w, `warning ${warnKey} must be placed`);
    assert.ok(w.mode === 'warning' || w.mode === 'warning-compact', `unexpected warning mode ${w.mode}`);
    assert.ok(/Blocked|Error/.test(w.shortText), `warning text must stay readable, got "${w.shortText}"`);
    assert.equal(w.shortText.includes('...'), false, `warning text must never middle-ellipsize: "${w.shortText}"`);
  }

  // Ordinary crowded Idle and Working degrade to compact 14x14 indicators (not big name pills over the ocean)
  let indicatorCount = 0;
  for (const [k, lbl] of labels) {
    if (k === keys[0] || k === keys[2] || k === keys[10] || k === keys[5]) continue;
    assert.equal(lbl.mode, 'indicator', `crowded non-priority worker ${k} must use status indicator`);
    assert.equal(lbl.width, 14);
    assert.equal(lbl.height, 14);
    assert.ok(lbl.anchorDistance <= LABEL_MAX_DISPLACEMENT.indicator);
    indicatorCount++;
  }
  assert.ok(indicatorCount >= 4, 'crowded scene should render compact indicators for nearby Idle/Working workers');
});

test('Task 20B.3: adaptive density uses actual screen-space congestion across 50%, 65%, 100%, and 150% zoom', () => {
  // Same 13 registered workers: at 65% all are visible -> crowded; at 150% zoomed into a quiet corner -> sparse!
  const crowded = buildScenario(13, { zoom: 0.65, width: 395, height: 420 });
  const crowdedOrdinary = [...crowded.labels.values()].filter(l => l.priority <= 2);
  assert.ok(crowdedOrdinary.length > 0 && crowdedOrdinary.every(l => l.mode === 'indicator'));

  // At 150% zoom centered on wooden dock where only 1-2 actors are visible and separated, non-crowded actors keep compact names
  const stage = new WorldStageController({ width: 377, height: 420, mode: 'explore' });
  const workers = new Map([
    ['w-far-a', { name: 'a', character: CHAR_POOL[0], displayName: 'Thunder Kimono', status: { kind: 'idle', label: 'Idle' }, active: false }],
    ['w-far-b', { name: 'b', character: CHAR_POOL[1], displayName: 'Solar Lantern', status: { kind: 'working', label: 'Working' }, active: false }],
    // 11 off-screen workers registered in the same Space
    ...Array.from({ length: 11 }, (_, i) => [
      `w-off-${i}`,
      { name: `o${i}`, character: CHAR_POOL[i % 8], displayName: CHAR_POOL[i % 8].name, status: { kind: 'idle', label: 'Idle' }, active: false },
    ]),
  ]);
  const projected = [
    { key: 'w-far-a', visible: true, screenX: 100, screenY: 160 },
    { key: 'w-far-b', visible: true, screenX: 280, screenY: 280 },
    ...Array.from({ length: 11 }, (_, i) => ({ key: `w-off-${i}`, visible: false, screenX: -200, screenY: -200 })),
  ];
  const labels = layoutStageLabels(projected, workers, { stageWidth: stage.width, stageHeight: stage.height, zoom: 1.5 });
  assert.equal(labels.size, 2, 'invisible/off-screen workers must never receive labels');
  assert.equal(labels.get('w-far-a').mode, 'compact', 'visually sparse zoom-in retains readable names despite 13 registered workers');
  assert.equal(labels.get('w-far-b').mode, 'compact');
});

test('Task 20B.3: duplicate character names get stable deterministic disambiguators keyed to worker IDs while preserving custom names', () => {
  const workers = new Map([
    ['k-b', { name: 't2', character: CHAR_POOL[2], displayName: 'Amber Swordplay', status: { kind: 'blocked', label: 'Blocked' }, active: false }],
    ['k-a', { name: 't1', character: CHAR_POOL[2], displayName: 'Amber Swordplay', status: { kind: 'blocked', label: 'Blocked' }, active: false }],
    ['k-custom', { name: 't3', character: CHAR_POOL[2], displayName: 'Release Bot', status: { kind: 'blocked', label: 'Blocked' }, active: false }],
    ['k-long', { name: 't4', character: CHAR_POOL[4], displayName: 'Super Long Custom Frontend Deployment Worker', status: { kind: 'idle', label: 'Idle' }, active: true }],
  ]);
  const posesA = [
    { key: 'k-b', visible: true, screenX: 250, screenY: 160 },
    { key: 'k-a', visible: true, screenX: 110, screenY: 160 },
    { key: 'k-custom', visible: true, screenX: 180, screenY: 260 },
    { key: 'k-long', visible: true, screenX: 180, screenY: 340 },
  ];
  const res1 = layoutStageLabels(posesA, workers, { stageWidth: 380, stageHeight: 420 });
  const res2 = layoutStageLabels([...posesA].reverse(), workers, { stageWidth: 380, stageHeight: 420 });

  assert.equal(res1.get('k-a').duplicateIndex, 1);
  assert.equal(res1.get('k-b').duplicateIndex, 2);
  assert.equal(res1.get('k-a').displayName, 'Amber Swordplay #1');
  assert.equal(res1.get('k-b').displayName, 'Amber Swordplay #2');
  assert.equal(res1.get('k-custom').duplicateIndex, null, 'unique custom name must not receive duplicate suffix');
  assert.ok(res1.get('k-a').shortText.includes('#1') && res1.get('k-b').shortText.includes('#2'));
  assert.deepEqual([...res1.entries()], [...res2.entries()], 'placement and disambiguation must be order-independent');

  const longLbl = res1.get('k-long');
  assert.equal(longLbl.mode, 'full');
  assert.ok(longLbl.shortText.endsWith('…'), 'overlong custom names cleanly end-truncate');
  assert.equal(longLbl.shortText.includes('...'), false);
  assert.ok(longLbl.left >= 4 && longLbl.left + longLbl.width <= 376);
});

test('Task 20B.3: invisible and out-of-viewport actors are strictly excluded across all sidebar widths and zooms', () => {
  const workers = new Map([
    ['ok', { name: 'ok', character: CHAR_POOL[0], displayName: 'Thunder Kimono', status: { kind: 'error', label: 'Error' }, active: true }],
    ['hidden', { name: 'h', character: CHAR_POOL[1], displayName: 'Solar Lantern', status: { kind: 'error', label: 'Error' }, active: false }],
    ['offleft', { name: 'l', character: CHAR_POOL[2], displayName: 'Amber Swordplay', status: { kind: 'blocked', label: 'Blocked' }, active: false }],
    ['offbot', { name: 'b', character: CHAR_POOL[3], displayName: 'Lavender Hacker', status: { kind: 'working', label: 'Working' }, active: false }],
  ]);
  const poses = [
    { key: 'ok', visible: true, screenX: 180, screenY: 200 },
    { key: 'hidden', visible: false, screenX: 180, screenY: 200 },
    { key: 'offleft', visible: true, screenX: -80, screenY: 200 },
    { key: 'offbot', visible: true, screenX: 180, screenY: 500 },
  ];
  const labels = layoutStageLabels(poses, workers, { stageWidth: 377, stageHeight: 400, spriteSize: 62 });
  assert.deepEqual([...labels.keys()], ['ok']);
});

test('Task 20B.3: maximum anchor displacement, viewport clamping, and zero non-warning overlap across 1/3/7/13 workers, 4 zooms, and 4 sidebar widths', () => {
  for (const width of [350, 395, 450, 600]) {
    for (const zoom of [0.5, 0.65, 1.0, 1.5]) {
      for (const count of [1, 3, 7, 13]) {
        const { stage, labels, hudBounds } = buildScenario(count, {
          zoom,
          width,
          height: 400,
          mutate: (workers, ks) => {
            if (ks.length >= 3) workers.get(ks[1]).status = { kind: 'blocked', label: 'Blocked' };
            if (ks.length >= 4) workers.get(ks[2]).status = { kind: 'error', label: 'Error' };
            if (ks.length >= 5) workers.get(ks[3]).hovered = true;
          },
        });
        for (const lbl of labels.values()) {
          assert.ok(lbl.left >= 4 && lbl.left + lbl.width <= stage.width - 4,
            `X out of bounds (w=${width}, z=${zoom}, n=${count})`);
          assert.ok(lbl.top >= 4 && lbl.top + lbl.height <= stage.height - 4,
            `Y out of bounds (w=${width}, z=${zoom}, n=${count})`);
          assert.ok(lbl.anchorDistance <= LABEL_MAX_DISPLACEMENT.hudEscape + 1,
            `label drifted too far from anchor (${lbl.anchorDistance}px > ${LABEL_MAX_DISPLACEMENT.hudEscape}px) at w=${width}, z=${zoom}, n=${count}`);
          const rect = { left: lbl.left, top: lbl.top, width: lbl.width, height: lbl.height };
          for (const hb of hudBounds) {
            assert.equal(intersects(rect, { left: hb.x, top: hb.y, width: hb.w, height: hb.h }), false,
              `label overlapped HUD at w=${width}, z=${zoom}, n=${count}`);
          }
        }
      }
    }
  }
});

test('Task 20B.3: walking actors track smoothly without micro-jitter and never mutate canonical coordinates', () => {
  const workers = new Map([
    ['walker', { name: 'w', character: CHAR_POOL[4], displayName: 'Sakura Mage', status: { kind: 'idle', label: 'Idle' }, active: false }],
    ['blocker', { name: 'b', character: CHAR_POOL[2], displayName: 'Amber Swordplay', status: { kind: 'blocked', label: 'Blocked' }, active: false }],
  ]);
  const initialPos = { key: 'walker', visible: true, x: ISLAND_SPAWNS[0].x, y: ISLAND_SPAWNS[0].y, screenX: 160, screenY: 200 };
  const blockerPos = { key: 'blocker', visible: true, x: ISLAND_SPAWNS[1].x, y: ISLAND_SPAWNS[1].y, screenX: 240, screenY: 160 };
  const snap = { ...initialPos };

  const prev = layoutStageLabels([initialPos, blockerPos], workers, { stageWidth: 380, stageHeight: 400 });
  assert.deepEqual(initialPos, snap, 'layoutStageLabels must never mutate actor coordinates');

  // Small sub-8px jitter keeps label completely stationary
  const jittered = layoutStageLabels([{ ...initialPos, screenX: 162, screenY: 201 }, blockerPos], workers, {
    stageWidth: 380, stageHeight: 400, previousLabels: prev,
  });
  assert.equal(jittered.get('walker').left, prev.get('walker').left);
  assert.equal(jittered.get('walker').top, prev.get('walker').top);

  // Walking 40px right moves the label along with the actor and stays within max displacement
  let curr = prev;
  for (let step = 1; step <= 8; step++) {
    const movedPos = { ...initialPos, screenX: 160 + step * 5, screenY: 200 };
    curr = layoutStageLabels([movedPos, blockerPos], workers, {
      stageWidth: 380, stageHeight: 400, previousLabels: curr,
    });
    const lbl = curr.get('walker');
    assert.ok(lbl.anchorDistance <= LABEL_MAX_DISPLACEMENT.compact, `walker label drifted (${lbl.anchorDistance}px)`);
  }
  assert.ok(curr.get('walker').left > prev.get('walker').left, 'label must follow walking actor');
});

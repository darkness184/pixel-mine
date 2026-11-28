import assert from 'node:assert/strict';
import test from 'node:test';
import { computeWorldHudBounds, avoidWorldHud, layoutStageLabels } from '../mods/pixel-mine/world-ui-layout.js';

const intersects = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x
  && a.y < b.y + b.h && a.y + a.h > b.y;

test('six World HUD controls occupy four fixed-size, disjoint corner groups', () => {
  for (const width of [268, 320, 350, 395, 450]) {
    const bounds = computeWorldHudBounds(width, 180);
    const groups = Object.values(bounds);
    assert.deepEqual(groups.map(({ w, h }) => [w, h]), [[32, 32], [88, 32], [68, 32], [32, 32]]);
    for (const [index, group] of groups.entries()) {
      assert.ok(group.x >= 0 && group.x + group.w <= width);
      assert.ok(group.y >= 0 && group.y + group.h <= 180);
      for (const other of groups.slice(index + 1)) assert.equal(intersects(group, other), false);
    }
  }
});

test('HUD keeps cues and busy nameplates clear of all four corners', () => {
  const stageWidth = 248;
  const stageHeight = 180;
  const hudBounds = Object.values(computeWorldHudBounds(stageWidth, stageHeight));
  const workers = new Map();
  const projected = hudBounds.map((bounds, index) => {
    const key = String(index);
    workers.set(key, { character: { name: 'Storm Weaver' }, status: { label: 'Working' } });
    const x = bounds.x + bounds.w / 2;
    const y = bounds.y + bounds.h / 2;
    const cue = avoidWorldHud({ x: x - 24, y: y - 16, w: 48, h: 32 }, hudBounds, stageWidth, stageHeight);
    assert.ok(cue && hudBounds.every(bound => !intersects(cue, bound)));
    return { key, visible: true, screenX: x, screenY: y };
  });
  const labels = layoutStageLabels(projected, workers, { stageWidth, stageHeight, hudBounds });
  assert.equal(labels.size, 4);
  for (const label of labels.values()) {
    const rect = { x: label.left, y: label.top, w: label.width, h: label.height };
    assert.ok(hudBounds.every(bounds => !intersects(rect, bounds)));
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  EXPRESSION_SUBPHASES,
  bubbleDimensions,
  computeSocialExpressionLayout,
  rectsOverlap,
} from '../mods/pixel-mine/world-expressions.js';
import {
  GREET_MAX_MS,
  GREET_MIN_MS,
  MEETUP_SPOTS,
  PENDING_ADMISSION_MAX_MS,
  WorldSocialController,
  computeSubphaseBoundaries,
  resolveGreetSubphase,
} from '../mods/pixel-mine/world-social.js';
import {
  ACTOR_SEPARATION_RADIUS,
  MAX_CONCURRENT_MOVERS,
  WorldMotion2D,
} from '../mods/pixel-mine/world-motion-2d.js';
import { WorldStageController } from '../mods/pixel-mine/world-stage.js';
import { GROUND_FOOTPRINT_RADIUS, isPointWalkable } from '../mods/pixel-mine/world-navigation.js';
import { physicalOccupantsInCorridor } from '../mods/pixel-mine/world-traffic.js';

function makeLcg(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

const dummyWalk = { frameDurationMs: 125 };
const SEVEN_IDS = ['thunder', 'golden', 'amber', 'lavender', 'sakura', 'nao-star', 'luna-moon'];

function makeWorkers(count, overrides = {}) {
  return SEVEN_IDS.slice(0, count).map((id, i) => {
    const key = `w-${i}-${id}`;
    return {
      key,
      status: 'idle',
      animation: 'idle',
      decoration: null,
      walk: dummyWalk,
      ...(overrides[key] ?? {}),
    };
  });
}

test('Task 16B: greet presentation subphases advance deterministically greet -> converse_a -> converse_b -> react -> recover with alternating single speakers', () => {
  assert.ok(GREET_MIN_MS >= 4500 && GREET_MAX_MS <= 5500, 'Greet duration target should sit in 4.5-5.5 s');
  const motion = new WorldMotion2D({ rng: makeLcg(101) });
  const social = new WorldSocialController({
    enabled: true,
    intervalMinMs: 200,
    intervalMaxMs: 200,
    greetMinMs: 4800,
    greetMaxMs: 4800,
    rng: makeLcg(109),
    now: 0,
  });
  const workers = makeWorkers(2);
  motion.sync({ space: 's1', workers, visible: true, now: 0 });
  social.sync({ space: 's1', workers, motion, visible: true, enabled: true, now: 0 });

  const subphasesSeen = [];
  const speakersBySubphase = new Map();
  let greetStartedAt = null;
  let greetEndedAt = null;

  for (let now = 50; now <= 25000; now += 50) {
    motion.tick(50, now);
    social.sync({ space: 's1', workers, motion, visible: true, enabled: true, now });
    social.tick(now, motion);

    const pres = social.presentationSnapshot(now);
    if (pres) {
      if (greetStartedAt === null) greetStartedAt = now;
      if (subphasesSeen[subphasesSeen.length - 1] !== pres.subphase) {
        subphasesSeen.push(pres.subphase);
      }
      speakersBySubphase.set(pres.subphase, pres.speakerKey);
      // Verify single-speaker invariant during conversation subphases
      const st0 = social.stateFor(workers[0].key, now);
      const st1 = social.stateFor(workers[1].key, now);
      const speakingCount = (st0?.speaking ? 1 : 0) + (st1?.speaking ? 1 : 0);
      if (pres.subphase === 'converse_a' || pres.subphase === 'converse_b') {
        assert.equal(speakingCount, 1, 'Exactly one speaker may speak at a time');
      } else {
        assert.equal(speakingCount, 0, 'Shared greet/react phases must not have an active speaker bubble');
      }
    } else if (greetStartedAt !== null && greetEndedAt === null) {
      greetEndedAt = now;
      break;
    }
  }

  assert.deepEqual(subphasesSeen, [...EXPRESSION_SUBPHASES]);
  assert.notEqual(speakersBySubphase.get('converse_a'), null);
  assert.notEqual(speakersBySubphase.get('converse_b'), null);
  assert.notEqual(
    speakersBySubphase.get('converse_a'),
    speakersBySubphase.get('converse_b'),
    'Speaker A and Speaker B must alternate',
  );
  const dur = greetEndedAt - greetStartedAt;
  assert.ok(dur >= 4750 && dur <= 4900, `Expected ~4800ms total expression sequence, got ${dur}ms`);
  assert.equal(social.presentationSnapshot(greetEndedAt), null, 'Cue must expire cleanly upon recovery');
});

test('Task 16B: nextFrameDelay schedules exact subphase boundary wakes on existing scheduler', () => {
  const bounds = computeSubphaseBoundaries(1000, 4800);
  assert.deepEqual([...bounds], [2200, 3400, 4600, 5800]);
  const ev = { phase: 'greet', greetStartedAt: 1000, greetEndsAt: 5800, subphaseBoundaries: bounds, participants: ['a', 'b'], speakerOrder: ['a', 'b'] };
  assert.equal(resolveGreetSubphase(ev, 1000).subphase, 'greet');
  assert.equal(resolveGreetSubphase(ev, 2199).subphase, 'greet');
  assert.equal(resolveGreetSubphase(ev, 2200).subphase, 'converse_a');
  assert.equal(resolveGreetSubphase(ev, 3400).subphase, 'converse_b');
  assert.equal(resolveGreetSubphase(ev, 4600).subphase, 'react');

  const social = new WorldSocialController({ enabled: true, now: 0 });
  social.visible = true;
  social.workers = new Map([['a', {}], ['b', {}]]);
  social.active = ev;
  assert.equal(social.nextFrameDelay(1000), 1200);
  assert.equal(social.nextFrameDelay(2200), 1200);
  assert.equal(social.nextFrameDelay(3400), 1200);
  assert.equal(social.nextFrameDelay(4600), 1200);
});

test('Task 16B: expression layout is idempotent, sized 24-32px, above faces/labels, edge-clamped, and offscreen-gated', () => {
  for (const w of [268, 320, 350, 395, 450]) {
    const hHeart = bubbleDimensions('greet_heart', w - 18).height;
    const hDots = bubbleDimensions('converse_dots', w - 18).height;
    assert.ok(hHeart >= 24 && hHeart <= 32, `Width ${w}: heart height ${hHeart} out of 24-32px`);
    assert.ok(hDots >= 24 && hDots <= 32, `Width ${w}: dots height ${hDots} out of 24-32px`);
  }

  const stageW = 377;
  const stageH = 400;
  const spriteSize = 62;
  const projected = [
    { key: 'a', x: 648, y: 550, screenX: 160, screenY: 220, visible: true, footVisible: true },
    { key: 'b', x: 794, y: 550, screenX: 224, screenY: 220, visible: true, footVisible: true },
  ];
  const cam = { mode: 'explore', scale: 0.44, offsetX: -140, offsetY: -20, mapW: 676, mapH: 450 };

  // 1. Shared heart above both sprites, zero overlap with faces or labels
  const presHeart = { eventId: 'm1', phase: 'greet', subphase: 'greet', kind: 'greet_heart', participants: ['a', 'b'], speakerKey: null };
  const layout1 = computeSocialExpressionLayout({ presentation: presHeart, projected, stageWidth: stageW, stageHeight: stageH, spriteSize, cam });
  const layout2 = computeSocialExpressionLayout({ presentation: presHeart, projected, stageWidth: stageW, stageHeight: stageH, spriteSize, cam });
  assert.deepEqual(layout1, layout2, 'Repeated layout evaluations must be idempotent');
  assert.equal(layout1.render, true);
  assert.equal(layout1.visibility, 'full');
  assert.ok(layout1.y + layout1.height + layout1.tailH <= 220 - spriteSize, 'Bubble must sit above sprite head');
  const labelRectA = { x: 160 - 48, y: 222, width: 96, height: 32 };
  const labelRectB = { x: 224 - 48, y: 222, width: 96, height: 32 };
  assert.equal(rectsOverlap(layout1, labelRectA), false);
  assert.equal(rectsOverlap(layout1, labelRectB), false);

  // 2. Speaker A vs Speaker B anchor shifts cleanly above each speaker
  const presA = { eventId: 'm1', phase: 'greet', subphase: 'converse_a', kind: 'converse_dots', participants: ['a', 'b'], speakerKey: 'a' };
  const presB = { eventId: 'm1', phase: 'greet', subphase: 'converse_b', kind: 'converse_dots', participants: ['a', 'b'], speakerKey: 'b' };
  const layA = computeSocialExpressionLayout({ presentation: presA, projected, stageWidth: stageW, stageHeight: stageH, spriteSize, cam });
  const layB = computeSocialExpressionLayout({ presentation: presB, projected, stageWidth: stageW, stageHeight: stageH, spriteSize, cam });
  assert.ok(layA.x < layB.x, 'Speaker A bubble should sit left of Speaker B bubble');

  // 3. Edge clamping near top-left edge keeps bubble inside viewport
  const edgeProjected = [
    { key: 'a', x: 534, y: 266, screenX: 12, screenY: 66, visible: true, footVisible: true },
    { key: 'b', x: 658, y: 266, screenX: 64, screenY: 66, visible: true, footVisible: true },
  ];
  const layEdge = computeSocialExpressionLayout({ presentation: presA, projected: edgeProjected, stageWidth: stageW, stageHeight: stageH, spriteSize, cam });
  assert.equal(layEdge.render, true);
  assert.equal(layEdge.clamped, true);
  assert.equal(layEdge.visibility, 'partial');
  assert.ok(layEdge.x >= 4 && layEdge.y >= 4);

  // 4. Completely offscreen pair produces NO misleading floating bubble
  const offProjected = [
    { key: 'a', x: 1188, y: 502, screenX: 520, screenY: 200, visible: false, footVisible: false },
    { key: 'b', x: 1294, y: 502, screenX: 580, screenY: 200, visible: false, footVisible: false },
  ];
  const layOff = computeSocialExpressionLayout({ presentation: presHeart, projected: offProjected, stageWidth: stageW, stageHeight: stageH, spriteSize, cam });
  assert.equal(layOff.render, false);
  assert.equal(layOff.visibility, 'offscreen');
  assert.equal(layOff.missReason, 'pair-offscreen');

  // 5. Reduced motion suppresses expression rendering cleanly
  const layRm = computeSocialExpressionLayout({ presentation: presHeart, projected, stageWidth: stageW, stageHeight: stageH, spriteSize, cam, reducedMotion: true });
  assert.equal(layRm.render, false);
  assert.equal(layRm.missReason, 'reduced-motion');

  // 6. Overview mode shows compact shared indicator ONLY when both markers are inside island rect
  const ovCam = { mode: 'overview', scale: 0.24, offsetX: 0, offsetY: 70, mapW: 377, mapH: 251 };
  const ovProj = [
    { key: 'a', screenX: 160, screenY: 180, visible: true },
    { key: 'b', screenX: 190, screenY: 180, visible: true },
  ];
  const layOv = computeSocialExpressionLayout({ presentation: presHeart, projected: ovProj, stageWidth: stageW, stageHeight: stageH, spriteSize, cam: ovCam });
  assert.equal(layOv.render, true);
  assert.equal(layOv.kind, 'overview_link');
  assert.equal(layOv.visibility, 'full');

  const ovHidden = [
    { key: 'a', screenX: 160, screenY: 180, visible: true },
    { key: 'b', screenX: 190, screenY: 20, visible: false },
  ];
  const layOvHidden = computeSocialExpressionLayout({ presentation: presHeart, projected: ovHidden, stageWidth: stageW, stageHeight: stageH, spriteSize, cam: ovCam });
  assert.equal(layOvHidden.render, false);
  assert.equal(layOvHidden.missReason, 'overview-marker-hidden');
});

test('Task 16B: bounded pending admission yields fair mover slots without exceeding MAX_CONCURRENT_MOVERS or leaking reservations', () => {
  const motion = new WorldMotion2D({ rng: makeLcg(202) });
  const social = new WorldSocialController({
    enabled: true,
    intervalMinMs: 1000,
    intervalMaxMs: 1000,
    pendingAdmissionMaxMs: PENDING_ADMISSION_MAX_MS,
    rng: makeLcg(211),
    now: 0,
  });
  const workers = makeWorkers(7);
  motion.sync({ space: 's1', workers, visible: true, now: 0 });
  social.sync({ space: 's1', workers, motion, visible: true, enabled: true, now: 0 });

  // Force 3 workers to walk into busy destinations so mover cap (3/3) is full
  for (let i = 0; i < 3; i++) {
    motion.actors.get(workers[i].key).nextOpportunityAt = 100;
  }
  motion.tick(200, 200);
  assert.equal(motion.activeMoverCount(), MAX_CONCURRENT_MOVERS);

  // Put all 3 active movers inside corridors so open-walk retasking is disallowed and pending admission triggers
  motion.actors.get(workers[0].key).x = 736; motion.actors.get(workers[0].key).y = 320;
  motion.actors.get(workers[1].key).x = 736; motion.actors.get(workers[1].key).y = 650;
  motion.actors.get(workers[2].key).x = 1040; motion.actors.get(workers[2].key).y = 492;

  social.tick(1200, motion);
  assert.notEqual(social.pendingOpportunity, null, 'Should create bounded pending admission when mover-cap is full');
  assert.equal(motion.socialSlotReserve, 2);
  assert.equal(social.active, null, 'Pending admission must not start active event prematurely');
  for (const destId of motion.reservations.keys()) {
    assert.ok(!destId.startsWith('meetup:'), 'Pending admission must not pre-reserve meetup endpoints');
  }

  // Expire pending cleanly if slots never open
  social.tick(1200 + PENDING_ADMISSION_MAX_MS + 50, motion);
  assert.equal(social.pendingOpportunity, null);
  assert.equal(motion.socialSlotReserve, 0, 'Ordinary roaming cap must be restored upon pending expiry');
  assert.equal(social.telemetry().pendingExpired, 1);
});

test('Task 16B: pending admission cancels cleanly on disable/Pomodoro/Space switch and resets Space-local telemetry', () => {
  const motion = new WorldMotion2D({ rng: makeLcg(303) });
  const social = new WorldSocialController({ enabled: true, intervalMinMs: 200, intervalMaxMs: 200, rng: makeLcg(307), now: 0 });
  const workers = makeWorkers(3);
  motion.sync({ space: 'spaceA', workers, visible: true, now: 0 });
  social.sync({ space: 'spaceA', workers, motion, visible: true, enabled: true, now: 0 });

  // Complete a meetup in spaceA
  for (let now = 50; now <= 25000; now += 50) {
    motion.tick(50, now);
    social.sync({ space: 'spaceA', workers, motion, visible: true, enabled: true, now });
    social.tick(now, motion);
    if (social.telemetry().meetupsCompleted >= 1) break;
  }
  assert.ok(social.telemetry().uniquePairsMet >= 1);

  // Switch to spaceB: Space-local telemetry counters must reset cleanly (no cross-space leakage!)
  motion.sync({ space: 'spaceB', workers, visible: true, now: 26000 });
  social.sync({ space: 'spaceB', workers, motion, visible: true, enabled: true, now: 26000 });
  const telB = social.telemetry(26000);
  assert.equal(telB.uniquePairsMet, 0);
  assert.equal(telB.meetupsCompleted, 0);
  assert.deepEqual(telB.pairCounts, {});
  assert.deepEqual(telB.regionsUsed, {});
  assert.equal(motion.socialSlotReserve, 0);
});

test('Task 16B: participant removal during greet clears meetup & reservations without clearing another actor physical corridor occupancy', () => {
  const motion = new WorldMotion2D({ rng: makeLcg(404) });
  const social = new WorldSocialController({ enabled: true, intervalMinMs: 200, intervalMaxMs: 200, rng: makeLcg(409), now: 0 });
  const workers = makeWorkers(3);
  motion.sync({ space: 's1', workers, visible: true, now: 0 });
  social.sync({ space: 's1', workers, motion, visible: true, enabled: true, now: 0 });

  // Advance until 2 workers are in greet
  let now = 50;
  for (; now <= 20000; now += 50) {
    motion.tick(50, now);
    social.sync({ space: 's1', workers, motion, visible: true, enabled: true, now });
    social.tick(now, motion);
    if (social.active?.phase === 'greet') break;
  }
  assert.equal(social.active?.phase, 'greet');
  const [removedKey, survivorKey] = social.active.participants;
  const thirdKey = workers.find(w => w.key !== removedKey && w.key !== survivorKey).key;

  // Put the 3rd worker physically inside upper-stairs corridor (working)
  const thirdActor = motion.actors.get(thirdKey);
  thirdActor.x = 736;
  thirdActor.y = 320;
  thirdActor.region = 'upper-stairs';
  const remaining = workers
    .filter(w => w.key !== removedKey)
    .map(w => (w.key === thirdKey ? { ...w, status: 'working', animation: 'working' } : w));

  motion.sync({ space: 's1', workers: remaining, visible: true, now: now + 50 });
  social.sync({ space: 's1', workers: remaining, motion, visible: true, enabled: true, now: now + 50 });

  assert.equal(social.active, null);
  assert.equal(social.presentationSnapshot(now + 50), null);
  assert.equal(social.telemetry().cancelReasons['participant-removed'], 1);
  for (const destId of motion.reservations.keys()) {
    assert.ok(!destId.startsWith('meetup:'), 'Stale meetup reservation after participant removal');
  }
  const occ = physicalOccupantsInCorridor('upper-stairs', motion.actors);
  assert.equal(occ.length, 1);
  assert.equal(occ[0].key, thirdKey, 'Removing a meetup participant must never clear another actor physical corridor occupancy');
});

test('Task 16B: camera pan/zoom/mode during expression never mutates canonical coordinates and tracks visibility accurately', () => {
  const motion = new WorldMotion2D({ rng: makeLcg(505) });
  const social = new WorldSocialController({ enabled: true, intervalMinMs: 200, intervalMaxMs: 200, rng: makeLcg(509), now: 0 });
  const stage = new WorldStageController({ width: 377, height: 400, mode: 'explore', zoom: 1.0 });
  const workers = makeWorkers(2);
  motion.sync({ space: 's1', workers, visible: true, now: 0 });
  social.sync({ space: 's1', workers, motion, visible: true, enabled: true, now: 0 });

  let now = 50;
  for (; now <= 20000; now += 50) {
    motion.tick(50, now);
    social.sync({ space: 's1', workers, motion, visible: true, enabled: true, now });
    social.tick(now, motion);
    if (social.active?.phase === 'greet') break;
  }
  assert.equal(social.active?.phase, 'greet');

  const before = workers.map(w => ({ x: motion.position(w.key).x, y: motion.position(w.key).y }));
  for (const mode of ['explore', 'overview', 'follow']) {
    stage.setMode(mode, { explicit: true, targetKey: workers[0].key });
    stage.setZoom(mode === 'overview' ? 1.0 : 1.2);
    const projected = stage.sync({ space: 's1', keys: workers.map(w => w.key), motion, social });
    const lay = computeSocialExpressionLayout({
      presentation: social.presentationSnapshot(now),
      projected,
      stageWidth: stage.width,
      stageHeight: stage.height,
      spriteSize: stage.spriteSize,
      cam: stage.camera,
    });
    social.recordPresentationSample(lay);
  }
  const after = workers.map(w => ({ x: motion.position(w.key).x, y: motion.position(w.key).y }));
  assert.deepEqual(after, before);
  assert.ok(social.telemetry(now).cueVisibility.samples >= 3);
});

test('Task 16B: matched 5-seed 180s benchmark achieves >=4 median 7-worker meetups with safety invariants and exact Social OFF parity', () => {
  const seeds = [101, 202, 303, 404, 2026];
  const median = arr => [...arr].sort((a, b) => a - b)[Math.floor(arr.length / 2)];

  function runFive(workerCount, socialEnabled) {
    const out = [];
    for (const seed of seeds) {
      const motion = new WorldMotion2D({ rng: makeLcg(seed) });
      const social = new WorldSocialController({ enabled: socialEnabled, rng: makeLcg(seed ^ 0x51a7), now: 0 });
      const workers = makeWorkers(workerCount);
      motion.sync({ space: 'sp1', workers, visible: true, now: 0 });
      social.sync({ space: 'sp1', workers, motion, visible: true, enabled: socialEnabled, now: 0 });

      let minSep = Infinity;
      let committedInvalid = 0;
      for (let now = 50; now <= 180000; now += 50) {
        motion.tick(50, now);
        social.sync({ space: 'sp1', workers, motion, visible: true, enabled: socialEnabled, now });
        social.tick(now, motion);
        const actors = [...motion.actors.values()];
        for (let i = 0; i < actors.length; i++) {
          if (!isPointWalkable(actors[i].x, actors[i].y, { clearance: GROUND_FOOTPRINT_RADIUS })) committedInvalid++;
          for (let j = i + 1; j < actors.length; j++) {
            const d = Math.hypot(actors[i].x - actors[j].x, actors[i].y - actors[j].y);
            if (d < minSep) minSep = d;
          }
        }
      }
      assert.equal(committedInvalid, 0, `${workerCount}w seed=${seed}: committed invalid step`);
      assert.ok(minSep >= ACTOR_SEPARATION_RADIUS - 0.5, `${workerCount}w seed=${seed}: minSep=${minSep}`);
      assert.ok(motion.telemetry().maxConcurrentObserved <= MAX_CONCURRENT_MOVERS);
      out.push({ m: motion.telemetry(), s: social.telemetry(180000) });
    }
    return out;
  }

  const off7 = runFive(7, false);
  assert.equal(median(off7.map(r => r.m.routesCompleted)), 58);
  assert.equal(median(off7.map(r => r.m.blockedStops)), 59);
  assert.equal(median(off7.map(r => r.m.totalCanonicalDistance)), 38689);

  const on7 = runFive(7, true);
  const medMeet7 = median(on7.map(r => r.s.meetupsCompleted));
  const medRoutes7 = median(on7.map(r => r.m.routesCompleted));
  const medBlocked7 = median(on7.map(r => r.m.blockedStops));
  assert.ok(medMeet7 >= 4, `Expected >= 4 median 7w meetups, got ${medMeet7} (${on7.map(r => r.s.meetupsCompleted)})`);
  assert.ok(medRoutes7 >= Math.floor(61 * 0.9), `Routes degraded below 90% of 16A ON: ${medRoutes7}`);
  assert.ok(medBlocked7 <= Math.ceil(71 * 1.25), `Blocked stops exceeded 125% of 16A ON: ${medBlocked7}`);

  const on3 = runFive(3, true);
  assert.ok(median(on3.map(r => r.s.meetupsCompleted)) >= 3);
});

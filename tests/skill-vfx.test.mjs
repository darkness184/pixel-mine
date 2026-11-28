import assert from 'node:assert/strict';
import test from 'node:test';
import { AnimController } from '../mods/pixel-mine/chibi-anim.js';
import { PACK_FRAME_MS } from '../mods/pixel-mine/character-pack.js';
import { SkillVFXController } from '../mods/pixel-mine/skill-vfx.js';
import { initialClock, transition } from '../mods/pixel-mine/timer.js';

const key = '["pane","terminal"]';
function fixture(character = 'thunder') {
  const animation = new AnimController({ frameDurations: PACK_FRAME_MS });
  const effects = new SkillVFXController();
  const workers = new Map([[key, character]]);
  const sync = (options = {}) => effects.sync({ space: 'mine', enabled: true, visible: true,
    reducedMotion: false, workers, animation, ...options });
  const status = value => animation.applyStatus(key, value, event => effects.trigger(key, character, event));
  const tick = ms => { animation.tick(ms); sync(); };
  sync();
  status('idle');
  return { animation, effects, workers, sync, status, tick };
}

test('all seven characters register once and unknown characters have no native skill effect', () => {
  const { effects } = fixture();
  for (const id of ['unknown-miner', '', 'retired-sora']) {
    assert.equal(effects.trigger(key, id, 'skill'), false);
  }
  for (const id of ['thunder', 'golden', 'amber', 'lavender', 'sakura', 'nao-star', 'luna-moon']) {
    assert.equal(effects.trigger(key, id, 'skill'), true);
    assert.equal(effects.trigger(key, id, 'skill'), false);
    effects.clear();
  }
});

for (const [character, highlight] of [
  ['golden', '#FFF3A1'],
  ['amber', '#FFD284'],
  ['lavender', '#FFD8F5'],
  ['sakura', '#FFE3F1'],
  ['nao-star', '#FFF6B8'],
  ['luna-moon', '#D6F4FF'],
  ['prism-hanfu', '#A5F3FC'],
]) {
  test(character + ' synchronizes bounded charge, release, and impact to the sprite burst', () => {
    const { animation, effects, status, tick } = fixture(character);
    status('working');
    assert.equal(effects.trigger(key, character, 'skill'), false);
    for (let elapsed = 0; elapsed < 680; elapsed++) {
      if (elapsed) tick(1);
      const { phase, pieces } = effects.sample(key, animation);
      assert.equal(phase, elapsed < 232 ? 'charge' : elapsed < 456 ? 'release' : 'impact');
      assert.ok(pieces.length > 0 && pieces.length <= 24);
      assert.ok(pieces.some(p => p.color === highlight));
      assert.ok(pieces.every(p => p.x >= 0 && p.y >= 0 && p.x + p.w <= 84 && p.y + p.h <= 84 &&
        p.opacity >= 0 && p.opacity <= 1));
    }
    tick(1);
    for (let i = 0; i < 41; i++) { status('working'); tick(500); }
    assert.equal(animation.stateFor(key), 'work');
    assert.equal(effects.nextFrameDelay(), null);
  });

  test(character + ' victory plays once and an error interrupts a subsequent effect', () => {
    const { animation, effects, status, tick } = fixture(character);
    status('working');
    status('done');
    const { phase, pieces } = effects.sample(key, animation);
    assert.equal(phase, 'victory');
    assert.ok(pieces.some(p => p.color === highlight));
    tick(800);
    status('done');
    assert.equal(effects.sample(key, animation), undefined);
    status('idle');
    status('working');
    status('error');
    assert.equal(effects.sample(key, animation), undefined);
    tick(1);
    assert.equal(effects.nextFrameDelay(), null);
  });
}

test('simultaneous Golden and Amber releases use independent geometry', () => {
  const { animation, effects, workers, status, sync, tick } = fixture('golden');
  const amber = 'amber-pane';
  workers.set(amber, 'amber');
  animation.applyStatus(amber, 'idle');
  status('working');
  tick(100);
  animation.applyStatus(amber, 'working', event => effects.trigger(amber, 'amber', event));
  tick(250);
  const goldenRelease = effects.sample(key, animation);
  const amberRelease = effects.sample(amber, animation);
  assert.equal(goldenRelease.phase, 'release');
  assert.equal(amberRelease.phase, 'release');
  assert.ok(goldenRelease.pieces.some(p => p.y < 20));
  assert.ok(amberRelease.pieces.every(p => p.y >= 36));
  assert.ok(amberRelease.pieces.some(p => p.y >= 74 && p.w >= 10));
  assert.ok(amberRelease.pieces.every(p => p.y + p.h <= 75), 'slash stays on or above the platform');
  animation.applyStatus(amber, 'blocked');
  sync();
  assert.equal(effects.sample(amber, animation), undefined);
  assert.deepEqual(effects.sample(key, animation), goldenRelease);
  workers.delete(key);
  sync();
  assert.equal(effects.nextFrameDelay(), null);
});

test('Lavender digital sakura and Sakura floral staff use distinct shapes, palettes, and clearance', () => {
  const lavenderColors = new Set(['#EC77CF', '#B77BEE', '#FFD8F5', '#5E2B88']);
  const sakuraColors = new Set(['#E85E96', '#F29AC7', '#FFE3F1', '#C94A82']);
  const { animation, effects, workers, status, sync, tick } = fixture('lavender');
  const sakuraKey = 'sakura-pane';
  workers.set(sakuraKey, 'sakura');
  animation.applyStatus(sakuraKey, 'idle');

  const overlaps = (p, x0, y0, x1, y1) => p.x < x1 && p.x + p.w > x0 && p.y < y1 && p.y + p.h > y0;

  status('working');
  tick(100);
  animation.applyStatus(sakuraKey, 'working', event => effects.trigger(sakuraKey, 'sakura', event));

  const lCharge = effects.sample(key, animation);
  const sCharge = effects.sample(sakuraKey, animation);
  assert.equal(lCharge.phase, 'charge');
  assert.equal(sCharge.phase, 'charge');
  assert.ok(lCharge.pieces.every(p => lavenderColors.has(p.color)));
  assert.ok(sCharge.pieces.every(p => sakuraColors.has(p.color)));
  assert.ok(lCharge.pieces.filter(p => !p.back).every(p => !overlaps(p, 30, 22, 58, 45)), 'Lavender charge leaves face clear');
  assert.ok(lCharge.pieces.filter(p => !p.back).every(p => !overlaps(p, 43, 52, 61, 65)), 'Lavender charge leaves laptop clear');
  assert.ok(sCharge.pieces.some(p => p.y >= 64), 'Sakura charge forms a lower floral magic circle');
  assert.ok(sCharge.pieces.every(p => p.y + p.h <= 76), 'Sakura stays clear of status labels');

  tick(250);
  const lRelease = effects.sample(key, animation);
  const sRelease = effects.sample(sakuraKey, animation);
  assert.equal(lRelease.phase, 'release');
  assert.equal(sRelease.phase, 'release');
  assert.ok(lRelease.pieces.every(p => lavenderColors.has(p.color)));
  assert.ok(sRelease.pieces.every(p => sakuraColors.has(p.color)));
  assert.ok(lRelease.pieces.filter(p => !p.back).every(p => !overlaps(p, 30, 22, 58, 45)), 'Lavender release leaves face clear');
  assert.ok(lRelease.pieces.filter(p => !p.back).every(p => !overlaps(p, 43, 52, 61, 65)), 'Lavender release leaves laptop clear');
  assert.ok(lRelease.pieces.some(p => (p.w >= 5 && p.h <= 2) || (p.w <= 2 && p.h >= 4)), 'Lavender uses angular digital bars');
  assert.ok(sRelease.pieces.every(p => p.w <= 4 && p.h <= 3), 'Sakura uses compact petals and highlights');
  assert.ok(sRelease.pieces.every(p => p.y + p.h <= 76));

  tick(220);
  const lImpact = effects.sample(key, animation);
  const sImpact = effects.sample(sakuraKey, animation);
  assert.equal(lImpact.phase, 'impact');
  assert.equal(sImpact.phase, 'impact');
  assert.ok(lImpact.pieces.every(p => p.w === p.h && p.w <= 3), 'Lavender holo fragments into tiny squares');
  assert.ok(sImpact.pieces.some(p => p.w !== p.h), 'Sakura scatters directional petals');
  assert.ok(sImpact.pieces.every(p => p.y + p.h <= 76));

  // Interrupt Sakura with blocked and ensure Lavender finishes cleanly
  animation.applyStatus(sakuraKey, 'blocked');
  sync();
  assert.equal(effects.sample(sakuraKey, animation), undefined);
  assert.equal(effects.sample(key, animation).phase, 'impact');
  tick(150);
  assert.equal(effects.sample(key, animation), undefined);
  assert.equal(effects.nextFrameDelay(), null);
});

test('Nao Star celestial starfall and Luna Moon lunar eclipse have distinct geometry, motion, palettes, and simultaneous execution', () => {
  const { animation, effects, workers, status, sync, tick } = fixture('nao-star');
  const lunaKey = '["pane","luna"]';
  workers.set(lunaKey, 'luna-moon');
  animation.applyStatus(lunaKey, 'idle');
  sync();

  status('working');
  tick(60);
  animation.applyStatus(lunaKey, 'working', event => effects.trigger(lunaKey, 'luna-moon', event));
  tick(40);

  const naoCharge = effects.sample(key, animation);
  const lunaChargeEarly = effects.sample(lunaKey, animation);
  assert.equal(naoCharge.phase, 'charge');
  assert.equal(lunaChargeEarly.phase, 'charge');

  const naoColors = new Set(naoCharge.pieces.map(p => p.color));
  const lunaColors = new Set(lunaChargeEarly.pieces.map(p => p.color));
  for (const color of naoColors) assert.equal(lunaColors.has(color), false);
  assert.ok(naoCharge.pieces.some(p => p.back && p.w === 3 && p.h === 2 && p.y < 30), 'Nao renders constellation links in charge');

  tick(100);
  const lunaChargeLate = effects.sample(lunaKey, animation);
  assert.equal(lunaChargeLate.phase, 'charge');
  assert.notDeepEqual(lunaChargeEarly.pieces, lunaChargeLate.pieces, 'Luna orbital pieces rotate during charge');

  tick(150);
  const naoReleaseStart = effects.sample(key, animation);
  const lunaRelease = effects.sample(lunaKey, animation);
  assert.equal(naoReleaseStart.phase, 'release');
  assert.equal(lunaRelease.phase, 'release');
  assert.ok(lunaRelease.pieces.some(p => p.color === '#1E4E79'), 'Luna eclipse rim accents curved crescent sweep');
  const lunaYs = lunaRelease.pieces.map(p => p.y);
  assert.ok(Math.max(...lunaYs) - Math.min(...lunaYs) >= 34, 'Luna crescent sweeps across tall curved arc');

  tick(90);
  const naoReleaseEnd = effects.sample(key, animation);
  assert.equal(naoReleaseEnd.phase, 'release');
  const meteorStart = naoReleaseStart.pieces.find(p => !p.back && p.w === 4 && p.h === 4 && p.opacity === 1 && p.color === '#FFF6B8');
  const meteorEnd = naoReleaseEnd.pieces.find(p => !p.back && p.w === 4 && p.h === 4 && p.opacity === 1 && p.color === '#FFF6B8');
  assert.ok(meteorStart && meteorEnd);
  assert.ok(meteorEnd.x > meteorStart.x && meteorEnd.y > meteorStart.y, 'Nao meteor descends diagonally');

  tick(140);
  const naoImpact = effects.sample(key, animation);
  const lunaImpact = effects.sample(lunaKey, animation);
  assert.equal(naoImpact.phase, 'impact');
  assert.equal(lunaImpact.phase, 'impact');
  assert.equal(naoImpact.pieces.some(p => p.back && p.w === 3 && p.h === 2 && p.y <= 22), false, 'constellation lines clear in impact');
  assert.ok(naoImpact.pieces.every(p => p.opacity < 0.7 && p.y + p.h <= 76 && p.x + p.w <= 84));
  assert.ok(lunaImpact.pieces.every(p => p.opacity < 0.7 && p.y + p.h <= 76 && p.x + p.w <= 84));

  animation.applyStatus(key, 'blocked');
  sync();
  assert.equal(effects.sample(key, animation), undefined);
  assert.equal(effects.sample(lunaKey, animation)?.phase, 'impact');

  animation.applyStatus(lunaKey, 'done', event => effects.trigger(lunaKey, 'luna-moon', event));
  sync();
  const lunaVictory = effects.sample(lunaKey, animation);
  assert.equal(lunaVictory.phase, 'victory');
  assert.ok(lunaVictory.pieces.some(p => p.color === '#D6F4FF' && p.y <= 8), 'Luna crescent halo sits clear above face');
  assert.ok(lunaVictory.pieces.every(p => p.y + p.h <= 76 && p.x + p.w <= 84));
});

for (const character of ['lavender', 'sakura', 'nao-star', 'luna-moon']) {
  test(character + ' handles blocked, removal, visibility, space switch, reduced motion, and disable without duplicate timers', () => {
    for (const state of ['blocked', 'error']) {
      const f = fixture(character);
      f.status('working');
      f.status(state);
      assert.equal(f.effects.sample(key, f.animation), undefined);
      f.sync();
      assert.equal(f.effects.nextFrameDelay(), null);
    }

    for (const change of [{ space: 'another' }, { visible: false }, { reducedMotion: true }, { enabled: false }]) {
      const f = fixture(character);
      f.status('working');
      f.sync(change);
      f.sync();
      f.status('working');
      assert.equal(f.effects.sample(key, f.animation), undefined);
      assert.equal(f.effects.nextFrameDelay(), null);
    }

    const removed = fixture(character);
    removed.status('working');
    assert.equal(removed.effects.nextFrameDelay(), 45);
    removed.workers.delete(key);
    removed.sync();
    assert.equal(removed.effects.nextFrameDelay(), null);
    removed.effects.close();
    assert.equal(removed.effects.trigger(key, character, 'skill'), false);
  });
}

test('an Idle-to-Working transition plays charge, release and impact once in sprite time', () => {
  const { animation, effects, status, tick } = fixture();
  status('working');
  assert.equal(effects.sample(key, animation).phase, 'charge');
  assert.equal(effects.nextFrameDelay(), 45);
  tick(250);
  assert.equal(effects.sample(key, animation).phase, 'release');
  tick(220);
  assert.equal(effects.sample(key, animation).phase, 'impact');
  tick(210);
  assert.equal(animation.stateFor(key), 'work');
  for (let i = 0; i < 40; i++) { status('working'); tick(500); }
  assert.equal(effects.sample(key, animation), undefined);
  assert.equal(effects.nextFrameDelay(), null);
});

test('Focus-only work produces no skill effects', () => {
  const { animation, effects, sync } = fixture();
  animation.applyPomodoro(transition(initialClock(), 'start', 0), 0);
  sync();
  assert.equal(animation.stateFor(key), 'work');
  assert.equal(effects.sample(key, animation), undefined);
});

test('real completion replaces lightning with a victory aura once', () => {
  const { animation, effects, status, tick } = fixture();
  status('working');
  status('done');
  assert.equal(animation.stateFor(key), 'happy');
  assert.equal(effects.sample(key, animation).phase, 'victory');
  tick(800);
  status('done');
  assert.equal(effects.sample(key, animation), undefined);
});

for (const state of ['blocked', 'error']) {
  test(state + ' interrupts the effect before the next draw', () => {
    const { animation, effects, sync, status } = fixture();
    status('working');
    status(state);
    assert.equal(effects.sample(key, animation), undefined);
    sync();
    assert.equal(effects.nextFrameDelay(), null);
  });
}

for (const change of [{ space: 'another' }, { visible: false }, { reducedMotion: true }, { enabled: false }]) {
  test(JSON.stringify(change) + ' clears active effects without replay on return', () => {
    const { animation, effects, sync, status } = fixture();
    status('working');
    sync(change);
    sync();
    status('working');
    assert.equal(effects.sample(key, animation), undefined);
    assert.equal(effects.nextFrameDelay(), null);
  });
}

test('theme redraw preserves the phase but removing or replacing a worker clears it', () => {
  const { animation, effects, sync, status, tick, workers } = fixture();
  status('working');
  tick(270);
  sync({ theme: 'thunder-shrine' });
  assert.equal(effects.sample(key, animation).phase, 'release');
  workers.set(key, 'amber');
  sync();
  assert.equal(effects.nextFrameDelay(), null);
  workers.delete(key);
  sync();
  effects.close();
  assert.equal(effects.nextFrameDelay(), null);
});

test('removal and teardown clear active effects and their timer request', () => {
  const removed = fixture();
  removed.status('working');
  removed.workers.delete(key);
  removed.sync();
  assert.equal(removed.effects.nextFrameDelay(), null);

  const closed = fixture();
  closed.status('working');
  closed.effects.close();
  assert.equal(closed.effects.nextFrameDelay(), null);
  assert.equal(closed.effects.trigger(key, 'thunder', 'skill'), false);
});

test('Storm Weaver (thunder) emits coherent cyan lightning palette across charge, release, impact, and victory', () => {
  const allowed = new Set(['#38BDF8', '#BAE6FD', '#0C2D48', '#7DD3FC']);
  const legacyViolet = new Set(['#A14CFF', '#DEC0FF', '#260941', '#C3AAFF']);
  const { animation, effects, status, tick } = fixture('thunder');
  status('working');
  const seen = new Set();
  for (const ms of [0, 250, 220]) {
    if (ms) tick(ms);
    const sample = effects.sample(key, animation);
    assert.ok(sample && sample.pieces.length > 0);
    for (const p of sample.pieces) {
      assert.ok(allowed.has(p.color), `unexpected Storm Weaver skill color: ${p.color}`);
      assert.equal(legacyViolet.has(p.color), false, `legacy violet leaked: ${p.color}`);
      seen.add(p.color);
    }
  }
  assert.ok(seen.has('#38BDF8') && seen.has('#BAE6FD') && seen.has('#0C2D48') && seen.has('#7DD3FC'));
  status('done');
  const victory = effects.sample(key, animation);
  assert.equal(victory.phase, 'victory');
  assert.ok(victory.pieces.every(p => p.color === '#7DD3FC'));
});

test('each stage emits bounded geometry relative to an 84px World sprite', () => {
  const { animation, effects, status, tick } = fixture();
  status('working');
  for (const ms of [0, 250, 220]) {
    tick(ms);
    const { pieces } = effects.sample(key, animation);
    assert.ok(pieces.length > 0 && pieces.length <= 24);
    for (const p of pieces) {
      assert.ok(p.x >= 0 && p.y >= 0 && p.x + p.w <= 84 && p.y + p.h <= 84);
      assert.ok(p.opacity >= 0 && p.opacity <= 1);
    }
  }
});

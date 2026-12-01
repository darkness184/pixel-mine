import test from 'node:test';
import assert from 'node:assert/strict';

import {
  BOAT_PREFERENCES,
  KNOWN_ZONES_V1,
  PERSONALITY_SCHEMA_VERSION,
  PERSONALITY_STORAGE_PREFIX,
  PERSONALITY_TRAITS,
  PersonalityStore,
  REACTION_INTENSITIES,
  WATER_PREFERENCES,
  generatePersonalityProfile,
  normalizePersonalityProfile,
  personalityStorageKey,
} from '../mods/pixel-mine/world-personality.js';
import {
  REACTION_CATALOG,
  REACTION_IDS,
  WorldReactionState,
  evaluateInteractionEligibility,
  resolveReactionAsset,
  selectReaction,
} from '../mods/pixel-mine/world-reactions.js';
import { WALKABLE_REGIONS } from '../mods/pixel-mine/world-navigation.js';

function makeSeededRng(seed = 1337) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  let writes = 0;
  return {
    map,
    get writes() { return writes; },
    read: key => (map.has(key) ? structuredClone(map.get(key)) : undefined),
    write: (key, val) => {
      writes++;
      map.set(key, structuredClone(val));
    },
  };
}

test('23B: initial personality generation runs once, persists by character ID, and never writes during render reads', () => {
  const storage = makeMemoryStorage({
    'pixel-mine.character-names.v1.["s1","t1"]': 'Custom Name',
    'pixel-mine.pick.s1.t1': 'sakura',
    'unrelated.pref': { keep: true },
  });
  let rngCalls = 0;
  const rng = () => { rngCalls++; return makeSeededRng(42 + rngCalls)(); };
  const store = new PersonalityStore({ read: storage.read, write: storage.write, rng });

  // Pure render-time get() before init returns null and never writes or calls RNG
  assert.equal(store.get('sakura'), null);
  assert.equal(storage.writes, 0);
  assert.equal(rngCalls, 0);

  // Explicit init generates and persists once
  const init1 = store.ensureInitialized('sakura');
  assert.equal(init1.ok, true);
  assert.equal(init1.created, true);
  assert.equal(storage.writes, 1);
  assert.equal(init1.profile.version, PERSONALITY_SCHEMA_VERSION);
  assert.equal(init1.profile.characterId, 'sakura');
  assert.ok(PERSONALITY_TRAITS.includes(init1.profile.trait));
  assert.ok(WATER_PREFERENCES.includes(init1.profile.waterPreference));
  assert.ok(REACTION_INTENSITIES.includes(init1.profile.reactionIntensity));
  assert.ok(BOAT_PREFERENCES.includes(init1.profile.boatPreference));
  assert.ok(init1.profile.favoriteZones.length >= 1);
  // No favorite/disliked overlap
  for (const z of init1.profile.favoriteZones) {
    assert.ok(!init1.profile.dislikedZones.includes(z));
    assert.ok(KNOWN_ZONES_V1.includes(z));
  }

  // Repeated render reads perform zero randomization and zero writes
  const writesBefore = storage.writes;
  const rngBefore = rngCalls;
  for (let i = 0; i < 25; i++) {
    assert.deepEqual(store.get('sakura'), init1.profile);
  }
  assert.equal(storage.writes, writesBefore);
  assert.equal(rngCalls, rngBefore);

  // Simulated restart loads identical profile without rerolling or rewriting
  const storeAfterRestart = new PersonalityStore({ read: storage.read, write: storage.write, rng: () => 0.99 });
  const init2 = storeAfterRestart.ensureInitialized('sakura');
  assert.equal(init2.ok, true);
  assert.equal(init2.created, false);
  assert.deepEqual(init2.profile, init1.profile);
  assert.equal(storage.writes, writesBefore);

  // Existing names, character picks, and unrelated storage remain intact
  assert.equal(storage.map.get('pixel-mine.character-names.v1.["s1","t1"]'), 'Custom Name');
  assert.equal(storage.map.get('pixel-mine.pick.s1.t1'), 'sakura');
  assert.deepEqual(storage.map.get('unrelated.pref'), { keep: true });
});

test('23B: customization, explicit reroll, conflict normalization, corrupt data, unsupported version, and write failure', () => {
  const storage = makeMemoryStorage({
    [personalityStorageKey('thunder')]: {
      version: 1,
      trait: 'INVALID_TRAIT',
      waterPreference: 'bogus',
      reactionIntensity: 'extreme',
      favoriteZones: ['torii-courtyard', 'nonexistent-zone', 'torii-courtyard'],
      dislikedZones: ['torii-courtyard', 'wooden-dock'], // overlaps favorite
      customized: true,
    },
    [personalityStorageKey('amber')]: {
      version: 99,
      trait: 'calm',
      futureField: 'preserve-me',
    },
  });
  const store = new PersonalityStore({ read: storage.read, write: storage.write, rng: makeSeededRng(7) });

  // Corrupt v1 profile normalizes cleanly without favorite/disliked overlap
  const norm = store.ensureInitialized('thunder');
  assert.equal(norm.ok, true);
  assert.ok(PERSONALITY_TRAITS.includes(norm.profile.trait));
  assert.deepEqual(norm.profile.favoriteZones, ['torii-courtyard']);
  assert.deepEqual(norm.profile.dislikedZones, ['wooden-dock']);

  // Unsupported future version is protected (never overwritten on init, customize, or reroll)
  const writesBeforeAmber = storage.writes;
  const futureRes = store.ensureInitialized('amber');
  assert.equal(futureRes.ok, true);
  assert.equal(futureRes.unsupportedVersion, true);
  assert.equal(storage.writes, writesBeforeAmber);
  assert.equal(store.customize('amber', { trait: 'shy' }).ok, false);
  assert.equal(store.reroll('amber').ok, false);
  assert.equal(storage.map.get(personalityStorageKey('amber')).version, 99);
  assert.equal(storage.map.get(personalityStorageKey('amber')).futureField, 'preserve-me');

  // Explicit customize persists across restart and strips conflicting disliked zone
  const cust = store.customize('thunder', {
    trait: 'shy',
    waterPreference: 'fearful',
    reactionIntensity: 'high',
    boatPreference: 'reluctant',
    favoriteZones: ['shrine-terrace', 'gazebo-plaza'],
    dislikedZones: ['shrine-terrace', 'workshop-path'],
  });
  assert.equal(cust.ok, true);
  assert.equal(cust.profile.customized, true);
  assert.equal(cust.profile.trait, 'shy');
  assert.deepEqual(cust.profile.favoriteZones, ['shrine-terrace', 'gazebo-plaza']);
  assert.deepEqual(cust.profile.dislikedZones, ['workshop-path']);

  const restarted = new PersonalityStore({ read: storage.read, write: storage.write, rng: makeSeededRng(999) });
  assert.deepEqual(restarted.get('thunder'), cust.profile);

  // Explicit reroll updates storage and resets customized flag
  const rerolled = restarted.reroll('thunder', { rng: makeSeededRng(12345) });
  assert.equal(rerolled.ok, true);
  assert.equal(rerolled.profile.customized, false);

  // Storage write failure returns ok: false without misleading success
  const failingStore = new PersonalityStore({
    read: () => undefined,
    write: () => { throw new Error('disk-full'); },
    rng: makeSeededRng(5),
  });
  const failInit = failingStore.ensureInitialized('sakura');
  assert.equal(failInit.ok, false);
  assert.equal(failInit.error, 'storage-write-failed');
  assert.equal(failingStore.customize('sakura', { trait: 'calm' }).ok, false);
  assert.equal(failingStore.reroll('sakura').ok, false);
});

test('23B: RNG boundary values (0, 0.999999, 1, NaN) and weighted proximity selection favor shy/avoidance', () => {
  for (const edge of [0, -0.5, 0.5, 0.999999, 1, 2, Number.NaN]) {
    const p = generatePersonalityProfile('luna-moon', { rng: () => edge });
    assert.ok(PERSONALITY_TRAITS.includes(p.trait));
    assert.ok(WATER_PREFERENCES.includes(p.waterPreference));
    assert.ok(REACTION_INTENSITIES.includes(p.reactionIntensity));
    assert.ok(BOAT_PREFERENCES.includes(p.boatPreference));

    const rx = selectReaction({
      trigger: 'proximity',
      profile: p,
      status: 'idle',
      verifiedAvailable: true,
      rng: () => edge,
    });
    assert.ok(rx && REACTION_IDS.includes(rx.id));
  }

  // Statistical bias check: for a shy character, shy/avoid/startled/hide dominate over curious
  const shyProfile = normalizePersonalityProfile({
    version: 1,
    trait: 'shy',
    waterPreference: 'shy',
    reactionIntensity: 'medium',
    favoriteZones: ['shrine-terrace'],
    dislikedZones: ['workshop-path'],
  }, 'sakura').profile;
  const rng = makeSeededRng(2026);
  const counts = {};
  for (let i = 0; i < 400; i++) {
    const picked = selectReaction({
      trigger: 'proximity',
      profile: shyProfile,
      status: 'idle',
      verifiedAvailable: true,
      rng,
    });
    counts[picked.id] = (counts[picked.id] ?? 0) + 1;
  }
  const shyAvoidTotal = (counts.shy_blush ?? 0) + (counts.avoid ?? 0) + (counts.startled ?? 0) + (counts.hide ?? 0);
  assert.ok(shyAvoidTotal > 350, `Expected shy/avoidance dominance, got ${JSON.stringify(counts)}`);
});

test('23B: status eligibility filtering, warning priority, intensity scaling, and reduced-motion fallback', () => {
  const idleElig = evaluateInteractionEligibility({ status: 'idle', verifiedAvailable: true });
  assert.equal(idleElig.canPickup, true);
  assert.equal(idleElig.canDisplace, true);
  assert.equal(idleElig.canBoardBoat, true);

  const workElig = evaluateInteractionEligibility({ status: 'working', verifiedAvailable: true });
  assert.equal(workElig.canPickup, true);
  assert.equal(workElig.canDisplace, false);
  assert.equal(workElig.canBoardBoat, false);

  for (const warnStatus of ['blocked', 'error']) {
    const e = evaluateInteractionEligibility({ status: warnStatus, verifiedAvailable: true });
    assert.equal(e.warningPriority, true);
    assert.equal(e.canPickup, false);
    assert.equal(e.canSwim, false);
    assert.equal(e.canBoardBoat, false);
    assert.equal(e.canDisplace, false);
    assert.equal(selectReaction({ trigger: 'held', status: warnStatus, verifiedAvailable: true }), null);
    assert.equal(selectReaction({ trigger: 'water', status: warnStatus, verifiedAvailable: true }), null);
    assert.equal(selectReaction({ trigger: 'boat', status: warnStatus, verifiedAvailable: true }), null);
    const prox = selectReaction({ trigger: 'proximity', status: warnStatus, verifiedAvailable: true, rng: () => 0.1 });
    assert.ok(prox && prox.displacing === false && prox.warningPriority === true);
  }

  // Unknown or unverified targets cannot react, pick up, swim, or board boat
  for (const bad of [{ status: 'unknown', verifiedAvailable: true }, { status: 'idle', verifiedAvailable: false }]) {
    const e = evaluateInteractionEligibility(bad);
    assert.equal(e.canReact, false);
    assert.equal(e.canPickup, false);
    assert.equal(e.canSwim, false);
    assert.equal(e.canBoardBoat, false);
    assert.equal(selectReaction({ trigger: 'proximity', ...bad }), null);
  }

  // Reaction intensity scales duration cleanly & reducedMotion disables displacement
  const lowP = { trait: 'shy', reactionIntensity: 'low', waterPreference: 'neutral' };
  const highP = { trait: 'shy', reactionIntensity: 'high', waterPreference: 'neutral' };
  const rxLow = selectReaction({ trigger: 'proximity', profile: lowP, status: 'idle', verifiedAvailable: true, rng: () => 0 });
  const rxHigh = selectReaction({ trigger: 'proximity', profile: highP, status: 'idle', verifiedAvailable: true, rng: () => 0 });
  assert.ok(rxHigh.durationMs > rxLow.durationMs);

  const rxReduced = selectReaction({
    trigger: 'proximity',
    profile: { trait: 'timid', reactionIntensity: 'medium' },
    status: 'idle',
    verifiedAvailable: true,
    reducedMotion: true,
    rng: () => 0.5,
  });
  assert.equal(rxReduced.displacing, false);
  assert.equal(rxReduced.motionIntent, 'none');
});

test('23B: optional dedicated asset capability resolves when present and falls back safely when absent', () => {
  const struggle = REACTION_CATALOG.struggle;
  const fallback = resolveReactionAsset(struggle, null);
  assert.equal(fallback.mode, 'fallback');
  assert.equal(fallback.sheet, 'atlas.png');

  const partialCap = resolveReactionAsset(struggle, {
    interactSheet: true,
    interactGroups: new Set(['swim']),
  });
  assert.equal(partialCap.mode, 'fallback');

  const fullCap = resolveReactionAsset(struggle, {
    interactSheet: true,
    interactGroups: new Set(['held_struggle', 'swim']),
  });
  assert.equal(fullCap.mode, 'dedicated');
  assert.equal(fullCap.sheet, 'interact.png');
  assert.equal(fullCap.group, 'held_struggle');
  assert.equal(fullCap.row, 0);
});

test('23B: transient state is isolated per actor and per Space, respects cooldowns, interruption recovery, and master toggle', () => {
  const state = new WorldReactionState({ enabled: true, reducedMotion: false });
  state.syncActors('space-a', ['["p1","t1"]', '["p2","t2"]'], 1000);

  // Two different agents using the SAME character definition ID ('sakura') do NOT share transient state
  const sharedProfile = generatePersonalityProfile('sakura', { rng: makeSeededRng(11) });
  const r1 = state.triggerEvent('["p1","t1"]', {
    trigger: 'proximity',
    profile: sharedProfile,
    status: 'idle',
    verifiedAvailable: true,
    now: 1000,
    rng: () => 0.01,
  });
  assert.ok(r1);
  assert.ok(state.stateFor('["p1","t1"]', 1050));
  assert.equal(state.stateFor('["p2","t2"]', 1050), null);

  // Cooldown prevents immediate re-trigger of same reaction after expiration
  const afterExpire = r1.until + 10;
  assert.equal(state.stateFor('["p1","t1"]', afterExpire), null);
  const cdUntil = state.cooldowns.get('["p1","t1"]').get(r1.reaction.id);
  assert.ok(cdUntil > afterExpire);

  // Interruption recovery maps trigger -> deterministic bounded recovery action
  const swimRec = state.triggerEvent('["p2","t2"]', {
    trigger: 'water',
    profile: sharedProfile,
    status: 'idle',
    verifiedAvailable: true,
    now: 1200,
    rng: () => 0.5,
  });
  assert.ok(swimRec);
  const recovery = state.interruptActor('["p2","t2"]', 'status-error', 1300);
  assert.equal(recovery.recovery, 'return_to_safe_land');
  assert.equal(state.stateFor('["p2","t2"]', 1300), null);

  // Space switch clears active reactions & cooldowns cleanly
  state.triggerEvent('["p1","t1"]', {
    trigger: 'held',
    profile: sharedProfile,
    status: 'idle',
    verifiedAvailable: true,
    now: 2000,
    rng: () => 0.2,
  });
  const switchSettled = state.onSpaceSwitch('space-b', 2100);
  assert.equal(switchSettled.length, 1);
  assert.equal(switchSettled[0].recovery, 'drop_or_restore_safe');
  assert.equal(state.active.size, 0);
  assert.equal(state.cooldowns.size, 0);

  // Master toggle disables safely and settles active states
  state.syncActors('space-b', ['["p3","t3"]'], 2200);
  state.triggerEvent('["p3","t3"]', {
    trigger: 'boat',
    profile: sharedProfile,
    status: 'idle',
    verifiedAvailable: true,
    now: 2200,
    rng: () => 0.2,
  });
  const disabledSettled = state.setEnabled(false, 2300);
  assert.equal(disabledSettled.length, 1);
  assert.equal(disabledSettled[0].recovery, 'disembark_safe');
  assert.equal(state.triggerEvent('["p3","t3"]', {
    trigger: 'proximity',
    profile: sharedProfile,
    status: 'idle',
    verifiedAvailable: true,
    now: 2400,
  }), null);
});

test('23B: all eight built-in characters plus a synthetic 9th character ID work without core edits', () => {
  const storage = makeMemoryStorage();
  const store = new PersonalityStore({ read: storage.read, write: storage.write, rng: makeSeededRng(88) });
  const ids = ['thunder', 'golden', 'amber', 'lavender', 'sakura', 'nao-star', 'luna-moon', 'prism-hanfu', 'jade-fox'];
  const validRegionIds = new Set(WALKABLE_REGIONS.map(r => r.id));

  for (const id of ids) {
    const res = store.ensureInitialized(id);
    assert.equal(res.ok, true, `Failed to init ${id}`);
    assert.equal(res.profile.characterId, id);
    for (const z of [...res.profile.favoriteZones, ...res.profile.dislikedZones]) {
      assert.ok(validRegionIds.has(z), `Unknown zone ${z} for ${id}`);
    }
    const rx = selectReaction({
      trigger: 'proximity',
      profile: res.profile,
      status: 'idle',
      verifiedAvailable: true,
      rng: () => 0.3,
    });
    assert.ok(rx && rx.asset.mode === 'fallback');
  }
  assert.equal(storage.writes, ids.length);
  assert.equal(storage.map.size, ids.length);
});

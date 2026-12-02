// Versioned character personality profile contract and storage adapter for Phase 23.
// Owned per stable character definition ID (e.g. 'thunder', 'sakura', or a custom 9th ID),
// never keyed by agent display name or transient pane/address.
// Pure reads never write or randomize during render(); initialization occurs explicitly once.

import { WALKABLE_REGIONS } from './world-navigation.js';

export const PERSONALITY_SCHEMA_VERSION = 1;
export const PERSONALITY_STORAGE_PREFIX = 'pixel-mine.character-personality.v1.';

export const PERSONALITY_TRAITS = Object.freeze([
  'shy',
  'playful',
  'curious',
  'calm',
  'grumpy',
  'timid',
]);

export const WATER_PREFERENCES = Object.freeze([
  'lover',
  'neutral',
  'shy',
  'fearful',
]);

export const REACTION_INTENSITIES = Object.freeze([
  'low',
  'medium',
  'high',
]);

export const BOAT_PREFERENCES = Object.freeze([
  'eager',
  'neutral',
  'reluctant',
]);

// Existing verified Sakura Island areas available before 23E terrain expansion.
// Excludes narrow transit corridors ('upper-stairs', 'lower-stairs', 'west-path', 'west-upper-path')
// from preference pools while still accepting any walkable region ID if explicitly supplied.
const PREFERRED_EXISTING_ZONE_IDS = Object.freeze([
  'shrine-terrace',
  'torii-courtyard',
  'wooden-dock',
  'tea-house-patio',
  'workshop-path',
  'gazebo-plaza',
  'lower-landing',
  'red-bridge',
]);

export const HIDEOUT_ZONE_IDS = Object.freeze([
  'hideout-dock',
  'hideout-garden',
  'hideout-shelter',
]);

export const KNOWN_ZONES_V1 = Object.freeze(
  PREFERRED_EXISTING_ZONE_IDS.filter(id => WALKABLE_REGIONS.some(r => r.id === id)),
);

export const KNOWN_ZONES_EXPANDED = Object.freeze([
  ...KNOWN_ZONES_V1,
  ...HIDEOUT_ZONE_IDS,
]);

const ALL_WALKABLE_ZONE_IDS = Object.freeze([
  ...WALKABLE_REGIONS.map(r => r.id),
  ...HIDEOUT_ZONE_IDS,
]);

// Optional authored manifest hints per built-in character (used as soft defaults/metadata;
// missing user profiles are still initialized once with a valid randomized profile).
export const BUILTIN_PERSONALITY_HINTS = Object.freeze({
  thunder: Object.freeze({ preferredTrait: 'calm', waterHint: 'neutral', boatHint: 'neutral' }),
  golden: Object.freeze({ preferredTrait: 'playful', waterHint: 'lover', boatHint: 'eager' }),
  amber: Object.freeze({ preferredTrait: 'grumpy', waterHint: 'shy', boatHint: 'reluctant' }),
  lavender: Object.freeze({ preferredTrait: 'curious', waterHint: 'neutral', boatHint: 'neutral' }),
  sakura: Object.freeze({ preferredTrait: 'shy', waterHint: 'shy', boatHint: 'neutral' }),
  'nao-star': Object.freeze({ preferredTrait: 'curious', waterHint: 'lover', boatHint: 'eager' }),
  'luna-moon': Object.freeze({ preferredTrait: 'timid', waterHint: 'fearful', boatHint: 'reluctant' }),
  'prism-hanfu': Object.freeze({ preferredTrait: 'playful', waterHint: 'lover', boatHint: 'eager' }),
});

const CHARACTER_ID_RE = /^[a-z][a-z0-9-]{1,23}$/;

export function isValidCharacterId(id) {
  return typeof id === 'string' && CHARACTER_ID_RE.test(id);
}

export function personalityStorageKey(characterId) {
  return isValidCharacterId(characterId) ? PERSONALITY_STORAGE_PREFIX + characterId : null;
}

function safeUnitRng(rng) {
  if (typeof rng !== 'function') return Math.random();
  const raw = Number(rng());
  if (!Number.isFinite(raw)) return 0;
  if (raw <= 0) return 0;
  if (raw >= 1) return 0.999999999999;
  return raw;
}

function pickOne(list, rng) {
  if (!Array.isArray(list) || list.length === 0) return null;
  const idx = Math.floor(safeUnitRng(rng) * list.length);
  return list[Math.max(0, Math.min(list.length - 1, idx))];
}

function pickDistinct(list, count, rng, excludeSet = new Set()) {
  const pool = list.filter(item => !excludeSet.has(item));
  const picked = [];
  const remaining = [...pool];
  const limit = Math.min(count, remaining.length);
  for (let i = 0; i < limit; i++) {
    const idx = Math.floor(safeUnitRng(rng) * remaining.length);
    const clamped = Math.max(0, Math.min(remaining.length - 1, idx));
    picked.push(remaining[clamped]);
    remaining.splice(clamped, 1);
  }
  return picked;
}

function resolveZoneAllowlist(knownZones) {
  if (Array.isArray(knownZones) && knownZones.length > 0) {
    return [...new Set(knownZones.filter(z => typeof z === 'string' && z.length > 0))];
  }
  return [...KNOWN_ZONES_V1];
}

function sanitizeZoneList(raw, allowedSet, maxCount = 3) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const item of raw) {
    if (typeof item !== 'string' || !allowedSet.has(item) || seen.has(item)) continue;
    seen.add(item);
    out.push(item);
    if (out.length >= maxCount) break;
  }
  return out;
}

export function generatePersonalityProfile(characterId, {
  rng = Math.random,
  knownZones = KNOWN_ZONES_V1,
  manifestDefaults = null,
  customized = false,
} = {}) {
  const zones = resolveZoneAllowlist(knownZones);
  const hints = manifestDefaults ?? BUILTIN_PERSONALITY_HINTS[characterId] ?? null;

  // Weight trait selection slightly toward shy/timid/curious while keeping all traits reachable.
  const trait = pickOne(PERSONALITY_TRAITS, rng);
  const waterPreference = pickOne(WATER_PREFERENCES, rng);
  const reactionIntensity = pickOne(REACTION_INTENSITIES, rng);
  const boatPreference = pickOne(BOAT_PREFERENCES, rng);

  const favCount = zones.length >= 2 ? (safeUnitRng(rng) < 0.65 ? 2 : 1) : zones.length;
  const favoriteZones = pickDistinct(zones, favCount, rng);
  const favSet = new Set(favoriteZones);
  const dislikeCount = zones.length - favoriteZones.length >= 1 ? 1 : 0;
  const dislikedZones = pickDistinct(zones, dislikeCount, rng, favSet);

  return Object.freeze({
    version: PERSONALITY_SCHEMA_VERSION,
    characterId: isValidCharacterId(characterId) ? characterId : 'unknown',
    trait: PERSONALITY_TRAITS.includes(trait) ? trait : (hints?.preferredTrait ?? 'shy'),
    waterPreference: WATER_PREFERENCES.includes(waterPreference) ? waterPreference : (hints?.waterHint ?? 'neutral'),
    reactionIntensity: REACTION_INTENSITIES.includes(reactionIntensity) ? reactionIntensity : 'medium',
    boatPreference: BOAT_PREFERENCES.includes(boatPreference) ? boatPreference : (hints?.boatHint ?? 'neutral'),
    favoriteZones: Object.freeze(favoriteZones),
    dislikedZones: Object.freeze(dislikedZones),
    customized: !!customized,
  });
}

// Normalize raw/loaded/patched profile data.
// - Rejects/protects unsupported future schema versions (returns fallback with unsupportedVersion: true).
// - Resolves favorite/disliked zone conflicts deterministically (favorites take precedence).
// - Preserves valid existing zones across future map expansions when included in knownZones.
export function normalizePersonalityProfile(raw, characterId, {
  knownZones = KNOWN_ZONES_V1,
  fallbackRng = () => 0.25,
  manifestDefaults = null,
} = {}) {
  const validZones = new Set([
    ...resolveZoneAllowlist(knownZones),
    ...ALL_WALKABLE_ZONE_IDS,
  ]);
  const fallback = generatePersonalityProfile(characterId, {
    rng: fallbackRng,
    knownZones: resolveZoneAllowlist(knownZones),
    manifestDefaults,
  });

  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { profile: fallback, normalized: true, unsupportedVersion: false };
  }

  if (typeof raw.version === 'number' && Number.isFinite(raw.version) && raw.version > PERSONALITY_SCHEMA_VERSION) {
    return { profile: fallback, normalized: true, unsupportedVersion: true };
  }

  let normalized = raw.version !== PERSONALITY_SCHEMA_VERSION;
  const trait = PERSONALITY_TRAITS.includes(raw.trait) ? raw.trait : (normalized = true, fallback.trait);
  const waterPreference = WATER_PREFERENCES.includes(raw.waterPreference)
    ? raw.waterPreference
    : (normalized = true, fallback.waterPreference);
  const reactionIntensity = REACTION_INTENSITIES.includes(raw.reactionIntensity)
    ? raw.reactionIntensity
    : (normalized = true, fallback.reactionIntensity);
  const boatPreference = BOAT_PREFERENCES.includes(raw.boatPreference)
    ? raw.boatPreference
    : (normalized = true, fallback.boatPreference);

  let favoriteZones = sanitizeZoneList(raw.favoriteZones, validZones, 3);
  const favSet = new Set(favoriteZones);
  let dislikedZones = sanitizeZoneList(raw.dislikedZones, validZones, 3)
    .filter(z => !favSet.has(z));

  if (!Array.isArray(raw.favoriteZones) || favoriteZones.length !== raw.favoriteZones.length) {
    normalized = true;
  }
  if (!Array.isArray(raw.dislikedZones) || dislikedZones.length !== raw.dislikedZones.length) {
    normalized = true;
  }
  if (favoriteZones.length === 0 && fallback.favoriteZones.length > 0) {
    favoriteZones = [...fallback.favoriteZones].filter(z => !dislikedZones.includes(z));
    normalized = true;
  }

  const profile = Object.freeze({
    version: PERSONALITY_SCHEMA_VERSION,
    characterId: isValidCharacterId(characterId) ? characterId : fallback.characterId,
    trait,
    waterPreference,
    reactionIntensity,
    boatPreference,
    favoriteZones: Object.freeze(favoriteZones),
    dislikedZones: Object.freeze(dislikedZones),
    customized: raw.customized === true,
  });

  return { profile, normalized, unsupportedVersion: false };
}

export class PersonalityStore {
  constructor({
    read = () => undefined,
    write = () => {},
    rng = Math.random,
    knownZones = KNOWN_ZONES_V1,
    manifestDefaultsFor = id => BUILTIN_PERSONALITY_HINTS[id] ?? null,
  } = {}) {
    this.read = typeof read === 'function' ? read : () => undefined;
    this.write = typeof write === 'function' ? write : () => {};
    this.rng = typeof rng === 'function' ? rng : Math.random;
    this.knownZones = resolveZoneAllowlist(knownZones);
    this.manifestDefaultsFor = typeof manifestDefaultsFor === 'function' ? manifestDefaultsFor : () => null;
    this.cache = new Map(); // characterId -> frozen profile
    this.protectedKeys = new Set(); // keys with unsupported future versions (never overwrite)
  }

  setKnownZones(zones) {
    this.knownZones = resolveZoneAllowlist(zones);
  }

  // Pure read: safe during render(). Never writes to storage and never calls RNG to mutate state.
  get(characterId) {
    if (!isValidCharacterId(characterId)) return null;
    if (this.cache.has(characterId)) return this.cache.get(characterId);
    const key = personalityStorageKey(characterId);
    let stored;
    try { stored = this.read(key); } catch { stored = undefined; }
    if (stored != null) {
      const { profile, unsupportedVersion } = normalizePersonalityProfile(stored, characterId, {
        knownZones: this.knownZones,
        fallbackRng: () => 0.25,
        manifestDefaults: this.manifestDefaultsFor(characterId),
      });
      if (unsupportedVersion) this.protectedKeys.add(key);
      this.cache.set(characterId, profile);
      return profile;
    }
    return null;
  }

  // Explicit initialization outside render(): generates & persists a valid randomized profile ONCE if missing.
  ensureInitialized(characterId, { rng = this.rng } = {}) {
    if (!isValidCharacterId(characterId)) {
      return { ok: false, created: false, profile: null, error: 'invalid-character-id' };
    }
    const key = personalityStorageKey(characterId);
    let stored;
    try { stored = this.read(key); } catch { stored = undefined; }

    if (stored != null) {
      const { profile, normalized, unsupportedVersion } = normalizePersonalityProfile(stored, characterId, {
        knownZones: this.knownZones,
        fallbackRng: rng,
        manifestDefaults: this.manifestDefaultsFor(characterId),
      });
      if (unsupportedVersion) {
        this.protectedKeys.add(key);
        this.cache.set(characterId, profile);
        return { ok: true, created: false, unsupportedVersion: true, profile };
      }
      this.cache.set(characterId, profile);
      if (normalized) {
        try {
          this.write(key, profile);
        } catch {
          return { ok: false, created: false, profile, error: 'storage-write-failed' };
        }
      }
      return { ok: true, created: false, profile };
    }

    const profile = generatePersonalityProfile(characterId, {
      rng,
      knownZones: this.knownZones,
      manifestDefaults: this.manifestDefaultsFor(characterId),
      customized: false,
    });
    try {
      this.write(key, profile);
    } catch {
      return { ok: false, created: false, profile, error: 'storage-write-failed' };
    }
    this.cache.set(characterId, profile);
    return { ok: true, created: true, profile };
  }

  // Explicit owner customization: validates/normalizes patch, resolves zone conflicts, persists.
  customize(characterId, patch = {}) {
    if (!isValidCharacterId(characterId)) {
      return { ok: false, profile: null, error: 'invalid-character-id' };
    }
    const key = personalityStorageKey(characterId);
    this.get(characterId); // Load schema protection before any explicit write.
    if (this.protectedKeys.has(key)) {
      return { ok: false, profile: this.cache.get(characterId) ?? null, error: 'unsupported-version' };
    }
    const base = this.get(characterId) ?? generatePersonalityProfile(characterId, {
      rng: this.rng,
      knownZones: this.knownZones,
      manifestDefaults: this.manifestDefaultsFor(characterId),
    });
    const merged = {
      ...base,
      ...(patch && typeof patch === 'object' ? patch : {}),
      version: PERSONALITY_SCHEMA_VERSION,
      characterId,
      customized: true,
    };
    const { profile } = normalizePersonalityProfile(merged, characterId, {
      knownZones: this.knownZones,
      fallbackRng: () => 0.25,
      manifestDefaults: this.manifestDefaultsFor(characterId),
    });
    if (JSON.stringify(base) === JSON.stringify(profile)) return { ok: true, profile: base };
    try {
      this.write(key, profile);
    } catch {
      return { ok: false, profile: base, error: 'storage-write-failed' };
    }
    this.cache.set(characterId, profile);
    return { ok: true, profile };
  }

  // Explicit owner reroll: replaces profile with a newly randomized valid profile and saves it.
  reroll(characterId, { rng = this.rng } = {}) {
    if (!isValidCharacterId(characterId)) {
      return { ok: false, profile: null, error: 'invalid-character-id' };
    }
    const key = personalityStorageKey(characterId);
    this.get(characterId); // Load schema protection before any explicit write.
    if (this.protectedKeys.has(key)) {
      return { ok: false, profile: this.cache.get(characterId) ?? null, error: 'unsupported-version' };
    }
    const prev = this.cache.get(characterId) ?? null;
    const profile = generatePersonalityProfile(characterId, {
      rng,
      knownZones: this.knownZones,
      manifestDefaults: this.manifestDefaultsFor(characterId),
      customized: false,
    });
    if (JSON.stringify(prev) === JSON.stringify(profile)) return { ok: true, profile: prev };
    try {
      this.write(key, profile);
    } catch {
      return { ok: false, profile: prev, error: 'storage-write-failed' };
    }
    this.cache.set(characterId, profile);
    return { ok: true, profile };
  }

  // Reset to a repeatable valid baseline; explicit Random is the only reroll action.
  reset(characterId) {
    return this.reroll(characterId, { rng: () => 0.25 });
  }

  clearCache() {
    this.cache.clear();
    this.protectedKeys.clear();
  }
}

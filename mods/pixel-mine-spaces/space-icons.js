// Custom per-Space material icon registry and persistence helpers for Pixel Mine Spaces.

export const SPACE_MATERIAL_ICONS_KEY = "pixel-mine.space-material-icons.v1";
export const SPACE_MATERIAL_DEFAULT = "default";

export const SPACE_MATERIAL_CATEGORIES = Object.freeze([
  Object.freeze({ id: "ores", label: "Ores" }),
  Object.freeze({ id: "crystals", label: "Crystals" }),
  Object.freeze({ id: "celestial", label: "Celestial" }),
  Object.freeze({ id: "relics", label: "Relics" }),
]);

const RAW_SPACE_MATERIALS = [
  { id: "copper", name: "Copper Ore", category: "ores" },
  { id: "iron", name: "Iron Ore", category: "ores" },
  { id: "silver", name: "Silver Ore", category: "ores" },
  { id: "gold", name: "Gold Ore", category: "ores" },
  { id: "mithril", name: "Mithril Ore", category: "ores" },
  { id: "obsidian", name: "Obsidian", category: "ores" },
  { id: "frost", name: "Frost Crystal", category: "crystals" },
  { id: "amethyst", name: "Amethyst Geode", category: "crystals" },
  { id: "ruby", name: "Ruby Heart", category: "crystals" },
  { id: "sapphire", name: "Sapphire", category: "crystals" },
  { id: "emerald", name: "Emerald", category: "crystals" },
  { id: "topaz", name: "Topaz", category: "crystals" },
  { id: "pearl", name: "Luminous Pearl", category: "celestial" },
  { id: "moonstone", name: "Moonstone", category: "celestial" },
  { id: "sunstone", name: "Sunstone", category: "celestial" },
  { id: "stardust", name: "Stardust Core", category: "celestial" },
  { id: "void", name: "Void Core", category: "celestial" },
  { id: "aether", name: "Aether Crystal", category: "celestial" },
  { id: "spirit-bloom", name: "Spirit Bloom", category: "relics" },
  { id: "bamboo-jade", name: "Bamboo Jade", category: "relics" },
  { id: "dragon-scale", name: "Dragon Scale", category: "relics" },
  { id: "phoenix-ember", name: "Phoenix Ember", category: "relics" },
  { id: "leviathan-shell", name: "Leviathan Shell", category: "relics" },
  { id: "terra-relic", name: "Terra Relic", category: "relics" },
];

export const SPACE_MATERIALS = Object.freeze(
  RAW_SPACE_MATERIALS.map((item) => Object.freeze({
    ...item,
    rowAsset: `mods/pixel-mine-spaces/art/space-materials/24/${item.id}.png`,
    pickerAsset: `mods/pixel-mine-spaces/art/space-materials/48/${item.id}.png`,
  })),
);

const MATERIAL_BY_ID = new Map(SPACE_MATERIALS.map((item) => [item.id, item]));

export function isValidSpaceMaterialId(id) {
  return typeof id === "string" && MATERIAL_BY_ID.has(id);
}

export function isExplicitDefaultMaterial(value) {
  return value === SPACE_MATERIAL_DEFAULT;
}

export function getSpaceMaterial(id) {
  return isValidSpaceMaterialId(id) ? MATERIAL_BY_ID.get(id) : null;
}

export function shouldShowSpaceIconTooltip(spaceId, suppressedSpaceId) {
  if (!spaceId) return false;
  return suppressedSpaceId !== spaceId;
}

export function spaceIconTooltip(material, spaceId, suppressedSpaceId) {
  if (!shouldShowSpaceIconTooltip(spaceId, suppressedSpaceId)) return null;
  return material
    ? `${material.name} · Click to change Space icon`
    : "Click to choose Space material icon";
}

export function groupedSpaceMaterials() {
  return SPACE_MATERIAL_CATEGORIES.map((category) => ({
    ...category,
    materials: SPACE_MATERIALS.filter((item) => item.category === category.id),
  }));
}

// Stable per-Space storage key derived solely from Space identity (and remote
// machine name when remote). Never uses display name, branch, folder, or order.
export function spaceIconStorageKey(space) {
  if (typeof space === "string") {
    const trimmed = space.trim();
    return trimmed || null;
  }
  if (!space || typeof space !== "object") return null;
  const id = typeof space.id === "string" ? space.id.trim() : "";
  if (!id) return null;
  const machine = typeof space.machine === "string" ? space.machine.trim() : "";
  return machine ? `${machine}:${id}` : id;
}

function sanitizeStoredEntries(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out = {};
  for (const [key, value] of Object.entries(raw)) {
    if (typeof key !== "string" || !key.trim()) continue;
    if (typeof value !== "string" || !value.trim()) continue;
    out[key] = value;
  }
  return out;
}

function readRawSpaceMaterialMap({ readShared, readLocal } = {}) {
  if (typeof readShared === "function") {
    try {
      const fromShared = readShared(SPACE_MATERIAL_ICONS_KEY);
      if (fromShared !== undefined && fromShared !== null) {
        return sanitizeStoredEntries(fromShared);
      }
    } catch {}
  }
  if (typeof readLocal === "function") {
    try {
      const raw = readLocal(SPACE_MATERIAL_ICONS_KEY);
      if (typeof raw === "string" && raw.trim()) {
        return sanitizeStoredEntries(JSON.parse(raw));
      }
    } catch {}
  }
  return {};
}

export function readSpaceMaterialMap(storage = {}) {
  const raw = readRawSpaceMaterialMap(storage);
  const valid = {};
  for (const [key, value] of Object.entries(raw)) {
    if (isValidSpaceMaterialId(value)) valid[key] = value;
  }
  return valid;
}

export function readSpaceMaterialState(space, storage = {}) {
  const key = spaceIconStorageKey(space);
  if (!key) return { kind: "uninitialized", key: null, material: null };
  const raw = readRawSpaceMaterialMap(storage);
  if (!Object.hasOwn(raw, key)) return { kind: "uninitialized", key, material: null };
  const value = raw[key];
  if (isExplicitDefaultMaterial(value)) return { kind: "default", key, material: null };
  const material = getSpaceMaterial(value);
  if (material) return { kind: "assigned", key, material };
  return { kind: "invalid", key, material: null };
}

export function resolveSpaceMaterial(space, storage = {}) {
  return readSpaceMaterialState(space, storage).material;
}

function persistSpaceMaterialMap(next, { writeShared, writeLocal } = {}) {
  if (typeof writeShared === "function") {
    try {
      writeShared(SPACE_MATERIAL_ICONS_KEY, next);
    } catch {}
  }
  if (typeof writeLocal === "function") {
    try {
      writeLocal(SPACE_MATERIAL_ICONS_KEY, JSON.stringify(next));
    } catch {}
  }
}

export function setSpaceMaterial(space, materialId, storage = {}) {
  const key = spaceIconStorageKey(space);
  if (!key) return { ok: false, changed: false, key: null, material: null };
  if (materialId === null || materialId === undefined || materialId === "" || isExplicitDefaultMaterial(materialId)) {
    return resetSpaceMaterial(space, storage);
  }
  const material = getSpaceMaterial(materialId);
  if (!material) return { ok: false, changed: false, key, material: null };

  const current = readRawSpaceMaterialMap(storage);
  const changed = current[key] !== material.id;
  const next = { ...current, [key]: material.id };
  if (changed) persistSpaceMaterialMap(next, storage);
  return { ok: true, changed, key, material, map: next };
}

// Explicit Default / Initial selection persists the SPACE_MATERIAL_DEFAULT sentinel
// so automatic random assignment never overrides an intentional reset.
export function resetSpaceMaterial(space, storage = {}) {
  const key = spaceIconStorageKey(space);
  if (!key) return { ok: false, changed: false, key: null, material: null };

  const current = readRawSpaceMaterialMap(storage);
  const changed = current[key] !== SPACE_MATERIAL_DEFAULT;
  const next = { ...current, [key]: SPACE_MATERIAL_DEFAULT };
  if (changed) persistSpaceMaterialMap(next, storage);
  return { ok: true, changed, key, material: null, map: next };
}

function usedMaterialIds(spaceList, rawMap) {
  const used = new Set();
  for (const space of spaceList ?? []) {
    const key = spaceIconStorageKey(space);
    if (!key || !Object.hasOwn(rawMap, key)) continue;
    const val = rawMap[key];
    if (isValidSpaceMaterialId(val)) used.add(val);
  }
  return used;
}

// Pick one of the 24 materials, preferring ones not currently used by other
// Spaces and avoiding currentMaterialId when specified. Allows duplicates once
// all 24 materials are in use.
export function pickRandomSpaceMaterial({
  spaces = [],
  currentMaterialId = null,
  storage = {},
  map = null,
  random = Math.random,
} = {}) {
  const raw = map ?? readRawSpaceMaterialMap(storage);
  const used = usedMaterialIds(spaces, raw);
  const pool = isValidSpaceMaterialId(currentMaterialId)
    ? SPACE_MATERIALS.filter((item) => item.id !== currentMaterialId)
    : SPACE_MATERIALS;
  const unused = pool.filter((item) => !used.has(item.id));
  const choices = unused.length > 0 ? unused : pool;
  const r = Number(random());
  const normalized = Number.isFinite(r) ? Math.min(0.9999999999, Math.max(0, r)) : 0;
  return choices[Math.floor(normalized * choices.length)];
}

// Non-destructive one-time initialization for newly created or uninitialized
// Spaces. Never overwrites existing assigned materials or explicit Default / Initial.
export function ensureSpaceMaterials(spaceList, storage = {}, { random = Math.random } = {}) {
  const list = Array.isArray(spaceList) ? spaceList : [];
  const current = readRawSpaceMaterialMap(storage);
  const next = { ...current };
  const assigned = [];

  for (const space of list) {
    const key = spaceIconStorageKey(space);
    if (!key || Object.hasOwn(next, key)) continue;
    const chosen = pickRandomSpaceMaterial({ spaces: list, map: next, random });
    next[key] = chosen.id;
    assigned.push({ key, material: chosen });
  }

  if (assigned.length > 0) {
    persistSpaceMaterialMap(next, storage);
  }
  return { changed: assigned.length > 0, assigned, map: next };
}

export function assignRandomSpaceMaterial(space, spaceList = [], storage = {}, { random = Math.random } = {}) {
  const key = spaceIconStorageKey(space);
  if (!key) return { ok: false, changed: false, key: null, material: null };
  const current = resolveSpaceMaterial(space, storage);
  const chosen = pickRandomSpaceMaterial({
    spaces: spaceList,
    currentMaterialId: current?.id ?? null,
    storage,
    random,
  });
  return setSpaceMaterial(space, chosen.id, storage);
}

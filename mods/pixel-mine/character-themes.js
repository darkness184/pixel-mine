// Eight character families backed by native per-layout appearance slots.

export const PRISM_RAINBOW_PALETTE = Object.freeze([
  '#FF6B8B',
  '#FF9F43',
  '#FFD166',
  '#7AE582',
  '#38BDF8',
  '#818CF8',
  '#C084FC',
]);

const freeze = value => { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; };

export const PIXEL_MINE_THEME_FAMILIES = freeze([
  {
    "id": "thunder",
    "name": "Violet Thunder",
    "characterId": "thunder",
    "characterName": "Thunder Kimono",
    "variants": {
      "dark": "pixel-mine-thunder",
      "light": "pixel-mine-thunder-light"
    }
  },
  {
    "id": "golden",
    "name": "Golden Radiance",
    "characterId": "golden",
    "characterName": "Solar Lantern",
    "variants": {
      "dark": "pixel-mine-golden",
      "light": "pixel-mine-golden-light"
    }
  },
  {
    "id": "amber",
    "name": "Crimson Ember",
    "characterId": "amber",
    "characterName": "Amber Swordplay",
    "variants": {
      "dark": "pixel-mine-amber",
      "light": "pixel-mine-amber-light"
    }
  },
  {
    "id": "lavender",
    "name": "Cyber Lavender",
    "characterId": "lavender",
    "characterName": "Lavender Hacker",
    "variants": {
      "dark": "pixel-mine-lavender",
      "light": "pixel-mine-lavender-light"
    }
  },
  {
    "id": "sakura",
    "name": "Sakura",
    "characterId": "sakura",
    "characterName": "Sakura Mage",
    "variants": {
      "dark": "pixel-mine",
      "light": "pixel-mine-sakura"
    }
  },
  {
    "id": "nao-star",
    "name": "Starlight Dream",
    "characterId": "nao-star",
    "characterName": "Nao Star",
    "variants": {
      "dark": "pixel-mine-nao-star",
      "light": "pixel-mine-nao-star-light"
    }
  },
  {
    "id": "luna-moon",
    "name": "Frozen Moon",
    "characterId": "luna-moon",
    "characterName": "Luna Moon",
    "variants": {
      "dark": "pixel-mine-luna-moon",
      "light": "pixel-mine-luna-moon-light"
    }
  },
  {
    "id": "prism-hanfu",
    "name": "Prismatic Harmony",
    "characterId": "prism-hanfu",
    "characterName": "Prism Hanfu",
    "variants": {
      "dark": "pixel-mine-prism-hanfu",
      "light": "pixel-mine-prism-hanfu-light"
    }
  }
]);

export const PIXEL_MINE_THEMES = freeze([
  {
    "id": "pixel-mine-thunder",
    "familyId": "thunder",
    "name": "Violet Thunder",
    "displayName": "Pixel Mine — Violet Thunder Dark",
    "characterId": "thunder",
    "characterName": "Thunder Kimono",
    "light": false,
    "background": "#0D0C14",
    "surface": "#1C1728",
    "accent": "#A06BFF",
    "foreground": "#F4F2FA",
    "swatches": [
      "#0D0C14",
      "#1C1728",
      "#A06BFF",
      "#F4F2FA"
    ]
  },
  {
    "id": "pixel-mine-thunder-light",
    "familyId": "thunder",
    "name": "Violet Thunder",
    "displayName": "Pixel Mine — Violet Thunder Light",
    "characterId": "thunder",
    "characterName": "Thunder Kimono",
    "light": true,
    "background": "#F4F1FC",
    "surface": "#E6DEF4",
    "accent": "#6636B5",
    "foreground": "#282136",
    "swatches": [
      "#F4F1FC",
      "#E6DEF4",
      "#6636B5",
      "#282136"
    ]
  },
  {
    "id": "pixel-mine-golden",
    "familyId": "golden",
    "name": "Golden Radiance",
    "displayName": "Pixel Mine — Golden Radiance Dark",
    "characterId": "golden",
    "characterName": "Solar Lantern",
    "light": false,
    "background": "#1C170F",
    "surface": "#302619",
    "accent": "#F4C568",
    "foreground": "#FFF1D4",
    "swatches": [
      "#1C170F",
      "#302619",
      "#F4C568",
      "#FFF1D4"
    ]
  },
  {
    "id": "pixel-mine-golden-light",
    "familyId": "golden",
    "name": "Golden Radiance",
    "displayName": "Pixel Mine — Golden Radiance Light",
    "characterId": "golden",
    "characterName": "Solar Lantern",
    "light": true,
    "background": "#FFF8E8",
    "surface": "#F4E7C9",
    "accent": "#845100",
    "foreground": "#3D2C13",
    "swatches": [
      "#FFF8E8",
      "#F4E7C9",
      "#845100",
      "#3D2C13"
    ]
  },
  {
    "id": "pixel-mine-amber",
    "familyId": "amber",
    "name": "Crimson Ember",
    "displayName": "Pixel Mine — Crimson Ember Dark",
    "characterId": "amber",
    "characterName": "Amber Swordplay",
    "light": false,
    "background": "#201310",
    "surface": "#35201B",
    "accent": "#FF985B",
    "foreground": "#FFE9DB",
    "swatches": [
      "#201310",
      "#35201B",
      "#FF985B",
      "#FFE9DB"
    ]
  },
  {
    "id": "pixel-mine-amber-light",
    "familyId": "amber",
    "name": "Crimson Ember",
    "displayName": "Pixel Mine — Crimson Ember Light",
    "characterId": "amber",
    "characterName": "Amber Swordplay",
    "light": true,
    "background": "#FFF3EC",
    "surface": "#F4DFD2",
    "accent": "#A33E21",
    "foreground": "#44271D",
    "swatches": [
      "#FFF3EC",
      "#F4DFD2",
      "#A33E21",
      "#44271D"
    ]
  },
  {
    "id": "pixel-mine-lavender",
    "familyId": "lavender",
    "name": "Cyber Lavender",
    "displayName": "Pixel Mine — Cyber Lavender Dark",
    "characterId": "lavender",
    "characterName": "Lavender Hacker",
    "light": false,
    "background": "#141323",
    "surface": "#24213A",
    "accent": "#7FE7F2",
    "foreground": "#EDE8FF",
    "swatches": [
      "#141323",
      "#24213A",
      "#7FE7F2",
      "#EDE8FF"
    ]
  },
  {
    "id": "pixel-mine-lavender-light",
    "familyId": "lavender",
    "name": "Cyber Lavender",
    "displayName": "Pixel Mine — Cyber Lavender Light",
    "characterId": "lavender",
    "characterName": "Lavender Hacker",
    "light": true,
    "background": "#F0F7FC",
    "surface": "#DDEBF4",
    "accent": "#176478",
    "foreground": "#263047",
    "swatches": [
      "#F0F7FC",
      "#DDEBF4",
      "#176478",
      "#263047"
    ]
  },
  {
    "id": "pixel-mine",
    "familyId": "sakura",
    "name": "Sakura",
    "displayName": "Pixel Mine — Sakura Dark",
    "characterId": "sakura",
    "characterName": "Sakura Mage",
    "light": false,
    "background": "#171326",
    "surface": "#241C35",
    "accent": "#B77BEE",
    "foreground": "#F5F0FF",
    "swatches": [
      "#171326",
      "#241C35",
      "#B77BEE",
      "#F5F0FF"
    ]
  },
  {
    "id": "pixel-mine-sakura",
    "familyId": "sakura",
    "name": "Sakura",
    "displayName": "Pixel Mine — Sakura Light",
    "characterId": "sakura",
    "characterName": "Sakura Mage",
    "light": true,
    "background": "#FCF2F6",
    "surface": "#F2E1EA",
    "accent": "#AC4878",
    "foreground": "#492B40",
    "swatches": [
      "#FCF2F6",
      "#F2E1EA",
      "#AC4878",
      "#492B40"
    ]
  },
  {
    "id": "pixel-mine-nao-star",
    "familyId": "nao-star",
    "name": "Starlight Dream",
    "displayName": "Pixel Mine — Starlight Dream Dark",
    "characterId": "nao-star",
    "characterName": "Nao Star",
    "light": false,
    "background": "#10152B",
    "surface": "#202B48",
    "accent": "#FFDA83",
    "foreground": "#EEF1FF",
    "swatches": [
      "#10152B",
      "#202B48",
      "#FFDA83",
      "#EEF1FF"
    ]
  },
  {
    "id": "pixel-mine-nao-star-light",
    "familyId": "nao-star",
    "name": "Starlight Dream",
    "displayName": "Pixel Mine — Starlight Dream Light",
    "characterId": "nao-star",
    "characterName": "Nao Star",
    "light": true,
    "background": "#F3F5FF",
    "surface": "#E1E6F6",
    "accent": "#6450A3",
    "foreground": "#28324E",
    "swatches": [
      "#F3F5FF",
      "#E1E6F6",
      "#6450A3",
      "#28324E"
    ]
  },
  {
    "id": "pixel-mine-luna-moon",
    "familyId": "luna-moon",
    "name": "Frozen Moon",
    "displayName": "Pixel Mine — Frozen Moon Dark",
    "characterId": "luna-moon",
    "characterName": "Luna Moon",
    "light": false,
    "background": "#0E1C2B",
    "surface": "#1D3043",
    "accent": "#A3E4FA",
    "foreground": "#E9F8FF",
    "swatches": [
      "#0E1C2B",
      "#1D3043",
      "#A3E4FA",
      "#E9F8FF"
    ]
  },
  {
    "id": "pixel-mine-luna-moon-light",
    "familyId": "luna-moon",
    "name": "Frozen Moon",
    "displayName": "Pixel Mine — Frozen Moon Light",
    "characterId": "luna-moon",
    "characterName": "Luna Moon",
    "light": true,
    "background": "#F0F9FD",
    "surface": "#DAECF4",
    "accent": "#225F85",
    "foreground": "#23394B",
    "swatches": [
      "#F0F9FD",
      "#DAECF4",
      "#225F85",
      "#23394B"
    ]
  },
  {
    "id": "pixel-mine-prism-hanfu",
    "familyId": "prism-hanfu",
    "name": "Prismatic Harmony",
    "displayName": "Pixel Mine — Prismatic Harmony Dark",
    "characterId": "prism-hanfu",
    "characterName": "Prism Hanfu",
    "light": false,
    "background": "#21182C",
    "surface": "#34263E",
    "accent": "#EDA7D3",
    "foreground": "#FFF0FA",
    "swatches": [
      "#21182C",
      "#34263E",
      "#EDA7D3",
      "#FFF0FA"
    ]
  },
  {
    "id": "pixel-mine-prism-hanfu-light",
    "familyId": "prism-hanfu",
    "name": "Prismatic Harmony",
    "displayName": "Pixel Mine — Prismatic Harmony Light",
    "characterId": "prism-hanfu",
    "characterName": "Prism Hanfu",
    "light": true,
    "background": "#FCF2F9",
    "surface": "#EEDFEF",
    "accent": "#8A3D7B",
    "foreground": "#442841",
    "swatches": [
      "#FCF2F9",
      "#EEDFEF",
      "#8A3D7B",
      "#442841"
    ]
  }
]);

const THEME_BY_ID = new Map(PIXEL_MINE_THEMES.map(entry => [entry.id, entry]));

function normHex(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

export function getPixelMineTheme(id) {
  return typeof id === 'string' ? (THEME_BY_ID.get(id) ?? null) : null;
}

export function isPixelMineThemeId(id) {
  return typeof id === 'string' && THEME_BY_ID.has(id);
}

// Match the active Herdr theme() object against the 16 native Pixel Mine variants.
// Returns null when a built-in or third-party host theme (e.g. Paper, Graphite) is active.
export function detectActivePixelMineTheme(t, nativeId) {
  // Native selected ID is authoritative when available, including external
  // Settings changes and user color overrides. Never claim a third-party theme.
  if (typeof nativeId === 'string') return THEME_BY_ID.has(nativeId) ? nativeId : null;
  if (!t || typeof t !== 'object') return null;
  const bg = normHex(t.chrome ?? t.background ?? t.canvas);
  const accent = normHex(t.accent);
  const surface = normHex(t.surface);
  for (const entry of PIXEL_MINE_THEMES) {
    if (normHex(entry.background) === bg && normHex(entry.accent) === accent) return entry.id;
  }
  for (const entry of PIXEL_MINE_THEMES) {
    if (normHex(entry.background) === bg && normHex(entry.surface) === surface) return entry.id;
  }
  return null;
}

export function selectPixelMineTheme(id, runCommand) {
  const entry = getPixelMineTheme(id);
  if (!entry || typeof runCommand !== 'function') return false;
  runCommand('app.theme', { name: entry.id });
  return true;
}

const FAMILY_BY_ID = new Map(PIXEL_MINE_THEME_FAMILIES.map(f => [f.id, f]));
export function getThemeFamily(id) {
  return FAMILY_BY_ID.get(id) ?? FAMILY_BY_ID.get(getPixelMineTheme(id)?.familyId) ?? null;
}

// Both commands only change their corresponding native slot, as verified on
// Herdr Desktop. They leave a pinned or System appearance preference untouched.
export function selectThemeFamily(id, runCommand) {
  const family = getThemeFamily(id);
  if (!family || typeof runCommand !== 'function') return false;
  runCommand('app.theme', { name: family.variants.light });
  runCommand('app.theme', { name: family.variants.dark });
  return true;
}

export async function setThemeAppearance(appearance, familyId, { read, write, run }) {
  if (!['light', 'dark', 'system'].includes(appearance)) throw Error('Invalid appearance');
  for (let attempt = 0; attempt < 3; attempt++) {
    const raw = await read();
    const person = raw === null ? {} : JSON.parse(raw);
    if (!person || typeof person !== 'object' || Array.isArray(person)) throw Error('Invalid appearance settings');
    const next = { ...person };
    if (appearance === 'system') delete next.appearance;
    else next.appearance = appearance;
    if (next.appearance !== person.appearance) {
      try { await write(JSON.stringify(next, null, 2) + '\n', raw); }
      catch (error) { if (attempt < 2) continue; throw error; }
    }
    // Repair legacy mixed slots only for an explicit appearance action on an
    // actually applied Pixel Mine family. Built-in/third-party slots stay native.
    if (familyId) selectThemeFamily(familyId, run);
    return true;
  }
  return false;
}

// Compatibility helper for callers selecting one of the original native IDs.
export async function applyPixelMineTheme(id, host) {
  const entry = getPixelMineTheme(id);
  if (!entry) return false;
  return setThemeAppearance(entry.light ? 'light' : 'dark', entry.familyId, host);
}

export function themePickerMetrics(width = 560, height = 460) {
  return { columns: width < 460 ? 1 : 2, listHeight: Math.max(84, height - 146) };
}


export function themePickerSize(viewport) {
  return {
    width: Math.min(560, Math.max(180, (viewport?.width ?? 1280) - 24)),
    height: Math.min(460, Math.max(220, (viewport?.height ?? 820) - 24)),
  };
}

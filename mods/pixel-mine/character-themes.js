// Native Pixel Mine theme catalog (original Sakura Night + 8 character-inspired themes).

export const PRISM_RAINBOW_PALETTE = Object.freeze([
  '#FF6B8B',
  '#FF9F43',
  '#FFD166',
  '#7AE582',
  '#38BDF8',
  '#818CF8',
  '#C084FC',
]);

export const PIXEL_MINE_THEMES = Object.freeze([
  Object.freeze({
    id: 'pixel-mine',
    name: 'Sakura Night',
    displayName: 'Pixel Mine — Sakura Night',
    characterId: null,
    characterName: 'Original Theme',
    light: false,
    background: '#171326',
    surface: '#241C35',
    accent: '#B77BEE',
    foreground: '#F5F0FF',
    swatches: Object.freeze(['#171326', '#241C35', '#B77BEE', '#F29AC7']),
  }),
  Object.freeze({
    id: 'pixel-mine-thunder',
    name: 'Violet Thunder',
    displayName: 'Pixel Mine — Violet Thunder',
    characterId: 'thunder',
    characterName: 'Thunder Kimono',
    light: false,
    background: '#151020',
    surface: '#241831',
    accent: '#B184F5',
    foreground: '#F2E8FF',
    swatches: Object.freeze(['#151020', '#241831', '#B184F5', '#F2E8FF']),
  }),
  Object.freeze({
    id: 'pixel-mine-golden',
    name: 'Golden Radiance',
    displayName: 'Pixel Mine — Golden Radiance',
    characterId: 'golden',
    characterName: 'Solar Lantern',
    light: false,
    background: '#1C170F',
    surface: '#302619',
    accent: '#F4C568',
    foreground: '#FFF1D4',
    swatches: Object.freeze(['#1C170F', '#302619', '#F4C568', '#FFF1D4']),
  }),
  Object.freeze({
    id: 'pixel-mine-amber',
    name: 'Crimson Ember',
    displayName: 'Pixel Mine — Crimson Ember',
    characterId: 'amber',
    characterName: 'Amber Swordplay',
    light: false,
    background: '#201310',
    surface: '#35201B',
    accent: '#FF985B',
    foreground: '#FFE9DB',
    swatches: Object.freeze(['#201310', '#35201B', '#FF985B', '#FFE9DB']),
  }),
  Object.freeze({
    id: 'pixel-mine-lavender',
    name: 'Cyber Lavender',
    displayName: 'Pixel Mine — Cyber Lavender',
    characterId: 'lavender',
    characterName: 'Lavender Hacker',
    light: false,
    background: '#141323',
    surface: '#24213A',
    accent: '#B8A0F8',
    foreground: '#EDE8FF',
    swatches: Object.freeze(['#141323', '#24213A', '#B8A0F8', '#7FE7F2']),
  }),
  Object.freeze({
    id: 'pixel-mine-sakura',
    name: 'Sakura Blossom',
    displayName: 'Pixel Mine — Sakura Blossom',
    characterId: 'sakura',
    characterName: 'Sakura Mage',
    light: true,
    background: '#FCF2F6',
    surface: '#F2E1EA',
    accent: '#AC4878',
    foreground: '#492B40',
    swatches: Object.freeze(['#FCF2F6', '#F2E1EA', '#AC4878', '#492B40']),
  }),
  Object.freeze({
    id: 'pixel-mine-nao-star',
    name: 'Starlight Dream',
    displayName: 'Pixel Mine — Starlight Dream',
    characterId: 'nao-star',
    characterName: 'Nao Star',
    light: false,
    background: '#10152B',
    surface: '#202B48',
    accent: '#FFDA83',
    foreground: '#EEF1FF',
    swatches: Object.freeze(['#10152B', '#202B48', '#FFDA83', '#95A6FF']),
  }),
  Object.freeze({
    id: 'pixel-mine-luna-moon',
    name: 'Frozen Moon',
    displayName: 'Pixel Mine — Frozen Moon',
    characterId: 'luna-moon',
    characterName: 'Luna Moon',
    light: false,
    background: '#0E1C2B',
    surface: '#1D3043',
    accent: '#A3E4FA',
    foreground: '#E9F8FF',
    swatches: Object.freeze(['#0E1C2B', '#1D3043', '#A3E4FA', '#E9F8FF']),
  }),
  Object.freeze({
    id: 'pixel-mine-prism-hanfu',
    name: 'Prismatic Harmony',
    displayName: 'Pixel Mine — Prismatic Harmony',
    characterId: 'prism-hanfu',
    characterName: 'Prism Hanfu',
    light: false,
    background: '#21182C',
    surface: '#34263E',
    accent: '#EDA7D3',
    foreground: '#FFF0FA',
    swatches: Object.freeze(['#21182C', '#34263E', '#EDA7D3', '#C084FC']),
    prismDots: PRISM_RAINBOW_PALETTE,
  }),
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

// Match the active Herdr theme() object against the 9 Pixel Mine themes.
// Returns null when a built-in or third-party host theme (e.g. Paper, Graphite) is active.
export function detectActivePixelMineTheme(t) {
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

// app.theme selects an appearance-specific slot; it does not change a pinned
// appearance. Match an explicit picker choice using the native settings API.
export async function applyPixelMineTheme(id, { read, write, run }) {
  const entry = getPixelMineTheme(id);
  if (!entry) return false;
  const appearance = entry.light ? 'light' : 'dark';
  for (let attempt = 0; attempt < 3; attempt++) {
    const raw = await read();
    const person = raw === null ? {} : JSON.parse(raw);
    if (!person || typeof person !== 'object' || Array.isArray(person)) throw Error('Invalid appearance settings');
    if (person.appearance !== appearance) {
      try {
        await write(JSON.stringify({ ...person, appearance }, null, 2) + '\n', raw);
      } catch (error) {
        if (attempt < 2) continue;
        throw error;
      }
    }
    return selectPixelMineTheme(id, run);
  }
  return false;
}

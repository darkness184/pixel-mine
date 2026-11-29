const artRoot = 'mods/pixel-mine/art/cards/';
export const CARD_EMBLEMS = artRoot + 'emblems.png';

function visual(id, primary, secondary, surface, line, emblem) {
  return Object.freeze({ primary, secondary, surface, line, emblem, art: artRoot + id + '.png', frame: artRoot + id + '-frame.png' });
}

const themes = Object.freeze({
  thunder: visual('thunder', '#A855F7', '#D8B4FE', '#21122F', '#693497', 'ϟ'),
  golden: visual('golden', '#FBBF24', '#FDE68A', '#2B1A12', '#875C28', '☀'),
  amber: visual('amber', '#F97316', '#FDBA74', '#2C141A', '#874035', '⚔'),
  lavender: visual('lavender', '#C084FC', '#E9D5FF', '#211331', '#714D9B', '▣'),
  sakura: visual('sakura', '#F472B6', '#FBCFE8', '#301628', '#8F426E', '✿'),
  'nao-star': visual('nao-star', '#FBBF24', '#818CF8', '#181B3B', '#565FA2', '★'),
  'luna-moon': visual('luna-moon', '#60A5FA', '#BAE6FD', '#101F35', '#3A6591', '☾'),
  'prism-hanfu': visual('prism-hanfu', '#F472B6', '#A5F3FC', '#2B152C', '#8C4A88', '❖'),
});

const fallback = Object.freeze({
  primary: '#B77BEE', secondary: '#F5F0FF', surface: '#241C35', line: '#625276', emblem: '◆', art: null,
});

export const cardThemeIds = Object.freeze(Object.keys(themes));
const palettes = new Map(cardThemeIds.map((id, emblemIndex) =>
  [id, Object.freeze({ ...themes[id], emblemIndex })]));
const fallbackPalette = Object.freeze({ ...fallback, emblemIndex: -1 });

// GPUI's application asset loader keeps these static image paths cached. An
// unavailable background leaves the themed native surface and frame visible.
export function cardTheme(id) {
  return palettes.get(id) ?? fallbackPalette;
}

export const CARD_GAP = 8;
export const CARD_PADDING = 8;

// Content-driven card dimensions: quota/model rows add height, never clip the picker.
export function cardMetrics({ hero = false, quotaHeight = 0, model = false } = {}) {
  const stageHeight = hero ? 98 : 82;
  return { spriteSize: hero ? 96 : 80, stageHeight, padding: 5, gap: 3,
    baseHeight: stageHeight + 79 + Math.max(0, quotaHeight) + (quotaHeight > 0 ? 3 : 0) + (model ? 17 : 0),
    previousBaseHeight: hero ? 216 : 195 };
}
const MIN_CELL = 138;
const MIN_THREE_CELL = 158;

export function cardLayout(width, count) {
  const columns = count >= 3 && width >= MIN_THREE_CELL * 3 + CARD_GAP * 2 ? 3
    : count >= 2 && width >= MIN_CELL * 2 + CARD_GAP ? 2 : 1;
  const cellWidth = Math.max(0, Math.floor((width - (columns - 1) * CARD_GAP) / columns));
  return { columns, cellWidth, hero: count === 1 };
}

export function cardRows(items, columns) {
  const rows = [];
  for (let i = 0; i < items.length; i += columns) rows.push(items.slice(i, i + columns));
  return rows;
}

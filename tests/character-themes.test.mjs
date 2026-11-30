import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  PIXEL_MINE_THEMES,
  PRISM_RAINBOW_PALETTE,
  detectActivePixelMineTheme,
  getPixelMineTheme,
  isPixelMineThemeId,
  selectPixelMineTheme,
  applyPixelMineTheme,
} from '../mods/pixel-mine/character-themes.js';
import { isExperimentalStageEnabled } from '../mods/pixel-mine/world-stage.js';
import {
  SPACE_MATERIAL_ICONS_KEY,
  resolveSpaceMaterial,
  setSpaceMaterial,
} from '../mods/pixel-mine-spaces/space-icons.js';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const THEMES_DIR = path.join(REPO_ROOT, 'themes');
const HEX_RE = /^#[0-9A-Fa-f]{6}$/;

const EXPECTED_ANCHORS = {
  'pixel-mine-thunder': { background: '#0D0C14', surface: '#1C1728', accent: '#A06BFF', foreground: '#F4F2FA', light: false },
  'pixel-mine-golden': { background: '#1C170F', surface: '#302619', accent: '#F4C568', foreground: '#FFF1D4', light: false },
  'pixel-mine-amber': { background: '#201310', surface: '#35201B', accent: '#FF985B', foreground: '#FFE9DB', light: false },
  'pixel-mine-lavender': { background: '#141323', surface: '#24213A', accent: '#7FE7F2', foreground: '#EDE8FF', light: false },
  'pixel-mine-sakura': { background: '#FCF2F6', surface: '#F2E1EA', accent: '#AC4878', foreground: '#492B40', light: true },
  'pixel-mine-nao-star': { background: '#10152B', surface: '#202B48', accent: '#FFDA83', foreground: '#EEF1FF', light: false },
  'pixel-mine-luna-moon': { background: '#0E1C2B', surface: '#1D3043', accent: '#A3E4FA', foreground: '#E9F8FF', light: false },
  'pixel-mine-prism-hanfu': { background: '#21182C', surface: '#34263E', accent: '#EDA7D3', foreground: '#FFF0FA', light: false },
};

function relativeLuminance(hex) {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const lin = c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrastRatio(hexA, hexB) {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

function loadThemeJson(id) {
  const full = path.join(THEMES_DIR, `${id}.json`);
  assert.equal(fs.existsSync(full), true, `missing theme JSON: ${full}`);
  return JSON.parse(fs.readFileSync(full, 'utf-8'));
}

test('all 16 Pixel Mine variants have unique stable IDs, valid native schema, and complete 16-color ANSI palettes', () => {
  assert.equal(PIXEL_MINE_THEMES.length, 16);
  const ids = PIXEL_MINE_THEMES.map(entry => entry.id);
  assert.equal(new Set(ids).size, 16);
  assert.ok(ids.includes('pixel-mine'));

  // Verify no extra layouts were created
  const layoutFiles = fs.readdirSync(path.join(REPO_ROOT, 'layouts')).filter(f => f.endsWith('.json'));
  assert.deepEqual(layoutFiles, ['pixel-mine.json']);

  const requiredColorTokens = [
    'chrome', 'canvas', 'background', 'surface', 'raised', 'border',
    'hover', 'selected', 'accent', 'dim', 'muted', 'foreground',
    'working', 'blocked', 'error', 'done', 'idle', 'unknown',
  ];
  const extraCharacterTokens = ['popover', 'input', 'accent_foreground', 'ring'];

  for (const entry of PIXEL_MINE_THEMES) {
    assert.equal(isPixelMineThemeId(entry.id), true);
    assert.equal(getPixelMineTheme(entry.id), entry);
    const json = loadThemeJson(entry.id);
    assert.equal('name' in json, false, `${entry.id} must not include unsupported top-level 'name' field rejected by Herdr 0.1.18`);
    assert.match(json.background, HEX_RE, `${entry.id} background`);
    assert.match(json.foreground, HEX_RE, `${entry.id} foreground`);
    assert.match(json.cursor, HEX_RE, `${entry.id} cursor`);
    assert.match(json.selection, HEX_RE, `${entry.id} selection`);
    assert.equal(Array.isArray(json.ansi), true, `${entry.id} ansi array`);
    assert.equal(json.ansi.length, 16, `${entry.id} ansi must have 16 colors`);
    for (const c of json.ansi) assert.match(c, HEX_RE, `${entry.id} ansi entry ${c}`);

    for (const tok of requiredColorTokens) {
      assert.match(json.colors?.[tok] ?? '', HEX_RE, `${entry.id} colors.${tok}`);
    }

    if (entry.id !== 'pixel-mine') {
      for (const tok of extraCharacterTokens) {
        assert.match(json.colors?.[tok] ?? '', HEX_RE, `${entry.id} colors.${tok}`);
      }
      const anchor = EXPECTED_ANCHORS[entry.id] ?? entry;
      assert.equal(json.background.toUpperCase(), anchor.background);
      assert.equal(json.colors.surface.toUpperCase(), anchor.surface);
      assert.equal(json.colors.accent.toUpperCase(), anchor.accent);
      assert.equal(json.foreground.toUpperCase(), anchor.foreground);
    }
  }

  // Prism Hanfu selectively uses all 7 rainbow colors in ANSI/status palette
  const prism = loadThemeJson('pixel-mine-prism-hanfu');
  const prismHexSet = new Set([
    ...prism.ansi.map(c => c.toUpperCase()),
    ...Object.values(prism.colors).map(c => c.toUpperCase()),
  ]);
  for (const hex of PRISM_RAINBOW_PALETTE) {
    assert.equal(prismHexSet.has(hex), true, `Prism Hanfu palette must include ${hex}`);
  }
});

test('all 16 Pixel Mine variants meet text, muted, accent, and semantic status contrast requirements', () => {
  for (const entry of PIXEL_MINE_THEMES) {
    const json = loadThemeJson(entry.id);
    const c = json.colors;
    assert.equal(relativeLuminance(c.background) > 0.5, entry.light, `${entry.id} light/dark luminance classification`);

    assert.ok(contrastRatio(c.foreground, c.background) >= 7.0, `${entry.id} fg/bg contrast`);
    assert.ok(contrastRatio(c.foreground, c.surface) >= 6.0, `${entry.id} fg/surface contrast`);
    assert.ok(contrastRatio(c.muted, c.background) >= 4.5, `${entry.id} muted/bg contrast`);
    assert.ok(contrastRatio(c.dim, c.background) >= 4.5, `${entry.id} dim/bg contrast`);
    assert.ok(contrastRatio(c.muted, c.surface) >= 4.0, `${entry.id} muted/surface contrast`);

    for (const statusTok of ['working', 'blocked', 'error', 'done']) {
      assert.ok(
        contrastRatio(c[statusTok], c.background) >= 4.5,
        `${entry.id} ${statusTok}/bg contrast (${contrastRatio(c[statusTok], c.background).toFixed(2)})`,
      );
    }
    if (c.accent_foreground) {
      assert.ok(
        contrastRatio(c.accent_foreground, c.accent) >= 4.5,
        `${entry.id} accent_foreground/accent contrast`,
      );
    }
  }
});

test('theme discovery, selection, active detection, and World/Space independence work across all 16 variants', () => {
  for (const entry of PIXEL_MINE_THEMES) {
    const json = loadThemeJson(entry.id);
    assert.equal(detectActivePixelMineTheme(json.colors), entry.id);

    const calls = [];
    const ok = selectPixelMineTheme(entry.id, (cmd, args) => calls.push([cmd, args]));
    assert.equal(ok, true);
    assert.deepEqual(calls, [['app.theme', { name: entry.id }]]);

    // Sakura Island World stays enabled independently of theme
    assert.equal(isExperimentalStageEnabled({ options: {}, readShared: () => undefined }), true);
  }

  // Built-in host themes (Paper, Graphite) do not falsely match any Pixel Mine theme
  assert.equal(detectActivePixelMineTheme({ chrome: '#FAFAFA', surface: '#F0F0F0', accent: '#2563EB' }), null);
  assert.equal(detectActivePixelMineTheme({ chrome: '#1E1E1E', surface: '#252526', accent: '#007ACC' }), null);
  assert.equal(selectPixelMineTheme('unknown-theme', () => {}), false);

  // Switching themes never mutates Space material icon assignments
  const sharedMap = new Map();
  const store = {
    readShared: k => sharedMap.get(k),
    writeShared: (k, v) => sharedMap.set(k, structuredClone(v)),
  };
  const space = { id: 'sp-alpha', name: 'Alpha' };
  setSpaceMaterial(space, 'spirit-bloom', store);
  for (const entry of PIXEL_MINE_THEMES) {
    selectPixelMineTheme(entry.id, () => {});
    assert.equal(resolveSpaceMaterial(space, store)?.id, 'spirit-bloom');
  }
  assert.deepEqual(sharedMap.get(SPACE_MATERIAL_ICONS_KEY), { 'sp-alpha': 'spirit-bloom' });
});

test('Character Theme Picker reuses existing character sprites, keeps host settings accessible, and adds zero timers', () => {
  const mainSrc = fs.readFileSync(path.join(REPO_ROOT, 'mods', 'pixel-mine', 'main.js'), 'utf-8');
  assert.match(mainSrc, /part === 'theme-picker'/);
  assert.match(mainSrc, /themePickerView\(\)/);
  assert.match(mainSrc, /chibiSprite\(family\.characterId, 'idle', 0, 28\)/);
  assert.match(mainSrc, /All Herdr Themes \(Settings → Look\)/);
  assert.match(mainSrc, /run\('app\.settings', \{ section: 'look' \}\)/);

  // Theme picker returns before timer creation in init() (3 pre-existing timers, zero new)
  const timerCalls = mainSrc.match(/cx\.timer\.every\(/g) ?? [];
  assert.equal(timerCalls.length, 3, 'must not add any new periodic timers to mods/pixel-mine/main.js');
});


test('explicit theme selection applies matching appearance without losing personal settings', async () => {
  let raw = JSON.stringify({ appearance: 'dark', sounds: { enabled: true }, font_size: 13 });
  const calls = [];
  const host = {
    read: async () => raw,
    write: async (next, expected) => { assert.equal(expected, raw); raw = next; },
    run: (cmd, args) => calls.push([cmd, args]),
  };
  await applyPixelMineTheme('pixel-mine-sakura', host);
  assert.equal(JSON.parse(raw).appearance, 'light');
  assert.deepEqual(JSON.parse(raw).sounds, { enabled: true });
  await applyPixelMineTheme('pixel-mine-prism-hanfu', host);
  assert.equal(JSON.parse(raw).appearance, 'dark');
  assert.equal(JSON.parse(raw).font_size, 13);
  assert.deepEqual(calls.map(c => c[1].name), ['pixel-mine-sakura', 'pixel-mine', 'pixel-mine-prism-hanfu-light', 'pixel-mine-prism-hanfu']);
});

test('theme application retries concurrent settings edits and fails safely on invalid settings', async () => {
  let writes = 0;
  let raw = '{}';
  const calls = [];
  await applyPixelMineTheme('pixel-mine-sakura', {
    read: async () => raw,
    write: async next => { if (++writes === 1) { raw = '{"font_size":15}'; throw Error('stale'); } raw = next; },
    run: (...args) => calls.push(args),
  });
  assert.equal(JSON.parse(raw).font_size, 15);
  assert.equal(JSON.parse(raw).appearance, 'light');
  assert.equal(writes, 2);
  await assert.rejects(() => applyPixelMineTheme('pixel-mine-sakura', {
    read: async () => '{bad', write: async () => assert.fail(), run: () => assert.fail(),
  }));
  assert.equal(calls.length, 2);
});


test('terminal foregrounds and semantic ANSI colors stay readable in every native variant', () => {
  for (const entry of PIXEL_MINE_THEMES) {
    const json = loadThemeJson(entry.id);
    assert.ok(contrastRatio(json.foreground, json.background) >= 7, entry.id);
    for (const index of [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15]) {
      assert.ok(contrastRatio(json.ansi[index], json.background) >= 4.5, `${entry.id} ANSI ${index}`);
    }
    assert.ok(contrastRatio(json.foreground, json.selection) >= 4.5, `${entry.id} selection`);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

import {
  APPEARANCE_DEFAULT_ENABLED_OPACITY,
  APPEARANCE_KEY,
  APPEARANCE_MAX_OPACITY,
  APPEARANCE_MIN_OPACITY,
  APPEARANCE_PRESETS,
  DEFAULT_APPEARANCE,
  WINDOWS_TRANSPARENCY_UNSUPPORTED_REASON,
  applyAppearanceToLayout,
  createGlobalZoomWheelHandler,
  createHeaderNewMenuController,
  detectDesktopTransparencyCapability,
  normalizeAppearance,
  readAppearance,
  restoreOpaqueLayout,
  surfaceBackground,
  withHexAlpha,
} from '../mods/pixel-mine/desktop-controls.js';

const REPO = path.resolve(import.meta.dirname, '..');

test('23L: layouts/pixel-mine.json routes tabs block to Pixel Mine tabs part with window_drag and opaque defaults', async () => {
  const lay = JSON.parse(await fs.readFile(path.join(REPO, 'layouts/pixel-mine.json'), 'utf-8'));
  assert.equal(lay.background, 'canvas');
  assert.equal(lay.terminal_opacity, 1);
  assert.equal(lay.window_blur, undefined);
  const work = lay.children.find(c => c.id === 'work');
  const tabs = work.children.find(c => c.id === 'tabs');
  assert.equal(tabs.window_drag, true);
  assert.deepEqual(tabs.content, { mod: 'pixel-mine', props: { part: 'tabs' } });
});

test('23L: empty header-bar right-click reuses native new-menu popup and debounces duplicate opens', () => {
  const opened = [];
  let now = 1000;
  const openMenu = createHeaderNewMenuController({
    openOverlayFn: spec => opened.push(spec),
    debounceMs: 220,
    nowFn: () => now,
  });

  assert.equal(openMenu(), true);
  assert.equal(opened.length, 1);
  assert.deepEqual(opened[0], { mod: 'new-menu', kind: 'popup', width: 250, height: 512 });

  // Rapid second right-click within debounce window is ignored (prevents duplicate menus)
  now += 100;
  assert.equal(openMenu(), false);
  assert.equal(opened.length, 1);

  // After debounce window, opens cleanly again
  now += 200;
  assert.equal(openMenu(), true);
  assert.equal(opened.length, 2);
});

test('23L: Ctrl + mouse wheel drives native app.zoom_in / app.zoom_out and leaves unmodified wheel untouched', () => {
  const commands = [];
  let now = 5000;
  const handleWheel = createGlobalZoomWheelHandler({
    runCommand: cmd => commands.push(cmd),
    cooldownMs: 90,
    stepPx: 24,
    nowFn: () => now,
  });

  // Unmodified wheel must return false (never hijacks World camera zoom, tab switching, or scrolling)
  assert.equal(handleWheel({ modifiers: { control: false, alt: false }, delta_lines: { y: 1 } }), false);
  assert.equal(handleWheel({ modifiers: { control: true, alt: true }, delta_lines: { y: 1 } }), false);
  assert.equal(commands.length, 0);

  // Ctrl + notched wheel up -> app.zoom_in
  assert.equal(handleWheel({ modifiers: { control: true, alt: false }, delta_lines: { y: 1 } }), true);
  assert.deepEqual(commands, ['app.zoom_in']);

  // Cooldown suppresses burst duplicate within 90ms
  now += 30;
  assert.equal(handleWheel({ modifiers: { control: true, alt: false }, delta_lines: { y: 1 } }), true);
  assert.equal(commands.length, 1);

  // Ctrl + notched wheel down -> app.zoom_out
  now += 100;
  assert.equal(handleWheel({ modifiers: { control: true, alt: false }, delta_lines: { y: -1 } }), true);
  assert.deepEqual(commands, ['app.zoom_in', 'app.zoom_out']);

  // Smooth touchpad accumulation
  now += 150;
  assert.equal(handleWheel({ modifiers: { control: true, alt: false }, delta: { y: -10 } }), true);
  assert.equal(commands.length, 2);
  assert.equal(handleWheel({ modifiers: { control: true, alt: false }, delta: { y: -18 } }), true);
  assert.deepEqual(commands, ['app.zoom_in', 'app.zoom_out', 'app.zoom_out']);
});

test('23L: Window Transparency & Blur appearance model respects defaults, 40-100% bounds, Light/Dark themes, and clean reset', async () => {
  assert.deepEqual(DEFAULT_APPEARANCE, { enabled: false, opacity: 85, blur: true });
  assert.equal(APPEARANCE_DEFAULT_ENABLED_OPACITY, 85);
  assert.equal(APPEARANCE_MIN_OPACITY, 40);
  assert.equal(APPEARANCE_MAX_OPACITY, 100);
  assert.deepEqual(APPEARANCE_PRESETS, [40, 70, 85, 100]);

  assert.deepEqual(normalizeAppearance(null), DEFAULT_APPEARANCE);
  assert.deepEqual(normalizeAppearance({ enabled: true }), { enabled: true, opacity: 85, blur: true });
  assert.deepEqual(normalizeAppearance({ enabled: true, opacity: 15, blur: false }), { enabled: true, opacity: 40, blur: false });
  assert.deepEqual(normalizeAppearance({ enabled: true, opacity: 140, blur: true }), { enabled: true, opacity: 100, blur: true });
  assert.deepEqual(readAppearance(k => (k === APPEARANCE_KEY ? { enabled: true, opacity: 70, blur: false } : undefined)), { enabled: true, opacity: 70, blur: false });

  assert.equal(withHexAlpha('#14101E', 100), '#14101eff');
  assert.equal(withHexAlpha('#14101E', 85), '#14101ed9');
  assert.equal(withHexAlpha('#14101E', 70), '#14101eb3');
  assert.equal(withHexAlpha('#14101E', 40), '#14101e66');
  assert.equal(withHexAlpha('#fff', 85), '#ffffffd9');

  assert.equal(surfaceBackground('#1a1426', { enabled: false, opacity: 85, blur: true }), '#1a1426');
  assert.equal(surfaceBackground('#1a1426', { enabled: true, opacity: 100, blur: true }), '#1a1426');
  assert.equal(surfaceBackground('#1a1426', { enabled: true, opacity: 85, blur: true }), '#00000000');

  const baseLayout = JSON.parse(await fs.readFile(path.join(REPO, 'layouts/pixel-mine.json'), 'utf-8'));

  // Disabled appearance produces zero changes on default opaque layout
  const r0 = applyAppearanceToLayout(baseLayout, DEFAULT_APPEARANCE, { canvas: '#14101e', chrome: '#1a1426', background: '#14101e' });
  assert.equal(r0.changed, false);

  // Dark theme 85% with blur enabled
  const darkTheme = { canvas: '#14101e', chrome: '#1a1426', background: '#14101e' };
  const rDark = applyAppearanceToLayout(baseLayout, { enabled: true, opacity: 85, blur: true }, darkTheme);
  assert.equal(rDark.changed, true);
  assert.equal(rDark.layout.window_blur, true);
  assert.equal(rDark.layout.terminal_opacity, 0);
  assert.equal(rDark.layout.children[0].background, '#1a1426d9');
  assert.equal(rDark.layout.children[1].children[0].background, '#1a1426d9');
  assert.equal(rDark.layout.children[1].children[1].children[0].content.pane.background, '#14101ed9');

  // Light theme 70% with blur disabled
  const lightTheme = { canvas: '#f7f2fb', chrome: '#efe8f6', background: '#fbf8fe' };
  const rLight = applyAppearanceToLayout(rDark.layout, { enabled: true, opacity: 70, blur: false }, lightTheme);
  assert.equal(rLight.changed, true);
  assert.equal(rLight.layout.window_blur, false);
  assert.equal(rLight.layout.children[0].background, '#efe8f6b3');
  assert.equal(rLight.layout.children[1].children[1].children[0].content.pane.background, '#fbf8feb3');

  // Reset back to opaque restores exact semantic layout tokens
  const rReset = applyAppearanceToLayout(rLight.layout, DEFAULT_APPEARANCE, lightTheme);
  assert.equal(rReset.changed, true);
  assert.equal(rReset.layout.window_blur, undefined);
  assert.equal(rReset.layout.background, 'canvas');
  assert.equal(rReset.layout.terminal_opacity, 1);
  assert.equal(rReset.layout.children[0].background, 'chrome');
  assert.equal(rReset.layout.children[1].children[1].children[0].content.pane.background, 'background');
});

test('23L.3: Windows transparency capability guard disables unsupported writes and safely restores opaque layout', async () => {
  const winCap = detectDesktopTransparencyCapability({ platform: 'windows' });
  assert.equal(winCap.supported, false);
  assert.equal(winCap.platform, 'windows');
  assert.equal(winCap.reason, WINDOWS_TRANSPARENCY_UNSUPPORTED_REASON);

  // Never assumes future Herdr versions support Windows transparency solely from version numbers;
  // requires explicit native hostCapabilities.desktopTransparency === true.
  const winVersionOnly = detectDesktopTransparencyCapability({ platform: 'Windows', hostCapabilities: { version: '9.9.9' } });
  assert.equal(winVersionOnly.supported, false);
  const winSupported = detectDesktopTransparencyCapability({ platform: 'windows', hostCapabilities: { desktopTransparency: true } });
  assert.equal(winSupported.supported, true);
  assert.equal(winSupported.reason, null);

  // surfaceBackground stays opaque on unsupported Windows hosts even if saved appearance is enabled.
  assert.equal(surfaceBackground('#1a1426', { enabled: true, opacity: 70, blur: true }, winCap), '#1a1426');
  assert.equal(surfaceBackground('#1a1426', { enabled: true, opacity: 70, blur: true }, winSupported), '#00000000');

  // applyAppearanceToLayout is a strict no-op when capability.supported === false.
  const baseLayout = JSON.parse(await fs.readFile(path.join(REPO, 'layouts/pixel-mine.json'), 'utf-8'));
  const darkTheme = { canvas: '#14101e', chrome: '#1a1426', background: '#14101e' };
  const blocked = applyAppearanceToLayout(baseLayout, { enabled: true, opacity: 70, blur: true }, darkTheme, { capability: winCap });
  assert.equal(blocked.changed, false);
  assert.deepEqual(blocked.layout, baseLayout);

  // restoreOpaqueLayout reverts translucent #RRGGBBAA fields, window_blur, and terminal_opacity: 0
  // while preserving unrelated user customizations (e.g., custom theme object, custom solid #RRGGBB colors, custom width).
  const customized = JSON.parse(JSON.stringify(baseLayout));
  customized.theme = { light: 'pixel-mine-amber-light', dark: 'pixel-mine-amber' };
  customized.window_blur = true;
  customized.terminal_opacity = 0;
  customized.background = '#2013109e';
  customized.children[0].width = 412;
  customized.children[0].background = '#201310b3';
  customized.children[1].children[0].background = '#221122'; // custom solid 6-digit hex color must be preserved
  customized.children[1].children[1].children[0].content.pane.background = '#201310b3';

  const restored = restoreOpaqueLayout(customized, { canvas: '#201310', chrome: '#201310', background: '#201310' });
  assert.equal(restored.changed, true);
  assert.deepEqual(restored.layout.theme, { light: 'pixel-mine-amber-light', dark: 'pixel-mine-amber' });
  assert.equal(restored.layout.window_blur, undefined);
  assert.equal(restored.layout.terminal_opacity, 1);
  assert.equal(restored.layout.background, 'canvas');
  assert.equal(restored.layout.children[0].width, 412);
  assert.equal(restored.layout.children[0].background, 'chrome');
  assert.equal(restored.layout.children[1].children[0].background, '#221122');
  assert.equal(restored.layout.children[1].children[1].children[0].content.pane.background, 'background');

  // Re-running restoreOpaqueLayout on an already opaque layout is a clean no-op.
  const secondRestore = restoreOpaqueLayout(restored.layout);
  assert.equal(secondRestore.changed, false);
});

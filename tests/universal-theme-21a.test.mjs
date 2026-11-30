import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import module from 'node:module';
import { isExperimentalStageEnabled, WORLD_STAGE_KEY, WorldStageController } from '../mods/pixel-mine/world-stage.js';

// Lightweight gpui-kit / gpui-base element recorder for verifying rendered color tokens across themes.
const stubKit = `
function makeEl(kind, init = {}) {
  const node = { kind, ...init, styles: {}, attrs: {}, kids: [] };
  const proxy = new Proxy(node, {
    get(target, prop) {
      if (prop === 'child') return c => { if (c != null) target.kids.push(c); return proxy; };
      if (prop === 'children') return arr => { for (const c of arr ?? []) if (c != null) target.kids.push(c); return proxy; };
      if (prop === 'when') return (cond, fn) => (cond ? fn(proxy) : proxy);
      if (prop === 'bg' || prop === 'text_color' || prop === 'border_color' || prop === 'id' || prop === 'tooltip') {
        return val => { target.styles[prop] = val; return proxy; };
      }
      if (prop in target) return target[prop];
      return (...args) => { target.attrs[prop] = args; return proxy; };
    },
  });
  return proxy;
}
export const div = () => makeEl('div');
export const image = src => makeEl('image', { src });
`;
const stubBase = `
import { div } from 'gpui-kit';
export const v_flex = () => div();
export const ScrollHandle = { new: () => ({ scroll_to_item() {} }) };
    export const h_flex = () => div();
export const InputState = { new: opts => ({ opts }) };
export const Input = { new: state => div() };
export const Popup = { new: (id, trigger) => { const p = div().id(id).child(trigger); return p; } };
`;

const stubHerdr = `
export const shared = () => undefined;
export const setShared = () => {};
export const appHome = () => '';
export const checking = () => false;
`;

module.registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'gpui-kit') return { shortCircuit: true, url: 'data:text/javascript;base64,' + Buffer.from(stubKit).toString('base64') };
    if (specifier === 'gpui-base') return { shortCircuit: true, url: 'data:text/javascript;base64,' + Buffer.from(stubBase).toString('base64') };
    if (specifier === 'herdr') return { shortCircuit: true, url: 'data:text/javascript;base64,' + Buffer.from(stubHerdr).toString('base64') };
    return nextResolve(specifier, context);
  },
});

const { isLightTheme, premiumCard } = await import('../mods/pixel-mine/card-view.js');
const { worldStageScene } = await import('../mods/pixel-mine/scene.js');

const THEMES = {
  pixelMine: { name: 'pixel-mine', chrome: '#171326', background: '#171326', surface: '#241C35', foreground: '#F5F0FF', muted: '#A79BB8', dim: '#7E7292', border: '#4A3B60', accent: '#B77BEE', selected: '#302440', hover: '#382B4B', blocked: '#FFBE73', error: '#FF898C', done: '#F29AC7' },
  graphite: { name: 'graphite', chrome: '#18181b', background: '#18181b', surface: '#232327', foreground: '#f4f4f5', muted: '#a1a1aa', dim: '#71717a', border: '#3f3f46', accent: '#93c5fd', selected: '#27272a', hover: '#303036', blocked: '#f59e0b', error: '#f87171', done: '#34d399' },
  ink: { name: 'ink', chrome: '#0e1116', background: '#0e1116', surface: '#161b22', foreground: '#e6edf3', muted: '#8b949e', dim: '#6e7681', border: '#30363d', accent: '#79c0ff', selected: '#1f2937', hover: '#21262d', blocked: '#d29922', error: '#f85149', done: '#56d364' },
  moss: { name: 'moss', chrome: '#141916', background: '#141916', surface: '#1d2420', foreground: '#e8efe9', muted: '#99aa9e', dim: '#6d7f73', border: '#334038', accent: '#86efac', selected: '#243028', hover: '#2a382f', blocked: '#eab308', error: '#f87171', done: '#4ade80' },
  atomOneDark: { name: 'atom-one-dark', chrome: '#21252b', background: '#282c34', surface: '#2c313c', foreground: '#abb2bf', muted: '#7f848e', dim: '#5c6370', border: '#3e4451', accent: '#61afef', selected: '#323842', hover: '#383e4a', blocked: '#e5c07b', error: '#e06c75', done: '#98c379' },
  paperLight: { name: 'paper', light: true, chrome: '#ffffff', background: '#fafaf9', surface: '#f4f4f5', foreground: '#1c1917', muted: '#57534e', dim: '#78716c', border: '#d6d3d1', accent: '#2563eb', selected: '#e7e5e4', hover: '#ededec', blocked: '#b45309', error: '#dc2626', done: '#15803d' },
  customLight: { chrome: '#f7f3eb', foreground: '#22201c', muted: '#6b655c', dim: '#8a8378', border: '#d8d0c3', accent: '#9333ea', blocked: '#a16207', error: '#b91c1c' },
  customDark: { chrome: '#101520', foreground: '#edf2f7', muted: '#94a3b8', dim: '#64748b', border: '#334155', accent: '#38bdf8', blocked: '#fbbf24', error: '#fb7185' },
};

function walk(node, visit) {
  if (!node || typeof node !== 'object') return;
  visit(node);
  for (const child of node.kids ?? []) walk(child, visit);
}

test('Task 21A: isExperimentalStageEnabled keeps Sakura Island active across all host themes unless explicitly disabled', () => {
  for (const theme of Object.values(THEMES)) {
    assert.equal(isExperimentalStageEnabled({ sakuraTheme: theme.name === 'pixel-mine' }), true, theme.name);
    assert.equal(isExperimentalStageEnabled({ readShared: k => (k === WORLD_STAGE_KEY ? undefined : null) }), true);
    assert.equal(isExperimentalStageEnabled({ readShared: k => (k === WORLD_STAGE_KEY ? false : null) }), false);
    assert.equal(isExperimentalStageEnabled({ options: { experimentalStage: false } }), false);
  }
});

test('Task 21A: isLightTheme classifies Paper Light and custom light themes separately from all dark themes', () => {
  assert.equal(isLightTheme(THEMES.pixelMine), false);
  assert.equal(isLightTheme(THEMES.graphite), false);
  assert.equal(isLightTheme(THEMES.ink), false);
  assert.equal(isLightTheme(THEMES.moss), false);
  assert.equal(isLightTheme(THEMES.atomOneDark), false);
  assert.equal(isLightTheme(THEMES.customDark), false);
  assert.equal(isLightTheme(THEMES.paperLight), true);
  assert.equal(isLightTheme(THEMES.customLight), true);
  assert.equal(isLightTheme(null), false);
});

test('Task 21A: premiumCard keeps character name, model, and quota text legible over dark RPG cards on Paper Light', () => {
  const controls = { pressCard() {}, clickCard() {}, press() {}, click() {}, activate() {} };
  const makeCard = t => premiumCard({
    worker: { space: 's1', address: 't1', name: 'agent-1' },
    character: { id: 'thunder', name: 'Thunder Kimono' },
    name: 'Thunder Kimono',
    status: { kind: 'working', label: 'Working', color: t.accent },
    portrait: { kind: 'portrait' },
    width: 176,
    hero: false,
    active: true,
    limits: [{ label: 'Codex', windows: [{ label: '5h', remaining: 82 }, { label: 'Week', remaining: 94 }] }],
    headingSlots: [true],
    model: 'gpt-5-codex',
    showModelSlot: true,
    t,
    controls,
  });

  const lightColors = [];
  walk(makeCard(THEMES.paperLight), n => {
    if (n.kids?.includes('Thunder Kimono') && n.styles.text_color) lightColors.push(n.styles.text_color);
    if (n.kids?.includes('gpt-5-codex') && n.styles.text_color) lightColors.push(n.styles.text_color);
    if (n.kids?.includes('82%') && n.styles.text_color) lightColors.push(n.styles.text_color);
  });
  assert.deepEqual(lightColors, ['#F5F0FF', '#C8BFE0', '#F5F0FF']);

  const darkColors = [];
  walk(makeCard(THEMES.ink), n => {
    if (n.kids?.includes('Thunder Kimono') && n.styles.text_color) darkColors.push(n.styles.text_color);
    if (n.kids?.includes('gpt-5-codex') && n.styles.text_color) darkColors.push(n.styles.text_color);
    if (n.kids?.includes('82%') && n.styles.text_color) darkColors.push(n.styles.text_color);
  });
  assert.deepEqual(darkColors, [THEMES.ink.foreground, THEMES.ink.muted, THEMES.ink.foreground]);
});

test('Task 21A: World HUD controls and Blocked/Error warning pills stay high-contrast on Paper Light without altering dark themes', () => {
  const stage = new WorldStageController();
  const projected = stage.sync({ space: 's1', keys: ['a', 'b'], width: 380, height: 420 });
  const animation = { stateFor: () => ({ animation: 'idle', frame: 0 }), frameFor: () => 0 };
  const makeWorkers = t => new Map([
    ['a', { key: 'a', name: 'agent-a', displayName: 'Amber Swordplay', character: { id: 'amber', name: 'Amber Swordplay' }, status: { kind: 'blocked', label: 'Blocked', color: t.blocked }, active: false }],
    ['b', { key: 'b', name: 'agent-b', displayName: 'Nao Star', character: { id: 'nao-star', name: 'Nao Star' }, status: { kind: 'error', label: 'Error', color: t.error }, active: false }],
  ]);

  const lightTree = worldStageScene(projected, stage, makeWorkers(THEMES.paperLight), animation, THEMES.paperLight, null, [], false, () => {}, () => {});
  let lightZoomText = null;
  const lightWarnBgs = [];
  walk(lightTree, n => {
    if (n.styles?.id === 'world-hud-zoom') lightZoomText = n.styles.text_color;
    if (n.styles?.bg === '#FFF8E6' || n.styles?.bg === '#FFF1F3') lightWarnBgs.push(n.styles.bg);
  });
  assert.equal(lightZoomText, '#F5F0FF', 'zoom chip on dark translucent HUD must stay pale on Paper Light');
  assert.deepEqual(lightWarnBgs.sort(), ['#FFF1F3', '#FFF8E6'], 'Blocked & Error pills must use light high-contrast fills on Paper Light');

  const darkTree = worldStageScene(projected, stage, makeWorkers(THEMES.ink), animation, THEMES.ink, null, [], false, () => {}, () => {});
  let darkZoomText = null;
  const darkWarnBgs = [];
  walk(darkTree, n => {
    if (n.styles?.id === 'world-hud-zoom') darkZoomText = n.styles.text_color;
    if (n.styles?.bg === '#312110' || n.styles?.bg === '#331221') darkWarnBgs.push(n.styles.bg);
  });
  assert.equal(darkZoomText, THEMES.ink.foreground);
  assert.deepEqual(darkWarnBgs.sort(), ['#312110', '#331221']);
});

test('Task 21A: syncEnvironment keeps Sakura Island shelf controls active on non-Sakura themes', () => {
  const mainSrc = fs.readFileSync(new URL('../mods/pixel-mine/main.js', import.meta.url), 'utf-8');
  assert.match(mainSrc, /sakura:\s*this\.viewMode === 'world' && \(this\.isExperimentalStage\(\) \|\| isSakuraTheme\(t\)\)/);
});

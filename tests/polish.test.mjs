import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

function makeElement() {
  const el = {
    _calls: [],
    _children: [],
  };
  const proxy = new Proxy(el, {
    get(target, prop) {
      if (prop in target) return target[prop];
      if (prop === 'child') {
        return value => {
          target._children.push(value);
          return proxy;
        };
      }
      if (prop === 'children') {
        return list => {
          for (const item of list) target._children.push(item);
          return proxy;
        };
      }
      if (prop === 'when') {
        return (cond, fn) => (cond ? fn(proxy) : proxy);
      }
      return (...args) => {
        target._calls.push([prop, ...args]);
        if (prop === 'id') target._id = args[0];
        return proxy;
      };
    },
  });
  return proxy;
}

const modules = {
  'gpui-kit': `
    export class View { constructor(cx) { this.cx = cx; } }
    export function div() { return globalThis.__polishMakeEl(); }
    export function image() { return globalThis.__polishMakeEl(); }
  `,
  'gpui-base': `
    export function v_flex() { return globalThis.__polishMakeEl(); }
    export const ScrollHandle = { new: () => ({ scroll_to_item() {} }) };
    export function h_flex() { return globalThis.__polishMakeEl(); }
    export const Popup = { new: () => globalThis.__polishMakeEl() };
  `,
  herdr: `
    export const agents = () => [];
    export const spaces = () => [];
    export const panes = () => [];
    export const terminals = () => globalThis.__polishTerminals ?? [];
    export const machines = () => [];
    export const run = () => {};
    export const settings = () => ({ dark: true });
    export const theme = () => ({});
    export const props = () => ({ part: 'mine' });
    export const openOverlay = () => {};
    export const closeOverlay = () => {};
    export const layout = () => null;
    export const keys = () => ({});
    export const appHome = () => '';
    export const checking = () => globalThis.__polishChecking ?? true;
    export const exec = async () => ({ code: 1, stdout: '' });
    export const writeTextFile = async () => null;
    export const readTextFile = async () => '';
    export const shared = () => undefined;
    export const setShared = () => {};
  `,
};

globalThis.__polishMakeEl = makeElement;

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (Object.hasOwn(modules, specifier)) {
      return { shortCircuit: true, url: `polish-mock:${specifier}` };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.startsWith('polish-mock:')) {
      return { shortCircuit: true, format: 'module', source: modules[url.slice('polish-mock:'.length)] };
    }
    return nextLoad(url, context);
  },
});

const { default: Mine, statusColor } = await import('../mods/pixel-mine/main.js');
const { celebrationAura } = await import('../mods/pixel-mine/chibi-vfx.js');
const { minerPortrait, worldScene } = await import('../mods/pixel-mine/scene.js');

test('non-Card reconciliation preserves terminal outcomes without reading model labels', () => {
  let labelReads = 0;
  let effectSyncs = 0;
  globalThis.__polishTerminals = [{
    address: 'terminal', status: 'error',
    get labels() { labelReads++; return { 'codex.model': 'GPT-5.2' }; },
  }];
  const host = {
    worldIsVisible: () => false,
    animation: { retain() {}, setVisible() {}, applyPomodoro() {} },
    skillVFX: { sync() { effectSyncs++; } },
  };
  try {
    const outcomeOnly = Mine.prototype.syncAnimations.call(host, [], []);
    assert.equal(outcomeOnly.outcomes.get('terminal'), 'error');
    assert.equal(labelReads, 0);
    assert.equal(effectSyncs, 1);
    const cards = Mine.prototype.syncAnimations.call(host, [], [], { includeModels: true });
    assert.equal(cards.reportedModels.get('terminal'), 'GPT-5.2');
    assert.deepEqual(cards.outcomes, outcomeOnly.outcomes);
    assert.equal(labelReads, 1);
    assert.equal(effectSyncs, 2);
  } finally {
    delete globalThis.__polishTerminals;
  }
});

test('enabled World effects still reconcile before and after animation transitions', () => {
  const calls = [];
  globalThis.__polishChecking = false;
  const host = {
    worldIsVisible: () => true,
    isSkillVfxEnabled: () => true,
    animation: {
      retain() {}, setVisible() {},
      applyPomodoro() { calls.push('pomodoro'); },
    },
    skillVFX: {
      sync(scope) { calls.push(scope.enabled ? 'enabled-effects' : 'disabled-effects'); },
    },
  };
  try {
    Mine.prototype.syncAnimations.call(host, [], []);
    assert.deepEqual(calls, ['enabled-effects', 'pomodoro', 'enabled-effects']);
  } finally {
    delete globalThis.__polishChecking;
  }
});

function findById(node, id) {
  if (!node || typeof node !== 'object') return null;
  if (node._id === id) return node;
  for (const child of node._children ?? []) {
    const match = findById(child, id);
    if (match) return match;
  }
  return null;
}

function walk(node, visit) {
  if (!node || typeof node !== 'object') return;
  visit(node);
  for (const child of node._children ?? []) walk(child, visit);
}

test('statusColor falls back to ansi1 or foreground for error in non-Sakura themes', () => {
  const sakura = { error: '#FF6B8A', ansi1: '#E05263', foreground: '#F5F0FF', dim: '#A79BB8' };
  const classic = { ansi1: '#D9534F', foreground: '#EEEEEE', dim: '#888888' };
  const minimal = { foreground: '#FFFFFF', dim: '#777777' };

  assert.equal(statusColor('error', sakura), '#FF6B8A');
  assert.equal(statusColor('error', classic), '#D9534F');
  assert.equal(statusColor('error', minimal), '#FFFFFF');
  assert.equal(statusColor('idle', classic), '#888888');
});

test('celebrationAura respects optional inset so World auras stay framed above the platform rail', () => {
  const cardAura = celebrationAura('#F29AC7', 62);
  assert.deepEqual(cardAura._calls.find(([k]) => k === 'left'), ['left', 0]);
  assert.deepEqual(cardAura._calls.find(([k]) => k === 'w'), ['w', 62]);
  assert.deepEqual(cardAura._calls.find(([k]) => k === 'h'), ['h', 62]);

  const worldAura = celebrationAura('#FFBE73', 84, 4);
  assert.deepEqual(worldAura._calls.find(([k]) => k === 'left'), ['left', 4]);
  assert.deepEqual(worldAura._calls.find(([k]) => k === 'w'), ['w', 76]);
  assert.deepEqual(worldAura._calls.find(([k]) => k === 'h'), ['h', 76]);
});

test('minerPortrait applies world inset to celebration aura only in World mode', () => {
  const anim = { reducedMotion: false, stateFor: () => 'happy', frameFor: () => 0 };
  const worldEl = minerPortrait('amber', anim, 'k1', 84, null, { world: true });
  const auraWorld = worldEl._children.find(c => c?._calls?.some(([k]) => k === 'rounded_full'));
  assert.ok(auraWorld);
  assert.deepEqual(auraWorld._calls.find(([k]) => k === 'w'), ['w', 76]);

  const cardEl = minerPortrait('amber', anim, 'k1', 62, null, { world: false });
  const auraCard = cardEl._children.find(c => c?._calls?.some(([k]) => k === 'rounded_full'));
  assert.ok(auraCard);
  assert.deepEqual(auraCard._calls.find(([k]) => k === 'w'), ['w', 62]);
});

test('plain World portraits use the same atlas clip without a redundant wrapper', () => {
  const anim = { reducedMotion: false, stateFor: () => 'idle', frameFor: () => 2 };
  const card = minerPortrait('amber', anim, 'actor', 31, null);
  const world = minerPortrait('amber', anim, 'actor', 31, null, { world: true });
  const tree = node => [node._calls, node._children.map(tree)];
  assert.deepEqual(tree(world), tree(card._children[0]));
  assert.equal(world._children.length, 1);

  const greeting = minerPortrait('amber', anim, 'actor', 31, { kind: 'greeting' }, { world: true });
  assert.equal(greeting._children.length, 2);
  assert.deepEqual(tree(greeting._children[0]), tree(world));
});

test('worldScene elevates focused Idle nameplate contrast and attaches accessibility labels', () => {
  const t = {
    chrome: '#171326', surface: '#241C35', raised: '#322645', selected: '#49365F',
    hover: '#3E2D55', border: '#4A3B60', accent: '#B77BEE',
    foreground: '#F5F0FF', muted: '#A79BB8', dim: '#A79BB8', working: '#B77BEE',
  };
  const anim = { reducedMotion: false, stateFor: () => 'idle', frameFor: () => 0 };
  const movement = { position: () => ({ x: 0, state: 'idle', facing: 'right', phase: 0 }) };
  const workers = new Map([
    ['k-active', {
      name: 'Alpha', character: { id: 'thunder', name: 'Storm Weaver' },
      status: { label: 'Idle', color: t.dim }, active: true,
    }],
    ['k-inactive', {
      name: 'Beta', character: { id: 'golden', name: 'Solar Lantern' },
      status: { label: 'Idle', color: t.dim }, active: false,
    }],
    ['k-working', {
      name: 'Gamma', character: { id: 'amber', name: 'Amber Swordplay' },
      status: { label: 'Working', color: t.working }, active: true,
    }],
  ]);
  const scene = worldScene([['k-active', 'k-inactive', 'k-working']], workers, anim, movement, t, null, [], true, () => {}, () => {});

  const activeTile = findById(scene, 'world-worker-k-active');
  const inactiveTile = findById(scene, 'world-worker-k-inactive');
  const workingTile = findById(scene, 'world-worker-k-working');
  assert.ok(activeTile && inactiveTile && workingTile);

  assert.deepEqual(
    activeTile._calls.find(([k]) => k === 'accessibility_label'),
    ['accessibility_label', 'Alpha, Storm Weaver, Idle']
  );

  const colorsOf = tile => {
    const colors = [];
    walk(tile, node => {
      for (const call of node._calls ?? []) {
        if (call[0] === 'text_color') colors.push(call[1]);
      }
    });
    return colors;
  };
  assert.ok(colorsOf(activeTile).includes(t.foreground), 'focused idle worker should fall back to foreground when muted equals dim (Sakura Night)');
  assert.ok(colorsOf(inactiveTile).includes(t.dim), 'unfocused idle worker should retain dim text on chrome surface');
  assert.ok(colorsOf(workingTile).includes(t.working), 'focused working worker should preserve working accent color');
});

test('premium card keeps semantic status and distinguishes unavailable quota from zero', async () => {
  const { cardStatus, quotaPresentation } = await import('../mods/pixel-mine/card-view.js');
  const theme = { working: '#00FF00', dim: '#AAAAAA' };
  assert.deepEqual(cardStatus('working', theme), { kind: 'working', label: 'Working', color: '#00FF00' });
  assert.equal(quotaPresentation(null), null);
  assert.deepEqual(quotaPresentation(0), { text: '0%', fill: 0 });
  assert.deepEqual(quotaPresentation(73), { text: '73%', fill: 73 });
});

test('premium Cards use native middle ellipsis and isolate rename and picker clicks', async () => {
  const { premiumCard } = await import('../mods/pixel-mine/card-view.js');
  const events = [];
  const worker = { address: 'terminal-1', name: 'Underlying terminal name' };
  const name = 'Character alias with a long ending';
  const card = premiumCard({
    worker, character: { id: 'thunder', name: 'Storm Weaver' },
    name, status: { kind: 'idle', label: 'Idle', color: '#AAAAAA' }, portrait: makeElement(),
    width: 180, hero: false, active: true, t: { chrome: '#222222', foreground: '#FFFFFF' },
    controls: {
      pressCard: () => events.push('focus'), clickCard: () => events.push('focus'),
      press: action => events.push('press-' + action), click: action => events.push('click-' + action),
    },
  });
  let aliasLine;
  walk(card, node => { if (node._children.includes(name)) aliasLine = node; });
  assert.ok(aliasLine._calls.some(([method]) => method === 'text_ellipsis_middle'));
  const tooltip = aliasLine._calls.find(([method]) => method === 'tooltip')[1];
  assert.ok(tooltip.includes(name) && tooltip.includes(worker.name));
  const cx = { stop_propagation: () => events.push('stop') };
  for (const action of ['edit', 'pick']) {
    const control = findById(card, action + '-character-terminal-1');
    control._calls.find(([method]) => method === 'on_mouse_down')[2](null, cx);
    control._calls.find(([method]) => method === 'on_click')[1](null, cx);
  }
  assert.deepEqual(events, ['stop', 'press-edit', 'stop', 'click-edit', 'stop', 'press-pick', 'stop', 'click-pick']);
});

test('World compact and full labels resolve the same alias while preserving character identity', async () => {
  const { layoutStageLabels } = await import('../mods/pixel-mine/world-ui-layout.js');
  const character = { id: 'thunder', name: 'Storm Weaver' };
  const worker = { name: 'Terminal', character, displayName: 'Điện Weaver', status: { label: 'Idle' } };
  const workers = new Map([['actor', worker]]);
  const actor = { key: 'actor', visible: true, screenX: 130, screenY: 160 };
  const compact = layoutStageLabels([actor], workers).get('actor');
  const full = layoutStageLabels([actor], new Map([['actor', { ...worker, active: true }]])).get('actor');
  assert.equal(compact.shortText, worker.displayName.split(' ')[0]);
  assert.equal(full.shortText, worker.displayName);
  assert.equal(worker.character, character);
});

test('quota rendering is silent with no data and renders only the reported zero window', async () => {
  const { premiumCard } = await import('../mods/pixel-mine/card-view.js');
  function quotaContent(limits) {
    const card = premiumCard({
      worker: { address: 't1', name: 'Terminal', quotaProvider: 'codex' },
      character: { id: 'thunder', name: 'Storm Weaver' },
      name: 'Storm Weaver', status: { kind: 'idle', label: 'Idle' }, portrait: makeElement(),
      width: 180, hero: false, limits, t: {}, controls: {},
    });
    const text = [];
    walk(card, node => text.push(...node._children.filter(child => typeof child === 'string')));
    const selector = findById(card, 'pick-character-t1');
    assert.ok(selector._calls.some(([call]) => call === 'mt_auto'));
    return text;
  }
  const empty = quotaContent([]);
  assert.ok(!empty.includes('Week') && !empty.includes('5h') && !empty.includes('—'));
  const zero = quotaContent([{ windows: [{ label: 'Week', remaining: 0 }] }]);
  assert.ok(zero.includes('Week') && zero.includes('0%') && !zero.includes('5h'));
});

test('all eight character emblems remain decorative and outside every portrait-state container', async () => {
  const { premiumCard }=await import('../mods/pixel-mine/card-view.js');
  const { cardThemeIds }=await import('../mods/pixel-mine/card-theme.js');
  for (const id of cardThemeIds) for (const state of ['idle','work','skill','happy','blocked','error']) {
    const card=premiumCard({worker:{address:'test',name:'Terminal'},character:{id,name:id},name:id,
      status:{kind:state,label:state},portrait:makeElement().size(80),width:138,hero:false,t:{},controls:{}});
    const emblem=findById(card,'card-element-emblem');assert.ok(emblem);
    assert.ok(emblem._calls.some(([name,value])=>name==='left'&&value===6));
    assert.ok(emblem._calls.every(([name])=>!name.startsWith('on_')&&name!=='cursor_pointer'));
    assert.ok(6+19<(138-80)/2,'emblem and sprite bounds must be disjoint even at minimum grid width');
    assert.ok(findById(card,'pick-character-test'));
  }
});

test('mixed provider cards align the selected model and quota windows', async () => {
  const { premiumCardGrid, premiumCard } = await import('../mods/pixel-mine/card-view.js');
  const workers = ['agy', 'codex', 'none'].map(provider => ({ address: provider, name: provider }));
  const windows = [{ label: 'Week', remaining: 20 }, { label: '5h', remaining: 50 }];
  const limits = {
    agy: [{ label: 'Gemini Models', windows }],
    codex: [{ windows: [...windows].reverse() }],
  };
  const cards = premiumCardGrid(workers, { columns: 3 }, worker => limits[worker.address],
    (worker, quota) => premiumCard({
      worker, ...quota, character: { id: 'thunder', name: 'Storm Weaver' },
      name: 'Storm Weaver', status: { kind: 'idle', label: 'Idle' },
      width: 180, t: {}, controls: {}, portrait: makeElement(),
    }), worker => worker.address === 'agy' ? 'Gemini 4 Neon' : null);
  for (const provider of ['agy', 'codex', 'none']) {
    const headings = [];
    const labels = [];
    walk(findById(cards, 'cell-' + provider), node => {
      if (node._calls.some(([method, height]) => method === 'h' && height === 14)) headings.push(node);
      labels.push(...node._children.filter(child => ['5h', 'Week', 'Gemini 4 Neon', 'Gemini Models'].includes(child)));
    });
    assert.equal(headings.length, provider === 'none' ? 0 : 1);
    assert.deepEqual(labels, { agy: ['Gemini 4 Neon', '5h', 'Week'], codex: ['5h', 'Week'], none: [] }[provider]);
  }
});


test('theme picker keyboard navigation reveals Prismatic Harmony and returns through host themes', async () => {
  const { default: Mine } = await import('../mods/pixel-mine/main.js');
  const mine = new Mine();
  const ids = ['thunder', 'golden', 'amber', 'lavender', 'sakura', 'nao-star', 'luna-moon', 'prism-hanfu'];
  const focused = [], revealed = [];
  mine.themePickerFocus = new Map(ids.map(id => [id, { focus: () => focused.push(id) }]));
  mine.themeSettingsFocus = { focus: () => focused.push('host') };
  mine.appearanceFocus = new Map([['system', { focus: () => focused.push('system') }]]);
  mine.themePickerScroll = { scroll_to_item: index => revealed.push(index) };
  const view = mine.themePickerView();
  const list = findById(view, 'theme-picker-list');
  assert.ok(list._calls.some(c => c[0] === 'track_scroll' && c[1] === mine.themePickerScroll));
  const cx = { stop_propagation() {}, notify() {} };
  const send = (id, keystroke) => findById(view, id)._calls.find(c => c[0] === 'on_key_down')[1]({ keystroke }, cx);
  send('theme-family-thunder', 'shift-tab');
  assert.equal(focused.at(-1), 'system');
  send('theme-family-thunder', 'end');
  assert.equal(focused.at(-1), 'prism-hanfu');
  assert.equal(revealed.at(-1), 3);
  send('theme-family-prism-hanfu', 'tab');
  assert.equal(focused.at(-1), 'host');
  send('theme-picker-host-settings', 'shift-tab');
  assert.equal(focused.at(-1), 'prism-hanfu');
  assert.equal(revealed.at(-1), 3);
});

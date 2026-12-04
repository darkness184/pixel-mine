import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

const sharedStore = new Map();
const sharedWrites = [];
const runCalls = [];
let mockProps = { part: 'mine' };
let mockChecking = true;
let mockWindow = null;
let mockLayout = null;
let mockThemeOverrides = {};

function makeElement() {
  const el = {
    _children: [],
    _text: [],
    _handlers: {},
  };
  return new Proxy(el, {
    get(target, prop) {
      if (prop in target) return target[prop];
      if (prop === 'child') {
        return value => {
          target._children.push(value);
          if (typeof value === 'string') target._text.push(value);
          return new Proxy(target, this);
        };
      }
      if (prop === 'children') {
        return list => {
          for (const item of list) target._children.push(item);
          return new Proxy(target, this);
        };
      }
      if (prop === 'on_click') {
        return fn => {
          target._handlers.on_click = fn;
          return new Proxy(target, this);
        };
      }
      if (prop === 'when') {
        return (cond, fn) => {
          const proxy = new Proxy(target, this);
          return cond ? (fn(proxy) ?? proxy) : proxy;
        };
      }
      if (prop === 'id') {
        return id => {
          target._id = id;
          return new Proxy(target, this);
        };
      }
      return () => new Proxy(target, this);
    },
  });
}

function findById(node, id) {
  if (!node || typeof node !== 'object') return null;
  if (node._id === id) return node;
  for (const child of node._children ?? []) {
    const match = findById(child, id);
    if (match) return match;
  }
  return null;
}

const modules = {
  'gpui-kit': `
    export class View {}
    export const div = () => globalThis.__testMakeElement();
    export const image = () => globalThis.__testMakeElement();
  `,
  'gpui-base': `
    export const v_flex = () => globalThis.__testMakeElement();
    export const ScrollHandle = { new: () => ({ scroll_to_item() {} }) };
    export const h_flex = () => globalThis.__testMakeElement();
    export const Popup = { new: () => globalThis.__testMakeElement() };
  `,
  herdr: `
    export const agents = () => [];
    export const spaces = () => [];
    export const panes = () => [];
    export const terminals = () => [];
    export const machines = () => [];
    export const run = (cmd, args) => { globalThis.__testRunCalls.push([cmd, args]); return null; };
    export const settings = () => ({ dark: true });
    export const theme = () => ({ canvas: '#171326', background: '#171326', chrome: '#171326', surface: '#241C35', raised: '#302440', border: '#4A3B60', foreground: '#F5F0FF', dim: '#9A8FB8', accent: '#B77BEE', hover: '#3B2C51', popover: '#1E172E', ...globalThis.__testThemeOverrides() });
    export const props = () => globalThis.__testProps();
    export const openOverlay = () => 'ov-1';
    export const closeOverlay = () => null;
    export const layout = () => globalThis.__testLayout();
    export const window = () => globalThis.__testWindow();
    export const keys = () => [];
    export const appHome = () => '';
    export const checking = () => globalThis.__testChecking();
    export const exec = async () => ({ code: 1, stdout: '', stderr: '' });
    export const writeTextFile = async () => null;
    export const readTextFile = async () => null;
    export const shared = key => globalThis.__testShared.get(key);
    export const setShared = (key, value) => {
      globalThis.__testSharedWrites.push([key, value]);
      globalThis.__testShared.set(key, value);
      return null;
    };
  `,
};

globalThis.__testMakeElement = makeElement;
globalThis.__testShared = sharedStore;
globalThis.__testSharedWrites = sharedWrites;
globalThis.__testRunCalls = runCalls;
globalThis.__testProps = () => mockProps;
globalThis.__testChecking = () => mockChecking;
globalThis.__testWindow = () => mockWindow;
globalThis.__testLayout = () => mockLayout;
globalThis.__testThemeOverrides = () => mockThemeOverrides;

const hook = registerHooks({
  resolve(specifier, context, nextResolve) {
    return Object.hasOwn(modules, specifier)
      ? { url: 'data:text/javascript,' + encodeURIComponent(modules[specifier]), shortCircuit: true }
      : nextResolve(specifier, context);
  },
});

const { default: Mine, readEffectPreference } = await import('../mods/pixel-mine/main.js');
const { default: EffectsPanel } = await import('../mods/pixel-mine-effects/main.js');
hook.deregister();

test('20B.2 theme appearance changes never suspend an island or reset live state in Cards or World', async () => {
  for (const mode of ['cards','world']) {
    resetEnv();
    const { mine, cx } = mountMine();
    mine.viewMode=mode;
    mine.worldStage.sync({space:'s1',keys:['w1'],width:395,height:400});
    mine.worldStage.setZoom(.65);mine.worldStage.panBy(120,50);
    mine.worldMotion2D.reservations.set('anchor',{owner:'w1'});
    mine.animation.applyStatus('w1','working');
    const stage=mine.worldStage, clock=mine.clock, animation=mine.animation;
    const before={x:stage.focusX,y:stage.focusY,zoom:stage.zoom,reservations:[...mine.worldMotion2D.reservations]};
    let suspends=0;mine.suspendIslandStage=()=>{suspends++;};
    for (const t of [{chrome:'#ffffff',accent:'#0055bb'},{chrome:'#171326',accent:'#B77BEE'},{chrome:'#151515',accent:'#777777'}]) {
      mine.syncAmbientAppearance(t,true,Date.now());
      assert.equal(mine.isExperimentalStage(t),true);
      assert.equal(mine.viewMode,mode);assert.equal(mine.clock,clock);assert.equal(mine.animation,animation);
      assert.deepEqual({x:stage.focusX,y:stage.focusY,zoom:stage.zoom,reservations:[...mine.worldMotion2D.reservations]},before);
    }
    assert.equal(suspends,0);assert.equal(cx.pending.size,0);
    await mine.close();
  }
});

test('20B.2 Cards suspension re-arms per-Space camera restoration before World resumes', async () => {
  resetEnv();
  const { mine }=mountMine();
  mine.worldStage.sync({space:'b',keys:['w1'],width:395,height:400});
  mine.worldStage.setZoom(.65);mine.worldStage.panBy(100,60);
  mine._stageCameraInitialized=true;mine._restoredCameraSpace='b';
  assert.equal(mine.suspendIslandStage('view-hidden',Date.now()),true);
  assert.equal(mine._stageCameraInitialized,false);
  assert.equal(mine._restoredCameraSpace,undefined);
  await mine.close();
});

const AMBIENT_KEY = 'pixel-mine.ambient.enabled';
const INTERACTION_KEY = 'pixel-mine.interactions.enabled';
const SKILL_VFX_KEY = 'pixel-mine.skill-vfx.enabled';

function makeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  const writes = [];
  return {
    map,
    writes,
    getItem(key) { return map.has(key) ? map.get(key) : null; },
    setItem(key, value) { writes.push([key, String(value)]); map.set(key, String(value)); },
    removeItem(key) { map.delete(key); },
    clear() { map.clear(); },
  };
}

function makeCx() {
  const pending = new Map();
  let notifications = 0;
  return {
    get notifications() { return notifications; },
    pending,
    notify() { notifications++; },
    focus_handle() { return { released: false, release() { this.released = true; } }; },
    spawn() {},
    timer: {
      every(ms, fn) {
        const handle = { ms, fn, cancelled: false, cancel() { this.cancelled = true; pending.delete(handle); } };
        pending.set(handle, ms);
        return handle;
      },
      after(ms, fn) {
        const handle = { ms, fn, cancelled: false, cancel() { this.cancelled = true; pending.delete(handle); } };
        pending.set(handle, ms);
        return handle;
      },
    },
  };
}

function resetEnv({ local = {}, shared = {}, check = true, win = null, lay = null, themeColors = {} } = {}) {
  sharedStore.clear();
  for (const [k, v] of Object.entries(shared)) sharedStore.set(k, v);
  sharedWrites.length = 0;
  runCalls.length = 0;
  mockProps = { part: 'mine' };
  mockChecking = check;
  mockWindow = win;
  mockLayout = lay;
  mockThemeOverrides = themeColors;
  const localStore = makeStorage(local);
  const sessionStore = makeStorage();
  globalThis.localStorage = localStore;
  globalThis.sessionStorage = sessionStore;
  globalThis.__pixelMineHost = null;
  return { localStore, sessionStore };
}

function mountMine() {
  const cx = makeCx();
  const mine = new Mine();
  mine.init({}, cx);
  return { mine, cx };
}

function mountPopup() {
  const cx = makeCx();
  const popup = new EffectsPanel();
  popup.init({}, cx);
  return { popup, cx };
}

test('1. preference read: defaults true, honors shared booleans, and migrates legacy localStorage once', async () => {
  const { localStore } = resetEnv({
    local: { [AMBIENT_KEY]: '0', [INTERACTION_KEY]: 'false' },
    check: false,
  });
  // Before Mine init, readEffectPreference reads legacy values without mutating when migrate=false.
  assert.equal(readEffectPreference(AMBIENT_KEY, true), false);
  assert.equal(readEffectPreference(INTERACTION_KEY, true), false);
  assert.equal(readEffectPreference(SKILL_VFX_KEY, true), true);
  assert.equal(sharedWrites.length, 0);

  // Initializing Mine migrates legacy localStorage preferences into shared without resetting them.
  const { mine } = mountMine();
  assert.equal(mine.ambient.enabled, false);
  assert.equal(mine.interactions.enabled, false);
  assert.equal(mine.isSkillVfxEnabled(), true);
  assert.equal(sharedStore.get(AMBIENT_KEY), false);
  assert.equal(sharedStore.get(INTERACTION_KEY), false);
  assert.equal(localStore.writes.length, 0);
  await mine.close();
});

test('2 & 3. preference write and popup/host state consistency without conflicting localStorage writes', async () => {
  const { localStore } = resetEnv();
  const { mine, cx: mineCx } = mountMine();
  const { popup, cx: popupCx } = mountPopup();

  // Initial state: all enabled, labelMode defaults to minimal, workingAura defaults to true/balanced
  assert.deepEqual(popup.currentPreferences(), {
    available: true, ambient: true, interactions: true, skillVfx: true,
    labelMode: 'minimal', workingAura: true, workingAuraIntensity: 'balanced',
    appearance: { enabled: false, opacity: 85, blur: true },
    appearanceCapability: { supported: true, platform: 'unknown', reason: null },
  });
  let tree = popup.render();
  assert.deepEqual(findById(tree, 'popup-ambient-toggle')._text, ['Enabled']);
  assert.deepEqual(findById(tree, 'popup-interaction-toggle')._text, ['Enabled']);
  assert.deepEqual(findById(tree, 'popup-skill-vfx-toggle')._text, ['Enabled']);

  // Toggle all three off through the popup UI click handlers
  findById(tree, 'popup-ambient-toggle')._handlers.on_click({}, popupCx);
  findById(tree, 'popup-interaction-toggle')._handlers.on_click({}, popupCx);
  findById(tree, 'popup-skill-vfx-toggle')._handlers.on_click({}, popupCx);

  assert.equal(mine.ambient.enabled, false);
  assert.equal(mine.interactions.enabled, false);
  assert.equal(mine.isSkillVfxEnabled(), false);
  assert.equal(sharedStore.get(AMBIENT_KEY), false);
  assert.equal(sharedStore.get(INTERACTION_KEY), false);
  assert.equal(sharedStore.get(SKILL_VFX_KEY), false);
  assert.equal(localStore.writes.length, 0, 'neither host nor popup should write effect preferences to localStorage');
  assert.ok(mineCx.notifications >= 3);

  tree = popup.render();
  assert.deepEqual(findById(tree, 'popup-ambient-toggle')._text, ['Disabled']);
  assert.deepEqual(findById(tree, 'popup-interaction-toggle')._text, ['Disabled']);
  assert.deepEqual(findById(tree, 'popup-skill-vfx-toggle')._text, ['Disabled']);

  await popup.close();
  await mine.close();
});

test('4, 5 & 6. persistence across host recreation and hot-reload keeps disabled features disabled', async () => {
  resetEnv();
  const first = mountMine();
  const { popup, cx: popupCx } = mountPopup();

  assert.equal(popup.toggleAmbient(false, popupCx), true);
  assert.equal(popup.toggleInteract(false, popupCx), true);
  assert.equal(popup.toggleSkillVfx(false, popupCx), true);
  await popup.close();

  // Simulate hot-reload: Mine closes, localStorage is blank/isolated, and a brand-new Mine mounts.
  await first.mine.close();
  globalThis.localStorage = makeStorage();

  const second = mountMine();
  assert.equal(second.mine.ambient.enabled, false);
  assert.equal(second.mine.ambient.shouldRun(), false);
  assert.equal(second.mine.interactions.enabled, false);
  assert.equal(second.mine.isSkillVfxEnabled(), false);

  const reopened = mountPopup();
  assert.deepEqual(reopened.popup.currentPreferences(), {
    available: true, ambient: false, interactions: false, skillVfx: false,
    labelMode: 'minimal', workingAura: true, workingAuraIntensity: 'balanced',
    appearance: { enabled: false, opacity: 85, blur: true },
    appearanceCapability: { supported: true, platform: 'unknown', reason: null },
  });

  // Re-enable all three and verify restoration across another recreation.
  assert.equal(reopened.popup.toggleAmbient(true, reopened.cx), true);
  assert.equal(reopened.popup.toggleInteract(true, reopened.cx), true);
  assert.equal(reopened.popup.toggleSkillVfx(true, reopened.cx), true);
  await reopened.popup.close();
  await second.mine.close();

  const third = mountMine();
  assert.equal(third.mine.ambient.enabled, true);
  assert.equal(third.mine.interactions.enabled, true);
  assert.equal(third.mine.isSkillVfxEnabled(), true);
  await third.mine.close();
});

test('7. stale host cleanup prevents closed hosts from accepting updates or clobbering new hosts', async () => {
  resetEnv();
  const first = mountMine();
  const staleHost = first.mine;
  await staleHost.close();
  assert.equal(globalThis.__pixelMineHost, null);
  assert.equal(staleHost.setAmbientEnabled(false), false);
  assert.equal(staleHost.setInteractionsEnabled(false), false);
  assert.equal(staleHost.setSkillVfxEnabled(false), false);
  assert.equal(staleHost.effectPreferences(), null);
  assert.equal(sharedWrites.length, 0);

  // Late close() on an older host must not clear a newly registered host.
  const second = mountMine();
  assert.equal(globalThis.__pixelMineHost, second.mine);
  await staleHost.close();
  assert.equal(globalThis.__pixelMineHost, second.mine);
  await second.mine.close();
  assert.equal(globalThis.__pixelMineHost, null);
});

test('8. missing host handling reads persisted state safely and refuses writes without claiming success', async () => {
  const { localStore } = resetEnv({ shared: { [AMBIENT_KEY]: false, [INTERACTION_KEY]: true, [SKILL_VFX_KEY]: false } });
  // Popup opened BEFORE Mine initialization
  const { popup, cx } = mountPopup();
  assert.deepEqual(popup.currentPreferences(), {
    available: false, ambient: false, interactions: true, skillVfx: false,
    labelMode: 'minimal', workingAura: true, workingAuraIntensity: 'balanced',
    appearance: { enabled: false, opacity: 85, blur: true },
    appearanceCapability: { supported: true, platform: 'unknown', reason: null },
  });

  assert.equal(popup.toggleAmbient(true, cx), false);
  assert.equal(popup.toggleInteract(false, cx), false);
  assert.equal(popup.toggleSkillVfx(true, cx), false);

  // Persisted store and displayed state must remain unchanged.
  assert.equal(sharedWrites.length, 0);
  assert.equal(localStore.writes.length, 0);
  assert.deepEqual(popup.currentPreferences(), {
    available: false, ambient: false, interactions: true, skillVfx: false,
    labelMode: 'minimal', workingAura: true, workingAuraIntensity: 'balanced',
    appearance: { enabled: false, opacity: 85, blur: true },
    appearanceCapability: { supported: true, platform: 'unknown', reason: null },
  });
  await popup.close();
});

test('9. no duplicate storage writes when setting the same preference value repeatedly', async () => {
  resetEnv();
  const { mine, cx } = mountMine();
  assert.equal(mine.setAmbientEnabled(false, cx), true);
  assert.equal(mine.setAmbientEnabled(false, cx), true);
  assert.equal(mine.setInteractionsEnabled(false, cx), true);
  assert.equal(mine.setInteractionsEnabled(false, cx), true);
  assert.equal(mine.setSkillVfxEnabled(false, cx), true);
  assert.equal(mine.setSkillVfxEnabled(false, cx), true);

  assert.deepEqual(sharedWrites, [
    [AMBIENT_KEY, false],
    [INTERACTION_KEY, false],
    [SKILL_VFX_KEY, false],
  ]);
  await mine.close();
});

test('10. existing controller lifecycle: popup toggling preserves shared wake without duplicate schedulers', async () => {
  resetEnv();
  const { mine, cx } = mountMine();
  const { popup, cx: popupCx } = mountPopup();

  // Cards use static art and leave the shared animation wake alone.
  mine.scheduleAnimation(cx);
  assert.equal(cx.pending.size, 0);

  mine.viewMode = 'world';
  mine.isExperimentalStage = () => false;
  // Legacy World still schedules one shared wake with ambient enabled.
  mine.scheduleAnimation(cx);
  assert.equal(cx.pending.size, 1);

  // Disable ambient via popup -> ambient stops and scheduleAnimation cancels visual wake
  assert.equal(popup.toggleAmbient(false, popupCx), true);
  mine.scheduleAnimation(cx);
  assert.equal(cx.pending.size, 0);

  // Re-enable ambient via popup -> scheduleAnimation re-arms single shared wake
  assert.equal(popup.toggleAmbient(true, popupCx), true);
  mine.scheduleAnimation(cx);
  assert.equal(cx.pending.size, 1);

  await popup.close();
  await mine.close();
  assert.equal(cx.pending.size, 0);
});

test('11. startup migrates all three legacy localStorage keys including skill-vfx into shared()', async () => {
  resetEnv({
    local: { [AMBIENT_KEY]: '0', [INTERACTION_KEY]: '0', [SKILL_VFX_KEY]: '0' },
    check: false,
  });
  const { mine } = mountMine();

  assert.equal(sharedStore.get(AMBIENT_KEY), false);
  assert.equal(sharedStore.get(INTERACTION_KEY), false);
  assert.equal(sharedStore.get(SKILL_VFX_KEY), false);
  assert.deepEqual(mine.effectPreferences(), {
    ambient: false, interactions: false, skillVfx: false,
    labelMode: 'minimal', workingAura: true, workingAuraIntensity: 'balanced',
    appearance: { enabled: false, opacity: 85, blur: true },
    appearanceCapability: { supported: true, platform: 'unknown', reason: null },
  });
  await mine.close();
});

test('12. character clicks share one animation wake and clear it when interactions turn off', async () => {
  resetEnv({ shared: { [AMBIENT_KEY]: false } });
  const { mine, cx } = mountMine();
  mine.viewMode = 'world';
  mine.isExperimentalStage = () => true;
  mine.characterClicks.sync({ space: 's', visible: true, enabled: true, reducedMotion: false,
    workers: new Map([['one', { character: { id: 'thunder' } }]]) });
  const now = Date.now();
  assert.ok(mine.characterClicks.trigger('one', 'thunder', now));
  mine.scheduleAnimation(cx);
  mine.scheduleAnimation(cx);
  assert.equal(cx.pending.size, 1);
  assert.ok(mine.setInteractionsEnabled(false, cx));
  mine.scheduleAnimation(cx);
  assert.equal(mine.characterClicks.active.size, 0);
  assert.equal(cx.pending.size, 0);
  await mine.close();
});

test('13. Windows capability guard hides unsupported controls and restores opaque layout while preserving all saved preferences', async () => {
  const translucentLayout = {
    theme: { light: 'pixel-mine-amber-light', dark: 'pixel-mine-amber' },
    window_blur: true,
    terminal_opacity: 0,
    background: '#2013109e',
    children: [
      { id: 'sidebar', background: '#201310b3', width: 395 },
      {
        id: 'work',
        children: [
          { id: 'tabs', background: '#201310b3' },
          { id: 'main', content: { kind: 'panes', pane: { background: '#201310b3' } } },
        ],
      },
    ],
  };
  resetEnv({
    check: false,
    win: { platform: 'windows' },
    lay: translucentLayout,
    themeColors: { canvas: '#201310', chrome: '#201310', background: '#201310' },
    shared: {
      layout: 'pixel-mine',
      'pixel-mine.appearance.v1': { enabled: true, opacity: 70, blur: true },
    },
  });
  const { mine, cx: mineCx } = mountMine();
  const { popup, cx: popupCx } = mountPopup();

  // Capability reports unsupported on Windows; syncAppearanceLayout must NOT reapply transparency.
  assert.equal(mine.appearanceCapability().supported, false);
  assert.equal(mine.syncAppearanceLayout(), false);
  assert.equal(runCalls.length, 0);

  // Unsupported controls are absent; restoration is based on actual layout fields.
  const tree = popup.render();
  assert.equal(findById(tree, 'popup-appearance-transparency'), null);
  assert.equal(findById(tree, 'popup-appearance-blur'), null);
  for (const pct of [40,70,85,100]) assert.equal(findById(tree, 'popup-appearance-preset-'+pct), null);
  assert.ok(findById(tree, 'popup-appearance-unsupported-note')._text[0].includes('upstream Herdr'));
  assert.deepEqual(findById(tree, 'popup-appearance-reset')._text, ['Restore Opaque']);
  assert.equal(typeof findById(tree, 'popup-appearance-reset')._handlers.on_click, 'function');

  // Attempting to mutate appearance on unsupported Windows is a strict no-op.
  assert.equal(popup.setAppearance({ enabled: true, opacity: 40 }, popupCx), false);
  assert.deepEqual(sharedStore.get('pixel-mine.appearance.v1'), { enabled: true, opacity: 70, blur: true });

  // Clicking Restore Opaque restores layout only; retain enabled/opacity/blur for future hosts.
  findById(tree, 'popup-appearance-reset')._handlers.on_click({}, popupCx);
  assert.deepEqual(sharedStore.get('pixel-mine.appearance.v1'), { enabled: true, opacity: 70, blur: true });
  assert.equal(runCalls.length, 1);
  assert.equal(runCalls[0][0], 'layout.set');
  const nextLayout = runCalls[0][1].layout;
  assert.equal(nextLayout.window_blur, undefined);
  assert.equal(nextLayout.terminal_opacity, 1);
  assert.equal(nextLayout.background, 'canvas');
  assert.equal(nextLayout.children[0].background, 'chrome');
  assert.equal(nextLayout.children[0].width, 395);
  assert.deepEqual(nextLayout.theme, { light: 'pixel-mine-amber-light', dark: 'pixel-mine-amber' });
  assert.equal(nextLayout.children[1].children[1].content.pane.background, 'background');
  assert.ok(mineCx.notifications >= 0);

  await popup.close();
  await mine.close();
});

test('23L.6: already opaque confirmation, repeated restore and saved future preferences are idempotent', async()=>{
 const saved={enabled:true,opacity:67,blur:false,futureOption:'retain'};
 resetEnv({check:false,win:{platform:'windows'},lay:{id:'root',background:'#aabbccff',window_blur:false,terminal_opacity:1},shared:{layout:'pixel-mine','pixel-mine.appearance.v1':saved}});
 const {mine}=mountMine();const {popup,cx}=mountPopup();sharedWrites.length=0;runCalls.length=0;
 assert.equal(findById(popup.render(),'popup-appearance-reset'),null);
 assert.deepEqual(findById(popup.render(),'popup-appearance-opaque-status')._text,['Layout is already opaque.']);
 assert.equal(popup.resetAppearance(cx),true);assert.equal(popup.resetAppearance(cx),true);
 assert.equal(runCalls.length,0);assert.equal(sharedWrites.length,0);assert.deepEqual(sharedStore.get('pixel-mine.appearance.v1'),saved);
 await popup.close();await mine.close();
});

test('23L.6: restoration confirms actual applied layout, preserves colors and avoids stale host context', async()=>{
 const saved={enabled:true,opacity:70,blur:true};
 resetEnv({check:false,win:{platform:'windows'},lay:{id:'root',background:'#aabbcc70',window_blur:true,terminal_opacity:.4,theme:'custom',children:[{id:'sidebar',background:'#44556680',size:{px:418}}]},shared:{layout:'pixel-mine','pixel-mine.appearance.v1':saved}});
 const {mine}=mountMine();const {popup,cx}=mountPopup();mine._cx={notify(){throw Error('stale host context')}};sharedWrites.length=0;runCalls.length=0;
 assert.ok(findById(popup.render(),'popup-appearance-reset'));
 assert.equal(popup.resetAppearance(cx),true);assert.equal(runCalls.length,1);
 // A submitted native command is not proof of application: keep restore until the layout changes.
 assert.ok(findById(popup.render(),'popup-appearance-reset'));
 mockLayout=runCalls[0][1].layout;
 assert.equal(mockLayout.background,'#aabbcc');assert.equal(mockLayout.children[0].background,'#445566');assert.equal(mockLayout.terminal_opacity,1);assert.equal(mockLayout.theme,'custom');
 assert.equal(findById(popup.render(),'popup-appearance-reset'),null);
 assert.equal(popup.resetAppearance(cx),true);assert.equal(runCalls.length,1);assert.equal(sharedWrites.length,0);assert.deepEqual(sharedStore.get('pixel-mine.appearance.v1'),saved);
 await popup.close();await mine.close();
});

test('23L.6: absent layout owner cannot claim restore success or discard preferences; supported hosts keep controls',async()=>{
 resetEnv({win:{platform:'windows'},shared:{'pixel-mine.appearance.v1':{enabled:true,opacity:70,blur:true}}});
 const {popup,cx}=mountPopup();sharedWrites.length=0;
 assert.equal(popup.resetAppearance(cx),false);assert.equal(sharedWrites.length,0);assert.equal(findById(popup.render(),'popup-appearance-reset'),null);
 await popup.close();
 resetEnv({win:{platform:'windows',capabilities:{desktopTransparency:true}}});
 const other=mountPopup();const tree=other.popup.render();
 for(const id of ['popup-appearance-transparency','popup-appearance-blur','popup-appearance-preset-40','popup-appearance-preset-70','popup-appearance-preset-85','popup-appearance-preset-100'])assert.ok(findById(tree,id));
 await other.popup.close();
});

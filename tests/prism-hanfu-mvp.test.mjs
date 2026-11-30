import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { registerHooks } from 'node:module';
import test from 'node:test';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');

function makeNode(tag, value) {
  const node = { tag, value, props: {}, kids: [] };
  const proxy = new Proxy(node, {
    get(target, prop) {
      if (prop === 'when') return (cond, fn) => (cond ? fn(proxy) : proxy);
      if (prop === 'child') return child => { target.kids.push(child); return proxy; };
      if (prop === 'children') return list => { target.kids.push(...list); return proxy; };
      if (prop in target) return target[prop];
      return (...args) => { target.props[String(prop)] = args.length <= 1 ? args[0] : args; return proxy; };
    },
  });
  return proxy;
}

const hook = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'herdr') {
      return {
        url: 'data:text/javascript,export const shared = k => globalThis.__mvpShared?.get(k); export const setShared = (k, v) => globalThis.__mvpShared?.set(k, v);',
        shortCircuit: true,
      };
    }
    if (specifier === 'gpui-kit') {
      return {
        url: 'data:text/javascript,export const div = () => globalThis.__mvpNode("div"); export const image = src => globalThis.__mvpNode("image", src);',
        shortCircuit: true,
      };
    }
    if (specifier === 'gpui-base') {
      return {
        url: 'data:text/javascript,export const ScrollHandle = { new: () => ({ scroll_to_item() {} }) }; export const v_flex = () => globalThis.__mvpNode("v_flex"); export const h_flex = () => globalThis.__mvpNode("h_flex"); export const InputState = { new: () => ({}) }; export const Input = { new: () => globalThis.__mvpNode("input") };',
        shortCircuit: true,
      };
    }
    return nextResolve(specifier, context);
  },
});

globalThis.__mvpNode = makeNode;
const { ROSTER, assignCharacters, pickChibi, setPick } = await import('../mods/pixel-mine/chibi-roster.js');
const { spriteFrame } = await import('../mods/pixel-mine/chibi-sprites.js');
const { AnimController } = await import('../mods/pixel-mine/chibi-anim.js');
const { CARD_EMBLEMS, cardTheme, cardThemeIds } = await import('../mods/pixel-mine/card-theme.js');
const { premiumCard } = await import('../mods/pixel-mine/card-view.js');
const { CLICK_EFFECTS, CharacterClickVFX, projectClickPixels } = await import('../mods/pixel-mine/character-click-vfx.js');
const { SkillVFXController } = await import('../mods/pixel-mine/skill-vfx.js');
const { PERSONALITY, personalityFor } = await import('../mods/pixel-mine/interaction.js');
const { loadInstalledWalkAssets, walkPose, walkSpec } = await import('../mods/pixel-mine/world-walk.js');
const { SHIPPED_WORLD_DIGESTS } = await import('../mods/pixel-mine/world-asset-digests.js');
const { resolveCharacterName, submitCharacterName } = await import('../mods/pixel-mine/character-names.js');
const { WorldMotion2D } = await import('../mods/pixel-mine/world-motion-2d.js');
hook.deregister();

const ORIGINAL_SEVEN = ['thunder', 'golden', 'amber', 'lavender', 'sakura', 'nao-star', 'luna-moon'];

function findImages(tree, out = []) {
  if (!tree || typeof tree !== 'object') return out;
  if (tree.tag === 'image') out.push(tree);
  for (const child of tree.kids ?? []) findImages(child, out);
  return out;
}

test('eight selectable character identities preserve original seven in exact order', () => {
  assert.equal(ROSTER.length, 8);
  assert.deepEqual(ROSTER.slice(0, 7).map(c => c.id), ORIGINAL_SEVEN);
  assert.deepEqual(ROSTER[7], { id: 'prism-hanfu', name: 'Prism Hanfu' });
});

test('Prism Hanfu animation mappings cover all six portrait rows cleanly', () => {
  const expected = [
    ['idle', 0, 'idle'],
    ['work', 1, 'work_loop'],
    ['skill', 2, 'skill_burst'],
    ['happy', 3, 'happy'],
    ['blocked', 4, 'blocked'],
    ['error', 5, 'error'],
  ];
  for (const [state, row, animation] of expected) {
    for (let col = 0; col < 4; col++) {
      const f = spriteFrame('prism-hanfu', state, col);
      assert.equal(f.id, 'prism-hanfu');
      assert.equal(f.row, row);
      assert.equal(f.index, col);
      assert.equal(f.animation, animation);
      assert.equal(f.sheet, 'atlas.png');
    }
  }
});

test('Prism Hanfu portrait and walk PNG headers, CRCs, walkSpec, and digest verification pass', async () => {
  const atlas = await fs.readFile(path.join(REPO_ROOT, 'mods/pixel-mine/sprites/chibi/prism-hanfu/atlas.png'));
  const walk = await fs.readFile(path.join(REPO_ROOT, 'mods/pixel-mine/sprites/chibi/prism-hanfu/walk.png'));
  assert.equal(atlas.readUInt32BE(16), 512);
  assert.equal(atlas.readUInt32BE(20), 768);
  assert.equal(atlas[24], 8);
  assert.equal(atlas[25], 6);
  assert.equal(walk.readUInt32BE(16), 512);
  assert.equal(walk.readUInt32BE(20), 256);
  assert.equal(walk[24], 8);
  assert.equal(walk[25], 6);

  const spec = walkSpec('prism-hanfu');
  assert.ok(spec);
  assert.ok(Math.abs(spec.footOffset) <= 5);
  assert.equal(walkPose(spec, 'right', 0).row, 0);
  assert.equal(walkPose(spec, 'left', 125).row, 1);
  assert.ok(SHIPPED_WORLD_DIGESTS['mods/pixel-mine/sprites/chibi/prism-hanfu/walk.png']);

  const loaded = await loadInstalledWalkAssets(
    rel => fs.readFile(path.join(REPO_ROOT, rel)),
    null,
    msg => assert.fail(msg),
  );
  assert.equal(loaded.size, 8);
  assert.ok(loaded.has('prism-hanfu'));
});

test('dynamic emblem strip width scales with cardThemeIds.length and aligns all eight emblems', () => {
  const theme = { chrome: '#171326', surface: '#241C35', border: '#4A3B60', hover: '#3B2C51', accent: '#B77BEE', foreground: '#F5F0FF', muted: '#A79BB8', dim: '#A79BB8' };
  const controls = { pressCard() {}, clickCard() {}, press() {}, click() {}, activate() {} };
  for (const [idx, id] of cardThemeIds.entries()) {
    const card = premiumCard({
      worker: { space: 's1', address: 't1', name: 'Codex' },
      character: { id, name: id },
      name: id,
      status: { kind: 'idle', label: 'Idle', color: '#A79BB8' },
      portrait: makeNode('portrait'),
      width: 240,
      hero: false,
      active: false,
      limits: null,
      headingSlots: [],
      model: null,
      showModelSlot: false,
      t: theme,
      controls,
    });
    const emblemImg = findImages(card).find(img => img.value === CARD_EMBLEMS);
    assert.ok(emblemImg, `emblem image missing for ${id}`);
    assert.equal(emblemImg.props.w, 13 * cardThemeIds.length);
    assert.equal(emblemImg.props.left, -13 * idx);
    assert.equal(emblemImg.props.h, 13);
  }
  const ph = cardTheme('prism-hanfu');
  assert.equal(ph.primary, '#F472B6');
  assert.equal(ph.secondary, '#A5F3FC');
  assert.equal(ph.surface, '#2B152C');
  assert.equal(ph.line, '#8C4A88');
});

test('multi-color click VFX supports seven-color rainbow, two-color preservation, single-color, and empty palettes', () => {
  const ph = CLICK_EFFECTS['prism-hanfu'];
  assert.equal(ph.duration, 640);
  assert.equal(ph.colors.length, 7);
  const vfx = new CharacterClickVFX();
  vfx.sync({ space: 's1', visible: true, enabled: true, reducedMotion: false, workers: new Map([['w1', { character: { id: 'prism-hanfu' } }]]) });
  assert.equal(vfx.trigger('w1', 'prism-hanfu', 100), true);
  const pixels = projectClickPixels(vfx.sample('w1', 220), { screenX: 120, screenY: 140 }, 62);
  assert.ok(pixels.length <= 36);
  const renderedColors = new Set(pixels.map(p => p.color));
  for (const hex of ph.colors) assert.ok(renderedColors.has(hex), `missing rainbow stop ${hex}`);

  // Preserves exact 2-color behavior on thunder
  const thunderPx = projectClickPixels({ definition: CLICK_EFFECTS.thunder, progress: 0.25 }, { screenX: 100, screenY: 100 }, 62);
  assert.deepEqual(new Set(thunderPx.map(p => p.color)), new Set(CLICK_EFFECTS.thunder.colors));

  // Single-color palette safety
  const singlePx = projectClickPixels({
    definition: { duration: 500, shape: 'star', colors: ['#FF6B8B'], particles: [[10, -10, 4, -4]], ring: true },
    progress: 0.2,
  }, { screenX: 100, screenY: 100 }, 62);
  assert.ok(singlePx.length > 0 && singlePx.every(p => p.color === '#FF6B8B'));

  // Empty palette fallback safety
  const emptyPx = projectClickPixels({
    definition: { duration: 500, shape: 'star', colors: [], particles: [[10, -10, 4, -4]], ring: true },
    progress: 0.2,
  }, { screenX: 100, screenY: 100 }, 62);
  assert.ok(emptyPx.length > 0 && emptyPx.every(p => typeof p.color === 'string' && p.color.startsWith('#')));

  // Reduced motion disables click VFX
  vfx.sync({ space: 's1', visible: true, enabled: true, reducedMotion: true, workers: new Map([['w1', { character: { id: 'prism-hanfu' } }]]) });
  assert.equal(vfx.trigger('w1', 'prism-hanfu', 900), false);
});

test('Prism Hanfu Skill VFX, social personality, selection, custom name, and World workplace travel work seamlessly', () => {
  const anim = new AnimController({ reducedMotion: false });
  anim.applyStatus('w1', 'idle');
  const skillVfx = new SkillVFXController();
  skillVfx.sync({ space: 's1', visible: true, enabled: true, reducedMotion: false, workers: new Map([['w1', 'prism-hanfu']]), animation: anim });
  anim.applyStatus('w1', 'working', state => skillVfx.trigger('w1', 'prism-hanfu', state));
  const sampled = skillVfx.sample('w1', anim);
  assert.ok(sampled && sampled.pieces.length > 0);
  for (const piece of sampled.pieces) {
    assert.ok(piece.x >= 0 && piece.x + piece.w <= 84 && piece.y >= 0 && piece.y + piece.h <= 76);
  }

  assert.equal(PERSONALITY['prism-hanfu'].reactionStyle, 'butterfly');
  assert.equal(personalityFor('prism-hanfu').effectColor, '#F472B6');

  globalThis.__mvpShared = new Map();
  const worker = { space: 's1', address: 't1', name: 'Agent' };
  setPick('s1', 't1', 'prism-hanfu');
  assert.equal(pickChibi('s1', 't1').id, 'prism-hanfu');
  assignCharacters([worker]);
  assert.equal(pickChibi('s1', 't1').id, 'prism-hanfu');
  assert.equal(submitCharacterName('save', 'Điệp Vũ', worker, (k, v) => globalThis.__mvpShared.set(k, v)).error, undefined);
  assert.equal(resolveCharacterName(worker, pickChibi('s1', 't1'), k => globalThis.__mvpShared.get(k)), 'Điệp Vũ');

  // World movement & workplace assignment with prism-hanfu walk spec
  const motion = new WorldMotion2D();
  const walk = walkSpec('prism-hanfu');
  motion.sync({ space: 's1', visible: true, reducedMotion: false, workplaces: true, now: 1000, workers: [{ key: 'w1', status: 'idle', animation: 'idle', walk }] });
  motion.sync({ space: 's1', visible: true, reducedMotion: false, workplaces: true, now: 1500, workers: [{ key: 'w1', status: 'working', animation: 'work', walk }] });
  motion.tick(250, 1750);
  const pos = motion.position('w1');
  assert.ok(pos && Number.isFinite(pos.x) && Number.isFinite(pos.y));
});

test('Prism Hanfu and all cleared characters are packaged in allowlist and pass strict validation', async () => {
  const pkg = await fs.readFile(path.join(REPO_ROOT, 'scripts/package-release.py'), 'utf8');
  for (const rel of [
    'mods/pixel-mine/sprites/chibi/prism-hanfu/atlas.png',
    'mods/pixel-mine/sprites/chibi/prism-hanfu/walk.png',
    'mods/pixel-mine/art/cards/prism-hanfu.png',
    'mods/pixel-mine/art/cards/prism-hanfu-frame.png',
  ]) {
    assert.ok(pkg.includes(`"${rel}"`), `missing from package allowlist: ${rel}`);
  }

  // All 8 cleared characters pass STRICT provenance validation with zero errors or warnings!
  const py = process.platform === 'win32' ? 'python' : 'python3';
  const strictOut = execFileSync(py, [path.join(REPO_ROOT, 'scripts/validate-character.py'), '--all', '--json'], { cwd: REPO_ROOT, encoding: 'utf8' });
  const strictReport = JSON.parse(strictOut);
  assert.equal(strictReport.valid, true);
  assert.equal(strictReport.emblems.valid, true);
  assert.equal(strictReport.characters.length, 8);
  for (const ch of strictReport.characters) {
    assert.equal(ch.errors.length, 0, `${ch.id} should have zero errors`);
    assert.equal(ch.warnings.length, 0, `${ch.id} should have zero warnings`);
  }
});

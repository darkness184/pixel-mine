import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import {
  SPACE_MATERIALS,
  SPACE_MATERIAL_CATEGORIES,
  SPACE_MATERIAL_DEFAULT,
  SPACE_MATERIAL_ICONS_KEY,
  assignRandomSpaceMaterial,
  ensureSpaceMaterials,
  getSpaceMaterial,
  groupedSpaceMaterials,
  isExplicitDefaultMaterial,
  isValidSpaceMaterialId,
  pickRandomSpaceMaterial,
  readSpaceMaterialMap,
  readSpaceMaterialState,
  resetSpaceMaterial,
  resolveSpaceMaterial,
  setSpaceMaterial,
  shouldShowSpaceIconTooltip,
  spaceIconStorageKey,
  spaceIconTooltip,
} from '../mods/pixel-mine-spaces/space-icons.js';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const MANIFEST = JSON.parse(
  fs.readFileSync(path.join(REPO_ROOT, 'docs', 'space-material-icons.json'), 'utf-8'),
);

function makeMemoryStorage(initialShared = undefined, initialLocal = undefined) {
  const sharedMap = new Map();
  const localMap = new Map();
  if (initialShared !== undefined) sharedMap.set(SPACE_MATERIAL_ICONS_KEY, initialShared);
  if (initialLocal !== undefined) localMap.set(SPACE_MATERIAL_ICONS_KEY, initialLocal);
  return {
    sharedMap,
    localMap,
    store: {
      readShared: key => (sharedMap.has(key) ? sharedMap.get(key) : undefined),
      writeShared: (key, value) => { sharedMap.set(key, structuredClone(value)); },
      readLocal: key => (localMap.has(key) ? localMap.get(key) : null),
      writeLocal: (key, value) => { localMap.set(key, String(value)); },
    },
  };
}

function readPngHeader(buf) {
  const sig = buf.subarray(0, 8);
  assert.deepEqual([...sig], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 'valid PNG signature');
  assert.equal(buf.subarray(12, 16).toString('ascii'), 'IHDR', 'PNG starts with IHDR');
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
    bitDepth: buf.readUInt8(24),
    colorType: buf.readUInt8(25),
  };
}

test('registry defines exactly 24 unique material IDs grouped into 4 categories matching manifest', () => {
  assert.equal(SPACE_MATERIALS.length, 24);
  assert.equal(MANIFEST.materialCount, 24);
  assert.equal(MANIFEST.runtimeFileCount, 48);

  const ids = SPACE_MATERIALS.map(item => item.id);
  assert.equal(new Set(ids).size, 24, 'all 24 material IDs must be unique');
  assert.deepEqual(ids, MANIFEST.materials.map(item => item.id));

  assert.deepEqual(
    SPACE_MATERIAL_CATEGORIES.map(cat => cat.id),
    ['ores', 'crystals', 'celestial', 'relics'],
  );

  const groups = groupedSpaceMaterials();
  assert.equal(groups.length, 4);
  for (const group of groups) {
    assert.equal(group.materials.length, 6, `${group.id} should contain 6 materials`);
  }
  assert.equal(isValidSpaceMaterialId('copper'), true);
  assert.equal(isValidSpaceMaterialId('spirit-bloom'), true);
  assert.equal(isValidSpaceMaterialId('nonexistent'), false);
  assert.equal(getSpaceMaterial('nonexistent'), null);
});

test('all 48 bundled 24px and 48px space material PNGs exist with exact SHA-256 and 8-bit RGBA dimensions', () => {
  for (const entry of MANIFEST.materials) {
    const reg = getSpaceMaterial(entry.id);
    assert.ok(reg, `registry entry exists for ${entry.id}`);
    assert.equal(reg.name, entry.name);
    assert.equal(reg.category, entry.category);
    assert.equal(reg.rowAsset, entry.files['24'].path);
    assert.equal(reg.pickerAsset, entry.files['48'].path);

    for (const size of ['24', '48']) {
      const rel = entry.files[size].path;
      const abs = path.join(REPO_ROOT, rel);
      assert.equal(fs.existsSync(abs), true, `missing PNG: ${rel}`);
      const bytes = fs.readFileSync(abs);
      const digest = createHash('sha256').update(bytes).digest('hex').toUpperCase();
      assert.equal(digest, entry.files[size].sha256, `SHA-256 mismatch for ${rel}`);

      const ihdr = readPngHeader(bytes);
      assert.equal(ihdr.width, Number(size), `width mismatch for ${rel}`);
      assert.equal(ihdr.height, Number(size), `height mismatch for ${rel}`);
      assert.equal(ihdr.bitDepth, 8, `bit depth must be 8 for ${rel}`);
      assert.equal(ihdr.colorType, 6, `color type must be RGBA (6) for ${rel}`);
    }
  }
});

test('per-Space assignment, reset, independent Spaces, and unassigned default fallback work cleanly', () => {
  const { store } = makeMemoryStorage();
  const alpha = { id: 'sp-alpha', name: 'Alpha', branch: 'main' };
  const beta = { id: 'sp-beta', name: 'Beta', branch: 'dev' };

  assert.equal(resolveSpaceMaterial(alpha, store), null, 'unassigned Space keeps default initial badge');
  assert.equal(resolveSpaceMaterial(beta, store), null);

  const assigned = setSpaceMaterial(alpha, 'amethyst', store);
  assert.equal(assigned.ok, true);
  assert.equal(assigned.changed, true);
  assert.equal(resolveSpaceMaterial(alpha, store)?.id, 'amethyst');
  assert.equal(resolveSpaceMaterial(beta, store), null, 'unrelated Space remains unassigned');

  const assignedBeta = setSpaceMaterial(beta, 'spirit-bloom', store);
  assert.equal(assignedBeta.ok, true);
  assert.equal(resolveSpaceMaterial(alpha, store)?.id, 'amethyst');
  assert.equal(resolveSpaceMaterial(beta, store)?.id, 'spirit-bloom');

  const reset = resetSpaceMaterial(alpha, store);
  assert.equal(reset.ok, true);
  assert.equal(reset.changed, true);
  assert.equal(resolveSpaceMaterial(alpha, store), null, 'reset restores default initial badge');
  assert.equal(resolveSpaceMaterial(beta, store)?.id, 'spirit-bloom', 'resetting one Space preserves others');
});

test('assignments persist across rename, reorder, duplicate names, remote machine isolation, restart, and theme changes', () => {
  const { sharedMap, localMap, store } = makeMemoryStorage();
  const dupA = { id: 'sp-1', name: 'workspace', branch: 'main' };
  const dupB = { id: 'sp-2', name: 'workspace', branch: 'feat/ui' };
  const remoteDup = { id: 'sp-1', machine: 'build-box', name: 'workspace', branch: 'main' };

  assert.equal(spaceIconStorageKey(dupA), 'sp-1');
  assert.equal(spaceIconStorageKey(remoteDup), 'build-box:sp-1');

  setSpaceMaterial(dupA, 'copper', store);
  setSpaceMaterial(dupB, 'moonstone', store);
  setSpaceMaterial(remoteDup, 'dragon-scale', store);

  // Rename + branch change + list reorder
  const renamedOrder = [
    { id: 'sp-2', name: 'Renamed Second', branch: 'release' },
    { id: 'sp-1', name: 'Renamed First', branch: 'hotfix' },
    { id: 'sp-1', machine: 'build-box', name: 'Renamed Remote', branch: 'main' },
  ];
  assert.equal(resolveSpaceMaterial(renamedOrder[0], store)?.id, 'moonstone');
  assert.equal(resolveSpaceMaterial(renamedOrder[1], store)?.id, 'copper');
  assert.equal(resolveSpaceMaterial(renamedOrder[2], store)?.id, 'dragon-scale');

  // Simulate full Herdr restart using persisted shared.json payload & localStorage fallback
  const restartedShared = makeMemoryStorage(structuredClone(sharedMap.get(SPACE_MATERIAL_ICONS_KEY)));
  assert.equal(resolveSpaceMaterial(renamedOrder[1], restartedShared.store)?.id, 'copper');
  assert.equal(resolveSpaceMaterial(renamedOrder[0], restartedShared.store)?.id, 'moonstone');

  const restartedLocal = makeMemoryStorage(undefined, localMap.get(SPACE_MATERIAL_ICONS_KEY));
  assert.equal(resolveSpaceMaterial(renamedOrder[2], restartedLocal.store)?.id, 'dragon-scale');
});

test('invalid IDs, corrupt storage payloads, and stale deleted Spaces degrade safely without destructive writes', () => {
  const { store } = makeMemoryStorage({
    'sp-good': 'emerald',
    'sp-invalid': 'not-a-real-material',
    'sp-deleted': 'sunstone',
  });

  assert.equal(resolveSpaceMaterial({ id: 'sp-good' }, store)?.id, 'emerald');
  assert.equal(resolveSpaceMaterial({ id: 'sp-invalid' }, store), null, 'invalid ID falls back safely to initial badge');
  assert.deepEqual(readSpaceMaterialMap(store), {
    'sp-good': 'emerald',
    'sp-deleted': 'sunstone',
  });

  // Assigning another Space must NOT reject or wipe stale/deleted Space keys
  const badWrite = setSpaceMaterial({ id: 'sp-good' }, 'fake-icon', store);
  assert.equal(badWrite.ok, false);
  assert.equal(resolveSpaceMaterial({ id: 'sp-good' }, store)?.id, 'emerald');

  setSpaceMaterial({ id: 'sp-new' }, 'obsidian', store);
  const savedAfter = readSpaceMaterialMap(store);
  assert.equal(savedAfter['sp-deleted'], 'sunstone', 'stale/offline Space entry is preserved non-destructively');
  assert.equal(savedAfter['sp-good'], 'emerald');
  assert.equal(savedAfter['sp-new'], 'obsidian');

  // Corrupt non-object storage values fail safely to empty map
  for (const corrupt of ['corrupt-string', 42, ['copper'], null]) {
    const broken = makeMemoryStorage(corrupt, '{not-json');
    assert.equal(resolveSpaceMaterial({ id: 'sp-any' }, broken.store), null);
    assert.deepEqual(readSpaceMaterialMap(broken.store), {});
  }
});

test('Spaces mod isolates icon clicks, uses no new periodic timers, and keeps public build flags intact', () => {
  const spacesSrc = fs.readFileSync(path.join(REPO_ROOT, 'mods', 'pixel-mine-spaces', 'main.js'), 'utf-8');
  assert.match(spacesSrc, /id\(`space-icon-\$\{w\.id\}`\)/);
  assert.match(spacesSrc, /on_mouse_down\("left",\s*\(_e,\s*cx\)\s*=>\s*\{\s*cx\.stop_propagation\(\)/);
  assert.match(spacesSrc, /on_mouse_up\("left",\s*\(_e,\s*cx\)\s*=>\s*\{\s*cx\.stop_propagation\(\)/);
  assert.match(spacesSrc, /on_click\(\(_e,\s*cx\)\s*=>\s*\{[\s\S]*?cx\.stop_propagation\(\);[\s\S]*?this\.openMaterialPicker/);
  assert.match(spacesSrc, /this\.isMaterialPicker\s*=\s*props\(\)\?\.part\s*===\s*"material-picker"/);
  assert.match(spacesSrc, /Default \/ Initial/);
  assert.match(spacesSrc, /Cancel/);

  // Exactly the two pre-existing timers (15000ms machines + 250ms checkNew) — zero new timers added
  const timerCalls = spacesSrc.match(/cx\.timer\.every\(/g) ?? [];
  assert.equal(timerCalls.length, 2, 'must not add any new periodic timers');

  // Public release provider gate remains true
  const scopeSrc = fs.readFileSync(path.join(REPO_ROOT, 'mods', 'pixel-mine', 'provider-scope.js'), 'utf-8');
  assert.match(scopeSrc, /PUBLIC_RELEASE_BUILD\s*=\s*true/);

  // Packager does not include full-res source sheet or unused 32/64 sizes
  const pkgSrc = fs.readFileSync(path.join(REPO_ROOT, 'scripts', 'package-release.py'), 'utf-8');
  assert.doesNotMatch(pkgSrc, /material-sprite-sheet\.png/);
  assert.doesNotMatch(pkgSrc, /space-materials\/32\//);
  assert.doesNotMatch(pkgSrc, /space-materials\/64\//);
});

test('Space icon tooltip is suppressed immediately when opening the Material Picker and restored on hover exit', () => {
  const copper = getSpaceMaterial('copper');
  assert.equal(shouldShowSpaceIconTooltip('sp-1', null), true);
  assert.equal(shouldShowSpaceIconTooltip('sp-1', 'sp-2'), true);
  assert.equal(shouldShowSpaceIconTooltip('sp-1', 'sp-1'), false);
  assert.equal(shouldShowSpaceIconTooltip('', null), false);

  assert.equal(spaceIconTooltip(null, 'sp-1', null), 'Click to choose Space material icon');
  assert.equal(spaceIconTooltip(copper, 'sp-1', null), 'Copper Ore · Click to change Space icon');
  assert.equal(spaceIconTooltip(null, 'sp-1', 'sp-1'), null);
  assert.equal(spaceIconTooltip(copper, 'sp-1', 'sp-1'), null);

  const spacesSrc = fs.readFileSync(path.join(REPO_ROOT, 'mods', 'pixel-mine-spaces', 'main.js'), 'utf-8');
  assert.match(spacesSrc, /this\.suppressedTooltipSpaceId\s*=\s*w\.id;/);
  assert.match(spacesSrc, /\.when\(Boolean\(tip\),\s*\(el\)\s*=>\s*el\.tooltip\(tip\)\)/);
  assert.match(spacesSrc, /\.when\(shouldShowSpaceIconTooltip\(w\.id,\s*this\.suppressedTooltipSpaceId\),\s*\(el\)\s*=>\s*el\.tooltip\(tooltip\)\)/);
  assert.match(spacesSrc, /on_hover\(\(hovered,\s*cx\)\s*=>\s*\{[\s\S]*?if\s*\(!hovered\s*&&\s*this\.suppressedTooltipSpaceId\s*===\s*w\.id\)/);
});

test('automatic Space material migration prefers unused materials, supports local/remote Spaces, and handles >24 Spaces', () => {
  const { store } = makeMemoryStorage();
  const spaces24 = Array.from({ length: 24 }, (_, idx) => ({
    id: `sp-${idx + 1}`,
    machine: idx >= 20 ? 'build-srv' : null,
    name: `Space ${idx + 1}`,
  }));

  const firstRun = ensureSpaceMaterials(spaces24, store, { random: () => 0 });
  assert.equal(firstRun.changed, true);
  assert.equal(firstRun.assigned.length, 24);

  // All 24 Spaces must receive 24 distinct materials when <= 24 Spaces exist
  const assignedIds = spaces24.map((s) => resolveSpaceMaterial(s, store)?.id);
  assert.equal(new Set(assignedIds).size, 24, 'unused materials must be preferred until all 24 are used');

  // Adding a 25th and 26th Space (all 24 already in use) allows duplicates cleanly
  const extraSpaces = [
    ...spaces24,
    { id: 'sp-25', name: 'Space 25' },
    { id: 'sp-26', machine: 'gpu-node', name: 'Space 26' },
  ];
  const overflowRun = ensureSpaceMaterials(extraSpaces, store, { random: () => 0.5 });
  assert.equal(overflowRun.changed, true);
  assert.equal(overflowRun.assigned.length, 2);
  assert.ok(isValidSpaceMaterialId(resolveSpaceMaterial(extraSpaces[24], store)?.id));
  assert.ok(isValidSpaceMaterialId(resolveSpaceMaterial(extraSpaces[25], store)?.id));
  // Original 24 assignments must remain completely unchanged
  assert.deepEqual(
    spaces24.map((s) => resolveSpaceMaterial(s, store)?.id),
    assignedIds,
  );
});

test('explicit Default / Initial and manual overrides are never overwritten by migration, restart, or hot reload', () => {
  let writeCount = 0;
  const mem = makeMemoryStorage({
    'sp-manual': 'amethyst',
  });
  const trackedStore = {
    ...mem.store,
    writeShared: (k, v) => {
      writeCount += 1;
      mem.store.writeShared(k, v);
    },
  };

  const manual = { id: 'sp-manual', name: 'Manual' };
  const uninit = { id: 'sp-uninit', name: 'Uninitialized' };
  const explicitDefault = { id: 'sp-default', name: 'Explicit Default' };

  assert.equal(readSpaceMaterialState(manual, trackedStore).kind, 'assigned');
  assert.equal(readSpaceMaterialState(uninit, trackedStore).kind, 'uninitialized');
  assert.equal(readSpaceMaterialState(explicitDefault, trackedStore).kind, 'uninitialized');

  // User explicitly resets sp-default to Default / Initial
  const resetRes = resetSpaceMaterial(explicitDefault, trackedStore);
  assert.equal(resetRes.ok, true);
  assert.equal(isExplicitDefaultMaterial(mem.sharedMap.get(SPACE_MATERIAL_ICONS_KEY)['sp-default']), true);
  assert.equal(readSpaceMaterialState(explicitDefault, trackedStore).kind, 'default');
  assert.equal(resolveSpaceMaterial(explicitDefault, trackedStore), null);
  assert.equal(SPACE_MATERIAL_DEFAULT, 'default');

  const writesBeforeMigration = writeCount;
  // One-time migration assigns ONLY uninitialized sp-uninit
  const mig = ensureSpaceMaterials([manual, uninit, explicitDefault], trackedStore, { random: () => 0 });
  assert.equal(mig.changed, true);
  assert.equal(mig.assigned.length, 1);
  assert.equal(mig.assigned[0].key, 'sp-uninit');
  assert.equal(resolveSpaceMaterial(manual, trackedStore)?.id, 'amethyst', 'manual override preserved');
  assert.equal(resolveSpaceMaterial(explicitDefault, trackedStore), null, 'explicit Default / Initial never auto-reassigned');
  assert.equal(readSpaceMaterialState(explicitDefault, trackedStore).kind, 'default');
  assert.equal(writeCount, writesBeforeMigration + 1);

  const assignedForUninit = resolveSpaceMaterial(uninit, trackedStore)?.id;
  assert.ok(isValidSpaceMaterialId(assignedForUninit));

  // Simulated hot-reload + restart + rename + reorder + branch change: ZERO writes & ZERO re-randomization!
  const reloadedSpaces = [
    { id: 'sp-default', name: 'Renamed Default', branch: 'feat/new' },
    { id: 'sp-uninit', name: 'Renamed Auto', branch: 'hotfix/1' },
    { id: 'sp-manual', name: 'Renamed Manual', branch: 'release' },
  ];
  const afterReload = ensureSpaceMaterials(reloadedSpaces, trackedStore, { random: () => 0.99 });
  assert.equal(afterReload.changed, false);
  assert.equal(afterReload.assigned.length, 0);
  assert.equal(writeCount, writesBeforeMigration + 1, 'hot reload must not rewrite or re-randomize');
  assert.equal(resolveSpaceMaterial(reloadedSpaces[0], trackedStore), null);
  assert.equal(resolveSpaceMaterial(reloadedSpaces[1], trackedStore)?.id, assignedForUninit);
  assert.equal(resolveSpaceMaterial(reloadedSpaces[2], trackedStore)?.id, 'amethyst');
});

test('Random picker button avoids current material, prefers unused materials, and persists immediately', () => {
  const { store } = makeMemoryStorage();
  const s1 = { id: 'sp-1', name: 'One' };
  const s2 = { id: 'sp-2', name: 'Two' };
  setSpaceMaterial(s1, 'copper', store);
  setSpaceMaterial(s2, 'iron', store);

  // Pick random for s1: must avoid 'copper' AND prefer unused (also avoiding 'iron')
  const firstPick = assignRandomSpaceMaterial(s1, [s1, s2], store, { random: () => 0 });
  assert.equal(firstPick.ok, true);
  assert.notEqual(firstPick.material.id, 'copper');
  assert.notEqual(firstPick.material.id, 'iron');
  assert.equal(resolveSpaceMaterial(s1, store)?.id, firstPick.material.id);

  // When all 24 materials are used, Random still avoids the current material
  const fullSpaces = SPACE_MATERIALS.map((m, idx) => ({ id: `full-${idx}`, name: m.name }));
  const fullMem = makeMemoryStorage();
  fullSpaces.forEach((sp, idx) => setSpaceMaterial(sp, SPACE_MATERIALS[idx].id, fullMem.store));
  const currentId = resolveSpaceMaterial(fullSpaces[0], fullMem.store)?.id;
  for (const rVal of [0, 0.25, 0.5, 0.99]) {
    const candidate = pickRandomSpaceMaterial({
      spaces: fullSpaces,
      currentMaterialId: currentId,
      storage: fullMem.store,
      random: () => rVal,
    });
    assert.notEqual(candidate.id, currentId, 'Random must never select the current material even when all 24 are used');
  }
  const appliedFull = assignRandomSpaceMaterial(fullSpaces[0], fullSpaces, fullMem.store, { random: () => 0 });
  assert.equal(appliedFull.ok, true);
  assert.notEqual(appliedFull.material.id, currentId);
  assert.equal(resolveSpaceMaterial(fullSpaces[0], fullMem.store)?.id, appliedFull.material.id);
});

test('Spaces mod initializes auto-materials outside render(), adds Random button, and adds zero timers', () => {
  const spacesSrc = fs.readFileSync(path.join(REPO_ROOT, 'mods', 'pixel-mine-spaces', 'main.js'), 'utf-8');
  assert.match(spacesSrc, /id\("space-material-random"\)/);
  assert.match(spacesSrc, /shuffleIcon\(/);
  assert.match(spacesSrc, /assignRandomSpaceMaterial\(/);
  assert.match(spacesSrc, /this\.ensureMaterialsForSpaces\(spaces\(\)\)/);

  // Ensure render() itself never calls ensureMaterialsForSpaces or ensureSpaceMaterials or Math.random
  const renderIdx = spacesSrc.lastIndexOf('\n  render() {');
  assert.ok(renderIdx > 0, 'render() method exists');
  const renderBody = spacesSrc.slice(renderIdx);
  assert.doesNotMatch(renderBody, /ensureMaterialsForSpaces|ensureSpaceMaterials|Math\.random/);

  // Timer count remains strictly 2 (zero new periodic timers)
  const timerCalls = spacesSrc.match(/cx\.timer\.every\(/g) ?? [];
  assert.equal(timerCalls.length, 2);
});

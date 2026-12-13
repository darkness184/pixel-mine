import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import test from 'node:test';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const PACKAGER = path.join(REPO_ROOT, 'scripts', 'package-release.py');
const PYTHON = process.platform === 'win32' ? 'python' : 'python3';

function runPackager(args) {
  return spawnSync(PYTHON, [PACKAGER, ...args], {
    cwd: REPO_ROOT,
    encoding: 'utf-8',
  });
}

test('LICENSE, LICENSES/MIT.txt, and LICENSES/ARTWORK-LICENSE.txt enforce software vs artwork separation', () => {
  for (const rel of ['LICENSE', path.join('LICENSES', 'MIT.txt')]) {
    const text = fs.readFileSync(path.join(REPO_ROOT, rel), 'utf-8');
    assert.match(text, /Copyright \(c\) 2026 darkness184/);
    assert.doesNotMatch(text, /PENDING|\[PENDING|TBD/);
  }
  const artLic = fs.readFileSync(path.join(REPO_ROOT, 'LICENSES', 'ARTWORK-LICENSE.txt'), 'utf-8');
  assert.match(artLic, /Pixel Mine Artwork License/);
  assert.match(artLic, /NOT open-source artwork/i);
  assert.match(artLic, /commercial workplace/i);
  assert.match(artLic, /Standalone commercial redistribution is reserved/i);
});

test('strict --profile public packaging succeeds on cleared repository with publishable manifest', () => {
  const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-strict-pub-pass-'));
  try {
    const res = runPackager([
      '--profile', 'public',
      '--output-dir', outDir,
      '--skip-double-check',
    ]);
    assert.equal(res.status, 0, `strict public profile must succeed with all approved PNGs cleared:\n${res.stdout}\n${res.stderr}`);
    const zipPath = path.join(outDir, 'pixel-mine-v0.1.0-rc.8.zip');
    const manPath = path.join(outDir, 'pixel-mine-v0.1.0-rc.8.manifest.json');
    assert.equal(fs.existsSync(zipPath), true);
    const man = JSON.parse(fs.readFileSync(manPath, 'utf-8'));
    assert.equal(man.profile, 'public');
    assert.equal(man.archiveName, path.basename(zipPath));
    assert.equal(man.publishablePublicRelease, true);
    assert.equal(man.fileCount, 210);
    for (const document of ['README.md', 'RECIPE.md', 'CHANGELOG.md', 'docs/RELEASE-NOTES-v0.1.0-rc.5.md', 'docs/RELEASE-NOTES-v0.1.0-rc.6.md', 'docs/RELEASE-NOTES-v0.1.0-rc.7.md', 'docs/RELEASE-NOTES-v0.1.0-rc.8.md', 'docs/TERMINAL-LABELS.md', 'scripts/install_pixel_mine.py']) {
      assert.ok(man.entries.some(entry => entry.path === document), `bundle public release guidance: ${document}`);
    }
    for (const module of ['desktop-controls', 'tabs-bar', 'world-ferry', 'world-interact-art', 'world-personality', 'world-pickup', 'world-proximity', 'world-reactions', 'world-startup', 'world-swim', 'world-terrain', 'world-work-art']) {
      assert.ok(man.entries.some(entry => entry.path === 'mods/pixel-mine/' + module + '.js'));
    }
    for (const artFile of ['ferry-boat.png', 'main-dock-water-patch.png', 'quiet-hideout-island.png', 'sakura-island-v3-panorama.png']) {
      assert.ok(man.entries.some(entry => entry.path === 'mods/pixel-mine/art/experimental/' + artFile));
    }
    for (const module of ['agent-registry', 'character-lookup', 'native-agent-hierarchy']) {
      assert.ok(man.entries.some(entry => entry.path === 'mods/pixel-mine-spaces/' + module + '.js'));
    }
    assert.ok(man.entries.some(entry => entry.path === 'docs/artwork-recovery.json'), 'bundle the original-artwork provenance manifest with public notices');
    assert.ok(man.entries.some(entry => entry.path === 'docs/space-material-icons.json'), 'bundle the Space material icons provenance manifest with public notices');
    assert.ok(man.entries.some(entry => entry.path === 'mods/pixel-mine-spaces/space-icons.js'), 'bundle the Space material icon registry/store');
    assert.ok(man.entries.some(entry => entry.path === 'mods/pixel-mine/character-themes.js'), 'bundle the Character Theme Collection catalog');
    for (const tid of ['pixel-mine', 'pixel-mine-thunder', 'pixel-mine-golden', 'pixel-mine-amber', 'pixel-mine-lavender', 'pixel-mine-sakura', 'pixel-mine-nao-star', 'pixel-mine-luna-moon', 'pixel-mine-prism-hanfu']) {
      assert.ok(man.entries.some(entry => entry.path === `themes/${tid}.json`), `bundle themes/${tid}.json`);
      if (!['pixel-mine', 'pixel-mine-sakura'].includes(tid)) assert.ok(man.entries.some(entry => entry.path === `themes/${tid}-light.json`), `bundle ${tid} Light variant`);
    }
  } finally {
    fs.rmSync(outDir, { recursive: true, force: true });
  }
});

test('strict --profile public catches copyright placeholders, missing notices, and enabled Antigravity probe', () => {
  const tmpRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'pm-strict-pub-fixture-'));
  const outDir = path.join(tmpRepo, 'out');
  try {
    // Copy minimal files needed to trigger strict gate inspection
    fs.mkdirSync(path.join(tmpRepo, 'LICENSES'), { recursive: true });
    fs.mkdirSync(path.join(tmpRepo, 'mods', 'pixel-mine'), { recursive: true });
    fs.mkdirSync(path.join(tmpRepo, 'mods', 'pixel-mine-spaces'), { recursive: true });
    fs.writeFileSync(path.join(tmpRepo, 'LICENSE'), 'MIT License\nCopyright (c) 2026 [PENDING]\n');
    fs.writeFileSync(path.join(tmpRepo, 'LICENSES', 'MIT.txt'), 'MIT License\nCopyright (c) 2026 [PENDING]\n');
    fs.writeFileSync(path.join(tmpRepo, 'LICENSES', 'Apache-2.0.txt'), 'Apache License 2.0\n');
    fs.writeFileSync(path.join(tmpRepo, 'THIRD_PARTY_NOTICES.md'), 'incomplete notices\n');
    fs.writeFileSync(path.join(tmpRepo, 'ASSET_LICENSES.md'), '# empty\n');
    fs.writeFileSync(path.join(tmpRepo, 'mods', 'pixel-mine', 'provider-scope.js'), 'export const PUBLIC_RELEASE_BUILD = false;\n');

    const res = runPackager([
      '--profile', 'public',
      '--repo-root', tmpRepo,
      '--output-dir', outDir,
      '--name', 'blocked',
      '--skip-double-check',
    ]);
    assert.notEqual(res.status, 0);
    const combined = `${res.stdout}\n${res.stderr}`;
    assert.match(combined, /Unresolved copyright placeholder found in LICENSE/);
    assert.match(combined, /THIRD_PARTY_NOTICES\.md missing required Herdr Desktop Apache-2\.0 notice/);
    assert.match(combined, /THIRD_PARTY_NOTICES\.md missing required Pixel HQ MIT notice/);
    assert.match(combined, /PUBLIC_RELEASE_BUILD = true/);
    assert.match(combined, /Missing required runtime PNG/);
  } finally {
    fs.rmSync(tmpRepo, { recursive: true, force: true });
  }
});

test('packager exposes no public-gate bypass CLI option', () => {
  const help = execFileSync(PYTHON, [PACKAGER, '--help'], { cwd: REPO_ROOT, encoding: 'utf-8' });
  assert.doesNotMatch(help, /--allow-pending|--skip-public|--bypass|--force-public/i);
  assert.match(help, /private-staging/);
});

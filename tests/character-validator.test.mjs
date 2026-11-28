import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const VALIDATOR = path.join(REPO_ROOT, 'scripts/validate-character.py');

const PYTHON = process.platform === 'win32' ? 'python' : 'python3';

function runValidator(args) {
  try {
    const stdout = execFileSync(PYTHON, [VALIDATOR, ...args], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      stdio: 'pipe',
    });
    return { status: 0, report: JSON.parse(stdout) };
  } catch (err) {
    return { status: err.status ?? 1, report: JSON.parse(err.stdout) };
  }
}

async function cloneMinimalRepoFixture(charId = 'thunder') {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pm-val-fix-'));
  const relFiles = [
    'ASSET_LICENSES.md',
    'scripts/package-release.py',
    'mods/pixel-mine/character-pack.js',
    'mods/pixel-mine/chibi-roster.js',
    'mods/pixel-mine/world-walk.js',
    'mods/pixel-mine/card-theme.js',
    'mods/pixel-mine/skill-vfx.js',
    'mods/pixel-mine/character-click-vfx.js',
    'mods/pixel-mine/interaction.js',
    'mods/pixel-mine/world-asset-digests.js',
    `mods/pixel-mine/sprites/chibi/${charId}/atlas.png`,
    `mods/pixel-mine/sprites/chibi/${charId}/walk.png`,
    `mods/pixel-mine/art/cards/${charId}.png`,
    `mods/pixel-mine/art/cards/${charId}-frame.png`,
    'mods/pixel-mine/art/cards/emblems.png',
  ];
  for (const rel of relFiles) {
    const dst = path.join(dir, rel);
    await fs.mkdir(path.dirname(dst), { recursive: true });
    await fs.copyFile(path.join(REPO_ROOT, rel), dst);
  }
  return dir;
}

test('validate-character.py passes all eight cleared characters in strict mode with zero errors or warnings', () => {
  const { status, report } = runValidator(['--all', '--json']);
  assert.equal(status, 0);
  assert.equal(report.valid, true);
  assert.equal(report.rosterCount, 8);
  assert.deepEqual(report.duplicateIds, []);
  assert.deepEqual(report.globalErrors, []);
  assert.equal(report.emblems.valid, true);
  assert.equal(report.characters.length, 8);
  for (const c of report.characters) {
    assert.equal(c.valid, true, `${c.id} should pass strict contract validation: ${c.errors.join('; ')}`);
    assert.equal(c.warnings.length, 0, `${c.id} should have zero provenance warnings after clearance`);
  }
});

test('validate-character.py rejects unknown IDs and strict public provenance holds', async () => {
  const unknown = runValidator(['--character', 'nonexistent-hero', '--json']);
  assert.equal(unknown.status, 1);
  assert.equal(unknown.report.valid, false);
  assert.ok(unknown.report.characters[0].errors.length >= 4);

  // Verify strict mode still rejects any character marked UNKNOWN/HOLD in ASSET_LICENSES.md
  const dir = await cloneMinimalRepoFixture('golden');
  try {
    const alPath = path.join(dir, 'ASSET_LICENSES.md');
    const al = await fs.readFile(alPath, 'utf8');
    await fs.writeFile(alPath, al.replace('VERIFIED (Pixel Mine Artwork License)', 'UNKNOWN / HOLD'));
    const strictHold = runValidator(['--repo-root', dir, '--character', 'golden', '--json']);
    assert.equal(strictHold.status, 1);
    assert.equal(strictHold.report.valid, false);
    assert.ok(strictHold.report.characters[0].errors.some(e => e.includes('UNKNOWN/HOLD')));
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('validate-character.py detects duplicate IDs, bad PNG geometry/alpha/CRC, missing mappings, registrations, digests, allowlist, and provenance', async () => {
  // 1. Duplicate IDs + missing animation mapping
  let dir = await cloneMinimalRepoFixture('thunder');
  try {
    const rosterPath = path.join(dir, 'mods/pixel-mine/chibi-roster.js');
    const roster = await fs.readFile(rosterPath, 'utf8');
    await fs.writeFile(rosterPath, roster.replace("{ id: 'golden', name: 'Solar Lantern' },", "{ id: 'thunder', name: 'Dup Thunder' },"));
    const packPath = path.join(dir, 'mods/pixel-mine/character-pack.js');
    const pack = await fs.readFile(packPath, 'utf8');
    await fs.writeFile(packPath, pack.replace('error: { row: 5', 'broken_state: { row: 5'));

    const res = runValidator(['--repo-root', dir, '--character', 'thunder', '--allow-pending-provenance', '--json']);
    assert.equal(res.status, 1);
    assert.deepEqual(res.report.duplicateIds, ['thunder']);
    assert.ok(res.report.globalErrors.some(e => e.includes('duplicate character ID')));
    assert.ok(res.report.globalErrors.some(e => e.includes("mapping for 'error'")));
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }

  // 2. Invalid PNG geometry, incorrect alpha (RGB type 2), and broken CRC + digest mismatch
  dir = await cloneMinimalRepoFixture('thunder');
  try {
    // Flip color_type byte (offset 25) to 2 (RGB instead of RGBA) and width byte (offset 19) -> breaks geometry, alpha, CRC, and digest!
    const walkPath = path.join(dir, 'mods/pixel-mine/sprites/chibi/thunder/walk.png');
    const buf = Buffer.from(await fs.readFile(walkPath));
    buf[19] = buf[19] ^ 1; // corrupt width
    buf[25] = 2;           // RGB instead of RGBA (6) -> also invalidates IHDR CRC!
    await fs.writeFile(walkPath, buf);

    const res = runValidator(['--repo-root', dir, '--character', 'thunder', '--allow-pending-provenance', '--json']);
    assert.equal(res.status, 1);
    const errs = res.report.characters[0].errors.join('\n');
    assert.match(errs, /expected 512x256/);
    assert.match(errs, /expected 8-bit RGBA/);
    assert.match(errs, /CRC mismatch/);
    assert.match(errs, /SHA-256 mismatch/);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }

  // 3. Missing required asset, runtime registration, packaging entry, and provenance
  dir = await cloneMinimalRepoFixture('thunder');
  try {
    await fs.unlink(path.join(dir, 'mods/pixel-mine/art/cards/thunder.png'));
    const clickPath = path.join(dir, 'mods/pixel-mine/character-click-vfx.js');
    await fs.writeFile(clickPath, (await fs.readFile(clickPath, 'utf8')).replace('thunder:', 'removed_char:'));
    const pkgPath = path.join(dir, 'scripts/package-release.py');
    await fs.writeFile(pkgPath, (await fs.readFile(pkgPath, 'utf8')).replace('"mods/pixel-mine/art/cards/thunder.png",', ''));
    const alPath = path.join(dir, 'ASSET_LICENSES.md');
    await fs.writeFile(alPath, (await fs.readFile(alPath, 'utf8')).replaceAll('`thunder`', '`removed`'));

    const res = runValidator(['--repo-root', dir, '--character', 'thunder', '--allow-pending-provenance', '--json']);
    assert.equal(res.status, 1);
    const errs = res.report.characters[0].errors.join('\n');
    assert.match(errs, /Missing file:.*thunder\.png/);
    assert.match(errs, /character-click-vfx\.js/);
    assert.match(errs, /package-release\.py/);
    assert.match(errs, /no provenance entry/);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('natural-language Character Creation Skill, issue form, PR checklist, and governance/licensing files satisfy Task 19E contracts', async () => {
  const skill = await fs.readFile(path.join(REPO_ROOT, '.agents/skills/pixel-mine-character-creator/SKILL.md'), 'utf8');
  assert.match(skill, /^---\r?\nname:\s*pixel-mine-character-creator/m);
  assert.match(skill, /Tạo một nhân vật nữ/);
  assert.match(skill, /Visual Approval Gate/i);
  assert.match(skill, /Handling Unavailable Image Generation/i);
  assert.match(skill, /Shortest fallback invocation/i);
  assert.match(skill, /ASSET_LICENSES\.md/);

  const issueForm = await fs.readFile(path.join(REPO_ROOT, '.github/ISSUE_TEMPLATE/new_character.yml'), 'utf8');
  assert.match(issueForm, /^name:\s*New Character Proposal/m);
  assert.match(issueForm, /@darkness184/);
  assert.match(issueForm, /Originality Confirmation/);
  assert.match(issueForm, /Asset Provenance & License/);

  const prTpl = await fs.readFile(path.join(REPO_ROOT, '.github/pull_request_template.md'), 'utf8');
  assert.match(prTpl, /Conditional Character Contribution Checklist/);

  const owner = await fs.readFile(path.join(REPO_ROOT, '.github/OWNER.md'), 'utf8');
  const codeowners = await fs.readFile(path.join(REPO_ROOT, '.github/CODEOWNERS'), 'utf8');
  const license = await fs.readFile(path.join(REPO_ROOT, 'LICENSE'), 'utf8');
  const assetLicenses = await fs.readFile(path.join(REPO_ROOT, 'ASSET_LICENSES.md'), 'utf8');
  const thirdParty = await fs.readFile(path.join(REPO_ROOT, 'THIRD_PARTY_NOTICES.md'), 'utf8');

  assert.match(owner, /@darkness184/);
  assert.match(owner, /distinct from.*legal/i);
  assert.match(codeowners, /@darkness184/);
  assert.match(license, /^MIT License/m);
  assert.match(license, /Copyright \(c\) 2026 darkness184/);
  assert.match(assetLicenses, /44 \/ 44.*VERIFIED/);
  assert.match(assetLicenses, /Pixel Mine Artwork License/);
  assert.match(assetLicenses, /NOT.*open-source artwork/i);
  assert.match(thirdParty, /Apache-2\.0/);
  assert.match(thirdParty, /mods\/pixel-mine-spaces\/LICENSE/);
});

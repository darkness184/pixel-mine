# Task 23K.1 — RC.5 release preparation and feature freeze

**23K.1 COMPLETE — RC.5 RELEASE READY FOR PUBLICATION APPROVAL**

Final owner acceptance **PASSED**, including responsive Cards/World during application zoom,
background coverage/seams, HUD alignment, independent camera zoom and accurate character
gestures. The owner accepts Windows transparency/blur and native-terminal Ctrl-wheel as
upstream limitations. Runtime implementation is frozen at
`bdcfabb0d8f6ddcfbd9af561d7ced675d0285769`; personal installation was completed by 23L.7.
Starting HEAD was `3462b0d291629e723dacf2c0a3a5c8f8bc95d476`, clean, on
`feat/interactive-character-environment`. This report belongs to the local release preparation
checkpoint; obtain its exact commit with `git log -1 --format=%H -- docs/phase-23/RELEASE-23K1.md`.

No runtime code, layout, theme, PNG, dependency, interaction behavior or timer changes.
No personal runtime writes/input/checker execution, session interruption, host update, push,
merge, tag, publication or Phase 24 implementation was performed.

## Official artifacts and complete manifest delta

Release title: **Pixel Mine v0.1.0-rc.5 — World Experience** (pre-release).
Complete prepared release body: [RELEASE-NOTES-v0.1.0-rc.5.md](../RELEASE-NOTES-v0.1.0-rc.5.md).

| Artifact | Value |
|---|---|
| Archive | `dist/pixel-mine-v0.1.0-rc.5.zip` |
| Manifest | `dist/pixel-mine-v0.1.0-rc.5.manifest.json` |
| Checksum file | `dist/pixel-mine-v0.1.0-rc.5.sha256.txt` |
| ZIP files / bytes | **203 / 17,584,243** |
| SHA-256 | `83897C06394E8F33BEC985825BA0C022EB29F3EFF80817EAE7D4A0F361C90871` |
| Build | Official `python scripts/package-release.py --profile public`; independent double-build byte equality and extracted sizes/digests pass |

The approved 199-file 23L.6 ZIP was independently verified as
`EA2C28B9E7ED6D9A22638AD230A7F3B4BF3BEA898972546588E420A7E5298616`.
The final manifest has exactly these differences:

- **Added (4):** `README.md` (overview/compatibility), `RECIPE.md` (safe installation and current gestures), `CHANGELOG.md` (release history), `docs/RELEASE-NOTES-v0.1.0-rc.5.md` (complete public notes). These are public documentation, not new runtime dependencies.
- **Replaced (2):** `ASSET_LICENSES.md` corrects the catalog header from 92 to 114 and labels the original 44-asset subsection; no digest, provenance grant or license term changes. `THIRD_PARTY_NOTICES.md` updates the tested Herdr host reference from historical 0.1.18 to final 0.1.19; license notices are preserved.
- **Removed (0).** The other **197 baseline entries are byte-identical**, including every runtime file and all artwork. Public code retains `PUBLIC_RELEASE_BUILD = true`.

Exact paths/sizes/digests are in the official manifest. Required license texts and provenance
JSON remain bundled. No SDK declarations, IDE metadata, E2E runners, scratch/review files,
personal settings/shared state, terminal contents, credentials or personal absolute filesystem
paths were found in the archive. Static exact allowlisting, negative privacy/provider tests,
import-graph checks and text scans provide complementary protection; no private data was copied.

## Files changed in this preparation

- Packaging metadata and regression assertion: `scripts/package-release.py`, `tests/public-packaging.test.mjs` (RC.5 default name, four explicit public documents and exact 203-file gate).
- Public release/installation/license documentation: `README.md`, `RECIPE.md`, `CHANGELOG.md`, `docs/RELEASE-NOTES-v0.1.0-rc.5.md`, `ASSET_LICENSES.md`, `THIRD_PARTY_NOTICES.md`.
- Character authoring references: `docs/CHARACTER-CONTRIBUTION.md`, `.agents/skills/pixel-mine-character-creator/references/technical-contract.md`, `.agents/skills/pixel-mine-character-creator/references/interaction-contract.md` (optional Working artwork, own-character fallback, stable profiles and current gestures).
- Current status and historical-evidence clarification: `docs/PROJECT-STATUS.md`, `docs/ROADMAP.md`, `docs/phase-23/PLAN.md`, `docs/phase-23/CAPABILITIES.md`, `docs/phase-23/ACCEPTANCE-23J1.md`, `docs/phase-23/HANDOFF.md`, this report. Old test histories remain labeled historical, rather than being rewritten as current results.

The actual Downloads directory is the unredirected `$HOME/Downloads`. No original Task 23K
prompt/common-contract/acceptance-matrix files were found there, the repository QA tree or
the previous-agent directories searched. The owner's complete Task 23K.1 specification is
the controlling contract; the original pack is not claimed to have been read. Existing Phase
23 plan, handoff, zoom, seam, appearance, installation and RC.4 release conventions were read.

## Validation, classified separately

| Gate | Result | Evidence |
|---|---|---|
| Complete Node unit/controller/privacy suite | **PASS — 536/536**, no failures/skips | `scratch/phase23/23k1-node-tests.log` |
| Python image detector | **PASS — 4/4** | `python -m unittest discover -s tests/e2e/windows -p test_background_seams.py -v` |
| Production JavaScript syntax | **PASS — 55/55** | `node --check` for each production module |
| Strict character validation | **PASS — 8/8**, zero errors/warnings | `python scripts/validate-character.py --all` |
| Source native mod checks | **PASS — 3/3** | `scratch/phase23/qa-23k1/source-*-check.txt` |
| Clean extracted-package native mod checks | **PASS — 3/3** | `scratch/phase23/qa-23k1/extracted-*-check.txt`; generated SDK files are outside the ZIP |
| Approved PNGs, licenses and frame contracts | **PASS — 114/114** recorded SHA-256 values; all 92 RC.4 PNGs byte-identical; 8 interaction atlases/160 cells and 8 Working atlases/32 frames | `scratch/phase23/qa-23k1/release-verification.json`; catalog license/status rows and RGBA dimensions checked |
| Deterministic panorama | **PASS** | `python scripts/build-island-panorama.py --verify`; `9FE042BA772F9893341916A430F9649187A8228969919D1A3DCC429652B5F9F9` |
| Official packaging/privacy/dependencies | **PASS** | Deterministic independent builds, exact manifest, extracted hashes, public gate, import graph and privacy scans; sixteen native theme JSONs and five periodic timers preserved |
| Focused native desktop/interaction smoke | **PASS, native command/harness/OS-message evidence** | 20 captures (4 Cards, 16 World), 12 assertions, no host errors, no detected seams; application 100→70→120→100%, Fit/25% camera plus 50% preservation/reset, pickup/release at 70/120%, normal-wheel isolation and Space switch; narrow/tall/short views |
| Unmodified extracted runtime render smoke | **PASS, native commands** | Four World captures at application 70/120/150/100%, camera 25%, zero host errors; no crew/controller/telemetry injection and packaged JS byte identity verified |
| Physical device acceptance | **OWNER PASSED, prior accepted manual evidence** | Owner's Task 23K.1 authorization; no personal input automated or new physical acceptance claimed |
| Legacy E2E-B2/B3/C1 | **FLAKY / limited historical evidence** | Coordinate/timing/stochastic reliability limits retained; deterministic native two-passenger lifecycle passes, natural simultaneous personal boarding unobserved |
| Full nine-level automated zoom matrix at DPI 150% | **OUTSTANDING** | Full 108-capture matrix is at DPI 100%; new focused smoke is measured at DPI 150%, not a substitute for all widths/levels |
| Genuine Windows desktop transparency/blur, terminal-pane Ctrl-wheel | **BLOCKED UPSTREAM; OWNER ACCEPTED LIMITATIONS** | Guarded controls/opaque restoration retained, native keyboard zoom supported; sanitized drafts under `docs/upstream/` unchanged and not submitted |

Focused native evidence paths:

- `scratch/phase23/qa-23k1/native/measurements.json`, `interaction-results.json`, `shots/`, `native-zoom-demo.gif`.
- `scratch/phase23/qa-23k1/native-unmodified/results.json`, `world-app0.7.png`, `world-app1.2.png`, `world-app1.5.png`, `world-app1.png`.
- New captures report actual `GetDpiForWindow` scale **1.5**, logical/window/physical geometry, zoom and native error arrays. The command-driven renders and synthetic fixture setup are not physical Ctrl-wheel acceptance. Representative Cards/World screenshots were visually inspected; renderer state alone was not used to certify coverage.
- Prior evidence reused: `qa-23l41/after/measurements.json` (108 captures/zero seams at DPI 100%) and `qa-23l6/native/verification.json` with `before.png`, `after.png`, `after-remount.png`, `light-appearance-verified.png` (actual opaque cleanup, preference preservation and already-opaque no-op). Earlier invalid Light attempts are not reused. Native runtime/art byte identity makes these applicable; no historical full suite is relabeled as newly passing.

The first unmodified-smoke bookkeeping guard included host-auto-installed bundled mods that
are not archive members. It was narrowed to the exact packaged JS files and rerun successfully;
this was a QA assertion scope error, not a runtime feature change or release regression.

Read-only personal inspection verifies the ten consolidated files against the approved
packaged bytes, including the three 23L.7 replacements, and the preserved private provider
gate (`PUBLIC_RELEASE_BUILD = false`). No live native API/input or checker was used against
the personal home. Herdr CLI reports **0.1.19**; update-available banners in isolated captures
do not indicate a host update. No confirmed release-blocking runtime regression was found.

## Host and remaining limitations

Windows Herdr Desktop **0.1.19** is the final validated host and the conservative supported
minimum for RC.5. Native settings/zoom and window-pointer/layout behavior were tested there;
API introduction versions are not established, so no lower functional minimum is claimed.
Historical 0.1.18 observations are not final-package certification; 0.1.20/newer, macOS and
Linux remain unverified. No supported-host transparency rendering claim is added.

The release notes retain swimmer pickup sensitivity at the extreme bottom viewport edge,
flaky legacy scenarios, unobserved natural simultaneous personal ferry boarding, incomplete
full DPI 150% matrix, metadata freshness and unverified remote-navigation limitations.
Upstream issue drafts remain local/sanitized. No CPU/RAM/FPS improvement is claimed.

## Proposed Task 23K.2 publication procedure — NOT EXECUTED

Conventions follow RC.4: annotated version tag, prerelease title/body, official ZIP plus manifest
and checksum, existing Gallery repository URL. There is no automatic release workflow; the
existing `.github/workflows/ci.yml` validates changes on `main` and PRs. Keep its pinned actions.

After **separate explicit Task 23K.2 authorization**, first check that the owner-approved
preparation commit/tree, clean status and the three local artifacts still match this report.
Do not proceed if remote `main` advanced incompatibly, the version exists, CI fails or hashes drift.
Prefer fast-forward-only integration preserving all Phase 23 checkpoints; never force-push.
If fast-forward is unavailable, stop for a reviewed integration decision rather than automatically
squashing, rebasing or creating an unreviewed merge.

Proposed PowerShell commands (review all native command exit codes; none have run here):

```powershell
$rc5Commit = (git rev-parse feat/interactive-character-environment).Trim()
$zip = 'dist/pixel-mine-v0.1.0-rc.5.zip'
$expected = '83897C06394E8F33BEC985825BA0C022EB29F3EFF80817EAE7D4A0F361C90871'
if ((Get-FileHash -Algorithm SHA256 $zip).Hash -ne $expected) { throw 'Candidate hash drift' }
if (git status --porcelain) { throw 'Working tree is not clean' }
git fetch origin
if ($LASTEXITCODE -ne 0) { throw 'Fetch failed' }
if (git tag --list v0.1.0-rc.5) { throw 'Local RC.5 tag already exists' }
$remoteTag = git ls-remote --tags origin refs/tags/v0.1.0-rc.5
if ($LASTEXITCODE -ne 0 -or $remoteTag) { throw 'Remote tag check failed or RC.5 already exists' }
# Inspect refreshed main and confirm the owner-approved preparation commit before continuing.
git switch main
if ($LASTEXITCODE -ne 0) { throw 'Main checkout failed' }
git pull --ff-only origin main
if ($LASTEXITCODE -ne 0) { throw 'Main fast-forward failed' }
git merge --ff-only $rc5Commit
if ($LASTEXITCODE -ne 0) { throw 'Reviewed fast-forward integration required' }
# Rebuild independently with the official packager and compare with the approved ZIP SHA.
python scripts/package-release.py --profile public --output-dir scratch/phase23/23k2-verify
if ($LASTEXITCODE -ne 0) { throw 'Public packaging failed' }
if ((Get-FileHash -Algorithm SHA256 'scratch/phase23/23k2-verify/pixel-mine-v0.1.0-rc.5.zip').Hash -ne $expected) { throw 'Rebuild differs' }
git push origin main
if ($LASTEXITCODE -ne 0) { throw 'Main push failed' }
$runId = gh run list --workflow ci.yml --branch main --commit $rc5Commit --limit 1 --json databaseId --jq '.[0].databaseId'
if (-not $runId) { throw 'Wait for the matching CI run before proceeding' }
gh run watch $runId --exit-status
if ($LASTEXITCODE -ne 0) { throw 'CI did not pass' }
git tag -a v0.1.0-rc.5 $rc5Commit -m 'Pixel Mine v0.1.0-rc.5 — World Experience'
if ($LASTEXITCODE -ne 0) { throw 'Tag creation failed' }
git push origin v0.1.0-rc.5
if ($LASTEXITCODE -ne 0) { throw 'Tag push failed' }
gh release create v0.1.0-rc.5 --repo darkness184/pixel-mine --verify-tag --prerelease --target $rc5Commit --title 'Pixel Mine v0.1.0-rc.5 — World Experience' --notes-file docs/RELEASE-NOTES-v0.1.0-rc.5.md dist/pixel-mine-v0.1.0-rc.5.zip dist/pixel-mine-v0.1.0-rc.5.manifest.json dist/pixel-mine-v0.1.0-rc.5.sha256.txt
```

Post-publication checklist (also not executed): verify tag points to the approved preparation
commit, matching `main` CI is green, GitHub marks the release prerelease and exposes exactly
the three artifacts/title/notes, redownload and verify SHA/manifest and clean extraction,
validate a disposable install/provider gate, check README/install links and the existing
Gallery entry (`https://github.com/darkness184/pixel-mine/tree/main`). The same entry consumes
`RECIPE.md`, `preview.png`, layout/themes/mods; no new Gallery URL or automatic submission is
needed here. Check whether Gallery refresh is required after `main` updates and follow its
existing maintainer procedure separately. Existing media is retained; no social preview,
Gallery submission, upstream issue or remote release edit is performed by this task.

## Phase 24 handoff — baseline only

- Runtime commit: `bdcfabb0d8f6ddcfbd9af561d7ced675d0285769`; this local release preparation checkpoint changes only documentation/packaging metadata/tests.
- Official ZIP checksum/size above; 114 PNGs, 55 JS files, eight built-in characters, sixteen themes, five periodic timers, shared animation clock, continuous panorama, Working Aura and particles.
- Reuse `tests/e2e/windows/win32_driver.py`, `run_native_e2e.py`, `test_23l4_zoom_layout.py`, `background_seams.py`, four detector tests, strict digest validation and `scripts/build-island-panorama.py --verify`.
- Proposed measurements at **1, 8, 16 and 32 agents**: Current-Space Cards and World, inactive/active Space tree expansion and status updates, switching Spaces, camera zoom/pan/Follow, ferry/swimming, aura/effects on/off and reduced motion. Record host/DPI/window dimensions, visible/total agents, reproducible fixture seed, CPU, resident memory, frame timing/FPS, idle cost and lifecycle cleanup over bounded runs.
- Investigation targets: native snapshot-join/projection cost per Spaces render, dense labels/occlusion, panorama/flank draw count and clipping at fractional zoom, shared animation work, aura/particle rendering, native asset caching/memory and teardown after reload. Capacity/actor overflow behavior must be measured rather than changed implicitly.
- No benchmark, resource budget claim, dependency, new polling or optimization is implemented in Phase 23 release preparation.

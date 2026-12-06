# Task 24H.1 — RC.6 release preparation

Release title **Pixel Mine v0.1.0-rc.6 — Performance Refinement & Stability**.
Release type GitHub prerelease. Runtime is frozen at b2f3fbdd93cf683c4203247874d345d11ec4d7bb.
The [approved notes](../RELEASE-NOTES-v0.1.0-rc.6.md) are the proposed release body.

## Owner acceptance

| Item | Result |
| --- | --- |
| Cards and World appearance | PASS |
| Character click navigation | PASS |
| Character pickup and drag | PASS |
| Working animations, aura and labels | PASS |
| Space and view switching | PASS |
| Independent application and camera zoom | PASS |
| Minimized Pomodoro completion and exactly-once ore reward | PASS |
| Minimize and restore state preservation | PASS |
| 30-minute foreground endurance | WAIVED by owner |

Eight passing, one waived, zero failures. Physical acceptance used Desktop
0.1.20 and herdr-core 0.1.23. No sustained foreground endurance run was
performed. [Assessment](PERFORMANCE-FINAL-24F.md) · [Endurance](ENDURANCE-24E.md).

## Archive and verification

- `dist/pixel-mine-v0.1.0-rc.6.zip`, 204 files, 17,588,487 bytes.
- SHA-256 `92290790081D18FEA85ED6964691D647F01F88628BF296DCF9273BE1C7F53A34`.
- Adjacent `.manifest.json` and `.sha256.txt` use the same release base name.
- Compared with the approved 203-file archive, added RC.6 release notes
  and updated README (release links and compatibility), RECIPE (archive and
  host guidance), CHANGELOG (release entry) and THIRD_PARTY_NOTICES (tested
  host). No removals. All 199 other entries are byte-identical.
- Same-toolchain deterministic double build and separate rebuild matched.
  Clean extraction matched the per-entry manifest. The public build flag,
  licensing, packaging allowlist and privacy checks passed. No marketing,
  benchmark or private QA files were added to the archive.
- 545 Node, four detector and 20 benchmark tests passed. All 55 production
  JS syntax checks, eight strict character checks, three source and three
  extracted native mod checks, panorama and 114 artwork checks passed.
  Sixteen themes and five timer sites remain verified.
- The exact RC.5 runtime delta is world-ui-layout.js, world-motion-2d.js,
  scene.js and main.js under mods/pixel-mine. The release preparation adds
  no runtime changes. Rejected architecture, Card and visibility
  prototypes remain absent from production. Upstream drafts are preserved.
- Public main was read-only verified at 7491fe03a85f661696d1355b7e7429655bc9a4c5,
  with the approved marketing history. No RC.6 tag or release was found.
  RC.5 tag and approved local archive checksum are unchanged.

## Proposed Task 24H.2 publication commands

Run only after separate owner authorization. Substitute the exact approved
24H.1 checkpoint. Require a clean tree, the correct repository, unchanged
remote main, no conflicting local or remote RC.6 tag or release, and the
approved ZIP hash before executing. RC.5 used fast-forward integration,
then CI, annotated tag and prerelease with all three assets. Stop on any
command failure or remote divergence.

```powershell
$commit = '<approved full 24H.1 checkpoint>'
$tag = 'v0.1.0-rc.6'
$title = 'Pixel Mine v0.1.0-rc.6 — Performance Refinement & Stability'
$hash = '92290790081D18FEA85ED6964691D647F01F88628BF296DCF9273BE1C7F53A34'
$base = "dist/pixel-mine-$tag"
git switch main
if ($LASTEXITCODE) { throw 'Main checkout failed' }
git pull --ff-only origin main
if ($LASTEXITCODE -or (git rev-parse HEAD) -ne '7491fe03a85f661696d1355b7e7429655bc9a4c5') { throw 'Unexpected main' }
git merge --ff-only $commit
if ($LASTEXITCODE -or (git rev-parse HEAD) -ne $commit) { throw 'Unexpected merge state' }
python scripts/package-release.py --profile public --output-dir scratch/phase24h2/rebuild
if ($LASTEXITCODE -or (Get-FileHash "scratch/phase24h2/rebuild/pixel-mine-$tag.zip").Hash -ne $hash -or (Get-FileHash "$base.zip").Hash -ne $hash) { throw 'Archive verification failed' }
git push origin main
if ($LASTEXITCODE) { throw 'Main push failed' }
$run = gh run list --repo darkness184/pixel-mine --workflow ci.yml --branch main --commit $commit --limit 1 --json databaseId --jq '.[0].databaseId'
if (-not $run) { throw 'Wait for the exact CI run before proceeding' }
gh run watch $run --repo darkness184/pixel-mine --exit-status
if ($LASTEXITCODE) { throw 'CI failed' }
git tag -a $tag $commit -m $title
if ($LASTEXITCODE) { throw 'Tag creation failed' }
git push origin $tag
if ($LASTEXITCODE) { throw 'Tag push failed' }
gh release create $tag --repo darkness184/pixel-mine --verify-tag --prerelease --target $commit --title $title --notes-file "docs/RELEASE-NOTES-$tag.md" "$base.zip" "$base.manifest.json" "$base.sha256.txt"
if ($LASTEXITCODE) { throw 'Publication failed' }
```

Verify public main and the peeled tag, matching successful CI, and GitHub
prerelease metadata and notes. Download all three assets and compare each
against the approved local files. Verify the downloadable ZIP hash and
manifest, including via the public download path. Observe the existing
Gallery listing without duplicates or metadata edits and report any lag.

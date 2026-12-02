# RC.5 personal upgrade plan (executed in Task 23J.2)

Execution and private backup/verification record: see the Task 23J.2 checkpoint in [HANDOFF.md](HANDOFF.md). The approved procedure below is retained.

Runtime implementation: `516af19e2f0a392a3a14e76d9e50d073ac75cfb6`.
Validated ZIP: `scratch/phase23/package-23j1/pixel-mine-v0.1.0-rc.5-candidate.zip`.
SHA-256: `6E07EBB28AF8B5B309459374F6EDEAFA94FA5F31826CC7B8313B4BEA3A11A110` (185 files).

The regular appHome was inspected read-only. Its changed existing runtime files match
published RC.4, except personal `mods/pixel-mine/provider-scope.js`. No layout or theme
replacement is required. Preserve that provider file byte-for-byte (`PUBLIC_RELEASE_BUILD = false`),
all quota/provider configuration and unrelated mods. Never copy private configuration into
this repository or the public ZIP. Read-only status observed three Spaces, six terminals,
and zero host errors; recheck identities/focus at installation time without changing them.

## Exact candidate file operations

29 runtime files: 19 additions and 10 replacements. No deletion. The provider-scope file
is deliberately excluded. See the local `personal-upgrade-inventory.json` for before/after
hashes and drift checks; it contains paths/checksums, not private source/configuration.

| Operation | Relative appHome path |
|---|---|
| replace | `mods/pixel-mine-effects/main.js` |
| add | `mods/pixel-mine/art/experimental/ferry-boat.png` |
| add | `mods/pixel-mine/art/experimental/main-dock-water-patch.png` |
| add | `mods/pixel-mine/art/experimental/quiet-hideout-island.png` |
| replace | `mods/pixel-mine/main.js` |
| replace | `mods/pixel-mine/scene.js` |
| add | `mods/pixel-mine/sprites/chibi/amber/interact.png` |
| add | `mods/pixel-mine/sprites/chibi/golden/interact.png` |
| add | `mods/pixel-mine/sprites/chibi/lavender/interact.png` |
| add | `mods/pixel-mine/sprites/chibi/luna-moon/interact.png` |
| add | `mods/pixel-mine/sprites/chibi/nao-star/interact.png` |
| add | `mods/pixel-mine/sprites/chibi/prism-hanfu/interact.png` |
| add | `mods/pixel-mine/sprites/chibi/sakura/interact.png` |
| add | `mods/pixel-mine/sprites/chibi/thunder/interact.png` |
| replace | `mods/pixel-mine/world-asset-digests.js` |
| replace | `mods/pixel-mine/world-background.js` |
| replace | `mods/pixel-mine/world-camera.js` |
| replace | `mods/pixel-mine/world-depth.js` |
| add | `mods/pixel-mine/world-ferry.js` |
| add | `mods/pixel-mine/world-interact-art.js` |
| replace | `mods/pixel-mine/world-motion-2d.js` |
| add | `mods/pixel-mine/world-personality.js` |
| add | `mods/pixel-mine/world-pickup.js` |
| add | `mods/pixel-mine/world-proximity.js` |
| add | `mods/pixel-mine/world-reactions.js` |
| replace | `mods/pixel-mine/world-stage.js` |
| add | `mods/pixel-mine/world-swim.js` |
| add | `mods/pixel-mine/world-terrain.js` |
| replace | `mods/pixel-mine/world-ui-layout.js` |

## Guarded installation sequence after approval

1. Reverify branch/runtime commit, ZIP SHA-256, manifest entries and current personal file
   hashes against the read-only inventory. Stop on any new overlap or native host error.
   Snapshot native Space/terminal/pane IDs and current focus outside the public checkout.
2. Create a timestamped backup outside the repository, for example using:

   ```powershell
   $backupRoot = Join-Path $env:USERPROFILE ("pixel-mine-backups/rc4-before-rc5-" + (Get-Date -Format yyyyMMdd-HHmmss))
   ```

   Back up every existing target file, personal provider-scope, layout, settings.json and
   shared.json plus any discovered private-provider files as private backup evidence only.
   Do not copy or modify a live core database. Leave the running core and sessions untouched.
   Write SHA-256 manifests, verify every backup copy against its source and record the 19
   originally absent paths. Store the exact backup path for the owner.
3. Extract the approved ZIP to staging outside appHome. Verify all manifest hashes and PNGs.
   Exclude provider-scope.js, user data and unrelated content. No full directory overwrite.
   Prepare `installed-files.json` with path, originalSHA256 (null for additions), installedSHA256.
   Copy the reviewed Rollback.ps1 template into the backup. Order rollback entries with old
   entrypoints/dependent modules first, then old dependencies, then newly added files.
4. Add new dependencies and approved PNGs first, replace dependent support modules next,
   and replace scene.js/main.js entrypoints last using sibling temporary files and atomic
   file replacement where available. Check per-file hashes immediately. Do not write settings,
   shared preferences, layout, themes, session data or personal provider-scope.
5. Use the existing native mod file watcher for hot reload. Its live source reload was
   observed with the QA-only control mod; do not force a desktop/core restart. If the main
   candidate does not reload cleanly, stop and seek approval rather than interrupt sessions.
6. Verify native status/errors, all three installed mod checks, exact terminal/Space IDs,
   current focus, private flag and provider files, all 103 PNG hashes and 16 themes. Confirm
   assignments/names/materials, Cards/World, camera, Pomodoro/effect preferences remain present.
   New missing personality profiles may initialize once in their own versioned namespace.
   Never treat retained Working/Blocked metadata as proof of foreground program lifecycle.

## Exact rollback invocation after the backup exists

```powershell
powershell -NoProfile -File "$backupRoot/Rollback.ps1" -BackupRoot "$backupRoot" -AppHome (Join-Path $env:USERPROFILE '.config/herdr-app')
```

The local template is `scratch/phase23/qa-23j1/Rollback.ps1`. It was tested against disposable
files only: checksum-verified restoration and removal of an exact matching newly added file.
It preflights all installed and backup hashes, checks paths stay inside their roots, refuses
concurrent changes, and never restores stale shared/settings/session data. After rollback,
check native status and all three mods. Preserve new personality keys unless a separately
reviewed migration reversal is necessary; RC.4 ignores them. No recursive deletion or core
restart. If a runtime file has drifted after installation, stop for a reviewed merge/restore.

## Owner manual checklist (23J.3)

- Real mouse proximity, shy/avoid/hide responses, single click vs second press held, drag,
  land/water drop, Escape, outside release and window blur.
- Swimming recovery, pickup in water, two seated passengers and both ferry directions,
  warning interruption and character visibility.
- Actual Configure personality controls, cycling location slots, Random/Reset, effects
  toggle, focus/Tab/Enter/Space and short-window scroll reachability.
- Space tree expand/sort/material/reorder, exact row-click pane navigation and Current-Space scope.
- Cards, World, camera pan/zoom/follow/locate, Pomodoro, personal provider integrations,
  Light/Dark/System and actual OS appearance transition.

No personal install, backup, hot reload or rollback was executed in Task 23J.1.

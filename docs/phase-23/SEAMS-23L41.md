# Task 23L.4.1 - Global zoom background seams

**23L.4.1 COMPLETE - GLOBAL ZOOM BACKGROUND SEAMS RESOLVED**

Starting checkpoint: `a3cc877e3479c8b981ab716c775356a44d41136f`, clean
`feat/interactive-character-environment`. Herdr Desktop remains 0.1.19.
Native Windows DPI 150% remains an explicit outstanding requirement; all new native
captures used the available 100% DPI display. No system display settings were changed.

## Confirmed cause and minimal fix

The repeated 512x1024 horizon textures were given widened image boxes for overlap:
at application zoom 120%, one affected box was 40x75 layout units instead of its
source ratio of 37.5x75. Herdr contain-fits image content inside that box, leaving
side margins. Those margins exposed the dark sky/ocean fill underneath. At fractional
application zoom the rasterization made these margins visible as one/two-pixel
vertical lines. The supplied PNG edges are fully opaque; the lines are not in the art.

A controlled isolated native ablation changed only the diagnostic image-box aspect
ratio and removed the lines, confirming the renderer/box mismatch. That diagnostic
height change was not used in production.

Only `mods/pixel-mine/world-background.js` changes at runtime:

- Derive each horizon tile width from its projected height and the source 512:1024 ratio.
- Preserve tile height and panorama anchors. Overlap the actual images by reducing the
  placement step by two layout units, rather than adding two units to image box width.
- Apply this consistently to repeated outer flanks and optional no-panorama fallback.

The approved panorama, scene.js, viewport dimensions, camera and pointer conversions,
Cards, HUD, controls, transparency guard and Restore Opaque remain unchanged from
23L.4. No PNG edits, new artwork, dependencies, timers, host updates or personal installs.

## Pixel verification and native matrix

- Native before reproduction: two dark seams at App 120% / Camera 25%, and four at
  App 150% / Camera 25%. Widths 1-2 physical pixels; sustained runs 67-91 pixels tall.
  At physical (65,370) in the 120% frame, the old pixel was the dark fill `(7,22,59)`;
  neighboring horizon pixels were around `(15,40,108)`. Exact matched samples are in
  `matched-pixel-comparison.json` in the owner-review bundle.
- The detector now scans the full visible World viewport width, not just the right edge.
  It requires a sustained narrow luminance trough against both neighbors, near the actual
  fill palette. It masks HUD, actors, the static panorama interior and Quiet Hideout
  artwork so legitimate scenery, labels, stars and waves are not called cracks. Panorama
  external edges remain under inspection. It checks repeated sky, horizon and ocean areas.
- It is a targeted detector for dark backdrop leaks, not a universal perceptual-quality
  classifier. Four Python tests cover 1/2-pixel cracks, anti-aliased cracks, legitimate
  waves/stars/wide fills, and foreground/HUD exclusion. Before captures are positive
  controls, not silently accepted by the new detector.
- After: **108 isolated native captures, zero detected internal seams, zero host errors**.
  App zoom 50/70/80/90/100/110/120/150/220%; sidebar layout widths 350/450/680;
  camera Fit/25/50/100%. Actual camera zoom, window/logical/physical dimensions,
  background rectangles, masks and pixel results are recorded for every capture.
- Matched before/after at 120% and 150% use identical measured viewport and camera
  projection. Synthetic characters may move between captures. Full original native
  frames, stage crops and nearest-neighbor magnifiers are retained. No capture pixels
  are painted over. The native after images and consolidated comparison were inspected.
- The matrix uses extracted public runtime files, native application zoom commands,
  harness camera setup and disposable cmd.exe pane-backed synthetic crew. Telemetry is
  injected only in disposable copies. These are native renders, not physical owner input
  acceptance. At extreme wide/large-zoom configurations, scans cover the visible image
  intersection; allocated canvas rectangles extending past the host window are recorded.

Evidence: `scratch/phase23/qa-23l41/`. Consolidated bundle:
`Task-23L41-owner-review.zip` there, with matched captures, contact sheet, pixel samples,
all native measurements, automated results, candidate manifest and prepared personal patch.
Original 23L.4 evidence/checkpoints are retained, including the now-known seam captures.

## Automated validation and package

- **531/531 Node tests**, preserving all 529 prior tests; two new focused tests first
  failed on the old widened boxes/insufficient repeated overlap and pass with the fix.
- **4/4 Python detector tests**; tracked Windows native suite compiles and passes the
  108-frame matrix, including its new internal-pixel seam assertion.
- **55/55 production JavaScript syntax checks**; **8/8 strict characters**;
  **6/6 source/extracted Herdr mod checks**.
- **114/114 PNGs unchanged** from `a3cc877`; **16 themes**, **5 periodic timers**.
- Official strict public package: **199 files**, deterministic double build and extracted
  checksum verification pass. Public source/extracted provider flags remain true.
- Package: `scratch/phase23/package-23l41/pixel-mine-v0.1.0-rc.5-23l41.zip`
- SHA-256: `11655A0387AC48ACB09FB4C586B181976EF8B9DBE1211596055B9A58562E8A7E`

## Consolidated personal installation preparation (not executed)

Read-only comparison with the currently installed personal runtime produces **0 additions
and 10 JavaScript replacements** for 23L.3 + 23L.4 + 23L.4.1, in dependency order:

1. mods/pixel-mine/desktop-controls.js
2. mods/pixel-mine/world-background.js
3. mods/pixel-mine/world-camera.js
4. mods/pixel-mine/world-stage.js
5. mods/pixel-mine/world-ui-layout.js
6. mods/pixel-mine/scene.js
7. mods/pixel-mine/tabs-bar.js
8. mods/pixel-mine/main.js
9. mods/pixel-mine-spaces/main.js
10. mods/pixel-mine-effects/main.js

`personal-patch/manifest.json` records each installed and candidate SHA-256 and byte count.
The type-only effects gpui-kit.d.ts difference is excluded from the minimal runtime patch.
Personal provider-scope.js remains byte-identical with PUBLIC_RELEASE_BUILD=false and is
excluded, along with settings, shared state, layouts, themes, sessions and all artwork.

After a separate installation authorization: verify the official ZIP and all payload hashes,
require all ten current installed hashes to match, and stop on drift or scope change. Create
an incremental private backup under `$HOME/pixel-mine-backups/23l41-<timestamp>` without
reusing any earlier backup. Back up every replacement to `original/<relative-path>`;
snapshot settings/shared/view/window/provider files and native Space/terminal/focus IDs.
Verify a complete backup checksum manifest before writing. Atomically replace sibling
staged files in manifest dependency order, verifying each write. Use existing native file
watching, with no Desktop/core/terminal restart. Post-check mods, host errors, asset hashes,
provider scope, themes, timers, preferences and native session identities. Roll back on failure.

Executable rollback is bundled and tested against ten disposable files; it validates all
original hashes, rejects later runtime edits, retains replaced candidate copies in the private
backup and restores in reverse dependency order. Do not restore stale live settings/shared/
session snapshots during ordinary runtime rollback.

```powershell
powershell -NoProfile -File "<extracted-patch>/Rollback.ps1" -BackupRoot "$HOME/pixel-mine-backups/23l41-<timestamp>" -AppHome "$HOME/.config/herdr-app"
```

No installation was performed. Current personal runtime hashes remain unchanged. The
23L.3 upstream issue drafts remain unchanged. Native 150% Windows DPI and physical
Ctrl-wheel/keyboard acceptance remain explicit limitations; they are not claimed passed.
Some native frames contain the host update-available banner; no update action was taken.

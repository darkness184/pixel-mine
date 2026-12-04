# Task 23L.4 - Global zoom responsive layout

Status: **INCOMPLETE - required native 150% Windows DPI verification is outstanding.**
The confirmed layout defects are fixed and verified at the available native 100% DPI.
No personal installation, restart, upstream binary patch, artwork change or publication occurred.
Starting checkpoint: `544734a2f5b1035d4801c4a4b0047853b6a921b5` on
`feat/interactive-character-environment`; Herdr Desktop remains 0.1.19.

## Confirmed causes

Herdr's installed host contract states that `on_size_change`, event positions and event
bounds are in window pixels. Layout dimensions, camera projection and scroll handles
use unzoomed layout pixels. Windows DPI is already removed from these host callbacks.

The old code assigned raw callback sizes directly to Cards and the World camera.
At application zoom 70%, the 395-unit sidebar produced a World host measurement of
266 x 472 window pixels. The old camera interpreted that as 266 x 472 layout units;
Herdr scaled the rendered output by 0.7 again. Background fills stopped early and
right/bottom HUD positions were inset. At 120%, a 458 x 314 callback caused the opposite
error. This reproduces the owner's rectangular uncovered region at camera zoom 25%.
Cards had the same double application of zoom and selected columns from the wrong units.

A second confirmed defect affected large application zoom/short viewports: measured
heights below 120 layout units were discarded in favor of the 470-unit fallback.
At application zoom 220%, a valid 163-window-pixel host is about 74 layout units tall.
The stage/camera also clamped it to 120. This put bottom controls outside the viewport.

No stale asset resolution or duplicated panorama texture was found. Existing background
rectangles correctly cover their supplied camera dimensions; fixing the dimensions fixes
coverage without editing world-background.js or any approved PNG. Layout JSON is unchanged.

## Implementation

- `desktop-controls.js`: pure, guarded window-to-layout size and pointer-event conversion;
  no Windows DPI division and no wheel-delta modification.
- `main.js`: normalize raw stage/Card measurements at use time using live native
  `settings().zoom`; normalize actor, stage, window-drag and wheel-anchor pointer coordinates
  exactly once before World controllers. Preserve raw callback precision and accept short
  positive sizes. Existing Ctrl-wheel consumption/propagation behavior remains unchanged.
- `world-ui-layout.js`: honor positive measured heights; round normalized subpixel sizes;
  use 28-unit controls/4-unit insets below 88-unit stage height, retaining the existing
  32-unit controls/8-unit insets elsewhere.
- `world-stage.js`, `world-camera.js`: preserve actual positive viewport dimensions instead
  of imposing a 120-unit viewport. Camera zoom/center and canonical actor positions remain
  under the existing controllers. Resize does not call Fit.
- `scene.js`: render short-viewport HUD controls using the same bounds used for layout
  and interaction exclusion. Panorama, sprites, navigation and effects are unchanged.
- Tests: `tests/phase23l4-zoom-layout.test.mjs` and
  `tests/e2e/windows/test_23l4_zoom_layout.py`.

## Validation and native evidence

- 529/529 Node tests pass (525 baseline plus four focused regression tests, exercised
  red before fixes). 55/55 production syntax checks; eight strict character validations.
- Six source/extracted native mod checks pass. 114/114 PNGs are byte-identical to the
  starting checkpoint; sixteen themes and five periodic timers remain. No new dependencies.
- Strict official public package: 199 files; deterministic double build and extracted
  checksums pass; public source and extracted provider flag both true.
- Archive: `scratch/phase23/package-23l4/pixel-mine-v0.1.0-rc.5-23l4.zip`
- SHA-256: `420A9EA0B10C090AD5ED897E4509B75E5FA0D0C8034E21313432A3E608EAC846`
- Isolated native command-driven matrix: application zoom 50/70/80/90/100/110/120/150/220%,
  sidebar layout widths 350/450/680, World Fit/25/50/100%. Additional 395-unit sequence
  100 -> 70 -> 120 -> 100, narrow/tall and short windows, native reset, Cards/World switches
  and native Space selection. All observed DPI values were **1.0**, not 1.5.
- 143 accepted matrix captures, including 116 World captures: projected dimensions match
  callbacks after conversion; requested numeric camera zoom matches native observed camera.
  Rendered right-edge scans find zero large blank chrome rectangles. Representative
  native images were visually inspected, including 70%/25% and 220%/25%. Background layer,
  panorama, HUD, logical/window/physical dimensions are recorded per capture.
- Three initial 450px/70% captures showed a native **Interrupted** render banner while
  status.errors was empty. They are explicitly invalidated, not counted as successful
  World renders. Fresh lighter-instrumentation captures replace them. The tracked suite
  now checks rendered pixels as well as controller measurements. This is not evidence
  that an empty native error array alone proves rendering success.
- Five additional unmodified extracted-package World renders (100 -> 70 -> 120 -> 220 ->
  100, camera 25%) passed native render inspection with no host errors. Synthetic character
  matrix runs use disposable cmd.exe panes plus test-only crew/control/telemetry injection.
- Targeted Win32 mouse messages verified production sprite pickup and release at 70% and
  120%, unmodified wheel preserving global zoom, and native Space selection after zoom.
  A preliminary dense fixture hit a neighboring overlapping actor; it is not claimed as
  exact-target acceptance. The repeat uses one unambiguous synthetic actor and passes.
  The tracked final test rerun passes its native render and interaction assertions.
- These are native commands, native renders, harness setup and OS-generated messages;
  **physical Ctrl-wheel/keyboard acceptance is not claimed**. Native zoom reset preserves
  the 50% World camera zoom. Unit tests retain Ctrl-wheel single-consumption coverage.

Evidence root: `scratch/phase23/qa-23l4/`. One consolidated owner-review ZIP contains
Cards/World contact sheets, matched before/after images, narrow/tall/short captures,
pickup captures, zoom GIF, measurements, test results and the prepared personal patch.
Raw captures and failed/superseded test evidence remain preserved outside that ZIP.

## Consolidated 23L.3 + 23L.4 personal patch (not installed)

Read-only comparison against the currently installed personal runtime produces **0 additions,
9 JavaScript replacements**, listed in patch manifest dependency order:

1. mods/pixel-mine/desktop-controls.js
2. mods/pixel-mine/world-camera.js
3. mods/pixel-mine/world-stage.js
4. mods/pixel-mine/world-ui-layout.js
5. mods/pixel-mine/scene.js
6. mods/pixel-mine/tabs-bar.js
7. mods/pixel-mine/main.js
8. mods/pixel-mine-spaces/main.js
9. mods/pixel-mine-effects/main.js

The type-only `mods/pixel-mine-effects/gpui-kit.d.ts` differs in the full public package;
it is intentionally excluded from the minimal runtime patch. Personal provider-scope.js
remains byte-identical with PUBLIC_RELEASE_BUILD=false and is excluded. No layout, theme,
PNG, settings, shared state, material/character preference or session file is replaced.
The accepted transparency guard, Restore Opaque and upstream issue drafts are retained.

Before any separately authorized installation: verify candidate and payload checksums,
require all installed hashes to match the patch's baseline, create a new timestamped private
backup of all nine originals and settings/shared/view/window/provider snapshots, record
native Spaces/terminal/focus IDs, verify the backup manifest, then atomically replace files
in manifest dependency order. Use native file watching; no Desktop/core/terminal restart.
Stop on changed scope or fingerprint drift. Post-check mods, PNGs, themes, timer count,
provider boundaries and saved preferences/session identities. Never restore stale live
settings/shared/session snapshots as part of routine rollback.

The patch includes `INSTALLATION-PLAN.md`, manifest and executable `Rollback.ps1`.
Rollback was executed successfully against nine disposable fixture files and verified
against the old fingerprints. It prevalidates all backups and refuses later runtime edits.
It retains replaced candidate copies privately and restores runtime files in reverse order.

Prepared rollback command (backup directory is created only during a future approved install):

```powershell
powershell -NoProfile -File "<extracted-patch>/Rollback.ps1" -BackupRoot "$HOME/pixel-mine-backups/23l4-<timestamp>" -AppHome "$HOME/.config/herdr-app"
```

## Remaining requirements

- A native 150% Windows DPI display/session is unavailable in this environment. No global
  Windows display settings were changed to obtain it. The requested 150% native matrix
  remains outstanding; unit coordinate checks are not a substitute.
- Owner physical Ctrl-wheel, Ctrl+0, keyboard/HUD/pointer feel remain manual acceptance.
  Native commands verify the zoom layout behavior; they do not verify the physical gesture.
- Some large-zoom screenshots include Herdr's own update-available banner over the footer.
  No update button was used and Herdr versions were not changed. This overlay is identified
  as host UI, not treated as a Pixel Mine uncovered region or a passed footer acceptance.
- No personal installation is authorized by this task. Keep the combined patch pending.

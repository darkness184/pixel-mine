# Task 23L.6 - Final appearance cleanup

**23L.6 COMPLETE - APPEARANCE CLEANUP READY FOR FINAL INSTALLATION**

Started clean at documentation checkpoint `123ea7b95e1f452365afc5150c61fead65f870a2`,
with personal runtime `e1054c8` on `feat/interactive-character-environment`.
No personal files were changed; no existing Herdr process was restarted or updated.

## Investigation and confirmed causes

Read-only inspection found the installed personal layout still had legacy alpha
backgrounds, `window_blur: true`, and `terminal_opacity: 0`; its saved appearance
profile remained enabled at 70% with blur enabled. No personal Restore action was invoked.

An isolated personal-like fixture demonstrated that the existing main-host restoration
method can apply `layout.set` and persist opaque fields. A native command failure on
that path was **not** reproduced. The confirmed expectation/feedback defect was that
the popup always displayed the saved opacity presets, disabled blur controls and Restore
Opaque button even after the actual layout was opaque. On this unsupported Windows host,
the desktop was already backed by an opaque canvas, so no newly transparent/blurred desktop
was ever available; the unchanged popup made cleanup look ineffective.

Additional confirmed code defects: the no-live-host fallback claimed success while
changing only the saved preference, repeated restores wrote preferences unnecessarily,
partial terminal opacity was not restored, and custom translucent colors were replaced
with theme defaults. The popup also passed a captured host context rather than its current
input-event context, potentially throwing after a submitted command. That stale-context
case is covered by a focused test; it is not claimed as a reproduced personal failure.

## Minimal runtime patch

Only three existing files change:

- `mods/pixel-mine/desktop-controls.js`: palette-aware opaque cleanup restores numeric
  terminal opacity below 1, removes enabled blur, and preserves custom RGB when removing
  alpha. Theme-derived alpha backgrounds return to semantic tokens only when matching
  the active palette. Explicit opaque `#RRGGBBFF` and false blur are already-opaque no-ops.
  Themes, custom solid colors, color overrides and unrelated layout fields stay intact.
- `mods/pixel-mine/main.js`: expose restoration state from the actual current layout;
  unsupported restoration cleans that layout only and retains the **entire** saved
  appearance profile for a future supported host. Already-opaque restoration emits no
  layout command or preference write. Other layouts/unavailable owners are not reported
  as successfully restored.
- `mods/pixel-mine-effects/main.js`: unsupported Windows has one concise upstream note
  and actual layout status. Disabled presets, opacity controls and blur controls are hidden.
  Restore Opaque appears only while cleanup is needed; afterward the popup shows
  **Layout is already opaque.** Current event context and actual host return value are used.

No success confirmation is inferred merely from submitting a native command: the button
remains until the actual layout no longer needs cleanup. The full supported-host
transparency/opacity/blur controls and reset implementation remain, with focused tests
for the explicit supported capability flag. Existing zoom, header, World, gesture and
character code is unchanged apart from the appearance methods in their existing files.

Legacy RGBA has no original-color provenance. When it does not match the current theme,
cleanup conservatively preserves its observed RGB rather than guessing an earlier color.
It cannot reconstruct custom colors overwritten by an older application of transparency.

## Validation

- **536/536 Node tests**: all 531 baseline cases retained plus five focused regressions.
  Existing guard assertions were updated from visible-disabled controls/forced preference
  disablement to the newly requested hidden controls/full saved-profile preservation.
  Active-palette fixtures distinguish generated theme colors from custom colors.
- **4/4 Python seam-detector tests**, **55/55** production syntax checks,
  **8/8** strict characters, **6/6** source/extracted native mod checks.
- **114/114 PNGs unchanged** from `e1054c8`; **16 themes**, **5 periodic timers** unchanged.
  No dependencies, artwork, provider configuration or licensing changes.
- Official strict public package: **199 files**, deterministic double build and extracted
  checksum verification pass; source and package PUBLIC_RELEASE_BUILD remain true.
- Archive: `scratch/phase23/package-23l6/pixel-mine-v0.1.0-rc.5-23l6.zip`
- SHA-256: `EA2C28B9E7ED6D9A22638AD230A7F3B4BF3BEA898972546588E420A7E5298616`

## Isolated native evidence

Extracted package, disposable profile/core pipe and cmd.exe session; no AI processes or
personal integration data. Native Windows DPI was 150%. A targeted OS mouse-message click
on the actual Restore Opaque button cleaned a legacy layout with partial terminal opacity,
custom RGBA colors, explicit opaque colors, paired themes and unrelated preferences.

The persisted layout had opacity 1, no enabled blur, semantic canvas where appropriate,
custom RGB preserved, and the same theme/unrelated values. The saved enabled/opacity/blur
and extra future-profile field were unchanged. The actual popup changed from cleanup
needed to already opaque and removed the button.

Two subsequent harness calls to the actual already-opaque host method left layout file
bytes **and mtime unchanged**. Layout remount retained the cleanup and saved preferences;
no process restart was performed. Native Dark and Light popup captures were inspected.
The valid Light fixture uses native paired Light/Dark theme slots plus explicit Light
appearance; preliminary scalar-theme probes remained Dark and are not counted as Light.

Evidence: `scratch/phase23/qa-23l6/native/` (`before.png`, `after.png`,
`after-remount.png`, `light-appearance-verified.png`, fixture state JSON and verification).
Consolidated review and pending patch: `scratch/phase23/qa-23l6/Task-23L6-owner-review.zip`.
This is native command/OS-message/harness evidence, not owner physical-device acceptance.
Unsupported Windows desktop transparency/blur remain an upstream limitation. Supported
native transparency rendering is not newly claimed; the full implementation is retained.

## Installation and rollback plan - not executed

The prepared patch is **3 replacements, 0 additions/deletions**, in dependency order:
`desktop-controls.js`, `pixel-mine/main.js`, `pixel-mine-effects/main.js`.
The pending manifest records exact current installed e1054c8 and candidate hashes.
Personal code/layout/settings/shared/provider hashes inspected during this task remain
unchanged. The prior installed 23L.5 backup and all historical checkpoints remain intact.

After separate authorization: verify official ZIP/payload/current installed hashes and stop
on drift. Create a new timestamped persistent backup with adjacent `manifest.json` and
`Rollback.ps1`, three originals, current layout/settings/shared/provider snapshots, native
session/focus records, original inventory and all three generated SDK declaration originals.
Verify its checksum manifest before writing. Install atomically in dependency order via
native file watching; no Desktop/core/terminal restart. Preserve generated declarations
when native checks refresh them. Verify final scope, native checks, preferences, artwork,
themes, timers and active sessions. Never copy the public provider-scope.js into personal runtime.

Installation must **not** invoke Restore Opaque or migrate appearance automatically.
The owner explicitly chooses the cleanup action afterward. The pending rollback script
passes a disposable three-file restoration test and requires its manifest/originals/
SDK inventory together in the persistent backup:

```powershell
powershell -NoProfile -File "<persistent-backup>/Rollback.ps1" -BackupRoot "<persistent-backup>" -AppHome "$HOME/.config/herdr-app"
```

Runtime rollback restores approved e1054c8 code, not stale layout or preference snapshots.
For a separate later rollback of the owner-triggered appearance action, review the saved
pre-action layout and restore only affected appearance fields after approval, preserving
unrelated subsequent customizations. No personal installation or publication was performed.

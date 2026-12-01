# Phase 23 — Handoff & Checkpoint Log

## Current State

- **Active Branch:** `feat/interactive-character-environment` (branched from published `v0.1.0-rc.4` at `2548eebdaa7ab5316be4497728c32cdaf8bd85bd`)
- **Previous Checkpoints:**
  - `2548eebdaa7ab5316be4497728c32cdaf8bd85bd` — Published `v0.1.0-rc.4` (`d48d7e8b61e6d5812ffc39d150a84494a3957380` runtime ancestor)
  - `de462edccefa518ea71f4636da95df08ee3e69c9` — Task `23A` Native Capability & Architecture Discovery
  - `56ae6e2d1c9865ad81fd12e8ba6cb702c1633980` — Task `23B` Personality & Shared Reaction Foundation
  - `1a6bb95324c2b1f9bd2544cc45e689476a62765b` — Task `23C` Context-Aware Mouse Proximity Interaction
  - `29d913c0b484f12ca57da4395e30e4b36444244b` — Task `23D` Double-Click & Hold Pickup, Struggle, Drag & Safe Land Drop
  - `6fd884da11c53f8f278c0c6eac5ff2d66fc7581e` — Task `23E.1` Initial World Expansion Brief
  - `af87ccf0b4094ef4d10a84ec0b35727a7a55f469` — Task `23E.1` Revised Lower-Ocean World Placement & Candidate Manifest Review
  - `adbb7f24a82fd0df0223ce7d85e7de8348e414bc` — Task `23E.2` Approved World Expansion & Terrain Integration
- **Completed Task:** `23E.3` — Fix Ocean Seams & Complete Native Visual Acceptance
- **Status:** **23E.3 COMPLETE — WORLD RENDERING READY FOR OWNER ACCEPTANCE**
- **Next Task:** Owner reviews `23E.3` unobstructed native screenshots & before/after ocean seam comparison → proceed to Task `23F` (Water Drop, Swimming & Climb-Out) when authorized.

---

## Root Cause & Fixes (`23E.3`)

1. **Horizontal Ocean Seam Eliminated (`mods/pixel-mine/world-background.js`, `mods/pixel-mine/scene.js`):**
   - Pixel inspection proved `ocean.png` (`1536×1024`) is a single-pass vertical gradient from `(13, 43, 108)` (`#0d2b6c`, matching `sakura-island-v3.png` and `horizon.png` bottom edges within `0.5/255` RGB) down to `(7, 22, 59)` (`#07163b`, exact 1:1 RGB match with `OCEAN_DEEP_FILL`).
   - Vertically tiling `ocean.png` a second row (`rowIdx = 1..3`) slammed its bright shimmering top directly against Row 0's dark deep-navy bottom at `y = 2048`, creating the prominent horizontal band near the bottom of the World viewport.
   - Restricted `world-background.js` to **at most one vertical row** of `ocean.png` (`y = 1024..2048`, tiled horizontally across navigable ocean and flanks), letting `OCEAN_DEEP_FILL` (`#07163b`) seamlessly extend infinitely below `y = 2048`. Removed the redundant `#0D2B6D` strip overlays from `scene.js`.
2. **Async Expanded-Bounds Camera Restoration (`mods/pixel-mine/main.js`):**
   - `prepareExpandedWorldAssets()` now re-applies `restoreCameraSnapshot` right after `setWorldBounds(1536, 1568)` completes, ensuring saved Quiet Hideout viewports (`centerY > 1024`) restore accurately instead of clamping to `1024` during the initial pre-load frame.
3. **Window-Space Drag Projection (`mods/pixel-mine/world-pickup.js`, `mods/pixel-mine/main.js`):**
   - `WorldPickupController.onWindowMouseMove` now prefers window-space `event.position` deltas (shared identically by `on_mouse_down` and `on_window_mouse_move` in Herdr `0.1.18`), avoiding child-div vs stage-canvas `local_position` frame mismatches, and `main.js` refreshes `this._cx` on live pointer callbacks.

---

## Verification Evidence (`23E.3`)

- `node --test tests/*.test.mjs`: **481 / 481 PASS** (`477` baseline + `4` new regression tests in `tests/phase23e3-ocean-seams.test.mjs`; `0` failed, `0` skipped)
- `node --check mods/**/*.js`: **49 / 49 PASS**
- `python scripts/validate-character.py --all`: **8 / 8 OK** (`0` errors, `0` warnings)
- `herdr-app check` (source + extracted candidate package): **6 / 6 PASS**
- Strict deterministic public candidate package (`scratch/phase23/package/pixel-mine-v0.1.0-rc.5-candidate.zip`): **174 files**, `deterministicDoubleBuildMatch: true`, `extractedVerificationMatch: true`, SHA-256 `E002AEA448DC4DBA64DD4529A317FB7B40F4846A0078EF2FD4747D54629B0F75`
- Runtime Artwork Integrity: **95 / 95** PNGs intact (`92` original `v0.1.0-rc.4` + `3` approved `23E.2` PNGs, zero pixel edits)
- Theme Variants: **16 / 16** | Periodic Timers (`cx.timer.every`): **5 total (unchanged)** | `PUBLIC_RELEASE_BUILD = true`
- Isolated Native Herdr `0.1.18` QA (`scratch/phase23/qa-23e3/`):
  - Welcome overlay dismissed natively (`overlays: []`, `errors: []`)
  - Disposable Space `qa-sakura` with live agent character (`Thunder Kimono`)
  - **9 / 9 unique SHA-256** unobstructed screenshots under `scratch/phase23/qa-23e3/shots/`:
    - `fit-350px.png`, `fit-450px.png`, `fit-short-window.png`, `minimum-zoom.png`, `main-island-100pct.png`, `hideout-island-100pct.png`, `hideout-follow.png`, `hideout-safe-drop.png`, `terrain-debug-overlay.png`
  - Before/after ocean seam comparison: `scratch/phase23/qa-23e3/ocean-seam-before-after.png`

---

## Remaining Limitations & Deferred Scope

- Swimming, water splash, climb-out, and wet-state animations remain deferred to Task `23F`.
- Automatic ferry travel, embarkation, and boat movement remain deferred to Task `23G`.
- Personal Herdr runtime was never modified; all QA ran in isolated disposable directories and `HC_SOCKET` pipes.

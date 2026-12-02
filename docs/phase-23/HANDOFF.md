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
  - `35b57aa539cc19f745eec8aade152d354a2fcec9` — Task `23E.3` Ocean Seam Fix & Native Visual Acceptance
  - `18d8b50c6dd8d897a862bc3cc201d3dedb291ff7` — Task `23F` Swimming & Environment Interaction
  - `c536243bfab923890ed1853956c2aaea96c3f125` — Task `23G` Automatic Two-Way Boat Travel
  - `c3acdcd3fc774c0e3ff227b595b318a242812247` — Task `23H.1` Dedicated Interaction Animation Artwork Preparation
  - `846eb22c144458032a8070aa75644ce7624b270a` — Task `23H.2` Integrate Complete Character Interaction Artwork
- **Completed Task:** `23H.3` — Ferry Passenger Presentation Fix (propagated `aboard`/`swimming`/`held` flags in `WorldStageController`, refined ferry boat/seated passenger projection scales and cockpit separation, and fixed aboard Smart Label compaction)
- **Status:** **23H.3 COMPLETE — FERRY PASSENGER PRESENTATION READY FOR OWNER REVIEW**
- **Next Task:** Task `23I` (final Phase 23 polish, RC.5 readiness verification, and release prep — awaiting owner review of `23H.3` and explicit instruction).

---

## Ferry Presentation Root Causes & Fixes (`23H.3`)

- **Root Cause 1 (`world-stage.js`):** `WorldStageController.sync()` omitted `aboard`, `swimming`, and `held` when syncing from `WorldMotion2D.position(key)`. Consequently `pos.aboard` was always `undefined` in `scene.js`, causing aboard passengers to fall back to standing `atlas.png` frames at 100% scale, render ground shadows, and skip aboard label compaction. **Fix:** Propagated `held`, `swimming`, and `aboard` cleanly in `WorldStageController.sync()`.
- **Root Cause 2 (Boat-to-Sprite Scale & Seat Separation):** At 100% zoom (`cam.scale = 0.4375`, `spriteSize = 62 px`), unscaled `ferry-boat.png` (`128 × 128`) projected to `56 px` (smaller than a single `62 px` sprite) and `28`-unit seat spacing projected to `12.3 px`, causing the front passenger to obscure the rear passenger and bow lantern. **Fix (zero PNG pixel edits):** Added presentation-only `FERRY_BOAT_RENDER_SCALE = 1.55` (`87 px` boat at 100% zoom), `SEATED_FERRY_SPRITE_SCALE = 0.64` (`40 px` seated cell, `~22 px` visible width), widened `FERRY_PASSENGER_SLOTS` to 50 map units (`East: [(-16,-20), (-66,-24)]`, `West: [(+16,-20), (+66,-24)]` -> `~22 px` separation at 100% zoom), aligned `INTERACT_ANCHORS.seated[1]` (`118/128`) + ferry `bobY` + subtle `114/128` gunwale tuck.
- **Root Cause 3 (Aboard Smart Labels):** `layoutStageLabels()` treated `worker.active` as `fullRequired` even while aboard/swimming. **Fix:** Compacted normal `aboard`/`swimming` labels to `['compact', 'indicator']` even when their terminal tab is active, while strictly preserving full `Blocked`/`Error` warning badges and intentional hover inspection.
- **Root Cause 4 (QA GIF Right-Side Cropping):** Fixed `capture_23h3.py` sidebar crop width to scale with actual window DPI (`round(468 * dpi_s)` = `702 px`), capturing the full uncropped bidirectional voyage.

---

## Verification Evidence (`23H.3`)

- `node --test tests/*.test.mjs`: **495 / 495 PASS** (`0` failed, `0` skipped — includes new `23H.3` regression tests for `aboard` propagation, seated frame resolution, 100% zoom separation, and aboard Smart Label priority)
- `node --check mods/**/*.js`: **52 / 52 PASS**
- `python scripts/validate-character.py --all`: **8 / 8 OK** (`0` errors, `0` warnings)
- `herdr-app check` (3 source + 3 extracted package mods): **6 / 6 PASS**
- Strict Public Package (`pixel-mine-v0.1.0-rc.5-candidate.zip`): **185 files**, `12,268,464` bytes, SHA-256 `0D259914948B5984C0282412B9B131423BB3790D08A6E89CE0D32DDA26259592`, `deterministicDoubleBuildMatch: true`, `extractedVerificationMatch: true`
- Runtime Artwork Integrity: **103 / 103 PNGs** unchanged (`0` pixel edits)
- Theme Variants: **16 / 16** | Periodic Timers (`cx.timer.every`): **5 total (unchanged)** | `PUBLIC_RELEASE_BUILD = true`
- Isolated Native Herdr `0.1.18` Visual QA (`scratch/phase23/qa-23h3/`): visually inspected 100% zoom East (`sit_right`), Quiet Hideout arrival, West (`sit_left`), `Blocked` warning aboard, uncropped 28-frame bidirectional GIF (`ferry-journey-23h3.gif`, `702 × 1039`), and side-by-side before/after close-up (`comparison-before-after-23h3.png`), all with `errors: []`.

---

## Integrated Interaction Artwork & Runtime Summary (`23H.2`)

- **Approved Bundle Verified:** `pixel-mine-23h-all-characters.zip` (SHA-256 `F80C12D917DFB9E61EB60E469A1A89A7FB7C49247D52B88D13C2718318EDE1F2`), `MANIFEST.json` (SHA-256 `171C439B162233B9341EFB5D6AF928CC611580E89CB7A47455F3D406C1995ED9`), licensed under `Pixel Mine Artwork License`.
- **Runtime PNGs Integrated (byte-for-byte, zero pixel edits, `103` total runtime PNGs = `95` prior + `8` new):**
  - `mods/pixel-mine/sprites/chibi/thunder/interact.png` (`7EC903C7022C82F9C4DE2CA9C64DFD96D2870AB7531CE4A685984D1134604F4B`)
  - `mods/pixel-mine/sprites/chibi/golden/interact.png` (`EACCD5CAD04804FECDF57A2B583BCEAE390BEB9AA7083E24AEBC75D4330E4C09`)
  - `mods/pixel-mine/sprites/chibi/amber/interact.png` (`09DB52E5E4B233BB2222F3A0D4927F90CBBD4A367957C7B8CA9386CA2032CDAC`)
  - `mods/pixel-mine/sprites/chibi/lavender/interact.png` (`7D2AB47077FF03392028E40ACD5130D32CE54B110DEDD373968D6C286820931C`)
  - `mods/pixel-mine/sprites/chibi/sakura/interact.png` (`E5EFDACA9663F0633B7BA23F3B0B1DE01B19A1466B9BC8D74BE73BD574949E20`)
  - `mods/pixel-mine/sprites/chibi/nao-star/interact.png` (`2CA12D94DC01429D093E9BA2691E9A7B5C3F9D2390E0851C7250CE1DEA0DA16B`)
  - `mods/pixel-mine/sprites/chibi/luna-moon/interact.png` (`0A08D7D563EDBA9C0FF5D53A20A9A43DF246731616263FE04FD7D5ADFB31BB8F`)
  - `mods/pixel-mine/sprites/chibi/prism-hanfu/interact.png` (`F9372264B0187DF1F638926DD0086820BD9AD6FD45A4458D5BC583784520F006`)
- **Runtime & Presentation Highlights:**
  - `mods/pixel-mine/world-interact-art.js`: validates `512 × 640` RGBA8 PNG/CRC + shipped digest fallback (`loadInstalledInteractAssets`), resolves `held_struggle`, `shy_refuse`, `pout_refuse`, `swim_happy`, `swim_fearful`, `sit_right`, and `sit_left` with zero cross-character substitution and clean degradation to `atlas.png`/`walk.png` when absent or corrupt.
  - `mods/pixel-mine/scene.js`: aligns pre-cropped swimming frames (`y=82/80`) directly to water surface without double-cropping while retaining `62%` `overflow_hidden` fallback clipping; renders seated ferry passengers at `0.84×` scale (`sit_right` East / `sit_left` West, zero CSS mirroring); applies compact dot Smart Labels during `swimming`/`aboard` while keeping `Blocked`/`Error` warning badges full-size.
  - `mods/pixel-mine/world-ferry.js`: widened cockpit passenger offsets (`East [(-10,-14), (-38,-16)]`, `West [(+10,-14), (+38,-16)]`) so 2 seated passengers fit cleanly inside `ferry-boat.png`.
  - Provenance, Validator, & Packaging: updated `ASSET_LICENSES.md` (`#96–#103`), `mods/pixel-mine/world-asset-digests.js`, `scripts/validate-character.py` (optional `interact.png` validation), `scripts/package-release.py` (`185` packaged files), `tests/public-packaging.test.mjs`, and `tests/phase23h2-dedicated-animations.test.mjs`.

---

## Verification Evidence (`23H.2`)

- `node --test tests/*.test.mjs`: **493 / 493 PASS** (`0` failed, `0` skipped)
- `node --check mods/**/*.js`: **52 / 52 PASS**
- `python scripts/validate-character.py --all`: **8 / 8 OK** (`0` errors, `0` warnings)
- `herdr-app check` (3 source + 3 extracted package mods): **6 / 6 PASS**
- Strict Public Package (`pixel-mine-v0.1.0-rc.5-candidate.zip`): **185 files**, `12,267,807` bytes, SHA-256 `2B580862D32BA210FA48592DE09D2751DB9ABAF1E7F9F0AC843517769207EB02`, `deterministicDoubleBuildMatch: true`, `extractedVerificationMatch: true`
- Runtime Artwork Integrity: **103 / 103 PNGs** (`95` prior unchanged + `8` approved `interact.png`)
- Theme Variants: **16 / 16** | Periodic Timers (`cx.timer.every`): **5 total (unchanged)** | `PUBLIC_RELEASE_BUILD = true`
- Isolated Native Herdr `0.1.18` Visual QA (`scratch/phase23/qa-23h2/`): verified unobstructed unmodified RC.5 package (`overlays: []`, `errors: []`), dedicated `swim_happy` / `swim_fearful` waterline alignment + compact labels, `held_struggle`, missing-`interact.png` fallback (`amber`), full-size `Blocked` badge preservation, and 2-passenger compact seated ferry East (`sit_right`) & West (`sit_left`) + 18-frame native GIF (`ferry-seated-23h2.gif`, `errors: []`).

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
- **Completed Task:** `23F` — Swimming & Environment Interaction
- **Status:** **23F COMPLETE — SWIMMING & ENVIRONMENT READY FOR OWNER REVIEW**
- **Next Task:** Owner reviews `23F` swimming & environment evidence → proceed to Task `23G` (Automatic Two-Way Ferry Transport) when authorized.

---

## Swimming & Environment Architecture (`23F`)

- **New Module (`mods/pixel-mine/world-swim.js`, allowlisted in `scripts/package-release.py`):**
  - Converts valid `swimmable` water drops into bounded `splash → swim → return → exit → safe shore recovery` while keeping `bridge` (`red-bridge`) and `dock` (`wooden-dock`, `hideout-dock`) drops strictly on land.
  - **Documented Finite Constants:** `SWIM_FRAME_MS = 50`, `SPLASH_DURATION_MS = 650`, `SHORE_EXIT_DURATION_MS = 450`, `SWIM_RECOVERY_BUDGET_MS = 9500`, `SWIM_MAX_DISTANCE = 620`, `WATER_CLEARANCE = 14`, `SWIM_ACTOR_SEPARATION = 42`, `WATERLINE_CLIP_RATIO = 0.62`, `WORKING_SWIM_CAP_MS = 1200`.
  - **Four Water Preferences (`WATER_PREF_PROFILES`):**
    - `lover`: `2800–4200 ms` playful wander (`wanderRadius = 96`, `speed = 46`, `reactionId = 'swimming'`)
    - `neutral`: `1600–2400 ms` short swim (`wanderRadius = 48`, `speed = 52`, `reactionId = 'swimming'`)
    - `shy`: `900–1400 ms` brief panic splash then shore return (`speed = 62`, `panic = true`, `reactionId = 'panic'`)
    - `fearful`: `600–1000 ms` urgent panic splash & fastest shore return (`speed = 74`, `panic = true`, `reactionId = 'panic'`)
  - **Authoritative Position Writer (`mods/pixel-mine/world-motion-2d.js`):** Added bounded `beginSwim`, `stepSwim`, and `finishSwim` intents; `WorldMotion2D` remains the sole canonical `(x, y)` writer.
  - **Water Re-Pickup & Handoff (`mods/pixel-mine/world-pickup.js`):** Picking up an eligible swimming actor calls `swim.releaseForPickup(actorKey)` (zero double ownership), preserves `lastSafeLand` as fallback `originPos`, and keeps `dragStartPos` at the swimmer's live water position for smooth dragging without coordinate jumps.
  - **Environment & Location Preferences (`resolveLandDropBehavior`, `findIntraIslandDropMove`):** Favorite zones (`hideout-garden`, `hideout-shelter`, `tea-house-patio`, etc.) bias dwell/`happy`/`rest`; disliked zones trigger `pout`/`head_shake` + bounded intra-island exit move (never walking across sea); `Working` actors remain non-displacing and status is never mutated.
  - **Presentation & GPUI Render Safety (`mods/pixel-mine/scene.js`, `mods/pixel-mine/main.js`):** Uses verified native `62%` `overflow_hidden` waterline sprite clipping, `bobY` presentation offset, concentric cyan pixel water ripples, splash/panic droplets, and favorite/rest/disliked pixel cues. Guarded `onStateChange` with `_inRender` so `cx.notify()` is never invoked during GPUI's `render()` phase.
  - **Reaction Catalog (`mods/pixel-mine/world-reactions.js`):** Marked `splash`, `swimming`, `panic`, and `rest` as `wired: true`.

---

## Verification Evidence (`23F`)

- `node --test tests/*.test.mjs`: **486 / 486 PASS** (`481` baseline + `5` comprehensive `23F` test suites in `tests/phase23f-swimming-environment.test.mjs`; `0` failed, `0` skipped)
- `node --check mods/**/*.js`: **50 / 50 PASS**
- `python scripts/validate-character.py --all`: **8 / 8 OK** (`0` errors, `0` warnings)
- `herdr-app check` (source + extracted candidate package): **6 / 6 PASS**
- Strict deterministic public candidate package (`scratch/phase23/package/pixel-mine-v0.1.0-rc.5-candidate.zip`): **175 files**, `deterministicDoubleBuildMatch: true`, `extractedVerificationMatch: true`, SHA-256 `97BD5A01AE1AFAF48E5A3559D0063D81E1A618C54677D16589EFF5C9AB2982F4`
- Runtime Artwork Integrity: **95 / 95** PNGs intact (`92` original `v0.1.0-rc.4` + `3` approved `23E.2` PNGs, zero pixel edits)
- Theme Variants: **16 / 16** | Periodic Timers (`cx.timer.every`): **5 total (unchanged)** | `PUBLIC_RELEASE_BUILD = true`
- Isolated Native Herdr `0.1.18` Captures (`scratch/phase23/qa-23f/shots/`, `overlays: []`, `errors: []`, 4/4 unique SHA-256):
  - **Unmodified extracted RC.5 package:** `native-expanded-world-23f.png` (ocean seam fix intact, live character, zero errors)
  - **Disposable QA-harness-triggered native GPUI renders (explicitly separated from manual drag):**
    - `native-swim-splash-lover.png` (`62%` waterline clip, concentric ripples, `Working` status preserved, Camera Follow active)
    - `native-swim-panic-fearful.png` (fearful panic splash droplets near Hideout dock + Camera Follow tracking swimmer in water)
    - `native-shore-recovery-and-favorite.png` (safe shore recovery on Quiet Hideout Sakura Garden + pink/gold favorite-zone sparkle VFX + full sprite restored)

---

## Remaining Limitations & Deferred Scope

- Dedicated character swimming/resting sprite sheets (`interact.png`) remain deferred to Task `23H` (existing `atlas.png`/`walk.png` + verified `62%` waterline clip & shared pixel VFX fallback active now).
- Automatic two-way ferry travel remains deferred to Task `23G`.
- Personal Herdr runtime was never modified.

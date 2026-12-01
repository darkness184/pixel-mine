# Phase 23 — Handoff & Checkpoint Log

## Current State

- **Active Branch:** `feat/interactive-character-environment` (branched from published `v0.1.0-rc.4` at `2548eebdaa7ab5316be4497728c32cdaf8bd85bd`)
- **Previous Checkpoints:**
  - `2548eebdaa7ab5316be4497728c32cdaf8bd85bd` — Published `v0.1.0-rc.4` (`d48d7e8b61e6d5812ffc39d150a84494a3957380` runtime ancestor)
  - `de462edccefa518ea71f4636da95df08ee3e69c9` — Task `23A` Native Capability & Architecture Discovery
  - `56ae6e2d1c9865ad81fd12e8ba6cb702c1633980` — Task `23B` Personality & Shared Reaction Foundation
- **Completed Task:** `23C` — Context-Aware Mouse Proximity Interaction
- **Status:** **23C COMPLETE — CONTEXT-AWARE PROXIMITY VERIFIED**
- **Next Task:** `23D` (do not start until authorized by owner).

---

## Task 23C Actual Changes

### 1. Mouse Proximity Controller (`mods/pixel-mine/world-proximity.js`)
- **Internal Tuning Constants (canonical map units & ms; no UI sliders):**
  - `PROXIMITY_ENTER_RADIUS = 88`, `PROXIMITY_EXIT_RADIUS = 128` (entry/exit hysteresis prevents repeated triggers from stationary or jittery pointers).
  - `PROXIMITY_GLOBAL_COOLDOWN_MS = 450`, `PROXIMITY_MAX_REACTORS_PER_MOVE = 1` (deterministic closest-actor + stable `actorKey` tie-break prevents multi-actor sweep bursts).
  - `AVOID_MIN_STEP = 44`, `AVOID_MAX_STEP = 96`, `HIDE_MAX_ROUTE_DIST = 220`, `PROXIMITY_VFX_FRAME_MS = 50`.
- **Verified Occlusion Hide Spots (`VERIFIED_HIDE_SPOTS`):**
  - Strictly limited to walkable points behind real foreground RGBA occluders (`courtyard-west-sakura`, `torii-arch`, `y < occluder.depthY`). If no valid hide path exists, cleanly degrades to stationary `shy_blush` (never fakes hiding behind flat painted art; new terrain hiding deferred to `23E`/`23F`).
- **Input & Status Gating:**
  - Converts canvas-local pointer coords via `stage.screenToMap(local.x, local.y)` across all zoom/pan/resize states.
  - Ignores HUD/toolbar rects, map dragging/panning, camera menu open, Overview mode, inactive/hidden world, and stationary pointers (`< 1 px` delta).
  - Pointer exit (`onPointerLeave`), Space switch, view switch, actor removal, `setInteractionsEnabled(false)`, and `close()` clear approach state cleanly.
  - `Working` actors play brief non-displacing reactions preserving work cues; `Blocked`/`Error` actors play non-displacing reactions with `warningPriority: true` keeping labels and warning badges unobstructed.
- **Presentation VFX (`projectProximityPixels`):**
  - Bounded (`<= 12` pixel rects/actor) crisp pixel-art cues (`blush_spark`, `sweat_drop`, `exclaim_spark`, `question_spark`, `leaf_puff`) rendered above sprites and below labels/HUD + `0..4 px` presentation-only hop offset (never mutates canonical coordinates).

### 2. Authoritative Motion Intent & Host Integration
- `mods/pixel-mine/world-motion-2d.js`: added `requestProximityStep(key, target, opts)` — `WorldMotion2D` remains sole canonical `(x, y)` writer, validating walkability, path clearance, corridor exclusion, and idle eligibility before starting a short avoidance/hide walk, then resuming ordinary idle scheduling on arrival.
- `mods/pixel-mine/world-reactions.js`: marked the 5 `proximity` descriptors (`shy_blush`, `avoid`, `startled`, `hide`, `curious`) as `wired: true`; remaining 11 descriptors (`held`/`drop`/`water`/`environment`/`boat`) remain honestly `wired: false`.
- `mods/pixel-mine/scene.js` & `mods/pixel-mine/main.js`: wired `proximityReactionFor`, `proximityLayers`, `onStageMouseMove` (only when not dragging/pressed), `onStageMouseUp(null)` pointer-leave reset, shared `movementDelay` / `animationTimer` scheduling (zero new periodic timers), and full lifecycle cleanup.
- `scripts/package-release.py` & `tests/public-packaging.test.mjs`: added `mods/pixel-mine/world-proximity.js` to `RUNTIME_ALLOWLIST` (`168 -> 169` packaged files).
- `tests/phase23c-mouse-proximity.test.mjs`: added 5 comprehensive unit/integration test suites.

---

## Validation Results (Task 23C)

| Check | Result | Notes |
|---|---|---|
| `node --test tests/phase23c-mouse-proximity.test.mjs` | **5 / 5 PASS** | Near/far, hysteresis, stationary cursor, overlap cap, avoidance/hide fallback, status/HUD/pan/Overview gating, zoom/pan `screenToMap`, cleanup |
| `node --test tests/*.test.mjs` | **467 / 467 PASS** | 455 baseline + 7 (23B) + 5 (23C); 0 failed, 0 skipped |
| `python scripts/validate-character.py --all` | **8 / 8 OK** | 0 errors, 0 warnings |
| `node --check mods/**/*.js` | **47 / 47 PASS** | All production JS files syntax-valid |
| `herdr-app check` (source + extracted package) | **6 / 6 PASS** | 3 source mods + 3 extracted package mods |
| Strict Public Candidate Package (`scratch/phase23/package/pixel-mine-v0.1.0-rc.5-candidate.zip`) | **PASS (169 files)** | Deterministic double-build & extracted verification match; ZIP SHA-256 `297C86D2BF94CA414F172187EFE44CD027EEE8EA70E9271EEAAA5665E88E6CA9` |
| Artwork Integrity vs `v0.1.0-rc.4` | **92 / 92 PNG MATCH** | Zero artwork bytes changed |
| Periodic Timers (`cx.timer.every`) | **5 total (unchanged)** | `pixel-mine`: 3, `pixel-mine-spaces`: 2, `pixel-mine-effects`: 0 |

---

## Requirements & Acceptance Status

- **Implemented & Unit/Native-Check Verified (Simulated Input):** `R02` mouse proximity reactions (`shy_blush`, `avoid`, `startled`, `hide` behind verified occluders with shy fallback, `curious`), `R01` status-aware proximity gating, `R08` personality profile persistence, `R09` shared reaction fallback.
- **Not Yet Implemented / Unverified:** Physical-device mouse feel (`A01`), `23D` Double-Click & Hold pickup (`R03–R05`), `23E` Quiet Hideout artwork & terrain (`R06`, `R10`), `23F` swimming & environment interactions (`R06`, `R07`), `23G` ferry (`R12`), `23H` optional character sprites (`R09`), `23I` personality UI & 9th creator fixture (`R08`, `R13`), and owner acceptance (`A01–A24`).
- **Blockers:** None.

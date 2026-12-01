# Phase 23 — Handoff & Checkpoint Log

## Current State

- **Active Branch:** `feat/interactive-character-environment` (branched from published `v0.1.0-rc.4` at `2548eebdaa7ab5316be4497728c32cdaf8bd85bd`)
- **Previous Checkpoints:**
  - `2548eebdaa7ab5316be4497728c32cdaf8bd85bd` — Published `v0.1.0-rc.4` (`d48d7e8b61e6d5812ffc39d150a84494a3957380` runtime ancestor)
  - `de462edccefa518ea71f4636da95df08ee3e69c9` — Task `23A` Native Capability & Architecture Discovery
  - `56ae6e2d1c9865ad81fd12e8ba6cb702c1633980` — Task `23B` Personality & Shared Reaction Foundation
  - `1a6bb95324c2b1f9bd2544cc45e689476a62765b` — Task `23C` Context-Aware Mouse Proximity Interaction
- **Completed Task:** `23D` — Double-Click & Hold Pickup, Struggle, Drag & Safe Land Drop
- **Status:** **23D COMPLETE — PICKUP AND SAFE LAND DROP VERIFIED**
- **Next Task:** `23E.1` (do not start until authorized by owner).

---

## Task 23D Actual Changes

### 1. Pickup, Struggle & Safe Land Drop Controller (`mods/pixel-mine/world-pickup.js`)
- **Documented Gesture & Presentation Thresholds:**
  - `DOUBLE_CLICK_WINDOW_MS = 260` (single-click deferral latency ONLY for eligible `Idle`/`Working` sprites in Explore/Follow mode when Character Interactions are enabled; `Blocked`/`Error`/unknown/Overview/label clicks focus immediately with `0 ms` delay).
  - `DOUBLE_CLICK_MAX_DIST_PX = 18` (2nd press must land within 18 logical px of 1st press on the same `actorKey`).
  - `PICKUP_HOLD_MS = 110` (2nd press held `>= 110 ms` OR moved `>= DRAG_THRESHOLD_PX (4 px)` while left button stays down promotes `arming` → `held` and consumes pending single-click focus).
  - `PICKUP_LIFT_PX = 14` (presentation-only lift height; never mutates canonical coordinates).
  - `PICKUP_FRAME_MS = 50` (shared coalesced `animationTimer`, zero new periodic timers).
- **Safe Land Drop (`findSafeLandDrop`) — Interim 23D Behavior:**
  - Accepts exact valid walkable non-corridor land clear of other actors (`>= 46` map units).
  - Invalid terrain, obstacles, water (interim until `23F` swimming), or outside-map releases resolve via deterministic bounded radial search (`10` rings × `16` angles up to `160` map units) or restore pre-pickup `originPos` cleanly.
  - Post-drop `landing`/`happy` reaction + personality-based stay/explore/leave on existing safe land.
- **Safety & Cancellation:**
  - One held actor at a time; `Working`/`Idle` verified active-Space actors only; `Blocked`/`Error`/unknown blocked.
  - `Escape` (`stageFocus` + `on_key_down`), window blur (`!windowIsActive()`), Space/view switch, master toggle off, `Blocked`/`Error` escalation mid-hold, and actor deletion all cancel cleanly; deleted actors are NEVER resurrected.
  - Presentation-only `projectHeldPixels` struggle/pout/sweat/dangle VFX (`<= 10` pixel rects) rendered below labels and HUD.

### 2. Authoritative Motion Authority & Host Integration
- `mods/pixel-mine/world-motion-2d.js`: added `beginHeld`, `moveHeld`, `dropHeld` keeping `WorldMotion2D` as sole canonical `(x, y)` writer and suspending autonomous planning while `actor.held === true`.
- `mods/pixel-mine/world-reactions.js`: marked `held` (`struggle`, `held`, `pout`, `head_shake`) and `drop` (`landing`, `happy`) descriptors as `wired: true`; `water`/`environment`/`boat` remain honestly `wired: false`.
- `mods/pixel-mine/scene.js` & `mods/pixel-mine/main.js`: wired `stageFocus`, `on_key_down` (`escape`), `on_window_mouse_move`, `on_window_mouse_up('left')`, `fromLabel` distinction in `bindCharacterPress`, `heldReactionFor`, `heldLayers`, one-shot `cx.timer.after` deadlines with strict cleanup, and shared `movementDelay` scheduling.
- `scripts/package-release.py` & `tests/public-packaging.test.mjs`: added `mods/pixel-mine/world-pickup.js` to `RUNTIME_ALLOWLIST` (`169 -> 170` packaged files).
- `tests/world-ux-19c1.test.mjs`: updated outdated Herdr `0.1.16` assertion (`assert.doesNotMatch(canvas, /\.on_window_mouse_(move|up)\(/)`) to verify the official Herdr `0.1.18` `on_window_mouse_move` / `on_window_mouse_up('left')` APIs alongside existing `on_mouse_move`, `on_mouse_up('left')`, and `on_hover` pan-exit.
- `tests/phase23d-pickup-drag-drop.test.mjs`: added 5 comprehensive unit/integration test suites.

---

## Validation Results (Task 23D)

| Check | Result | Notes |
|---|---|---|
| `node --test tests/phase23d-pickup-drag-drop.test.mjs` | **5 / 5 PASS** | Single-click deferral, Double-Click & Hold lift/drag/drop, too-late/too-far/different-actor rejection, interim safe land fallback, Escape/blur/Error/toggle/deletion cleanup |
| `node --test tests/*.test.mjs` | **472 / 472 PASS** | 455 baseline + 7 (23B) + 5 (23C) + 5 (23D); 0 failed, 0 skipped |
| `python scripts/validate-character.py --all` | **8 / 8 OK** | 0 errors, 0 warnings |
| `node --check mods/**/*.js` | **48 / 48 PASS** | All production JS files syntax-valid |
| `herdr-app check` (source + extracted package) | **6 / 6 PASS** | 3 source mods + 3 extracted package mods |
| Strict Public Candidate Package (`scratch/phase23/package/pixel-mine-v0.1.0-rc.5-candidate.zip`) | **PASS (170 files)** | Deterministic double-build & extracted verification match; ZIP SHA-256 `D7C72CD79A7DB6A395C1AD5A92D7CA53E1EFAEA9693DC91A9DDD14412987B8F5` |
| Artwork Integrity vs `v0.1.0-rc.4` | **92 / 92 PNG MATCH** | Zero artwork bytes changed |
| Periodic Timers (`cx.timer.every`) | **5 total (unchanged)** | `pixel-mine`: 3, `pixel-mine-spaces`: 2, `pixel-mine-effects`: 0 |

---

## Requirements & Acceptance Status

- **Implemented & Unit/Native-Check Verified (Simulated Gesture Harness):** `R01`, `R02`, `R03` (Double-Click & Hold, single-click focus, Escape, window-wide drag/release), `R04` (personality held struggle/sway fallback), `R05` (interim safe land drop & post-drop behavior), `R08`, `R09` (shared fallback).
- **Not Yet Implemented / Unverified:** Physical-device Double-Click & Hold feel (`A02–A04`), `23E` Quiet Hideout artwork & terrain (`R06`, `R10`), `23F` swimming & environment interactions (`R06`, `R07`), `23G` ferry (`R12`), `23H` optional character sprites (`R09`), `23I` personality UI & 9th creator fixture (`R08`, `R13`), and owner acceptance (`A01–A24`).
- **Blockers:** None.

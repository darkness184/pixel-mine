# Phase 23 — Implementation Plan & Requirement Mapping (`v0.1.0-rc.5`)

**Baseline:** `v0.1.0-rc.4` (`2548eebdaa7ab5316be4497728c32cdaf8bd85bd`, `455` tests passing, `92` runtime PNG digests).  
**Branch:** `feat/interactive-character-environment`.

Final owner acceptance passed at runtime `bdcfabb`; RC.5 is feature-frozen. Task 23K.1 prepares a local release only. Task 23K.2 publication remains separately gated. Earlier task/evidence records describe historical gestures; the current contract is single-click terminal focus and single-press click-and-drag pickup with Escape cancellation.

---

## 1. Requirement-to-Interface & Test Mapping (`R01–R13`)

| Req | Summary | Target Module(s) / Interfaces | Planned Unit & Integration Tests | Acceptance IDs |
|---|---|---|---|---|
| **R01** | Context-aware interactions & warning priority | `mods/pixel-mine/world-interaction-state.js`, `world-motion-2d.js`, `main.js`, `scene.js` | Status-eligibility matrix (`working`, `idle`, `blocked`, `error`, `done`, unknown); hold/swim/boat interruption on `Blocked`/`Error`; warning badge priority & zero native status mutation. | A01, A03, A05, A10 |
| **R02** | Cursor proximity reactions | `mods/pixel-mine/world-proximity.js`, `world-motion-2d.js`, `scene.js` | Near/far radius hysteresis, stationary-mouse non-retrigger, weighted shy/avoid/startled/hiding selection, cooldown enforcement, canvas-only input filtering. | A01 |
| **R03** | Single-press click-and-drag pickup, drop, Escape | `mods/pixel-mine/world-pickup.js`, `world-motion-2d.js`, `scene.js`, `main.js` | Immediate click-release focus (`pane.focus` fires once); drag >= 6 logical pixels promotes to `held` and cancels focus, drag follows `screenToMap` under all zooms/pan/resize, background pan preserved, `Escape`/outside-release/blur cancel safely. | A02, A03, A04 |
| **R04** | Personality-based held reactions | `mods/pixel-mine/world-personality.js`, `world-pickup.js`, `scene.js` | Randomized struggle/shyness/pouting/calming/sway selection per pickup event; dedicated frame selection when present + shared motion/VFX fallback. | A03, A14 |
| **R05** | Personality-based drop behavior | `mods/pixel-mine/world-pickup.js`, `world-motion-2d.js` | Safe landing validation, invalid/obstacle drop fallback, post-drop stay/explore/leave weighted by liked/disliked zones. | A04 |
| **R06** | Terrain-aware environment interactions | `mods/pixel-mine/world-terrain.js`, `world-navigation.js`, `world-motion-2d.js` | Terrain classification (`land`, `bridge`, `dock`, `shore`, `water`, `obstacle`, `garden`, `rest`, `hideout`), precedence rules, clearance, garden/rest/hideout behavior, no sea-walking. | A06, A07 |
| **R07** | Swimming & bounded safe shore return | `mods/pixel-mine/world-swim.js`, `world-motion-2d.js`, `scene.js` | Water drop/entry splash, happy/neutral/fearful water-preference behavior, waterline `overflow_hidden` clip + ripple VFX, water re-pickup, bounded safe shore exit & fallback (never death/trapped). | A08 |
| **R08** | Saved randomized personality + customization | `mods/pixel-mine/world-personality.js`, `main.js` | One-time valid randomized profile init when absent, persistence across reload/restart, no per-render randomization, editor customization & explicit reroll, favorite/disliked conflict normalization. | A12, A13 |
| **R09** | Hybrid shared + optional dedicated animation | `mods/pixel-mine/world-interact-art.js`, `chibi-sprites.js`, `scene.js` | Optional `interact.png` header/CRC/digest verification, capability-based pose resolution, missing/corrupt fallback to `atlas.png`/`walk.png` without hiding actor. | A14, A15 |
| **R10** | Quiet Hideout Island expansion | `mods/pixel-mine/world-terrain.js`, `world-navigation.js`, `world-camera.js`, `scene.js` | Non-resampling composite preserving `1536×1024` main island at `(0,0)`, lower-right Quiet Hideout (~15–20% area), dock, sakura, shelter, seating, no fixed bridge, Fit/narrow-sidebar framing. | A06, A11, A20 |
| **R11** | Master Character Interactions toggle | `mods/pixel-mine-effects/main.js`, `mods/pixel-mine/main.js` | Single saved `pixel-mine.interactions.enabled` (default `true`), disabling settles held/swim/boat/proximity cleanly while preserving monitoring, Pomodoro, Ambient, and Skill VFX. | A17 |
| **R12** | Automatic two-way ferry transport | `mods/pixel-mine/world-ferry.js`, `world-motion-2d.js`, `scene.js` | Automatic main↔hideout requests, 2-slot capacity + fair queue (`capacity + 1`), empty reposition, passenger identity preservation, status/removal/disable interruption recovery, single dynamic boat (no duplicate baked boat). | A09, A10, A11 |
| **R13** | Character Creator skill & 9th fixture | `.agents/skills/pixel-mine-character-creator/SKILL.md`, `scripts/validate-character.py`, `tests/` | Updated skill & validator schema for personality + optional `interact.png`; isolated 9th character fixture passes full interaction suite without core edits and is excluded from public package. | A15, A16 |

---

## 2. Phased Task Sequence (`23A–23K`)

1. **`23A` (Complete):** Native capability discovery, isolated Herdr `0.1.18` probe, artwork/engine audit, DDR, `CAPABILITIES.md`, `PLAN.md`, `HANDOFF.md`.
2. **`23B`:** Personality profile model, one-time randomized persistence (`pixel-mine.character-personality.v1.<charId>`), interaction eligibility & status-priority rules (`R01`, `R08`, `R09`). Operates on existing safe land (`1536×1024`).
3. **`23C`:** Cursor proximity controller with hysteresis, cooldown, and shy/avoid/startled/hiding reactions (`R01`, `R02`). Operates on existing safe land.
4. **`23D`:** Pickup and window-wide drag (final accepted gesture: single press and drag), held personality reactions, safe drop & `Escape`/outside-release/blur cleanup (`R01`, `R03`, `R04`, `R05`). Operates on existing safe land.
5. **`23E.1` (Artwork Gate):** World expansion brief (`scratch/phase23/artwork/world/BRIEF.md`), geometry overlay, baked-boat separation & water-repair spec; **STOP for owner approval**.
6. **`23E.2`:** Integrate owner-approved Quiet Hideout Island, dock, water-repair patch, and terrain-class model (`R06`, `R10`).
7. **`23F`:** Terrain-aware garden/rest/hideout behaviors & swimming controller with waterline clipping, ripples, and bounded safe shore return (`R06`, `R07`).
8. **`23G`:** Automatic two-way ferry controller using the approved extracted boat sprite (`R12`, `A09–A11`).
9. **`23H.1` (Artwork Gate):** Optional character interaction sprite sheet brief (`scratch/phase23/artwork/characters/BRIEF.md`) & fallback matrix; **STOP for owner approval**.
10. **`23H.2`:** Integrate approved optional character sheets / shared VFX & fallback coverage (`R09`).
11. **`23I`:** Personality customization/reroll UI, Effects master toggle wiring, and Character Creator skill + validator + isolated 9th fixture (`R08`, `R11`, `R13`).
12. **`23J.1–23J.3`:** Full isolated acceptance (`A01–A24`), personal runtime install (upon explicit owner approval), and owner physical-device acceptance.
13. **`23K`:** `v0.1.0-rc.5` release preparation & publication (only after separate explicit owner authorization).

---

## 3. Asset Export Constraints (completed gates; final contracts below)

- **Gate `23E.1` (World Expansion & Boat Separation):**
  - Source reference: `mods/pixel-mine/art/experimental/sakura-island-v3.png` (`1536×1024`, 8-bit RGB, SHA-256 `41F041CA14D21A1AB7DAF089E76921476BA82FCB4D65151008359B63C1084AD4`).
  - Preserve original `1536×1024` main island pixels without resampling; composite Quiet Hideout Island (`~15–20%` main island area) in the lower-right sea extension with matching pixel density, Sakura Night moonlight palette, sakura tree, quiet shelter, seating, and dock (no fixed bridge, no characters/UI/text).
  - Separate the baked wooden lantern rowboat (`x ≈ 340..530, y ≈ 840..960`) into a transparent 8-bit RGBA sprite (facing left/right or directional sheet) plus a clean water-repaired dock patch covering the moored boat footprint so zero duplicate boat appears when sailing.
- **Gate `23H.1` (Optional Character Interaction Sprites):**
  - Keep `atlas.png` (`512×768`, `4×6` `128×128`) and `walk.png` (`512×256`, `4×2` `128×128`) completely unchanged.
  - Optional extension sheet `interact.png`: `512×640` (`4×5` `128×128`, RGBA8, valid CRCs, no borders/captions), rows `held_struggle`, split shy/pout refusal, happy swim, fearful swim and split right/left sitting; see `world-interact-art.js`. Optional `work.png` is `512×128` (`4×1`, RGBA8, 220 ms/frame); see `world-work-art.js`. Standard atlas/walk packs remain valid without either extension.

## Task 23I verification mapping

R08/R13 authoring and persistence regressions: `tests/phase23i-settings.test.mjs` (unchanged writes, reset, future schemas, own-sheet fallback, strict authored profiles and registered-roster asset discovery). R11 reuses existing tested host/controller settlement with no new toggle. Native/fixture evidence and physical-input limitations are recorded in HANDOFF.md; Task 23J remains separate.

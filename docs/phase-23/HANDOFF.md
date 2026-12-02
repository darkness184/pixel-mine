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
- **Completed Task:** `23H.1` — Dedicated Interaction Animation Artwork Preparation (docs + scratch reference pack only; zero production code, allowlist, or runtime artwork changes)
- **Status:** **23H.1 — ANIMATION REFERENCE PACK READY FOR ARTWORK CREATION**
- **Next Task:** Owner creates/reviews pilot **Thunder Kimono** `interact.png` (and any additional character sheets), approves exact manifest SHA-256 & redistribution terms → execute Task `23H.2`.

---

## Proposed Optional Interaction Atlas Contract (`interact.png`)

- **Target Path:** `mods/pixel-mine/sprites/chibi/<id>/interact.png` (Pilot: `thunder/interact.png`)
- **Dimensions & Format:** **`512 × 640`** (`4 × 5` grid of `128 × 128` cells, 8-bit RGBA PNG, transparent background, `>= 2 px` transparent margin per cell, zero borders/captions).
- **Rows & Timing:**
  - Row `0` — `held_struggle` (4 frames, `140 ms`, loop; pickup collar anchor `(64, 24)`)
  - Row `1` — `shy_refuse` (`0–1` cover-face shy `220 ms`, `2–3` pout/head-shake refusal `200 ms`; foot baseline `y = 122`)
  - Row `2` — `swim_happy` (4 frames, `220 ms`, loop; active breaststroke, waterline `y = 82` / `64%`)
  - Row `3` — `swim_fearful` (4 frames, `140 ms`, loop; frantic arms-up panic splash, waterline `y = 80` / `62.5%`)
  - Row `4` — `sit_rest_ferry` (`0–1` compact seated facing **Right/East**, `2–3` compact seated facing **Left/West**, `320 ms`, loop; seated bottom `y = 118`, `~74%` standing height — respects GPUI's no-`scaleX(-1)` constraint)
- **23F/23G Visual Polish Proposal (for `23H.2`):**
  - Compact seated poses + widened cockpit slots (`East [(-10,-14), (-38,-16)]`, `West [(+10,-14), (+38,-16)]`) fit 2 passengers cleanly inside the approved `ferry-boat.png` without resizing the boat.
  - Context-aware compact Smart Labels during `swimming` and `aboard` states, while keeping `Blocked`/`Error` warning badges full-size and top-layer.
  - Full Character Creator fallback compatibility: any character with only `atlas.png` + `walk.png` remains 100% functional with zero cross-character substitution.

---

## Exported Artwork Reference Pack

- **Archive:** `$HOME/Downloads/pixel-mine-23h-animation-references.zip`
- **Contents:** `39` verified files (`14,992,349` bytes, `zipfile.testzip() == None`), including `BRIEF.md`, `ANIMATION-SPEC.md`, 3 geometry diagrams (`interact-atlas-grid-512x640.png`, `anchor-and-waterline-geometry.png`, `ferry-seating-geometry-overlay.png`), unmodified pilot Thunder Kimono `atlas.png`/`walk.png`/metadata, original `atlas.png`/`walk.png` for all 7 other built-in characters, approved `ferry-boat.png`, 23F/23G native screenshots + `ferry-journey-23g.gif`, and character schema/renderer reference files.
- **ZIP SHA-256:** `263A8762816C9C8F8B8507E25FCB9AF6123702FAFEEA66AFF1E4C7080459B6D6`

---

## Unaffected Baseline Validation (Reused from Clean `23G` Checkpoint `c536243`)

- `node --test tests/*.test.mjs`: **490 / 490 PASS** (`0` failed, `0` skipped)
- `node --check mods/**/*.js`: **51 / 51 PASS**
- `python scripts/validate-character.py --all`: **8 / 8 OK** (`0` errors, `0` warnings)
- `herdr-app check` (source + extracted package): **6 / 6 PASS**
- Runtime Artwork Integrity: **95 / 95 PNGs** unchanged (`92` original `v0.1.0-rc.4` + `3` approved `23E.2`)
- Theme Variants: **16 / 16** | Periodic Timers (`cx.timer.every`): **5 total (unchanged)** | `PUBLIC_RELEASE_BUILD = true`

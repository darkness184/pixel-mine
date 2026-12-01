# Phase 23 — Handoff & Checkpoint Log

## Current State

- **Active Branch:** `feat/interactive-character-environment` (branched from published `v0.1.0-rc.4` at `2548eebdaa7ab5316be4497728c32cdaf8bd85bd`)
- **Previous Checkpoints:**
  - `2548eebdaa7ab5316be4497728c32cdaf8bd85bd` — Published `v0.1.0-rc.4` (`d48d7e8b61e6d5812ffc39d150a84494a3957380` runtime ancestor)
  - `de462edccefa518ea71f4636da95df08ee3e69c9` — Task `23A` Native Capability & Architecture Discovery
  - `56ae6e2d1c9865ad81fd12e8ba6cb702c1633980` — Task `23B` Personality & Shared Reaction Foundation
  - `1a6bb95324c2b1f9bd2544cc45e689476a62765b` — Task `23C` Context-Aware Mouse Proximity Interaction
  - `29d913c0b484f12ca57da4395e30e4b36444244b` — Task `23D` Double-Click & Hold Pickup, Struggle, Drag & Safe Land Drop
- **Completed Task:** `23E.1` — World Expansion Artwork Brief, Reference Crops & Geometry Plan (docs/scratch-only; zero production code, allowlist, or runtime artwork changes).
- **Status:** **23E.1 — WORLD ARTWORK APPROVAL REQUIRED**
- **Next Task:** Receive owner candidate PNGs → inspect & generate `MANIFEST.json` + contact sheet → obtain explicit owner redistribution approval → execute `23E.2`.

---

## Task 23E.1 Deliverables (Prepared Under Ignored `scratch/phase23/artwork/world/`)

- `scratch/phase23/artwork/world/BRIEF.md` — Full English artwork specification, exact source digests (`sakura-island-v3.png` `1536×1024`, `ocean.png`, `horizon.png`), lossless `1920×1280` (exact `3:2`) compositing plan anchoring original `1536×1024` untouched at `(0, 0)`, copy-ready English generation/edit prompts, provisional terrain/zone/ferry-channel geometry, and owner approval template.
- `scratch/phase23/artwork/world/ref-main-dock-boat-crop.png` (`510×250` 1:1 crop of main Wooden Dock & baked lantern rowboat at `x=310..820, y=760..1010`).
- `scratch/phase23/artwork/world/ref-offshore-islet-crop.png` (`436×324` 1:1 crop of preserved lower-right offshore islet at `x=1100..1536, y=700..1024`).
- `scratch/phase23/artwork/world/geometry-overlay-and-expansion-plan.png` (`1920×1280` annotated zero-overlap expansion & ferry-channel diagram).
- `scratch/phase23/artwork/world/preview-fit-narrow-350px.png` (`350×233` narrow-sidebar Fit preview).

---

## Requested Owner Assets & Candidate Status

| Asset | Target Spec | Status |
|---|---|---|
| `quiet-hideout-island.png` (Required) | `~512×352` (`420×336`..`560×380`), 8-bit RGBA transparent; Quiet Hideout Island (~16% main area) at lower-right (`x=1484..1904, y=916..1252`), zero overlap with preserved offshore islet, west wooden dock, sakura tree, quiet wooden shelter, bench/grass, shore foam, no bridge/UI/characters | **AWAITING OWNER CANDIDATE** |
| `ferry-boat.png` (Required) | `256×128` (`2×1` `128×128`), 8-bit RGBA transparent; col 0 east, col 1 west; matches baked lantern rowboat from `ref-main-dock-boat-crop.png` | **AWAITING OWNER CANDIDATE** |
| `main-dock-water-patch.png` (Required) | `216×166`, 8-bit RGBA at `(324, 838)`; removes ONLY baked boat & orange reflection while preserving dock planks/pilings pixel-for-pixel | **AWAITING OWNER CANDIDATE** |
| `hideout-sakura-canopy.png` (Optional) | Tight RGBA foreground canopy crop extracted from approved `quiet-hideout-island.png` | **OPTIONAL** |

---

## Unaffected Baseline Validation (Reused from Clean `23D` Checkpoint `29d913c`)

Because `23E.1` modifies zero production source files, tests, allowlists, or runtime artwork, the verified `23D` validation baseline remains unchanged:
- `node --test tests/*.test.mjs`: **472 / 472 PASS** (`0` failed, `0` skipped)
- `python scripts/validate-character.py --all`: **8 / 8 OK** (`0` errors, `0` warnings)
- `node --check mods/**/*.js`: **48 / 48 PASS**
- `herdr-app check` (source + extracted package): **6 / 6 PASS**
- Strict public candidate package (`170` files): ZIP SHA-256 `D7C72CD79A7DB6A395C1AD5A92D7CA53E1EFAEA9693DC91A9DDD14412987B8F5`
- Artwork Integrity vs `v0.1.0-rc.4`: **92 / 92 PNG MATCH**
- Periodic Timers (`cx.timer.every`): **5 total (unchanged)**

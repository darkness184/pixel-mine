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
- **Completed Task:** `23E.1` — Revised Lower-Ocean World Placement & Candidate Manifest Review (docs/scratch-only; zero production code, allowlist, or runtime artwork changes).
- **Status:** **23E.1 — REVISED WORLD PLACEMENT READY FOR OWNER APPROVAL**
- **Next Task:** Owner approves preferred placement option (recommended: **Option 2 — Bottom-Right `1536×1568`**) + manifest SHA-256 and redistribution terms → execute `23E.2`.

---

## Verified Unmodified Candidate Assets (`scratch/phase23/artwork/world/candidates/`)

| Asset | Dimensions | Format | Bytes | Uppercase SHA-256 (Unmodified) |
|---|---|---|---|---|
| `quiet-hideout-island.png` | `512×352` | 8-bit RGBA | `321,243` | `371F6360D0E9AC8AF9FE5FC97AF015EE965708082D284567D0B92AF5A8B4AEED` |
| `ferry-boat.png` | `256×128` (`2×1` `128×128`) | 8-bit RGBA | `27,195` | `3265B5291ECD4D16ABFA710B666F596F68794E2E6AB970040196E4360034AAA0` |
| `main-dock-water-patch.png` | `216×166` | 8-bit RGBA | `38,722` | `CB806332BAB276E4DA509FC0DCD116C578730499694DCEF7D6E8BDE3B2EAB823` |

---

## Revised Placement Alternatives & Framing Comparison

Original `sakura-island-v3.png` (`1536×1024`) stays untouched at `(0, 0)` in all three options; existing `ocean.png` fills navigable ocean below `y = 1024` (distinct from non-navigable decorative backdrop extensions beyond world bounds). Anchoring Explore/Follow zoom scale to original `BASE_HEIGHT = 1024` preserves **0% Main Island shrinkage** at `50%`, `65%`, `85%`, `100%`, `120%`, and `150%`.

| Option | Navigable Bounds | Hideout Origin | Ferry Length (`Rx=64, Ry=36`) | Fit Main Width (`350px` / `450px`) | Tradeoffs |
|---|---|---|---|---|---|
| **Option 1: Bottom-Center** | `1536×1536` | `(520, 1136)` | `471` units | `350 px` / `450 px` (**0% loss**) | Short vertical ferry curve near left edge; less diagonal voyage spectacle. |
| **Option 2: Bottom-Right (RECOMMENDED)** | `1536×1568` | `(928, 1168)` | `698` units | `350 px` / `450 px` (**0% loss**) | **Best balance:** zero horizontal widening, `176 px` open sea below offshore islet (`0` overlap), scenic diagonal ferry channel, full Main Island size preserved. |
| **Option 3: Far Bottom-Right** | `1664×1728` | `(1088, 1312)` | `910` units | `323 px` / `415 px` (**-7.7% loss**) | Shrinks Main Island in Fit and requires horizontal horizon extension. |

**Review Artifacts (under ignored `scratch/phase23/artwork/world/`):**
- `MANIFEST.json` — Candidate manifest & provisional geometry (Option 2 recommended)
- `placement-review/option1-bottom-center-annotated.png`
- `placement-review/option2-bottom-right-annotated.png`
- `placement-review/option3-far-bottom-right-annotated.png`
- `placement-review/comparison-sidebar-350px.png`
- `placement-review/comparison-sidebar-450px.png`

---

## Unaffected Baseline Validation (Reused from Clean `23D` Checkpoint `29d913c`)

- `node --test tests/*.test.mjs`: **472 / 472 PASS** (`0` failed, `0` skipped)
- `python scripts/validate-character.py --all`: **8 / 8 OK** (`0` errors, `0` warnings)
- `node --check mods/**/*.js`: **48 / 48 PASS**
- `herdr-app check` (source + extracted package): **6 / 6 PASS**
- Artwork Integrity vs `v0.1.0-rc.4`: **92 / 92 PNG MATCH**
- Periodic Timers (`cx.timer.every`): **5 total (unchanged)**

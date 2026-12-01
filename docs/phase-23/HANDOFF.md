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
- **Completed Task:** `23E.2` — Approved World Expansion & Terrain Integration (Option 2 — Bottom-Right `1536×1568`, manifest SHA-256 `2A43189266B2F8A9EC33844F8491CE858A521E58B110B3E7E710FC09FE04ACBF`)
- **Status:** **23E.2 COMPLETE — EXPANDED WORLD AND TERRAIN READY FOR OWNER REVIEW**
- **Next Task:** Owner reviews `23E.2` native screenshots & verification evidence → proceed to Task `23F` (Water Drop, Swimming & Climb-Out) when authorized.

---

## Integrated Approved World Assets (Owner-Approved `23E.2`)

All three assets were copied byte-for-byte from the approved `scratch/phase23/artwork/world/MANIFEST.json` bundle, registered in `mods/pixel-mine/world-asset-digests.js`, documented in `ASSET_LICENSES.md` (#93–#95, `VERIFIED (Pixel Mine Artwork License)`), and added to `scripts/package-release.py` (`170 → 174` packaged files). All **92 / 92** original `v0.1.0-rc.4` PNG digests remain completely unchanged.

| Runtime Path | Dimensions | Format | Bytes | Verified Uppercase SHA-256 |
|---|---|---|---|---|
| `mods/pixel-mine/art/experimental/quiet-hideout-island.png` | `512×352` | 8-bit RGBA | `321,243` | `371F6360D0E9AC8AF9FE5FC97AF015EE965708082D284567D0B92AF5A8B4AEED` |
| `mods/pixel-mine/art/experimental/ferry-boat.png` | `256×128` (`2×1` `128×128`) | 8-bit RGBA | `27,195` | `3265B5291ECD4D16ABFA710B666F596F68794E2E6AB970040196E4360034AAA0` |
| `mods/pixel-mine/art/experimental/main-dock-water-patch.png` | `216×166` | 8-bit RGBA | `38,722` | `CB806332BAB276E4DA509FC0DCD116C578730499694DCEF7D6E8BDE3B2EAB823` |

---

## Expanded World Geometry, Terrain Model & Seamless Rendering (`mods/pixel-mine/world-terrain.js`)

- **Approved World Bounds:** `1536×1568` (`sakura-island-v3.png` canonical `1536×1024` untouched at `(0, 0)`, `quiet-hideout-island.png` placed at `(928, 1168)` with `176 px` clear sea below the existing offshore islet, `main-dock-water-patch.png` at `(324, 838)` cleanly masking the static baked boat, and exactly one docked `ferry-boat.png` rendered at `F0 (424, 932)`).
- **Ocean Continuity Without Editing Approved PNGs:** Lower navigable ocean tiles `ocean.png` below `y = 1024` with a `1 px` underlap and `5` translucent `#0D2B6D` seam-blending strips (`OCEAN_SEAM_BLEND_BANDS` across `y = 1014..1034`). `world-background.js` keeps `horizon.png`/`sky.png`/`ocean.png` at canonical `1024`-tall aspect and tiles `ocean.png` across lower flanks and bottom when `mapH > baseTileH + 2`, eliminating dark flank rectangles while preserving 100% legacy `1536×1024` unit test parity.
- **Terrain Precedence & Navigation:** `classifyTerrain` resolves `bridge/dock > land/shore > water` across both islands (`HIDEOUT_WALKABLE_REGIONS`: `hideout-dock`, `hideout-garden`, `hideout-shelter`; `HIDEOUT_OBSTACLES`: `hideout-sakura-trunk`, `hideout-lantern`, `hideout-bench`). `findExpandedRoute` navigates within each island and explicitly refuses cross-island walking across water.
- **Ferry & Shore Anchors:** Validated bidirectional ferry waypoints `F0(424, 932) → F1(468, 1124) → F2(684, 1316) → F3(880, 1396)` with `validateFerryRouteClearance` (`Rx=64, Ry=36` hull footprint), plus `DOCK_BOARDING_ANCHORS`, `SHORE_EXIT_ANCHORS`, and `HIDEOUT_INTERACTION_ANCHORS` (`hideout-bench`, `hideout-lantern`, `hideout-dock-edge`) ready for `23F` and `23G`.
- **Camera Compatibility (`world-camera.js`, `world-stage.js`):** Explore/Follow zoom scale remains anchored to canonical `BASE_MAP_HEIGHT = 1024` (**0% Main Island shrinkage** at `50/65/85/100/120/150%` and in Fit width at `350 px` / `450 px`), while pan, Fit, Follow, and Locate bounds expand cleanly to `1536×1568`.
- **Fallback & Pickup Compatibility:** `isExpandedWorldReady` falls back cleanly to `1536×1024` if optional expanded assets fail to load. Drag/drop (`world-pickup.js`) supports safe land drops on both islands and tags open-water drop targets (`waterCandidate: true`) while preserving interim safe land drop fallback until `23F`.

---

## Verification Evidence (`23E.2`)

- `node --test tests/*.test.mjs`: **477 / 477 PASS** (`455` RC.4 baseline + `7` 23B + `5` 23C + `5` 23D + `5` 23E.2; `0` failed, `0` skipped)
- `node --check mods/**/*.js`: **49 / 49 PASS**
- `python scripts/validate-character.py --all`: **8 / 8 OK** (`0` errors, `0` warnings)
- `herdr-app check` (source + clean extracted package): **6 / 6 PASS**
- Strict public candidate package (`scratch/phase23/package/pixel-mine-v0.1.0-rc.5-candidate.zip`): **174 files**, `deterministicDoubleBuildMatch: true`, `extractedVerificationMatch: true`, ZIP SHA-256 `417B0C2AACBDDAD5D2105328429E9B20898E51FA1C80FAC4FF7A9537AE945ECB`
- Artwork Integrity: **92 / 92** original PNGs unchanged + **3 / 3** approved `23E.2` PNGs (`95` total PNGs)
- Periodic Timers (`cx.timer.every`): **5 total (unchanged)**
- Isolated Native Herdr `0.1.18` Capture (`scratch/phase23/qa-23e2/shots/`): **0 host errors (`"errors": []`)** across 7 captured shots (`native-fit-{350,395,450,600,680}px.png`, `native-debug-overlay-450px.png`, `native-main-100pct-450px.png`); visually verified seamless ocean blending and crisp Main Island + Quiet Hideout Island framing.

---

## Remaining Limitations & Deferred Scope

- Swimming, water splash, climb-out, and wet-state animations are intentionally deferred to Task `23F` (water drop candidates currently fall back safely to nearest walkable land).
- Automatic ferry travel, embarkation, and boat movement are intentionally deferred to Task `23G` (single ferry boat remains docked at `F0 (424, 932)`).
- In the fresh isolated Herdr profile capture, Herdr's built-in `frame-welcome` modal remained over the center terminal area while the left Pixel Mine sidebar World View rendered cleanly and unobstructed on the left.

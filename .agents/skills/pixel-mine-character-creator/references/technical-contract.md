# Pixel Mine Character Technical Contract (Auto-Discovered Reference)

Authoritative runtime contract reference. Always re-read live source files before modifying code.

## 1. Stable Character Identity
- **Slug format:** `^[a-z][a-z0-9-]{1,23}$` (kebab-case, unique within `ROSTER` in `mods/pixel-mine/chibi-roster.js`).
- **Existing immutable IDs (8):** `thunder`, `golden`, `amber`, `lavender`, `sakura`, `nao-star`, `luna-moon`, `prism-hanfu`.
- **Save compatibility:** Worker picks are stored under `pixel-mine.pick.<space>.<address>` and custom display names under `pixel-mine.character-names.v1.["<space>","<address>"]`. Never break existing keys.

## 2. Portrait Sprite Atlas (`mods/pixel-mine/sprites/chibi/<id>/atlas.png`)
Source: `mods/pixel-mine/character-pack.js`
- **Format:** 8-bit RGBA PNG (`color_type = 6`, transparent background, crisp pixel edges, no semi-transparent halo fringe).
- **Dimensions:** **`512 × 768`** (`columns = 4`, `rows = 6`, `frameSize = 128`).
- **Row Contract:**
  | Row | State Key | `PACK_ANIMATIONS` Key | Columns | Frame Duration | Loop |
  | ---: | --- | --- | --- | ---: | :---: |
  | 0 | `idle` | `idle` | `0..3` | `350 ms` | Yes |
  | 1 | `work` | `work_loop` | `0..3` | `250 ms` | Yes |
  | 2 | `skill` | `skill_burst` | `0..3` | `170 ms` | No (one-shot) |
  | 3 | `happy` | `happy` | `0..3` | `200 ms` | No (one-shot) |
  | 4 | `blocked` | `blocked` | `0..3` | `300 ms` | Yes |
  | 5 | `error` | `error` | `0..3` | `380 ms` | No (one-shot) |
- **Readability:** Must read crisply when scaled to `62–68 px` (standard Cards/World) and `52 px` (`268 px` narrow sidebar).

## 3. Walk Cycle Atlas (`mods/pixel-mine/sprites/chibi/<id>/walk.png`)
Source: `mods/pixel-mine/world-walk.js`
- **Format:** 8-bit RGBA PNG (`color_type = 6`, valid PNG chunk CRCs verified at runtime by `validWalkPng`).
- **Dimensions:** **`512 × 256`** (`columns = 4`, `rows = 2`, `frameSize = 128`).
- **Row Contract:**
  - Row `0`: Facing **right** (4-frame stride cycle at `125 ms/frame`).
  - Row `1`: Facing **left** (4-frame stride cycle at `125 ms/frame`).
- **Foot Registration:** `footOffset` registered in both `WALK_ART` (`mods/pixel-mine/world-walk.js`) and `footing` (`mods/pixel-mine/scene.js`) must satisfy `|footOffset| <= 5` so ground contact shadows align identically with portrait Idle feet (target baseline `y ≈ 124`).
- **Windows Digest Fallback:** Register uppercase SHA-256 of `mods/pixel-mine/sprites/chibi/<id>/walk.png` in `SHIPPED_WORLD_DIGESTS` (`mods/pixel-mine/world-asset-digests.js`).

## 4. Premium RPG Card Artwork (`mods/pixel-mine/art/cards/`)
Source: `mods/pixel-mine/card-theme.js`, `mods/pixel-mine/card-view.js` & `scripts/build-card-art.py`
- **Card Stage Background (`<id>.png`):** **`160 × 106`**, 8-bit RGBA PNG (procedural Pillow art via `python scripts/build-card-art.py --only <id>`, leaving existing unrelated card PNGs untouched).
- **Card Frame Overlay (`<id>-frame.png`):** **`160 × 194`**, 8-bit RGBA PNG (octagonal bevel + corner ornaments kept inside narrow outer margin so text and controls stay unobstructed).
- **Shared Emblem Strip (`emblems.png`):** **`12 × N` wide by `12` high**, 8-bit RGBA PNG (`12×12` pixel emblem per character matching `cardThemeIds` index order; `card-view.js` renders width dynamically as `13 * cardThemeIds.length` so existing emblems never compress).
- **Palette Entry (`card-theme.js`):** `{ primary, secondary, surface, line, emblem, art, frame }`, calibrated for WCAG-readable contrast against Sakura Night (`#171326` chrome / `#F5F0FF` pale text).

## 5. VFX & Personality Hooks
- **`mods/pixel-mine/skill-vfx.js`:** Bounded pixel-primitive animations (`charge` `0..0.34`, `release` `0.34..0.67`, `impact` `0.67..1.0`, plus `happy` victory burst) inside `84×76`. Zero new timers.
- **`mods/pixel-mine/character-click-vfx.js`:** `CLICK_EFFECTS[<id>]` with `{ duration (450–700 ms), shape, colors, particles, ring }`. Supports arbitrary non-empty `colors` arrays (1, 2, or multi-color palettes) with `#F5F0FF` empty-palette fallback and `<= 36` projected pixels. Respects `DRAG_THRESHOLD_PX`, `400 ms` cooldown, and reduced motion.
- **`mods/pixel-mine/interaction.js`:** `PERSONALITY[<id>]` (`preferredInteraction`, `reactionStyle`, `effectColor`, `skillEffect`).

## 6. Packaging & Provenance
- Add new runtime files (`atlas.png`, `walk.png`, `<id>.png`, `<id>-frame.png`) to `RUNTIME_ALLOWLIST` in `scripts/package-release.py`.
- Record creator, tool, source inputs, license grant, originality verification, and SHA-256 digests in `ASSET_LICENSES.md`.
- Validate cleanly with `python scripts/validate-character.py --character <id>`.

## Phase 23 interactions

See [interaction-contract.md](interaction-contract.md) for saved version-1 profiles, shared reaction IDs and optional 512 x 640 interact.png export constraints. Standard atlas/walk characters remain valid.

## RC.5 optional Working artwork and gesture compatibility

Standard `atlas.png` and `walk.png` remain sufficient. Optional `work.png` is 512×128 RGBA8,
four 128×128 frames at 220 ms/frame, anchor `[64,123]`; register its digest and packaging
entry only when the owner has approved actual artwork. Read `world-work-art.js` for the
live contract. Missing/corrupt work artwork falls back to this character's own `work_loop`;
missing/corrupt `interact.png` uses the same character's shared reaction fallbacks.
No cross-character art substitution, new timers or mandatory optional sheets.
Validate personality exports with `--personality-profile`; initialization and reaction choice
are stable outside render. Preserve future schemas, reduced motion and saved overrides.
Current input contract: click-release focuses immediately; one press and drag picks up,
Escape cancels. No second click is required. See the interaction contract for profile enums,
locations, optional five-row interaction art, and disposable custom-pack acceptance.

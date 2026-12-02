# Pixel Mine — Project Status & Handover

This is the canonical engineering status document for **Pixel Mine for Herdr** (`https://github.com/darkness184/pixel-mine`). Future agents and contributors should read this file alongside [AGENTS.md](../AGENTS.md) and [ASSET_LICENSES.md](../ASSET_LICENSES.md) before starting work.

---

## Current Phase 23 checkpoint (2026-12-03)

RC.4 is published. Active branch: `feat/interactive-character-environment`, RC.5 in development.
Tasks 23A-23I accepted at runtime `516af19`; Task 23J.1 isolated integration is complete.
Verification: 500 tests, 19 custom extracted controller checks, 52 syntax checks, eight strict
characters, 103 unchanged PNGs, 16 themes, five periodic timers and six native mod checks.
The deterministic candidate has 185 files. See [Phase 23 handoff](phase-23/HANDOFF.md) and
[acceptance matrix](phase-23/ACCEPTANCE-23J1.md) for exact evidence and limitations.
Personal Herdr was upgraded in Task 23J.2 using the approved 19-add/10-replace plan,
verified backup and native hot reload. Personal integrations, preferences and live sessions
were preserved. Owner physical acceptance remains pending; Task 23J.3/23K and publication
are not executed or implicitly authorized.

The older release history below is retained as historical context; this block supersedes
its outdated active-branch/task statements.

## 1. Current Branch & Baseline

- **Published Pre-Release:** `v0.1.0-rc.3` (`main` at `9b6141f4cd4595287925a4a33b27370c685c44cf`)
- **Active Feature Branch:** `feat/hierarchical-agent-monitor` (branched from published `v0.1.0-rc.3` at `9b6141f`)
- **Previous Accepted Checkpoints:**
  - `2eef5ec` — Public `v0.1.0-rc.2` release (`Task 20C.2`)
  - `9b6141f` — Public `v0.1.0-rc.3` release (*Material & Adaptive Theme Update*)
  - `d48d7e8` — Phase 22 Hierarchical Global Agent Monitor implementation (`Task 22A–22E`, isolated integration `22F.1`, personal installation `22F.2`, and owner manual acceptance all passed)
- **Active Task:** `Task 22G` — `v0.1.0-rc.4` (*Global Agent Monitor*) release preparation complete locally (`RC.4 READY FOR PUBLICATION`; awaiting separate explicit publication approval).
- **Repository Separation:** The public `pixel-mine` repository remains independent from the private development repository (`PUBLIC_RELEASE_BUILD = true`).

---

## 2. Completed Tasks & Accepted Design Decisions

1. **Task 20A — Visual & Feature Parity Audit:** Identified visual regressions in `v0.1.0-rc.1` relative to the owner's original Pixel Mine experience.
2. **Task 20B — Original Artwork Recovery (`87c255e`):**
   - Restored six original ChatGPT-generated characters (`thunder` — *Thunder Kimono*, `amber` — *Amber Swordplay*, `lavender` — *Lavender Hacker*, `sakura` — *Sakura Mage*, `nao-star` — *Nao Star*, `luna-moon` — *Luna Moon*), original Sakura Island (`sakura-island-v3.png`), five occlusion masks, and `sky`/`horizon`/`ocean` backdrops byte-for-byte.
   - Retained original replacement `golden` — *Solar Lantern* (excluding *Golden Saiyan*) and preserved `prism-hanfu` — *Prism Hanfu* + Character Creator.
   - Restored matching VFX palettes, footing offsets, and world-depth coordinates. See [docs/ARTWORK-RECOVERY.md](ARTWORK-RECOVERY.md) and [ASSET_LICENSES.md](../ASSET_LICENSES.md).
3. **Task 20B.2 — UI/UX Polish & Theme Consistency (`206de1e`):**
   - Decoupled World scene selection from app theme so theme switches preserve Sakura Island and live World controller state without adding timers.
   - Polished Premium RPG Cards (`160 px` grid / `176 px` hero base height, corner emblems, `80/96 px` sprites preserved), Spaces height/scrolling, decorative shelf (`50 px`), and responsive sidebar widths (`350–600 px`).
   - Visual approval received for Premium Cards (P1), Theme Consistency (P2), and Responsive Layouts (P4).
4. **Task 20B.3 — Final Smart World Label Polish (`fa8c3d3`):**
   - Replaced unbounded viewport grid-scan label placement with bounded local radial search (`LABEL_MAX_DISPLACEMENT`) so labels never drift far from their actor or float over the ocean.
   - Added screen-space congestion awareness (per-actor local neighbor count + viewport label-footprint density) instead of relying solely on total registered workers:
     - **Sparse / uncrowded scenes:** retain compact readable character names.
     - **Crowded regions:** degrade ordinary `Idle` workers to compact neutral `14×14` status indicators and `Working` workers to purple-ringed `14×14` status indicators; keep `Selected` and `Hovered` in `full` two-line cards (with pointer-stable hover expansion) and `Blocked`/`Error` in dedicated amber/red `warning` / `warning-compact` badges (`! Blocked · <Name>`, `! Error · <Name>`, never middle-ellipsized `"! A...er"`).
   - Added deterministic duplicate-name disambiguation (`#1`, `#2`, ...) keyed to stable worker IDs (`pos.key`) while preserving custom user display names.
   - Enforced strict exclusion of invisible and out-of-viewport actors, zero canonical coordinate mutation, and sub-8 px movement hysteresis for jitter-free walking.
5. **Task 20C.1–20C.3 — `v0.1.0-rc.2` Published & Gallery-Verified (`2eef5ec`):**
   - Published `v0.1.0-rc.2` to `darkness184/pixel-mine` and verified Herdr Gallery refresh with all `44 / 44` verified artwork digests unchanged.
6. **Task 21A–21B — Universal Theme Compatibility (`f86cffb`) & Personal Runtime Upgrade:**
   - Restored universal light/dark theme compatibility across all 6 Herdr themes (`Pixel Mine`, `Graphite`, `Ink`, `Moss`, `Atom One Dark`, `Paper Light`) without breaking Cards, World, Pomodoro, or terminal readability; personal runtime upgrade accepted by owner.
7. **Task 21C–21D.1 — Custom Space Material Icons & Automatic Random Assignment (`feat/space-material-icons`):**
   - Added native per-Space material icon picker in [mods/pixel-mine-spaces/main.js](../mods/pixel-mine-spaces/main.js) and [mods/pixel-mine-spaces/space-icons.js](../mods/pixel-mine-spaces/space-icons.js) using all 24 supplied ChatGPT-generated pixel materials (`24px` + `48px` PNGs, `48` files, `115,873` bytes) grouped into `Ores`, `Crystals`, `Celestial`, and `Relics`, plus `Default / Initial` reset, compact `Random` shuffle button, tooltip suppression on open, and one-time unused-material auto-assignment for uninitialized/new Spaces.
   - Recorded provenance in [ASSET_LICENSES.md](../ASSET_LICENSES.md) and [docs/space-material-icons.json](space-material-icons.json); explicit owner redistribution approval under `Pixel Mine Artwork License` is requested before any public release.
8. **Task 21D.2 — Pixel Mine Character Theme Collection (`feat/space-material-icons`):**
   - Added 8 native character-inspired Herdr themes (`themes/pixel-mine-{thunder,golden,amber,lavender,sakura,nao-star,luna-moon,prism-hanfu}.json`) preserving original `themes/pixel-mine.json` (`9` total Pixel Mine themes), including light-mode `Sakura Blossom` and selective 7-color rainbow ANSI/status accents on `Prismatic Harmony`.
   - Extended the brand-bar `Theme` button in [mods/pixel-mine/main.js](../mods/pixel-mine/main.js) + [mods/pixel-mine/character-themes.js](../mods/pixel-mine/character-themes.js) into a compact native Character Theme Picker reusing existing character sprites, with 1-click access to native `Settings → Look` for built-in/third-party host themes and zero new artwork or periodic timers.

---

## 3. Relevant Source Files

- World label layout & placement: [mods/pixel-mine/world-ui-layout.js](../mods/pixel-mine/world-ui-layout.js)
- World stage & label rendering: [mods/pixel-mine/scene.js](../mods/pixel-mine/scene.js)
- Main host integration & hover/label state: [mods/pixel-mine/main.js](../mods/pixel-mine/main.js)
- World stage camera, depth, background & navigation: `mods/pixel-mine/world-{stage,camera,depth,background,navigation,motion-2d}.js`
- Premium RPG cards & themes: `mods/pixel-mine/card-{theme,view}.js`, `mods/pixel-mine/character-names.js`
- Label & UI polish tests: `tests/world-labels-20b3.test.mjs`, `tests/ui-polish-20b2.test.mjs`, `tests/world-polish-18.test.mjs`, `tests/world-hud.test.mjs`, `tests/world-ux-19c1.test.mjs`, `tests/polish.test.mjs`

---

## 4. Current Verification

- Task 21D.3 checkpoint: `471f5cb`; 431 automated tests, 8 strict characters, 3 installed mod checks and 92 PNG digests verified.
- Task 21D.4 adds sixteen native appearance variants across eight visible families. Existing IDs remain valid; `pixel-mine` is Sakura Dark and `pixel-mine-sakura` is Sakura Light, both palette files unchanged.
- Family selection configures both native per-layout slots without changing appearance. Light/Dark/System controls use guarded native settings APIs; System remains host-managed. Native Settings IDs determine Active, including built-in/third-party theme changes.
- Thunder uses `#0D0C14` / `#1C1728` / `#A06BFF` with silver-white highlights; Lavender uses cyan accents. Remaining approved Dark palettes and all artwork are preserved.
- Current validation: **440/440** automated tests; **8/8** strict characters; **42** production JS syntax checks; **3/3** source Herdr mod checks; **92/92** PNG digests unchanged. Strict public packaging double-build/extraction verification passes with **164 files**.
- Final verification, native captures, personal backup/install manifest and local commit are recorded under `scratch/task21d4/`; deterministic strict public candidate is `dist/pixel-mine-adaptive-themes-local.zip` (local only).

---

## 5. Known Limitations

- **Inherited Error Animation Frames:** Several restored original character Error rows repeat one drawing across four cells, matching the original private sheets; intentionally preserved.
- **Pending Manual Pointer Acceptance:** Automated verification covers logic, layout invariants, and CLI-driven native renders, which are **not** a substitute for manual owner pointer/hover/wheel testing in Herdr Desktop.

---

## 6. Roadmap and Publication Restrictions

- **Phase 21 (`v0.1.0-rc.3`):** Published (`9b6141f`).
- **Phase 22 (`v0.1.0-rc.4` — Global Agent Monitor):** Implementation (`d48d7e8`), isolated integration (`22F.1`), personal runtime installation (`22F.2`), owner manual acceptance, and local release preparation (`22G`) completed (`RC.4 READY FOR PUBLICATION`; awaiting explicit publication authorization).
- **Phase 23 — Interactive Character & Environment (targeting `v0.1.0-rc.5`):** Planned roadmap item only; not implemented.
- **Phase 24 — Performance & Scalability (targeting `v0.1.0-rc.6`):** Planned roadmap item only; not implemented.
- Do not push, publish, merge public `main`, or create/modify release tags (`v0.1.0-rc.1`–`v0.1.0-rc.4`) without explicit owner publication authorization.

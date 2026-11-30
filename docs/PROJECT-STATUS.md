# Pixel Mine — Project Status & Handover

This is the canonical engineering status document for **Pixel Mine for Herdr** (`https://github.com/darkness184/pixel-mine`). Future agents and contributors should read this file alongside [AGENTS.md](../AGENTS.md) and [ASSET_LICENSES.md](../ASSET_LICENSES.md) before starting work.

---

## 1. Current Branch & Baseline

- **Published Pre-Release:** `v0.1.0-rc.2` (`main` at `2eef5ec`, Herdr Gallery verified)
- **Active Feature Branch:** `feat/space-material-icons` (branched from `fix/universal-theme-compatibility` at `f86cffb`)
- **Previous Accepted Checkpoints:**
  - `2eef5ec` — Public `v0.1.0-rc.2` release (`Task 20C.2`)
  - `f86cffb` — Universal theme compatibility fixes (`Task 21A`, personal runtime upgrade accepted in `Task 21B`)
- **Active Task:** `Task 21C` — Custom Space Material Icons (local candidate pending owner visual/interactive acceptance and pre-release artwork redistribution confirmation)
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

## 4. Verification Baseline (Post-Task 20C.1)

- **Automated Node Test Suite:** `408 / 408` passing (`0` failed, `0` skipped)
- **Strict Character Validation (`scripts/validate-character.py --all`):** `8 / 8` passing (`0` errors, `0` warnings)
- **Herdr Mod Checks (`herdr-app check`):** `3 / 3` passing on checkout and on clean extracted `pixel-mine-v0.1.0-rc.2.zip` (`mods/pixel-mine`, `mods/pixel-mine-spaces`, `mods/pixel-mine-effects`)
- **Production JS Syntax (`node --check`):** `40 / 40` passing
- **Artwork Integrity:** All `44 / 44` runtime PNG SHA-256 digests unchanged from `87c255e`
- **Strict Public Packaging (`scripts/package-release.py --profile public`):** `pixel-mine-v0.1.0-rc.2.zip` (`98` runtime files, `9,037,685` bytes, SHA-256 `AEAB2A8AFF4CFD6FC9B887BC23C0B5A5977B3A64088CBDBBB54F5C6852E5B881`, deterministic double-build and clean extraction verified)
- **Native Runtime Checks:** Isolated Herdr Desktop `0.1.18` media captures completed with `0` reported host errors (`errors: []`)

---

## 5. Known Limitations

- **Inherited Error Animation Frames:** Several restored original character Error rows repeat one drawing across four cells, matching the original private sheets; intentionally preserved.
- **Pending Manual Pointer Acceptance:** Automated verification covers logic, layout invariants, and CLI-driven native renders, which are **not** a substitute for manual owner pointer/hover/wheel testing in Herdr Desktop.

---

## 6. Next Tasks & Publication Restrictions

**Pre-Publication Gates (Pending Explicit Owner Confirmation):**
1. **Manual Owner Interaction Acceptance:** Confirm real pointer hover, click-selection, wheel zoom, and pan drag in the isolated interactive test profile (do not assume passed from automated tests).
2. **Final Artwork Rights Sign-Off:** Confirm owner satisfaction with the recorded targeted provenance review for **Thunder Kimono** and the five other restored ChatGPT-generated characters in [ASSET_LICENSES.md](../ASSET_LICENSES.md) and [docs/artwork-recovery.json](artwork-recovery.json).
3. **Explicit Publication Authorization (`Task 20C.2`):** Only after explicit owner approval, merge `fix/original-artwork-recovery` into `main`, tag `v0.1.0-rc.2`, push to `darkness184/pixel-mine`, publish the GitHub pre-release with verified ZIP/manifest/checksum/notes, upload `docs/media/github-social-preview.png` to GitHub Social Preview, and verify Herdr Gallery refresh.

**Restrictions:**
- Do **not** push to GitHub, modify `main` branches, create/move/replace release tags, publish `v0.1.0-rc.2`, regenerate approved artwork, or modify the user's regular Herdr installation without explicit owner instruction.

# Pixel Mine — Project Status & Handover

This is the canonical engineering status document for **Pixel Mine for Herdr** (`https://github.com/darkness184/pixel-mine`). Future agents and contributors should read this file alongside [AGENTS.md](../AGENTS.md) and [ASSET_LICENSES.md](../ASSET_LICENSES.md) before starting work.

---

## 1. Current Branch & Baseline

- **Target Release:** `v0.1.0-rc.2` (published pre-release remains `v0.1.0-rc.1`)
- **Active Development Branch:** `fix/original-artwork-recovery`
- **Previous Accepted Checkpoints:**
  - `87c255e` — Original artwork recovery (`Task 20B`)
  - `206de1e` — UI/UX polish & theme consistency (`Task 20B.2`)
  - `fa8c3d3` — Final Smart World Label polish (`Task 20B.3`)
- **Latest Completed Task:** `Task 20C.1` — Final `v0.1.0-rc.2` Release Preparation (local release candidate checkpoint on `fix/original-artwork-recovery`, feature freeze active)
- **Repository Separation:** The public `pixel-mine` repository remains independent from the private development repository.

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
5. **Task 20C.1 — Final `v0.1.0-rc.2` Release Preparation (Feature Freeze Active):**
   - Preserved `fa8c3d3` runtime implementation and all `44 / 44` verified artwork digests unchanged.
   - Refreshed all public media assets from clean native Herdr Desktop `0.1.18` renders on synthetic workspaces: `preview.png`, `docs/media/cards-showcase.png`, `docs/media/world-showcase.png`, `docs/media/gameplay-demo.gif`, `docs/media/character-creation-demo.gif` (Steps 5–6), `docs/media/github-social-preview.png`, and `docs/media/launch-demo.mp4`.
   - Updated version metadata, `README.md`, `RECIPE.md`, `ASSET_LICENSES.md`, `docs/ROADMAP.md`, `.github/ISSUE_TEMPLATE/bug_report.yml`, and created [docs/RELEASE-NOTES-v0.1.0-rc.2.md](RELEASE-NOTES-v0.1.0-rc.2.md).
   - Built deterministic strict public release package `pixel-mine-v0.1.0-rc.2.zip` (`98` runtime files, `9,037,685` bytes, SHA-256 `AEAB2A8AFF4CFD6FC9B887BC23C0B5A5977B3A64088CBDBBB54F5C6852E5B881`, deterministic double-build and clean extracted mod checks passing).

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

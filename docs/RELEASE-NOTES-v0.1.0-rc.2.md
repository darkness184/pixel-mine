# Pixel Mine `v0.1.0-rc.2` — Release Candidate Notes

> **Your agents. Your characters. Your world.**
> *From one sentence to a playable character.*

**Pixel Mine `v0.1.0-rc.2`** restores the original Sakura Island diorama and original chibi character artwork, introduces compact Premium RPG Cards, decouples Sakura Island World from app theme changes, and adds congestion-aware **Adaptive Smart World Labels** — all backed by **408 passing automated tests** and strict public artwork provenance verification.

---

## What's New in `v0.1.0-rc.2`

- **Restored Original Sakura Island:** Byte-for-byte restoration of the original `1536×1024` Sakura Island diorama, five matching foreground depth occlusion masks (Torii arch, Torii pillars, red bridge railing, west sakura canopy), and seamless `sky`/`horizon`/`ocean` backdrops with synchronized depth coordinates.
- **Restored Original Character Artwork:** Restored original owner-confirmed ChatGPT-generated sprite atlases, directional Walk cycles, cards, footing offsets, and palettes for **Thunder Kimono**, **Amber Swordplay**, **Lavender Hacker**, **Sakura Mage**, **Nao Star**, and **Luna Moon** — paired with cleared **Solar Lantern** and **Prism Hanfu**.
- **Eight Selectable Characters:** Full roster support for `Thunder Kimono`, `Solar Lantern`, `Amber Swordplay`, `Lavender Hacker`, `Sakura Mage`, `Nao Star`, `Luna Moon`, and `Prism Hanfu`, with stable character IDs so existing user picks never break.
- **Improved Premium RPG Cards (~19% Shorter):** Compact card geometry (`160 px` grid / `176 px` hero base height, approximately `19%` shorter than `v0.1.0-rc.1`), top-left corner emblems, cleaner card typography with accessible identity tooltips, preserved `80 px` grid / `96 px` hero portraits, and content-driven Codex quota rows.
- **Theme-Independent World Rendering:** Switching Herdr Desktop themes or light/dark appearance keeps **Sakura Island World** and live worker activity running seamlessly without suspending animations or adding timers (Legacy Phase 2 World remains available as an explicit preference via `"pixel-mine.world-stage.v1": false`).
- **Adaptive Smart World Labels:** Screen-space congestion-aware World labels keep readable compact names in sparse scenes while degrading crowded ordinary `Idle` and `Working` workers to clean `14×14` neutral/purple status dots, highlighting `Blocked` (amber) and `Error` (red) with full readable warning badges (zero `"! A...er"` middle-ellipsis truncation), enforcing bounded local placement (zero ocean drift), disambiguating duplicate characters (`#1`, `#2`, …) by stable worker ID, and keeping walking labels jitter-free.
- **Improved Responsive Layout:** Content-aware Spaces panel sizing, a streamlined `50 px` decorative World shelf, and verified legibility across `350–600 px` sidebar widths and short desktop windows.
- **Built-In Character Creation Skill:** Natural-language `.agents/skills/pixel-mine-character-creator/SKILL.md` supporting English and Vietnamese prompts, mandatory visual approval gates, copy-ready external prompts when image generation is unavailable, and strict `scripts/validate-character.py` contract validation.
- **408 Passing Automated Tests & Strict Packaging:** `408 / 408` Node tests passing, `8 / 8` strict character validations (`0` warnings), `3 / 3` `herdr-app check` passes, `40 / 40` JS syntax checks, `44 / 44` verified runtime PNG SHA-256 digests, and deterministic public ZIP packaging.

---

## Install

### Option 1 — Via Herdr Gallery
Paste into a coding agent inside Herdr Desktop:
```text
Read ~/.config/herdr-app/AGENTS.md, then add this layout: https://github.com/darkness184/pixel-mine/tree/main
```

### Option 2 — Via Deterministic Release Archive (`pixel-mine-v0.1.0-rc.2.zip`)
1. Download `pixel-mine-v0.1.0-rc.2.zip` and `pixel-mine-v0.1.0-rc.2.manifest.json`.
2. Verify the archive SHA-256 checksum against the release manifest (or `pixel-mine-v0.1.0-rc.2.sha256.txt`).
3. Extract into a temporary folder and copy `layouts/`, `themes/`, and `mods/` non-destructively into `~/.config/herdr-app` (or `$HERDR_APP_HOME`).
4. Validate all three mods and switch layouts:
   ```sh
   herdr-app check "<appHome>/mods/pixel-mine"
   herdr-app check "<appHome>/mods/pixel-mine-spaces"
   herdr-app check "<appHome>/mods/pixel-mine-effects"
   herdr-app do layout.switch --name pixel-mine
   ```

---

## Known Limitations

- **Inherited Error Row Frames:** Several restored original character sheets repeat a single drawing across the four cells of Row 5 (`error`), matching the original artwork faithfully; this limitation is intentionally preserved without redrawing.
- **Platform Verification:** Verified natively on **Herdr Desktop `0.1.18`** on Windows (`0.1.16` pointer compatibility preserved). macOS and Linux have not yet been verified on native hardware; community reports are welcome.
- **Optional Local Codex Quota Bars:** Requires Python 3 (stdlib only) and a local signed-in `codex` CLI; remote panes omit quota bars, and unsupported third-party CLI quota probes remain disabled in public builds.
- **Character Creator Repository Requirement:** A Herdr Gallery install copies only `layouts/`, `themes/`, and `mods/` — clone the repository locally to run `.agents/skills/pixel-mine-character-creator/SKILL.md`, `scripts/validate-character.py`, and the test suite.

---

## Licensing & Artwork Provenance

Software and visual artwork remain strictly separated:
- **Original Pixel Mine software & procedural artwork:** `MIT` ([LICENSE](../LICENSE), [LICENSES/MIT.txt](../LICENSES/MIT.txt))
- **Spaces sidebar mod (`mods/pixel-mine-spaces/`):** `Apache-2.0` ([LICENSES/Apache-2.0.txt](../LICENSES/Apache-2.0.txt), [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md))
- **Official character & island artwork:** Separate free-use permission under [LICENSES/ARTWORK-LICENSE.txt](../LICENSES/ARTWORK-LICENSE.txt) (NOT open-source artwork; standalone commercial redistribution reserved) with all `44 / 44` runtime PNG digests cataloged in [ASSET_LICENSES.md](../ASSET_LICENSES.md) and [docs/artwork-recovery.json](artwork-recovery.json).

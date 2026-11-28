# Pixel Mine `v0.1.0-rc.1` — Public Gallery Release Candidate Notes

> **Your agents. Your characters. Your world.**
> *From one sentence to a playable character.*

Pixel Mine is an open-source layout and **Sakura Night** companion theme for **Herdr Desktop** that turns your live coding agents into animated pixel-art RPG characters — complete with **Premium RPG Cards**, an interactive 2.5D **Sakura Island World**, a pinned **Pomodoro Focus** timer with ore rewards, and a built-in **Natural-Language Character Creation Skill**.

---

## Highlights

- **AI-Powered Character Creator (`.agents/skills/pixel-mine-character-creator/`):** Describe an original character in plain English or Vietnamese (*"Create a new character for Pixel Mine. A white-haired ice mage with a floating crystal and snowflake magic."*). Compatible agents auto-discover live sprite, Walk-cycle, Premium RPG Card, and VFX contracts, pause for visual approval before generating sheets, provide copy-ready external prompts when image generation is unavailable, and validate every file with `scripts/validate-character.py`.
- **Premium RPG Cards:** Adaptive 1/2/3-column grid (hero card for 1 worker) with elemental card stages, beveled frames, `12×12` pixel emblems, animated portraits, custom Unicode display names (`✎`), character picker (`▾`), independent semantic status pills, and optional local Codex usage meters (`5h` & `Week`).
- **Living Sakura Island 2.5D World:** Interactive pixel-art island with seamless sky/ocean extensions, 5 foreground depth occlusion masks (Torii gate, bridge railing, sakura canopy), drag-pan, cursor-centered zoom, Fit Island, Overview / Explore / Follow camera modes, 4 autonomous workplaces, social meetups, landmark visits, and character-specific pixel click reactions.
- **Pomodoro Focus & Visual Controls:** Pinned 25/5/15-minute Focus/Break timer with ore rewards that stays independent of live agent statuses across Spaces, plus an **Effects** dialog (`Ambient Effects`, `Character Interactions`, `World Skill Effects`) and full `reducedMotion` support.
- **Clean Open-Source License Hygiene:** MIT for verified original Pixel Mine software, Apache-2.0 preserved for adapted `mods/pixel-mine-spaces/`, third-party notices bundled (`Herdr Desktop`, `Pixel HQ`), and separate per-asset provenance in `ASSET_LICENSES.md`.

---

## Install

### Via Herdr Gallery (once indexed)
```text
Read ~/.config/herdr-app/AGENTS.md, then add this layout: herdr.dev/layouts/darkness184/pixel-mine
```

### Via Deterministic Release Archive (`pixel-mine-v0.1.0-rc.1.zip`)
Extract into a temporary directory, verify SHA-256 against `pixel-mine-v0.1.0-rc.1.manifest.json`, copy `layouts/`, `themes/`, and `mods/` non-destructively into `~/.config/herdr-app`, run `herdr-app check` on all three mods, and run `herdr-app do layout.switch --name pixel-mine`.

---

## Compatibility & Notes

- **Verified host:** Herdr Desktop `0.1.18` on Windows (`0.1.16` pointer compatibility preserved). macOS and Linux testers are welcome!
- **Character Creator workflow:** Herdr Gallery installs copy only `layouts/`, `themes/`, and `mods/` — clone this repository to use `.agents/skills/pixel-mine-character-creator/SKILL.md`, `scripts/validate-character.py`, and `tests/`.
- **Public provider scope:** Optional local Codex quota bars are included; optional Antigravity (`agy`) CLI quota probing is excluded from public builds pending provider terms review.

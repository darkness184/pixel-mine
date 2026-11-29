# Pixel Mine Roadmap

## Included in `v0.1.0-rc.2` *(Local Release Candidate)*

- **Restored Original Visual Quality:** Original Sakura Island diorama, five matching occlusion masks, seamless backdrops, and six restored original characters (`Thunder Kimono`, `Amber Swordplay`, `Lavender Hacker`, `Sakura Mage`, `Nao Star`, `Luna Moon`) alongside cleared `Solar Lantern` and `Prism Hanfu`.
- **Compact Premium RPG Cards (~19% Shorter):** Top-left corner emblems, cleaner card typography with tooltips, `160 px` grid / `176 px` hero base height, and preserved `80/96 px` sprites.
- **Theme-Independent World Rendering:** Sakura Island stays active across Herdr themes and light/dark appearances without suspending World activity (Legacy Phase 2 World remains available as an explicit opt-in).
- **Adaptive Smart World Labels & Responsive Sidebar Polish:** Screen-space congestion-aware status indicators, high-contrast amber/red `Blocked`/`Error` badges, bounded local placement (zero ocean drift), duplicate `#1/#2` disambiguation, content-aware Spaces height, and a `50 px` decorative shelf.

---

## Included in `v0.1.0-rc.1`

- **Sakura Night Theme & Sidebar Layout:** Deep plum surfaces, violet/sakura/amber accents, Spaces sidebar, terminal framing, and pinned Pomodoro Focus timer with ore rewards.
- **Premium RPG Cards:** Adaptive 1/2/3-column card layout (hero card for a single agent), elemental backgrounds and beveled frames, `12×12` pixel emblems, custom Unicode display names (`✎`), character picker (`▾`), independent live status pills, and optional local Codex quota bars (`5h` & `Week`).
- **Sakura Island 2.5D Living World:** Interactive pixel-art island with seamless sky/ocean backdrop extensions, 5 foreground depth occlusion layers, drag-to-pan, cursor-centered zoom, Overview/Explore/Follow camera modes, 4 autonomous workplaces, idle social meetups, landmark visits, and character click reactions.
- **Natural-Language Character Creation Skill:** Built-in `.agents/skills/pixel-mine-character-creator/` workflow, art templates, Pillow cleanup procedure, and zero-dependency `scripts/validate-character.py` validator.
- **Effects & Accessibility Controls:** Independent Effects toggles (`Ambient Effects`, `Character Interactions`, `World Skill Effects`), full `reducedMotion` support, and automatic Legacy World fallback on non-Sakura themes.

---

## Upcoming Milestones (Post-`v0.1.0-rc.1`)

- **Cross-Platform Native Verification:** Community verification and polish on macOS and Linux Herdr Desktop builds.
- **Community Character Showcase:** Lightweight gallery/showcase workflow highlighting accepted community-contributed original characters.
- **Phase 4 Declarative Character SDK:**
  - Replace static multi-file registration tables with a single declarative per-character manifest schema.
  - Decouple `emblems.png` strip ordering into per-character emblem assets or manifest-indexed atlases.
  - Support dynamic World spawn expansion beyond the current `7` grounded `ISLAND_SPAWNS` anchors.
- **Optional User-Configurable Telemetry Controls:** User-facing toggle for local CLI quota and terminal model footer probes.

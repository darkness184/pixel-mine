# Pixel Mine Roadmap

## Included in `v0.1.0-rc.2` *(Published)*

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
- **Effects & Accessibility Controls:** Independent Effects toggles (`Ambient Effects`, `Character Interactions`, `World Skill Effects`), full `reducedMotion` support, and explicit Legacy World scene support.

---

## Phase 21 — Adaptive Themes and rc.3

- Complete Space materials and random material assignment.
- Eight character theme families with sixteen native Light/Dark variants; retain every existing theme ID and both Sakura palettes.
- Responsive family picker, native System appearance, accessible terminal/UI palettes and verified personal hot reload.
- Owner interaction/visual acceptance and explicit release authorization, then release `v0.1.0-rc.3`. This task does not publish it.

## Phase 22 — Global Agent Monitor across Spaces

- Plan and build a global view of agents across Spaces while keeping scope and current-Space activity clear.
- Pending future requirements and authorization; no implementation in Task 21D.4.

## Phase 23 — Interactive Characters and Environment

- Extend character and environment interaction following owner-approved designs.
- Preserve navigation, workplace behavior and artwork integrity. No implementation in Task 21D.4.

## Phase 24 — Performance Benchmark, Rendering Optimization and Scalability Validation

- Establish representative benchmarks, measure rendering costs and validate scalability before optimization.
- No implementation or new monitoring timers in Task 21D.4.

## Longer-term considerations

- Cross-platform native verification on macOS and Linux.
- Community character showcase and declarative character pack registration.
- User-configurable local quota/terminal metadata controls.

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

## Phase 21 — Adaptive Themes and `v0.1.0-rc.3` *(Published)*

- Published `v0.1.0-rc.3` (*Material & Adaptive Theme Update*, `9b6141f`) with 24 Space materials, automatic/random assignment, 8 adaptive character theme families (16 Light/Dark variants), and simplified README.

## Phase 22 — Global Agent Monitor (`v0.1.0-rc.4` — Published)

- Hierarchical Space Tree inside the Spaces sidebar with cross-Space local agent visibility, static character portraits, semantic status counts, adaptive provider/Codex model metadata, single-click local terminal navigation, Native Order / Attention First sorting, and persistent per-Space preferences.
- Implementation (`d48d7e8`), isolated integration (`22F.1`), personal installation (`22F.2`), owner manual acceptance, and local RC.4 release preparation (`22G`) completed; RC.4 is published.

## Phase 23 — Interactive Character & Environment *(`v0.1.0-rc.5` Published — Phase closed)*

- Complete: persistent personalities and shared reactions, click/drag pickup, expanded islands, swimming, demand-driven two-passenger ferry, dedicated interaction/Working animations, Working Aura, identity modes and continuous panorama.
- Complete: native desktop controls, responsive independent application/World zoom, background seam fixes and capability-aware opaque restoration. Owner final acceptance passed at `bdcfabb`.
- Task 23K.2 published the approved prerelease at `da378ae` with annotated tag `v0.1.0-rc.5`; release CI and downloaded artifact verification passed. Subsequent publication records are documentation-only. Phase 23 is closed; runtime/art remain frozen.
- Official ZIP: 203 files, 17,584,243 bytes, SHA-256 `83897C06394E8F33BEC985825BA0C022EB29F3EFF80817EAE7D4A0F361C90871`. See the Phase 23 handoff for links, evidence and known limitations. Gallery catalog visibility remains unconfirmed; no duplicate submission.

## Phase 24 — Performance & Scalability *(`v0.1.0-rc.6` published — phase closed)*

- Benchmarked RC.5 and reduced specific World label, workplace planning, sprite and update costs. Published RC.6 after isolated endurance and physical functional acceptance. The 32-agent World stress target remains unmet, with no production cap.
- The [Phase 24 handoff](phase-24/HANDOFF.md) records release verification, the foreground endurance waiver and remaining measurement limitations.

## Phase 25 — History and privacy cleanup *(Closed)*

- Preserved published history and release tags. Reconstructed the local Phase 24 series, corrected unpublished privacy findings, and published the verified series by fast-forward. The [commit and evidence policy](../CONTRIBUTING.md#5-commit-and-evidence-policy) remains in effect.

## Phase 26: Native hierarchy discovery *(Complete)*

- Verified Herdr runtime discovery, scoped terminal identity, native launch parents, pane-less Peek, and terminal label round trips. The approved design keeps Pixel Mine generic and runner-agnostic, independent of private workflows.

## Phase 27: Native Agent Hierarchy and Optional Labels *(Closed)*

- Opt-in Hierarchy shows native launch trees, supports exact local pane focus and pane-less Peek, and preserves Classic. Spaces now uses an adaptive default capped at 360 px and respects saved sizes.
- Optional display-name and free-text role labels are installed and accepted at `85d5739`. The [label guide](TERMINAL-LABELS.md) is at `29535b8`.
- Declared relationships remain deferred until reliable native execution identity is available. No external orchestration integration is planned for this scope.
## Phase 28: RC.7 release engineering *(Closed)*

- Published and verified RC.7 with per-Space native Hierarchy, local pane focus and Peek, descriptive labels, adaptive Spaces sizing, and collision-safe installation and recovery. See the [release closeout](phase-28/HANDOFF.md).

## Proposed next direction: performance and scalability review

- Establish a matched RC.7 baseline first. Use healthy foreground Cards and World workloads to measure resource costs, then reproduce dense World startup separately.
- Proceed with one measured optimization only when the baseline identifies material user impact and a safe implementation path. Visibility-aware rendering and Card virtualization remain conditional on reliable host capabilities. See the [proposed sequence and acceptance criteria](phase-28/HANDOFF.md#proposed-performance-follow-up).

## Longer-term considerations

- Cross-platform native verification on macOS and Linux.
- Community character showcase and declarative character pack registration.
- User-configurable local quota/terminal metadata controls.

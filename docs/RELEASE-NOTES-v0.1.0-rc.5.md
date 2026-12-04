# Pixel Mine v0.1.0-rc.5 — World Experience

**Pre-release.**

## World Experience

- Context-aware reactions and persistent personality profiles, with editing, randomization and reset. Characters react to mouse proximity, become shy, avoid or hide, and interact socially.
- Click a sprite to focus its terminal immediately on release. Press once and drag at least 6 logical pixels to pick it up instead; Escape cancels. No second click or hold delay is required. Native agent status remains authoritative, independent of interaction state.
- Expanded Sakura Island and Quiet Hideout Island with recognizable functional locations, favorite/disliked places, swimming and automatic safe shore recovery.
- Demand-driven ferry dispatch and return travel, two-passenger capacity and seated presentation.
- Eight dedicated interaction atlases (160 cells) and eight dedicated Working atlases (32 frames), configurable Working Aura, Minimal/Hidden/Full identity modes and readable provider abbreviation badges.
- Continuous panorama rendering preserves the accepted island artwork and zoomed-out backdrop.

## Desktop and appearance

- Right-click empty header space opens the existing new-terminal menu; terminal-tab context menus remain intact.
- Application-wide native zoom commands and Ctrl + wheel over supported Pixel Mine surfaces. Application zoom and World camera zoom remain independent.
- Responsive Cards and World, correct viewport projection and HUD anchors, full background coverage and corrected fractional-zoom texture seams.
- Capability-aware transparency controls, concise unsupported-platform messaging and safe, repeatable Restore Opaque. Saved appearance preferences, custom RGB colors and themes are preserved. Supported environments retain the full transparency implementation; genuine Windows desktop transparency and background blur are **not** working features on the tested host.

## Character Creator

Existing and custom packs remain functional with their own standard `atlas.png` and `walk.png`. Shared reactions reuse that character's artwork. Dedicated `interact.png` (512×640) and `work.png` (512×128) are optional; missing or invalid optional artwork falls back safely. Personality/interaction profile validation, stable selection and reduced-motion behavior are covered. Create characters in a repository checkout using the existing Character Creator skill, not by editing personal settings or the public roster directly.

## Preserved features

Global Agent Monitor, hierarchical Spaces, exact local pane navigation, custom names and assignments, Space materials, eight Light/Dark theme families (sixteen variants), Current-Space Cards and World, camera controls, effects, Pomodoro and public/private provider boundaries remain intact. Remote agent navigation remains read-only where unverified. Reported provider/model labels are metadata, not proof of foreground task activity or independently verified model freshness; effort is not inferred.

## Compatibility and installation

The final RC.5 runtime is validated on **Herdr Desktop 0.1.19 for Windows**. Use 0.1.19 as the supported minimum for this release: its native zoom/settings, window-pointer callbacks and layout APIs are the validated host contract. Earlier Phase 23 work used 0.1.18; that historical evidence is not final-package compatibility certification. API introduction versions have not been established, so no lower functional minimum is claimed. Final 0.1.18, 0.1.20/newer, macOS and Linux compatibility is unverified. No host update is bundled or performed.

Use the official `pixel-mine-v0.1.0-rc.5.zip`, adjacent `.manifest.json` and `.sha256.txt`. Verify SHA-256 before extracting. Follow [RECIPE.md](../RECIPE.md) for non-destructive installation and backup. Preserve existing layouts, settings/shared preferences, active sessions and personal provider integrations. Never overwrite a personal `provider-scope.js` with public defaults during an upgrade. The public package sets `PUBLIC_RELEASE_BUILD = true` and excludes personal/private configuration and QA tooling. Gallery installs continue to follow the repository's existing `main` workflow after publication; no Gallery update is made by this preparation task.

## Known limitations and coverage

- On tested Windows Herdr Desktop 0.1.19, genuine desktop transparency and background blur are unavailable upstream. Unsupported controls are guarded; saved preferences remain available for future supported hosts. Restore Opaque cleans unsupported layout settings and confirms an already-opaque layout without rewriting it.
- Ctrl + wheel over native terminal panes and unsupported host-owned overlays is unavailable. Native keyboard zoom shortcuts remain available; owner acceptance passed for supported Pixel Mine surfaces.
- Swimmer pickup near the extreme bottom viewport boundary can be unreliable. Legacy E2E-B2, E2E-B3 and E2E-C1 have coordinate, timing or stochastic reliability limitations; they are not advertised as uniformly passing.
- Deterministic native two-passenger ferry lifecycle passed. Naturally occurring simultaneous boarding in the owner's personal runtime remains unobserved.
- The full automated zoom-rendering matrix used Windows DPI **100%**. Final owner zoom acceptance passed. A focused native **150% DPI** smoke check passed at application zoom 70/100/120%, including narrow/short layouts and pickup/release; the complete nine-level **150% DPI** matrix remains outstanding. Separate appearance observations do not substitute for that matrix.
- Phase 24 will benchmark resource costs and scalability. No unmeasured CPU, RAM or FPS improvement is claimed.

## Developer tooling and validation

Reusable isolated Windows native E2E infrastructure, deterministic artwork checks and panorama generation, native pixel-level seam detection and expanded controller regressions support this release. Developer tools and review evidence are not bundled in the runtime ZIP.

Release gates: at least 536 Node tests, four Python detector tests, 55 production syntax checks, eight strict character validations, three source and three extracted-package native mod checks, 114 approved PNG digests, sixteen themes, five periodic timers, panorama verification, public privacy checks and deterministic double-build equality. Exact final results, package bytes/checksum and evidence classifications are recorded in `docs/phase-23/RELEASE-23K1.md` in the repository. Historical native evidence is reused only for unchanged code/assets; owner physical acceptance is recorded separately from automation.

## Licensing

Original software is MIT; adapted Spaces code preserves Apache-2.0 and required notices. Official visuals retain the separate **Pixel Mine Artwork License**; they are not blanket MIT or CC-licensed. See the bundled `ASSET_LICENSES.md`, `LICENSE`, `LICENSES/` and `THIRD_PARTY_NOTICES.md`. No new artwork or license grants are introduced.

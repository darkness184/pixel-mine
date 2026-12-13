# Changelog

## v0.1.0-rc.8: World Performance & Stability Update

- Staged World initialization in bounded slices with private draft state, atomic commit, `Preparing World` status, and `Retry` / `Return to Cards` recovery.
- Incremental obstacle sorting and exact-input label layout reuse in World view, preserving exact label placement and warning badges without retaining host UI elements.
- Bounded post-commit route scheduling across Idle, Social, Activity, and Co-op opportunities with oldest-due fairness and zero new periodic timers.
- Collision-safe archive installation and scoped 7-file RC.7-to-RC.8 upgrade and rollback.

See the [RC.8 release notes](docs/RELEASE-NOTES-v0.1.0-rc.8.md) for verified performance evidence, qualified foreground endurance acceptance, compatibility, and limitations.

## v0.1.0-rc.7: Native Agent Hierarchy

- Per-Space Hierarchy opt-in, exact local pane focus, and pane-less Peek.
- Adaptive Spaces height, clearer focus and nesting, and optional native terminal aliases and roles.
- Collision-safe archive installation and file-scoped RC.6 upgrade and recovery.

See the [RC.7 release notes](docs/RELEASE-NOTES-v0.1.0-rc.7.md) for compatibility and limitations.

## v0.1.0-rc.6 ? Performance Refinement & Stability

- Reduced measured World label collision time by 81.3?85.6% and workplace planning time by about 4% in deterministic replay.
- Reduced plain World portraits from three native nodes to two. Removed a redundant pickup redraw and reduced unused World model-label and disabled-effect work.
- Completed six isolated 30-minute endurance runs and passed eight physical owner checks. Foreground endurance was waived. Desktop CPU was approximately unchanged during endurance testing.

See [complete RC.6 release notes](docs/RELEASE-NOTES-v0.1.0-rc.6.md) for evidence and limitations.

## v0.1.0-rc.5 — World Experience

- Persistent character personalities, proximity and environmental reactions, single-click terminal focus, and single-press drag pickup with Escape cancellation.
- Expanded Sakura Island and Quiet Hideout Island, swimming with shore recovery, and demand-driven two-passenger ferry travel.
- Dedicated interaction and Working animations, configurable Working Aura, identity modes and provider badges; optional artwork for compatible custom packs.
- Native application zoom on supported Pixel Mine surfaces, responsive Cards/World, corrected viewport projection, HUD placement and panorama seams.
- Capability-aware appearance controls and idempotent opaque-layout restoration that preserves saved preferences.
- Developer validation adds Windows native E2E infrastructure, deterministic panorama verification and pixel-level seam detection.

See [complete RC.5 release notes](docs/RELEASE-NOTES-v0.1.0-rc.5.md) for compatibility, coverage and known limitations.

## v0.1.0-rc.4 — Global Agent Monitor

Published: Hierarchical Space Tree, cross-Space agent visibility, direct local terminal navigation, per-Space sorting and persistent expansion preferences. See [RC.4 notes](docs/RELEASE-NOTES-v0.1.0-rc.4.md).

## Earlier releases

- rc.3: Space materials and eight adaptive character theme families.
- rc.2: Original artwork recovery, compact Cards, theme-independent World and adaptive labels.
- rc.1: Initial Pixel Mine layout, Cards, Sakura Island, effects and Pomodoro.

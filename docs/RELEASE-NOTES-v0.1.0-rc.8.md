# Pixel Mine v0.1.0-rc.8: World Performance & Stability Update

*(Draft for owner review — not yet tagged or published.)*

Release candidate. This release closes the Phase 29 performance and stability
series on top of RC.7, improving dense World startup reliability and smoothing
post-commit World rendering while preserving all existing artwork, animations,
themes, Hierarchy features, and interactive controls.

## What changed since v0.1.0-rc.7

- **Staged World initialization & loading recovery:** Cold World startup now
  plans workplace routes cooperatively in bounded slices inside a private draft
  controller, committing complete World state atomically rather than blocking
  a single native Render callback. A minimal `Preparing World` state with
  bounded `Retry` (up to 3 attempts per activation, 4-second deadline) and
  `Return to Cards` recovery handles stalled or cancelled startups cleanly.
- **Exact-input label layout reuse & incremental obstacle sorting:** World
  label placement now maintains an incrementally sorted obstacle list per pass
  and reuses the previous plain-JS placement result when all layout inputs are
  identical, preserving exact label positions and warning badges without
  retaining host UI elements.
- **Bounded post-commit route scheduling:** Idle, Social, Activity, and Co-op
  route planning now share a cooperative per-Render soft budget with
  oldest-due fairness, live occupancy revalidation, and automatic cancellation
  on actor, status, Space, or view changes.
- **Preserved footprint:** Zero new periodic timers (5 preserved), zero new
  artwork files (114 PNGs unchanged), zero theme or layout changes (16 themes
  and `layouts/pixel-mine.json` unchanged). Only 7 JavaScript files under
  `mods/pixel-mine/` change relative to RC.7.

## Verified performance & stability highlights

Tested on Windows 11 Pro (Ryzen 7 5700X3D, `150%` DPI, Herdr Desktop `0.1.21`,
`herdr-core` `0.1.23`):

- **32-agent dense World startup:** `20/20` isolated native trials passed
  across uninstrumented and Render-traced direct World startup, Cards-to-World
  transitions, and World remounts (`0` incomplete Renders, `0` fallbacks,
  `0` runtime errors, `32/32` actors).
- **32-agent 60-second dense endurance:** `3/3` Working and `2/2` Mixed trials
  passed (`5,717/5,717` completed Renders, `0` incomplete, `0` errors).
- **8-agent OS-foreground Cards (`3 × 12 s`):** `3/3` valid (`8.33%` median
  1-core CPU, `186.52 MiB` private memory, `333/333` Renders, `P95 3.21 ms`).
- **8-agent OS-foreground World (`3 × 12 s`):** `3/3` valid (`21.09%` median
  1-core CPU vs RC.7 `23.44%`; `228.53 MiB` private vs RC.7 `232.60 MiB`;
  `700/700` Renders, `P95 6.54 ms`).
- **8-agent 30-minute World endurance (qualified acceptance):** `25/30` valid
  OS-foreground 60 s intervals (`96.57%` overall foreground ownership; `5/30`
  excluded strictly due to external OS focus loss), `30/30` runtime-healthy
  intervals, `34,722/34,722` completed Renders (`0` incomplete, `0` errors),
  and stable private memory (`228.53 → 228.26 MiB`) across the 30-minute run.

## Installation & compatibility

Use the published `pixel-mine-v0.1.0-rc.8.zip` archive, matching checksum, and
manifest once published. The [recipe](../RECIPE.md) covers collision-safe fresh
installation, a scoped 7-file upgrade from verified RC.7, and drift-aware
rollback. Existing custom layouts, themes, artwork, personal configuration,
and character assignments are preserved.

Validated host: Windows **Herdr Desktop 0.1.21** and **`herdr-core` 0.1.23**.
Minimum compatible versions, slower hardware, macOS, and Linux remain
unverified.

## Known limitations

- **Qualified foreground endurance acceptance:** Five of thirty endurance
  intervals lost OS focus externally (`25/30` valid foreground minutes;
  longest contiguous streak `12` minutes). The owner accepted this result with
  qualification rather than re-running an unbroken 30/30 streak; it does not
  constitute a universal guarantee of zero memory leaks across all workloads
  or durations.
- **Hardware & workload boundaries:** Native testing reflects one desktop
  configuration and cannot guarantee interruption-free behavior on all
  hardware or arbitrarily large agent populations.
- **Single-call route cost & soft scheduling budget:** The post-commit route
  scheduler uses a cooperative soft budget (`6 ms` target) and cannot preempt
  an individual expensive route call once started (single calls up to
  `24.54 ms` observed natively).
- **Tight 32-agent Mixed headroom & startup slices:** One 32-agent Mixed
  remount recorded a `51.11 ms` wall-clock completed Render (`0` incomplete,
  `0` fallback), and individual 4-agent startup slices can exceed their
  internal soft target on dense mixed layouts. The 4-second loading watchdog
  checks elapsed time cooperatively between slices.
- **Retained RC.7 constraints:** Declared parent hierarchy, remote hierarchy
  navigation, Card virtualization, visibility-aware rendering, per-app GPU/FPS
  measurement, upstream Windows transparency/blur guards, native terminal
  `Ctrl + wheel` limits, and bottom-edge swimmer pickup sensitivity remain as
  documented in the [RC.7 release notes](RELEASE-NOTES-v0.1.0-rc.7.md).

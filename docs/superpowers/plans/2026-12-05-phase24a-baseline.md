# Phase 24A Performance Baseline and Bottleneck Discovery Plan

> **For agentic workers:** Execute measurement tasks sequentially; use the existing native Windows isolated-profile infrastructure. Production optimization is not authorized.

**Goal:** Establish reproducible RC.5 performance baselines and measured optimization targets for owner review.

**Architecture:** Lock source/art/release integrity, combine isolated native process measurements with bounded diagnostic instrumentation, and benchmark the unchanged pure controllers separately. Native CPU/memory, JS build timings and controller microbenchmarks are different evidence classes; never label render invocations or screenshot sampling as presented FPS.

**Tech Stack:** Existing Python/Pillow/Win32 infrastructure, standard-library process counters and Node.js performance timing. No production dependencies or production timers added.

**Spec:** Owner's Final Baseline Update; `docs/ROADMAP.md` Phase 24 and `docs/phase-23/RELEASE-23K1.md` Phase 24 handoff. No separate Task 24A prompt file was located in repository/actual Downloads; owner confirmed use of the recorded repository plan.

## Global constraints

- Branch from public main `7491fe03a85f661696d1355b7e7429655bc9a4c5`; runtime reference `da378aeceac07a8ff7537a89dfa9b532bfcdd19a`.
- Preserve 536 Node tests, four Python detector tests, 55 production JS files, 114 PNGs, eight characters, sixteen themes, five periodic timers, marketing media and immutable RC.5 tag/assets.
- No production code or artwork changes. Instrument only disposable copies; keep an uninstrumented control.
- No personal Herdr changes, terminal interruptions, host updates, remote publication or Phase 24 optimization.
- Gallery policy, Star-button proposals, transparency/blur and native-terminal Ctrl-wheel are outside scope.

## Review focus

- Background/hidden windows pause animation: verify active state and report inactive samples separately.
- Snapshot size differs from current-Space/visible actors: record all three, including overflow behavior.
- Sampling/instrumentation has overhead: pair controls and diagnostics; exclude transport/setup from steady-state CPU windows.
- Memory growth after a few transitions is not proof of a leak: distinguish private bytes, working set, cache retention and persistent growth.
- Native per-app presented FPS/GPU timing may be unavailable: record capability limits without inventing frame-rate measurements.

## Tasks

- [x] Lock repository baseline, artwork digests, public release ZIP/tag and current host/hardware metadata. Record actual host versions (currently Desktop 0.1.20/core 0.1.23; no upgrade by this task).
- [x] Implement benchmark-only fixture/statistics helpers and independently test CPU normalization, percentile calculation, fixture grouping/identity and isolation guards.
- [x] Probe native isolated measurement capabilities and monotonic clock precision; use real disposable OSC agent records without AI calls or polling in agent fixtures.
- [x] Measure 1/8/16/32 current-Space agents in Cards and World, fixed viewport/DPI/zoom/effects, with warm-up and three bounded repeats. Capture external process CPU/working set/private bytes and verify exact active/native/visible counts.
- [x] Measure expanded/collapsed multi-Space tree, status bursts, effects/Working Aura/reduced-motion contrasts, low camera zoom and bounded lifecycle cleanup. Keep extra diagnosis explicitly labelled, not mixed into the primary matrix.
- [x] Run separate Node pure-controller microbenchmarks for registry joins, labels, motion, background placement and aura calculations at matching scales; retain raw timings and deterministic fixtures.
- [x] Repeat selected native cases with bounded read-only profiling in disposable JS copies to attribute expensive work. Record inclusive durations, quantization, wrapper overhead and absence of GPU/present evidence where applicable.
- [x] Produce machine-readable configuration/raw results, small charts/native evidence, ranked findings with confirmed/hypothesis distinctions and a future optimization acceptance protocol. No fixes.
- [x] Run preserved regression/syntax/character/native-mod/art/detector/packaging checks; verify all production and public marketing bytes unchanged from baseline. Commit benchmark tooling/docs locally and stop for review.

## Measurement protocol

Primary steady-state cases use fixed native window, sidebar, application zoom 100%, camera zoom and theme; record actual DPI and realized geometry. Samples follow asset-ready and warm-up checks. CPU is reported both as one-core percentage and machine-normalized percentage, with wall-clock durations and system-load context. Process identity must be verified against the disposable profile before querying or stopping it. Screenshot/CLI setup is excluded from CPU sampling windows. Diagnostic profiling uses bounded in-memory samples, no new periodic timer and no persistent per-frame writes. All results identify fixture/topology, status mix, case order, warm-up and sample length.

No benchmark number is a universal budget or performance improvement claim. Rank only observed costs; give the evidence needed to reproduce each proposed target before an optimization task is authorized.

## Results and decisions

- Completed measured matrix: 81 retained native trial rows, 15 rejected 32-agent World rows; two separate native status-burst profiles. Full report and limitations in docs/phase-24/BASELINE-24A.md. Cards/World at32 were attempted; interrupted World is a failure result, not a healthy baseline.
- Fresh gates:536 Node,4 original detector,7 benchmark helper tests,55 syntax,8 strict characters,6 native mod checks,114 PNG byte/digest checks,16 themes,5 timer sites and panorama/deterministic packaging. Fixture grouping/identity/order/isolation assertions also pass for8 synthetic topologies.
- Ruling: Attribute CPU only to independently verified desktop HWND owner — isolated core process binding was unverified — total Herdr/core resource cost remains unmeasured.
- Ruling: Label host-active/background computation separately from foreground performance — OS foreground ownership differs — presented FPS/GPU conclusions require another measurement environment.
- Ruling: Exclude visually interrupted32-agent World and its contrasts despite empty error arrays — controller/status success is insufficient — exact failure threshold and cause need reviewed follow-up.
- Package expectation corrected:current-main rebuild differs from immutable RC.5 only in the pre-existing approved marketing README/RECIPE, byte-verified against7491fe0. This is not a Phase24 runtime delta; original archive preserved.
- Probe/transport failures are recorded in report; bounded lifecycle remount subsequently succeeded at8 agents. No production fix, personal runtime modification, host upgrade or optimization.

## Fresh review closure

- Independent reviewer checked report/raw numerical agreement and manifest hashes. Fixed all important findings:post-launch setup now uses the same scoped cleanup as launch; controller batch percentiles are explicitly labeled as normalized batch averages.
- Ruling: Regraded silent evidence overwrite from Minor to Important — preserving benchmark evidence is part of the deliverable — rejecting existing case directories requires a fresh path for every retry. Added an atomic output reservation and failing-then-passing regression test.
- Post-launch failure cleanup regression also observed RED then GREEN; seven benchmark helper tests now pass. No deferred reviewer findings. No additional native timing rerun is needed for cleanup/label-only corrections; original numeric samples remain unchanged.

- Final export integration check observed CRLF-to-LF Git normalization invalidating CSV/JSON manifest hashes. Export now writes canonical LF; checks against staged Git blob bytes pass, preserving cross-checkout evidence integrity. Original timing numbers remain unchanged.

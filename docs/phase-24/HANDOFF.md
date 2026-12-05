# Phase 24 handoff

## Task 24B.1 — Dense World failure characterized (2026-12-05)

- Owner approved the qualified 24A baseline `99c4a0b`. Same branch
  `feat/performance-baseline`; no production implementation changes. Find this
  local checkpoint via `git log -1 --format=%H -- docs/phase-24/DENSE-WORLD-24B1.md`.
- [Investigation](DENSE-WORLD-24B1.md): native Copy details in unchanged RC.5 points
  to `layoutStageLabels → tryPlace` radial rectangle checks. Release-source Render/
  Layout deadline is 50 ms; same-input native Task replay takes 73–81 ms with an
  empty previous-label Map, 51–60 ms with the returned Map. High-confidence cause:
  label collision search exhausts the render deadline, not a verified GPU/node cap.
- 26 full control rows, five partial control attempts and seven diagnostics retained
  separately. All full control sample windows are OS-foreground fraction 1.0 with
  active host endpoints, measured DPI 150%, Desktop 0.1.20/core CLI 0.1.23 and fixed
  approved geometry/effects. At least three fresh confirmation trials per path at
  20/24 agents. Highest no-observed-failure count with ≥3 trials: transition 20,
  initialization 16. Lowest observed failure 20 initialization; failure reproduces
  at 24 in ≥2/3 trials for both paths. This is not a universal capacity threshold.
- Diagnostic cached label output lets all 32 actor sprites build successfully;
  restoring live solving interrupts again. Static labels/removing visuals are not
  production fixes or approved optimizations. Interrupted timings are excluded.
- [Card feasibility](CARD-VIRTUALIZATION-24B1.md): World builds zero Cards; native
  scrolling still builds 32 Cards/render. Scroll geometry and native lazy ranges
  are verified. Inline handlers/state are refused, but pre-created retained child
  rows work with separate controls and a tracked Enter target. Full Card keyboard
  deduplication/dropdowns/lifecycle need a future prototype; no virtualization now.
- Fresh **536 Node / four detector / seven preserved plus seven new benchmark tests**,
  55 syntax, eight strict characters, six source/extracted native checks, 114 PNGs,
  sixteen themes, five timer sites, panorama and deterministic packaging/privacy
  gates pass. 24A evidence hashes are unchanged. Public package remains 203 files /
  17,585,367 bytes / `7D9137C6...C703C2B6`; published RC.5 ZIP/tag remain untouched.
- Evidence: [manifest](evidence-24b1/manifest.json), raw results, threshold JSON,
  trial CSV, native passing/interrupted/diagnostic captures and Copy details.
  Consolidated local review ZIP: `scratch/phase24b1/Task-24B1-owner-review.zip`.
  It is review evidence, not a runtime installer. Earlier failed harness/probe
  attempts remain local, excluded or explicitly labelled; no physical input/FPS
  or zero-lifetime-host-errors claim is made.
- Recommend owner-approved 24B.2 label-search optimization first, preserving exact
  priorities, warnings, bounds, temporal stability and all actor behavior. Separate
  Card retained-row proposal is ready for review. No personal runtime changes,
  host updates, paid requests, agent caps, art changes, push or publication.

**24B.1 COMPLETE — DENSE WORLD FAILURE CHARACTERIZED, OPTIMIZATION PLAN READY**

## Task 24A — Measurement checkpoint (2026-12-05)

- Branch: `feat/performance-baseline`, based exactly on public main
  `7491fe03a85f661696d1355b7e7429655bc9a4c5`. Find the local checkpoint with
  `git log -1 --format=%H -- docs/phase-24/HANDOFF.md`.
- Owner confirmed the recorded repository plan as the Task 24A scope. Phase 23
  remains closed; its published runtime is `da378aeceac07a8ff7537a89dfa9b532bfcdd19a`.
- Read [BASELINE-24A.md](BASELINE-24A.md) and the
  [reproduction guide](../../tests/benchmarks/phase24/README.md) before using results.
  Native CPU/memory, native inclusive JS timings and deterministic Node controller
  timings are separate evidence classes. Raw evidence is checksummed in
  [evidence/manifest.json](evidence/manifest.json).
- Exact RC.5 package: 203 files, 17,584,243 bytes, SHA-256
  `83897C06394E8F33BEC985825BA0C022EB29F3EFF80817EAE7D4A0F361C90871`.
  Package and runtime/art/theme/marketing bytes are preserved, with no new runtime
  dependency, artwork, timer or behavior change. Benchmark helpers stay outside
  official public packages.
- Fresh isolated native measurements use already-installed **Desktop 0.1.20/core
  0.1.23**, actual **150% DPI** and a fixed 450-logical-px sidebar. Historical
  RC.5 Desktop 0.1.19 feature acceptance is not new performance evidence.
- Measured: 1/8/16/32 Cards, World up to 16 healthy current-Space actors, up to
  32 global agents across four Spaces with expanded/collapsed tree, native status
  bursts, bounded diagnostic profiles, camera/effect/animation contrasts and
  lifecycle transitions. CPU is desktop-only, with 100% equal to one logical core.
- **32-current-Space World failed visually** with Herdr's interrupted-render
  fallback, although native error arrays were empty. Its World/contrast results
  are excluded from healthy performance comparisons. No production fix was made.
- Measurement limit: host-active endpoints/advancing animation clock while OS
  foreground belongs elsewhere. No foreground presented FPS, GPU/core CPU,
  physical input latency, long-duration leak conclusion or full OS reduced-motion
  acceptance is claimed. Native failures, retries and unfinished probes are
  documented rather than converted to PASS.
- Main targets for owner review: repeated native view construction, high-density
  World interruption, workload-specific label and snapshot-join costs. Effects,
  panorama and caching need further attribution, not speculative optimization.
- Fresh validation: **536 Node, four original detector and seven benchmark-helper
  tests**, 55 production syntax checks, eight strict characters, six native mod
  checks, 114 PNGs, sixteen themes, five timer sites and panorama/public packaging
  gates pass. Eight deterministic fixture topologies verify identity, grouping,
  native order and current-Space isolation. Independent review findings were fixed
  in benchmark tooling/documentation; no production code changed.
- No personal Herdr modification, host/core update, personal session interruption,
  remote push/merge/tag/publication, marketing change or optimization occurred.
  Gallery policy, Star button, transparency/blur and terminal Ctrl-wheel are out
  of scope. **Stop for owner review before any optimization task.**

**24A COMPLETE — PERFORMANCE BASELINE ESTABLISHED, OPTIMIZATION TARGETS IDENTIFIED**

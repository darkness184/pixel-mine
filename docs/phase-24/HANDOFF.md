# Phase 24 handoff

## Task 24H.2 — RC.6 published and Phases 24–25 closed

- [Pixel Mine v0.1.0-rc.6 — Performance Refinement & Stability](https://github.com/darkness184/pixel-mine/releases/tag/v0.1.0-rc.6) was published as a prerelease on 2026-12-06 at 18:26 UTC.
- Public main fast-forwarded from `7491fe0` to `9d4d6af77e62e8a92e1e228e91d791159e297fba`. The annotated tag `v0.1.0-rc.6` points to that commit and has object ID `e483581966d971d8f54eebae91ef4e660e44d761`. All 71 prior public commits and five prior release tags and targets were preserved.
- The [official ZIP](https://github.com/darkness184/pixel-mine/releases/download/v0.1.0-rc.6/pixel-mine-v0.1.0-rc.6.zip) contains 204 entries and 17,588,487 bytes. SHA-256 `92290790081D18FEA85ED6964691D647F01F88628BF296DCF9273BE1C7F53A34`. Anonymous downloads matched the approved ZIP, manifest and checksum file byte for byte. The extracted entries matched the tagged source and manifest. GitHub release notes matched the approved body.
- [Pixel Mine CI](https://github.com/darkness184/pixel-mine/actions/runs/47685150848) passed for the exact tagged commit. The Actions runtime deprecation annotation was nonblocking.
- Phase 25 corrected the unpublished series before publication. Both benchmark export guards were portable from introduction onward. The corrected tip kept the previously approved final tree and passed the exact-range privacy gate. Published ancestry and local recovery records were preserved. See the [commit and evidence policy](../../CONTRIBUTING.md#5-commit-and-evidence-policy).
- Phase 24 closes with the measured subsystem improvements, six isolated 30-minute runs, eight owner passes, one explicit foreground endurance waiver and zero failures. Measured desktop CPU was approximately unchanged. Dense-World scaling, virtualization, visibility callbacks and other caveats are recorded in the [release notes](../RELEASE-NOTES-v0.1.0-rc.6.md).
- Gallery synchronization was outside this verification. This closure record is a separate local documentation checkpoint after the tag.

## Task 24H.1 — RC.6 release prepared

[Release preparation and publication plan](RELEASE-24H1.md). Owner
acceptance recorded eight physical PASS, one foreground-endurance
waiver and zero failures. No sustained foreground run was performed.
Production remains frozen at `b2f3fbd`. Fresh validation passed.
The official RC.6 archive contains 204 files and 17,588,487 bytes.
SHA-256 `92290790081D18FEA85ED6964691D647F01F88628BF296DCF9273BE1C7F53A34`.
Same-toolchain deterministic rebuilds matched. Publication is pending
separate authorization. Personal Herdr was untouched.

## Task 24G — Personal installation complete, physical acceptance pending

Installed frozen production `b2f3fbd` on Desktop 0.1.20 and core
0.1.23 with four verified atomic replacements in manifest order. Used
the native file-watcher path without a restart. All three installed mod
checks passed and live status reported zero errors. Two Spaces, six
live terminals, active focus and the Desktop/core/holder identities
were preserved. Personal provider scope, settings, shared preferences,
layouts and themes matched their pre-install hashes. Verified 114 PNG
digests, sixteen theme definitions and five production timer sites.
The live capture showed Cards. World evidence remains from the isolated
candidate pending physical verification in the owner's runtime. The
host status does not expose an in-memory module hash.

The persistent incremental backup under
`~/pixel-mine-backups/24g-20261206-212456/` contains the four originals,
verified manifests, private state evidence and `Rollback.ps1`. The
[physical checklist](PERFORMANCE-FINAL-24F.md) remains pending. No
additional production changes or publication.

## Task 24F — Final performance assessment and personal patch prepared

[Assessment](PERFORMANCE-FINAL-24F.md). Production remains frozen at
`b2f3fbd`. Fresh regression and packaging checks passed. The 203-file
archive matches approved 24C byte for byte. Endurance CPU was
approximately unchanged. Dense-World stress, sustained foreground
endurance and physical drag remain outside verified acceptance.
Read-only personal preflight matched all four replacement targets to
published RC.5. The verified patch and tested rollback are under
`scratch/phase24f/`. No installation occurred. Task 24G requires
separate owner authorization.

## Task 24E — Long-running stability validated

[Report](ENDURANCE-24E.md). Six isolated RC.5 and Phase 24 trials each
sampled 30 minutes at 150% DPI, covering Cards8, World8 and World16.
The windows were predominantly OS-background and host-inactive at
sample endpoints. All 180 intervals retained status and terminal
identity, with no unpaired Render totals or sampled fallback. Memory
trends show no evidence of unbounded growth in the measured interval.
Separate native recovery runs on both archives verified view and Space
lifecycle, independent zoom, and a single minimized Pomodoro reward
persisting through remount. Full foreground endurance, continuous
invisible World progression and physical drag remain unverified.
Production and the approved 24C archive are unchanged. Review ZIP and
raw evidence are under `scratch/phase24e/`. Use the physical checklist
in the report for Task 24G.

## Task 24D ? Visibility optimization blocked by the script API

[Report](VISIBILITY-24D.md). No production change. Herdr 0.1.20 exposes
focus and window controls but no documented visibility getter or
restoration observer for scripts. Native OS probes covered 30 baseline
windows at 1/8/16 agents. Minimized and hidden samples returned no
renders while timers and redraw requests continued. Ten accelerated
Pomodoro sessions completed once while minimized. A supplemental blocked
status and single ore persisted across restoration and remount.
Five hidden-window Render entries were unmatched within their sampling
windows, with no verified deadline attribution. Physical gestures remain
pending. All 545 Node, four detector and 20 benchmark tests, syntax,
character, six mod and deterministic packaging checks passed. The
approved 24C package is unchanged. Review evidence is under
scratch/phase24d and the optional upstream request remains a draft.
Continue toward final stability without speculative visibility gating.

## Task 24C ? Redundant render updates optimized

[Report](UPDATES-24C.md). Only main.js changes in production. Pickup
promotion now requests one redraw through the existing state-change
callback after stage focus. Crew refresh and World skip unused model
label collection, and disabled skill effects reconcile once per pass.
The native comparison showed no interruption across twenty sampled
1/8/16-agent Cards and World windows. CPU changes were mixed. The
matched posted click/drag probes missed in both arms. Physical gestures,
hidden and minimized behavior and live Pomodoro transitions were not
qualified. 545 Node, four detector and 20 benchmark tests pass, along
with syntax, character, native mod and packaging checks. Candidate SHA
85DD04C45710FE139AF3B6BD16F3DC8E70DC73B55A6318479BB7228728769474.
Official archive and verified owner bundle are under scratch/phase24c.
Dense World and Card virtualization remain deferred.

## Task 24B.3 ? Card portrait deferral rejected

[Report](CARDS-24B3.md). Disposable native trials at 150% DPI reduced
settled 32-agent portrait construction to 6?8 per render while retaining
all 32 shells. Native wheel jumps reproduced missing visible portraits in
two Idle trials because plain ScrollHandle reports last-layout geometry.
The native lazy list can expose visible ranges but its row callback cannot
register the existing independent Card handlers and focus handles. A
retained-row design still requires dynamic geometry and keyboard/popup
verification. No production change was adopted. The official a94e6f1
archive rebuild and all 543 Node, four detector and 20 benchmark tests
passed. Review ZIP is under scratch/phase24b3. Dense World remains deferred.

## Task 24B.2.3 ? Lifecycle probe blocked

[Lifecycle audit and experiment](LIFECYCLE-24B23.md). Task-scope preflight
completed initial canonical sync in 147?161 ms and all three sampled first
captures showed World with 32 actors without a banner. The profiled run
still records two incomplete stage renders. Native foreground was not
matched across uninstrumented cohorts. The prototype does not safely
commit canonical state or establish exact frame delivery, so production
remains byte-identical to a94e6f1. Gate A failed and Gates B/C were held.
Physical drag remains pending. Existing tests and package verification
pass. Owner evidence is in scratch/phase24b23/Task-24B23-owner-review.zip.
Dense-World work is deferred pending owner decision.

## Task 24B.2.2 ? Sprite construction candidate, startup gate failed

[Report](STAGE-24B22.md). A plain World portrait uses one fewer GPUI node.
The previous workplace optimization remains because its deterministic replay
improvement reproduced and route/state equivalence passes. All three native
transitions showed startup fallback. Three World layout remounts showed no
fallback at the recorded captures. Returned Render P95 changed from 26.26
to 25.39 ms. Both matched diagnostic runs recorded three planning-stage
interruptions before stage construction. Endurance and regression gates
remain incomplete. Physical drag verification remains pending.

543 Node, four detector and 20 benchmark tests pass along with syntax,
character, native mod and packaging checks. Candidate and review ZIP are
under scratch/phase24b22. No personal installation or publication.

## Task 24B.2.1 ? Planning candidate, native acceptance incomplete

[Report](PLANNING-24B21.md). Workplace ranking and segment validation
changed in world-motion-2d.js. Approved label solver stayed byte-identical.
The deterministic planning replay improved modestly. All three candidate
32-agent transitions still show startup fallback. The candidate trace
recorded two incomplete stage renders and returned Render P95 of 26.30 ms.
The corrected drag probe never reached Pressed. Physical drag and the
rest of the acceptance matrix remain pending. Validation passed 542 Node,
4 detector and 20 benchmark tests plus syntax, character, mod and public
package checks. Candidate SHA-256 is
`30FBCD6283196ED5932DA12A36EBB846269A6B66A30B86C6609D9F03DADDAB76`.
The candidate, trial evidence and owner review are under scratch/phase24b21.

## Task 24B.2 — Label optimization candidate; native acceptance incomplete (2026-12-06)

- Owner authorized the first production optimization from `fdb7c02`, on the same
  `feat/performance-baseline` branch. Only production delta is
  `mods/pixel-mine/world-ui-layout.js`: pass-local padded geometry, exact row/interval
  broad phase and removal of repeated HUD/candidate work. No cross-frame cache,
  cap, missing labels, reduced effects, Card virtualization or behavior change.
- [Full report](LABELS-24B2.md). Six captured failing fixtures have **81.3–85.6%**
  native uninstrumented solver median reductions. Separate private `tryPlace`
  attribution confirms the dominant search reduction. Original/optimized complete
  ordered Maps match over **206 fixtures plus previous-label/hover updates**,
  500 standalone HUD cases and native reference replay of a completed World frame.
- **Do not mark dense World accepted.** Final extracted-package trials cover both
  paths at 16/20/24/28/32; three fresh trials per path at 24/28/32, with 60-second
  sampling at 32 after 12-second warm-up. Some startups still interrupt; a warm
  diagnostic records 1143 Render entries / 1140 returns and 1143 label entries /
  1141 returns. Returned-only Render P95 is 37.89 ms, a censored statistic, not FPS
  or the cost of failed calls. Additional deep interrupted stacks include
  `WorldMotion2D.sync → planWorkplaces` before label construction. No planning fix
  or broader optimization was made; its exclusive contribution remains unproven.
- Environment: Desktop 0.1.20/core 0.1.23, measured 150% DPI, Sakura Dark, app 100%,
  sidebar 450 logical px, camera 50%, Minimal/default effects enabled. Most new
  observations are OS-background/mixed; no new continuously foreground healthy
  scaling boundary is claimed. A long sampling gap, two camera drifts and early
  startup diagnostic-click interventions are supplementally excluded. Raw files
  are preserved. Two older deep package metadata flags are corrected in analysis,
  not rewritten. The final writer and benchmark validity gates are fixed.
- Native workflow: all 32 canonical actors survive app/camera/mode changes; 32
  actors are spread only through validated canonical motion APIs. Candidate exact
  sprite-click pane focus and native Space switching pass (33 global /1 current,
  then 32 current on return). Posted drag does not reach Held in either matched
  8-agent control/candidate, nor in the dense probe. No new production regression
  is established; physical drag is **unverified**, not a PASS.
- Fresh validation: **540 Node / 4 detector / 20 benchmark tests**, 55 syntax checks,
  eight strict characters, six source/extracted native mod checks, 114 PNGs,
  sixteen themes, five timer sites, panorama and public/privacy packaging gates
  pass. The 536/four/fourteen baselines remain intact. Prior 24A/24B.1 evidence,
  marketing, public providers, RC.5 tag/archive and personal Herdr are untouched.
- Official candidate: 203 files / 17,586,169 bytes, SHA-256
  `C415612D6A33D4C101CB0EE902C2DE084653B71CC28950BBD778A95126427481`.
  Package and all new evidence are under `scratch/phase24b2/`; public sanitized
  [evidence manifest](evidence-24b2/manifest.json). Review ZIP:
  `scratch/phase24b2/Task-24B2-owner-review.zip`. This is not an installation approval.
- Find the local checkpoint using `git log -1 --format=%H -- docs/phase-24/LABELS-24B2.md`.
  Review the equivalent solver change and remaining cumulative Render-budget
  blocker before authorizing further workplace-planning/construction work.
  No personal installation, host update, paid request, push or publication.

**INCOMPLETE — LABEL SEARCH OPTIMIZED; DENSE WORLD RENDER INTERRUPTIONS REMAIN.**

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

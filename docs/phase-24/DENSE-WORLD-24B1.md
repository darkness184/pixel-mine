# Task 24B.1 — Dense World interruption investigation

The control's native diagnostic identifies **`layoutStageLabels → tryPlace` local
collision search** as the interrupted operation. The corresponding Herdr 0.1.20
release source enforces a **50 ms Render/Layout wall-clock deadline**. Native
replay of the unchanged solver in an ordinary Task scope took **73–81 ms with an
empty previous-label Map** (not a cold VM)
at 32 actors; supplying its previous result still took **51–60 ms** in the two
diagnostic fixtures. This is sufficient to exhaust the Render budget without a
GPU or actor-node limit. Confidence is high for the identified path and mechanism;
the exact instruction/timestamp of the native interrupt callback was not exposed.

No production fix or optimization is implemented. Branch `feat/performance-baseline`
continues approved `99c4a0b`; RC.5 runtime reference remains `da378ae`. All 24A
evidence is immutable. Every attempt uses a fresh output directory and isolated
home/core. Personal Herdr, host binaries, published artifacts and artwork are untouched.

## Environment and validity

Actual Desktop **0.1.20**, core CLI **0.1.23**, measured Windows DPI **150%**,
Sakura Dark, application zoom 100%, 450-logical-px sidebar, camera 50%, Minimal
labels and enabled interactions/effects/Working Aura. Generic disposable Python
terminals emit real native OSC records, then block; no AI/provider requests occur.
Global and current-Space counts are recorded separately (equal in these single-Space
threshold fixtures). Successful snapshots require matching native/current/actor/
visible counts, controller World, blue World coverage and no fallback. Status errors
alone are not used as rendering acceptance.

Healthy cases use **12 s warm-up and 12 s sampling**, with additional 16 s floor
samples. Each trial has a native capture; later runs additionally capture startup
and post-warm-up. Early runs have endpoint captures only, so transient recovered
interruptions are not ruled out. The initialization path remounts the actual layout
with the existing disposable sessions and World preference; it is not a cold GPU
or whole-app restart. The transition path grows sessions in Cards then selects World.

Foreground PID is sampled throughout, and native host-active endpoints are recorded.
All 26 fully observed control rows sampled OS-foreground fraction **1.0** and active
host endpoints; partial attempts have no complete visibility measurement. Every
result carries its actual condition. Do not equate active endpoints with continuously foreground
execution or render-call rate with presented FPS. CPU is desktop-only, not GPU/core
or terminal-process cost. Shared-machine load, native motion and generated native
identity order remain uncontrolled; this is not a universal capacity specification.

## Measured boundary

Counts below combine the full-snapshot control cohorts; partial harness attempts
are retained separately and excluded from this table. A rendering success means
the bounded captures/telemetry passed, not that every presented frame was monitored.

| Current / global agents | Cards → World: successes / trials | World initialization: successes / trials |
|---:|---:|---:|
| 16 / 16 | 2 / 2 | 3 / 3 |
| 20 / 20 | 5 / 5 | 3 / 4 |
| 24 / 24 | 1 / 4 | 1 / 3 |
| 28 / 28 | 0 / 2 | 0 / 1 |
| 32 / 32 | 0 / 1 | 0 / 1 |

The separate confirmation cohort has three fresh trials for each of 20/24 and
each path. At 20 it passed 3/3 transitions and 2/3 initializations; at 24 each
path passed 1/3. Thus the highest tested count with ≥3 observed trials and no
interruption is **20 for Cards-to-World, 16 for initialization**. The lowest
observed failure is **20 during initialization**; **24 reproduces failure in
at least two of three confirmation trials for both paths**. No universal hard
threshold is established; 17–19 and 21–23 were not tested, and even 24 can complete.
The 28/32 observations do not claim three fresh valid trials at each count.

There are **38 retained attempt rows**: 26 full control observations, five partial
control attempts and seven diagnostics. Initial auxiliary transport failures could
leave Cards selected, so their screenshots are not misclassified as World failure.
The harness now waits for the auxiliary overlay to close before another `mod.open`
toggle; regression tests cover that sequencing. Initial long temporary socket names
also exceeded the host path limit; shortened isolated labels corrected the harness.
Failed startup/export/probe directories remain preserved and are not performance data.

Machine-readable [thresholds](evidence-24b1/thresholds.json),
[trial rows](evidence-24b1/trials.csv), native Copy details and compressed raw results
are checksummed in the [evidence manifest](evidence-24b1/manifest.json).

![Unmodified control, interrupted control, diagnostic-only recovery and native Cards scrolling](evidence-24b1/contact-sheet.png)

## Verified interrupted path

The native Copy details button was activated using targeted Win32 posted pointer
events in disposable windows. Unicode clipboard output was accepted only after its
sequence changed and its expected diagnostic heading matched; unrelated clipboard
contents were discarded. This is **OS-event evidence, not physical-device input**.
Controls at 24, 28 and 32 agents yielded stacks through:

```text
rectOverlapArea / Array.some
tryPlace                         world-ui-layout.js:583–584
layoutStageLabels                world-ui-layout.js:643
worldStageScene                  scene.js:1215
mineWorld → mineView → render    main.js
```

These original line numbers precede appended diagnostic wrappers. They identify
the local radial candidate search checking HUD/previously placed rectangles. Actor
sprite construction has already run; the complete World description has not returned.
Background/panorama assembly later in `worldStageScene` and native materialization
of the new snapshot have not been reached in those failed builds.

The [0.1.20 sandbox deadline](https://github.com/herdrdev/herdr-app/blob/4db83ff8e282aa4fb2fbfb35b7b3b9b302dd525e/crates/herdr-shell/src/engine/quickjs/sandbox.rs#L424-L520)
uses 50 ms for Render/Layout and 500 ms for Event/Task. The
[snapshot build](https://github.com/herdrdev/herdr-app/blob/4db83ff8e282aa4fb2fbfb35b7b3b9b302dd525e/crates/herdr-shell/src/engine/quickjs/mod.rs#L3290-L3357)
aborts failed descriptions; the
[view error path](https://github.com/herdrdev/herdr-app/blob/4db83ff8e282aa4fb2fbfb35b7b3b9b302dd525e/crates/herdr-shell/src/view.rs#L243-L323)
keeps the last good snapshot under a fallback banner. Installed ProductVersion is
0.1.20; the public source is pinned to its release tag. No debugger or bit-for-bit
source-build attestation of the installed binary was available.

The old Cards image under the banner is therefore a retained successful snapshot,
not hidden Card construction inside World. Repeated existing animation invalidation
retries the failed World description. Interrupted label solves do not reach the
`onLabelLayout` callback, leaving no completed new layout to reuse. Priming alone
also failed in a diagnostic: some congested placements still rescan extensively
even with previous labels. No watchdog limit, binary or production timer was changed.

## Controlled construction diagnostics

All diagnostic variants are explicitly separate from unchanged controls. They add
bounded entry/exit breadcrumbs and native `performance.now` timing only to disposable
copies. Each removal contrast changes one construction function; native motion and
generated identities still vary between fresh profiles, so their CPU differences
are not causal performance estimates. The stronger label replay comparison uses
the same captured positions, metadata, HUD and solver within a single profile.

| 32-agent diagnostic | Observation |
|---|---|
| Trace only | Interrupts in label placement |
| Actor visual builder returns an empty element | Still interrupts in label placement; not a proposed fix |
| Label visual builder returns an empty element | Still interrupts before label drawing |
| Working Aura layout disabled | Still interrupts in label placement; not a proposed fix |
| Cache exact computed label Map after solving it in a normal native Task | Subsequent full 32-actor World builds return successfully |
| Restore original live solver after one cached successful layout | Interrupts again in the measured fixture |

In the cached diagnostic window, **253/253 Mine renders returned**, and
**8,096/8,096 actor sprite calls returned**: exactly 32 per render. All standard
artwork, background, aura and interactions remained present. The original solver
returned 22 labels according to its existing priority/fallback policy. This falsifies
a mandatory 32-actor or GPUI-node ceiling as the cause of this observed failure.
The cached positions can become stale, so this is **not an acceptable production fix**.
Its initial cold failure remains excluded from healthy control statistics.

Native Task replay changed no limits: it used the host's existing Task scope to
time the same pure solver. Cold / previous-result costs were 80.85 / 59.67 ms and
73.12 / 51.46 ms. A screen-anchor-only spread contrast took 61.90 and 48.99 ms;
it was not applied to canonical World positions and does not establish a universal
benefit from spacing. The viewport stayed 437 × 282 logical px. Actual native
geometry is retained for reproducible replay; the evenly spread 24A microfixture
did not represent this congested workload.

Replaying the actual 32-actor input in Node V8 yields five individually timed calls
of 25.01, 4.00, 3.02, 2.71 and 2.28 ms. This is not native QuickJS timing. An
output-equivalent counted clone performs **102,979 rectangle overlap tests,
15,958 radial candidate visits, 50 placement attempts and 446 HUD-avoidance calls**
for one solve. That identifies substantial repeated geometric work that the simpler
24A fixture understated. The counted clone is only a benchmark artifact.

Tracing adds timestamp reads, bounded stack/history updates and input snapshots.
It can move a near-threshold call across the deadline. Its timings and thresholds
are never substituted for the unmodified control. Entered/returned counts are
retained: successful-only timing distributions omit uncatchably interrupted calls
and must not be presented as the duration of dense failing renders. Inclusive
parent/child durations overlap; no presented FPS or pure tracing-overhead subtraction
is claimed. The unmodified native Copy details stacks independently verify the path.

## Proposed next implementation

[Card virtualization feasibility](CARD-VIRTUALIZATION-24B1.md) records the separate
Cards call-path, actual scroll geometry, native lazy-list restrictions and live
retained-row proof. It includes a Card-specific proposal for an owner-approved
implementation task; Card virtualization is not this World's root-cause fix.

Recommend an owner-approved **24B.2 Smart Label solver fix first**, independently
of Cards virtualization. Optimize the local placement search while preserving its
existing priorities, warnings, names, duplicate suffixes, bounds, HUD avoidance,
tie-breaks and temporal stability. Candidate approaches are scalar/no-allocation
overlap tests, geometry-aware candidate reuse and an exact broad phase for occupied
rectangles. Preserve stable candidate/order semantics and prove output equivalence
on captured congested inputs before changing policy.

Keep this patch inside the placement helper: precompute inflated rectangle/HUD
bounds once, avoid per-candidate objects/closures, and prune collision queries
without changing their stable evaluation order. More ambitious caching or retained
view restructuring is unnecessary for an initial correctness-preserving prototype.
Risks include changed tie-breaks or floating-point overlap sums, label jitter,
stale geometry after camera/name/hover changes and starvation of critical warnings.
Invalidate any geometry cache explicitly and compare against the original solver;
do not hide a semantic difference behind a faster benchmark.

Do not merely cache a static Map, warm once, omit warnings, change actor positions,
cap agents, reduce effects or raise host budgets. Alternatives are versioned
incremental label solving outside Render or retained per-actor presentation, but
both have larger stale-result/lifecycle risks and need separate design evidence.

**Estimated target, not a measured improvement:** reduce the captured 51–81 ms
solver workload to p95 ≤20 ms, leaving headroom for the rest of a <40 ms p95 World
description. This implies roughly a 3–4× label-solver speedup on the captured worst
cases; feasibility and total CPU/FPS impact are unproven. No overall FPS/RAM gain
is promised. Prefer rejecting an insufficient optimization over weakening behavior.
If those targets are met, approximately 30–60 ms of label work could be removed
from the captured affected solve. This is a conditional estimate, not achieved
savings; total CPU could change with the rate of newly successful renders and
cannot be extrapolated from an interrupted baseline.

Proposed acceptance: unchanged output/priority invariants across frozen 16/20/24/28/32
fixtures and randomized congested inputs; all actors retained; no fallback at startup,
after warm-up or during ≥60 s matched 32-agent native sampling in three fresh trials
per path; native current/visible counts match; p95 solver/whole-description budgets
measured without survivor bias; held/hovered/warning priority, dynamic names, Space
switching, camera movement and viewport resize remain correct. Retain all regression,
asset/theme/timer/privacy gates. Card feasibility is a separate prerequisite report,
not a remedy for this World interruption.

## Remaining limits

This task does not implement that fix. Exact interrupt callback time/instruction,
presented FPS/GPU cost, quiet-machine statistical confidence and physical-device
acceptance are unavailable. The count boundary is workload-dependent, not an
architectural agent cap. Partial harness attempts are excluded and retained; native
logs also contain startup/reload/shutdown warnings, so an empty status error array
is not advertised as zero errors across the entire process lifetime.

Independent review confirmed the retained evidence and conclusions. Its one
important finding was a CLI summary that could count a blocked attempt toward
the three-trial minimum. A failing-then-passing regression now excludes those
attempts inside the helper; exported evidence already filtered them, so the
reported thresholds did not change. No reviewer findings remain deferred.

Review bundle: `scratch/phase24b1/Task-24B1-owner-review.zip`. It contains reports,
reproduction tools, sanitized raw results, machine-readable thresholds and native
captures, with a per-file checksum manifest. It is not an installation package.

## Preservation and validation

Fresh gates pass: **536 Node tests**, **four original detector tests**, **seven
preserved benchmark tests plus seven new investigation tests**, **55 production JS
syntax checks**, **eight strict characters**, **three source plus three clean
extracted-package native mod checks**, **114 runtime PNG byte/digest checks**,
**sixteen themes**, **five production timer sites**, deterministic panorama and
strict public packaging/privacy. All production, layout, theme, artwork and marketing
bytes remain unchanged. No personal runtime or installed provider configuration was used.

Fresh local public package remains **203 files / 17,585,367 bytes**, SHA-256
`7D9137C6CC7B8EAB4DA54F47F38E6093087B2DBA9F11CA05D505CDF2C703C2B6`;
double-build and extracted verification pass. As recorded in 24A, only the pre-existing
marketing README/RECIPE differ from the immutable published RC.5 archive, whose SHA-256
remains `83897C06394E8F33BEC985825BA0C022EB29F3EFF80817EAE7D4A0F361C90871`.
New evidence/tooling is excluded from the runtime archive. Fresh logs are under
`scratch/phase24b1/validation-final/`; no 24A logs or evidence were overwritten.

# Task 24A — RC.5 performance baseline and bottleneck discovery

Measurement checkpoint, 2026-12-05. Branch `feat/performance-baseline`, created from
public main `7491fe03a85f661696d1355b7e7429655bc9a4c5`. The owner confirmed the recorded
repository Phase 24 plan as the scope. No separate Downloads specification was found.
Runtime reference: published RC.5 `da378aeceac07a8ff7537a89dfa9b532bfcdd19a`.

**No production optimization was implemented. Owner review is required before any
optimization task.** No personal profile, session, host installation, release, tag,
marketing asset or remote branch was modified. This is a qualified baseline with a
measured high-density rendering failure, not a claim that all benchmark cases pass.

## Reproduction and measurement conditions

The [benchmark harness](../../tests/benchmarks/phase24/README.md) uses the exact official
RC.5 ZIP, fresh isolated homes and isolated cores. Real disposable Python terminals
emit native OSC agent records and otherwise block. No AI calls or real provider
integration is involved. Eight built-in assignments cycle across fixtures, with a
requested Working/Idle/Blocked/Error mix. Native snapshots remain authoritative;
reported status is not proof of running foreground work. All native assets settle
before sampling. World motion remains stochastic; it is not silently reseeded.

Actual measurement host: **Herdr Desktop 0.1.20, core CLI 0.1.23**, Windows 11
build 26300, AMD Ryzen 7 5700X3D, 16 logical processors, 31.93 GiB RAM; Python 3.14.4 and Node
24.18.0. These binaries were already installed. Historical RC.5 owner acceptance
on Desktop 0.1.19 is distinct from these new performance measurements.

Fixed Sakura Dark, application zoom 100%, native DPI **150%**, realized physical
client **1808 × 1039**, sidebar **450 logical px**, camera 50%, Minimal labels,
interactions/effects/Working Aura enabled. Raw camera geometry is retained per
trial, including viewport dimensions and scale. Single-Space cases use 6 s warm-up
and three 8 s samples. Cards precedes World within each fresh agent-count profile;
assets/caches persist across those two views. Multi-Space cases use up to four
Spaces, 4 s warm-up and three 6 s samples, collapsed before expanded. Status
updates, reduced animation and profiling are separate diagnostics.

CPU uses external `GetProcessTimes` for the independently verified desktop HWND
owner. **100% = one logical core**; divide by 16 for machine-normalized CPU.
Private bytes and working set are recorded separately. CLI setup, screenshots and
warm-up are outside CPU windows. System busy percentage accompanies every sample;
this shared machine was not an otherwise idle, controlled laboratory.

**Visibility limit:** successful samples report host-active endpoints and an advancing
animation clock, but the OS foreground PID differs from the isolated desktop. They
measure **OS-background / host-active computation**, not foreground presented FPS,
GPU cost, latency or physical input responsiveness. Endpoint checks do not establish
continuous active state. Core CPU could not be independently bound to the isolated
pipe from its process metadata and was deliberately not attributed. Terminal fixture
processes are also excluded. No per-app presented-frame/GPU API was verified.

## Primary native baseline

Values are median and range of three trial CPU averages, not per-frame percentiles.
Memory is the median of trial median private MiB. See [native trials](evidence/native-trials.csv)
for raw elapsed time, system load, working set and exclusions.

| Current-Space agents | Cards CPU, one-core % | World CPU, one-core % | Cards private MiB | World private MiB |
|---:|---:|---:|---:|---:|
| 1 | 8.01 (5.86–8.98) | 9.76 (8.59–9.96) | 147.9 | 180.5 |
| 8 | 12.89 (8.79–13.48) | 27.73 (25.39–38.28) | 193.3 | 227.7 |
| 16 | 26.56 (22.66–26.95) | 58.20 (56.25–59.37) | 226.5 | 269.7 |
| 32 | 46.29 (44.92–51.76) | **EXCLUDED — render interrupted** | 262.7 | **EXCLUDED** |

These ranges are workload/host-specific, not product budgets or improvement claims.
The 16-to-32 memory sequence is nonmonotonic across World cases and affected by
initialization/cache/GC history; it does not establish a per-agent memory slope or leak.

### Dense World failure and visual validity

At 32 current-Space agents, the unmodified packaged runtime shows Herdr's amber
**“This view could not be re-rendered; showing the last version that worked — interrupted”**
banner and retains Cards while controller telemetry says World. Native `status.errors`
is empty. Diagnostic wrappers reproduce the failure too, but the control alone is
the important evidence. The exact host interruption trigger/limit is **not verified**;
do not label it a confirmed timeout, GPU fault or new Phase 24 regression.

All 32-agent World/effects/aura/reduced-animation/camera rows from that run are
excluded from healthy performance comparisons. No optimization inference is made
from their CPU values. Earlier primary runs captured case-end screenshots only,
so transient intra-trial failures are not ruled out by those captures.
Subsequent harness runs capture each trial and reject the broad host fallback
line or unconfirmed World coverage. These image guards require human inspection
and do not replace visual acceptance.

![Native benchmark evidence, including the rejected 32-agent World capture](evidence/native-contact-sheet.png)

### Space tree and native status updates

Cards remains current-Space only. Global count is not the count rendered in Cards
or World. These are different fixture topologies, not a direct single-vs-multi
optimization comparison. Tree expansion does not add another registry or timer.

| Global / current agents | Spaces | Collapsed CPU median (range), one-core % | Expanded CPU median (range), one-core % |
|---:|---:|---:|---:|
| 1 / 1 | 1 | 7.03 (6.51–7.81) | 6.25 (5.21–7.03) |
| 8 / 2 | 4 | 3.91 (2.86–8.07) | 4.69 (4.43–9.11) |
| 16 / 4 | 4 | 9.90 (8.85–13.02) | 11.98 (11.72–13.02) |
| 32 / 8 | 4 | 16.93 (15.88–18.23) | 17.97 (15.88–21.87) |

An initial 16-global-agent attempt lost host-active state during its second
sample and aborted. Its one completed row is retained but **not pooled** with
the fresh three-repeat 16/32 run. A first launch attempt failed to obtain a HWND;
the retry is separate. Foreground stability is an important next measurement
requirement, not a reason to relax eligibility. No causal expansion overhead is
claimed from these ordered, noisy runs.

For real native status traffic, disposable fixtures block on unique Win32 events;
the external harness signals three bursts of OSC updates, one second apart. Eight
agents receive 24 signals; 32 receive 96. Native snapshots confirm final reported
status changes for 6/8 and 24/32 identities respectively (some states normalize to
the same native status). Error OSC records appear as native Blocked in the sampled
`status` field; the established richer display still shows Error. Requested labels
are not substituted for native observations. A preliminary `hc send` burst exceeded
the harness bound and supplies **no timing/interaction result**.

In the 12 s **instrumented burst-plus-settle** windows, Spaces rendered 13 times
at eight global agents and 12 times at 32. Native registry projection medians
were 0.35 / 1.07 ms (p95 0.56 / 1.24); complete `Spaces.render` medians 2.90 / 6.36 ms
(p95 4.23 / 8.01). Projection includes the existing read-only character lookup;
the Node fixture's callback is simpler. These are per-invocation inclusive timings, not sustained burst
throughput or navigation latency. Quiet tree renders occurred far less often than
character render calls. Snapshot gathering is outside the pure registry helper and
is included in the enclosing render; its separate allocation/interop cost remains
an attribution target. No second projection or polling mechanism was introduced.

### Diagnostic contrasts and bounded lifecycle

Healthy eight-agent World captures were checked after every diagnostic trial.
Two 6 s CPU trials per condition, in fixed order:

| Condition | One-core CPU % range |
|---|---:|
| Full effects, 50% camera | 22.13–22.91 |
| Effects/interactions/aura disabled | 38.02–41.92 |
| Aura disabled, effects restored | 22.92–28.64 |
| Animation-controller reduced-motion flag | 4.17–6.77 |
| Camera 25% | 23.44–49.73 |
| Camera 100% | 22.65–24.48 |

Turning off effects also changes interaction/motion progression. Fixed order,
uncontrolled native motion, system load and the small sample make these **diagnostic,
not causal A/B tests**. The reversal for effects-off and broad 25% spread forbid
claiming an effects/GPU optimization gain. The reduced flag suppresses substantial
animation work but is not full constructor/OS reduced-motion verification, nor an
approved replacement for accepted animation behavior.

Eight Cards/World transitions retained eight canonical actors with zero held or
swimming actors; private bytes ranged 234.5–258.9 MiB. A successful isolated layout
remount returned to 232.8 MiB, eight actors and one normal workplace reservation.
This bounded observation does not establish a leak or prove all cleanup paths.
A previous 32-agent attempt timed out the auxiliary remount transport; that failure
is not classified as a production memory leak. Agent removal, process restart,
sustained ferry/swimmer work and long-duration retention are unmeasured here.

### Separate deterministic controller benchmark

Node V8 timings use unchanged production pure functions and deterministic fixtures;
they cannot be converted into native QuickJS or GPU timings. At 32 synthetic agents,
median / p95 **normalized batch-average** milliseconds in the final run were:

Each timed batch is divided by its call count before computing percentiles. Registry
uses five calls per sample, motion/aura two; labels use one. Thus only label
percentiles represent individually timed invocation latency. The other p95 values
describe batch averages and can conceal individual-call tails. Original samples
are unchanged; the raw export adds this interpretation explicitly.

| Controller | Median / p95 ms |
|---|---:|
| Registry, four Spaces | 0.0389 / 0.0571 |
| Dense Minimal labels | 0.2418 / 0.3726 |
| Dense Full labels | 0.2694 / 0.4670 |
| Existing motion sync | 0.0069 / 0.0131 |
| Motion tick, 16 ms simulated step | 0.0242 / 0.0737 |
| Working Aura layout, all working | 0.0066 / 0.0119 |

Native eight-agent label layout medians were 0.427–0.432 ms, p95 0.698–2.597 ms;
background layout median about 0.039 ms and panorama placement about 0.005 ms.
This makes labels a conditional layout target, while panorama draw/GPU cost still
needs measurement. Existing motion tick median was 0.250–0.305 ms at eight native
actors; failed 32-agent World timing is not a healthy scaling comparison.

## Attribution and optimization candidates

The bounded profiler changes only disposable copies, keeping 4096 timing samples
per method in memory. Native `performance.now` resolution was approximately
0.0003 ms in the probe with no backward steps. **Inclusive durations overlap;
parent and child times must not be added.** Sample rates are render invocation
rates, not displayed FPS. Instrumented CPU is diagnostic and is not pooled with
the uninstrumented baseline.

1. **Repeated native view construction is a measured target.** At eight agents,
   World `Mine.render` median is 6.23–6.81 ms, p95 8.85–10.65 ms;
   `worldStageScene` median 3.71–3.84 ms, p95 5.81–6.08 ms. At 32 Cards,
   `Mine.render` median 9.35–9.52 ms, p95 13.19–14.42 ms. This establishes
   substantial JS/native-view-building work, not its complete CPU/GPU attribution.
   The 32-Card profile calls `minerPortrait` 4,992 times for 156 render calls,
   then 5,312 times for 166: exactly 32 portraits built per render even though
   only the first few Cards are in the fixed screenshot's viewport. This confirms
   offscreen Card construction as a specific investigation target; portrait helper
   time alone is only a fraction of the full Card tree cost.
   Proposed next investigation: separate unchanged native node construction,
   status joins, sprite/label creation and allocation costs with a paired control.
2. **32-agent World render interruption is the first scaling reliability target.**
   Reproduce around 16/24/32 on a consistently foreground isolated desktop and
   compare native host versions if available without updating the owner's host.
   Determine the actual interrupted operation before proposing any fix. No actor
   cap, feature disablement or navigation change is authorized by this report.
3. **Registry and label costs need workload-specific attribution.** Quiet trees
   do not rebuild at the character animation rate. Status-burst results and native
   per-render join timing are recorded separately below. The Node microbenchmarks
   show deterministic pure-controller cost, not native host/interop or rendering cost.
4. **Panorama/aura/particles are not confirmed dominant bottlenecks.** Small pure
   layout costs do not measure draw/GPU work; toggles have noise/order confounds.
   Do not disable accepted effects or alter approved PNGs on this evidence.
5. **Memory/lifecycle remains a bounded observation.** Private/working-set and
   retained-state samples distinguish cache/history from leaks; no long-duration,
   core-wide, GPU-memory or allocation-retainer conclusion is available.

## Evidence and remaining measurements

Machine-readable trial and inclusive timing CSVs, compressed raw JSON, four native
captures and a contact sheet are in [evidence/](evidence/manifest.json). The raw bundle
contains no private profile, provider configuration, terminal transcript or native
machine alias. Screenshots show disposable generic work folders and fixed test text.
The probe's core-status file is intentionally excluded from public evidence.

Camera pan/Follow, physical interaction latency, sustained swimming/ferry workloads,
fully constructed reduced-motion settings, long-duration idle/leak tests, presented
FPS/GPU costs and consistently foreground measurements remain separate benchmark
extensions. Existing feature acceptance is not replaced by this performance task.
They are **unmeasured**, not PASS. Gallery policy, upstream Star, transparency/blur
and native-terminal Ctrl-wheel were not investigated.

## Gate for any subsequent optimization

Owner review must choose targets and acceptable behavior budgets first. Preserve
the exact source/archive and this evidence. Re-run matched controls with identical
host/DPI/geometry, current/global counts, assets, status traffic and motion conditions;
alternate candidate/control order and collect at least three repeats. Require valid
native screenshots, reported/actual actor counts, unchanged interaction/assignment/
navigation semantics and no host render fallback. Report CPU denominators, raw
variance, memory/cache history and instrumentation overhead. A lower CPU value from
a failed render, missing agents, reduced artwork, disabled effects or hidden window
is not a performance improvement. Re-measure foreground/GPU where capability permits.

No Phase 24 optimization has been approved or implemented in this checkpoint.

### Review decisions

An independent review confirmed the numeric tables against raw evidence and checked
manifest hashes. The benchmark-only fix pass added tested scoped cleanup for
post-launch setup failures and atomic rejection of pre-existing case directories.
The latter was regraded from a minor tool issue because overwriting evidence would
invalidate reproducibility; the cost is requiring a fresh retry directory. Both
regressions were observed failing before the fixes and pass afterward. Batch-average
percentile labels were corrected without changing original timing samples. No
review findings remain deferred.

Other deliberate rulings: desktop-only process attribution leaves total core/GPU
cost unknown; background/host-active classification limits foreground conclusions;
rejecting interrupted World results leaves the exact healthy scaling threshold
unresolved. These limits are preferable to assigning unsupported measurements.

## Preservation and fresh validation

| Gate | Result |
|---|---|
| Existing Node suite | PASS — 536/536, no skips or failures |
| Existing Python seam detector | PASS — 4/4 |
| Benchmark statistics/isolation/render-rejection/cleanup tests | PASS — 7/7; separate from original detector tests |
| Production JS syntax | PASS — 55/55 |
| Strict characters | PASS — 8/8, zero warnings/errors |
| Native checks | PASS — three source plus three clean extracted-package checks |
| Approved runtime PNGs | PASS — 114/114 exact published ZIP bytes, strict digest contracts preserved |
| Panorama | PASS — deterministic builder verification |
| Themes / periodic timer sites | PASS — 16 / 5, unchanged |
| Public provider gate | PASS — `PUBLIC_RELEASE_BUILD = true`, unchanged |
| Packaging/privacy | PASS — strict public allowlist/import/privacy gates; deterministic double-build/extracted verification |
| Runtime/layout/themes versus RC.5 | PASS — zero tracked differences |
| Public media/README/RECIPE/root preview versus starting main | PASS — zero differences |
| Published tag/archive | PASS — local tag still resolves to `da378ae`; original approved ZIP untouched |

Fresh current-main official package is **203 files / 17,585,367 bytes**, SHA-256
`7D9137C6CC7B8EAB4DA54F47F38E6093087B2DBA9F11CA05D505CDF2C703C2B6`,
under `scratch/phase24/validation/package/`. It differs from the published archive
**only in README.md and RECIPE.md**, byte-verified against starting main `7491fe0`:
the already-approved Phase 23 marketing text. No files added or removed. All runtime
entries match the published archive. This is a local validation build, not a new
release or replacement artifact. The original ZIP remains 203 files / 17,584,243 bytes,
SHA-256 `83897C06394E8F33BEC985825BA0C022EB29F3EFF80817EAE7D4A0F361C90871`.
Benchmark tooling, evidence, marketing images and scratch remain excluded.

Detailed fresh gate results are embedded in the raw evidence bundle; complete logs
remain local under `scratch/phase24/validation/`. No remote CI or publication was
triggered by this local task.

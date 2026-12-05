# Task 24B.2 — Exact World label collision optimization

**Native acceptance remains incomplete.** The label solver is substantially faster
with equivalent outputs, but dense World Render interruptions still occur. This
checkpoint is an optimization candidate and investigation record, not approval
for personal installation or publication.

Branch: `feat/performance-baseline`, parent investigation `fdb7c02`. Published RC.5
runtime remains `da378ae`; its ZIP/tag and all 24A/24B.1 evidence are unchanged.
Find this checkpoint with `git log -1 --format=%H -- docs/phase-24/LABELS-24B2.md`.

## Confirmed cause and implementation

The fresh, unmodified RC.5 control reproduces persistent 32-agent fallback banners.
Native Copy details again points to `rectOverlapArea → tryPlace → layoutStageLabels`.
The established Herdr 0.1.20 Render/Layout deadline is 50 ms; native Task replay of
the original solver exceeds that budget on the captured congested inputs. No GPU
limit, node cap or host-binary defect is inferred.

**Only production change:** `mods/pixel-mine/world-ui-layout.js`.

1. Precompute padded HUD and placed-label rectangles once per placement pass.
2. Retain weighted candidate scoring and its accumulation order. Reuse geometry
   and avoid allocating every rejected HUD candidate; keep nearest-position ties,
   clipping, extra properties and unchanged-input identity.
3. For radial fallback, sort an exact horizontal interval index, then project
   every relevant rectangle onto each candidate row. An ordered sweep rejects
   collisions and skips only lattice points proven blocked by the same rectangle.
   Rectangles spanning rows are included by exact padded Y overlap. No grid
   quantization, approximation, false-negative cell lookup or cross-frame cache.
4. Preserve candidate order among possible winners, `Math.hypot` arithmetic,
   strict distance ties, priority, fallback, mode, warning/hover/selected behavior,
   Map ordering, identity badges and tooltip content.

The original module lives only in `tests/reference/world-ui-layout-rc5.mjs`, pinned
byte-for-byte to the approved source. It is not imported or shipped by production.
Review found malformed/sparse HUD compatibility edges; both have regression tests
and are fixed before the final candidate was frozen.

## Evaluation and algorithm selection

All variants use identical captured inputs. Pure-function Task timings are native
QuickJS execution, **not Render timing or presented FPS**. Each fixture/variant
has a discarded warm-up pair and ten retained individual calls. Node runs use 40
warm-ups and 100 timed calls. Counted clones are separate from timing runs.

Measured smaller candidates were insufficient: geometry reuse alone improved
native medians about 4–5%; scalar loops/allocation removal about 50%; exact row
projection about 77–80%. The retained narrow candidate adds proven blocked-point
skips and removes repeated HUD/scoring work. No variant achieved complete native
acceptance, so this is not a claim that the full performance objective is solved.

Exact median/P95/maximum measurements, per-fixture reductions and source hashes:
[analysis.json](evidence-24b2/analysis.json),
[raw results](evidence-24b2/raw-results.json.gz). Prototype sources/results remain
in fresh `scratch/phase24b2/algorithm-*` and `native-evaluation*` directories.
The final `variant-manifest.json` binds native key `c` to `D-hud.mjs` and its hash.

| Captured fixture | Original median / P95 / max (ms) | Candidate median / P95 / max (ms) | Median reduction |
|---|---:|---:|---:|
| 0 | 83.70 / 93.90 / 99.13 | 13.61 / 15.82 / 16.29 | 83.7% |
| 1 | 99.32 / 120.86 / 124.91 | 15.02 / 18.60 / 19.47 | 84.9% |
| 2 | 97.81 / 110.53 / 111.03 | 18.25 / 21.17 / 22.08 | 81.3% |
| 3 | 104.64 / 119.13 / 123.40 | 15.04 / 17.75 / 17.95 | 85.6% |
| 4 | 63.74 / 67.80 / 68.84 | 11.88 / 14.00 / 15.18 | 81.4% |
| 5 | 88.70 / 97.58 / 100.27 | 15.67 / 17.41 / 17.83 | 82.3% |

A separate native private-helper clock profile measures `tryPlace` itself. Its
median summed search cost falls from **53.20?92.52 ms to 9.15?13.69 ms** across
the six fixtures; placement-attempt counts remain identical (48?53). Clock/counter
overhead is included in this diagnostic, not subtracted or mixed into the
uninstrumented table above. Per-call data is in `native-private-scope/results.json`.

Node scaling on the same overlapping fixture family (V8, not native capacity):

| Actors | Original median / P95 / max (ms) | Candidate median / P95 / max (ms) |
|---:|---:|---:|
| 1 | 0.006 / 0.010 / 0.054 | 0.005 / 0.006 / 0.204 |
| 8 | 0.299 / 0.483 / 0.690 | 0.074 / 0.136 / 0.218 |
| 16 | 0.797 / 1.017 / 1.123 | 0.225 / 0.364 / 0.685 |
| 20 | 1.009 / 1.688 / 1.768 | 0.172 / 0.250 / 0.378 |
| 24 | 1.163 / 1.436 / 1.743 | 0.221 / 0.314 / 0.403 |
| 28 | 1.386 / 2.365 / 2.563 | 0.275 / 0.369 / 0.469 |
| 32 | 1.604 / 1.835 / 2.877 | 0.352 / 0.457 / 0.918 |
| 64 | 3.364 / 5.697 / 5.752 | 1.068 / 3.645 / 7.731 |

For captured fixture0, exact 2D area/HUD checks fall from **81,718 to 6,482**.
The candidate separately performs13,552 row-Y checks,2,173 interval queries and
1,148 interval advances. Radial visited lattice points drop13,349?2,173; distance
calls13,657?334; placement attempts stay48. Selected radial allocation sites drop
from13,349 rectangle objects /20,040 callbacks to zero; the candidate creates25
padded geometry arrays plus31 search-local index/filter/row sets. See counted
clone outputs for all fixtures; this is not a claim of zero total allocation.

Allocation reporting counts selected executed source sites, not heap bytes, GC
events or every allocation. Full area intersections, row Y tests, sweep queries
and interval advances are recorded separately; broad-phase checks are not hidden
inside a misleading zero-collision count. Native heap allocation/GC attribution
was not available. No claim is made about total CPU, RAM or presented-FPS savings.

## Equivalence and preservation

- 206 deterministic fixtures: six exact native 32-agent inputs; 1/8/16/20/24/28/32/64
 actors; clustered, distributed, coincident and boundary patterns; small and
 fractional viewports; camera scales; Minimal/Hidden/Full; warnings and selection.
- Complete ordered Maps and input immutability match the reference, followed by
 a moved/hovered second pass using the original previous-label Map.
- 500 seeded standalone HUD cases plus malformed/sparse compatibility checks.
- Native Task reference comparison over the last completed actual candidate
 World input also matches its displayed label Map. It never substitutes that Map
 into rendering; the comparison is diagnostic-only.
- No artwork, theme, layout, actor-position authority, navigation, provider,
 material, character assignment, Card or interaction behavior change. Existing
 shared animation clock and five production timer sites are preserved.

## Native integration and remaining interruption

Measured Desktop 0.1.20/core CLI 0.1.23, 150% Windows DPI, Sakura Dark, application
zoom 100%, sidebar 450 logical px, default World 437×282, camera 50%, Minimal labels,
interactions/effects/Working Aura enabled. Disposable Python sessions emit real
native OSC statuses without provider/AI requests. Global and current-Space actor
counts are distinct fields, equal only in the single-Space cohorts.

The final extracted-package matrix tests 16/20/24/28/32 on both Cards→World and
World initialization/remount paths. 24/28/32 have three fresh profiles per path;
32 samples four 15-second segments after 12-second warm-up. Initialization is a
layout remount with disposable sessions, not a cold application/GPU restart.

Startup banners remain failures even when later captures show World. Some
candidate cases recover; the original32-agent control remains interrupted.
Bounded screenshots cannot rule out brief interruptions between captures.
In the 60-second two-function diagnostic, 1143 Render entries yielded 1140 returns;
1143 label entries yielded 1141 returns. Returned Render samples have median 27.94,
P95 37.89 and maximum 50.41ms. These are **censored successful-call statistics**,
not durations of the three interrupted calls or proof of uninterrupted rendering.

Additional deep diagnostics retain incomplete World stacks in
`WorldMotion2D.sync → planWorkplaces` **before label construction**, and in
`worldStageScene → layoutStageLabels`. Instrumented attribution is separate from
unmodified-package observations. Callback breadcrumbs after an aborted frame do
not give a precise duration for the interrupted operation. Planning was not
optimized, bypassed or frozen. The narrowest supported remaining conclusion is
**cumulative Render-budget exhaustion with additional workplace-planning and
label-placement interruption sites**, not a newly proven single exclusive cause.

| Current / global agents | Path | Trials | Observed startup banners | World at final capture | Fully foreground-qualified |
|---:|---|---:|---:|---:|---:|
| 16 / 16 | transition | 1 | 0 | 1 | 0 |
| 16 / 16 | initialization | 1 | 0 | 1 | 0 |
| 20 / 20 | transition | 1 | 1 | 1 | 0 |
| 20 / 20 | initialization | 1 | 0 | 1 | 0 |
| 24 / 24 | transition | 3 | 2 | 3 | 0 |
| 24 / 24 | initialization | 3 | 0 | 3 | 0 |
| 28 / 28 | transition | 3 | 2 | 3 | 0 |
| 28 / 28 | initialization | 3 | 0 | 3 | 0 |
| 32 / 32 | transition | 3 | 3 | 3 | 0 |
| 32 / 32 | initialization | 3 | 0 | 3 | 0 |

The replacement32-agent initialization trial also reaches World after a startup
fallback. Fresh official controls:16 reaches World on both paths; 32 retains the
fallback on both paths at startup, after warm-up and after sampling. All32-agent
Working/Minimal and Working/Full contrasts recover after startup banners; the
Idle/Full contrast has World in all four captures. These are bounded background/
mixed-visibility observations, not uninterrupted foreground acceptance.

Visibility limits matter: native host-active endpoints and OS foreground are
recorded separately. Most new runs are OS-background/mixed; they do not establish
a continuously foreground performance/capacity guarantee. One trial has a 786.51 s
sampling discontinuity, and two have camera drift; these are excluded. Earlier
startup Copy-details attempts are marked as diagnostic pointer interventions;
subsequent uninstrumented sampling never clicks a transient banner. Existing raw
results are preserved with supplemental exclusions in the exported analysis.

No new repeatably healthy foreground scaling boundary is established.32 actors
can produce a complete World, but that is not equivalent to meeting the required
no-interruption acceptance. The prior qualified 24B.1 boundary is not overwritten.

Native workflow evidence uses32 Idle actors, including a canonical validated
spread fixture moving all 32 actors without direct coordinate writes. Application /
camera zoom combinations1/.5,1.2/.25 and.8/1 retain all 32 canonical actors; closer
camera projection legitimately shows25 in the last case. Full/Minimal modes,
exact sprite-click pane focus and native Space switching pass. The second Space
has33 global agents but only1 current-Space actor; return restores32.

The posted drag probe does **not** reach Held; release leaves Idle. Matched8-agent
control and candidate probes also fail to reach Held (candidate focus passes;
control focus misses). This does not establish a new production gesture regression,
and it is not a gesture PASS. Physical drag remains unresolved. The first workflow
attempt could not discover a newly added auxiliary mod; the corrected harness
registers it before launch. Both attempts are preserved and labelled.

Deep-trace `package.json` in two earlier runs mistakenly records
`diagnosticCopies:false`; per-trial `diagnostic:"deep"` and injected wrappers are
authoritative. The writer is fixed and analysis supplements this provenance error
without rewriting the original metadata.

Native commands, harness preferences/canonical fixture APIs, read-only observer
instrumentation and HWND-posted pointer messages are labelled separately. No
physical-device, keyboard-input-latency or presented-FPS acceptance is claimed.

## Validation and official candidate

| Gate | Result |
|---|---|
| Node unit/controller suite | **540 PASS**:536 preserved +4 focused tests |
| Python image detector suite | **4 PASS** |
| Benchmark-tool suite | **20 PASS**:14 preserved +6 validity tests |
| Production JavaScript syntax | **55 PASS** |
| Strict character validation | **8 PASS** |
| Native mod checks | **3 source +3 clean extracted PASS** |
| Artwork / themes / periodic timer sites | **114 /16 /5 unchanged** |
| Deterministic panorama | **PASS** |
| Public packaging, privacy and manifest | **PASS**, double-build/extraction verified |
| Dense World no-interruption acceptance | **FAIL / INCOMPLETE**, as detailed above |

Full logs and `validation.json`: `scratch/phase24b2/validation-final/`.
Source text is compared using the official manifest's CRLF normalization; binary
PNG bytes are compared exactly. An initial validator assumed disk text and ZIP
text were byte-identical and rejected existing CRLF `interaction.js`; the corrected
gate follows the documented official normalization and retains all hash checks.

Official candidate (not an ad-hoc runtime ZIP):
`scratch/phase24b2/candidate-approved/package/pixel-mine-v0.1.0-rc.5-24b2.zip`.
203 files / 17,586,169 bytes, SHA-256:

`C415612D6A33D4C101CB0EE902C2DE084653B71CC28950BBD778A95126427481`

The exact public manifest is unchanged. Relative to the published archive, the
only runtime replacement is `world-ui-layout.js`; README/RECIPE differences were
already present in approved public main's marketing update. There are no new
runtime files, dependencies, timers, art, private data or benchmark runners in
the ZIP. Deterministic double build and clean extraction are checked by the
official public packager and the new one-file-delta validator.

## Evidence and next decision

- [Native contact sheet](evidence-24b2/contact-sheet.png), individual captures,
  [trial CSV](evidence-24b2/trials.csv), compressed raw results and checksum manifest.
- Full fresh native captures and logs remain under `scratch/phase24b2/`.
- Consolidated review ZIP: `scratch/phase24b2/Task-24B2-owner-review.zip`.
  This is review evidence, not a personal runtime installer.
- Reproduction commands: [benchmark README](../../tests/benchmarks/phase24/README.md).

Recommend reviewing this equivalent solver improvement separately from the
remaining integration blocker. A subsequent authorized task should measure
initial/dirty workplace planning and total World Render construction, using
independent disposable contrasts and native failure diagnostics before selecting
another fix. Card virtualization, default reductions, agent caps, host deadline
changes and broader performance implementation remain unauthorized here.

No personal installation, host update, paid request, push, merge, tag or publication.

**INCOMPLETE — LABEL SEARCH OPTIMIZED; DENSE WORLD RENDER INTERRUPTIONS REMAIN.**

# Phase 29D — Planning-pass route memoization

## Implementation and equivalence

The change is limited to the workplace planner in
`mods/pixel-mine/world-motion-2d.js`. Each synchronous
`planWorkplaces` call owns a resolver and lazily creates its Map on the
first finite geometric query. The key stores the four exact, directed
coordinates using round-trip number strings and explicit signed zero.
The resolver always requests expanded terrain, default clearance and
step 2. These fixed options are part of its scope. Non-finite inputs
follow the original route finder without reuse. Other callers retain
their existing route path.

Only the result of pure `findExpandedRoute` is reused, including a
geometrically unreachable result. Anchor ranking, availability,
reservations, stationary actors, corridor blockers and continuous route
validation are evaluated at their original decision points. Points are
copied when a route is committed so actor-owned route data cannot change
a subsequent memo result. The Map is local to the pass and has no
persistent owner, timer or cross-Space invalidation mechanism.

The five focused tests verify exact reuse of failed routes, interruption
and re-entry, mixed and Working eligibility, identical live decisions
and movement, committed-point mutation isolation, fractional coordinate
separation and recomputation across passes. The controlled replay
compared published RC.7 with the candidate for 240 deterministic Node
fixtures, then compared 126 complete matched QuickJS pairs for ordered
actor route outcomes and reservations. These comparisons reported zero
differences. Raw artifacts remain under ignored `scratch/phase29d`.

## Matched isolated task timing

Published RC.7 and the one-file candidate ran in alternate order for
the same seed and population on Herdr Desktop 0.1.21 / Core 0.1.23.
The first pair was treated as warm-up. Each reported cell has six
retained observations per variant, except interrupted controls. Cold
clears the diagnostic static waypoint adjacency cache. Warm geometry
primes adjacency but constructs a new motion controller. Timings
describe tasks with selective instrumentation and are distinct from
Render callbacks or display frame timing.

| Agents | Mixed cold RC.7 → memo | Mixed warm RC.7 → memo | Working cold RC.7 → memo | Working warm RC.7 → memo |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 1.77 → 1.55 ms | 1.55 → 1.54 ms | 1.56 → 1.91 ms | 1.55 → 2.36 ms |
| 4 | 1.70 → 1.59 ms | 1.59 → 1.56 ms | 28.00 → 27.62 ms | 11.83 → 14.76 ms |
| 8 | 35.16 → 31.20 ms | 16.98 → 17.17 ms | 75.36 → 81.09 ms | 57.92 → 58.92 ms |
| 16 | 89.15 → 67.98 ms | 71.26 → 57.52 ms | 303.50 → 167.07 ms | 276.69 → 156.42 ms |
| 32 | 154.08 → 140.41 ms | 140.54 → 137.15 ms | Interrupted → 239.77 ms | Interrupted → 222.14 ms |

The 32-mixed cold median improved 8.9% and returned P95 improved 11.0%
(172.80 → 153.73 ms), short of the proposed 25% P95 target. The cold
geometric route bucket fell 124.66 → 111.06 ms. Four of 32 requests hit
the memo. Median measured lookup and key overhead was 0.166 ms per
pass. Live blocker and reservation calls remained 32 and 104. The
16-Working cold planning median fell 45.0% with 36 hits across 64
requests.

The 32-Working candidate completed all six measured passes per phase.
The original stopped before returning a result on each phase, so no
original duration or speedup is assigned. The candidate reused 100 of
128 route requests with 28 actual constructions, kept 128 live blocker
and 416 reservation lookups, and spent about 0.59 ms on memo lookups
and keys. Cold route construction was 111.07 ms and the live blocker
bucket was 112.35 ms. Neither bucket includes host presentation cost.

For 1–8 agents the fixtures had no hits. The largest median increase was
5.73 ms at eight Working cold. Several smaller cells also increased
while others decreased. The small-cohort data do not demonstrate an
across-the-board improvement or rule out a regression in no-hit work.
The raw timing distributions distinguish these observations from the
sub-millisecond measured lookup cost.

The memo peaked at 28 geometry results in both dense profiles and
retains no results between passes. The peak entry count measures the
logical cache footprint. It is not a byte estimate of the host heap.

## Native startup gate

The uninstrumented six 32-agent transitions (three mixed, three
all-Working) displayed Herdr's interruption banner at the first capture.
The mix recorded by native status was eight Working, eight Idle and
sixteen Blocked. The all-Working group reported 32 Working. Every
transition recovered to 32 World actors in the warm and final captures.
Recovery does not pass startup. In the mixed diagnostic transition
149 Render calls entered and 145 returned through the warm snapshot.
Three incomplete stacks stopped in workplace planning and one in label
layout. All 163 monitored calls returned during the short steady window
with a returned P95 of 27.65 ms. This is an OS-background, instrumented
recovery measurement and it is not presented frame time.

The native startup failure blocks the separate three one-minute dense
endurance trials. Foreground Cards and the representative 30-minute
foreground endurance remain pending from 29B.

For the next evidence-driven step, retain the exact-route experiment
for review and compare one isolated candidate that reuses exact
terrain connector checks on the same 32-mixed fixtures. Exact route
duplicates are sparse in that mix, while the 29C replay found many
more identical segment checks. Measure cache-key cost and exclusive
route savings before another production change. The 32-Working
profile separately requires attribution inside the live blocker
bucket, which now takes roughly as long as geometry. Dynamic
occupancy cannot be reused on the geometry contract.

### Uninstrumented acceptance matrix

| 32-agent scenario | Mixed | All Working |
| --- | --- | --- |
| Cards-to-World | 3/3 startup fallbacks | 3/3 startup fallbacks |
| Fresh Desktop seeded in World, with isolated Core retained | 3/3 early frames still loading and no complete World confirmed at the first capture | 3/3 startup fallbacks |
| World transition then remount | 1/1 fallback after the remount request | 1/1 fallback after the remount request |
| Short steady recovery, all of the above | 7/7 warm and final captures show World, 32 actors | 7/7 warm and final captures show World, 32 actors |

The fresh Desktop cases retained the same fixture terminal addresses.
All native sampling windows were OS-background. Endpoint status errors
were empty, including trials with a visible interruption banner.
No claim of interruption-free mixed startup is based on a loading
capture. Remount capture includes the preceding transition and cannot
attribute a retained banner to the remount alone.

### Memory and regression checks

In five fresh Node subprocesses per population and variant, a batch
of 35 new planners followed by two forced collections gave median
post-GC heap deltas of 12.9 → 20.7 KiB at one agent, 27.6 → 27.4 KiB
at eight and 20.3 → 6.9 KiB at 32. These process-level observations
include runtime and allocator changes. They do not measure peak memo
bytes. The 29B and 29D short, recovered, uninstrumented mixed direct
World cohorts sampled medians of 284.29 → 291.57 MiB private bytes
and 204.16 → 208.82 MiB working set. This historical native
comparison varies across processes and time. It does not isolate the
memo's transient memory cost or establish a leak.

Passed 564 Node tests, seven installer tests, four image detector tests,
20 benchmark-tool tests, eight strict character validations, production
syntax checks, and three source plus three extracted native mod checks.
The official public packager verified double-build equality, extraction
and privacy guards. The local candidate has 208 entries and 17,600,795
bytes with SHA-256
`EE6BF79F0A45065654B91FDBBB33A48BA4372A61CF698A1706A706AFEC006A78`.
All 114 runtime PNGs matched RC.7. The only production file replacement
in the isolated test package was `world-motion-2d.js`, SHA-256
`F65BBD0FA3DA4871AD50E105D7578EC66F97415F2363AF748CC126718414D001`.
No appearance, theme, install, sidebar, terminal navigation or timer
code changed. These checks do not establish a new physical owner
acceptance for drag or other interactive behavior.

Local evidence under `scratch/phase29d` includes
`native-ab-retry/raw.jsonl`, `benchmark-summary.json`,
`candidate-replay/raw.json`, `dense-summary.json`, trial captures and
traces under `dense-retry`, `node-memory.json`, and `regression.txt`.
The published RC.7 tag and archive were preserved. The personal runtime
and Phase 29B activation fixture remained untouched.

Both added instrumented direct-start traces displayed a fallback,
including the mixed case whose uninstrumented first frames were
inconclusive. Through the warm snapshot the mixed trace recorded
102 entries and 97 returns. The Working trace recorded 40 entries
and 25 returns, with 14 incomplete stacks in workplace planning and
one in labels. Short steady windows then returned 119/119 and 40/40
Render calls respectively. All Phase 29D disposable profiles and
workspace directories were removed after measurement.

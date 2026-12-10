# Phase 29E — Terrain connectors and live blocker cost

## Decision

Keep `685ce04` as a local experimental reference. The evidence supports
connector reuse independently of full-route reuse. Keep the combined
experiment in scratch because removing more route work exposes another
large startup cost in corridor traversal. This task does not promote an
optimization to the production runtime.

## Independent experiment

A uses the published RC.7 geometry algorithm. B adds the exact route
memo from `685ce04`. C memoizes terrain endpoint connectors with no
full-route memo. D combines the two. A/B/C/D share the instrumented
extraction of RC.7's two connector loops into a helper so construction
can be timed consistently. A and B still run that helper for every
request. They are instrumented reference variants. The unmodified
published ZIP remains the release and native historical control.

The connector computation selects up to six waypoints in existing
nearest order, walks each terrain segment, and retains the same ID,
distance, and tie ordering. A start connector checks endpoint to
waypoint. A goal connector checks waypoint to endpoint. The key
preserves full-precision coordinates, signed zero, direction, clearance
and sampling step. Main-island connector geometry is fixed for the
pass. Island selection remains in the original route finder. Direct
segments, Hideout routing and occupancy/reservation decisions retain
their original paths. The memo holds only internal link arrays and is
discarded with the synchronous workplace pass. Graph search reads those
links and does not mutate their order or entries.

The Native QuickJS Task comparison alternated variant order, discarded
one warm-up per cell and retained six samples. Cold clears static
adjacency before creating a controller. Warm primes adjacency before
creating a controller. Mixed is one Working worker in four with Idle
others. Working has all workers Working. The D experiment ran only in
dense cases, after C independently reduced work. The standalone split
Tasks and Render trials are separate. Machine-readable data include
call counts, timing medians/P95, seed, live checks and incomplete cells.

### Main A/B/C series

Each entry is median / P95 in milliseconds. An interrupted original
has no imputed timing.

| Population | Agents | A cold | B cold | C cold | A warm | B warm | C warm |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Mixed | 1 | 1.49 / 1.89 | 1.54 / 1.77 | 1.65 / 2.75 | 1.54 / 2.34 | 1.49 / 1.85 | 1.50 / 1.95 |
| Mixed | 4 | 1.52 / 1.58 | 1.62 / 1.75 | 1.53 / 1.78 | 1.55 / 2.26 | 1.57 / 2.51 | 1.79 / 2.52 |
| Mixed | 8 | 32.28 / 35.59 | 35.39 / 43.65 | 25.45 / 33.47 | 17.33 / 19.17 | 17.37 / 21.29 | 12.95 / 19.13 |
| Mixed | 16 | 90.43 / 104.57 | 74.98 / 81.73 | 56.28 / 69.79 | 79.69 / 86.93 | 62.77 / 73.90 | 40.50 / 48.13 |
| Mixed | 32 | 166.34 / 176.16 | 151.04 / 155.73 | 90.08 / 94.25 | 158.91 / 166.80 | 140.14 / 151.43 | 77.56 / 91.60 |
| Working | 1 | 1.75 / 2.79 | 1.55 / 2.98 | 1.94 / 2.39 | 1.49 / 1.51 | 1.54 / 2.76 | 2.21 / 3.08 |
| Working | 4 | 23.84 / 28.17 | 27.88 / 30.84 | 23.45 / 28.25 | 11.56 / 15.05 | 11.52 / 15.67 | 11.34 / 16.03 |
| Working | 8 | 78.94 / 84.53 | 77.97 / 99.10 | 53.63 / 57.97 | 64.77 / 69.66 | 65.62 / 74.82 | 35.71 / 46.96 |
| Working | 16 | 314.43 / 332.13 | 184.00 / 205.11 | 139.11 / 150.99 | 309.43 / 338.06 | 172.77 / 181.31 | 122.06 / 127.09 |
| Working | 32 | Interrupted | 255.55 / 267.90 | 245.96 / 286.64 | Interrupted | 239.22 / 276.88 | 239.29 / 260.91 |

### Independent dense cohort including D

| 32-agent task | A | B | C | D |
| --- | ---: | ---: | ---: | ---: |
| Mixed cold | 165.34 / 172.61 | 164.67 / 170.48 | 85.57 / 89.92 | 85.83 / 93.53 |
| Mixed warm | 160.69 / 176.31 | 144.76 / 154.25 | 78.90 / 92.45 | 71.91 / 76.43 |
| Working cold | Interrupted | 259.64 / 263.21 | 253.60 / 272.94 | 186.13 / 203.38 |
| Working warm | Interrupted | 234.17 / 274.98 | 242.49 / 249.68 | 173.32 / 192.10 |

In the independent mixed cold cell, C reduced planning median by about
48% and P95 by about 48%. D did not improve the cold mixed median over
C. In all-Working, D improved the cold median by about 27% over C.
This shows complementary reuse in the heavy fixture with substantial
work still present. No result measures an overall CPU or frame-rate gain.

### Connector and blocker attribution

At 32 mixed, C reused 38 / 50 connector requests. At 32 Working it reused
190 / 202. Both built only 12 unique endpoint/direction entries and
retained 42 link records at the high-water mark. The mixed and Working
connector construction buckets in the independent dense cohort were
24.51 and 26.96 ms respectively. Total measured lookup and key time
was approximately 0.29 ms for mixed and 1.09 ms for Working per pass.
D removed the 100 full-route repeats and then reused 32 / 44 connectors
for the remaining Working requests. The bounded D pilot peaked at 12
connector entries and 28 full-route results.

Live blocker timings below are nested within planning and geometry is
nested within blockers. Counts are the detail sample, with no timing
inference from that sample's extra count hooks.

| 32-agent fixture | Blocker calls | Corridor traversal ms | Live occupant scans ms | Blocker inclusive ms | Occupant arrays / polygon tests | Stationary actor visits / distance tests |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Mixed, C | 32 | 21.57 | 4.34 | 26.95 | 28 / 868 | 92 / 186 |
| Working, C | 128 | 97.88 | 20.56 | 122.30 | 121 / 3,751 | 369 / 760 |
| Working, D | 128 | 98.09 | 20.68 | 122.95 | 121 / 3,751 | 369 / 760 |

A separate count replay found 28 distinct directed polylines in both
32-agent profiles. The mixed pass traversed them 32 times and the
Working pass 128 times, yielding four and 100 exact repeats.
Every repeated polyline returned the same ordered corridor list.
The connector table probe serialized 12 keys and 42 link records to
2,152 bytes. This excludes runtime Map, Array and object overhead
and is neither a QuickJS allocation measurement nor process memory.
The bounded entry counts and allocations above are the supported
memory assessment.

The Working details sample made 121 corridor holder lookups and 416
availability reservation lookups. Corridor holder median total
was approximately 0.10 ms. The 760 stationary actor/segment tests
totaled about 0.9 ms. The route traversal helper samples each exact
polyline and allocates its corridor list and visited set on every call.
Its output depends on map geometry and route points. The occupancy
helper then allocates an actor list per visited corridor and checks
the current actor positions. The latter is dynamic and remains live.
Counts and outcomes agreed across the complete variant pairs.

### Small-population costs

B had zero route hits at 1, 4 and 8 agents in these fixtures. Median
Map initialization was below 0.001 ms in the Working cells. The
accumulated key plus lookup time was 0.007, 0.018 and 0.105 ms.
Point copying took 0.005, 0.013 and 0.013 ms respectively and copied
a median of 2, 10 and 6 points. These measured costs do not explain
the multi-millisecond differences between some no-hit trial medians.
The previous eight-Working cold median regression did not reproduce
here (78.94 → 77.97 ms), though the tail was higher (84.53 → 99.10 ms)
and the four-Working cold median and eight-mixed cold median were
higher. The no-hit overhead is real, while a consistent 1–8 agent
timing penalty of the prior magnitude is not established. The Map
is already allocated lazily on the first valid route request.
The evidence does not justify an agent-count threshold.

### Correctness

Pure source-copy replay tested 480 seeded planner lifecycles across the
five populations and both worker profiles, comparing complete actor
state, routes, reservations, statistics, movement ticks, status
updates and Space change against published RC.7. C's connector resolver
also preserved full route results across 1,600 directed endpoint and
option combinations, including fractional positions, invalid terrain,
changed clearance, sampling step and expanded mode. Both native
cohorts agreed wherever two or more variants completed the same seeded
case. An interrupted original is excluded from native equivalence,
with equivalent output for its inputs covered in Node. The five focused
route tests and 20 benchmark-tool tests passed.

## Native startup qualification

C and D were tested as uninstrumented disposable package copies. Each
cell is one independent pilot. The native mixed fixture reports eight
Working, eight Idle and sixteen Blocked. The all-Working fixture reports
32 Working. These native capacity pilots differ from the synthetic
mixed Task fixture used for cost attribution.

| 32-agent startup | C mixed | D mixed | C Working | D Working |
| --- | --- | --- | --- | --- |
| Cards-to-World | World at first capture | Fallback | Fallback | Fallback |
| Fresh Desktop, isolated Core and terminals retained | First frame inconclusive | First frame inconclusive | First frame inconclusive | Fallback |
| World then layout remount | Fallback | World at first capture | Fallback | Fallback |

All twelve uninstrumented pilots preserved the isolated terminal
addresses and recovered to 32 actors in the later captures. The
instrumented D Working transition also displayed a fallback. Through
warm-up 68 Render calls entered and 59 returned. Eight recorded
stacks stopped in workplace planning and one in sprite construction.
The short steady window returned 87 of 87 calls with a returned P95
of 23.77 ms. Every pilot was OS-background. All disposable Phase
29E profiles and workspaces were removed.

A fallback is a failed startup even after recovery. A healthy first
capture without full Render accounting cannot prove interruption-free
startup. The remount capture includes the preceding transition and
cannot assign a retained banner exclusively to remount. The separate
dense endurance gate remains closed. Foreground Cards and 30-minute
foreground endurance remain pending.

## Proposed smallest follow-up

Keep B and D as reversible experimental checkpoints. Advance a
disposable follow-up that reuses the **ordered static corridor list
for identical route geometry within a planning pass**, with connector
reuse as its independent comparator. For D the already memoized
geometric route result can carry a lazily computed corridor list for
that pass. Run actor-position, stationary blocker, corridor intent,
reservation and final segment validation on every attempt. A new
route result, changed points or a new pass must use fresh corridor
geometry. Preserve traversal order and the signed, exact coordinate
contract. Verify no cached arrays are exposed to mutable consumers.
The unmodified published RC.7 remains the deployment baseline.

First compare cold and warm median/P95, actual corridor traversals,
cache size/key cost and exact route/assignment outcomes at 1–32
actors. Include a fixture where the same path becomes blocked
between two requests, and another where a corridor reservation changes
between requests. Apply the existing 32-agent startup gate of three
independent direct starts and three transitions with zero fallback
and no interrupted Render, then the three 60-second endurance
trials. Recovered short windows and returned-only P95 do not satisfy
that gate. No 29E experiment is approved for production or installation.

## Evidence

The experiment drivers, disposable sources and original outputs live
under ignored `scratch/phase29e`. `native-ABC/raw.jsonl` and
`native-ABCD-dense/raw.jsonl` hold the Task matrices. `summary.json`
contains grouped resource and duration statistics with interrupted
cells. `node.json` records the independent correctness runs.
`blocker-repeat.json` records the polyline counts and serialized
connector payload.
`startup-C` and `startup-D` hold native captures, visibility and
process measurements. Prior RC.7, Phase 29C and Phase 29D evidence
remain separate.

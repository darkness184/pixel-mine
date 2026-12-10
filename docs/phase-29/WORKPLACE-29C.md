# Phase 29C — Workplace planning cost isolation

## Decision

Cold route construction was the largest measured workplace-planning cost.
Recommend a bounded, per-pass reuse experiment for exact geometric route
requests. Preserve all live occupancy and movement checks. The experiment
needs a before/after native replay before any runtime change is accepted.
The 32-agent startup and foreground Cards/endurance gates remain open.

## Execution path and existing reuse

```text
Mine.render → mineView → mineWorld → WorldMotion2D.sync
  ├─ Reconcile actors, spawn positions, working eligibility and reservations
  ├─ planWorkplaces
  │  ├─ activeMoverCount
  │  └─ For pending, ready actors in insertion order
  │     ├─ isDestinationFree → reservation Map lookup → live actor/route-end scan
  │     ├─ Sort available anchors by distance
  │     └─ planRouteTo for up to four nearest candidates
  │        ├─ Recheck availability, then handle already-at-station
  │        ├─ findExpandedRoute → island guard → main or Hideout path
  │        │  └─ Main: direct segment, cached graph, endpoint connectors, graph search
  │        ├─ routeHasStationaryBlocker → corridor occupancy and holder
  │        │                           → stationary actor/segment distance checks
  │        ├─ Validate terrain segments, build metrics
  │        └─ Commit reservation, route and workplace state
  └─ planEligible (separate scenic movement path)
Mine.mineWorld → worldStageScene → label layout and native node construction
```

Main-island graph adjacency already caches by clearance. The cache retains
the validated static waypoint edges, while endpoint links and route queries
are rebuilt. The small Hideout graph is assembled on its non-direct path.
Working anchors are nine frozen map-space points. Actors allocate spawn
slots deterministically from seven canonical points, so larger fresh
populations repeatedly query routes from identical positions. Actor
positions, route endpoints, corridor ownership and reservations are live
state. A route result alone cannot establish that a worker can take it.

Map geometry stays fixed at 1536 × 1024 for the main island and 1536 × 1568
for expanded World. Segment sampling depends on map distance, clearance and
step. Camera zoom and sidebar dimensions affect projection and label
placement. They do not scale workplace route search. More eligible actors
can increase the number of candidate checks. Reservation conflicts,
coincident actors, early rejects and the mover limit can change the
attempt count. The fixture curves do not establish a universal complexity
class or a hard population threshold. [Motion controller](../../mods/pixel-mine/world-motion-2d.js) · [Terrain routing](../../mods/pixel-mine/world-terrain.js) · [Main-island navigation](../../mods/pixel-mine/world-navigation.js)

## Measurement method

Used published RC.7 `72b189d1e5d93e9d4825fa5461fe8f80cc969d60` on the work
machine recorded in 29A. Native isolated Herdr Desktop 0.1.21 and Core
0.1.23 executed disposable QuickJS Tasks. Node 24.18.0 separately ran the
same modules with counting wrappers and presentation stubs. The fixtures
use 1, 4, 8, 16 and 32 current-Space workers with seeded randomness. Mixed
means one Working worker per four and the rest Idle. All-Working is a
separate stress fixture. Neither fixture is a replay of the owner's live
sessions or a reconstruction of exact 29B failure inputs.

Cold means a new motion controller with the diagnostic adjacency cache
cleared. Warm-geometry means a new controller with static adjacency
available, so fresh assignment still occurs. Unchanged means rerunning
sync on the same population after initial assignment. The availability
sweep checks every actor-anchor pair without selecting or assigning a
workplace. A separate counting pass keys directed terrain checks and
route queries on exact coordinates and effective options. Timing excludes
that key generation. The timed functions retain instrumentation overhead.

Six native observations per completed cell were retained after discarding
one or two warm-ups, depending on whether the cell used a split or combined
Task. The Node series retained 24 seeded observations per cell after
eight warm-ups. Nested timings are inclusive. In paired combined native
cases, uninstrumented-within-the-copy cold sync versus profiled cold sync
was 93.51 vs 98.62 ms for eight all-Working workers and 97.75 vs 103.66 ms
for sixteen mixed workers. Different sample order and runtime variance
prevent using these differences as a universal overhead correction.
Durations are Task-scope wall time. They are distinct from Render
deadline accounting, GPU time and displayed frames.

## Native scaling

Median milliseconds per pass. Stage builds the scene using native node
constructors in a Task, with the fixture theme and minimal labels, before
host attachment or presentation. The standalone labels column is a
separate solve. The stage also solves labels internally. Nested columns
cannot be added.

| Population | Agents | Cold plan | Warm-geometry plan | Unchanged plan | Cold route construction | Standalone labels | Scene construction |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Mixed | 1 | 1.56 | 1.68 | 0.005 | 0.67 | 0.08 | 2.10 |
| Mixed | 4 | 2.21 | 2.37 | 0.007 | 1.06 | 0.19 | 3.11 |
| Mixed | 8 | 34.04 | 21.84 | 0.007 | 31.20 | 0.72 | 4.90 |
| Mixed | 16 | 103.45 | 83.26 | 0.011 | 82.12 | 2.60 | 8.96 |
| Mixed | 32 | 201.45 | 185.80 | — | 165.40 | 10.09 | 22.12 |
| Working | 1 | 1.70 | 1.50 | 0.006 | 0.72 | 0.08 | 2.07 |
| Working | 4 | 28.06 | 13.56 | 0.007 | 21.16 | 0.23 | 3.24 |
| Working | 8 | 98.45 | 76.95 | 0.010 | 80.46 | 0.77 | 4.79 |
| Working | 16 | 362.02 | 351.89 | — | 299.92 | 2.66 | 8.30 |
| Working | 32 | Interrupted | Interrupted | — | See batched replay | 10.14 | 20.27 |

At 32 mixed, the cold pass had 32 route requests, 359 terrain-segment
checks, 104 availability checks and 32 live blocker checks. Median totals
were 150.50 ms in terrain-segment checks, including static graph build
and route validation, 32.18 ms in live blockers and 2.62 ms in availability.
The 104 reservation Map lookups took 0.043 ms as a nested bucket.
The 288-call sweep before assignment took 7.14 ms end to end. By comparison,
16 mixed ran the 144-call sweep in 2.04 ms before and 2.02 ms after
assignment. The 32-working native sweep took 6.87 ms before assignment.
Dense-native after-assignment sweeps and unchanged passes were unavailable
in the split native runner. The 32-agent Node unchanged pass was about
0.001 ms with zero route or availability calls. The 32-agent Node sweeps
were 0.53–0.60 ms across both states and profiles. Node durations should
not be used to predict QuickJS latency.

The initially combined native Task exceeded its execution budget at
16 Working. Separate Tasks recovered valid timings there and at 32 mixed.
Both isolated full-plan Tasks for 32 Working interrupted before emitting
a result. The desktop log records an interrupted promise continuation.
No elapsed or P95 value was assigned to those incomplete calls. The first
native probe also had a module-loading timeout, resolved by keeping the
reference copy inside its auxiliary mod. An earlier scene probe used an
incomplete palette and was excluded. The final scene probe used the
verified native theme.

## Repeated work and ranking

| Fixture | Route requests | Repeated exact routes | Route-construction terrain checks | Repeated exact terrain checks |
| --- | ---: | ---: | ---: | ---: |
| 8 mixed | 5 | 0 | 41 | 13 |
| 16 mixed | 16 | 4 | 184 | 126 |
| 32 mixed | 32 | 4 | 332 | 237 |
| 8 Working | 15 | 0 | 147 | 87 |
| 16 Working | 64 | 36 | 652 | 557 |
| 32 Working | 128 | 100 | 1,340 | 1,245 |

These are medians in the separate-count replay with warm adjacency.
The 32-Working sequence for one seed was replayed in 16 native Tasks
with eight route calls each. The 100 repeated requests returned the
same valid/invalid state, reasons and point sequences as their first
occurrences. Timed duplicate calls totaled 387.97 ms and the 28 first
occurrences totaled 118.10 ms, across separate Tasks. These sums measure
repeated work under that replay. They are neither a measured full-plan
duration nor a projected end-to-end saving.

1. **Terrain route construction leads.** Segment checks inside repeated
   endpoint connector tests and route requests account for most measured
   cost. Existing adjacency reuse saves about 16 ms in the 32-mixed
   example, while the warm-geometry plan still took 185.80 ms.
2. **Live blockers rank next.** Corridor and stationary blocker checks
   are material. Their input changes when a worker begins moving or
   reserves a workplace.
3. **Availability ranks below both.** Availability does repeat destination
   checks. The 32-mixed and 32-Working counting replays visited about
   2,710 and 10,805 actor records respectively, yet the measured
   32-mixed availability cost was only 2.62 ms. Map lookup alone was
   smaller still.
4. **Scene and labels remain relevant to Render headroom.** The measured
   steady presentation path has its own cost. Startup route reduction
   must leave room for the normal scene; do not remove visible work.

The results explain why a cold callback can run out of budget while the
unchanged planner is cheap. They do not establish that one specific
optimization will clear all native startup failures.

## Smallest proposed change and gate

Start with a scoped memo of the pure geometric route result inside a
single synchronous `planWorkplaces` pass. Match exact directed endpoints,
effective clearance, step and expanded terrain mode. Keep the original
route algorithm and tie-breaks. Treat cached points as read-only and
copy for any consumer that can mutate them. Drop the memo on completion,
on interruption and before any subsequent pass. Never cache whether a
destination is free, whether a stationary actor blocks a route, or
whether a reservation can be committed. Those checks must run at their
current decision points. The scope needs no timer or persistent state.

Expected effect is workload-dependent. The replay exposes 100/128
duplicate route requests in the all-Working case and only 4/32 in the
mixed case. If the scoped route memo misses the mixed-fixture target,
evaluate one smaller-granularity alternative for exact waypoint connector
or terrain-segment reuse within the same pass. Preserve directed segment
keys and resolved options. Its upper opportunity is the repeated-check
count, and key materialization and lookups must be timed. Avoid a
persistent full geometry cache because the static adjacency already has
its own cache, cold build is a minority of dense cost, and persistent
entries add retention and invalidation work. Defer dynamic occupancy
memoization and staged startup work until there is evidence they are
needed. Visibility suppression and Card virtualization address separate
paths and are outside this proposal.

Before considering integration:

- Replay all five populations and both workload profiles. Require fewer
  route computations on duplicate-heavy fixtures, unchanged chosen
  routes/reservations and no material regression at 1–8 workers. Report
  cold planning and route median/P95, cache hits and key overhead.
  A proposed experiment target is at least 25% lower cold planning P95
  in the matched 32-mixed Task. The 32-Working Task must first complete
  before reporting an after P95 against its interrupted baseline.
- Differential fixtures should cover equal-distance ties, duplicate and
  distinct starts, at-station assignments, disconnected or invalid
  routes, moved blockers, new reservations during a pass, held/swimming/
  ferry actors, and Space changes. Check exact route points, assignment
  order, fallback state, reservations and actor identities. Add a
  mutation-isolation fixture and instrumented failure/re-entry fixture
  to prove no mutable or incomplete result crosses passes.
- Require three interruption-free 32-agent direct starts and three
  Cards-to-World transitions, then three healthy 60-second trials after
  warm-up. Record incomplete calls separately and retain the prior
  completed-Render headroom targets. Check normal visual output,
  warnings, navigation, gesture behavior, 16-agent controls and the
  five production timer sites. No increase in the host execution budget.
- Foreground Cards and the 30-minute foreground endurance gate remain
  pending from 29B. Keep owner-assisted measurement independent of this
  isolated proposal.

## Evidence and reproduction

Local artifacts are under ignored `scratch/phase29c`. The benchmark files
are `replay.mjs`, `native.py`, `native_split.py` and `native_route.py`.
Use a clean output directory, the verified public RC.7 ZIP and the
existing isolated profile harness. The Node runner produced
`final-replay/raw.json` and `route-replay/route-inputs.json`. The native
runners produced `native-final/raw.jsonl`, `native-split/raw.jsonl` and
`native-route/raw.jsonl`. `summarize.py` produces `summary.json`,
`scaling.csv` and `route-summary.json`. `plot.py` renders
`planning-scaling.png`. Earlier blocked attempts remain locally
available. Scoped cleanup removed the Phase 29C workers and profiles.
Phase 29B's separately requested activation fixture remains available.

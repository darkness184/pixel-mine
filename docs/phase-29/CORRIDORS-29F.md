# Phase 29F — Static corridor reuse and architecture decision

## Isolated implementation

Variant E extends the combined route and endpoint connector experiment D.
A workplace planning pass owns a lazily allocated WeakMap keyed by the
exact route point-array object returned by that pass's exact-route memo.
That route memo already distinguishes directed endpoints, full precision,
signed zero and the fixed expanded terrain, clearance and step contract.
Only the original ordered return value of `corridorsAlongRoute` is
cached, with the list frozen. This association is valid because the
waypoint sequence and corridor polygons remain constant within the pass.
The point array never escapes as live mutable actor state, because the
route memo copies points on commit. A newly constructed point array
gets its own computation. No lookup uses actor count as an input.

Corridor geometry samples the route points with fixed spacing and
looks up static polygons in traversal order. The caller still evaluates
actor occupancy, corridor ownership, stationary actor distances and
destination availability for each attempt. Terrain revalidation,
reservation commits, movement and ordering stay on the original path.
Other calls use the original corridor computation directly. Both WeakMap
and route Map are unreachable after the synchronous pass ends.
All source changes are in ignored disposable copies.

## Correctness

Compared full actor state, routes, reservations, statistics, status
transitions, movement ticks and Space replacement against the published
RC.7 modules in 480 seeded planner lifecycle fixtures. The 1,600 route
option/coordinate fixtures also exercised the connector contract used by
E. An independent E fixture checked every frozen static list against
the original traversal. The dense route pass produced 128 requests and
28 distinct lists. The next pass rebuilt its own lists. On an identical
cached upper-stairs route, inserting a stationary occupant, moving that
occupant and changing the corridor holder produced the same live
decisions as the uncached path. Direct mutation of the frozen list
failed. Complete native Task variants agreed on ordered route outcomes
and reservations for each of 144 matched fixture keys. Interrupted
controls supply no equivalence result or estimated duration.

## Matched QuickJS Task matrix

A is RC.7 geometry, B exact route reuse, C connector reuse, D both
geometric route optimizations and E all three. Like Phase 29E, the A–E
timing copies share connector loop extraction for attribution. The
published A source also serves as the independent uninstrumented
correctness baseline. Alternate variant order, one warm-up and six
retained observations. Cold clears diagnostic static adjacency, while
warm primes it and starts a fresh controller. Mixed uses one Working
agent in four and otherwise Idle. Working has all workers Working.
Values are median / P95 in milliseconds. These are Task-scope times
and cannot be compared directly with displayed frame durations.

| Agents | Population | Geometry | A | B | C | D | E |
| ---: | --- | --- | ---: | ---: | ---: | ---: | ---: |
| 1 | mixed | cold | 1.55/1.68 | 1.57/1.94 | 1.50/1.88 | 1.55/2.41 | 1.53/1.73 |
| 1 | mixed | warm | 1.47/1.70 | 1.48/1.71 | 1.49/2.01 | 1.55/1.63 | 1.49/2.56 |
| 1 | working | cold | 1.51/2.47 | 1.53/1.64 | 1.51/1.65 | 1.61/1.75 | 1.60/1.70 |
| 1 | working | warm | 1.48/1.69 | 1.48/1.50 | 1.55/1.64 | 1.49/2.70 | 1.49/2.01 |
| 4 | mixed | cold | 1.54/1.67 | 1.53/1.58 | 1.69/2.67 | 1.56/1.69 | 1.55/1.56 |
| 4 | mixed | warm | 1.59/1.72 | 1.64/1.76 | 1.58/1.82 | 1.57/1.86 | 1.59/1.72 |
| 4 | working | cold | 23.61/26.68 | 23.73/25.29 | 23.39/25.83 | 23.65/24.24 | 24.05/25.08 |
| 4 | working | warm | 11.67/13.17 | 11.60/12.29 | 11.47/11.89 | 11.99/12.96 | 11.58/11.83 |
| 8 | mixed | cold | 35.85/38.69 | 30.45/34.86 | 24.34/29.88 | 25.35/26.33 | 26.00/26.82 |
| 8 | mixed | warm | 16.44/19.59 | 16.28/17.78 | 11.99/12.74 | 11.95/13.08 | 12.00/12.70 |
| 8 | working | cold | 70.57/75.93 | 70.55/73.76 | 46.02/48.06 | 46.79/56.67 | 47.83/56.59 |
| 8 | working | warm | 57.93/72.52 | 61.05/73.24 | 36.42/38.57 | 34.02/34.65 | 34.28/39.53 |
| 16 | mixed | cold | 84.35/92.45 | 67.60/78.23 | 50.36/54.95 | 51.29/54.97 | 47.36/49.03 |
| 16 | mixed | warm | 74.57/81.50 | 57.87/62.11 | 38.73/42.47 | 38.07/41.42 | 37.39/38.47 |
| 16 | working | cold | 293.30/303.06 | 162.45/179.64 | 122.79/129.14 | 104.18/115.68 | 80.02/84.29 |
| 16 | working | warm | 279.16/284.42 | 149.05/160.43 | 111.77/129.14 | 90.38/96.34 | 67.88/72.17 |
| 32 | mixed | cold | 153.40/163.83 | 139.24/151.58 | 82.33/94.71 | 80.58/89.54 | 79.31/81.77 |
| 32 | mixed | warm | 145.19/157.24 | 130.82/143.97 | 69.25/72.32 | 67.80/70.63 | 65.33/67.15 |
| 32 | working | cold | interrupted | 231.55/241.83 | 224.65/234.81 | 170.57/175.98 | 101.67/117.23 |
| 32 | working | warm | interrupted | 218.86/223.57 | 216.21/231.89 | 160.01/167.36 | 88.45/91.59 |

At 32 Working, D → E reduced cold planning median from 170.57 to
101.67 ms and P95 from 175.98 to 117.23 ms. The corridor bucket fell
from 87.11 to 19.62 ms. The number of constructed lists fell 128 → 28
from 100 hits. At 32 mixed, 4 of 32 requests hit and cold median changed
80.58 → 79.31 ms. E outperformed A in the 32 mixed replay, but the
remaining median alone is larger than the historical Render budget.
This is neither the duration of a failed full Render nor a startup pass.

| 32 Working, cold | D | E |
| --- | ---: | ---: |
| Route attempts / actual geometry constructions | 128 / 28 | 128 / 28 |
| Connector requests / constructions | 44 / 12 | 44 / 12 |
| Static corridor traversals | 128 | 28 |
| Static corridor construction, median ms | 87.11 | 19.62 |
| Live physical corridor occupancy calls / ms | 121 / 18.18 | 121 / 18.57 |
| Stationary segment distance calls | 760 | 760 |
| Live blocker bucket in E, geometry timed separately | — | 21.81 ms |

E's corridor memo, including lazy initialization and lookup, spent
0.055 ms total per 32 Working pass and 0.018 ms per mixed pass. Frozen
array construction and insertion remain in the measured total and
were not individually attributed. Peak logical footprint was 28 static
lists containing 27 corridor IDs, alongside 28 route results and 12
connector entries. No native per-object heap attribution was verified.
At 1–4 agents, E medians stayed within 0.40 ms of A for the matched
cells. At eight, E beat A but was close to D because static repeats
were limited. Small cell P95 differences are variable. These short
runs do not establish overall memory or CPU savings and do not
justify an agent-count threshold.

## Architecture decision

The all-Working transition showed a native interruption despite the
Task-level gains. Keep `685ce04` and the independent C, D and E evidence
as experiments. Connector reuse is the strongest independent geometry
change across profiles. Full-route reuse is complementary in the
all-Working fixture and gives the exact point identity used by E.
Static corridor reuse substantially reduces the Working case, with
modest additional benefit in the mixed case. Retain all three only
in the strongest experimental comparison. Promote none of them
on the evidence of this task. The deployment baseline remains RC.7.

The remaining 32-Working E cold Task contains about 52 ms of actual
route construction, 20 ms of static traversal and 22 ms of remaining
live blocker work, plus other planner bookkeeping. That division
describes the controlled fixture, not exclusive time for any
interrupted Render. The native path must also reconcile crew and
animation, synchronize motion and other controllers, load and apply
assets, project actors and construct the stage and labels. The
historical Phase 24 preflight moved a synchronous sync to Task but
still had two incomplete Renders and partially mutable state.
Do not repeat that move as a fix. [Phase 24 lifecycle experiment](../phase-24/LIFECYCLE-24B23.md)

### Host capability verification

Review pinned upstream Desktop v0.1.21 commit
`4e6c8b3b3a146925aeae9069d4c06d328c2c44a1` alongside the installed host.
Its interrupt handler sets 50 ms for Render/Layout and 500 ms for
Event/Task scope. The public declarations expose `cx.spawn`, `cx.sleep`,
`Task.cancel` and `cx.notify`. A call-scoped Context expires across
await. AsyncContext is the documented owner context for tasks.
Notification is legal from an event or task and forbidden inside
Render. Sleep resumes script on the UI thread under a fresh Task
scope. The 500 ms ceiling does not imply a responsive UI or
guarantee a paint between slices. No verified off-thread mod JS
planner or GPUI node reuse contract was found in these sources.
[Interrupt budgets](https://github.com/herdrdev/herdr-app/blob/4e6c8b3b3a146925aeae9069d4c06d328c2c44a1/crates/herdr-shell/src/engine/quickjs/sandbox.rs#L425) · [Scheduler](https://github.com/herdrdev/herdr-app/blob/4e6c8b3b3a146925aeae9069d4c06d328c2c44a1/crates/herdr-shell/src/engine/quickjs/scheduler.rs#L502) · [Released API declarations](https://github.com/herdrdev/herdr-app/blob/4e6c8b3b3a146925aeae9069d4c06d328c2c44a1/api/released/gpui-kit.d.ts#L282)

### Bounded staged-initialization proposal

1. **Separate one-time preparation from node construction.** Test a
   view-owned startup Task triggered by mount or mode/Space change,
   holding an immutable generation of the inputs used by workplace
   planning. Snapshot stable actor keys, status and eligibility,
   positions, active route and reservation state and geometry version.
   Leave camera, viewport, current focus, sprite frame and effects
   to the existing presentation path. Render consumes completed
   initialization and must not retry the same heavy planning
   synchronously while the Task is pending.
2. **Validate deterministic, resumable planning in a disposable
   prototype.** Advance in original actor and candidate order on a
   private draft. Use resumable units for route or collision work
   if a single candidate is too expensive. A finite chain of
   `cx.sleep` continuations can yield to the host, with measured
   scheduling latency. Keep a generation guard and cancel obsolete
   work on Space change, remount or view close. Rerun live checks
   or reject the draft if canonical inputs have changed. Never
   write reservations or positions from a stale generation.
3. **Publish one complete generation.** Commit through
   WorldMotion2D as the sole position authority, preserving
   exact route order and eligibility. Never commit partly prepared
   actors or replay accumulated animation. Determine separately
   whether the first full stage can fit the Render budget once
   planning is removed. If showing the preceding Cards view or an
   explicit startup indicator would change transition behavior,
   request owner approval for that UI contract before implementing.
4. **Measure the prototype before considering production.** Report
   task entries and returns, per-slice time, yield delay, stale
   cancellations, elapsed time to the first complete World view,
   native Render and Layout failures and actor equivalence.
   Compare to E without changing viewport/effects or adding recurring
   timers. If first stage construction still interrupts, report that
   measured boundary. Do not move more work blindly or add another
   cache layer.

The existing acceptance gate stays three independent healthy direct
starts and three healthy Cards-to-World transitions with correct
32-actor presentation, no fallback and zero interrupted Render.
Check remount, working and mixed populations. After the startup
gate passes, require three healthy 60-second dense samples following
warm-up. Foreground Cards and representative 30-minute foreground
endurance remain separate and pending.

## Native startup outcome

The strongest Task candidate E ran uninstrumented in six isolated
native pilots and in two additional traced transitions. Native mixed
was eight Working, eight Idle and sixteen Blocked. The all-Working
fixture had 32 Working. Fresh Desktop startup retained the isolated
Core and the same terminal sessions. Both first direct-start frames
were still inconclusive, so no direct-start pass is assigned.

| 32-agent pilot | Mixed first capture | All-Working first capture |
| --- | --- | --- |
| Cards to World | World visible | Interruption fallback |
| Fresh Desktop seeded in World | World coverage unconfirmed | World coverage unconfirmed |
| World transition then layout remount | World visible | Interruption fallback |

All eight pilots rendered the expected 32 actors in the short
steady captures. All sampling windows were OS-background. An
uninstrumented healthy capture cannot prove that all Render calls
returned. The traced mixed transition appeared healthy at first
capture but recorded 143 entries and 142 returns through warm-up.
The traced Working transition showed a fallback and recorded 90
entries and 83 returns. All eight incomplete startup stacks stopped
in workplace planning. Short post-recovery windows recorded 171/171
and 114/114 completed Renders, with returned P95 24.64 and 17.27 ms
respectively. Those returned timings do not remove the startup failures.
Dense endurance was held after the startup failure.

## Evidence and preservation

The ignored `scratch/phase29f` folder contains the A–E experimental
module copies, generation driver, Node equivalence output
(`node.json`), native raw Task observations
(`native-ABCDE/raw.jsonl`), `task-summary.json`, and the
`startup-E` captures and traces indexed by `startup-summary.json`.
`corridor_contract.mjs` reproduces the static/dynamic boundary fixture.
Five focused route tests and 20 benchmark-tool tests passed.
Disposable Phase 29F native profiles and workspaces were removed.
The tracked runtime, layouts and themes match the Phase 29E
checkpoint. Published RC.7 and the personal runtime were preserved.

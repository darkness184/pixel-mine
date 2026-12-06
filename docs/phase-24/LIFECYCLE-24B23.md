# Task 24B.2.3 — World Render lifecycle experiment

The runtime control is local checkpoint a94e6f1 and the checksum-verified
official package beginning 633760F4. The published RC.5 package remains the
historical control. Its dense startup failure was already observed in
24B.1 and 24B.2. The fresh comparison uses disposable copies of a94e6f1.

## Lifecycle inventory

| Boundary | Work and ownership |
|---|---|
| Mount | Read view and appearance preferences, allocate canonical controllers, refresh crew, start existing timers, initiate World asset loads if selected |
| Cards-to-World | Clear camera and interaction state, select and persist view, start missing atlas loads, request Render |
| Remount | Recreate view-local controllers and read preferences using the surviving host sessions |
| Space and population changes | Crew refresh reads native state, reconciles outcomes and animation tracks, reconciles interaction and transport controllers, and notifies when state changes |
| Existing scheduled work | Crew and animation callbacks advance state and request redraws. Asset tasks publish verified availability. Render retains fallback advancement and reconciliation. |
| Render before scene | Read theme, Spaces, agents and panes. Advance animation, synchronize effects and outcomes, create worker presentation records and environment nodes. Synchronize canonical WorldMotion2D, select routes, update social and activity state, run bounded motion steps, update swimming and ferry, resolve viewport and camera, and project actors. |
| Scene construction | Filter by visibility, construct background and depth layers, resolve atlas frames, build native actor and effect nodes, solve and construct labels, build controls and attach handlers. |
| Layout and pointer | Measured dimensions can request another Render. Pointer and camera handlers mutate their supported state and request a redraw. |

The installed-matching Herdr 0.1.20 source uses a 50 ms QuickJS budget for
Render and Layout, and 500 ms for Event and Task. Event callbacks are
synchronous. The scheduler re-enters deferred callbacks under Task scope
on the UI runtime. Task is a different budget, not a worker thread.
Asset I/O can yield, whereas synchronous preparation occupies its callback
until completion or interruption. A Render could already be queued before
an asynchronous task returns. Layout callbacks still share the shorter
budget and do not provide a safe preparation destination.

## Bounded prototype

The diagnostic invokes a canonical WorldMotion2D sync in the existing
disposable Task callback immediately before selecting World. It refreshes
the current crew and its animation keys/statuses/walk availability, recording
entry, completion, elapsed time and population. No new timer, GPUI node
cache or position replica is involved. Normal Render still independently
reads the current native state and synchronizes the controllers. This is a
counterfactual about the cost of initializing before Render, not a
production lifecycle design. It can advance animation or plan differently
from a normal transition, and an interruption within sync can leave
partially advanced state. No atomic rollback exists for that controller.

A second, full presentation snapshot was considered and rejected before
native implementation. Stable atlas and identity metadata can be keyed by
asset generation and actor assignment, but prior timings do not show those
lookups dominating. Projection and labels require current actor positions,
warnings, focus/hover, viewport, app and camera zoom, label mode, HUD
geometry and previous placements. Appearance, drag, animation frames and
effects also change final presentation. Layout measurements are first
available after rendering. Publishing a completed data object could be
atomic, but that would not make an already mutated simulation atomic.
Using a previous completed snapshot would expose stale data across
Space/crew changes unless matched to the current inputs, and a mismatch
would still need a current render calculation or an owner-approved
loading policy. The prototype tests the most direct startup hypothesis
without adding that policy.

## Results and gate decision

| Evidence | a94e6f1 | Task preflight |
|---|---:|---:|
| Visible fallback at first capture | 3 / 3 | 0 / 3 |
| Final canonical and viewport actor counts | 32 / 32 in each trial | 32 / 32 in each trial |
| Preparation completion and elapsed | Normal Render path | 3 / 3, 146.79?160.94 ms |
| Diagnostic Render entries / returns | 310 / 303 | 315 / 313 |
| Diagnostic returned Render median / P95 / max | 20.63 / 37.77 / 56.04 ms | 21.74 / 31.30 / 39.86 ms |

Each group has two trials without Render tracing and one deep trace. The
preflight itself records a timestamp in every trial. Both deep runs were
OS-background during the measured sample. The two uninstrumented baseline
samples were OS-foreground and all preflight samples were OS-background,
so the uninstrumented cohorts do not match on visibility. Host-active
endpoints and capture eligibility are recorded per trial. Startup polling
provides a first capture after the selection callback, not exact
time-to-first-frame. The prep duration alone is a measured added delay
before committing view selection. Returned Render statistics exclude the
interruptions and include Cards setup and warm World calls. Elapsed wrapper
measurements are not the host's exact deadline accounting.

The matched deep baseline interrupted four times in planning and three
times in stage construction. In the preflight trace both interruptions
were inside stage construction, one within label placement. The repeated
startup contrast supports the role of cumulative initialization pressure.
A task can absorb the initial work under its larger budget, but stage
construction still misses Render deadlines. Neither trace isolates native
scheduling or GC overhead. The prototype does not eliminate calculations:
it runs one extra canonical sync up front and does not skip Render sync.
There is no cache hit rate.

Desktop CPU during the four-second warm sample was 64.4?75.4% of one
core on the baseline versus 64.8?70.7% with preflight. Median private bytes
per trial ranged 314.8?321.2 MiB and 314.1?317.5 MiB respectively. Mixed
visibility and short samples preclude a CPU improvement or memory-growth
claim. These windows exclude most of the preparation work.

Gate A remains failed. Two incomplete Render calls remain, the mutation
is not transaction-safe, and cold-process World initialization was not
exercised. Endurance and functional gates were held. The earlier
foreground-qualified RC.5 investigation observed repeatably healthy
transitions at 20 and initialization at 16 in its fixtures. Recent
a94e6f1 remount captures reached 32 on three runs, with insufficient
coverage to establish interruption-free operation. These are observed
envelopes, not production limits. Physical drag remains pending.

Retain a94e6f1 runtime bytes and all prior optimizations. The sole prototype
was injected into isolated copies. A future implementation would benefit
from a host-supported pre-render preparation boundary that ties a completed
data generation to a frame, or observable, reusable native scene primitives
with documented lifetime. This experiment does not establish that either is
strictly required. Defer dense-World scalability work and proceed with
independent Card virtualization only if the owner chooses that scope.

Fresh validation passed 543 Node tests, four detector tests, 20 benchmark
tests, 55 syntax checks, eight strict characters, six native mod checks and
deterministic public packaging. The rebuilt 203-file archive matches the
approved SHA-256 633760F42B247B40050FCDC5D16928DF4F16D37B476C5F6C6E8F29BA4E1150FA.
All 114 PNGs, 16 themes and five periodic timer sites are preserved.
There is no new deployable candidate.

Raw trial JSON, native snapshots and checksum manifest are in
scratch/phase24b23/Task-24B23-owner-review.zip. The first harness run hit a
disposable working-directory collision after finishing the baseline cohort.
The runner now assigns distinct trial IDs by variant. The retry used a
fresh evidence directory and the original baseline remains intact.

**24B.2.3 BLOCKED ? ARCHITECTURAL LIMIT IDENTIFIED, OWNER DECISION REQUIRED**

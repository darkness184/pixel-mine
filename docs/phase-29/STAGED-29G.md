# Phase 29G — Cooperative staged World initialization

## Outcome

Isolated feasibility experiment on Herdr Desktop 0.1.21 and Core 0.1.23.
The published RC.7 package is A. B is the Phase 29F combined route,
connector and static-corridor experiment with synchronous planning.
C stages RC.7 planning and D stages the same combined geometry as B.
The diagnostic X retains D behavior and records invalidation fields.
No new geometry cache was added. All runtime edits are under ignored
`scratch/phase29g`. The main repository retains its earlier runtime.

## Verified scheduling and measured budget

Reviewed the recorded official Desktop/Core CLI skills and Desktop
v0.1.21 source pinned at
`4e6c8b3b3a146925aeae9069d4c06d328c2c44a1`. Task resumptions execute
on the UI thread. Render and Layout have 50 ms script budgets.
Event and Task have 500 ms. `cx.sleep` suspends a continuation
and resumes under a Task scope. `cx.notify` is a request for a
new Render, not an immediate render. The experiment uses the
documented async context and avoids calling notify from Render.
[Phase 29F API verification](CORRIDORS-29F.md#host-capability-verification)

The native scheduling overlay ran 32 synthetic 4 ms work slices
with requested 15 ms sleeps. Observed sleep median, P95 and max
were 27.05, 28.22 and 29.30 ms. The overlay recorded 32 Render
callbacks between the first and last slices. A posted click to
the isolated HWND reached its UI handler in that interval. A
scoped native focus operation also changed the observed terminal
between slices. These observations establish event processing and
Render opportunity. They do not measure presented frames, physical
click-to-pixel latency or scheduler fairness under arbitrary load.

Calling cancel on a spawned Task whose child sleep was outstanding
returned in about 0.002 ms in one probe, and the child's continuation
still reached its late marker. This observation supplies no bound on
effective cancellation latency. A cancellation handle is therefore
paired with a generation check before work, after each yield and
before publication.

## Pipeline and invariant tests

The first World render on an empty or changed controller captures
a request. The existing crew callback starts a view-owned Task,
so the prototype adds no recurring timer. A new private
WorldMotion2D draft runs the original reconciliation while deferring
planning. The workplace loop is converted to a generator with
a yield point after each unchanged candidate attempt, preserving
sequential route selection, reservations and blocker observations
inside that draft. The isolated prototype retains the last
canonical controller and shows an explicit preparation placeholder
until a complete draft qualifies to swap. No draft actor reaches
the scene before that swap. Same-Space actors already reconciled
on a nonempty controller continue along the original path.

The Task requests a yield after roughly 6 ms of counted planner
work, anchored to the demonstrated 4 ms interleave and the need to
leave headroom for input and Render. It cannot preempt a single
candidate attempt, so measured slices can be longer. It requests
a 1 ms sleep between chunks and records actual time. This is an
experimental target rather than a permanent batch count or a hard
host latency guarantee. Final `planEligible` runs on the draft
after workplace planning and before the ready flag.

The request token includes the originating controller, Space,
view, terminal identity/status, character assignment, effective
worker/atlas eligibility, observed geometry, theme, app/camera
zoom and relevant World state. Revalidate the live key before
each chunk and before making the draft ready. The eventual Render
checks the complete key again, then swaps the controller reference
once. A changed request is retired. At most three Task starts
are permitted per uncommitted view activation. This avoids unbounded
retry under churn. It can leave the placeholder unresolved until
a view reset, an explicit feasibility limitation. The placeholder
and recovery behavior are unapproved for production. Camera and
layout observation can change during host mount and must be treated
carefully in any future eligibility contract.

The two staged variants matched 480 deterministic seeded planner
outcomes against published RC.7 in Node, including ordered routes,
full actor state and reservations, and a subsequent movement tick.
Controlled model fixtures exercised duplicate requests, invalidation
during a yield, late continuation after cancellation, distinct
geometry, a three-attempt churn bound, and a thrown pre-swap
assignment. A ready yet unpublished draft did not expose actors.
The simulated throw left the original controller intact. This
tests atomic reference publication and is distinct from a native
QuickJS interruption at the exact swap instruction. Native fixture
movement and host-integration checks remain separate. The seed
comparison does not prove identical native global RNG draw order
when a draft is cancelled or other simulation runs between slices.
The prototype also retains captured wall-clock planning inputs.
Rebasing movement deadlines after delays would require separate
correctness review.

## Dense comparison and timing scope

The primary cohort used isolated copies on the same Desktop/Core
and fixture geometry as Phase 29F. Mixed native workers resolved to
8 Working, 8 Idle and 16 Blocked. Working used 32 Working agents.
A and B controls ran in the same session sequence for transitions.
Other A/B direct-start and remount evidence remains in 29B and 29F.
One trace-enabled pilot per primary staged cell distinguishes
warm-up incompletes from steady calls. Full gate repeats are
reported separately. Reports never impute duration to an
interrupted synchronous callback.

| 32-agent transition | First capture, mixed / Working | Render entries / returns through warm snapshot, mixed / Working |
| --- | --- | --- |
| A, RC.7 synchronous | Fallback / fallback | 105/101 / 51/36 |
| B, combined synchronous | World / fallback | 100/98 / 82/75 |
| C, RC.7 staged | Preparation / preparation | 97/97 / 56/56 |
| D, combined staged | Preparation / preparation | 116/116 / 63/63 |

The first D mixed transition never committed in the recorded
window. Zero interrupted callbacks in a loading-only trial is
insufficient. C mixed/Working committed all 32 actors in the
first transition, direct-start, and remount sets. D Working
committed all 32 in each path. D mixed direct-start and remount
also committed all 32. The original Desktop was replaced only
inside the isolated direct-start profile, with its Core and
terminal addresses retained.

| Initial representative case | Planner slices | Planning median / P95 / max | First request to state commit |
| --- | ---: | ---: | ---: |
| C mixed transition | 17 | 7.69 / 11.44 / 11.80 ms | 1,633 ms, including superseded requests |
| C Working transition | 66 | 9.17 / 11.53 / 18.04 ms | 1,419 ms |
| D mixed transition | 8 in the one prepared draft | 7.19 / 9.42 / 9.73 ms | Uncommitted |
| D Working transition | 13 | 6.73 / 14.23 / 18.50 ms | 267 ms |
| D Working direct start | 13 | 6.54 / 14.35 / 19.81 ms | 463 ms |
| D Working remount | 14 | 6.34 / 14.05 / 17.95 ms | 608 ms |

Ranges above time the planner body of each completed preparation,
excluding validation and await delay. The D Working transition
observed requested-1 ms waits with median 7.90 ms, P95 19.18 ms,
and max 23.53 ms. Direct-start median wait was 7.48 ms, with
110.83 ms max. The final reference swap measurement was around
0.001 ms. That measurement excludes validation and the first
normal World scene. Captures and completed Render evidence bracket
first complete native World. They do not measure exact presentation
or display frames. The original screenshot sampling has a
roughly four-second gap before the warm capture, so use the commit
marker and qualified complete Render observations separately.

### Lifecycle and resource diagnostics

The deliberately over-budget disposable continuation entered Task and
did not reach its return marker after a requested 650 ms busy loop.
The host logged an interrupted promise continuation. This confirms
that Task execution remains budgeted. The reload probe edited only
the disposable mod while it awaited sleep. Its pre-reload continuation
did not reach either old or new completion marker and the host logged
a stranded sleep. That observed reload contrasts with the explicit
cancel probe and does not provide a general guarantee for every
application or view invalidation.

The separate X mixed diagnostic reproduced two request replacements.
The changed signature element was the projected worker planning-input
array, while the observed native Space, terminal and geometry key
and controller identity stayed unchanged. The probe does not resolve
which individual worker attribute changed. X eventually committed
through its third request after about 1,398 ms. This supplies evidence
of invalidation churn even when native records look settled. It
does not establish the exact cause of every rejected request in D.

Two-second process windows around X transitions sampled about 1.16
and 1.30 one-core CPU seconds in mixed and Working respectively.
Private bytes ranged 263.43–317.49 MiB and 277.26–313.23 MiB.
Working set ranged 221.73–250.27 MiB and 214.21–241.04 MiB.
These counters cover Desktop, including setup, animation, host
work and capture. They are neither planner-only cost nor a matched
memory-delta estimate. No verified native per-draft heap measurement
is available. The architecture can hold one 32-actor draft plus the
old live controller. Retry and disposal bounds are separate from
how the VM allocator retains pages.

D's one-shot Working pilots at 1, 4, 8, and 16 workers rendered the
full actor population with all sampled callbacks returned. Request
to commit was about 78, 441, 274 and 294 ms respectively. The
one-worker planner was a single 1.63 ms slice yet incurred a
noticeable request-to-commit delay. This supports reducing
unnecessary staging turnaround before considering production.
The data do not justify an arbitrary population threshold.

### Repeated staged RC.7 startup

C reached the expected 32 actors in all 14 trace-enabled startup
runs, including three transitions and three fresh-process direct
starts for each population, plus one remount per population.
All recorded warm-up Render entries paired with returns and
no fallback was captured. Direct Desktop remained attached to its
isolated Core. First-complete Render markers in the eight repeats,
measured from the first preparation request, were:

| Scenario | Repeat 2 | Repeat 3 |
| --- | ---: | ---: |
| C mixed transition | 1,713 ms | 1,793 ms |
| C mixed direct World | 1,006 ms | 928 ms |
| C Working transition | 1,603 ms | 1,624 ms |
| C Working direct World | 1,346 ms | 1,332 ms |

These are synchronous Render return markers for the correct actor
population, not exact presentation times. The native captures show
the complete World later. A loading placeholder was present before
commit. C passed the measured startup gate and advanced to its
conditional dense endurance cohort. D did not qualify because one
mixed transition remained on the placeholder with zero canonical
actors. Neither result constitutes production approval.

### Architecture recommendation

Use C as the minimal reference for any separately approved design
follow-up because it stages the original workplace decisions and
clears the measured startup gate without the combined geometry
changes. Preserve D as latency evidence. Do not use D's successful
fast path as proof of reliability under changing inputs.

Before production, review the loading and recovery contract and
replace broad fingerprint cancellation with a precisely defined
planning-input dependency set. Capture only semantically effective
worker data with enough generation/version evidence to reject
stale results. Keep display geometry and presentation preferences
in ordinary rendering unless they change planner inputs. Preserve
live validation for status, actor lifecycle and reservations.
Prototype event-driven startup dispatch with only documented
lifecycle callbacks so small workloads avoid waiting on the
next crew tick. Show the known last valid surface or explicit
user-approved recovery on bounded churn. Revalidate simulation
deadline and RNG behavior under cancelled and retried drafts and
verify original pointer and terminal interactions. Do not add
another geometry cache or silently introduce a population threshold.

The matching A small-population controls reached full state in
each pilot. RC.7 returned 40/40 and 87/87 callbacks at one and four
agents, with World visible at the first capture. At eight and
sixteen Working agents, A showed a fallback and returned 47/48
and 27/34 calls. D's four small controls returned 40/40, 85/85,
48/48 and 39/39 calls. The one- and four-agent observations expose
a real scheduling tradeoff: C/D can add a loading wait in cases
where the synchronous reference already loads normally. These
are single pilots with workload-specific startup variation.

## Conditional dense endurance and live invalidation

C passed three independent 60-second OS-background Working samples
after warm-up, with all 32 actors present and no observed fallback,
incomplete Render or endpoint host error.

| Trial | Render entries / returns | Returned P95 / max | Private / working set MiB |
| --- | ---: | ---: | ---: |
| 1 | 632 / 632 | 17.63 / 24.30 ms | 279.73 / 204.64 |
| 2 | 698 / 698 | 19.63 / 28.15 ms | 279.77 / 208.19 |
| 3 | 939 / 939 | 18.02 / 27.54 ms | 281.74 / 202.24 |

Resource figures are per-window medians. Sampling does not establish
a foreground performance claim, per-object memory or presented
frame telemetry. Dense endurance was completed for C under the
stated conditions. Foreground Cards and 30-minute foreground
endurance remain pending. No dense endurance result is claimed for D.

The native C churn repeat switched to Cards during a 32-worker
request and recorded its cancellation with zero committed World
actors. Another 32-worker request was cancelled on creating the
one-worker replacement Space. Only that Space's single actor
committed. Refocusing a native pane in the original Space produced
a new, complete 32-actor commit. This exercises control changes
using the isolated native runtime, alongside the Node test for
late continuation of an invalidated generation.

## Reproduction and preservation

Raw data and captures are local under ignored `scratch/phase29g`.
The Task probe is in `scheduling` and the reload/budget probe in
`lifecycle`. `startup-*`, `endurance-C`, `native-invalidation-repeat`
and `summary.json` hold the comparison and lifecycle results.
`equivalence.mjs` and `equivalence.json` hold the differential and
generation tests. Five focused route tests and 20 benchmark-tool
tests passed. The isolated experimental Git repository
`scratch/phase29g/experiment-checkpoint` records the patches,
scripts and checksums at `dedcf3a`. All disposable Phase 29G profiles
and workspaces were removed. Personal Herdr, published RC.7, the
tracked runtime, checkpoint `685ce04` and the Phase 29F combined
geometry reference and documentation were preserved.

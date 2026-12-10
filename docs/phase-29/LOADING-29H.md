# Phase 29H — Staged World production architecture and loading UX

## Proposal for approval

Use Phase 29G variant C as the design reference. It ran the original
RC.7 workplace decisions in slices, completed the measured dense
startup matrix and finished three 60-second OS-background endurance
trials. Its placeholder, retry behavior and render-driven request
ownership were experimental. The combined geometry variant D was
faster in qualified Working trials but exhausted its retry allowance
in one mixed transition. Preserve D and the earlier geometry
experiments for diagnosis. The production proposal adds no route,
connector or static-corridor memoization. [Phase 29G evidence](STAGED-29G.md)

Recommend a short **Preparing World…** status in the World content
area, styled with existing Pixel Mine theme tokens. Keep the current
header, Space controls, terminal workspace and Pomodoro mounted.
Use the existing Cards control and provide **Return to Cards** on
the failure surface. Use the pixel emblem only if already resolved
with the heading's resources. The surface can render as text alone.

## Minimal lifecycle and ownership

- A cold World request belongs to the mounted Mine view, active Space
  and a single activation ID. Request World from the existing view
  click handler, on mount with saved World, and on a relevant Space
  or crew reconciliation. Reuse the existing asset readiness and
  crew callbacks. Request from init or an event/task context. Render
  reads the state and does not spawn work, mutate task ownership or
  periodically request another render.
- Separate the saved view preference, the user's current requested
  view, and readiness of a specific World generation. Selecting World
  requests it without changing native terminal focus. Selecting Cards
  uses the existing Cards switch logic and retires preparation before
  notifications. Keep saved view semantics. A recovery action that
  selects Cards has the same preference effect as clicking Cards.
- Run the original RC.7 actor reconciliation, ordered workplace
  choices, eligibility and canonical reservation rules on one
  private WorldMotion2D draft. Yield at safe iterator boundaries
  between candidate attempts. Earlier decisions in the draft are
  visible to later candidates. The committed controller remains
  authoritative for active simulation. A fresh startup may not reuse
  a stale controller from another Space. A live same-Space controller
  can use its existing reconciliation path when no cold work is
  required. A legitimate empty Space takes the ordinary empty path.
- Use one view-owned Task, with generation checks before each slice,
  after resumption, and immediately before commit. After all
  decisions complete and inputs still match, publish one complete
  controller reference and one ready generation from a valid
  event/task callback. Then notify the view. There is no await between
  final validation and publication. A matching Render consumes that
  controller through the existing World path. The first scene must
  independently meet the Render budget. Do not build or cache native
  scene nodes in the Task. A stale or partial draft never enters the
  scene or handles actor input.
- The stage, camera, animation, pointer conversion, HiDPI projection,
  Pomodoro and native navigation stay on their established paths.
  A loading body has no World actor hit regions, camera actions or
  tooltip targets. Terminal navigation remains available from the
  sidebar, with its existing exact-binding checks.

### Dependency boundary

Capture Space and runtime generation, stable actor key and
current execution/pane binding, normalized working/idle/blocked
outcome and effective movement eligibility, visibility predicate
as consumed by RC.7, reduced motion and Pomodoro phase, assigned
character and effective walk readiness/duration, controller
configuration, terrain rules, and the canonical ownership and
reservation epoch when those inputs participate. Compare explicit
values or a semantic revision from the existing reconciliation.
Retire a draft if a terminal replacement invalidates its captured
binding or if the generation cannot be revalidated. Keep the
existing actor discovery and navigation eligibility rules.

The geometry input to routing is map-space terrain, not application
zoom, viewport size, theme, role labels, focus styling, label mode,
animated frame index, or camera position. Those values continue
to update presentation during loading. They do not by themselves
start another planning attempt. If a preference changes an
effective input above, that change invalidates the draft. Do not
invalidate on decorative animation churn when only a Boolean
movement gate is used. Conversely, preserve changes such as an
animation state entering an effective skill exclusion.

Phase 29G X observed two replacements caused by a change in the
projected planning-worker array without a change in the native
identity/geometry signature. It did not identify the individual
field. The production proposal addresses this by comparing consumed
fields, not by suppressing invalidation from real worker changes.
Ship no exception based on agent count or an assumption that
status churn is harmless. [Invalidation evidence](STAGED-29G.md#lifecycle-and-resource-diagnostics)

### State machine

| State | Event | Result |
| --- | --- | --- |
| Cards / inactive | World requested or saved World mounted | New activation, observe dependencies, schedule preparation when ready |
| Waiting on inputs | Relevant readiness completes | Start the single draft |
| Preparing | Equal semantic inputs or duplicate World request | Keep the current attempt |
| Preparing | Changed semantic inputs | Retire the draft and queue at most one latest replacement inside the same activation |
| Preparing | Task complete | Validate activation, generation, deadline and Space, then publish once |
| Preparing | Task error, exceeded absolute deadline, or attempts exhausted | Failure surface with Retry and Return to Cards |
| Any World state | Cards, close, remount or Space change | Invalidate old token before cancellation. New Space/remount gets its own activation |
| Failed | Retry | New explicit activation with fresh inputs |
| Failed | Return to Cards | Existing Cards transition, no auto-retry |

Late completion checks apply even if the host cancellation handle was
called successfully. Repeated clicks on World while pending are
idempotent. Space change invalidates the prior generation. Global
churn does not recursively restart work inside a callback. An
activation can have at most one active draft and one pending
replacement request. Crossing the host boundary does not preserve a
call-scoped Context. The Task uses the verified async context.
[Desktop Task and scheduler contract](CORRIDORS-29F.md#host-capability-verification)

### Recovery and scheduling policy

Start the initial proposal with a maximum of **three Task starts**
per activation, including the first, and one **four-second absolute
loading deadline**, measured from request rather than reset on
invalidation. These are proposed production review values, not
host guarantees. The three-attempt cap matches the feasibility
probe. The deadline leaves margin above the measured 1.79-second
dense startup but turns lost continuations and input churn into a
visible terminal state. Use a single owned one-shot Task sleep for
the deadline and check elapsed time at commit and on subsequent
lifecycle events. That wake-up is independent of the worker Task.
No recurring polling or timer is required. A host that cannot
schedule callbacks promptly may display the expiry later. It must
never commit an expired draft.

Automatically retry only when a changed semantic input supersedes an
otherwise valid draft and budget remains. Fail closed on an internal
planner error, unsupported dependency, or lost continuation deadline.
For valid new inputs, coalesce intermediate observations and launch
the latest eligible replacement after retiring the old owner.
Dropping a request revokes its ability to mutate, notify, or commit.
Retry is explicit and starts a new budget, with the prior activation
fully invalidated. No fallback invokes a synchronous dense planner.
Keep a concise reason and a local diagnostic category without
including terminal contents or private paths.

Desktop 0.1.21's verified ceiling is 50 ms for Render/Layout and
500 ms for Event/Task. Both execute JS on the UI thread. Reuse the
29G approximate 6 ms work target with checkpoints between exact
candidate attempts as a starting experimental policy. Measure total
continuation time including validation, allocation, setup and final
planning. A candidate can overrun a soft target. If one unit exceeds
the responsiveness envelope, report it and establish a smaller
semantics-preserving boundary before integration. Do not use the
500 ms Task ceiling as a responsiveness target.

Use event-driven dispatch when required inputs already exist, to
avoid the 29G wait for a crew tick. If the draft completes within
its first bounded Task slice, publish it immediately with the same
validation and no artificial loading delay. This is a cooperative
fast path with no separate synchronous planner. It still needs native
A/C measurements. No evidence supports putting cold assignment
back into Render or selecting it by population.

### Time and RNG gate

The 29G draft used captured time and the existing RNG. This matched
seeded fixtures with the same draw order, but does not establish that
cancellation consumes no shared random state or that a delayed commit
preserves movement timing. Before production, validate the fresh
controller path with cancelled attempts and delayed commits. Inspect
whether initial random draws affect only future deadlines in this
path. If so, a proposal is to record ordered deadline draws during
draft preparation and resolve those effects at the publication
boundary, including overwritten draws that matter to sequence
equivalence. Admit only inputs where that invariant holds.
Compare against RC.7 for fixed draws and relative deadlines.
If draws can affect route choice or eligibility before commit,
or if the host offers no safely owned way to preserve the contract,
stop and return the state design for review. Do not silently change
the RNG, replay elapsed animation, or backdate a pickup or movement.

### Components to keep and remove

Keep C's resumable original attempt order, detached draft, owned Task,
guarded publication and tests. Replace the placeholder string with
the approved surface, broad prototype signatures with effective
dependency revisions, and crew-only launch delay with documented
event-driven dispatch. Keep the existing crew callback as a change
observer and reconciliation entry point. Remove captured diagnostic
global state, per-Render trace wrappers, synthetic worker paths,
instrumentation-only probes and every combined geometry experiment.
Do not add persistent route results, provider metadata changes,
new runtime visibility heuristics or recurring timers.

## Loading alternatives

The concept sheet is a local composition using an existing RC.7
emblem, terrain asset and a cropped disposable native Cards capture.
It is a mockup of the content area, with no new artwork or host
behavior. Text versions preserve the design without that image.

| Concept | Content while waiting | Fresh start/remount and Space change | Small/dense, cancel and failure | Decision |
| --- | --- | --- | --- | --- |
| A. Minimal | `Preparing World…` using the existing surface and text | Own content of the current Space works without any prior view | Cheap for all counts. Cards cancels. Failed body shows Retry and Return to Cards | Recommended baseline |
| B. Pixel-themed | Existing static emblem next to the same text | Same lifecycle as A, with text when the resource is unavailable | Same actions and no animation. Verify narrow geometry and contrast | Optional styling within A |
| C. Static terrain | Existing island artwork with a clearly labeled noninteractive preview | A freshly mounted or switched Space cannot assume artwork, projection or viewport readiness | Additional asset/node work on the cold path. No camera actions or implied actor state | Defer until separately measured |
| D. Retain Cards | Live Cards with a clear pending World request and Cancel | On fresh World startup there is no prior Cards surface. On Space switch the old Space's Cards would be stale | Can retain live terminal access in a same-Space transition, but rebuilding the dense grid competes with preparation | Reject cached prior nodes. Defer explicit live Cards mode |

The verified View declaration forbids storing a returned element on
the instance because it belongs to the render that created it.
A supported retained Entity would require explicit owner/lifecycle
handling, or the existing Cards path would need to render anew.
Neither is the small single-body option. A native interruption's
retained last frame is a failure and cannot serve as a loading
mechanism. The 29A Cards measurements also show that rendering dense
Cards has a real resource cost. Terrain preview is possible as an
explicit decorative panel. The historical native runtime has
different camera/layout inputs before complete World and no new
measurements show that its extra image/decode work is safe during
startup. Reject presenting that image as a live World.
[Released Herdr View contract](https://github.com/herdrdev/herdr-app/blob/4e6c8b3b3a146925aeae9069d4c06d328c2c44a1/api/released/gpui-kit.d.ts#L549) · [Cards reference](BASELINE-29A.md#uninstrumented-cards-and-world-results)

```text
Sakura Grove                           Cards  [World]

Preparing World…

Sakura Grove                           Cards  [World]

World couldn't finish preparing.
[ Retry ]  [ Return to Cards ]
```

The status and buttons fit inside the World content area, using
normal existing focus and keyboard affordances. Use a nonmodal
surface. Never move terminal focus when loading starts or completes.
Keep title, state and actions legible at short heights and narrow
widths, including text-only and reduced-motion modes. At compact
widths, let recovery buttons wrap. Use accessibility labels
supported by the current host, and verify keyboard reachability
on the installed host. Do not claim live region announcements
without verifying that API. While loading, the existing Cards
toggle is the main cancellation action. Failure displays the
two explicit actions. Retry does not create terminals, alter
assignments or replay an old draft. No progress percentage,
spinner, new animation, hidden polling or distracting permanent
heading is proposed.

## Isolated small-workload measurements

Reused the exact RC.7 baseline (A) and 29G staged RC.7 concept (C)
with observation hooks only. Herdr Desktop 0.1.21 / Core 0.1.23,
150% DPI, 100% application zoom, 450 logical px sidebar, 184 px
Spaces, 50% camera, and eight-character assignment rotation
match the existing native fixture. Each point is two independent
all-Working Cards-to-World trials, OS-background. The harness
records World intent and first complete Render for the expected
actor count on the same native clock. Captures verify that World
later rendered with the actors. Ranges below are minima and
maxima of two trials, not population P95s.

| Agents | A intent to first complete Render | A startup interruptions | C intent to first complete Render | C request-to-Task-start | C planner slices, total active work / sleep time |
| ---: | ---: | ---: | ---: | ---: | --- |
| 1 | 8.56–10.67 ms | 0 in both trials | 157.66–176.54 ms | 143.58–159.35 ms | 1, 1.43–1.44 ms / 0 ms |
| 4 | 32.29–33.82 ms | 0 in both trials | 484.83–493.07 ms | 435.74–440.58 ms | 2, 22.79–23.06 ms / 6.97–20.35 ms |
| 8 | 207.35–246.51 ms, after recovery | 1 in each | 329.32–356.42 ms | 183.85–216.86 ms | 7–8, 67.48–71.16 ms / 45.07–55.33 ms |
| 16 | 1,429.00–1,653.22 ms, after recovery | 7 in each | 664.93–770.42 ms | 127.84–187.34 ms | 31–33, 276.23–279.09 ms / 208.78–249.40 ms |

Every C trial paired all recorded Render entries and returns and
had no fallback capture. A 8/16 times are recovery markers, with
no durations imputed for the interrupted calls. At one agent the
draft initializes and plans in under 2 ms, so the major penalty
is dispatch and notification, not the solver. At four agents the
observed crew wait dominated. These measurements justify testing
a faster Task launch using supported lifecycle events. They do
not support a universal synchronous fast path. An immediate
one-slice Task for ready inputs is the first comparison to run.

The existing native Task probe verified click and focus processing
between continuations. Phase 29H also posted Cards clicks to the
exact disposable HWND and records World intent, the native Cards
handler and the cancellation diagnostic on the same host clock.
This is isolated input-dispatch evidence, not physical
click-to-pixel latency. See the cancellation measurements below.

In the 32-agent in-flight case the posted Cards click reached
the handler before commit. The first Cards Render returned
14.36 ms after that handler and the retirement diagnostic
appeared 42.85 ms after it, with zero committed World actors.
At 16 agents the draft had committed 21.09 ms before the click
handler, so that trial measures only view-switch responsiveness.
The first Cards Render returned 11.13 ms after the handler.
Neither interval includes OS input queue time before the
handler. The initial cancellation run did switch views but
did not capture the handler timestamp. It is excluded from
the latency comparison. These two corrected probes show how
promptly the UI can act in this fixture, not a general latency
distribution or a physical-device result.

## Expected production edits and sequence

1. **Pin the reference.** Start the implementation from the
   published RC.7 planner. The current feature branch also contains
   `685ce04` for experimental history. Keep it available as evidence
   and keep its route memo out of the proposed production delta.
2. **Isolate the planner steps.** Expected file
   `mods/pixel-mine/world-motion-2d.js`. Expose the smallest resumable
   way to run the original cold reconciliation, candidate attempts
   and eligibility checks on a private draft. Preserve the original
   same-process synchronous behavior for existing non-startup
   callers. Add differential evidence for exact route points,
   actor positions, occupancy, reservations, and seeded deadlines,
   including canceled plans and state transitions.
3. **Own lifecycle and loading.** Expected file
   `mods/pixel-mine/main.js`. Use existing mount, view action,
   asset and reconciliation callbacks, staged request identity,
   recovery controls, and a single ready-world publication.
   Reuse current theme/layout/presentation primitives. Start with
   those two runtime files and focused lifecycle tests. Consider a
   separate controller module only if needed to make ownership
   testable without duplicating logic. Keep the official runtime
   art, mods, layout and theme implementations unchanged.
4. **Measure an isolated production-shaped candidate before any
   integration.** Compare C-style staging and the immutable RC.7
   control, including input readiness, scheduling and first scene
   cost. Obtain approval for the recovery UX, deadline policy,
   and RNG/time contract. Keep rendered timing and cleanup evidence.
5. **Treat broader integration as a separate gate.** Only after
   approved implementation and validation consider installation
   or publication, both with separate authorization.

The largest risks are an unvalidated stale commit, missed
generation change, leaked UI ownership after reload, a first
scene heavy enough to exceed Render, a no-hit latency penalty
on small work, altered animation/deadline behavior, and
allocator retention after repeated cancellations. Test each
at its actual boundary. A faster preparation phase cannot
compensate for an interrupted first scene.

## Acceptance plan

| Gate | Required observation |
| --- | --- |
| Startup and Render reliability | Three independent 32-agent fresh direct starts and three Cards-to-World transitions per measured mixed and Working profile. Include real layout remount. Require all expected actors, equivalent appearance, zero fallback and zero incomplete Render, Layout or preparation callbacks. Preserve RC.7 functionality on Cards, Classic, Hierarchy, navigation, zoom, World and Pomodoro. |
| First complete Render | Measure intent, inputs-ready, Task entry, slices/yields, commit and first complete return separately. Verify with captures and exact actor count. Report returned Render distribution alongside all incomplete calls. Initial review target is first complete Render within 2.5 seconds per healthy 32-agent trial on the matched fixture, comfortably before the proposed failure deadline. No presented FPS claim. |
| Small-workload comparison | At least three independent A/candidate trials each at 1, 4, 8 and 16 workers, idle and Working where feasible. For healthy 1/4-worker controls propose at most 50 ms median added intent-to-complete latency and no material tail regression outside repeat variability. At 8/16 report recoveries separately and require safety without hidden startup fallbacks. No agent-count fast-path rule. |
| Scheduling and loading responsiveness | Measure in-slice duration and yield delay, including validation and publication. Proposed review target is P95 continuation work under 20 ms and no observed completed slice over 40 ms in the required native matrix. Verify Cards activation, exact pane navigation and Pomodoro availability during staging. Record native handler, Cards Render and cancellation times. Proposed handler-to-Cards-return P95 is 100 ms under verified foreground operation. No delayed stale actors or lost view switches. |
| Failure and retry | Exercise genuine invalidation, repeated request, exhausted attempts, Task error, deliberate deadline expiry and failed first presentation. No endless preparation, no late notify or publish, a usable error surface, and successful explicit Retry after valid inputs return. Cards immediately revokes the old token and uses the normal preference path. |
| Lifecycle and correctness | Native Space/view changes, mount/remount, reload, agent addition/removal and status churn. Changed effective dependencies retire a draft. Camera zoom/theme/decoration-only changes preserve valid input. Validate original route decisions and reservations, exact terminal binding, RNG/deadlines, and interruption before versus after publication. |
| Resource lifecycle | Record desktop CPU, private bytes and working set under matched conditions. Count active drafts, retries, Task handles and five production timer sites. After at least 20 mixed cancel/remount/Space-change cycles, verify release of old drafts and no repeatable unbounded growth after warm-up. Report process memory and any per-object telemetry separately. |
| Dense endurance | Only after candidate startup passes, run three independent 60-second healthy 32-agent samples with zero fallback or incomplete callbacks. 29G C passed the OS-background feasibility cohort. Re-runnable evidence is required for the production candidate. |
| Foreground baseline and endurance | Complete outstanding foreground Cards and 30-minute representative endurance using the exact isolated HWND and process ID throughout sampling. Keep OS-background experiments and native foreground samples separate. Report exclusions and all interruptions. |

The timing numbers above are proposed design-review targets.
They add decision criteria while preserving all prior no-interruption
and endurance requirements. Declared relationships, new geometry
optimizations, visibility heuristics and unrelated UI changes
remain outside the proposal.

## Local deliverables and preservation

The concept sheet is `scratch/phase29h/loading-concepts.png`.
Its reproducible Pillow composition uses only approved artwork and
isolated native crop inputs. The instrumentation driver and original
native captures are under `scratch/phase29h`. The small-population
matrix is indexed by `small-summary.json`. Corrected click trials
are in `cancel-retry-16` and `cancel-retry-32`. The original
attempts remain separate.

The proposed architecture, loading/recovery UX and thresholds
require owner approval before implementation. The experiment files
are ignored. No tracked runtime file was changed or installed.
All Phase 29H profiles and workspaces were removed. Published RC.7,
the personal runtime, and previous Phase 29 experimental checkpoints
were preserved.

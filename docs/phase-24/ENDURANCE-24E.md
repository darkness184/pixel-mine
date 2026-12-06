# Task 24E — Endurance and lifecycle validation

The approved Phase 24 candidate is b2f3fbd and archive SHA-256
85DD04C45710FE139AF3B6BD16F3DC8E70DC73B55A6318479BB7228728769474.
The published RC.5 control is da378ae and archive SHA-256
83897C06394E8F33BEC985825BA0C022EB29F3EFF80817EAE7D4A0F361C90871.
Phase 24 optimization discovery is closed. Production is untouched.

## Methodology

Three matched scenario pairs use fresh isolated Herdr Desktop profiles and
separate core sockets: eight Cards, eight World, and sixteen World. Each
pair uses the same topology and synthetic statuses on both arms. The six
processes share the test machine, so CPU readings describe concurrent
isolated profiles, with per-window OS foreground and system CPU recorded.
Cross-scenario and absolute CPU measurements include system scheduling
and diagnostic overhead. Render rates measure JS calls.

Disposable Python agents emit native OSC status messages and block on
Win32 events. The harness changes one fixture's reported status between
Working and Blocked once per sample and checks the native terminal
identity and status afterward. No AI request is used.

After an explicit 15-second warm-up and the asset-readiness barrier, each
profile takes thirty 60-second desktop process samples. This yields 30
minutes of actual process-counter sampling plus snapshot and capture
overhead. Separate startup and periodic native captures permit review
of fallback, population and scene health. The harness keeps default
sidebar geometry and records actual DPI and versions.

Native diagnostics count Mine notify calls, Render entries/returns,
clock/crew/quota/animation callbacks, stage, aura, frame and atlas work.
Counts use bounded in-memory keys; only rare ore events carry timestamps.
The review data records exact sample intervals, full desktop CPU and
memory time series, and native status snapshots. A Render entry without
a return is evidence of an incomplete or unpaired call. Only a verified
fallback or host diagnostic can qualify a deadline interruption. Sample
boundaries can pair a return with an entry from the previous sample.

Working-set and private-byte trends compare the first and last five
intervals and a median pairwise slope after warm-up. A changed or rising
allocation high-water mark alone does not distinguish an allocator
cache from a leak. Core process attribution, GPU memory and presented
frame timing are excluded.

## Lifecycle inspection

The production baseline contains five periodic timer sites. Mine closes
its clock, animation, crew and quota handles, and releases per-actor
Card focus handles on crew changes and close. The Spaces timers belong
to the native view's context. Callback counts can detect obvious duplicate
behavior, but cannot enumerate all native timers, listeners or allocations.
No cleanup change is proposed. The diagnostic exercises staged Space
and view transitions after the steady samples so those transitions do
not make steady-state memory comparisons incomparable.

## Endurance results

Herdr Desktop 0.1.20 and core CLI 0.1.23 ran at Windows DPI 150%.
Each profile recorded 1,800.011–1,800.015 seconds of samples and
1,805.99–1,806.79 seconds of elapsed time after warm-up. All used normal,
non-minimized window styles. Profiles were OS-background during sampling
apart from 0.38% of samples for candidate World16. No sample endpoint was
host-active. These are background endurance results.

| Scenario | CPU median, % of one core (RC.5 → candidate) | Private MiB change | Working set MiB change | Completed Render calls |
| --- | ---: | ---: | ---: | ---: |
| Cards, 8 | 4.54 → 4.64 | −0.05 → +0.27 | −1.17 → −0.10 | 33 → 33 |
| World, 8 | 4.96 → 4.99 | +1.89 → +1.96 | +1.18 → +0.60 | 182 → 182 |
| World, 16 | 5.94 → 5.90 | +0.18 → −0.85 | −0.73 → −1.94 | 234 → 404 |

Across 180 intervals, every instrumented Render entry paired with a
return. Periodic captures showed no fallback and status snapshots
showed no host errors, identity mismatches or missed status changes.
World snapshots retained all 8 or 16 current-Space actors. The native
agent API reported Working, Blocked and Idle during the steady checks.
The supplemental remount captured a native `done` record. Clock and crew callbacks
stayed close across arms (3,539–3,541 and 3,509–3,514 respectively);
each profile recorded 120 quota callbacks. Candidate World16 recorded
148 animation callbacks and had different foreground exposure from the
control. Its Render count cannot isolate a runtime effect. The measured
memory trends show no evidence of unbounded growth in these runs.

Five profiles completed repeated view changes, exact native pane focus
and four Space switches after sampling. A host close-confirmation
requirement stopped their original cleanup probe. The candidate
World16 follow-up stopped on a partial diagnostic JSON read after its
first transition. The steady samples are independent of these failures.
The follow-up harness now waits for complete diagnostic output and
explicitly confirms closure of the disposable secondary Space.

The separate eight-agent recovery runs passed on both archives. Creating
and removing a disposable Space changed the current World actor count
from eight to one and back to eight. Six view cycles retained a bounded
eight-actor population. Native application zoom reached 110% while the
World camera remained at 65%. A native theme change, fixture-driven
character reassignment and effects changes survived their respective
remount checks. Each run recorded exactly one accelerated Pomodoro ore
event while the OS reported the window minimized. Restoring and
remounting showed one ore, Short break ready, eight actors and zero
reported host errors. These supplemental runs exercised native commands
and diagnostic fixtures, with physical gestures pending.

## Validation

Passed 545 Node tests, four image detector tests, 20 benchmark tests,
55 production syntax checks, eight strict character validations, and
three source and three extracted-package native mod checks. Verification
covered 114 PNG digests, 16 themes, five timer sites, packaging and
privacy. The deterministic public package matches the approved 24C
archive byte for byte. Published RC.5 artifacts and marketing assets
are preserved.

## Remaining coverage

The background soak does not establish sustained foreground rendering
stability, continuous invisible movement or invisible swimming and
ferry progression. Native captures show sampled presentation and the
diagnostic counters describe JS activity. Physical gesture verification
remains pending. The previously documented 32-agent World limitation
is outside this task. Final acceptance should retain current-Space
identity, exact terminal focus, correct restored presentation and a
single persisted reward as explicit checks.

## Physical-device acceptance checklist for Task 24G

- Click distinct animated sprites and check exact terminal focus, including
  after selecting another Space or zooming both the app and the World.
- Press and drag an Idle sprite. Observe Held, land release and Escape.
  Confirm that a drag does not navigate the terminal.
- Drop on water, observe swimming and shore recovery, and try a pickup
  away from the extreme bottom edge. Check both ferry directions when
  companions board naturally.
- Change a Card character and custom name, switch theme, and verify Cards
  and World reflect the current Space after restore and remount.
- Start a normal Pomodoro, minimize across completion, restore and check
  exactly one reward and the correct next phase.

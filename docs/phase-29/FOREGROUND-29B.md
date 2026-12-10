# Phase 29B — Foreground activation gate

Initial state before owner foreground activation. The published RC.7 ZIP
matched the approved SHA-256. The eight-agent mixed Cards fixture is running in
an isolated profile and Core socket on Herdr Desktop 0.1.21 and Core 0.1.23.
The setup retains the Phase 29A DPI, application zoom and sidebar geometry.

The runner verified the benchmark HWND against its Desktop process. Windows
reported a different HWND and owner PID before and after a normal
`SetForegroundWindow` request, which returned false. Herdr reported the
fixture as host-active. The sampled foreground window never matched the
benchmark window during the preflight. These observations establish that
this activation request did not work. They do not establish which Windows
eligibility condition prevented it.

The runner remains available and records activation only after
`GetForegroundWindow` returns the exact benchmark HWND and owning PID.
No focus policy was changed and no synthetic activation was used. Raw
activation evidence and the disposable driver are under `scratch/phase29b`.
The sections below record the subsequent activation and measurement.

## Owner activation and follow-up measurement

The owner physically activated the isolated window. The existing monitor
matched both its HWND and Desktop PID. Sampling then started automatically
against the same fixture and Core socket. The measurement driver retains
every valid and invalid interval, including the raw foreground flags at
250 ms cadence, host-active endpoints, process counters, and native captures
under `scratch/phase29b/activation`.

The initial foreground cohort used the Phase 29A mixed eight-agent fixture,
matching DPI, zoom, sidebar geometry, effects, warm-up and 12-second sampling
duration. Cases that lost exact-window focus were excluded independently.
The endurance measurement uses 60-second observation windows with state
snapshots and captures between them, following the Phase 24E approach.

The first three World trials passed with 49/49 exact-window foreground
samples each. Desktop CPU median was 23.44% of one logical core
(range 20.83–28.38), median private bytes 232.60 MiB and median working set
186.60 MiB. The Phase 29A host-active background median was 22.26%,
239.43 MiB and 180.91 MiB under the same view and worker count. These are
small observational cohorts with overlapping CPU variation and sequential
sampling. They do not isolate an optimization opportunity.

The first Cards series had 45/49, 0/49 and 24/49 exact-window foreground
samples and was excluded from the foreground comparison. The first
endurance interval had 140/241 before focus was lost and is excluded.
The prior foreground HWND was owned by League Client when a subsequent
probe queried Windows. This establishes the other window's identity at that
probe, without proving which program caused every transition.
The first dense harness launch used a temporary profile name that exceeded
the Windows Unix-domain socket path limit. This was a harness setup failure
before runtime measurement. The retry uses a shorter profile identifier and
keeps the original attempt separate.

## Dense World measurement design

Startup measurements use a separate RC.7 profile per trial. The compact
instrumentation counts entries, returns, the most recent instrumented
stack for incomplete renders, and bounded inclusive timing samples.
Instrumentation exists only in disposable copies. Uninstrumented
controls remain separate. A stack marks where the host stopped a Render
call and gives no exclusive time for the interrupted operation.

- Transition: load the eight-character asset roster with 32 disposable
  agents in Cards, switch to World, and capture the first available state.
- Direct World: close only the disposable Desktop, keep its isolated
  Core and terminal sessions alive, seed the World view in the closed
  profile, and start a fresh Desktop process. Record the new HWND and
  confirm the same terminal addresses after launch. This is a fresh
  Desktop process with a live Core, rather than a fresh Core.
- Remount: switch to World, then apply the native layout switch with no
  Desktop restart. Early transition and subsequent mount work may share
  the same trace. Preserve both rather than inferring a clean remount.
- Recovery: capture the visible startup state and the warm state after
  roughly six seconds, then measure an eight-second steady window. A
  healthy warm capture does not qualify a failed startup. Capture
  timestamps bracket observed recovery and do not measure presentation
  latency.

The wrappers distinguish synchronous animation, crew refresh, stage,
labels, workplace planning and asset-preparation entry points. Timing a
preparation entry point does not time asynchronous asset I/O after it
returns. The measured scene path includes JS geometry and native node
construction together. The harness has no separate GPU, presented-frame,
host bridge, or node-layout timing attribution.

## Dense startup and steady-state results

All completed dense runs were sampled OS-background. Every trial recovered
to the expected native actor population in the warm capture. The three
uninstrumented fresh-process runs kept the same 32 terminal addresses. Two
displayed an interruption banner at the initial capture. The third had
insufficient World color evidence in its first frame, followed by a healthy
warm capture. These three trials fail the direct-start acceptance gate.
The first direct-start captures were about two seconds after launch, so
clean captures cannot exclude earlier transient banners.

| Path | Initial capture | Render entries / returns through warm snapshot | Steady Render entries / returns | Steady median / P95 |
| --- | --- | ---: | ---: | ---: |
| 32-agent transition, trace 1 | Fallback | 145 / 140 | 170 / 170 | 22.43 / 32.82 ms |
| 32-agent transition, trace 2 | Fallback | 136 / 131 | 180 / 180 | 21.16 / 25.50 ms |
| 32-agent direct startup, trace retry | Fallback | 94 / 89 | 115 / 115 | 24.78 / 32.36 ms |
| 32-agent transition then remount, trace | Healthy at post-remount capture | 154 / 151 | 174 / 174 | 21.80 / 27.63 ms |
| 16-agent transition, trace | Fallback | 112 / 110 | 168 / 168 | 9.64 / 12.63 ms |

The 16-agent instrumented interruption differs from the healthy
uninstrumented Phase 29A transition. Instrumentation overhead and workload
variation are unresolved, so this is diagnostic evidence and does not
redefine the control's health envelope. The remount trace includes the
preceding World transition. Incomplete calls in that row cannot be assigned
to the remount alone. The duplicated first-attempt direct trace is stored
separately under `dense` and is excluded from the table.

In the two 32-agent transition traces, eight of ten incomplete Render
calls stopped inside `WorldMotion2D.planWorkplaces`. The remaining calls
stopped inside label layout and stage construction respectively. The
five incomplete Render calls in the instrumented direct-start retry
stopped inside workplace planning. Completed startup planning calls
reached 21–35 ms across the two transition trials. The steady-state
planning calls in those trials topped out near 0.02 ms. Steady stage
construction medians were 14.62–16.47 ms, including label placement
medians of 8.43–10.44 ms. Those nested timings cannot be added.
The short steady samples returned every profiled Render, with completed
transition samples peaking at 47.90 ms against the historical 50 ms
budget. They are recovery evidence. The three 60-second 32-agent
endurance trials remain gated on healthy startup.

**Confirmed:** RC.7 can exhaust its startup Render budget in both
Cards-to-World and fresh Desktop startup. Cold workplace planning is the
most frequent observed interrupted path. Stage and labels consume
substantial warm Render time and can also be the last active path during
an interruption. **Unresolved:** the exclusive cost of interrupted
planning, the dominant route-planning suboperation, and trace overhead.
The observed stack does not establish that reworking planning alone
will clear the deadline.

## Proposed Phase 29C scope

1. Finish the foreground Cards repeats and representative endurance using
   the same eight-agent workload on a desktop that can retain foreground
   focus. The owner confirmed activation, but the automatic retry timed
   out waiting for an uninterrupted warm-up and the endurance gate is open.
2. Capture one bounded replay of cold workplace inputs, including eligible
   workers, geometry and occupancy. Measure candidate availability scans
   and route construction separately against the same fixture. Compare
   trace-on and trace-off runs at 16 and 32 to quantify perturbation.
3. If repeated availability work dominates, evaluate reuse within a single
   planning pass with occupancy updated after each successful assignment.
   Keep deterministic assignments and reservation order. If route search
   dominates instead, require an equivalent route-search target supported
   by timings before changing it. Do not reintroduce the rejected
   prepared-Render lifecycle. No change is selected for implementation
   before this attribution gate.

A candidate must preserve exact routes or equivalent validated assignment
and navigation outcomes, label visibility, canonical actor population,
normal World presentation and five timer sites. Require three independent
32-agent fresh direct starts and three independent Cards-to-World starts
without fallback or interrupted callbacks, then three independent healthy
60-second trials after warm-up. Keep prior returned Render targets as
headroom goals and preserve the 16-agent and ordinary foreground controls.
A good returned-only P95 is insufficient without interruption accounting.
Changing visibility or virtualizing Cards cannot explain the measured
startup failure. Their existing scroll and visibility capability
requirements still apply.

Raw evidence is local under `scratch/phase29b`, including
`activation/foreground-trials.jsonl`, `dense-retry/*/result.json`, all
startup/warm/steady captures and `summary.json`. The isolated dense
profiles and workers were removed. The original activation fixture and
monitor remain available for the outstanding foreground runs. The working
benchmarks did not modify production code or the personal Herdr runtime.

# Task 24C — Redundant view updates and preparation

Baseline branch feat/performance-baseline at a599685, with approved runtime
a94e6f1. Earlier evidence and the label, workplace and sprite changes remain
in place. The experiments use disposable Herdr Desktop profiles.

## Invalidation inventory

| Owner or trigger | Request behavior |
|---|---|
| Shared animation callback | Advances the clock and requests a Mine redraw on animation frame, visibility, ambient, environment, motion, visit, skill, social, click or proximity work |
| Crew refresh | Reads native state, reconciles status and outcomes, Space/actor changes, focus, assignments, model/quota targets and World interaction controllers. Requests redraw on changed presentation or animation advancement. |
| Quota and model tasks | Publish changed signatures or model results to Cards; provider polling remains independent |
| Pomodoro | Shared clock commands and host/shared-state updates feed the footer and animation state; cadence and ownership remain unchanged |
| Assets and effects | Loaded atlas/background tasks notify World. Reaction, swim, ferry, pickup and environment callbacks request redraw after state changes. |
| Input and geometry | Cards/World toggles, click navigation or reaction, drag, camera controls, zoom/size, theme popups, personality and selector actions notify their owning view; identical sizes and some unchanged preferences already short-circuit. |
| Spaces and terminal tabs | Expansion, focus, ordering, material, sizing and reveal controls notify their owning views. |
| Native host | Layout, native events, theme, zoom and entity updates can repaint or invalidate independently. These do not necessarily originate at a counted mod call site. |

The 0.1.20 host source dispatches cx.notify to the script view owner.
View.refresh marks its snapshot dirty and notifies GPUI, which owns frame
coalescing. No supported atomic pending-invalidation query was found.
A mod-level pending flag could miss host draws or failed snapshots, so no
global coalescer was added. Window.is_window_active is documented as focus,
not occlusion or minimized state. This task makes no new visibility decision.

## Changes and causal evidence

Only production change is mods/pixel-mine/main.js.

1. Pickup promotion sets Held, calls onPickupStarted to focus the stage,
   then immediately calls onStateChange. Both callbacks previously armed
   animation and called notify with the same redraw guard and owning context.
   Keep the second notification and the first focus operation. This removes
   exactly one explicit request per successful promotion. The deterministic
   test verifies the synchronous callback sequence. It does not prove that
   the host previously rendered twice or that physical drag is accepted.
2. Only Cards rendering needs presentation model labels. World rendering
   and crew refresh now skip reading labels and building that map, while
   both still read terminal outcomes and maintain animation state. When
   skill effects are disabled, the first reconciliation clears their state
   and no trigger can run. The second sync is retained for enabled effects,
   where animation changes can create or invalidate effects. The focused
   test checks preserved outcomes, model lookup in Cards and one disabled
   reconciliation.

No new timer, visibility rule, frame advance rule, ScrollHandle suppression
or GPUI cache is introduced.

## Native results

Herdr Desktop 0.1.20 and core CLI 0.1.23, 150% DPI, application zoom
100% and 450 logical px sidebar. Both arms use the same diagnostic hooks
and the same disposable population. Each view has a three-second warm-up
and nominal four-second sample. All comparisons were OS-background with
active host endpoints. Background visibility and minimized state were
not independently measured. Counters are read through an auxiliary Task,
so the rates are normalized to the sampling interval and can include
boundary callbacks. Only Mine requests enter the request-rate columns.
The raw inventory includes unrelated mod and part requests.

Each cell gives control ? candidate.

| Agents / trial | View | Mine requests/s | Completed renders/s | Changed animation signatures/s | CPU one-core % | Private / working-set MiB | Returned median / P95 ms |
|---|---|---:|---:|---:|---:|---:|---:|
| 1/1 (idle) | cards | 3.00 ? 3.00 | 3.25 ? 3.25 | 3.00 ? 3.00 | 2.73 ? 1.56 | 171.84/161.34 ? 173.44/160.84 | 1.21/1.68 ? 1.11/1.41 |
| 1/1 (idle) | world | 5.25 ? 13.75 | 5.00 ? 13.75 | 3.00 ? 3.00 | 6.25 ? 15.23 | 207.61/177.02 ? 209.82/177.02 | 3.32/6.56 ? 2.97/3.70 |
| 8/1 (idle) | cards | 3.00 ? 2.75 | 3.25 ? 2.75 | 3.00 ? 2.75 | 7.42 ? 4.30 | 201.70/181.10 ? 187.89/162.59 | 3.28/4.41 ? 3.27/4.16 |
| 8/1 (idle) | world | 16.00 ? 16.00 | 16.00 ? 15.50 | 3.00 ? 3.25 | 18.75 ? 21.09 | 257.57/202.21 ? 258.81/199.19 | 5.07/7.29 ? 5.27/7.31 |
| 8/2 (working) | cards | 4.25 ? 4.00 | 4.00 ? 4.25 | 4.00 ? 4.00 | 6.25 ? 10.55 | 201.88/179.99 ? 201.70/182.24 | 3.11/3.74 ? 3.27/3.84 |
| 8/2 (working) | world | 4.50 ? 4.00 | 4.50 ? 4.00 | 4.25 ? 4.00 | 7.42 ? 8.20 | 252.32/200.20 ? 257.34/205.71 | 6.07/7.03 ? 5.99/8.03 |
| 8/3 (idle) | cards | 2.75 ? 2.75 | 3.00 ? 3.00 | 2.75 ? 2.75 | 7.42 ? 6.25 | 187.41/171.11 ? 188.27/170.54 | 3.19/3.58 ? 3.41/4.26 |
| 8/3 (idle) | world | 16.25 ? 15.00 | 16.00 ? 14.75 | 3.00 ? 2.75 | 20.70 ? 18.75 | 258.30/209.96 ? 258.36/207.23 | 5.24/16.82 ? 5.24/9.12 |
| 16/1 (idle) | cards | 3.00 ? 3.00 | 3.25 ? 3.25 | 3.00 ? 3.00 | 5.08 ? 5.86 | 217.27/188.82 ? 208.31/180.75 | 4.81/5.54 ? 5.38/6.00 |
| 16/1 (idle) | world | 13.00 ? 15.75 | 13.00 ? 15.25 | 3.00 ? 3.00 | 16.80 ? 22.26 | 278.59/215.69 ? 280.89/217.56 | 7.72/16.17 ? 8.26/11.24 |

All 20 samples had equal Render entries and returns, no observed fallback
and empty host error arrays. All sampled World views project the expected
populations. The observed signature is a change in JS animation state or
frame across completed renders. It excludes other visual effects and does
not measure presented frames. Motion and event timing vary between
profiles. Requests and returns can differ because GPUI coalesces and the
host can invalidate independently. The count difference cannot identify
which requests were redundant.

The baseline eight-agent World samples processed 200?576 terminal model
records across render and refresh. Candidate samples processed zero.
Cards still processes model records on render, with none on crew refresh.
Disabled-effect sync calls in eight-agent Cards dropped from 40?48 to
19?25 per measured window. With enabled World effects both reconciliations
remain. The pickup test identifies one avoidable request per promotion.
The steady workload did not exercise pickup or measure this request
reduction natively.

No consistent CPU gain was established. Eight-agent Cards and World
samples each improve in some pairs and increase in others. The one-agent
World result ranges from 20 to 55 returns in the same nominal time, so
the associated CPU increase cannot be attributed to this preparation
change. All counts and raw host snapshots are in the review bundle.

The visual comparison confirms native Cards and World output at eight
agents, including unchanged Card structure, artwork, World actors and the
Pomodoro footer. It does not compare pixel-identical actor motion. The
native workflow and remaining limitations are recorded below.

Both matched workflow runs retained the full current-Space population
through zoom/mode changes and native Space navigation. Both posted
sprite-click attempts missed the intended pane, and neither drag reached
Held. Safe release remained Idle. This reproduces the input-harness
limitation on the approved control and does not establish a candidate
gesture regression. Physical click/drag acceptance remains pending.
Minimized, hidden sidebar, continuous foreground and live Pomodoro
transitions were not qualified in this native matrix. Existing automated
clock and interaction tests pass.

Validation passed 545 Node tests, four detector tests, 20 benchmark
tests, 55 syntax checks, eight strict character validations, six native mod
checks and deterministic public packaging. All 114 PNGs, sixteen themes
and five periodic timer sites were preserved. The public archive contains
203 files and is 17,586,539 bytes. SHA-256
85DD04C45710FE139AF3B6BD16F3DC8E70DC73B55A6318479BB7228728769474.
The archive and review ZIP are under scratch/phase24c. Personal Herdr was
not modified.

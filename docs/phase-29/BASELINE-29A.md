# Phase 29A — RC.7 performance baseline

## Reproduction

Use published RC.7 `72b189d1e5d93e9d4825fa5461fe8f80cc969d60` and the ZIP SHA-256 recorded in the [Phase 28 handoff](../phase-28/HANDOFF.md). The separate Phase 28 documentation checkpoint is `7ca9e44`. Start from a fresh disposable profile and Core socket for each independent case. The local measurement scripts and original native output live under ignored `scratch/phase29a`. Prior evidence remains in [Phase 24](../phase-24/BASELINE-24A.md).

The unmodified public mods run with a disposable setup/snapshot mod. Each count uses native pane-bound Python workers emitting OSC status and blocking on stdin. They do no inference or polling. The requested cycle is Working, Idle, Blocked, Error. The raw endpoint snapshots show the actual statuses, which can differ from that request. Eight approved character assignments cycle across workers. Cards precedes warm World within each count. No motion RNG is overridden.

Each case uses an 8-second warm-up and three 12-second samples with 250 ms Windows process counters. The 24A historical matrix used 6-second warm-up and three 8-second samples. The sampler measures only the verified isolated Desktop window's owning PID. CPU percentages use one logical core as 100%. System busy percent uses machine-wide counters. Private bytes and working set are reported separately. CLI orchestration, snapshots and captures occur outside sampling. The host-active endpoints and animation clock cannot prove foreground presentation. A successful sample requires the exact isolated HWND to be foreground at every sample point for foreground classification.

On the measurement machine: Windows 11 Pro build 26300, Ryzen 7 5700X3D, 8 cores/16 logical processors, 31.93 GiB RAM. Desktop 0.1.21 and Core CLI 0.1.23. Display 3440 × 1440, native DPI 150%, 1808 × 1039 physical client, 450 logical px sidebar, benchmark-set 184 px Spaces height, Sakura Dark, application zoom 100%, World camera 50%, Minimal labels, ambient effects, interactions, skill effects and balanced Working Aura active, reduced motion disabled. This is a shared desktop with existing background activity. The sampler records system busy per trial. No personal runtime settings were changed.

## Acceptance gates

Keep the [Phase 28 proposal](../phase-28/HANDOFF.md#proposed-performance-follow-up) and Phase 24 gates. Require three primary foreground repeats and a 30-minute foreground run after warm-up for representative endurance. Dense World separately requires three fresh 32-agent initializations and three Cards-to-World starts with correct population, no fallback and zero verified interruptions. Only after startup passes, run three 60-second healthy post-warm-up trials. Remount and process startup are distinct. P95 for callbacks that returned cannot establish absence of interrupted callbacks. No production population cap or newly lowered target is proposed.

## Metric interpretation

The verified 50 ms deadline is historical native Render evidence from Phase 24. It is a callback execution budget and differs from presented frame time. Per-app presented frame time, FPS and GPU costs are unsupported by the verified harness. The harness measures isolated desktop launch-to-ready elapsed time including setup readiness, rather than time to first presented frame. Use CLI focus readback as dispatch evidence. Physical input-to-pixel latency and isolated Core CPU attribution require a different verified measurement path. Without a matched host-only control, desktop CPU and memory include host and runtime together.

## Uninstrumented Cards and World results

Observed OS background and host-active. Every trial below had zero exact foreground samples, an advancing animation clock, the expected current-Space population, the expected final visual mode and empty endpoint host errors. Contact-sheet review covers all 24 trial endpoints. Endpoint captures cannot exclude an interruption between captures.

Each row is three observations. CPU is median [min–max] in percent of one core. Memory figures are medians of per-trial medians, in MiB.

| Agents | View | CPU | Private bytes | Working set |
| ---: | --- | ---: | ---: | ---: |
| 1 | Cards | 6.51 [4.95–6.51] | 158.30 | 148.56 |
| 1 | World | 6.38 [6.12–6.64] | 186.11 | 150.32 |
| 4 | Cards | 5.34 [4.82–5.60] | 177.29 | 158.12 |
| 4 | World | 19.40 [18.75–21.61] | 210.75 | 161.64 |
| 8 | Cards | 9.24 [6.25–9.63] | 195.36 | 174.47 |
| 8 | World | 22.26 [19.79–22.66] | 239.43 | 180.91 |
| 16 | Cards | 15.62 [12.37–18.49] | 217.09 | 179.53 |
| 16 | World | 35.68 [34.63–36.98] | 257.65 | 190.12 |

World cost rises across the measured mixed cohorts and is substantially higher than Cards at 4, 8 and 16 agents. The one-agent fixture is Working only. Changes in actual state mix, motion and asset residency limit inference about marginal cost per agent. Cards measurements retain the collapsed Space tree. Hierarchy comparisons use a distinct fixture.

The historical 24A OS-background 8-agent medians were 12.89% Cards and 27.73% World, with 193.3 and 227.7 MiB private bytes. At 16 agents the medians were 26.56% Cards and 58.20% World, with 226.5 and 269.7 MiB private bytes. Both runs use the same DPI, sidebar width, app and camera zoom and comparable single-Space fixtures. The builds, Desktop versions, observation windows and realized workloads differ. Treat those values as context, without a release-to-release speedup attribution. The Phase 24E 30-minute CPU figures use different workload and sampling conditions and serve as endurance history only.

## Dense World startup

The separate disposable cohort used first transition or layout remount, then start, warm and final capture, with an 8-second warm-up and 8-second process sample. A remount start capture follows the harness's two-second settle delay. This is neither a fresh Desktop process preconfigured in World nor continuous interruption telemetry.

| Current-Space actors | Path | Start fallback | Warm/final World and expected actor count |
| ---: | --- | ---: | ---: |
| 16 | Cards to World | 0/1 | 1/1 |
| 16 | Layout remount | 0/1 | 1/1 |
| 32 | Cards to World | 3/3 | 3/3 |
| 32 | Layout remount | 0/3 at capture | 3/3 |

The transition banner explicitly said “interrupted” and showed the retained Cards view. Endpoint host errors were empty. All three 32-agent transitions recovered. Neither recovery nor successful remount frames clear the startup gate. The existing 32-agent World endurance gate was held after the transition failure. The highest health-qualified steady-state population in the main matrix was 16, under sampled host-active background conditions. No absolute population threshold was measured between 16 and 32.

Phase 24 established label collision cost on earlier failing inputs and later observed interruption stacks in multiple construction paths. RC.7 reproduces the symptom and startup boundary for the tested cases. A dominant exclusive RC.7 startup operation remains unverified.

## Gate status and next investigation

| Gate | Result |
| --- | --- |
| Qualified steady-state endpoint Cards/World, 1/4/8/16 | PASS in OS-background/host-active cohort |
| Three representative foreground repeats and sustained 30-minute foreground endurance | BLOCKED. Windows foreground sampling did not observe the isolated HWND during the counter windows. A coordinated foreground run remains needed. |
| Dense World 32-agent transitions | FAIL. Three verified startup interruptions. |
| Dense World 32-agent fresh process starting directly in World | BLOCKED. Remount observations are available. They do not provide this result. |
| Dense World post-startup endurance | BLOCKED by the transition failure. |
| Presented frame timing and GPU | UNSUPPORTED by the verified harness. |
| Physical interaction latency and matched host-only resource attribution | BLOCKED. No verified measurement path or matched control in this cohort. |

For Phase 29B, first qualify a repeatable foreground session and rerun the primary 8-agent measurements and endurance. In a separate diagnostic series, capture startup callback entries and returns against the uninstrumented 16/32 comparisons, then narrow the interrupted construction path with one controlled contrast at a time. Keep 32-agent endurance gated on startup. Retain visibility and virtualization as capability-gated backlog. Use callback counts and verified visible output to test any future batching or animation scheduling idea. The present observations alone do not justify implementing either.

## Mixed 8-agent diagnostic attribution

Two additional 8-second samples per view used bounded in-memory timing wrappers in disposable copies. This cohort differs from the uninstrumented matrix in duration, wrappers and worker control. Overhead was not isolated, so use it for within-cohort call attribution. Wrapper timings are inclusive and nested. Counts record wrapper completion, including unwinds through the wrapper's finally block, and cannot prove Render reliability by themselves.

| Observation | Cards | World |
| --- | ---: | ---: |
| Mine Render wrapper completions per sample | 81–84 | 245–253 |
| Mine Render P95, ms | 2.91–3.10 | 5.87–5.98 |
| Animation timer callbacks per sample | 82–89 | 252–257 |
| Crew / clock ticks per sample | 15–16 each | 16 each |
| Total World stage construction time per sample | — | 771–782 ms inclusive |
| Total World label placement time per sample | — | 99–101 ms inclusive |

The selected World stage construction path had the largest measured child bucket, at roughly 60% of inclusive Mine Render time. It contains other measured helpers. This supports profiling the stage and its native call boundaries before revisiting label algorithms or timer cadence. It does not identify the operation that interrupted dense startup. Cards recorded all eight portraits on each measured render. Projection and Spaces Render rarely ran in these collapsed Classic cases. Neither the animation callback count nor the Render count measures FPS. The diagnostic notify hook covered only a subset of notification sites, so its counts are excluded from coalescing or redundancy claims. A matched pure Idle retry is separate because the in-place OSC update did not produce the expected uniform status.

## Native hierarchy diagnostic

A separate live fixture had two independent Classic agents plus a three-level native launch tree with four terminals. Three were pane-bound and one was pane-less. The fixture applied the real display-name and role label keys to one worker. Native terminal records verified the parent edges and label round trip. Captures show the expanded tree, pane-less indicator and collapsed root. A navigation dispatch to the bound child retained the prior focus in the immediate snapshot and reached the intended terminal by the next snapshot. This brackets correctness without a timed interaction latency claim.

| Sidebar presentation | Visible hierarchy rows | Desktop CPU median [min–max] | Private / working set MiB | Steady refresh median ms |
| --- | ---: | ---: | ---: | ---: |
| Classic | — | 4.30 [3.91–5.99] | 144.20 / 124.39 | 0.032 |
| Expanded | 4 | 7.55 [6.12–7.81] | 148.42 / 124.39 | 0.651 |
| Collapsed | 1 | 7.55 [6.25–9.11] | 143.90 / 124.04 | 0.645 |

Three 12-second background samples per mode followed an 8-second warm-up. Each sampled window counted one Spaces Render completion and 46–48 hierarchy refresh calls. Expansion reduced rendered rows, with similar steady refresh cost in the two enabled states. The method includes native discovery and fingerprinting before the cache check. The diagnostic does not separate metadata cost from registry preparation. CPU ranges overlap and the modes ran in a fixed order. Treat refresh overhead as a measured candidate for attribution at larger sizes, with no evidence yet that it causes a practical limit in this fixture.

The initial 32-agent Cards attempt timed out at the auxiliary control transport. A fresh retry serialized overlay close before the next request and selected Cards before launching the workers. All three captured trials had 32 native current-Space agents, Cards rendered, no fallback banner and empty endpoint errors. CPU was 39.71% [38.54–40.75], private bytes 247.50 MiB and working set 196.93 MiB. These are short background endpoint-qualified results. The retry's cold Cards setup and the initial failure remain separately recorded.


## Evidence index and repeat procedure

Measure serially. The scratch drivers reuse the verified Phase 24 native and counter helpers, plus a disposable runtime probe for genuine hierarchy. To repeat locally, verify the official ZIP at `scratch/phase28e2/pixel-mine-v0.1.0-rc.7.zip` and copy the scratch driver set to a new cohort directory, directing its output variables to that fresh directory. Start with `run.py`, then run `dense.py`, `profile.py`, `hierarchy.py`, `cards32.py` and `states.py` as separate processes. Use `summarize.py` to reduce the steady samples. Preserve the original files. The in-place status update in `profile.py` is diagnostic only. Prefer independent status fixtures in `states.py`.

| Evidence beneath `scratch/phase29a` | Contents |
| --- | --- |
| `n*/environment.json`, `n*/native-results.json`, `summary.json` | Exact checkpoint, geometry, startup-to-ready, sample time series, populations, endpoint errors and CPU and memory summary. Initial launch-to-ready was 4.28–4.47 seconds over five isolated Desktop launches. |
| `dense/*/result.json`, `fallback-detail.png` | Separate startup observations, captures and exclusions. |
| `hierarchy-*/evidence.json` | Native parent and label readbacks, focus snapshots, profile timings, native errors and cleanup. |
| `profile8/native-results.json` | Timings and callback counts for the instrumented mixed workload. |
| `cards32-retry/native-results.json`, `state-*/native-results.json` | Isolated setup retry and pure-status workloads. |
| `review-sheet.png`, per-trial PNGs | Native screenshot evidence. |
| `failures.txt`, `cleanup-*.json` | Original control failure and scoped cleanup records. |

The existing benchmark-tool regression suite passed all 20 tests. No runtime files were modified. The local RC.7 annotated tag still targets the published commit, and the cached published ZIP retained its approved digest.
The separate uniform-status fixtures confirmed all eight native statuses before and during their measurement. With 6 seconds warm-up and two 8-second background samples per view, Idle CPU medians were 4.49% in Cards and 20.99% in World. Working medians were 9.18% in Cards and 12.11% in World. The two Working Cards observations ranged from 5.86% to 12.50%. These short cohorts show workload sensitivity. They do not isolate the cost of a status change or prove an optimization opportunity.

Historical numeric targets remain context for follow-up: the 24B.2.2 proposed returned Render P95 was at most 25 ms, and 24B.2.3 proposed at most 20 ms. Neither target substitutes for the no-interruption startup and endurance gates. The 8-agent diagnostic P95 describes completed wrappers only.

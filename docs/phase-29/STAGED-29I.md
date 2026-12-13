# Phase 29I - Staged World production candidate

## Implementation

The candidate stages a cold World in a private WorldMotion2D controller. The
existing World selector, startup crew reconciliation and verified walk-asset
completion can dispatch work. Render displays a themed status or recovery body
while the draft is being prepared. Spaces, the terminal workspace, Cards and
Pomodoro stay mounted. Same-Space warm reconciliation uses the original World
path. Legacy World uses its established path.

| File | Change |
| --- | --- |
| `mods/pixel-mine/main.js` | Owns the current view and scoped World activation, observes native dependencies and displays the loading and failure controls |
| `mods/pixel-mine/world-startup.js` | Owns the bounded draft Task, generation guards, transient retries and one-shot watchdog |
| `mods/pixel-mine/world-motion-2d.js` | Shares RC.7 candidate traversal between synchronous reconciliation and resumable startup, and journals cold movement deadlines |
| `scripts/package-release.py`, `scripts/build-public-snapshot.py` | Include the new local dependency in the public allowlists |
| `tests/world-startup.test.mjs`, `tests/world-startup-motion.test.mjs`, `tests/public-packaging.test.mjs` | Cover lifecycle guards, seeded motion equivalence and package inclusion |

The exact-route memo and its experiment-only test suite remain available in
`685ce04`. The candidate uses the published RC.7 route computation. Connector
and corridor experiments were excluded.

## Lifecycle and recovery

| State | Trigger | Result |
| --- | --- | --- |
| Inactive | Cold World requested with native crew | Create a machine/Space-scoped activation and absolute deadline |
| Waiting | Walk resources settle or reduced motion makes them unnecessary | Dispatch the first draft as soon as the existing callback has inputs |
| Preparing | Task callback starts or resumes | Validate scope, controller ownership, worker signature and deadline, then run a slice |
| Preparing | A relevant observed input changes | Revoke the old attempt and replace it within the same activation and deadline, up to three total starts |
| Preparing | Valid draft completes | Finalize timers and swap the complete motion controller once, reset its elapsed cursor, then notify |
| Waiting or preparing | Four-second deadline, three attempts consumed, or planner failure | Show the failure panel with Retry and Return to Cards |
| Any | Space/view changes or the Mine closes | Retire old ownership before requesting cancellation |
| Failed | Explicit Retry | Start a new activation with a fresh budget |
| Failed | Return to Cards | Use the Cards transition and its existing preference handling |

The dependency signature compares current machine and Space, ordered pane and
terminal bindings, available native binding attributes, effective terminal
error and agent status, character choice, motion gates and walk duration.
Camera, theme, viewport and label-only changes still flow to the normal
presentation. A kept terminal that changes execution without an observable
binding or planning-input change cannot be detected from these snapshots.

The scheduler is cooperative on the native UI thread. The 6 ms slice target is
checked between route attempts. An individual route attempt can exceed the
target. Deadline expiry is checked independently by a one-shot Task and before
publication. If the host is busy, drawing the failure screen can occur after
the four-second deadline. No additional recurring timer or poll was added.

## RNG, motion and correctness

A cold draft journals the RC.7 motion draws in their original order and defers
their materialization until successful publication. It retains even draws that
the planner would later overwrite. Abandoned drafts make no movement RNG calls.
Relative opportunity deadlines start at publication, and the World simulation
cursor starts there so elapsed loading time does not become motion catch-up.
This preserves the motion draw order for identical seeded inputs. It cannot
preserve the relative order between motion draws and unrelated consumers of
shared Math.random that run while preparation yields.

The controller runs native workplace availability, blockers and reservations
against the private draft in original sequential order. It publishes no
intermediate actor, route or reservation. The 240-case differential replay
compares the production draft with the published RC.7 module using the seeds
and population matrix from 29G. It compares complete actor state, waypoints,
reservations, statistics and the same post-commit tick. The persistent tests
also exercise partial cancellation, repeat commit rejection, duplicate starts,
changed scope, bounded retries, missed readiness, post-deadline completion and
publication failure. Native snapshots still have the runtime-identity limits
documented in Phase 27.

## Native evidence and gate status

The isolated fixture uses Herdr Desktop 0.1.21 and Core 0.1.23, 150% DPI,
100% application zoom, 450 logical px sidebar, 50% World camera, Sakura Dark,
normal movement and effects, and disposable agents. Native clicks target the
isolated HWND. OS foreground and Herdr host-active status are separate. Raw
traces and captures remain under ignored `scratch/phase29i/`.

A discarded overlay-driven probe owned its Tasks in the temporary benchmark
overlay, which closes immediately after its response. Those runs do not qualify
as real World selection. The corrected transition probe uses the existing
native World button. Separate diagnostic captures withheld readiness to
exercise the real loading and recovery state without making fixture changes
to the candidate. Screenshots show loading, the failure body, and the complete
World after physical-coordinate dispatch to the Retry button.

Native startup and steady-state gates require paired Render entries and returns,
correct actor count and no fallback. A later recovered World is evidence of
recovery only. Dense endurance stays gated on a healthy startup matrix.
Foreground Cards and 30-minute OS-foreground endurance remain separate gates.

### Intent to first complete World Render

The two Working trials per population used the native button handler as time
zero. The reference ranges come from [Phase 29H](LOADING-29H.md). Reference
values for RC.7 at 8 and 16 agents include recovery after interruptions.
These short candidate runs compare latency direction. They do not replace the
three-trial matched acceptance cohort.

| Agents | RC.7 (ms) | 29H staged (ms) | 29I candidate (ms) | Candidate active slice work (ms) | Candidate slice P95 / max (ms) |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 8.56-10.67 | 157.66-176.54 | 12.75-16.54 | 1.75-3.30 | 3.22 / 3.30 |
| 4 | 32.29-33.82 | 484.83-493.07 | 36.78-46.72 | 22.85-28.07 | 27.27 / 28.05 |
| 8 | 207.35-246.51, recovered | 329.32-356.42 | 133.13-168.96 | 67.98-79.75 | 17.84 / 18.92 |
| 16 | 1429.00-1653.22, recovered | 664.93-770.42 | 692.25-1043.36 | 342.52-444.31 | 14.67 / 22.74 |
| 32 | Interrupted [29G](STAGED-29G.md) | 1603-1624 [29G Working transition](STAGED-29G.md) | 1159.80-1200.10 | 569.65-583.97 | 11.54 / 21.70 |

Task entry followed the call to dispatch by 0.01-0.03 ms in this cohort.
This excludes time spent gathering native inputs before calling dispatch.
The completed final swap and deadline materialization cost at most 0.06 ms.
Slice times cover iterator work. They exclude the native signature checks
between slices, so the table cannot establish complete callback P95. The
four-agent slice P95 exceeded the proposed 20 ms target in the short cohort.
All ten candidate warm-up trace samples paired their Render entries and
returns. This does not qualify the full startup matrix.

In the same two-second OS-background steady windows, eight-agent Desktop CPU
was 11.72-17.19% of one core and median private bytes were 248.06-248.64 MiB.
At 32 agents those ranges were 26.56-45.31% and 313.40-315.47 MiB. Resource
samples were short and some harness runs overlapped. Per-draft allocation
and a matched CPU or memory delta were not established. The raw summaries
retain working set and individual sample timestamps.

### Phase 29I.1 Exact-Candidate Verification (`bf53d0b` / `package-F`)

#### Package R vs Package F verification

Full SHA-256 comparison across all 209 packaged files in `scratch/phase29i/package-R`
and `scratch/phase29i/package-F` (exact candidate `bf53d0bd90f5584d01bf436deb059e056a78c87e`,
deterministic public ZIP SHA-256 `C2BB3D8F3E7137075A50BC1A185063E2BE11E5DA2025FB3B7A040626BFF7ED36`):

- **208 / 209 files:** Byte-for-byte identical.
- **1 differing file:** `mods/pixel-mine/world-startup.js`
  - `package-R`: `28AB5CD9822E7B5244CB132B4A725C84CD3D86AACB2E6A7A05B530E05C35A748` (`2,947` bytes)
  - `package-F`: `4490017FEAA9B5C7BF0F78AD18A3BAEF0D1D91170395D18497E9FE3BD719D6BB` (`3,073` bytes)
- **Exact source diff (+4 lines, +126 bytes):** Adds a post-`this.observe()` deadline
  check (`if (this.now() >= activation.deadline) { this.fail(activation, task); return false; }`)
  inside `WorldStartup`'s `valid()` helper so an expired activation cannot hand off to a
  replacement attempt if `observe()` crosses the 4,000 ms deadline.
- **Semantic & performance implications:** Zero overhead on healthy startups (`< 4000 ms`);
  strictly closes a late-expiry race on timeout. Per Phase 29I.1 rules, `package-R`
  performance acceptance was **not** transferred to `package-F`.

#### Exact-candidate native startup matrix (`startup-F` & `serial-F`) — **GATE FAILED**

Running the exact final candidate `package-F` (`bf53d0b`) exposed a **reproducible
post-commit 32-agent Mixed direct-startup Render interruption** in both uninstrumented
and Render-only traced runs:

| Cohort / Scenario | Runs | Actors | Warm Render paired / incomplete | Steady Render paired / incomplete | Render P95 / max (ms) | Fallbacks / Errors | Gate |
| --- | ---: | ---: | --- | --- | --- | --- | --- |
| `startup-F` uninstrumented Mixed direct (`29i-F32md1c`) | 1 / 1 | 32 | Uninstrumented | Uninstrumented | Uninstrumented | **1 (`warm.png` `render-fallback`)** / 0 | **FAIL** |
| `startup-F` uninstrumented other 5 (`mr1c`, `mt1c`, `wd1c`, `wr1c`, `wt1c`) | 5 / 5 | 32 | Uninstrumented | Uninstrumented | Uninstrumented | 0 / 0 | PASS |
| `serial-F` Mixed direct (`md1t`–`md3t`) | 3 / 3 | 32 | 63/63, **70/69 (`wInc=1`, `n=54`, `at=4635.9 ms`)**, 63/63 | 70/70, 63/63, 64/64 (0 inc) | 19.46–28.01 / **47.01** | 0 / 0 | **FAIL (`md2t`)** |
| `serial-F` Mixed remount (`mr1t`) | 1 / 1 | 32 | 121/121 (0 inc) | 94/94 (0 inc) | 23.28–24.86 / 46.13 | 0 / 0 | PASS |
| `serial-F` Mixed transition (`mt1t`–`mt3t`) | 3 / 3 | 32 | 132/132, 118/118, 127/127 (0 inc) | 100/100, 94/94, 104/104 (0 inc) | 20.36–23.48 / 43.84 | 0 / 0 | PASS |
| `serial-F` Working direct (`wd1t`–`wd3t`) | 3 / 3 | 32 | 32/32, 32/32, 32/32 (0 inc) | 20/20, 20/20, 20/20 (0 inc) | 16.32–17.44 / 23.66 | 0 / 0 | PASS |
| `serial-F` Working remount (`wr1t`) | 1 / 1 | 32 | 99/99 (0 inc) | 87/87 (0 inc) | 15.65–15.97 / 23.29 | 0 / 0 | PASS |
| `serial-F` Working transition (`wt1t`–`wt3t`) | 3 / 3 | 32 | 105/105, 107/107, 114/114 (0 inc) | 101/101, 99/99, 98/98 (0 inc) | 15.47–16.16 / 23.13 | 0 / 0 | PASS |

**Root-cause diagnosis of the failed gate:**
- Visual inspection of `scratch/phase29i/startup-F/29i-F32md1c/warm.png` confirms all
  32 actors were already committed and rendered when Herdr displayed
  `"This view could not be re-rendered; showing the last version that worked · interrupted"`.
- The staged planner (`WorldStartup`) succeeded, and **32-agent Working** has ample
  headroom (`max = 23.66 ms` vs 50 ms budget).
- However, **32-agent Mixed** (which renders **16 full-size Blocked/Error warning badges**
  simultaneously alongside 16 compact labels) operates at `43.8–48.4 ms` max Render time
  — only `1.6–6.2 ms` below Herdr's 50 ms QuickJS Render ceiling — causing intermittent
  post-commit Render interruptions even with **zero instrumentation**.
- Per Phase 29I.1 gating rules, **exact-candidate dense endurance (`endurance-F`) was
  not executed** and **no unapproved optimization was introduced**; the task stopped
  here for owner review.

### Earlier `package-R` Sequential Render-traced startup matrix (`serial-R`) and scene/label findings

Earlier dense diagnostic runs (`startup-P` and `startup-Q`) wrapped multiple internal
functions (`Mine.render`, `Mine.mineView`, `Mine.mineWorld`, `WorldMotion2D.sync`,
`worldStageScene`, `layoutStageLabels`, `stageActorLabel`). That multi-layer
instrumentation pushed 32-agent Mixed renders over the 50 ms QuickJS Render budget
(`P95` 37.0-52.0 ms, `max` 58.4 ms), producing 1-5 incomplete renders and
`render-fallback` captures in `29i-P32md2t`/`md3t` and `29i-Q32md1t`/`md3t`/`mt1t`/`mt2t`
even after the staged planner committed. That diagnostic evidence is preserved under
`scratch/phase29i/startup-P` and `scratch/phase29i/startup-Q`.

Removing per-helper wrappers while keeping `Mine.render` entry/return tracing
(`serial-R`, 14 sequential 32-agent runs on `package-R`) and running uninstrumented
controls (`startup-R`, 6 runs on `package-R`) eliminated all interruptions and fallbacks:

| Cohort / Scenario | Runs | Actors | Warm Render paired / incomplete | Steady Render paired / incomplete | Render P95 / max (ms) | Fallbacks / Errors |
| --- | ---: | ---: | --- | --- | --- | --- |
| `startup-R` uninstrumented (Mixed & Working: direct, remount, transition) | 6 / 6 | 32 | Uninstrumented | Uninstrumented | Uninstrumented | 0 / 0 |
| `serial-R` Mixed direct (`md1t`–`md3t`) | 3 / 3 | 32 | 62/62, 59/59, 60/60 (0 inc) | 58/58, 65/65, 63/63 (0 inc) | 23.8–36.4 / 46.4 | 0 / 0 |
| `serial-R` Mixed remount (`mr1t`) | 1 / 1 | 32 | 117/117 (0 inc) | 88/88 (0 inc) | 20.7–24.8 / 46.1 | 0 / 0 |
| `serial-R` Mixed transition (`mt1t`–`mt3t`) | 3 / 3 | 32 | 114/114, 98/98, 94/94 (0 inc) | 93/93, 78/78, 79/79 (0 inc) | 23.1–26.1 / 48.4 | 0 / 0 |
| `serial-R` Working direct (`wd1t`–`wd3t`) | 3 / 3 | 32 | 31/31, 33/33, 31/31 (0 inc) | 21/21, 20/20, 25/25 (0 inc) | 16.5–35.5 / 36.7 | 0 / 0 |
| `serial-R` Working remount (`wr1t`) | 1 / 1 | 32 | 74/74 (0 inc) | 59/59 (0 inc) | 17.0–17.7 / 23.6 | 0 / 0 |
| `serial-R` Working transition (`wt1t`–`wt3t`) | 3 / 3 | 32 | 72/72, 83/83, 77/77 (0 inc) | 54/54, 71/71, 70/70 (0 inc) | 16.7–22.0 / 24.8 | 0 / 0 |

This isolates the earlier post-commit scene/label interruptions to multi-function
instrumentation overhead rather than a production planner defect. Mixed 32-agent
Render `max` (48.4 ms) remains close to the 50 ms Render ceiling and is recorded as a
known headroom constraint rather than ignored.

### Dense OS-background endurance (`endurance-R`)

Three independent 60-second OS-background (`activeFraction = 0.0`) 32-agent Working
trials on `package-R` passed with zero incomplete renders, zero fallbacks, and zero
host errors:

| Trial | Actors | Warm Render | Steady Render (60 s) | Steady P95 / max (ms) | Desktop CPU (1 core) | Private MiB median / max | Working Set MiB median / max | Errors |
| --- | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: |
| `29iE-R32wt1t` | 32 | 58 / 58 (0 inc) | 669 / 669 (0 inc) | 17.83 / 27.65 | 31.64% | 280.37 / 322.14 | 207.63 / 248.75 | 0 |
| `29iE-R32wt2t` | 32 | 61 / 61 (0 inc) | 735 / 735 (0 inc) | 17.46 / 26.98 | 36.38% | 280.05 / 321.50 | 211.72 / 252.54 | 0 |
| `29iE-R32wt3t` | 32 | 58 / 58 (0 inc) | 725 / 725 (0 inc) | 17.70 / 26.87 | 36.02% | 280.34 / 321.08 | 208.19 / 248.86 | 0 |

`package-R` differs from final `package-verified` (`package-F`) only by a 4-line
post-`observe()` deadline check in `mods/pixel-mine/world-startup.js` that triggers
exclusively on `>= 4000 ms` expiry.

### Deadline, Space-switch cancellation and recovery

The controlled readiness fault (`scratch/phase29i/failure-retry/result.json`) left zero
actors in the published controller; first observed failure occurred 4.40 s after the
posted World click, and clicking native Retry yielded four World actors with empty
host errors. On the exact final candidate (`scratch/phase29i/lifecycle-F/result.json`,
`failure.png`, `cards.png`), native lifecycle verification confirmed Space switching
during pending 16-agent preparation retires the old activation and commits the new
1-agent Space, clicking Cards cancels pending preparation, the 4-second watchdog
surfaces the failure panel, and clicking **Return to Cards** restores Cards with
`activation: null` and `errors: []`.

### Foreground acceptance status

OS-background trials (`activeFraction = 0.0`) do not satisfy OS-foreground gates.
Foreground Cards and 30-minute OS-foreground endurance remain **pending** physical
owner activation.

### Regression and package checks

- 568 Node tests (`node --test tests/*.test.mjs`), including lifecycle, draft, and post-observe deadline tests, plus 2/2 standalone 240-case RNG/motion equivalence tests (`scratch/phase29i/equivalence.mjs`).
- 20 benchmark-tool (`tests/benchmarks/phase24`), 7 installer (`tests/install/test_install_pixel_mine.py`), and 4 image-detector (`tests/e2e/windows/test_background_seams.py`) tests.
- Syntax checks for 57 source JavaScript files and eight strict character validations.
- Three source and three extracted native mod checks (`herdr-app check`).
- All 114 packaged runtime PNGs and 16 themes matched the RC.7 control byte
  for byte. The five production periodic timer sites were retained.
- Deterministic public double build and extracted verification passed. The
  local development ZIP has 209 entries and 17,602,991 bytes. SHA-256
  `C2BB3D8F3E7137075A50BC1A185063E2BE11E5DA2025FB3B7A040626BFF7ED36`.
  Verified copies are under `scratch/phase29i/package-verified` and
  `scratch/phase29i/package-handoff-verified`.
  The published RC.7 tag and artifact are outside the candidate.

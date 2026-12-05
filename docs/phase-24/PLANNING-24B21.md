# Task 24B.2.1 — Workplace planning and Render budget

**Incomplete.** On the approved 24B.2 baseline, a fresh native diagnostic
recorded 639 Render entries and 636 returns. Workplace planning recorded
954 entries and 951 returns. The interrupted Render calls reached planning
before stage construction. Completed sync, workplace planning and stage
construction calls reached 23.24, 19.00 and 23.69 ms respectively. Sprite
and label construction returned in all 17,920 and 11,290 observed calls.
Their individual maxima were 0.31 and 0.15 ms. These are instrumented
inclusive timings. Incomplete calls have no measured duration. Native
bridge time is included in callers and was not isolated.

The only production change is `mods/pixel-mine/world-motion-2d.js`.
Workplace ranking computes each available anchor's distance once and
preserves stable sorting and the first four attempts. Workplace route
validation tries the bounded main-island sampler first. A successful
main-island check verifies the endpoints and uses the same fine sampling
as expanded validation. Every inconclusive segment still goes through
expanded validation. The accepted label file is byte-identical.

There is no planning cache or lifecycle relocation. The 32-agent
deterministic Node replay made 128 route attempts during both initial and
dirty planning, and zero on unchanged input. Initial median changed from
5.845 to 5.626 ms and dirty median from 5.930 to 5.651 ms. Unchanged
planning was about 0.001 ms in both versions. This fixture uses a fixed
seed and measures only the planning callback. Its timings do not predict
native performance. The two differential tests compare ordered actors,
routes, reservations and statistics with the approved implementation
during status and Space changes, pickup, swimming, ferry transitions and
an injected exception. The exception test does not emulate QuickJS's deadline.

Native evidence and qualification are recorded below.

| 32-agent mixed diagnostic | Baseline | Candidate |
|---|---:|---:|
| Render entered / returned | 639 / 636 | 614 / 612 |
| Returned Render P95 | 26.24 ms | 26.30 ms |
| Maximum returned Render | 43.55 ms | 49.15 ms |
| Sync entered / returned | 572 / 569 | 550 / 550 |
| Workplace planning entered / returned | 954 / 951 | 915 / 915 |
| Stage construction entered / returned | 569 / 569 | 550 / 548 |

The candidate's retained incomplete stacks reach stage construction, one
inside sprite construction. Its longest returned sync was 47.76 ms.
World motion, actor layout and bridge calls share the 50 ms budget. The
interrupted stack identifies where execution stopped. It does not assign
the entire elapsed budget to the operation at the top of the stack.
The fresh traces used the same workload setup but different native
visibility. The candidate profile observed background execution.
Planning maxima cannot be compared as a matched per-call workload because
the candidate profile observed no expensive completed planning calls.

| Native acceptance cohort | Trials | Result |
|---|---:|---|
| RC.5 published control | Prior evidence | Persistent 32-agent fallback |
| Approved 24B.2 candidate, mixed 32-agent transition | 1 fresh diagnostic plus prior evidence | Three interrupted Render calls in the fresh diagnostic |
| 24B.2.1, mixed 32-agent transition | 3 fresh uninstrumented trials | Startup fallback in all three. Each final capture shows World with 32 actors after 60 seconds of sampling. Foreground qualification failed. |
| 24B.2.1, mixed 32-agent transition | 1 fresh diagnostic | Two incomplete Render calls |
| Remaining initialization/remount, 16/20/24/28, and population and layout contrasts | Incomplete | Stopped the endurance matrix after repeated startup failure to prioritize the matched trace and drag probe |

The accepted label algorithm remains in use. A label-equivalence pass
does not establish native no-interruption acceptance. The 30 ms P95 target
was met in the returned diagnostic calls, while the 45 ms preference and
the required interruption gate failed.

The corrected drag probe targets the center of the 31 px sprite at 50%
camera zoom and samples the pickup phase immediately after mouse-down.
The candidate focused the exact pane on a click. The drag probe still
reported Idle after mouse-down and after movement. It never reached
Pressed or Held. This narrows the observed failure to the press or its
eligibility/dispatch path. The probe cannot distinguish label hit testing
from Windows posted-event behavior or an observation timing issue.
Native Space switching preserved current-Space scope. Physical drag
verification is pending.

Validation passed 542 Node tests, four detector tests, 20 benchmark tests,
55 syntax checks, eight strict character validations and three mod checks
each against source and the extracted archive. The official double build
and extraction checks passed. All 114 artwork PNGs, 16 themes and five
periodic timer sites match the approved inventory.

Candidate archive is at
`scratch/phase24b21/package/pixel-mine-24b21.zip` with 203 files and
17,586,297 bytes. SHA-256 is
`30FBCD6283196ED5932DA12A36EBB846269A6B66A30B86C6609D9F03DADDAB76`.
The local owner bundle is `scratch/phase24b21/Task-24B21-owner-review.zip`.
The published runtime, prior benchmark evidence and personal installation
were preserved.

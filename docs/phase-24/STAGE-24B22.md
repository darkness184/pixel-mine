# Task 24B.2.2 — World stage construction

**Incomplete.** The candidate removes a redundant GPUI div from a plain
World portrait. Gates B and C depend on Gate A, which still records startup
fallbacks. The accepted label solver remains in use.

The starting branch was feat/performance-baseline at d920392. The approved
24B.2.1 archive hash matched the supplied SHA-256. Prior evidence is preserved.

## Implementation and alternatives

The only new production change is in mods/pixel-mine/scene.js. Plain,
undecorated World portraits already contain a relative, fixed-size atlas clip
with flex shrinking disabled. Returning that clip directly removes the outer
div plus its styling and child attachment calls. Each affected portrait goes
from three constructed nodes to two. Actor hit targets, accessibility and
pointer handlers remain on the existing outer actor tile. Decorated portraits,
celebration auras, Cards and the original atlas geometry retain their existing
paths. An element recorder compares the exact atlas subtree and checks that
greeting decoration remains attached to its separate wrapper.

The existing World stage filters projected actors by camera visibility before
building sprites, occlusion passes and labels. Further culling would need
evidence that partial visibility, glow and warning behavior remain equivalent.
The trace does not isolate duplicated frame metadata as a substantial CPU
cost. A cache would add invalidation and lookup work without that evidence.
GPUI node reuse was not verified, so every displayed frame builds fresh nodes.

Retain the previous workplace change. The equivalent route/state tests pass,
including retried planning and actor lifecycle transitions. The 32-agent Node
replay repeated the modest planning improvement. Initial median went from
6.055 to 5.826 ms and dirty median from 6.143 to 5.815 ms. The change is local
and requires no persistent state. This also keeps the native stage comparison
against d920392 isolated to one production delta.

## Native construction and startup

Both matched diagnostic runs use Desktop 0.1.20, core CLI 0.1.23 and 150%
DPI. All sampled foreground fractions were 1.0. The profile spans startup,
warm-up and a four-second sample, with Cards entries included in Mine.render.
Timing wrappers add clocks, bounded arrays and breadcrumbs. Their overhead
was not separately calibrated. These timings describe returned JS calls and
include bridge calls made by each operation. They cannot supply exclusive
bridge, native layout or GPU timings. The review ZIP contains raw captures
and uninstrumented startup trials.

| Native diagnostic | Baseline entries / returns / P95 ms | Candidate entries / returns / P95 ms |
|---|---:|---:|
| Mine.render | 424 / 421 / 26.258 | 428 / 425 / 25.387 |
| WorldMotion2D.planWorkplaces | 566 / 563 / 0.012 | 577 / 574 / 0.012 |
| WorldStageController.projected | 346 / 346 / 0.176 | 357 / 357 / 0.187 |
| worldStageScene | 346 / 346 / 17.254 | 357 / 357 / 17.026 |
| stageActorSprite | 10752 / 10752 / 0.059 | 11136 / 11136 / 0.058 |
| stageActorVisibilityPass | 1344 / 1344 / 0.032 | 696 / 696 / 0.029 |
| layoutStageLabels | 346 / 346 / 10.658 | 357 / 357 / 10.841 |
| stageActorLabel | 8019 / 8019 / 0.047 | 7592 / 7592 / 0.058 |

The profile called the main sprite builder about 31 times per completed
stage call in either run. Occlusion visibility passes and label counts vary
because agents move and have different native identities between sessions.
The candidate pays one fewer wrapper allocation per plain World portrait.
Mean returned sprite construction was about 0.044 vs 0.040 ms across
the diagnostic calls. Total stage P95 fell from 17.25 to 17.03 ms. The
construction gain is small relative to the Render budget. Label placement
was the largest individually timed stage child at about 9.6?9.8 ms per
stage call. The unmatched stage time also includes the aura, particles,
background, decorations and other bridge activity. Those components were
not independently timed, so no individual savings are attributed to them.

All three fresh uninstrumented Cards-to-World starts showed a native fallback
and later displayed all 32 actors. All three World layout remounts showed
World in the captured phases with 32 actors. The initialization harness
remounts the layout with existing disposable sessions, so cold application
startup remains unverified. All six sampling windows observed OS foreground.
Gate A failed on transitions. The candidate diagnostic recorded three
incomplete Render calls, all in workplace planning before stage construction,
as did the matched d920392 trace. This is new evidence that the startup cost
can recur outside stage construction. The trace identifies the interrupted
operation, with no exact duration for failed calls. Gates B and C were held
per the staged test plan.

The final native frame had an exact reference match for 20 labels. The
recovered visibility comparison shows the same kinds of sprites and warnings
on the same stage. Actor motion differs between sessions, so these captures
do not establish pixel-identical composition.


Physical drag is pending. The previous matched posted-event probes and exact
click navigation evidence remain the interaction reference. The stage
optimization leaves the production gesture handlers and actor hit tile intact.

Validation passed 543 Node tests, four detector tests, 20 benchmark tests,
55 production syntax checks, eight strict character checks and six native mod
checks across source and extracted package. Deterministic packaging, extraction
and privacy checks passed. Artwork, themes and the five timer sites match the
baseline.

The official candidate archive is at
`scratch/phase24b22/package/pixel-mine-24b22.zip` (203 files, 17,586,412 bytes).
SHA-256 is
`633760F42B247B40050FCDC5D16928DF4F16D37B476C5F6C6E8F29BA4E1150FA`.
The verified review bundle is `scratch/phase24b22/Task-24B22-owner-review.zip`.

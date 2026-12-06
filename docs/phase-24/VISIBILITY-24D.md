# Task 24D — Visibility-aware resource investigation

Baseline b2f3fbd, with the checksum-verified Task 24C archive. The diagnostic
runs the approved runtime in isolated profiles. The probe adds counters
only to disposable copies and observes OS state externally.

## Capability audit

| Signal or lifecycle | Verification and interpretation |
|---|---|
| Mounted view | Mine.init creates the view-specific state and timers. Mine.close cancels the animation, crew, quota and clock handles and releases view resources. A remount is a lifecycle change, not a hidden-state event. |
| Cards / World | The viewMode property is explicit. Rendering branches before constructing the other view. The accepted 24C preparation change already skips unused World model-label work. |
| Window focus | The installed-matching 0.1.20 window API exposes is_window_active. Its documented meaning is platform focus. It cannot say whether the window remains visible. Existing behavior is unchanged. |
| Minimize / hide | Herdr exposes minimize_window as a mutation. No script getter for minimized, hidden or occluded state, or lifecycle notification for those transitions, was found in the shipped Window API. Geometry, maximized state and fullscreen state do not imply visibility. |
| Explicit sidebar visibility | No documented live visibility flag or ordered visibility callback for a mounted sidebar was found. Layout geometry and a stored layout tree do not prove that a mounted surface is currently presented. |
| Native platform | The vendored Windows GPUI platform has WindowVisibility and on_visibility_change plumbing. That does not make it a supported Herdr mod API. The probe uses IsIconic and IsWindowVisible outside the app. IsWindowVisible reports the OS style, not occlusion. |

Two options were considered. Using the existing unmount boundary would
duplicate cleanup that already occurs. Suppressing requests during native
hide or minimize would require a reliable signal and a restoration edge
available in the script. The evidence does not support implementing either
change. Preserve production and continue toward final stability review.

## Native inventory and restoration

The instrumented approved archive ran on Desktop 0.1.20/core 0.1.23 at
150% DPI. Three one-agent trials and one trial each at eight and sixteen
covered Cards and World. Each isolated profile went through shown,
minimized and hidden OS states. The 30 observed windows are a resource
inventory of one unchanged implementation. There is no before/after
optimization cohort. OS foreground ownership varied and is recorded per
sample. Window-visible style does not prove that an unfocused window is
uncovered. The first one-agent minimize interval is 16 seconds per view.
Other invisible-state intervals are five seconds.

Values are medians within the listed cohort, using desktop process CPU.
Per-trial counts and external foreground samples are in the review bundle.

| Population / view | OS state | Notify/s | Returned Render/s | CPU % of one core | Private / working-set MiB |
|---|---|---:|---:|---:|---:|
| 1 / cards | visible | 4.00 | 4.25 | 5.86 | 174.23 / 163.68 |
| 1 / cards | minimized | 5.00 | 0.00 | 0.62 | 155.07 / 150.16 |
| 1 / cards | hidden | 4.00 | 0.00 | 0.31 | 153.43 / 148.91 |
| 1 / world | visible | 4.00 | 4.00 | 5.47 | 209.25 / 178.86 |
| 1 / world | minimized | 5.00 | 0.00 | 2.25 | 182.04 / 151.48 |
| 1 / world | hidden | 4.00 | 0.00 | 0.62 | 181.68 / 151.45 |
| 8 / cards | visible | 4.00 | 4.25 | 8.59 | 196.24 / 181.31 |
| 8 / cards | minimized | 5.40 | 0.00 | 9.37 | 187.35 / 172.73 |
| 8 / cards | hidden | 4.20 | 0.00 | 0.62 | 186.03 / 171.31 |
| 8 / world | visible | 4.50 | 4.50 | 5.08 | 252.62 / 206.96 |
| 8 / world | minimized | 5.40 | 0.00 | 1.87 | 226.12 / 180.86 |
| 8 / world | hidden | 4.00 | 0.00 | 0.94 | 224.34 / 179.08 |
| 16 / cards | visible | 7.00 | 7.25 | 9.76 | 221.89 / 191.50 |
| 16 / cards | minimized | 9.40 | 0.00 | 1.87 | 206.70 / 176.71 |
| 16 / cards | hidden | 7.40 | 0.00 | 1.25 | 205.49 / 175.47 |
| 16 / world | visible | 7.25 | 7.00 | 12.89 | 268.20 / 210.13 |
| 16 / world | minimized | 6.00 | 0.00 | 3.44 | 245.67 / 187.83 |
| 16 / world | hidden | 5.20 | 0.00 | 1.87 | 245.65 / 187.80 |

No Render returned during any minimized or hidden sampling window.
No portrait, atlas, World stage or aura construction was counted in
those windows. Some hidden windows contain unmatched Render entries
without a completion or native error. These are tracked separately
and are not classified as confirmed deadline interruptions. Native
restoration captures showed Cards/World as expected. The latency in
the JSON is the first observed JavaScript Render return after a
Windows restoration command, rather than presented frame latency.
A skipped layout or paint phase is not directly measured.

Mine still issued redraw requests and animation timer callbacks
while hidden or minimized. Crew and Pomodoro callbacks continued
near their two-per-second cadence. The quota timer fired in sampled
intervals that crossed its 15-second schedule. This records polling
scheduler execution, with no provider network call in the disposable
fixture. Baseline CPU typically fell during invisible windows because
the host had already stopped constructing frames. The remaining
invalidation requests cannot safely be gated by focus, and suppressing
them would not necessarily save a corresponding number of native
frames.

Each minimized run starts a disposable Focus session with a three-second
duration using the normal clock start action. All ten sessions recorded
one ore increment and a ready Short break before restoration. Clock
callbacks continued while no Render completed. The restored footer
showed the current phase. The 16-second cases include time after
completion, with no second increment. This tests the real scheduled
callback with an accelerated fixture, not elapsed time on an owner session.

The supplemental native fixture used a scoped Win32 event to wake the
same disposable terminal process while the window was minimized. It
reported Blocked through the existing native OSC status path after
starting in Working. The terminal, pane and Space identities matched
after restoration and layout remount. The clock remained on Short break
with exactly one ore, and host errors were empty. This exercises status
and clock persistence through actual native transitions without touching
a personal terminal.

Across the main matrix, the first observed script Render return after
restoration was 2?16 ms. Five hidden-state Render entries had no
matching return inside their sampling window. The visible baseline
windows all had matching entries and returns. These counters make no
claim about a continuously visible secondary monitor or presented FPS.

The full physical gesture, minimized World simulation continuity and
ferry/interaction lifecycle under invisibility were not separately
qualified. No scheduling or movement change is proposed. No candidate
or new runtime archive is needed. Keep the approved 24C package.

The optional upstream issue draft requests a supported window/surface
visibility observer with an ordered restoration edge. The vendored
GPUI Window already defines visibility and observe_window_visibility.
The Windows implementation distinguishes shown vs minimized and hidden,
and treats coverage by other windows conservatively. A script-facing
adapter should preserve those semantics and report unknown where needed.

Fresh validation passed 545 Node tests, four detector tests, 20 benchmark
tests, 55 syntax checks, eight strict character validations and six native
mod checks. Deterministic public packaging and privacy checks passed.
The 203-file rebuild matches
85DD04C45710FE139AF3B6BD16F3DC8E70DC73B55A6318479BB7228728769474.
All 114 PNGs, sixteen themes and five production timer sites remain
unchanged. Prior benchmark evidence and published assets are preserved.

The owner-review ZIP is scratch/phase24d/Task-24D-owner-review.zip.
The upstream request remains an [unsubmitted draft](../upstream/herdr-visibility-lifecycle-draft.md).

**24D BLOCKED ? RELIABLE VISIBILITY CONTROL REQUIRES HOST SUPPORT**

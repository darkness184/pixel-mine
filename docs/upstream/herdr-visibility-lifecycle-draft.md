# Draft: Script-visible window and surface visibility

Herdr layout mods can query window focus and can request minimization, but
the 0.1.20 script Window API does not report reliable presentation visibility
or provide an ordered visibility-change callback. Focus can be absent while
the window is visible on a different monitor. A visible layout subtree can
also be mounted while its window is minimized or hidden.

Would Herdr expose a read-only, documented visibility state and lifecycle
notification to mods? An unknown value would give hosts room to report
platform limitations. A distinction between mounted presentation,
explicitly hidden layout surfaces, minimized windows and unfocused visible
windows would help mods avoid unnecessary redraw requests while preserving
agent status, clocks and simulation.

Could the notification identify the affected window or owning view and
arrive before the first eligible frame after restoration? That would let
mods request current-state presentation without replaying elapsed animation.
The vendored Windows GPUI platform has a visibility-change primitive,
which might be a useful starting point if its platform semantics fit.

In isolated 0.1.20 measurements, the OS exposed hidden/minimized states
and native frames could stop while mod timers continued requesting
updates. The mod cannot reliably identify those states with the public API.

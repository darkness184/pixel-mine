# Pixel Mine v0.1.0-rc.7: Native Agent Hierarchy

Release candidate. The accepted Phase 27 runtime adds native hierarchy and
optional terminal labels while preserving the existing World experience.

## New features

- Opt into Hierarchy per Space. It shows native launch parents and children
  alongside independent agents. Classic remains the default.
- Focus the exact live local pane or explicitly Peek at a live pane-less
  worker without creating another pane.
- Use optional display names and free-text role descriptions. The
  [terminal label guide](TERMINAL-LABELS.md) explains the supported keys.

## UI and UX

- Fresh layouts give Spaces the available height up to 360 logical px.
  The existing divider and height toggle let you reclaim room for Cards or
  World. Existing saved layout preferences remain valid.
- Clearer indentation, direct-child disclosures, focused rows and collapsed
  ancestor markers help distinguish focus from nesting. Count tooltips
  explain pane-bound and pane-less scopes without changing the totals.

## Reliability

- Hierarchy is cached outside Render and respects Space and machine
  scope. Native navigation revalidates the current target before dispatch.
  Stale or ambiguous targets are unavailable.
- Metadata is bounded, literal display text. Character assignments,
  provider information and native navigation continue to use their
  existing sources. No new timer or polling path was added.

## Installation

Use the published archive, matching checksum and manifest. The
[recipe](../RECIPE.md) describes collision-safe fresh installation,
a scoped upgrade from verified RC.6, and drift-aware rollback.
The upgrade preserves custom layouts and personal configuration.
Phase 27 native testing used Windows Desktop 0.1.21 and Core 0.1.23.
Minimum compatible versions and other host combinations remain unverified.

## Known limitations and deferred capabilities

- Declared parents remain deferred until native execution identity can be
  verified across recovery. Names and roles are descriptive. Native launch
  relationships come from Herdr. Remote hierarchy navigation stays disabled.
- Explicit saved tall fixed sizes can still require compacting at short
  viewport heights. Native minimum sizes remain in force.
- Dense World can still exceed the host Render budget. The 32-agent target
  remains unmet, with no hard cap. Card virtualization and visibility-aware
  rendering remain deferred. There are no new total CPU, RAM, GPU or FPS claims.
- Existing Windows transparency/blur guards, native terminal Ctrl-wheel
  limits, swimmer edge sensitivity, and coverage limits remain described
  in the [RC.6 notes](RELEASE-NOTES-v0.1.0-rc.6.md).

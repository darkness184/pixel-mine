# Pixel Mine v0.1.0-rc.6 — Performance Refinement & Stability

RC.6 is a prerelease focused on reducing specific rendering costs while preserving the World Experience.

## Improvements

- World label collision time fell **81.3–85.6%** on six measured failing fixtures. Placement matched the reference in differential tests.
- Workplace planning time fell by approximately **4%** in deterministic replay.
- Plain World portraits use two native nodes instead of three.
- Pickup promotion issues one fewer redundant redraw request. Disabled effects reconcile less often, and World skips unused model-label collection.
- Six isolated 30-minute runs covered 8-agent Cards, 8-agent World and 16-agent World against RC.5. Sampled rendering and terminal identities remained stable. Desktop CPU was approximately unchanged.

These are subsystem measurements. Total CPU and RAM reductions were not consistently demonstrated. GPU costs and presented FPS were not measured.

## Owner acceptance

Eight passed, one waived, zero failures. The owner confirmed Cards and World appearance, character click navigation, pickup and drag, working animations/aura/labels, Space and view switching, independent application and camera zoom, minimized Pomodoro completion with exactly one ore reward, and minimize/restore state preservation. The 30-minute foreground endurance requirement was waived. The recorded endurance trials were predominantly OS-background.

## Compatibility and installation

RC.6 was validated on Windows with Herdr Desktop **0.1.20** and herdr-core **0.1.23**. Minimum compatible versions and other host combinations remain unverified for RC.6. Use the official ZIP, manifest and checksum when published. Verify SHA-256 before extraction and follow [the installation recipe](../RECIPE.md). Preserve personal layouts, preferences, sessions and provider overrides during upgrades.

## Known limitations

- Dense World rendering can still exceed the host execution budget. The 32-agent stress target remains unachieved and there is no production population cap.
- Card virtualization was deferred after fast scrolling exposed blank portraits and raised interaction concerns. Visibility-aware rendering was deferred because reliable host visibility callbacks are unavailable.
- Continuous invisible swimming and ferry progression remain unverified.
- Windows desktop transparency and background blur retain the existing capability guard. Native terminal panes and unsupported host overlays remain outside Ctrl-wheel support. Native keyboard zoom remains available.
- Swimmer pickup at the extreme bottom edge can be unreliable. Legacy E2E-B2, E2E-B3 and E2E-C1 remain sensitive to timing, coordinates or stochastic behavior.
- Deterministic two-passenger ferry testing passed in RC.5. Natural simultaneous boarding in the personal runtime remains unobserved. The full automated nine-level 150% DPI zoom matrix remains outstanding.

See [RC.5 release notes](RELEASE-NOTES-v0.1.0-rc.5.md) for the prior desktop evidence and upstream limitations. Original software is MIT, adapted Spaces code retains Apache-2.0, and runtime visuals retain the separate Pixel Mine Artwork License.

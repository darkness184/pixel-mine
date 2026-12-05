# Task 24B.2 label collision optimization

**Goal:** Remove the verified label-search deadline failure with equivalent placement output.
**Architecture:** One production solver; frozen original module only in tests. Evaluate pass-local geometry reuse, then allocation/calculation removal; add an exact broad phase only if the measured smaller changes are insufficient. No cross-frame cache, Card virtualization or actor/effect changes.
**Stack:** Existing Node/Python/Win32/Pillow/native host tools, official deterministic packager. Branch remains feat/performance-baseline from approved fdb7c02.

- [x] Freeze original solver/source hash and failing 24B.1 inputs in test fixtures. Add seeded differential coverage for requested populations, modes, viewports, boundary/fractional/clustered cases and temporal previous-label state.
- [x] Measure original and A/B candidates on identical inputs, including operation/allocation-site counts separately from timings. Keep candidate variants outside production until selected; investigate differential failures before accepting speed.
- [x] Select the smallest measured algorithm meeting dense-case target; apply only world-ui-layout.js. Prove equivalent complete Map outputs and input immutability. Retain reference only under tests.
- [x] Build official public candidate, verify all assets/themes/timers and preserved regression suite. Adapt native tooling with fresh outputs/package paths, real per-trial captures and explicit eligibility; never overwrite 24A/24B.1 evidence.
- [x] Compare RC.5 control/candidate; test both paths at16/20/24/28/32, three fresh trials at24/28/32 and ≥60s per representative32 trial after warm-up. Include Idle/Working, clustered/distributed, zoom/mode combinations, Space switch and targeted pickup. Attribute native timings separately from presented FPS and record unstable configurations.
- [x] Fresh review, complete validation, sanitized reports/raw data/captures/owner ZIP, updated handoff/status and local checkpoint commit. No personal installation, host changes, push/publication or broader optimization.

All geometry/candidate order, collision/fallback decisions, warnings/identity/tooltips and positions must remain equivalent. If native interruption remains, report its actual remaining path rather than claiming acceptance.

**Outcome:** all authorized implementation, differential, benchmark, packaging, evidence and review work performed. Native acceptance is INCOMPLETE: startup and some warm Render interruptions remain. The next cumulative-render/planning optimization requires owner review and authorization. No personal installation or publication.

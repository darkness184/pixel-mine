# 22A handoff

Public RC.3 is a published prerelease (2026-12-01T13:02:34Z). git ls-remote origin returned annotated tag c79c65ded4e2a343cae4699f65edf611538cc578 peeling to 9b6141f4cd4595287925a4a33b27370c685c44cf, also local HEAD and public main at entry. gh release view confirmed non-draft. These checks supersede the older pending-publication wording in the Phase 21 status notes.

Created feat/hierarchical-agent-monitor from that clean commit. Discovery checkpoint is the commit introducing this file (git log -1 --diff-filter=A --format=%H -- docs/phase-22/HANDOFF.md). Changed files: this handoff, CAPABILITIES.md and PLAN.md only. Return to main to leave this checkpoint; no installation rollback required.

Verification: herdr-app --version returned 0.1.18. node --test tests/*.test.mjs passed 440/440. node --check passed for tracked production mod JS; herdr-app check passed for all three source mods. python scripts/validate-character.py --all passed. Compared SHA-256 of every tracked mod PNG against git show v0.1.0-rc.3:<path>: 92/92 identical. Sixteen tracked theme JSONs. Ignored scratch/22a contains the test log, per-file artwork.sha256 and local probe material. Existing recurring timer registrations: Spaces two (15 s and 250 ms); Pixel Mine three (500 ms clock, 500 ms crew, 15 s quota), plus one rescheduled animation timeout. Effects zero. Counts are call sites, not active instance counts.

Isolation lesson: HERDR_APP_HOME separates window preferences but can attach to the existing core. Used a unique Windows named pipe via HC_SOCKET, separate XDG directories and app home; verified empty Spaces before synthetic navigation. Used two test Spaces reporting the same demo app. Queried agents()/panes() in an isolated mod and verified active Space and focused pane through native CLI. No pointer or remote-machine acceptance claimed. See CAPABILITIES.md for observed stale status and remote gating.

Next decision: approve 22B's read-only local projection with remote navigation gated on independent verification. No production implementation in 22A.

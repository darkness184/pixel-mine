# Phase 22 plan for owner review

| Requirement | Proposed checkpoint | Acceptance test |
|---|---|---|
| R01 global hierarchy | 22B projection, then Spaces integration | Two Spaces and nested worktree; same provider in both; no duplicate pane |
| R02 local Cards/World | Integration | Expanding inactive Space leaves current crew, selection and camera unchanged |
| R03 two-line rows | Tree UI | Narrow/wide and scroll; long names and missing metadata |
| R04 static character | Projection and row UI | Match saved pick/custom name with Cards; no shared writes when absent |
| R05 actual status counts | Projection | Mixed status, stale reports, Done/Unknown, offline; collapsed text labels |
| R06 direct navigation | Native integration | Inactive Space target, disappearing pane, remote ambiguity; preserve focus on failed lookup |
| R07 per-Space sort | Projection/preferences | Native ordinal and stable attention ties, no change to host agent order |
| R08 manual expansion | Tree interaction | Status and focus events never expand; material picker and drag remain independent |
| R09 persistence | Preferences | Reload/restart, same-name Spaces, machine-qualified IDs, new Space defaults |
| R10 adaptive metadata | Projection | Explicit app/program fallback; omit absent fields; no private provider reads |

Owner review precedes implementation. Reserve isolated native integration, personal install and publication for their respective gates.

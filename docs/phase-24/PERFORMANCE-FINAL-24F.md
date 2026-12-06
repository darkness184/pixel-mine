# Task 24F — Final performance assessment and RC.6 readiness

Frozen production checkpoint b2f3fbd differs from published RC.5 da378aeceac07a8ff7537a89dfa9b532bfcdd19a in exactly these four runtime files under mods/pixel-mine. The accepted changes and their targeted tests are present. The rejected lifecycle, Card virtualization and visibility prototypes are absent.

| Runtime file | Measured subsystem improvement |
| --- | --- |
| world-ui-layout.js | Native label solver median improved 81.3–85.6% across six failing-input replays. Placement matched 206 fixtures and HUD matched 500 cases. |
| world-motion-2d.js | 32-agent controller replay initial planning median 6.055 → 5.826 ms and dirty planning 6.143 → 5.815 ms. The native planning change left total returned Render P95 effectively unchanged. |
| scene.js | Plain World portrait construction went from three native nodes to two. Mean returned sprite construction was about 0.044 → 0.040 ms. Total returned Render P95 moved 26.26 → 25.39 ms in the stage diagnostic while interruptions persisted. |
| main.js | One redundant request removed per pickup promotion in focused regression tests. Native eight-agent Cards disabled-effect reconciliation went from 40–48 to 19–25 calls per sample. Unused model records processed in eight-agent World went from 200–576 to zero. Cards still collects models for rendering. |

These results describe individual operations. See [labels](LABELS-24B2.md), [planning](PLANNING-24B21.md), [stage](STAGE-24B22.md) and [updates](UPDATES-24C.md).

| Workload | Median desktop CPU, % of one core RC.5 → candidate | Private memory change, MiB | Working-set change, MiB |
| --- | ---: | ---: | ---: |
| Cards, 8 | 4.54 → 4.64 | −0.05 → +0.27 | −1.17 → −0.10 |
| World, 8 | 4.96 → 4.99 | +1.89 → +1.96 | +1.18 → +0.60 |
| World, 16 | 5.94 → 5.90 | +0.18 → −0.85 | −0.73 → −1.94 |

Endurance CPU was approximately unchanged. Six isolated 30-minute runs were predominantly OS-background at 150% DPI. Across 180 intervals, all counted Render entries paired with returns, with no sampled fallback, identity mismatch, or missed status update. Memory trends show no evidence of unbounded growth in the measured interval. Separate tests observed exactly one Pomodoro reward per build while minimized and verified persistence through restoration and remount. See [endurance methodology and findings](ENDURANCE-24E.md).

## Limitations and readiness

Ready for an authorized personal installation and physical acceptance. Dense World can still exceed the native execution budget, and the 32-agent stress target remains unachieved. The threshold depends on workload and there is no production population cap. Rapid scrolling could expose blank portraits in the rejected Card prototype. The host script API provides no reliable hidden or minimized visibility callbacks. Sustained foreground rendering, physical click-and-drag and continuous invisible swimming and ferry progression remain unverified. Presented FPS and GPU costs remain unmeasured. The evidence does not establish an overall speedup, consistently lower CPU, or lower RAM.

Existing RC.5 upstream constraints remain. Windows transparency and blur were unavailable on the tested RC.5 host, and native terminal panes and unsupported host overlays lack Ctrl-wheel zoom. Keyboard zoom and Ctrl-wheel on supported Pixel Mine surfaces remain available. Swimmer pickup near the bottom edge and legacy coordinate/timing-sensitive E2E limitations remain documented. [RC.5 release notes](../RELEASE-NOTES-v0.1.0-rc.5.md).

## Personal installation preflight

Desktop 0.1.20 and core CLI 0.1.23 were observed. All four replacement targets match the published RC.5 bytes on disk. The provider build override remains false. Six personal theme JSON files differ only in formatting. The installed layout differs in theme selection and pane sizes. These recognized personal differences are outside the patch.

The local patch at scratch/phase24f/personal-patch contains the exact baseline and candidate hashes, verified payloads, ordered instructions and a rollback script. The order is world-ui-layout.js, world-motion-2d.js, scene.js, then main.js. Rollback passed disposable mixed-state, drift refusal and repeat-run checks. Personal Herdr was inspected read-only.

## Task 24G physical checklist

- Inspect Cards and World during normal foreground use with your usual agents.
- Click distinct characters and verify exact terminal focus. Pick up and drag a character, release it on land, then verify Escape cancellation.
- Switch Spaces in Cards and World and check current-Space identity and status.
- Zoom the application and the World camera independently. Check Working animations and Aura.
- Minimize across a normal Pomodoro completion and restore. Verify one ore reward and the next phase. Observe normal daily-use stability.

## Validation and draft release highlights

Fresh gates passed 545 Node tests, four detector tests, 20 benchmark tests, 55 production JS syntax checks, eight strict character validations and six source/extracted native mod checks. Checks verified 114 artwork digests, sixteen themes, five timer sites, panorama, prior evidence, marketing, public provider scope and the unchanged published RC.5 tag and archive. Strict public packaging produced identical double builds, verified clean extraction and matched the approved 24C archive byte for byte. The candidate contains 203 files and 17,586,539 bytes. SHA-256 `85DD04C45710FE139AF3B6BD16F3DC8E70DC73B55A6318479BB7228728769474`.

Draft RC.6 highlights

- World label placement does less collision work while preserving ordering, warnings and placement.
- Plain World sprites use fewer native nodes and workplace assignment avoids repeated calculations.
- Pixel Mine avoids a redundant pickup redraw and unused presentation work for disabled effects and World model labels.
- Background endurance and minimized Pomodoro restoration passed within the tested conditions. Dense-World stress limitations remain.

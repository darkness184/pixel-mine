# Phase 27 handoff

## Milestone 27B — Native Agent Hierarchy closed

Tasks 27A through 27B.6 are implementation-complete. The owner accepted the
installed UX candidate, `ed6caea3fa50ab8c639db718d760de52214d837d`, on
`feat/native-agent-hierarchy`. The published RC.6 baseline remains
`9d4d6af77e62e8a92e1e228e91d791159e297fba`.

| Task | Record |
|---|---|
| 27A | `051042c` added a read-only native launch hierarchy projection with Space and machine isolation. |
| 27B | `f642da1` integrated the per-Space opt-in, expand/collapse, exact local pane focus, and explicit pane-less Peek. |
| 27B.1 | `1b338af` clarified controls and connectors and added a hierarchy count with a pane-bound/pane-less breakdown. An isolated fixture reached 12 agents. |
| 27B.2 | Installed the 27B.1 candidate with a verified three-file patch and disposable rollback test. |
| 27B.3 | Ten isolated native checks passed on Desktop 0.1.20 / Core 0.1.23, with posted Windows input and native runtime observations. |
| 27B.4 | Owner visually accepted the hierarchy and accepted the remaining six checks as PASS with limited confidence in some manual observations. The final live inventory did not independently corroborate the manual child-removal check. The isolated profile, Core and all disposable workers were cleaned up. Personal runtime snapshots matched. |
| 27B.5 | `ed6caea` implemented the adaptive Spaces default, 12 px hierarchy indentation, native identity subtitles, distinct focus indicators and count-scope tooltips. |
| 27B.6 | Applied the accepted candidate through native file watching on Desktop 0.1.21 / Core 0.1.23. The personal layout file was preserved. The sole native layout-state adjustment changed Spaces from fixed 360 px to the adaptive span. |

Pixel Mine is a generic, runner-agnostic Herdr layout. The hierarchy uses
genuine native terminal launch-parent links. It embeds no private workflow,
predefined role taxonomy, or orchestration engine. Classic remains the
default for unconfigured Spaces.

### Validation and limits

27B.5 passed 556 Node tests, 20 benchmark tests, four detector tests, 56 JS
syntax checks, eight strict character validations, six source/extracted mod
checks and deterministic public packaging. The 205-entry development ZIP
has SHA-256 `F55A3AF167101EC4DB14AF5EA0BA1C3FFB0744D9F55881B7BE9122FA53B91B4E`.
All 114 runtime PNGs, sixteen themes and five production timer sites were
preserved. The native matrix covered 350, 395, 450 and 600 logical px in
Classic and Hierarchy, Cards and World. The adaptive default matched the
native divider's lower stop at normal and short test heights.

27B.6 verified the three installed hashes, both affected mods on private
copies of the installed bytes, and zero live host errors. The two personal
Spaces, six live sessions, pane identities, focus, zoom, personal provider
configuration and checked preferences were preserved. The screenshot showed
Cards rendering and World and Pomodoro controls available. The personal
runtime had no live launch-parent links during installation. Nested
appearance, pane-less Peek and collapsed-ancestor styling therefore rely on
the isolated evidence rather than a live personal branch observation.
Remote actions remain disabled and heights below the combined native
minimums were untested. These are verification limits, with no confirmed
defect and no additional acceptance task.

### Installation and rollback record

| Replaced file | Installed SHA-256 |
|---|---|
| `mods/pixel-mine-spaces/presentation.js` | `52C912EA6894A0BCFEF11D7F59076C72852ED56CD45CE0B87328C0AA71282A06` |
| `mods/pixel-mine-spaces/main.js` | `14A6F87A426293742795F987085F62F46BDB035BFD9CD08850F4231F4B4433B1` |
| `mods/pixel-mine/main.js` | `6D8A6ADBDFD45DF113041A1952A3E9652F6B993787BD24DE53E808829CB612FC` |

The private backup at `$HOME/pixel-mine-backups/27b6-20261209-013337`
contains the originals, checksum manifest, before/after snapshots and
screenshots. File restoration passed a disposable test. Rollback validates
baseline/candidate hashes, refuses later Spaces-size drift, and restores
only the three files and prior Spaces size through native layout resize.

```powershell
python "$HOME/pixel-mine-backups/27b6-20261209-013337/Rollback.py" "$HOME/.config/herdr-app"
```

Local reports and captures remain in ignored scratch under
`phase26d`, `phase27a`, `phase27b` through `phase27b6`. Personal captures
and backups remain private.

## Task 27C closed: Optional terminal labels

26B demonstrated native label round trips. In 27C.1, an isolated kept
terminal retained its address, creation timestamp and labels across a Core
restart while its process changed. 27C.2 implemented the approved display-only
subset. Opted-in Hierarchy rows support optional native display aliases and
free-text roles. The text is bounded and parsed outside Render. Character
assignments stay primary where present, role text stays in tooltips, and
native launch links, focus and Peek keep their existing semantics.

The owner accepted 27C.3. Installed implementation is
`85d573981fbae3959cbb086e8dd43e7fbf7f6a60` and the public-facing
[terminal label guide](../TERMINAL-LABELS.md) is documented at `29535b8`.
The two-file install used native file-watching reload on Windows Desktop
0.1.21 / Core 0.1.23. The two personal Spaces, six sessions, panes, focus,
zoom, adaptive Spaces size and checked preferences matched before and
after. No personal labels were written.

| Replaced personal file | Installed SHA-256 |
|---|---|
| `mods/pixel-mine-spaces/presentation.js` | `577D4730491B5EC0350735C949955D5D4402A6C7C95D93A75DC96CF32C59CBB1` |
| `mods/pixel-mine-spaces/main.js` | `15AD19D31BDE9DD62CFFD538A9213C1DD517F28E34A6FB09952672D203FC4598` |

The verified private backup is `$HOME/pixel-mine-backups/27c3-20261209-070638`.
Rollback passed on a disposable copy and checks both target hashes for
drift before replacing either file. Restore 27C.3 to the 27B.6 baseline
with this command. Use the earlier rollback record only for a separate
27B.6 rollback after 27C.3 has been restored.

```powershell
python "$HOME/pixel-mine-backups/27c3-20261209-070638/Rollback.py" "$HOME/.config/herdr-app"
```

27C.2 passed 559 Node tests, syntax checks on the modified modules, source
and extracted Spaces mod checks, and deterministic public packaging.
The 205-entry development ZIP SHA-256 is
`D509656659734269ED4DD20BDAD9798D7FAAFE086397FD2959993990EA86BCF7`.
The personal app reported zero errors after reload, and native mod
validation passed on a private copy. Isolated evidence covered label
updates and removal, malformed text, Unicode, exact focus, and Peek
without adding a pane. Classic, Cards, World and Pomodoro availability were
smoke-checked. New label rendering and Peek were not physically verified
against personal sessions because there were no live launch-parent
links and no personal labels were added. Pomodoro completion was outside
that smoke test. The 27B acceptance record remains intact. Local native
evidence and captures are retained under ignored `scratch/phase27c1`,
`scratch/phase27c2` and `scratch/phase27c3`.

**Deferred:** declared parent relationships require reliable native
execution identity at first observation and after recovery or reconnect.
Persistent labels and terminal creation timestamps are inadequate for
that purpose. Remote navigation also remains disabled where exact target
behavior is unverified. Phase 27 is closed with these boundaries. No
private role, workflow or orchestration rules are part of the product.

## Project roadmap review

| Milestone | Outcome |
|---|---|
| RC.1 and RC.2 | Published base RPG Cards, Sakura Island World, Pomodoro, effects and Character Creator. Restored art, adaptive labels, card polish and theme-independent World landed in RC.2. |
| Phase 21 / RC.3 | Published Space materials and adaptive theme families with sixteen variants. |
| Phase 22 / RC.4 | Published the cross-Space agent monitor, local navigation, status and available model metadata. |
| Phase 23 / RC.5 | Published World interactions, personality settings, expanded island and ferry behavior, appearance controls and independent zoom. Release and marketing work is closed. |
| Phase 24 / RC.6 | Published measured reductions in label collisions, planning and portrait construction costs, plus update deduplication and endurance evidence. Overall desktop CPU was approximately unchanged. |
| Phase 25 | Completed history and privacy cleanup for the RC.6 publication. Existing refs and release artifacts were preserved. |
| Phases 26–27 | Completed native identity discovery, local hierarchy, adaptive Spaces sizing, and display-only terminal labels. Owner accepted installation. This branch has no published Phase 27 release. |

### Partial, deferred and planned work

- **Dense World and resource costs:** Dense Worlds can still exceed the native
  Render budget. The 32-agent target remains unmet, with no production cap.
  Card virtualization was deferred after fast scrolling exposed blank
  portraits. Visibility-aware rendering still lacks a reliable host signal.
  Invisible swimming and ferry progression, GPU costs and presented FPS are
  unverified. The RC.6 foreground endurance requirement was waived.
  See [RC.6 release notes](../RELEASE-NOTES-v0.1.0-rc.6.md).
- **Host and interaction limits:** Windows transparency and blur remain
  capability-guarded. Ctrl-wheel over native terminal panes, edge-of-viewport
  swimmer pickup, legacy end-to-end test sensitivity, and the incomplete
  full 150% DPI zoom matrix remain as previously documented. No additional
  Phase 27 defect has been confirmed.
- **Metadata:** Declared parent links and unverified remote focus stay
  deferred. A kept terminal can recover under the old address and labels.
  Wait for verifiable execution identity before revisiting declared links.
- **Existing roadmap considerations:** macOS/Linux native verification,
  community character showcase and declarative registration, and configurable
  local quota/terminal metadata controls remain considerations. No delivery
  milestone or implementation commitment is implied by the current roadmap.

### Documentation, installation and readiness

README, the install recipe, changelog, release notes, asset licenses and
character contribution material cover the published release. The terminal
label guide and this handoff cover the accepted Phase 27 development
candidate. Release preparation should align public wording and compatibility
claims with the next candidate, and check whether the label guide should
ship in the public archive. Do not silently present the local build as RC.6.

Gallery and the official checksum-backed archive are existing install
paths. Reviewed incremental replacement and native reload worked in the
personal profile. Upgrades still require careful protection of custom
layouts, preferences, provider configuration and active sessions.
Windows Desktop 0.1.21 / Core 0.1.23 has Phase 27 evidence. Other host
combinations and the minimum compatible versions remain unverified.

**Recommendation: D, begin release preparation.** Phase 27's accepted scope
has automated, isolated native and installation evidence. No open
Phase 27 defect presently justifies another implementation or acceptance
cycle. Continuing declared relationships would depend on a missing native
guarantee, and another optimization pass would need a measured target.
Keep the existing constraints visible and the runtime stable. Before
requesting publication approval, prepare a dedicated release checkpoint,
version and notes, verify the official deterministic archive and privacy
scope, and run the appropriate release CI and installation checks.
Reuse valid acceptance evidence. This closure does not set a version,
authorize publication, or modify the installed candidate.

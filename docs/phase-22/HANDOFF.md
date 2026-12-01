# 22A handoff

Public RC.3 is a published prerelease (2026-12-01T13:02:34Z). git ls-remote origin returned annotated tag c79c65ded4e2a343cae4699f65edf611538cc578 peeling to 9b6141f4cd4595287925a4a33b27370c685c44cf, also local HEAD and public main at entry. gh release view confirmed non-draft. These checks supersede the older pending-publication wording in the Phase 21 status notes.

Created feat/hierarchical-agent-monitor from that clean commit. Discovery checkpoint is the commit introducing this file (git log -1 --diff-filter=A --format=%H -- docs/phase-22/HANDOFF.md). Changed files: this handoff, CAPABILITIES.md and PLAN.md only. Return to main to leave this checkpoint; no installation rollback required.

Verification: herdr-app --version returned 0.1.18. node --test tests/*.test.mjs passed 440/440. node --check passed for tracked production mod JS; herdr-app check passed for all three source mods. python scripts/validate-character.py --all passed. Compared SHA-256 of every tracked mod PNG against git show v0.1.0-rc.3:<path>: 92/92 identical. Sixteen tracked theme JSONs. Ignored scratch/22a contains the test log, per-file artwork.sha256 and local probe material. Existing recurring timer registrations: Spaces two (15 s and 250 ms); Pixel Mine three (500 ms clock, 500 ms crew, 15 s quota), plus one rescheduled animation timeout. Effects zero. Counts are call sites, not active instance counts.

Isolation lesson: HERDR_APP_HOME separates window preferences but can attach to the existing core. Used a unique Windows named pipe via HC_SOCKET, separate XDG directories and app home; verified empty Spaces before synthetic navigation. Used two test Spaces reporting the same demo app. Queried agents()/panes() in an isolated mod and verified active Space and focused pane through native CLI. No pointer or remote-machine acceptance claimed. See CAPABILITIES.md for observed stale status and remote gating.

Next decision: approve 22B's read-only local projection with remote navigation gated on independent verification. No production implementation in 22A.

## 22B · Global agent registry

Entry was approved 22A commit d63f887362281595cfae0e1f07bc4efd68b579d7. Locate the exact 22B commit with git log -1 --diff-filter=A --format=%H -- mods/pixel-mine-spaces/agent-registry.js. This local source checkpoint has no installation or migration step. Checking out 22A restores the prior source.

**Consumption.** Spaces.render replaces its view-local agentRegistry Map from spaces(), agents(), panes(), terminals() and machines(). The material picker does not construct it. The existing ordered Spaces renderer shares the Space and pane reads. There are no registry listeners, timers, commands, persisted rows or shared writes. Cards and World still use their own current-Space crew. A future tree can retrieve a group with JSON.stringify([space.machine, space.id]); it should render the group's rows/counts from that same render and revalidate before any local navigation. Remote rows remain read-only.

**Actual contract.** Each group has spaceKey, spaceId, machine, availability (ready/loading/unavailable/unknown), rows and counts. Counts include working, blocked, error, idle, done and unknown; their sum equals rows.length. Rows carry agentKey (JSON tuple of machine and full native address), spaceKey, terminalId (full address), tabId, paneId, nativeOrder (source index), lifecycle (live), reportedStatus (recognized report or unknown), status (terminal error overrides the report), characterId, characterName and optional provider. Model and effort have no verified source and are omitted. The default unsaved character is Thunder, consistent with pickChibi. Actual provider app precedes an agent-specific native program key. No quota provider code is consulted.

Join each agent to its own Space/tab on its address's machine, exact pane/tab/terminal tuple and unique live core terminal. Preserve host order. Exclude shells, finished/missing terminals, unavailable machines and ambiguous membership; identical representations share a row. A disappearing Space disappears from the next snapshot. A missing machine gives its existing Space unknown availability and empty counts. An existing live terminal can retain a stale foreground OSC report. The registry cannot establish foreground liveness or successful completion. Remote prefix handling and disconnect behavior have synthetic coverage only.

**Host module boundary.** An isolated herdr-app check rejected a direct sibling-mod JS import as outside the application directory. Spaces therefore ships the read-only portions of the original roster/name modules locally. A regression compares both excerpts with their canonical sources; changes to either must update the reader. The copy contains no assignment, pruning or naming writers.

**Evidence.** An observer in the isolated 22A Windows named-pipe core ran the registry with native host data. Three ready local Spaces each contained a live terminal reporting demo. Two inactive Spaces reported working, the active Space reported blocked, and each resolved Thunder Kimono. This was an API probe. Synthetic tests separately exercise worktree membership, machine collisions, missing/offline data, duplicate records, changes between snapshots, ignored metadata, names, order, counts and scope isolation. Native remote behavior and pointer interaction remain untested.

**Files and checks.** Added mods/pixel-mine-spaces/{agent-registry,character-lookup}.js and tests/global-agent-registry.test.mjs. Updated Spaces main.js, scripts/package-release.py, tests/public-packaging.test.mjs and this handoff. node --test tests/*.test.mjs passed 445/445 including strict public packaging (166 entries). Production node --check, three source herdr-app checks, and python scripts/validate-character.py --all (eight characters) passed. SHA-256 matched RC.3 for all 92 tracked mod PNGs. Await owner review before 22C.

## 22C · Hierarchical Space tree

Entry: 84a8165623aa3c90cce32b25d9558304349835dc. The local 22C commit is the one introducing tests/hierarchical-space-tree.test.mjs (git log -1 --diff-filter=A --format=%H -- tests/hierarchical-space-tree.test.mjs). Changed that test, mods/pixel-mine-spaces/main.js and this handoff. Returning to 22B restores the previous UI without migrating settings.

Spaces.grouped consumes the registry once per render. Children are direct list items with native scroll indices. Machine headers and worktree grouping stay intact. The chevron and focused Space row's Right/Left keys modify a view-local Set keyed by registry spaceKey. Expansion survives status, selection and theme rerenders; remounting resets it. The narrow icon rail keeps native navigation and resumes the tree when widened. The existing panel-height cap and scroll owner remain in effect.

Agent rows are informational. agentRow is the 22D avatar integration point; the static initial currently occupies an 18px slot. Names and full metadata have tooltips. Nonzero W/I/B/E counters have status/count text equivalents. Counts use the same registry snapshot as children; absent/offline data produces no known-status counts. 22E can connect explicit preference persistence and validated navigation. No tree interaction writes character assignments or changes Cards/World scope. Expanded child construction scales with visible groups' member count; consider virtualization only after Phase 24 measurement.

Validation: node --test tests/*.test.mjs passed 447/447. Production node --check, three source herdr-app checks, eight character validations and 92 SHA-256 comparisons to published RC.3 passed. Synthetic handler tests exercise keyboard, pointer propagation callbacks, independent groups, update/rename/reorder, zero counts, read-only rows and metadata omission. The canonical read-only lookup guard remains active.

Native screenshots are under ignored scratch/22c: 01-collapsed.png, expanded-{350,395,450,600,680}.png, light.png, dense-scroll.png and material-picker.png. Isolated 0.1.18 window, dedicated named-pipe core, three disposable Spaces and thirteen OSC-reporting synthetic sessions. The short window captured 1578 by 1009 physical pixels at 150% scale (about 673 logical pixels high). Agent state, layout and rendering were native; the Error case specifically injected a synthetic terminal error into the QA copy's registry input. A QA-only harness invoked production expansion and material-picker methods and the native scroll handle. Native status returned no runtime errors during capture. Screenshots cover Sakura Dark and Light; other appearances inherit semantic tokens and were not individually visually inspected. Actual mouse click, drag, wheel and keyboard input remain for owner acceptance.

## 22D · Character identity and metadata

Entry ea6133818526d55b67f6010780426b128c1446fe. Find the local implementation commit with git log -1 --format=%H --grep="feat(spaces): render assigned character portraits". Return to 22C to roll back; there is no storage migration. Changed the Spaces agent-registry.js, character-lookup.js and main.js, the global-agent-registry and hierarchical-space-tree tests, and this handoff.

Herdr 0.1.18 rendered the eight-character roster's existing home-relative mods/pixel-mine/sprites/chibi/<id>/atlas.png path from Spaces. The native render clips the top-left idle cell to 26 logical pixels inside the existing 32px row. No sibling JS import, atlas duplication, file probing or frame scheduling. All eight paths and crop dimensions were checked in unit tests. monitorCharacter uses the existing savedPick and resolveCharacterName readers. Without a valid saved assignment it shows a neutral initial and the custom/native agent label. Per-Space case-insensitive duplicate names receive numbers in machine-qualified agent-key order; changing status or presentation order does not change the numbers. Group membership changes may renumber peers. The full display name and native terminal address are in the tooltip. Working, Idle, Blocked and Error counts have distinct symbols, semantic colors, accessible count labels and tooltips.

| Native reporter | Provider | Model | Effort |
|---|---|---|---|
| Codex | Reported app or recognized agent program | Valid explicit codex.model label on the joined live Codex terminal. Cards already accepts this key in syncAnimations. Labels are reported metadata; a retained label has no independent freshness timestamp. | No verified field |
| Claude Code, Pi, OpenCode and other reporters | Native agent app/program when available | No verified per-terminal source in the public registry | No verified field |
| Antigravity | Native identity if reported | Private integration stays gated; omitted | Omitted |

The monitor ignores CLI defaults, quota buckets, terminal contents and Cards' private current-view screen-model cache. Missing/finished/ambiguous terminal joins and unavailable machines retain the 22B exclusion rules. In an isolated core the native label command set a synthetic Codex reporter's label to fixture-model; the rendered row displayed it. This verifies transport and lookup, not the model used by a real vendor session.

**22C Card investigation.** Compared fresh isolated windows containing RC.3 from the published tag and the candidate with equivalent synthetic sessions, same 395px sidebar and Space switch. Both yielded blank portraits immediately; the RC.3 early frame reproduced the single loaded Thunder portrait. Later captures show all four portraits in both versions. This is a transient native capture/loading state. No Card module or portrait bytes differ from RC.3. Separately, 22C's QA hook injected Error only into the registry's terminal snapshot. The native reporter continued to report Idle to Cards. The matched comparison omitted that injection and Lavender reported Idle in both; the dedicated counter fixture reproduced the mismatch when injected. No Card fix required.

**Validation and evidence.** node --test tests/*.test.mjs: 451 passed. Production node --check and all three herdr-app check invocations passed. python scripts/validate-character.py --all passed eight characters with strict provenance defaults. SHA-256 matched all 92 RC.3 PNGs. Strict public package: 166 files, identical double-build and verified extraction; SHA-256 639F2D5ACAA520473C63CFA10FC857C2A29F1D69DD82F9A5E8D357E983D827A3. Native screenshots in scratch/22d include dark-350.png, light-350.png, native-label.png, rc3-395-early.png, rc3-395-settled.png and candidate-395-loaded.png. Independent named-pipe cores and app profiles, short windows, native rendering, synthetic sessions/assignments and API-driven expansion. No pointer or remote navigation acceptance claimed. 22E awaits authorization.

## 22E · Local navigation, sorting and durable tree preferences

Entry: b75c641efc09833be3e48d897b631849ca55f902. Identify the exact 22E checkpoint with git log -1 --format=%H --grep="feat(spaces): navigate local agents". Changed mods/pixel-mine-spaces/main.js, mods/pixel-mine-spaces/presentation.js, tests/hierarchical-space-tree.test.mjs and this handoff. No installation or data migration. Returning to 22D ignores the new preference keys.

**Navigation.** Both Enter and a single row click rebuild the read-only registry from current spaces(), agents(), panes(), terminals() and machines(), omitting character lookups on this action. Within the requested qualified Space, match agentKey, terminal address, pane and tab. Require ready local membership, a live core terminal and a unique native pane ID even across machines. Issue one run("pane.focus", {pane: row.paneId}). The native host activates the Space. There is no optimistic focus indicator. The existing Spaces update compares focused().space/pane/terminal with the latest requested target. A missing, ambiguous, failed or unconfirmed focus emits a native warning; no alternate focus action or session creation occurs. Remote rows remain informational. Disposable remote focus/disconnect testing was unavailable.

**Controls.** Agent mouse-down records the stable identity. Native click acceptance requires the same agent, Space and pane, then performs fresh membership validation. A status reorder between press and release cannot retarget the click to another agent. The sort button isolates pointer events from Space activation and drag, supports keyboard activation and describes its current mode. Each expanded Space starts with native ordering unless configured. Attention First sorts a copy by Error, Blocked, Working and Idle, followed by neutral statuses in source order. The storage and ordering paths never assign characters or change native terminal ordering. Focus handles for current tree controls are allocated/released on the existing update cadence; Herdr disallows creating handles during render.

**Storage.** shared/setShared key = pixel-mine.space-tree-preferences.v1. + JSON.stringify([machineOrNull, stableSpaceId]); value = {version:1, expanded:boolean, sort:"native"|"attention"}. One record per Space avoids rewriting other Spaces during independent updates. Missing or invalid fields default to collapsed/native. Explicit unsupported version records are preserved and an attempted edit reports a warning. Only explicit changes write; disconnect, appearance, membership and focus never prune or modify records. The existing material, panel-size and machine-fold preferences remain separate.

**Evidence.** Isolated Herdr 0.1.18 on Windows with a dedicated named-pipe core. Window-targeted OS mouse events exercised production mouse-down, mouse-up and click handlers for disclosure, sort, material picker and agent rows. Same-Space clicks selected two distinct Nimbus panes, and clicking an inactive Orchard's Nimbus row switched from Lantern Workshop to the exact expected pane. CLI status confirmed Space and focused pane. Enter changed the exact native pane after a QA-only hook focused the intended native row handle. An earlier Tab/Enter attempt did not establish full keyboard traversal. These are automated native input events; physical-device owner acceptance, keyboard traversal and physical drag remain for the integration review. The final profile copy was restored to production code after the keyboard probe.

Two independently expanded Spaces retained attention/native choices after rename, hot remount, layout.set reload and closing/relaunching the isolated desktop process over the same core. Core pane IDs survived. Creating a disposable tab and observing working/blocked/done left the stored preferences unchanged; Herdr exposed Done for the background agent's completion transition. No personal session was targeted. Synthetic tests additionally cover invalid/ambiguous targets, host failure, retargeted press, stable sorting, disabled remote rows, corrupt/future schemas, remount and write counts.

Native captures and the focus trace are under ignored scratch/22e: native-order.png, attention-first.png, cross-origin.png, cross-focused.png, navigation.json, remount.png, reloaded.png, restart.png, keyboard-result.png, dense-status.png and material-picker.png.

**Checks.** node --test tests/*.test.mjs passed 455/455. Production JS syntax checks, all three source herdr-app checks and strict-default character validation (eight) passed. All 92 runtime PNG SHA-256 values match RC.3. Strict public package verification passed (166 files, identical independent builds and extraction). ZIP SHA-256 B7C567AF1424B66C623D6360D2830AB97578EF0487ACF47B21BF2255C8B3036E. No personal upgrade, remote navigation or publication. Await owner authorization for 22F.

## 22F.1 · Isolated integration & acceptance (COMPLETE — Ready for Personal Installation Approval)

**Candidate runtime:** `d48d7e8b61e6d5812ffc39d150a84494a3957380` (zero production source changes; zero confirmed regressions).
**Strict public package:** `scratch/22f1/package/pixel-mine-v0.1.0-rc.4-candidate.zip` (`166` entries, SHA-256 `B7C567AF1424B66C623D6360D2830AB97578EF0487ACF47B21BF2255C8B3036E`, deterministic double-build & clean extraction verified; `PUBLIC_RELEASE_BUILD = true` in both source and archive; zero private/scratch/backup files).

**Final validation suite (fresh pass on final candidate):**
- `node --test tests/*.test.mjs`: **455 / 455 PASS** (`0` failed, `0` skipped)
- `node --check` across tracked `mods/**/*.js`: **44 / 44 PASS**
- `herdr-app check`: **6 / 6 PASS** (all 3 source mods + all 3 cleanly extracted package mods)
- `python scripts/validate-character.py --all`: **8 / 8 OK** (`0` errors, `0` warnings)
- Artwork integrity vs `v0.1.0-rc.3`: **92 / 92 PNG SHA-256 digests identical**
- Native theme variants: **16 / 16** verified in source and package
- Periodic timer registrations (`cx.timer.every`): unchanged (`pixel-mine`: 3, `pixel-mine-spaces`: 2, `pixel-mine-effects`: 0); zero new timers or dependencies.

**Isolated native verification & visual evidence (`scratch/22f1/`, ignored):**
All isolated runs executed the exact unpacked candidate in a disposable `HERDR_APP_HOME`, separate XDG dirs, and dedicated Windows named-pipe `HC_SOCKET` core with synthetic OSC sessions and `0` host runtime errors:
- **Consolidated 16-theme visual inspection (`all-16-themes-contact-sheet.png` + `{thunder,golden,amber,lavender,sakura,nao-star,luna-moon,prism-hanfu}-{dark,light}.png`):** All 16 Pixel Mine family/appearance variants visually inspected; crisp contrast on Space tree rows, portraits, status badges, Cards, and Pomodoro.
- **System appearance & built-in Herdr themes (`system-appearance.png`, `builtin-paper-light.png`, `builtin-graphite-dark.png`):** Theme Picker `System` control removes only `appearance` from `settings.json` (host-managed); representative built-in `paper` (light) and `graphite` (dark) themes render cleanly with zero host errors.
- **Packaged World View scope (`packaged-world-expanded.png`):** Active `Orchard` renders Sakura Island 2.5D with only its 4 current-Space workers at `65%` zoom while inactive `Lantern Workshop` is expanded in the Spaces tree.
- **Responsive sidebar widths (`widths-contact-sheet.png` + `width-{350,395,450,600,680}.png`):** Clean responsive layout in a short `1280×680` window across all five widths.
- **Packaged cross-Space navigation & unavailable target (`packaged-nav-before.png`, `packaged-nav-after.png`, `remaining-22f1-report.json`):** Direct navigation from `Orchard` to an inactive `Lantern Workshop` pane activated `Lantern Workshop` and focused the exact target pane (`herdr-app status`/`ls` verified). Targeting a missing/removed pane returned `"no such pane"`, preserved previously focused Space/pane, created `0` new tabs, and logged `0` host errors.
- **Material Picker `Random` & `Default / Initial` (`material-picker-random.png`, `material-picker-default.png`):** `Random` changed `Orchard` (`void` → `stardust`) and persisted; `Default / Initial` persisted `"default"` sentinel and rendered the initial badge without affecting `Lantern Workshop` (`spirit-bloom`).
- **Packaged rename, reorder & desktop restart (`packaged-restart-restored.png`):** Renamed `Lantern Workshop` → `Lantern Studio`, moved to index `0`, restarted isolated desktop over the same named-pipe core → both expanded Spaces restored exact `expanded: true` and `sort` (`attention` / `native`), `Observatory...` remained collapsed/native, `Orchard` stayed explicit `"default"` (not auto-reassigned), and `Lantern Studio` kept `spirit-bloom`.
- **Lightweight dense-list smoke check (`remaining-22f1-report.json`):** `16` synthetic agents (`33.1 ms` CLI status, `0` errors) and `32` synthetic agents (`43.8 ms` CLI status, `0` errors).

### 14-Check Acceptance Matrix (Gate A — Isolated Candidate)

| # | Acceptance Check | Verdict | Verification Method & Evidence |
|---:|---|---|---|
| 1 | Accessible Spaces' agents appear in the correct folder | **PASS** | Unit/fixture (`455/455`) + native API/render (`collapsed.png`, `packaged-world-expanded.png`, 3 Spaces / 13 sessions) |
| 2 | No duplicate or missing eligible agents; summaries agree with rows (incl. unknown) | **PASS** | Unit/fixture (`global-agent-registry.test.mjs`) + native render (`collapsed.png`, `native-order.png`); Error badge verified via synthetic injection in 22C/22D |
| 3 | Manual independent expansion/collapse without automatic opening | **PASS** | Unit/fixture + OS-generated input (`22E`/`held.png`) + native API (`packaged-restart-restored.png`) |
| 4 | Static avatars & custom names agree with Cards/World | **PASS** | Unit/fixture (`22D`) + packaged native renders (`native-order.png`, `packaged-world-expanded.png`, `all-16-themes-contact-sheet.png`) |
| 5 | Missing metadata omitted without fabricated values or assignment mutations | **PASS** | Unit/fixture (`global-agent-registry.test.mjs`, `hierarchical-space-tree.test.mjs`) + native renders (`demo`/`codex`/`claude` only; no fabricated model/effort) |
| 6 | Single-click cross-Space navigation focuses exact terminal; failure is safe | **PASS** *(isolated)* | OS-generated pointer (`22E`) + packaged native CLI/API (`packaged-nav-after.png`, `remaining-22f1-report.json` unavailable target preserved focus) |
| 7 | Native Order / Attention First work without moving native terminals | **PASS** | OS-generated input (`native-order.png`, `attention.png`, `held.png` held-pointer reorder safety) + unit tests |
| 8 | Preferences restore after restart, rename, reorder, reload, and theme changes | **PASS** | Packaged isolated restart/rename/reorder (`packaged-restart-restored.png`) + 16-theme & System/built-in switches |
| 9 | Space Materials, random/default behavior, and Material Picker remain functional | **PASS** | Native API (`material-picker-random.png`, `material-picker-default.png`, persisted `"default"` across restart) + OS click (`22E`) |
| 10 | All 16 appearance variants, System mode, and representative built-in themes usable | **PASS** | Consolidated visual inspection (`all-16-themes-contact-sheet.png`, `system-appearance.png`, `builtin-paper-light.png`, `builtin-graphite-dark.png`) |
| 11 | Cards and World remain Current Space Only | **PASS** | Unit tests + packaged native renders (`packaged-world-expanded.png`, `widths-contact-sheet.png`) |
| 12 | No new periodic timers, animated agent rows, or dependencies | **PASS** | Static audit (`cx.timer.every`: `3/2/0`, unchanged from RC.3) + static atlas cell crop tests |
| 13 | Active terminal sessions preserved; native Space actions intact | **PASS** | Isolated `space.rename`, `space.move`, `pane.focus`, and desktop restart preserved all disposable sessions with `0` errors |
| 14 | All 92 artwork digests unchanged | **PASS** | Automated SHA-256 comparison against `v0.1.0-rc.3` (`92/92` identical) |

**Remaining owner live acceptance items (physical device — intentionally NOT marked complete by automation):**
- Physical mouse click on chevron, material icon, sort toggle, and inactive-Space agent rows.
- Physical mouse wheel scrolling over dense expanded Spaces and physical Space drag-reorder.
- Physical keyboard `Tab` / arrow / `Enter` traversal.
- Live owner confirmation in personal Herdr Desktop after Gate B (`22F.2`) approval; remote-machine navigation remains read-only and unverified on live remote hosts.

**Proposed 22F.2 personal installation & rollback procedure (only after explicit owner approval):**
- Target active personal home (`~/.config/herdr-app`); preserve personal `mods/pixel-mine/provider-scope.js` (`PUBLIC_RELEASE_BUILD = false`), `shared.json`, `settings.json`, layouts, unrelated mods, and active terminals.
- Create a timestamped checksum-verified backup outside `~/.config/herdr-app` containing original `mods/pixel-mine-spaces/{main,presentation}.js`, inventory of newly added `mods/pixel-mine-spaces/{agent-registry,character-lookup}.js`, and read-only snapshots of `shared.json`/`settings.json`/`layouts/pixel-mine.json`/personal `provider-scope.js`.
- Atomically install only the 4 affected `mods/pixel-mine-spaces/` JS modules from the approved candidate package so Herdr's native mod watcher hot-reloads without restarting personal terminals.
- Verify installed file hashes, all 3 installed `herdr-app check` passes, 92 artwork digests, existing Spaces/terminals, and `0` host errors.
- Rollback restores only the backed-up original `main.js`/`presentation.js` and removes only the newly installed `agent-registry.js`/`character-lookup.js` (with hash guards against later edits), never blindly overwriting newer user `shared.json`/`settings.json` changes. No personal installation was performed in 22F.1.

## 22F.2 · Personal runtime installation (Owner Manual Acceptance Pending)

- **Installed implementation commit:** `d48d7e8b61e6d5812ffc39d150a84494a3957380` (verified package SHA-256 `B7C567AF1424B66C623D6360D2830AB97578EF0487ACF47B21BF2255C8B3036E`).
- **Scope:** Atomic same-directory replacement of the 4 affected `mods/pixel-mine-spaces/` JS modules (`character-lookup.js`, `agent-registry.js`, `presentation.js`, `main.js`) into the owner's regular Herdr profile (`~/.config/herdr-app`) after creating a timestamped checksum-verified external backup and hash-guarded `RESTORE.ps1` rollback script.
- **Preservation:** Personal `mods/pixel-mine/provider-scope.js` (`PUBLIC_RELEASE_BUILD = false`), `shared.json`, `settings.json`, `layouts/pixel-mine.json`, all 16 native themes, all 92 PNG artwork digests, unrelated mods, active Spaces, active terminals, and focused pane were preserved without restarting Herdr Desktop or interrupting any session.
- **Post-install verification:** `3/3` installed `herdr-app check` passes, `4/4` installed Spaces module SHA-256 matches, `92/92` PNG digests verified, `16/16` themes verified, live host layout `pixel-mine` with `0` host runtime errors, and exact pre-upgrade Spaces/terminals/focused pane preserved.
- **Pending gate:** Owner live physical-device manual acceptance in regular Herdr Desktop (chevron/material/sort hit regions, mouse wheel scrolling, inactive-Space row single-click navigation, physical drag/Tab traversal, and preference persistence). No push, merge, tag, or Task 22G publication performed.

## 22G · RC.4 Release Preparation (Ready for Publication Approval)

- **Owner Manual Acceptance:** **PASSED** on the installed personal Herdr Desktop runtime (`0` host errors, all 6 active terminals preserved; current UI design explicitly approved with zero further UI/feature changes).
- **Release Identity:** `v0.1.0-rc.4` — *Pixel Mine v0.1.0-rc.4 — Global Agent Monitor* (Pre-release).
- **Prepared Deliverables:** Concise RC.4 update to `README.md`, updated `RECIPE.md`, refreshed sanitized native RC.4 public media (`preview.png`, `docs/media/global-monitor-showcase.png`, `docs/media/gameplay-demo.gif`, `docs/media/github-social-preview.png`), `docs/RELEASE-NOTES-v0.1.0-rc.4.md`, updated `ASSET_LICENSES.md`/`PROJECT-STATUS.md`/`ROADMAP.md`, and deterministic public release artifacts (`dist/pixel-mine-v0.1.0-rc.4.{zip,manifest.json,sha256.txt}`).
- **Publication Gate:** Local release preparation commit only (`RC.4 READY FOR PUBLICATION`). No push, merge to `main`, tag creation, GitHub release, social preview upload, or Gallery submission performed until separate explicit owner publication approval.

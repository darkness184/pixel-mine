# Pixel Mine — Project Status & Handover

This is the canonical engineering status document for **Pixel Mine for Herdr** (`https://github.com/darkness184/pixel-mine`). Future agents and contributors should read this file alongside [AGENTS.md](../AGENTS.md) and [ASSET_LICENSES.md](../ASSET_LICENSES.md) before starting work.

## Phase 30B — Personal RC.8 installed, awaiting owner smoke test (2026-12-13)

Installed the exact verified `v0.1.0-rc.8` archive (`D90659D1...`) into the
personal Herdr runtime via scoped 7-file hot-reload upgrade (`UPGRADE_ORDER`,
zero Desktop/Core/terminal restarts).

- **Verified post-install:** `7/7` installed SHA-256 digests match RC.8, `3/3`
  installed `herdr-app check` PASS, `herdr-app status` reports `errors: []`,
  and personal `provider-scope.js`, `layouts/pixel-mine.json`, `settings.json`,
  `shared.json`, `16` themes, `114` PNGs, Spaces, and terminal sessions remain
  intact.
- **Backup & rollback:** Incremental backup journal (`6` verified RC.7
  originals) and executable rollback script ready. See
  [INSTALL-30B.md](phase-30/INSTALL-30B.md).
- **Pending:** Physical owner smoke-test acceptance before remote CI or
  publication.

## Phase 30A — RC.8 release artifact verified, ready for personal installation approval (2026-12-13)

Prepared `v0.1.0-rc.8` (*World Performance & Stability Update*) locally without
modifying any runtime file (`e0067cfc03940586629f8937b95ecd84da35d860`
preserved byte-for-byte).

- **Official RC.8 archive:** `scratch/phase30a/dist/pixel-mine-v0.1.0-rc.8.zip`
  (`210` files, `17,609,234` bytes, SHA-256
  `D90659D1071E8AF62382E1BEE33F5B4B271E69598F6BB05229995B00309E67ED`,
  deterministic double-build and extracted verification `true`).
- **Equivalence vs `package-H3` (`6CA60B54...`):** `0` runtime diffs across
  all `mods/`, `layouts/`, `themes/`, and `114` PNGs; `5` periodic timers
  preserved; only `5` intentional non-runtime doc/installer files differ.
- **Validation:** `574/574` Node tests, `8/8` Python installer tests, isolated
  end-to-end RC.7 → RC.8 upgrade/rollback/drift/interruption CLI tests, `57/57`
  syntax checks, `8/8` strict characters, and `6/6` `herdr-app check` PASS.
- See [PREP-30A.md](phase-30/PREP-30A.md) and
  [RELEASE-NOTES-v0.1.0-rc.8.md](RELEASE-NOTES-v0.1.0-rc.8.md). Awaiting
  explicit owner approval for personal Herdr installation and smoke testing.

## Phase 29 closed (Qualified Acceptance) — RC.8 release plan ready (2026-12-13)

Phase 29 (29A–29K) is **closed** with owner-approved **qualified acceptance** on
frozen implementation `e0067cfc03940586629f8937b95ecd84da35d860` (`package-H3`,
SHA-256 `6CA60B54C01C3CCA20DD596D87F5AEEF63CD5D5E994BF038DC98DEFBDBE0C9F4`,
foreground docs `b67813b`). Performance optimization is stopped.

- **Runtime delta vs RC.7 (`72b189d`):** 7 files under `mods/pixel-mine/`
  (staged World startup & recovery, exact-input label layout reuse + incremental
  obstacle sorting, bounded post-commit route scheduling). Zero new timers (`5`),
  zero artwork (`114` PNGs), theme (`16`), or layout changes.
- **Verified gates:** `574/574` Node tests, `20/20` 32-agent native startup,
  `5/5` 60 s dense endurance (Working + Mixed), `3/3` OS-foreground Cards
  (`8.33%` CPU, `186.52 MiB`), `3/3` OS-foreground World (`21.09%` CPU vs RC.7
  `23.44%`, `228.53 MiB` vs `232.60 MiB`), and qualified 30-minute endurance
  (`25/30` valid OS-foreground minutes, `30/30` runtime-healthy, `34,722/34,722`
  Renders, `5` excluded for external OS focus loss, `96.57%` foreground
  ownership, `0` errors).
- **Next step (pending owner approval):** Build the official `v0.1.0-rc.8`
  (*World Performance & Stability Update*) package with RC.7 → RC.8 installer
  support, prove byte-for-byte runtime equivalence with `package-H3`, and run
  personal smoke testing before any push, merge, tag, or publication. See
  [CLOSURE-29K.md](phase-29/CLOSURE-29K.md) and
  [RELEASE-NOTES-v0.1.0-rc.8.md](RELEASE-NOTES-v0.1.0-rc.8.md).

## Phase 29A ? RC.7 performance measurements

The [Phase 29A report](phase-29/BASELINE-29A.md) records reproducible
OS-background, host-active measurements and an isolated native hierarchy
comparison. Herdr reported a startup interruption in all three 32-agent
Cards-to-World trials. The foreground repeat and endurance gates remain
blocked by foreground access. Phase 29B remains a proposal for owner review.

## Phase 28 closed ? RC.7 published and verified

[RC.7](https://github.com/darkness184/pixel-mine/releases/tag/v0.1.0-rc.7)
is the current public prerelease at `72b189d1e5d93e9d4825fa5461fe8f80cc969d60`.
Exact-commit main CI passed and all three published assets matched the
approved originals. The [release closeout](phase-28/HANDOFF.md) records the
tag, archive hashes, install and rollback guarantees, and the proposed
performance follow-up for owner review.

## Phase 27 closed: Native Agent Hierarchy and Optional Labels

Tasks 27A through 27C.4 are complete on `feat/native-agent-hierarchy`. The owner
accepted personal installation of `85d5739` and the [terminal label guide](TERMINAL-LABELS.md)
at `29535b8`. Pixel Mine retains Classic
as the default and uses native Herdr launch-parent links. Declared parents are
deferred until reliable native execution identity is available. See the
[Phase 27 handoff and roadmap review](phase-27/HANDOFF.md) for validation,
installation, rollback and the recommendation to begin release preparation.

## Phase 24H.2 — RC.6 published, Phases 24 and 25 closed

[RC.6](https://github.com/darkness184/pixel-mine/releases/tag/v0.1.0-rc.6)
is a verified public prerelease at `9d4d6af77e62e8a92e1e228e91d791159e297fba`.
The approved runtime remains byte-identical to `b2f3fbd`. The cleaned
unpublished series passed the privacy gate and fast-forwarded public main.
Existing public history, tags and releases were preserved. The owner passed
eight physical checks, waived sustained foreground endurance and reported
zero failures. See the [Phase 24 handoff](phase-24/HANDOFF.md) for published
artifact details, CI and limitations.

---

## Phase 24B.2 — Equivalent label optimization, native integration blocked (2026-12-06)

On `feat/performance-baseline` from approved `fdb7c02`, the label solver now reuses
geometry and performs an exact row/interval broad phase. Only production file
changed: `mods/pixel-mine/world-ui-layout.js`. Native failing-fixture medians improve
**81.3–85.6%**; 206 differential fixtures, temporal updates and 500 HUD cases preserve
the original outputs. No visual reduction, count cap, Card virtualization or new
production timer/dependency/artwork.

**Native acceptance is incomplete.** Dense Worlds recover and display all actors,
but startup and some warm Render calls still interrupt. Additional diagnostic
stacks reach workplace planning before labels. Most new samples are background/
mixed visibility, with gap/drift/intervention exclusions; no new universal or
foreground capacity boundary is claimed. Posted drag remains unverified after
matched control/candidate misses. See [report](phase-24/LABELS-24B2.md) and
[handoff](phase-24/HANDOFF.md) before further optimization or installation.

Validation passes: 540 Node, four detector, 20 benchmark-tool tests, 55 syntax,
eight characters, six native mod checks, 114 unchanged runtime PNGs, sixteen themes,
five timer sites and deterministic public packaging. Candidate:203 files /
17,586,169 bytes, SHA-256 `C415612D6A33D4C101CB0EE902C2DE084653B71CC28950BBD778A95126427481`.
All earlier evidence, published RC.5 artifacts, marketing and personal runtime are
preserved. Local review only; no push, publication or personal installation.

## Phase 24B.1 — Dense World investigation, implementation review pending (2026-12-05)

The owner approved 24A `99c4a0b`. On `feat/performance-baseline`, the unchanged RC.5
control now identifies `layoutStageLabels → tryPlace` as the interrupted operation.
Native Copy details and same-input Task replay support exhaustion of the host's
50-ms Render deadline by congested label solving. Source/GPU/node capacity is not
inferred from controller success. See [investigation](phase-24/DENSE-WORLD-24B1.md),
[Card feasibility](phase-24/CARD-VIRTUALIZATION-24B1.md) and updated handoff.

Fresh three-trial confirmation at 20/24 per path finds a workload-dependent boundary:
transition 20 is repeatedly healthy; initialization 16 is repeatedly healthy;20 can
interrupt on initialization and24 reproduces interruptions in both paths. 32 also
interrupts. Native snapshots, captures, foreground state, partial harness attempts
and diagnostic-only recovery are recorded separately. No production optimization.

Cards builds 32 portraits/Card nodes per render even after native scrolling; World
builds zero Cards. Native retained-row virtualization is feasible in a toy, with
production focus/dropdown/keyboard/lifecycle work still pending. Recommend reviewing
the narrow label fix first. All 536 Node/four detector/seven prior benchmark tests
are preserved; seven investigation tests pass, along with 55 syntax/eight characters/
six mod checks/114 PNGs/sixteen themes/five timer sites and deterministic packaging.
Original 24A evidence, public marketing, RC.5 artifacts and personal Herdr are unchanged.

## Phase 24A — Performance baseline, accepted qualified evidence (2026-12-05)

Local branch `feat/performance-baseline` starts at approved public main
`7491fe03a85f661696d1355b7e7429655bc9a4c5`. Phase 23 remains closed. The owner
confirmed the recorded repository performance plan. See the new
[baseline report](phase-24/BASELINE-24A.md) and [handoff](phase-24/HANDOFF.md).

Measured unchanged RC.5 in disposable native profiles: 1/8/16/32 Cards, healthy
World through 16 current-Space agents, expanded/collapsed four-Space trees through
32 global agents, native status bursts, diagnostic JS timings and bounded lifecycle.
The **32-current-Space World render interrupts** despite empty host error arrays;
its World timings are excluded. Repeated native view construction and offscreen
Card construction are measured targets, not approved optimization implementations.

Actual benchmark host is already-installed Desktop **0.1.20/core CLI 0.1.23**, at
**150% DPI**. Host-active/background CPU and memory are measured; consistently
foreground presented FPS, GPU/core CPU and long-duration leak behavior remain
unmeasured. These are not new claims about final RC.5 compatibility on other hosts.

Fresh **536 Node / four detector / seven benchmark helper tests**, **55 syntax**,
**eight strict characters**, **six native mod checks**, **114 PNG byte/digest**,
**sixteen themes / five periodic timer sites**, panorama and strict deterministic
packaging gates pass. Production/runtime/layout/art/themes and all approved marketing
assets remain unchanged. Current-main package differs from the immutable published
RC.5 ZIP only in pre-existing marketing README/RECIPE text; no Phase 24 runtime delta.
No personal runtime changes, host updates, remote publication or optimization.
**Stop for owner review before optimization.** Older blocks below are historical.

## Final poster published — Task 23M.5 (2026-12-05)

The owner-approved authentic Sakura Neon poster (`787a5a5`) is now the primary
[GitHub README hero](https://github.com/darkness184/pixel-mine) at marketing publication
commit `9e293f0798f2708e508ced1c0ec4dc9086699fb9`. Exact approved PNG SHA-256:
`A0E27D890E985FCF75DCA3BAD18985D71C974FEF1918ABB834184A2822F02869`.
No design/pixel changes. [CI 47478250272](https://github.com/darkness184/pixel-mine/actions/runs/47478250272)
passed; GitHub-rendered README, public poster bytes, all existing media/Star/install
links and retained feature showcases verified. Full report: [MARKETING-23M5.md](phase-23/MARKETING-23M5.md).

**Gallery policy unconfirmed, native preview retained deliberately.** Official guidance
does not explicitly settle promotional compositions. Root PNG stays `136CBA9F...FEFB32`;
the live index at `2026-12-05T04:00:15.513Z` confirms that native preview and approved
description at `4262da8`. No poster Gallery upload/refresh was attempted. A concise
[clarification draft](upstream/gallery-composition-policy-draft.md) awaits separate
owner approval; it and the Star-button request are unsubmitted. No duplicate entry.

Fresh 536 Node tests, four detector tests, 55 syntax checks, eight strict characters,
three source native checks and deterministic packaging/privacy gates pass. Zero runtime
changes; 114 PNG digests, sixteen themes, five timers and immutable published RC.5
tag/assets preserved. Marketing images remain outside runtime archives. This closure
is documentation-only, separate from the marketing content and RC.5 release commits.
No personal Herdr changes or host updates. **Ready for separately authorized Phase 24;
no performance implementation has begun.** Older blocks below are historical.

## Marketing published — Task 23M.3 (2026-12-04)

Owner-approved marketing checkpoint `97b6158` and Candidate A are published at
`3680740275d9f5789f5ffa9db8f34a684f0960d0` via fast-forward-only public main.
[CI 47379502111](https://github.com/darkness184/pixel-mine/actions/runs/47379502111)
passed. Repository description matches the approved RPG-companion copy; all topics
and unrelated metadata are preserved. GitHub rendered README, dynamic Star badge,
all 26 promotional images plus root preview and installation links verified.

Root preview is byte-identical to Candidate A, SHA-256
`136CBA9F05F1C90D34263815C16E12A43129751DE23212439CA3FFD7DCFEFB32`.
The sixteen malformed Unicode provenance display names were corrected from the registry;
approved screenshots/compositions are unchanged. Upstream Star request stays unsubmitted.

**Gallery refresh pending:** the observed live index generated `2026-12-04T16:30:15.504Z`
still serves old `ec286bd` copy/preview. No new-image moderation outcome is known and no
duplicate submission was made. Repository publication is verified independently.
See [publication report](phase-23/MARKETING-23M3.md) for exact evidence and limits.

This status/handoff closure is documentation-only. RC.5 tag/assets and runtime remain
unchanged: 536 Node tests, four detector tests, 55 JS files, eight characters, 114 PNGs,
sixteen themes and five timers. Marketing images stay outside runtime archives.
No personal Herdr changes or host updates. **Ready for separately authorized Phase 24;
performance implementation has not begun.** Older review blocks below are historical.

## Local marketing review — Task 23M.1 (2026-12-04)

`docs/rc5-marketing-showcase` prepares native RC.5 media, concise README/RECIPE branding,
a dynamic Star badge and three Gallery preview alternatives. Owner review only: root
preview, repository description, public main, release/tag/archive and personal Herdr
remain unchanged. The live Gallery JSON index confirms Pixel Mine's existing listing;
the earlier static-page-only absence is superseded by this evidence. No duplicate
submission or live update. See [marketing report](phase-23/MARKETING-23M1.md).

Fresh checks retain 536 Node tests, four detector tests, 55 syntax checks, eight strict
characters, three source native mod checks, 114 PNG digests, sixteen themes and five
timers. All marketing images stay outside runtime archives. Phase 24 remains deferred.

## Current release — RC.5 published; Phase 23 closed (2026-12-04)

**Published prerelease:** [v0.1.0-rc.5 — World Experience](https://github.com/darkness184/pixel-mine/releases/tag/v0.1.0-rc.5).
Release commit: `da378aeceac07a8ff7537a89dfa9b532bfcdd19a`, annotated tag `v0.1.0-rc.5`.
Public main fast-forwarded from RC.4 to that approved commit. Subsequent Phase 23 closure
changes are documentation-only and distinct from the tagged release/archive; main retains
all approved release runtime files. The feature branch is preserved.

Final runtime implementation remains `bdcfabb0d8f6ddcfbd9af561d7ced675d0285769` (23L.6).
Personal 23L.7 installation and final owner acceptance passed before publication; no personal
runtime change, input, host update or session restart was performed during 23K.2.

Official archive: `pixel-mine-v0.1.0-rc.5.zip`, **203 files / 17,584,243 bytes**.
SHA-256: `83897C06394E8F33BEC985825BA0C022EB29F3EFF80817EAE7D4A0F361C90871`.
Official deterministic rebuild and all three downloaded artifacts match; anonymous ZIP
retrieval/checksum also passed. [Release CI 47366625621](https://github.com/darkness184/pixel-mine/actions/runs/47366625621)
passed. Notes exactly match the approved draft. See [Phase 23 handoff](phase-23/HANDOFF.md)
for tag object, artifact links, validation evidence and the later documentation checkpoint.

Frozen baseline: **536 Node tests, four detector tests, 55 production JS files, eight strict
characters, 114 PNGs, eight interaction atlases/160 cells, eight Working atlases/32 frames,
sixteen themes, five timers**, shared animation clock and continuous panorama. Required
software/artwork license separation, public provider gate and existing preferences are preserved.

Validated host: Windows Herdr Desktop **0.1.19**. Owner zoom/gesture acceptance passed;
focused native DPI 150% smoke passed, but the full nine-level automated DPI 150% matrix
remains outstanding. Other host versions/platforms remain unverified for the final package.
Published notes retain upstream transparency/blur/native-terminal Ctrl-wheel limits,
bottom-edge swimmer pickup sensitivity, flaky E2E-B2/B3/C1 and the unobserved natural
personal two-passenger boarding case. No performance gains are claimed.

Gallery visibility is unconfirmed: no Pixel Mine/darkness184 entry was located in the live
catalog; the repository-main installation URL remains available. No duplicate submission.
**Phase 23 is complete. Phase 24 benchmarking/optimization is deferred and not implemented.**
The release preparation report records proposed 1/8/16/32-agent benchmarks and tooling.

The older sections below are retained as historical release context and are superseded
by this current block where active branch/task/publication statements differ.

## 1. Current Branch & Baseline

- **Published Pre-Release:** `v0.1.0-rc.3` (`main` at `9b6141f4cd4595287925a4a33b27370c685c44cf`)
- **Active Feature Branch:** `feat/hierarchical-agent-monitor` (branched from published `v0.1.0-rc.3` at `9b6141f`)
- **Previous Accepted Checkpoints:**
  - `2eef5ec` — Public `v0.1.0-rc.2` release (`Task 20C.2`)
  - `9b6141f` — Public `v0.1.0-rc.3` release (*Material & Adaptive Theme Update*)
  - `d48d7e8` — Phase 22 Hierarchical Global Agent Monitor implementation (`Task 22A–22E`, isolated integration `22F.1`, personal installation `22F.2`, and owner manual acceptance all passed)
- **Active Task:** `Task 22G` — `v0.1.0-rc.4` (*Global Agent Monitor*) release preparation complete locally (`RC.4 READY FOR PUBLICATION`; awaiting separate explicit publication approval).
- **Repository Separation:** The public `pixel-mine` repository remains independent from the private development repository (`PUBLIC_RELEASE_BUILD = true`).

---

## 2. Completed Tasks & Accepted Design Decisions

1. **Task 20A — Visual & Feature Parity Audit:** Identified visual regressions in `v0.1.0-rc.1` relative to the owner's original Pixel Mine experience.
2. **Task 20B — Original Artwork Recovery (`87c255e`):**
   - Restored six original ChatGPT-generated characters (`thunder` — *Thunder Kimono*, `amber` — *Amber Swordplay*, `lavender` — *Lavender Hacker*, `sakura` — *Sakura Mage*, `nao-star` — *Nao Star*, `luna-moon` — *Luna Moon*), original Sakura Island (`sakura-island-v3.png`), five occlusion masks, and `sky`/`horizon`/`ocean` backdrops byte-for-byte.
   - Retained original replacement `golden` — *Solar Lantern* (excluding *Golden Saiyan*) and preserved `prism-hanfu` — *Prism Hanfu* + Character Creator.
   - Restored matching VFX palettes, footing offsets, and world-depth coordinates. See [docs/ARTWORK-RECOVERY.md](ARTWORK-RECOVERY.md) and [ASSET_LICENSES.md](../ASSET_LICENSES.md).
3. **Task 20B.2 — UI/UX Polish & Theme Consistency (`206de1e`):**
   - Decoupled World scene selection from app theme so theme switches preserve Sakura Island and live World controller state without adding timers.
   - Polished Premium RPG Cards (`160 px` grid / `176 px` hero base height, corner emblems, `80/96 px` sprites preserved), Spaces height/scrolling, decorative shelf (`50 px`), and responsive sidebar widths (`350–600 px`).
   - Visual approval received for Premium Cards (P1), Theme Consistency (P2), and Responsive Layouts (P4).
4. **Task 20B.3 — Final Smart World Label Polish (`fa8c3d3`):**
   - Replaced unbounded viewport grid-scan label placement with bounded local radial search (`LABEL_MAX_DISPLACEMENT`) so labels never drift far from their actor or float over the ocean.
   - Added screen-space congestion awareness (per-actor local neighbor count + viewport label-footprint density) instead of relying solely on total registered workers:
     - **Sparse / uncrowded scenes:** retain compact readable character names.
     - **Crowded regions:** degrade ordinary `Idle` workers to compact neutral `14×14` status indicators and `Working` workers to purple-ringed `14×14` status indicators; keep `Selected` and `Hovered` in `full` two-line cards (with pointer-stable hover expansion) and `Blocked`/`Error` in dedicated amber/red `warning` / `warning-compact` badges (`! Blocked · <Name>`, `! Error · <Name>`, never middle-ellipsized `"! A...er"`).
   - Added deterministic duplicate-name disambiguation (`#1`, `#2`, ...) keyed to stable worker IDs (`pos.key`) while preserving custom user display names.
   - Enforced strict exclusion of invisible and out-of-viewport actors, zero canonical coordinate mutation, and sub-8 px movement hysteresis for jitter-free walking.
5. **Task 20C.1–20C.3 — `v0.1.0-rc.2` Published & Gallery-Verified (`2eef5ec`):**
   - Published `v0.1.0-rc.2` to `darkness184/pixel-mine` and verified Herdr Gallery refresh with all `44 / 44` verified artwork digests unchanged.
6. **Task 21A–21B — Universal Theme Compatibility (`f86cffb`) & Personal Runtime Upgrade:**
   - Restored universal light/dark theme compatibility across all 6 Herdr themes (`Pixel Mine`, `Graphite`, `Ink`, `Moss`, `Atom One Dark`, `Paper Light`) without breaking Cards, World, Pomodoro, or terminal readability; personal runtime upgrade accepted by owner.
7. **Task 21C–21D.1 — Custom Space Material Icons & Automatic Random Assignment (`feat/space-material-icons`):**
   - Added native per-Space material icon picker in [mods/pixel-mine-spaces/main.js](../mods/pixel-mine-spaces/main.js) and [mods/pixel-mine-spaces/space-icons.js](../mods/pixel-mine-spaces/space-icons.js) using all 24 supplied ChatGPT-generated pixel materials (`24px` + `48px` PNGs, `48` files, `115,873` bytes) grouped into `Ores`, `Crystals`, `Celestial`, and `Relics`, plus `Default / Initial` reset, compact `Random` shuffle button, tooltip suppression on open, and one-time unused-material auto-assignment for uninitialized/new Spaces.
   - Recorded provenance in [ASSET_LICENSES.md](../ASSET_LICENSES.md) and [docs/space-material-icons.json](space-material-icons.json); explicit owner redistribution approval under `Pixel Mine Artwork License` is requested before any public release.
8. **Task 21D.2 — Pixel Mine Character Theme Collection (`feat/space-material-icons`):**
   - Added 8 native character-inspired Herdr themes (`themes/pixel-mine-{thunder,golden,amber,lavender,sakura,nao-star,luna-moon,prism-hanfu}.json`) preserving original `themes/pixel-mine.json` (`9` total Pixel Mine themes), including light-mode `Sakura Blossom` and selective 7-color rainbow ANSI/status accents on `Prismatic Harmony`.
   - Extended the brand-bar `Theme` button in [mods/pixel-mine/main.js](../mods/pixel-mine/main.js) + [mods/pixel-mine/character-themes.js](../mods/pixel-mine/character-themes.js) into a compact native Character Theme Picker reusing existing character sprites, with 1-click access to native `Settings → Look` for built-in/third-party host themes and zero new artwork or periodic timers.

---

## 3. Relevant Source Files

- World label layout & placement: [mods/pixel-mine/world-ui-layout.js](../mods/pixel-mine/world-ui-layout.js)
- World stage & label rendering: [mods/pixel-mine/scene.js](../mods/pixel-mine/scene.js)
- Main host integration & hover/label state: [mods/pixel-mine/main.js](../mods/pixel-mine/main.js)
- World stage camera, depth, background & navigation: `mods/pixel-mine/world-{stage,camera,depth,background,navigation,motion-2d}.js`
- Premium RPG cards & themes: `mods/pixel-mine/card-{theme,view}.js`, `mods/pixel-mine/character-names.js`
- Label & UI polish tests: `tests/world-labels-20b3.test.mjs`, `tests/ui-polish-20b2.test.mjs`, `tests/world-polish-18.test.mjs`, `tests/world-hud.test.mjs`, `tests/world-ux-19c1.test.mjs`, `tests/polish.test.mjs`

---

## 4. Current Verification

- Task 21D.3 checkpoint: `471f5cb`; 431 automated tests, 8 strict characters, 3 installed mod checks and 92 PNG digests verified.
- Task 21D.4 adds sixteen native appearance variants across eight visible families. Existing IDs remain valid; `pixel-mine` is Sakura Dark and `pixel-mine-sakura` is Sakura Light, both palette files unchanged.
- Family selection configures both native per-layout slots without changing appearance. Light/Dark/System controls use guarded native settings APIs; System remains host-managed. Native Settings IDs determine Active, including built-in/third-party theme changes.
- Thunder uses `#0D0C14` / `#1C1728` / `#A06BFF` with silver-white highlights; Lavender uses cyan accents. Remaining approved Dark palettes and all artwork are preserved.
- Current validation: **440/440** automated tests; **8/8** strict characters; **42** production JS syntax checks; **3/3** source Herdr mod checks; **92/92** PNG digests unchanged. Strict public packaging double-build/extraction verification passes with **164 files**.
- Final verification, native captures, personal backup/install manifest and local commit are recorded under `scratch/task21d4/`; deterministic strict public candidate is `dist/pixel-mine-adaptive-themes-local.zip` (local only).

---

## 5. Known Limitations

- **Inherited Error Animation Frames:** Several restored original character Error rows repeat one drawing across four cells, matching the original private sheets; intentionally preserved.
- **Pending Manual Pointer Acceptance:** Automated verification covers logic, layout invariants, and CLI-driven native renders, which are **not** a substitute for manual owner pointer/hover/wheel testing in Herdr Desktop.

---

## 6. Roadmap and Publication Restrictions

- **Phase 21 (`v0.1.0-rc.3`):** Published (`9b6141f`).
- **Phase 22 (`v0.1.0-rc.4` — Global Agent Monitor):** Implementation (`d48d7e8`), isolated integration (`22F.1`), personal runtime installation (`22F.2`), owner manual acceptance, and local release preparation (`22G`) completed (`RC.4 READY FOR PUBLICATION`; awaiting explicit publication authorization).
- **Phase 23 — Interactive Character & Environment (targeting `v0.1.0-rc.5`):** Planned roadmap item only; not implemented.
- **Phase 24 — Performance & Scalability (targeting `v0.1.0-rc.6`):** Planned roadmap item only; not implemented.
- Do not push, publish, merge public `main`, or create/modify release tags (`v0.1.0-rc.1`–`v0.1.0-rc.4`) without explicit owner publication authorization.

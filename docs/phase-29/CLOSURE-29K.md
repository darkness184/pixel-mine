# Phase 29K — Performance Phase Closure & RC.8 Release Readiness Review

**Date:** 2026-12-13  
**Branch:** `feat/native-agent-hierarchy`  
**Status:** **PHASE 29 CLOSED (QUALIFIED ACCEPTANCE) — RC.8 RELEASE PLAN READY FOR OWNER APPROVAL**  
**Stop Policy:** Performance optimization is closed. No production code edits, no personal Herdr installation, and no push, merge, tag, or publication were performed in Phase 29K.

---

## 1. Owner Decision & Accepted Candidate

The owner accepted Phase 29J with **qualified acceptance**, explicitly waiving the requirement to repeat an unbroken 30/30 OS-foreground endurance streak for this release candidate while preserving the raw evidence without relabeling the strict foreground endurance gate as an unconditional PASS:

- **Endurance evidence preserved:** `25/30` valid OS-foreground 60 s intervals, `30/30` runtime-healthy intervals, `34,722/34,722` completed `Mine.render()` calls (`0` incomplete, `0` errors, `0` fallbacks), `5` intervals excluded strictly for external OS focus loss (`endurance-09`, `14`, `15`, `17`, `18`), and `96.57%` (`6,982/7,230`) overall observed foreground ownership.

### Accepted Frozen Candidate (`package-H3`)

| Artifact / Checkpoint | Verified Value |
| --- | --- |
| Frozen Implementation Commit | `e0067cfc03940586629f8937b95ecd84da35d860` |
| Foreground Documentation Commit | `b67813bf8f1ea585429ff932cf29f1905b0ce309` |
| Published RC.7 Baseline Commit | `72b189d1e5d93e9d4825fa5461fe8f80cc969d60` (ZIP SHA-256 `4006047D159CDB71461B82CCFE56B192154F83C73ED38769C77281D929FDDD0E`) |
| Validated Candidate Archive (`package-H3`) | `scratch/phase29i/package-H3-zip/pixel-mine-v0.1.0-rc.7.zip` (`209` files, `17,606,263` bytes) |
| Validated Archive SHA-256 | `6CA60B54C01C3CCA20DD596D87F5AEEF63CD5D5E994BF038DC98DEFBDBE0C9F4` |
| Runtime File Delta vs RC.7 | **7 files** under `mods/pixel-mine/` (`6` modified: `main.js`, `scene.js`, `world-activities.js`, `world-motion-2d.js`, `world-social.js`, `world-ui-layout.js`; `1` added: `world-startup.js`). `0` layout, theme (`16`), artwork (`114` PNGs), `mod.json`, or timer (`5`) changes. |

---

## 2. Consolidated Phase 29 Summary (29A – 29J)

| Sub-Phase | Document | Outcome & Preserved Evidence |
| --- | --- | --- |
| **29A — RC.7 Baseline** | [BASELINE-29A.md](BASELINE-29A.md) | Established reproducible OS-background 1/4/8/16-agent Cards/World baselines and native Hierarchy comparison on Windows Desktop `0.1.21` / Core `0.1.23` (`150%` DPI). Reproduced `3/3` 32-agent Cards-to-World startup interruptions on RC.7. |
| **29B — Foreground & Dense Startup** | [FOREGROUND-29B.md](FOREGROUND-29B.md) | Captured valid OS-foreground 8-agent World baseline (`23.44%` CPU [`20.83–28.38%`], `232.60 MiB` private, `186.60 MiB` working set). Confirmed RC.7 startup interruptions in both Cards-to-World and fresh Desktop direct World startup, with `8/10` transition interruptions inside `WorldMotion2D.planWorkplaces`. |
| **29C — Workplace Cost Isolation** | [WORKPLACE-29C.md](WORKPLACE-29C.md) | Isolated cold route construction as the largest workplace-planning cost. |
| **29D–29F — Rejected Geometry Caching** | [ROUTE-MEMO-29D.md](ROUTE-MEMO-29D.md), [CONNECTORS-29E.md](CONNECTORS-29E.md), [CORRIDORS-29F.md](CORRIDORS-29F.md) | Evaluated per-pass route memoization (`29D`), terrain connector reuse (`29E`), and static corridor caching (`29F`). Preserved as local experimental evidence only (`685ce04`); **rejected** for production because synchronous cold planning still risked exceeding the host Render budget. |
| **29G–29H — Staged Startup Feasibility & Loading UX** | [STAGED-29G.md](STAGED-29G.md), [LOADING-29H.md](LOADING-29H.md) | Proved cooperative sliced RC.7 planning (`dedcf3a`, `a7931af`) and specified production architecture (`b559d15`): private draft `WorldMotion2D`, generation-based cancellation, single atomic commit, bounded native Task dispatch, minimal `Preparing World` state, `Retry` / `Return to Cards` recovery, 3-attempt cap, and 4-second deadline. |
| **29I / 29I.1 — Staged World Production Candidate** | [STAGED-29I.md](STAGED-29I.md), [HANDOFF-29I.md](HANDOFF-29I.md) | Implemented staged startup (`bf53d0b`, `package-F`). Preserved failure evidence: `package-F` passed 32-agent Working startup cleanly but failed 32-agent Mixed direct startup (`29i-F32md1c` fallback; `29iZ-F32md2t` `wInc=1`) **after** all 32 actors committed. |
| **29I.2 — Post-Commit Render Investigation** | [RENDER-29I2.md](RENDER-29I2.md) | Isolated a two-factor post-commit additive bottleneck: (1) unconditional `layoutStageLabels()` recomputation scaling with warning badges (`2.64 ms` at `0` warn → `13.13 ms` at `32` warn, max `15.87 ms`), plus (2) synchronous Idle/Social/Activity route-planning bursts (`24.2–24.8 ms`). Ruled out warning badge GPUI element construction (`+0.17 ms`) and `WorldStartup`. |
| **29I.3 — Step A Label Layout Optimization** | [LABELS-29I3.md](LABELS-29I3.md) | Implemented `A1` incremental obstacle sorting + `A2` single-slot exact-input `StageLabelLayoutCache` (`399a6f0`, `package-G`) with exact placement equivalence (`240` differential cases). `startup-G` improved to `6/6` PASS; `serial-G` still had `1/14` failure (`29iZ-G32md2t`, `wInc=1`) from synchronous route bursts. |
| **29I.4 — Step B Bounded Route Scheduling** | [ROUTES-29I4.md](ROUTES-29I4.md) | Implemented `PostCommitRouteBudget` (`20a62a0`, `faa9d55`, `e0067cf`, `package-H3`) across Idle, Social, Activity, and Co-op opportunities with oldest-due fairness, live revalidation, cancellation, and zero new timers. Passed **574/574** Node tests, **2/2** 240-case equivalence, **20/20** exact-candidate 32-agent startup (`startup-H3` + `serial-H3`, `0` inc / `0` fallback / `0` error), **3/3** 60 s Working endurance, and **2/2** 60 s Mixed endurance. |
| **29J — Final OS-Foreground Acceptance** | [FOREGROUND-29J.md](FOREGROUND-29J.md) | Passed Foreground Cards (`3/3`, `8.33%` CPU, `186.52 MiB`, `333/333` renders, `0` inc) and Foreground World (`3/3`, `21.09%` CPU vs RC.7 `23.44%`, `228.53 MiB` vs `232.60 MiB`, `700/700` renders, `0` inc). Achieved **qualified acceptance** on 30-minute endurance (`25/30` valid OS-foreground minutes, `30/30` runtime-healthy minutes, `34,722/34,722` renders, `0` inc, `0` errors, private memory `228.53 → 228.26 MiB`). |

---

## 3. Known Limitations (Must Be Preserved in RC.8 Release Notes)

1. **Qualified Foreground Endurance Acceptance:** The 30-minute OS-foreground World endurance run recorded `25/30` valid OS-foreground minutes (`6,025/6,025` exact foreground samples; longest contiguous streak `12` minutes) and `5/30` intervals excluded strictly due to external OS focus loss (`96.57%` overall foreground ownership). All `30/30` intervals remained runtime-healthy (`34,722/34,722` completed Renders, `0` errors, `-0.27 MiB` private memory delta over 30 minutes). This supports bounded memory behavior within the tested 30-minute 8-agent workload; it does **not** constitute a universal guarantee of zero memory leaks across arbitrary workloads or durations.
2. **Hardware & Platform Scope:** Native validation used one Windows 11 Pro machine (Ryzen 7 5700X3D, 31.93 GiB RAM, `150%` DPI, Herdr Desktop `0.1.21`, `herdr-core` `0.1.23`). Slower CPUs, different DPI settings, macOS, Linux, and other Herdr versions remain unverified. Do not claim universal interruption-free behavior across all hardware or populations.
3. **Occasional Expensive Individual Route Operations:** Single `findExpandedRoute` calls in dense or long cross-island paths were measured up to `24.54 ms` natively. Because a single route call executes synchronously once dispatched, it can consume a large fraction of a frame even under bounded scheduling.
4. **Soft Scheduling Budget Limitations:** `PostCommitRouteBudget` uses a cooperative soft budget (`6 ms` target, bounded ops per Render), not a preemptive execution timeout. It prevents multi-call bursts from stacking in one Render, but cannot preempt a single already-started expensive route call.
5. **Completed `51.11 ms` Render Observation (`29iZ-H332mr1t`):** One 32-agent Mixed remount Render recorded `51.11 ms` wall-clock `performance.now()` elapsed time while completing cleanly (`116/116` paired, `0` incomplete, `0` fallback, `0` errors). Under the original acceptance criteria, wall-clock duration includes OS thread-scheduling jitter and differs from host callback interruption; the mandatory no-interruption and no-fallback gates passed, while single-call wall-clock headroom remains tight under 32-agent Mixed load.
6. **Four-Agent Startup Slice Soft-Target Exceedance:** Individual 4-agent cold startup slices in `WorldStartup` occasionally exceeded their internal soft target on dense mixed layouts while staying within the host Task budget and 4-second loading deadline.
7. **Cooperative Watchdog Scheduling Latency:** The 4-second loading watchdog checks elapsed time cooperatively between startup slices and post-`observe()` boundaries; if a host-side stall delays scheduling, failure presentation occurs on the next cooperative check rather than at an exact millisecond interrupt.
8. **Existing Runtime & Host Constraints Retained:** Native per-app GPU/presented FPS measurement remains unsupported by the harness; declared parent hierarchy, remote hierarchy navigation, Card virtualization, and visibility-aware rendering remain deferred; upstream Windows transparency/blur guards, native terminal `Ctrl + wheel` limits, and bottom-edge swimmer pickup sensitivity remain unchanged from RC.7.

---

## 4. RC.8 Release Readiness Plan (`v0.1.0-rc.8` — *World Performance & Stability Update*)

### 4.1 Artifact Identity & Version Surface Audit

**Critical Rule:** `package-H3` (`pixel-mine-v0.1.0-rc.7.zip`, SHA-256 `6CA60B54...`) carries the RC.7 filename and RC.7 release docs. It **must not** be renamed or published unchanged as `v0.1.0-rc.8`.

To build the official `v0.1.0-rc.8` archive, only the following **non-runtime** packaging, installer, and documentation surfaces need to be updated in a dedicated release-prep commit on top of `e0067cf`:

| File | Required RC.8 Update | Affects Runtime (`mods/`, `layouts/`, `themes/`)? |
| --- | --- | --- |
| `docs/RELEASE-NOTES-v0.1.0-rc.8.md` | Finalize user-facing RC.8 release notes (draft ready in this checkpoint) | No |
| `scripts/package-release.py` | Update default `--name` to `pixel-mine-v0.1.0-rc.8`; include `docs/RELEASE-NOTES-v0.1.0-rc.8.md` in packaged docs allowlist | No |
| `scripts/install_pixel_mine.py` | Add verified RC.7 archive SHA-256 (`4006047D159CDB71461B82CCFE56B192154F83C73ED38769C77281D929FDDD0E`) and scoped RC.7 → RC.8 `UPGRADE_ORDER` for the exact 7 `mods/pixel-mine/` files | No |
| `tests/install/` & `tests/public-packaging.test.mjs` | Extend installer tests for RC.7 → RC.8 upgrade, drift refusal, and rollback; verify RC.8 packaged doc entry | No |
| `CHANGELOG.md`, `README.md`, `RECIPE.md` | Add `v0.1.0-rc.8` summary, release-notes link, and RC.7 → RC.8 upgrade/rollback commands | No |
| `.github/workflows/ci.yml` | Already generic (`--name ci-verify`); no hardcoded RC.7 string — verify unchanged | No |

### 4.2 Artifact Equivalence & Regression Verification Plan (RC.8 vs `package-H3`)

When the RC.8 archive (`pixel-mine-v0.1.0-rc.8.zip`) is built deterministically:
1. **Byte-for-Byte Runtime Equivalence Check:** Compare every entry under `mods/`, `layouts/`, `themes/`, and `art/` between `pixel-mine-v0.1.0-rc.8.zip` and validated `package-H3` (`6CA60B54...`). All `mods/*`, `layouts/*`, `themes/*`, and `114` PNG entries must match **100% byte-for-byte** (identical SHA-256 digests).
2. **Expected Archive Delta:** Only non-runtime documentation entries (`docs/RELEASE-NOTES-v0.1.0-rc.8.md`, `README.md`, `RECIPE.md`, `CHANGELOG.md`) and archive manifest metadata may differ from `package-H3`.
3. **Regression Gate if Any Runtime Byte Differs:** If any file under `mods/`, `layouts/`, or `themes/` differs from `package-H3` by even a single byte, Phase 29I.4/29J acceptance **does not transfer automatically** — full automated tests plus native startup/endurance regression validation must be rerun before release.
4. **Toolchain Compression Note (Phase 28 Precedent):** Verify deterministic double-build match locally and verify decompressed entry-by-entry content equivalence against GitHub Actions CI (`zlib` vs `zlib-ng`).

### 4.3 Installer Upgrade & Rollback Plan (RC.7 → RC.8)

- **Fresh Install:** Collision-safe `scripts/install_pixel_mine.py fresh` with `--archive pixel-mine-v0.1.0-rc.8.zip --sha256 <RC8_SHA256>`. Refuses existing conflicting files; writes backup/recovery journal.
- **Scoped Upgrade (RC.7 → RC.8):**
  - Verifies the user's installed baseline against official RC.7 (`4006047D159CDB71461B82CCFE56B192154F83C73ED38769C77281D929FDDD0E`) for the **7 managed files only**:
    - Replace (6): `mods/pixel-mine/main.js`, `mods/pixel-mine/scene.js`, `mods/pixel-mine/world-activities.js`, `mods/pixel-mine/world-motion-2d.js`, `mods/pixel-mine/world-social.js`, `mods/pixel-mine/world-ui-layout.js`
    - Add (1): `mods/pixel-mine/world-startup.js`
  - Refuses upgrade if any of the 6 target files has unbacked local drift.
  - Preserves `layouts/pixel-mine.json`, all 16 themes, all 114 PNGs, `mods/pixel-mine-spaces/`, `mods/pixel-mine-effects/`, `provider-scope.js`, `settings.json`, `shared.json`, character assignments, and active terminal sessions.
- **Rollback (`recover` / backup restore):** Restores the 6 backed-up RC.7 files, removes added `mods/pixel-mine/world-startup.js`, refuses to overwrite post-install drift without confirmation, and preserves all unrelated files and sessions.

### 4.4 CI & Pre-Release Validation Plan

Before tagging or publishing `v0.1.0-rc.8`:
1. `node --test tests/*.test.mjs` (`574+` tests, including new RC.7 → RC.8 installer/packaging coverage).
2. `python3 -m unittest discover -s tests/install` (fresh install, RC.7 → RC.8 upgrade, drift refusal, interrupted recovery, rollback).
3. `node --check` across all `mods/**/*.js` (`57` production JS files).
4. `python3 scripts/validate-character.py --all` (`8/8` strict characters).
5. `herdr-app check` on `mods/pixel-mine`, `mods/pixel-mine-spaces`, and `mods/pixel-mine-effects` (source + extracted archive = `6/6`).
6. Deterministic double-build packaging (`scripts/package-release.py --profile public --name pixel-mine-v0.1.0-rc.8`) + manifest/SHA-256 verification + byte-for-byte runtime comparison against `package-H3`.
7. `git diff --check` and exact-commit GitHub Actions CI (`ci.yml`) green on PR/main.

### 4.5 Personal Installation & Owner Smoke-Test Plan (Deferred Pending Approval)

Once the owner authorizes personal installation of the verified RC.8 archive:
1. Create an incremental backup of the 6 replaced `mods/pixel-mine/*.js` files in `$HOME/.config/herdr-app/` plus an executable rollback script (preserving all prior backups).
2. Install the 7 runtime files from the verified extracted RC.8 archive via native hot reload — **do not restart Herdr Desktop, `herdr-core`, or active terminals**; preserve `provider-scope.js`, `settings.json`, `shared.json`, layouts, themes, and 114 PNGs.
3. Verify installed file SHA-256 digests match the RC.8 archive, `3/3` installed `herdr-app check` pass, and host runtime error log is empty.
4. Owner physical smoke-test checklist:
   - Cards ↔ World transition shows brief `Preparing World` state (when cold) and lands cleanly in World with correct actor count and animations.
   - Hover, single-click terminal focus, click-and-drag pickup, and Escape cancellation work normally.
   - Warning badges (`! Blocked` / `! Error`), Minimal/Hidden/Full label modes, and Working Aura remain intact.
   - Classic / Hierarchy sidebar, Pomodoro, character/theme pickers, and `Ctrl + wheel` zoom behave identically to RC.7.
   - Rollback command verified ready if any issue is observed.

---

## 5. Release Readiness Checklist

- [x] Phase 29 implementation frozen at `e0067cfc03940586629f8937b95ecd84da35d860` (`package-H3`, SHA-256 `6CA60B54...`).
- [x] Automated suite (`574/574`), 240-case equivalence (`2/2`), syntax (`57/57`), characters (`8/8`), `herdr-app check` (`6/6`), and deterministic packaging verified.
- [x] Exact-candidate 32-agent native startup (`20/20`), Working endurance (`3/3`), and Mixed endurance (`2/2`) passed.
- [x] Phase 29J OS-foreground Cards (`3/3`), World (`3/3`), and qualified 30-minute endurance (`25/30` valid fg, `30/30` healthy) accepted by owner.
- [x] Phase 29 closure, RC.8 release notes draft, roadmap, project status, and handoff documented locally.
- [ ] **Owner approval** to execute RC.8 release-prep commit (packaging, installer RC.7 → RC.8 support, docs, CI dry-run, and `package-H3` byte-equivalence check).
- [ ] **Owner approval** for personal Herdr installation and physical smoke test.
- [ ] **Owner approval** to push, merge to `main`, tag `v0.1.0-rc.8`, and publish GitHub prerelease.

---

## 6. Explicit Owner Approval Request

To proceed from Phase 29K to RC.8 release execution, please confirm which next step you authorize:

1. **Authorize RC.8 Release Preparation (Local Only):** Update `scripts/package-release.py`, `scripts/install_pixel_mine.py`, `README.md`, `RECIPE.md`, `CHANGELOG.md`, and installer/packaging tests for `v0.1.0-rc.8`; build the official `pixel-mine-v0.1.0-rc.8.zip`; prove 100% byte-for-byte runtime equivalence with `package-H3`; and run the full local validation suite (no personal install, no push/publish yet).
2. **Or Authorize Release Preparation + Personal Installation** in sequence (still no push/tag/publish until your physical smoke-test sign-off).

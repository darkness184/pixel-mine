# Phase 29I / 29I.1 — Continuation & Owner-Review Handoff

**Updated:** 2026-12-11
**Repository:** `C:\Users\youto\pixel-mine-public-v0.1.0-rc1\pixel-mine`
**Branch:** `feat/native-agent-hierarchy`
**Frozen Implementation Checkpoint Commit:** `bf53d0bd90f5584d01bf436deb059e056a78c87e` (`feat(world): implement staged World startup and loading recovery (Phase 29I)`)
**Final Archive SHA-256:** `C2BB3D8F3E7137075A50BC1A185063E2BE11E5DA2025FB3B7A040626BFF7ED36` (`209` files, `17,602,991` bytes)
**Phase 29I.1 Gate Status:** **STOPPED FOR OWNER REVIEW — EXACT-CANDIDATE 32-AGENT MIXED DIRECT STARTUP GATE FAILED**

## 1. Frozen Implementation & Package R vs Package F Verification

- **Implementation commit (`bf53d0b`):** Freezes `mods/pixel-mine/main.js`, `mods/pixel-mine/world-motion-2d.js`, `mods/pixel-mine/world-startup.js`, `scripts/package-release.py`, `scripts/build-public-snapshot.py`, `tests/public-packaging.test.mjs`, `tests/world-startup.test.mjs`, `tests/world-startup-motion.test.mjs`, and staged deletion of experiment-only `tests/workplace-route-memo.test.mjs` (preserved in `685ce04`; zero production regression coverage removed).
- **Package R vs Package F:** `208 / 209` files are byte-for-byte identical. Only `mods/pixel-mine/world-startup.js` differs (`R = 28AB5CD9...`, `2,947 B` vs `F = 4490017F...`, `3,073 B`) by the 4-line post-`observe()` deadline check inside `valid()`.

## 2. Exact-Candidate (`package-F` / `bf53d0b`) Gate Results

| Gate | Cohort | Result |
| --- | --- | --- |
| Automated regression & packaging | `568` Node, `2` equiv, `20` bench, `7` install, `4` seam, `57` syntax, `8` chars, `6` `herdr-app check`, deterministic ZIP | **PASS** |
| Native lifecycle & Return to Cards | `scratch/phase29i/lifecycle-F` | **PASS** (`errors: []`) |
| Uninstrumented 32-agent startup (`startup-F`) | `6` runs (`md1c`, `mr1c`, `mt1c`, `wd1c`, `wr1c`, `wt1c`) | **5 / 6 PASS, 1 FAIL (`29i-F32md1c` Mixed direct hit `render-fallback` on `warm.png` after all 32 actors committed)** |
| Sequential Render-traced 32-agent startup (`serial-F`) | `14` runs (`md1t..3t`, `mr1t`, `mt1t..3t`, `wd1t..3t`, `wr1t`, `wt1t..3t`) | **13 / 14 PASS, 1 FAIL (`29iZ-F32md2t` Mixed direct had `wRnd = 70 / 69`, `wInc = 1` at `n = 54`, `at = 4635.9 ms`, `wMax = 47.01 ms`)** |
| Exact-candidate 60 s dense endurance (`endurance-F`) | Gated on startup acceptance | **SKIPPED / GATED** (prior `package-R` `endurance-R` 3/3 evidence retained separately, not transferred to `F`) |
| Foreground Cards & 30-min OS-foreground endurance | Physical owner activation | **PENDING** |

## 3. Root Cause of the Failed Gate & Decision Needed

- **Staged planner (`WorldStartup`) succeeded** in every run (`32/32` actors committed; `32` Working runs have `max = 23.66 ms`, >26 ms below the 50 ms budget).
- **32-agent Mixed** renders **16 full-size `! Blocked` / `! Error` warning badges** + 16 compact labels per `Mine.render()`, leaving only `1.6–6.2 ms` of headroom below Herdr's 50 ms QuickJS Render ceiling (`max = 46.1–48.4 ms`). Normal OS jitter therefore causes intermittent post-commit `Mine.render()` interruptions even with **zero instrumentation** (`29i-F32md1c`).
- Per Phase 29I.1 constraints, no unapproved optimization was introduced.

## 4. Evidence Locations

- Exact candidate failed evidence: `scratch/phase29i/startup-F/29i-F32md1c/warm.png`, `scratch/phase29i/startup-F/29i-F32md1c/result.json`, `scratch/phase29i/serial-F/29iZ-F32md2t/result.json`.
- Exact candidate passing evidence: `scratch/phase29i/startup-F/`, `scratch/phase29i/serial-F/`, `scratch/phase29i/lifecycle-F/`, `scratch/phase29i/package-handoff-verified/`.
- Preserved prior cohorts (not transferred): `scratch/phase29i/serial-R/`, `scratch/phase29i/endurance-R/`, `scratch/phase29i/startup-R/`, `scratch/phase29i/startup-M/`, `scratch/phase29i/startup-P/`, `scratch/phase29i/startup-Q/`, `scratch/phase29i/failure-retry/`.

## 5. Phase 29I.2 Investigation Checkpoint (2026-12-11 — Docs Only, Zero Production Edits)

- **Full Report:** `docs/phase-29/RENDER-29I2.md`
- **Confirmed Root Cause (Two-Factor Additive Bottleneck):**
  1. **`layoutStageLabels()` unconditional per-frame recomputation** scales linearly with warning badges (`2.64 ms` at `0` warn → `6.74 ms` at `8` warn → `10.45 ms` at `16` warn → `13.13 ms` at `32` warn, max `15.87 ms`) and reallocates/sorts obstacle geometry inside every radial scan (`tryPlace`).
  2. **Synchronous Idle/Social/Activity route planning inside `Mine.render()`** (`motionSync` max `24.18 ms`, `socialAct` max `24.77 ms` when `Idle = 8` vs `<= 1.56 ms` when `Idle = 0`) stacks onto the `10–15 ms` `layoutStageLabels()` baseline in 32 Mixed to cross Herdr's 50 ms Render ceiling (`47.3–50+ ms`).
  3. **Ruled Out:** Warning badge GPUI element construction (`stageActorLabel` = `1.26–1.43 ms`, only `+0.17 ms` for 32 warning badges) and `WorldStartup` staged planner (committed 32/32 actors cleanly).
- **Recommended Minimal Fix (Pending Owner Approval):**
  - **Step A:** Exact-input reuse of the pure plain-JS `placedLabels` `Map` in `layoutStageLabels()`/`worldStageScene()` + single incrementally-sorted obstacle array per pass (`mods/pixel-mine/world-ui-layout.js`, `mods/pixel-mine/scene.js`). Zero GPUI node retention, zero visual reduction, zero planner changes.
  - **Step B (only if needed after measuring Step A):** Bound synchronous per-Render Idle/Social/Activity `findExpandedRoute` calls to 1 per frame in `Mine.mineWorld()`.
- **Raw Evidence:** `scratch/phase29i2/{profile_29i2.py, 29i2-W32_0warn, 29i2-M8w_8warn, 29i2-M16w_16warn, 29i2-B32w_32warn}`.

## 6. Phase 29I.3 Checkpoint — Step A (A1 + A2) Implemented & Validated (2026-12-11)

- **Full Report:** `docs/phase-29/LABELS-29I3.md`
- **Frozen Step A Commit:** `399a6f09d974dcc81c35d553c63a39bc2826f779` (`perf(world): incremental obstacle sorting and exact-input label layout reuse (Phase 29I.3 Step A)`)
- **Exact Candidate Archive (`package-G`):** `209` files, `17,604,105` bytes, SHA-256 `9A6BF4A8CDCDBC53760D7461580E47822D1D3AE039CCAAC597AB8A281D18C87C` (`571/571` Node tests, `57/57` syntax, `8/8` chars, `6/6` `herdr-app check`, `114` PNGs, `16` themes, `5` timers).
- **Exact-Candidate Native Results (`package-G`):**
  - `startup-G` (uninstrumented): **6 / 6 PASS** (`0` fallbacks, `0` errors — improved from `5 / 6` on `package-F`).
  - `serial-G` (Render-only traced): **13 / 14 PASS, 1 FAIL** (`29iZ-G32md2t` Mixed direct had `wRnd = 63 / 62`, `wInc = 1` at `n = 52`, `at = 4603.4 ms`, `wMax = 46.87 ms`).
  - `endurance-G`: **SKIPPED / GATED** on the failed `29iZ-G32md2t` startup gate.
- **Step B Status:** **NOT IMPLEMENTED** — bounded post-commit route-scheduling design (with timing, fairness/oldest-due cursor, RNG, activity-selection, and starvation analysis) documented in `docs/phase-29/LABELS-29I3.md` for owner review.

## 7. Phase 29I.4 Checkpoint — Step B Bounded Route Scheduling PASSED All Native Gates (2026-12-11)

- **Full Report:** `docs/phase-29/ROUTES-29I4.md`
- **Exact Implementation Checkpoint:** `e0067cfc03940586629f8937b95ecd84da35d860` (`20a62a0` Step B + `faa9d55` & `e0067cf` scope fixes, preserving Step A `399a6f0` and staged World startup `bf53d0b`).
- **Exact Candidate Archive (`package-H3`):** `209` files, `17,606,263` bytes, SHA-256 `6CA60B54C01C3CCA20DD596D87F5AEEF63CD5D5E994BF038DC98DEFBDBE0C9F4` (`574/574` Node tests, `2/2` 240-case cold-start equivalence, `57/57` syntax, `8/8` chars, `6/6` `herdr-app check`, `114` PNGs, `16` themes, `5` timers).
- **Exact-Candidate Native Validation (`package-H3`):**
  - `startup-H3` (uninstrumented): **6 / 6 PASS** (`0` fallbacks, `0` errors).
  - `serial-H3` (Render-only traced): **14 / 14 PASS** (`0` incomplete renders, `0` fallbacks, `0` errors, `32/32` actors across all 14 runs including `md1t`–`md3t`).
  - `endurance-H3` (Working `3 × 60 s`): **3 / 3 PASS** (`1398/1398`, `1396/1396`, `931/931` steady renders, `0` inc, `P95 = 13.56–13.78 ms`, `max = 19.77–20.40 ms`, `0` errors).
  - `endurance-H3-mixed-traced` (Mixed `60 s` with `routeBudgetStats()`): **PASS** (`131/131` warm + `1550/1550` steady, `0` inc, steady `P95/max = 21.15 / 33.32 ms`, `185` ops across `idle: 8, social: 153, activity: 15, coop: 9`, `maxPending = 1`, `0` errors).
- **Optimization Stopped:** Per Section 7 Stop Policy, no further performance optimization is planned.

## 8. Phase 29J Checkpoint — Final OS-Foreground Acceptance (2026-12-12 — Docs Only, Zero Production Edits)

- **Full Report:** `docs/phase-29/FOREGROUND-29J.md`
- **Verified Exact Candidate:** `e0067cfc03940586629f8937b95ecd84da35d860` / `package-H3` (SHA-256 `6CA60B54C01C3CCA20DD596D87F5AEEF63CD5D5E994BF038DC98DEFBDBE0C9F4`), zero production changes.
- **Foreground Cards (`3 × 12 s`):** **PASS** — `3/3` valid (`147/147` exact foreground, `8.33%` CPU, `186.52 MiB` private, `175.12 MiB` working set, `333/333` renders, `0` inc, `P95 3.21 ms`, `0` errors).
- **Foreground World (`3 × 12 s`):** **PASS** — `3/3` valid (`147/147` exact foreground, `21.09%` CPU vs RC.7 `23.44%`, `228.53 MiB` private vs RC.7 `232.60 MiB`, `187.34 MiB` working set vs RC.7 `186.60 MiB`, `700/700` renders, `0` inc, `P95 6.54 ms`, `0` errors).
- **30-Minute OS-Foreground World Endurance (`30 × 60 s`):** **CONDITIONAL PASS (25/30 valid OS-foreground minutes; 30/30 runtime-healthy)** — `25/30` valid foreground minutes (`6,025/6,025` samples; `5/30` excluded strictly for external OS focus loss: `09, 14, 15, 17, 18`), `34,722/34,722` renders across all 30 minutes (`0` inc, `0` errors, `0` fallbacks), CPU median `21.51%`, private memory `228.53 → 228.26 MiB` (`-0.27 MiB` drift), Render P95 `6.53 ms` (max single `36.47 ms`), `470` route ops across all 4 kinds (`idle: 101, social: 38, activity: 322, coop: 9`).
- **Raw Evidence:** `scratch/phase29j/{session.json, status.json, foreground-trials.jsonl, *.png, run_all_29j.py, analyze_29j.py, cleanup_29j.py}` (isolated `PID 12888` and temp dir cleaned up automatically; personal Herdr and RC.7 untouched).

## 9. Phase 29K Closure & Next Exact Action (2026-12-13)

- **Phase 29 Status:** **CLOSED (QUALIFIED ACCEPTANCE)** — Performance optimization is stopped. See [CLOSURE-29K.md](CLOSURE-29K.md) and [RELEASE-NOTES-v0.1.0-rc.8.md](../RELEASE-NOTES-v0.1.0-rc.8.md).
- **Accepted Candidate:** `e0067cfc03940586629f8937b95ecd84da35d860` (`package-H3`, SHA-256 `6CA60B54C01C3CCA20DD596D87F5AEEF63CD5D5E994BF038DC98DEFBDBE0C9F4`).
- **Next Exact Action:** Await explicit owner authorization to execute RC.8 release preparation (version/packaging/installer RC.7 → RC.8 updates, byte-for-byte `package-H3` runtime equivalence check, local CI validation, and optional personal smoke test). Do not install, push, merge, tag, or publish before approval.

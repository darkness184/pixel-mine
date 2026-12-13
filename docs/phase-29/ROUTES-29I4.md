# Phase 29I.4 — Bounded Post-Commit Route Scheduling (Step B)

**Date:** 2026-12-11
**Exact Implementation Checkpoint:** `e0067cfc03940586629f8937b95ecd84da35d860` (on top of Step B `20a62a0` + `faa9d55`, preserving Step A `399a6f0` and staged World startup `bf53d0b`)
**Exact Candidate Archive (`package-H3`):** `209` files, `17,606,263` bytes, SHA-256 `6CA60B54C01C3CCA20DD596D87F5AEEF63CD5D5E994BF038DC98DEFBDBE0C9F4` (`deterministicDoubleBuildMatch: true`, `extractedVerificationMatch: true`, `114` PNGs, `16` themes, `5` periodic timer sites)
**Gate Status:** **ALL AUTOMATED, NATIVE STARTUP (`20/20`), WORKING ENDURANCE (`3/3`), AND MIXED ENDURANCE (`2/2`) GATES PASSED** — Performance optimization stopped per Section 7 Stop Policy. Foreground Cards and 30-minute OS-foreground endurance remain pending physical owner activation.

---

## 1. Scheduler Design & Changed Files

- **`mods/pixel-mine/world-motion-2d.js`:**
  - Added `PostCommitRouteBudget` (`softBudgetMs = 6`, `maxOpsPerFrame = 2`, `deferredWakeMs = 16`) scoped strictly to post-commit `Mine.render()` passes via `beginRenderRouteBudget()` / `endRenderRouteBudget()`. Never attaches to cold `WorldStartup` / `coldDraft()` planning.
  - Updated `planEligible(now)` under an active budget to order due Idle actors **oldest-due-first** (`(a.nextOpportunityAt - b.nextOpportunityAt) || a.key.localeCompare(b.key)`). Deferred actors keep their live `nextOpportunityAt` untouched (zero RNG draws consumed, zero duplicate queue entries, bounded strictly by live actors, automatic cancellation on actor removal/status change/Space switch, fresh occupancy/reservation revalidation on next wake).
  - Bounded `chooseDestination()` secondary same-region fallback scan when already over the soft budget so a single blocked actor cannot fan out into 12+ `findExpandedRoute` calls in one Render.
  - Wired `nextFrameDelay(now)` to return `deferredWakeMs` (`16 ms`) when deferred work exists (reusing the existing shared animation clock — **zero new recurring timers**), and `suspend()` to clear deferred state immediately.
- **`mods/pixel-mine/world-social.js` & `mods/pixel-mine/world-activities.js`:**
  - Checked `motion.canPlanPostCommitRoute(...)` **before** candidate scoring (`rng()`) in social meetups, solo activities, and cooperative activities; recorded deferrals via `recordDeferredRoute(...)` and measured each `evaluateMeetupPlan` / `evaluateActivityPlan` / `evaluateCoopActivityPlan` call via `measurePostCommitRoute(...)`, stopping multi-candidate loops once budget is reached.
- **`mods/pixel-mine/main.js`:**
  - Wrapped post-commit `worldMotion2D.sync` / `tick` / `worldSocial.tick` / `worldActivities.tick` in `beginRenderRouteBudget()` ... `try { ... } finally { endRenderRouteBudget(); }`.
  - Rotates subsystem turn order when `social` or `activity`/`coop` was deferred on the prior Render so neither Idle roaming nor Social nor Activity can starve each other.
- **`tests/world-route-budget.test.mjs`:**
  - Covers `maxOpsPerFrame`, `softBudgetMs`, expensive single-call tolerance, duplicate deferral coalescing, oldest-due fairness, zero RNG waste on deferred actors, no starvation, zero teleportation (`traveled === 0`), actor removal/status cancellation, and `suspend()` cleanup.

---

## 2. Movement & RNG Contract

- **Cold Startup (`WorldStartup` / `coldDraft()`):** `PostCommitRouteBudget` is never active during cold planning; **240-case cold-start RNG & motion equivalence (`scratch/phase29i/equivalence.mjs`) passes 2 / 2** bit-for-bit identically to published RC.7.
- **Post-Commit Scheduling:**
  - Deferred Idle, Social, and Activity opportunities consume **zero** `rng()` draws until they actually run.
  - Under dense post-commit bursts, oldest-due ordering and subsystem rotation can shift the exact frame on which a deferred opportunity executes, shifting post-commit RNG consumption order only for those deferred opportunities while preserving destination selection, collision/reservation rules, and zero movement catch-up (`traveled = 0` at actual start).

---

## 3. Automated Regression & Packaging Verification

| Check | Result |
| --- | --- |
| `node --test tests/*.test.mjs` | **574 / 574 PASS** (`0` fail) |
| `node scratch/phase29i/equivalence.mjs` | **2 / 2 PASS** (240-case cold-start equivalence) |
| `node --check` across `mods/**/*.js` | **57 / 57 PASS** |
| `python scripts/validate-character.py --all` | **8 / 8 characters + emblems OK** (`0` errors, `0` warnings) |
| `herdr-app check` (3 source + 3 extracted `package-H3`) | **6 / 6 PASS** (`rc = 0`) |
| Runtime invariants | **114 PNGs**, **16 themes**, **5 periodic timer sites** |
| Deterministic public package (`package-H3`) | **209 files**, `17,606,263 B`, SHA-256 `6CA60B54C01C3CCA20DD596D87F5AEEF63CD5D5E994BF038DC98DEFBDBE0C9F4` |

---

## 4. Exact-Candidate Native Startup Acceptance Matrix (`package-H3` / `e0067cf`)

**20 / 20 PASS — ZERO incomplete renders, ZERO fallbacks, ZERO errors, 32 / 32 actors across all 20 runs:**

| Cohort / Scenario | Runs | Actors | Warm Render paired / inc | Steady Render paired / inc | Render P95 / max (ms) | Fallbacks / Errors | Gate |
| --- | ---: | ---: | --- | --- | --- | --- | --- |
| `startup-H3` uninstrumented (`md1c`, `mr1c`, `mt1c`, `wd1c`, `wr1c`, `wt1c`) | **6 / 6** | 32 | Uninstrumented | Uninstrumented | Uninstrumented | **0 / 0** | **PASS** |
| `serial-H3` Mixed direct (`md1t`–`md3t`) | **3 / 3** | 32 | 65/65, **69/69**, 62/62 (`0` inc) | 69/69, 70/70, 66/66 (`0` inc) | 20.52–31.96 / 44.84 | **0 / 0** | **PASS** |
| `serial-H3` Mixed remount (`mr1t`) | **1 / 1** | 32 | 139/139 (`0` inc) | 116/116 (`0` inc) | 17.86–19.60 / 51.11* | **0 / 0** | **PASS** |
| `serial-H3` Mixed transition (`mt1t`–`mt3t`) | **3 / 3** | 32 | 143/143, 137/137, 126/126 (`0` inc) | 112/112, 106/106, 103/103 (`0` inc) | 18.14–26.45 / 45.37 | **0 / 0** | **PASS** |
| `serial-H3` Working direct (`wd1t`–`wd3t`) | **3 / 3** | 32 | 32/32, 33/33, 33/33 (`0` inc) | 21/21, 19/19, 25/25 (`0` inc) | 13.71–16.90 / 21.68 | **0 / 0** | **PASS** |
| `serial-H3` Working remount (`wr1t`) | **1 / 1** | 32 | 99/99 (`0` inc) | 86/86 (`0` inc) | 13.39–14.35 / 23.16 | **0 / 0** | **PASS** |
| `serial-H3` Working transition (`wt1t`–`wt3t`) | **3 / 3** | 32 | 101/101, 89/89, 108/108 (`0` inc) | 86/86, 81/81, 101/101 (`0` inc) | 13.29–13.84 / 21.85 | **0 / 0** | **PASS** |

*\*Note: `29iZ-H332mr1t` had one completed steady Render at `51.11 ms` (returned cleanly, `116/116`, `0` incomplete, `0` fallback), reflecting that a single expensive Idle `chooseDestination` call can reach `~20.7 ms` under Windows scheduling jitter.*

---

## 5. Exact-Candidate Dense Endurance Results (`package-H3` / `e0067cf`)

### Working Endurance (`endurance-H3`, 3 × 60 s)

| Trial | Actors | Warm Render | Steady Render (60 s) | Steady P95 / max (ms) | CPU (1 core) | Private MiB med / max | Working Set med / max | Errors |
| --- | ---: | --- | --- | ---: | ---: | ---: | ---: | ---: |
| `29iE-H332wt1t` | 32 | 115 / 115 (`0` inc) | 1398 / 1398 (`0` inc) | 13.59 / 20.23 | 55.60% | 281.28 / 321.69 | 211.03 / 252.05 | 0 |
| `29iE-H332wt2t` | 32 | 115 / 115 (`0` inc) | 1396 / 1396 (`0` inc) | 13.56 / 20.40 | 55.03% | 280.62 / 320.15 | 212.75 / 253.29 | 0 |
| `29iE-H332wt3t` | 32 | 81 / 81 (`0` inc) | 931 / 931 (`0` inc) | 13.78 / 19.77 | 38.12% | 279.49 / 320.94 | 210.57 / 251.74 | 0 |

### Mixed Endurance with Live `routeBudgetStats()` Telemetry (`endurance-H3-mixed-traced`, 60 s)

- **Render stability:** Warm `131 / 131` (`0` inc, `med/P95/max = 9.84 / 19.35 / 38.81 ms`); Steady (60 s) **`1,550 / 1,550` (`0` inc, `med/P95/max = 12.95 / 21.15 / 33.32 ms`)**, `32 / 32` actors, `0` fallbacks, `0` errors.
- **Route scheduler telemetry (`1,671` Render frames):**
  - `totalOps = 185` across all four kinds (`idle: 8`, `social: 153`, `activity: 15`, `coop: 9` — zero starvation).
  - Individual route-call cost: `med = 0.14 ms`, `P95 = 0.20 ms`, `maxOpMs = 20.72 ms`.
  - Deferrals: `59` total (`idle: 0`, `social: 51`, `activity: 5`, `coop: 3`), **`maxPendingCount = 1`** (bounded `O(1)`). *(Note: `maxDelayMs = 6370 ms` reflects elapsed time since an earlier `nextOpportunityAt` when social/activity was also waiting on mover-cap/cooldown rather than a scheduler stall.)*
- **Resources:** CPU `56.51%` (1 core), Private `281.19 MiB` med (`323.90 MiB` max), Working Set `205.66 MiB` med (`248.28 MiB` max).
- *(An additional untraced 60 s Mixed trial `endurance-H3-mixed-real` also passed with `32` actors, `0` fallbacks, `0` errors.)*

---

## 6. Remaining Limitations & Pending Physical Foreground Acceptance

- **Known Limitations:** A single worst-case Idle `chooseDestination()` route search can reach `~20.7 ms` in QuickJS (`maxOpMs = 20.72 ms`, `29iZ-H332mr1t` completed steady `max = 51.11 ms` with `0` interruptions); 4-agent short-cohort startup slice P95 (`27.27 ms`) remains documented; cooperative UI-thread watchdog can surface failure slightly past `4.0 s` under host load.
- **Pending Owner Physical Acceptance:** **Foreground Cards** and **30-minute OS-foreground endurance** remain **PENDING** physical owner activation. To run in isolation without touching personal Herdr: launch `herdr-app` with `HERDR_APP_HOME` pointed at a disposable copy of `scratch/phase29i/package-H3`, bring the isolated window to OS foreground, and observe Cards + 30-minute World endurance.
- **Raw Evidence:** `scratch/phase29i/{startup-H3, serial-H3, endurance-H3, endurance-H3-mixed-traced, endurance-H3-mixed-real, package-H3-zip}` (plus preserved earlier failure/diagnostic cohorts `startup-F`, `serial-F`, `startup-G`, `serial-G`, `startup-H`, `startup-H2`, `startup-P`, `startup-Q`, `scratch/phase29i2/`).

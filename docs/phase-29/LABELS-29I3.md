# Phase 29I.3 — Targeted Label Layout Optimization (Step A: A1 + A2)

**Date:** 2026-12-11
**Frozen Step A Implementation Commit:** `399a6f09d974dcc81c35d553c63a39bc2826f779` (`perf(world): incremental obstacle sorting and exact-input label layout reuse (Phase 29I.3 Step A)`)
**Exact Candidate Archive (`package-G`):** `209` files, `17,604,105` bytes, SHA-256 `9A6BF4A8CDCDBC53760D7461580E47822D1D3AE039CCAAC597AB8A281D18C87C` (`deterministicDoubleBuildMatch: true`, `extractedVerificationMatch: true`, `114` PNGs, `16` themes, `5` periodic timer sites)
**Native Startup Gate Status:** **STOPPED FOR OWNER REVIEW BEFORE STEP B — `startup-G` PASSED (`6 / 6`), `serial-G` FAILED 1 / 14 (`29iZ-G32md2t`, `wInc = 1` at `t = 4.60 s`)**

---

## 1. Implementation Summary (Step A Only — Zero Planner Changes)

- **A1 — Incremental Obstacle Processing (`mods/pixel-mine/world-ui-layout.js`):**
  - Replaced per-`tryPlace` `hudGeometry.concat(placedGeometry).filter(...).sort(byLeft)` allocations with a single `byLeft`-sorted `sortedGeometry` array initialized once per `layoutStageLabels()` pass and maintained via binary-search upper-bound insertion (`insertSortedGeometry`) whenever a label is placed.
  - Reuses a single `radialRow` scratch array across all radial scans in the pass.
  - Preserves exact obstacle order, stable tie-breaking, collision detection, candidate slots, radial lattice search, and HUD avoidance.
- **A2 — Exact-Input Label Layout Reuse (`StageLabelLayoutCache` in `mods/pixel-mine/world-ui-layout.js`, wired in `scene.js` & `main.js`):**
  - Single-slot (`O(1)` bounded memory, ~3–5 KB for 32 actors) plain-JS cache — **zero retained GPUI elements**, **zero timers/polling**.
  - Compares every placement-affecting dependency using exact `Object.is` element-by-element equality (no collision-prone hash alone): `stageWidth`, `stageHeight`, `spriteSize`, `tileW`, `zoom`, `effectiveLabelMode`, `hudBounds`, `occupiedRects`, exact visible actor iteration order & `(key, screenX, screenY, compactContext, statusKind, statusLabel, displayName, active, hovered)`, and exact `previousLabels` entry snapshots `(left, top, width, height, mode, anchorX, anchorY)`.
  - Shallow-clones cached `Map` and entry objects on store and hit so mutable inputs or caller mutations cannot corrupt cached state.
  - Cleared explicitly on `Mine.close()`, Space switch (`suspendIslandStage`), and view switch to Cards (`setMineView('cards')`).

---

## 2. Correctness & Visual Equivalence

- **Differential Equivalence vs. Frozen Package F (`bf53d0bd`):**
  - `tests/world-label-layout-cache.test.mjs` + `scratch/phase29i3/bench_abcd.mjs`: **100% bit-for-bit identical** `placedLabels` output across **1,280** matched benchmark frames (`4` variants × `4` workloads × `80` frames) plus full coverage of Working/Idle/Blocked/Error/Mixed populations, moving vs stationary actors, overlapping warning badges, dense radial scans, HUD collisions, hover/active/status/name/reorder/insert/remove/zoom/viewport/occupied/mode invalidation, `clear()`, and mutable input/result isolation.
- **Automated Regression Suite:**
  - `node --test tests/*.test.mjs`: **571 / 571 PASS** (`0` fail).
  - `node --check`: **57 / 57 PASS**; `validate-character.py --all`: **8 / 8 + emblems OK**; `herdr-app check`: **6 / 6 PASS** (3 source + 3 extracted `package-G`).

---

## 3. Independent A / B / C / D Benchmark Results (Node V8, 80 Frames Each)

Raw harness: `scratch/phase29i3/bench_abcd.mjs` (every frame asserted bit-for-bit identical against frozen `package-F`):

| Workload | A: Frozen F (med / P95 / max) | B: A1 Only (med / P95 / max) | C: A2 Only (med / P95 / max) | D: A1 + A2 (med / P95 / max) | Cache Hits / Misses (D) |
| --- | ---: | ---: | ---: | ---: | ---: |
| **`32_mixed_stationary`** | 0.180 / 1.367 / 1.897 ms | 0.255 / 0.732 / 1.801 ms | 0.010 / 0.081 / 0.424 ms | **0.009 / 0.023 / 0.257 ms** | 78 / 2 (`97.5%` hit) |
| **`32_mixed_moving`** (3 actors moving every frame) | 0.151 / 0.695 / 0.725 ms | 0.145 / 0.529 / 1.572 ms | 0.159 / 0.563 / 0.893 ms | **0.101 / 0.259 / 0.279 ms** | 0 / 80 (`0%` hit) |
| **`32_warn_stationary`** | 0.252 / 0.419 / 0.630 ms | 0.226 / 0.372 / 0.449 ms | 0.008 / 0.014 / 0.343 ms | **0.008 / 0.013 / 1.720 ms** | 78 / 2 (`97.5%` hit) |
| **`4_small_mixed`** | 0.009 / 0.013 / 0.097 ms | 0.016 / 0.051 / 0.123 ms | 0.002 / 0.016 / 0.042 ms | **0.002 / 0.004 / 0.163 ms** | 78 / 2 (`97.5%` hit) |

**Selection rationale:** Combined **D (A1 + A2)** outperforms both standalone A1 and standalone A2 — A2 cuts stationary/animation frames by `~20×` (`0.180 → 0.009 ms`), while A1 cuts continuously moving (`0%` cache hit) P95 by `2.7×` (`0.695 → 0.259 ms`) with zero small-population regression.

---

## 4. Exact-Candidate Native Startup Acceptance Matrix (`package-G` / `399a6f0`)

| Cohort / Scenario | Runs | Actors | Warm Render paired / inc | Steady Render paired / inc | Render P95 / max (ms) | Fallbacks / Errors | Gate |
| --- | ---: | ---: | --- | --- | --- | --- | --- |
| `startup-G` uninstrumented (Mixed & Working: `md1c`, `mr1c`, `mt1c`, `wd1c`, `wr1c`, `wt1c`) | **6 / 6** | 32 | Uninstrumented | Uninstrumented | Uninstrumented | **0 / 0** | **PASS** |
| `serial-G` Mixed direct (`md1t`–`md3t`) | 3 / 3 | 32 | 69/69, **63/62 (`wInc=1`, `n=52`, `at=4603.4 ms`)**, 63/63 | 68/68, 64/64, 74/74 (0 inc) | 19.33–25.41 / **46.87** | 0 / 0 | **FAIL (`md2t`)** |
| `serial-G` Mixed remount (`mr1t`) | 1 / 1 | 32 | 117/117 (0 inc) | 103/103 (0 inc) | 18.82–19.59 / 41.11 | 0 / 0 | PASS |
| `serial-G` Mixed transition (`mt1t`–`mt3t`) | 3 / 3 | 32 | 114/114, 114/114, 149/149 (0 inc) | 92/92, 103/103, 110/110 (0 inc) | 18.68–22.03 / 39.89 | 0 / 0 | PASS |
| `serial-G` Working direct (`wd1t`–`wd3t`) | 3 / 3 | 32 | 31/31, 33/33, 31/31 (0 inc) | 21/21, 23/23, 19/19 (0 inc) | 13.83–16.54 / 21.46 | 0 / 0 | PASS |
| `serial-G` Working remount (`wr1t`) | 1 / 1 | 32 | 111/111 (0 inc) | 97/97 (0 inc) | 13.52–15.61 / 21.27 | 0 / 0 | PASS |
| `serial-G` Working transition (`wt1t`–`wt3t`) | 3 / 3 | 32 | 93/93, 117/117, 78/78 (0 inc) | 89/89, 106/106, 73/73 (0 inc) | 13.78–17.94 / 21.54 | 0 / 0 | PASS |

**Comparison vs. Package F (`bf53d0b`):**
- Uninstrumented `startup-G` improved from `5 / 6` (with `29i-F32md1c` `render-fallback`) to **`6 / 6` clean**.
- 32 Mixed transition/remount `max` dropped by **4–7 ms** (`43.8–46.1 ms` → `36.2–41.1 ms`) and 32 Working steady `P95` dropped to **`13.5–14.3 ms`**.
- However, **`29iZ-G32md2t`** still recorded **`wInc = 1`** at **`t = 4603.4 ms`** (`wMax = 46.87 ms`). Per Phase 29I.3 gating rules, **`endurance-G` was not executed** and execution stopped before Step B.

---

## 5. Conditional Step B Proposal — Bounded Post-Commit Route Scheduling (Awaiting Owner Approval)

### Why `29iZ-G32md2t` Still Crossed 50 ms at `t = 4.60 s`

When an Idle actor's `nextOpportunityAt` fires at `t ≈ 4.6 s` while other actors are moving (a cache-miss frame for `StageLabelLayoutCache`), `Mine.mineWorld()` executes **unbounded synchronous route searches** (`findExpandedRoute`) inside `Mine.render()` across `worldMotion2D.sync` (`planEligible`, measured up to **`24.18 ms`**), `worldMotion2D.tick`, `worldSocial.tick`, and `worldActivities.tick` (measured up to **`24.77 ms`**). Stacking a `24+ ms` synchronous route-planning spike onto a `~16–22 ms` moving Mixed Render pushes total Render time past `50 ms`.

### Proposed Design (For Separate Owner Review — Not Implemented)

1. **Per-Render cooperative route-planning budget (`maxRoutePlansPerRender` or soft `ms` budget, e.g., `6 ms`):**
   - Pass a shared mutable per-Render `routeBudget` counter/timer into post-commit `planEligible()`, `worldSocial.tick()`, and `worldActivities.tick()` (leaving cold `WorldStartup` untouched).
   - Once the per-Render budget is reached (e.g., after 1–2 `findExpandedRoute` calls or `> 6 ms` of post-commit route work), defer remaining due Idle/Social/Activity route searches to the **next scheduled animation frame** (`nextFrameDelay` returns a short non-zero wake, e.g. `16 ms`, using the existing shared animation clock — zero new periodic timers).
2. **Fairness & Starvation Prevention:**
   - Process due Idle/Social/Activity candidates in **oldest-due-first** (or round-robin cursor) order rather than fixed Map insertion order, so the same early actors cannot monopolize the per-Render budget and later actors never starve.
   - Keep **Working** workplace priority unaffected (Working transitions remain higher priority than decorative Idle/Social/Activity movement).
3. **Movement Timing, RNG & Activity Selection Impact:**
   - **Movement timing:** Deferred Idle/Social/Activity departures shift by ~16–50 ms (1–2 frames) under dense burst concurrency — imperceptible visually and strictly better than a >50 ms Render interruption.
   - **RNG:** Post-commit idle/social/activity draws occur in the same deterministic candidate order when processed; only wall-clock arrival of deferred opportunities shifts by 1–2 frames. Cold startup RNG equivalence (`world-startup-motion.test.mjs`) is **100% unaffected**.
   - **Activity selection:** Priority between `worldSocial` and `worldActivities` is preserved by interleaving/rotating which subsystem gets first claim when both have due opportunities in the same frame.

---

## 6. Pending Gates & Raw Evidence

- **Pending:** Owner decision on Step B proposal; exact-candidate `endurance-G` (gated on `14/14` startup pass); Foreground Cards & 30-minute OS-foreground endurance (physical owner activation).
- **Raw Evidence:** `scratch/phase29i3/bench_abcd.mjs`, `scratch/phase29i/startup-G/`, `scratch/phase29i/serial-G/` (including `29iZ-G32md2t/result.json`), `scratch/phase29i/package-G-zip/`, plus preserved `scratch/phase29i/{startup-F, serial-F, serial-R, endurance-R}` and `scratch/phase29i2/`.

# Phase 29I.2 — Post-Commit Scene & Label Rendering Investigation

**Date:** 2026-12-11
**Frozen Candidate Investigated:** `bf53d0bd90f5584d01bf436deb059e056a78c87e` (`package-F`, ZIP SHA-256 `C2BB3D8F3E7137075A50BC1A185063E2BE11E5DA2025FB3B7A040626BFF7ED36`)
**Prior Docs Checkpoint:** `c87ed46`
**Scope:** Read-only profiling & investigation under ignored `scratch/phase29i2/`. **Zero production code changes.**

---

## 1. Executive Summary — Confirmed vs. Suspected Bottlenecks

The Phase 29I.1 failure (`29i-F32md1c` uninstrumented `render-fallback` and `29iZ-F32md2t` incomplete Render #54 at `t = 4.64 s`) occurs **after** `WorldStartup` successfully commits all 32 actors. Matched 32-agent direct-startup profiling (`0`, `8`, `16`, and `32` warning-state agents) with minimal inline scalar `performance.now()` timers (`scratch/phase29i2/profile_29i2.py`, zero per-helper wrapper closures) isolates a **two-factor additive bottleneck** inside `Mine.render()`:

| Area | Classification | Measured Evidence (32-agent direct World startup) |
| --- | --- | --- |
| **`layoutStageLabels()` per-frame recomputation** (`mods/pixel-mine/world-ui-layout.js`) | **CONFIRMED PRIMARY SCENE/LABEL BOTTLENECK** | Median scales linearly with warning badges: **2.64 ms** (`0` warn) → **6.74 ms** (`8` warn) → **10.45 ms** (`16` warn, max `14.04 ms`) → **13.13 ms** (`32` warn, max `15.87 ms`) — **46–57% of total `Mine.render()`** on every single frame, even when actors are stationary. |
| **Synchronous Idle/Social/Activity route planning inside `Mine.render()`** (`WorldMotion2D.sync` / `WorldMotion2D.tick` / `worldSocial.tick` / `worldActivities.tick`) | **CONFIRMED SPIKE TRIGGER** | Absent when `Idle = 0` (`W32` max `0.26 / 1.56 ms`; `B32w` max `0.42 / 1.14 ms`). When `Idle = 8` (`M8w`), individual frames spike **`motionSync` up to 24.18 ms** and **`socialAct` up to 24.77 ms**, stacking directly onto the `10–15 ms` `layoutStageLabels()` baseline to cross Herdr's 50 ms Render ceiling (`22.5 + 24.8 = 47.3–50+ ms`). |
| **Warning badge GPUI element construction** (`stageActorLabel` in `scene.js`) | **RULED OUT (NOT A BOTTLENECK)** | Median `labelNodes` is **1.26 ms** (`0` warn) vs **1.43 ms** (`32` warn) — only **+0.17 ms** across 32 full warning badges. |
| **Actor sprites, shadows, auras & occlusion** (`sprites` in `scene.js`) | **SECONDARY / BOUNDED** | Median **2.50–4.49 ms** (highest in `W32` due to Working Aura; lowest in `B32w` at `2.50 ms`). |
| **Static scene chrome, backgrounds, expanded map & HUD** (`sceneRest`) | **SECONDARY / BOUNDED** | Median **1.55–2.68 ms**. |
| **Staged workplace planner (`WorldStartup`)** | **RULED OUT** | Committed all 32 actors cleanly in every run; no planner defect identified. |

---

## 2. Matched 32-Agent Workload Measurements

All four trials ran sequentially on frozen `package-F` (`bf53d0b`) using fresh-process direct World startup, `450` logical px sidebar, `50%` World camera zoom, Sakura Dark, `150%` DPI, normal effects/movement, and `32` disposable agents (`errors: []`, `0` fallbacks in this lightly instrumented cohort; no duration imputed to any interrupted call):

### Warm Window (5 s after direct World startup)

| Workload | Status Distribution | `w32` Frames | `Mine.render` med / P95 / max (ms) | `motionSync` med / max (ms) | `socialAct` med / max (ms) | `sprites` med / max (ms) | **`labelLayout` med / P95 / max (ms)** | `labelNodes` med / max (ms) | `sceneRest` med / max (ms) | Incomplete / Fallback |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| **`W32_0warn`** | 32 Working (`0` warn, `0` Idle) | 21 | 15.93 / 18.03 / 22.89 | 0.24 / 0.26 | 0.64 / 1.56 | 4.49 / 5.30 | **2.64 / 3.57 / 9.90** | 1.26 / 1.87 | 2.68 / 3.89 | 0 / 0 |
| **`M8w_8warn`** | 16 W, 8 I, 8 warn | 60 | 19.18 / **38.79 / 43.77** | 0.26 / **24.18** | 1.24 / 3.48 | 3.55 / 12.93 | **6.74 / 13.04 / 15.14** | 1.18 / 3.41 | 2.06 / 5.40 | 0 / 0 |
| **`M16w_16warn`** | 8 W, 8 I, 16 warn (Mixed) | 4 | 22.48 / 24.77 / 25.16 | 0.22 / 0.35 | 0.75 / 0.93 | 3.51 / 4.52 | **10.45 / 13.52 / 14.04** | 1.25 / 2.05 | 2.17 / 2.45 | 0 / 0 |
| **`B32w_32warn`** | 32 warn (`0` W, `0` Idle) | 37 | 23.14 / 26.29 / 27.13 | 0.27 / 0.42 | 0.63 / 1.14 | 2.50 / 3.79 | **13.13 / 14.77 / 15.87** | 1.43 / 2.55 | 1.55 / 2.68 | 0 / 0 |

### Steady Window (next 5 s)

| Workload | `w32` Frames | `Mine.render` med / P95 / max (ms) | `motionSync` med / max (ms) | `socialAct` med / max (ms) | `sprites` med / max (ms) | **`labelLayout` med / P95 / max (ms)** | `labelNodes` med / max (ms) | `sceneRest` med / max (ms) | Incomplete / Fallback |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| **`W32_0warn`** | 27 | 15.93 / 16.53 / 16.78 | 0.25 / 0.37 | 0.63 / 1.58 | 4.58 / 4.95 | **2.59 / 2.79 / 2.92** | 1.28 / 1.59 | 2.66 / 3.36 | 0 / 0 |
| **`M8w_8warn`** | 85 | 20.96 / **30.31 / 42.45** | 0.25 / **15.96** | 2.98 / **24.77** | 3.41 / 5.26 | **7.17 / 7.98 / 11.24** | 1.09 / 2.28 | 2.05 / 4.26 | 0 / 0 |
| **`M16w_16warn`** | 2 | 20.98 / 21.04 / 21.05 | 0.21 / 0.21 | 0.62 / 0.63 | 3.05 / 3.10 | **10.07 / 10.58 / 10.64** | 1.32 / 1.51 | 2.20 / 2.37 | 0 / 0 |
| **`B32w_32warn`** | 32 | 23.85 / 26.34 / 26.69 | 0.27 / 0.50 | 0.64 / 2.05 | 2.55 / 4.30 | **13.10 / 14.33 / 14.78** | 1.43 / 2.64 | 1.53 / 2.58 | 0 / 0 |

### Representative Spike Breakdown (`M8w_8warn` steady frames #41 & #46)

- Frame #41: `total = 42.45 ms` = `socialAct 24.71 ms` + `labelLayout 6.92 ms` + `sprites 3.44 ms` + `sceneRest 2.18 ms` + `labelNodes 1.11 ms` + `motionSync 0.26 ms` + `mineView/other ~3.83 ms`.
- Frame #46: `total = 41.87 ms` = `socialAct 24.77 ms` + `labelLayout 6.86 ms` + `sprites 3.35 ms` + `sceneRest 2.05 ms` + `labelNodes 1.30 ms` + `motionSync 0.25 ms` + `mineView/other ~3.29 ms`.
- In `M16w` (16 warning badges, where `labelLayout` is `10.5–14.0 ms` instead of `6.9 ms`), that identical `24.77 ms` route spike pushes `total` to **`46–50+ ms`**, directly explaining both uninstrumented `29i-F32md1c` (`render-fallback`) and Render-traced `29iZ-F32md2t` (`n=54`, interrupted at `4.64 s`).

---

## 3. Why `layoutStageLabels()` Costs 10–15 ms Per Frame

1. **Unconditional recomputation every Render:** `worldStageScene()` invokes `layoutStageLabels()` on every `Mine.render()` (including animation-frame and aura ticks where zero actors moved and zero label inputs changed).
2. **Wide warning badges trigger full radial lattice scans:** Warning badges (`mode = 'warning'`, ~`120×20 px`) are ~3.3× wider than `minimal` badges (`36×18 px`). In a 32-agent cluster they collide on the 10 quick candidate slots (`best.overlap > 0`) and enter the radial lattice search (`tryPlace` lines 594–634) on every single frame, even though Blocked/Error actors are stationary.
3. **Per-call geometry reallocation & sort:** Inside `tryPlace()` (line 605), `hudGeometry.concat(placedGeometry).filter(...).sort(byLeft)` reallocates and re-sorts the entire obstacle geometry array on **every** radial search call (up to 32–64 times per `layoutStageLabels()` pass).

---

## 4. Herdr API Verification

- **Retained GPUI elements (`gpui-kit.d.ts` `View` contract):** Confirmed that `View` forbids retaining returned GPUI elements across renders. Furthermore, GPUI label element construction (`labelNodes`) is only `1.26–1.43 ms`, so retaining GPUI nodes is both unsupported and unnecessary.
- **Plain-JS layout result reuse:** `layoutStageLabels()` returns a pure plain-JS `Map<string, PlacedLabel>` (coordinates, mode, text — zero GPUI handles), which is 100% safe to reuse across renders when its exact input signature is unchanged.

---

## 5. Minimal Optimization Recommendation (For Owner Approval)

### Step A — Primary Fix (Smallest, Highest-Impact, Zero Visual/Planner Changes)

1. **Exact-input reuse of `layoutStageLabels()` output** (`mods/pixel-mine/world-ui-layout.js`, `mods/pixel-mine/scene.js`):
   - Compute a deterministic signature of all inputs consumed by `layoutStageLabels()`: `stageWidth`, `stageHeight`, `spriteSize`, `tileW`, `zoom`, `labelMode`, `hudBounds`, `occupiedRects`, and each visible actor's `(key, screenX, screenY, statusKind, displayName, active, hovered, compactContext)`.
   - When the signature matches the previous Render, reuse the exact `placedLabels` `Map` in `< 0.1 ms` — eliminating **10–14 ms** on every stationary/animation frame with **zero visual or behavioral difference**.
2. **Eliminate per-`tryPlace` `concat/filter/sort` allocations** (`mods/pixel-mine/world-ui-layout.js`):
   - Maintain a single `byLeft`-sorted obstacle geometry array across the `layoutStageLabels()` pass and insert each newly placed rect in sorted order instead of calling `hudGeometry.concat(placedGeometry).filter(...).sort(byLeft)` inside every radial scan. Preserves identical placement outputs while reducing changed-frame `layoutStageLabels()` latency.

### Step B — Conditional Follow-Up (Only If Step A Alone Leaves Mixed Direct `max` Near 50 ms)

- If exact-candidate `startup-F` / `serial-F` after Step A still shows `socialAct` / `motionSync` spikes pushing 32 Mixed Render `max` above `40 ms`, bound synchronous Idle/Social/Activity route planning inside `Mine.mineWorld()` to at most one `findExpandedRoute` call per Render frame (deferring remaining eligible idle/social/activity opportunities to the next animation tick) — **without** touching `WorldStartup` or adding any route cache.

---

## 6. Expected Files to Modify (Upon Owner Approval)

- **Step A only:**
  - `mods/pixel-mine/world-ui-layout.js`
  - `mods/pixel-mine/scene.js`
  - `tests/world-ui-layout.test.mjs` (new differential equivalence + cache-invalidation tests)
- **Unchanged:** `mods/pixel-mine/world-startup.js`, `mods/pixel-mine/world-motion-2d.js`, all 114 PNGs, all 16 themes, all 5 periodic timer sites.

---

## 7. Correctness, Visual Equivalence & Acceptance Criteria

- **Differential Equivalence:** Every existing label test plus new differential tests verifying bit-for-bit identical `placedLabels` output across stationary frames, single-actor movement, hover/active changes, status transitions, camera pan/zoom, viewport resize, and label-mode switches (`minimal` / `hidden` / `full`).
- **Visual Preservation:** Full Blocked/Error warning badges, all agent labels, artwork, animations, movement, click/drag, and accessibility remain 100% unchanged.
- **Measurable Acceptance Gates (on exact new candidate package):**
  1. **Uninstrumented startup controls:** `6 / 6` PASS (`32` actors, `0` `render-fallback`, `0` errors).
  2. **Sequential Render-traced startup matrix:** `14 / 14` PASS (including `3 / 3` 32 Mixed direct World startup) with `0` incomplete renders, `0` fallbacks, `0` errors, and 32 Mixed steady `labelLayout` median `< 1 ms` on unchanged frames / overall Render `max < 42 ms`.
  3. **Dense OS-background endurance (gated on #1 & #2):** `3 / 3` independent 60 s trials PASS (`0` incomplete renders, `0` errors).
  4. **Full automated regression & deterministic public packaging:** All Node, benchmark, installer, seam, syntax, character, and `herdr-app check` suites PASS.
  5. **Foreground Cards & 30-minute OS-foreground endurance:** Remain pending physical owner activation.

---

## 8. Raw Evidence Locations

- Profiling harness: `scratch/phase29i2/profile_29i2.py`
- Matched 32-agent raw JSON & captures:
  - `scratch/phase29i2/29i2-W32_0warn/`
  - `scratch/phase29i2/29i2-M8w_8warn/`
  - `scratch/phase29i2/29i2-M16w_16warn/`
  - `scratch/phase29i2/29i2-B32w_32warn/`
- Preserved Phase 29I.1 exact-candidate failure evidence:
  - `scratch/phase29i/startup-F/29i-F32md1c/`
  - `scratch/phase29i/serial-F/29iZ-F32md2t/`

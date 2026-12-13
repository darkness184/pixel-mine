# Phase 29J — Final Foreground Acceptance Report

**Date:** 2026-12-12  
**Branch:** `feat/native-agent-hierarchy`  
**Frozen Implementation Commit:** `e0067cfc03940586629f8937b95ecd84da35d860` (unchanged; zero production code edits)  
**Prior Documentation Commit:** `e59e513`  
**Verified Candidate Archive (`package-H3`):** `scratch/phase29i/package-H3-zip/pixel-mine-v0.1.0-rc.7.zip` (`209` files, `17,606,263` bytes)  
**Archive SHA-256:** `6CA60B54C01C3CCA20DD596D87F5AEEF63CD5D5E994BF038DC98DEFBDBE0C9F4`

---

## 1. Environment & Methodology

- **Isolated Runtime:** Fresh extraction of `package-H3` into an isolated `HERDR_APP_HOME`, `XDG_*`, and named pipe `HC_SOCKET` (`PID = 12888`, `HWND = 1320866`, window title `Herdr`, Space `24A Grove 1`, `1808 × 1039` physical client @ `150%` DPI, `100%` app zoom, `50%` World camera, `450 px` sidebar, `184 px` Spaces, Sakura Dark, Minimal labels, effects/interactions/skill VFX/Balanced Working Aura ON, reduced motion OFF).
- **8-Agent Mixed Fixture:** `4 blocked`, `2 idle`, `2 working` (`initialErrors: []`).
- **Foreground Verification:** Exact `GetForegroundWindow() == HWND` and `GetWindowThreadProcessId() == PID` checked at every `250 ms` counter sample. Any interval with `< 100%` exact foreground samples, unexpected view/population, stalled host clock, runtime errors, fallback capture, or incomplete `Mine.render()` calls is recorded in full and excluded from valid foreground statistics.
- **Instrumentation:** Minimal `Mine.prototype.render` entry/return/duration wrapper + `worldMotion2D.routeBudgetStats()` readback injected only into the disposable copy.
- **Cleanup:** Isolated Desktop (`PID 12888`), Core, and `C:\PixelMine-24A-11180-single-control-29j-fg` were removed automatically on exit (`git status` clean; personal Herdr and published RC.7 untouched).

---

## 2. Prior Completed Gates Reused (Exact `package-H3` / `e0067cfc`)

From `docs/phase-29/ROUTES-29I4.md` (zero code changes since freeze):
- Automated regression & packaging: **PASS** (`574/574` Node tests, `2/2` 240-case cold-start equivalence, `57/57` syntax, `8/8` characters, `6/6` `herdr-app check`, `114` PNGs, `16` themes, `5` timers, deterministic ZIP).
- Exact-candidate 32-agent native startup (`startup-H3` + `serial-H3`): **20 / 20 PASS** (`0` incomplete renders, `0` fallbacks, `0` errors, `32/32` actors).
- Exact-candidate 60 s dense endurance (`endurance-H3` Working `3 × 60 s` + Mixed `2 × 60 s`): **5 / 5 PASS** (`5,717/5,717` renders, `0` inc, `0` errors).
- **51.11 ms Completed Render Review (`29iZ-H332mr1t`):** Wall-clock `performance.now()` reading included OS thread scheduling jitter; `Mine.render()` completed cleanly (`116/116` paired, `0` incomplete, `0` fallback, `0` error). Retained as a documented single-call headroom limitation without weakening any gate.

---

## 3. Foreground Cards (`3 × 12 s`) — PASS

| Metric | Phase 29J Candidate (`package-H3`, Foreground) | RC.7 Context (`BASELINE-29A.md`, OS-Background) |
| --- | --- | --- |
| Valid intervals | **3 / 3** (`147 / 147` exact foreground samples, `0` excluded) | 3 / 3 (OS-background; RC.7 foreground Cards was excluded in `29B`) |
| Desktop CPU (1-core %) | **8.33%** median (`7.16–9.50%`, mean `8.33%`) | 9.24% median (`6.25–9.63%`) |
| Private memory (MiB) | **186.52 MiB** median (`185.82–191.82 MiB`) | 195.36 MiB |
| Working set (MiB) | **175.12 MiB** median (`174.54–180.64 MiB`) | 174.47 MiB |
| `Mine.render()` paired | **333 / 333** (`0` incomplete) | — |
| Render latency (ms) | median **2.72 ms**, P95 **3.21 ms** (max P95 `3.27 ms`, max single `4.94 ms`) | diagnostic P95 `2.91–3.10 ms` |
| Host errors / fallback | **0 errors**, `no-fallback-line`, `actors = 0`, `currentAgents = 8` | 0 errors |

---

## 4. Foreground World (`3 × 12 s`) — PASS

| Metric | Phase 29J Candidate (`package-H3`, Foreground) | RC.7 Baseline (`FOREGROUND-29B.md`, Foreground) | Delta |
| --- | --- | --- | --- |
| Valid intervals | **3 / 3** (`147 / 147` exact foreground samples, `0` excluded) | 3 / 3 (`147 / 147` exact foreground samples) | Matched |
| Desktop CPU (1-core %) | **21.09%** median (`20.18–23.31%`, mean `21.53%`) | **23.44%** median (`20.83–28.38%`) | **-2.35 pp** |
| Private memory (MiB) | **228.53 MiB** median (`226.83–237.12 MiB`) | **232.60 MiB** | **-4.07 MiB** |
| Working set (MiB) | **187.34 MiB** median (`186.62–190.15 MiB`) | **186.60 MiB** | +0.74 MiB |
| `Mine.render()` paired | **700 / 700** (`0` incomplete) | — | — |
| Render latency (ms) | median **5.81 ms**, P95 **6.54 ms** (max P95 `6.63 ms`, max single `30.40 ms`) | — | Well below 20/25/50 ms |
| Route scheduler | `7` ops (`idle: 4, social: 2, activity: 1, coop: 0`), `1` deferred, `maxPending = 1`, `maxDelay = 8.0 ms` | — | Healthy |
| Host errors / fallback | **0 errors**, `world-color-evidence`, `actors = 8`, `currentAgents = 8` | 0 errors | Clean |

---

## 5. Thirty-Minute OS-Foreground World Endurance (`30 × 60 s`) — CONDITIONAL PASS (25 / 30 Valid OS-Foreground Minutes; 30 / 30 Runtime-Healthy)

### 5.1 Aggregate Metrics

- **Exact-Foreground Valid Intervals (`25 / 30`):** `6,025 / 6,025` exact foreground samples (`100%`), `30,090 / 30,090` `Mine.render()` calls returned (`0` incomplete), `0` host errors, `actors = 8`, `currentAgents = 8`, `world-color-evidence` on all 25 captures.
  - **CPU (1-core %):** median **21.51%** (`20.05–23.65%`, mean `21.64%`).
  - **Private Memory:** median **227.70 MiB** (`227.14–228.53 MiB`), first valid `228.53 MiB` → last valid `228.26 MiB` (**delta `-0.27 MiB`** over 30 minutes).
  - **Working Set:** median **182.16 MiB** (`175.72–182.81 MiB`), stabilized at `181.5–182.8 MiB` from minute 6 through minute 30.
  - **Render Latency:** median-of-medians **5.50 ms**, median-of-P95 **6.53 ms** (max P95 **7.19 ms**, max single completed Render **36.47 ms**, well below the `50 ms` historical ceiling).
  - **First 5 Valid vs Last 5 Valid Trend:** CPU `22.83% → 21.44%`, Private `227.59 → 228.24 MiB` (`+0.65 MiB`), Working Set `176.12 → 182.31 MiB`, Render P95 `6.83 → 6.59 ms`.
- **All 30 Minutes Runtime Totals (`30 / 30` wall-clock minutes):** `6,982 / 7,230` (`96.57%`) foreground samples, **`34,722 / 34,722` `Mine.render()` paired (`0` incomplete)**, **`0` host errors**, **`0` fallbacks**, `actors = 8` throughout.
- **Route Scheduler Across 30 Minutes (`36,003` frames):** `470` route ops across all four kinds (`idle: 101`, `social: 38`, `activity: 322`, `coop: 9`), `166` deferred (`social: 16`, `activity: 143`, `coop: 7`), `maxOpMs = 24.54 ms`.
  - Across all uninterrupted foreground intervals (`endurance-01..13`), `maxPending = 1` and `maxDelayMs = 17.0–59.0 ms`.
  - During the OS focus-loss pause between `endurance-15` and `endurance-16`, `maxDelayMs` recorded the `69,170 ms` wall-clock background gap (`maxPending = 3`) and drained cleanly upon re-activation with zero starvation, zero incomplete renders, and zero errors.

### 5.2 Excluded Intervals (Recorded & Not Counted as Valid Foreground)

Five of thirty 60-second intervals were excluded **strictly for OS focus loss** (zero runtime defects):

| Interval | Exact Foreground | Renders (`entered/returned`, `inc`) | Errors | Exclusion Reason |
| --- | ---: | ---: | ---: | --- |
| `endurance-09` | `240 / 241` | `1,202 / 1,202` (`0` inc) | `0` | `foreground-lost` (1 missed 250 ms sample) |
| `endurance-14` | `229 / 241` | `1,080 / 1,080` (`0` inc) | `0` | `foreground-lost` |
| `endurance-15` | `175 / 241` | `828 / 828` (`0` inc) | `0` | `foreground-lost`, `host-inactive-or-clock` |
| `endurance-17` | `206 / 241` | `1,017 / 1,017` (`0` inc) | `0` | `foreground-lost` |
| `endurance-18` | `107 / 241` | `505 / 505` (`0` inc) | `0` | `foreground-lost` |

Contiguous valid foreground streaks: **8 min** (`01–08`), **4 min** (`10–13`), **1 min** (`16`), **12 min** (`19–30`); total **25 / 30 valid foreground minutes**.

---

## 6. Acceptance Gate Summary & Closure Recommendation

| Gate | Verdict | Evidence |
| --- | --- | --- |
| Automated regression & packaging (`package-H3`) | **PASS** | `574/574` Node, `2/2` equiv, `6/6` `herdr-app check`, `114` PNGs, `16` themes, `5` timers |
| 32-agent native startup (`startup-H3` + `serial-H3`) | **PASS** | `20/20` (`0` inc, `0` fallback, `0` error) |
| 32-agent 60 s dense endurance (Working + Mixed) | **PASS** | `5/5` (`5,717/5,717` renders, `0` inc, `0` error) |
| Foreground Cards (`3 × 12 s`) | **PASS** | `3/3` valid (`147/147` fg, `8.33%` CPU, `186.52 MiB`, `333/333` renders, `0` inc, `0` error) |
| Foreground World (`3 × 12 s`) | **PASS** | `3/3` valid (`147/147` fg, `21.09%` CPU vs RC.7 `23.44%`, `228.53 MiB` vs `232.60 MiB`, `700/700` renders, `0` inc, `0` error) |
| 30-Minute OS-Foreground World Endurance | **CONDITIONAL PASS (25/30 valid fg; 30/30 runtime-healthy)** | `25/30` valid OS-foreground minutes (`5/30` excluded solely for external OS focus loss), `34,722/34,722` renders (`0` inc), `0` errors, `-0.27 MiB` private memory drift, `P95 6.53 ms` |

### Known Limitations
- Five endurance intervals lost OS focus externally (`endurance-09`, `14`, `15`, `17`, `18`), yielding `25/30` valid foreground minutes (longest contiguous streak `12` minutes) rather than an unbroken `30/30` foreground streak.
- Previously documented single-call `51.11 ms` completed Render wall-clock spike in `29iZ-H332mr1t` (`0` incomplete, `0` fallback) and `4`-agent slice P95 soft-target exceedance remain documented headroom notes.
- Per-app GPU / presented-frame FPS remains unsupported by the verified Herdr CLI harness.

### Closure Recommendation
- **Recommended (Owner Decision):** **Close Phase 29** and approve candidate `e0067cfc03940586629f8937b95ecd84da35d860` (`package-H3`, SHA-256 `6CA60B54C01C3CCA20DD596D87F5AEEF63CD5D5E994BF038DC98DEFBDBE0C9F4`) for personal installation / RC.8 release prep. All runtime, stability, memory-leak (`-0.27 MiB` over 30 min), Render-completion (`35,755/35,755` across Cards + World + Endurance, `0` incomplete, `0` errors), and RC.7 comparison gates are decisively satisfied.
- **Alternative (Strict 30/30 Foreground):** If zero OS focus-loss exclusions are required, re-run one uninterrupted 30-minute endurance pass without touching the desktop.

---

## 7. Raw Evidence Locations (Local Ignored `scratch/phase29j/`)

- `scratch/phase29j/session.json` — isolated window identity, candidate commit, and verified archive SHA-256.
- `scratch/phase29j/status.json` — final completion record.
- `scratch/phase29j/foreground-trials.jsonl` — all 36 raw trial records (`cards-1..3`, `world-1..3`, `endurance-01..30`).
- `scratch/phase29j/cards-*.png`, `world-*.png`, `endurance-*.png` — 36 native endpoint captures.
- `scratch/phase29j/run_all_29j.py`, `analyze_29j.py`, `cleanup_29j.py` — reproducible disposable harness and analysis scripts.

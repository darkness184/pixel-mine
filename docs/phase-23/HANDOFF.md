# Phase 23 — Handoff & Checkpoint Log

## Current State

- **Active Branch:** `feat/interactive-character-environment` (created from published `v0.1.0-rc.4` at `2548eebdaa7ab5316be4497728c32cdaf8bd85bd`)
- **Published RC.4 Tag Verification:** Local and remote `v0.1.0-rc.4` (tag object `af4d9b87e078914bce573cc6491783586c098de9`) peels to `2548eebdaa7ab5316be4497728c32cdaf8bd85bd`; `d48d7e8b61e6d5812ffc39d150a84494a3957380` confirmed ancestor.
- **Completed Task:** `23A` — Native Capability & Architecture Discovery (docs-only checkpoint; zero production code, artwork, personal runtime, or remote changes).
- **Status:** **23A COMPLETE — NATIVE CAPABILITIES VERIFIED, ARCHITECTURE READY FOR REVIEW**
- **Next Task:** `23B` (do not start until authorized by owner).

---

## Baseline Validation Results (Verified on `2548eebdaa7ab5316be4497728c32cdaf8bd85bd`)

| Check | Result | Notes |
|---|---|---|
| `herdr-app --version` | `herdr-app 0.1.18` | Windows host (`gpui-shell 0.7.1`) |
| `node --test tests/*.test.mjs` | **455 / 455 PASS** | `0` failed, `0` skipped (`~2.97 s`) |
| `python scripts/validate-character.py --all` | **8 / 8 OK** | `0` errors, `0` warnings; `emblems.png` (`96×12`) OK |
| `node --check mods/**/*.js` | **44 / 44 PASS** | All production JS files syntax-valid |
| `herdr-app check` (3 source mods) | **3 / 3 PASS** | `pixel-mine`, `pixel-mine-spaces`, `pixel-mine-effects` |
| Periodic timers (`cx.timer.every`) | **5 total** | `pixel-mine`: 3, `pixel-mine-spaces`: 2, `pixel-mine-effects`: 0 |

---

## Task 23A Discovery & Probe Evidence

1. **Isolated Disposable Herdr Probe (`scratch/phase23/run_23a_probe.py`):**
   - Ran in isolated `scratch/phase23/probe23a/` with unique `HC_SOCKET` named pipe and separate `HERDR_APP_HOME`/`XDG_*` paths (`herdr-app ls` confirmed `spaces: []`, personal Herdr untouched).
   - `herdr-app check` on `probe-23a`: **PASS** (verified all 12 handlers: `on_mouse_down`, `on_mouse_up`, `on_mouse_move`, `on_window_mouse_move`, `on_window_mouse_up`, `on_mouse_down_out`, `on_hover`, `on_click`, `on_scroll_wheel`, `on_key_down`, `on_size_change`, `track_focus`).
   - Live isolated runtime verified: `cx.timer.after` fires (`timer_after_fired: true`), `task.cancel()` suppresses cancelled deadline (`cancelled_timer_fired: false`), `stageFocus.focus()` sets `focus_handle_is_focused: true`, `window.viewport_size()` / `window.mouse_position()` / `window.is_window_active()` return live values, `View.close()` executes on `app.quit` (`PROBE_CLOSED_FLAG = true`).
   - Native sanitized screenshot (`scratch/phase23/probe23a/probe-23a-shot.png`, `476,487` bytes) visually confirmed crisp `62%` `overflow_hidden` waterline sprite clipping + pixel ripple overlay.
2. **Inverse Transform Precision Probe (Node ESM):**
   - Tested `IslandCamera.mapToScreen` / `screenToMap` across `Fit`, `50/65/85/100/120/150%`, pan, and 3 viewport sizes (`105` checks): max round-trip error `<= 3` canonical map units.
3. **Artwork & Engine Audit:**
   - Verified all 9 island/occlusion/background PNG dimensions and SHA-256 digests (`sakura-island-v3.png` `1536×1024`).
   - Confirmed the wooden lantern rowboat is baked into `sakura-island-v3.png` at the lower-left dock (`x ≈ 340..530, y ≈ 840..960`) and the existing small offshore islet sits at `x ≈ 1156..1476, y ≈ 742..992`.
   - Confirmed `mods/pixel-mine-effects/main.js` already exposes the single **Character Interactions** toggle (`pixel-mine.interactions.enabled`, default `true`) wired to `Mine.setInteractionsEnabled`.
   - Confirmed Tasks `23B–23D` can run safely on existing verified `1536×1024` land before `23E` world expansion.

---

## Requirements & Acceptance Status

- **Verified (Discovery / Feasibility Only):** All `R01–R13` native API feasibility confirmed; no hard native blockers.
- **Not Yet Implemented / Unverified:** `R01–R13` runtime behavior, `A01–A24` acceptance targets, and all physical-device pointer/gesture tests (deferred to `23B–23J.3`).
- **Blockers:** None. Note two native characteristics handled by design (DDR-01/DDR-02): (a) no `on_window_blur` push event (mitigated by `window.is_window_active()` + `on_window_mouse_up` + `on_mouse_down_out`), and (b) no CSS `rotate`/`skew`/`scaleX(-1)` transforms in GPUI-Kit (mitigated by directional sprite rows, pixel offsets, `overflow_hidden` waterline clipping, and pixel VFX).

---

## Deliverables Added in `23A`

- [docs/phase-23/CAPABILITIES.md](CAPABILITIES.md)
- [docs/phase-23/PLAN.md](PLAN.md)
- [docs/phase-23/HANDOFF.md](HANDOFF.md)

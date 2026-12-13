# Phase 30A — RC.8 Release Artifact Preparation & Verification

**Date:** 2026-12-13  
**Branch:** `feat/native-agent-hierarchy`  
**Status:** **PHASE 30A COMPLETE — RC.8 ARTIFACT VERIFIED & READY FOR PERSONAL INSTALLATION APPROVAL**  
**Scope:** Local release preparation only. Zero runtime edits, zero personal Herdr modifications, and no push, merge, tag, or publication.

---

## 1. RC.8 Artifact Identity & Deterministic Packaging

| Item | Verified Value |
| --- | --- |
| Target Version & Title | `v0.1.0-rc.8` — *World Performance & Stability Update* |
| Accepted Runtime Commit | `e0067cfc03940586629f8937b95ecd84da35d860` (unchanged) |
| RC.8 Archive Path | `scratch/phase30a/dist/pixel-mine-v0.1.0-rc.8.zip` |
| RC.8 Manifest Path | `scratch/phase30a/dist/pixel-mine-v0.1.0-rc.8.manifest.json` |
| Archive Entry Count & Size | `210` files, `17,609,234` bytes |
| Archive SHA-256 | `D90659D1071E8AF62382E1BEE33F5B4B271E69598F6BB05229995B00309E67ED` |
| Deterministic Double-Build Match | `true` |
| Extracted Verification Match | `true` |

---

## 2. Byte-for-Byte Runtime Equivalence vs `package-H3`

Compared `pixel-mine-v0.1.0-rc.8.zip` (`D90659D1...`) against accepted `package-H3` (`6CA60B54C01C3CCA20DD596D87F5AEEF63CD5D5E994BF038DC98DEFBDBE0C9F4`) via `scratch/phase30a/verify_30a.py` (full manifest saved at `scratch/phase30a/equivalence-manifest.json`):

- **Runtime Equivalence (`mods/`, `layouts/`, `themes/`):** **100% byte-for-byte identical** (`0` runtime differences).
- **Runtime Artwork (`114` PNGs):** **114 / 114 byte-for-byte identical** (`0` differences).
- **Periodic Timer Sites (`cx.timer.every`):** **5** preserved (`mods/pixel-mine/main.js:183, 357, 358`; `mods/pixel-mine-spaces/main.js:163, 165`).
- **Identical Existing Entries:** `205 / 209` existing entries match byte-for-byte.
- **Intentional Non-Runtime Differences vs `package-H3` (5 files total):**
  - Added (1): `docs/RELEASE-NOTES-v0.1.0-rc.8.md`
  - Changed (4): `CHANGELOG.md`, `README.md`, `RECIPE.md`, `scripts/install_pixel_mine.py`
  - Removed (0): none.
- **Runtime Delta vs Published RC.7 (`4006047D...`):** Exact **7-file** delta under `mods/pixel-mine/`:
  - Added (1): `mods/pixel-mine/world-startup.js`
  - Modified (6): `mods/pixel-mine/world-ui-layout.js`, `mods/pixel-mine/scene.js`, `mods/pixel-mine/world-motion-2d.js`, `mods/pixel-mine/world-social.js`, `mods/pixel-mine/world-activities.js`, `mods/pixel-mine/main.js`
  - Removed (0): none (`layouts/pixel-mine.json`, all 16 themes, all 114 PNGs, `mods/pixel-mine-spaces/`, `mods/pixel-mine-effects/`, and `provider-scope.js` unchanged).

---

## 3. Isolated Installer Verification (`scripts/install_pixel_mine.py`)

Verified in temporary directories against the real published RC.7 archive (`4006047D...`) and newly built RC.8 archive (`D90659D1...`):

| Scenario | Result |
| --- | --- |
| Clean `fresh` RC.8 install + preference preservation (`shared.json`, `settings.json`) | **PASS** |
| Fresh-install collision protection (refuses existing `mods/pixel-mine`) | **PASS** |
| Fresh-install uninstall via `recover` (removes runtime + empty mod dirs, preserves prefs) | **PASS** |
| Scoped `RC.7 → RC.8` `upgrade` (7 files in `UPGRADE_ORDER`, preserves custom `layouts/pixel-mine.json`, `provider-scope.js`, `shared.json`) | **PASS** |
| Drift-aware recovery refusal (stops before reverting when upgraded file was edited post-install) | **PASS** |
| Clean `RC.8 → RC.7` rollback via `recover` (restores exact 6 RC.7 files, removes `world-startup.js`, preserves custom layout/provider/prefs) | **PASS** |
| Baseline mismatch refusal (stops before writing journal or files if RC.7 baseline was modified) | **PASS** |
| Interrupted upgrade failure recovery (`KeyboardInterrupt` mid-upgrade → `recover` restores exact RC.7 state) | **PASS** |

---

## 4. Full Local Regression Validation

| Check | Result |
| --- | --- |
| `node --test tests/*.test.mjs` | **574 / 574 PASS** |
| `python -m unittest discover -s tests/install -v` | **8 / 8 PASS** (includes new `test_rc7_to_rc8_upgrade_order_and_rollback`) |
| `node --check` across `mods/**/*.js` | **57 / 57 PASS** |
| `python scripts/validate-character.py --all` | **8 / 8 strict PASS** (`0` errors, `0` warnings) |
| `herdr-app check` (3 source + 3 extracted RC.8 mods) | **6 / 6 PASS** |
| `git diff --check` | **PASS** |

---

## 5. Personal Installation Plan & Owner Smoke-Test Checklist (Awaiting Approval)

### Personal Installation Plan (Not Executed Yet)
1. Create an incremental backup in `$HOME/pixel-mine-backups/rc8-personal-<timestamp>/` covering the 6 replaced `mods/pixel-mine/*.js` files and an executable rollback script (preserving all prior backups).
2. Install the 7 verified files from the extracted `pixel-mine-v0.1.0-rc.8.zip` (`D90659D1...`) into `$HOME/.config/herdr-app/mods/pixel-mine/` in `UPGRADE_ORDER` (`world-startup.js` first, `main.js` last) via native hot reload — **without restarting Herdr Desktop, `herdr-core`, or active terminals**.
3. Preserve personal `provider-scope.js`, `layouts/pixel-mine.json`, `settings.json`, `shared.json`, character assignments, 16 themes, and 114 PNGs.
4. Verify installed SHA-256 digests match `pixel-mine-v0.1.0-rc.8.zip`, `3/3` installed `herdr-app check` pass, and host runtime error log is empty.

### Concise Owner Smoke-Test Checklist
1. **Cards ↔ World transition:** Switch from Cards to World; confirm brief `Preparing World` (if cold) settles cleanly with all current-Space actors animated and zero fallback banners.
2. **Interactions:** Verify hover tooltip, single-click terminal focus, click-and-drag pickup, and `Escape` cancellation.
3. **Visual clarity & labels:** Confirm `! Blocked` / `! Error` warning badges, Minimal/Hidden/Full label modes, and Working Aura render cleanly.
4. **Sidebar & controls:** Confirm Classic/Hierarchy toggle, Pomodoro, Character/Theme pickers, empty-header right-click, and `Ctrl + wheel` zoom behave identically to RC.7.
5. **Rollback readiness:** Confirm zero host errors; rollback script available if any issue is observed.

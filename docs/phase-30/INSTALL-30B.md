# Phase 30B — Personal RC.8 Installation & Smoke-Test Handoff

**Date:** 2026-12-13  
**Branch:** `feat/native-agent-hierarchy`  
**Status:** **PHASE 30B INSTALLED — RC.8 READY FOR OWNER SMOKE TEST**  
**Scope:** Scoped 7-file upgrade into the personal Herdr runtime via native hot reload. Zero runtime edits, zero restarts, and no push, merge, tag, or publication.

---

## 1. Before / After Runtime Identity

| Field | Before Installation | After Installation |
| --- | --- | --- |
| Installed Pixel Mine Runtime | Official `v0.1.0-rc.7` (`72b189d`, ZIP `4006047D...`) | Official `v0.1.0-rc.8` candidate (`e0067cf`, ZIP `D90659D1...`) |
| Release Prep Commit | `88ab5f5e7a2c13fa0f284df286089dc9bc029d95` | `88ab5f5e7a2c13fa0f284df286089dc9bc029d95` |
| Herdr Desktop / Core | `herdr-app 0.1.21` / `hc 0.1.23` | `herdr-app 0.1.21` / `hc 0.1.23` (same PIDs; zero restarts) |
| Active Layout & Zoom | `pixel-mine`, `zoom: 0.8` | `pixel-mine`, `zoom: 0.8` (unchanged) |
| Host Runtime Errors (`herdr-app status`) | `[]` | `[]` (zero errors after hot reload) |
| Runtime PNGs / Pixel Mine Themes | `114` / `16` | `114` / `16` (unchanged) |
| Personal `provider-scope.js`, `layouts/pixel-mine.json`, `settings.json`, `shared.json` | Verified pre-install | Preserved byte-for-byte (`shared.json` intact) |

---

## 2. Installed 7-File SHA-256 Verification (`UPGRADE_ORDER`)

All 7 installed files under `$HOME/.config/herdr-app/` match `pixel-mine-v0.1.0-rc.8.zip` (`D90659D1071E8AF62382E1BEE33F5B4B271E69598F6BB05229995B00309E67ED`) byte-for-byte:

| Order | File | Action | Verified Installed SHA-256 |
| ---: | --- | --- | --- |
| 1 | `mods/pixel-mine/world-startup.js` | Added | `B3DDF2E5141796A0C8AA5FBF16FABD2C837B1C9CC18C8CC18D2F339808C1CB04` |
| 2 | `mods/pixel-mine/world-ui-layout.js` | Replaced | `515DAEDFCF047E1BE30595020F45554554975AAFB1BF2EF7AA34BC7F1BBB90D3` |
| 3 | `mods/pixel-mine/scene.js` | Replaced | `5AFD456957536FD3FF87E9BCDEB8A719A91329DEB4C827C56F063AA5A6816415` |
| 4 | `mods/pixel-mine/world-motion-2d.js` | Replaced | `AA9FB7F342C6116FDCF1744EF7DE4004EFD5662EBB3AFE035FECB2A361315BF5` |
| 5 | `mods/pixel-mine/world-social.js` | Replaced | `73EEDF631187030C9C6F3EB1605BC8822B2B1F7C5017C67EA7595AD25D6D49A0` |
| 6 | `mods/pixel-mine/world-activities.js` | Replaced | `08B57979F8A0206214D19DF22C3F90890CB2325EDA4227CE67EE8D4ACD2CB5C6` |
| 7 | `mods/pixel-mine/main.js` | Replaced | `CC9858636558A01B9A7A617CDEE4E11A67895CF7C849EA082B231F4FDA0EF9FF` |

---

## 3. Automated Post-Installation Checks (Not Physical Owner Acceptance)

- Pre-installation RC.7 baseline check: **PASS** (`0` baseline mismatches across all 7 paths).
- Official installer (`scripts/install_pixel_mine.py upgrade`): **PASS** (`7` journal entries, `6` RC.7 originals verified in backup).
- Installed native mod checks (`herdr-app check` on `pixel-mine`, `pixel-mine-spaces`, `pixel-mine-effects`): **3 / 3 PASS**.
- Live host status (`herdr-app status`): **PASS** (`errors: []`, active Space/tab/focused pane and terminal sessions preserved without restart).

---

## 4. Backup & Rollback

- **Backup Journal:** `$HOME/pixel-mine-backups/rc8-personal-20261213-163400` (`manifest.json` + 6 verified RC.7 originals; all prior backups preserved).
- **Executable Rollback Script:** `$HOME/pixel-mine-backups/rc8-personal-20261213-163400-rollback.ps1`
- **Direct Rollback Command (PowerShell):**
  ```powershell
  python scripts/install_pixel_mine.py recover --app-home "$HOME/.config/herdr-app" --backup "$HOME/pixel-mine-backups/rc8-personal-20261213-163400"
  ```
  Restores the 6 RC.7 files, removes `mods/pixel-mine/world-startup.js`, refuses to overwrite post-install drift, and preserves all unrelated files and preferences.

---

## 5. Owner Physical Smoke-Test Checklist (Pending Owner Execution)

1. **Cards ↔ World transitions:** Switch between Cards and World; verify clean transition (`Preparing World` briefly if cold, zero fallback banners).
2. **World loading & actor animation:** Verify all current-Space characters animate smoothly and move normally.
3. **Tooltip & terminal focus:** Hover characters for tooltips; single-click a sprite to focus its terminal pane.
4. **Drag pickup & Escape cancel:** Press-and-drag a character, and verify `Escape` cancels cleanly.
5. **Warning badges:** Confirm `! Blocked` / `! Error` badges remain legible if/when triggered.
6. **Label modes:** Cycle `Minimal`, `Hidden`, and `Full` label modes and confirm clean placement.
7. **Working Aura:** Confirm Working Aura renders cleanly behind working sprites.
8. **Classic & Hierarchy:** Toggle Space Hierarchy vs Classic and verify pane focus / Peek.
9. **Pomodoro:** Confirm Focus timer controls and status stay responsive.
10. **Character & Theme pickers:** Open both pickers and verify previews/selection work cleanly.
11. **Context menus:** Verify empty header-bar right-click (new-terminal menu) and existing terminal-tab context menu.
12. **`Ctrl + wheel` zoom:** Verify `Ctrl + wheel` over Pixel Mine header/sidebar/World and independent World camera zoom.

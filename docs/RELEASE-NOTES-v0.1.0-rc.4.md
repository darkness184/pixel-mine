# Pixel Mine `v0.1.0-rc.4` — Global Agent Monitor

> **Your agents. Your characters. Your world.**

**Pixel Mine `v0.1.0-rc.4`** adds the **Hierarchical Global Agent Monitor** directly inside the Spaces sidebar — giving you cross-Space agent visibility, static character portraits, Attention First sorting, and single-click local terminal navigation while keeping Cards View and Sakura Island World focused on your active Space.

---

## Global Agent Monitor

- **Hierarchical Space Tree:** Expand any Space directly inside the Spaces sidebar (`Space → agent children`) without switching views or leaving your current workflow.
- **Cross-Space Local Agent Visibility:** Monitor live local agents across active and inactive Spaces from one read-only projection built directly on Herdr's native `spaces()`, `agents()`, `panes()`, `terminals()`, and `machines()` APIs.
- **Independent Manual Expansion:** Expand or collapse each Space independently via its disclosure chevron or keyboard (`Left` / `Right`); status updates and focus changes never auto-expand Spaces.
- **Static Character Portraits:** Displays each assigned character's static portrait from existing roster atlases with zero frame timers or duplicated artwork (unassigned agents render a neutral initial without mutating character picks).
- **Custom Names & Duplicate Disambiguation:** Reuses your existing custom display names from Cards/World and deterministically numbers duplicate names (`#1`, `#2`, …) per Space by stable agent key.
- **Semantic Space Status Summaries:** Collapsed and expanded Space rows show nonzero `Working`, `Idle`, `Blocked`, and `Error` counts with distinct symbols, semantic theme colors, and accessible tooltips.

## Navigation and Organization

- **Single-Click Local Terminal Navigation:** Click (or press `Enter` on) any local agent row — even in an inactive Space — to activate its Space and focus the exact terminal pane via native `pane.focus`. Unavailable, removed, or ambiguous targets preserve your current focus safely without creating sessions.
- **Native Order (Default):** Preserves Herdr's native Space/tab/pane order without mutating host terminal ordering.
- **Attention First:** Per-Space toggle sorting a display copy by `Error → Blocked → Working → Idle` with stable tie order and held-pointer safety against mid-click status reorders.
- **Persistent Per-Space Preferences:** Expansion state and sort mode persist per machine-qualified stable Space ID (`pixel-mine.space-tree-preferences.v1.*`) across restarts, renames, reordering, reloads, and theme switches; new Spaces default to collapsed + Native Order.

## Adaptive Metadata

- **Native Provider Identity:** Displays the reported provider app or recognized agent program when available.
- **Verified Codex Model Labels:** Displays valid explicit `codex.model` labels when reported on the joined live Codex terminal.
- **No Fabricated Fields:** Unavailable model and effort fields are omitted cleanly (no `N/A` placeholders, no terminal scraping, and no private provider reads in public builds).

---

## Install

### Option 1 — Via Herdr Gallery
Paste into a coding agent inside Herdr Desktop:
```text
Read ~/.config/herdr-app/AGENTS.md, then add this layout: https://github.com/darkness184/pixel-mine/tree/main
```

### Option 2 — Via Deterministic Release Archive (`pixel-mine-v0.1.0-rc.4.zip`)
1. Download `pixel-mine-v0.1.0-rc.4.zip`, `pixel-mine-v0.1.0-rc.4.manifest.json`, and `pixel-mine-v0.1.0-rc.4.sha256.txt`.
2. Verify the archive SHA-256 checksum.
3. Extract into a temporary folder and copy `layouts/pixel-mine.json`, all 16 `themes/pixel-mine*.json` files, and `mods/` non-destructively into `~/.config/herdr-app` (or `$HERDR_APP_HOME`).
4. Validate all three mods and switch layouts:
   ```sh
   herdr-app check "<appHome>/mods/pixel-mine"
   herdr-app check "<appHome>/mods/pixel-mine-spaces"
   herdr-app check "<appHome>/mods/pixel-mine-effects"
   herdr-app do layout.switch --name pixel-mine
   ```

See [RECIPE.md](../RECIPE.md) for full manual installation and rollback instructions.

---

## Compatibility and Limitations

- **Verified Host:** Tested on **Herdr Desktop `0.1.18`** for Windows. macOS and Linux are not yet verified.
- **Current-Space Cards & World:** Cards View and Sakura Island World remain Current Space Only; expanding inactive Spaces never changes their scope.
- **Remote Agent Rows Read-Only:** Remote-machine agent rows remain informational/read-only until independently verified on disposable remote hosts.
- **Model Label Freshness:** Retained `codex.model` labels reflect reported terminal metadata and do not carry an independently verified freshness timestamp.
- **Reported Status Scope:** Reported OSC/agent status is not independent proof of foreground process activity or task completion.

---

## Validation

- **Automated & Static Checks:** `455 / 455` Node tests passing, `44 / 44` production JS syntax checks, `8 / 8` strict character validations (`0` errors, `0` warnings), `6 / 6` `herdr-app check` passes (3 source + 3 extracted package mods), `92 / 92` unchanged RC.3 runtime PNG SHA-256 digests, `16 / 16` native theme variants, `PUBLIC_RELEASE_BUILD = true`, and deterministic double-build/extraction packaging (`166` files).
- **Isolated Native Verification:** Verified in disposable `HERDR_APP_HOME` + dedicated named-pipe `HC_SOCKET` cores across all 16 Pixel Mine variants, System mode, built-in `paper`/`graphite` themes, `350–680 px` sidebars, packaged World scope, cross-Space navigation, unavailable-target safety, Material Picker `Random`/`Default`, rename/reorder/restart persistence, and lightweight 16/32-agent smoke checks (`0` host errors; no comprehensive performance benchmarking claimed — benchmarking remains Phase 24).
- **Owner Manual Acceptance:** Verified separately by the owner on the installed personal Herdr Desktop runtime (`0` host errors, all active Spaces and terminals preserved).

---

## Licensing & Artwork Provenance

Software and visual artwork remain licensed separately:

- **Original Pixel Mine software & procedural artwork:** `MIT` ([LICENSE](../LICENSE), [LICENSES/MIT.txt](../LICENSES/MIT.txt)).
- **Spaces sidebar mod (`mods/pixel-mine-spaces/`):** `Apache-2.0` ([LICENSES/Apache-2.0.txt](../LICENSES/Apache-2.0.txt), [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md)).
- **Official character, island, and Space material artwork:** Separate free-use permission under [LICENSES/ARTWORK-LICENSE.txt](../LICENSES/ARTWORK-LICENSE.txt) with all `92 / 92` runtime PNG digests unchanged from `v0.1.0-rc.3` and cataloged in [ASSET_LICENSES.md](../ASSET_LICENSES.md).

# Phase 23 — Handoff & Checkpoint Log

## Current State

- **Active Branch:** `feat/interactive-character-environment` (branched from published `v0.1.0-rc.4` at `2548eebdaa7ab5316be4497728c32cdaf8bd85bd`)
- **Previous Checkpoints:**
  - `2548eebdaa7ab5316be4497728c32cdaf8bd85bd` — Published `v0.1.0-rc.4` (`d48d7e8b61e6d5812ffc39d150a84494a3957380` runtime ancestor)
  - `de462edccefa518ea71f4636da95df08ee3e69c9` — Task `23A` Native Capability & Architecture Discovery
- **Completed Task:** `23B` — Personality & Shared Reaction Foundation
- **Status:** **23B COMPLETE — PERSONALITY AND SHARED REACTION FOUNDATION VERIFIED**
- **Next Task:** `23C` (do not start until authorized by owner).

---

## Task 23B Actual Changes

### 1. Personality Profile Contract & Store (`mods/pixel-mine/world-personality.js`)
- **Schema Version:** `PERSONALITY_SCHEMA_VERSION = 1`
- **Storage Prefix:** `pixel-mine.character-personality.v1.<characterId>` (owned per stable character definition ID, never by display name or transient pane/address).
- **Fields:**
  - `trait`: `'shy' | 'playful' | 'curious' | 'calm' | 'grumpy' | 'timid'`
  - `waterPreference`: `'lover' | 'neutral' | 'shy' | 'fearful'`
  - `reactionIntensity`: `'low' | 'medium' | 'high'`
  - `boatPreference`: `'eager' | 'neutral' | 'reluctant'` (optional)
  - `favoriteZones` / `dislikedZones`: validated non-overlapping arrays drawn from `KNOWN_ZONES_V1` (`shrine-terrace`, `torii-courtyard`, `wooden-dock`, `tea-house-patio`, `workshop-path`, `gazebo-plaza`, `lower-landing`, `red-bridge`) before `23E`, extensible via `setKnownZones()` without overwriting saved user preferences.
  - `customized`: boolean (`true` only after explicit `customize()`, reset to `false` on `reroll()`).
- **Guarantees:**
  - `PersonalityStore.get(characterId)` is pure/read-only (zero render-time writes or randomization).
  - `PersonalityStore.ensureInitialized(characterId)` generates and persists a valid randomized profile once if absent; normalizes corrupt v1 records; protects unsupported future schema versions (`version > 1`) without overwriting; returns `{ ok: false, error: 'storage-write-failed' }` if storage throws.
  - Preserves existing `pixel-mine.pick.*`, `pixel-mine.character-names.v1.*`, and all unrelated storage keys.

### 2. Shared Reaction Catalog & Per-Actor Transient State (`mods/pixel-mine/world-reactions.js`)
- **16 Shared Reaction Descriptors (`REACTION_CATALOG`):**
  - `proximity` (**unwired until 23C**): `shy_blush`, `avoid`, `startled`, `hide`, `curious`
  - `held` (**unwired until 23D**): `struggle`, `held`, `pout`, `head_shake`
  - `drop` (**unwired until 23D**): `landing`, `happy`
  - `water` (**unwired until 23F**): `splash`, `swimming`, `panic`
  - `environment` (**unwired until 23F**): `rest`
  - `boat` (**unwired until 23G**): `boat_riding`
- **Selection & Safety (`evaluateInteractionEligibility`, `selectReaction`, `resolveReactionAsset`):**
  - Event-based weighted selection (called once per event, never per frame) biased toward shy/avoidance/startled/hide, scaled by `reactionIntensity`, `waterPreference`, and favorite/disliked zones.
  - `Idle`: broad eligibility; `Working`: limited non-displacing proximity + pickup; `Blocked`/`Error`: warning-preserving non-displacing only (`canPickup/canSwim/canBoardBoat/canDisplace = false`); `unknown`/unverified: all blocked. Never mutates native agent status.
  - Optional dedicated asset capability (`interact.png` groups) resolves cleanly with validated `atlas.png`/`walk.png` fallback when absent.
- **Per-Space/Per-Actor Transient State (`WorldReactionState`):**
  - Strictly isolated by `(spaceId, actorKey)` so two agents sharing a character definition ID never share transient reaction or cooldown state.
  - Deterministic `interruptActor(actorKey, reason, now)` recovery mapping (`settle_in_place`, `drop_or_restore_safe`, `return_to_safe_land`, `disembark_safe`), Space-switch cleanup, deleted-actor pruning, and master `enabled` gate.

### 3. Lifecycle Seams & Packaging Allowlist
- `mods/pixel-mine/main.js`: wired `PersonalityStore` (initialized in `refreshCrew`, never in `render()`) and `WorldReactionState` (`init`, `refreshCrew` status interruption + actor sync, `suspendIslandStage`, `setInteractionsEnabled`, `close`). Zero UI changes, zero new periodic timers.
- `scripts/package-release.py`: added `mods/pixel-mine/world-personality.js` and `mods/pixel-mine/world-reactions.js` to `RUNTIME_ALLOWLIST` (`166 -> 168` packaged files).
- `tests/public-packaging.test.mjs`: updated expected `fileCount` from `166` to `168` (justified by the 2 newly bundled pure JS modules) and added explicit bundle assertions for both files.
- `tests/phase23b-personality-reactions.test.mjs`: added 7 comprehensive unit/integration test suites covering all 23B acceptance criteria.

---

## Validation Results (Task 23B)

| Check | Result | Notes |
|---|---|---|
| `node --test tests/phase23b-personality-reactions.test.mjs` | **7 / 7 PASS** | Unit & integration coverage for 23B |
| `node --test tests/*.test.mjs` | **462 / 462 PASS** | 455 baseline + 7 new; 0 failed, 0 skipped |
| `python scripts/validate-character.py --all` | **8 / 8 OK** | 0 errors, 0 warnings |
| `node --check mods/**/*.js` | **46 / 46 PASS** | All production JS files syntax-valid |
| `herdr-app check` (source + extracted package) | **6 / 6 PASS** | 3 source mods + 3 extracted package mods |
| Strict Public Candidate Package (`scratch/phase23/package/pixel-mine-v0.1.0-rc.5-candidate.zip`) | **PASS (168 files)** | Deterministic double-build & extracted verification match; ZIP SHA-256 `F4D8CCA3D3E47000C47FCFB7F1E3ABB2DE2243C563A9E06746B8148CDB184A77` |
| Artwork Integrity vs `v0.1.0-rc.4` | **92 / 92 PNG MATCH** | Zero artwork bytes changed |
| Periodic Timers (`cx.timer.every`) | **5 total (unchanged)** | `pixel-mine`: 3, `pixel-mine-spaces`: 2, `pixel-mine-effects`: 0 |

---

## Requirements & Acceptance Status

- **Implemented Foundation (Unit/Native-Check Verified):** `R01` eligibility/interruption contract, `R08` personality profile schema & persistence store, `R09` reaction catalog & optional asset fallback resolution, `R11` master toggle settlement seam.
- **Not Yet Wired / Unverified:** `23C` proximity cursor runtime (`R02`), `23D` Double-Click & Hold pickup (`R03–R05`), `23E` Quiet Hideout artwork & terrain (`R06`, `R10`), `23F` swimming & environment interactions (`R06`, `R07`), `23G` ferry (`R12`), `23H` optional character sprites (`R09`), `23I` personality customization UI & 9th creator fixture (`R08`, `R13`), and physical-device owner acceptance (`A01–A24`).
- **Blockers:** None.

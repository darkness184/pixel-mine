# Phase 23 — Handoff & Checkpoint Log

## Current State

- **Active Branch:** `feat/interactive-character-environment` (branched from published `v0.1.0-rc.4` at `2548eebdaa7ab5316be4497728c32cdaf8bd85bd`)
- **Previous Checkpoints:**
  - `2548eebdaa7ab5316be4497728c32cdaf8bd85bd` — Published `v0.1.0-rc.4` (`d48d7e8b61e6d5812ffc39d150a84494a3957380` runtime ancestor)
  - `de462edccefa518ea71f4636da95df08ee3e69c9` — Task `23A` Native Capability & Architecture Discovery
  - `56ae6e2d1c9865ad81fd12e8ba6cb702c1633980` — Task `23B` Personality & Shared Reaction Foundation
  - `1a6bb95324c2b1f9bd2544cc45e689476a62765b` — Task `23C` Context-Aware Mouse Proximity Interaction
  - `29d913c0b484f12ca57da4395e30e4b36444244b` — Task `23D` Double-Click & Hold Pickup, Struggle, Drag & Safe Land Drop
  - `6fd884da11c53f8f278c0c6eac5ff2d66fc7581e` — Task `23E.1` Initial World Expansion Brief
  - `af87ccf0b4094ef4d10a84ec0b35727a7a55f469` — Task `23E.1` Revised Lower-Ocean World Placement & Candidate Manifest Review
  - `adbb7f24a82fd0df0223ce7d85e7de8348e414bc` — Task `23E.2` Approved World Expansion & Terrain Integration
  - `35b57aa539cc19f745eec8aade152d354a2fcec9` — Task `23E.3` Ocean Seam Fix & Native Visual Acceptance
  - `18d8b50c6dd8d897a862bc3cc201d3dedb291ff7` — Task `23F` Swimming & Environment Interaction
- **Completed Task:** `23G` — Automatic Two-Way Boat Travel
- **Status:** **23G COMPLETE — AUTOMATIC BOAT TRAVEL READY FOR OWNER REVIEW**
- **Next Task:** Owner reviews `23G` native screenshots & journey GIF → proceed to Task `23H.1` (Optional Character Interaction Sprite Brief & Approval Gate) when authorized.

---

## Automatic Ferry Architecture (`23G`)

- **New Module (`mods/pixel-mine/world-ferry.js`, allowlisted in `scripts/package-release.py`):**
  - Manages **exactly one** automatic ferry per active Space along the approved 4-waypoint sea channel `F0(424,932) ↔ F1(468,1124) ↔ F2(684,1316) ↔ F3(880,1396)` (`~698` map units, hull clearance `Rx=64, Ry=36`).
  - **Verified Capacity:** `FERRY_CAPACITY = 2` (two natural cockpit seats inside `ferry-boat.png` behind the glowing lantern: East/Cell 0 `[(-14,-10), (-36,-12)]`, West/Cell 1 `[(+14,-10), (+36,-12)]`; zero sprite distortion).
  - **State Machine:** `docked → boarding → sailing → arriving → disembarking → docked`, plus automatic **empty-boat repositioning** when the opposite dock has waiting passengers. Remains docked when there is no travel demand.
  - **Documented Constants:** `FERRY_FRAME_MS = 50`, `FERRY_SPEED = 78` units/sec (`~8.9 s` crossing), `FERRY_BOARDING_MS = 900`, `FERRY_ARRIVING_MS = 450`, `FERRY_DISEMBARKING_MS = 650`, `FERRY_WAIT_TIMEOUT_MS = 18000`, `FERRY_REQUEST_COOLDOWN_MS = 22000`, `FERRY_AUTO_POLL_MS = 6500`.
  - **Fair FIFO Queues & Personality Requests:** Deduplicates requests per actor, enforces `FERRY_REQUEST_COOLDOWN_MS` (no loop-boarding), weights requests by `boatPreference` (`eager 1.5×`, `neutral 1.0×`, `reluctant 0.45×`) and cross-island favorite zones without stranding actors on Quiet Hideout.
  - **Authoritative Position Writer (`mods/pixel-mine/world-motion-2d.js`):** Added bounded `boardFerry`, `moveFerryPassenger`, and `disembarkFerry` intents; `WorldMotion2D` remains the sole canonical `(x, y)` writer so Camera `Follow` & `Locate` track passengers smoothly mid-voyage.
  - **Explicit Ownership Arbitration (`mods/pixel-mine/world-pickup.js`):** Picking up a queued/boarding actor cancels its ferry request cleanly; mid-ocean pickup while sailing is safely blocked (`canPickupWorker` returns `false` while aboard, preserving single-click terminal focus).
  - **Safe Interruption:** `Blocked`/`Error` escalation immediately recovers the passenger to the nearest validated dock without mutating native agent status; actor deletion never resurrects; `setInteractionsEnabled(false)`, `reducedMotion`, Space switch, Cards switch, `Escape`, and `close()` settle all passengers cleanly with zero cross-Space leakage.
  - **Visual Presentation (`mods/pixel-mine/scene.js`, `mods/pixel-mine/world-reactions.js`):** East/West cell selection (`0`/`1`), subtle vertical `bobY`, trailing pixel water wake (`projectFerryWakePixels`), suppressed land shadow while aboard, zero duplicate baked boat at Main Dock, and `boat_riding` marked `wired: true`.

---

## Verification Evidence (`23G`)

- `node --test tests/*.test.mjs`: **490 / 490 PASS** (`486` baseline + `4` comprehensive `23G` test suites in `tests/phase23g-automatic-boat-travel.test.mjs`; `0` failed, `0` skipped)
- `node --check mods/**/*.js`: **51 / 51 PASS**
- `python scripts/validate-character.py --all`: **8 / 8 OK** (`0` errors, `0` warnings)
- `herdr-app check` (source + extracted candidate package): **6 / 6 PASS**
- Strict deterministic public candidate package (`scratch/phase23/package/pixel-mine-v0.1.0-rc.5-candidate.zip`): **176 files**, `deterministicDoubleBuildMatch: true`, `extractedVerificationMatch: true`, SHA-256 `50C1DC28BF5BCEE3786EF0FD8826A60F49169F4C6A3BB7BE305B4CFC013934E1`
- Runtime Artwork Integrity: **95 / 95** PNGs intact (`92` original `v0.1.0-rc.4` + `3` approved `23E.2`, zero pixel edits)
- Theme Variants: **16 / 16** | Periodic Timers (`cx.timer.every`): **5 total (unchanged)** | `PUBLIC_RELEASE_BUILD = true`
- Isolated Native Herdr `0.1.18` Evidence (`scratch/phase23/qa-23g/`, `overlays: []`, `errors: []`, 5/5 unique SHA-256 + 18-frame native GIF):
  - **Unmodified extracted RC.5 package:** `shots/native-docked-idle-23g.png` (single ferry peacefully docked at `F0`, zero errors)
  - **Disposable QA-harness-triggered live 2-passenger bidirectional voyage:**
    - `shots/01-boarding-main-dock.png`
    - `shots/02-sailing-east-two-passengers.png` (2 passengers seated visibly, East cell 0, wake ripples, Camera Follow active, clean Main Dock water with zero duplicate boat)
    - `shots/03-arrived-hideout-disembark.png` (arrived at Quiet Hideout Dock `F3`, West cell 1)
    - `shots/04-return-sailing-west.png` (Solar Lantern exploring Quiet Hideout while Thunder Kimono sails West back toward Main Island)
    - `ferry-journey-23g.gif` (18-frame animated native GIF of the complete journey)

---

## Remaining Limitations & Deferred Scope

- Dedicated sitting/riding character frames (`interact.png`) remain deferred to Task `23H` (existing `atlas.png` sprites used cleanly inside the boat cockpit now).
- Personal Herdr runtime was never modified.

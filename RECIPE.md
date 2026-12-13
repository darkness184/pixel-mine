# Pixel Mine

Turn your coding agents into living RPG companions. Explore an interactive pixel-art world, create custom animated characters, and personalize your Herdr workspace with 16 theme variants.

**Your agents. Your characters. Your world.**

![Pixel Mine](preview.png)

## Technical overview

Pixel Mine is a Sakura Night desktop layout for **Herdr** that turns every live coding agent in the active Space into an animated chibi RPG character inside a `395 px` left sidebar alongside your normal Herdr tabs, split terminals, and Files/Changes panels. Switch between **Premium RPG Cards** (live sprites, custom display names, elemental frames, status badges, and optional local Codex quota bars) and the interactive 2.5D **Sakura Island World** (autonomous workplaces, social meetups, landmark visits, foreground depth occlusion, and click reactions), with a pinned **Pomodoro Focus** timer and ore cart below the stage and a natural-language **Character Creation Skill** for adding original characters.

---

## What you see

Pixel Mine uses the bundled **Sakura Night** companion theme (`themes/pixel-mine.json`) — deep plum surfaces (`#171326` chrome/canvas/background, `#241C35` surface, `#302440` raised, `#4A3B60` border), pale text (`#F5F0FF` foreground, `#A79BB8` muted/dim), and violet (`#B77BEE`), sakura pink (`#F29AC7`), lantern amber (`#FFBE73`), and coral error (`#FF898C`) accents. The root window is borderless (`"titlebar": "none"`, `"traffic_lights": [12, 16]`, `8 px` outer padding and gap, `0 px` invisible divider) split into two columns:

- **Left sidebar (`id: "sidebar"`, `395 px` default, resizable `44 px`–`680 px`, `14 px` radius, `1 px` border, `md` shadow):**
  - **Brand bar (`id: "brand"`, `56 px` tall, `window_drag: true`):** Left pickaxe badge (`⛏`), title `Pixel Mine` with subtitle `wibu shafts · pomodoro`, and three right-aligned buttons (`Theme`, `Effects`, `⚙` Settings). Below `160 px` rail width it collapses cleanly to the pickaxe logo and compact `✦` Effects button.
  - **Spaces list (`id: "spaces"`, `184 px` default, resizable `84 px`–`360 px`):** Compact Herdr Spaces list with colored space avatars, active branch/worktree hierarchy, attention dots (`●` for blocked/done, `·` otherwise), `+ New` button, and a compact-mode toggle.
  - **Mine stage + pinned Pomodoro bar (`id: "mine"`, `weight: 1`, `min: 229 px`):**
    - **Stage heading:** Active Space name on the left and a **Cards | World** toggle on the right.
    - **Cards View (default on fresh install):** Adaptive 1-, 2-, or 3-column grid (full-width hero card when 1 worker is present; 2 columns from `284 px` content width; 3 columns from `490 px`). Each compact card (`161 px` grid / `177 px` hero base height) shows an illustrated `160×106` stage framed by a `160×194` beveled overlay and top-left `12×12` pixel emblem, the animated chibi portrait (`96 px` hero / `80 px` grid), custom display name + `✎` edit button (with full worker identity tooltip), status pill (`Idle`, `Working`, `Blocked`, `Completed`, `Error`, `Unknown`), optional detected model line, optional local Codex quota bars (`5h` and `Week`), and a bottom character selector dropdown.
    - **Sakura Island World (default in World View, theme-independent):** An expanded `1536×1568` world containing the unchanged `1536×1024` main island, Quiet Hideout Island, automatic two-way ferry travel, swimming and shore recovery, with a continuous `2560×1024` main-island panorama and seamless night-sky/ocean extensions, five foreground occlusion masks (Torii arch/pillars, red bridge railing, west sakura canopy), an optional collapsible `50 px` decorative shelf (`sakura-shelf.png`), a minimal floating camera HUD (Overview map toggle, zoom percentage + keyboard menu, Fit Island, Follow/Locate crosshair), animated chibi workers with ground shadows, congestion-aware Adaptive Smart World Labels, and pixel VFX. Stays active across Herdr themes and light/dark appearances.
    - **Legacy Phase 2 World (explicit opt-in):** Activates when `shared("pixel-mine.world-stage.v1") === false`, showing `sakura-night.png`, the interactive shelf, and horizontal walking lanes.
    - **Pinned Pomodoro Focus bar (`109 px` tall at the bottom of `mine`):** Circular 25-minute Focus / 5-minute Short Break / 15-minute Long Break progress dial, phase label, `Start` / `Pause` / `Resume` + `Reset` buttons, and a pixel ore cart with live ore counter. Collapses vertically when the sidebar is narrower than `265 px`.
- **Right work area (`id: "work"`, flexible width, `8 px` gap):**
  - **Tabs bar (`id: "tabs"`, `42 px` tall, `window_drag: true`, `12 px` radius):** Pixel Mine tabs presentation using native tab actions and preserved context menus.
  - **Work body (`id: "work-body"`, `8 px` padding/gap):** Shipped active tab container (`id: "main"`) with `14 px` framed terminal panes (`32 px` always-visible `pane` header, `1.5 px` accent focus border, `lone: true`) plus a hidden-by-default `360 px` right stack (`id: "panel"`, `280 px`–`900 px`) hosting Herdr's shipped `files` and `changes` mods.
  - **Status bar (`id: "status"`, `28 px` tall, `12 px` radius, `JetBrains Mono` `11 px`):** Displays `PIXEL MINE`, active Space name, total miner count across all Spaces, live status pills (`mining`, `needs you`, `shipped`, `idle`), and right-side buttons for the Command Palette, Settings, and Switcher.
- **Visual Effects dialog (`mods/pixel-mine-effects/`, `420×540 px` overlay):** Three independent toggles — **Ambient Effects** (petals, sparkles, lantern), **Character Interactions** (greetings, conversations, celebrations, landmark visits, click reactions), and **World Skill Effects** (skill bursts and victory bursts) — plus a reminder that decorative effects never override real agent status.

---

## How it behaves

- **Live agent statuses (always authoritative, independent of Pomodoro):**
  - `working`: Plays a one-shot `skill_burst` row (`170 ms/frame`) with optional 3-phase pixel Skill VFX (`charge` → `release` → `impact`), then transitions to the persistent `work_loop` row (`250 ms/frame`). In Sakura Island World, the worker walks to an available autonomous workplace anchor (`Workshop`, `Torii Courtyard`, `Shrine Terrace`, or `Gazebo`) and settles into active work.
  - `blocked`: Displays the `blocked` animation row (`300 ms/frame`) and amber status badge (`#FFBE73`), immediately interrupting idle roaming, social meetups, or landmark activities.
  - `done` (`Completed`): Plays the one-shot `happy` celebration row (`200 ms/frame`) with sakura pink status (`#F29AC7`), optional victory VFX, and an optional idle-peer group celebration, then returns to `idle`.
  - `error`: Interrupts active work, plays the one-shot `error` row (`380 ms/frame`), and shows the coral badge (`#FF898C`).
  - `idle`: Plays the `idle` row (`350 ms/frame`). In World View with **Character Interactions** enabled and Pomodoro not running, idle workers wander connected walkable regions (`12` polygons, `27` waypoints, serialized corridor queues), hold physical 2D social meetups, visit solo landmarks (Shrine Meditation, Tea House Break, Workshop Visit, Harbor Watching), and share cooperative activities (Shared Tea Break, Harbor Watching Together).
- **Clicks, drags, scroll, and keys:**
  - **Focus a worker:** Click any RPG card or any World worker (within the drag threshold) to run `pane.focus` on its terminal pane. In Sakura Island World, clicking a worker also triggers its character-specific pixel click reaction (`450–680 ms`, `400 ms` cooldown) when Character Interactions are enabled.
  - **Choose character & custom display name:** In Cards View, click the bottom character selector (`▾`) to open the `280×400 px` character picker overlay, or click `✎` beside the name to open the `306×162 px` display-name editor (up to `32` Unicode graphemes, saved per Space + terminal address). New workers automatically pick an unused character in their Space.
  - **Camera controls (Sakura Island World):** Drag the map canvas to pan smoothly (automatically releasing Follow); scroll the mouse wheel to zoom around the cursor; click the map icon to toggle Overview; click Fit Island to frame the full `1536×1024` island; click the crosshair to toggle Follow on the selected worker (right-click to Locate); focus the zoom percentage and press `Enter`/`Space` for presets and landmark shortcuts, or use Arrow keys to pan directly.
  - **Spaces keyboard navigation:** Supports `Up`/`Down`, `Home`/`End`, and `Enter`/`Space` when `pixel-mine-spaces` holds focus.
  - **Pomodoro Focus:** Runs locally in `sessionStorage` and stays visible across Space switches. During an active Focus session, idle workers show a calm work pose while card/world status pills continue reporting true agent status (`Idle`, `Blocked`, etc.). Completing a Focus session awards ore to the cart and advances to a Break phase.
  - **Window dragging:** The `brand` (`56 px`) and `tabs` (`42 px`) blocks set `"window_drag": true`; interactive buttons inside `brand` call `cx.stop_propagation()` on left mouse down so clicks never drag the window accidentally.
  - **Character Creation Skill:** Plain-language character design lives in the Pixel Mine repository at `.agents/skills/pixel-mine-character-creator/SKILL.md`. Because a standard Herdr Gallery installation copies only `layouts/`, `themes/`, and `mods/` into `~/.config/herdr-app`, creating a new character uses a repository checkout (Python 3 + Pillow + Node.js 24+): compatible coding agents auto-discover the skill (shortest fallback: `Use .agents/skills/pixel-mine-character-creator/SKILL.md to create: <idea>`), inspect live contracts, stop for user visual approval (or output copy-ready prompts when image generation is unavailable), validate via `scripts/validate-character.py`, and copy only the updated `mods/pixel-mine/` files non-destructively into `<appHome>/mods/pixel-mine/`.

---

## RC.5 interaction and desktop controls

- **Sprite click:** one press and release below 6 logical pixels focuses the exact terminal immediately. **Pickup:** press once and drag at least 6 logical pixels; release to drop, or Escape to cancel. No second click is required. Background drag pans the camera. Native agent status remains independent of character reactions.
- **Personality:** use Effects and the personality editor for the master interaction toggle, stable per-character profiles, favorite/disliked locations, water/boat preferences, explicit randomization and reset. Reduced motion uses shared fallbacks. Optional `interact.png` and `work.png` are never mandatory for custom packs.
- **World:** Fit, Follow and Locate use the expanded world; the ferry dispatches on demand and can seat two passengers. Minimal/Hidden/Full identity modes, provider badges and Working Aura are configurable through existing controls.
- **Header:** right-click empty header space for the existing new-terminal menu; terminal-tab context menus keep their original behavior.
- **Zoom:** native application zoom shortcuts and Ctrl + wheel on supported Pixel Mine surfaces resize Cards and World without resetting World camera zoom. Ordinary World wheel zoom keeps its established behavior. Native terminal panes and host-owned overlays do not support the Pixel Mine Ctrl-wheel route; use native keyboard zoom there.
- **Appearance:** tested Windows Herdr 0.1.19 cannot provide genuine desktop transparency/blur. The popup shows a concise limitation and Restore Opaque only when cleanup is needed. Restoration removes unsupported layout alpha/blur while preserving custom RGB, themes and saved future-host preferences; repeating it is a no-op with opaque-state confirmation.
- **Coverage limits:** swimmer pickup at the extreme bottom edge can be unreliable; legacy E2E-B2/B3/C1 remain coordinate/timing/stochastic-sensitive. Native deterministic two-passenger ferry passed, but natural simultaneous personal boarding is unobserved. Owner zoom acceptance passed; automated 150% Windows DPI matrix coverage is outstanding. See the release notes for the full evidence classification.

---

## Built from

### Layout tree & theme

- **`layouts/pixel-mine.json`**: Root `row` (`"theme": "pixel-mine"`, `"titlebar": "none"`, `"traffic_lights": [12, 16]`) → `sidebar` (`column`, `395 px`: `brand`, `spaces`, `mine`) + `work` (`column`: `tabs`, `work-body` [`main`, hidden `panel` stack of `files`/`changes`], `status`).
- **`themes/pixel-mine*.json`**: Eight character families and sixteen native Light/Dark variants. Family selection preserves appearance; Sun/Moon/System controls preserve the family through native per-layout slots. Existing `pixel-mine` / `pixel-mine-sakura` IDs retain the original Sakura Dark/Light palettes. The compact Theme grid and native **Settings → Look** remain available.

### Required mods & `props` roles

| Mod Folder | License | Role & `props` |
| --- | --- | --- |
| `mods/pixel-mine/` | `MIT` (cleared code) | Main controller (`main.js` and its runtime ES modules including `provider-scope.js` + `codex-quota.py`). Handles `props.part`: `"brand"`, `"mine"` (with `"showFocusBar": true`, optional `"reducedMotion"` and `"frameDurations"`), `"status"`, `"footer"`, plus overlay dialogs `"character-picker"`, `"character-name"`, and `"world-settings"`. |
| `mods/pixel-mine-spaces/` | `Apache-2.0` (adapted from Herdr `spaces` `v0.1.16`) | Compact Spaces sidebar with Hierarchical Space Tree (`agent-registry.js`, `character-lookup.js`), per-Space manual expansion, Native Order / Attention First sorting, static character portraits, direct local terminal navigation (`pane.focus`), 24 Space materials, git branch/worktree grouping, drag reorder, and keyboard navigation (`"focusable": true`). Remote agent rows remain read-only. |
| `mods/pixel-mine-effects/` | `MIT` | `420×540 px` Visual Effects dialog synchronizing `pixel-mine.ambient.enabled`, `pixel-mine.interactions.enabled`, and `pixel-mine.skill-vfx.enabled` via `shared` state and `globalThis.__pixelMineHost`. |

Shipped Herdr mods reused by `layouts/pixel-mine.json`: `pane`, `files`, `changes` (and `status` invokes `mod.open { name: "company-switcher" }` on the `SWITCHER` button).

### Herdr APIs, commands & external programs disclosed

- **`herdr` imports used:** `agents`, `spaces`, `panes`, `terminals`, `machines`, `run`, `theme`, `props`, `openOverlay`, `closeOverlay`, `layout`, `keys`, `appHome`, `checking`, `exec`, `hc`, `readTextFile`, `shared`, `setShared`, `watchFolder`, `window`, `nextCommand`, plus `fs/promises` (`readFile`) for runtime PNG CRC validation.
- **App commands called (`run`):** `pane.focus`, `app.settings`, `app.palette`, `mod.open`, `space.select`, `space.new`, `space.rename`, `space.move`, `space.close`, `tab.new`.
- **External programs executed (`exec` / `hc`), network access & external file reads — disclosed per Herdr installation safety rules:**
  - **Direct network access:** None. Pixel Mine mods make zero direct HTTP/WebSocket requests.
  - **External file reads:** Reads `<appHome>/shared.json` (read-only key enumeration for stale-pick cleanup) and its own installed PNG assets under `<appHome>/mods/pixel-mine/`. Does not read user project source files or credentials.
  - `git` (via `mods/pixel-mine-spaces/main.js`): reads local repository branch, ahead/behind, and worktree status for Spaces rows.
  - `hc read --lines 0 <address>` (via `mods/pixel-mine/main.js`): reads the active model footer line from local supported agent terminals when Cards View is visible.
  - `python` / `python3 <appHome>/mods/pixel-mine/codex-quota.py`: optional local stdlib helper that queries the user's own signed-in `codex app-server` (`account/rateLimits/read`) every 2 minutes when local Codex workers are visible in Cards View. Makes no direct HTTP requests itself and skips remote machines.
  - `powershell.exe` (Windows only, via `mods/pixel-mine/world-asset-digests.js`): fixed-allowlist `Get-FileHash` SHA-256 verification of shipped Walk, occlusion, and backdrop PNGs only when Herdr's native binary `readFile` sandbox denies binary reads.
  - *Public provider scope:* Unsupported third-party CLI quota probes are disabled in public builds via `mods/pixel-mine/provider-scope.js`; any agent reporting Herdr OSC 7501 status animates normally.
- **Persistent `shared.json` keys written:** `pixel-mine.pick.<space>.<address>`, `pixel-mine.character-names.v1.<key>`, `pixel-mine.space-material-icons.v1`, `pixel-mine.space-tree-preferences.v1.<key>`, `pixel-mine.ambient.enabled`, `pixel-mine.interactions.enabled`, `pixel-mine.skill-vfx.enabled`, `pixel-mine.world-stage.v1`, `pixel-mine.world-stage-camera.v1`, `pixel-mine.world-stage-zoom.v1`, `pixel-mine.world-shelf-compact.v1`.

### Asset requirements (114 approved runtime PNGs; source RGB/RGBA formats preserved)

| Category | Paths | Exact Dimensions |
| --- | --- | --- |
| **Portrait atlases (8)** | `mods/pixel-mine/sprites/chibi/<id>/atlas.png` | `512×768` (`4×6` grid of `128×128` cells: `idle`, `work_loop`, `skill_burst`, `happy`, `blocked`, `error`) |
| **Optional interaction atlases (8 built-in)** | `mods/pixel-mine/sprites/chibi/<id>/interact.png` | `512×640`, `4×5` 128-pixel cells, RGBA8; 160 total cells |
| **Optional Working atlases (8 built-in)** | `mods/pixel-mine/sprites/chibi/<id>/work.png` | `512×128`, `4×1` 128-pixel cells, RGBA8; 32 total frames |
| **Phase 23 environment (6)** | Quiet Hideout Island, ferry, water repair, edge-matched left/right horizons and deterministic panorama | Exact source formats, dimensions and SHA-256 in `ASSET_LICENSES.md`; panorama `2560×1024` |
| **Walk atlases (8)** | `mods/pixel-mine/sprites/chibi/<id>/walk.png` | `512×256` (`4×2` grid of `128×128` cells: row `0` right, row `1` left, valid PNG chunk CRCs) |
| **Card backgrounds (8)** | `mods/pixel-mine/art/cards/<id>.png` | `160×106` (reproducible via `scripts/build-card-art.py`) |
| **Card frames (8)** | `mods/pixel-mine/art/cards/<id>-frame.png` | `160×194` (reproducible via `scripts/build-card-art.py`) |
| **Card emblems strip (1)** | `mods/pixel-mine/art/cards/emblems.png` | `12*N × 12` (`96×12` for 8 characters, matching `cardThemeIds` order) |
| **Sakura Island map (1)** | `mods/pixel-mine/art/experimental/sakura-island-v3.png` | `1536×1024` |
| **Foreground occluders (5)** | `mods/pixel-mine/art/experimental/island-occlusion/*.png` | Derived from the island map via `scripts/extract-island-occlusion.py` |
| **Seamless backdrop (3)** | `mods/pixel-mine/art/experimental/island-background/{sky,horizon,ocean}.png` | Edge-matched pixel extensions for zoomed-out World View |
| **Legacy World art (2)** | `mods/pixel-mine/art/{sakura-night,sakura-shelf}.png` | Legacy backdrop and interactive shelf |
| **Space material icons (48)** | `mods/pixel-mine-spaces/art/space-materials/{24,48}/<id>.png` | `24×24` (Spaces sidebar) and `48×48` (material picker) for all 24 materials |

### Installation & validation (non-destructive)

Verify the official `pixel-mine-v0.1.0-rc.8.zip` against its published
`.sha256.txt` before extraction. Keep the matching `.manifest.json`. The
installer is shipped at `scripts/install_pixel_mine.py`; run it from the
verified extraction with Python 3. Windows validation uses the documented
Herdr combination below.

**Fresh install (PowerShell)**

```powershell
$appHome = if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } else { Join-Path $HOME '.config/herdr-app' }
$backup = Join-Path $HOME ('pixel-mine-backups/rc8-' + (Get-Date -Format yyyyMMdd-HHmmss))
# Set this to the complete SHA-256 from the official checksum file.
$sha = '<published RC.8 SHA-256>'
python scripts/install_pixel_mine.py fresh --archive ./pixel-mine-v0.1.0-rc.8.zip --sha256 $sha --app-home $appHome --backup $backup
```

Use the archive's actual path if it is outside the extraction. The installer
checks the archive and refuses existing Pixel Mine mod directories or colliding
layout/theme files before copying. It leaves unrelated files and user state
alone. Use a new backup directory outside the app home for each attempt.
The target filesystem must support same-directory hard links for atomic
no-overwrite writes. Avoid linked runtime paths and simultaneous installers
or edits to the target files. If a check fails, resolve the named collision
or use an isolated app home. Do not retry with forced copies.

**Upgrade an official RC.7 install**

```powershell
python scripts/install_pixel_mine.py upgrade --archive ./pixel-mine-v0.1.0-rc.8.zip --sha256 $sha --rc7-archive ./pixel-mine-v0.1.0-rc.7.zip --app-home $appHome --backup $backup
```

The installer pins the RC.7 archive checksum and verifies the baseline of the
six files it replaces before any runtime write. It adds `world-startup.js`
first and updates `mods/pixel-mine/main.js` last. Existing layouts, themes,
artwork, shared state, character assignments, terminal sessions and personal
provider overrides stay intact. A modified target file, partial install or
already-upgraded target stops the upgrade; review the files and recover the
prior journal if appropriate. This path does not migrate custom forks or older
releases automatically.

**Validate and activate**

```powershell
herdr-app check "$appHome/mods/pixel-mine"
herdr-app check "$appHome/mods/pixel-mine-spaces"
herdr-app check "$appHome/mods/pixel-mine-effects"
herdr-app do layout.switch --name pixel-mine
herdr-app status
```

Run activation against the Desktop instance that owns that app home. Native
file watching can reload reviewed replacements without restarting Desktop,
Core or terminals. If checks or reload fail, keep the journal and recover
instead of replacing the whole mod or configuration directory.
Switching away from Pixel Mine is available through **Ctrl+Shift+L**.

**Recover an interrupted installation, roll back, or uninstall a fresh copy**

Switch to another layout and select an unaffected theme if removing the
active Pixel Mine layout or theme. Then use the backup from the corresponding
install:

```powershell
python scripts/install_pixel_mine.py recover --app-home $appHome --backup $backup
```

Recovery restores only recorded originals and removes only matching additions.
An upgrade rollback restores RC.7 files and removes `mods/pixel-mine/world-startup.js`. A fresh-install rollback removes
its recorded runtime files and removes empty mod directories created by the
installer. Shared preferences and directories with other files stay in place. Drift or mismatched hashes stop recovery before a restore pass.
If no journal manifest was written, runtime writes did not begin; keep
the incomplete backup for diagnosis and choose a new backup path. If the
journal is missing for an older install, review a known archive inventory
and remove only confirmed Pixel Mine files after switching away.
Never delete the app home or restore an old shared-state snapshot over live data.

### Classic and Hierarchy

Expand a Space and use its tree button beside Sort to opt into Hierarchy.
Expand branches independently. Click a pane-bound row to focus its live
local pane. Select Peek on a pane-less row to open the native overlay
without adding a pane. Classic remains the default. Cards and World
continue to show the active Space's pane-bound agents, and Pomodoro
remains below them. The hierarchy count includes discovered pane-less
agents and collapsed descendants. The footer count is pane-bound.
See [optional terminal labels](docs/TERMINAL-LABELS.md) for aliases and roles.

### Safe customization

- **Clone before editing layout/mod structure:** Run `herdr-app do layout.clone '{"name":"pixel-mine","as":"my-pixel-mine"}'` or edit `layouts/pixel-mine.json` props on your copy (`"reducedMotion": true`, `"frameDurations": { "idle": 350, "work": 250, "skill": 170, "blocked": 300, "happy": 200, "error": 380 }`).
- **World toggles without code edits:** Click `⚙` in Sakura Island World to show/hide the decorative shelf (`pixel-mine.world-shelf-compact.v1`), or set `"pixel-mine.world-stage.v1": false` in `shared.json` to use Legacy Phase 2 World.
- **Create custom characters:** Follow `.agents/skills/pixel-mine-character-creator/SKILL.md` and validate with `python scripts/validate-character.py --character <id>`.

---

## Watch out

- **Validated host:** RC.8 feature and performance evidence is from Windows **Herdr Desktop 0.1.21 and herdr-core 0.1.23**. Minimum compatible versions and other host combinations remain unverified. This recipe does not update Herdr.
- **`themes/pixel-mine.json` recommended with the layout:** Bundled **Sakura Night** (`pixel-mine`) pairs with the layout chrome by filename; Sakura Island 2.5D World also stays active if you switch to another Herdr theme or appearance (set `"pixel-mine.world-stage.v1": false` in `shared.json` to opt into Legacy Phase 2 World).
- **Windows binary `readFile` sandbox:** On Windows, Herdr's QuickJS `readFile` may deny raw PNG reads inside `<appHome>`. `world-asset-digests.js` falls back to matching exact uppercase SHA-256 hashes via fixed-path PowerShell `Get-FileHash`. Any new or replaced `walk.png`, occlusion mask, or backdrop PNG **must** have its updated uppercase SHA-256 registered in `mods/pixel-mine/world-asset-digests.js` or World View will fall back to stationary portraits.
- **Current static-registry architecture (before Phase 4 SDK):** Dynamic emblem strip width (`13 * cardThemeIds.length` in `card-view.js`) and arbitrary multi-color click VFX palettes (`character-click-vfx.js`) are supported out of the box; adding a new character still registers it across the static runtime tables documented in [docs/CHARACTER-CONTRIBUTION.md](docs/CHARACTER-CONTRIBUTION.md) and `.agents/skills/pixel-mine-character-creator/references/technical-contract.md`. World View preserves `7` verified grounded simultaneous spawns (`ISLAND_SPAWNS`) shared safely across selectable roster characters.
- **Optional `SWITCHER` button:** The status bar's `SWITCHER` button runs `mod.open { name: "company-switcher" }`; if that mod is not installed in your Herdr home, the button is a no-op.
- **Generated `gpui-kit.d.ts`:** Running `herdr-app check` rewrites `gpui-kit.d.ts` inside each mod directory; keep it gitignored and excluded from release ZIPs.
- **Artwork clearance requirement:** A working Herdr install requires all cleared runtime PNGs recorded in `ASSET_LICENSES.md` to be present.

---

## Done when

1. `herdr-app check` exits `0` for `mods/pixel-mine`, `mods/pixel-mine-spaces`, and `mods/pixel-mine-effects` with zero errors.
2. `herdr-app do layout.switch --name pixel-mine` switches cleanly to Pixel Mine while preserving all existing user layouts, `shared.json` preferences, unrelated mods, and open terminal sessions (`Ctrl+Shift+L` switches back cleanly).
3. **Cards View** renders every active Space worker with its elemental card stage, frame, emblem, animated portrait, live status pill, character picker (`▾`), and custom display name editor (`✎`), and clicking a card focuses its terminal pane.
4. **World View** renders **Sakura Island** (with seamless sky/ocean backdrop, foreground occlusion, drag-pan, cursor-centered wheel zoom, Overview/Explore/Follow camera modes, autonomous workplaces, Adaptive Smart World Labels, and click reactions) consistently across Herdr themes while preserving explicit Legacy World opt-in via `pixel-mine.world-stage.v1: false`.
5. **Visual Effects** (`Effects` button) independently toggles Ambient Effects, Character Interactions, and World Skill Effects without affecting real agent statuses.
6. **Pomodoro Focus** counts down, supports Start/Pause/Resume/Reset, persists across Space switches, and increments ore on completed focus sessions.
7. Repository verification passes (`node --test tests/*.test.mjs`, `node --check` on all production JS modules, and `python scripts/validate-character.py --all` in strict mode once public artwork clearance closes).

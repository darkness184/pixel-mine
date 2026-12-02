---
name: pixel-mine-character-creator
description: >
  Create a new original Pixel Mine chibi character end-to-end from a plain natural-language
  description in Vietnamese or English (e.g. "Tạo một nhân vật nữ, tóc màu hồng, có bươm bướm
  bay xung quanh, sử dụng aura 7 sắc cầu vồng, mặc đồ cổ trang."). Automatically discovers all
  repository sprite, atlas, Walk, Premium RPG Card, VFX, and packaging specifications without
  asking the user for technical details, infers creative defaults, enforces visual approval
  before full asset production, enforces originality/provenance checks, and validates the pack.
---

# Pixel Mine — Natural-Language Character Creation Skill

Use this skill whenever a user wants to design, propose, generate, or integrate a new playable chibi character for **Pixel Mine** (Herdr Desktop).

## Core Principles

1. **Ordinary-User First (Zero Technical Interrogation):**
   - Users describe *ideas* in plain Vietnamese or English — e.g.:
     > *"Tạo một nhân vật nữ, tóc màu hồng, có bươm bướm bay xung quanh, sử dụng aura 7 sắc cầu vồng, mặc đồ cổ trang."*
   - **NEVER** ask the user for pixel dimensions (`512×768`), atlas row indices, PNG color types, `footOffset`, hex palette keys, or JS file names.
   - Discover every technical contract automatically from the live repository files listed in Step 1.
2. **Originality & Rights Hygiene:**
   - Reject or steer away from recognizable third-party franchise characters, names, logos, or copyrighted costumes.
   - Never assume AI-generated images are automatically licensed for public redistribution; always prepare a complete provenance record for `ASSET_LICENSES.md`.
3. **Mandatory Visual Approval Gate:**
   - **STOP after presenting the Concept Brief + Concept Visual Preview.**
   - Do **not** generate the full 24-frame portrait atlas, 8-frame Walk sheet, card PNGs, or runtime registration edits until the user / `@darkness184` explicitly approves the visual concept.
4. **Preserve Existing Runtime & Saves:**
   - Never overwrite or rename existing stable roster IDs (`thunder`, `golden`, `amber`, `lavender`, `sakura`, `nao-star`, `luna-moon`, `prism-hanfu`) unless explicitly authorized by an approved replacement task.

---

## Agent Discovery, Gallery Installation & Shortest Fallback Invocation

- **Automatic discovery (repository checkout):** Coding agents that scan `.agents/skills/*/SKILL.md` (including Antigravity) discover this skill automatically when working inside a Pixel Mine repository checkout.
- **Repository pointer:** `AGENTS.md` also references `.agents/skills/pixel-mine-character-creator/SKILL.md` for agents that load repo instructions first.
- **Herdr Gallery installations (`~/.config/herdr-app`):** A standard Herdr Gallery install copies only `layouts/`, `themes/`, and `mods/` into `~/.config/herdr-app` — it does **not** copy repository-level `AGENTS.md`, `.agents/skills/`, `scripts/`, or `tests/`. To create a custom character, open or clone the Pixel Mine repository (requires Python 3 + Pillow for card/sprite cleanup and Node.js 24+ for tests), create and validate the character there, then copy only the updated `mods/pixel-mine/` files into `<appHome>/mods/pixel-mine/` (never overwriting `shared.json`, `settings.json`, other layouts, or terminals), run `herdr-app check "<appHome>/mods/pixel-mine"`, and reload with `herdr-app do layout.switch --name pixel-mine`.
- **Shortest fallback invocation (for agents without automatic skill discovery):**
  > `Use .agents/skills/pixel-mine-character-creator/SKILL.md to create: <your plain-language character idea>`

## Handling Unavailable Image Generation

If the active agent session does not have image-generation tooling available (or the user is doing a design dry run):
1. Complete Steps 1–3 normally (auto-discover live repo specs, infer creative defaults, present the Concept Brief, palette, animation plan, card theme, VFX plan, and provenance requirements).
2. Output complete, copy-ready **Concept Preview** (and optional Atlas/Walk/Card) prompts from `references/prompt-templates.md` so the user or an artist can generate the artwork externally.
3. **Never claim visual completion or produce placeholder stub PNGs.** Explicitly state that artwork generation is pending and pause at the **Visual Approval Gate** until real visual art is rendered and reviewed.

---

## Step 1 — Auto-Discover Live Technical Specifications

Before proposing or building anything, read the live repository contract files (do not rely on stale memory):

- `mods/pixel-mine/character-pack.js` — authoritative portrait sheet grid (`PACK_SHEET`, `PACK_ANIMATIONS`, `PACK_FRAME_MS`)
- `mods/pixel-mine/chibi-roster.js` — active `ROSTER` IDs and display names (check for ID collisions!)
- `mods/pixel-mine/world-walk.js` & `mods/pixel-mine/scene.js` — Walk sheet grid (`4×2`, `128×128`, `right: 0, left: 1`, `frameDurationMs: 125`, `|footOffset| <= 5`) and standing `footing` alignment table
- `mods/pixel-mine/card-theme.js` & `scripts/build-card-art.py` — Premium RPG Card palette schema, `160×106` background, `160×194` frame, and `12×12` emblem strip
- `mods/pixel-mine/skill-vfx.js` & `mods/pixel-mine/character-click-vfx.js` — 3-phase Skill Burst / Happy VFX and 8-shape Click Reaction contract
- `mods/pixel-mine/interaction.js` — `PERSONALITY` social style (`preferredInteraction`, `reactionStyle`, `effectColor`, `skillEffect`)
- `mods/pixel-mine/world-asset-digests.js` & `scripts/package-release.py` — Windows digest fallback and deterministic runtime allowlist
- `ASSET_LICENSES.md` — provenance and license catalog

See [references/technical-contract.md](references/technical-contract.md) for the verified baseline schema.

---

## Phase 23 interaction compatibility

Read [references/interaction-contract.md](references/interaction-contract.md) before integration.
Include a personality profile and shared-fallback checklist in the concept brief. Standard
atlas.png and walk.png remain sufficient; dedicated interaction artwork is optional.
All existing visual approval and artwork provenance gates remain mandatory.

## Step 2 — Parse Natural Language & Infer Creative Defaults

Extract every cue from the user's description (supporting Vietnamese and English) and fill sensible, cohesive pixel-art defaults for anything omitted:

| Dimension | Auto-Inferred Output | Example (*pink-haired cổ trang butterfly rainbow aura*) |
| --- | --- | --- |
| **Stable ID** | Unique lowercase kebab-case slug (`^[a-z][a-z0-9-]{1,23}$`), checked against `ROSTER` | `prism-hanfu` (or `diep-vu` / `rainbow-silk`) |
| **Display Name** | Memorable 2-word RPG title (original, non-franchise) | `Prism Hanfu` *(Cổ Trang Điệp Vũ)* |
| **Silhouette & Outfit** | Chibi 2-head proportion readable at `52–68 px` sidebar scale; clear headgear/hair + flowing costume silhouette | Long rose-pink hair with ornate hairpin, layered pastel traditional robes (*cổ trang*) with trailing sleeves and fluttering butterfly accents |
| **Color Palette** | Sakura Night–compatible `primary`, `secondary`, `surface`, `line` + rainbow/motif accent stops | `primary: #F472B6`, `secondary: #A5F3FC`, `surface: #2B152C`, `line: #8C4A88`, rainbow prism accents (`#FF6B8B`, `#FFD166`, `#7AE582`, `#60A5FA`, `#C084FC`) |
| **Emblem Glyph** | Single distinct `12×12` pixel-art icon + fallback Unicode glyph | Butterfly crest (`❖` / pixel butterfly) |
| **6 Portrait Rows** | Cohesive 4-frame poses for `idle`, `work_loop`, `skill_burst`, `happy`, `blocked`, `error` | Gentle sleeve sway & circling butterflies (`idle`), focused calligraphy/charm weaving (`work_loop`), 7-color prism aura + butterfly burst (`skill_burst`), joyful spin with rainbow petals (`happy`), startled "?" with hovering butterfly (`blocked`), tangled ribbon/dizzy spiral (`error`) |
| **Walk Cycle (2 Rows)** | Crisp 4-frame `right` (row 0) and `left` (row 1) stride with trailing robe hem & consistent foot baseline (`|footOffset| <= 5`) | Flowing sleeve & butterfly trail while stepping cleanly left/right |
| **Card Stage Art** | Procedural `160×106` background + `160×194` ornamental frame + `12×12` emblem matching `scripts/build-card-art.py` | Soft plum-pink pavilion mist, prismatic 7-color arc, orbiting pixel butterflies, gold-pink filigree bevel frame |
| **Skill & Click VFX** | 3-phase `skill-vfx.js` (`charge`/`release`/`impact`) + `character-click-vfx.js` shape (`butterfly` / `prism`) & colors | Rainbow aura ring + fluttering prism-colored butterfly pixels on click (`~600 ms`, bounded `<= 36` primitives, zero new timers) |
| **Social Personality** | `interaction.js` entry (`greeting` or `conversation`, `reactionStyle`, `effectColor`, `skillEffect`) | `preferredInteraction: 'greeting'`, `reactionStyle: 'butterfly'`, `effectColor: '#F472B6'` |

---

## Step 3 — Present Concept Brief & Request Visual Approval (MANDATORY GATE)

Before generating full sprite sheets or editing runtime files, present to the user (in the user's language):

1. **Character Identity & Creative Brief:** Inferred ID, display name, visual concept, outfit/hair/motif details, Sakura Night palette swatch, animation pose plan, card stage concept, and VFX concept.
2. **Single Visual Concept Preview** (optional draft sketch/idle pose preview if image generation is available in the session) checked for readability at actual `62–68 px` sidebar scale.
3. **Originality & Provenance Notice:** Confirm the concept is 100% original and note what provenance fields will be recorded in `ASSET_LICENSES.md`.
4. **Explicit Approval Prompt:** Ask the user to approve the look or request adjustments **before** building the full 24-frame portrait atlas, 8-frame Walk sheet, Premium Card PNGs, and code wiring.

> **STOP HERE** until the user approves the visual concept!

---

## Step 4 — Generate Approved Assets, Clean Pixels & Wire Runtime Integration

Only **after** explicit visual approval:

1. **Preserve Identity & Separate Heavy VFX:** Condition all multi-frame sprite sheets directly on the approved master concept image (never regenerate the character identity independently per row). Keep heavy full-body aura bursts restricted to `skill_burst` and runtime `skill-vfx.js` / `character-click-vfx.js` rather than baking maximum-size VFX into `idle`, `work_loop`, `blocked`, or `walk.png`.
2. **Generate & Deterministically Clean Assets** using [references/prompt-templates.md](references/prompt-templates.md) and the reusable Pillow cleanup workflow in `docs/CHARACTER-ART-TEMPLATES.md`:
   - Portrait atlas: `mods/pixel-mine/sprites/chibi/<id>/atlas.png` (`512×768`, 8-bit RGBA, `4×6` `128×128` grid)
   - Walk atlas: `mods/pixel-mine/sprites/chibi/<id>/walk.png` (`512×256`, 8-bit RGBA, `4×2` `128×128` grid, valid PNG CRCs)
   - **Mandatory Cleanup & Alignment:** Extract onto pure transparent RGBA via exterior flood-fill, remove enclosed neutral background pockets inside curved VFX loops while protecting center-face sclera and light costumes, strip outer anti-alias fringe halos, normalize body height consistently across all 24 portrait + 8 walk frames, lock grounded shoes to the shared baseline (`y ≈ 124`, `|footOffset| <= 5`), verify zero edge clipping (`>= 1 px` transparent margin), and inspect dark `#171326` QA contact sheets + animated GIF previews + `128 / 68 / 52 px` sidebar renders before wiring runtime code.
   - Premium Card PNGs: extend `scripts/build-card-art.py` and run `python scripts/build-card-art.py --only <id>` to output `mods/pixel-mine/art/cards/<id>.png` (`160×106`), `<id>-frame.png` (`160×194`), and extended `emblems.png` (`12*N × 12`, preserving all earlier emblems pixel-for-pixel and leaving unrelated card PNGs untouched).
3. **Register the character cleanly across all live runtime modules** (without touching existing character IDs, existing sprites, or Pomodoro logic, and without adding new periodic timers):
   - `mods/pixel-mine/chibi-roster.js` (`ROSTER` — append new entry last)
   - `mods/pixel-mine/world-walk.js` (`WALK_ART` with verified `footOffset`) & `mods/pixel-mine/scene.js` (`footing` with matching `footOffset`)
   - `mods/pixel-mine/card-theme.js` (`themes` — append last in exact `emblems.png` order; `card-view.js` scales emblem strip width dynamically via `13 * cardThemeIds.length`)
   - `mods/pixel-mine/skill-vfx.js` (bounded 3-phase `skill` + `happy` VFX inside `84×76`)
   - `mods/pixel-mine/character-click-vfx.js` (`CLICK_EFFECTS` + shape; supports arbitrary non-empty color palettes — 1, 2, or multi-color — with safe empty-palette fallback and `<= 36` primitives)
   - `mods/pixel-mine/interaction.js` (`PERSONALITY`)
   - `mods/pixel-mine/world-asset-digests.js` (exact uppercase SHA-256 of `walk.png` for Windows binary-read fallback)
   - `scripts/package-release.py` (`RUNTIME_ALLOWLIST`)
4. **Record Complete Provenance:** Add an honest provenance & license entry in `ASSET_LICENSES.md` (tool, date, prompts, input sources, cleanup procedure, uppercase SHA-256 digests, originality check, and explicit pending vs. verified redistribution status — never assume AI generation grants copyright clearance).

---

## Step 5 — Validate Everything Automatically & Verify Native Runtime

Run the full validation suite and inspect actual sidebar-scale renders (`128 px`, `68 px`, and `52 px`) plus an isolated native Herdr Desktop verification (`HERDR_APP_HOME` with synthetic OSC 7501 `state=<status>:app=<name>` agents, never overwriting the user's regular Herdr profile):

```powershell
python scripts/validate-character.py --character <id> --allow-pending-provenance
python scripts/validate-character.py --all --allow-pending-provenance
node --test tests/*.test.mjs
Get-ChildItem mods/pixel-mine/*.js, mods/pixel-mine-spaces/*.js, mods/pixel-mine-effects/*.js | ForEach-Object { node --check $_.FullName }
herdr-app check mods/pixel-mine
python scripts/package-release.py --output-dir dist --name pixel-mine-custom-check
```

Use strict validation (`python scripts/validate-character.py --character <id>` without `--allow-pending-provenance`) for public release candidates. Do not claim completion until every validator check, unit test, syntax check, dark-backdrop sprite QA, and isolated native Herdr Desktop verification passes.

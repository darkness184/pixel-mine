# Pixel Mine Character Contribution Guide

Pixel Mine supports **two entry paths** for contributing a new original character:

1. **Plain-Language Idea Path (for everyone):** Describe your character in natural Vietnamese or English using the reusable **Character Creation Skill** (`.agents/skills/pixel-mine-character-creator/SKILL.md`). You do not need to specify sprite dimensions, JSON schemas, or JS modules.
2. **Artist & Developer Path:** Produce assets directly against the repository technical contract and run `scripts/validate-character.py` to verify every requirement before opening a pull request.

---

## 1. Plain-Language Workflow (Recommended)

Simply describe your idea, for example:
> *"Tạo một nhân vật nữ, tóc màu hồng, có bươm bướm bay xung quanh, sử dụng aura 7 sắc cầu vồng, mặc đồ cổ trang."*

**Fallback invocation (if your coding agent does not auto-discover `.agents/skills/`):**
> `Use .agents/skills/pixel-mine-character-creator/SKILL.md to create: <your plain-language character idea>`

The Character Creation Skill will automatically:
1. Read the live repository contract (`character-pack.js`, `chibi-roster.js`, `world-walk.js`, `card-theme.js`, `skill-vfx.js`, `character-click-vfx.js`, `interaction.js`, `world-asset-digests.js`, `package-release.py`).
2. Infer creative defaults (unique kebab-case ID, original display name, Sakura Night palette, outfit/motif plan, 6-row portrait animations, 2-row Walk cycle, Premium RPG Card backdrop/frame/emblem, and Skill/Click VFX).
3. Present a **Concept Brief & Visual Preview** (or complete copy-ready art generation prompts if image generation is unavailable in your session) and **pause for explicit visual approval** before generating full sheets or modifying runtime files.
4. Once visually approved, produce the full asset set, register runtime hooks, record provenance in [ASSET_LICENSES.md](../ASSET_LICENSES.md), and validate with `scripts/validate-character.py`.

---

## 1B. Local Personal Character vs. Community Contribution Workflows

- **Local Personal Character Workflow (Private Use):**
  1. Design and approve your character concept locally using the skill and [CHARACTER-ART-TEMPLATES.md](CHARACTER-ART-TEMPLATES.md).
  2. Place your `atlas.png`, `walk.png`, and card PNGs under `mods/pixel-mine/`, register them locally, and validate with `python scripts/validate-character.py --character <id> --allow-pending-provenance`.
  3. Keep personal or unverified art private — do not submit it to a public pull request.
- **Community Contribution Workflow (Public PR):**
  1. Open a [New Character Proposal](../.github/ISSUE_TEMPLATE/new_character.yml) issue first for concept & originality review by `@darkness184`.
  2. After `@darkness184` grants visual concept approval, produce the full asset set and add a complete provenance entry in [ASSET_LICENSES.md](../ASSET_LICENSES.md) using the template below.
  3. Run strict validation (`python scripts/validate-character.py --character <id>` without `--allow-pending-provenance`), `node --test tests/*.test.mjs`, and `herdr-app check mods/pixel-mine`.
  4. Open a pull request completing the **Conditional Character Contribution Checklist** in `.github/pull_request_template.md`.

---

## 1C. Required Provenance Record Template (for `ASSET_LICENSES.md`)

```markdown
| <N> | `mods/pixel-mine/sprites/chibi/<id>/atlas.png` (`<id>` — <Display Name>) | Original character by `<handle/name>` (zero third-party image inputs) | `<tool + version>` + Pillow cleanup | `<SPDX or LICENSES/ARTWORK-LICENSE.txt>` | **`VERIFIED (<License>)`** | `<UPPERCASE_SHA256>` |
| <N+1> | `mods/pixel-mine/sprites/chibi/<id>/walk.png` (`<id>` — <Display Name>) | Original Walk sheet by `<handle/name>` | `<tool + version>` + Pillow cleanup | `<SPDX or LICENSES/ARTWORK-LICENSE.txt>` | **`VERIFIED (<License>)`** | `<UPPERCASE_SHA256>` |
```

---

## 1D. Maintainer Approval Requirements & Current Architectural Limitations

- **Maintainer approval (`@darkness184`):** Every official roster addition or replacement requires (1) concept originality & visual approval before full sheet generation, (2) sidebar-scale visual QA (`52 px` and `62–68 px`), and (3) strict provenance & license verification in `ASSET_LICENSES.md`.
- **Current static-registry architecture (Phase 4 Character SDK backlog):**
  - Registration is currently spread across static source files (`chibi-roster.js`, `world-walk.js`, `scene.js`, `card-theme.js`, `skill-vfx.js`, `character-click-vfx.js`, `interaction.js`, `world-asset-digests.js`, `scripts/package-release.py`) plus `scripts/build-card-art.py` rather than a single declarative character manifest.
  - `mods/pixel-mine/art/cards/emblems.png` is a horizontal strip (`12*N × 12`, currently `96×12` for 8 characters) tightly coupled to `cardThemeIds` order (`card-view.js` scales strip width dynamically via `13 * cardThemeIds.length`).
  - `ISLAND_SPAWNS` in `mods/pixel-mine/world-navigation.js` defines 7 grounded simultaneous spawn anchors shared across the selectable roster (currently 8 characters).
  - Single-manifest plugin character loading without editing core files is planned for the **Phase 4 Character SDK**.

---

## 2. Asset & Technical Checklist

| Artifact | Path | Exact Spec |
| --- | --- | --- |
| **Portrait Atlas** | `mods/pixel-mine/sprites/chibi/<id>/atlas.png` | `512 × 768`, 8-bit RGBA (`4×6` `128×128` cells: `idle`, `work_loop`, `skill_burst`, `happy`, `blocked`, `error`) |
| **Walk Cycle Atlas** | `mods/pixel-mine/sprites/chibi/<id>/walk.png` | `512 × 256`, 8-bit RGBA (`4×2` `128×128` cells: row 0 = right, row 1 = left, valid PNG CRCs) |
| **Card Stage Background** | `mods/pixel-mine/art/cards/<id>.png` | `160 × 106`, 8-bit RGBA (generated via `scripts/build-card-art.py`) |
| **Card Ornamental Frame** | `mods/pixel-mine/art/cards/<id>-frame.png` | `160 × 194`, 8-bit RGBA (narrow outer bezel; clear interior for text/controls) |
| **Shared Emblem Strip** | `mods/pixel-mine/art/cards/emblems.png` | `12*N × 12`, 8-bit RGBA (`12×12` icon per character in `cardThemeIds` order) |

### Required Runtime Registration Points
1. `mods/pixel-mine/chibi-roster.js` — add `{ id, name }` to `ROSTER`.
2. `mods/pixel-mine/world-walk.js` — add `<id>: footOffset` (`|footOffset| <= 5`) to `WALK_ART` and matching `footing` entry in `mods/pixel-mine/scene.js`.
3. `mods/pixel-mine/card-theme.js` — add palette & paths to `themes`.
4. `mods/pixel-mine/skill-vfx.js` — add 3-phase `skill` (`charge`/`release`/`impact`) + `happy` effect.
5. `mods/pixel-mine/character-click-vfx.js` — add `CLICK_EFFECTS[<id>]` (short bounded burst, zero new timers).
6. `mods/pixel-mine/interaction.js` — add `PERSONALITY[<id>]`.
7. `mods/pixel-mine/world-asset-digests.js` — register uppercase SHA-256 of `walk.png`.
8. `scripts/package-release.py` — add the 4 new PNGs to `RUNTIME_ALLOWLIST`.

---

## 3. Originality, Provenance & Visual Review Rules

- **Original designs only:** Do not submit recognizable third-party franchise characters, trademarked names, or scraped sprite rips.
- **Mandatory provenance record:** Every submitted character must include a complete entry in [ASSET_LICENSES.md](../ASSET_LICENSES.md) listing creator, tool(s), reference inputs (if any), explicit license grant, and file SHA-256 digests.
- **Visual approval required:** `@darkness184` approves the visual concept before full asset integration, and final sprites must be verified at actual sidebar sizes (`52 px` narrow and `62–68 px` standard).
- **Automated validation:** Run `python scripts/validate-character.py --character <id>` and `node --test tests/*.test.mjs` before opening a pull request.

## Character interaction settings

Open a Card character picker and choose **Configure personality** for its currently assigned character. Controls cycle through valid trait, water, boat and intensity values; location slots cycle through valid zones. Changes save immediately and apply to all agents using that character definition. Random Personality explicitly rerolls and saves; Reset restores a repeatable valid baseline. The existing Effects ? Character Interactions toggle controls the shared engine. Reduced-motion behavior and native agent status remain authoritative.

Character authors should read `.agents/skills/pixel-mine-character-creator/references/interaction-contract.md`. Standard atlas and walk sheets remain sufficient; dedicated interaction artwork is optional. An exported version-1 profile can be validated using `python scripts/validate-character.py --character <id> --personality-profile <profile.json>`; it is not automatically imported into user preferences.

## RC.5 optional Working artwork and gesture compatibility

Standard `atlas.png` and `walk.png` remain sufficient. Optional `work.png` is 512×128 RGBA8,
four 128×128 frames at 220 ms/frame, anchor `[64,123]`; register its digest and packaging
entry only when the owner has approved actual artwork. Read `world-work-art.js` for the
live contract. Missing/corrupt work artwork falls back to this character's own `work_loop`;
missing/corrupt `interact.png` uses the same character's shared reaction fallbacks.
No cross-character art substitution, new timers or mandatory optional sheets.
Validate personality exports with `--personality-profile`; initialization and reaction choice
are stable outside render. Preserve future schemas, reduced motion and saved overrides.
Current input contract: click-release focuses immediately; one press and drag picks up,
Escape cancels. No second click is required. See the interaction contract for profile enums,
locations, optional five-row interaction art, and disposable custom-pack acceptance.

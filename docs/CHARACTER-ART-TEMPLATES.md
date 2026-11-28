# Pixel Mine Reusable Artwork Generation Templates

This reference provides standardized, repeatable artwork templates for contributors and AI-assisted workflows. For the full natural-language workflow and visual approval gate, see `.agents/skills/pixel-mine-character-creator/SKILL.md` and [CHARACTER-CONTRIBUTION.md](CHARACTER-CONTRIBUTION.md).

---

## 1. Visual Style Guardrails (Sakura Night Pixel Grid)

- **Proportion:** Chibi 2-head silhouette with crisp dark plum/indigo outlines (`#1F1230`–`#2B1842`), strong silhouette contrast, and readable expression at `52–68 px` sidebar scale.
- **Pixel Clarity:** Hard pixel edges, transparent background (no matte halo), consistent art-pixel scale across all frames, no blurred gradients or overlaid text.
- **Theme Harmony:** Balanced against Sakura Night surfaces (`#171326` chrome, `#211A34` cards, `#F5F0FF` text) with distinct elemental primary/secondary accents.
- **Foot Grounding:** Every frame in `atlas.png` and `walk.png` must keep the character's shoes/feet on a consistent horizontal baseline so World View ground shadows align cleanly (`|footOffset| <= 5`).

---

## 2. Reusable Prompt Templates

Full copy-ready templates for each stage live in `.agents/skills/pixel-mine-character-creator/references/prompt-templates.md`:

1. **Stage 1 — Concept Preview Prompt (`128×128` single Idle pose):** Used exclusively for visual approval before investing in full sheets.
2. **Stage 2 — Portrait Atlas Prompt (`512×768`, `4×6` `128×128`):** Defines exact animation semantics for Rows 0–5 (`idle`, `work_loop`, `skill_burst`, `happy`, `blocked`, `error`).
3. **Stage 3 — Walk Cycle Prompt (`512×256`, `4×2` `128×128`):** Defines 4-frame right-facing (Row 0) and left-facing (Row 1) stride loops.
4. **Stage 4 — Procedural Premium RPG Card Spec (`scripts/build-card-art.py`):**
   - Background (`160×106` RGBA): Dithered radial ambient glow, foot-level energy engraving ring, and motif-specific pixel art (clouds, petals, stars, butterflies, prism arcs, etc.) built with Pillow primitives — zero external raster dependencies.
   - Frame (`160×194` RGBA): Translucent octagonal bevel (`width=3`) + corner filigree strictly outside the interior card text safe zone.
   - Emblem (`12×12` bitmap): Added to `EMBLEMS` in `scripts/build-card-art.py` in exact `cardThemeIds` order.

---

## 3. Reusable Deterministic Sprite Cleanup & Alignment Procedure (Pillow)

When post-processing AI-assisted or artist-supplied multi-frame sheets on a solid high-contrast `#FFFFFF` background into `atlas.png` (`512×768`) and `walk.png` (`512×256`):

1. **Preserve Raw Inputs Privately:** Copy unmodified raw sheets outside tracked public source (e.g., gitignored `artifacts/`) and record their uppercase SHA-256 digests for provenance.
2. **Exterior Flood-Fill Transparency:** Split sheets cleanly into uniform cells and flood-fill pure transparent `(0, 0, 0, 0)` strictly from outer border pixels matching near-white (`min(R,G,B) >= 226`, saturation `<= 26`) so closed `#1F1230` dark pixel outlines protect light interior costumes.
3. **Enclosed Loop Pocket Cleanup (With Face Protection):** Clear enclosed pure-neutral white pockets trapped inside curved VFX/ribbon loops (area `>= 40 px`, pure white core ratio `>= 0.45`) while explicitly **skipping the center face region** (`x ∈ [0.34w, 0.66w]`, `y ∈ [0.22h, 0.48h]`) so startled white eye sclera are never erased.
4. **Anti-Halo & Dust Removal:** Run 2 passes stripping near-white anti-aliased fringe pixels directly bordering transparent pixels (`min >= 196`, saturation `<= 28..36`) and drop isolated `<= 6 px` compression specks.
5. **Consistent Scale & Foot Baseline Anchoring:** Measure median main-body height (largest connected component, ignoring detached ambient particles) across neutral standing rows (`idle`, `work_loop`, `blocked`), scale every frame uniformly to `~114 px` body height inside `128×128`, quantize alpha cleanly (`a < 110 -> 0`, else `255`), center horizontally by main-body X midpoint, and lock grounded feet to `y = 124` (`footOffset = 1`, with optional `3–4 px` celebratory lift only on mid-hop `happy` frames). Assert `>= 1 px` transparent margin on all 4 sides of every cell.
6. **Directional Walk Symmetry & CRC Integrity:** Anchor right-facing `2×2` stride frames to the identical `y = 124` baseline, mirror cleanly to Row 1 (checking asymmetrical props), save 8-bit RGBA PNG (`optimize=True`), verify every chunk CRC via `scripts/validate-character.py`, and register the uppercase SHA-256 of `walk.png` in `mods/pixel-mine/world-asset-digests.js`.
7. **Dark-Backdrop Visual QA Before Integration:** Render all 24 portrait frames and 8 walk frames onto Sakura Night `#171326`, export animated GIFs for all 6 portrait rows + Walk Left/Right, and inspect `128 px`, `68 px`, and `52 px` renders before wiring runtime code.

---

## 4. Sidebar-Scale Visual QA Checklist

Before approving any new or replacement character:

- [ ] `atlas.png` is `512×768` 8-bit RGBA with non-empty alpha in all 24 cells and zero edge clipping.
- [ ] `walk.png` is `512×256` 8-bit RGBA with valid PNG chunk CRCs, clean right/left separation, and smooth 4-frame loop.
- [ ] Character silhouette, hair, face, and signature motif remain legible at `52 px` (`268 px` narrow sidebar) and `62–68 px` (standard `395 px` sidebar).
- [ ] Card background and frame leave worker title, custom name, status badge, and quota bars high-contrast and unobstructed.
- [ ] Click reaction (`character-click-vfx.js`) and Skill Burst (`skill-vfx.js`) stay bounded, crisp, and disabled under `reducedMotion`.
- [ ] Provenance, tool details, originality check, and license grant are recorded in [ASSET_LICENSES.md](../ASSET_LICENSES.md).
- [ ] `python scripts/validate-character.py --character <id>` passes with zero errors.

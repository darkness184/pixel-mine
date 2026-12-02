# Reusable Character Artwork Generation Templates

Use these templates inside the `pixel-mine-character-creator` workflow. Always run **Template A (Concept Preview)** and receive explicit visual approval **before** running Templates B–D.

---

## Template A — Single Visual Concept Preview (Pre-Approval Gate)

```text
Style: Crisp Japanese pixel-art RPG chibi character sprite (2-head chibi proportion),
clean dark plum/indigo pixel outlines (#1F1230), readable silhouette at 62–68 px display scale,
Sakura Night color harmony (deep plum backdrop friendly), zero anti-aliasing blur, zero text,
zero watermark, 100% original character design (no franchise characters or copyrighted costumes).

Subject: <INFERRED_CHARACTER_DESCRIPTION>
Hair: <HAIR_STYLE_AND_COLOR>
Outfit: <OUTFIT_SILHOUETTE_AND_DETAILS>
Signature Motifs / Props: <SIGNATURE_MOTIFS_AND_ACCESSORIES>
Aura / Lighting Accent: <AURA_AND_ACCENT_COLORS>

Pose: Front three-quarter idle stance, feet grounded cleanly on a flat invisible baseline,
centered inside a square transparent 128×128 pixel canvas (character height ~88–96 px,
10–14 px bottom margin, generous side headroom for motifs).
```

---

## Template B — 4×6 Portrait Sprite Atlas (`512×768` RGBA, `128×128` per cell)

```text
Consistent pixel-art sprite sheet on an exact 4-column × 6-row grid (512×768 px, 128×128 px cells),
100% transparent background, identical character proportions, face, outfit, and pixel density across all 24 frames,
matching the approved concept preview verbatim. Keep feet locked to the same ground Y baseline across rows 0–5:

- Row 0 (idle, 4 frames loop): Gentle breathing bob, hair/sleeve sway, subtle ambient motif float.
- Row 1 (work_loop, 4 frames loop): Focused active craft/mining/casting motion with rhythmic hand/prop movement.
- Row 2 (skill_burst, 4 frames one-shot): Charge → dramatic pose → signature elemental burst → settle.
- Row 3 (happy, 4 frames one-shot): Cheerful celebration hop, sparkling expression, joyful accent burst.
- Row 4 (blocked, 4 frames loop): Puzzled/waiting pose, slight tilt, attention-needed gesture (no text).
- Row 5 (error, 4 frames one-shot): Startled stumble/flustered pose, dizzy/sparkle cue, recovery crouch.

No grid lines, no labels, no background box, crisp 1-pixel outlines, transparent alpha background.
```

---

## Template C — 4×2 Walk Cycle Atlas (`512×256` RGBA, `128×128` per cell)

```text
Consistent pixel-art chibi walk cycle sheet on an exact 4-column × 2-row grid (512×256 px, 128×128 px cells),
100% transparent background, matching the approved idle sprite's head size, palette, outfit, and foot baseline:

- Row 0 (walking right, 4 frames): Contact (right foot forward) → Passing → Contact (left foot forward) → Passing.
- Row 1 (walking left, 4 frames): Clean left-facing 4-frame stride (hand-checked asymmetrical accessories/props).

Keep feet aligned within ±5 px of the portrait idle foot Y baseline. Zero grid lines, zero text, crisp pixel art.
```

---

## Template D — Worked Example (Vietnamese Natural-Language Prompt)

**User input:**
> *"Tạo một nhân vật nữ, tóc màu hồng, có bươm bướm bay xung quanh, sử dụng aura 7 sắc cầu vồng, mặc đồ cổ trang."*

**Auto-Inferred Creative Brief (presented for visual approval BEFORE full atlas production):**
- **Stable ID:** `prism-hanfu`
- **Display Name:** `Prism Hanfu` *(Cổ Trang Điệp Vũ)*
- **Originality Check:** 100% original traditional-inspired pastel hanfu/cổ trang spirit motif — no recognizable anime/game franchise character.
- **Visual Concept:** Chibi female character with flowing rose-pink hair (`#FF94C2` / `#FFD4E8`) tied with a pearl-and-jade hairpin, layered traditional *cổ trang* robes in ivory, blossom pink, and deep plum trim (`#FFF3F8`, `#F472B6`, `#4A235A`) with long drifting sleeves, tiny glowing pixel butterflies orbiting her shoulders, and a subtle translucent 7-color rainbow prism aura ribbon (`#FF6B8B`, `#FFA94D`, `#FFE066`, `#69DB7C`, `#4DABF7`, `#748FFC`, `#DA77F2`).
- **Card Palette (`card-theme.js`):** `primary: '#F472B6'`, `secondary: '#A5F3FC'`, `surface: '#2B152C'`, `line: '#8C4A88'`, `emblem: '❖'` (custom `12×12` pixel butterfly in `emblems.png`).
- **6-Row Animation Plan:**
  - `idle`: Gentle sleeve drift + 2 orbiting pixel butterflies.
  - `work_loop`: Focused sleeve-wave weaving glowing rainbow silk threads.
  - `skill_burst`: 7-color prism aura ring expands as a flurry of glowing butterflies lifts off.
  - `happy`: Light joyful hop with rainbow sparkles and fluttering butterflies.
  - `blocked`: Curious head-tilt with a butterfly perched near her hairpin.
  - `error`: Tangled silk ribbon puff with startled chibi expression.
- **Click Reaction (`character-click-vfx.js`):** 620 ms `butterfly` pixel burst cycling pastel prism hues (`#FF85B3`, `#FFD166`, `#7AE582`, `#74C0FC`, `#C084FC`) + soft aura ring.
- **Next Gate:** Wait for user visual approval of the Concept Preview before generating `atlas.png`, `walk.png`, card art PNGs, and code integration.

## Optional Phase 23 interaction artwork

Standard atlas and walk prompts remain sufficient. If the owner separately approves dedicated interaction artwork, derive the prompt grid, poses and anchors from [interaction-contract.md](interaction-contract.md) and current `world-interact-art.js`: 512 x 640, four columns, five rows. Do not use the obsolete four-row proposal. Preserve the approved identity, transparent margins and provenance gate.

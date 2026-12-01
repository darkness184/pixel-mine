# Pixel Mine `v0.1.0-rc.3` — Material & Adaptive Theme Update

> **Your agents. Your characters. Your world.**

**Pixel Mine `v0.1.0-rc.3`** introduces customizable pixel-art Space material icons with automatic and random assignment, eight adaptive character theme families with sixteen native Light/Dark appearance variants, and universal Herdr theme compatibility.

---

## Highlights

- **24 Customizable Space Material Icons:** Replace default Space initial badges with 24 pixel-art materials organized across four categories (`Ores`, `Crystals`, `Celestial`, `Relics`), with `Default / Initial` reset and stable per-Space persistence across renames, reordering, restarts, and theme changes.
- **Automatic & Random Material Assignment:** New and uninitialized Spaces automatically receive an unused material icon (preserving explicit `Default / Initial` choices), and the picker includes a compact **Random** shuffle action.
- **8 Character Theme Families & 16 Appearance Variants:** `Violet Thunder`, `Golden Radiance`, `Crimson Ember`, `Cyber Lavender`, `Sakura`, `Starlight Dream`, `Frozen Moon`, and `Prismatic Harmony` — each with dedicated native Light and Dark themes (preserving existing `pixel-mine` and `pixel-mine-sakura` IDs).
- **Light, Dark & System Appearance Controls:** Switch appearance directly inside the Theme Picker using native Herdr settings slots while keeping your selected character theme family, active terminals, and Sakura Island World intact.
- **Universal Herdr Theme Compatibility:** Improved light/dark readability across built-in and third-party Herdr themes for RPG Cards, World HUD, warning badges, Pomodoro controls, and Spaces rows.
- **Improved Space & Theme Pickers:** Responsive, keyboard-accessible native popups with immediate tooltip suppression, clear active indicators, and one-click access to Herdr's **Settings → Look**.

---

## Install

### Option 1 — Via Herdr Gallery
Paste into a coding agent inside Herdr Desktop:
```text
Read ~/.config/herdr-app/AGENTS.md, then add this layout: https://github.com/darkness184/pixel-mine/tree/main
```

### Option 2 — Via Deterministic Release Archive (`pixel-mine-v0.1.0-rc.3.zip`)
1. Download `pixel-mine-v0.1.0-rc.3.zip` and `pixel-mine-v0.1.0-rc.3.manifest.json` (or `pixel-mine-v0.1.0-rc.3.sha256.txt`).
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

## Compatibility & Known Limitations

- Tested on **Herdr Desktop `0.1.18`** on Windows; macOS and Linux are not yet verified.
- Optional local Codex quota bars require Python 3 (stdlib only) and a local signed-in `codex` CLI; remote panes omit quota bars.
- Custom character creation via `.agents/skills/pixel-mine-character-creator/SKILL.md` requires a local clone of this repository.

---

## Licensing & Artwork Provenance

Software and visual artwork remain licensed separately:

- **Original Pixel Mine software & procedural artwork:** `MIT` ([LICENSE](../LICENSE), [LICENSES/MIT.txt](../LICENSES/MIT.txt)).
- **Spaces sidebar mod (`mods/pixel-mine-spaces/`):** `Apache-2.0` ([LICENSES/Apache-2.0.txt](../LICENSES/Apache-2.0.txt), [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md)).
- **Official character, island, and Space material artwork:** Separate free-use permission under [LICENSES/ARTWORK-LICENSE.txt](../LICENSES/ARTWORK-LICENSE.txt) with all `92 / 92` runtime PNG digests verified and cataloged in [ASSET_LICENSES.md](../ASSET_LICENSES.md).

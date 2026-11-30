# Pixel Mine

**Your agents. Your characters. Your world.**

Turn your coding agents into living RPG characters. Create custom animated companions with AI, explore a pixel-art world, and make your Herdr workspace truly yours.

![Pixel Mine — Your agents. Your characters. Your world.](preview.png)

---

## From One Sentence to a Playable Character

Pixel Mine includes a built-in **Character Creation Skill** (`.agents/skills/pixel-mine-character-creator/SKILL.md`) so you can invent original animated characters in plain language — without learning sprite atlas dimensions, animation row layouts, PNG CRC checks, or JavaScript registration tables.

```text
Create a pink-haired mage with butterflies, traditional robes and a rainbow aura.
```

*(English and Vietnamese prompts are both supported.)*

**How a compatible coding agent handles the workflow:**

```text
Natural-language request
  -> Character concept & visual approval gate
  -> Sprite atlas (512×768), Walk cycle (512×256) & procedural Premium RPG Card
  -> Automated contract validation (scripts/validate-character.py)
  -> Runtime integration & native Herdr verification
  -> Playable animated character in Cards View & Sakura Island World
```

- **Visual approval always comes first:** The agent stops after presenting the Concept Brief and concept preview so you approve the look before full animation generation.
- **Honest image-generation disclosure:** Image generation depends on your selected coding agent and tools. When image generation is unavailable, the skill still prepares the complete concept, palette, VFX plan, and copy-ready prompts from [prompt-templates.md](.agents/skills/pixel-mine-character-creator/references/prompt-templates.md), then resumes validation and integration once you supply the rendered sheets.

---

## Quick Start

Pixel Mine installs **non-destructively** into `~/.config/herdr-app` (or `$HERDR_APP_HOME`). It never overwrites your existing layouts, `shared.json`, `settings.json`, open terminals, or unrelated mods.

### Option 1 — Install via Herdr Gallery

Pixel Mine is live on [Herdr Gallery](https://herdr.dev/gallery/) (search **Pixel Mine**). Paste the Gallery install command into a coding agent inside Herdr Desktop:

```text
Read ~/.config/herdr-app/AGENTS.md, then add this layout: https://github.com/darkness184/pixel-mine/tree/main
```

The agent reads [RECIPE.md](RECIPE.md), discloses invoked commands, copies `layouts/pixel-mine.json`, `themes/pixel-mine.json`, and the three required mods (`pixel-mine`, `pixel-mine-spaces`, `pixel-mine-effects`), verifies each with `herdr-app check`, and switches to `pixel-mine`. Switch back anytime with **`Ctrl+Shift+L`**.

### Option 2 — Install Locally from a Cleared Checkout or Release Archive

```powershell
$appHome = if ($env:HERDR_APP_HOME) { $env:HERDR_APP_HOME } else { Join-Path $env:USERPROFILE '.config/herdr-app' }
foreach ($dir in 'layouts', 'themes', 'mods/pixel-mine', 'mods/pixel-mine-spaces', 'mods/pixel-mine-effects') {
    New-Item -ItemType Directory -Force (Join-Path $appHome $dir) | Out-Null
}
Copy-Item layouts/pixel-mine.json (Join-Path $appHome 'layouts/pixel-mine.json') -Force
Copy-Item themes/pixel-mine*.json (Join-Path $appHome 'themes')                  -Force
Copy-Item mods/pixel-mine/*         (Join-Path $appHome 'mods/pixel-mine')         -Recurse -Force
Copy-Item mods/pixel-mine-spaces/*  (Join-Path $appHome 'mods/pixel-mine-spaces')  -Recurse -Force
Copy-Item mods/pixel-mine-effects/* (Join-Path $appHome 'mods/pixel-mine-effects') -Recurse -Force

herdr-app check (Join-Path $appHome 'mods/pixel-mine')
herdr-app check (Join-Path $appHome 'mods/pixel-mine-spaces')
herdr-app check (Join-Path $appHome 'mods/pixel-mine-effects')
herdr-app do layout.switch --name pixel-mine
```

*(Exclude generated `gpui-kit.d.ts` files when copying from a working checkout. See [RECIPE.md](RECIPE.md) for full details and rollback controls.)*

---

## Features

- **Agent-Powered Character Creation:** Built-in `.agents/skills/pixel-mine-character-creator/` skill, prompt templates, Pillow cleanup guide, and zero-dependency `scripts/validate-character.py` validator.
- **Compact Premium Animated RPG Cards:** Adaptive 1/2/3-column grid (hero card for 1 worker) with `~19%` shorter cards, top-left `12×12` pixel emblems, elemental stage backgrounds, beveled frames, `80/96 px` live portrait animations, independent status pills (`Idle`, `Working`, `Blocked`, `Completed`, `Error`), and optional local Codex quota bars (`5h` & `Week`).
- **Living Sakura Island 2.5D World (Theme-Independent):** Restored original `1536×1024` **Sakura Island** with seamless night-sky/ocean extensions, 5 foreground depth occlusion masks (Torii gate, red bridge railing, sakura canopy), drag-to-pan, cursor-centered zoom, Fit Island, Overview / Explore / Follow camera modes, and **Adaptive Smart World Labels** (readable compact names in sparse scenes, clean `14×14` status indicators in crowded scenes, high-contrast amber/red `Blocked`/`Error` badges, and bounded placement with zero ocean drift). Stays active across Herdr themes (Legacy World remains available via explicit preference).
- **Autonomous Agent Activities & Click Reactions:** Working agents travel to four island workplaces (Workshop, Torii Courtyard, Shrine Terrace, Gazebo); idle agents roam, hold social meetups, and visit landmarks while always yielding immediately to real agent states. Clicking a character focuses its terminal pane and triggers a unique pixel click burst.
- **Eight Selectable Characters & Customization:** Choose from 8 characters (`Thunder Kimono`, `Solar Lantern`, `Amber Swordplay`, `Lavender Hacker`, `Sakura Mage`, `Nao Star`, `Luna Moon`, `Prism Hanfu`) per worker (`▾` picker), set custom Unicode display names (`✎`), and toggle Ambient Effects, Character Interactions, World Skill Effects, and `reducedMotion` independently.
- **Custom Space Material Icons:** Click any Space's left badge in the Spaces sidebar to open the native material picker and choose from 24 pixel-art materials across four categories (`Ores`, `Crystals`, `Celestial`, `Relics`), roll a **Random** material, or reset back to `Default / Initial`. Selections persist per stable Space identity (`pixel-mine.space-material-icons.v1`) across renames, reordering, restarts, and theme changes (dark and light).
- **Eight Adaptive Character Theme Families:** `Violet Thunder`, `Golden Radiance`, `Crimson Ember`, `Cyber Lavender`, `Sakura`, `Starlight Dream`, `Frozen Moon` and `Prismatic Harmony` each support native Light/Dark appearances (16 variants). The compact **Theme** grid preserves native System mode, characters, Spaces and World state. Existing IDs remain valid; Sakura Dark is `pixel-mine`, Sakura Light is `pixel-mine-sakura`. Native **Settings → Look** stays available.
- **Pomodoro Productivity Tools:** Pinned 25/5/15-minute Focus/Break timer with Start, Pause, Resume, Reset, and ore rewards that stays independent of live agent statuses across Space switches.

---

## Create Your Own Character

A standard **Herdr Gallery** installation copies only `layouts/`, `themes/`, and `mods/` into `~/.config/herdr-app` — it does **not** copy repository-level agent skills (`AGENTS.md`, `.agents/skills/`, `scripts/`, `tests/`).

To create a custom character:
1. Install Pixel Mine in Herdr Desktop.
2. Clone or open this repository locally (requires **Python 3 + Pillow** for art scripts and **Node.js 24+** for tests).
3. Open the repository with a compatible coding agent and describe your idea:
   ```text
   Create a new character for Pixel Mine.
   A white-haired ice mage with a floating crystal and snowflake magic.
   ```
   - **Fallback invocation (for agents without automatic `.agents/skills/` discovery):**
     ```text
     Use .agents/skills/pixel-mine-character-creator/SKILL.md to create the following character: A white-haired ice mage with a floating crystal and snowflake magic.
     ```
4. Approve the visual concept, let the agent generate/validate (`python scripts/validate-character.py --character <id>`), then safely copy only the updated `mods/pixel-mine/` folder into `~/.config/herdr-app/mods/pixel-mine/`, run `herdr-app check`, and reload (`herdr-app do layout.switch --name pixel-mine`).

---

## Screenshots & Demo

### Premium RPG Cards & 8-Character Roster

![Pixel Mine Premium RPG Cards & 8-Character Roster](docs/media/cards-showcase.png)

### Living Sakura Island 2.5D World & Adaptive Smart Labels

![Pixel Mine Living Sakura Island World & Smart Labels](docs/media/world-showcase.png)

### Live Gameplay Demonstration

![Pixel Mine Live Gameplay Demonstration](docs/media/gameplay-demo.gif)

### Character Creation Workflow *(Edited Demonstration)*

![Pixel Mine Character Creation Workflow — Edited Demonstration](docs/media/character-creation-demo.gif)

- **Launch Demonstration Video (`1280×720` MP4):** [docs/media/launch-demo.mp4](docs/media/launch-demo.mp4)
- **Release Notes (`v0.1.0-rc.2`):** [docs/RELEASE-NOTES-v0.1.0-rc.2.md](docs/RELEASE-NOTES-v0.1.0-rc.2.md)

---

## Contributing

Contributions — original characters, bug fixes, and macOS/Linux testing — are welcome!
- Read [CONTRIBUTING.md](CONTRIBUTING.md) and [docs/CHARACTER-CONTRIBUTION.md](docs/CHARACTER-CONTRIBUTION.md).
- Propose new original characters with the [New Character Proposal](.github/ISSUE_TEMPLATE/new_character.yml) issue template.
- See [docs/ROADMAP.md](docs/ROADMAP.md) for upcoming milestones.

---

## Compatibility

| Component | Status | Notes |
| --- | --- | --- |
| **Herdr Desktop `0.1.18` (Windows)** | Verified | Primary verified desktop host (`0.1.16` pointer compatibility preserved). |
| **Herdr Desktop (macOS / Linux)** | Untested | Includes macOS `traffic_lights: [12, 16]`; community testing welcome. |
| **Local Codex Quota Bars** | Optional | Requires Python 3 (stdlib only) + local signed-in `codex` CLI; remote panes omit quota bars. |
| **Node.js `24+` & Python `3` (+ Pillow)** | Dev / Character Creation | Needed only for tests, `validate-character.py`, and sprite/card scripts. |

---

## License

Software and visual artwork are licensed separately:

- **Original Pixel Mine software & procedural artwork:** **MIT License** (`Copyright (c) 2026 darkness184` — see [LICENSE](LICENSE) and [LICENSES/MIT.txt](LICENSES/MIT.txt)).
- **Spaces sidebar mod (`mods/pixel-mine-spaces/`):** Adapted from Herdr Desktop under **Apache License 2.0** ([mods/pixel-mine-spaces/LICENSE](mods/pixel-mine-spaces/LICENSE), [LICENSES/Apache-2.0.txt](LICENSES/Apache-2.0.txt)).
- **Third-party notices:** See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) (Herdr Desktop `Apache-2.0` and Pixel HQ `MIT`).
- **Official character & island artwork (separate permission — NOT open-source artwork):** Governed by [LICENSES/ARTWORK-LICENSE.txt](LICENSES/ARTWORK-LICENSE.txt) (free personal & workplace use, customization, and redistribution within Pixel Mine; standalone commercial redistribution reserved) and cataloged per file in [ASSET_LICENSES.md](ASSET_LICENSES.md).

---

## Support the Project

If Pixel Mine makes your coding workspace more enjoyable, consider giving the project a star and sharing your own character.

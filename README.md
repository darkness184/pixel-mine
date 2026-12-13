# Pixel Mine

**Your agents. Your characters. Your world.**

[![Star Pixel Mine on GitHub](https://img.shields.io/github/stars/darkness184/pixel-mine?style=for-the-badge&logo=github&label=Star%20Pixel%20Mine&color=B77BEE)](https://github.com/darkness184/pixel-mine)

Enjoy Pixel Mine? Give it a star on GitHub!

Turn your coding agents into living RPG companions. Explore an interactive pixel-art world, create custom animated characters, and personalize your Herdr workspace with 16 theme variants.

![Pixel Mine Sakura Neon poster: authentic RC.5 workspace, eight original RPG Cards and sixteen native theme appearances](docs/media/rc5-poster/gallery-preview-candidate.png)

*Promotional poster combining authentic RC.5 captures with Sakura Neon decoration. Demo activity is synthetic; this is a composition, not an unmodified application screenshot.*

## Quick Start

Find **Pixel Mine** in [Herdr Gallery](https://herdr.dev/gallery/) or paste this prompt into your coding agent inside Herdr Desktop:

```text
Read ~/.config/herdr-app/AGENTS.md, then add this layout: https://github.com/darkness184/pixel-mine/tree/main
```

Switch layouts anytime with **`Ctrl+Shift+L`**.

For manual installation, rollback steps, and full setup details, see [RECIPE.md](RECIPE.md) or download a release archive from [GitHub Releases](https://github.com/darkness184/pixel-mine/releases).

## v0.1.0-rc.8 prerelease

See the [RC.8 release notes](docs/RELEASE-NOTES-v0.1.0-rc.8.md) and [changelog](CHANGELOG.md).
Use an official published archive for installation and the verified upgrade path
in the recipe for an existing RC.7 installation.

## Features

- Classic is the default. Expand a Space and use the tree button beside Sort to opt into native launch Hierarchy. Local rows support exact pane focus and explicit Peek for live pane-less workers.
- Spaces uses the available vertical space up to 360 logical pixels on a fresh layout. The height toggle and divider leave room for Cards, World and Pomodoro.
- Optional [native terminal aliases and role labels](docs/TERMINAL-LABELS.md) are shown in Hierarchy while character assignments stay intact.
- Expandable Spaces with cross-Space agent visibility, static character portraits, live reported statuses, direct local terminal navigation, Attention First sorting, and remembered Space preferences.
- Live AI agent status, terminal navigation, and optional reported model metadata where available.
- 8 animated characters with custom names.
- Current-Space Cards and expanded Sakura Island World with Quiet Hideout Island, swimming, shore recovery and a demand-driven two-passenger ferry.
- Saved character personalities, proximity and environmental reactions, dedicated interaction/Working animations and configurable Working Aura.
- Click a sprite to focus its terminal; press once and drag to pick it up, with Escape cancellation.
- Native application zoom over supported Pixel Mine surfaces, responsive Cards/World and continuous panorama rendering; World camera zoom stays independent.
- Capability-aware appearance controls and safe opaque-layout restoration.
- 24 customizable Space materials with automatic and random selection.
- 8 character themes with Light/Dark variants.
- Pomodoro focus timer.
- Optional Codex quota monitoring.
- AI-assisted custom character creation.

## World Experience

Give your agents a place to work, wander and unwind. Explore Sakura Island and Quiet Hideout Island, watch companions swim or take the ferry, and shape their personalities. Click a character to focus its terminal; press and drag to pick it up.

![Native Sakura Island World with companions, the ferry dock, camera controls and Quiet Hideout Island](docs/media/rc5/world-showcase.webp)

## RPG companions beside your terminals

Eight distinct characters, elemental Premium Cards and readable Working, Idle and Completed states. Character reactions stay separate from the agent's reported status.

![All eight native Premium RPG Cards with character selectors and distinct status indicators](docs/media/rc5/cards-showcase.webp)

![Thunder Kimono, Solar Lantern, Amber Swordplay, Lavender Hacker, Sakura Mage, Nao Star, Luna Moon and Prism Hanfu in native Cards](docs/media/rc5/character-collection.webp)

## Make the workspace yours

Eight character theme families, each with Light and Dark appearances. Choose a family without losing your appearance preference.

![All sixteen native Pixel Mine theme appearances, captured at matching dimensions, zoom and DPI](docs/media/rc5/theme-collection.webp)

| Theme family | Dark | Light |
| --- | --- | --- |
| Violet Thunder | [View](docs/media/rc5/themes/thunder-dark.webp) | [View](docs/media/rc5/themes/thunder-light.webp) |
| Golden Radiance | [View](docs/media/rc5/themes/golden-dark.webp) | [View](docs/media/rc5/themes/golden-light.webp) |
| Crimson Ember | [View](docs/media/rc5/themes/amber-dark.webp) | [View](docs/media/rc5/themes/amber-light.webp) |
| Cyber Lavender | [View](docs/media/rc5/themes/lavender-dark.webp) | [View](docs/media/rc5/themes/lavender-light.webp) |
| Sakura | [View](docs/media/rc5/themes/sakura-dark.webp) | [View](docs/media/rc5/themes/sakura-light.webp) |
| Starlight Dream | [View](docs/media/rc5/themes/nao-star-dark.webp) | [View](docs/media/rc5/themes/nao-star-light.webp) |
| Frozen Moon | [View](docs/media/rc5/themes/luna-moon-dark.webp) | [View](docs/media/rc5/themes/luna-moon-light.webp) |
| Prismatic Harmony | [View](docs/media/rc5/themes/prism-hanfu-dark.webp) | [View](docs/media/rc5/themes/prism-hanfu-light.webp) |

## A little life between tasks

![Native RC.5 companion animation in Sakura Island](docs/media/rc5/world-motion-demo.gif)

*Sampled native RC.5 animation from a disposable demo, with OS-generated pointer motion. This is not physical-device acceptance or proof of naturally occurring ferry boarding.*

The screenshots use a disposable demo project and synthetic local activity. No private terminals, account details or quota data are shown. Hero and collection sheets are labelled compositions; feature views are native crops. [Capture details](docs/media/rc5/README.md).

## Create Your Own Character

Clone and open this repository with a compatible coding agent, then describe your idea:

```text
Create a white-haired ice mage with snowflake magic and a floating crystal.
```

Standard atlas/walk packs remain supported; dedicated interaction and Working atlases are optional and shared reactions use the character's own artwork.

![Character Creator workflow: describe an original idea, review the concept, validate the pack; existing native character picker alongside](docs/media/rc5/character-creator.webp)

*Workflow illustration with the existing native picker. No new artwork was generated for this showcase.*

The built-in skill at [.agents/skills/pixel-mine-character-creator/SKILL.md](.agents/skills/pixel-mine-character-creator/SKILL.md) guides visual approval, asset validation, and integration. Image generation depends on your coding agent's available tools; when unavailable, the skill generates copy-ready prompts so you can supply your own rendered sheets.

## Compatibility

- RC.8 feature and performance evidence is from Windows with **Herdr Desktop 0.1.21 and herdr-core 0.1.23**. Minimum compatible versions and other platforms remain unverified.
- Windows desktop transparency/blur and Ctrl + wheel over native terminal panes are upstream limitations. Keyboard zoom remains available.
- Owner zoom/gesture acceptance passed; the automated 150% Windows DPI zoom matrix remains outstanding. See release notes for swimmer-edge and legacy E2E limitations.
- macOS and Linux are not yet verified.
- See [RECIPE.md](RECIPE.md) for optional dependencies and local Codex quota requirements.

## Report a Bug

Found an issue? [Open a GitHub issue](https://github.com/darkness184/pixel-mine/issues/new?template=bug_report.yml) (see [.github/ISSUE_TEMPLATE/bug_report.yml](.github/ISSUE_TEMPLATE/bug_report.yml)).

## License

Software and visual artwork are licensed separately:

- **Original Pixel Mine software:** [MIT License](LICENSE) ([LICENSES/MIT.txt](LICENSES/MIT.txt)).
- **Official artwork (characters, island, and Space materials):** Separate free-use permission under [Pixel Mine Artwork License](LICENSES/ARTWORK-LICENSE.txt), cataloged in [ASSET_LICENSES.md](ASSET_LICENSES.md).
- **Third-party licenses & notices:** [Apache-2.0](LICENSES/Apache-2.0.txt) for `mods/pixel-mine-spaces/` and attributions in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

# Pixel Mine

**Your agents. Your characters. Your world.**

## TL;DR

Pixel Mine is a visual workspace for Herdr Desktop that turns your AI coding agents into animated pixel-art characters. Monitor agent activity, customize your workspace, and stay focused.

![Pixel Mine — Your agents. Your characters. Your world.](preview.png)

## Quick Start

Find **Pixel Mine** in [Herdr Gallery](https://herdr.dev/gallery/) or paste this prompt into your coding agent inside Herdr Desktop:

```text
Read ~/.config/herdr-app/AGENTS.md, then add this layout: https://github.com/darkness184/pixel-mine/tree/main
```

Switch layouts anytime with **`Ctrl+Shift+L`**.

For manual installation, rollback steps, and full setup details, see [RECIPE.md](RECIPE.md) or download a release archive from [GitHub Releases](https://github.com/darkness184/pixel-mine/releases).

## RC.5 — World Experience

See the [RC.5 release notes](docs/RELEASE-NOTES-v0.1.0-rc.5.md) and [changelog](CHANGELOG.md) for World interactions, desktop controls, compatibility and coverage. Use a published release archive for installation; a local candidate is not a published release.

## Features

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

## Screenshots & Demo

![Global Agent Monitor — Space Tree, Attention First & Direct Navigation](docs/media/global-monitor-showcase.png)

![Cards View and Sakura Island World View](docs/media/cards-world-showcase.png)

![Space Material Picker and Adaptive Character Theme Picker](docs/media/pickers-showcase.png)

![Pixel Mine Live Demo](docs/media/gameplay-demo.gif)

## Create Your Own Character

Clone and open this repository with a compatible coding agent, then describe your idea:

```text
Create a white-haired ice mage with snowflake magic and a floating crystal.
```

Standard atlas/walk packs remain supported; dedicated interaction and Working atlases are optional and shared reactions use the character's own artwork.

The built-in skill at [.agents/skills/pixel-mine-character-creator/SKILL.md](.agents/skills/pixel-mine-character-creator/SKILL.md) guides visual approval, asset validation, and integration. Image generation depends on your coding agent's available tools; when unavailable, the skill generates copy-ready prompts so you can supply your own rendered sheets.

## Compatibility

- Final RC.5 runtime validated on **Herdr Desktop 0.1.19** for Windows; 0.1.19 is this release's supported minimum. Earlier 0.1.18 evidence is historical; final 0.1.18 and 0.1.20/newer compatibility is unverified.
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

If you enjoy Pixel Mine, consider giving the project a star on GitHub.

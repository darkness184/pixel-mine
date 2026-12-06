# Pixel Mine for Herdr — Agent & Contributor Instructions

Build and maintain **Pixel Mine**, an open-source Herdr Desktop layout, **Sakura Night** companion theme, and mod suite turning live coding agents into animated pixel-art RPG characters alongside your terminal panes.

## Design Direction

- Treat each Herdr Space as a living pixel-art world where each coding agent has a recognizable chibi character and shows live work through its animation and workplace activity.
- Keep the Pomodoro phase and each agent's live status readable independently — an agent can need attention while a Focus session is running.
- Use the Sakura Night palette (deep plum surfaces, pale text, violet, sakura pink, and lantern amber accents) and keep cards, status badges, and terminal controls legible at actual sidebar sizes (`52–68 px` sprite scale).
- Preserve existing Herdr layouts, `shared.json`, `settings.json`, terminal sessions, and unrelated mods during installation or customization.

## Character Creation Workflow

Use `.agents/skills/pixel-mine-character-creator/SKILL.md` for creating new original characters from plain English or Vietnamese descriptions:

- **Fallback invocation (for agents without automatic `.agents/skills/` discovery):**
  `Use .agents/skills/pixel-mine-character-creator/SKILL.md to create the following character: <character idea>`
- Supporting guides: [docs/CHARACTER-CONTRIBUTION.md](docs/CHARACTER-CONTRIBUTION.md), [docs/CHARACTER-ART-TEMPLATES.md](docs/CHARACTER-ART-TEMPLATES.md), and `scripts/validate-character.py`.
- Always stop at the **Visual Approval Gate** before generating full sprite/walk sheets, handle unavailable image generation honestly with copy-ready prompts, and never fabricate placeholder PNGs or unverified license claims.

## Governance & License Separation

- **Commit and evidence policy:** Follow [CONTRIBUTING.md](CONTRIBUTING.md#5-commit-and-evidence-policy) for scoped commits, local checkpoints and sanitized evidence.

- **Maintainer:** `@darkness184` (see [.github/OWNER.md](.github/OWNER.md) and [.github/CODEOWNERS](.github/CODEOWNERS)).
- **Project Status & Handover:** Read [docs/PROJECT-STATUS.md](docs/PROJECT-STATUS.md) for current branch, completed tasks, accepted design decisions, test baselines, known limitations, and publication restrictions before starting work.
- **Software Licenses:** Original Pixel Mine software uses `MIT` ([LICENSE](LICENSE)); `mods/pixel-mine-spaces/` preserves `Apache-2.0` ([THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)).
- **Artwork Separation:** Visual assets are governed separately in [ASSET_LICENSES.md](ASSET_LICENSES.md) — never apply software licenses (`MIT`) or unauthorized blanket licenses (`CC BY 4.0`) to visual artwork.
- **Verification:** Run `node --test tests/*.test.mjs`, `node --check` across `mods/`, `herdr-app check` on `mods/pixel-mine`, `mods/pixel-mine-spaces`, and `mods/pixel-mine-effects`, and `python scripts/validate-character.py --all` before submitting changes.

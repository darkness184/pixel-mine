# Contributing to Pixel Mine

Thank you for contributing to **Pixel Mine**, an open-source layout, theme, and mod suite for **Herdr Desktop** maintained by `@darkness184` (see [.github/OWNER.md](.github/OWNER.md)).

## 1. Before You Start

- Create a focused branch from `main` and check [docs/ROADMAP.md](docs/ROADMAP.md) for current priorities.
- Contributing does **not** require a Contributor License Agreement (CLA) or copyright assignment. By submitting original software contributions, you confirm you have the right to contribute them under the repository's applicable license scope ([LICENSE](LICENSE) for original Pixel Mine code, [LICENSES/Apache-2.0.txt](LICENSES/Apache-2.0.txt) for `mods/pixel-mine-spaces/`).

## 2. Development & Validation Requirements

Requirements: **Node.js 24+**, **Python 3** (plus **Pillow** for sprite/card art scripts), and **Herdr Desktop** (`0.1.18` verified on Windows).

Run all checks before opening a pull request:

```powershell
# Complete automated test suite
node --test tests/*.test.mjs

# Production JavaScript syntax checks
Get-ChildItem mods -Recurse -Filter *.js | ForEach-Object { node --check $_.FullName }

# Herdr mod checks (when Herdr Desktop is installed)
herdr-app check mods/pixel-mine
herdr-app check mods/pixel-mine-spaces
herdr-app check mods/pixel-mine-effects

# Strict character contract & provenance validation
python scripts/validate-character.py --all

# Patch hygiene
git diff --check
```

## 3. Contributing Original Characters (7-Step Workflow)

You do **not** need advanced knowledge of Pixel Mine's engine or sprite dimensions to contribute a character:

1. **Describe an original character** in plain English or Vietnamese using `.agents/skills/pixel-mine-character-creator/SKILL.md` (or open a [New Character Proposal](.github/ISSUE_TEMPLATE/new_character.yml) issue).
2. **Generate and approve the concept** — visual concept review with `@darkness184` comes before full sheet generation.
3. **Prepare animation assets** (`512×768` portrait atlas, `512×256` Walk atlas, procedural card art via `scripts/build-card-art.py`) using [docs/CHARACTER-ART-TEMPLATES.md](docs/CHARACTER-ART-TEMPLATES.md).
4. **Run character validation** (`python scripts/validate-character.py --character <id>` and `node --test tests/*.test.mjs`).
5. **Verify native runtime behavior** in an isolated `HERDR_APP_HOME` (Cards View, picker, custom name, Sakura Island World walk & click reaction).
6. **Document asset origin and permissions** accurately in [ASSET_LICENSES.md](ASSET_LICENSES.md) (no commercial franchise characters, scraped rips, or unverified redistribution rights).
7. **Submit a pull request** completing the **Conditional Character Contribution Checklist** in `.github/pull_request_template.md`.

Full guide: [docs/CHARACTER-CONTRIBUTION.md](docs/CHARACTER-CONTRIBUTION.md).

## 4. Privacy & Security Hygiene for Pull Requests

- Never commit credentials, tokens, `shared.json`, live quota outputs, personal backups, or unredacted terminal logs.
- For UI screenshots or GIFs, capture **synthetic sessions** with dummy workspace names, dummy terminals, and zero local filesystem paths or personal account identifiers.
- Keep pull requests cleanly scoped and preserve deterministic packaging allowlists (`scripts/package-release.py`).

## 5. Commit and evidence policy

- Use Conventional Commits with a durable subsystem scope, such as `fix(world): preserve camera zoom`. Put task numbers and useful evidence in the body.
- Keep changes atomic and include focused regression tests for the behavior they protect. Keep WIP checkpoints local, and prepare release metadata and packaging in a separate commit. Classify rejected experiments as tests or documentation and record their outcome and production status.
- Track approved generated assets with provenance and reproducible inputs. Keep disposable captures, redundant raw measurements, temporary QA files and owner-review archives outside Git by default. Track only the sanitized evidence needed to reproduce or understand a result.
- Before staging evidence, inspect filenames, text, metadata and screenshot pixels for personal paths, account details, credentials and private terminal contents. Use portable paths and synthetic fixtures.

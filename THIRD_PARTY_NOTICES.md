# Third-Party Notices & License Scope

This file defines the software license boundary for Pixel Mine and preserves required upstream copyright and license notices.

## 1. Software vs. Artwork License Boundary

- **Original Pixel Mine software & procedural artwork (`SPDX: MIT`):** `Copyright (c) 2026 darkness184`. Covers original JavaScript, JSON, Python scripts, tests, theme configuration, and original pure-code procedural PNGs (`scripts/build-card-art.py`, seamless sky/horizon/ocean backdrops, and legacy pixel-geometry art). See [LICENSE](LICENSE), [LICENSES/MIT.txt](LICENSES/MIT.txt), and [ASSET_LICENSES.md](ASSET_LICENSES.md).
- **Derived Apache-2.0 software (`SPDX: Apache-2.0`):** `mods/pixel-mine-spaces/` is adapted from Herdr Desktop's `spaces` mod under the Apache License 2.0. See [LICENSES/Apache-2.0.txt](LICENSES/Apache-2.0.txt) and [mods/pixel-mine-spaces/LICENSE](mods/pixel-mine-spaces/LICENSE).
- **Official character & island artwork (STRICTLY SEPARATE — NOT open-source artwork):** Cleared character sprites and island artwork are governed by the separate free-use permission in [LICENSES/ARTWORK-LICENSE.txt](LICENSES/ARTWORK-LICENSE.txt) (reserving standalone commercial redistribution) and cataloged individually in [ASSET_LICENSES.md](ASSET_LICENSES.md). No blanket `CC BY 4.0` or `MIT` grant applies to official character or island artwork.

---

## 2. Incorporated & Referenced Third-Party Components

| Component | Local Paths | Upstream Origin & Pin | License (SPDX) | Modifications & Obligations |
| --- | --- | --- | --- | --- |
| **Herdr Spaces Mod** | `mods/pixel-mine-spaces/main.js`, `mods/pixel-mine-spaces/mod.json`, `mods/pixel-mine-spaces/LICENSE` | [herdrdev/herdr-app](https://github.com/herdrdev/herdr-app/blob/034f8b85f7e6bb71f8ff55cb4a80c548b2578c0f/defaults/mods/spaces/main.js) (`v0.1.16`, `034f8b85...`) | `Apache-2.0` | Adapted for Pixel Mine compact Spaces layout, color accenting, and status badges. `mods/pixel-mine-spaces/presentation.js` is an original companion module. Retains `Apache-2.0` license text and modified-file notices per Apache-2.0 §4(a)–(d). Host `workspace-chrome` SVGs are referenced by name only and are not bundled. |
| **Pixel HQ Layout Reference** | Design reference informing `layouts/pixel-mine.json` | [bnhan2710/pixel-hq](https://github.com/bnhan2710/pixel-hq/tree/5702a0c6ff4ab8887e1ad4fd18bd7ebca24ae8d3) (`5702a0c6...`) | `MIT` | Credited as the sidebar/terminal layout reference. Seven root styling values in `layouts/pixel-mine.json` align with upstream `layouts/pixel-hq.json`. No Pixel HQ mod JS or visual blobs are bundled. Verbatim Pixel HQ MIT notice is preserved below and bundled inside public release archives. |

### Preserved Upstream Notices

#### 1. Herdr Desktop (`herdrdev/herdr-app`, `Apache-2.0`)

```text
Herdr Desktop (defaults/mods/spaces)
Source: https://github.com/herdrdev/herdr-app (commit 034f8b85f7e6bb71f8ff55cb4a80c548b2578c0f, v0.1.16)
Licensed under the Apache License, Version 2.0 (see LICENSES/Apache-2.0.txt and mods/pixel-mine-spaces/LICENSE).
Modified files in Pixel Mine: mods/pixel-mine-spaces/main.js, mods/pixel-mine-spaces/mod.json.
```

#### 2. Pixel HQ (`bnhan2710/pixel-hq`, `MIT`)

```text
MIT License

Copyright (c) bnhan2710 (Pixel HQ, commit 5702a0c6ff4ab8887e1ad4fd18bd7ebca24ae8d3)

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

---

## 3. External Operator-Supplied Runtime & Tooling Dependencies (Not Bundled)

Pixel Mine does **not** bundle any of the following binaries, libraries, or fonts inside its source tree or release archives:

| Component | Role | Verified Version | License / Terms | Notes |
| --- | --- | --- | --- | --- |
| **Herdr Desktop** | Required host runtime (`herdr`, `gpui-kit`, `gpui-base`, `fs/promises`) | `0.1.19` (Windows, final RC.5 runtime) | `Apache-2.0` | Operator-installed host application; 0.1.18 evidence is historical, not final-package certification. |
| **Herdr Core (`hc`)** | Optional terminal model footer probe & PTY status | `0.1.22` | `Apache-2.0` | Operator-installed companion binary (`hc --licenses`). |
| **OpenAI Codex CLI** | Optional local default-profile quota (`codex app-server`) | `0.172.0` | `Apache-2.0` (CLI); OpenAI terms apply to account use | Invoked via local stdlib helper `mods/pixel-mine/codex-quota.py`. |
| **CPython** | Optional Codex quota helper & local packaging/art scripts | `3.14+` observed | `PSF-2.0` | Standard library only in runtime helper & packager. |
| **Pillow** | Dev-only card & sprite build scripts (`scripts/*.py`) | `13.0.0` observed | `MIT-CMU` | Not required or shipped in runtime archives. |
| **Node.js** | Dev-only test runner (`node --test`) & syntax checks | `24.18.0` observed | `MIT` | Not required or shipped in runtime archives. |
| **Git & Windows PowerShell** | Local repo status in Spaces & Windows fixed-path digest lookup | Git `2.54+`, PowerShell `5.1` | `GPL-2.0-only` (Git) / Microsoft Windows component | Operator-installed system utilities. |

*(Public distribution scope: optional local quota probing for unsupported or uncleared third-party CLIs is disabled via `mods/pixel-mine/provider-scope.js`, while any agent reporting Herdr OSC 7501 status animates normally.)*

---

## 4. Trademarks & Brand Names

Names such as Herdr, Pixel HQ, OpenAI, and Codex are used solely for factual compatibility and attribution references. Nothing in this repository grants trademark rights or implies endorsement by any third party.

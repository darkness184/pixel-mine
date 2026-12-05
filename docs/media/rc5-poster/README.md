# Authentic Premium Gallery Poster — Task 23M.4

**Owner approved checkpoint `787a5a5` for the primary GitHub README hero (Task 23M.5). The poster remains a promotional composition. Gallery permission is unconfirmed, so root `preview.png` retains the existing native screenshot. See the current Phase 23 handoff for publication verification.**

| File | Dimensions | Purpose |
| --- | --- | --- |
| [poster-master.png](poster-master.png) | 2560 × 1600 | High-resolution poster master |
| [gallery-preview-candidate.png](gallery-preview-candidate.png) | 1600 × 1000 | Proposed Gallery image |
| [thumbnail.png](thumbnail.png) | 450 × 281 | Gallery thumbnail simulation |
| [thumbnail-comparison.png](thumbnail-comparison.png) | 940 × 331 | Existing and proposed preview in equal 450 × 281 slots |

![Sakura Neon poster combining a full authentic RC.5 World workspace, all eight original Premium Cards and sixteen native Dark/Light appearances](gallery-preview-candidate.png)

![Existing native preview beside the new promotional poster at identical thumbnail dimensions](thumbnail-comparison.png)

## Authenticity and source provenance

The supplied Sakura Neon reference provides decorative backdrop/branding, blossoms,
moon, architecture and reflected lighting. Its generated application screenshot,
Cards and theme previews are **fully occluded with opaque panels** before inserting
actual application imagery. Its original footer text is covered and replaced with
a clean decorative water sample and a small authentic-captures caption. No reference
application visual is represented as genuine RC.5 UI.

The left panel contains the **entire** approved Task 23M.1 Candidate A Herdr Desktop
window: expanded Sakura Island/Quiet Hideout Island, terminal workspace, Spaces,
status indicators, camera controls and Pomodoro. No UI popup, debug overlay or
update notification. It is scaled with its aspect ratio preserved, never redrawn.

Upper-right Cards are eight exact crops from approved native Candidate B, arranged
**4 × 2** in roster order: Thunder Kimono, Solar Lantern, Amber Swordplay, Lavender
Hacker, Sakura Mage, Nao Star, Luna Moon and Prism Hanfu. Original identity, artwork,
status controls and colors are retained; no substitute character or generated card.

Lower-right uses all **sixteen actual approved native theme captures**, **4 × 4**.
Two Dark rows sit above two Light rows, explicitly labelled. Each appearance group
uses Violet Thunder, Golden Radiance, Crimson Ember, Cyber Lavender, Sakura,
Starlight Dream, Frozen Moon and Prismatic Harmony in the same order. Native captures
show their real Cards workspace, not the generated World miniatures in the reference.
No color grading, glow overlay or painted UI is applied to any native image.

The original native captures used sanitized synthetic local activity in isolated
RC.5/Herdr 0.1.19 at measured 150% DPI. The visible generic demo path is not a personal
project. No private terminal contents, credentials, account data or quota indicators.
This composition adds no new runtime/physical-device verification claim.

[Source manifest](source-asset-manifest.json) records source file hashes, exact Card
crops, native theme IDs/names, grid destinations, resized-pixel checksums, opaque
replacement masks, output digests, Pillow version and font checksum. Software/artwork
license separation remains unchanged. The owner-provided design reference is used
for this requested composition; no new blanket artwork rights are asserted.

## Reproduce

Requires existing **Python 3 + Pillow 13.0.0 + Node.js**, and the recorded Segoe UI Bold
font for byte-identical text. Fonts are not bundled. A DejaVu Sans fallback is allowed
on other systems but yields different text pixels/checksums.

From this repository checkout:

```powershell
python docs/media/rc5-poster/compose.py --repo . --reference scratch/phase23/marketing-23m4/reference.png --output scratch/phase23/marketing-23m4/reproduced
```

The owner-review ZIP includes the reference and all required native source files,
the public theme-registry module and this script, preserving relative paths.
From the extracted review ZIP root:

```powershell
python docs/media/rc5-poster/compose.py --repo . --reference reference.png --output reproduced
```

No models, API keys, paid calls, artwork generation or external image services are used.
Double composition under the recorded toolchain is byte-identical for all four PNGs
and the source manifest. This is an owner-review bundle, **not a runtime installer**.

## Gallery policy finding — 2026-12-05

[Herdr Gallery instructions](https://herdr.dev/gallery/) and the
[official sharing contract](https://github.com/herdrdev/herdr-app/blob/master/defaults/AGENTS.md)
ask for a screenshot named `preview.png`, and Gallery states that community pictures
are screened. **No explicit permission or prohibition for promotional compositions
was found.** Published guidance is insufficient to assert this poster is accepted
by Gallery moderation. No submission/upload probe or upstream message was made.

Consequently, Gallery composition permission is **unconfirmed**, independently of
the image's visual/technical readiness. Keep the existing clean native root preview
until owner approval and Gallery-policy clarification. Do not claim this composition
is an unmodified application screenshot.

## Validation and scope

[Validation results](validation.json): eight unique authentic Cards, sixteen unique
theme IDs/names, exact grids, no clipped cells, all source SHA-256 checks, unchanged
native resized pixels and byte-identical double composition **PASS**. Visual review
covered both 1600 px preview and 450 px thumbnail; individual UI text is intentionally
small at thumbnail size, while branding, character silhouettes and theme diversity
remain visible. The existing screenshot is contained without cropping in its comparison
slot, avoiding a biased comparison.

Fresh **536 Node tests, 55 production syntax checks, eight strict characters, three
source native mod checks and strict deterministic public packaging** pass. All **114
runtime PNG digests, sixteen theme files and five periodic timers** are unchanged.
The packager's exact allowlist excludes this entire marketing directory and root
preview. No runtime release-size increase, new dependency/timer, personal Herdr
change, publication or Phase 24 implementation.

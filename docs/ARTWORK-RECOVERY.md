# Original artwork recovery — local owner review

The local recovery candidate restores the owner's ChatGPT-generated originals from private checkpoint `a1785b96345e001ffa63558687d1b702c8fb1ac7`. All 40 source PNGs matched the installed original runtime at recovery, and the installation's 40 PNG hashes were checked again after native testing with no changes. The private repository and installed runtime were read-only sources.

## Selected artwork

- **Original character portraits and directional walks:** Thunder Kimono, Amber Swordplay, Lavender Hacker, Sakura Mage, Nao Star and Luna Moon; all 12 PNGs are byte-for-byte originals, including their original animation drawings.
- **Original island:** Sakura Island map, five matching occlusion masks, sky, horizon and ocean; all nine PNGs are byte-for-byte originals. Matching world-depth coordinates are restored. Navigation/background geometry already matched the original.
- **Original cards:** Twelve original card backgrounds/frames for those six characters, plus the original legacy world and shelf artwork. Some of these files already matched the original before recovery. No original raster was resampled or redrawn.
- **Retained replacement:** Solar Lantern's portrait, walk, background and frame, theme, emblem cell and VFX remain. Golden Saiyan's explicit franchise name plus transformation hairstyle is the only specific unresolved third-party association identified by the targeted review. No infringement determination is asserted.
- **Preserved addition:** Prism Hanfu's four PNGs, eighth emblem cell, roster/skill/social/click registrations and Character Creator remain.
- **Shared emblems:** Original cells 0, 2–6, retained Solar Lantern cell 1 and unchanged Prism Hanfu cell 7. Every selected cell is preserved pixel-for-pixel; the 96×12 container is deterministically assembled.

The result has 35 exact-original PNGs, eight retained Solar Lantern/Prism Hanfu PNGs and one composite emblem strip. Exact paths and SHA-256 hashes are recorded in [artwork-recovery.json](artwork-recovery.json), which is also included with public package notices. All 44 current runtime PNGs have explicit catalog digests.

## Matching parameters and safeguards

Thunder's original violet card, skill/happy, click and social palettes and display name are restored. Footing offsets are `thunder:3`, `amber:5`, `lavender:0`, with the other five characters at `1`. The original five occluder rectangles/depth values and all changed world asset digests are restored together with their images. The card builder reproduces the selected card/emblem pixels.

The public provider gate, security/licensing improvements, palette safety, eight-character support, Prism Hanfu, Character Creator, public packaging safeguards and all functional regression coverage remain. The owner-confirmed ChatGPT provenance and proportionate rights review are in [ASSET_LICENSES.md](../ASSET_LICENSES.md). Missing historical logs did not automatically block restoration; dates, models and prompts absent from the record were not invented.

## Native comparison and validation

Matched native Herdr captures use separate original-reference and recovery-candidate app homes, the same seven synthetic worker assignments, window size, layout and reduced-motion settings. Card pages cover all seven original slots. World captures cover 65% and 100%; an additional candidate capture verifies the eighth character and Prism Hanfu card. Actual native frames also record original and candidate state transitions and walking with measured sample durations.

The unavailable desktop computer-use helper was not replaced with fabricated UI evidence. The isolated test copies emulate an active window through the existing focus predicate so the existing animation timers can run; static comparisons use reduced motion and equal worker subsets for the lower card page. These test-only changes are outside the repository runtime and release archive. Native captures are exact Herdr-rendered images, cropped to the synthetic workspace sidebar for review. Pointer interaction itself was not tested through the unavailable helper.

Observed visual differences from the seven-character private original are Solar Lantern in place of Golden Saiyan, the additional Prism Hanfu when the eighth slot is used, and transient worker labels/selection or animation timing in dynamic captures. The six recovered character sheets, their cards and the island/layers use exact original bytes and matching visual registration. No new raster redesign is introduced.

The restored Error rows each contain one drawing repeated four times, as in the original sheets. This inherited animation limitation is intentionally preserved. No new visual defect was identified in the reviewed captures. Final owner visual acceptance remains pending.

Validation: 390 automated tests; eight strict character validations with zero warnings; 40 JavaScript syntax checks; three Herdr mod checks; all 44 runtime PNG catalog hashes; deterministic strict public packaging and extracted-byte verification; native status/error-log inspection. Results and source audits are preserved locally under `scratch/task20b_recovery/`.

## Preserved checkpoints and delivery

- Previous rc.2 branch/checkpoint: `fix/visual-parity-rc2` at `e60ede9`; local alternative snapshot `scratch/task20b_recovery/rc2-e60ede9-preserved.zip`.
- D1 generation is paused by owner request. Four generated raw sheets, prompts, assemblies and previews remain under `scratch/task20b_d1_pilot/`; no additional images were generated after the pause.
- Candidate branch: `fix/original-artwork-recovery`.
- Local package: `dist/pixel-mine-original-artwork-recovery-local.zip` and adjacent package manifest. Strict public packaging verifies eligibility; the package has not been published.
- Native comparisons: `scratch/task20b_recovery/compare-native-{cards,cards-lower,world100,world65}.png`.
- Native animation: `scratch/task20b_recovery/native-candidate-animation.gif` and corresponding original-reference GIF/cadence records.

No push, tag modification, publication, private-main edit or installed-runtime asset modification was performed. Stop here for final owner visual acceptance.

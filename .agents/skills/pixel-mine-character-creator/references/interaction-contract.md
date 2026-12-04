# Character interaction contract

## Profile ownership and initialization

Profiles belong to a stable character definition ID, shared by agents using that definition.
They are not keyed by custom name, terminal, or Space. Use `PersonalityStore` from
`mods/pixel-mine/world-personality.js`. Missing profiles are initialized once outside render
with `ensureInitialized(id)` and saved as `pixel-mine.character-personality.v1.<id>`.
Never replace existing overrides. Pure reads must not randomize or write. Random Personality
is an explicit reroll; Reset uses a deterministic valid baseline. Preserve future schemas.

Version 1 example (values are illustrative; do not overwrite saved profiles):

```json
{"version":1,"characterId":"custom-ninth","trait":"curious","waterPreference":"neutral","reactionIntensity":"medium","boatPreference":"neutral","favoriteZones":["tea-house-patio"],"dislikedZones":["wooden-dock"],"customized":false}
```

Traits: shy, playful, curious, calm, grumpy, timid.
Water: lover, neutral, shy, fearful. Boat: eager, neutral, reluctant.
Intensity: low, medium, high. Use `KNOWN_ZONES_EXPANDED` for current valid locations;
favorites and dislikes are distinct lists of at most three valid zone IDs.
Do not invent locations. Runtime normalization is defensive; authored invalid values
must be rejected in authoring review rather than silently accepted.

## Shared Reaction Library

Discover exact IDs and weights in `world-reactions.js` (`REACTION_CATALOG`).
Proximity includes shy_blush, avoid, startled, hide, curious; held includes struggle,
held, pout, head_shake. Water, environment and boat use their existing catalog triggers.
Use `selectReaction` with current eligibility and the saved profile. Select once per event;
keep the selected result for its lifetime, never reroll during rendering. Respect cooldowns,
warning priority and reduced-motion fallbacks. No runtime LLM requests or new timers.
Reuse logic and VFX, never another character's art. Every fallback uses the actor's own
standard atlas/walk sheet. No dedicated sheet is required for proximity, pickup, swimming,
environmental reactions or ferry riding.

## Optional dedicated artwork

The current accepted 23H.2 contract supersedes the early four-row proposal:
`interact.png` is **512 x 640**, RGBA8, four columns and five rows of 128 x 128.
Read `world-interact-art.js` for authoritative durations, anchors and group support:
row 0 held_struggle; row 1 shy_refuse columns 0?1 and pout_refuse columns 2?3;
row 2 swim_happy; row 3 swim_fearful; row 4 sit_right columns 0?1, sit_left columns 2?3.
Preserve transparent margins, verify CRC and digest; absent/corrupt/unsupported sheets
fall back safely. Do not require or generate optional art without owner approval.
Never modify the existing portrait or walk layouts to add interactions.

## Integration and disposable acceptance

Follow the existing registration steps in SKILL.md, including the read-only Spaces
character lookup canonical-source guard. Standard character registration remains necessary;
no new per-character interaction controller or hard-coded reaction branch is needed.
Validate strict character assets/provenance. In an isolated temporary checkout/profile,
append a disposable ninth ID, reuse explicitly authorized test artwork with honest source
records, omit interact.png, and exercise Cards, World, tree portrait/custom name, profile
editing/reroll, proximity, held/drop, favorite/disliked locations, swimming/recovery and
both ferry directions. Record harness versus actual pointer evidence separately.
Do not add the disposable ID or its assets to the public roster, allowlist or package.
Use existing interaction tests as fixtures; never call reused art newly generated.

Validate an exported authored profile with `python scripts/validate-character.py --character <id> --personality-profile <profile.json>`. This is an authoring export, not an automatically loaded runtime manifest; use the saved-profile editor/PersonalityStore for runtime configuration. Legacy characters need no profile file.

Synchronize the canonical read-only roster in `mods/pixel-mine-spaces/character-lookup.js` when registering a custom ID; run its canonical-source guard. Do not add assignment writes to that lookup.

## RC.5 optional Working extension

`work.png` is optional: 512×128 RGBA8, four 128×128 cells, 220 ms/frame and anchor
`[64,123]`. Use `world-work-art.js` for validation and `world-asset-digests.js` for its
verified digest. Missing/corrupt art falls back to the actor's own standard `work_loop`.
Working Aura is a separate configurable procedural presentation on the shared clock.
Never require this sheet for a custom pack or substitute another character's Working art.
Test a disposable pack without both optional sheets and exclude it from public packaging.
Current pickup gesture is one press and drag; a short click-release focuses the terminal
immediately and Escape cancels pickup. No second click or per-render selection is required.

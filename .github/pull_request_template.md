## Summary

- What changed and why?

## Verification

- [ ] `node --test tests/*.test.mjs` passed
- [ ] Production JS syntax checks (`node --check`) passed
- [ ] Herdr mod checks (`herdr-app check`) passed (when applicable)
- [ ] `python scripts/validate-character.py --all` passed (strict mode)
- [ ] `git diff --check` clean

## Compatibility, Licensing & Privacy Checklist

- [ ] Preserves user preferences, Pomodoro clock/ore state, and stable character IDs
- [ ] No credentials, tokens, `shared.json`, personal backups, or local paths committed
- [ ] Any attached screenshots/GIFs are sidebar-only synthetic captures reviewed for privacy
- [ ] Any third-party code or notice impact is recorded in `THIRD_PARTY_NOTICES.md`

## Conditional Character Contribution Checklist (Complete ONLY if adding or changing a character)

- [ ] Visual concept approved by `@darkness184` prior to full atlas/walk/card production
- [ ] Design confirmed 100% original (no recognizable third-party franchise characters, names, or sprite rips)
- [ ] Complete provenance record added to `ASSET_LICENSES.md` (creator, tool, inputs, license grant, SHA-256 digests)
- [ ] `python scripts/validate-character.py --character <id>` passes in strict mode (zero errors, zero provenance holds)
- [ ] Verified readability at actual sidebar sizes (`52 px` narrow and `62–68 px` standard) in both Cards and World views
- [ ] Stable existing roster IDs (`thunder`, `golden`, `amber`, `lavender`, `sakura`, `nao-star`, `luna-moon`, `prism-hanfu`) and save keys preserved

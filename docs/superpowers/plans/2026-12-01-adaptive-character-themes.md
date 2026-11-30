# Adaptive character themes implementation plan

**Goal:** Eight character families, sixteen native appearance variants, native System behavior, safe personal upgrade.
**Architecture:** Native per-layout Light/Dark slots are the durable family mapping. Family selection sets both slots with supported app.theme calls and never writes appearance. Explicit Sun/Moon writes only appearance with guarded native settings APIs. System remains native. Active state derives from actual theme tokens and native selected ID.
**Baseline:** 471f5cb on feat/space-material-icons. User Task21D.4 is the design specification and authorizes implementation and personal upgrade.

- [ ] Verify native slot mapping and System behavior in an isolated profile before implementation.
- [ ] Add failing tests for eight families, sixteen variants, all legacy IDs, appearance independence, concurrent settings writes and host theme fallback.
- [ ] Implement catalog/helpers; retain Sakura bytes and stable IDs; refine Thunder and cyan Lavender; add seven accessible Light JSONs.
- [ ] Replace picker with responsive two-column grid, native appearance controls and truthful Active state; keyboard reveal small-window fallback.
- [ ] Validate text/UI/ANSI contrast, native synchronization and isolated reload/restart persistence.
- [ ] Run full suite, strict characters, syntax, three mod checks, 92 digests and deterministic strict public package.
- [ ] Capture native picker, Sakura/Thunder and all sixteen variants; review code.
- [ ] Update roadmap/status; commit locally; create verified personal backup and install minimal changed files preserving provider overrides, preferences, terminals and unrelated themes; verify hot reload without restart.

Review focus: System preference absent; native Settings selects third-party themes; prior mixed family slots; async write conflict; small popup dimensions and final-row keyboard reachability. No new timers, assets, dependencies or Phase22–24 implementation.

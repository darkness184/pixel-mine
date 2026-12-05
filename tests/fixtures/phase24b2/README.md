# Label equivalence fixtures

`native-label-inputs.json` contains six exact projected-label inputs from the
approved 24B.1 raw evidence (`fdb7c02`). They include native machine-qualified
identities, ordered worker records, measured viewport/HUD rectangles and the
previous-label Map. UUIDs are disposable, not personal agent records.

`tests/reference/world-ui-layout-rc5.mjs` is the byte-identical frozen RC.5 source;
its SHA-256 is pinned in the fixture file. It is test-only and never packaged.
`fixtures.mjs` adds deterministic 1/8/16/20/24/28/32/64-actor patterns, three label
modes, fractional and small viewports, camera scales, warnings, selected/hovered
actors, swimming/ferry context and 80 seeded cases. The suite compares complete
ordered Maps, input immutability and a subsequent previous-label/hover update.

Standalone HUD tests cover 500 seeded layouts and sparse/nonfinite input
compatibility. No production fallback, artwork, identity or character-count
reduction is used to obtain equivalence or performance results.

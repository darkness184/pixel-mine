# Task 24B.3 — Visibility-aware Cards investigation

This task isolates Cards from the deferred dense-World work. The official
a94e6f1 package, SHA-256 633760F42B247B40050FCDC5D16928DF4F16D37B476C5F6C6E8F29BA4E1150FA,
is the fresh control. The published RC.5 results remain the historical
reference. Previous benchmark files are preserved.

The grid lays out one or two columns at narrow and medium widths and can use
three at wider widths. Each row stretches to its tallest child, whose quota
groups and model slot can change height. A one-agent hero uses a different
stage size. Native overflow scrolls the fully built rows. Agent and animation
state updates remain independent of the amount of visible artwork.

## Strategy selection

- **Native lazy list.** The verified 0.1.20 probe exposes the layout-time
  visible range. Its item callback cannot register independent click handlers
  or allocate focus handles. Retained child rows can own these, but the toy
  did not prove responsive row identity, Tab reveal, dropdown ownership or
  deduplicated Enter. A uniform row height would change existing Card layout.
- **Manual row windowing.** The verified plain ScrollHandle reports only
  last-layout offset, viewport and content size. The size observer tracks
  dimensions, not position. Scroll requests are consumed after layout.
  Measured spacers alone cannot stop the just-scrolled frame from exposing
  a row whose controls have not been built.
- **Portrait deferral.** The disposable prototype preserves all shells,
  selectors, handlers and measured native row geometry. It only omits
  the animated atlas subtree outside the last-layout viewport plus 160
  logical pixels of overscan. Missing measurements deliberately build every
  portrait. The first two probes established that resetting measured heights
  requires fresh observer identities. Same-size rows do not emit size events
  merely because the JavaScript cache has been cleared. The final probe keys
  size observers by geometry generation. This is a diagnostic, not a production
  cache or a complete focus/scroll lifecycle.

## Matched measurements

Desktop 0.1.20, core CLI 0.1.23, 150% DPI, application zoom 100%,
450 logical px sidebar. At 32 agents the native viewport is 432.67 ?
274.67 logical px and the content height stays 2,680 in both arms.
There are sixteen two-Card rows, typically two visible at the top
including the partial row and two to three at intermediate offsets.

| Agents | Shells per render | Eager portraits | Deferred portraits, settled |
|---:|---:|---:|---:|
| 1 | 1 | 1 | 1 |
| 8 | 8 | 8 | 6 |
| 16 | 16 | 16 | 6, 8 |
| 32 | 32 | 32 | 6, 8 |

The 32-agent probe removes 75?81% of total portrait constructions at
settled positions. Native node counts were unavailable.

| 32-agent pair | Matched positions | CPU % of one core | Private MiB | Working set MiB | Returned Render median / P95 ms |
|---|---|---:|---:|---:|---:|
| 1 (idle) | top, middle, bottom | 9.37 ? 10.15 | 265.11 ? 265.05 | 201.25 ? 201.02 | 11.96 ? 11.43 / 13.63 ? 13.29 |
| 2 (working) | top, middle, bottom | 44.52 ? 35.93 | 264.65 ? 267.38 | 203.71 ? 204.60 | 11.42 ? 9.42 / 15.24 ? 12.89 |
| 3 (idle) | top, middle | 12.89 ? 8.98 | 255.59 ? 253.57 | 196.50 ? 194.15 | 12.58 ? 10.03 / 15.28 ? 12.22 |

The table reports eager ? deferred medians from matched two-second
OS-background, host-active samples. The mixed-foreground bottom sample
in pair three is excluded on both sides. Both arms carry diagnostic
hooks. Render figures describe returned calls. The Working pair used
about 19% less desktop CPU. The Idle measurements varied. No 30% CPU
or presented FPS improvement is established.

## Visibility failure and disposition

Two Idle runs captured top rows without portraits after a native wheel
jump from bottom to top. The offset had reached zero while the previous
bottom portrait selection was still mounted. The shells, selectors and
identity labels were visible. The eager control retained its portraits,
and the Working probe recovered before capture. See the native capture
generation/c1n32t1/jump.png and the first two omitted rows in its data.

The last-layout ScrollHandle is insufficient for same-frame correctness.
Overscan cannot bound a long jump. A wheel handler does not cover every
native scrollbar or keyboard reveal path. Controlling construction via
the native visible-range callback would require verified retained rows
with dynamic heights and independent focus and popup ownership.

The prototype stays in disposable copies. There is no production file
change and no shippable virtualization candidate. The approved runtime
and official archive remain unchanged. Continuous trackpad scrolling,
physical input, selector activation, full keyboard traversal, Space
switching, resize, zoom changes and 100% DPI remain unqualified. These
were held after the required visibility criterion failed.

Validation passed 543 Node tests, four detector tests, 20 benchmark
tests, 55 syntax checks, eight strict character validations, six native
mod checks and deterministic packaging. The 203-file rebuild matches
the approved archive checksum. All 114 PNGs, sixteen themes and five
timer sites are preserved. The review bundle is under
scratch/phase24b3/Task-24B3-owner-review.zip.

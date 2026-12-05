# Card virtualization feasibility — Task 24B.1

This is an implementation proposal, not a production change. Card virtualization
does **not** fix the dense World failure: `Mine.mineView` returns the World branch
before `premiumCardGrid`, and measured World windows entered `premiumCardGrid` and
`premiumCard` **zero times**. `minerPortrait` alone is not a Card-construction marker;
World sprites also use shared portrait artwork helpers.

## Actual construction and scroll behavior

The RC.5 grid maps every row/worker into `premiumCard` in the parent render, with
native overflow scrolling afterward. A disposable diagnostic adds a supported
ScrollHandle and function tracing, without changing the Card builder. Targeted
Win32 wheel messages move the actual native scroll area. Counts:

| Window | Mine renders | Grid calls | Cards / portrait constructions |
|---|---:|---:|---:|
| Before scroll | 69 | 69 | 2,208 / 2,208 |
| After scroll | 72 | 72 | 2,304 / 2,304 |

Both equal **32 Cards and portraits per render**. Native logical viewport was
432.67 × 274.67; content height 2,680. Offset changed from 0 to 2,405.33 (the bottom),
while construction still covered every worker. This confirms offscreen construction
during scrolling, rather than merely inferring it from the top screenshot. The
ScrollHandle is diagnostic-only; no production scroll behavior changed. Evidence is
OS-generated wheel input, not physical-device wheel acceptance.

## Verified native capabilities on Desktop 0.1.20

The actual native probe confirms:

- `ScrollHandle.new()` on plain overflow areas exposes last-layout logical
  offset, viewport and content sizes. Requesting item 80 of 100 × 30-px rows
  moves offset from 0 to 2,130 with a 300-px viewport and 3,000-px content.
- `v_virtual_list` plus `VirtualListScrollHandle.new()` draws visible ranges
  from 10,000 items: initially `[0,12)`, then `[71,83)` after revealing item 80.
  Offset is 2,130, viewport 300 and content 300,000. It also invokes a measuring
  range `[0,1)`; callback frequency is not displayed FPS.
- Registering `on_click` inside that item callback is refused natively. Creating
  a focus handle there is also refused. Use the list-level keyed callback for a
  single row action; it cannot represent all existing Card subcontrols by itself.
- **Retained child views work in the lazy list.** A toy creates 100 row entities
  and their focus state from `init`, then returns existing entities for the visible
  range. Each child builds its own two independent controls during its own render.
  Initially `[0,8)` is materialized; revealing item 80 produces `[74,83)` at offset
  3,264 for a 300-px viewport and 4,400-px content.
- Targeted posted pointer and Enter events record `A0`, `B0`, `A0`, `Enter0`, `A0`.
  Thus distinct child controls and a tracked keyboard target are retained. The
  extra A activation after Enter means default keyboard activation/deduplication
  must be handled deliberately; the toy is not proof of production keyboard
  semantics. Full Tab traversal, picker/dropdown state and actual Card events
  have not been ported or accepted here.

`list` and `uniform_list` also exist in the installed SDK. Their documented
contracts use self-managed scroll positions and ignore `track_scroll(handle)`;
the above live handle/range probe specifically tests `v_virtual_list`. Do not
claim live acceptance of every alternative API from its type declaration.

### Lifecycle and node reuse

The public native
[lazy-list implementation](https://github.com/herdrdev/herdr-app/blob/4db83ff8e282aa4fb2fbfb35b7b3b9b302dd525e/crates/herdr-shell/src/materialize/components/virtual_list.rs)
explains why inline callback registration is unsafe. Handlers belong to snapshot
generations; a layout callback is rebuilt every frame. A retained child instead
owns its view/snapshot lifecycle, as the native toy demonstrates. A child must not
be mounted twice in one parent snapshot, and must be disposed when its stable
domain row disappears.

Raw native builders are **not a supported cross-render cache**: the host resets
its description arena for each snapshot and builders refer to arena IDs. No stale
builder reuse was attempted. Cache pure layout/model data or use supported retained
entities, not old `div()` objects. Internal `__template` machinery in host source
is not a documented mod API and is not proposed for use.

Earlier disposable probes used the wrong handle construction syntax, added mod
folders after discovery, or called an unsupported context focus method. Those
attempts are not product regressions or accepted evidence. The final probe uses
the installed `.new()` factories and `FocusHandle.focus()` and creates modules
before launch. All prior attempt files remain local and unchanged.

## Card-specific proposal for owner-approved 24B.2 scope

The dense label fix has priority. If Card work is authorized as 24B.2 or a separate
follow-up, prototype retained **grid rows**, each preserving the existing premium
Card builder and independent controls, returned by a native visible-range list.
This is more promising than placing eager Cards directly in a lazy callback.

1. Maintain a current-Space-only row-entity map keyed by stable machine/Space/
   terminal identities. Create/update/dispose through existing crew/layout event
   mechanisms outside Render/Layout. No per-agent polling or new periodic timer.
2. Keep the canonical assignment/name/quota/focus controllers in their established
   scopes. Pass current data and explicit actions into retained rows; explicitly
   invalidate the appropriate parent/child through supported native lifecycle APIs.
   Verify ownership and notification behavior before moving full controls.
3. Preserve the responsive column calculation and per-row quota/model slots. Row
   heights must reflect the tallest quota/name/control content; measured heights
   and a variable-size list or verified estimates need zoom/resize invalidation.
   Do not clip cards or replace responsive layout with an arbitrary fixed height.
4. Drive animated visible rows from the existing shared clock. Unmounted rows keep
   canonical agent/character state; no stateful animation work should depend on
   whether a row happens to be visible. Do not create new assignments on mount.
5. Preserve exact terminal focus, edit and picker targets, event isolation and
   in-progress pointer identity. For keyboard traversal, reveal an offscreen row
   before focusing it and verify the materialization barrier. Retain overlay state
   without holding stale native contexts; exercise existing keyboard deduplication.
6. Capability-check native list/retained APIs and preserve the eager implementation
   as a compatibility fallback until supported host versions are actually tested.
   These native findings establish 0.1.20 capability, not final 0.1.19/newer acceptance.

Alternative: manual windowing with plain ScrollHandle, spacers and eager construction
of only visible rows plus overscan. It permits normal handler registration but must
solve reliable scroll invalidation, variable heights, keyboard reveal and focus
retention. The current 500-ms crew timer is not an adequate scroll-update mechanism;
do not add polling to compensate. A native retained-row approach warrants a bounded
prototype before choosing this alternative.

**Estimated construction benefit only:** at 32 workers with about four Cards visible,
visible-row construction plus overscan could reduce per-update Card builds from 32
to roughly 4–8 (75–87.5%). This is not a measured total CPU/FPS/RAM improvement;
retained views have their own memory and invalidation costs.

Acceptance must include native offscreen construction counts, long names/quotas,
all eight identities, pick/edit/focus isolation, keyboard traversal without duplicate
activation, scroll-away/back and agent removal, Space/view switches, zoom/resize,
Light/Dark appearance and no new timers. World must continue to build zero Cards.
No production virtualization, entity restructuring or behavior change is implemented.

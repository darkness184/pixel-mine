# Feature Request: Global `Ctrl + Mouse Wheel` Application Zoom (Including Native Terminal Panes)

> **Status:** Draft prepared for upstream Herdr Desktop issue tracker. Not submitted automatically.

## Environment

- **Herdr Desktop:** `0.1.19`
- **OS:** Windows 11 (x64)

## Summary

Herdr Desktop supports application-wide zoom via keyboard shortcuts (`app.zoom_in`, `app.zoom_out`, `app.zoom_reset`, e.g., `Ctrl + +`, `Ctrl + -`, `Ctrl + 0`), and mods can intercept `Ctrl + mouse wheel` on their own GPUI elements via `on_scroll_wheel`.

However, there is currently no native global `Ctrl + mouse wheel` zoom handler in Herdr Desktop, and native terminal panes do not handle `Ctrl + mouse wheel` zoom (nor can mods intercept wheel events over native terminal panes because `gpui-kit` only exposes element-local `on_scroll_wheel` and has no window-level wheel listener).

## Current Behavior

- **Mod surfaces** (e.g., custom header bar, sidebar, world panel, overlays): Mods can attach `on_scroll_wheel`, check `event.modifiers.control`, call `cx.stop_propagation()`, and invoke `run("app.zoom_in")` / `run("app.zoom_out")`.
- **Native terminal panes:** `Ctrl + mouse wheel` over a terminal pane does not zoom the application or terminal font size. Unmodified wheel scrolling continues to scroll terminal scrollback as expected.
- **Native keyboard zoom (`Ctrl + +` / `Ctrl + -` / `Ctrl + 0`):** Works consistently across the entire window, including when a terminal pane is focused.

## Expected Behavior

Support native `Ctrl + mouse wheel` (and `Cmd + mouse wheel` where conventional on macOS) as a first-class Herdr Desktop interaction that:

1. Works consistently across the entire window — including when the pointer is over native terminal panes, splitters, and built-in chrome.
2. Routes to the same zoom mechanism as `app.zoom_in` / `app.zoom_out` (with sensible wheel step / trackpad pinch throttling) and persists zoom consistently with keyboard zoom.
3. Leaves unmodified mouse wheel scrolling completely unchanged (terminal scrollback, tab bar wheel switching, sidebar/panel scrolling, and custom mod wheel gestures).
4. Optionally exposes a user setting (e.g. `ctrl_wheel_zoom: true`) for users who prefer to disable mouse-wheel zooming.

## Additional Context

- Pixel Mine implements `Ctrl + mouse wheel` zoom on all Pixel Mine mod surfaces (header bar, Spaces list, Sidebar/World, status bar, and Visual Effects overlay) by delegating strictly to native `app.zoom_in` / `app.zoom_out`.
- Native terminal panes remain outside mod event reach, so native upstream support in Herdr Desktop is needed for seamless window-wide `Ctrl + mouse wheel` zoom.

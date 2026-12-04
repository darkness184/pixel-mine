# Feature Request / Bug Report: Genuine Desktop Transparency & Background Blur on Windows (`window_blur`, `terminal_opacity`, RGBA layout backgrounds)

> **Status:** Draft prepared for upstream Herdr Desktop issue tracker. Not submitted automatically.

## Environment

- **Herdr Desktop:** `0.1.19`
- **OS:** Windows 11 (x64, DWM composition enabled)
- **Layout:** Stock Herdr layout with no third-party mods required (reproducible with a minimal JSON layout)

## Summary

On Windows 11 with Herdr Desktop `0.1.19`, configuring a layout with `"window_blur": true`, `"terminal_opacity": 0.0`, and alpha-enabled `#RRGGBBAA` backgrounds (for example `"background": "#FF00AA66"`) does not produce genuine desktop transparency or DWM background blur. Instead:

1. Alpha colors are alpha-composited over an opaque dark host window canvas (`#181A1F`), producing a tinted solid color with alpha `255`.
2. Neither Windows 11 DWM System Backdrop (`DWMWA_SYSTEMBACKDROP_TYPE`) nor Legacy Accent Policy (`WCA_ACCENT_POLICY`) is enabled on the native Herdr window.

## Minimal Reproduction (Zero Custom Mods)

1. Create a minimal stock layout JSON (e.g. `stock-transparency-repro.json`) with:
   ```json
   {
     "theme": "graphite",
     "window_blur": true,
     "terminal_opacity": 0.0,
     "background": "#FF00AA66",
     "children": [
       {
         "id": "main",
         "flex": 1,
         "content": {
           "kind": "panes",
           "pane": {
             "background": "#FF00AA66"
           }
         }
       }
     ]
   }
   ```
2. Cold-start Herdr Desktop with this layout active (`herdr-app` with `layout: "stock-transparency-repro"`).
3. Place a bright/high-contrast desktop wallpaper or application window directly behind the Herdr window.

## Observed Behavior

- **Visual result:** The Herdr window renders as an opaque tinted magenta/plum surface; the desktop and windows behind Herdr are completely invisible, and no blur is visible.
- **Pixel measurement (cold-started stock layout, zero custom mods):**
  - Layout background: `#FF00AA66` (`alpha = 0x66 / 255 ≈ 0.40`).
  - Rendered window corner pixel: `RGBA(116, 15, 85, 255)` across the surface (`minAlpha = 255`).
  - Mathematical match against opaque host canvas `#181A1F` (`RGB(24, 26, 31)`):
    - `0.40 * (255, 0, 170) + 0.60 * (24, 26, 31) = (116.4, 15.6, 86.6)` → matches the observed opaque pixel.
- **Win32 DWM inspection of the Herdr top-level HWND:**
  - `WS_EX_LAYERED`: `false`
  - `DWMWA_SYSTEMBACKDROP_TYPE` (`38`): `0` (`DWMSBT_AUTO` / none)
  - `WCA_ACCENT_POLICY` (`19`): `AccentState = 0` (`ACCENT_DISABLED`)

## Expected Behavior

1. When a layout sets `"window_blur": true` and uses translucent `#RRGGBBAA` backgrounds (with `terminal_opacity` < `1.0`), Herdr Desktop on Windows should:
   - Create/configure the GPUI/DirectComposition swapchain surface with premultiplied alpha transparency instead of an opaque `#181A1F` backing clear color.
   - Apply a Windows 11 DWM backdrop (`DWMWA_SYSTEMBACKDROP_TYPE`, e.g., Acrylic/TransientWindow/Mica) or `SetWindowCompositionAttribute` blur-behind when `window_blur: true`.
2. Expose a read-only capability flag on `window()` (e.g., `window().capabilities?.desktopTransparency: boolean`) so mods and themes can accurately enable or guard transparency controls on each host platform without guessing from version numbers.

## Additional Context

- Pixel Mine currently guards its Window Transparency & Background Blur UI controls on Windows until upstream Herdr Desktop supports genuine Windows transparent surface composition and/or exposes a native capability signal.

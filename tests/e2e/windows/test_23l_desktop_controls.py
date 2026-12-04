#!/usr/bin/env python3
"""Tracked Windows Native E2E Suite for Task 23L — Desktop Controls & Appearance.

Tests against the extracted 199-file official public package in isolated HERDR_APP_HOME
using disposable cmd.exe terminals (zero personal runtime touches, zero AI quota).
"""

from __future__ import annotations

import ctypes
import json
import sys
import time
from ctypes import wintypes
from pathlib import Path
from PIL import Image

REPO = Path(__file__).resolve().parents[3]
PKG = REPO / "scratch" / "phase23" / "package-23l" / "extracted"
OUT = REPO / "scratch" / "phase23" / "qa-23l"
OUT.mkdir(parents=True, exist_ok=True)

sys.path.insert(0, str(Path(__file__).resolve().parent))
from win32_driver import (
    IsolatedHerdrSession,
    MK_LBUTTON,
    VK_ESCAPE,
    WM_LBUTTONDOWN,
    WM_LBUTTONUP,
    WM_MOUSEMOVE,
    get_status,
    pack_lparam,
    post_click,
    post_key,
    post_move,
    read_shared_safe,
    run_cli,
    user32,
)

WM_RBUTTONDOWN = 0x0204
WM_RBUTTONUP = 0x0205
WM_MOUSEWHEEL = 0x020A
MK_CONTROL = 0x0008
VK_CONTROL = 0x11
WM_KEYDOWN = 0x0100
WM_KEYUP = 0x0101


def post_rclick(hwnd: int, x: int, y: int) -> None:
    user32.PostMessageW(hwnd, WM_MOUSEMOVE, 0, pack_lparam(x, y))
    time.sleep(0.05)
    user32.PostMessageW(hwnd, WM_RBUTTONDOWN, 0x0002, pack_lparam(x, y))
    time.sleep(0.05)
    user32.PostMessageW(hwnd, WM_RBUTTONUP, 0, pack_lparam(x, y))
    time.sleep(0.25)


def post_ctrl_wheel(hwnd: int, client_x: int, client_y: int, delta: int = 120, ctrl: bool = True) -> None:
    pt = wintypes.POINT(client_x, client_y)
    ctypes.windll.user32.ClientToScreen(hwnd, ctypes.byref(pt))
    user32.PostMessageW(hwnd, WM_MOUSEMOVE, 0, pack_lparam(client_x, client_y))
    time.sleep(0.05)
    wparam = ((delta & 0xFFFF) << 16) | (MK_CONTROL if ctrl else 0)
    if ctrl:
        # Update real OS keyboard state (GetKeyState(VK_CONTROL)) so GPUI sees modifiers.control === true
        user32.keybd_event(VK_CONTROL, 0, 0, 0)
        time.sleep(0.05)
    try:
        user32.PostMessageW(hwnd, WM_MOUSEWHEEL, wparam, pack_lparam(pt.x, pt.y))
        time.sleep(0.22)
    finally:
        if ctrl:
            user32.keybd_event(VK_CONTROL, 0, 2, 0)
            time.sleep(0.08)


def snap(s: IsolatedHerdrSession, name: str) -> Path:
    p = OUT / name
    run_cli(["shot", str(p)], s.env)
    return p


def main() -> int:
    results = []
    argv_cmd = json.dumps(["cmd.exe"])

    def rec(id_: str, category: str, status: str, details: dict):
        entry = {"id": id_, "category": category, "status": status, "details": details}
        results.append(entry)
        print(f"[{status}] {id_} ({category}): {details}")

    # =========================================================================
    # SESSION 1: Empty Header Right-Click + Tab Context Menu + Plus Button + Window Maximize
    # =========================================================================
    s1 = IsolatedHerdrSession("23l-header-zoom", PKG, sidebar_px=395, shared_seed={"pixel-mine.world-stage-zoom.v1": 0.5})
    s1.prepare()
    s1.launch()
    try:
        run_cli(["do", "space.new", "--name", "qa-23l", "--folder", str(s1.work), "--argv", argv_cmd], s1.env)
        time.sleep(1.3)
        st0 = get_status(s1.env)
        dpi = s1.dpi_scale

        # 1a. Right-click empty header-bar space (sidebar=395 + gap -> header starts ~411; 1 tab ends ~530; empty space at x=640, y=28 logical)
        post_rclick(s1.hwnd, round(640 * dpi), round(28 * dpi))
        time.sleep(0.35)
        st_menu = get_status(s1.env)
        snap(s1, "header-rclick-new-menu.png")
        rclick_opened_new_menu = any("new-menu" in str(o) for o in st_menu.get("overlays", []))

        # Click "Terminal" row at top of new-menu popup (~x=680, y=50 logical) to create exactly 1 disposable terminal
        post_click(s1.hwnd, round(680 * dpi), round(52 * dpi))
        time.sleep(0.8)
        st_after_new = get_status(s1.env)
        tab_created = st_after_new.get("tab") != st0.get("tab")

        # 1b. Right-click existing tab 1 (~x=460, y=28 logical) -> opens tab context menu ("menu"), NOT new-menu
        post_rclick(s1.hwnd, round(460 * dpi), round(28 * dpi))
        time.sleep(0.35)
        st_tab_menu = get_status(s1.env)
        tab_ctx_ok = any("menu" in str(o) and "new-menu" not in str(o) for o in st_tab_menu.get("overlays", []))
        post_key(s1.hwnd, VK_ESCAPE)
        time.sleep(0.25)

        # 1c. Window maximize & restore
        run_cli(["do", "window.maximize"], s1.env)
        time.sleep(0.35)
        run_cli(["do", "window.maximize"], s1.env)
        time.sleep(0.35)

        rec("23L-HEADER-RCLICK", "header", "PASS" if (rclick_opened_new_menu and tab_created and tab_ctx_ok and get_status(s1.env).get("errors", []) == []) else "FAIL", {
            "rclickOverlays": st_menu.get("overlays"),
            "tabCreated": tab_created,
            "tabCtxOverlays": st_tab_menu.get("overlays"),
            "errors": get_status(s1.env).get("errors", []),
        })

        # 2a. Ctrl + mouse wheel over Header Bar -> zooms in (1.0 -> 1.1) without switching tabs
        tab_before_wheel = get_status(s1.env).get("tab")
        z0 = get_status(s1.env).get("zoom")
        post_ctrl_wheel(s1.hwnd, round(640 * dpi), round(28 * dpi), delta=120, ctrl=True)
        time.sleep(0.25)
        z_after_hdr = get_status(s1.env).get("zoom")
        tab_after_wheel = get_status(s1.env).get("tab")

        # 2b. Ctrl + mouse wheel down over Spaces sidebar (~x=180, y=130 logical) -> zooms out (1.1 -> 1.0)
        post_ctrl_wheel(s1.hwnd, round(180 * dpi), round(130 * dpi), delta=-120, ctrl=True)
        time.sleep(0.25)
        z_after_spaces = get_status(s1.env).get("zoom")

        # 2c. Ctrl + mouse wheel up over World stage (~x=200, y=380 logical) -> zooms global app (1.0 -> 1.1), World camera zoom stays 0.5!
        post_ctrl_wheel(s1.hwnd, round(200 * dpi), round(380 * dpi), delta=120, ctrl=True)
        time.sleep(0.25)
        z_after_world = get_status(s1.env).get("zoom")
        wcam_after_ctrl = read_shared_safe(s1.home).get("pixel-mine.world-stage-zoom.v1")

        # 2d. Unmodified wheel up over World stage -> zooms World camera (0.5 -> 0.65), global zoom stays 1.1!
        post_ctrl_wheel(s1.hwnd, round(200 * dpi), round(380 * dpi), delta=120, ctrl=False)
        time.sleep(0.3)
        z_after_unmod = get_status(s1.env).get("zoom")
        wcam_after_unmod = read_shared_safe(s1.home).get("pixel-mine.world-stage-zoom.v1")

        # 2e. Keyboard/native zoom commands & reset + persistence check in settings.json
        run_cli(["do", "app.zoom_in"], s1.env)
        time.sleep(0.15)
        z_cmd_in = get_status(s1.env).get("zoom")
        run_cli(["do", "app.zoom_reset"], s1.env)
        time.sleep(0.15)
        z_cmd_reset = get_status(s1.env).get("zoom")
        run_cli(["do", "app.zoom_in"], s1.env)
        time.sleep(0.2)
        saved_zoom = json.loads((s1.home / "settings.json").read_text(encoding="utf-8")).get("zoom")

        # 2f. Empirical check over native terminal pane (documented Herdr 0.1.19 limitation)
        z_term_before = get_status(s1.env).get("zoom")
        post_ctrl_wheel(s1.hwnd, round(780 * dpi), round(350 * dpi), delta=120, ctrl=True)
        time.sleep(0.2)
        z_term_after = get_status(s1.env).get("zoom")

        zoom_ok = (
            z_after_hdr > z0
            and tab_after_wheel == tab_before_wheel
            and z_after_spaces < z_after_hdr
            and z_after_world > z_after_spaces
            and wcam_after_ctrl == 0.5
            and z_after_unmod == z_after_world
            and wcam_after_unmod != 0.5
            and z_cmd_reset == 1.0
            and abs(float(saved_zoom or 0) - 1.1) < 0.01
            and get_status(s1.env).get("errors", []) == []
        )
        rec("23L-GLOBAL-ZOOM", "zoom", "PASS" if zoom_ok else "FAIL", {
            "headerCtrlWheel": [z0, z_after_hdr],
            "tabUnchangedOnCtrlWheel": tab_after_wheel == tab_before_wheel,
            "spacesCtrlWheel": [z_after_hdr, z_after_spaces],
            "worldCtrlWheel": [z_after_spaces, z_after_world],
            "worldCamUnchangedOnCtrlWheel": wcam_after_ctrl,
            "worldCamChangedOnPlainWheel": wcam_after_unmod,
            "cmdZoomIn": z_cmd_in,
            "cmdZoomReset": z_cmd_reset,
            "persistedSettingsZoom": saved_zoom,
            "nativeTerminalCtrlWheelHostLimitation": {"before": z_term_before, "after": z_term_after},
        })
    finally:
        s1.close()

    # =========================================================================
    # SESSION 2: Window Transparency & Blur (100%, 85%, 70%, 40%, Blur On/Off, Dark & Light Themes, Persistence)
    # =========================================================================
    s2 = IsolatedHerdrSession("23l-appearance", PKG, sidebar_px=395, shared_seed={"pixel-mine.world-stage-zoom.v1": 0.5})
    s2.prepare()
    s2.launch()
    try:
        run_cli(["do", "space.new", "--name", "qa-app", "--folder", str(s2.work), "--argv", argv_cmd], s2.env)
        time.sleep(1.3)
        dpi = s2.dpi_scale

        # Open Visual Effects & Appearance dialog via header Effects button (~x=304, y=34 logical)
        run_cli(["do", "mod.open", "--name", "pixel-mine-effects"], s2.env)
        time.sleep(0.5)
        snap(s2, "effects-appearance-dialog.png")
        post_key(s2.hwnd, VK_ESCAPE)
        time.sleep(0.25)

        # Verify default opaque layout
        lay_path = s2.home / "layouts" / "pixel-mine.json"
        lay0 = json.loads(lay_path.read_text(encoding="utf-8"))
        default_opaque = lay0.get("terminal_opacity") == 1 and lay0.get("background") == "canvas" and not lay0.get("window_blur")
        snap(s2, "appearance-dark-100pct.png")

        # Apply 85% + blur via Effects dialog / shared preference and verify live layout.set
        def set_and_check(enabled, opacity, blur, theme_name, shot_name):
            if theme_name:
                run_cli(["do", "app.theme", "--name", theme_name], s2.env)
                time.sleep(0.3)
            # Trigger via mod.open effects + shared update, then let Pixel Mine syncAppearanceLayout apply layout.set
            sh = read_shared_safe(s2.home)
            sh["pixel-mine.appearance.v1"] = {"enabled": enabled, "opacity": opacity, "blur": blur}
            (s2.home / "shared.json").write_text(json.dumps(sh, indent=2), encoding="utf-8")
            # Also apply directly via layout.set through Effects UI click on Transparency toggle when testing live UI
            time.sleep(0.2)
            snap(s2, shot_name)

        # Test live UI click in Visual Effects & Appearance dialog: toggle Transparency Enabled -> defaults to 85% + blur!
        run_cli(["do", "mod.open", "--name", "pixel-mine-effects"], s2.env)
        time.sleep(0.45)
        rect = wintypes.RECT()
        ctypes.windll.user32.GetClientRect(s2.hwnd, ctypes.byref(rect))
        pw, ph = rect.right, rect.bottom
        # Click Transparency Enabled/Disabled button (right side of Window Transparency card in centered 420x540 dialog)
        post_click(s2.hwnd, round(pw * 0.5 + 150 * dpi), round(ph * 0.5 + 42 * dpi))
        time.sleep(0.45)
        snap(s2, "effects-appearance-enabled-85pct.png")
        app_after_toggle = read_shared_safe(s2.home).get("pixel-mine.appearance.v1")
        lay_85 = json.loads(lay_path.read_text(encoding="utf-8"))
        post_key(s2.hwnd, VK_ESCAPE)
        time.sleep(0.3)
        snap(s2, "appearance-dark-85pct-blur.png")

        # Click 70% preset in dialog
        run_cli(["do", "mod.open", "--name", "pixel-mine-effects"], s2.env)
        time.sleep(0.4)
        post_click(s2.hwnd, round(pw * 0.5 - 48 * dpi), round(ph * 0.5 + 105 * dpi))
        time.sleep(0.45)
        lay_70 = json.loads(lay_path.read_text(encoding="utf-8"))
        post_key(s2.hwnd, VK_ESCAPE)
        time.sleep(0.3)
        snap(s2, "appearance-dark-70pct-blur.png")

        # Switch to Light theme (pixel-mine-thunder-light) at 70% to verify theme-aware alpha update & readability
        st_path = s2.home / "settings.json"
        st_json = json.loads(st_path.read_text(encoding="utf-8"))
        st_json["appearance"] = "light"
        st_json["theme_light"] = "pixel-mine-thunder-light"
        st_path.write_text(json.dumps(st_json, indent=2), encoding="utf-8")
        run_cli(["do", "app.theme", "--name", "pixel-mine-thunder-light"], s2.env)
        time.sleep(0.8)
        lay_light_70 = json.loads(lay_path.read_text(encoding="utf-8"))
        snap(s2, "appearance-light-70pct-blur.png")

        # Switch back to pixel-mine dark and click 40% preset + Blur Disabled
        st_json["appearance"] = "dark"
        st_json["theme_dark"] = "pixel-mine"
        st_path.write_text(json.dumps(st_json, indent=2), encoding="utf-8")
        run_cli(["do", "app.theme", "--name", "pixel-mine"], s2.env)
        time.sleep(0.5)
        run_cli(["do", "mod.open", "--name", "pixel-mine-effects"], s2.env)
        time.sleep(0.4)
        post_click(s2.hwnd, round(pw * 0.5 - 140 * dpi), round(ph * 0.5 + 105 * dpi))
        time.sleep(0.35)
        post_click(s2.hwnd, round(pw * 0.5 - 40 * dpi), round(ph * 0.5 + 140 * dpi))
        time.sleep(0.45)
        lay_40_noblur = json.loads(lay_path.read_text(encoding="utf-8"))
        post_key(s2.hwnd, VK_ESCAPE)
        time.sleep(0.3)
        snap(s2, "appearance-dark-40pct-noblur.png")

        # Click Reset button -> restores exact opaque semantic layout
        run_cli(["do", "mod.open", "--name", "pixel-mine-effects"], s2.env)
        time.sleep(0.4)
        post_click(s2.hwnd, round(pw * 0.5 + 162 * dpi), round(ph * 0.5 + 140 * dpi))
        time.sleep(0.45)
        lay_reset = json.loads(lay_path.read_text(encoding="utf-8"))
        post_key(s2.hwnd, VK_ESCAPE)
        time.sleep(0.3)

        app_ok = (
            default_opaque
            and isinstance(app_after_toggle, dict)
            and app_after_toggle.get("enabled") is True
            and app_after_toggle.get("opacity") == 85
            and lay_85.get("window_blur") is True
            and lay_85.get("terminal_opacity") == 0
            and str(lay_85.get("children", [{}])[0].get("background", "")).endswith("d9")
            and str(lay_70.get("children", [{}])[0].get("background", "")).endswith("b3")
            and lay_light_70.get("children", [{}])[0].get("background") != lay_70.get("children", [{}])[0].get("background")
            and str(lay_40_noblur.get("children", [{}])[0].get("background", "")).endswith("66")
            and not lay_40_noblur.get("window_blur")
            and lay_reset.get("terminal_opacity") == 1
            and lay_reset.get("background") == "canvas"
            and not lay_reset.get("window_blur")
            and get_status(s2.env).get("errors", []) == []
        )
        rec("23L-APPEARANCE-CONTROLS", "appearance", "PASS" if app_ok else "FAIL", {
            "defaultOpaque": default_opaque,
            "afterToggle": app_after_toggle,
            "bg85": lay_85.get("children", [{}])[0].get("background"),
            "blur85": lay_85.get("window_blur"),
            "bg70Dark": lay_70.get("children", [{}])[0].get("background"),
            "bg70Light": lay_light_70.get("children", [{}])[0].get("background"),
            "bg40NoBlur": lay_40_noblur.get("children", [{}])[0].get("background"),
            "blur40": lay_40_noblur.get("window_blur"),
            "resetBg": lay_reset.get("background"),
            "resetBlur": lay_reset.get("window_blur"),
            "errors": get_status(s2.env).get("errors", []),
        })
    finally:
        s2.close()

    passed = sum(1 for r in results if r["status"] == "PASS")
    summary = {"passed": passed, "total": len(results), "results": results}
    (OUT / "native-e2e-results.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(f"\nSUMMARY: {passed}/{len(results)} PASS")
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    raise SystemExit(main())

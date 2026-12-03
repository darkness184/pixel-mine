#!/usr/bin/env python3
"""Reusable Win32 PostMessageW & isolated Herdr Desktop driver for Pixel Mine native E2E tests.

Safety invariants:
- Targets ONLY a freshly spawned isolated Herdr Desktop window (unique HERDR_APP_HOME,
  XDG dirs, and HC_SOCKET named pipe under the OS temp directory).
- Sends OS-level Win32 PostMessageW events directly to the isolated window HWND;
  never moves the user's physical mouse cursor or touches the personal Herdr installation.
- Uses zero AI requests and consumes zero provider quota.
"""

from __future__ import annotations

import ctypes
import ctypes.wintypes as wt
import json
import os
import shutil
import subprocess
import tempfile
import time
from pathlib import Path
from PIL import Image

try:
    ctypes.windll.shcore.SetProcessDpiAwareness(2)
except Exception:
    pass

user32 = ctypes.windll.user32

WM_MOUSEMOVE = 0x0200
WM_LBUTTONDOWN = 0x0201
WM_LBUTTONUP = 0x0202
WM_MOUSEWHEEL = 0x020A
WM_KEYDOWN = 0x0100
WM_KEYUP = 0x0101
MK_LBUTTON = 0x0001
VK_ESCAPE = 0x1B
VK_LEFT = 0x25
VK_UP = 0x26
VK_RIGHT = 0x27
VK_DOWN = 0x28
WHEEL_DELTA = 120


def pack_lparam(x: int, y: int) -> int:
    return ((int(y) & 0xFFFF) << 16) | (int(x) & 0xFFFF)


def pack_wheel_wparam(delta: int, buttons: int = 0) -> int:
    return ((int(delta) & 0xFFFF) << 16) | (int(buttons) & 0xFFFF)


def run_cli(args: list[str], env: dict[str, str], timeout: int = 12) -> subprocess.CompletedProcess:
    return subprocess.run(["herdr-app", *args], env=env, capture_output=True, text=True, timeout=timeout)


def get_status(env: dict[str, str], retries: int = 18) -> dict:
    last = None
    for _ in range(retries):
        r = run_cli(["status"], env)
        last = r
        if r.returncode == 0 and r.stdout.strip().startswith("{"):
            return json.loads(r.stdout)
        time.sleep(0.35)
    raise RuntimeError(f"herdr-app status unavailable: rc={getattr(last, 'returncode', None)} err={getattr(last, 'stderr', '')}")


def find_hwnd(pid: int) -> int | None:
    found: list[int] = []
    enum_cb = ctypes.WINFUNCTYPE(wt.BOOL, wt.HWND, wt.LPARAM)

    def cb(h, _):
        if user32.IsWindowVisible(h):
            p = wt.DWORD()
            user32.GetWindowThreadProcessId(h, ctypes.byref(p))
            if p.value == pid:
                r = wt.RECT()
                user32.GetWindowRect(h, ctypes.byref(r))
                if r.right - r.left > 300:
                    found.append(h)
        return True

    user32.EnumWindows(enum_cb(cb), 0)
    return found[0] if found else None


def client_size(hwnd: int) -> tuple[int, int]:
    r = wt.RECT()
    user32.GetClientRect(hwnd, ctypes.byref(r))
    return r.right - r.left, r.bottom - r.top


def client_to_screen(hwnd: int, x: int, y: int) -> tuple[int, int]:
    pt = wt.POINT(int(x), int(y))
    user32.ClientToScreen(hwnd, ctypes.byref(pt))
    return pt.x, pt.y


def post_move(hwnd: int, x: int, y: int, buttons: int = 0) -> None:
    user32.PostMessageW(hwnd, WM_MOUSEMOVE, buttons, pack_lparam(x, y))


def post_click(hwnd: int, x: int, y: int) -> None:
    l = pack_lparam(x, y)
    user32.PostMessageW(hwnd, WM_MOUSEMOVE, 0, l)
    time.sleep(0.035)
    user32.PostMessageW(hwnd, WM_LBUTTONDOWN, MK_LBUTTON, l)
    time.sleep(0.055)
    user32.PostMessageW(hwnd, WM_LBUTTONUP, 0, l)
    time.sleep(0.06)


def post_wheel(hwnd: int, client_x: int, client_y: int, notches: int = 1) -> None:
    sx, sy = client_to_screen(hwnd, client_x, client_y)
    user32.PostMessageW(hwnd, WM_MOUSEMOVE, 0, pack_lparam(client_x, client_y))
    time.sleep(0.03)
    user32.PostMessageW(hwnd, WM_MOUSEWHEEL, pack_wheel_wparam(notches * WHEEL_DELTA), pack_lparam(sx, sy))
    time.sleep(0.08)


def post_key(hwnd: int, vk: int) -> None:
    user32.PostMessageW(hwnd, WM_KEYDOWN, vk, 0x00010001)
    time.sleep(0.04)
    user32.PostMessageW(hwnd, WM_KEYUP, vk, 0xC0010001)
    time.sleep(0.05)


def post_double_click_hold_drag(
    hwnd: int,
    x0: int,
    y0: int,
    x1: int,
    y1: int,
    hold_s: float = 0.20,
    steps: int = 8,
    release: bool = True,
    cancel_escape: bool = False,
) -> None:
    l0 = pack_lparam(x0, y0)
    user32.PostMessageW(hwnd, WM_MOUSEMOVE, 0, l0)
    time.sleep(0.03)
    user32.PostMessageW(hwnd, WM_LBUTTONDOWN, MK_LBUTTON, l0)
    time.sleep(0.04)
    user32.PostMessageW(hwnd, WM_LBUTTONUP, 0, l0)
    time.sleep(0.07)  # Inside 260 ms DOUBLE_CLICK_WINDOW_MS
    user32.PostMessageW(hwnd, WM_LBUTTONDOWN, MK_LBUTTON, l0)
    time.sleep(hold_s)  # Past 110 ms PICKUP_HOLD_MS
    for i in range(1, steps + 1):
        cx = round(x0 + (x1 - x0) * (i / steps))
        cy = round(y0 + (y1 - y0) * (i / steps))
        user32.PostMessageW(hwnd, WM_MOUSEMOVE, MK_LBUTTON, pack_lparam(cx, cy))
        time.sleep(0.04)
    if cancel_escape:
        post_key(hwnd, VK_ESCAPE)
    if release:
        user32.PostMessageW(hwnd, WM_LBUTTONUP, 0, pack_lparam(x1, y1))
        time.sleep(0.08)


def post_click_drag_pickup(
    hwnd: int,
    x0: int,
    y0: int,
    x1: int,
    y1: int,
    *,
    hold_s: float = 0.05,
    steps: int = 8,
    release: bool = True,
    cancel_escape: bool = False,
) -> None:
    """Click-and-drag pickup gesture: mouse down on sprite, drag >= 6px to lift, move to target, optionally Escape or release."""
    user32.PostMessageW(hwnd, WM_MOUSEMOVE, 0, pack_lparam(x0, y0))
    time.sleep(0.04)
    user32.PostMessageW(hwnd, WM_LBUTTONDOWN, MK_LBUTTON, pack_lparam(x0, y0))
    time.sleep(min(0.06, hold_s))
    for i in range(1, steps + 1):
        cx = round(x0 + (x1 - x0) * (i / steps))
        cy = round(y0 + (y1 - y0) * (i / steps))
        user32.PostMessageW(hwnd, WM_MOUSEMOVE, MK_LBUTTON, pack_lparam(cx, cy))
        time.sleep(0.045)
    if cancel_escape:
        time.sleep(0.14)
        post_key(hwnd, VK_ESCAPE)
        time.sleep(0.14)
    if release:
        user32.PostMessageW(hwnd, WM_LBUTTONUP, 0, pack_lparam(x1, y1))
        time.sleep(0.08)


def post_bg_drag(hwnd: int, x0: int, y0: int, x1: int, y1: int, steps: int = 6) -> None:
    user32.PostMessageW(hwnd, WM_MOUSEMOVE, 0, pack_lparam(x0, y0))
    time.sleep(0.03)
    user32.PostMessageW(hwnd, WM_LBUTTONDOWN, MK_LBUTTON, pack_lparam(x0, y0))
    time.sleep(0.05)
    for i in range(1, steps + 1):
        cx = round(x0 + (x1 - x0) * (i / steps))
        cy = round(y0 + (y1 - y0) * (i / steps))
        user32.PostMessageW(hwnd, WM_MOUSEMOVE, MK_LBUTTON, pack_lparam(cx, cy))
        time.sleep(0.04)
    user32.PostMessageW(hwnd, WM_LBUTTONUP, 0, pack_lparam(x1, y1))
    time.sleep(0.08)


def read_shared_safe(home: Path, retries: int = 18) -> dict:
    p = home / "shared.json"
    for _ in range(retries):
        try:
            return json.loads(p.read_text(encoding="utf-8"))
        except (PermissionError, json.JSONDecodeError, FileNotFoundError):
            time.sleep(0.03)
    return json.loads(p.read_text(encoding="utf-8"))


def dismiss_welcome(hwnd: int, env: dict[str, str], work_dir: Path) -> bool:
    for attempt in range(8):
        st = get_status(env)
        if "frame-welcome" not in st.get("overlays", []):
            return True
        if attempt == 0:
            post_key(hwnd, VK_ESCAPE)
            time.sleep(0.25)
            if "frame-welcome" not in get_status(env).get("overlays", []):
                return True
        p = work_dir / "_welcome.png"
        run_cli(["shot", str(p)], env)
        if not p.exists():
            time.sleep(0.35)
            continue
        im = Image.open(p).convert("RGB")
        sw, sh = im.size
        cw, ch = client_size(hwnd)
        # Locate the bright 'X' close glyph in the upper-right of the Welcome modal
        xs, ys = [], []
        for y in range(int(sh * 0.07), int(sh * 0.16)):
            for x in range(int(sw * 0.72), int(sw * 0.78)):
                r, g, b = im.getpixel((x, y))
                if r + g + b > 260:
                    xs.append(x)
                    ys.append(y)
        if xs and ys:
            cx_px = round(((min(xs) + max(xs)) / 2) * (cw / sw))
            cy_px = round(((min(ys) + max(ys)) / 2) * (ch / sh))
        else:
            cx_px = round(cw * 0.743)
            cy_px = round(ch * 0.105)
        post_click(hwnd, cx_px, cy_px)
        time.sleep(0.45)
    return "frame-welcome" not in get_status(env).get("overlays", [])


class IsolatedHerdrSession:
    """Manages an isolated disposable Herdr Desktop instance for native E2E testing."""

    def __init__(
        self,
        name: str,
        package_dir: Path,
        *,
        sidebar_px: int = 450,
        shared_seed: dict | None = None,
        remove_rel_files: list[str] | None = None,
        install_readonly_observer: bool = True,
    ):
        self.name = name
        self.package_dir = package_dir
        self.sidebar_px = sidebar_px
        self.shared_seed = shared_seed or {}
        self.remove_rel_files = remove_rel_files or []
        self.install_readonly_observer = install_readonly_observer
        self.root = Path(tempfile.gettempdir()) / f"pm-e2e-{name}-{os.getpid()}"
        self.home = self.root / "home"
        self.work = self.root / "workspace"
        self.env: dict[str, str] = {}
        self.proc: subprocess.Popen | None = None
        self.hwnd: int | None = None
        self.dpi_scale: float = 1.0

    def prepare(self) -> None:
        if self.root.exists():
            shutil.rmtree(self.root, ignore_errors=True)
        self.work.mkdir(parents=True, exist_ok=True)
        shutil.copytree(self.package_dir, self.home)
        for d in ("xdg_config", "xdg_data", "xdg_state"):
            (self.root / d).mkdir(parents=True, exist_ok=True)

        for rel in self.remove_rel_files:
            target = self.home / rel
            if target.exists():
                target.unlink()

        # Set predictable sidebar width in disposable layout copy
        lp_file = self.home / "layouts" / "pixel-mine.json"
        lay = json.loads(lp_file.read_text(encoding="utf-8"))

        def walk(n):
            if isinstance(n, dict):
                if n.get("id") == "sidebar":
                    n["size"] = {"px": self.sidebar_px}
                for c in n.get("children", []):
                    walk(c)

        walk(lay.get("root", lay))
        lp_file.write_text(json.dumps(lay, indent=2), encoding="utf-8")

        if self.install_readonly_observer:
            self._inject_readonly_observer()

        (self.home / "settings.json").write_text(
            json.dumps({"theme": "pixel-mine", "layout": "pixel-mine"}, indent=2),
            encoding="utf-8",
        )
        base_shared = {
            "pixel-mine.view.v1": "world",
            "pixel-mine.world-stage.v1": True,
            "pixel-mine.world-stage-camera.v1": "explore",
            "pixel-mine.world-stage-zoom.v1": 1.0,
            "pixel-mine.world-stage-debug.v1": False,
        }
        base_shared.update(self.shared_seed)
        (self.home / "shared.json").write_text(json.dumps(base_shared, indent=2), encoding="utf-8")

        env = os.environ.copy()
        env["HC_SOCKET"] = rf"\\.\pipe\pm-e2e-{self.name}-{os.getpid()}"
        env["HERDR_APP_HOME"] = str(self.home)
        env["XDG_CONFIG_HOME"] = str(self.root / "xdg_config")
        env["XDG_DATA_HOME"] = str(self.root / "xdg_data")
        env["XDG_STATE_HOME"] = str(self.root / "xdg_state")
        self.env = env

    def _inject_readonly_observer(self) -> None:
        """Read-only state telemetry tap (ONLY in disposable temp copy; never alters behavior)."""
        main_p = self.home / "mods" / "pixel-mine" / "main.js"
        txt = main_p.read_text(encoding="utf-8")
        anchor = "      this.worldVisibleCount = projected.filter(pos => pos.visible).length;"
        assert anchor in txt, "Observer anchor missing in main.js"
        obs_tap = """      this.worldVisibleCount = projected.filter(pos => pos.visible).length;
      try {
        setShared('qa.e2e.obs', {
          viewMode: this.viewMode,
          spaceId,
          cam: {
            mode: this.worldStage.mode,
            zoom: this.worldStage.zoom,
            followedKey: this.worldStage.followedKey,
            centerX: Math.round(this.worldStage.focusX),
            centerY: Math.round(this.worldStage.focusY),
            scale: this.worldStage.camera?.scale,
            offsetX: this.worldStage.camera?.offsetX,
            offsetY: this.worldStage.camera?.offsetY,
          },
          pickupPhase: this.worldPickup?.phase ?? null,
          heldKey: this.worldPickup?.held?.actorKey ?? null,
          ferry: this.worldFerry?.snapshot(now) ?? null,
          labelMode: normalizeWorldLabelMode(this.worldLabelMode ?? shared(WORLD_LABEL_MODE_KEY), DEFAULT_WORLD_LABEL_MODE),
          interactionsEnabled: readEffectPreference(interactionPreferenceKey, this.interactions.enabled),
          reducedMotion: !!this.animation?.reducedMotion,
          actors: projected.map(p => ({
            key: p.key, x: Math.round(p.x), y: Math.round(p.y), region: p.region,
            screenX: Math.round(p.screenX), screenY: Math.round(p.screenY),
            swimming: !!p.swimming, aboard: !!p.aboard, held: !!p.held,
            label: this.worldLabelLayout?.get(p.key) ?? null,
            pane: workers.get(p.key)?.pane,
            charId: workers.get(p.key)?.character?.id,
            displayName: workers.get(p.key)?.displayName,
            hasInteract: !!workers.get(p.key)?.interact,
            status: workers.get(p.key)?.agentStatus,
            prox: this.worldProximity?.sampleFor(p.key, now) ?? null,
            envSample: this.worldSwim?.environmentSampleFor(p.key, now) ?? null,
          })),
        });
      } catch {}"""
        txt = txt.replace(anchor, obs_tap, 1)
        mv_anchor = "          onStageMouseMove: (event, cx2) => {"
        txt = txt.replace(
            mv_anchor,
            mv_anchor + "\n            try { if (event?.bounds) setShared('qa.e2e.bounds', event.bounds); } catch {}",
            1,
        )
        main_p.write_text(txt, encoding="utf-8")

    def launch(self) -> None:
        self.proc = subprocess.Popen(["herdr-app"], env=self.env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        for _ in range(45):
            if run_cli(["ls"], self.env).returncode == 0:
                break
            time.sleep(0.3)
        time.sleep(1.2)
        self.hwnd = find_hwnd(self.proc.pid)
        assert self.hwnd, "Failed to locate isolated Herdr window HWND"
        self.dpi_scale = user32.GetDpiForWindow(self.hwnd) / 96.0
        user32.MoveWindow(
            self.hwnd,
            round(20 * self.dpi_scale),
            round(10 * self.dpi_scale),
            round(1220 * self.dpi_scale),
            round(700 * self.dpi_scale),
            True,
        )
        time.sleep(0.6)
        assert dismiss_welcome(self.hwnd, self.env, self.root), "Welcome overlay did not dismiss"
        run_cli(["do", "layout.switch", "--name", "pixel-mine"], self.env)
        time.sleep(0.5)

    def restart_window_keep_home(self) -> None:
        """Close and relaunch Herdr window while keeping the same isolated home/shared.json."""
        run_cli(["do", "window.close"], self.env)
        if self.proc:
            try:
                self.proc.wait(timeout=4)
            except Exception:
                self.proc.terminate()
        time.sleep(0.4)
        self.launch()

    def close(self, keep_temp: bool = False) -> None:
        try:
            run_cli(["do", "window.close"], self.env)
        except Exception:
            pass
        if self.proc:
            try:
                self.proc.wait(timeout=4)
            except Exception:
                self.proc.terminate()
        try:
            subprocess.run(["hc", "server", "stop"], env=self.env, capture_output=True, timeout=5)
        except Exception:
            pass
        if not keep_temp and self.root.exists():
            shutil.rmtree(self.root, ignore_errors=True)

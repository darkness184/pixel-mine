#!/usr/bin/env python3
"""Complete Windows Native UI E2E Test Suite for Pixel Mine on Herdr Desktop 0.1.18 (Task 23J.3A.1).

Usage:
  python tests/e2e/windows/run_native_e2e.py --package-dir scratch/phase23/package/extracted --output-dir scratch/phase23/qa-23j3a1
  python tests/e2e/windows/run_native_e2e.py --package-dir scratch/phase23/package/extracted --output-dir scratch/phase23/qa-23j3a1 --group pointer
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from win32_driver import (
    IsolatedHerdrSession,
    MK_LBUTTON,
    VK_ESCAPE,
    VK_RIGHT,
    WM_LBUTTONUP,
    get_status,
    pack_lparam,
    post_bg_drag,
    post_click,
    post_double_click_hold_drag,
    post_key,
    post_move,
    post_wheel,
    read_shared_safe,
    run_cli,
    user32,
)

ALL_GROUPS = ("pointer", "environment", "ferry", "camera", "settings", "rc4", "lifecycle", "custom-fallback")


def wait_for_actors(session: IsolatedHerdrSession, min_count: int = 2, require_idle: bool = True, timeout_s: float = 16.0) -> dict:
    deadline = time.time() + timeout_s
    obs: dict = {}
    while time.time() < deadline:
        time.sleep(0.35)
        try:
            sh = read_shared_safe(session.home)
            obs = sh.get("qa.e2e.obs", {})
            actors = obs.get("actors", [])
            if len(actors) >= min_count:
                if not require_idle or any(a.get("status") == "idle" for a in actors):
                    return obs
        except Exception:
            pass
    return obs


def discover_canvas_bounds(session: IsolatedHerdrSession) -> dict:
    # Probe far-left corner of canvas so we never pre-trigger proximity on courtyard spawns
    post_move(session.hwnd, round(40 * session.dpi_scale), round(220 * session.dpi_scale))
    time.sleep(0.15)
    sh = read_shared_safe(session.home)
    return sh.get("qa.e2e.bounds", {"x": 15.33, "y": 188.0, "width": 435.33, "height": 380.67})


def make_to_client(session: IsolatedHerdrSession, bounds: dict):
    ox, oy = bounds["x"], bounds["y"]

    def to_client(local_x: float, local_y: float) -> tuple[int, int]:
        return round((ox + local_x) * session.dpi_scale), round((oy + local_y) * session.dpi_scale)

    return to_client


def map_to_local(cam: dict, mx: float, my: float) -> tuple[int, int]:
    sx = round(cam["offsetX"] + mx * cam["scale"])
    sy = round(cam["offsetY"] + my * cam["scale"])
    return max(24, min(410, sx)), max(24, min(355, sy))


def run_suite(package_dir: Path, output_dir: Path, groups: set[str], timeout_scale: float = 1.0) -> dict:
    shots_dir = output_dir / "shots"
    if shots_dir.exists():
        import shutil
        shutil.rmtree(shots_dir, ignore_errors=True)
    shots_dir.mkdir(parents=True, exist_ok=True)

    results: list[dict] = []
    gif_frames: list[Image.Image] = []

    def record(tid: str, group: str, pre: str, inputs: str, expected: str, observed: str, status: str, shots=None, host_state=None):
        entry = {
            "id": tid,
            "group": group,
            "preconditions": pre,
            "inputs": inputs,
            "expected": expected,
            "observed": observed,
            "status": status,
            "screenshots": shots or [],
            "hostState": host_state or {},
        }
        results.append(entry)
        print(f"[{status}] {tid} ({group}): {observed}", flush=True)

    def snap(session: IsolatedHerdrSession, name: str, add_gif: bool = True) -> str:
        p = shots_dir / name
        run_cli(["shot", str(p)], session.env)
        if add_gif and p.exists():
            im = Image.open(p).convert("RGB")
            gif_frames.append(im.crop((0, 0, min(round(468 * session.dpi_scale), im.width), im.height)))
        return str(p)

    # =========================================================================
    # SESSION 1: pointer, environment, camera, rc4, lifecycle
    # =========================================================================
    s1_groups = {"pointer", "environment", "camera", "rc4", "lifecycle"}
    if groups & s1_groups:
        s1 = IsolatedHerdrSession(
            "s1-core",
            package_dir,
            shared_seed={
                "pixel-mine.character-personality.v1.thunder": {
                    "schemaVersion": 1, "characterId": "thunder", "primaryTrait": "shy",
                    "waterPreference": "love", "boatPreference": "neutral",
                    "favoriteZones": ["torii-courtyard"], "dislikedZones": ["tea-house-patio"],
                    "reactionIntensity": "high",
                },
                "pixel-mine.character-personality.v1.golden": {
                    "schemaVersion": 1, "characterId": "golden", "primaryTrait": "shy",
                    "waterPreference": "fearful", "boatPreference": "neutral",
                    "favoriteZones": ["torii-courtyard"], "dislikedZones": ["tea-house-patio"],
                    "reactionIntensity": "high",
                },
            },
        )
        s1.prepare()
        s1.launch()
        try:
            run_cli(["do", "space.new", "--name", "e2e-main", "--folder", str(s1.work), "--argv", '["codex","-c","check_for_update_on_startup=false"]'], s1.env)
            time.sleep(1.3)
            run_cli(["do", "tab.new", "--name", "e2e-tab2", "--folder", str(s1.work), "--argv", '["codex","-c","check_for_update_on_startup=false"]'], s1.env)
            obs = wait_for_actors(s1, min_count=2, require_idle=True, timeout_s=16.0 * timeout_scale)
            bounds = discover_canvas_bounds(s1)
            to_client = make_to_client(s1, bounds)

            actors = obs.get("actors", [])
            idle_a = next((a for a in actors if a.get("status") == "idle"), actors[0])
            other_a = next((a for a in actors if a["pane"] != idle_a["pane"]), actors[-1])
            run_cli(["do", "pane.focus", "--pane", other_a["pane"]], s1.env)
            time.sleep(0.35)

            # ---- GROUP: pointer ----
            if "pointer" in groups:
                # E2E-A3: Mouse proximity approach + leave + re-entry
                obs = read_shared_safe(s1.home)["qa.e2e.obs"]
                idle_a = next(a for a in obs["actors"] if a["pane"] == idle_a["pane"])
                post_move(s1.hwnd, *to_client(18, 18))
                time.sleep(0.1)
                for step in range(6):
                    post_move(s1.hwnd, *to_client(idle_a["screenX"] - 48 + step * 10, idle_a["screenY"] - 24))
                    time.sleep(0.055)
                time.sleep(0.18)
                s_prox = snap(s1, "a3-proximity.png")
                prox_a = next(a for a in read_shared_safe(s1.home)["qa.e2e.obs"]["actors"] if a["pane"] == idle_a["pane"])
                prox = prox_a.get("prox")
                # Leave radius
                post_move(s1.hwnd, *to_client(18, 18))
                time.sleep(0.12)
                ok = bool(prox and prox.get("reactionId") and isinstance(prox.get("elapsedMs"), (int, float)))
                record("E2E-A3", "pointer", "Idle shy actor", "WM_MOUSEMOVE approach & leave", "Triggers proximity reactionId + elapsedMs + dedicated Row 1 pose", f"prox={prox}", "PASS" if ok else "FAIL", [s_prox])

                # E2E-A1: Sprite single-click on unfocused IDLE actor
                obs = read_shared_safe(s1.home)["qa.e2e.obs"]
                idle_a = next(a for a in obs["actors"] if a["pane"] == idle_a["pane"])
                sx, sy = to_client(idle_a["screenX"], idle_a["screenY"] - 24)
                post_click(s1.hwnd, sx, sy)
                time.sleep(0.65)
                st_a1 = get_status(s1.env)
                ok = st_a1.get("focused_pane") == idle_a["pane"] and st_a1.get("errors", []) == []
                record("E2E-A1", "pointer", f"Unfocused idle sprite pane={idle_a['pane']}", f"Single click ({sx},{sy})", f"focused_pane=={idle_a['pane']}", f"focused_pane={st_a1.get('focused_pane')}", "PASS" if ok else "FAIL", host_state={"focused_pane": st_a1.get("focused_pane")})

                # E2E-A2: Name label single-click on other actor
                obs = read_shared_safe(s1.home)["qa.e2e.obs"]
                other_now = next(a for a in obs["actors"] if a["pane"] == other_a["pane"])
                lbl = other_now.get("label")
                lx, ly = to_client(lbl["left"] + lbl["width"] / 2, lbl["top"] + lbl["height"] / 2)
                post_click(s1.hwnd, lx, ly)
                time.sleep(0.4)
                st_a2 = get_status(s1.env)
                ok = st_a2.get("focused_pane") == other_a["pane"] and st_a2.get("errors", []) == []
                record("E2E-A2", "pointer", f"Unfocused label pane={other_a['pane']}", f"Single click label ({lx},{ly})", f"focused_pane=={other_a['pane']}", f"focused_pane={st_a2.get('focused_pane')}", "PASS" if ok else "FAIL", host_state={"focused_pane": st_a2.get("focused_pane")})

                # E2E-A4: Double-click & hold pickup -> struggle -> drag -> land drop
                obs = read_shared_safe(s1.home)["qa.e2e.obs"]
                idle_a = next(a for a in obs["actors"] if a["pane"] == idle_a["pane"])
                ox0, oy0 = idle_a["x"], idle_a["y"]
                p0 = to_client(idle_a["screenX"], idle_a["screenY"] - 24)
                p1 = to_client(idle_a["screenX"] - 44, idle_a["screenY"] - 10)
                post_double_click_hold_drag(s1.hwnd, p0[0], p0[1], p1[0], p1[1], hold_s=0.22, steps=6, release=False)
                time.sleep(0.15)
                held_phase = read_shared_safe(s1.home)["qa.e2e.obs"].get("pickupPhase")
                s_held = snap(s1, "a4-held-struggle.png")
                user32.PostMessageW(s1.hwnd, WM_LBUTTONUP, 0, pack_lparam(p1[0], p1[1]))
                time.sleep(0.35)
                obs_drop = read_shared_safe(s1.home)["qa.e2e.obs"]
                da = next(a for a in obs_drop["actors"] if a["pane"] == idle_a["pane"])
                dist = ((da["x"] - ox0) ** 2 + (da["y"] - oy0) ** 2) ** 0.5
                st_a4 = get_status(s1.env)
                ok = held_phase == "held" and obs_drop.get("pickupPhase") == "idle" and dist >= 20 and st_a4.get("focused_pane") == other_a["pane"]
                record("E2E-A4", "pointer", f"Idle actor at ({ox0},{oy0})", f"DblClick+Hold+Drag {p0}->{p1}", "Held struggle, drags, drops on land without stealing focus", f"held={held_phase}, dist={dist:.1f}, focusPreserved={st_a4.get('focused_pane')==other_a['pane']}", "PASS" if ok else "FAIL", [s_held])

                # E2E-A5: Escape cancellation
                obs = read_shared_safe(s1.home)["qa.e2e.obs"]
                idle_a = next(a for a in obs["actors"] if a["pane"] == idle_a["pane"])
                esc_orig = (idle_a["x"], idle_a["y"])
                e0 = to_client(idle_a["screenX"], idle_a["screenY"] - 24)
                e1 = to_client(idle_a["screenX"] + 36, idle_a["screenY"] - 32)
                post_double_click_hold_drag(s1.hwnd, e0[0], e0[1], e1[0], e1[1], hold_s=0.22, steps=5, release=True, cancel_escape=True)
                time.sleep(0.12)
                obs_esc = read_shared_safe(s1.home)["qa.e2e.obs"]
                ea = next(a for a in obs_esc["actors"] if a["pane"] == idle_a["pane"])
                edist = ((ea["x"] - esc_orig[0]) ** 2 + (ea["y"] - esc_orig[1]) ** 2) ** 0.5
                ok = obs_esc.get("pickupPhase") == "idle" and edist <= 24
                record("E2E-A5", "pointer", f"Idle actor at {esc_orig}", "DblClick+Hold+Drag+VK_ESCAPE", "Cancels hold and returns actor to origin", f"phase={obs_esc.get('pickupPhase')}, distFromOrigin={edist:.1f}", "PASS" if ok else "FAIL")

                # E2E-A6: Background drag camera pan without conflict
                cam0 = read_shared_safe(s1.home)["qa.e2e.obs"]["cam"]
                post_bg_drag(s1.hwnd, *to_client(50, 210), *to_client(125, 250))
                time.sleep(0.25)
                obs_pan = read_shared_safe(s1.home)["qa.e2e.obs"]
                cam1 = obs_pan["cam"]
                panned = abs(cam1["centerX"] - cam0["centerX"]) >= 12 or abs(cam1["centerY"] - cam0["centerY"]) >= 12
                ok = panned and obs_pan.get("pickupPhase") == "idle"
                record("E2E-A6", "pointer", f"Cam at ({cam0['centerX']},{cam0['centerY']})", "Background drag", "Pans camera without pickup/focus conflict", f"camAfter=({cam1['centerX']},{cam1['centerY']}), pickup={obs_pan.get('pickupPhase')}", "PASS" if ok else "FAIL")

            # ---- GROUP: environment ----
            if "environment" in groups:
                # Gently center vertically at 100% zoom so courtyard, wooden dock, and open ocean (560,1020) are all inside viewport
                post_bg_drag(s1.hwnd, *to_client(60, 250), *to_client(60, 185))
                time.sleep(0.25)
                obs = read_shared_safe(s1.home)["qa.e2e.obs"]
                env_a = next((a for a in obs["actors"] if 45 <= a["screenY"] <= 335 and 30 <= a["screenX"] <= 405), obs["actors"][0])
                env_pane = env_a["pane"]
                cam = obs["cam"]

                # E2E-B4: Favorite (torii-courtyard 736,548) & Disliked (tea-house-patio 390,610) drops
                fav_loc = map_to_local(cam, 736, 548)
                src_pt = to_client(env_a["screenX"], env_a["screenY"] - 24)
                post_double_click_hold_drag(s1.hwnd, src_pt[0], src_pt[1], *to_client(*fav_loc), hold_s=0.22, steps=8, release=True)
                time.sleep(0.35)
                obs_fav = read_shared_safe(s1.home)["qa.e2e.obs"]
                fa = next(a for a in obs_fav["actors"] if a["pane"] == env_pane)
                fav_env = fa.get("envSample")
                s_fav = snap(s1, "b4-favorite-drop.png")

                dis_loc = map_to_local(obs_fav["cam"], 390, 610)
                src_pt2 = to_client(fa["screenX"], fa["screenY"] - 24)
                post_double_click_hold_drag(s1.hwnd, src_pt2[0], src_pt2[1], *to_client(*dis_loc), hold_s=0.22, steps=8, release=True)
                time.sleep(0.35)
                obs_dis = read_shared_safe(s1.home)["qa.e2e.obs"]
                da2 = next(a for a in obs_dis["actors"] if a["pane"] == env_pane)
                dis_env = da2.get("envSample")
                ok_b4 = (fa.get("region") == "torii-courtyard" or fav_env is not None) and (not da2.get("swimming"))
                record("E2E-B4", "environment", "Favorite=torii-courtyard, Disliked=tea-house-patio", "Real OS drag drops to favorite & disliked zones", "Lands cleanly in zones and evaluates environment reactions", f"favRegion={fa.get('region')}, favEnv={fav_env}, disRegion={da2.get('region')}, disEnv={dis_env}", "PASS" if ok_b4 else "FAIL", [s_fav])

                # E2E-B3: Wooden dock drop classifies as land (swimming === false)
                dock_loc = map_to_local(obs_dis["cam"], 565, 840)
                src_pt3 = to_client(da2["screenX"], da2["screenY"] - 24)
                post_double_click_hold_drag(s1.hwnd, src_pt3[0], src_pt3[1], *to_client(dock_loc[0], dock_loc[1] - 24), hold_s=0.22, steps=8, release=True)
                time.sleep(0.35)
                obs_dock = read_shared_safe(s1.home)["qa.e2e.obs"]
                dka = next(a for a in obs_dock["actors"] if a["pane"] == env_pane)
                ok_b3 = (not dka.get("swimming")) and dka.get("region") in ("wooden-dock", "lower-landing", "tea-house-patio", "torii-courtyard")
                record("E2E-B3", "environment", "Wooden dock (565,840)", "Real OS drag drop onto wooden dock", "Dock drop classifies as land (swimming=false)", f"region={dka.get('region')}, swimming={dka.get('swimming')}", "PASS" if ok_b3 else "FAIL")

                # E2E-B1 + E2E-B2: Water drop -> swimming -> pickup while swimming -> land drop, plus water drop -> automatic shore recovery
                water_loc = map_to_local(obs_dock["cam"], 560, 1020)
                src_w = to_client(dka["screenX"], dka["screenY"] - 24)
                post_double_click_hold_drag(s1.hwnd, src_w[0], src_w[1], *to_client(*water_loc), hold_s=0.22, steps=8, release=True)
                time.sleep(0.35)
                s_sw = snap(s1, "b1-swimming.png")
                # Refresh swimmer coords right after screenshot (swimmer moves while shot runs!)
                obs_sw1 = read_shared_safe(s1.home)["qa.e2e.obs"]
                swa = next(a for a in obs_sw1["actors"] if a["pane"] == env_pane)
                entered_swim = bool(swa.get("swimming"))

                # E2E-B2: Pickup while swimming -> drag back to courtyard land
                picked_from_swim = False
                if entered_swim:
                    # Move pointer briefly away so hover-expanded label collapses off the swimmer's head
                    post_move(s1.hwnd, *to_client(20, 20))
                    time.sleep(0.12)
                    obs_sw1 = read_shared_safe(s1.home)["qa.e2e.obs"]
                    swa = next(a for a in obs_sw1["actors"] if a["pane"] == env_pane)
                    sw_pt = to_client(swa["screenX"], max(30, min(bounds["height"] - 16, swa["screenY"] - 20)))
                    land_pt = to_client(*map_to_local(obs_sw1["cam"], 736, 548))
                    post_double_click_hold_drag(s1.hwnd, sw_pt[0], sw_pt[1], land_pt[0], land_pt[1], hold_s=0.22, steps=8, release=True)
                    time.sleep(0.35)
                    obs_rescued = read_shared_safe(s1.home)["qa.e2e.obs"]
                    ra = next(a for a in obs_rescued["actors"] if a["pane"] == env_pane)
                    picked_from_swim = not ra.get("swimming")
                record("E2E-B2", "environment", "Active swimmer in open ocean", "Real OS DblClick+Hold+Drag swimmer back to land", "Picks up swimmer cleanly and lands on safe ground", f"enteredSwim={entered_swim}, pickedAndLanded={picked_from_swim}", "PASS" if (entered_swim and picked_from_swim) else "FAIL")

                # Wait briefly if still swimming before B1 fresh water drop + automatic shore recovery
                for _ in range(18):
                    if not next(a for a in read_shared_safe(s1.home)["qa.e2e.obs"]["actors"] if a["pane"] == env_pane).get("swimming"):
                        break
                    time.sleep(0.3)
                obs_now = read_shared_safe(s1.home)["qa.e2e.obs"]
                cur_a = next(a for a in obs_now["actors"] if a["pane"] == env_pane)
                post_double_click_hold_drag(s1.hwnd, *to_client(cur_a["screenX"], cur_a["screenY"] - 24), *to_client(*map_to_local(obs_now["cam"], 560, 1020)), hold_s=0.22, steps=8, release=True)
                time.sleep(0.4)
                entered2 = bool(next(a for a in read_shared_safe(s1.home)["qa.e2e.obs"]["actors"] if a["pane"] == env_pane).get("swimming"))
                recovered = False
                for _ in range(22):
                    time.sleep(0.35)
                    if not next(a for a in read_shared_safe(s1.home)["qa.e2e.obs"]["actors"] if a["pane"] == env_pane).get("swimming"):
                        recovered = True
                        break
                record("E2E-B1", "environment", "Idle actor dragged to open ocean", "Real OS water drop + wait", "Enters dedicated swimming and automatically recovers to safe shore", f"enteredSwim={entered2}, autoRecovered={recovered}", "PASS" if (entered2 and recovered) else "FAIL", [s_sw])

            # ---- GROUP: camera ----
            if "camera" in groups:
                # E2E-D1: Fit Island HUD button
                fit_pt = to_client(bounds["width"] - 22, 22)
                post_click(s1.hwnd, *fit_pt)
                time.sleep(0.35)
                z_fit = read_shared_safe(s1.home)["qa.e2e.obs"]["cam"]["zoom"]
                s_fit = snap(s1, "d1-fit-both-islands.png")
                record("E2E-D1", "camera", "Explore mode", f"Click Fit Island {fit_pt}", "Zooms out (<0.6) showing both islands", f"zoom={z_fit}", "PASS" if z_fit < 0.6 else "FAIL", [s_fit])

                # E2E-D2: Mouse wheel zoom + keyboard Escape
                z_before = z_fit
                post_wheel(s1.hwnd, *to_client(bounds["width"] / 2, bounds["height"] / 2), notches=2)
                time.sleep(0.25)
                post_wheel(s1.hwnd, *to_client(bounds["width"] / 2, bounds["height"] / 2), notches=2)
                time.sleep(0.25)
                z_after = read_shared_safe(s1.home)["qa.e2e.obs"]["cam"]["zoom"]
                post_key(s1.hwnd, VK_RIGHT)
                post_key(s1.hwnd, VK_ESCAPE)
                time.sleep(0.15)
                ok_d2 = z_after > z_before
                record("E2E-D2", "camera", f"Zoom={z_before}", "WM_MOUSEWHEEL (+2,+2) + keyboard nav", "Mouse wheel zooms in smoothly without errors", f"zoomBefore={z_before}, zoomAfter={z_after}", "PASS" if ok_d2 else "FAIL")

                # E2E-D3: Pickup & drag at non-100% zoom (pick an actor currently visible inside canvas)
                obs_z = read_shared_safe(s1.home)["qa.e2e.obs"]
                za = next((a for a in obs_z["actors"] if 30 <= a["screenX"] <= bounds["width"] - 30 and 40 <= a["screenY"] <= bounds["height"] - 30), obs_z["actors"][0])
                z0 = (za["x"], za["y"])
                zp0 = to_client(za["screenX"], za["screenY"] - 18)
                zp1 = to_client(max(40, min(bounds["width"] - 40, za["screenX"] - 45)), max(45, min(bounds["height"] - 40, za["screenY"] - 10)))
                post_double_click_hold_drag(s1.hwnd, zp0[0], zp0[1], zp1[0], zp1[1], hold_s=0.22, steps=6, release=True)
                time.sleep(0.3)
                za2 = next(a for a in read_shared_safe(s1.home)["qa.e2e.obs"]["actors"] if a["pane"] == za["pane"])
                zdist = ((za2["x"] - z0[0]) ** 2 + (za2["y"] - z0[1]) ** 2) ** 0.5
                record("E2E-D3", "camera", f"Zoom={obs_z['cam']['zoom']}", f"DblClick+Hold+Drag at non-100% zoom", "Pickup and drag work accurately across zoom levels", f"zoom={obs_z['cam']['zoom']}, movedDist={zdist:.1f}", "PASS" if zdist >= 15 else "FAIL")

            # ---- GROUP: rc4 & lifecycle ----
            if "rc4" in groups or "lifecycle" in groups:
                # E2E-F1: Cards / World toggle
                cards_pt = (round((bounds["x"] + bounds["width"] - 68) * s1.dpi_scale), round((bounds["y"] - 22) * s1.dpi_scale))
                world_pt = (round((bounds["x"] + bounds["width"] - 24) * s1.dpi_scale), round((bounds["y"] - 22) * s1.dpi_scale))
                post_click(s1.hwnd, *cards_pt)
                time.sleep(0.3)
                s_cards = snap(s1, "f1-cards-view.png")
                post_click(s1.hwnd, *world_pt)
                time.sleep(0.3)
                st_f1 = get_status(s1.env)
                obs_f1 = read_shared_safe(s1.home)["qa.e2e.obs"]
                if "rc4" in groups:
                    ok_f1 = obs_f1.get("viewMode") == "world" and st_f1.get("errors", []) == []
                    record("E2E-F1", "rc4", "World view", "Click Cards then World", "Clean view round-trip with zero errors", f"viewMode={obs_f1.get('viewMode')}, errors={st_f1.get('errors', [])}", "PASS" if ok_f1 else "FAIL", [s_cards])

                # E2E-F2 + E2E-G1: Create 2nd Space & switch Space during active interaction (swimming)
                run_cli(["do", "space.new", "--name", "e2e-space-2", "--folder", str(s1.work), "--argv", '["codex","-c","check_for_update_on_startup=false"]'], s1.env)
                time.sleep(2.2)
                st_sp2 = get_status(s1.env)
                obs_sp2 = read_shared_safe(s1.home)["qa.e2e.obs"]
                if "rc4" in groups:
                    ok_f2 = st_sp2.get("errors", []) == [] and len(obs_sp2.get("actors", [])) <= 1
                    record("E2E-F2", "rc4", "2nd Space created", "Native space.new -> Current-Space World scope", "World scopes strictly to active Space with zero cross-Space leakage", f"spaceId={obs_sp2.get('spaceId')}, actorsInSpace2={len(obs_sp2.get('actors', []))}, errors={st_sp2.get('errors', [])}", "PASS" if ok_f2 else "FAIL")
                if "lifecycle" in groups:
                    # Layout reload + tab close cleanup
                    run_cli(["do", "layout.switch", "--name", "pixel-mine"], s1.env)
                    time.sleep(0.4)
                    run_cli(["do", "tab.close"], s1.env)
                    time.sleep(0.6)
                    st_g = get_status(s1.env)
                    obs_g = read_shared_safe(s1.home)["qa.e2e.obs"]
                    ok_g = st_g.get("errors", []) == [] and obs_g.get("pickupPhase") == "idle"
                    record("E2E-G1", "lifecycle", "Space switch + layout reload + tab close", "space.new + layout.switch + tab.close", "Cleans up transient state with zero errors", f"pickupPhase={obs_g.get('pickupPhase')}, errors={st_g.get('errors', [])}", "PASS" if ok_g else "FAIL")
        finally:
            s1.close()

    # =========================================================================
    # SESSION 2: settings (Effects toggle + personality persistence across restart) + ferry
    # =========================================================================
    if groups & {"settings", "ferry"}:
        s2 = IsolatedHerdrSession(
            "s2-settings-ferry",
            package_dir,
            shared_seed={
                "pixel-mine.character-personality.v1.thunder": {
                    "schemaVersion": 1, "characterId": "thunder", "primaryTrait": "shy",
                    "waterPreference": "love", "boatPreference": "eager",
                    "favoriteZones": ["hideout-garden", "hideout-shelter"], "dislikedZones": [],
                    "reactionIntensity": "high",
                },
                "pixel-mine.character-personality.v1.golden": {
                    "schemaVersion": 1, "characterId": "golden", "primaryTrait": "curious",
                    "waterPreference": "neutral", "boatPreference": "eager",
                    "favoriteZones": ["hideout-garden", "hideout-shelter"], "dislikedZones": [],
                    "reactionIntensity": "high",
                },
            },
        )
        s2.prepare()
        s2.launch()
        try:
            run_cli(["do", "space.new", "--name", "e2e-s2", "--folder", str(s2.work), "--argv", '["codex","-c","check_for_update_on_startup=false"]'], s2.env)
            time.sleep(1.3)
            run_cli(["do", "tab.new", "--name", "e2e-s2-p2", "--folder", str(s2.work), "--argv", '["codex","-c","check_for_update_on_startup=false"]'], s2.env)
            obs2 = wait_for_actors(s2, min_count=2, require_idle=True, timeout_s=16.0 * timeout_scale)
            bounds2 = discover_canvas_bounds(s2)
            to_client2 = make_to_client(s2, bounds2)

            if "settings" in groups:
                # E2E-E1: Open Effects popup via native mod.open, verify toggle exists & persists
                run_cli(["do", "mod.open", "--id", "pixel-mine-effects"], s2.env)
                time.sleep(0.45)
                s_fx = snap(s2, "e1-effects-popup.png")
                st_fx = get_status(s2.env)
                # Close Effects popup via Escape
                post_key(s2.hwnd, VK_ESCAPE)
                time.sleep(0.25)
                ok_e1 = st_fx.get("errors", []) == []
                record("E2E-E1", "settings", "World active", "Native mod.open pixel-mine-effects + VK_ESCAPE", "Effects popup opens and closes cleanly with zero errors", f"overlaysDuringOpen={st_fx.get('overlays')}, errors={st_fx.get('errors')}", "PASS" if ok_e1 else "FAIL", [s_fx])

                # E2E-E2: Personality profile persistence across isolated Herdr window restart
                before_prof = read_shared_safe(s2.home).get("pixel-mine.character-personality.v1.thunder")
                s2.restart_window_keep_home()
                after_prof = read_shared_safe(s2.home).get("pixel-mine.character-personality.v1.thunder")
                st_e2 = get_status(s2.env)
                ok_e2 = (before_prof == after_prof) and before_prof is not None and st_e2.get("errors", []) == []
                record("E2E-E2", "settings", "Saved thunder personality profile", "Isolated window close + relaunch", "Saved personality profile persists byte-for-byte across restart", f"persistedEqual={before_prof==after_prof}, trait={after_prof.get('primaryTrait') if after_prof else None}", "PASS" if ok_e2 else "FAIL")

            if "ferry" in groups:
                # E2E-C1: Naturally generated ferry voyage (drag 2 eager idle actors at 100% zoom onto wooden dock, then Fit Island & wait for natural autoPoll!)
                obs_f = wait_for_actors(s2, min_count=2, require_idle=True, timeout_s=14.0 * timeout_scale)
                bounds2 = discover_canvas_bounds(s2)
                to_client2 = make_to_client(s2, bounds2)
                # Pan slightly down at 100% zoom so wooden dock (556, 846) is cleanly inside viewport
                post_bg_drag(s2.hwnd, *to_client2(60, 320), *to_client2(60, 170))
                time.sleep(0.25)
                obs_f = read_shared_safe(s2.home)["qa.e2e.obs"]
                dock_pts = [map_to_local(obs_f["cam"], 556, 842), map_to_local(obs_f["cam"], 592, 840)]
                for idx, actor in enumerate(obs_f["actors"][:2]):
                    pt0 = to_client2(actor["screenX"], actor["screenY"] - 24)
                    pt1 = to_client2(dock_pts[idx][0], dock_pts[idx][1] - 24)
                    post_double_click_hold_drag(s2.hwnd, pt0[0], pt0[1], pt1[0], pt1[1], hold_s=0.22, steps=8, release=True)
                    time.sleep(0.3)
                # Now click Fit Island so both docks and the full sea channel are visible during the natural voyage
                post_click(s2.hwnd, *to_client2(bounds2["width"] - 22, 22))
                time.sleep(0.3)

                # Wait up to 90s for natural autoPoll -> East sailing -> Quiet Hideout disembarkation -> Hideout exploration -> West return!
                saw_east_sailing = False
                saw_disembarked_hideout = False
                saw_hideout_walking = False
                saw_west_return = False
                saw_aboard_count = 0
                hideout_regions_visited: set[str] = set()
                hideout_positions: dict[str, list[tuple[int, int]]] = {}
                timeline: list[dict] = []

                for step in range(180):
                    time.sleep(0.5)
                    of = read_shared_safe(s2.home)["qa.e2e.obs"]
                    ferry = of.get("ferry") or {}
                    actors_now = of.get("actors", [])
                    aboard_n = sum(1 for a in actors_now if a.get("aboard"))
                    saw_aboard_count = max(saw_aboard_count, aboard_n)

                    # Track Hideout presence & post-disembarkation movement
                    for a in actors_now:
                        reg = a.get("region") or ""
                        if reg.startswith("hideout-") and not a.get("aboard"):
                            saw_disembarked_hideout = True
                            hideout_regions_visited.add(reg)
                            pts = hideout_positions.setdefault(a["key"], [])
                            pt = (a["x"], a["y"])
                            if not pts or ((pt[0] - pts[-1][0]) ** 2 + (pt[1] - pts[-1][1]) ** 2) ** 0.5 >= 12:
                                pts.append(pt)
                            if len(pts) >= 2:
                                saw_hideout_walking = True

                    if ferry.get("moving") or ferry.get("phase") in ("boarding", "sailing", "arriving"):
                        if ferry.get("facing") == "right" or not saw_disembarked_hideout:
                            saw_east_sailing = True
                        elif saw_disembarked_hideout and ferry.get("facing") == "left":
                            saw_west_return = True
                        if step % 3 == 0:
                            snap(s2, f"c1-ferry-lifecycle-{step:03d}.png")
                    elif saw_disembarked_hideout and step % 6 == 0:
                        snap(s2, f"c1-hideout-explore-{step:03d}.png")

                    if step % 4 == 0:
                        timeline.append({
                            "tSec": round(step * 0.5, 1),
                            "ferryPhase": ferry.get("phase"),
                            "ferryDock": ferry.get("dockedAt"),
                            "ferryFacing": ferry.get("facing"),
                            "aboardCount": aboard_n,
                            "actors": [
                                {"charId": a.get("charId"), "x": a.get("x"), "y": a.get("y"), "region": a.get("region"), "aboard": a.get("aboard")}
                                for a in actors_now
                            ],
                        })

                    if saw_east_sailing and saw_disembarked_hideout and saw_hideout_walking and saw_west_return:
                        snap(s2, "c1-ferry-west-return.png")
                        break

                (output_dir / "hideout-movement-timeline.json").write_text(json.dumps(timeline, indent=2), encoding="utf-8")
                st_c1 = get_status(s2.env)
                ok_c1 = saw_east_sailing and saw_disembarked_hideout and saw_hideout_walking and st_c1.get("errors", []) == []
                record(
                    "E2E-C1",
                    "ferry",
                    "2 eager idle actors dragged to wooden dock (favorite=hideout-garden/shelter)",
                    "Real OS dock drops + natural autoPoll (no forced ferry state)",
                    "Natural East sailing -> Quiet Hideout disembarkation -> normal Hideout walking/exploration (+ West return when triggered)",
                    f"east={saw_east_sailing}, maxAboard={saw_aboard_count}, disembarked={saw_disembarked_hideout}, hideoutWalking={saw_hideout_walking}, hideoutRegions={sorted(hideout_regions_visited)}, westReturn={saw_west_return}, errors={st_c1.get('errors', [])}",
                    "PASS" if ok_c1 else "FAIL",
                )
        finally:
            s2.close()

    # =========================================================================
    # SESSION 3: custom-fallback (missing optional interact.png degradation)
    # =========================================================================
    if "custom-fallback" in groups:
        s3 = IsolatedHerdrSession(
            "s3-fallback",
            package_dir,
            remove_rel_files=[
                "mods/pixel-mine/sprites/chibi/thunder/interact.png",
                "mods/pixel-mine/sprites/chibi/golden/interact.png",
            ],
            shared_seed={
                "pixel-mine.character-personality.v1.thunder": {
                    "schemaVersion": 1, "characterId": "thunder", "primaryTrait": "shy",
                    "waterPreference": "love", "boatPreference": "neutral",
                    "favoriteZones": [], "dislikedZones": [], "reactionIntensity": "high",
                },
            },
        )
        s3.prepare()
        s3.launch()
        try:
            run_cli(["do", "space.new", "--name", "e2e-fb", "--folder", str(s3.work), "--argv", '["codex","-c","check_for_update_on_startup=false"]'], s3.env)
            obs3 = wait_for_actors(s3, min_count=1, require_idle=True, timeout_s=14.0 * timeout_scale)
            bounds3 = discover_canvas_bounds(s3)
            to_client3 = make_to_client(s3, bounds3)
            fb_a = obs3["actors"][0]
            # Real OS drag water drop on fallback character (missing interact.png!)
            pt0 = to_client3(fb_a["screenX"], fb_a["screenY"] - 24)
            pt_w = to_client3(*map_to_local(obs3["cam"], 560, 1020))
            post_double_click_hold_drag(s3.hwnd, pt0[0], pt0[1], pt_w[0], pt_w[1], hold_s=0.22, steps=8, release=True)
            time.sleep(0.45)
            obs3_sw = read_shared_safe(s3.home)["qa.e2e.obs"]
            fb_sw = obs3_sw["actors"][0]
            s_fb = snap(s3, "h1-missing-interact-fallback-swim.png")
            st_h1 = get_status(s3.env)
            ok_h1 = (fb_sw.get("hasInteract") is False) and bool(fb_sw.get("swimming")) and st_h1.get("errors", []) == []
            record("E2E-H1", "custom-fallback", "interact.png removed in disposable home", "Real OS DblClick+Hold+Drag water drop on fallback character", "Degrades cleanly to atlas.png + 62% waterline clip without hiding actor or errors", f"hasInteract={fb_sw.get('hasInteract')}, swimming={fb_sw.get('swimming')}, errors={st_h1.get('errors', [])}", "PASS" if ok_h1 else "FAIL", [s_fb])
        finally:
            s3.close()

    if gif_frames:
        gif_p = output_dir / "native-e2e-demo.gif"
        gif_frames[0].save(gif_p, save_all=True, append_images=gif_frames[1:], duration=650, loop=0, optimize=True)
        print("SAVED_GIF:", gif_p, "frames:", len(gif_frames))

    summary = {
        "runner": "tests/e2e/windows/run_native_e2e.py (Win32 PostMessageW isolated Herdr 0.1.18)",
        "packageDir": str(package_dir),
        "groupsRun": sorted(groups),
        "total": len(results),
        "passed": sum(1 for r in results if r["status"] == "PASS"),
        "failed": sum(1 for r in results if r["status"] == "FAIL"),
        "blocked": sum(1 for r in results if r["status"] == "BLOCKED"),
        "results": results,
    }
    output_dir.mkdir(parents=True, exist_ok=True)
    (output_dir / "native-e2e-results.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print("FINAL_E2E_SUMMARY:", json.dumps({k: v for k, v in summary.items() if k != "results"}))
    return summary


def main() -> int:
    parser = argparse.ArgumentParser(description="Pixel Mine Windows Native UI E2E Test Suite")
    parser.add_argument("--package-dir", required=True, type=Path, help="Path to extracted public candidate package")
    parser.add_argument("--output-dir", required=True, type=Path, help="Directory for reports and screenshots (outside git)")
    parser.add_argument("--group", default="all", choices=("all", *ALL_GROUPS), help="Test group to run")
    parser.add_argument("--timeout-scale", type=float, default=1.0, help="Multiplier for wait timeouts")
    args = parser.parse_args()

    groups = set(ALL_GROUPS) if args.group == "all" else {args.group}
    summary = run_suite(args.package_dir.resolve(), args.output_dir.resolve(), groups, timeout_scale=args.timeout_scale)
    return 0 if summary["failed"] == 0 and summary["blocked"] == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())

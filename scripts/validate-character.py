#!/usr/bin/env python3
"""Validate Pixel Mine character assets, runtime registration, digests, and provenance.

Zero third-party dependencies (pure Python 3 standard library).

Usage:
    python scripts/validate-character.py --all --allow-pending-provenance
    python scripts/validate-character.py --character thunder --allow-pending-provenance
    python scripts/validate-character.py --character prism-hanfu --json
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import struct
import sys
import zlib
from pathlib import Path

PNG_SIG = b"\x89PNG\r\n\x1a\n"
ID_RE = re.compile(r"^[a-z][a-z0-9-]{1,23}$")
ROSTER_ID_RE = re.compile(r"\{\s*id:\s*'([a-z0-9-]+)'\s*,\s*name:\s*'([^']+)'\s*\}")

EXPECTED_SPECS = {
    "atlas": (512, 768, 8, 6),      # 4x6 128x128 8-bit RGBA
    "walk": (512, 256, 8, 6),       # 4x2 128x128 8-bit RGBA
    "card_bg": (160, 106, 8, 6),    # Premium card stage background
    "card_frame": (160, 194, 8, 6), # Premium card frame overlay
}


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest().upper()


def inspect_png(path: Path, expected_wh_bc: tuple[int, int, int, int]) -> tuple[bool, list[str], str | None]:
    errors: list[str] = []
    if not path.is_file():
        return False, [f"Missing file: {path.as_posix()}"], None
    data = path.read_bytes()
    digest = sha256_bytes(data)
    if len(data) < 45 or not data.startswith(PNG_SIG):
        return False, [f"Invalid PNG signature: {path.name}"], digest

    exp_w, exp_h, exp_bits, exp_color = expected_wh_bc
    ihdr_len, ihdr_type = struct.unpack(">I4s", data[8:16])
    if ihdr_len != 13 or ihdr_type != b"IHDR":
        return False, [f"Malformed IHDR chunk: {path.name}"], digest
    width, height, bit_depth, color_type = struct.unpack(">IIBB", data[16:26])
    if (width, height) != (exp_w, exp_h):
        errors.append(f"{path.name}: expected {exp_w}x{exp_h}, got {width}x{height}")
    if (bit_depth, color_type) != (exp_bits, exp_color):
        errors.append(f"{path.name}: expected {exp_bits}-bit RGBA (type {exp_color}), got {bit_depth}-bit type {color_type}")

    # Verify every PNG chunk CRC and IEND trailer cleanly (matches world-walk.js validWalkPng)
    offset = 8
    has_idat = False
    saw_iend = False
    while offset + 12 <= len(data):
        length = struct.unpack(">I", data[offset : offset + 4])[0]
        ctype = data[offset + 4 : offset + 8]
        end = offset + 8 + length
        if end + 4 > len(data):
            errors.append(f"{path.name}: truncated chunk {ctype!r}")
            break
        expected_crc = struct.unpack(">I", data[end : end + 4])[0]
        actual_crc = zlib.crc32(data[offset + 4 : end]) & 0xFFFFFFFF
        if actual_crc != expected_crc:
            errors.append(f"{path.name}: CRC mismatch in chunk {ctype!r}")
        if ctype == b"IDAT" and length > 0:
            has_idat = True
        if ctype == b"IEND":
            saw_iend = True
            if length != 0 or end + 4 != len(data):
                errors.append(f"{path.name}: trailing bytes after IEND")
            break
        offset = end + 4

    if not has_idat:
        errors.append(f"{path.name}: missing IDAT pixel data")
    if not saw_iend:
        errors.append(f"{path.name}: missing IEND chunk")
    return len(errors) == 0, errors, digest


REQUIRED_PACK_ANIMATIONS = ("idle", "work_loop", "skill_burst", "happy", "blocked", "error")


def validate_pack_contract(repo_root: Path) -> list[str]:
    """Verify character-pack.js defines all 6 required portrait animation mappings."""
    errors: list[str] = []
    pack_path = repo_root / "mods/pixel-mine/character-pack.js"
    if not pack_path.is_file():
        return ["Missing mods/pixel-mine/character-pack.js"]
    text = pack_path.read_text(encoding="utf-8")
    if "columns: 4, rows: 6, frameSize: 128" not in text:
        errors.append("character-pack.js: PACK_SHEET must declare { columns: 4, rows: 6, frameSize: 128 }")
    for idx, anim in enumerate(REQUIRED_PACK_ANIMATIONS):
        if not re.search(rf"\b{anim}\s*:\s*\{{\s*row:\s*{idx}\b", text):
            errors.append(f"character-pack.js: missing or misordered PACK_ANIMATIONS mapping for '{anim}' at row {idx}")
    return errors


def discover_roster(repo_root: Path) -> tuple[list[tuple[str, str]], list[str]]:
    roster_js = (repo_root / "mods/pixel-mine/chibi-roster.js").read_text(encoding="utf-8")
    entries = ROSTER_ID_RE.findall(roster_js)
    seen: set[str] = set()
    dups: list[str] = []
    for cid, _ in entries:
        if cid in seen and cid not in dups:
            dups.append(cid)
        seen.add(cid)
    return entries, dups


def key_present(source: str, char_id: str) -> bool:
    escaped = re.escape(char_id)
    return bool(re.search(rf"(?:['\"]{escaped}['\"]|\b{escaped}\b)\s*:", source))


def validate_personality_profile(raw: object, char_id: str, repo_root: Path) -> list[str]:
    """Strict authoring validation, separate from defensive runtime normalization."""
    if not isinstance(raw, dict):
        return ["Personality must be an object"]
    errors = []
    choices = {
        "trait": {"shy", "playful", "curious", "calm", "grumpy", "timid"},
        "waterPreference": {"lover", "neutral", "shy", "fearful"},
        "boatPreference": {"eager", "neutral", "reluctant"},
        "reactionIntensity": {"low", "medium", "high"},
    }
    if raw.get("version") != 1 or raw.get("characterId") != char_id:
        errors.append("Personality version/characterId must match version 1 and selected character")
    for field, allowed in choices.items():
        if not isinstance(raw.get(field), str) or raw[field] not in allowed:
            errors.append(f"Personality {field}: invalid authored value")
    nav = (repo_root / "mods/pixel-mine/world-navigation.js").read_text(encoding="utf-8")
    regions = nav.split("export const WALKABLE_REGIONS =", 1)[1].split("export const OBSTACLES", 1)[0]
    zones = set(re.findall(r"id:\s*'([^']+)'", regions)) | {"hideout-dock", "hideout-garden", "hideout-shelter"}
    valid_lists = {}
    for field in ("favoriteZones", "dislikedZones"):
        values = raw.get(field)
        if not isinstance(values, list) or len(values) > 3 or any(not isinstance(v, str) or v not in zones for v in values):
            errors.append(f"Personality {field}: expected up to three valid zone IDs")
        elif len(set(values)) != len(values):
            errors.append(f"Personality {field}: duplicate zones")
        else:
            valid_lists[field] = set(values)
    if valid_lists.get("favoriteZones", set()) & valid_lists.get("dislikedZones", set()):
        errors.append("Personality favorite and disliked zones conflict")
    if not isinstance(raw.get("customized"), bool):
        errors.append("Personality customized must be boolean")
    return errors


def validate_one(repo_root: Path, char_id: str, roster_ids: list[str], allow_pending_provenance: bool) -> dict:
    errors: list[str] = []
    warnings: list[str] = []

    if not ID_RE.match(char_id):
        errors.append(f"Invalid character ID '{char_id}': must match {ID_RE.pattern}")

    # 1. Sprite & card PNG validation
    paths = {
        "atlas": repo_root / f"mods/pixel-mine/sprites/chibi/{char_id}/atlas.png",
        "walk": repo_root / f"mods/pixel-mine/sprites/chibi/{char_id}/walk.png",
        "card_bg": repo_root / f"mods/pixel-mine/art/cards/{char_id}.png",
        "card_frame": repo_root / f"mods/pixel-mine/art/cards/{char_id}-frame.png",
    }
    digests: dict[str, str | None] = {}
    for key, path in paths.items():
        ok, errs, digest = inspect_png(path, EXPECTED_SPECS[key])
        digests[key] = digest
        if not ok:
            errors.extend(errs)

    # 2. Runtime registration checks
    roster_text = (repo_root / "mods/pixel-mine/chibi-roster.js").read_text(encoding="utf-8")
    walk_text = (repo_root / "mods/pixel-mine/world-walk.js").read_text(encoding="utf-8")
    card_theme_text = (repo_root / "mods/pixel-mine/card-theme.js").read_text(encoding="utf-8")
    skill_vfx_text = (repo_root / "mods/pixel-mine/skill-vfx.js").read_text(encoding="utf-8")
    click_vfx_text = (repo_root / "mods/pixel-mine/character-click-vfx.js").read_text(encoding="utf-8")
    interaction_text = (repo_root / "mods/pixel-mine/interaction.js").read_text(encoding="utf-8")
    digests_text = (repo_root / "mods/pixel-mine/world-asset-digests.js").read_text(encoding="utf-8")
    packager_text = (repo_root / "scripts/package-release.py").read_text(encoding="utf-8")

    if char_id not in roster_ids:
        errors.append(f"chibi-roster.js: '{char_id}' not registered in ROSTER")
    if not key_present(walk_text, char_id):
        errors.append(f"world-walk.js: '{char_id}' missing from WALK_ART")
    if not key_present(card_theme_text, char_id):
        errors.append(f"card-theme.js: '{char_id}' missing from card themes")
    if not (key_present(skill_vfx_text, char_id) or re.search(rf"\b{re.escape(char_id)}\b", skill_vfx_text)):
        errors.append(f"skill-vfx.js: '{char_id}' missing skill VFX definition")
    if not key_present(click_vfx_text, char_id):
        errors.append(f"character-click-vfx.js: '{char_id}' missing from CLICK_EFFECTS")
    if not key_present(interaction_text, char_id):
        errors.append(f"interaction.js: '{char_id}' missing from PERSONALITY")

    walk_rel = f"mods/pixel-mine/sprites/chibi/{char_id}/walk.png"
    walk_digest = digests.get("walk")
    if walk_rel not in digests_text:
        errors.append(f"world-asset-digests.js: missing digest entry for {walk_rel}")

    # Optional dedicated interaction atlas (512x640 RGBA8, 4x5 128x128): validated strictly ONLY when present
    if walk_digest and walk_digest not in digests_text:
        errors.append(f"world-asset-digests.js: SHA-256 mismatch for {walk_rel} (expected {walk_digest})")

    interact_path = repo_root / f"mods/pixel-mine/sprites/chibi/{char_id}/interact.png"
    if interact_path.exists():
        inter_ok, inter_errs, inter_digest = inspect_png(interact_path, (512, 640, 8, 6))
        if not inter_ok:
            for e in inter_errs:
                errors.append(f"interact.png: {e}")
        inter_rel = f"mods/pixel-mine/sprites/chibi/{char_id}/interact.png"
        if inter_digest and inter_rel in digests_text and inter_digest not in digests_text:
            errors.append(f"world-asset-digests.js: digest mismatch for {inter_rel}")

    # Optional dedicated working atlas (512x128 RGBA8, 4x1 128x128): validated strictly ONLY when present
    work_path = repo_root / f"mods/pixel-mine/sprites/chibi/{char_id}/work.png"
    if work_path.exists():
        work_ok, work_errs, work_digest = inspect_png(work_path, (512, 128, 8, 6))
        if not work_ok:
            for e in work_errs:
                errors.append(f"work.png: {e}")
        work_rel = f"mods/pixel-mine/sprites/chibi/{char_id}/work.png"
        if work_digest and work_rel in digests_text and work_digest not in digests_text:
            errors.append(f"world-asset-digests.js: digest mismatch for {work_rel}")

    for rel in (
        f"mods/pixel-mine/sprites/chibi/{char_id}/atlas.png",
        walk_rel,
        f"mods/pixel-mine/art/cards/{char_id}.png",
        f"mods/pixel-mine/art/cards/{char_id}-frame.png",
    ):
        if f'"{rel}"' not in packager_text:
            errors.append(f"scripts/package-release.py: '{rel}' missing from RUNTIME_ALLOWLIST")

    # 3. Provenance catalog check
    asset_licenses_path = repo_root / "ASSET_LICENSES.md"
    if not asset_licenses_path.is_file():
        errors.append("ASSET_LICENSES.md missing at repository root")
    else:
        al_text = asset_licenses_path.read_text(encoding="utf-8")
        if f"`{char_id}`" not in al_text:
            errors.append(f"ASSET_LICENSES.md: no provenance entry referencing `{char_id}`")
        else:
            # Check if character line is still under UNKNOWN / HOLD
            lines = [ln for ln in al_text.splitlines() if f"`{char_id}`" in ln]
            held = any("HOLD" in ln or "UNKNOWN" in ln for ln in lines)
            if held:
                msg = f"ASSET_LICENSES.md: `{char_id}` is currently marked UNKNOWN/HOLD for public redistribution"
                if allow_pending_provenance:
                    warnings.append(msg)
                else:
                    errors.append(msg)

    return {
        "id": char_id,
        "valid": len(errors) == 0,
        "errors": errors,
        "warnings": warnings,
        "digests": digests,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate Pixel Mine character contracts and provenance.")
    parser.add_argument("--personality-profile", help="Optional authored version-1 JSON profile; requires --character")
    parser.add_argument("--repo-root", default=str(Path(__file__).resolve().parents[1]))
    parser.add_argument("--character", help="Validate a single character ID.")
    parser.add_argument("--all", action="store_true", help="Validate every character registered in ROSTER.")
    parser.add_argument(
        "--allow-pending-provenance",
        action="store_true",
        help="Treat existing UNKNOWN/HOLD provenance entries in ASSET_LICENSES.md as warnings rather than errors.",
    )
    parser.add_argument("--json", action="store_true", help="Emit JSON report.")
    args = parser.parse_args()

    repo_root = Path(args.repo_root).resolve()
    roster, duplicate_ids = discover_roster(repo_root)
    roster_ids = [cid for cid, _ in roster]
    global_errors: list[str] = []
    if duplicate_ids:
        global_errors.append(f"chibi-roster.js: duplicate character ID(s) detected: {', '.join(duplicate_ids)}")
    global_errors.extend(validate_pack_contract(repo_root))
    if args.personality_profile:
        if not args.character or args.all:
            parser.error("--personality-profile requires --character without --all")
        try:
            raw = json.loads(Path(args.personality_profile).read_text(encoding="utf-8"))
            global_errors.extend(validate_personality_profile(raw, args.character, repo_root))
        except (OSError, ValueError) as exc:
            global_errors.append(f"Personality profile unreadable: {exc}")


    if args.all:
        targets = list(dict.fromkeys(roster_ids))
    elif args.character:
        targets = [args.character]
    else:
        parser.error("Specify --all or --character <id>")

    # Shared emblems strip validation
    emblems_path = repo_root / "mods/pixel-mine/art/cards/emblems.png"
    emblems_ok, emblems_errors, emblems_digest = inspect_png(emblems_path, (12 * len(roster_ids), 12, 8, 6))

    results = [validate_one(repo_root, cid, roster_ids, args.allow_pending_provenance) for cid in targets]
    all_ok = (len(global_errors) == 0) and emblems_ok and all(r["valid"] for r in results)

    report = {
        "valid": all_ok,
        "rosterCount": len(roster_ids),
        "duplicateIds": duplicate_ids,
        "globalErrors": global_errors,
        "emblems": {
            "path": "mods/pixel-mine/art/cards/emblems.png",
            "expectedSize": [12 * len(roster_ids), 12],
            "valid": emblems_ok,
            "errors": emblems_errors,
            "sha256": emblems_digest,
        },
        "characters": results,
    }

    if args.json:
        print(json.dumps(report, indent=2))
    else:
        for err in global_errors:
            print(f"GLOBAL ERROR: {err}")
        print(f"Emblems strip ({12 * len(roster_ids)}x12): {'OK' if emblems_ok else 'FAIL'}")
        for err in emblems_errors:
            print(f"  ERROR: {err}")
        for r in results:
            status = "OK" if r["valid"] else "FAIL"
            print(f"Character {r['id']:10s}: {status} (errors={len(r['errors'])}, warnings={len(r['warnings'])})")
            for err in r["errors"]:
                print(f"  ERROR: {err}")
            for w in r["warnings"]:
                print(f"  WARN:  {w}")

    return 0 if all_ok else 1


if __name__ == "__main__":
    raise SystemExit(main())

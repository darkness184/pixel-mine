#!/usr/bin/env python3
"""Deterministic Phase 3 runtime release packager for Pixel Mine (Herdr).

Builds a reproducible portable ZIP archive containing strictly the verified
runtime files required by Herdr Desktop (layout, theme, and three runtime mods).

Usage:
    python scripts/package-release.py
    python scripts/package-release.py --profile public --output-dir dist --name pixel-mine-v0.1.0-rc.8
    python scripts/package-release.py --skip-double-check
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

FIXED_ZIP_DT = (2026, 1, 1, 0, 0, 0)
APPROVED_V3_MAP_PATH = "mods/pixel-mine/art/experimental/sakura-island-v3.png"
APPROVED_V3_MAP_SHA256 = "41F041CA14D21A1AB7DAF089E76921476BA82FCB4D65151008359B63C1084AD4"
TEXT_SUFFIXES = {".js", ".json", ".py", ".md", ".txt", ""}

# Exact runtime allowlist derived from the Herdr layout, theme, and mod
# import/asset graph. Dev harnesses, tests, type declarations, prototypes,
# docs, and legacy single-frame sprites are intentionally excluded.
RUNTIME_ALLOWLIST = (
    "layouts/pixel-mine.json",
    "mods/pixel-mine-effects/main.js",
    "mods/pixel-mine-effects/mod.json",
    "mods/pixel-mine-spaces/LICENSE",
    "mods/pixel-mine-spaces/art/space-materials/24/aether.png",
    "mods/pixel-mine-spaces/art/space-materials/24/amethyst.png",
    "mods/pixel-mine-spaces/art/space-materials/24/bamboo-jade.png",
    "mods/pixel-mine-spaces/art/space-materials/24/copper.png",
    "mods/pixel-mine-spaces/art/space-materials/24/dragon-scale.png",
    "mods/pixel-mine-spaces/art/space-materials/24/emerald.png",
    "mods/pixel-mine-spaces/art/space-materials/24/frost.png",
    "mods/pixel-mine-spaces/art/space-materials/24/gold.png",
    "mods/pixel-mine-spaces/art/space-materials/24/iron.png",
    "mods/pixel-mine-spaces/art/space-materials/24/leviathan-shell.png",
    "mods/pixel-mine-spaces/art/space-materials/24/mithril.png",
    "mods/pixel-mine-spaces/art/space-materials/24/moonstone.png",
    "mods/pixel-mine-spaces/art/space-materials/24/obsidian.png",
    "mods/pixel-mine-spaces/art/space-materials/24/pearl.png",
    "mods/pixel-mine-spaces/art/space-materials/24/phoenix-ember.png",
    "mods/pixel-mine-spaces/art/space-materials/24/ruby.png",
    "mods/pixel-mine-spaces/art/space-materials/24/sapphire.png",
    "mods/pixel-mine-spaces/art/space-materials/24/silver.png",
    "mods/pixel-mine-spaces/art/space-materials/24/spirit-bloom.png",
    "mods/pixel-mine-spaces/art/space-materials/24/stardust.png",
    "mods/pixel-mine-spaces/art/space-materials/24/sunstone.png",
    "mods/pixel-mine-spaces/art/space-materials/24/terra-relic.png",
    "mods/pixel-mine-spaces/art/space-materials/24/topaz.png",
    "mods/pixel-mine-spaces/art/space-materials/24/void.png",
    "mods/pixel-mine-spaces/art/space-materials/48/aether.png",
    "mods/pixel-mine-spaces/art/space-materials/48/amethyst.png",
    "mods/pixel-mine-spaces/art/space-materials/48/bamboo-jade.png",
    "mods/pixel-mine-spaces/art/space-materials/48/copper.png",
    "mods/pixel-mine-spaces/art/space-materials/48/dragon-scale.png",
    "mods/pixel-mine-spaces/art/space-materials/48/emerald.png",
    "mods/pixel-mine-spaces/art/space-materials/48/frost.png",
    "mods/pixel-mine-spaces/art/space-materials/48/gold.png",
    "mods/pixel-mine-spaces/art/space-materials/48/iron.png",
    "mods/pixel-mine-spaces/art/space-materials/48/leviathan-shell.png",
    "mods/pixel-mine-spaces/art/space-materials/48/mithril.png",
    "mods/pixel-mine-spaces/art/space-materials/48/moonstone.png",
    "mods/pixel-mine-spaces/art/space-materials/48/obsidian.png",
    "mods/pixel-mine-spaces/art/space-materials/48/pearl.png",
    "mods/pixel-mine-spaces/art/space-materials/48/phoenix-ember.png",
    "mods/pixel-mine-spaces/art/space-materials/48/ruby.png",
    "mods/pixel-mine-spaces/art/space-materials/48/sapphire.png",
    "mods/pixel-mine-spaces/art/space-materials/48/silver.png",
    "mods/pixel-mine-spaces/art/space-materials/48/spirit-bloom.png",
    "mods/pixel-mine-spaces/art/space-materials/48/stardust.png",
    "mods/pixel-mine-spaces/art/space-materials/48/sunstone.png",
    "mods/pixel-mine-spaces/art/space-materials/48/terra-relic.png",
    "mods/pixel-mine-spaces/art/space-materials/48/topaz.png",
    "mods/pixel-mine-spaces/art/space-materials/48/void.png",
    "mods/pixel-mine-spaces/main.js",
    "mods/pixel-mine-spaces/mod.json",
    "mods/pixel-mine-spaces/presentation.js",
    "mods/pixel-mine-spaces/agent-registry.js",
    "mods/pixel-mine-spaces/native-agent-hierarchy.js",
    "mods/pixel-mine-spaces/character-lookup.js",
    "mods/pixel-mine-spaces/space-icons.js",
    "mods/pixel-mine/ambient.js",
    "mods/pixel-mine/art/cards/amber-frame.png",
    "mods/pixel-mine/art/cards/amber.png",
    "mods/pixel-mine/art/cards/emblems.png",
    "mods/pixel-mine/art/cards/golden-frame.png",
    "mods/pixel-mine/art/cards/golden.png",
    "mods/pixel-mine/art/cards/lavender-frame.png",
    "mods/pixel-mine/art/cards/lavender.png",
    "mods/pixel-mine/art/cards/luna-moon-frame.png",
    "mods/pixel-mine/art/cards/luna-moon.png",
    "mods/pixel-mine/art/cards/nao-star-frame.png",
    "mods/pixel-mine/art/cards/nao-star.png",
    "mods/pixel-mine/art/cards/prism-hanfu-frame.png",
    "mods/pixel-mine/art/cards/prism-hanfu.png",
    "mods/pixel-mine/art/cards/sakura-frame.png",
    "mods/pixel-mine/art/cards/sakura.png",
    "mods/pixel-mine/art/cards/thunder-frame.png",
    "mods/pixel-mine/art/cards/thunder.png",
    "mods/pixel-mine/art/experimental/ferry-boat.png",
    "mods/pixel-mine/art/experimental/island-background/horizon-left.png",
    "mods/pixel-mine/art/experimental/island-background/horizon-right.png",
    "mods/pixel-mine/art/experimental/island-background/horizon.png",
    "mods/pixel-mine/art/experimental/island-background/ocean.png",
    "mods/pixel-mine/art/experimental/island-background/sky.png",
    "mods/pixel-mine/art/experimental/island-occlusion/courtyard-west-sakura.png",
    "mods/pixel-mine/art/experimental/island-occlusion/red-bridge-railing.png",
    "mods/pixel-mine/art/experimental/island-occlusion/torii-arch.png",
    "mods/pixel-mine/art/experimental/island-occlusion/torii-left-pillar.png",
    "mods/pixel-mine/art/experimental/island-occlusion/torii-right-pillar.png",
    "mods/pixel-mine/art/experimental/main-dock-water-patch.png",
    "mods/pixel-mine/art/experimental/quiet-hideout-island.png",
    "mods/pixel-mine/art/experimental/sakura-island-v3-panorama.png",
    "mods/pixel-mine/art/experimental/sakura-island-v3.png",
    "mods/pixel-mine/art/sakura-night.png",
    "mods/pixel-mine/art/sakura-shelf.png",
    "mods/pixel-mine/card-theme.js",
    "mods/pixel-mine/card-view.js",
    "mods/pixel-mine/character-click-vfx.js",
    "mods/pixel-mine/character-names.js",
    "mods/pixel-mine/character-pack.js",
    "mods/pixel-mine/character-themes.js",
    "mods/pixel-mine/chibi-anim.js",
    "mods/pixel-mine/chibi-roster.js",
    "mods/pixel-mine/chibi-sprites.js",
    "mods/pixel-mine/chibi-vfx.js",
    "mods/pixel-mine/codex-quota.py",
    "mods/pixel-mine/crew.js",
    "mods/pixel-mine/desktop-controls.js",
    "mods/pixel-mine/environment-view.js",
    "mods/pixel-mine/environment-visit.js",
    "mods/pixel-mine/environment.js",
    "mods/pixel-mine/interaction.js",
    "mods/pixel-mine/main.js",
    "mods/pixel-mine/mod.json",
    "mods/pixel-mine/provider-scope.js",
    "mods/pixel-mine/quota.js",
    "mods/pixel-mine/scene.js",
    "mods/pixel-mine/skill-vfx.js",
    "mods/pixel-mine/sprites/chibi/amber/atlas.png",
    "mods/pixel-mine/sprites/chibi/amber/interact.png",
    "mods/pixel-mine/sprites/chibi/amber/walk.png",
    "mods/pixel-mine/sprites/chibi/amber/work.png",
    "mods/pixel-mine/sprites/chibi/golden/atlas.png",
    "mods/pixel-mine/sprites/chibi/golden/interact.png",
    "mods/pixel-mine/sprites/chibi/golden/walk.png",
    "mods/pixel-mine/sprites/chibi/golden/work.png",
    "mods/pixel-mine/sprites/chibi/lavender/atlas.png",
    "mods/pixel-mine/sprites/chibi/lavender/interact.png",
    "mods/pixel-mine/sprites/chibi/lavender/walk.png",
    "mods/pixel-mine/sprites/chibi/lavender/work.png",
    "mods/pixel-mine/sprites/chibi/luna-moon/atlas.png",
    "mods/pixel-mine/sprites/chibi/luna-moon/interact.png",
    "mods/pixel-mine/sprites/chibi/luna-moon/walk.png",
    "mods/pixel-mine/sprites/chibi/luna-moon/work.png",
    "mods/pixel-mine/sprites/chibi/nao-star/atlas.png",
    "mods/pixel-mine/sprites/chibi/nao-star/interact.png",
    "mods/pixel-mine/sprites/chibi/nao-star/walk.png",
    "mods/pixel-mine/sprites/chibi/nao-star/work.png",
    "mods/pixel-mine/sprites/chibi/prism-hanfu/atlas.png",
    "mods/pixel-mine/sprites/chibi/prism-hanfu/interact.png",
    "mods/pixel-mine/sprites/chibi/prism-hanfu/walk.png",
    "mods/pixel-mine/sprites/chibi/prism-hanfu/work.png",
    "mods/pixel-mine/sprites/chibi/sakura/atlas.png",
    "mods/pixel-mine/sprites/chibi/sakura/interact.png",
    "mods/pixel-mine/sprites/chibi/sakura/walk.png",
    "mods/pixel-mine/sprites/chibi/sakura/work.png",
    "mods/pixel-mine/sprites/chibi/thunder/atlas.png",
    "mods/pixel-mine/sprites/chibi/thunder/interact.png",
    "mods/pixel-mine/sprites/chibi/thunder/walk.png",
    "mods/pixel-mine/sprites/chibi/thunder/work.png",
    "mods/pixel-mine/tabs-bar.js",
    "mods/pixel-mine/timer.js",
    "mods/pixel-mine/world-activities.js",
    "mods/pixel-mine/world-asset-digests.js",
    "mods/pixel-mine/world-background.js",
    "mods/pixel-mine/world-camera.js",
    "mods/pixel-mine/world-depth.js",
    "mods/pixel-mine/world-expressions.js",
    "mods/pixel-mine/world-ferry.js",
    "mods/pixel-mine/world-interact-art.js",
    "mods/pixel-mine/world-motion-2d.js",
    "mods/pixel-mine/world-work-art.js",
    "mods/pixel-mine/world-movement.js",
    "mods/pixel-mine/world-navigation.js",
    "mods/pixel-mine/world-personality.js",
    "mods/pixel-mine/world-pickup.js",
    "mods/pixel-mine/world-proximity.js",
    "mods/pixel-mine/world-reactions.js",
    "mods/pixel-mine/world-social.js",
    "mods/pixel-mine/world-stage.js",
    "mods/pixel-mine/world-startup.js",
    "mods/pixel-mine/world-swim.js",
    "mods/pixel-mine/world-terrain.js",
    "mods/pixel-mine/world-traffic.js",
    "mods/pixel-mine/world-ui-layout.js",
    "mods/pixel-mine/world-walk.js",
    "mods/pixel-mine/world-workplaces.js",
    "mods/pixel-mine/world.js",
    "themes/pixel-mine-thunder-light.json",
    "themes/pixel-mine-golden-light.json",
    "themes/pixel-mine-amber-light.json",
    "themes/pixel-mine-lavender-light.json",
    "themes/pixel-mine-nao-star-light.json",
    "themes/pixel-mine-luna-moon-light.json",
    "themes/pixel-mine-prism-hanfu-light.json",
    "themes/pixel-mine-amber.json",
    "themes/pixel-mine-golden.json",
    "themes/pixel-mine-lavender.json",
    "themes/pixel-mine-luna-moon.json",
    "themes/pixel-mine-nao-star.json",
    "themes/pixel-mine-prism-hanfu.json",
    "themes/pixel-mine-sakura.json",
    "themes/pixel-mine-thunder.json",
    "themes/pixel-mine.json",
)

# Additional license & notice files bundled in public/staging ZIPs.
PUBLIC_NOTICE_FILES = (
    "README.md",
    "RECIPE.md",
    "CHANGELOG.md",
    "docs/RELEASE-NOTES-v0.1.0-rc.5.md",
    "docs/RELEASE-NOTES-v0.1.0-rc.6.md",
    "docs/RELEASE-NOTES-v0.1.0-rc.7.md",
    "docs/RELEASE-NOTES-v0.1.0-rc.8.md",
    "docs/TERMINAL-LABELS.md",
    "scripts/install_pixel_mine.py",
    "ASSET_LICENSES.md",
    "docs/artwork-recovery.json",
    "docs/space-material-icons.json",
    "LICENSE",
    "LICENSES/ARTWORK-LICENSE.txt",
    "LICENSES/Apache-2.0.txt",
    "LICENSES/MIT.txt",
    "THIRD_PARTY_NOTICES.md",
)

FORBIDDEN_PUBLIC_PREFIXES = (
    "mods/pixel-mine-preview/",
    "integrations/opencode/",
    "docs/previews/",
    "assets/",
    "artifacts/",
    "dist/",
)

UNRESOLVED_ASSET_MARKERS = ("UNKNOWN", "HOLD", "GRANT PENDING", "RESTRICTED")


def verify_strict_public_release(repo_root: Path, allowlist: tuple[str, ...]) -> None:
    """Enforce zero-bypass publication gates for `--profile public`.

    Raises ValueError if any required asset is missing or unverified, any copyright
    placeholder remains, required third-party notices are missing, or uncleared
    private files/provider probes are present.
    """
    errors: list[str] = []

    # 1. Reject uncleared / private-only paths
    for rel in allowlist:
        if any(rel.startswith(prefix) for prefix in FORBIDDEN_PUBLIC_PREFIXES) or rel.endswith("gpui-kit.d.ts"):
            errors.append(f"Uncleared/private file forbidden in public release: {rel}")

    # 2. Verify required notices and zero copyright placeholders
    for req in (*PUBLIC_NOTICE_FILES, "mods/pixel-mine-spaces/LICENSE"):
        if req not in allowlist:
            errors.append(f"Required license/notice file missing from public allowlist: {req}")
        elif not (repo_root / req).is_file():
            errors.append(f"Required license/notice file missing on disk: {req}")

    for lic_rel in ("LICENSE", "LICENSES/MIT.txt"):
        lic_path = repo_root / lic_rel
        if lic_path.is_file():
            lic_text = lic_path.read_text(encoding="utf-8")
            if "PENDING" in lic_text or "[PENDING" in lic_text or "TBD" in lic_text:
                errors.append(f"Unresolved copyright placeholder found in {lic_rel}")
            if "Copyright (c)" not in lic_text:
                errors.append(f"Missing copyright notice line in {lic_rel}")

    tpn_path = repo_root / "THIRD_PARTY_NOTICES.md"
    if tpn_path.is_file():
        tpn_text = tpn_path.read_text(encoding="utf-8")
        if "Herdr Desktop" not in tpn_text or "Apache-2.0" not in tpn_text:
            errors.append("THIRD_PARTY_NOTICES.md missing required Herdr Desktop Apache-2.0 notice")
        if "Pixel HQ" not in tpn_text or "bnhan2710" not in tpn_text:
            errors.append("THIRD_PARTY_NOTICES.md missing required Pixel HQ MIT notice")

    # 3. Enforce public provider restriction (Antigravity CLI probe must remain gated OFF)
    scope_path = repo_root / "mods/pixel-mine/provider-scope.js"
    if not scope_path.is_file():
        errors.append("Missing mods/pixel-mine/provider-scope.js public provider gate")
    else:
        scope_text = scope_path.read_text(encoding="utf-8")
        if "PUBLIC_RELEASE_BUILD = true" not in scope_text:
            errors.append("mods/pixel-mine/provider-scope.js must set PUBLIC_RELEASE_BUILD = true for public releases")

    # 4. Verify every runtime PNG is explicitly VERIFIED (zero UNKNOWN/HOLD/GRANT PENDING/RESTRICTED)
    al_path = repo_root / "ASSET_LICENSES.md"
    if not al_path.is_file():
        errors.append("Missing ASSET_LICENSES.md provenance catalog")
    else:
        al_lines = al_path.read_text(encoding="utf-8").splitlines()
        runtime_pngs = [rel for rel in allowlist if rel.lower().endswith(".png")]
        for png_rel in runtime_pngs:
            if not (repo_root / png_rel).is_file():
                errors.append(f"Missing required runtime PNG: {png_rel}")
            matching = [ln for ln in al_lines if f"`{png_rel}`" in ln]
            if not matching:
                errors.append(f"ASSET_LICENSES.md missing explicit path row for runtime PNG: {png_rel}")
                continue
            row = matching[0]
            upper_row = row.upper()
            if any(marker in upper_row for marker in UNRESOLVED_ASSET_MARKERS) or "VERIFIED" not in upper_row:
                errors.append(f"ASSET_LICENSES.md: runtime PNG not cleared (VERIFIED) for public release: {png_rel}")

    # 5. Run strict character contract & provenance validator (no --allow-pending-provenance bypass!)
    validator = repo_root / "scripts/validate-character.py"
    if validator.is_file():
        res = subprocess.run(
            [sys.executable, str(validator), "--all", "--repo-root", str(repo_root)],
            capture_output=True,
            text=True,
            check=False,
        )
        if res.returncode != 0:
            errors.append("Strict scripts/validate-character.py --all failed (missing or held character assets)")
    else:
        errors.append("Missing scripts/validate-character.py required for strict public validation")

    if errors:
        detail = "\n  - ".join(errors[:20])
        more = f"\n  ... and {len(errors) - 20} more" if len(errors) > 20 else ""
        raise ValueError(f"STRICT PUBLIC RELEASE PACKAGING BLOCKED ({len(errors)} gate failure(s)):\n  - {detail}{more}")

IMPORT_RE = re.compile(
    r"""(?:import\s+(?:[^'"]+?\s+from\s+)?|export\s+[^'"]+?\s+from\s+)['"](\.[^'"]+)['"]"""
)


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest().upper()


def is_text_entry(rel_path: str) -> bool:
    p = Path(rel_path)
    return p.suffix.lower() in TEXT_SUFFIXES


def verify_allowlist_and_imports(repo_root: Path, allowlist: tuple[str, ...]) -> None:
    seen: set[str] = set()
    for rel in allowlist:
        if rel in seen:
            raise ValueError(f"Duplicate allowlist entry: {rel}")
        if rel.startswith("/") or ".." in Path(rel).parts or "\\" in rel:
            raise ValueError(f"Invalid relative POSIX path in allowlist: {rel}")
        seen.add(rel)
        full = repo_root / rel
        if not full.is_file():
            raise FileNotFoundError(f"Missing required runtime file: {rel}")

    # Verify every relative JS import across the packaged mods resolves inside the allowlist
    for rel in allowlist:
        if not rel.endswith(".js"):
            continue
        src_text = (repo_root / rel).read_text(encoding="utf-8")
        parent = (repo_root / rel).parent
        for match in IMPORT_RE.finditer(src_text):
            spec = match.group(1)
            target = (parent / spec).resolve()
            try:
                target_rel = target.relative_to(repo_root.resolve()).as_posix()
            except ValueError as exc:
                raise ValueError(f"{rel} imports outside repository: {spec}") from exc
            if target_rel not in seen:
                raise ValueError(f"{rel} imports unpackaged local file: {spec} -> {target_rel}")

    # Verify approved Sakura Island V3 artwork checksum
    v3_digest = sha256_bytes((repo_root / APPROVED_V3_MAP_PATH).read_bytes())
    if v3_digest != APPROVED_V3_MAP_SHA256:
        raise ValueError(
            f"Sakura Island V3 checksum mismatch: expected {APPROVED_V3_MAP_SHA256}, got {v3_digest}"
        )


def build_deterministic_zip(repo_root: Path, zip_path: Path, allowlist: tuple[str, ...]) -> list[dict]:
    entries: list[dict] = []
    zip_path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for rel in sorted(allowlist):
            src = repo_root / rel
            raw = src.read_bytes()
            normalized = False
            if is_text_entry(rel) and b"\r\n" in raw:
                payload = raw.replace(b"\r\n", b"\n")
                normalized = True
            else:
                payload = raw

            info = zipfile.ZipInfo(filename=rel, date_time=FIXED_ZIP_DT)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.create_system = 3  # Unix POSIX permissions for cross-platform determinism
            info.external_attr = 0o100644 << 16
            zf.writestr(info, payload)

            entries.append(
                {
                    "path": rel,
                    "bytes": len(payload),
                    "sha256": sha256_bytes(payload),
                    "sourceDiskBytes": len(raw),
                    "crlfNormalized": normalized,
                }
            )
    return entries


def verify_extracted_zip(zip_path: Path, expected_entries: list[dict]) -> None:
    expected_map = {e["path"]: e for e in expected_entries}
    with zipfile.ZipFile(zip_path, "r") as zf:
        bad = zf.testzip()
        if bad is not None:
            raise ValueError(f"Corrupt ZIP entry detected: {bad}")
        names = zf.namelist()
        if len(names) != len(set(names)):
            raise ValueError("Duplicate entries found in ZIP archive")
        if sorted(names) != sorted(expected_map.keys()):
            raise ValueError("ZIP entry list does not match manifest allowlist")
        for name in names:
            if name.startswith("/") or ".." in Path(name).parts or "\\" in name:
                raise ValueError(f"Unsafe ZIP entry path: {name}")

        with tempfile.TemporaryDirectory(prefix="pixel-mine-verify-") as tmp:
            tmp_dir = Path(tmp)
            zf.extractall(tmp_dir)
            for rel, meta in expected_map.items():
                extracted = tmp_dir / rel
                if not extracted.is_file():
                    raise FileNotFoundError(f"Missing extracted file: {rel}")
                data = extracted.read_bytes()
                if len(data) != meta["bytes"] or sha256_bytes(data) != meta["sha256"]:
                    raise ValueError(f"Extracted checksum/size mismatch for {rel}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Build deterministic Pixel Mine Phase 3 runtime ZIP.")
    parser.add_argument(
        "--output-dir",
        default="dist",
        help="Output directory relative to repository root or absolute path (default: dist)",
    )
    parser.add_argument(
        "--name",
        default="pixel-mine-v0.1.0-rc.8",
        help="Release base filename without extension (default: pixel-mine-v0.1.0-rc.8)",
    )
    parser.add_argument(
        "--profile",
        choices=("private", "private-staging", "public"),
        default="private",
        help=(
            "Bundle profile: 'private' (dev runtime), 'private-staging' (local QA bundle with notices, "
            "not publishable), or 'public' (strict zero-bypass publishable release gate)."
        ),
    )
    parser.add_argument(
        "--repo-root",
        default=str(Path(__file__).resolve().parent.parent),
        help="Repository root to package (default: this script's repository root).",
    )
    parser.add_argument(
        "--skip-double-check",
        action="store_true",
        help="Skip building a second independent archive to verify byte-for-byte determinism.",
    )
    args = parser.parse_args()

    repo_root = Path(args.repo_root).resolve()
    out_dir = Path(args.output_dir)
    if not out_dir.is_absolute():
        out_dir = repo_root / out_dir
    out_dir.mkdir(parents=True, exist_ok=True)

    zip_path = out_dir / f"{args.name}.zip"
    manifest_path = out_dir / f"{args.name}.manifest.json"
    include_notices = args.profile in ("private-staging", "public")
    allowlist = RUNTIME_ALLOWLIST + (PUBLIC_NOTICE_FILES if include_notices else ())

    if args.profile == "public":
        verify_strict_public_release(repo_root, allowlist)
    verify_allowlist_and_imports(repo_root, allowlist)

    with tempfile.TemporaryDirectory(prefix="pixel-mine-stage-a-") as stage_a:
        zip_a = Path(stage_a) / f"{args.name}.zip"
        entries_a = build_deterministic_zip(repo_root, zip_a, allowlist)
        bytes_a = zip_a.read_bytes()
        digest_a = sha256_bytes(bytes_a)

        deterministic_match = False
        if not args.skip_double_check:
            with tempfile.TemporaryDirectory(prefix="pixel-mine-stage-b-") as stage_b:
                zip_b = Path(stage_b) / f"{args.name}.zip"
                build_deterministic_zip(repo_root, zip_b, allowlist)
                bytes_b = zip_b.read_bytes()
                digest_b = sha256_bytes(bytes_b)
                if bytes_a != bytes_b or digest_a != digest_b:
                    raise RuntimeError(
                        f"Non-deterministic build detected: {digest_a} != {digest_b}"
                    )
                deterministic_match = True

        shutil.copyfile(zip_a, zip_path)

    verify_extracted_zip(zip_path, entries_a)

    manifest = {
        "archiveName": zip_path.name,
        "profile": args.profile,
        "publishablePublicRelease": args.profile == "public",
        "zipBytes": zip_path.stat().st_size,
        "zipSha256": digest_a,
        "deterministicDoubleBuildMatch": deterministic_match,
        "extractedVerificationMatch": True,
        "fileCount": len(entries_a),
        "totalUncompressedBytes": sum(e["bytes"] for e in entries_a),
        "v3Sha256Verified": APPROVED_V3_MAP_SHA256,
        "entries": entries_a,
    }
    manifest_path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")

    print(
        json.dumps(
            {
                "archive": str(zip_path),
                "manifest": str(manifest_path),
                "fileCount": manifest["fileCount"],
                "zipBytes": manifest["zipBytes"],
                "zipSha256": manifest["zipSha256"],
                "deterministicDoubleBuildMatch": manifest["deterministicDoubleBuildMatch"],
                "extractedVerificationMatch": manifest["extractedVerificationMatch"],
            },
            indent=2,
        )
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())

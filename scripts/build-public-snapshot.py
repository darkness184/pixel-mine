#!/usr/bin/env python3
"""Build a local, clean, independent public repository candidate for Pixel Mine.

Preserves the complete private development repository and Git history untouched while
staging an allowlist-only public candidate in an external directory with:
  - Zero internal publication audits, private ownership records, or dev harnesses.
  - Zero unverified artwork PNGs/GIFs or retired assets.
  - Zero corporate-address Git commit history (independent 1-commit root ancestry).
  - Automated broken-link and private-reference hygiene checks across all public docs.

This script NEVER pushes, NEVER creates a remote, and NEVER modifies the existing repo.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import stat
import subprocess
from pathlib import Path

MEDIA_EXTENSIONS = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".bmp", ".psd", ".mp4"}

# Strict allowlist of clean, user-facing public software, governance, skill, docs, scripts, and tests.
# Internal publication audits, ownership investigations, private launch plans, and held media
# are intentionally EXCLUDED.
PUBLIC_SNAPSHOT_ALLOWLIST = (
    ".gitattributes",
    ".gitignore",
    ".github/CODEOWNERS",
    ".github/ISSUE_TEMPLATE/bug_report.yml",
    ".github/ISSUE_TEMPLATE/feature_request.yml",
    ".github/ISSUE_TEMPLATE/new_character.yml",
    ".github/OWNER.md",
    ".github/pull_request_template.md",
    ".github/workflows/ci.yml",
    ".agents/skills/pixel-mine-character-creator/SKILL.md",
    ".agents/skills/pixel-mine-character-creator/references/prompt-templates.md",
    ".agents/skills/pixel-mine-character-creator/references/technical-contract.md",
    "AGENTS.md",
    "ASSET_LICENSES.md",
    "CODE_OF_CONDUCT.md",
    "CONTRIBUTING.md",
    "LICENSE",
    "LICENSES/ARTWORK-LICENSE.txt",
    "LICENSES/Apache-2.0.txt",
    "LICENSES/MIT.txt",
    "README.md",
    "RECIPE.md",
    "SECURITY.md",
    "THIRD_PARTY_NOTICES.md",
    "preview.png",
    "docs/CHARACTER-ART-TEMPLATES.md",
    "docs/CHARACTER-CONTRIBUTION.md",
    "docs/RELEASE-NOTES-v0.1.0-rc.1.md",
    "docs/ROADMAP.md",
    "docs/media/cards-showcase.png",
    "docs/media/character-creation-demo.gif",
    "docs/media/world-showcase.png",
    "layouts/pixel-mine.json",
    "mods/pixel-mine-effects/main.js",
    "mods/pixel-mine-effects/mod.json",
    "mods/pixel-mine-spaces/LICENSE",
    "mods/pixel-mine-spaces/main.js",
    "mods/pixel-mine-spaces/mod.json",
    "mods/pixel-mine-spaces/presentation.js",
    "mods/pixel-mine/ambient.js",
    "mods/pixel-mine/card-theme.js",
    "mods/pixel-mine/card-view.js",
    "mods/pixel-mine/character-click-vfx.js",
    "mods/pixel-mine/character-names.js",
    "mods/pixel-mine/character-pack.js",
    "mods/pixel-mine/chibi-anim.js",
    "mods/pixel-mine/chibi-roster.js",
    "mods/pixel-mine/chibi-sprites.js",
    "mods/pixel-mine/chibi-vfx.js",
    "mods/pixel-mine/codex-quota.py",
    "mods/pixel-mine/crew.js",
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
    "mods/pixel-mine/timer.js",
    "mods/pixel-mine/world-activities.js",
    "mods/pixel-mine/world-asset-digests.js",
    "mods/pixel-mine/world-background.js",
    "mods/pixel-mine/world-camera.js",
    "mods/pixel-mine/world-depth.js",
    "mods/pixel-mine/world-expressions.js",
    "mods/pixel-mine/world-motion-2d.js",
    "mods/pixel-mine/world-movement.js",
    "mods/pixel-mine/world-navigation.js",
    "mods/pixel-mine/world-social.js",
    "mods/pixel-mine/world-stage.js",
    "mods/pixel-mine/world-startup.js",
    "mods/pixel-mine/world-traffic.js",
    "mods/pixel-mine/world-ui-layout.js",
    "mods/pixel-mine/world-walk.js",
    "mods/pixel-mine/world-workplaces.js",
    "mods/pixel-mine/world.js",
    "scripts/build-card-art.py",
    "scripts/build-public-snapshot.py",
    "scripts/extract-island-occlusion.py",
    "scripts/package-release.py",
    "scripts/validate-character.py",
    "themes/pixel-mine.json",
)

# Tests for private-only excluded integrations (integrations/opencode/ is excluded from public scope).
EXCLUDED_PUBLIC_TESTS = {
    "tests/opencode-status.test.mjs",
}

FORBIDDEN_PUBLIC_TOKENS = (
    "b025ccc",
    "0a8591c",
    "ddb300d",
    "LICENSE-AUDIT.md",
    "ARTWORK-AUDIT.md",
    "THIRD-PARTY-AUDIT.md",
    "SECURITY-AUDIT.md",
    "PUBLICATION-DECISIONS.md",
    "PUBLICATION-READINESS.md",
    "ARTWORK-APPROVAL-PACKET.md",
    "PUBLIC-RELEASE-PLAN.md",
    "pomodoro-hr",
    "C:\\Users\\",
    "E:\\workspace\\",
    "mods/pixel-mine-preview",
)

MD_LINK_RE = re.compile(r"!?\[[^\]]*\]\(([^)]+)\)")


UNRESOLVED_ASSET_MARKERS = ("UNKNOWN", "HOLD", "GRANT PENDING", "RESTRICTED")


def discover_verified_runtime_pngs(repo_root: Path) -> list[str]:
    """Return ONLY runtime PNG & public showcase media paths explicitly marked VERIFIED (zero HOLD/UNKNOWN markers) in ASSET_LICENSES.md."""
    al_path = repo_root / "ASSET_LICENSES.md"
    if not al_path.is_file():
        return []
    verified: list[str] = []
    for ln in al_path.read_text(encoding="utf-8").splitlines():
        if not ln.startswith("|"):
            continue
        upper = ln.upper()
        if "VERIFIED" not in upper or any(tok in upper for tok in UNRESOLVED_ASSET_MARKERS):
            continue
        for rel in re.findall(r"`((?:mods/pixel-mine/[^`]+\.png|preview\.png|docs/media/[^`]+\.(?:png|gif)))`", ln):
            if (repo_root / rel).is_file():
                verified.append(rel)
    return sorted(set(verified))


def collect_allowlist(repo_root: Path) -> tuple[list[str], list[str]]:
    items = list(PUBLIC_SNAPSHOT_ALLOWLIST)
    tests_dir = repo_root / "tests"
    if tests_dir.is_dir():
        for p in sorted(tests_dir.glob("*.test.mjs")):
            rel = p.relative_to(repo_root).as_posix()
            if rel not in EXCLUDED_PUBLIC_TESTS:
                items.append(rel)
    verified_pngs = discover_verified_runtime_pngs(repo_root)
    items.extend(verified_pngs)
    return sorted(set(items)), verified_pngs


def verify_public_docs_hygiene(out_dir: Path) -> dict:
    broken_links: list[str] = []
    leaked_tokens: list[str] = []

    for md in sorted(out_dir.rglob("*.md")):
        rel = md.relative_to(out_dir).as_posix()
        text = md.read_text(encoding="utf-8")

        for tok in FORBIDDEN_PUBLIC_TOKENS:
            if tok in text:
                leaked_tokens.append(f"{rel}: contains forbidden internal token {tok!r}")

        # Check relative markdown links (skip external URLs and anchors)
        for raw_target in MD_LINK_RE.findall(text):
            target = raw_target.strip().split("#", 1)[0].strip()
            if not target or target.startswith(("http://", "https://", "mailto:")):
                continue
            resolved = (md.parent / target).resolve()
            if not resolved.exists():
                broken_links.append(f"{rel} -> {raw_target}")

    if broken_links or leaked_tokens:
        issues = broken_links + leaked_tokens
        raise ValueError("Public snapshot doc hygiene failed:\n  - " + "\n  - ".join(issues))

    return {"brokenLinks": 0, "leakedTokens": 0}


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest().upper()


def _remove_readonly(func, path, _exc):
    os.chmod(path, stat.S_IWRITE | stat.S_IREAD)
    func(path)


def build_snapshot(repo_root: Path, out_dir: Path) -> dict:
    if out_dir.exists():
        shutil.rmtree(out_dir, onexc=_remove_readonly)
    out_dir.mkdir(parents=True, exist_ok=True)

    allowlist_items, verified_pngs = collect_allowlist(repo_root)
    verified_set = set(verified_pngs)
    manifest_entries = []
    for rel in allowlist_items:
        src = repo_root / rel
        if not src.is_file():
            raise FileNotFoundError(f"Allowlisted snapshot file missing: {rel}")
        is_media = src.suffix.lower() in MEDIA_EXTENSIONS
        if is_media and rel not in verified_set:
            raise ValueError(f"Unverified media file forbidden in clean snapshot: {rel}")
        dst = out_dir / rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        raw = src.read_bytes()
        if not is_media:
            raw = raw.replace(b"\r\n", b"\n")
        dst.write_bytes(raw)
        manifest_entries.append({
            "path": rel,
            "bytes": len(raw),
            "sha256": sha256_bytes(raw),
        })

    # Verify ONLY explicitly VERIFIED PNGs landed in the snapshot (zero unverified media)
    found_media = sorted(
        p.relative_to(out_dir).as_posix()
        for p in out_dir.rglob("*")
        if p.is_file() and p.suffix.lower() in MEDIA_EXTENSIONS
    )
    unverified_media = [m for m in found_media if m not in verified_set]
    assert not unverified_media, f"Unexpected unverified media in snapshot: {unverified_media}"

    # Verify zero broken relative markdown links & zero internal audit/private metadata leaks
    doc_hygiene = verify_public_docs_hygiene(out_dir)

    # Initialize independent local Git repository with a clean single root commit
    env_git = {
        **dict(os.environ),
        "GIT_AUTHOR_NAME": "darkness184",
        "GIT_AUTHOR_EMAIL": "darkness184@users.noreply.github.com",
        "GIT_COMMITTER_NAME": "darkness184",
        "GIT_COMMITTER_EMAIL": "darkness184@users.noreply.github.com",
    }
    subprocess.run(["git", "init", "-b", "main"], cwd=out_dir, env=env_git, check=True, capture_output=True)
    subprocess.run(["git", "add", "."], cwd=out_dir, env=env_git, check=True, capture_output=True)
    subprocess.run(
        ["git", "commit", "-m", "chore(pixel-mine): initialize clean public repository candidate (v0.1.0-rc.1 source)"],
        cwd=out_dir,
        env=env_git,
        check=True,
        capture_output=True,
    )
    commit_sha = subprocess.run(["git", "rev-parse", "HEAD"], cwd=out_dir, capture_output=True, text=True, check=True).stdout.strip()
    commit_count = int(subprocess.run(["git", "rev-list", "--count", "HEAD"], cwd=out_dir, capture_output=True, text=True, check=True).stdout.strip())
    authors = subprocess.run(["git", "log", "--format=%an <%ae>"], cwd=out_dir, capture_output=True, text=True, check=True).stdout.strip().splitlines()

    manifest = {
        "snapshotDir": str(out_dir),
        "independentRootCommit": commit_sha,
        "commitCount": commit_count,
        "authors": authors,
        "fileCount": len(manifest_entries),
        "mediaFilesIncluded": len(found_media),
        "docHygiene": doc_hygiene,
        "entries": manifest_entries,
    }
    manifest_path = out_dir.parent / (out_dir.name + ".manifest.json")
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    manifest["manifestPath"] = str(manifest_path)
    return manifest


def main() -> int:
    parser = argparse.ArgumentParser(description="Build local clean independent public repository candidate.")
    parser.add_argument("--repo-root", default=str(Path(__file__).resolve().parents[1]))
    parser.add_argument("--output-dir", required=True, help="External directory outside tracked repository content.")
    args = parser.parse_args()

    repo_root = Path(args.repo_root).resolve()
    out_dir = Path(args.output_dir).resolve()
    if repo_root == out_dir or repo_root in out_dir.parents:
        raise SystemExit("ERROR: --output-dir must be outside the tracked repository.")

    summary = build_snapshot(repo_root, out_dir)
    print(json.dumps({k: v for k, v in summary.items() if k != "entries"}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

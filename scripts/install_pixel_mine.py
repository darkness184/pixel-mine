"""Collision-safe fresh install and scoped RC.7-to-RC.8 upgrade."""
import argparse
import hashlib
import json
import os
from pathlib import Path, PurePosixPath
import re
import stat
import tempfile
import zipfile

RC7_DIGEST = "4006047D159CDB71461B82CCFE56B192154F83C73ED38769C77281D929FDDD0E"
MODS = ("pixel-mine", "pixel-mine-spaces", "pixel-mine-effects")
LAYOUT = "layouts/pixel-mine.json"
UPGRADE_ORDER = (
    "mods/pixel-mine/world-startup.js",
    "mods/pixel-mine/world-ui-layout.js",
    "mods/pixel-mine/scene.js",
    "mods/pixel-mine/world-motion-2d.js",
    "mods/pixel-mine/world-social.js",
    "mods/pixel-mine/world-activities.js",
    "mods/pixel-mine/main.js",
)


def runtime_path(name):
    parts = PurePosixPath(name).parts
    return (name == LAYOUT or re.fullmatch(r"themes/pixel-mine[\w-]*\.json", name) or
            (len(parts) > 2 and parts[0] == "mods" and parts[1] in MODS))


def sha(data):
    return hashlib.sha256(data).hexdigest().upper()


def checked_path(root, name, *, directory=False):
    parts = name.split("/")
    if not all(re.fullmatch(r"[A-Za-z0-9_.-]+", part) and part not in (".", "..") for part in parts):
        raise ValueError(f"Invalid inventory path: {name}")
    if not runtime_path(name) and not (directory and name in {f"mods/{mod}" for mod in MODS}):
        raise ValueError(f"Outside Pixel Mine runtime inventory: {name}")
    path = root
    for index, part in enumerate(parts):
        path = path / part
        if path.is_symlink() or (path.exists() and
                getattr(path.lstat(), "st_file_attributes", 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT):
            raise ValueError(f"Refusing linked profile path: {path}")
        if (directory or index < len(parts) - 1) and path.exists() and not path.is_dir():
            raise ValueError(f"Install collision at non-directory: {path}")
    return path


def file_hash(path):
    if path.exists():
        if not path.is_file():
            raise ValueError(f"Expected a file, found another object: {path}")
        return sha(path.read_bytes())
    return None


def write_file(path, data, *, replace=False):
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, raw = tempfile.mkstemp(prefix=".pixel-mine-", suffix=".tmp", dir=path.parent)
    tmp = Path(raw)
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(data)
            f.flush()
            os.fsync(f.fileno())
        if replace:
            os.replace(tmp, path)
        else:
            # Atomic no-clobber publish; unsupported filesystems fail safely.
            os.link(tmp, path)
    finally:
        tmp.unlink(missing_ok=True)


def checked_roots(home, journal):
    home, journal = home.resolve(), journal.resolve()
    if home == journal or home in journal.parents or journal in home.parents:
        raise ValueError("Choose a backup directory separate from the app home.")
    return home, journal


def apply(home, journal, payload, baseline, *, before_write=None):
    home, journal = checked_roots(home, journal)
    if journal.exists():
        raise ValueError("Backup already exists. Use a new backup path or recover the recorded installation.")
    if not baseline:
        for mod in MODS:
            path = home / "mods" / mod
            if path.exists() or path.is_symlink():
                raise ValueError(f"Fresh install collision at {path}. Use the documented upgrade or another app home.")
    files = []
    directories = set()
    for name, data in payload.items():
        target = checked_path(home, name)
        old = baseline.get(name)
        before = None if old is None else sha(old)
        if file_hash(target) != before:
            cause = "collision" if before is None else "baseline mismatch"
            raise ValueError(f"Install {cause} at {target}. No runtime files were changed.")
        files.append({"path": name, "before": before, "after": sha(data)})
        for parent in target.parents:
            if parent == home:
                break
            if not parent.exists():
                rel = parent.relative_to(home).as_posix()
                if rel.startswith("mods/"):
                    directories.add(rel)
    journal.mkdir(parents=True)
    for name, data in baseline.items():
        dest = checked_path(journal / "originals", name)
        write_file(dest, data)
        if file_hash(dest) != sha(data):
            raise ValueError(f"Backup verification failed: {name}")
    metadata = {"version": 1, "home": str(home), "files": files,
                "directories": sorted(directories, key=lambda name: (-name.count("/"), name))}
    write_file(journal / "manifest.json", (json.dumps(metadata, indent=2) + "\n").encode())
    for entry in files:
        name = entry["path"]
        if before_write:
            before_write(name)
        target = checked_path(home, name)
        if file_hash(target) != entry["before"]:
            raise ValueError(f"Target changed during install: {target}. Review the backup journal.")
        write_file(target, payload[name], replace=entry["before"] is not None)
        if file_hash(target) != entry["after"]:
            raise ValueError(f"Install verification failed: {target}. Review the backup journal.")


def recover(home, journal):
    home, journal = checked_roots(home, journal)
    record = json.loads((journal / "manifest.json").read_text(encoding="utf-8"))
    if record["version"] != 1 or Path(record["home"]) != home:
        raise ValueError("Backup does not match this profile.")
    files = record["files"]
    for entry in files:
        name = entry["path"]
        target = checked_path(home, name)
        if file_hash(target) not in (entry["before"], entry["after"]):
            raise ValueError(f"Recovery drift at {target}. No files were reverted.")
        if entry["before"] and file_hash(checked_path(journal / "originals", name)) != entry["before"]:
            raise ValueError(f"Backup hash mismatch: {name}. No files were reverted.")
    directories = [checked_path(home, name, directory=True) for name in record["directories"]]
    for entry in reversed(files):
        name = entry["path"]
        target = checked_path(home, name)
        current = file_hash(target)
        if current == entry["before"]:
            continue
        if current != entry["after"]:
            raise ValueError(f"Target changed during recovery: {target}")
        if entry["before"]:
            backup = checked_path(journal / "originals", name)
            write_file(target, backup.read_bytes(), replace=True)
        else:
            target.unlink()
        if file_hash(target) != entry["before"]:
            raise ValueError(f"Recovery verification failed: {target}")
    for directory in directories:
        if directory.is_dir() and not any(directory.iterdir()):
            directory.rmdir()


def read_runtime(archive, expected_sha):
    if sha(archive.read_bytes()) != expected_sha.upper():
        raise ValueError(f"Archive SHA-256 mismatch: {archive}")
    with zipfile.ZipFile(archive) as bundle:
        names = bundle.namelist()
        if len(names) != len(set(name.casefold() for name in names)):
            raise ValueError("Archive contains duplicate filenames.")
        payload = {name: bundle.read(name) for name in names if runtime_path(name)}
    if (LAYOUT not in payload or any(f"mods/{mod}/mod.json" not in payload for mod in MODS) or
            b"export const PUBLIC_RELEASE_BUILD = true;" not in payload.get("mods/pixel-mine/provider-scope.js", b"")):
        raise ValueError("Expected a complete public Pixel Mine archive.")
    return payload


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=("fresh", "upgrade", "recover"))
    parser.add_argument("--app-home", required=True, type=Path)
    parser.add_argument("--backup", required=True, type=Path)
    parser.add_argument("--archive", type=Path)
    parser.add_argument("--sha256")
    parser.add_argument("--rc7-archive", type=Path)
    args = parser.parse_args()
    try:
        if args.mode == "recover":
            recover(args.app_home, args.backup)
        else:
            if not args.archive or not args.sha256:
                parser.error("fresh and upgrade require --archive and --sha256.")
            payload = read_runtime(args.archive, args.sha256)
            baseline = {}
            if args.mode == "upgrade":
                if not args.rc7_archive:
                    parser.error("upgrade requires the official --rc7-archive.")
                old = read_runtime(args.rc7_archive, RC7_DIGEST)
                changed = {p for p, data in payload.items() if old.get(p) != data}
                if old.keys() - payload.keys() or changed != {*UPGRADE_ORDER}:
                    raise ValueError("Unsupported archive delta. Only an official RC.7-to-RC.8 runtime upgrade is supported.")
                payload = {p: payload[p] for p in UPGRADE_ORDER}
                baseline = {p: old[p] for p in payload if p in old}
            apply(args.app_home, args.backup, payload, baseline)
    except (ValueError, OSError, KeyError, zipfile.BadZipFile, KeyboardInterrupt) as exc:
        parser.exit(1, f"Pixel Mine: {exc or 'Installation interrupted'}. If manifest.json exists in the backup, use recover after reviewing the target.\n")
    print(f"Pixel Mine {args.mode} verified. Keep the backup journal at {args.backup}.")


if __name__ == "__main__":
    main()

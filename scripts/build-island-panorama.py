#!/usr/bin/env python3
"""Deterministically compose the continuous 2560x1024 Sakura Island V3 panorama
from the three approved source PNGs without altering any source pixels:
  x =    0..511   <- mods/pixel-mine/art/experimental/island-background/horizon-left.png (512x1024)
  x =  512..2047  <- mods/pixel-mine/art/experimental/sakura-island-v3.png                (1536x1024)
  x = 2048..2559  <- mods/pixel-mine/art/experimental/island-background/horizon-right.png (512x1024)

Produces a deterministic 8-bit RGB PNG (zero timestamps/tEXt chunks, fixed zlib compression)
so repeated builds produce the exact same SHA-256.
"""

from __future__ import annotations

import argparse
import hashlib
import struct
import zlib
from pathlib import Path
from PIL import Image

REPO_ROOT = Path(__file__).resolve().parent.parent
ART_DIR = REPO_ROOT / "mods" / "pixel-mine" / "art" / "experimental"
LEFT_PATH = ART_DIR / "island-background" / "horizon-left.png"
CENTER_PATH = ART_DIR / "sakura-island-v3.png"
RIGHT_PATH = ART_DIR / "island-background" / "horizon-right.png"
OUT_PATH = ART_DIR / "sakura-island-v3-panorama.png"


def _png_chunk(chunk_type: bytes, data: bytes) -> bytes:
    crc = zlib.crc32(chunk_type + data) & 0xFFFFFFFF
    return struct.pack(">I", len(data)) + chunk_type + data + struct.pack(">I", crc)


def write_deterministic_rgb_png(im: Image.Image, out_path: Path) -> bytes:
    rgb = im.convert("RGB")
    w, h = rgb.size
    raw_pixels = rgb.tobytes()
    stride = w * 3
    # Use Sub filter (type 1) or None filter (type 0); Sub filter is deterministic and compresses well.
    rows = bytearray()
    for y in range(h):
        row = raw_pixels[y * stride : (y + 1) * stride]
        rows.append(0)  # Filter type 0 (None) — simplest, fastest, 100% deterministic
        rows.extend(row)
    comp = zlib.compress(bytes(rows), level=9)
    ihdr = struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)
    png_bytes = (
        b"\x89PNG\r\n\x1a\n"
        + _png_chunk(b"IHDR", ihdr)
        + _png_chunk(b"IDAT", comp)
        + _png_chunk(b"IEND", b"")
    )
    out_path.write_bytes(png_bytes)
    return png_bytes


def build_panorama(out_path: Path = OUT_PATH) -> tuple[Path, str, int]:
    left = Image.open(LEFT_PATH).convert("RGB")
    center = Image.open(CENTER_PATH).convert("RGB")
    right = Image.open(RIGHT_PATH).convert("RGB")

    assert left.size == (512, 1024), f"Unexpected horizon-left size: {left.size}"
    assert center.size == (1536, 1024), f"Unexpected sakura-island-v3 size: {center.size}"
    assert right.size == (512, 1024), f"Unexpected horizon-right size: {right.size}"

    pano = Image.new("RGB", (2560, 1024))
    pano.paste(left, (0, 0))
    pano.paste(center, (512, 0))
    pano.paste(right, (2048, 0))

    # Verify exact pixel preservation before writing
    assert pano.crop((0, 0, 512, 1024)).tobytes() == left.tobytes(), "Left flank pixel mismatch"
    assert pano.crop((512, 0, 2048, 1024)).tobytes() == center.tobytes(), "Center island pixel mismatch"
    assert pano.crop((2048, 0, 2560, 1024)).tobytes() == right.tobytes(), "Right flank pixel mismatch"

    data = write_deterministic_rgb_png(pano, out_path)
    sha = hashlib.sha256(data).hexdigest().upper()
    return out_path, sha, len(data)


def main() -> int:
    parser = argparse.ArgumentParser(description="Build deterministic 2560x1024 Sakura Island V3 panorama.")
    parser.add_argument("--verify", action="store_true", help="Verify existing panorama matches deterministic build.")
    args = parser.parse_args()

    if args.verify:
        if not OUT_PATH.exists():
            print(f"MISSING: {OUT_PATH}")
            return 1
        existing = OUT_PATH.read_bytes()
        tmp = OUT_PATH.with_suffix(".verify.tmp.png")
        try:
            _, sha, size = build_panorama(tmp)
            rebuilt = tmp.read_bytes()
        finally:
            if tmp.exists():
                tmp.unlink()
        if existing != rebuilt:
            print(f"MISMATCH: existing={hashlib.sha256(existing).hexdigest().upper()} rebuilt={sha}")
            return 1
        print(f"OK {OUT_PATH.relative_to(REPO_ROOT)} size={size} sha256={sha}")
        return 0

    out_path, sha, size = build_panorama(OUT_PATH)
    print(f"BUILT {out_path.relative_to(REPO_ROOT)} size={size} sha256={sha}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

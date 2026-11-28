#!/usr/bin/env python3
"""Reproducible dev-only foreground occlusion mask extractor for Sakura Island V3.

Reads ONLY the unmodified approved base map (mods/pixel-mine/art/experimental/sakura-island-v3.png),
verifies its SHA-256, and writes tightly cropped RGBA PNG masks into
mods/pixel-mine/art/experimental/island-occlusion/ with exact source RGB pixels preserved.

No runtime dependencies are added; generated PNGs are checked in alongside declarative metadata
in mods/pixel-mine/world-depth.js.
"""

from pathlib import Path
from PIL import Image, ImageChops, ImageDraw
import hashlib, json, sys

REPO = Path(__file__).resolve().parent.parent
BASE_MAP = REPO / 'mods' / 'pixel-mine' / 'art' / 'experimental' / 'sakura-island-v3.png'
OUT_DIR = REPO / 'mods' / 'pixel-mine' / 'art' / 'experimental' / 'island-occlusion'
EXPECTED_SHA256 = '7356B345D11671ACDF61CD403F129E3E4CBC999C94AFDB6B0B0ACAF35E7DD73E'


def verify_base_map():
    digest = hashlib.sha256(BASE_MAP.read_bytes()).hexdigest().upper()
    if digest != EXPECTED_SHA256:
        raise RuntimeError(f'Base map SHA-256 mismatch: {digest} != {EXPECTED_SHA256}')


def point_in_poly(x, y, poly):
    inside = False
    n = len(poly)
    j = n - 1
    for i in range(n):
        xi, yi = poly[i]
        xj, yj = poly[j]
        if ((yi > y) != (yj > y)) and (x < (xj - xi) * (y - yi) / (yj - yi) + xi):
            inside = not inside
        j = i
    return inside


def flood_exterior(mask_grid, w, h):
    """Return set of (x, y) reachable from border through False pixels."""
    visited = [[False] * w for _ in range(h)]
    stack = []
    for x in range(w):
        if not mask_grid[0][x]:
            visited[0][x] = True
            stack.append((x, 0))
        if not mask_grid[h - 1][x]:
            visited[h - 1][x] = True
            stack.append((x, h - 1))
    for y in range(h):
        if not mask_grid[y][0]:
            visited[y][0] = True
            stack.append((0, y))
        if not mask_grid[y][w - 1]:
            visited[y][w - 1] = True
            stack.append((w - 1, y))
    while stack:
        cx, cy = stack.pop()
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx] and not mask_grid[ny][nx]:
                visited[ny][nx] = True
                stack.append((nx, ny))
    return visited


def fill_small_holes(mask_grid, w, h, max_hole=18):
    """Fill tiny interior gaps (<= max_hole pixels) inside an object silhouette."""
    ext = flood_exterior(mask_grid, w, h)
    seen = [[False] * w for _ in range(h)]
    for y in range(h):
        for x in range(w):
            if mask_grid[y][x] or ext[y][x] or seen[y][x]:
                continue
            comp = []
            stack = [(x, y)]
            seen[y][x] = True
            while stack:
                cx, cy = stack.pop()
                comp.append((cx, cy))
                for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                    if 0 <= nx < w and 0 <= ny < h and not mask_grid[ny][nx] and not ext[ny][nx] and not seen[ny][nx]:
                        seen[ny][nx] = True
                        stack.append((nx, ny))
            if len(comp) <= max_hole:
                for cx, cy in comp:
                    mask_grid[cy][cx] = True


def include_dark_outline(src_px, x0, y0, mask_grid, w, h, max_luma=72):
    """Include the 1-2px dark pixel-art outline pixels directly bordering the foreground silhouette."""
    added = []
    for y in range(h):
        for x in range(w):
            if mask_grid[y][x]:
                continue
            r, g, b = src_px[x0 + x, y0 + y][:3]
            luma = 0.299 * r + 0.587 * g + 0.114 * b
            if luma > max_luma:
                continue
            # Check 4-neighbor contact with existing foreground
            if any(
                0 <= x + dx < w and 0 <= y + dy < h and mask_grid[y + dy][x + dx]
                for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1))
            ):
                added.append((x, y))
    for x, y in added:
        mask_grid[y][x] = True


def remove_isolated_specks(mask_grid, w, h, min_size=12):
    """Remove tiny disconnected noise specks (< min_size pixels)."""
    seen = [[False] * w for _ in range(h)]
    for y in range(h):
        for x in range(w):
            if not mask_grid[y][x] or seen[y][x]:
                continue
            comp = []
            stack = [(x, y)]
            seen[y][x] = True
            while stack:
                cx, cy = stack.pop()
                comp.append((cx, cy))
                for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                    if 0 <= nx < w and 0 <= ny < h and mask_grid[ny][nx] and not seen[ny][nx]:
                        seen[ny][nx] = True
                        stack.append((nx, ny))
            if len(comp) < min_size:
                for cx, cy in comp:
                    mask_grid[cy][cx] = False


def save_mask(src, box, mask_grid, path):
    x0, y0, x1, y1 = box
    w, h = x1 - x0, y1 - y0
    out = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    src_px = src.load()
    out_px = out.load()
    opaque = 0
    for y in range(h):
        for x in range(w):
            if mask_grid[y][x]:
                r, g, b = src_px[x0 + x, y0 + y][:3]
                out_px[x, y] = (r, g, b, 255)
                opaque += 1
    out.save(path, format='PNG')
    return {'file': path.name, 'x': x0, 'y': y0, 'w': w, 'h': h, 'opaquePixels': opaque}


def extract_torii_arch(src):
    # Bounding box tightly framing the curved kasagi roof, vermilion beams, plaque, and shimenawa rope/shide.
    box = (632, 390, 882, 518)
    x0, y0, x1, y1 = box
    w, h = x1 - x0, y1 - y0
    px = src.load()

    # Explicit silhouette polygons verified directly from 2x zoomed zoom_torii.png:
    # 1. Curved kasagi dark purple/charcoal roof + underside
    roof_poly = [
        (636, 393), (664, 398), (716, 403), (757, 404), (798, 403), (850, 398), (876, 393),
        (877, 406), (868, 420), (856, 424), (812, 427), (757, 428), (702, 427), (656, 424),
        (644, 420), (635, 406),
    ]
    # 2. Upper vermilion lintel beam (shimaki / kasagi lower red beam)
    upper_beam_poly = [
        (654, 422), (858, 422), (854, 439), (658, 439),
    ]
    # 3. Center gold-framed plaque (gakuzuka)
    plaque_poly = [
        (745, 432), (769, 432), (769, 464), (745, 464),
    ]
    # 4. Lower horizontal tie beam (nuki) wings + spans (excluding open courtyard window beneath)
    nuki_left_poly = [(658, 455), (701, 455), (701, 470), (658, 470)]
    nuki_right_poly = [(813, 455), (856, 455), (856, 470), (813, 470)]
    nuki_center_poly = [(700, 454), (814, 454), (814, 471), (700, 471)]
    # 5. Pillar capitals connecting upper beam into pillars
    cap_left_poly = [(675, 439), (700, 439), (700, 456), (675, 456)]
    cap_right_poly = [(813, 439), (838, 439), (838, 456), (813, 456)]

    # Shimenawa rope, 3 gold tassels, and 2 white paper shide streamers
    rope_env = [
        (672, 448), (706, 448), (744, 476), (770, 476), (808, 448), (842, 448),
        (842, 466), (808, 506), (788, 514), (726, 514), (706, 506), (672, 466),
    ]

    grid = [[False] * w for _ in range(h)]
    for y in range(h):
        my = y0 + y
        for x in range(w):
            mx = x0 + x
            in_solid = (
                point_in_poly(mx, my, roof_poly)
                or point_in_poly(mx, my, upper_beam_poly)
                or point_in_poly(mx, my, plaque_poly)
                or point_in_poly(mx, my, nuki_left_poly)
                or point_in_poly(mx, my, nuki_right_poly)
                or point_in_poly(mx, my, cap_left_poly)
                or point_in_poly(mx, my, cap_right_poly)
            )
            if in_solid:
                grid[y][x] = True
                continue
            r, g, b = px[mx, my][:3]
            is_vermilion = (r > 115 and r - b > 38 and r >= g + 24)
            is_gold_rope = (r > 115 and g > 85 and r - b > 32) or (r > 195 and g > 165 and b < 155)
            is_white_shide = (r >= 175 and g >= 180 and b >= 195 and g >= r - 8)
            if point_in_poly(mx, my, nuki_center_poly) and (is_vermilion or is_gold_rope):
                grid[y][x] = True
            elif point_in_poly(mx, my, rope_env) and (is_gold_rope or is_white_shide):
                grid[y][x] = True

    fill_small_holes(grid, w, h, max_hole=32)
    include_dark_outline(px, x0, y0, grid, w, h, max_luma=78)
    include_dark_outline(px, x0, y0, grid, w, h, max_luma=62)
    remove_isolated_specks(grid, w, h, min_size=12)
    return box, grid


def extract_pillar(src, x_col0, x_col1, x_base0, x_base1):
    box = (x_base0 - 2, 440, x_base1 + 2, 591)
    x0, y0, x1, y1 = box
    w, h = x1 - x0, y1 - y0
    px = src.load()
    grid = [[False] * w for _ in range(h)]
    # Explicit vermilion column + rounded stone drum base silhouette verified from zoom_torii.png
    poly = [
        (x_col0, 441), (x_col1, 441),
        (x_col1, 552), (x_base1 - 2, 558), (x_base1 - 1, 582),
        (x_base1 - 6, 588), (x_base0 + 6, 588), (x_base0 + 1, 582),
        (x_base0 + 2, 558), (x_col0, 552),
    ]
    for y in range(h):
        my = y0 + y
        for x in range(w):
            mx = x0 + x
            if point_in_poly(mx, my, poly):
                grid[y][x] = True
    include_dark_outline(px, x0, y0, grid, w, h, max_luma=72)
    return box, grid


def extract_bridge_railing(src):
    # Front (south) vermilion posts + curved railings + front arch beam of the Red Arched Bridge.
    # Pale bridge deck planks visible between the horizontal rails stay transparent!
    box = (974, 470, 1150, 532)
    x0, y0, x1, y1 = box
    w, h = x1 - x0, y1 - y0
    px = src.load()
    grid = [[False] * w for _ in range(h)]

    # Envelope strictly covering the south (foreground) railing & arch beam (excluding north railing & deck)
    front_env = [
        (975, 478), (989, 478), (992, 496), (1016, 480), (1046, 472), (1076, 472),
        (1106, 480), (1132, 496), (1135, 478), (1149, 478), (1149, 526), (1131, 526),
        (1116, 520), (1088, 509), (1061, 506), (1034, 509), (1004, 520), (988, 530), (975, 526),
    ]
    # Vertical posts (always solid inside post boxes)
    posts = [
        (975, 478, 988, 524),
        (1018, 481, 1028, 514),
        (1055, 474, 1068, 506),
        (1094, 481, 1104, 514),
        (1136, 478, 1148, 524),
    ]

    for y in range(h):
        my = y0 + y
        for x in range(w):
            mx = x0 + x
            if not point_in_poly(mx, my, front_env):
                continue
            in_post = any(px0 <= mx <= px1 and py0 <= my <= py1 for px0, py0, px1, py1 in posts)
            r, g, b = px[mx, my][:3]
            # Strict vermilion / crimson bridge woodwork & dark post caps (excludes tan deck planks & blue water)
            is_red_wood = (r > 96 and r - b > 34 and r - g > 30)
            is_red_shadow = (r > 72 and r > g + 20 and r > b + 16 and g < 76)
            if in_post and (is_red_wood or is_red_shadow or (r < 95 and g < 86 and b < 115)):
                grid[y][x] = True
            elif is_red_wood or is_red_shadow:
                grid[y][x] = True

    fill_small_holes(grid, w, h, max_hole=6)
    include_dark_outline(px, x0, y0, grid, w, h, max_luma=62)
    remove_isolated_specks(grid, w, h, min_size=12)
    return box, grid


def extract_west_sakura(src):
    # Courtyard West Sakura canopy overhanging west-upper-path & torii-courtyard NW.
    box = (426, 304, 628, 434)
    x0, y0, x1, y1 = box
    w, h = x1 - x0, y1 - y0
    px = src.load()
    grid = [[False] * w for _ in range(h)]

    canopy_env = [
        (500, 304), (586, 306), (618, 336), (627, 368), (624, 404),
        (602, 428), (576, 432), (550, 412), (506, 422), (484, 430),
        (452, 420), (427, 402), (434, 376), (446, 344), (470, 320),
    ]
    for y in range(h):
        my = y0 + y
        for x in range(w):
            mx = x0 + x
            if not point_in_poly(mx, my, canopy_env):
                continue
            r, g, b = px[mx, my][:3]
            is_blossom = (
                (r >= 155 and b >= 115 and r >= g + 16)
                or (r >= 220 and g >= 185 and b >= 195)
                or (r >= 125 and b >= 100 and r - g >= 22 and b - g >= 12)
            )
            if is_blossom:
                grid[y][x] = True

    fill_small_holes(grid, w, h, max_hole=18)
    include_dark_outline(px, x0, y0, grid, w, h, max_luma=62)
    remove_isolated_specks(grid, w, h, min_size=14)
    return box, grid


def main():
    verify_base_map()
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    src = Image.open(BASE_MAP).convert('RGB')

    specs = [
        ('torii-arch', extract_torii_arch(src)),
        ('torii-left-pillar', extract_pillar(src, 678, 698, 671, 705)),
        ('torii-right-pillar', extract_pillar(src, 815, 835, 808, 842)),
        ('red-bridge-railing', extract_bridge_railing(src)),
        ('courtyard-west-sakura', extract_west_sakura(src)),
    ]

    # Empty-scene round-trip proof: compositing all masks onto base map must produce 0 pixel diff!
    composite = src.convert('RGBA')
    results = []
    for name, (box, grid) in specs:
        out_path = OUT_DIR / f'{name}.png'
        meta = save_mask(src, box, grid, out_path)
        results.append(meta)
        with Image.open(out_path) as m_im:
            composite.alpha_composite(m_im, dest=(box[0], box[1]))

    diff = ImageChops.difference(src, composite.convert('RGB'))
    if diff.getbbox() is not None:
        raise RuntimeError('Round-trip empty-scene composite did not match base map pixel-for-pixel!')

    # Optional visual audit sheet if a path is passed as argv[1]
    if len(sys.argv) > 1:
        sheet_path = Path(sys.argv[1])
        sheet_path.parent.mkdir(parents=True, exist_ok=True)
        scale = 2
        pad = 12
        cards = []
        for meta in results:
            with Image.open(OUT_DIR / meta['file']) as m_im:
                mw, mh = m_im.width * scale, m_im.height * scale
                # Cyan/dark checkerboard to expose any halo or stray background pixel immediately
                bg = Image.new('RGBA', (mw, mh), (18, 36, 44, 255))
                bd = ImageDraw.Draw(bg)
                for cy in range(0, mh, 12):
                    for cx in range(0, mw, 12):
                        if ((cx // 12) + (cy // 12)) % 2 == 0:
                            bd.rectangle([cx, cy, cx + 11, cy + 11], fill=(32, 64, 72, 255))
                bg.alpha_composite(m_im.resize((mw, mh), Image.Resampling.NEAREST))
                cards.append((meta['file'], bg.convert('RGB')))
        total_w = max(c[1].width for c in cards) + pad * 2
        total_h = sum(c[1].height + 24 + pad for c in cards) + pad
        sheet = Image.new('RGB', (total_w, total_h), (23, 19, 38))
        sd = ImageDraw.Draw(sheet)
        cy = pad
        for label, card in cards:
            sd.text((pad, cy), label, fill=(255, 224, 102))
            sheet.paste(card, (pad, cy + 18))
            cy += card.height + 24 + pad
        sheet.save(sheet_path)

    print(json.dumps({'baseSha256': EXPECTED_SHA256, 'roundTripMaxDiff': 0, 'masks': results}, indent=2))


if __name__ == '__main__':
    main()

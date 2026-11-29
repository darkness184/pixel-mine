"""Draw the original static pixel illustrations used by the premium cards."""
import argparse
from math import cos, pi, sin
from pathlib import Path
from random import Random

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parents[1] / "mods/pixel-mine/art/cards"
WIDTH, HEIGHT = 160, 106
PALETTES = {
    "thunder": ((157, 77, 242), (227, 189, 255)),
    "golden": ((243, 158, 33), (255, 233, 146)),
    "amber": ((238, 86, 46), (255, 183, 128)),
    "lavender": ((171, 89, 232), (225, 194, 255)),
    "sakura": ((229, 88, 161), (255, 196, 231)),
    "nao-star": ((106, 111, 227), (255, 220, 135)),
    "luna-moon": ((72, 143, 223), (181, 226, 254)),
    "prism-hanfu": ((244, 114, 182), (165, 243, 252)),
}
PRISM_RAINBOW = (
    (255, 107, 139),  # #FF6B8B
    (255, 159, 67),   # #FF9F43
    (255, 209, 102),  # #FFD166
    (122, 229, 130),  # #7AE582
    (56, 189, 248),   # #38BDF8
    (129, 140, 248),  # #818CF8
    (192, 132, 252),  # #C084FC
)


def paint(name, accent, light, seed):
    rng = Random(seed)
    image = Image.new("RGBA", (WIDTH, HEIGHT))
    draw = ImageDraw.Draw(image)

    def tint(a):
        return (*accent, a)

    def gleam(a):
        return (*light, a)

    # Dithered bands give the illustrated stage depth at sidebar scale.
    for y in range(HEIGHT):
        for x in range(WIDTH):
            dx, dy = (x - 80) / 80, (y - 61) / 59
            glow = max(0, 1 - dx * dx - dy * dy)
            level = int(glow * 6 + ((x + y * 3) % 4) / 4)
            if level:
                image.putpixel((x, y), tint(15 + 9 * level))

    def line(points, color, width=1):
        draw.line(points, fill=color, width=width)

    def star(x, y, r=2, alpha=200):
        draw.point((x, y), fill=gleam(alpha))
        if r > 1:
            line([(x - r, y), (x + r, y)], tint(alpha))
            line([(x, y - r), (x, y + r)], gleam(alpha))
            draw.point((x, y), fill=gleam(255))

    def orbit(cx, cy, rx, ry, start, end, alpha, tilt=0):
        pts = []
        for i in range(start, end + 1, 3):
            angle = i * pi / 180
            x, y = cos(angle) * rx, sin(angle) * ry
            pts.append((round(cx + x), round(cy + y + tilt * x)))
        line(pts, tint(alpha), 3)
        line(pts, gleam(min(245, alpha + 35)))

    def lightning(points):
        line(points, tint(106), 5)
        line(points, tint(232), 2)
        line(points, gleam(244))

    # Shadowy stage outlines and the common foot-level energy engraving.
    orbit(80, 85, 61, 12, 0, 360, 134)
    orbit(80, 85, 54, 8, 0, 360, 96)
    orbit(80, 85, 43, 6, 4, 176, 73)
    for side in (-1, 1):
        for i in range(3):
            x = 80 + side * (45 + i * 6)
            line([(x, 85), (x + side * 4, 87), (x + side * 7, 85)], tint(144))

    if name == "thunder":
        for x, y in [(22, 37), (148, 35), (39, 20), (128, 22)]:
            cloud = [(x - 15, y + 4), (x - 12, y), (x - 7, y),
                     (x - 3, y - 5), (x + 7, y - 5), (x + 14, y + 2), (x + 19, y + 4)]
            draw.polygon(cloud, fill=tint(54))
            line(cloud, tint(91))
        points = [(11, 70), (24, 56), (21, 52), (38, 43), (32, 38), (46, 25)]
        lightning(points)
        lightning([(149, 72), (136, 64), (141, 56), (120, 45), (126, 39), (113, 33)])
        line([(38, 43), (43, 49), (51, 47)], tint(204))
        line([(120, 45), (117, 53), (106, 58)], tint(204))
    elif name == "golden":
        # Warm solar lantern rays & floating amber starlight motes (Solar Lantern)
        for angle_deg in (-65, -42, -18, 18, 42, 65):
            rad = angle_deg * pi / 180
            x0, y0 = round(80 + sin(rad) * 28), round(68 - cos(rad) * 16)
            x1, y1 = round(80 + sin(rad) * 64), round(52 - cos(rad) * 38)
            line([(x0, y0), (x1, y1)], tint(105), 3)
            line([(x0, y0), (x1, y1)], gleam(210), 1)
        for lx, ly in [(24, 34), (136, 32), (19, 64), (141, 62), (34, 80), (126, 78)]:
            star(lx, ly, 2, 230)
        orbit(80, 73, 56, 12, 10, 170, 174)
    elif name == "amber":
        orbit(79, 63, 65, 11, 7, 177, 183, -0.30)
        orbit(79, 57, 59, 12, 185, 334, 125, -0.30)
        for x, y in [(29, 29), (121, 27), (136, 43), (21, 60), (118, 68)]:
            draw.polygon([(x - 5, y - 1), (x - 2, y - 1), (x - 3, y - 5), (x, y - 3),
                          (x + 2, y - 6), (x + 3, y - 2), (x + 6, y - 1), (x + 2, y + 3),
                          (x, y + 5)], fill=tint(215))
            line([(x - 2, y + 5), (x + 1, y)], gleam(204))
    elif name == "lavender":
        for x, y in [(16, 29), (112, 37), (22, 57), (122, 62)]:
            w = rng.randrange(15, 25)
            draw.rectangle((x, y, x + w, y + 14), fill=tint(53), outline=tint(182))
            line([(x + 2, y + 3), (x + w - 2, y + 3)], gleam(189))
            for off in [6, 9, 12]:
                line([(x + 3, y + off), (x + rng.randrange(8, w), y + off)], tint(181))
            line([(x + w, y + 14), (x + w + 5, y + 19), (x + w + 10, y + 19)], tint(140))
    elif name == "sakura":
        for x, y in [(23, 32), (38, 53), (124, 35), (138, 62), (33, 75), (118, 75)]:
            for dx, dy in [(0, -3), (-3, -1), (3, -1), (-2, 3), (2, 3)]:
                draw.rectangle((x + dx - 1, y + dy - 1, x + dx + 1, y + dy + 1), fill=tint(200))
            draw.point((x, y), fill=gleam(255))
        orbit(80, 68, 63, 10, 16, 171, 140, 0.22)
    elif name == "nao-star":
        for nodes in [[(14, 50), (25, 30), (42, 35), (50, 54)], [(109, 33), (122, 23), (140, 33), (128, 52), (146, 59)]]:
            line(nodes, tint(179))
            for x, y in nodes:
                star(x, y, 2)
        line([(127, 66), (151, 53)], tint(169), 2)
        star(127, 66, 3)
        orbit(80, 66, 65, 14, 6, 175, 139, -0.19)
    elif name == "prism-hanfu":
        # Subtle 7-color rainbow silk ribbons curving gracefully around the portrait zone.
        for band, rgb in enumerate(PRISM_RAINBOW):
            pts = []
            for i in range(12, 170, 3):
                angle = i * pi / 180
                rx = 66 - band * 2
                ry = 16 + band * 1.2
                x = cos(angle) * rx
                y = sin(angle) * ry
                pts.append((round(80 + x), round(56 + y - 0.14 * x + (band - 3) * 1.1)))
            line(pts, (*rgb, 96), 2)
            line(pts, (*rgb, 158), 1)
        # Luminous pixel butterflies placed cleanly on the left and right flanks.
        for idx, (bx, by) in enumerate([(22, 28), (138, 26), (17, 57), (143, 55), (34, 74), (126, 73)]):
            wing = PRISM_RAINBOW[idx % len(PRISM_RAINBOW)]
            hi = PRISM_RAINBOW[(idx + 3) % len(PRISM_RAINBOW)]
            draw.rectangle((bx - 3, by - 2, bx - 1, by), fill=(*wing, 225))
            draw.rectangle((bx + 1, by - 2, bx + 3, by), fill=(*wing, 225))
            draw.rectangle((bx - 2, by + 1, bx - 1, by + 2), fill=(*hi, 200))
            draw.rectangle((bx + 1, by + 1, bx + 2, by + 2), fill=(*hi, 200))
            draw.point((bx, by), fill=gleam(255))
            draw.point((bx, by + 1), fill=gleam(220))
    else:
        # Paint a crescent via pixel masks so the inner cutout keeps the backdrop.
        for y in range(20, 47):
            for x in range(117, 144):
                if (x - 130)**2 + (y - 33)**2 <= 145 and (x - 135)**2 + (y - 29)**2 > 112:
                    image.putpixel((x, y), gleam(236))
        orbit(80, 64, 63, 13, 4, 177, 171, 0.26)
        orbit(80, 64, 59, 13, 184, 349, 107, 0.26)
        star(25, 37, 4)
        star(146, 64, 3)

    for i in range(36):
        x, y = rng.randint(10, 149), rng.randint(22, 91)
        if 51 < x < 109 and y > 37:
            continue
        star(x, y, 2 if i % 6 == 0 else 1, rng.randint(94, 221))

    for y in range(94, HEIGHT):
        for x in range(WIDTH):
            r, g, b, a = image.getpixel((x, y))
            image.putpixel((x, y), (r, g, b, round(a * (HEIGHT - 1 - y) / 12)))
    image.save(OUT / f"{name}.png", optimize=True)


# Shared 12 px cells. Each symbol is original pixel artwork, with no font dependency.
EMBLEMS = {
    "thunder": [
        "......##....", ".....##.....", "....##......", "...##.......",
        "..##........", "..#######...", ".....###....", "....###.....",
        "...###......", "...##.......", "..##........", "..#.........",
    ],
    "golden": [
        ".....##.....", "....####....", "...######...", "..########..",
        "...#.##.#...", "...######...", "...######...", "...#.##.#...",
        "..########..", "...######...", "....####....", "............",
    ],
    "amber": [
        ".###....###.", "..###..###..", "...######...", "....####....",
        ".....##.....", "....####....", ".#.##..##.#.", "..##....##..",
        ".####..####.", ".#..#..#..#.", "............", "............",
    ],
    "lavender": [
        "............", ".##########.", ".#........#.", ".#.##.....#.",
        ".#...####.#.", ".#.##.....#.", ".#........#.", ".##########.",
        "..#......#..", ".###..#####.", "############", "............",
    ],
    "sakura": [
        ".....##.....", "....####....", ".##.####.##.", "############",
        "############", "..########..", "...##..##...", "..###..###..",
        "..########..", "..###..###..", "...#....#...", "............",
    ],
    "nao-star": [
        ".....##.....", ".....##.....", "....####....", "....####....",
        "############", ".##########.", "..########..", "...######...",
        "...######...", "..###..###..", "..##....##..", "..#......#..",
    ],
    "luna-moon": [
        ".....####...", "...####.....", "..####......", ".####.......",
        ".####.......", ".####.......", ".#####......", ".######...#.",
        "..#######.#.", "...#######..", "....#####...", "............",
    ],
    "prism-hanfu": [
        "............", ".###....###.", "#####..#####", "#####..#####",
        "#####..#####", ".#####.####.", "..########..", ".####..####.",
        ".####..####.", "..###..###..", "...#....#...", "............",
    ],
}


def paint_frame(name, accent, light):
    w, h = 160, 194
    frame = Image.new("RGBA", (w, h))
    draw = ImageDraw.Draw(frame)
    rx, by = w - 1, h - 1
    mid = w // 2
    # Independent transparent bevel and ornament layer. Keep all decoration
    # within a narrow margin so it never sits underneath live text or controls.
    silhouette = [(0, 10), (10, 0), (rx - 10, 0), (rx, 10), (rx, by - 10),
                  (rx - 10, by), (10, by), (0, by - 10), (0, 10)]
    draw.line(silhouette, fill=(*accent, 145), width=3)
    inner = [(3, 12), (12, 3), (rx - 12, 3), (rx - 3, 12), (rx - 3, by - 12),
             (rx - 12, by - 3), (12, by - 3), (3, by - 12), (3, 12)]
    draw.line(inner, fill=(*light, 75))
    for x, y, xs, ys in [(0, 0, 1, 1), (rx, 0, -1, 1), (0, by, 1, -1), (rx, by, -1, -1)]:
        def corner(points):
            return [(x + dx * xs, y + dy * ys) for dx, dy in points]
        draw.line(corner([(1, 22), (1, 11), (11, 1), (30, 1)]), fill=(*accent, 231), width=2)
        draw.line(corner([(2, 15), (2, 11), (11, 2), (21, 2)]), fill=(*light, 244))
        draw.line(corner([(4, 11), (11, 4), (17, 4)]), fill=(*light, 154))
        draw.line(corner([(7, 9), (9, 7)]), fill=(*light, 200))
    for y in (1, by - 1):
        draw.line([(mid - 19, y), (mid + 19, y)], fill=(*accent, 135))
        draw.line([(mid - 7, y), (mid + 7, y)], fill=(*light, 217))
    if name == "prism-hanfu":
        # Iridescent 7-color prism filigree strictly on the top and bottom outer rails.
        for i, rgb in enumerate(PRISM_RAINBOW):
            x0 = mid - 28 + i * 8
            for y in (0, 1, by - 1, by):
                draw.line([(x0, y), (x0 + 6, y)], fill=(*rgb, 205 if y in (1, by - 1) else 155))
    frame.save(OUT / f"{name}-frame.png", optimize=True)


def paint_emblems():
    atlas = Image.new("RGBA", (12 * len(EMBLEMS), 12))
    for i, (name, rows) in enumerate(EMBLEMS.items()):
        accent, light = PALETTES[name]
        for y, row in enumerate(rows):
            for x, pixel in enumerate(row):
                if pixel == "#":
                    color = light if y <= 7 else accent
                    atlas.putpixel((12 * i + x, y), (*color, 255))
    atlas.save(OUT / "emblems.png", optimize=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Build Pixel Mine Premium RPG Card artwork.")
    parser.add_argument("--only", action="append", help="Only regenerate specified character card(s) plus emblems.png.")
    args = parser.parse_args()
    selected = set(args.only) if args.only else None
    OUT.mkdir(parents=True, exist_ok=True)
    for i, (name, colors) in enumerate(PALETTES.items(), start=1):
        if selected and name not in selected:
            continue
        paint(name, *colors, seed=1900 + i)
        paint_frame(name, *colors)
    paint_emblems()

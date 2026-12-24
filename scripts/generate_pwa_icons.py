#!/usr/bin/env python3
"""Generate the local PWA icons from the CS Pro DB brand mark."""
from pathlib import Path

from PIL import Image, ImageDraw

PROJECT = Path(__file__).resolve().parent.parent
OUT = PROJECT / "assets" / "icons"
OUT.mkdir(parents=True, exist_ok=True)
BG = (11, 15, 21, 255)
ORANGE = (255, 122, 26, 255)
CYAN = (53, 214, 242, 255)


def draw_icon(size: int, maskable: bool) -> Image.Image:
    scale = 4
    canvas_size = size * scale
    image = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)

    if maskable:
        draw.rectangle((0, 0, canvas_size, canvas_size), fill=BG)
    else:
        radius = round(canvas_size * 0.22)
        draw.rounded_rectangle((0, 0, canvas_size - 1, canvas_size - 1), radius=radius, fill=BG)

    center = canvas_size / 2
    ring_radius = canvas_size * 17 / 64
    stroke = max(1, round(canvas_size * 3 / 64))
    line_outer = canvas_size * 8 / 64
    line_inner = canvas_size * 21 / 64

    # Crosshair arms, matching the inline SVG brand mark.
    for start, end in (
        ((center, line_outer), (center, line_inner)),
        ((center, canvas_size - line_outer), (center, canvas_size - line_inner)),
        ((line_outer, center), (line_inner, center)),
        ((canvas_size - line_outer, center), (canvas_size - line_inner, center)),
    ):
        draw.line((start, end), fill=ORANGE, width=stroke)

    draw.ellipse(
        (center - ring_radius, center - ring_radius, center + ring_radius, center + ring_radius),
        outline=ORANGE,
        width=stroke,
    )
    dot_radius = canvas_size * 3 / 64
    draw.ellipse(
        (center - dot_radius, center - dot_radius, center + dot_radius, center + dot_radius),
        fill=CYAN,
    )

    return image.resize((size, size), Image.Resampling.LANCZOS)


for filename, size, maskable in (
    ("icon-192.png", 192, False),
    ("icon-512.png", 512, False),
    ("icon-maskable-512.png", 512, True),
    ("apple-touch-icon.png", 180, True),
):
    icon = draw_icon(size, maskable)
    icon.save(OUT / filename, optimize=True)
    print(OUT / filename, icon.size)

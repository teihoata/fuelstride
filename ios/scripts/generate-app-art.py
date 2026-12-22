#!/usr/bin/env python3
"""Draws the app icon layers and the launch screen art: the double chevron over field.dawn.

Run from the repo root with numpy and Pillow installed. The colours and the glyph are read from
the generated Swift tokens, so the art follows design/.
"""
import pathlib
import re

import numpy as np
from PIL import Image, ImageDraw

ROOT = pathlib.Path(__file__).resolve().parents[1]
DESIGN = ROOT / "FuelstrideKit/Sources/FuelstrideDesign"
RESOURCES = ROOT / "Fuelstride/Resources"
ICON_ASSETS = RESOURCES / "AppIcon.icon/Assets"
CATALOG = RESOURCES / "Assets.xcassets"


def dawn(mode):
    text = (DESIGN / "GeneratedFields.swift").read_text()
    block = text[text.index("let dawn") :]
    values = re.search(mode + r": \[([^\]]+)\]", block).group(1)
    return [np.array([(int(v, 16) >> s) & 255 for s in (16, 8, 0)], float) for v in values.split(",")]


def chevron_paths():
    """The app mark's filled paths on the 24 grid, flattened to polygons."""
    source = (ROOT.parent / "design/src/glyphs.ts").read_text()
    block = source[source.index("const TRAIN_FILLED") : source.index("const FLAME_OUTER")]
    return re.findall(r"'(M[^']+Z)'", block)


def flatten(path):
    tokens = re.findall(r"[MLCZ]|-?\d+(?:\.\d+)?", path)
    points, i, command = [], 0, ""
    while i < len(tokens):
        if tokens[i] in "MLCZ":
            command = tokens[i]
            i += 1
            continue
        if command in "ML":
            points.append((float(tokens[i]), float(tokens[i + 1])))
            i += 2
        else:
            p0 = np.array(points[-1])
            p1, p2, p3 = (np.array([float(tokens[i + k]), float(tokens[i + k + 1])]) for k in (0, 2, 4))
            for t in np.linspace(0, 1, 40)[1:]:
                p = (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t**2 * p2 + t**3 * p3
                points.append((p[0], p[1]))
            i += 6
    return points


def field(width, height, colours):
    """Deep in the lower leading corner, through mid and the warm middle, to the highlight."""
    deep, mid, vivid, highlight = colours
    y, x = np.mgrid[0:height, 0:width].astype(float)
    x /= width - 1
    y /= height - 1
    t = np.clip((x + (1 - y)) / 2, 0, 1)
    stops = [0.0, 0.36, 0.76, 1.0]
    channels = [np.interp(t, stops, [c[i] for c in (deep, mid, vivid, highlight)]) for i in range(3)]
    return np.stack(channels, axis=-1)


def mark(width, height, mark_width, supersample=4):
    """A white chevron mask, centred."""
    big = Image.new("L", (width * supersample, height * supersample), 0)
    draw = ImageDraw.Draw(big)
    scale = mark_width * supersample / 17.6
    for path in chevron_paths():
        draw.polygon(
            [(big.width / 2 + (px - 12) * scale, big.height / 2 + (py - 12) * scale) for px, py in flatten(path)],
            fill=255,
        )
    return big.resize((width, height), Image.LANCZOS)


def save(array, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(np.clip(array + 0.5, 0, 255).astype(np.uint8), "RGB").save(path, optimize=True)


def main():
    light, dark = dawn("light"), dawn("dark")
    dark_icon = [c * 0.82 for c in dark]
    save(field(1024, 1024, light), ICON_ASSETS / "dawn.png")
    save(field(1024, 1024, dark_icon), ICON_ASSETS / "dawn-dark.png")
    grey = field(1024, 1024, dark) @ np.array([0.2126, 0.7152, 0.0722]) * 0.45
    save(np.repeat(grey[..., None], 3, axis=2), ICON_ASSETS / "dawn-tinted.png")

    white = Image.new("RGBA", (1024, 1024), (255, 255, 255, 0))
    white.putalpha(mark(1024, 1024, 600))
    white.save(ICON_ASSETS / "chevron.png", optimize=True)

    # The launch field is stretched to fill any screen; the mark stays at its own size on top.
    for name, colours in (("light", light), ("dark", dark)):
        save(field(390, 844, colours), CATALOG / f"LaunchField.imageset/launch-field-{name}.png")
    for scale in (1, 2, 3):
        size = 160 * scale
        image = Image.new("RGBA", (size, size), (255, 255, 255, 0))
        image.putalpha(mark(size, size, size * 0.9))
        image.save(CATALOG / f"LaunchMark.imageset/launch-mark@{scale}x.png", optimize=True)


if __name__ == "__main__":
    main()

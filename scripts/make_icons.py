#!/usr/bin/env python3
"""Draw opaque Yardage Book icons. Maskable art stays inside the center 80% circle."""

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1] / "icons"
BG = (36, 92, 69)  # #245C45, full-bleed, no rounded corners
WHITE = (255, 255, 255)


def draw(size: int, safe: bool) -> Image.Image:
    img = Image.new("RGB", (size, size), BG)
    draw = ImageDraw.Draw(img)
    # Keep the flag and ball inside a centered square. Maskable icons use a
    # smaller square so the artwork sits inside the 80% safe-zone circle.
    inset = 0.30 if safe else 0.16
    left = int(size * inset)
    top = int(size * inset)
    span = size - left * 2
    pole_w = max(2, int(size * (0.028 if safe else 0.034)))
    pole_x = left + int(span * 0.30)
    pole_top = top + int(span * 0.08)
    pole_bot = top + int(span * 0.72)
    draw.line([(pole_x, pole_top), (pole_x, pole_bot)], fill=WHITE, width=pole_w)
    flag_top = pole_top + int(span * 0.02)
    flag_mid = pole_top + int(span * 0.20)
    flag_bot = pole_top + int(span * 0.36)
    flag_tip = pole_x + int(span * (0.46 if safe else 0.52))
    draw.polygon([(pole_x, flag_top), (flag_tip, flag_mid), (pole_x, flag_bot)], fill=WHITE)
    radius = max(2, int(size * (0.045 if safe else 0.055)))
    cx = pole_x + int(span * 0.34)
    cy = pole_bot + int(span * 0.08)
    draw.ellipse([cx - radius, cy - radius, cx + radius, cy + radius], fill=WHITE)
    return img


def assert_safe(img: Image.Image) -> None:
    size = img.width
    center = (size - 1) / 2
    limit = size * 0.40
    pixels = img.load()
    for y in range(size):
        for x in range(size):
            if pixels[x, y] == BG:
                continue
            dx = x - center
            dy = y - center
            if (dx * dx + dy * dy) ** 0.5 > limit + 0.5:
                raise SystemExit(f"Maskable pixel outside safe zone at {x},{y}")


def opaque(img: Image.Image) -> None:
    if img.mode != "RGB":
        raise SystemExit("Icon must be opaque RGB with no alpha")


def main() -> None:
    ROOT.mkdir(parents=True, exist_ok=True)
    regular = {
        192: "icon-192.png",
        512: "icon-512.png",
        180: "apple-touch-icon.png",
        1024: "icon-1024.png",
    }
    for size, name in regular.items():
        img = draw(size, safe=False)
        opaque(img)
        img.save(ROOT / name, "PNG")
    maskable = draw(512, safe=True)
    opaque(maskable)
    assert_safe(maskable)
    maskable.save(ROOT / "icon-512-maskable.png", "PNG")
    print("wrote icons")


if __name__ == "__main__":
    main()

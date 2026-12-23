"""Draws the placeholder pictures for Learn mode (assets/learn).

Run: python3 scripts/make-learn-placeholders.py
Replace the PNGs with real photos or stills (same file names, 4:3) when they
are ready; nothing else needs to change.
"""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parent.parent / "assets" / "learn"
SIZE = (960, 720)
TEAL = (0, 171, 147)
SAND = (174, 165, 152)
INK = (28, 28, 30)
PAPER = (250, 247, 242)

CARDS = {
    "how-to-play": ("One letter", "A list of categories"),
    "signing": ("Sign to the camera", "Hands and face in view"),
    "fingerspelling": ("B - E - A - R", "Spell it letter by letter"),
    "signs": ("BEAR", "Or use the sign"),
}


def font(size: int) -> ImageFont.ImageFont:
    for name in ("/System/Library/Fonts/Helvetica.ttc", "/System/Library/Fonts/SFNS.ttf", "DejaVuSans-Bold.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default()


def card(name: str, title: str, caption: str) -> None:
    image = Image.new("RGB", SIZE, PAPER)
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle((40, 40, SIZE[0] - 40, SIZE[1] - 40), radius=48, outline=TEAL, width=12)
    draw.rounded_rectangle((90, 90, SIZE[0] - 90, 430), radius=32, fill=SAND)
    draw.text((SIZE[0] / 2, 260), title, font=font(84), fill=INK, anchor="mm")
    draw.text((SIZE[0] / 2, 520), caption, font=font(48), fill=INK, anchor="mm")
    draw.text((SIZE[0] / 2, 620), "Placeholder picture", font=font(30), fill=TEAL, anchor="mm")
    OUT.mkdir(parents=True, exist_ok=True)
    image.save(OUT / f"{name}.png", optimize=True)


if __name__ == "__main__":
    for name, (title, caption) in CARDS.items():
        card(name, title, caption)
    print(f"Wrote {len(CARDS)} pictures to {OUT}")

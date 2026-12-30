#!/usr/bin/env python3
"""Cut the bone picture into the three small pieces the wide buttons are drawn with.

Reads   assets/marley2/bone.png   (full-size original, transparent, not bundled)
Writes  assets/buttons/bone-left.png, bone-middle.png, bone-right.png

The ends keep their shape and only the middle stretches, so the bone fits any width.
If the pieces change shape, update END_RATIO in src/components/BoneArt.tsx to the printed value.
Needs Pillow and imagequant:  python3 -m pip install Pillow imagequant
Run from the project root:  python3 scripts/make-bone.py
"""
from pathlib import Path

import imagequant
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "buttons"
HEIGHT = 240  # a one-line button is at most 76 dp tall, on a 3x screen
END = 0.28  # width of each end, as a share of the whole bone: past the knobs and the shine
MIDDLE = 32


def save(image: Image.Image, name: str) -> None:
    target = OUT / f"{name}.png"
    imagequant.quantize_pil_image(image, dithering_level=0.6, max_colors=256).save(target, optimize=True)
    print(target.relative_to(ROOT), image.size, target.stat().st_size, "bytes")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    bone = Image.open(ROOT / "assets" / "marley2" / "bone.png").convert("RGBA")
    # The empty area has a faint haze. Clear it, then trim to the bone.
    bone.putalpha(bone.getchannel("A").point(lambda v: 0 if v < 24 else v))
    bone = bone.crop(bone.getbbox())
    bone = bone.resize((round(bone.width * HEIGHT / bone.height), HEIGHT), Image.LANCZOS)
    end = round(bone.width * END)
    save(bone.crop((0, 0, end, HEIGHT)), "bone-left")
    save(bone.crop((bone.width - end, 0, bone.width, HEIGHT)), "bone-right")
    # The middle fades from the column where the left end stops to the one where the right end starts.
    a = bone.crop((end, 0, end + 1, HEIGHT)).resize((MIDDLE, HEIGHT))
    b = bone.crop((bone.width - end - 1, 0, bone.width - end, HEIGHT)).resize((MIDDLE, HEIGHT))
    fade = Image.new("L", (MIDDLE, 1))
    fade.putdata([round(255 * x / (MIDDLE - 1)) for x in range(MIDDLE)])
    save(Image.composite(b, a, fade.resize((MIDDLE, HEIGHT))), "bone-middle")
    print("END_RATIO", end, "/", HEIGHT)


if __name__ == "__main__":
    main()

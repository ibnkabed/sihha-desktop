"""Sihha's icon, the phone app's own heart: free of its white ground for Windows and the page, on a white tile for a Mac.

    python tools/make_icons.py     ->  app/assets/app.ico and app.png, app/static/img/logo.png, mac/icon.png, docs/icon.png
"""
import io
import struct
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
SIZES = (16, 20, 24, 32, 40, 48, 64, 72, 96, 128, 144, 256)


def heart() -> Image.Image:
    """The ground is what can be reached from a corner through white; the heart's own white lights stay."""
    image = Image.open(ROOT / "tools" / "icon-source.png").convert("RGB")
    filled = image.copy()
    for corner in ((0, 0), (1023, 0), (0, 1023), (1023, 1023)):
        ImageDraw.floodfill(filled, corner, (0, 255, 0), thresh=60)
    ground = Image.new("RGB", image.size, (0, 255, 0))
    mask = ImageChops.difference(filled, ground).convert("L").point(lambda v: 255 if v else 0)
    mask = mask.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1))
    image.putalpha(mask)
    cut = image.crop(mask.getbbox())
    side = max(cut.size)
    square = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    square.paste(cut, ((side - cut.width) // 2, (side - cut.height) // 2))
    return square


def frame(image: Image.Image) -> bytes:
    if image.width == 256:
        out = io.BytesIO()
        image.save(out, "PNG")
        return out.getvalue()
    w = image.width
    pixels = image.transpose(Image.FLIP_TOP_BOTTOM).tobytes("raw", "BGRA")
    mask = bytes(((w + 31) // 32) * 4 * w)
    return struct.pack("<IiiHHIIiiII", 40, w, w * 2, 1, 32, 0, len(pixels) + len(mask), 0, 0, 0, 0) + pixels + mask


def main() -> None:
    art = heart()

    def at(size: int) -> Image.Image:
        return art.resize((size, size), Image.LANCZOS)
    place, head, body = 6 + 16 * len(SIZES), struct.pack("<HHH", 0, 1, len(SIZES)), b""
    for size in SIZES:
        data = frame(at(size))
        head += struct.pack("<BBBBHHII", size % 256, size % 256, 0, 0, 1, 32, len(data), place + len(body))
        body += data
    for folder in ("app/assets", "docs", "mac"):
        (ROOT / folder).mkdir(parents=True, exist_ok=True)
    (ROOT / "app/assets/app.ico").write_bytes(head + body)
    at(512).save(ROOT / "app/assets/app.png")
    at(256).save(ROOT / "app/static/img/logo.png")
    at(256).save(ROOT / "docs/icon.png")
    tile = Image.new("RGBA", (4096, 4096), (0, 0, 0, 0))                # a Mac tile: 824 of 1024, round corners
    ImageDraw.Draw(tile).rounded_rectangle((400, 400, 3695, 3695), 740, (255, 255, 255, 255))
    tile = tile.resize((1024, 1024), Image.LANCZOS)
    tile.alpha_composite(at(640), (192, 200))
    tile.save(ROOT / "mac/icon.png")


if __name__ == "__main__":
    main()

"""Writes app/static/css/light/: the same styles with every colour turned over, lightness for darkness with its hue kept.

    python tools/make_light.py            after any change in app/static/css
    python tools/make_light.py --check    fails when a light file is not up to date

A filter on the page would do the same in one line, but WebKit does not draw it everywhere. `tone` in api.js is the
same sum, for the colours the scripts write."""
import re
import sys
from pathlib import Path

CSS = Path(__file__).resolve().parents[1] / "app" / "static" / "css"
COLOUR = re.compile(r"(%23|#)([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3})\b|rgba?\(([^()]*)\)", re.I)


def turn(r: float, g: float, b: float) -> tuple:
    """invert(1) then hue-rotate(180deg), as the CSS filters define them."""
    r, g, b = 255 - r, 255 - g, 255 - b
    rows = ((-.574, 1.43, .144), (.426, .43, .144), (.426, 1.43, -.856))
    return tuple(max(0, min(255, int(x * r + y * g + z * b + .5))) for x, y, z in rows)


def one(m: re.Match) -> str:
    if m[2]:
        h = m[2] if len(m[2]) > 3 else "".join(c * 2 for c in m[2])
        return m[1] + "%02x%02x%02x" % turn(*(int(h[i:i + 2], 16) for i in (0, 2, 4))) + h[6:]
    parts = re.split(r"[\s,/]+", m[3].strip())
    return f"rgba({','.join(map(str, turn(*map(float, parts[:3]))))},{parts[3] if len(parts) > 3 else 1})"


def light(css: str) -> str:
    assert not re.search(r"hsla?\(|:\s*(white|black)\b", css), "a colour written in a way this does not read"
    kept = re.split(r"(html\.light[^{]*\{[^}]*\})", css)          # what is written for the light look alone stays
    turned = "".join(p if p.startswith("html.light") else COLOUR.sub(one, p).replace("color-scheme:dark", "color-scheme:light") for p in kept)
    return re.sub(r"(url\(['\"]?)\.\./", r"\1../../", turned)        # one folder further in


def files() -> dict:
    return {CSS / "light" / f.name: light(f.read_text(encoding="utf-8")) for f in sorted(CSS.glob("*.css")) if f.name != "fonts.css"}


if __name__ == "__main__":
    old = [p.name for p, text in files().items() if not p.exists() or p.read_text(encoding="utf-8") != text]
    if "--check" in sys.argv:
        sys.exit(f"run tools/make_light.py: {old}" if old else 0)
    (CSS / "light").mkdir(exist_ok=True)
    for path, text in files().items():
        path.write_text(text, encoding="utf-8", newline="\n")
    print(old or "up to date")

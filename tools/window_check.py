"""CI only: opens the built app as a user would, uses it, closes it, and looks at what it left on the disk.

    python tools/window_check.py <the built program> <folder for the pictures>

It needs a machine of its own (CI), since it turns «open when the computer starts» on and off.
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import make_sample

MAC = sys.platform == "darwin"
sys.stdout.reconfigure(encoding="utf-8")
if not os.environ.get("CI"):
    sys.exit("This check runs on a cloud machine only.")
PROGRAM, PICTURES = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve()
PICTURES.mkdir(parents=True, exist_ok=True)
WORK = Path(tempfile.mkdtemp())
SAMPLE = WORK / "sample"
make_sample.main(str(SAMPLE))
LOOK = "({lang: document.documentElement.lang, title: document.title, light: document.documentElement.classList.contains('light')," \
       " over: document.documentElement.scrollWidth - innerWidth, wide: innerWidth, high: innerHeight, font: document.fonts.check('700 16px Cairo')," \
       " tests: document.getElementById('stat-results')?.textContent, rings: document.querySelectorAll('.week-tile svg').length," \
       " auto: !!document.querySelector('[data-set=auto] .on[data-v=on]'), said: document.querySelector('.say')?.textContent || ''})"


def call(name: str, *args) -> str:
    """Asks the program through the page, as its buttons do, and leaves the answer where a later step can wait for it."""
    return f"window.answer = undefined, window.Sihha.call({', '.join(json.dumps(a) for a in (name, *args))}).then(a => {{ window.answer = {{ of: a }}; }}), 1"


def environment(data: Path) -> dict:
    return os.environ | {"SIHHA_DATA": str(data)}


def use(data: Path, steps: list, during=None) -> list:
    """One opening of the app: the answers of its steps."""
    talk = Path(tempfile.mkdtemp(dir=WORK))
    (talk / "steps.json").write_text(json.dumps(steps), encoding="utf-8")
    began = time.time()
    app = subprocess.Popen([str(PROGRAM), "--check", str(talk)], env=environment(data))
    try:
        if during:
            during(app)
        code = app.wait(150)
    except subprocess.TimeoutExpired:
        for name in ("done.txt", "results.json", "stacks.txt"):
            print(name, (talk / name).read_text(encoding="utf-8")[:6000] if (talk / name).exists() else "missing")
        print("log", (data / "sihha.log").read_text(encoding="utf-8") if (data / "sihha.log").exists() else "none", flush=True)
        raise
    finally:
        app.poll() is None and app.kill()
    answers = json.loads((talk / "results.json").read_text(encoding="utf-8"))
    for picture in talk.glob("*.png"):
        shutil.copy(picture, PICTURES / picture.name)
    print(f"{time.time() - began:.1f} s", json.dumps(answers, ensure_ascii=False)[:900])
    stacks = (talk / "stacks.txt").read_text(encoding="utf-8") if (talk / "stacks.txt").exists() else ""
    log = data / "sihha.log"
    if stacks or log.exists():
        print("stacks and log:", stacks, log.read_text(encoding="utf-8") if log.exists() else "")
    assert code == 0, code
    assert not any(isinstance(a, dict) and "error" in a for a in answers), answers
    return answers


def starts_with_the_computer() -> bool:
    if MAC:
        return (Path.home() / "Library/LaunchAgents/io.github.ibnkabed.sihhadesktop.plist").exists()
    import winreg
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, r"Software\Microsoft\Windows\CurrentVersion\Run") as key:
            return str(PROGRAM).lower() in winreg.QueryValueEx(key, "Sihha Desktop")[0].lower()
    except FileNotFoundError:
        return False


DONE = {"until": "window.answer !== undefined", "js": "window.answer.of", "wait": .2}
RINGS = "document.querySelectorAll('.week-tile svg').length === 8"

# 1. The first opening: English, dark, empty; the book and Apple Health's file come in; every page has the program behind it.
data = WORK / "data"
first = use(data, [{"js": LOOK, "picture": "01-first-start", "wait": 1.5}, {"js": call("restore_from", str(SAMPLE / "book-en.json"))}, DONE,
                   {"js": call("read", str(SAMPLE / "export.zip"))}, {"js": "window.Sihha.watch(), 1"}, DONE, {"until": RINGS, "js": LOOK, "wait": .5},
                   *({"open": p, "js": LOOK} for p in ("results", "upcoming", "supplements", "protocol", "profile", "labs", "settings", "index"))])
assert (first[0]["lang"], first[0]["title"], first[0]["light"], first[0]["tests"], first[0]["rings"]) == ("en", "Sihha", False, "0", 0), first[0]
assert first[2] is True and first[5]["said"] == "done" and first[5]["last"] == "2026-12-26" and first[6]["rings"] == 8, first
assert all(a["over"] <= 0 and a["font"] for a in first if isinstance(a, dict) and "over" in a), first
assert first[-1]["tests"] == "13", first[-1]

# 2. The second opening: what was saved; Arabic, the light look and opening with the computer are kept and taken back.
on_off = {}


def watch(app):
    """While the window is open: a second start must end by itself and leave the first one alone."""
    time.sleep(9)
    on_off["second"] = subprocess.run([str(PROGRAM)], env=environment(data), timeout=60).returncode if not MAC else 0
    on_off["alive"] = app.poll() is None
    on_off["auto"] = starts_with_the_computer()


again = use(data, [
    {"until": RINGS, "js": LOOK},
    {"open": "settings", "js": "document.querySelector('[data-set=auto] [data-v=on]').click(), document.querySelector('[data-set=look] [data-v=light]').click(), 1", "wait": 1},
    {"js": "document.querySelector('[data-set=lang] [data-v=ar]').click(), 1", "wait": 1}, {"js": "1", "wait": 14},
    {"until": "window.Sihha.ready === true", "js": LOOK}, {"js": "document.querySelector('[data-set=auto] [data-v=\"\"]').click(), 1", "wait": 1}], watch)
assert again[0]["tests"] == "13", again[0]
assert (again[4]["lang"], again[4]["light"], again[4]["auto"]) == ("ar", True, True), again[4]
assert on_off == {"second": 0, "alive": True, "auto": True}, on_off
assert not starts_with_the_computer()
third = use(data, [{"until": RINGS, "js": LOOK}])[0]
assert (third["lang"], third["light"], third["title"]) == ("ar", True, "صحة"), third

# 3. An unreadable file is kept and said, never written over in silence.
broken = WORK / "broken"
broken.mkdir()
(broken / "book.json").write_text('{"results": [{"na', encoding="utf-8")
told = use(broken, [{"js": LOOK}])[0]
assert "could not be read" in told["said"] and len(list(broken.glob("unreadable-*.json"))) == 1, told

# 4. Closed by the user's own hand: the window's X, or Quit on a Mac.
app = subprocess.Popen([str(PROGRAM)], env=environment(data))
time.sleep(12)
assert app.poll() is None
if MAC:
    from AppKit import NSRunningApplication
    running = NSRunningApplication.runningApplicationWithProcessIdentifier_(app.pid)
    assert running and running.terminate()
else:
    import ctypes
    from ctypes import wintypes
    user, found = ctypes.windll.user32, []

    @ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
    def each(handle, _):
        title, kind, box = ctypes.create_unicode_buffer(200), ctypes.create_unicode_buffer(200), wintypes.RECT()
        user.GetWindowTextW(handle, title, 200)
        if title.value == "Sihha":
            user.GetClassNameW(handle, kind, 200)
            user.GetWindowRect(handle, ctypes.byref(box))
            found.append({"handle": handle, "class": kind.value, "visible": bool(user.IsWindowVisible(handle)), "zoomed": bool(user.IsZoomed(handle)),
                          "box": (box.left, box.top, box.right, box.bottom)})
        return True
    user.EnumWindows(each, 0)
    print("windows", found, "saved", json.loads((data / "settings.json").read_text(encoding="utf-8")).get("window"))
    shown = [w for w in found if w["visible"]]
    assert len(shown) == 1, found
    assert shown[0]["zoomed"], "the window does not fill the screen"
    handle = shown[0]["handle"]
    ctypes.windll.user32.PostMessageW(handle, 0x10, 0, 0)          # WM_CLOSE
assert app.wait(30) == 0
assert len(json.loads((data / "book.json").read_text(encoding="utf-8"))["results"]) == 13

# 5. The pictures, every screen the app's page and video need.
ONE = "document.querySelector('.ds-card[data-id=\"%s\"]').scrollIntoView({block: 'start'}), 1"
DAY = "document.querySelector('.ds-card[data-id=\"%s\"] [data-d=\"%d\"]').click(), document.querySelector('.ds-card[data-id=\"%s\"]').scrollIntoView({block: 'start'}), 1"
for lang in ("en", "ar"):
    steps = [{"js": call("restore_from", str(SAMPLE / f"book-{lang}.json"))}, DONE, {"js": call("read", str(SAMPLE / "export.zip"))}, DONE,
             {"js": call("set_lang", lang)}, DONE, {"open": "index", "until": RINGS, "wait": 1, "picture": f"{lang}-02-home"},
             {"js": "document.getElementById('open-health').click(), 1", "wait": 1.5, "picture": f"{lang}-03-readings"},
             {"js": ONE % "sleep", "wait": 1, "picture": f"{lang}-04-sleep-and-heart"}, {"js": ONE % "temp", "wait": 1, "picture": f"{lang}-05-temperature-and-oxygen"},
             {"js": DAY % ("sleep", 23, "sleep"), "wait": 1, "picture": f"{lang}-06-one-night"}, {"js": DAY % ("workouts", 13, "workouts"), "wait": 1, "picture": f"{lang}-07-one-run"}]
    steps += [{"open": p, "wait": 1, "picture": f"{lang}-{n:02d}-{p}"} for n, p in enumerate(("results", "upcoming", "supplements", "protocol", "profile", "labs", "settings"), 8)]
    steps += [{"open": "results", "js": "document.querySelector('.add').click(), 1", "wait": 1, "picture": f"{lang}-15-add"}]
    if lang == "en":
        steps += [{"js": call("set_look", "light", True, True)}, DONE, {"open": "index", "until": RINGS, "wait": 1, "picture": "en-16-light"},
                  {"js": "document.getElementById('open-health').click(), 1", "wait": 1.5, "picture": "en-17-light-readings"}]
    use(WORK / f"pictures-{lang}", steps)
assert len(list(PICTURES.glob("*.png"))) == 31, sorted(p.name for p in PICTURES.iterdir())
print("the window opens, reads, keeps, tells and closes")

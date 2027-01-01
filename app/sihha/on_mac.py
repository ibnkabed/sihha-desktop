"""What is particular to a Mac: one running copy, opening at login, the title bar and the window's size."""
from __future__ import annotations

import fcntl
import json
import logging
import plistlib
import subprocess
import sys
import threading
from pathlib import Path

GUI = None                     # WebKit, the only one there
AGENT_ID = "io.github.ibnkabed.sihhadesktop"
AGENT = Path.home() / "Library" / "LaunchAgents" / f"{AGENT_ID}.plist"
log = logging.getLogger("sihha")


class OneCopy:
    """One copy for each data folder. Opening the app again from the Finder or the Dock shows its window by itself."""

    def __init__(self, where) -> None:
        self.lock = open(Path(where) / "running.lock", "w")
        try:
            fcntl.flock(self.lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            self.first = True
        except OSError:
            self.first = False

    def call_first(self) -> None:
        subprocess.run(["open", "-b", AGENT_ID], check=False)

    def listen(self, show) -> None:
        pass


ANSWER = 10        # seconds the page has to answer; its work goes on after them, only the waiting ends


def prepare() -> bool:
    """pywebview waits for the page's answer without an end, and a page left in the middle may never give one."""
    from PyObjCTools import AppHelper
    from webview.platforms.cocoa import BrowserView

    def evaluate_js(self, script, parse_json):
        came, answer = threading.Event(), [None]

        def take(result, _error):
            answer[0] = result
            if parse_json and result:
                try:
                    answer[0] = json.loads(result)
                except ValueError:
                    pass
            came.set()
        AppHelper.callAfter(lambda: self.webview.evaluateJavaScript_completionHandler_(script, take))
        if not came.wait(ANSWER):
            log.warning("no answer from the page: %s", " ".join(script.split())[:200])
        return answer[0]
    BrowserView.evaluate_js = evaluate_js
    return True


def autostart() -> bool:
    return AGENT.exists()


def set_autostart(on: bool) -> None:
    if not getattr(sys, "frozen", False):
        return
    try:
        if on:
            AGENT.parent.mkdir(parents=True, exist_ok=True)
            AGENT.write_bytes(plistlib.dumps({"Label": AGENT_ID, "ProgramArguments": [sys.executable], "RunAtLoad": True, "ProcessType": "Interactive"}))
        else:
            AGENT.unlink(missing_ok=True)
    except OSError as error:
        log.warning("open at login: %s", error)


def title_bar(window, look: str, light: bool) -> None:
    """The whole app takes the look; «System» leaves it to the Mac, which the page then follows."""
    from AppKit import NSApp, NSAppearance
    from PyObjCTools import AppHelper
    name = None if look == "sys" else ("NSAppearanceNameAqua" if light else "NSAppearanceNameDarkAqua")
    AppHelper.callAfter(lambda: NSApp().setAppearance_(NSAppearance.appearanceNamed_(name) if name else None))


def fit(window) -> None:
    """A Mac keeps a new window inside its screen by itself."""


def bring_forward(window) -> None:
    window.restore()
    window.show()


def place(window) -> dict:
    return {"width": int(window.width), "height": int(window.height)}


def open_folder(where) -> None:
    subprocess.run(["open", str(where)], check=False)


def picture(window, path: str) -> None:
    """The page as WebKit draws it, for the build's check: a cloud Mac's own screenshots show no windows."""
    from AppKit import NSBitmapImageRep
    from PyObjCTools import AppHelper
    from webview.platforms.cocoa import BrowserView

    def save(image, _error):
        if image:
            rep = NSBitmapImageRep.imageRepWithData_(image.TIFFRepresentation())
            rep.representationUsingType_properties_(4, None).writeToFile_atomically_(path, True)          # 4: PNG
    AppHelper.callAfter(lambda: BrowserView.instances[window.uid].webview.takeSnapshotWithConfiguration_completionHandler_(None, save))

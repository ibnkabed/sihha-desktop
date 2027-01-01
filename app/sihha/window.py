"""The window: the pages in a normal window of the app's own (WebView2 on Windows, WebKit on a Mac), and what they may ask for."""
from __future__ import annotations

import logging
import socket
import sys
import threading
import webbrowser
from datetime import date
from pathlib import Path

from . import APP_NAME, VERSION, health
from .store import Store, clean_goals, write

log = logging.getLogger("sihha")
MAC = sys.platform == "darwin"
ROOT = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parents[1]))
PAGE = ROOT / "static" / "index.html"
SIZE, SMALLEST = (1320, 860), (420, 560)          # logical pixels
BACK = {True: "#f3f8f7", False: "#05110f"}        # the pages' own ground in the light and the dark look
HEALTH, BACKUP = ("Apple Health (*.zip;*.xml)",), ("Sihha (*.json)",)


def support(lang: str) -> str:
    """The support page, told which app, version, system and language it is opened from. Nothing else is sent."""
    return f"https://ibnkabed-support.pages.dev/?app=sihha-desktop&v={VERSION}&os={'mac' if MAC else 'windows'}&lang={'ar' if lang == 'ar' else 'en'}"


def first_place(saved: dict, screens: list) -> dict:
    """Where the window opens: the whole screen at first, then where it was left, if that is still on a screen."""
    main = screens[0] if screens else None
    room = (main.width, main.height - 80) if main else SIZE
    width = min(int(saved.get("width") or SIZE[0]), room[0])
    height = min(int(saved.get("height") or SIZE[1]), room[1])
    place = {"width": max(width, SMALLEST[0]), "height": max(height, SMALLEST[1]), "maximized": bool(saved.get("maximized", not saved))}
    x, y = saved.get("x"), saved.get("y")
    if isinstance(x, int) and isinstance(y, int) and any(
            s.x - 20 <= x < s.x + s.width - 120 and s.y - 20 <= y < s.y + s.height - 80 for s in screens):
        place.update(x=x, y=y)
    return place


class Api:
    """All the pages can ask of the computer. Names with an underscore are not offered to them."""

    def __init__(self, store: Store, system) -> None:
        self._store, self._system, self._window = store, system, None
        self._busy = threading.Lock()
        self._percent, self._said = None, ""        # how far the file being read is; what the last one came to

    # ---------------------------------------------------------------- the pages' own data
    def begin(self) -> dict:
        s = self._store
        trouble, s.trouble = s.trouble, ""          # said once
        return {"lang": s.settings.get("lang", "en"), "look": s.settings.get("look", "dark"), "version": VERSION, "goals": s.goals,
                "autostart": self._system.autostart(), "trouble": trouble}

    def book(self) -> dict:
        return self._store.book

    def save_book(self, book: dict) -> bool:
        return self._store.save_book(book)

    def sections(self, month=None) -> dict:
        data = self._store.month(month)
        return {"ok": bool(data), "data": data}

    def week(self):
        return self._store.week()

    def file(self) -> dict:
        s = self._store
        return {"added": s.added, "last": s.last, "percent": self._percent, "said": self._said}

    # ---------------------------------------------------------------- Apple Health's file
    def pick(self) -> dict:
        import webview
        picked = self._window.create_file_dialog(webview.FileDialog.OPEN, file_types=HEALTH)
        if picked:
            self.read(picked if isinstance(picked, str) else picked[0])
        return self.file()

    def read(self, path: str) -> dict:
        """Reads the file the user chose or dropped; what came of it is in «said»."""
        if not self._busy.acquire(blocking=False):
            return self.file()
        try:
            self._said, self._percent = "", 0
            days = health.read(path, self._progress)
            if not any(days.values()):
                self._said = "empty"
                return self.file()
            self._percent = 100
            has = [k for k, found in (("alerts", any(d["alerts"] for d in days["heart"].values())), ("apnea", any(d["apnea"] for d in days["breath"].values()))) if found]
            self._store.add_days(days, has)
            self._said = "done"
        except health.NotHealth:
            self._said = "other"
        except health.Damaged as error:
            log.warning("a damaged export: %s", error)
            self._said = "damaged"
        except OSError as error:
            log.warning("the file could not be read or its days not kept: %s", error)
            self._said = "failed"
        except Exception:  # noqa: BLE001
            log.exception("reading the file")
            self._said = "failed"
        finally:
            self._percent = None
            self._busy.release()
        return self.file()

    def _progress(self, percent: int) -> None:
        self._percent = percent

    # ---------------------------------------------------------------- settings
    def set_lang(self, lang: str) -> None:
        if lang in ("en", "ar"):
            self._store.keep(lang=lang)

    def set_look(self, look: str, light: bool, keep: bool) -> None:
        self._system.title_bar(self._window, look, bool(light))
        if keep and look in ("sys", "dark", "light"):
            self._store.keep(look=look, light=bool(light))

    def set_goals(self, goals: dict) -> dict:
        self._store.keep(goals=clean_goals(goals))
        return self._store.goals

    def set_autostart(self, on: bool) -> bool:
        self._system.set_autostart(bool(on))
        return self._system.autostart()

    def backup(self):
        """True when written, False when it could not be, None when the user closed the box."""
        import webview
        picked = self._window.create_file_dialog(webview.FileDialog.SAVE, save_filename=f"Sihha {date.today():%Y-%m-%d}.json", file_types=BACKUP)
        if not picked:
            return None
        try:
            write(Path(picked if isinstance(picked, str) else picked[0]), self._store.backup())
            return True
        except OSError:
            return False

    def restore(self):
        import webview
        picked = self._window.create_file_dialog(webview.FileDialog.OPEN, file_types=BACKUP)
        return self.restore_from(picked if isinstance(picked, str) else picked[0]) if picked else None

    def restore_from(self, path: str) -> bool:
        try:
            return self._store.restore(Path(path).read_text(encoding="utf-8-sig"))
        except (OSError, UnicodeDecodeError):
            return False

    def wipe(self) -> bool:
        try:
            self._store.wipe()
            return True
        except OSError:
            return False

    def open_folder(self) -> None:
        self._system.open_folder(self._store.where)

    def support(self, lang: str) -> None:
        webbrowser.open(support(lang))


class Window:
    def __init__(self, store: Store, system) -> None:
        self.store, self.system = store, system
        self.api = Api(store, system)
        self.window = None
        self._left = False
        self._leaving = threading.Lock()

    def run(self, after=None) -> None:
        """Opens the window and returns when it is closed."""
        import webview
        webview.settings["ALLOW_DOWNLOADS"] = False
        webview.settings["OPEN_EXTERNAL_LINKS_IN_BROWSER"] = True
        kept = self.store.settings
        place = first_place(kept.get("window") or {}, webview.screens)
        self.window = self.api._window = webview.create_window(
            APP_NAME, str(PAGE), js_api=self.api, min_size=SMALLEST, text_select=True,
            background_color=BACK[bool(kept.get("light"))], **place)
        self.window.events.closing += self._closing
        self.window.events.loaded += self._loaded
        self.window.events.shown += lambda: self.system.title_bar(self.window, kept.get("look", "dark"), bool(kept.get("light")))
        if not place["maximized"]:
            self.window.events.shown += lambda: self.system.fit(self.window)
        # The page's own server, on this computer alone, asks the network for the computer's name as it starts: some Macs
        # wait many seconds for an answer nobody uses, with the window still empty.
        socket.getfqdn = lambda name="": name or "localhost"
        webview.start(after, gui=self.system.GUI, private_mode=False, storage_path=str(self.store.where / "webview"),
                      icon=str(ROOT / "assets" / "app.ico"))

    def show(self) -> None:
        """A second start of the app brings the running copy forward."""
        if self.window:
            self.system.bring_forward(self.window)

    def _loaded(self) -> None:
        """A file dropped on the window: only the program learns its full path, so it listens here, on every page anew."""
        from webview.dom import DOMEventHandler
        try:
            events = self.window.dom.document.events
            events.dragover += DOMEventHandler(lambda _: None, prevent_default=True, stop_propagation=False, debounce=500)
            events.drop += DOMEventHandler(self._dropped, prevent_default=True, stop_propagation=False)
        except Exception:  # noqa: BLE001
            log.exception("listening for a dropped file")

    def _dropped(self, event: dict) -> None:
        files = (event.get("dataTransfer") or {}).get("files") or []
        path = files[0].get("pywebviewFullPath") if files else None
        if path:
            threading.Thread(target=self.api.read, args=(path,), daemon=True).start()
            self.window.evaluate_js("window.Sihha && window.Sihha.watch && window.Sihha.watch()")

    def _closing(self):
        if self._left:
            return True
        threading.Thread(target=self.leave, daemon=True).start()
        return False                   # leave() closes it a moment later

    def leave(self) -> None:
        if not self._leaving.acquire(blocking=False):
            return
        last = threading.Thread(target=self._last, daemon=True)
        last.start()
        last.join(5)                   # nothing ever holds the window open
        self._left = True
        self.window.destroy()

    def _last(self) -> None:
        try:
            self.store.keep(window=self.system.place(self.window))
        except Exception:  # noqa: BLE001
            log.exception("the window's place")

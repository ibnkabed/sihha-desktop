"""What is particular to Windows: one running copy, opening with the computer, the title bar and the window's place."""
from __future__ import annotations

import ctypes
import hashlib
import logging
import os
import sys
import threading
import winreg

from . import APP_ID, APP_NAME

GUI = "edgechromium"
RUN_KEY, RUN_NAME = r"Software\Microsoft\Windows\CurrentVersion\Run", "Sihha Desktop"
log = logging.getLogger("sihha")
kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
kernel32.CreateEventW.restype = kernel32.CreateMutexW.restype = ctypes.c_void_p
kernel32.WaitForSingleObject.argtypes = [ctypes.c_void_p, ctypes.c_uint32]
kernel32.SetEvent.argtypes = [ctypes.c_void_p]


class OneCopy:
    """One copy for each data folder. The second start only brings the first one's window forward."""

    def __init__(self, where) -> None:
        name = f"Local\\{APP_ID}.{hashlib.sha256(os.path.normcase(str(where)).encode()).hexdigest()[:12]}"
        self.event = kernel32.CreateEventW(None, False, False, name + ".show")
        self.mutex = kernel32.CreateMutexW(None, False, name)
        self.first = ctypes.get_last_error() != 183          # ERROR_ALREADY_EXISTS

    def call_first(self) -> None:
        ctypes.windll.user32.AllowSetForegroundWindow(-1)
        kernel32.SetEvent(self.event)

    def listen(self, show) -> None:
        def wait():
            while kernel32.WaitForSingleObject(self.event, 0xFFFFFFFF) == 0:
                show()
        threading.Thread(target=wait, name="second start", daemon=True).start()


def prepare() -> bool:
    """False when this Windows has no WebView2, the part that draws the window; the user is told where to get it."""
    ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID(APP_ID)
    from webview.platforms import winforms
    if winforms.renderer == "edgechromium":
        return True
    ctypes.windll.user32.MessageBoxW(None, "Sihha needs Microsoft Edge WebView2 Runtime, which this computer does not have.\n\n"
                                     "Get it free from Microsoft, then open Sihha again:\nhttps://go.microsoft.com/fwlink/p/?LinkId=2124703", APP_NAME, 0x30)
    return False


def autostart() -> bool:
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY) as key:
            return bool(winreg.QueryValueEx(key, RUN_NAME)[0])
    except OSError:
        return False


def set_autostart(on: bool) -> None:
    if not getattr(sys, "frozen", False):
        return
    try:
        with winreg.CreateKeyEx(winreg.HKEY_CURRENT_USER, RUN_KEY, 0, winreg.KEY_SET_VALUE) as key:   # a new account has no such key
            if on:
                winreg.SetValueEx(key, RUN_NAME, 0, winreg.REG_SZ, f'"{sys.executable}"')
            else:
                winreg.DeleteValue(key, RUN_NAME)
    except FileNotFoundError:
        pass
    except OSError as error:
        log.warning("open with the computer: %s", error)


def _on_window(window, work) -> None:
    from System import Action
    native = window.native
    if native is not None:
        native.Invoke(Action(lambda: work(native)))


def title_bar(window, look: str, light: bool) -> None:
    def paint(native):
        native.is_dark_theme = lambda: not light        # what pywebview asks when the system's own theme changes
        native.update_title_bar_theme()
    try:
        _on_window(window, paint)
    except Exception:  # noqa: BLE001
        log.exception("title bar")


def fit(window) -> None:
    """No part of the window opens under the taskbar or past the edge of its screen."""
    def move(native):
        from System.Drawing import Rectangle
        from System.Windows.Forms import FormWindowState, Screen
        if native.WindowState != FormWindowState.Normal:
            return
        room, now = Screen.FromControl(native).WorkingArea, native.Bounds
        width, height = min(now.Width, room.Width), min(now.Height, room.Height)
        native.Bounds = Rectangle(max(room.X, min(now.X, room.Right - width)), max(room.Y, min(now.Y, room.Bottom - height)), width, height)
    try:
        _on_window(window, move)
    except Exception:  # noqa: BLE001
        log.exception("the window's place")


def bring_forward(window) -> None:
    def front(native):
        from System.Windows.Forms import FormWindowState
        if native.WindowState == FormWindowState.Minimized:
            native.WindowState = FormWindowState.Normal
        native.Activate()
        ctypes.windll.user32.SetForegroundWindow(native.Handle.ToInt32())
    _on_window(window, front)


def place(window) -> dict:
    """The window's place in logical pixels; for a maximized one, the place it returns to."""
    found = {}

    def read(native):
        from System.Windows.Forms import FormWindowState
        normal = native.WindowState == FormWindowState.Normal
        r, scale = native.Bounds if normal else native.RestoreBounds, native._scale
        found.update(x=round(r.X / scale), y=round(r.Y / scale), width=round(r.Width / scale), height=round(r.Height / scale),
                     maximized=native.WindowState == FormWindowState.Maximized)
    _on_window(window, read)
    return found


def open_folder(where) -> None:
    os.startfile(where)  # noqa: S606 - the app's own folder


def picture(window, path: str) -> None:
    """The window as Windows draws it, its title bar included, for the build's check."""
    def draw(native):
        from System.Drawing import Bitmap, Graphics, Point
        from System.Drawing.Imaging import ImageFormat
        image = Bitmap(native.Width, native.Height)
        canvas = Graphics.FromImage(image)
        canvas.CopyFromScreen(native.Location, Point(0, 0), native.Size)
        canvas.Dispose()
        image.Save(path, ImageFormat.Png)
    _on_window(window, draw)

"""Builds Sihha Desktop as one exe: dist/Sihha-Desktop.exe, with its SHA-256 beside it.

    python tools/build_windows.py
"""
import hashlib
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
APP, DIST, WORK = ROOT / "app", ROOT / "dist", ROOT / "build"
LEAVE_OUT = ("pytest", "tkinter", "numpy", "PIL", "playwright", "PyQt5", "PyQt6", "PySide6", "gi", "cefpython3")


def main() -> None:
    subprocess.run([sys.executable, str(ROOT / "ci" / "version_guard.py"), "build", "Desktop"], check=True)
    subprocess.run([
        sys.executable, "-m", "PyInstaller", "--noconfirm", "--clean", "--onefile", "--windowed", "--name", "Sihha-Desktop",
        "--icon", str(APP / "assets" / "app.ico"), "--version-file", str(ROOT / "tools" / "version_info.txt"),
        "--add-data", f"{APP / 'static'};static", "--add-data", f"{APP / 'assets' / 'app.ico'};assets",
        *(x for name in LEAVE_OUT for x in ("--exclude-module", name)),
        "--distpath", str(DIST), "--workpath", str(WORK), "--specpath", str(WORK), str(APP / "main.py"),
    ], check=True, cwd=APP)
    exe = DIST / "Sihha-Desktop.exe"
    digest = hashlib.sha256(exe.read_bytes()).hexdigest()
    exe.with_suffix(".exe.sha256").write_text(f"{digest}  {exe.name}\n", encoding="utf-8")
    print(exe.name, exe.stat().st_size, digest)


if __name__ == "__main__":
    main()

"""Sihha Desktop: opens the window. A second start brings the window already open forward.

    --check <folder>     the build's own check (sihha/check.py)
SIHHA_DATA is another data folder, for trials: nothing is then read or written in the user's own.
"""
from __future__ import annotations

import logging
import os
import sys
from logging.handlers import RotatingFileHandler

from sihha.store import Store, folder
from sihha.window import Window

if sys.platform == "darwin":
    from sihha import on_mac as system
else:
    from sihha import on_windows as system


def main(argv: list[str]) -> int:
    where = folder()
    where.mkdir(parents=True, exist_ok=True)
    copy = system.OneCopy(where)
    if not copy.first:
        copy.call_first()
        return 0
    logging.basicConfig(level=logging.WARNING, format="%(asctime)s %(levelname)s %(name)s: %(message)s",
                        handlers=[RotatingFileHandler(where / "sihha.log", maxBytes=200_000, backupCount=1, encoding="utf-8", delay=True)])
    if not system.prepare():
        return 1
    window = Window(Store(where), system)
    copy.listen(window.show)
    after = None
    if "--check" in argv:
        from sihha import check
        target = argv[argv.index("--check") + 1]
        after = lambda: check.run(window, target)  # noqa: E731
    window.run(after)
    return 0


if __name__ == "__main__":
    code = main(sys.argv)
    logging.shutdown()
    os._exit(code)          # a thread still waiting for the closed page would keep the app running, and the next start out

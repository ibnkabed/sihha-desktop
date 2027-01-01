"""The pages in a real browser with the app's own code behind them: only the window itself is stood in for."""
from __future__ import annotations

import sys
from pathlib import Path

import pytest

APP = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(APP), str(APP.parent / "tools")]

import make_sample  # noqa: E402
from sihha.store import Store  # noqa: E402
from sihha.window import Api  # noqa: E402

BRIDGE = """window.pywebview = { api: new Proxy({}, { get: (_, name) => (...args) => window.sihhaCall(name, args) }) };"""


class System:
    on = False

    def title_bar(self, *_): ...
    def open_folder(self, *_): ...
    def autostart(self): return self.on
    def set_autostart(self, on): self.on = on


@pytest.fixture(scope="session")
def sample(tmp_path_factory) -> Path:
    where = tmp_path_factory.mktemp("sample")
    make_sample.main(str(where))
    return where


@pytest.fixture
def api(tmp_path) -> Api:
    return Api(Store(tmp_path / "data"), System())


@pytest.fixture(scope="session")
def browser():
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        b = p.chromium.launch(channel="msedge" if sys.platform == "win32" else None)
        yield b
        b.close()


@pytest.fixture
def page(browser, api):
    context = browser.new_context(viewport={"width": 1280, "height": 720})
    p = context.new_page()
    p.faults = []
    p.on("pageerror", lambda e: p.faults.append(str(e)))
    p.on("console", lambda m: p.faults.append(m.text) if m.type == "error" else None)
    p.expose_function("sihhaCall", lambda name, args: getattr(api, name)(*args))
    p.add_init_script(BRIDGE)

    def go(name: str):
        p.goto((APP / "static" / f"{name}.html").as_uri())
        p.wait_for_function("window.Sihha && window.Sihha.ready === true")
    p.go = go
    yield p
    context.close()
    assert not p.faults

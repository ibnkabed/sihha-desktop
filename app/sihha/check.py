"""`--check <folder>`: the build's own check. It opens the real window, does what steps.json there says, one step after
the other, and writes results.json and the pictures beside it. A step is {"js": ..., "wait": seconds, "picture": name};
"open" goes to a page first, and "until" waits for a line of js to become true."""
from __future__ import annotations

import faulthandler
import json
import time
from pathlib import Path


READY = "window.Sihha && window.Sihha.ready === true"


def until(window, js: str, seconds: float = 60) -> None:
    for _ in range(int(seconds * 4)):
        if window.window.evaluate_js(js) is True:
            return
        time.sleep(.25)
    raise TimeoutError(js)


def run(window, folder: str) -> None:
    where = Path(folder)
    steps = json.loads((where / "steps.json").read_text(encoding="utf-8"))
    results = []
    stacks = open(where / "stacks.txt", "w", encoding="utf-8")
    faulthandler.dump_traceback_later(12, file=stacks)          # where a window that never shows stands
    try:
        until(window, READY)
        faulthandler.cancel_dump_traceback_later()
        faulthandler.dump_traceback_later(140, file=stacks)     # and where a check that never ends does
        for step in steps:
            if step.get("open"):
                window.window.evaluate_js(f"window.Sihha.ready = false, location.href = '{step['open']}.html', 1")
                until(window, f"{READY} && location.pathname.endsWith('{step['open']}.html')")
            if step.get("until"):
                until(window, step["until"])
            answer = window.window.evaluate_js(step["js"]) if step.get("js") else None
            time.sleep(step.get("wait", .3))
            if step.get("picture"):
                target = where / f"{step['picture']}.png"
                window.system.picture(window.window, str(target))
                for _ in range(40):
                    if target.exists():
                        break
                    time.sleep(.25)
            results.append(answer)
            (where / "done.txt").write_text(f"{len(results)} of {len(steps)}", encoding="utf-8")
    except Exception as error:  # noqa: BLE001
        results.append({"error": f"{error.__class__.__name__}: {error}"})
    (where / "results.json").write_text(json.dumps(results, ensure_ascii=False, indent=1), encoding="utf-8")
    window.leave()

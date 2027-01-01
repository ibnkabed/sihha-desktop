"""What the app keeps, in a folder of its own on this computer.

    book.json        what the user typed: results, supplements, the plan, the profile, the labs
    previous.json    the same as it stood when the day's first change was made; opened if book.json is ever unreadable
    readings.json    the days read from Apple Health's file
    settings.json    the language, the look, the goals and the window's place

A file is written whole beside the old one, then put in its place, so a power cut leaves the old one or the new one.
"""
from __future__ import annotations

import json
import os
import re
import statistics
import sys
import threading
from datetime import date, datetime, timedelta
from pathlib import Path

SECTIONS = ("workouts", "steps", "sleep", "heart", "temp", "breath")
GOALS = {"steps": 10000, "sleep_hours": 7, "monthly_km": 150}
LIMITS = {"steps": (500, 100000), "sleep_hours": (3, 14), "monthly_km": (1, 2000)}
BOOK = {"results": ("date", "category", "name", "english", "value", "unit", "ref", "status"),
        "upcoming": ("priority", "service", "group", "name", "english", "preparation", "reason", "note"),
        "supplements": ("name", "group", "status", "orders", "benefits", "uses", "note", "decision"),
        "labs": ("name", "about", "link")}
PARTS = {"protocol": {"food": ("badge", "title", "decision", "detail", "reason", "tone"), "schedule": ("when", "what", "note"),
                      "follow": ("badge", "title", "decision", "detail", "reason", "tone")},
         "profile": {"metrics": ("icon", "name", "value"), "now": ("icon", "title", "text", "tone"), "past": ("icon", "title", "text", "tone"),
                     "actions": ("title", "text")}}


def folder() -> Path:
    """SIHHA_DATA is another folder, for trials and tests."""
    if os.environ.get("SIHHA_DATA"):
        return Path(os.environ["SIHHA_DATA"])
    if sys.platform == "darwin":
        return Path.home() / "Library" / "Application Support" / "Sihha Desktop"
    return Path(os.environ.get("APPDATA") or Path.home()) / "IbnKabed" / "Sihha Desktop"


def write(path: Path, text: str) -> None:
    part = path.with_name(path.name + ".part")
    with open(part, "w", encoding="utf-8", newline="\n") as file:
        file.write(text)
        file.flush()
        os.fsync(file.fileno())
    os.replace(part, path)


def pack(value) -> str:
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


# ---------------------------------------------------------------- what may come in from a file
def clean_book(found) -> dict:
    """A book with exactly the lists and fields the app knows, every field a plain text."""
    found = found if isinstance(found, dict) else {}

    def rows(items, fields) -> list:
        items = items if isinstance(items, list) else []
        return [{f: str(x[f] if x.get(f) is not None else "")[:4000] for f in fields} for x in items[:20000] if isinstance(x, dict)]
    book = {"pin": str(found.get("pin") or "")[:500]}
    book.update({k: rows(found.get(k), fields) for k, fields in BOOK.items()})
    for k, parts in PARTS.items():
        part = found.get(k) if isinstance(found.get(k), dict) else {}
        book[k] = {p: rows(part.get(p), fields) for p, fields in parts.items()}
    return book


def clean_reading(value):
    """Numbers, clock times and plain codes only: a backup from elsewhere can carry nothing the page would run."""
    if value is None or isinstance(value, (bool, int, float)):
        return value
    if isinstance(value, str):
        return value if re.fullmatch(r"[A-Za-z0-9:-]{0,60}", value) else ""
    if isinstance(value, list):
        return [clean_reading(v) for v in value[:3000]]
    if isinstance(value, dict):
        return {k: clean_reading(v) for k, v in value.items() if re.fullmatch(r"[A-Za-z0-9_]{1,20}", str(k))}
    return None


def clean_days(found) -> dict:
    found = found if isinstance(found, dict) else {}
    return {s: {d: clean_reading(v) for d, v in (found.get(s) or {}).items() if re.fullmatch(r"\d{4}-\d{2}-\d{2}", d) and isinstance(v, list if s == "workouts" else dict)}
            for s in SECTIONS}


def clean_goals(found) -> dict:
    goals = dict(GOALS)
    for k, (low, high) in LIMITS.items():
        v = (found or {}).get(k) if isinstance(found, dict) else None
        if isinstance(v, (int, float)) and not isinstance(v, bool) and low <= v <= high:
            goals[k] = v
    return goals


class Store:
    def __init__(self, where: Path | None = None) -> None:
        self.where = Path(where or folder())
        self.where.mkdir(parents=True, exist_ok=True)
        self.book_file, self.previous = self.where / "book.json", self.where / "previous.json"
        self.readings_file, self.settings_file = self.where / "readings.json", self.where / "settings.json"
        self._lock = threading.RLock()
        self.trouble = ""                                   # what a file that could not be read came to: «restored» or «unreadable»
        found = self._json(self.settings_file)
        self.settings = found if isinstance(found, dict) else {}
        self.book = self._open_book()
        found = self._json(self.readings_file)
        if found is None and self.readings_file.exists():
            self._aside(self.readings_file)
            self.trouble = self.trouble or "readings"
        found = found if isinstance(found, dict) else {}
        self.days = clean_days(found.get("days"))
        self.added, self.has = str(found.get("added") or "")[:10], [str(x) for x in found.get("has") or []]

    @staticmethod
    def _json(path: Path):
        """The file's content, None when there is none or it is not readable as json. One that cannot be opened at all raises
        OSError: the app then stops instead of starting empty and writing over it."""
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except FileNotFoundError:
            return None
        except ValueError:
            return None

    def _aside(self, path: Path) -> None:
        os.replace(path, self.where / f"unreadable-{path.stem}-{datetime.now():%Y%m%d-%H%M%S}.json")

    def _open_book(self) -> dict:
        found = self._json(self.book_file)
        if isinstance(found, dict):
            return clean_book(found)
        if self.book_file.exists():
            self._aside(self.book_file)
            found = self._json(self.previous)
            self.trouble = "restored" if isinstance(found, dict) else "unreadable"
            if isinstance(found, dict):
                write(self.book_file, pack(clean_book(found)))
        return clean_book(found)

    # ---------------------------------------------------------------- writing
    def save_book(self, book) -> bool:
        with self._lock:
            book = clean_book(book)
            try:
                if self.book_file.exists() and date.fromtimestamp(self.book_file.stat().st_mtime) < date.today():
                    os.replace(self.book_file, self.previous)
                write(self.book_file, pack(book))
            except OSError:
                return False
            self.book = book
            return True

    def add_days(self, days: dict, has: list | None = None) -> None:
        """A newer file's days take the place of the same days; days it no longer has stay."""
        with self._lock:
            new = {s: {**self.days.get(s, {}), **(days.get(s) or {})} for s in SECTIONS}
            self._write_days(new, f"{date.today():%Y-%m-%d}", sorted(set(self.has) | set(has or [])))

    def _write_days(self, days: dict, added: str, has: list) -> None:
        write(self.readings_file, pack({"added": added, "has": has, "days": days}))
        self.days, self.added, self.has = days, added, has

    def keep(self, **values) -> None:
        with self._lock:
            self.settings.update(values)
            try:
                write(self.settings_file, json.dumps(self.settings, indent=2))
            except OSError:
                pass

    def wipe(self) -> None:
        with self._lock:
            for path in (self.book_file, self.previous, self.readings_file, *self.where.glob("unreadable-*.json")):
                path.unlink(missing_ok=True)
            self.settings.pop("goals", None)
            self.keep()
            self.book, self.days, self.added, self.has = clean_book({}), clean_days({}), "", []

    # ---------------------------------------------------------------- one file with everything
    def backup(self) -> str:
        return pack({"app": "sihha-desktop", "made": f"{date.today():%Y-%m-%d}", "goals": self.goals, "book": self.book,
                     "added": self.added, "has": self.has, "days": self.days})

    def restore(self, text: str) -> bool:
        try:
            found = json.loads(text)
        except ValueError:
            return False
        if not isinstance(found, dict) or found.get("app") != "sihha-desktop":
            return False
        with self._lock:
            if not self.save_book(found.get("book")):
                return False
            added = str(found.get("added") or "")
            self._write_days(clean_days(found.get("days")), added if re.fullmatch(r"\d{4}-\d{2}-\d{2}", added) else "",
                             [x for x in ("alerts", "apnea") if x in (found.get("has") or [])])
            self.keep(goals=clean_goals(found.get("goals")))
        return True

    # ---------------------------------------------------------------- what the pages show
    @property
    def goals(self) -> dict:
        return clean_goals(self.settings.get("goals"))

    @property
    def last(self) -> str:
        return max((max(days) for days in self.days.values() if days), default="")

    def month(self, wanted: str | None) -> dict | None:
        months = sorted({d[:7] for days in self.days.values() for d in days})
        if not months:
            return None
        month = wanted if wanted in months else months[-1]
        out = {"month": month, "months": months, "goals": self.goals, "has": self.has, "sections": [s for s in SECTIONS if self.days[s]]}
        for s in SECTIONS:
            out[s] = {d[8:]: v for d, v in self.days[s].items() if d[:7] == month}
        return out

    def _value(self, name: str, day: str):
        """One day's figure for the week's tiles."""
        d = {s: self.days[s].get(day) or {} for s in SECTIONS}
        if name == "sleep":
            return d["sleep"]["main"] / 60 if d["sleep"].get("main") else None
        if name == "rest":                                  # sitting and awake; the watch's own figure where hours are not known
            return d["heart"].get("restAwake") or d["heart"].get("rest")
        where, key = {"steps": ("steps", "steps"), "energy": ("steps", "cal"), "distance": ("steps", "km"), "floors": ("steps", "floors"),
                      "sleepHr": ("heart", "sleep"), "temp": ("temp", "avg"), "spo2": ("breath", "avg")}[name]
        return d[where].get(key)

    def week(self) -> dict | None:
        """The last whole week, Sunday to Saturday, that the readings reach the end of; an unfinished first week as it is."""
        if not self.last:
            return None
        last = date.fromisoformat(self.last)
        end = last - timedelta(days=(last.weekday() - 5) % 7)
        first = min(min(days) for days in self.days.values() if days)
        if end.isoformat() < first:
            end += timedelta(days=7)
        days = [(end - timedelta(days=6 - i)).isoformat() for i in range(7)]
        before = [(end - timedelta(days=7 + i)).isoformat() for i in range(28)]
        goals, out = self.goals, {"start": days[0], "end": days[-1]}
        for name in ("steps", "sleep", "rest", "energy", "sleepHr", "temp", "spo2", "distance", "floors"):
            values = [v for v in (self._value(name, d) for d in days) if v]
            out[name] = round(sum(values) / len(values), 1) if values else None
        done = [w for d in days for w in self.days["workouts"].get(d, [])]
        out.update(workouts=len(done), km=round(sum(w.get("km") or 0 for w in done), 1) if self.days["workouts"] else None,
                   goals={"steps": goals["steps"], "sleep": goals["sleep_hours"], "km": round(goals["monthly_km"] * 7 / 30)})
        usual = {}
        for name, far in (("steps", .15), ("sleep", .1), ("rest", .07)):
            now, then = ([v for v in (self._value(name, d) for d in span) if v] for span in (days, before))
            if len(now) >= 4 and len(then) >= 10:
                change = statistics.median(now) / statistics.median(then) - 1
                usual[name] = round(change * 100) if abs(change) >= far else 0
        out["usual"] = usual
        return out

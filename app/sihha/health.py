"""Reads the file Apple Health exports and turns it into the days the pages show.

The export is a zip whose main xml runs to hundreds of megabytes, one element to a line, so it is read line by line and
only what the pages need is kept. The xml is not parsed as a document on purpose: some iOS versions write a DTD that is
itself not valid, and every strict parser then refuses the whole file.

Two sources often write the same walk (a phone and a watch, or an app and its twin). What is counted (steps, distance,
energy, floors) is never added across sources: each hour takes the source that counted most in it.
"""
from __future__ import annotations

import re
import statistics
import zipfile
import zlib
from array import array
from collections import defaultdict
from datetime import date
from html import unescape
from pathlib import Path

STILL = 60                      # an awake hour under this many steps counts as sitting
LONG = 120                      # a sample longer than this many minutes tells the day's total, not its hours
WALK_KMH, RUN_KMH = 60 / 9.5, 60 / 7
AWAKE, LIGHT, REM, DEEP, ASLEEP = 1, 3, 4, 5, 6          # the sleep codes the page draws
RANK = {0: 0, ASLEEP: 1, AWAKE: 2, LIGHT: 3, REM: 3, DEEP: 3}
SLEEP = {b"AsleepCore": LIGHT, b"AsleepREM": REM, b"AsleepDeep": DEEP, b"Awake": AWAKE, b"Asleep": ASLEEP, b"AsleepUnspecified": ASLEEP}
ON_FOOT = {"Running", "Walking", "Hiking", "TrackAndField", "WheelchairWalkPace", "WheelchairRunPace"}
Q, K = b"HKQuantityTypeIdentifier", b"HKCategoryTypeIdentifier"


class NotHealth(Exception):
    """The file is not an Apple Health export."""


class Damaged(Exception):
    """The file is an export that cannot be read to its end."""


def attr(line: bytes, name: bytes) -> bytes:
    at = line.find(b" " + name + b'="')
    if at < 0:
        return b""
    at += len(name) + 3
    return line[at:line.find(b'"', at)]


_days: dict[bytes, int] = {}


def moment(text: bytes) -> tuple[int, float]:
    """«2026-07-27 10:05:30 +0300» as (day number, minute of the day). The clock the phone wrote is the one shown."""
    day = text[:10]
    number = _days.get(day)
    if number is None:
        number = _days[day] = date.fromisoformat(day.decode()).toordinal()
    return number, int(text[11:13]) * 60 + int(text[14:16]) + int(text[17:19]) / 60


def iso(day: int) -> str:
    return date.fromordinal(day).isoformat()


def clock(minute: float) -> str:
    minute = int(minute) % 1440
    return f"{minute // 60:02d}:{minute % 60:02d}"


def mean(values, digits: int = 1):
    values = [v for v in values if v]
    return round(sum(values) / len(values), digits) if values else None


def speed_kind(kmh: float) -> int:
    return 0 if kmh < WALK_KMH else 1 if kmh < RUN_KMH else 2


def find_export(path: Path):
    """(a stream of the main xml, its size). The name inside the zip is in the phone's own language, so the first lines tell."""
    def is_it(head: bytes) -> bool:
        return b"HealthData" in head
    if not zipfile.is_zipfile(path):
        with open(path, "rb") as file:
            if not is_it(file.read(4096)):
                raise NotHealth(path.name)
        return open(path, "rb"), path.stat().st_size
    archive = zipfile.ZipFile(path)
    for item in sorted((i for i in archive.infolist() if i.filename.lower().endswith(".xml")), key=lambda i: "cda" in i.filename.lower()):
        with archive.open(item) as file:
            if is_it(file.read(4096)):
                return archive.open(item), item.file_size
    raise NotHealth(path.name)


class Reader:
    def __init__(self) -> None:
        new_hours = lambda: defaultdict(lambda: [0.0] * 24)                      # noqa: E731
        self.hours = {k: defaultdict(new_hours) for k in ("steps", "km", "cal", "floors")}          # day, source, 24 hours
        self.whole = {k: defaultdict(lambda: defaultdict(float)) for k in self.hours}
        self.path: dict = defaultdict(dict)                 # day, source: kilometres in each minute
        self.beats: dict = {}                               # day: (sum, count) of each minute
        self.rest, self.oxygen, self.breaths = defaultdict(list), defaultdict(list), defaultdict(list)
        self.wrist, self.alerts, self.apnea = defaultdict(list), defaultdict(list), defaultdict(list)
        self.nights: dict = defaultdict(dict)               # night, source: 1440 codes from 20:00 of the day before
        self.workouts: list[dict] = []
        self.export_day = None
        self._alert = self._workout = None
        self.records = {
            Q + b"StepCount": lambda l: self.count("steps", l, 1), Q + b"FlightsClimbed": lambda l: self.count("floors", l, 1),
            Q + b"DistanceWalkingRunning": self.distance, Q + b"ActiveEnergyBurned": self.energy,
            Q + b"HeartRate": self.heart, Q + b"RestingHeartRate": lambda l: self.sample(self.rest, l),
            Q + b"OxygenSaturation": lambda l: self.sample(self.oxygen, l), Q + b"RespiratoryRate": lambda l: self.sample(self.breaths, l),
            Q + b"AppleSleepingWristTemperature": self.temperature, K + b"SleepAnalysis": self.sleep,
            K + b"HighHeartRateEvent": self.alert, K + b"SleepApneaEvent": lambda l: self.event(self.apnea, l)}

    # ---------------------------------------------------------------- reading
    def read(self, stream, size: int, progress=None) -> None:
        done, told = 0, 0
        try:
            while line := stream.readline(1 << 20):
                done += len(line)
                if progress and done - told > 2_000_000:
                    told = done
                    progress(min(99, int(done * 100 / max(1, size))))
                line = line.lstrip()
                try:
                    if line.startswith(b'<Record type="'):
                        self._alert = None
                        handler = self.records.get(line[14:line.find(b'"', 14)])
                        if handler:
                            handler(line)
                    elif line.startswith(b"<MetadataEntry"):
                        if self._alert and attr(line, b"key") == b"HKHeartRateEventThreshold":
                            self._alert[1] = round(float(attr(line, b"value").split(b" ")[0]))
                    elif line.startswith(b"<Workout "):
                        self.workout(line)
                    elif line.startswith(b"<WorkoutStatistics"):
                        self.statistics(line)
                    elif line.startswith(b"</Workout>"):
                        self._workout = None
                    elif line.startswith(b"<ExportDate"):
                        self.export_day = moment(attr(line, b"value"))[0]
                except (ValueError, IndexError):
                    continue                                # one unreadable line never costs the rest
        except (zipfile.BadZipFile, zlib.error, EOFError, OSError) as error:
            raise Damaged(str(error)) from error

    @staticmethod
    def span(line: bytes) -> tuple[int, float, float]:
        """(day, first minute, last minute counted from that day's midnight)."""
        day, start = moment(attr(line, b"startDate"))
        last, end = moment(attr(line, b"endDate"))
        return day, start, max(start, end + (last - day) * 1440)

    def count(self, kind: str, line: bytes, unit: float) -> tuple:
        day, start, end = self.span(line)
        value, source = float(attr(line, b"value")) * unit, attr(line, b"sourceName")
        if end - start > LONG:
            self.whole[kind][day][source] += value
            return day, start, end, value, source
        first, last = int(start // 60), int(end // 60)
        if first == last or end - start < 1e-9:
            self.hours[kind][day][source][first] += value
        else:
            for h in range(first, last + 1):
                share = (min(end, h * 60 + 60) - max(start, h * 60)) / (end - start)
                if share > 0:
                    self.hours[kind][day + h // 24][source][h % 24] += value * share
        return day, start, end, value, source

    def energy(self, line: bytes) -> None:
        self.count("cal", line, 1 / 4.184 if attr(line, b"unit") == b"kJ" else 1)

    def distance(self, line: bytes) -> None:
        day, start, end, km, source = self.count("km", line, {b"mi": 1.609344, b"m": .001, b"ft": .0003048}.get(attr(line, b"unit"), 1))
        if end - start > LONG:
            return
        first, last = int(start), int(end - 1e-6) if end > start else int(start)
        for m in range(first, max(first, last) + 1):
            share = (min(end, m + 1) - max(start, m)) / (end - start) if last > first else 1
            at = self.path[day + m // 1440]
            if source not in at:
                at[source] = array("f", bytes(5760))
            at[source][m % 1440] += km * share

    def heart(self, line: bytes) -> None:
        day, minute = moment(attr(line, b"startDate"))
        value = float(attr(line, b"value"))
        if not 20 < value < 260:
            return
        at = self.beats.get(day)
        if at is None:
            at = self.beats[day] = (array("f", bytes(5760)), array("H", bytes(2880)))
        at[0][int(minute)] += value
        at[1][int(minute)] += 1

    def sample(self, into: dict, line: bytes) -> None:
        day, minute = moment(attr(line, b"startDate"))
        value = float(attr(line, b"value"))
        if attr(line, b"unit") == b"%" and value <= 1:
            value *= 100
        if value > 0:
            into[day].append((minute, value))

    def temperature(self, line: bytes) -> None:
        day, _ = moment(attr(line, b"endDate"))             # the night belongs to the morning it ends on
        value = float(attr(line, b"value"))
        self.wrist[day].append((value - 32) / 1.8 if attr(line, b"unit") == b"degF" else value)

    def event(self, into: dict, line: bytes) -> list:
        day, minute = moment(attr(line, b"startDate"))
        into[day].append([clock(minute), 0])
        return into[day][-1]

    def alert(self, line: bytes) -> None:
        self._alert = self.event(self.alerts, line)

    def sleep(self, line: bytes) -> None:
        code = SLEEP.get(attr(line, b"value").removeprefix(b"HKCategoryValueSleepAnalysis"))
        if not code:                                        # time in bed is not sleep
            return
        day, start, end = self.span(line)
        source = attr(line, b"sourceName")
        for m in range(round(start), min(round(end), round(start) + 1440)):
            night, at = (day + m // 1440, m % 1440)
            night, at = (night + 1, at - 1200) if at >= 1200 else (night, at + 240)
            line_of = self.nights[night].get(source)
            if line_of is None:
                line_of = self.nights[night][source] = bytearray(1440)
            if RANK[code] >= RANK[line_of[at]]:
                line_of[at] = code

    def workout(self, line: bytes) -> None:
        day, start, end = self.span(line)
        unit = {b"s": 1 / 60, b"hr": 60}.get(attr(line, b"durationUnit"), 1)
        minutes = float(attr(line, b"duration") or 0) * unit or end - start
        if minutes < 1:
            return
        self._workout = {"day": day, "start": start, "end": max(end, start + 1), "min": minutes, "km": None, "avg": None, "top": None,
                         "type": re.sub(r"\W", "", unescape(attr(line, b"workoutActivityType").decode("utf-8", "ignore")).removeprefix("HKWorkoutActivityType"))[:40]}
        if attr(line, b"totalDistance"):
            self._workout["km"] = self.kilometres(attr(line, b"totalDistance"), attr(line, b"totalDistanceUnit"))
        self.workouts.append(self._workout)
        if line.rstrip().endswith(b"/>"):
            self._workout = None

    @staticmethod
    def kilometres(value: bytes, unit: bytes) -> float:
        return float(value) * {b"mi": 1.609344, b"m": .001, b"yd": .0009144}.get(unit, 1)

    def statistics(self, line: bytes) -> None:
        if not self._workout:
            return
        kind = attr(line, b"type")
        if kind.startswith(Q + b"Distance") and attr(line, b"sum"):
            self._workout["km"] = self.kilometres(attr(line, b"sum"), attr(line, b"unit"))
        elif kind == Q + b"HeartRate":
            self._workout["avg"], self._workout["top"] = (float(attr(line, k) or 0) or None for k in (b"average", b"maximum"))

    # ---------------------------------------------------------------- the days
    def days(self) -> dict[str, dict[str, dict]]:
        """{section: {«2026-07-27»: what the page shows of it}}. The day the file was made is unfinished, so it is left out."""
        nights = {d: max(by.values(), key=lambda c: (sum(x in (LIGHT, REM, DEEP) for x in c), sum(x > 1 for x in c)))
                  for d, by in self.nights.items()}
        nights = {d: c for d, c in nights.items() if any(x > 1 for x in c)}
        lines: dict[int, bytearray] = {}                    # the same codes, midnight to midnight
        for d in {x for n in nights for x in (n, n - 1)}:
            lines[d] = (nights[d][240:] if d in nights else bytearray(1200)) + (nights[d + 1][:240] if d + 1 in nights else bytearray(240))
        out = {"steps": self._steps(lines), "sleep": self._sleep(nights, lines), "heart": self._heart(lines),
               "temp": self._temp(), "breath": self._breath(lines), "workouts": self._workouts()}
        for d, s in out["steps"].items():
            q, state = (out["heart"].get(d) or {}).get("q"), s["state"]
            part = lambda c: mean([v for h in range(24) if state[h] == c for v in q[h * 4:h * 4 + 4]]) if q and state else None  # noqa: E731
            s["hr"] = part("m")
            if d in out["heart"]:
                out["heart"][d]["restAwake"] = part("i")
        until = self.export_day or max((d for days in out.values() for d in days), default=0) + 1
        return {k: {iso(d): v for d, v in sorted(days.items()) if d < until} for k, days in out.items()}

    def _counted(self, kind: str, day: int) -> tuple[float, list | None]:
        by = self.hours[kind].get(day) or {}
        hours = [max(values) for values in zip(*by.values())] if by else [0.0] * 24
        whole = max((self.whole[kind].get(day) or {0: 0.0}).values())
        return max(sum(hours), whole), hours if sum(hours) else None

    def _steps(self, lines: dict) -> dict:
        out = {}
        for d in set(self.hours["steps"]) | set(self.whole["steps"]):
            steps, hours = self._counted("steps", d)
            if steps < 1:
                continue
            km, cal, floors = (self._counted(k, d)[0] for k in ("km", "cal", "floors"))
            e = {"steps": round(steps), "km": round(km, 2) if km else None, "cal": round(cal) if cal else None, "floors": round(floors) if floors else None,
                 "hours": None, "state": None, "moving": None, "sitting": None, "longest_sit": None}
            if hours:
                line, beats, state = lines.get(d), self.beats.get(d), ""
                for h, n in enumerate(hours):
                    if line and sum(c > 1 for c in line[h * 60:h * 60 + 60]) >= 30:
                        state += "s"
                    elif n >= STILL:
                        state += "m"
                    # with no sleep known, an hour nothing was measured in is not called sitting
                    else:
                        state += "i" if line or n or (beats and any(beats[1][h * 60:h * 60 + 60])) else "n"
                e.update(hours=[round(n) for n in hours], state=state, moving=state.count("m"), sitting=state.count("i"),
                         longest_sit=max(len(run) for run in re.split("[^i]", state)))
            out[d] = e
        return out

    def _sleep(self, nights: dict, lines: dict) -> dict:
        out = {}
        for d, line in lines.items():
            runs = [[m.start(), m[0][0], len(m[0])] for m in re.finditer(rb"([^\0])\1*", bytes(line), re.S)]
            e = {"runs": runs, "main": None, "m": None, "bed": None, "wake": None}
            if d in nights:
                codes = nights[d]
                e["m"] = {str(k): codes.count(k) for k in (AWAKE, LIGHT, REM, DEEP, ASLEEP)}
                e["main"] = sum(v for k, v in e["m"].items() if k != "1")
                asleep = [i for i, c in enumerate(codes) if c > 1]
                e.update(bed=clock(asleep[0] + 1200), wake=clock(asleep[-1] + 1201))
            if runs or e["main"]:
                out[d] = e
        return out

    def _heart(self, lines: dict) -> dict:
        out = {}
        for d in set(self.beats) | set(self.rest):
            total, n = self.beats.get(d) or (array("f", bytes(5760)), array("H", bytes(2880)))
            each = [t / c if c else 0 for t, c in zip(total, n)]
            q = [round(sum(total[i:i + 15]) / c) if (c := sum(n[i:i + 15])) else 0 for i in range(0, 1440, 15)]
            there, line = [v for v in each if v], lines.get(d)
            night = [i for i in range(1440) if n[i] and line[i] > 1] if line else []
            out[d] = {"avg": round(sum(total) / sum(n), 1) if there else None, "rest": mean([v for _, v in self.rest.get(d, [])], 0),
                      "max": round(max(there)) if there else None, "min": round(min(there)) if there else None,
                      "sleep": round(sum(total[i] for i in night) / sum(n[i] for i in night), 1) if night else None,
                      "alerts": sorted(self.alerts.get(d, [])), "q": q, "restAwake": None}
        return out

    def _temp(self) -> dict:
        out, before = {}, []
        for d in sorted(self.wrist):
            value = sum(self.wrist[d]) / len(self.wrist[d])
            out[d] = {"avg": round(value, 2), "dev": round(value - statistics.median(before[-30:]), 2) if len(before) >= 7 else None}
            before.append(value)
        return out

    def _breath(self, lines: dict) -> dict:
        out = {}
        for d in set(self.oxygen) | set(self.breaths) | set(self.apnea):
            reads, line = [(m, v) for m, v in self.oxygen.get(d, []) if v >= 50], lines.get(d)
            bins: list = [0] * 48
            for m, v in reads:
                i = int(m // 30)
                bins[i] = min(bins[i] or 101, round(v))
            night = [v for m, v in reads if line and line[int(m)] > 1]
            rates = [v for _, v in self.breaths.get(d, [])]
            out[d] = {"avg": mean([v for _, v in reads]), "min": round(min(v for _, v in reads)) if reads else None, "smin": round(min(night)) if night else None,
                      "bmin": round(min(rates), 1) if rates else None, "bmax": round(max(rates), 1) if rates else None,
                      "apnea": sorted(t for t, _ in self.apnea.get(d, [])), "q": bins}
        return out

    def _workouts(self) -> dict:
        out: dict = defaultdict(list)
        kept: list[dict] = []
        for w in sorted(self.workouts, key=lambda w: (w["km"] is not None, w["min"]), reverse=True):
            w["at"] = w["day"] * 1440 + w["start"]
            # the same workout written by two apps: the one that knows more is kept
            if not any(min(w["at"] + w["min"], k["at"] + k["min"]) - max(w["at"], k["at"]) > .5 * min(w["min"], k["min"]) for k in kept):
                kept.append(w)
        for w in sorted(kept, key=lambda w: w["at"]):
            out[w["day"]].append(self._one(w))
        return dict(out)

    def _one(self, w: dict) -> dict:
        n, foot = max(1, min(1440, round(w["min"]))), w["type"] in ON_FOOT
        first = int(w["start"])
        where = [(w["day"] + (first + i) // 1440, (first + i) % 1440) for i in range(n)]
        beats = []
        for d, m in where:
            at = self.beats.get(d)
            beats.append(round(at[0][m] / at[1][m]) if at and at[1][m] else 0)
        path: list = [0.0] * n
        if foot:
            for source in {s for d, _ in where for s in self.path.get(d, {})}:
                one = [self.path[d][source][m] if source in self.path.get(d, {}) else 0.0 for d, m in where]
                if sum(one) > sum(path):
                    path = one
        walked = sum(path)
        km = w["km"] if w["km"] else walked or None
        detailed = bool(km and .7 < walked / km < 1.4)
        speed = [round(x * km / walked * 60, 1) for x in path] if detailed else [0] * n
        pace = w["min"] / km if foot and km and km > .2 else None
        mix = [0.0, 0.0, 0.0]
        for v in speed:
            if v >= 2:
                mix[speed_kind(v)] += 1
        moving = sum(mix)
        mix = [round(x * w["min"] / moving, 1) for x in mix] if moving else [0, 0, 0]
        kind = "other" if not foot else ("walk", "jog", "run")[max(range(3), key=lambda i: (mix[i], -i)) if moving else speed_kind(60 / pace)] if pace or moving else "walk" if w["type"] != "Running" else "run"
        splits, run, last = [], 0.0, 0.0
        for i, v in enumerate(speed):
            step = v / 60
            while step and run + step >= len(splits) + 1:
                at = i + (len(splits) + 1 - run) / step
                splits.append(round((at - last) * 60))
                last = at
            run += step
        there = [v for v in beats if v]
        zones = [sum(v < 130 for v in there), sum(130 <= v < 170 for v in there), sum(v >= 170 for v in there)]
        return {"t": clock(w["start"]), "type": w["type"], "min": round(w["min"], 1), "km": round(km, 2) if km and foot else None,
                "pace": round(pace, 2) if pace else None, "hr": round(w["avg"]) if w["avg"] else mean(there, 0), "maxHr": round(w["top"]) if w["top"] else max(there, default=None),
                "max": max(speed) or None, "splits": splits, "hrs": beats, "spd": speed, "kind": kind, "mix": mix, "hz": zones}


def read(path, progress=None) -> dict[str, dict[str, dict]]:
    stream, size = find_export(Path(path))
    reader = Reader()
    with stream:
        reader.read(stream, size, progress)
    return reader.days()

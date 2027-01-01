"""The reader against exports whose every figure is known beforehand."""
import zipfile

import pytest

from sihha import health

DAY = "2026-03-02"


def record(kind, start, end, value, unit="count", source="Watch", day=DAY, family="Quantity"):
    return (f' <Record type="HK{family}TypeIdentifier{kind}" sourceName="{source}" unit="{unit}" creationDate="{day} 23:00:00 +0300" '
            f'startDate="{day} {start}:00 +0300" endDate="{day} {end}:00 +0300" value="{value}"/>')


def read(tmp_path, *lines, name="export.zip"):
    text = "\n".join(['<?xml version="1.0"?>', "<!DOCTYPE HealthData [", "<!ELEMENT broken", "]>", "<HealthData>",
                      ' <ExportDate value="2026-03-04 10:00:00 +0300"/>', *lines, "</HealthData>"])
    target = tmp_path / name
    with zipfile.ZipFile(target, "w") as out:
        out.writestr("apple_health_export/التصدير.xml", text)
    return health.read(target)


def test_two_sources_are_never_added(tmp_path):
    days = read(tmp_path, record("StepCount", "09:00", "09:30", 1000), record("StepCount", "09:00", "09:30", 900, source="Phone"),
                record("StepCount", "15:00", "15:10", 300, source="Phone"))
    assert days["steps"][DAY]["steps"] == 1300


def test_a_sample_over_two_hours_is_shared_between_them(tmp_path):
    hours = read(tmp_path, record("StepCount", "09:30", "10:30", 600))["steps"][DAY]["hours"]
    assert hours[9] == hours[10] == 300


def test_miles_and_kilojoules(tmp_path):
    day = read(tmp_path, record("StepCount", "09:00", "09:30", 2000), record("DistanceWalkingRunning", "09:00", "09:30", 1, "mi"),
               record("ActiveEnergyBurned", "09:00", "09:30", 418.4, "kJ"))["steps"][DAY]
    assert day["km"] == pytest.approx(1.61, abs=.01) and day["cal"] == 100


def test_sleep_counts_stages_and_not_time_in_bed(tmp_path):
    s = lambda a, b, what: record("SleepAnalysis", a, b, "HKCategoryValueSleepAnalysis" + what, family="Category")  # noqa: E731
    night = read(tmp_path, s("00:00", "08:00", "InBed"), s("00:30", "04:30", "AsleepCore"), s("04:30", "06:00", "AsleepDeep"),
                 s("06:00", "06:15", "Awake"), s("06:15", "07:30", "AsleepREM"))["sleep"][DAY]
    assert night["main"] == 240 + 90 + 75 and night["m"]["1"] == 15 and night["m"]["5"] == 90


def test_the_unfinished_day_is_left_out(tmp_path):
    days = read(tmp_path, record("StepCount", "09:00", "09:30", 1000), record("StepCount", "08:00", "08:30", 50, day="2026-03-04"))
    assert list(days["steps"]) == [DAY]


def test_one_unreadable_line_does_not_cost_the_rest(tmp_path):
    days = read(tmp_path, record("StepCount", "09:00", "09:30", "abc"), ' <Record type="HKQuantityTypeIdentifierStepCount" startDate="never"/>',
                record("StepCount", "10:00", "10:30", 700))
    assert days["steps"][DAY]["steps"] == 700


def test_what_is_not_an_export(tmp_path):
    plain = tmp_path / "a.zip"
    plain.write_bytes(b"not a zip at all")
    other = tmp_path / "b.zip"
    with zipfile.ZipFile(other, "w") as out:
        out.writestr("photo.xml", "<album/>")
    for path in (plain, other):
        with pytest.raises(health.NotHealth):
            health.read(path)


def test_a_cut_file_is_damaged(sample, tmp_path):
    whole = (sample / "export.zip").read_bytes()
    cut = tmp_path / "cut.zip"
    cut.write_bytes(whole[:len(whole) // 2])
    with pytest.raises((health.Damaged, health.NotHealth)):
        health.read(cut)
    spoiled = bytearray(whole)
    spoiled[len(spoiled) // 2:len(spoiled) // 2 + 400] = bytes(400)
    cut.write_bytes(spoiled)
    with pytest.raises(health.Damaged):
        health.read(cut)


def test_the_whole_sample(sample):
    days = health.read(sample / "export.zip")
    assert len(days["steps"]) == 75 and max(days["steps"]) == "2026-12-26"
    kinds = {w["type"] for day in days["workouts"].values() for w in day}
    assert {"Running", "Cycling"} <= kinds
    assert all(w["kind"] == "other" for day in days["workouts"].values() for w in day if w["type"] == "Cycling")

"""A made-up person for the tests and the pictures: an Apple Health export and a backup with a filled book.

    python tools/make_sample.py <folder> [last day, 2026-12-26]

Writes export.zip, book-en.json and book-ar.json there. Nobody's data: every figure comes from a seeded generator.
"""
from __future__ import annotations

import json
import math
import random
import sys
import zipfile
from datetime import date, datetime, timedelta
from pathlib import Path

WATCH, PHONE = "Watch", "Phone"


def export(target: Path, last: date, days: int = 75, seed: int = 7) -> None:
    rnd = random.Random(seed)
    lines = []

    def at(day: date, minute: float) -> str:
        return (datetime(day.year, day.month, day.day) + timedelta(minutes=minute)).strftime("%Y-%m-%d %H:%M:%S +0300")

    def record(kind: str, day, start, end, value, unit="", source=WATCH, category=False) -> None:
        name = ("HKCategoryTypeIdentifier" if category else "HKQuantityTypeIdentifier") + kind
        lines.append(f' <Record type="{name}" sourceName="{source}"{f" unit={chr(34)}{unit}{chr(34)}" if unit else ""} creationDate="{at(day, end)}" startDate="{at(day, start)}" endDate="{at(day, end)}" value="{value}"/>')

    for n in range(days):
        day = last - timedelta(days=days - 1 - n)
        rest = 62 - n / 20 + rnd.uniform(-3, 3)
        bed, length = rnd.uniform(-50, 55), rnd.uniform(345, 485)
        minute, night = bed, []
        for stage, share in (("AsleepCore", .12), ("AsleepDeep", .13), ("AsleepCore", .16), ("AsleepREM", .08), ("Awake", .02), ("AsleepCore", .14), ("AsleepDeep", .07), ("AsleepREM", .12), ("AsleepCore", .08), ("AsleepREM", .08)):
            long = length * share * rnd.uniform(.85, 1.15)
            night.append((stage, minute, minute + long))
            minute += long
        wake = minute
        for stage, a, b in night:
            record("SleepAnalysis", day, a, b, "HKCategoryValueSleepAnalysis" + stage, category=True)
        for m in range(int(bed) + 5, int(wake), 20):
            record("RespiratoryRate", day, m, m, round(rnd.uniform(13, 16.5), 1), "count/min")
            record("OxygenSaturation", day, m, m, round(rnd.choice([.95, .96, .97, .97, .98, .98, .99]) - (.03 if rnd.random() < .03 else 0), 2), "%")
        record("AppleSleepingWristTemperature", day, bed, wake, round(35.1 + .25 * math.sin(n / 5) + rnd.uniform(-.25, .25), 2), "degC")
        record("RestingHeartRate", day, 1, 1430, round(rest), "count/min")

        trains = day.weekday() in (6, 1, 3) or rnd.random() < .12
        hours = [0 if h * 60 < wake else round(rnd.random() ** 2 * 1500) for h in range(24)]
        for h, steps in enumerate(hours):
            if steps:
                for source, share in ((WATCH, 1), (PHONE, .8)):
                    record("StepCount", day, h * 60 + 4, h * 60 + 40, round(steps * share), "count", source)
                    record("DistanceWalkingRunning", day, h * 60 + 4, h * 60 + 40, round(steps * share * .00072, 4), "km", source)
            record("ActiveEnergyBurned", day, h * 60, h * 60 + 59, round(3 + steps * .042, 2), "kcal")
        for f in range(rnd.randint(2, 12)):
            record("FlightsClimbed", day, 600 + f * 30, 601 + f * 30, 1, "count")
        for m in range(0, 1440, 5):
            asleep = m < wake
            busy = hours[m // 60] > 900
            record("HeartRate", day, m, m, round(rest - 6 + rnd.uniform(-4, 5) if asleep else rest + (26 if busy else 9) + rnd.uniform(-6, 11)), "count/min")
        if rnd.random() < .05:
            lines.append(f' <Record type="HKCategoryTypeIdentifierHighHeartRateEvent" sourceName="{WATCH}" creationDate="{at(day, 900)}" startDate="{at(day, 890)}" endDate="{at(day, 900)}" value="HKCategoryValueNotApplicable">')
            lines += ['  <MetadataEntry key="HKHeartRateEventThreshold" value="120 count/min"/>', " </Record>"]
        if trains:
            kind = rnd.choice(["Running", "Running", "Walking", "Cycling"])
            length = rnd.randint(32, 62)
            pace = {"Running": rnd.uniform(6.1, 7.6), "Walking": rnd.uniform(9.8, 11), "Cycling": 3}[kind]
            km, start, beats = 0.0, 17 * 60 + 10, []
            for m in range(length):
                speed = 1 / (pace * (1.25 if m < 4 else rnd.uniform(.93, 1.08)))
                km += speed
                if kind != "Cycling":
                    record("DistanceWalkingRunning", day, start + m, start + m + .99, round(speed, 4), "km")
                    record("StepCount", day, start + m, start + m + .99, 160 if kind == "Running" else 112, "count")
                beat = round((150 if kind == "Running" else 118 if kind == "Walking" else 134) - 22 * math.exp(-m / 5) + rnd.uniform(-5, 7))
                beats.append(beat)
                record("HeartRate", day, start + m + .5, start + m + .5, beat, "count/min")
            distance = "DistanceCycling" if kind == "Cycling" else "DistanceWalkingRunning"
            lines += [f' <Workout workoutActivityType="HKWorkoutActivityType{kind}" duration="{length}" durationUnit="min" sourceName="{WATCH}" creationDate="{at(day, start + length)}" startDate="{at(day, start)}" endDate="{at(day, start + length)}">',
                      f'  <WorkoutStatistics type="HKQuantityTypeIdentifier{distance}" startDate="{at(day, start)}" endDate="{at(day, start + length)}" sum="{km:.4f}" unit="km"/>',
                      f'  <WorkoutStatistics type="HKQuantityTypeIdentifierHeartRate" startDate="{at(day, start)}" endDate="{at(day, start + length)}" average="{sum(beats) / len(beats):.1f}" minimum="{min(beats)}" maximum="{max(beats)}" unit="count/min"/>',
                      " </Workout>"]
    # the declaration is left broken the way some phones write it
    head = ['<?xml version="1.0" encoding="UTF-8"?>', "<!DOCTYPE HealthData [", "<!ELEMENT HealthData (ExportDate,Me,(Record|Workout)*)>",
            "<!ATTLIST Record", "  type CDATA #REQUIRED", "]>", '<HealthData locale="en_US">', f' <ExportDate value="{at(last + timedelta(days=1), 600)}"/>']
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as out:
        out.writestr("apple_health_export/export_cda.xml", '<?xml version="1.0"?>\n<ClinicalDocument/>\n')
        out.writestr("apple_health_export/export.xml", "\n".join([*head, *lines, "</HealthData>", ""]))


def book(last: date, ar: bool) -> dict:
    T = lambda en, arabic: arabic if ar else en                                  # noqa: E731
    now, before = last - timedelta(days=12), last - timedelta(days=190)
    blood, fats, vitamins, thyroid = T("Blood count", "صورة الدم"), T("Lipids", "الدهون"), T("Vitamins", "الفيتامينات"), T("Thyroid", "الغدة الدرقية")
    rows = [(now, blood, T("Haemoglobin", "الهيموغلوبين"), "Hemoglobin", "15.1", "g/dL", "13-17", "normal"), (now, blood, T("White cells", "كريات الدم البيضاء"), "WBC", "6.2", "10^9/L", "4-11", "normal"),
            (now, blood, T("Ferritin", "الفيريتين"), "Ferritin", "41", "ng/mL", "30-400", "normal"), (now, vitamins, T("Vitamin D", "فيتامين د"), "25-OH Vitamin D", "24", "ng/mL", "30-100", "low"),
            (now, vitamins, T("Vitamin B12", "فيتامين ب12"), "Vitamin B12", "512", "pg/mL", "200-900", "normal"), (now, fats, T("LDL cholesterol", "الكوليسترول الضار"), "LDL", "138", "mg/dL", "<130", "high"),
            (now, fats, T("HDL cholesterol", "الكوليسترول النافع"), "HDL", "49", "mg/dL", ">40", "normal"), (now, fats, T("Triglycerides", "الدهون الثلاثية"), "Triglycerides", "96", "mg/dL", "<150", "normal"),
            (now, T("Sugar", "السكر"), T("Three-month sugar", "السكر التراكمي"), "HbA1c", "5.3", "%", "4-5.6", "normal"), (now, thyroid, T("Thyroid hormone", "هرمون الغدة"), "TSH", "1.9", "mIU/L", "0.4-4", "normal"),
            (before, vitamins, T("Vitamin D", "فيتامين د"), "25-OH Vitamin D", "17", "ng/mL", "30-100", "low"), (before, fats, T("LDL cholesterol", "الكوليسترول الضار"), "LDL", "151", "mg/dL", "<130", "high"),
            (before, T("Sugar", "السكر"), T("Three-month sugar", "السكر التراكمي"), "HbA1c", "5.5", "%", "4-5.6", "normal")]
    lunch, night = T("With lunch", "مع الغداء"), T("Evening", "المساء")
    return {
        "pin": T("Repeat vitamin D in March, before breakfast", "إعادة فحص فيتامين د في مارس قبل الإفطار"),
        "results": [dict(zip(("date", "category", "name", "english", "value", "unit", "ref", "status"), (r[0].isoformat(), *r[1:]))) for r in rows],
        "upcoming": [
            {"priority": "basic", "service": "lab", "group": T("March", "مارس"), "name": T("Vitamin D", "فيتامين د"), "english": "25-OH Vitamin D", "preparation": T("No fasting", "بلا صيام"), "reason": T("It was low twice", "كان منخفضًا مرتين"), "note": T("After three months of the supplement", "بعد ثلاثة أشهر من المكمل")},
            {"priority": "basic", "service": "lab", "group": T("March", "مارس"), "name": T("Lipids", "الدهون"), "english": "Lipid panel", "preparation": T("Fasting 10 hours", "صيام 10 ساعات"), "reason": T("LDL is above its range", "الضار أعلى من نطاقه"), "note": ""},
            {"priority": "extra", "service": "hospital", "group": T("Later", "لاحقًا"), "name": T("Eye check", "فحص النظر"), "english": "Eye exam", "preparation": "", "reason": T("Once a year", "مرة في السنة"), "note": T("Bring the old glasses", "إحضار النظارة القديمة")}],
        "supplements": [
            {"name": "Vitamin D3", "group": lunch, "status": "active", "orders": "2", "benefits": T("Bones and immunity", "العظام والمناعة"), "uses": T("A low result", "نتيجة منخفضة"), "note": T("Better with a fatty meal", "أفضل مع وجبة فيها دهون"), "decision": T("Go on until March", "يستمر حتى مارس")},
            {"name": "Omega-3", "group": lunch, "status": "active", "orders": "3", "benefits": T("Heart and blood fats", "القلب ودهون الدم"), "uses": T("LDL above range", "الضار أعلى من نطاقه"), "note": "", "decision": T("Go on", "يستمر")},
            {"name": "Magnesium", "group": night, "status": "course", "orders": "1", "benefits": T("Muscles and sleep", "العضلات والنوم"), "uses": T("Cramps after running", "تشنج بعد الجري"), "note": T("Sleep felt deeper", "النوم أعمق"), "decision": T("Eight weeks", "ثمانية أسابيع")},
            {"name": "Zinc", "group": "", "status": "stopped", "orders": "1", "benefits": T("Immunity", "المناعة"), "uses": "", "note": T("Upset stomach", "أزعج المعدة"), "decision": T("Not again", "لا يُعاد")}],
        "labs": [{"name": T("City Laboratory", "مختبر المدينة"), "about": T("Blood tests", "تحاليل الدم"), "link": "https://example.com"},
                 {"name": T("Family clinic", "عيادة الأسرة"), "about": T("Yearly visit", "زيارة سنوية"), "link": ""}],
        "protocol": {
            "food": [{"badge": T("Breakfast", "الإفطار"), "title": T("Eggs and oats", "بيض وشوفان"), "decision": T("Every working day", "كل يوم عمل"), "detail": T("Two eggs, oats with milk", "بيضتان وشوفان بالحليب"), "reason": T("Keeps hunger away until lunch", "يشبع حتى الغداء"), "tone": "ok"},
                     {"badge": T("Running", "الجري"), "title": T("Three runs a week", "ثلاث مرات أسبوعيًا"), "decision": T("Sunday, Tuesday, Thursday", "الأحد والثلاثاء والخميس"), "detail": T("35 to 60 minutes", "35 إلى 60 دقيقة"), "reason": T("150 km a month is the goal", "الهدف 150 كم في الشهر"), "tone": ""},
                     {"badge": T("Coffee", "القهوة"), "title": T("None after 3 PM", "لا شيء بعد 3 م"), "decision": T("Two cups at most", "كوبان على الأكثر"), "detail": "", "reason": T("Sleep starts earlier", "النوم يبدأ أبكر"), "tone": "warn"}],
            "schedule": [{"when": T("With lunch", "مع الغداء"), "what": "Vitamin D3 + Omega-3", "note": T("With food", "مع الطعام")}, {"when": T("10 PM", "10 م"), "what": "Magnesium", "note": ""}],
            "follow": [{"badge": T("March", "مارس"), "title": T("Repeat the two odd results", "إعادة القيمتين الخارجتين"), "decision": T("Vitamin D and LDL", "فيتامين د والضار"), "detail": "", "reason": "", "tone": "violet"}]},
        "profile": {
            "metrics": [{"icon": "↕", "name": T("Height", "الطول"), "value": T("176 cm", "176 سم")}, {"icon": "◇", "name": T("Weight", "الوزن"), "value": T("78 kg", "78 كجم")}, {"icon": "♡", "name": T("Blood group", "فصيلة الدم"), "value": "O+"}, {"icon": "!", "name": T("Allergies", "الحساسية"), "value": T("None known", "لا يوجد")}],
            "now": [{"icon": "↗", "title": T("Running again", "العودة إلى الجري"), "text": T("Three times a week since autumn.", "ثلاث مرات في الأسبوع منذ الخريف."), "tone": "ok"}, {"icon": "☀", "title": T("Vitamin D", "فيتامين د"), "text": T("Still under its range, rising.", "ما زال تحت نطاقه ويرتفع."), "tone": "warn"}],
            "past": [{"icon": "✓", "title": T("Knee, 2021", "الركبة، 2021"), "text": T("Healed; no pain when running.", "تعافت، ولا ألم عند الجري."), "tone": ""}],
            "actions": [{"title": T("Bed before midnight", "النوم قبل منتصف الليل"), "text": T("Five nights of seven.", "خمس ليالٍ من سبع.")}, {"title": T("10,000 steps", "10,000 خطوة"), "text": T("A walk after dinner.", "مشي بعد العشاء.")}]}}


def main(where: str, last: str = "2026-12-26") -> None:
    folder, day = Path(where), date.fromisoformat(last)
    folder.mkdir(parents=True, exist_ok=True)
    export(folder / "export.zip", day)
    for lang in ("en", "ar"):
        (folder / f"book-{lang}.json").write_text(json.dumps({"app": "sihha-desktop", "goals": {}, "book": book(day, lang == "ar"), "days": {}}, ensure_ascii=False), encoding="utf-8")


if __name__ == "__main__":
    main(*sys.argv[1:])

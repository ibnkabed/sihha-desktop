import json

from sihha.store import Store, clean_reading


def test_a_book_is_kept_and_cleaned(tmp_path):
    s = Store(tmp_path)
    assert s.save_book({"pin": "x", "labs": [{"name": "A", "evil": 1}, "no"], "other": 1})
    again = Store(tmp_path)
    assert again.book["labs"] == [{"name": "A", "about": "", "link": ""}] and again.book["pin"] == "x" and "other" not in again.book


def test_an_unreadable_book_gives_the_previous_one_and_is_kept(tmp_path):
    Store(tmp_path).save_book({"pin": "old"})
    (tmp_path / "book.json").rename(tmp_path / "previous.json")
    (tmp_path / "book.json").write_text("{half", encoding="utf-8")
    s = Store(tmp_path)
    assert s.trouble == "restored" and s.book["pin"] == "old" and list(tmp_path.glob("unreadable-book*"))
    assert Store(tmp_path).trouble == ""


def test_a_newer_file_adds_and_never_drops(api, sample):
    api._store.add_days({"steps": {"2020-01-01": {"steps": 5}}})
    assert api.read(str(sample / "export.zip"))["said"] == "done"
    assert "2020-01-01" in api._store.days["steps"] and api._store.last == "2026-12-26"


def test_backup_and_restore_bring_everything(api, sample, tmp_path):
    assert api.restore_from(str(sample / "book-en.json"))
    api.read(str(sample / "export.zip"))
    api.set_goals({"steps": 8000, "sleep_hours": 99, "monthly_km": 90})
    text = api._store.backup()
    other = Store(tmp_path / "other")
    assert other.restore(text)
    assert (other.book, other.days, other.goals, other.has) == (api._store.book, api._store.days, api._store.goals, api._store.has)
    assert other.goals == {"steps": 8000, "sleep_hours": 7, "monthly_km": 90}


def test_what_is_not_a_backup_changes_nothing(api, sample, tmp_path):
    api.restore_from(str(sample / "book-en.json"))
    before = json.dumps(api.book())
    for n, text in enumerate(("", "[]", '{"app":"else"}', "{")):
        bad = tmp_path / f"{n}.json"
        bad.write_text(text, encoding="utf-8")
        assert api.restore_from(str(bad)) is False
    assert api.restore_from(str(sample / "export.zip")) is False and json.dumps(api.book()) == before


def test_wrong_files_are_named_and_change_nothing(api, sample, tmp_path):
    api.read(str(sample / "export.zip"))
    days = api._store.days
    bad = tmp_path / "x.zip"
    bad.write_bytes(b"x")
    assert api.read(str(bad))["said"] == "other" and api.read(str(tmp_path / "none.zip"))["said"] == "failed" and api._store.days is days
    assert api.file()["percent"] is None


def test_the_week_ends_on_a_saturday(api, sample):
    api.read(str(sample / "export.zip"))
    week = api.week()
    assert (week["start"], week["end"]) == ("2026-12-20", "2026-12-26") and week["steps"] > 1000


def test_wipe_leaves_the_language(api, sample):
    api.set_lang("ar")
    api.read(str(sample / "export.zip"))
    api.restore_from(str(sample / "book-ar.json"))
    api.wipe()
    again = Store(api._store.where)
    assert not again.last and not again.book["results"] and again.settings["lang"] == "ar"


def test_a_reading_carries_no_markup():
    assert clean_reading({"type": "<img>", "<b>": 1, "v": [1, "07:10"]}) == {"type": "", "v": [1, "07:10"]}

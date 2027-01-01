import re

import pytest

PAGES = ["index", "results", "upcoming", "supplements", "protocol", "profile", "labs", "settings"]
ARABIC = re.compile("[\u0600-\u06ff]")


def seen(page):
    return page.evaluate("""() => { const out = []; document.querySelectorAll('body *').forEach(e => {
        if (['SCRIPT', 'STYLE'].includes(e.tagName) || !e.getClientRects().length) return;
        for (const n of e.childNodes) if (n.nodeType === 3 && n.data.trim()) out.push(n.data.trim());
        for (const a of ['title', 'aria-label', 'placeholder']) if (e.hasAttribute(a)) out.push(e.getAttribute(a)); }); return out; }""")


@pytest.mark.parametrize("name", PAGES)
@pytest.mark.parametrize("filled", [False, True])
def test_no_arabic_in_english_and_nothing_spills(page, api, sample, name, filled):
    if filled:
        api.restore_from(str(sample / "book-en.json"))
        api.read(str(sample / "export.zip"))
    for width, height in ((1280, 720), (1920, 1080), (420, 760)):
        page.set_viewport_size({"width": width, "height": height})
        page.go(name)
        assert page.evaluate("document.documentElement.scrollWidth") <= width, width
    assert [t for t in seen(page) if ARABIC.search(t) and t != "العربية"] == []
    assert not [t for t in seen(page) if re.search("undefined|NaN|null|Infinity", t)]


@pytest.mark.parametrize("name", PAGES)
def test_arabic_has_no_english_left(page, api, sample, name):
    api.set_lang("ar")
    page.go(name)
    assert page.evaluate("document.documentElement.dir") == "rtl"
    left = [t for t in seen(page) if re.search("[A-Za-z]{3}", t) and not ARABIC.search(t)]
    assert [t for t in left if t not in ("English", "Apple Health", "Sihha", "Copyright (c) 2026 IbnKabed")] == []


@pytest.mark.parametrize("lang", ["en", "ar"])
def test_every_day_and_tile_of_every_card(page, api, sample, lang):
    api.set_lang(lang)
    api.read(str(sample / "export.zip"))
    page.go("index")
    page.click("#open-health")
    page.wait_for_selector(".ds-card")
    assert page.locator(".ds-card").count() == 6
    bad = page.evaluate("""async lang => { const wrong = [], ids = [...document.querySelectorAll('.ds-card')].map(c => c.dataset.id), card = id => document.querySelector(`.ds-card[data-id="${id}"]`);
        const look = where => { const t = document.querySelector('.ds-grid').innerText; if (/undefined|NaN|null|Infinity/.test(t) || (lang === 'en' && /[\\u0600-\\u06ff]/.test(t))) wrong.push(where + ': ' + t.match(/.*(undefined|NaN|null|Infinity|[\\u0600-\\u06ff]).*/)[0]); };
        for (const id of ids) {
          const tiles = Math.max(1, card(id).querySelectorAll('[data-tile]').length);
          for (let t = 0; t < tiles; t++) {
            card(id).querySelectorAll('[data-tile]')[t]?.click(); look(id + ' tile ' + t);
            for (const d of [1, 8, 15, 20, 26]) { card(id).querySelector(`[data-d="${d}"]`)?.click(); look(`${id} tile ${t} day ${d}`); card(id).querySelector(`[data-d="${d}"]`)?.click(); }
          }
          card(id).querySelector('[data-hr]')?.click(); look(id + ' heart');
        } return wrong; }""", lang)
    assert bad == []
    for _ in range(3):
        back = page.locator(".ds-month button").first
        if back.is_disabled():
            break
        back.click()
        page.wait_for_timeout(150)
    assert "October" in page.inner_text(".ds-month") or lang == "ar"


def fill(page, **values):
    for k, v in values.items():
        e = page.locator(f"dialog [name={k}]")
        e.select_option(v) if e.evaluate("e => e.tagName") == "SELECT" else e.fill(v)


def test_a_result_is_added_changed_and_deleted(page, api):
    page.go("results")
    assert "Press «+ Add»" in page.inner_text("#empty")
    page.click("[data-add=results]")
    page.click("dialog .main")
    assert page.locator("dialog").count() == 1, "a result with no name must not be saved"
    fill(page, name='Iron <b>"x"', value="12", unit="ng/mL", ref="30-100")
    page.click("dialog .main")
    page.wait_for_selector("tbody tr")
    assert api.book()["results"][0]["status"] == "low" and 'Iron <b>"x"' in page.inner_text("tbody")
    page.wait_for_function("window.Sihha?.ready")
    page.click("tbody tr")
    fill(page, value="130", status="")
    page.click("dialog .main")
    page.wait_for_function("document.querySelector('tbody')?.innerText.includes('130')")
    assert api.book()["results"][0]["status"] == "high"
    page.wait_for_function("window.Sihha?.ready")
    page.click("tbody tr")
    page.click("dialog [data-form=delete]")
    page.click("dialog.ask [value=yes]")
    page.wait_for_function("window.Sihha?.ready && !document.querySelector('tbody tr')")
    assert api.book()["results"] == []


@pytest.mark.parametrize("name,where", [("upcoming", "upcoming"), ("supplements", "supplements"), ("labs", "labs"), ("profile", "metrics"), ("profile", "now"), ("profile", "past"), ("profile", "actions")])
def test_every_list_takes_a_row(page, api, name, where):
    page.go(name)
    page.click(f"[data-add={where}]")
    first = "title" if page.locator("dialog [name=title]").count() else "name"
    fill(page, **{first: "Mine"})
    page.click("dialog .main")
    page.wait_for_function("window.Sihha?.ready && document.querySelector('[data-edit]')")
    book = api.book()
    assert (book[where] if where in book else book["profile"][where])[0][first] == "Mine"


def test_the_plan_adds_to_the_open_tab(page, api):
    page.go("protocol")
    page.click("[data-tab=supp]")
    page.click("[data-add=tab]")
    fill(page, when="Noon", what="D3")
    page.click("dialog .main")
    page.wait_for_selector("#supp.active tr[data-edit]")
    assert api.book()["protocol"]["schedule"][0]["what"] == "D3"


@pytest.mark.parametrize("value,ref,state", [("24", "30-100", "low"), ("101", "30-100", "high"), ("30", "30 - 100", "normal"), ("138 mg", "<130", "high"), ("130", "< 130", "high"), ("130", "≤130", "normal"), ("39", ">40", "low"),
                                             ("5", "", "normal"), ("negative", "negative", "normal"), ("1,200", "500-1,000", "high"), ("0.3", "0.4–4", "low")])
def test_state_from_reference(page, value, ref, state):
    page.go("results")
    assert page.evaluate("([v, r]) => window.SihhaForms.state(v, r)", [value, ref]) == state


def test_settings(page, api):
    page.go("settings")
    page.click("[data-set=look] [data-v=light]")
    page.fill("[data-goal=steps]", "8000")
    page.fill("#pin", "Remember")
    page.click("[data-set=auto] [data-v=on]")
    page.wait_for_selector("[data-set=auto] .on[data-v=on]")
    assert page.evaluate("document.documentElement.classList.contains('light')")
    page.click("[data-set=lang] [data-v=ar]")
    page.wait_for_function("document.documentElement.dir === 'rtl' && window.Sihha?.ready")
    s = api._store
    assert (s.goals["steps"], s.book["pin"], s.settings["lang"], s.settings["look"]) == (8000, "Remember", "ar", "light")


def test_wipe_asks_first(page, api, sample):
    api.restore_from(str(sample / "book-en.json"))
    page.go("settings")
    page.click("[data-do=wipe]")
    page.click("dialog [value=no]")
    assert api.book()["results"]
    page.click("[data-do=wipe]")
    page.click("dialog [value=yes]")
    page.wait_for_url("**/index.html")
    assert not api.book()["results"]


@pytest.mark.parametrize("lang", ["en", "ar"])
def test_a_dropped_file_shows_what_came_of_it(page, api, sample, lang, tmp_path):
    api.set_lang(lang)
    page.go("index")
    bad = tmp_path / "x.zip"
    bad.write_bytes(b"x")
    api.read(str(bad))
    page.evaluate("window.Sihha.watch()")
    page.wait_for_selector(".say.bad")
    api.read(str(sample / "export.zip"))
    page.evaluate("window.Sihha.watch()")
    page.wait_for_selector(".week-tile svg")


LUMA = """e => { const c = document.createElement('canvas').getContext('2d'); c.fillStyle = e; c.fillRect(0, 0, 1, 1); const d = c.getImageData(0, 0, 1, 1).data; return .3 * d[0] + .59 * d[1] + .11 * d[2]; }"""


@pytest.mark.parametrize("name", PAGES)
def test_the_light_look_is_dark_words_on_light_with_no_filter(page, api, sample, name):
    """WebKit leaves a filter on the page out of what it draws, so every colour is written for the light look itself."""
    api.restore_from(str(sample / "book-en.json"))
    api.read(str(sample / "export.zip"))
    api._store.keep(look="light")
    page.go(name)
    if name == "index":
        page.click("#open-health")
        page.wait_for_selector(".ds-card")
    assert page.evaluate("[...document.querySelectorAll('html, body, body *')].filter(e => getComputedStyle(e).filter !== 'none').length") == 0
    words = page.evaluate("""luma => { const L = eval(luma), out = []; document.querySelectorAll('body *').forEach(e => {
        if (!e.getClientRects().length || e.closest('.ds-ic, .health-title-icon, button, .pill, .add') || ![...e.childNodes].some(n => n.nodeType === 3 && n.data.trim())) return;
        const s = getComputedStyle(e), c = e.closest('svg') ? s.fill : s.color; if (L(c) > 175) out.push(e.textContent.trim().slice(0, 40) + ' ' + c); }); return out; }""", LUMA)
    assert words == []


def test_the_light_styles_are_up_to_date():
    import make_light
    assert all(path.read_text(encoding="utf-8") == text for path, text in make_light.files().items())


def test_colours_turn_the_same_in_styles_and_scripts(page, api):
    import make_light
    api._store.keep(look="light")
    page.go("index")
    for colour in ("#639922", "#F2C94C", "#05110f", "#E24B4A", "#fff"):
        assert page.evaluate("c => window.Sihha.tone(c)", colour) == make_light.light(colour)


def test_a_narrow_window_names_the_supplement_columns_in_english(page, api, sample):
    api.restore_from(str(sample / "book-en.json"))
    page.set_viewport_size({"width": 420, "height": 760})
    page.go("supplements")
    names = page.evaluate("[...document.querySelector('.supplements-table tbody tr').cells].map(c => getComputedStyle(c, '::before').content)")
    assert len(names) == 8 and all(re.search("[A-Za-z]", n) and not ARABIC.search(n) for n in names), names


@pytest.mark.parametrize("width", [420, 640, 800])
def test_a_narrow_home_page_keeps_its_boxes_apart(page, api, sample, width):
    api.restore_from(str(sample / "book-en.json"))
    api.read(str(sample / "export.zip"))
    page.set_viewport_size({"width": width, "height": 760})
    page.go("index")
    clash = page.evaluate("""() => { const all = s => [...document.querySelectorAll(s)], bad = [];
        for (const set of [all('.report-builder > *'), all('.quick-card, .week-card, .report-builder'), all('.project-link')])
            set.forEach((a, i) => set.slice(i + 1).forEach(b => { const p = a.getBoundingClientRect(), q = b.getBoundingClientRect();
                if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1) bad.push(a.className + ' / ' + b.className); }));
        all('.week-grid b, .file-drop b').forEach(e => { if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') bad.push(e.textContent); });
        return bad; }""")
    assert clash == []

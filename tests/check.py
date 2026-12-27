"""Run with Python 3.9+ and Playwright Chromium. No HTTP server or Zotero profile."""
from pathlib import Path
import argparse
import json
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
DEMO = ROOT / "examples"
ITEMS = json.loads((DEMO / "items.json").read_text(encoding="utf-8"))
BILINGUAL = (DEMO / "bilingual.csl").read_text(encoding="utf-8")
SINGLE = (DEMO / "single.csl").read_text(encoding="utf-8")
THRESHOLD = BILINGUAL.replace(
    '<layout locale="en"><text macro="entry"/></layout>',
    '<layout locale="en"><names variable="author"><name et-al-min="3" et-al-use-first="2"/></names></layout>')
THREE = dict(ITEMS[1], author=ITEMS[1]["author"][:3])
# Both citations would otherwise be "Reed et al. (2024)". The fourth author differs.
AMBIGUOUS = SINGLE.replace('default-locale="zh-CN"', 'default-locale="en-US"').replace(
    '<citation>\n    <layout prefix="[" suffix="]" delimiter=", "><text variable="citation-number"/></layout>',
    '<citation et-al-min="4" et-al-use-first="1" disambiguate-add-names="true" '
    'disambiguate-add-givenname="true"><layout>'
    '<names variable="author"><name form="short"/></names>'
    '<date variable="issued"><date-part name="year"/></date></layout>').replace(
        '<bibliography et-al-min="4" et-al-use-first="3">',
        '<bibliography et-al-min="4" et-al-use-first="1"><sort><key variable="title"/></sort>')
PAIR = [dict(ITEMS[1], id=i, language="en", title=title, issued={"date-parts": [[2024]]},
             author=ITEMS[1]["author"][:3] + [{"family": last}])
        for i, (title, last) in enumerate([("Water Z", "Moon"), ("Water A", "Wind")])]


def paste(page, kind, value, invalid=False):
    page.locator(f'[data-paste="{kind}"]').click()
    page.locator("textarea").fill(value if isinstance(value, str) else json.dumps(value))
    page.keyboard.press("Control+Enter")
    if invalid:
        expect(page.locator("#error")).to_be_visible()
        page.keyboard.press("Escape")
    expect(page.locator("dialog")).not_to_be_visible()


def download(page):
    page.locator("#download").click()
    with page.expect_download() as action:
        page.locator("#buttons .dark").click()
    file = action.value
    assert file.suggested_filename == "csl-locale-check.txt"
    return file.path().read_text(encoding="utf-8-sig")


def render(page):
    page.locator("#render").click()
    expect(page.locator(".rendered").first).to_be_visible(timeout=11000)
    result = page.locator(".rendered").all_text_contents()
    page.keyboard.press("Escape")
    return result


def static_rules(page):
    assert page.evaluate("() => [Samples.bilingual, Samples.single, JSON.parse(Samples.json)]") == [
        BILINGUAL, SINGLE, ITEMS]

    def rows(style, items=ITEMS, locale=""):
        return page.evaluate("""args => {
          const s = LocaleCheck.parseStyle(args[0]);
          return LocaleCheck.parseItems(JSON.stringify(args[1])).map(item => {
            const c = LocaleCheck.diagnose(s, item, args[2]);
            return [c.current.layout?.index, c.current.word, c.status, c.trial.word];
          });
        }""", [style, items, locale])

    tags = ["en", "eng", "en-GB", "en-US", "en_US", "EN", "en ", " en", "en-US ", " ", "", None]
    probes = [dict(ITEMS[1], language=tag) for tag in tags]
    matched = [True, False, True, True, True, False, False, False, True, False, False, False]
    assert [r[0] for r in rows(BILINGUAL, probes)] == [1 if yes else 2 for yes in matched]
    assert [r[0] for r in rows(BILINGUAL.replace('locale="en"', 'locale="en-US"'), probes)] == [
        1, 2, 2, 1, 1, 2, 2, 2, 2, 2, 2, 2]
    assert rows(BILINGUAL.replace('locale="en"', 'locale="zh en"'))[2][1] == "等"
    assert [r[2] for r in rows(SINGLE)] == ["ok", "both", "style", "both"]
    assert rows(THRESHOLD, THREE) == [[2, None, "item", "et al."]]
    assert rows(BILINGUAL, THREE)[0][2] == "skip"
    assert rows(BILINGUAL.replace('et-al-use-first="3"', 'et-al-use-first="2" et-al-use-last="true"'))[1][2] == "skip"
    assert rows(BILINGUAL, {"type": "book", "title": "Untitled"})[0][2] == "review"
    assert rows(BILINGUAL, dict(ITEMS[1], author=[{"literal": "Lab"}] * 4))[0][2] == "review"
    assert rows(BILINGUAL, dict(ITEMS[2], title="中文题目，不据此推断语种"))[0][2] == "ok"
    assert rows(AMBIGUOUS, PAIR)[0][1:3] == [None, "review"]
    assert rows(AMBIGUOUS.replace('add-names="true"', 'add-names="false"'), PAIR)[0][1] == "et al."
    unfixed = SINGLE.replace(' default-locale="zh-CN"', '')
    assert rows(unfixed)[2][2] == "review"
    assert rows(unfixed, ITEMS, "en-US")[2][1] == "et al."
    override = '<locale xml:lang="en"><terms><term name="et-al">等</term></terms></locale>'
    assert rows(BILINGUAL.replace("<macro ", override + "<macro "))[2][2] == "style"
    assert rows(BILINGUAL.replace("<macro ", override.replace("等", "") + "<macro "))[2][1] == ""
    for change in [
        BILINGUAL.replace('<text macro="entry"/>', '<text macro="missing"/>'),
        BILINGUAL.replace('<text variable="title"/>', '<text macro="entry"/>'),
        BILINGUAL.replace('<names variable="author">', '<choose><if variable="author"><names variable="author">')
        .replace('</names>', '</names></if></choose>'),
        BILINGUAL.replace('<layout><text macro="entry"/></layout>', ''),
    ]:
        assert rows(change)[2][2] == "review"


def browser_flow(page, width, errors):
    expect(page).to_have_title("引文校样 · CSL Locale Check")
    expect(page.locator("#before")).to_contain_text("Reed, Lin, Vega, 等")
    expect(page.locator("#after")).to_contain_text("Reed, Lin, Vega, et al.")
    assert page.locator("#render").is_hidden()
    page.locator('[data-style="single"]').click()
    expect(page.locator("#layout-count")).to_contain_text("1 个已注释")
    expect(page.locator("#finding")).to_contain_text("只改语言还不够")
    page.locator("#rows button").nth(2).press("Enter")
    expect(page.locator("#paper")).to_be_focused()
    expect(page.locator("#finding")).to_contain_text("先核对样式")
    page.locator("#detail").click()
    expect(page.locator("dialog")).to_contain_text("学校或期刊是否要求中英分排")
    expect(page.locator("dialog")).to_contain_text("citeproc-js 的 CSL-M 扩展")
    expect(page.locator("dialog")).to_contain_text("文档首选项")
    page.keyboard.press("Escape")
    page.locator("#search").fill("潮间带")
    expect(page.locator("#number")).to_have_text("第 01 条")
    page.locator("#target").select_option("en")
    expect(page.locator("#finding")).to_contain_text("只改语言还不够")
    page.locator("#restore").click()
    for invalid in ["[]", "{", '{"type":"module"}', '{"type":"FeatureCollection","features":[]}',
                    {"type": "Point", "coordinates": [0, 0]}, [ITEMS[1], {"itemType": "book"}]]:
        paste(page, "items", invalid, invalid=True)
    # Chromium adds styled <parsererror> elements to malformed XML documents.
    # Require the exact same CSP messages as a bare DOMParser call in this browser.
    assert not errors, errors
    page.evaluate("() => { new DOMParser().parseFromString('<style>', 'application/xml'); }")
    native = errors[:]
    assert all("inline style" in msg and "style-src" in msg for msg in native), native
    paste(page, "style", "<style>", invalid=True)
    assert errors == native + native, errors
    errors.clear()
    for invalid in ["<style><citation/></style>", '<!DOCTYPE a><style/>',
                    '<style><info><link rel="independent-parent"/></info></style>']:
        paste(page, "style", invalid, invalid=True)
    expect(page.locator("#rows button")).to_have_count(4)
    expect(page.locator("#mode")).to_have_text("示例")
    for kind, name in [("style", "bilingual.csl"), ("items", "items.json")]:
        with page.expect_file_chooser() as chooser:
            page.locator(f'[data-import="{kind}"]').click()
        chooser.value.set_files(DEMO / name)
        expect(page.locator("#mode")).to_contain_text("我的")
    expect(page.locator("#mode")).to_have_text("我的材料")
    expect(page.locator("#method")).to_contain_text("静态推断")
    paste(page, "style", THRESHOLD)
    paste(page, "items", THREE)
    expect(page.locator("#before")).to_contain_text("不缩写")
    expect(page.locator("#after")).to_contain_text("et al.")
    assert "不缩写\ten\tet al.\t查条目" in download(page)
    paste(page, "style", AMBIGUOUS)
    paste(page, "items", PAIR)
    expect(page.locator("#explain")).to_contain_text("消歧")
    report = download(page)
    assert "消歧" in report and "相符" not in report and "待预览" in report
    override = '<locale><terms><term name="et-al">PrivateTerm</term></terms></locale>'
    paste(page, "style", BILINGUAL.replace("<macro ", override + "<macro "))
    paste(page, "items", [dict(ITEMS[2], title="<b>PrivateTitle</b>" + "文" * 1000,
                                language="PrivateCode", DOI="PrivateDOI", id="PrivateID"),
                          dict(ITEMS[1], language={"toString": None})] + ITEMS * 11)
    expect(page.locator("#rows b")).to_have_count(0)
    assert page.evaluate("document.documentElement.scrollWidth") <= width
    page.locator("#next").click()
    expect(page.locator("#page")).to_have_text("2 / 2")
    page.locator("#issues").click()
    report = download(page)
    assert "Private" not in report and "Reed" not in report and "tidal-1" not in report
    assert "已隐藏" in report and "自定义" in report and "46\t" in report
    page.locator("#clear").click()
    page.keyboard.press("Escape")
    expect(page.locator("#download")).to_be_enabled()
    page.locator("#clear").click()
    page.locator("#buttons .dark").click()
    expect(page.locator("#download")).to_be_disabled()
    assert "Private" not in page.locator("body").text_content()
    page.locator("#restore").click()
    assert page.evaluate("localStorage.length + sessionStorage.length") == 0


def actual_engine(page):
    # Compare all displayed before/after excerpts with real text-mode output.
    for key in ["bilingual", "single"]:
        page.locator(f'[data-style="{key}"]').click()
        for i in range(4):
            page.locator("#rows button").nth(i).click()
            outputs = render(page)
            assert len(outputs) == 2
            for side, result in zip(["before", "after"], outputs):
                assert result.startswith(page.locator("#" + side).inner_text()), (key, side, result)
    paste(page, "style", THRESHOLD)
    paste(page, "items", THREE)
    a, b = render(page)
    assert "Vega" in a and "et al." in b
    paste(page, "style", AMBIGUOUS)
    paste(page, "items", PAIR)
    entry = render(page)[0]
    assert "Moon" in entry and "Wind" not in entry and "et al." not in entry, entry
    paste(page, "style", AMBIGUOUS.replace('add-names="true"', 'add-names="false"'))
    assert "et al." in render(page)[0]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--preview", action="store_true", help="also check the personal preview built locally")
    args = parser.parse_args()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=["--disable-logging"])
        for width, filename in [(1366, "index.html"), (360, "index.html")] + (
                [(390, "preview.local.html")] if args.preview else []):
            context = browser.new_context(viewport={"width": width, "height": 820}, locale="zh-CN", offline=True)
            page = context.new_page()
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.on("console", lambda m: errors.append(m.text) if m.type in ("error", "warning") else None)
            context.on("request", lambda r: errors.append(r.url) if not r.url.startswith(("file:", "blob:")) else None)
            page.set_default_timeout(5000)
            page.goto((ROOT / filename).as_uri())
            if width == 1366:
                static_rules(page)
            if filename == "index.html":
                browser_flow(page, width, errors)
            else:
                actual_engine(page)
            assert not errors, errors
            print(f"PASS  Chromium {browser.version}  {width}px  {filename}")
            context.close()
        browser.close()


if __name__ == "__main__":
    main()

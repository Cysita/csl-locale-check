# CSL Locale Check · 引文校样

**[Try online](https://cysita.github.io/csl-locale-check/)** · **[Download offline ZIP](https://github.com/Cysita/csl-locale-check/releases/download/v1.0.1/csl-locale-check-v1.0.1-offline.zip)** · [简体中文](README.md) · [Mobile interface](docs/mobile.png) · [Sample CSL JSON](examples/items.json)

**Why does one English reference end in 等 and another in et al.?** Check the item's original language tag against the bibliography layouts that are actually active in the style.

Open the online demo or extract the whole ZIP and open `index.html` in a browser. The interface is in Simplified Chinese. Both versions work without Zotero. Once extracted, the offline version needs no network connection.

![The selected item misses the English layout with eng. Changing only its language to en changes the author abbreviation to et al.](docs/desktop.png)

## See the difference

Start on row 02. Toggle **中英分排** (separate English layout) and **统一中文** (Chinese throughout). Here are the author excerpts rendered by citeproc-js 1.4.61 from Zotero 7.0.27 for the same four-author example.

| Style | Original `eng` | Change only the tag to `en` |
| --- | --- | --- |
| [Bilingual](examples/bilingual.csl) | Reed, Lin, Vega, 等 | Reed, Lin, Vega, **et al.** |
| [Single layout](examples/single.csl) | Reed, Lin, Vega, 等 | Reed, Lin, Vega, **等** |

In the second file, the English layout is inside an XML comment. Changing the item alone cannot activate it. The examples are original teaching fixtures, unsuitable for submission. To save a sample, choose **查看源码** (view style) or **查看条目** (view items), then **保存示例文件** (save sample).

## Check your own references

First check whether your institution or journal requires different terms for Chinese and English references. If it requires 等 throughout, an English reference ending in 等 is already correct.

1. Select records in Zotero, including related items that may need disambiguation. Right-click, choose **Export Items** and select **CSL JSON**.
2. In Word, check the style under Zotero → Document Preferences. Get the matching `.csl` file or copy its XML from Zotero's Style Editor.
3. Use **导入** (import), drag and drop, or **粘贴** (paste) in each panel. **我的材料** means both samples have been replaced. If the style has no default locale, select the document's output language.
4. Select a row. **按英文核对 / 按中文核对** sets the language assumption for the comparison. A missing tag initially gets an English trial. The tool never infers the publication language from the title.
5. Open **依据与处理步骤** for the layout, thresholds and steps. Check the same items in [Zotero Style Preview](https://www.zotero.org/support/dev/citation_styles/preview_pane). After making corrections in Zotero, confirm the [document settings and refresh](https://www.zotero.org/support/word_processor_plugin_usage).

| Label | Meaning |
| --- | --- |
| 查条目 | Check the language field. A nonstandard spelling may still work, depending on the style. |
| 查样式 | Inspect the active layout and its `et-al` term. Preserve valid regional tags. |
| 查两处 | The language trial alone does not produce the target term. Check both inputs. |
| 需预览 | Preview the references together. Name disambiguation can expand the entire author list. |
| 相符 / 不适用 | The expected term matches the assumption, or neither case uses an abbreviation term. |

Filter with **需核对**, or search by title or tag. Use Tab and Enter to navigate, Esc to close a dialog, Ctrl / Cmd + Enter to submit pasted text. **导出清单** downloads a plain-text checklist in original input order, independent of filters and temporary language choices.

## How far the check goes

The built-in demonstration uses verified excerpts. Imported files receive a **static diagnosis** focused on author abbreviations in the bibliography. The tool follows direct layouts and reachable author macros, checks common term overrides, and evaluates the original and trial thresholds separately. A three-author item can start abbreviating after a change of layout.

- Selecting a layout such as `<layout locale="en">` by item language relies on [citeproc-js’s CSL-M extension](https://citeproc-js.readthedocs.io/en/latest/csl-m/#cs-layout-extension). [CSL 1.0.2](https://github.com/citation-style-language/schema/blob/v1.0.2/schemas/styles/csl.rnc#L348-L356) allows one bibliography layout. The [official style repository](https://github.com/citation-style-language/styles/blob/60f9138097017edfc9fc6f1ab667694ee5d263c3/STYLE_REQUIREMENTS.md#L204-L206) requires styles to pass CSL validation, so it cannot accept styles with this extension enabled.
- A locale definition alone creates no layout. Matching uses the raw tag before normalization. For example, `en_US` matches `en` in the bilingual fixture with this processor, while `eng` does not.
- Conditional author paths, institutional authors, complex terms, [name disambiguation](https://docs.citationstyles.org/en/stable/specification.html#disambiguation), unsupported languages and missing macros may require preview. For dependent styles, inspect the independent parent separately and verify any locale override in the original style.
- Use UTF-8 independent CSL 1.0-family styles up to 2 MiB and [CSL JSON](https://github.com/citation-style-language/schema/blob/master/schemas/input/csl-data.json) arrays or individual items up to 8 MiB and 3,000 records. This tool does not validate the full schema, in-text citations, document fields or journal requirements.

## Optional private rendering

With Python 3.9+ and an installed copy of Zotero, run the following command in the project directory. The default Windows installation is detected. For other locations, supply the path to `app/omni.ja` from a **trusted installation** as the argument. This is an application resource, separate from your library.

```sh
python make_preview.py
```

Open `preview.local.html` with its neighboring files intact. Click **本机引擎实测** for a [real rendering comparison](docs/preview.png). A local worker processes the imported batch, finds the selected entry after sorting and shows its plain-text output. The second run, when shown, changes only that item's language or swaps to the indicated sample style. The checklist remains a static diagnosis.

Tested with the Windows resources from Zotero 7.0.27. Other versions may differ. Missing citations, document order and editor settings can affect numbering and disambiguation. After a 10-second timeout, try a smaller batch that includes potentially ambiguous items.

**Keep the generated page private.** It contains the engine and locale resources from your installation. Do not commit, publish or share it. Move an old copy aside before rebuilding. No processor, locale bundle or third-party style ships in this repository.

## Privacy and tests

Processing stays in the browser. The tool never connects to your library, writes back to items, requests external assets, uses browser storage or sends telemetry. **清空** clears the inputs. The TXT report includes sequence numbers, common language tags, author counts, layout indices and trial results. It omits titles, personal names, identifiers, filenames and arbitrary term values. Original CSL JSON may contain identifying data.

Run the browser tests with Python and Playwright Chromium. The first two commands install test dependencies and can be skipped in an existing environment.

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/check.py
```

After building the private page, use `python tests/check.py --preview` instead to include real-engine checks for both styles, four sample records, layout-specific thresholds and a pair of ambiguous citations.

For related workflows, see the [Visual CSL Editor](https://editor.citationstyles.org/visualEditor/), [Linter for Zotero](https://zotero-chinese.com/user-guide/plugins/linter) and the [Chinese Zotero community guide](https://zotero-chinese.com/user-guide/faqs/word-addon).

We checked two specific style revisions with the same synthetic items and citeproc-js 1.4.61 from Zotero 7.0.27. Changing row 02 from `eng` to `en` kept 等 in the [official GB/T 7714-2015 numeric style](https://github.com/citation-style-language/styles/blob/f4756f3aa53ec2dbeff347834fa05ba7050df1a3/china-national-standard-gb-t-7714-2015-numeric.csl#L431-L439), where the English layout is commented out. The [Chinese community’s Tsinghua numeric style](https://github.com/zotero-chinese/styles/blob/5296c389844ff7486c0ab7d206852333f7a04a31/src/%E6%B8%85%E5%8D%8E%E5%A4%A7%E5%AD%A6%EF%BC%88%E9%A1%BA%E5%BA%8F%E7%BC%96%E7%A0%81%EF%BC%89/%E6%B8%85%E5%8D%8E%E5%A4%A7%E5%AD%A6%EF%BC%88%E9%A1%BA%E5%BA%8F%E7%BC%96%E7%A0%81%EF%BC%89.csl#L442-L451) enables that layout, so the term changed to et al. Check your local revisions, as upstream files can change.

Independent project, unaffiliated with Zotero. Original code and fixtures are [MIT licensed](LICENSE). The locally installed [citeproc-js](https://github.com/zotero/citeproc-js) and [CSL locales](https://github.com/citation-style-language/locales) retain their respective licenses.

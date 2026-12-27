// Original, synthetic CSL JSON. The two styles only differ in their English layout and metadata.
"use strict";
const Samples = (() => {
  const items = [
    {
      id: "tidal-1", type: "article-journal", title: "潮间带植物的季节节律", language: "zh-CN",
      author: [{ family: "林", given: "芦" }, { family: "苏", given: "月" },
        { family: "许", given: "川" }, { family: "陈", given: "小屿" }],
      issued: { "date-parts": [[2024]] }
    },
    {
      id: "tidal-2", type: "article-journal", title: "Field Notes on Tidal Pools", language: "eng",
      author: [{ family: "Reed" }, { family: "Lin" }, { family: "Vega" }, { family: "Shore" }],
      issued: { "date-parts": [[2025]] }
    },
    {
      id: "tidal-3", type: "article-journal", title: "Light across the Estuary", language: "en",
      author: [{ family: "Hart" }, { family: "Yu" }, { family: "Moon" }, { family: "Dune" }],
      issued: { "date-parts": [[2023]] }
    },
    {
      id: "tidal-4", type: "article-journal", title: "Driftwood after the Rain",
      author: [{ family: "Rios" }, { family: "Song" }, { family: "Hale" }, { family: "Wells" }],
      issued: { "date-parts": [[2025]] }
    }
  ];
  const english = '<layout locale="en"><text macro="entry"/></layout>';
  function style(bilingual) {
    const slug = bilingual ? "bilingual" : "single";
    return `<?xml version="1.0" encoding="utf-8"?>
<style xmlns="http://purl.org/net/xbiblio/csl" class="in-text" version="1.0" default-locale="zh-CN">
  <info>
    <title>引文校样 · ${bilingual ? "中英分排" : "统一中文"}（演示）</title>
    <id>urn:csl-locale-check:${slug}</id>
    <updated>2026-12-27T00:00:00Z</updated>
  </info>
  <macro name="entry">
    <group delimiter=". ">
      <names variable="author"><name initialize="false"/></names>
      <text variable="title"/>
    </group>
  </macro>
  <citation>
    <layout prefix="[" suffix="]" delimiter=", "><text variable="citation-number"/></layout>
  </citation>
  <bibliography et-al-min="4" et-al-use-first="3">
    ${bilingual ? english : "<!-- " + english + " -->"}
    <layout><text macro="entry"/></layout>
  </bibliography>
</style>\n`;
  }

  // Author excerpts from citeproc-js 1.4.61 in text mode, checked in tests/check.py.
  // Keys refer to the unedited item, a probe with language=en and a probe with language=zh.
  const proof = {
    prefix: ["林芦, 苏月, 许川, ", "Reed, Lin, Vega, ", "Hart, Yu, Moon, ", "Rios, Song, Hale, "],
    bilingual: { raw: ["等", "等", "et al.", "等"], en: "et al.", zh: "等" },
    single: { raw: ["等", "等", "等", "等"], en: "等", zh: "等" }
  };
  return { bilingual: style(true), single: style(false), json: JSON.stringify(items, null, 2) + "\n", proof };
})();

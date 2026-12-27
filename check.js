// A small, conservative bibliography inspector. No XML is mounted in the page.
"use strict";
const LocaleCheck = (() => {
  const NS = "http://purl.org/net/xbiblio/csl";
  // CSL 1.0.2, Appendix III (types). A generic JSON "type" is not enough.
  const itemTypes = new Set((
    "article article-journal article-magazine article-newspaper bill book broadcast chapter classic " +
    "collection dataset document entry entry-dictionary entry-encyclopedia event figure graphic hearing " +
    "interview legal_case legislation manuscript map motion_picture musical_score pamphlet paper-conference " +
    "patent performance periodical personal_communication post post-weblog regulation report review " +
    "review-book software song speech standard thesis treaty webpage"
  ).split(" "));
  const limits = { style: 2 * 1024 * 1024, items: 8 * 1024 * 1024, count: 3000 };
  const plain = v => !!v && typeof v === "object" && !Array.isArray(v);
  const words = v => v?.trim().split(/\s+/).filter(Boolean) || [];
  const attr = (el, name) => el?.getAttribute(name);
  const children = (el, name) => Array.from(el?.children || [])
    .filter(child => child.namespaceURI === el.namespaceURI && (!name || child.localName === name));
  const first = (el, name) => children(el, name)[0];
  const clean = (s, max = 100) => {
    const t = String(s ?? "").replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, "�");
    return t.length > max ? t.slice(0, max) + "…" : t;
  };
  function input(raw, kind) {
    if (new Blob([raw]).size > limits[kind]) {
      throw new Error("文件过大。上限为 " + limits[kind] / 1048576 + " MiB，请缩小范围后重试。");
    }
    if (raw.includes("\0")) throw new Error("请使用 UTF-8 文本文件。");
    return raw.replace(/^\uFEFF/, "").trim();
  }

  function parseItems(raw) {
    const text = input(raw, "items");
    if (!text) throw new Error("请粘贴 CSL JSON，或在 Zotero 中导出所选条目。");
    let data;
    try { data = JSON.parse(text); }
    catch { throw new Error("JSON 解析失败。请检查引号、逗号和括号，或重新导出 CSL JSON。"); }
    const list = Array.isArray(data) ? data : [data];
    if (!list.length) throw new Error("没有文献。请至少选择一条再导出。");
    if (list.length > limits.count) throw new Error("一次最多检查 3,000 条，请分批导出。");
    return list.map((item, i) => {
      if (!plain(item) || !itemTypes.has(item.type) || "itemType" in item || "creators" in item ||
          !["id", "title", "author", "editor", "issued", "DOI", "URL", "language"].some(k => Object.hasOwn(item, k))) {
        throw new Error("第 " + (i + 1) + " 条缺少可识别的 CSL 类型或文献信息。请从 Zotero 导出 CSL JSON，勿用 API JSON 或 Better BibTeX JSON。");
      }
      const authors = item.author ?? [];
      const valid = Array.isArray(authors) && authors.every(a => plain(a) &&
        [a.family, a.literal].some(x => typeof x === "string" && x.trim()));
      const institution = valid && authors.some(a => a.literal || a["parse-names"] === false);
      return {
        number: i + 1, title: typeof item.title === "string" && item.title.trim()
          ? clean(item.title.trim(), 600) : "（无题名）",
        language: item.language, special: item.type === "software" || !!item.multi,
        count: valid ? authors.length : null, institution
      };
    });
  }

  // Follow only paths reachable from a bibliography layout. A conditional title, for
  // example, must not invalidate an unconditional author macro. Do not expand an
  // author's substitute editor list as a second use of the author variable.
  function authorRule(root, bib, layout, macros) {
    const matches = [];
    let problem = "", visits = 0;
    function walk(el, path, conditional, depth) {
      if (problem) return;
      if (++visits > 6000 || depth > 60) { problem = "布局或宏嵌套过深"; return; }
      const kind = el.localName;
      if (kind === "text") {
        if (attr(el, "term") === "et-al" || /等|et\s+al\b/i.test(attr(el, "value") || "")) {
          problem = "样式另行输出了缩写词"; return;
        }
        const ref = attr(el, "macro");
        if (ref === null) return;
        if (path.includes(ref) || !macros.get(ref)) { problem = "宏缺失、同名或循环引用"; return; }
        walk(macros.get(ref), path.concat(ref), conditional, depth + 1);
        return;
      }
      if (kind === "names") {
        const vars = words(attr(el, "variable"));
        if (vars.includes("author")) {
          if (conditional || vars.length !== 1) problem = "作者位于条件分支、替代或多角色列表中";
          else matches.push({ names: el, path });
          return;
        }
      }
      if (kind === "alternative" || kind === "alternative-text") {
        problem = "样式使用了替代语言扩展"; return;
      }
      for (const ch of children(el)) {
        if (problem) break;
        walk(ch, path, conditional || ["choose", "substitute", "if", "else-if"].includes(kind), depth + 1);
      }
    }
    walk(layout, [], false, 0);
    if (problem) return { problem };
    if (!matches.length) return { problem: "在这条布局中未找到直接输出 author 的规则" };
    if (matches.length !== 1) return { problem: "同一布局有多个作者列表" };
    const { names, path } = matches[0];
    const name = first(names, "name");
    const scopes = [name, bib, root];
    const setting = key => scopes.find(n => n?.hasAttribute(key));
    const get = key => attr(setting(key), key);
    const min = get("et-al-min"), keep = get("et-al-use-first");
    const via = path.map(x => clean(x, 40)).join(" → ");
    if (attr(name, "form") === "count" || get("name-form") === "count" ||
        names.hasAttribute("et-al-min") || names.hasAttribute("et-al-use-first") ||
        bib.hasAttribute("subsequent-author-substitute") ||
        children(names, "name").length > 1 || first(names, "institution") ||
        (attr(first(names, "et-al"), "term") || "et-al") !== "et-al") {
      return { via, problem: "姓名计数、替代或自定义作者格式需要实际预览" };
    }
    if (min == null && keep == null) return { via, min: null };
    if (!/^[1-9]\d{0,5}$/.test(min) || !/^[1-9]\d{0,5}$/.test(keep) || +keep >= +min) {
      return { via, problem: "作者省略阈值缺失或不适用" };
    }
    const last = get("et-al-use-last");
    if ((last && !["true", "false"].includes(last)) || (last === "true" && +keep + 2 > +min)) {
      return { via, problem: "末位作者规则与省略阈值需要复核" };
    }
    return { via, min: +min, keep: +keep, last: last === "true",
      source: [...new Set(["et-al-min", "et-al-use-first"].map(k => setting(k).localName))].join(" / ") };
  }

  function parseStyle(raw) {
    const text = input(raw, "style");
    if (!text) throw new Error("请粘贴完整的 CSL 样式源码。");
    if (/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(text)) {
      throw new Error("仅接受不含 DTD、实体声明或外部样式表的 CSL 文件。");
    }
    const doc = new DOMParser().parseFromString(text, "application/xml");
    const root = doc.documentElement;
    if (!root || doc.getElementsByTagNameNS("*", "parsererror").length) {
      throw new Error("XML 解析失败。请确认复制了完整的 .csl 文件，检查标签及注释是否闭合。");
    }
    if (root.localName !== "style" || (root.namespaceURI && root.namespaceURI !== NS)) {
      throw new Error("未找到 CSL 的 style 根元素。请选择 .csl 源文件，勿粘贴下载网页。");
    }
    if (doc.getElementsByTagName("*").length > 18000) throw new Error("样式结构过大，请精简后再试。");
    const info = first(root, "info");
    if (children(info, "link").some(link => attr(link, "rel") === "independent-parent")) {
      throw new Error("这是依赖样式。请根据 independent-parent 找到独立父样式后单独检查。子样式可覆盖语言，最终请在 Zotero 中选回子样式预览。");
    }
    const bib = first(root, "bibliography");
    if (!bib || children(root, "bibliography").length !== 1) {
      throw new Error("需要一个 bibliography 参考文献表。正文引注 citation 的布局无法代替它。");
    }
    const nodes = children(bib, "layout");
    if (!nodes.length || nodes.length > 24) throw new Error("未找到参考文献布局，或布局超过 24 个。");
    const macros = new Map();
    for (const node of children(root, "macro")) {
      const key = attr(node, "name");
      macros.set(key, macros.has(key) ? null : node);
    }
    const layouts = nodes.map((el, index) => ({
      index: index + 1, locale: attr(el, "locale"), tags: words(attr(el, "locale")),
      rule: authorRule(root, bib, el, macros)
    }));
    const walker = doc.createTreeWalker(bib, NodeFilter.SHOW_COMMENT);
    let ignored = 0, comment;
    while ((comment = walker.nextNode())) {
      ignored += (comment.data.match(/<(?:[\w.-]+:)?layout(?=[\s/>])/g) || []).length;
    }
    const terms = new Map();
    for (const locale of children(root, "locale")) {
      const key = attr(locale, "xml:lang") ?? "";
      for (const term of children(first(locale, "terms"), "term")) {
        if (attr(term, "name") !== "et-al") continue;
        const complex = term.children.length || (attr(term, "form") || "long") !== "long"
          || term.textContent.length > 48 || terms.has(key) || term.attributes.length > 2;
        terms.set(key, complex ? null : clean(term.textContent.trim(), 48));
      }
    }
    const fixed = attr(root, "default-locale");
    const tag = /^[a-z]{2}(?:-[A-Z]{2})?$/;
    let problem = "";
    if (layouts.at(-1).locale !== null || layouts.slice(0, -1).some(l => !l.tags.length)) {
      problem = "多布局样式须将唯一不带 locale 的默认布局放在最后。";
    } else if (layouts.some(l => l.tags.length > 40 || l.tags.some(t => !tag.test(t)) ||
        (l.locale && l.locale !== l.locale.trim())) || (fixed != null && !tag.test(fixed))) {
      problem = "样式使用了非常规或复杂语言标签，无法可靠选择布局。";
    } else if (root.namespaceURI !== NS || root.prefix ||
        (attr(root, "version") && !/^1\.0(?:\.\d+)?$/.test(attr(root, "version")))) {
      problem = "仅列出结构。请使用带标准 CSL 命名空间的 1.0 系列独立样式。";
    }
    const disambiguate = [root, first(root, "citation"), bib].some(el =>
      ["true", "1"].includes(attr(el, "disambiguate-add-names")));
    return { title: clean(first(info, "title")?.textContent.trim() || "未命名样式"),
      layouts, fixed, terms, ignored, problem, disambiguate };
  }

  // Match the unmodified field. Cleaning a tag *before* layout selection hides
  // the very difference we want to demonstrate. Tested against citeproc-js 1.4.61.
  const bases = new Map([["en", "en-US"], ["zh", "zh-CN"]]);
  const expand = tag => bases.get(tag) || tag;
  const normalTerm = tag => ({ "en-US": "et al.", "en-GB": "et al.", "zh-CN": "等", "zh-TW": "等" })[tag];
  function describe(raw) {
    if (raw === undefined || raw === null || raw === "") {
      return { label: raw === undefined ? "未填" : raw === null ? "null" : "空值", issue: "语言字段为空" };
    }
    if (typeof raw !== "string") return { label: "非文本", issue: "语言字段不是文本", unknown: true };
    const label = clean(raw.replace(/[\u200B-\u200D\uFEFF]/g, "⟂").replace(/\s/g, "␣"), 48);
    const stripped = raw.trim();
    if (!stripped) return { label: clean(label, 12), issue: "语言字段只有空白" };
    if (raw.length > 80 || /[<>]/.test(raw)) return { label, unknown: true, issue: "复杂语言字段需在 Zotero 中确认" };
    const pieces = stripped.replace(/_/g, "-").split("-");
    const part = pieces[0].toLowerCase();
    let base;
    if (/^(en|eng|english|英文|英语)$/.test(part)) base = "en";
    if (/^(zh|zho|chi|chinese|中文|汉语)$/.test(part)) base = "zh";
    const issues = [];
    if (raw !== stripped) issues.push("首尾有空白");
    if (raw.includes("_")) issues.push("请用连字符代替下划线");
    if (base && part !== base) issues.push("该写法与布局代码 " + base + " 不同");
    if (base && part === base && pieces[0] !== base) issues.push("大小写可能影响匹配");
    if (pieces[1] && /^[A-Za-z]{2}$/.test(pieces[1]) && pieces[1] !== pieces[1].toUpperCase()) {
      issues.push("地区代码建议大写");
    }
    let corrected = base;
    if (base && pieces.length === 2 && /^[A-Za-z]{2}$/.test(pieces[1])) {
      corrected = base + "-" + pieces[1].toUpperCase();
    } else if (pieces.length > 1) {
      return { label, base, unknown: true, issue: "复合、脚本或异常语言标签请手动确认" };
    }
    if (!base) return { label, issue: "未识别为中英文标签，请核实原文语种", other: true };
    return { label, base, corrected, issue: issues.join("，") };
  }

  function route(style, raw, docLocale) {
    if (style.problem) return { problem: style.problem };
    const fallback = expand(style.fixed || docLocale);
    if (!fallback) return { problem: "样式未指定默认语言。请先选择当前文档的输出语言。" };
    if (!normalTerm(fallback)) return { problem: "默认语言不在中英校验范围内。" };
    const lang = describe(raw);
    if (lang.unknown) return { problem: lang.issue };
    const [primary, region] = (raw || "").split(/[-_]/);
    const resolved = region ? primary + "-" + region : expand(primary);
    const special = raw && resolved !== fallback && style.layouts.find(layout =>
      layout.tags.some(t => expand(t) === resolved || (t.length === 2 && t === primary)));
    const layout = special || style.layouts.at(-1);
    const locale = special ? expand(layout.tags[0]) : fallback;
    const result = { layout, locale, source: "语言包" };
    const base = locale.split("-")[0];
    for (const key of new Set([locale, expand(base), base, ""])) {
      if (!style.terms.has(key)) continue;
      result.term = style.terms.get(key);
      result.source = key ? "样式中 " + key + " 的 et-al" : "样式中未限定语言的 et-al";
      if (result.term === null) result.problem = "存在复杂或重复的 et-al 词条。";
      return result;
    }
    result.term = normalTerm(locale);
    if (!result.term) result.problem = "此布局的术语语言不在已核对范围内。";
    return result;
  }

  function predict(style, item, raw, docLocale) {
    const result = route(style, raw, docLocale);
    const rule = result.layout?.rule;
    if (!rule) return result;
    if (item.special) result.problem = "软件或多语种扩展条目需手动确认语言用途。";
    else if (!item.count) result.problem = item.count === null ? "作者列表格式异常。" : "没有 author，可能改用编辑等其他责任者。";
    else if (item.institution) result.problem = "含机构或特殊姓名，需核对实际姓名分组。";
    else if (rule.problem) result.problem = rule.problem + "。";
    else if (!rule.min || item.count < rule.min) {
      result.skipped = !rule.min ? "没有设置作者省略阈值" : item.count + " 位作者，未达到 " + rule.min + " 位的省略阈值";
    } else if (style.disambiguate) {
      result.problem = "样式启用了姓名消歧。相近的引文可能使作者列表展开，请将这些文献放在一起预览。";
    } else if (rule.last) result.skipped = "规则保留末位作者，使用省略号";
    if (!result.problem && !result.skipped) result.word = result.term;
    return result;
  }

  function diagnose(style, item, docLocale, target) {
    const lang = describe(item.language);
    const base = target || lang.base || "en";
    const trialTag = base === lang.base && lang.corrected ? lang.corrected : base;
    const current = predict(style, item, item.language, docLocale);
    const trial = predict(style, item, trialTag, docLocale);
    const expected = base === "en" ? "et al." : "等";
    const field = !!lang.issue || base !== lang.base;
    const mismatch = trial.word !== undefined && trial.word !== expected;
    let status;
    if (current.problem || lang.other || trial.problem) status = "review";
    else if (current.skipped && trial.skipped) status = "skip";
    else if (trial.skipped) status = "review";
    else if (field) status = mismatch ? "both" : "item";
    else status = mismatch ? "style" : "ok";
    return { item, lang, base, trialTag, expected, current, trial, status };
  }

  return { parseItems, parseStyle, diagnose, limits, clean };
})();

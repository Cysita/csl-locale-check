"use strict";
(() => {
  const { parseStyle, parseItems, diagnose, clean, limits } = LocaleCheck;
  const $ = id => document.getElementById(id);
  const node = (tag, content, css) => {
    const el = document.createElement(tag);
    if (content != null) el.textContent = content;
    if (css) el.className = css;
    return el;
  };
  const show = (id, condition) => { $(id).hidden = !condition; };
  const listen = (id, handler) => $(id).addEventListener("click", handler);
  const say = text => { $("announce").textContent = text; };
  const num = n => String(n).padStart(2, "0");
  const subject = base => base === "zh" ? "中文" : "英文";
  const wanted = { en: "et al.", zh: "等" };
  const types = { style: "CSL 样式", items: "CSL JSON 文献" };
  const states = {
    item: ["查条目", "先核对条目语言"], style: ["查样式", "先核对样式"],
    both: ["查两处", "只改语言还不够"], review: ["需预览", "请在 Zotero 中预览"],
    skip: ["不适用", "这条不使用省略词"], ok: ["相符", "缩写与语言相符"]
  };
  const state = {
    key: null, style: null, custom: null, data: null, selected: 0, cases: [],
    issues: false, page: 0, loading: 0
  };
  const pageSize = 40;
  const engine = $("local-engine");
  let stopPreview;
  show("render", !!engine);
  const presets = { bilingual: parseStyle(Samples.bilingual), single: parseStyle(Samples.single) };
  const example = () => state.key !== "custom" && state.data?.example;
  const needs = c => !["ok", "skip"].includes(c.status) || !!c.lang.issue;
  const layoutName = result => result.layout ? (result.layout.locale || "默认") : "未确定";
  function word(r) {
    if (r.problem) return "待预览";
    if (r.skipped) return r.layout.rule.last && r.skipped.includes("省略号") ? "…" : "不缩写";
    return r.word === "" ? "空词条" : r.word;
  }

  function replaceStyle(key) {
    state.key = key;
    state.style = key === "custom" ? state.custom.style : presets[key];
    $("document-locale").value = "";
  }
  function reset(withDemo) {
    state.loading++;
    state.custom = null;
    state.key = null;
    state.style = null;
    state.data = null;
    $("document-locale").value = "";
    $("structure").open = false;
    if (withDemo) {
      replaceStyle("bilingual");
      state.data = { text: Samples.json, entries: parseItems(Samples.json), example: true };
    }
    refresh(true);
  }

  function materials() {
    const { style, key, data } = state;
    for (const el of document.querySelectorAll("[data-style]")) {
      el.setAttribute("aria-pressed", String(key === el.dataset.style));
      if (el.dataset.style === "custom") el.hidden = !state.custom;
    }
    $("style-state").textContent = !style ? "请选择示例或导入样式" : key === "custom"
      ? style.title : "示例样式 · 默认语言 zh-CN";
    $("items-state").textContent = !data ? "请选择或粘贴文献" : data.example
      ? "4 篇四作者示例 · 中英文混排" : "已导入 " + data.entries.length + " 篇文献";
    show("style-source", !!style);
    show("items-source", !!data);
    show("structure", !!style);
    show("document-setting", !!style && !style.fixed);
    if (style) {
      $("layout-count").textContent = style.layouts.length + " 个有效布局" +
        (style.ignored ? " · " + style.ignored + " 个已注释" : " · 查看依据");
      const box = $("layouts");
      box.replaceChildren(node("p", "参考文献表 · 默认 " + (clean(style.fixed) || $("document-locale").value || "随文档")));
      for (const l of style.layouts) {
        box.append(node("code", l.index + "  <layout" + (l.locale === null ? "" : ' locale="' + clean(l.locale) + '"') + ">"));
      }
      if (style.ignored) box.append(node("p", "XML 注释里的布局不参与匹配。"));
      box.append(node("p", "只统计 bibliography 的直接布局。词条定义和正文引注不增加布局。"));
    } else $("layouts").replaceChildren();
    $("mode").textContent = !style || !data ? "" : example() ? "示例" :
      key !== "custom" ? "示例样式 × 我的文献" : data.example ? "我的样式 × 示例文献" : "我的材料";
    const depend = style?.problem || (style && !style.fixed && !$("document-locale").value
      ? "请在样式下选择当前文档的输出语言。未选时只检查结构与字段。" : "");
    $("notice").textContent = depend || "";
    show("notice", !!depend);
  }

  function refresh(newItems = false) {
    materials();
    const ready = !!(state.style && state.data);
    show("empty", !ready);
    show("workspace", ready);
    $("download").disabled = !ready;
    state.cases = [];
    state.page = 0;
    state.issues = false;
    $("search").value = "";
    if (!ready) {
      $("empty").replaceChildren(node("h3", "导入材料，检查「等」和 et al."),
        node("p", "请选择一份 CSL 样式和从 Zotero 导出的 CSL JSON 文献。也可以重置示例，体验四位作者的中英文对照。"));
      $("rows").replaceChildren();
      for (const id of ["before", "after", "before-label", "after-label", "explain", "finding", "announce", "selected-title"]) $(id).replaceChildren();
      return;
    }
    state.cases = state.data.entries.map(item => diagnose(state.style, item, $("document-locale").value));
    if (newItems || !state.cases[state.selected]) {
      state.selected = Math.max(0, state.cases.findIndex(needs));
    }
    state.page = Math.floor(state.selected / pageSize);
    renderList();
    selectCase(state.selected);
    say("已检查 " + state.cases.length + " 条，其中 " + state.cases.filter(needs).length + " 条需核对。");
  }

  function explain(c) {
    const { current: r, lang, trial, trialTag: tag, base, status } = c;
    if (r.problem) return r.problem;
    if (lang.other) return "仅对中英文给出建议。请按实际出版与著录语言核实，保留正确的其他语种。";
    if (trial.problem) return "试填 " + tag + " 后仍需预览。" + trial.problem;
    if (r.skipped && !trial.skipped) {
      return r.skipped + "。若为" + subject(base) + "文献，试填 " + tag + " 会切换到满 " +
        trial.layout.rule.min + " 位即省略的布局，预计显示「" + word(trial) + "」。";
    }
    if (r.skipped) return r.skipped + "。" + (lang.issue ? lang.issue + "，可另行核对。" : "");
    if (trial.skipped) return "试填 " + tag + " 会切换作者规则。" + trial.skipped + "。";
    const goal = subject(base);
    if (status === "both") {
      return "若为" + goal + "文献，填 " + tag + " 后预计显示「" + word(trial) + "」，与目标「" + c.expected + "」不同。请同时核对条目和样式。";
    }
    if (status === "style") {
      if (r.source !== "语言包") return "当前样式重定义了省略词。请核对 " + r.source + "，无需改动正确的语言标签。";
      return "这条已标为" + goal + "，" + (state.style.layouts.length === 1
        ? "参考文献表只启用了默认布局" : "匹配的布局采用 " + r.locale + " 术语") + "。请先核对文档选用的样式。";
    }
    if (status === "ok") return "语言标签与当前缩写相符。若文档显示不同，请核对文档首选项里的样式和语言，再刷新。";
    if (word(r) === word(trial)) return (lang.issue || "请按实际语种核实标签") + "。两次试算的缩写相同，改写标签未必能解决问题。";
    if (lang.label === "eng" && base === "en" && !r.layout.locale && trial.layout.tags.includes("en")) {
      return "eng 没有匹配英文布局，沿用了默认布局。若原文是英文，把「语言」改为 en 即可匹配。";
    }
    return (lang.issue || "原始标签与所选语种不同") + "。若为" + goal + "文献，可在 Zotero 中核实后填 " + tag + "。";
  }

  function comparison(c) {
    let result = c.trial, label = "仅改语言为 " + c.trialTag, probe = c.base, otherKey = state.key;
    // Keep the item unchanged when its tag is already suitable. A sample style
    // comparison is explicitly distinguished from a change to the user's style.
    if (c.item.language === c.trialTag && !c.current.problem && !c.current.skipped) {
      otherKey = state.key === "bilingual" && c.status === "ok" ? "single" : "bilingual";
      label = "换用「" + (otherKey === "single" ? "统一中文" : "中英分排") + "」示例";
      result = diagnose(presets[otherKey], c.item).current;
      probe = "raw";
    }
    if (c.current.skipped && c.item.language === c.trialTag) {
      result = c.current;
      label = "作者省略规则";
    }
    if (c.current.problem && c.item.language === c.trialTag) label = "需结合上下文";
    return { result, label, probe, otherKey };
  }

  function selectCase(index, focusPaper = false) {
    state.selected = index;
    const c = state.cases[index];
    if (!c) return;
    $("target").value = c.base;
    for (const row of $("rows").children) {
      if (row.dataset.index !== undefined) row.setAttribute("aria-pressed", String(Number(row.dataset.index) === index));
    }
    drawProof(c);
    if (focusPaper) {
      $("paper").focus({ preventScroll: true });
      const rect = $("paper").getBoundingClientRect();
      if (rect.top < 0 || rect.bottom > innerHeight) $("paper").scrollIntoView({ block: "start" });
    }
  }

  function drawProof(c) {
    const { item, current, status } = c;
    const { result, label, probe, otherKey } = comparison(c);
    $("number").textContent = "第 " + num(item.number) + " 条";
    $("finding").textContent = states[status][1];
    show("selected-title", !state.data.example);
    $("selected-title").textContent = state.data.example ? "" : item.title;
    $("explain").textContent = explain(c);
    $("before-label").textContent = "原始语言 · " + c.lang.label;
    $("after-label").textContent = label;
    const i = item.number - 1;
    const proof = Samples.proof;
    const actual = example() && current.word === proof[state.key].raw[i] &&
      result.word === (probe === "raw" ? proof[otherKey].raw[i] : proof[otherKey][probe]);
    for (const [id, out] of [["before", current], ["after", result]]) {
      const el = $(id);
      el.replaceChildren();
      if (actual) el.append(node("span", proof.prefix[i]));
      else if (out.layout && !out.skipped && !out.problem) {
        el.append(node("span", (out.layout.locale ? clean(out.layout.locale, 16) + " 布局" : "默认布局") + "  ·  ", "layout-prefix"));
      }
      const text = id === "after" && label === "作者省略规则" ?
        (current.layout.rule.min ? "满 " + current.layout.rule.min + " 留 " + current.layout.rule.keep +
          (current.layout.rule.last ? " + 末位" : "") : "未设置省略") : word(out);
      const accent = out.problem || out.skipped || c.lang.other ? "" : out.word === wanted[c.base] ? "match" : "edit";
      el.append(node("strong", text, accent));
    }
    $("method").textContent = actual ? "四作者示例实测 · citeproc-js 1.4.61" : "静态推断 · 仅比较作者省略词";
    $("render").disabled = !state.style.fixed && !$("document-locale").value;
    $("paper").dataset.state = status;
    say("第 " + item.number + " 条，" + states[status][1] + "。" + $("explain").textContent);
  }

  function renderList() {
    const query = $("search").value.trim().toLowerCase();
    const list = state.cases.filter(c => (!state.issues || needs(c)) &&
      (!query || (c.item.title + " " + c.lang.label).toLowerCase().includes(query)));
    $("all").textContent = "全部 " + state.cases.length;
    $("issues").textContent = "需核对 " + state.cases.filter(needs).length;
    $("all").setAttribute("aria-pressed", String(!state.issues));
    $("issues").setAttribute("aria-pressed", String(state.issues));
    const rows = $("rows");
    rows.replaceChildren();
    if (!list.length) rows.append(node("p", query ? "没有匹配的题名或标签。" : "没有待核对的条目。", "nothing"));
    const pages = Math.ceil(list.length / pageSize);
    state.page = Math.max(0, Math.min(pages - 1, state.page));
    const visible = list.slice(state.page * pageSize, (state.page + 1) * pageSize);
    show("paper", visible.length > 0);
    if (visible.length && !visible.some(c => c.item.number === state.selected + 1)) {
      state.selected = visible[0].item.number - 1;
      selectCase(state.selected);
    }
    for (const c of visible) {
      const { item, lang, current, status } = c;
      const row = node("button", null, "grid row");
      const index = item.number - 1;
      row.dataset.index = index;
      row.dataset.status = status;
      row.setAttribute("aria-pressed", String(state.selected === index));
      const title = node("bdi", item.title, "entry-title");
      title.title = item.title;
      const field = node("span", lang.label, "field" + (lang.issue ? " flag" : ""));
      field.title = lang.label + (lang.issue ? " · " + lang.issue : "");
      const layout = node("span", clean(layoutName(current), 36), "layout");
      layout.title = clean(layoutName(current));
      const term = node("span", word(current), "term");
      term.title = word(current);
      const advice = status === "skip" && lang.issue ? "查字段" : states[status][0];
      row.append(node("span", num(item.number), "serial"), title, field, layout, term, node("span", advice, "advice"));
      row.setAttribute("aria-label", "第 " + item.number + " 条，" + item.title + "，原始语言 " + lang.label +
        "，布局 " + layout.textContent + "，预计缩写 " + word(current) + "，" + advice);
      row.addEventListener("click", ev => selectCase(index, ev.detail === 0 || $("paper").getBoundingClientRect().top < 0));
      rows.append(row);
    }
    show("pager", pages > 1);
    $("prev").disabled = !state.page;
    $("next").disabled = state.page + 1 >= pages;
    $("page").textContent = (state.page + 1) + " / " + pages;
    say("筛选结果 " + list.length + " 条。");
  }

  const modal = $("dialog");
  function modalStart(title) {
    $("dialog-title").textContent = title;
    $("body").replaceChildren();
    $("buttons").replaceChildren();
    $("error").replaceChildren();
    show("error", false);
    if (!modal.open) modal.showModal();
    modal.scrollTop = 0;
    return $("body");
  }
  function action(title, callback, strong = false) {
    const button = node("button", title, strong ? "button dark" : "button");
    button.addEventListener("click", callback);
    $("buttons").append(button);
  }
  function close() { modal.close(); }
  function failed(message) {
    $("error").textContent = message;
    show("error", true);
    $("error").scrollIntoView({ block: "nearest" });
  }
  function confirmIfNeeded(title, bodyText, label, callback) {
    if (!state.custom && (!state.data || state.data.example)) { callback(); return; }
    modalStart(title).append(node("p", bodyText));
    action("取消", close);
    action(label, () => { close(); callback(); }, true);
  }
  function paragraph(box, title, body) {
    box.append(node("h3", title), node("p", body));
  }
  function steps(box, messages) {
    const ol = node("ol");
    for (const message of messages) ol.append(node("li", message));
    box.append(ol);
  }
  const verify = "在 Zotero 中选中这几条，打开「设置 → 引用 → 样式预览」（Style Preview），对照相同样式和语言。";
  const documentStep = "在 Word 的 Zotero 工具栏打开「文档首选项」（Document Preferences），确认当前文档的样式和语言，再点「刷新」（Refresh）。";
  function guide() {
    const body = modalStart("从 Zotero 开始");
    paragraph(body, "1　准备两份材料", "在 Zotero 选中几条显示不同的文献，右键「导出条目」，格式选 CSL JSON，保存为 .json。无需导出 PDF 或笔记。");
    body.append(node("p", "在文档首选项确认所用样式。在 Zotero「设置 → 引用」的样式编辑器查看并复制该样式的完整 XML，或使用同一版本的 .csl 源文件。依赖样式需要另查父样式。"));
    paragraph(body, "2　导入并核对", "分别选择文件或粘贴文本，替换两个示例。点选条目，按实际语种切换核对方向。未填语言时先演示英文假设。只查看「需核对」可集中查异常。");
    body.append(node("p", "如果语言与缩写吻合但原文语种不同，请手动切换核对方向。工具不会读题名猜语言，也不会写回文献库。符号 ␣ 表示空白，⟂ 表示不可见字符。"));
    paragraph(body, "3　验证修改", verify);
    body.append(node("p", documentStep));
    paragraph(body, "检查范围与隐私", "内置对照展示固定示例的实测片段。导入后按 citeproc-js 1.4.61 的常见规则静态推断，不还原整篇排版。只看 bibliography 下的作者省略，不检查正文引注、文档域或样式合规性。");
    body.append(node("p", "支持 UTF-8 文本，样式上限 2 MiB，文献上限 8 MiB、3,000 条。清空可移除页面里的输入。导出为不含题名、作者和标识符的纯文本清单。"));
    paragraph(body, "可选的本机实测", engine ? "本页已载入本机引擎。点「本机引擎实测」可对整批文献排版，只展示选中条目。此页含本机程序资源，请勿分发。" :
      "在装有 Zotero 和 Python 的电脑上，可用仓库里的 make_preview.py 生成私人预览页。具体步骤见 README。普通检查无需安装。");
    action("知道了", close, true);
  }
  function details() {
    const c = diagnose(state.style, state.data.entries[state.selected], $("document-locale").value, $("target").value);
    const { item, lang, current: r, trial, trialTag, status } = c;
    const body = modalStart("第 " + num(item.number) + " 条 · " + states[status][1]);
    body.append(node("p", item.title, "record-name"));
    paragraph(body, "条目语言", "原值「" + lang.label + "」。" +
      (lang.issue ? lang.issue + "。" : "") + "这里按" + subject(c.base) + "文献核对，语种请以文献本身为准。");
    const layout = r.layout;
    if (layout) {
      paragraph(body, "样式怎样选择布局", state.style.title + "。参考文献表共有 " + state.style.layouts.length + " 个有效布局" +
        (state.style.ignored ? "，另有 " + state.style.ignored + " 个布局已注释" : "") + "。");
      for (const l of state.style.layouts) {
        body.append(node("code", (layout === l ? "→ " : "　 ") + l.index + "  " +
          (l.locale ? 'locale="' + clean(l.locale) + '"' : "默认布局"), layout === l ? "active-code" : ""));
      }
      body.append(node("p", "本条预计采用第 " + layout.index + " 个布局，术语语言为 " + r.locale +
        "。词条来源为" + r.source + "。" + (layout.tags.length > 1 ? "多语言共用布局时，首个标签决定术语语言。" : "")));
      const rule = layout.rule;
      const count = item.count === null ? "作者数未知" : "author 共 " + item.count + " 位";
      paragraph(body, "作者是否省略", count + "。" + (rule.via ? "宏路径 " + rule.via + "。" : "") +
        (rule.min ? "从 " + rule.source + " 读取 et-al-min=" + rule.min + "、et-al-use-first=" + rule.keep +
          (rule.last ? "、et-al-use-last=true" : "") + "。" : "") +
        (r.problem || r.skipped || "预计使用「" + word(r) + "」") + (r.problem ? "" : "。"));
    } else body.append(node("p", r.problem));
    paragraph(body, "只改字段的试算", "假设仅把语言设为 " + trialTag + "，预计布局为「" + clean(layoutName(trial)) +
      "」，省略词为「" + word(trial) + "」。" + (lang.other ? "其他语种请保留原标签。" : ""));
    body.append(node("h3", "回到 Zotero"));
    const messages = [];
    if (status === "item" || status === "both") {
      messages.push("在条目右侧的信息栏核实「语言」。若确为" + subject(c.base) + "，可试填 " + trialTag +
        "。请保留正确的地区差异，不要批量替换其他语种。");
    }
    if (status === "style" || status === "both") {
      messages.push("先确认学校或期刊是否要求中英分排。若需要，请选用支持分排的样式，核对语言布局和 et-al 词条。按条目语言切换布局依赖 citeproc-js 的 CSL-M 扩展。示例只作对照，不用于投稿。");
    }
    if (status === "review") messages.push("检查条目真实语种、作者与样式规则。静态证据不足，先在样式预览中确认，不据此改字段。");
    if (state.style.disambiguate) messages.push("样式含 disambiguate-add-names。请把同年、作者相近的文献一起导出、一起预览，单看一篇可能漏掉消歧。");
    if (status === "skip") messages.push("两次试算都不使用省略词。请按对应布局的省略规则，选一条达到阈值的文献复核。");
    messages.push(verify, documentStep);
    steps(body, messages);
    action("关闭", close, true);
  }

  function renderPreview() {
    if (!engine || $("paper").hidden) return;
    const index = state.selected;
    const locale = $("document-locale").value || state.style.fixed;
    const c = diagnose(state.style, state.data.entries[index], locale, $("target").value);
    const comparisonCase = comparison(c);
    const alternate = comparisonCase.otherKey !== state.key ? Samples[comparisonCase.otherKey] : null;
    const body = modalStart("第 " + num(index + 1) + " 条 · 本机引擎实测");
    const status = node("p", "正在排版整批文献…");
    status.setAttribute("role", "status");
    body.append(status);
    action("关闭", close, true);
    let worker, url, timeout;
    const cancel = () => {
      clearTimeout(timeout);
      worker?.terminate();
      if (url) URL.revokeObjectURL(url);
      stopPreview = null;
    };
    stopPreview = cancel;
    function finish({ data }) {
      if (stopPreview !== cancel) return;
      cancel();
      if (!modal.open) return;
      if (!data || data.failed) {
        status.textContent = "无法完成排版。请检查样式和条目，或在 Zotero 的样式预览中核对。";
        return;
      }
      status.textContent = "citeproc-js " + data.version + " · 本机排版 " + data.count + " 条";
      body.append(node("h3", $("before-label").textContent), node("p", data.original, "rendered"));
      if (data.trial != null) {
        body.append(node("h3", alternate ? comparisonCase.label : "仅改语言为 " + c.trialTag),
          node("p", data.trial, "rendered"));
      }
      body.append(node("p", "按整批导入顺序送入引擎，只展示选中条目。缺少同文档的其他引文可能影响消歧与编号，请在文档中刷新核对。"));
    }
    try {
      const source = Uint8Array.from(atob(engine.textContent), c => c.charCodeAt(0));
      url = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
      worker = new Worker(url);
      worker.onmessage = finish;
      worker.onerror = event => { event.preventDefault(); finish({}); };
      timeout = setTimeout(() => {
        cancel();
        status.textContent = "排版超时。请缩小导出范围，保留可能需要消歧的同年、同名引文。";
      }, 10000);
      const items = JSON.parse(state.data.text);
      worker.postMessage({
        style: state.key === "custom" ? state.custom.text : Samples[state.key],
        locale, alternate, trial: c.trialTag, index, items: Array.isArray(items) ? items : [items]
      });
    } catch { finish({}); }
  }

  function source(kind) {
    const style = kind === "style";
    const raw = style ? (state.key === "custom" ? state.custom.text : Samples[state.key]) : state.data.text;
    const body = modalStart(style ? "当前样式源码" : "当前 CSL JSON");
    const preview = node("textarea");
    preview.readOnly = true;
    preview.spellcheck = false;
    preview.value = raw;
    preview.setAttribute("aria-label", $("dialog-title").textContent);
    body.append(preview);
    if (style ? state.key !== "custom" : state.data.example) {
      action("保存示例文件", () => save(raw, style ? state.key + ".csl" : "items.json"));
    }
    action("关闭", close, true);
  }

  function applyInput(kind, raw) {
    if (kind === "style") {
      const parsed = parseStyle(raw);
      state.custom = { style: parsed, text: raw };
      replaceStyle("custom");
      $("structure").open = true;
    } else {
      const entries = parseItems(raw);
      state.data = { text: raw, entries, example: false };
    }
    refresh(kind === "items");
  }

  function paste(kind, initial = "", error = "") {
    const body = modalStart("粘贴 " + types[kind]);
    body.append(node("p", kind === "style" ? "请粘贴完整的样式 XML。可从 Zotero 的样式编辑器复制。" :
      "请粘贴导出的 CSL JSON 数组，也可粘贴一个包含 type 的条目对象。"));
    const text = node("textarea");
    text.placeholder = kind === "style" ? '<style xmlns="http://purl.org/net/xbiblio/csl" …>' : '[{ "type": "article-journal", "language": "en", … }]';
    text.setAttribute("aria-label", types[kind] + " 内容");
    text.spellcheck = false;
    text.autocomplete = "off";
    text.setAttribute("autocorrect", "off");
    text.setAttribute("autocapitalize", "off");
    text.value = initial;
    body.append(text);
    function submit() {
      state.loading++;
      try { applyInput(kind, text.value); close(); }
      catch (e) { failed(e.message); }
    }
    action("取消", close);
    action("导入并检查", submit, true);
    text.addEventListener("keydown", e => {
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); submit(); }
    });
    text.focus();
    if (error) failed(error + " 当前材料未替换。");
  }

  async function importFile(kind, files) {
    const ticket = ++state.loading;
    if (files.length !== 1) { paste(kind, "", "请一次选择一个文件。"); return; }
    const file = files[0];
    if (file.size > limits[kind]) {
      paste(kind, "", "文件超过 " + limits[kind] / 1048576 + " MiB 上限。");
      return;
    }
    let raw;
    try { raw = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer()); }
    catch {
      if (ticket === state.loading) paste(kind, "", "无法读取文件，请使用 UTF-8 文本。");
      return;
    }
    if (ticket !== state.loading) return;
    try { applyInput(kind, raw); }
    catch (e) { paste(kind, raw, e.message); }
  }

  function save(raw, name) {
    const url = URL.createObjectURL(new Blob([raw], { type: "text/plain;charset=utf-8" }));
    const link = node("a");
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  function download() {
    const body = modalStart("导出核对清单");
    body.append(node("p", "导出全部 " + state.cases.length + " 条的静态检查结果，按导入顺序编号。只记录常用语言代码、作者数、布局序号、预计缩写、语言试算和建议。"),
      node("p", "不含题名、作者姓名、ID、文件名或样式源码。未识别的语言值与自定义缩写会隐藏。筛选和临时核对方向不影响清单。"));
    action("取消", close);
    action("下载 .txt", () => {
      const lines = ["引文校样 · CSL Locale Check v1.0.1", $("mode").textContent,
        "静态检查，仅限参考文献表作者省略词。按原始导入顺序编号，请在 Zotero 样式预览中复核。",
        "有效布局 " + state.style.layouts.length + " 个，已忽略注释中 " + state.style.ignored + " 个布局。",
        "查条目 → 核实原文语种，在信息栏检查语言。英文常用 en，中文常用 zh。",
        "查样式 → 核对文档首选项所用样式的布局和 et-al 词条。查两处 → 两项都检查。",
        "需预览 → 先用样式预览核对复杂规则或其他语种。改后在文档中刷新。",
        "试算只改语言。未填写时按英文举例，请先核实原文语种。",
        ...(state.style.disambiguate ? ["样式启用姓名消歧，近似引文可能展开作者。请一起预览。"] : []),
        "", "序号\t语言\t作者数\t布局序号\t预计缩写\t试填\t试算缩写\t建议"];
      const safeWord = result => {
        const w = word(result);
        return ["等", "et al.", "…", "不缩写", "待预览", "空词条"].includes(w) ? w : "自定义";
      };
      const knownTag = /^(en|zh|eng|zho|chi)([-_](us|gb|cn|tw|hk|ca|au))?$/i;
      for (const c of state.cases) {
        const code = typeof c.item.language === "string" && knownTag.test(c.item.language)
          ? c.lang.label : c.item.language == null || c.item.language === "" ? "未填" : "已隐藏";
        const test = !c.lang.other && !c.lang.unknown && c.item.language !== c.trialTag && knownTag.test(c.trialTag);
        lines.push([c.item.number, code, c.item.count ?? "未知", c.current.layout?.index ?? "未定",
          safeWord(c.current), test ? c.trialTag : "—", test ? safeWord(c.trial) : "—",
          c.status === "skip" && c.lang.issue ? "不适用，核对语言" : states[c.status][0]].join("\t"));
      }
      save("\uFEFF" + lines.join("\r\n") + "\r\n", "csl-locale-check.txt");
      close();
      say("已生成文本清单。");
    }, true);
  }

  for (const b of document.querySelectorAll("[data-style]")) {
    b.addEventListener("click", () => {
      if (state.key === b.dataset.style) return;
      state.loading++;
      replaceStyle(b.dataset.style);
      $("structure").open = state.key !== "bilingual";
      refresh();
    });
  }
  for (const kind of ["style", "items"]) {
    const input = $(kind + "-file"), zone = $(kind + "-zone");
    document.querySelector('[data-import="' + kind + '"]').addEventListener("click", () => input.click());
    document.querySelector('[data-paste="' + kind + '"]').addEventListener("click", () => { state.loading++; paste(kind); });
    listen(kind + "-source", () => source(kind));
    input.addEventListener("change", () => {
      if (input.files.length) importFile(kind, Array.from(input.files));
      input.value = "";
    });
    zone.addEventListener("dragover", e => {
      if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); zone.classList.add("drop"); }
    });
    zone.addEventListener("dragleave", e => { if (!zone.contains(e.relatedTarget)) zone.classList.remove("drop"); });
    zone.addEventListener("drop", e => {
      e.preventDefault(); zone.classList.remove("drop");
      if (e.dataTransfer.files.length) importFile(kind, e.dataTransfer.files);
    });
  }
  for (const event of ["dragover", "drop"]) window.addEventListener(event, e => e.preventDefault());
  listen("restore", () => confirmIfNeeded("重置为示例？", "清除本页导入的样式和文献，恢复四条原创示例。磁盘文件不受影响。", "重置示例", () => reset(true)));
  listen("clear", () => confirmIfNeeded("清空当前材料？", "移除本页的输入和结果。磁盘文件不受影响。", "清空", () => reset(false)));
  listen("guide", guide);
  listen("how-export", guide);
  listen("download", download);
  listen("detail", details);
  listen("render", renderPreview);
  listen("close", close);
  modal.addEventListener("close", () => {
    if (modal.open) return;
    stopPreview?.();
    $("body").replaceChildren(); $("buttons").replaceChildren(); $("error").replaceChildren();
  });
  $("target").addEventListener("change", () => {
    drawProof(diagnose(state.style, state.data.entries[state.selected], $("document-locale").value, $("target").value));
  });
  $("document-locale").addEventListener("change", () => refresh());
  for (const id of ["all", "issues"]) listen(id, () => {
    state.issues = id === "issues"; state.page = 0; renderList();
  });
  $("search").addEventListener("input", () => { state.page = 0; renderList(); });
  for (const id of ["prev", "next"]) listen(id, () => {
    state.page += id === "prev" ? -1 : 1;
    renderList();
    $("rows").firstElementChild?.focus();
  });
  reset(true);
})();

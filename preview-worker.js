// This adapter runs only inside a private preview made from installed Zotero
// program files. CSL and localTerms are supplied by make_preview.py.
"use strict";
self.onmessage = ({ data }) => {
  const ids = data.items.map((_, i) => "record-" + i);
  const target = ids[data.index];
  function render(style, language) {
    const records = new Map(data.items.map((item, i) => [ids[i], { ...item, id: ids[i] }]));
    if (language !== undefined) records.get(target).language = language;
    const engine = new CSL.Engine({
      retrieveItem: id => structuredClone(records.get(id)),
      retrieveLocale: tag => Object.hasOwn(localTerms, tag) ? localTerms[tag] : false
    }, style, data.locale);
    engine.setOutputFormat("text");
    engine.updateItems(ids.slice());
    const result = engine.makeBibliography();
    if (!result || result[0].bibliography_errors?.length) throw new Error();
    // Bibliography order can differ from input order, including between trials.
    const slot = result[0].entry_ids.findIndex(entry => entry.length === 1 && entry[0] === target);
    if (slot < 0) throw new Error();
    const text = result[1][slot].trim();
    if (!text || text.length > 100000 || text.includes("CSL STYLE ERROR")) throw new Error();
    return text;
  }
  try {
    self.postMessage({
      version: CSL.PROCESSOR_VERSION, count: data.items.length,
      original: render(data.style),
      trial: data.alternate ? render(data.alternate) :
        (data.items[data.index].language === data.trial ? null : render(data.style, data.trial))
    });
  } catch {
    self.postMessage({ failed: true });
  }
};

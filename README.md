# 引文校样 · CSL Locale Check

**[在线试用](https://cysita.github.io/csl-locale-check/)** · **[下载离线包（ZIP）](https://github.com/Cysita/csl-locale-check/releases/download/v1.0.1/csl-locale-check-v1.0.1-offline.zip)** · [手机界面](docs/mobile.png) · [English](README.en.md)

**同一篇论文里，有的英文文献显示「等」，有的显示「et al.」，该改条目还是换样式？**

打开在线示例，先看第 02 条，再点「统一中文」。同样把 `eng` 改成 `en`，这次为什么没变？

离线使用时，完整解压 ZIP，双击文件夹里的 `index.html`。两种方式都能直接试用，无需安装 Zotero。

| 四位作者，其他字段相同 | 保留 `eng` | 仅改为 `en` |
| --- | --- | --- |
| [中英分排](examples/bilingual.csl) | Reed, Lin, Vega, 等 | Reed, Lin, Vega, **et al.** |
| [统一中文](examples/single.csl) | Reed, Lin, Vega, 等 | Reed, Lin, Vega, **等** |

第二份样式把英文布局写在 XML 注释里。处理器只看到了默认布局。上表是用 Zotero 7.0.27 所附 citeproc-js 1.4.61 排出的作者片段。两份样式和[四篇文献](examples/items.json)均为原创演示材料。点「查看源码」或「查看条目」，再点「保存示例文件」即可下载。

![桌面版实测截图。第 02 条未匹配英文布局，改为 en 后作者省略词发生变化。](docs/desktop.png)

## 检查自己的文献

先确认学校或期刊是否要求中英分排。若要求统一使用「等」，英文条目显示「等」就符合要求，无需为此换样式。

1. 在 Zotero 中选中几篇显示不同的文献，右键「导出条目」，选择 **CSL JSON**。建议把同年的相近引文一起导出，无需带上 PDF。
2. 在 Word 的 Zotero 工具栏打开「文档首选项」，确认当前样式。在 Zotero「设置 → 引用」的样式编辑器中选中同一版本，复制完整 XML，或准备对应的 `.csl` 文件。
3. 分别导入、拖放或粘贴两份材料。标题旁的「我的材料」表示两份示例都已替换。若样式没有 `default-locale`，按文档实际设置选择输出语言。
4. 选中一行，查看「依据与处理步骤」。默认按已有的中英文标签核对，未填语言时先演示英文假设。可手动切换「按中文核对 / 按英文核对」。**不要凭英文题名批量改语言**，还要确认原文和著录信息。
5. 在 Zotero 里选中对照条目，打开[样式预览](https://www.zotero.org/support/dev/citation_styles/preview_pane)复核。改完回到 Word，核对[文档首选项并刷新](https://www.zotero.org/support/word_processor_plugin_usage)。

| 提示 | 如何处理 |
| --- | --- |
| 查条目 | 核对「语言」字段。`eng` 可能没匹配 `en` 布局。空格显示为 `␣`，部分零宽字符显示为 `⟂`。 |
| 查样式 | 先看有效布局及其语言，再检查 `et-al` 词条。请保留正确的地区标签，如 `en-GB`。 |
| 查两处 | 只改字段后，预计仍达不到所选语言的目标缩写。核查条目和文档样式。 |
| 需预览 | 当前证据不足。启用姓名消歧时，几条近似引文放在一起可能展开全部作者。 |
| 相符 / 不适用 | 前者指预计缩写符合当前语种假设。后者表示当前和试填方案都不使用该省略词。 |

点击「需核对」筛选，或搜索题名、语言。用 Tab 移动焦点，Enter 选择，Esc 关闭弹窗。粘贴后可用 Ctrl / ⌘ + Enter 确认。导出 TXT 清单会保留全批原始序号、常见标签、作者数、布局序号、预计缩写和语言试算，筛选与临时切换核对方向不会改动它。

## 静态检查和本机实测

默认页面无需安装、联网或构建。内置四作者对照显示已核实的排版片段。换成自己的材料后，页面按 XML 结构和条目字段做**静态推断**，只比较参考文献表中的作者省略词。

- 统计 `bibliography` 的直接 `layout`，忽略注释和正文引注。沿布局追踪作者宏、姓名规则、`et-al-min`、`et-al-use-first`、`et-al-use-last` 和常见词条覆盖。仅定义 `locale` 词条不会自动增加英文布局。
- 保留原值参与匹配，再单独试填语言。例子中 `en_US` 能匹配 `en`，但建议写成 `en-US`。`en ` 和 `en-US ` 也可能得到不同结果。具体行为取决于布局和引擎版本。
- 示例通过 `<layout locale="en">` 为英文条目指定单独的布局。这种写法依赖 [citeproc-js 的 CSL-M 扩展](https://citeproc-js.readthedocs.io/en/latest/csl-m/#cs-layout-extension)。[CSL 1.0.2](https://github.com/citation-style-language/schema/blob/v1.0.2/schemas/styles/csl.rnc#L348-L356) 的参考文献表只允许一个布局。[官方样式库](https://github.com/citation-style-language/styles/blob/60f9138097017edfc9fc6f1ab667694ee5d263c3/STYLE_REQUIREMENTS.md#L204-L206)要求通过标准校验，因此不能收录启用这种多布局写法的样式。
- 使用多语言布局时，默认布局应放最后。共用同一布局的多个语言代码中，首个代码决定术语语言。不同布局还可设置不同的作者人数阈值。
- 姓名[消歧](https://docs.citationstyles.org/en/stable/specification.html#disambiguation)、条件作者分支、机构作者、缺失或循环宏、复杂语言标签和其他语种可能需要预览。遇到依赖样式，请根据 `independent-parent` 找到父样式，再用原来的依赖样式核对语言覆盖。工具不会下载样式。
- 接受 UTF-8 的独立 CSL 1.0 系列样式（最多 2 MiB）和 [CSL JSON](https://github.com/citation-style-language/schema/blob/master/schemas/input/csl-data.json) 数组或单条对象（最多 8 MiB、3,000 条）。不做完整的 CSL 合规检查，不检查正文引注、文档域或期刊是否允许混排。

### 可选，用自己电脑上的引擎排版

如果电脑已安装 Zotero 和 Python 3.9+，可在解压后的项目目录运行下面的命令。Windows 默认安装位置可直接识别。其他位置请把 **可信的 Zotero 安装目录** 中的 `app/omni.ja` 路径作为参数传入。它是程序资源文件，和存放文献的资料目录无关。

```sh
python make_preview.py
```

打开生成的 `preview.local.html`，保持相邻文件原位。选择「本机引擎实测」，工具会把**整批文献**交给本地 Worker 排版，按条目找回选中结果。对照时只改选中条目的语言，或按页面标注切换示例样式。实测弹窗与静态清单分开。

<img src="docs/preview.png" width="310" alt="实际生成的本机预览页，对同一批四篇示例排版，突出第 02 条试改前后结果">

已测试 Windows 上的 Zotero 7.0.27 程序资源。其他版本的资源格式和引擎行为可能不同。预览按导入顺序计算，缺失的同文档引文、引文顺序和编辑器设置仍可能改变最终结果。超过 10 秒会停止该次排版，可缩小范围再试。

**生成页含本机的引擎和语言包，只在本人电脑上使用，请勿上传、提交或转发。** 需要重建时先移走旧版。仓库和通用离线包不含处理器、语言包或第三方样式。

## 隐私与复现

文件在浏览器内处理。页面不连接 Zotero 文献库，不请求外部资源，不写回条目，不使用本地存储或跟踪服务。「清空」移除页面里的材料。清单不带题名、作者姓名、ID、文件名与自定义词条。原始 JSON 可能包含个人标识，请勿把它当作匿名清单分享。

测试使用 Python 和 Playwright Chromium。若已有环境可直接运行最后一条命令。安装测试依赖时才需要联网。

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/check.py
```

已生成私人预览页时，改用 `python tests/check.py --preview`。这项检查包含默认测试，并用本机引擎复核两份样式、四篇文献、不同省略阈值和同年作者消歧。测试使用合成材料，浏览器离线运行。

## 对照资料

[Zotero 样式预览](https://www.zotero.org/support/dev/citation_styles/preview_pane)适合直接看排版，[CSL 编辑器](https://editor.citationstyles.org/visualEditor/)适合修改样式，[Linter for Zotero](https://zotero-chinese.com/user-guide/plugins/linter)可以辅助填写语言。这里把原始字段、有效布局和改动后的试算放在一起。另见[中文社区混排说明](https://zotero-chinese.com/user-guide/faqs/word-addon#中英文混排)。

用 Zotero 7.0.27 所带的 citeproc-js 1.4.61 和同一批原创条目复核了两个固定版本。[官方国标 2015 顺序编码](https://github.com/citation-style-language/styles/blob/f4756f3aa53ec2dbeff347834fa05ba7050df1a3/china-national-standard-gb-t-7714-2015-numeric.csl#L431-L439)的英文布局在注释中，第 02 条从 `eng` 改为 `en` 后仍显示「等」。[中文社区清华大学顺序编码](https://github.com/zotero-chinese/styles/blob/5296c389844ff7486c0ab7d206852333f7a04a31/src/%E6%B8%85%E5%8D%8E%E5%A4%A7%E5%AD%A6%EF%BC%88%E9%A1%BA%E5%BA%8F%E7%BC%96%E7%A0%81%EF%BC%89/%E6%B8%85%E5%8D%8E%E5%A4%A7%E5%AD%A6%EF%BC%88%E9%A1%BA%E5%BA%8F%E7%BC%96%E7%A0%81%EF%BC%89.csl#L442-L451)启用了英文布局，同一条文献改为显示「et al.」。上游会更新，请以手头的文件为准。

独立项目，与 Zotero 无隶属关系。原创代码和示例采用 [MIT 许可](LICENSE)。本机已有的 [citeproc-js](https://github.com/zotero/citeproc-js) 与 [CSL 语言包](https://github.com/citation-style-language/locales)沿用各自许可。

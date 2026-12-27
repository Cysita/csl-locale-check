"""Build an optional, personal-only preview from an installed copy of Zotero."""
import argparse
import base64
import json
import os
from pathlib import Path
import re
import sys
from zipfile import BadZipFile, ZipFile

ROOT = Path(__file__).resolve().parent
PREFIX = "chrome/content/zotero/"


def engine_source(archive):
    """Only read program resources. Never locate or open a user's Zotero profile."""
    with ZipFile(archive) as z:
        def read(member):
            if z.getinfo(member).file_size > 4_000_000:
                raise ValueError("引擎文件过大。")
            return z.read(member).decode("utf-8")

        js = read(PREFIX + "xpcom/citeproc.js")
        names = [(m[1], name) for name in z.namelist()
                 if (m := re.fullmatch(PREFIX + r"locale/csl/locales-([a-zA-Z-]+)\.xml", name))]
        if not 2 <= len(names) <= 200 or sum(z.getinfo(name).file_size for _, name in names) > 12_000_000:
            raise ValueError("找不到预期的语言包。")
        locales = {label: read(name) for label, name in names}
    if not {"en-US", "zh-CN"}.issubset(locales) or "PROCESSOR_VERSION" not in js:
        raise ValueError("缺少 citeproc-js 或中英文语言包。")
    worker = (ROOT / "preview-worker.js").read_text(encoding="utf-8")
    return js + "\nconst localTerms = " + json.dumps(locales, ensure_ascii=False) + ";\n" + worker


def build(archive):
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    data = base64.b64encode(engine_source(archive).encode("utf-8")).decode("ascii")
    # The public page cannot start a worker. Only this private copy can.
    html = html.replace("connect-src 'none';", "connect-src 'none'; worker-src blob:;")
    html = html.replace("</head>", '<script type="application/octet-stream" id="local-engine">' +
                        data + "</script>\n</head>")
    return html.replace("<title>", "<title>本机实测 · ")


def main():
    parser = argparse.ArgumentParser(description="使用本机正式安装的 Zotero 生成私人预览页。请勿分发生成文件。")
    parser.add_argument("archive", nargs="?", type=Path, help="可信 Zotero 安装目录中的 app/omni.ja")
    archive = parser.parse_args().archive
    if not archive and sys.platform == "win32" and os.getenv("ProgramFiles"):
        archive = Path(os.environ["ProgramFiles"]) / "Zotero" / "app" / "omni.ja"
    if not archive or not archive.is_file():
        parser.error("请在命令后指定已安装的 Zotero 程序目录中 app/omni.ja 的路径。")
    try:
        html = build(archive)
        with (ROOT / "preview.local.html").open("x", encoding="utf-8", newline="\n") as output:
            output.write(html)
    except FileExistsError:
        parser.error("preview.local.html 已存在。请先移走旧版，再重新生成。")
    except (KeyError, OSError, BadZipFile, ValueError):
        parser.error("无法读取引擎或写入页面。请检查程序版本、文件路径和目录写入权限。")
    print("请在浏览器打开 preview.local.html。仅供本人在本机使用，请勿发布或分享生成文件。")


if __name__ == "__main__":
    main()

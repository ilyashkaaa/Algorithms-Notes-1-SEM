"""Build the original single-page reader with all ticket fragments bundled locally."""
import json
import re
from html import escape
from pathlib import Path

ROOT = Path(__file__).parent
SRC = ROOT / "src"
PUBLIC = ROOT / "public"
page = (SRC / "home.html").read_text()
link = (SRC / "page.html").read_text()
records = json.loads((SRC / "questions.json").read_text())
assert [r["id"] for r in records] == list(range(1, 50))
links = []
modules = []
for r in records:
    i = r["id"]
    r["num"] = f"{i:02}"
    title = r["moduleName"]
    if title not in modules:
        modules.append(title)
        links.append(f'            <div class="module-header">Модуль {len(modules)}: {escape(title)}</div>')
    r["module"] = modules.index(title) + 1
    r["moduleName"] = f'Модуль {r["module"]}: {title}'
    links.append(link.format(id=i, num=r["num"], title=escape(r["title"])))
    ticket = (PUBLIC / "tickets" / f"ticket_{i:02}.html").read_text()
    ids = re.findall(r' id="([^"]+)"', ticket)
    assert len(ids) == len(set(ids)), i
    assert all(x in ids for x in re.findall(r'href="#([^"]+)"', ticket)), i
    assert {"sec-summary", "sec-code", "sec-check", "sec-extra"} <= set(ids), i
    assert r["question"] in ticket, i
    r["html"] = ticket

bundle = json.dumps(records, ensure_ascii=False, indent=2)
(PUBLIC / "js/catalog.js").write_text("const TICKETS_DATA = " + bundle + ";\n")
(PUBLIC / "index.html").write_text(page.replace("<!-- catalog -->", "\n".join(links)))

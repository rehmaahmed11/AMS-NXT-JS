#!/usr/bin/env python3
"""Publish the AMS documentation as editable Word, PDF and a docs-only ZIP.

No application imports or live-data actions. Requires the documentation extras
listed in docs/requirements-documentation.txt and preserved scan/test appendices.
Markdown is authoritative; PDF and DOCX paginate independently. All substantive
numbered documents are included once across four reading volumes.
"""
from __future__ import annotations

import argparse
from collections import Counter
import csv
from datetime import datetime, timezone
import hashlib
from html import escape
import json
from pathlib import Path
import re
import sys
from urllib.parse import unquote, urlparse
import zipfile

import markdown
from lxml import etree, html
from docx import Document
from docx.enum.section import WD_ORIENT, WD_SECTION_START
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor
from pypdf import PdfReader
from documentation_pdf import build_pdf_volume

from documentation_diagrams import build_diagrams

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"
APPENDICES = DOCS / "appendices"
BASELINE = "812919194a1c8a521750973399089c5742cf2076"
REVISION = "1.0"
DATE = "2026-12-08"
NAVY = "142A46"
TEAL = "087E8B"
BLUE = "2563B6"
GRAY = "53677E"
PACKAGE = ROOT / "deliverables" / f"AMS_Documentation_Pack_{DATE}.zip"
WIDE_DOCS = {"11", "22"}
VOLUMES = [
    {"name": "AMS_01_Product_Requirements", "title": "Product & requirements", "label": "01", "subtitle": "Business scope, acceptance contracts and operating semantics", "numbers": ["00", "29", "01", "02", "03", "26", "23", "28"]},
    {"name": "AMS_02_System_Design", "title": "System design", "label": "02", "subtitle": "Architecture, data, interfaces, experience and security", "numbers": ["04", "05", "06", "07", "08", "09", "25"]},
    {"name": "AMS_03_SDLC_Quality", "title": "SDLC & quality", "label": "03", "subtitle": "Delivery controls, verification, acceptance and release", "numbers": ["12", "13", "30", "10", "11", "22", "20", "27"]},
    {"name": "AMS_04_Maintenance_Operations", "title": "Maintenance & operations", "label": "04", "subtitle": "Deployment, recovery, support, migration and scan evidence", "numbers": ["14", "15", "16", "17", "18", "19", "21", "24", "31"]},
]
DIAGRAMS = {
    ("03", 0): ("business-events", "One source event, distinct stock, obligation and settlement effects"),
    ("03", 1): ("tasker-states", "Tasker lifecycle and separate sale handoff"),
    ("05", 0): ("sales-sequence", "Representative controlled posting sequence and rollback boundary"),
    ("06", 0): ("core-data", "Selected declared physical relationships; complete metadata is in the appendices"),
}
DOCUMENTS = {p.name[:2]: p for p in DOCS.glob("[0-9][0-9]_*.md")}
DOC_VOLUMES = {n: v for v in VOLUMES for n in v["numbers"]}
BOOKMARK_ID = 0
CURRENT_WIDTH = 6.9


def sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def write_json(name, value):
    (APPENDICES / name).write_text(json.dumps(value, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


def doc_title(number):
    return DOCUMENTS[number].read_text(encoding="utf-8").splitlines()[0].removeprefix("# ")


def markdown_html(path):
    text = path.read_text(encoding="utf-8")
    number, index = path.name[:2], 0

    def diagram(match):
        nonlocal index
        key = (number, index)
        index += 1
        if key in DIAGRAMS:
            name, caption = DIAGRAMS[key]
            return f'\n![{caption}](diagrams/{name}.svg)\n\n*{caption}. Editable Mermaid source is retained in the Markdown.*\n'
        return "\n*Editable Mermaid source is retained in the Markdown; the equivalent context illustration is shown above.*\n"

    text = re.sub(r"```mermaid\s*\n(.*?)\n```", diagram, text, flags=re.S)
    return html.fragment_fromstring(markdown.markdown(text, extensions=["tables", "fenced_code", "sane_lists", "toc"]), create_parent="div")


def word_bookmark(paragraph, name):
    global BOOKMARK_ID
    BOOKMARK_ID += 1
    start = OxmlElement("w:bookmarkStart")
    start.set(qn("w:id"), str(BOOKMARK_ID))
    start.set(qn("w:name"), name)
    end = OxmlElement("w:bookmarkEnd")
    end.set(qn("w:id"), str(BOOKMARK_ID))
    paragraph._p.insert(0, start)
    paragraph._p.append(end)


def source_link(href, md_path, current_volume, kind):
    """Keep same-volume anchors; make source links immutable, not sandbox paths."""
    parsed = urlparse(href)
    if parsed.scheme or href.startswith("#"):
        return href, None
    target = (md_path.parent / unquote(parsed.path)).resolve()
    if target.suffix == ".md" and target.parent == DOCS and target.name[:2] in DOC_VOLUMES:
        num = target.name[:2]
        volume = DOC_VOLUMES[num]
        if volume == current_volume:
            return "#doc" + num, None
        return "", f" [volume {volume['label']}, section {num}]"
    try:
        relative = target.relative_to(ROOT).as_posix()
    except ValueError:
        return "", ""
    if relative.startswith(("app/", "blueprints/", "models/", "utils/", "full_db_sync/", "tests/")) or target.parent == ROOT:
        return f"https://github.com/rizwanahmedsora9-pixel/amsv6/blob/{BASELINE}/{relative}", None
    # CSV/JSON/template/download links stay readable paths in generated copies.
    return "", f" [{href}]"


def set_font(run, *, size=None, bold=False, italic=False, code=False, color=None):
    run.bold = bold
    run.italic = italic
    run.font.name = "Consolas" if code else "Calibri"
    if size:
        run.font.size = Pt(size)
    if color:
        run.font.color.rgb = RGBColor.from_string(color)
    if code:
        run.font.size = Pt(min(size or 9, 9))
    return run


def hyperlink(paragraph, text, href, size=None, bold=False, italic=False):
    link = OxmlElement("w:hyperlink")
    if href.startswith("#"):
        link.set(qn("w:anchor"), href[1:])
    else:
        rel = paragraph.part.relate_to(href, "http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink", is_external=True)
        link.set(qn("r:id"), rel)
    run = OxmlElement("w:r")
    props = OxmlElement("w:rPr")
    col = OxmlElement("w:color")
    col.set(qn("w:val"), BLUE)
    props.append(col)
    if size:
        sz = OxmlElement("w:sz")
        sz.set(qn("w:val"), str(int(size * 2)))
        props.append(sz)
    if bold:
        props.append(OxmlElement("w:b"))
    if italic:
        props.append(OxmlElement("w:i"))
    run.append(props)
    txt = OxmlElement("w:t")
    txt.set(qn("xml:space"), "preserve")
    txt.text = text
    run.append(txt)
    link.append(run)
    paragraph._p.append(link)


def inline(paragraph, element, md_path, volume, *, bold=False, italic=False, code=False, size=None):
    def add(text, **kwargs):
        if text:
            set_font(paragraph.add_run(text), size=size, bold=bold, italic=italic, code=code, **kwargs)
    add(element.text)
    for child in element:
        tag = child.tag.lower() if isinstance(child.tag, str) else ""
        if tag in {"strong", "b"}:
            inline(paragraph, child, md_path, volume, bold=True, italic=italic, code=code, size=size)
        elif tag in {"em", "i"}:
            inline(paragraph, child, md_path, volume, bold=bold, italic=True, code=code, size=size)
        elif tag == "code":
            inline(paragraph, child, md_path, volume, bold=bold, italic=italic, code=True, size=size)
        elif tag == "a":
            href, suffix = source_link(child.get("href", ""), md_path, volume, "docx")
            text = child.text_content()
            if href:
                hyperlink(paragraph, text, href, size, bold, italic)
            else:
                add(text)
            if suffix:
                set_font(paragraph.add_run(suffix), size=size or 8.5, color=GRAY)
        elif tag == "img":
            image = (md_path.parent / unquote(child.get("src", ""))).resolve()
            if image.suffix == ".svg":
                image = image.with_suffix(".png")
            paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
            paragraph.add_run().add_picture(str(image), width=Inches(min(6.9, CURRENT_WIDTH)))
        elif tag == "br":
            paragraph.add_run().add_break()
        else:
            inline(paragraph, child, md_path, volume, bold=bold, italic=italic, code=code, size=size)
        add(child.tail)


def shade(cell, color):
    props = cell._tc.get_or_add_tcPr()
    fill = OxmlElement("w:shd")
    fill.set(qn("w:fill"), color)
    props.append(fill)


def table_widths(element):
    rows = element.xpath(".//tr")
    count = max(len(r.xpath("./th|./td")) for r in rows)
    weights = []
    for col in range(count):
        lengths = []
        for row in rows:
            cells = row.xpath("./th|./td")
            if col < len(cells):
                lengths.append(len(cells[col].text_content()))
        weights.append(min(65, max(10, (sum(lengths) / max(1, len(lengths))) ** 0.75)))
    if count == 2:
        weights = [max(weights[0], 18), max(weights[1], 40)]
    total = sum(weights)
    return [CURRENT_WIDTH * w / total for w in weights]


def word_table(doc, element, md_path, volume):
    rows = element.xpath(".//tr")
    widths = table_widths(element)
    table = doc.add_table(rows=0, cols=len(widths))
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    for col, width in zip(table.columns, widths):
        col.width = Inches(width)
    table.style = "Table Grid"
    for i, row in enumerate(rows):
        cells = table.add_row().cells
        props = table.rows[-1]._tr.get_or_add_trPr()
        props.append(OxmlElement("w:cantSplit"))
        if i == 0:
            repeat = OxmlElement("w:tblHeader")
            repeat.set(qn("w:val"), "true")
            props.append(repeat)
        for j, source in enumerate(row.xpath("./th|./td")):
            cell = cells[j]
            cell.width = Inches(widths[j])
            cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.TOP
            shade(cell, NAVY if i == 0 else ("F0F5F9" if i % 2 else "FFFFFF"))
            para = cell.paragraphs[0]
            para.paragraph_format.space_after = Pt(4)
            para.paragraph_format.space_before = Pt(4)
            para.paragraph_format.line_spacing = 1.05
            inline(para, source, md_path, volume, bold=(i == 0), size=8.5 if CURRENT_WIDTH < 8 else 9)
            if i == 0:
                for run in para.runs:
                    run.font.color.rgb = RGBColor(255, 255, 255)
        # Subtle cell padding is preserved by Table Grid's defaults.
    doc.add_paragraph().paragraph_format.space_after = Pt(3)


def word_block(doc, element, md_path, volume, depth=0):
    tag = element.tag.lower() if isinstance(element.tag, str) else ""
    if tag in {"h1", "h2", "h3", "h4", "h5", "h6"}:
        level = min(int(tag[1:]), 4)
        p = doc.add_paragraph(style=f"Heading {level}")
        inline(p, element, md_path, volume, bold=True)
        if tag == "h1":
            word_bookmark(p, "doc" + md_path.name[:2])
    elif tag == "p":
        p = doc.add_paragraph()
        inline(p, element, md_path, volume)
    elif tag == "table":
        word_table(doc, element, md_path, volume)
    elif tag in {"ul", "ol"}:
        for li in element:
            p = doc.add_paragraph(style="List Number" if tag == "ol" else "List Bullet")
            p.paragraph_format.left_indent = Inches(0.22 + depth * 0.18)
            # Render inline content without duplicating nested block lists.
            copy = html.fromstring(etree.tostring(li, encoding="unicode"))
            for nested in copy.xpath("./ul|./ol"):
                copy.remove(nested)
            inline(p, copy, md_path, volume)
            for nested in li.xpath("./ul|./ol"):
                word_block(doc, nested, md_path, volume, depth + 1)
    elif tag == "pre":
        p = doc.add_paragraph(style="Code Block")
        p.paragraph_format.keep_together = False
        set_font(p.add_run(element.text_content()), size=8, code=True)
    elif tag == "hr":
        doc.add_paragraph("—" * 30)
    else:
        for child in element:
            word_block(doc, child, md_path, volume, depth)


def geometry(section, wide=False):
    global CURRENT_WIDTH
    section.orientation = WD_ORIENT.LANDSCAPE if wide else WD_ORIENT.PORTRAIT
    section.page_width = Inches(11.69 if wide else 8.27)
    section.page_height = Inches(8.27 if wide else 11.69)
    section.top_margin = section.bottom_margin = Inches(0.68)
    section.left_margin = section.right_margin = Inches(0.65)
    section.header_distance = section.footer_distance = Inches(0.3)
    CURRENT_WIDTH = (11.69 if wide else 8.27) - 1.3


def field(paragraph, instruction):
    node = OxmlElement("w:fldSimple")
    node.set(qn("w:instr"), instruction)
    paragraph._p.append(node)


def build_word(volume):
    doc = Document()
    doc.core_properties.title = "AMS v6 — " + volume["title"]
    doc.core_properties.subject = volume["subtitle"]
    doc.core_properties.author = "AMS documentation baseline"
    doc.core_properties.keywords = "AMS, lifecycle, requirements, design, maintenance, internal"
    doc.core_properties.comments = "Source-grounded draft; approval pending. No production certification."
    doc.core_properties.created = datetime(2026, 12, 8, tzinfo=timezone.utc)
    doc.core_properties.modified = datetime(2026, 12, 8, tzinfo=timezone.utc)
    doc.core_properties.revision = 1
    for name in ("Normal", "Body Text", "List Bullet", "List Number"):
        s = doc.styles[name]
        s.font.name = "Calibri"
        s.font.size = Pt(10.5)
        s.font.color.rgb = RGBColor.from_string(NAVY)
        s.paragraph_format.space_after = Pt(6)
        s.paragraph_format.line_spacing = 1.12
        s.paragraph_format.widow_control = True
    for i, size in [(1, 23), (2, 15), (3, 12), (4, 11)]:
        s = doc.styles[f"Heading {i}"]
        s.font.name = "Calibri"
        s.font.size = Pt(size)
        s.font.color.rgb = RGBColor.from_string(TEAL if i == 2 else NAVY)
        s.paragraph_format.keep_with_next = True
        s.paragraph_format.space_before = Pt(14)
        s.paragraph_format.space_after = Pt(7)
    style = doc.styles.add_style("Code Block", 1)
    style.font.name = "Consolas"
    style.font.size = Pt(8)
    style.paragraph_format.left_indent = Inches(0.12)
    style.paragraph_format.line_spacing = 1
    geometry(doc.sections[0])
    section = doc.sections[0]
    section.different_first_page_header_footer = True
    header = section.header.paragraphs[0]
    set_font(header.add_run("AMS V6  /  " + volume["title"].upper()), size=8, color=GRAY)
    footer = section.footer.paragraphs[0]
    set_font(footer.add_run("INTERNAL · REVIEW PENDING    |    08 DEC 2026    |    "), size=8, color=GRAY)
    field(footer, "PAGE")
    footer.add_run(" / ")
    field(footer, "NUMPAGES")

    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(35)
    set_font(p.add_run("ENGINEERING & PRODUCT BASELINE"), size=11, bold=True, color=TEAL)
    p = doc.add_paragraph()
    set_font(p.add_run("AMS v6"), size=44, bold=True, color=NAVY)
    p = doc.add_paragraph()
    set_font(p.add_run(volume["title"]), size=29, bold=True, color=NAVY)
    p = doc.add_paragraph(volume["subtitle"])
    p.paragraph_format.space_after = Pt(28)
    set_font(doc.add_paragraph().add_run(f"VOLUME {volume['label']} OF 04   /   REVISION {REVISION}   /   8 DECEMBER 2026"), size=10, bold=True, color=TEAL)
    doc.add_paragraph("Internal · Reconstructed from implementation · Business, security and operations approval pending.")
    t = doc.add_table(rows=2, cols=2)
    t.style = "Table Grid"
    for cell, text in zip([c for row in t.rows for c in row.cells], ["32 lifecycle documents", "43 functional + 14 non-functional requirements", "98 ORM tables / 1,327 columns", "250 pass / 2 skip + 2 separate DOM passes"]):
        cell.text = text
        shade(cell, "EDF3F8")
    doc.add_paragraph("Evidence boundary", style="Heading 2")
    doc.add_paragraph("Observed source, validated isolated checks, historical reports, proposed acceptance and open decisions are labeled separately. No production database/server was used. Runtime defects are recorded, not silently repaired.")
    doc.add_paragraph("Source baseline: " + BASELINE)
    doc.add_paragraph("Markdown and machine-readable appendices are supplied in the complete documentation pack. Word/PDF reading copies paginate independently; cross-volume references name the destination volume and section.")
    doc.add_page_break()
    doc.add_paragraph("Contents", style="Heading 1")
    doc.add_paragraph(volume["subtitle"])
    for number in volume["numbers"]:
        p = doc.add_paragraph()
        hyperlink(p, doc_title(number), "#doc" + number, 12)
    doc.add_paragraph("Read the full index and evidence caveats in docs/README.md. Source-code references require the authorized repository; source and business databases are not bundled.")
    for number in volume["numbers"]:
        new_section = doc.add_section(WD_SECTION_START.NEW_PAGE)
        geometry(new_section, number in WIDE_DOCS)
        new_section.different_first_page_header_footer = False
        path = DOCUMENTS[number]
        for element in markdown_html(path):
            word_block(doc, element, path, volume)
    target = DOCS / "word" / f"{volume['name']}.docx"
    target.parent.mkdir(parents=True, exist_ok=True)
    doc.save(target)
    return target


def build_pdf(volume):
    return build_pdf_volume(volume, DOCUMENTS, markdown_html, table_widths,
                            source_link, doc_title, DOCS, BASELINE)


def validate_links(planned_package=False):
    errors, count = [], 0
    for path in [ROOT / "README.md", ROOT / "deliverables" / "README.md", *DOCS.rglob("*.md")]:
        fragment = html.fragment_fromstring(markdown.markdown(path.read_text(encoding="utf-8"), extensions=["tables", "fenced_code", "toc"]), create_parent="div")
        for node in fragment.xpath(".//a[@href]|.//img[@src]"):
            value = node.get("href", node.get("src", ""))
            parsed = urlparse(value)
            if parsed.scheme or value.startswith("//"):
                continue
            target = (path.parent / unquote(parsed.path)).resolve() if parsed.path else path
            count += 1
            if planned_package and target in {PACKAGE, APPENDICES / "documentation-validation.json", APPENDICES / "build-report.json"}:
                continue
            if not target.exists():
                errors.append({"file": str(path.relative_to(ROOT)), "target": value})
            elif parsed.fragment and target.suffix == ".md":
                rendered = markdown.markdown(target.read_text(encoding="utf-8"), extensions=["tables", "fenced_code", "toc"])
                if not html.fragment_fromstring(rendered, create_parent="div").xpath('//*[@id=$name]', name=unquote(parsed.fragment)):
                    errors.append({"file": str(path.relative_to(ROOT)), "target": value, "reason": "missing anchor"})
    return {"checked_local_links": count, "errors": errors, "passed": not errors}


def validate_contents():
    problems = []
    expect_numbers = {f"{n:02}" for n in range(32)}
    if set(DOCUMENTS) != expect_numbers:
        problems.append("Expected exactly numbered documents 00 through 31")
    if Counter(n for v in VOLUMES for n in v["numbers"]) != Counter(expect_numbers):
        problems.append("Volumes must cover each numbered document exactly once")
    srs = DOCUMENTS["02"].read_text()
    trace = DOCUMENTS["22"].read_text()
    expected_ids = {f"FR-{n:03}" for n in range(1, 44)} | {f"NFR-{n:03}" for n in range(1, 15)}
    id_pattern = r"^\|\s*((?:NFR|FR)-\d{3})\b"
    for label, text in [("SRS", srs), ("traceability", trace)]:
        ids = re.findall(id_pattern, text, flags=re.M)
        if set(ids) != expected_ids or len(ids) != len(expected_ids):
            problems.append(f"{label} requirement rows missing/duplicated")
    uat = DOCUMENTS["11"].read_text()
    uat_ids = re.findall(r"^\|\s*UAT-(\d{2})\b", uat, flags=re.M)
    if set(uat_ids) != {f"{n:02}" for n in range(1, 39)} or len(uat_ids) != 38:
        problems.append("Expected UAT-01 through UAT-38 exactly once")
    for line in trace.splitlines():
        if re.match(r"\| FR-\d{3}\b", line):
            refs = line.rstrip(" | ").split("|")[-1].strip().split(",")
            if any(ref.strip() not in uat_ids for ref in refs):
                problems.append("Invalid functional UAT reference: " + line[:40])
    scan = json.loads((APPENDICES / "scan-summary.json").read_text())
    runtime = json.loads((APPENDICES / "runtime-summary.json").read_text())
    expected_counts = {"tracked_files": 748, "python_files_attempted": 403, "python_files": 401, "runtime_python_files": 303, "runtime_python_lines": 99354}
    for key, value in expected_counts.items():
        if scan["counts"].get(key) != value:
            problems.append(f"Baseline count changed: {key}; update narrative/validator with source review")
    physical = runtime["physical_schema"]
    if (runtime["route_rules_including_aliases"], runtime["unique_paths"], physical["table_count"], physical["orm_table_count"]) != (666, 413, 99, 98):
        problems.append("Runtime baseline counts differ from documented baseline")
    dict_rows = list(csv.DictReader((APPENDICES / "data-dictionary.csv").open()))
    if len(dict_rows) != 1327:
        problems.append("Data dictionary row count differs")
    for row in dict_rows:
        if row["column"] in {"company_name", "company_address", "company_phone", "public_base_url"} and "omitted" not in row["python_default"]:
            problems.append("Unnecessary source branding/host default was not suppressed")
    cases = list(csv.DictReader((APPENDICES / "test-results.csv").open()))
    outcomes = Counter((r["run"], r["outcome"]) for r in cases)
    expected = Counter({("full", "passed"): 250, ("full", "skipped"): 2, ("optional-dom-rerun", "passed"): 2})
    if outcomes != expected:
        problems.append("Preserved test results differ from narrative; review exact execution provenance")
    snapshots = json.loads((APPENDICES / "historical-snapshots.json").read_text())
    if len(snapshots) != 3 or not all(s["unchanged_after_scan"] for s in snapshots):
        problems.append("Snapshot inventory/unchanged evidence differs")
    # Validate all structured evidence can be decoded (not their business truth).
    for path in APPENDICES.rglob("*.json"):
        json.loads(path.read_text(encoding="utf-8"))
    for path in APPENDICES.rglob("*.csv"):
        with path.open(encoding="utf-8") as file:
            list(csv.DictReader(file))
    return {"numbered_documents": len(DOCUMENTS), "functional_requirements": 43, "non_functional_requirements": 14, "uat_cases": 38, "templates": len(list((DOCS / "templates").glob("*.md"))), "preserved_case_executions": len(cases), "errors": problems, "passed": not problems}


def validate_reading_copies():
    copies = []
    for v in VOLUMES:
        word_path = DOCS / "word" / (v["name"] + ".docx")
        pdf_path = DOCS / "pdf" / (v["name"] + ".pdf")
        with zipfile.ZipFile(word_path) as archive:
            if archive.testzip():
                raise ValueError("DOCX CRC failure: " + str(word_path))
            xml = etree.fromstring(archive.read("word/document.xml"))
            ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
            marks = set(xml.xpath("//w:bookmarkStart/@w:name", namespaces=ns))
            if not all("doc" + n in marks for n in v["numbers"]):
                raise ValueError("Missing Word section bookmarks")
            info = {"paragraphs": len(xml.xpath("//w:p", namespaces=ns)), "tables": len(xml.xpath("//w:tbl", namespaces=ns)), "images": len([n for n in archive.namelist() if n.startswith("word/media/")]), "bookmarks": len(marks)}
        reader = PdfReader(pdf_path)
        text_sizes = [len(page.extract_text().strip()) for page in reader.pages]
        if not text_sizes or any(n < 25 for n in text_sizes):
            raise ValueError("Unexpected near-empty PDF page: " + str(pdf_path))
        copies.append({"volume": v["label"], "documents": v["numbers"], "docx": {"path": str(word_path.relative_to(ROOT)), "bytes": word_path.stat().st_size, "sha256": sha(word_path.read_bytes()), **info}, "pdf": {"path": str(pdf_path.relative_to(ROOT)), "bytes": pdf_path.stat().st_size, "sha256": sha(pdf_path.read_bytes()), "pages": len(reader.pages), "landscape_pages": sum(float(p.mediabox.width) > float(p.mediabox.height) for p in reader.pages), "minimum_page_text_characters": min(text_sizes)}})
    return copies


def package_docs():
    PACKAGE.parent.mkdir(parents=True, exist_ok=True)
    files = {str(p.relative_to(ROOT)): p.read_bytes() for p in DOCS.rglob("*") if p.is_file()}
    files.update({str(p.relative_to(ROOT)): p.read_bytes() for p in (ROOT / "tools").glob("documentation_*.py")})
    files["README.md"] = ("# AMS v6 documentation pack\n\nStart with [docs/README.md](docs/README.md). Four editable Word volumes are in docs/word; matching PDFs are in docs/pdf. The 32 Markdown source documents, diagrams, nine templates and sanitized evidence are included.\n\nInternal, revision 1.0, 8 December 2026. Source baseline " + BASELINE + ". Review and business/security/operations approval are pending. Known app defects are documented, not fixed.\n\nThis is documentation only: no app source, business databases, uploads, keys or dependencies. Source-code links/scan tools require an authorized full checkout; source paths and SHA are recorded. Do not run tools on production.\n\nCHECKSUMS_SHA256.txt covers all other members.\n").encode()
    forbidden_parts = {".git", ".cache", ".venv", "node_modules", "instance", "__pycache__"}
    for name in files:
        path = Path(name)
        if forbidden_parts.intersection(path.parts) or path.suffix.lower() in {".db", ".amsdb", ".sqlite", ".sqlite3", ".zip", ".amsenc", ".key", ".pem"}:
            raise ValueError("Forbidden documentation package member: " + name)
    files["CHECKSUMS_SHA256.txt"] = ("\n".join(f"{sha(data)}  {name}" for name, data in sorted(files.items())) + "\n").encode()
    with zipfile.ZipFile(PACKAGE, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as archive:
        for name, data in sorted(files.items()):
            info = zipfile.ZipInfo(name, date_time=(2026, 12, 8, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            archive.writestr(info, data)
    with zipfile.ZipFile(PACKAGE) as archive:
        if archive.testzip():
            raise ValueError("ZIP CRC failure")
        for line in archive.read("CHECKSUMS_SHA256.txt").decode().splitlines():
            digest, name = line.split("  ", 1)
            if sha(archive.read(name)) != digest:
                raise ValueError("ZIP member checksum mismatch: " + name)
    PACKAGE.with_suffix(".sha256").write_text(sha(PACKAGE.read_bytes()) + "  " + PACKAGE.name + "\n", encoding="utf-8")
    return {"path": str(PACKAGE.relative_to(ROOT)), "bytes": PACKAGE.stat().st_size, "sha256": sha(PACKAGE.read_bytes()), "members": len(files), "member_checksums_verified": True}


def check_package():
    if not PACKAGE.is_file():
        raise ValueError("Documentation package is missing")
    expected_digest = PACKAGE.with_suffix(".sha256").read_text().split()[0]
    if sha(PACKAGE.read_bytes()) != expected_digest:
        raise ValueError("Package sidecar checksum differs")
    with zipfile.ZipFile(PACKAGE) as archive:
        if archive.testzip():
            raise ValueError("Package CRC failure")
        names = archive.namelist()
        if len(names) != len(set(names)):
            raise ValueError("Duplicate ZIP member")
        manifest_names = set()
        for line in archive.read("CHECKSUMS_SHA256.txt").decode().splitlines():
            digest, name = line.split("  ", 1)
            manifest_names.add(name)
            data = archive.read(name)
            if sha(data) != digest:
                raise ValueError("Member checksum differs: " + name)
            if name.startswith(("docs/", "tools/")) and data != (ROOT / name).read_bytes():
                raise ValueError("Package is stale relative to working docs/tool: " + name)
        if set(names) != manifest_names | {"CHECKSUMS_SHA256.txt"}:
            raise ValueError("Unmanifested package member")
    return {"path": str(PACKAGE.relative_to(ROOT)), "bytes": PACKAGE.stat().st_size,
            "sha256": expected_digest, "members": len(names), "member_checksums_verified": True}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="validate existing artifacts without rebuilding them")
    parser.add_argument("--package-only", action="store_true", help="refresh validation/package after evidence-only updates; keep reading copies")
    args = parser.parse_args()
    if not args.check and not args.package_only:
        build_diagrams(DOCS / "diagrams")
        for volume in VOLUMES:
            print("Building", volume["name"], flush=True)
            build_word(volume)
            build_pdf(volume)
    contents = validate_contents()
    links = validate_links(planned_package=not args.check)
    if not contents["passed"] or not links["passed"]:
        print(json.dumps({"contents": contents, "links": links}, indent=2))
        return 1
    reading = validate_reading_copies()
    report = {"date_utc": DATE, "source_baseline": BASELINE, "documentation_revision": REVISION, "production_validation": False, "contents": contents, "links": links, "reading_copies": reading, "limitations": ["DOCX XML structure/bookmarks/assets checked; Word pagination not rendered here.", "PDF rendering is independent of Word; representative visual review is separate.", "Preserved app test outcomes are validated for provenance/counts, not rerun by this builder.", "Source links require authorized checkout; no business data is packaged."], "passed": True}
    if not args.check:
        write_json("documentation-validation.json", report)
        write_json("build-report.json", {"date_utc": DATE, "source_baseline": BASELINE, "volumes": reading, "markdown_documents": 32, "diagram_pairs": len(list((DOCS / 'diagrams').glob('*.svg'))), "runtime_behavior_changes": False, "publication_check": "documentation-validation.json"})
        package_docs()
        # The initial link check permits the archive path before first creation;
        # run it again with the real archive, persist the exact final result.
        report["links"] = validate_links()
        if not report["links"]["passed"]:
            raise ValueError("Final link validation failed")
        write_json("documentation-validation.json", report)
        package = package_docs()
    else:
        package = check_package()
    print(json.dumps({"passed": True, "numbered_documents": contents["numbered_documents"], "local_links": report["links"]["checked_local_links"], "word_volumes": len(reading), "pdf_pages": sum(v["pdf"]["pages"] for v in reading), "package": package}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

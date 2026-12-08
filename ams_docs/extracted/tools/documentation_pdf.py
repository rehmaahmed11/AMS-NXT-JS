"""ReportLab reading-copy renderer; no Pango/browser/native PDF dependency.

PDF and Word use the same Markdown content but paginate independently.
"""
from __future__ import annotations

from html import escape
from pathlib import Path
from urllib.parse import unquote

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch, mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    BaseDocTemplate, Frame, HRFlowable, Image, LongTable, NextPageTemplate,
    PageBreak, PageTemplate, Paragraph, Preformatted, Spacer, Table, TableStyle,
)
from reportlab.platypus.tableofcontents import TableOfContents

NAVY = colors.HexColor("#142a46")
TEAL = colors.HexColor("#087e8b")
GRAY = colors.HexColor("#53677e")
BLUE = colors.HexColor("#2563b6")
LIGHT = colors.HexColor("#edf3f8")
BORDER = colors.HexColor("#ccdae6")
MARGIN_X = .65 * inch
MARGIN_Y = .68 * inch
WIDE = {"11", "22"}
FONT_DIR = Path("/usr/share/fonts/truetype/dejavu")


def fonts():
    for name, file in [("DVSans", "DejaVuSans.ttf"), ("DVSansBold", "DejaVuSans-Bold.ttf"), ("DVMono", "DejaVuSansMono.ttf"), ("DVMonoBold", "DejaVuSansMono-Bold.ttf")]:
        if name not in pdfmetrics.getRegisteredFontNames():
            pdfmetrics.registerFont(TTFont(name, str(FONT_DIR / file)))
    pdfmetrics.registerFontFamily("DVSans", normal="DVSans", bold="DVSansBold", italic="DVSans", boldItalic="DVSansBold")
    pdfmetrics.registerFontFamily("DVMono", normal="DVMono", bold="DVMonoBold", italic="DVMono", boldItalic="DVMonoBold")


def rich(element, md_path, volume, source_link, size=9.2):
    result = escape(element.text or "")
    for child in element:
        tag = child.tag.lower() if isinstance(child.tag, str) else ""
        body = rich(child, md_path, volume, source_link, size)
        if tag in {"strong", "b"}:
            result += "<b>" + body + "</b>"
        elif tag in {"em", "i"}:
            result += "<i>" + body + "</i>"
        elif tag == "code":
            result += f'<font name="DVMono" size="{size * .9:.2f}">' + body + "</font>"
        elif tag == "a":
            href, suffix = source_link(child.get("href", ""), md_path, volume, "pdf")
            result += (f'<link href="{escape(href, quote=True)}" color="#2563b6">{body}</link>' if href else body)
            if suffix:
                result += f'<font color="#53677e">{escape(suffix)}</font>'
        elif tag == "br":
            result += "<br/>"
        elif tag not in {"img", "ul", "ol"}:
            result += body
        result += escape(child.tail or "")
    return result


class ReadingDoc(BaseDocTemplate):
    def afterFlowable(self, flowable):
        number = getattr(flowable, "_doc_number", None)
        if number is not None:
            key = "doc" + number
            title = flowable.getPlainText()
            self.canv.bookmarkPage(key)
            self.canv.addOutlineEntry(title, key, 0)
            self.notify("TOCEntry", (0, title, self.page, key))


def build_pdf_volume(volume, documents, markdown_html, table_widths, source_link, doc_title, docs, baseline):
    fonts()
    target = docs / "pdf" / (volume["name"] + ".pdf")
    target.parent.mkdir(parents=True, exist_ok=True)
    styles = {}
    styles["body"] = ParagraphStyle("Body", fontName="DVSans", fontSize=9.2, leading=13, textColor=NAVY, spaceAfter=6, allowWidows=0, allowOrphans=0, splitLongWords=1)
    for level, size, leading in [(1, 21, 26), (2, 13.5, 18), (3, 11, 15), (4, 10, 14)]:
        styles[f"h{level}"] = ParagraphStyle(f"Heading{level}", parent=styles["body"], fontName="DVSansBold", fontSize=size, leading=leading, textColor=TEAL if level == 2 else NAVY, spaceBefore=12 if level > 1 else 0, spaceAfter=7, keepWithNext=True)
    styles["cell"] = ParagraphStyle("Cell", parent=styles["body"], fontSize=7.7, leading=10.8, spaceAfter=0, allowWidows=1, allowOrphans=1)
    styles["head"] = ParagraphStyle("CellHeader", parent=styles["cell"], fontName="DVSansBold", textColor=colors.white)
    styles["code"] = ParagraphStyle("Code", parent=styles["body"], fontName="DVMono", fontSize=7.4, leading=10, backColor=LIGHT, borderPadding=6, leftIndent=5, rightIndent=5, spaceBefore=5, spaceAfter=10)
    styles["eyebrow"] = ParagraphStyle("Eyebrow", parent=styles["body"], fontName="DVSansBold", fontSize=10, textColor=TEAL, spaceAfter=15)
    styles["brand"] = ParagraphStyle("Brand", parent=styles["body"], fontName="DVSansBold", fontSize=43, leading=52, spaceAfter=5)
    styles["cover_title"] = ParagraphStyle("CoverTitle", parent=styles["body"], fontName="DVSansBold", fontSize=29, leading=35, spaceAfter=14)
    styles["subtitle"] = ParagraphStyle("Subtitle", parent=styles["body"], fontSize=12, leading=18, textColor=GRAY, spaceAfter=20)
    styles["badge"] = ParagraphStyle("Badge", parent=styles["body"], fontSize=10, leading=15, backColor=LIGHT, borderPadding=8, spaceBefore=8, spaceAfter=15)
    styles["small"] = ParagraphStyle("Small", parent=styles["body"], fontSize=8.5, leading=12, textColor=GRAY)
    styles["baseline"] = ParagraphStyle("Baseline", parent=styles["small"], fontName="DVMono", fontSize=8.1)
    normal_width = A4[0] - 2 * MARGIN_X

    def page_header(canvas, doc):
        width, height = canvas._pagesize
        canvas.saveState()
        canvas.setFont("DVSans", 7.6)
        canvas.setFillColor(GRAY)
        canvas.drawString(MARGIN_X, height - 10 * mm, "AMS V6 / INTERNAL")
        canvas.drawRightString(width - MARGIN_X, height - 10 * mm, volume["title"].upper())
        canvas.setStrokeColor(BORDER)
        canvas.line(MARGIN_X, height - 12 * mm, width - MARGIN_X, height - 12 * mm)
        canvas.drawString(MARGIN_X, 8.5 * mm, "08 DEC 2026 / REV 1.0 / REVIEW PENDING")
        canvas.drawRightString(width - MARGIN_X, 8.5 * mm, str(doc.page))
        canvas.restoreState()

    doc = ReadingDoc(str(target), pagesize=A4, leftMargin=MARGIN_X, rightMargin=MARGIN_X, topMargin=MARGIN_Y, bottomMargin=MARGIN_Y, title="AMS v6 — " + volume["title"], author="AMS documentation baseline", subject=volume["subtitle"], pageCompression=1)
    templates = []
    for name, page_size in [("cover", A4), ("normal", A4), ("wide", landscape(A4))]:
        frame = Frame(MARGIN_X, MARGIN_Y, page_size[0] - 2 * MARGIN_X, page_size[1] - 2 * MARGIN_Y, id=name, leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)
        templates.append(PageTemplate(id=name, pagesize=page_size, frames=[frame], onPage=(lambda c, d: None) if name == "cover" else page_header))
    doc.addPageTemplates(templates)
    story = [HRFlowable(width="100%", thickness=3, color=TEAL), Spacer(1, 13 * mm)]
    story += [Paragraph("ENGINEERING &amp; PRODUCT BASELINE", styles["eyebrow"]), Paragraph("AMS v6", styles["brand"]), Paragraph(escape(volume["title"]), styles["cover_title"]), Paragraph(escape(volume["subtitle"]), styles["subtitle"]), Paragraph(f"VOLUME {volume['label']} OF 04 / REVISION 1.0 / 8 DECEMBER 2026", styles["eyebrow"]), Paragraph("Internal · Reconstructed from implementation<br/>Business, security and operations approval pending.", styles["badge"])]
    stats = [[Paragraph(t, styles["body"]) for t in row] for row in [["32 lifecycle documents", "43 functional + 14 non-functional requirements"], ["98 ORM tables / 1,327 columns", "250 pass / 2 skip + 2 separate DOM passes"]]]
    table = Table(stats, colWidths=[normal_width / 2] * 2)
    table.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), LIGHT), ("BOX", (0, 0), (-1, -1), .5, BORDER), ("INNERGRID", (0, 0), (-1, -1), .5, BORDER), ("TOPPADDING", (0, 0), (-1, -1), 9), ("BOTTOMPADDING", (0, 0), (-1, -1), 9), ("LEFTPADDING", (0, 0), (-1, -1), 9), ("VALIGN", (0, 0), (-1, -1), "TOP")]))
    story += [table, Spacer(1, 7 * mm), Paragraph("Evidence boundary", styles["h2"]), Paragraph("Observed source, validated isolated checks, historical reports, proposed acceptance and open decisions are labeled separately. No production database/server was used. Runtime defects are recorded, not silently repaired.", styles["body"]), Paragraph("Source baseline:", styles["small"]), Paragraph(baseline, styles["baseline"]), Paragraph("Markdown and machine-readable appendices are in the complete pack. Word/PDF paginate independently; cross-volume references name the destination volume and section.", styles["small"]), NextPageTemplate("normal"), PageBreak(), Paragraph("Contents", styles["h1"]), Paragraph(escape(volume["subtitle"]), styles["subtitle"])]
    toc = TableOfContents()
    toc.levelStyles = [ParagraphStyle("ContentsEntry", parent=styles["body"], fontSize=10.2, leading=16, leftIndent=0, firstLineIndent=0, spaceBefore=9, textColor=BLUE)]
    toc.dotsMinLevel = 0
    story += [toc, Spacer(1, 12 * mm), Paragraph("Read docs/README.md for all artifacts, limitations and source access. Application source and business databases are not distributed.", styles["small"])]

    def blocks(element, path, width, depth=0):
        tag = element.tag.lower() if isinstance(element.tag, str) else ""
        result = []
        if tag in {"h1", "h2", "h3", "h4", "h5", "h6"}:
            para = Paragraph(rich(element, path, volume, source_link, 12), styles["h" + str(min(4, int(tag[1:])))])
            if tag == "h1":
                para._doc_number = path.name[:2]
            result.append(para)
        elif tag == "p":
            images = element.xpath(".//img")
            for image in images:
                file = (path.parent / unquote(image.get("src"))).resolve()
                if file.suffix == ".svg":
                    file = file.with_suffix(".png")
                graphic = Image(str(file))
                scale = min(width / graphic.imageWidth, (130 * mm) / graphic.imageHeight)
                graphic.drawWidth = graphic.imageWidth * scale
                graphic.drawHeight = graphic.imageHeight * scale
                graphic.hAlign = "CENTER"
                before, after = Spacer(1, 5), Spacer(1, 7)
                # Keep a preceding heading with its image, not just its spacer.
                before.keepWithNext = graphic.keepWithNext = after.keepWithNext = True
                result.extend([before, graphic, after])
            text = rich(element, path, volume, source_link)
            if text.strip():
                result.append(Paragraph(text, styles["body"]))
        elif tag == "table":
            data = []
            for index, tr in enumerate(element.xpath(".//tr")):
                data.append([Paragraph(rich(td, path, volume, source_link, 7.7), styles["head" if index == 0 else "cell"]) for td in tr.xpath("./th|./td")])
            raw_widths = table_widths(element)
            widths = [width * w / sum(raw_widths) for w in raw_widths]
            table = LongTable(data, colWidths=widths, repeatRows=1, hAlign="LEFT", splitByRow=1, splitInRow=1, spaceBefore=5, spaceAfter=10)
            table.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, 0), NAVY), ("ROWBACKGROUNDS", (0, 1), (-1, -1), [LIGHT, colors.white]), ("BOX", (0, 0), (-1, -1), .45, BORDER), ("INNERGRID", (0, 0), (-1, -1), .45, BORDER), ("VALIGN", (0, 0), (-1, -1), "TOP"), ("TOPPADDING", (0, 0), (-1, -1), 6), ("BOTTOMPADDING", (0, 0), (-1, -1), 6), ("LEFTPADDING", (0, 0), (-1, -1), 6), ("RIGHTPADDING", (0, 0), (-1, -1), 6)]))
            result.append(table)
        elif tag in {"ul", "ol"}:
            for index, li in enumerate(element):
                style = ParagraphStyle(f"List{depth}", parent=styles["body"], leftIndent=12 + 10 * depth, firstLineIndent=0, bulletIndent=1 + 10 * depth, spaceAfter=5)
                text = rich(li, path, volume, source_link)
                result.append(Paragraph(text, style, bulletText=(str(index + 1) + ".") if tag == "ol" else "•"))
                for child in li.xpath("./ul|./ol"):
                    result.extend(blocks(child, path, width, depth + 1))
        elif tag == "pre":
            result.append(Preformatted(element.text_content(), styles["code"], maxLineLength=int((width - 20) / 4.5)))
        elif tag == "hr":
            result.append(HRFlowable(width="100%", thickness=.5, color=BORDER, spaceAfter=8))
        else:
            for child in element:
                result.extend(blocks(child, path, width, depth))
        return result

    for number in volume["numbers"]:
        template = "wide" if number in WIDE else "normal"
        width = (landscape(A4)[0] if template == "wide" else A4[0]) - 2 * MARGIN_X
        story.extend([NextPageTemplate(template), PageBreak()])
        path = documents[number]
        for element in markdown_html(path):
            story.extend(blocks(element, path, width))
    doc.multiBuild(story)
    return target

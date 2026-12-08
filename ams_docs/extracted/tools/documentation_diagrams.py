"""Deterministic documentation diagrams (SVG + PNG); no application imports."""
from __future__ import annotations

from html import escape
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

NAVY = "#142a46"
BLUE = "#2563b6"
TEAL = "#087e8b"
AMBER = "#a96c13"
MUTED = "#53677e"
LIGHT = "#edf3f8"
BORDER = "#ccdae6"
FONTS = Path("/usr/share/fonts/truetype/dejavu")


class Canvas:
    def __init__(self, title: str, subtitle: str, width=1600, height=900):
        self.width, self.height = width, height
        self.image = Image.new("RGB", (width, height), "white")
        self.draw = ImageDraw.Draw(self.image)
        self.svg = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}" role="img" aria-label="{escape(title)}">', '<rect width="100%" height="100%" fill="white"/>']
        self.rect(0, 0, width, 13, TEAL, TEAL, 0)
        self.text(65, 52, title, 46, NAVY, bold=True)
        self.text(65, 118, subtitle, 25, MUTED)
        self.text(65, height - 48, "AMS v6  /  source-grounded design baseline  /  08 DEC 2026  /  INTERNAL", 20, MUTED)

    def text(self, x, y, text, size=26, color=NAVY, bold=False, center=False):
        font = ImageFont.truetype(str(FONTS / ("DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf")), size)
        anchor = "mt" if center else "lt"
        self.draw.text((x, y), text, font=font, fill=color, anchor=anchor)
        self.svg.append(f'<text x="{x}" y="{y + size}" fill="{color}" font-family="DejaVu Sans,sans-serif" font-size="{size}" font-weight="{700 if bold else 400}" text-anchor="{"middle" if center else "start"}">{escape(text)}</text>')

    def rect(self, x, y, w, h, fill=LIGHT, stroke=BORDER, radius=18):
        self.draw.rounded_rectangle((x, y, x + w, y + h), radius=radius, fill=fill, outline=stroke, width=2)
        self.svg.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{radius}" fill="{fill}" stroke="{stroke}" stroke-width="2"/>')

    def box(self, x, y, w, h, title, lines=(), accent=BLUE):
        self.rect(x, y, w, h)
        self.rect(x, y, 7, h, accent, accent, 3)
        def fitted(text, size, bold=False):
            font = ImageFont.truetype(str(FONTS / ("DejaVuSans-Bold.ttf" if bold else "DejaVuSans.ttf")), size)
            return max(16, min(size, int(size * (w - 46) / max(font.getlength(text), 1))))
        self.text(x + 23, y + 21, title, fitted(title, 28, True), accent, True)
        for i, line in enumerate(lines):
            self.text(x + 23, y + 65 + i * 34, line, fitted(line, 23), NAVY)

    def arrow(self, points, color=MUTED, label=None, label_at=None):
        self.draw.line(points, fill=color, width=4, joint="curve")
        self.svg.append('<polyline points="' + " ".join(f"{x},{y}" for x, y in points) + f'" fill="none" stroke="{color}" stroke-width="4"/>')
        x, y = points[-1]
        px, py = points[-2]
        if abs(x - px) >= abs(y - py):
            direction = 1 if x > px else -1
            head = [(x, y), (x - 14 * direction, y - 9), (x - 14 * direction, y + 9)]
        else:
            direction = 1 if y > py else -1
            head = [(x, y), (x - 9, y - 14 * direction), (x + 9, y - 14 * direction)]
        self.draw.polygon(head, fill=color)
        self.svg.append('<polygon points="' + " ".join(f"{a},{b}" for a, b in head) + f'" fill="{color}"/>')
        if label and label_at:
            self.text(*label_at, label, 21, color)

    def save(self, directory: Path, name: str):
        directory.mkdir(parents=True, exist_ok=True)
        self.image.save(directory / f"{name}.png", optimize=True)
        (directory / f"{name}.svg").write_text("\n".join(self.svg + ["</svg>"]), encoding="utf-8")


def build_diagrams(directory: Path):
    c = Canvas("System context and execution boundaries", "Server-rendered modular monolith; deployed host configuration still requires verification.")
    c.box(65, 225, 330, 150, "Staff browser", ["Forms / tables / print", "Same-origin session + CSRF"])
    c.box(65, 455, 330, 150, "QR recipient", ["Bearer / signed link", "Selected public read access"], TEAL)
    c.box(520, 300, 430, 230, "Flask application", ["Hooks + route/local policy", "Domain services + projections", "SQLAlchemy + sqlite3", "No Node runtime build"])
    c.box(1130, 225, 390, 150, "Runtime storage", ["SQLite DB + active sidecars", "Actual uploads + stable key"], TEAL)
    c.box(1130, 455, 390, 150, "Recovery / outbound", ["Validated backup artifacts", "Optional SMTP + encryption"], AMBER)
    c.box(520, 655, 430, 132, "Explicit maintenance", ["Outside WSGI; CLI currently", "blocked by AUD-001"], AMBER)
    c.arrow([(395, 300), (460, 300), (460, 355), (520, 355)])
    c.arrow([(395, 530), (460, 530), (460, 475), (520, 475)], TEAL)
    c.arrow([(950, 355), (1030, 355), (1030, 300), (1130, 300)], TEAL)
    c.arrow([(950, 475), (1030, 475), (1030, 530), (1130, 530)], AMBER)
    c.arrow([(735, 655), (735, 530)], AMBER)
    c.save(directory, "system-context")

    c = Canvas("A business event has different effects", "Related source, stock, obligation and money rows must not be counted as separate cash events.")
    c.box(70, 350, 310, 155, "Source document", ["GRN / booking / sale", "Return / adjustment"])
    c.box(555, 195, 430, 145, "Stock + cost", ["Active IN / OUT movement", "FIFO / recorded allocations"], TEAL)
    c.box(555, 415, 430, 145, "Party obligation", ["Client / supplier / driver", "Advance, debt or credit"])
    c.box(555, 635, 430, 140, "Actual settlement", ["Receipt / payment / refund", "Canonical money leg"], AMBER)
    c.box(1175, 365, 345, 190, "Read-only reports", ["Source-aware register", "Ledgers / stock / P&L", "No additive duplicates"], TEAL)
    c.arrow([(380, 390), (465, 390), (465, 267), (555, 267)])
    c.arrow([(380, 430), (500, 430), (500, 487), (555, 487)])
    c.arrow([(770, 560), (770, 635)], AMBER)
    for yy in (267, 487, 705):
        c.arrow([(985, yy), (1080, yy), (1080, 460), (1175, 460)], TEAL)
    c.text(72, 745, "GRN does not pay.", 27, NAVY, True)
    c.text(72, 782, "Booking is not earned revenue.", 21, MUTED)
    c.save(directory, "business-events")

    c = Canvas("Tasker workflow stays separate from Sales", "Stage completion and opening a sale are tracking actions, not posted inventory or money.")
    labels = [("NEW", "Created by admin"), ("NOTED", "Request acknowledged"), ("LOADED", "Goods prepared"), ("DISPATCHED", "Delivery underway"), ("DELIVERED", "Operational completion")]
    for i, (title, subtitle) in enumerate(labels):
        x = 55 + i * 305
        c.box(x, 270, 275, 155, title, [subtitle], TEAL if i == 4 else BLUE)
        if i < 4:
            c.arrow([(x + 275, 347), (x + 305, 347)])
    c.box(90, 570, 615, 160, "Administrative lifecycle", ["Cancel / reopen to saved previous stage", "Deadline resets / cleanup / deletion evidence"], AMBER)
    c.box(855, 570, 650, 160, "Delivered + Sales permission", ["Open in Sale -> prefilled existing sale screen", "Only actual Sale Save posts trading effects"], TEAL)
    c.arrow([(1410, 425), (1410, 570)], TEAL)
    c.text(100, 470, "Forward stages: signed-in user, valid next transition only. Two manual deadlines drive alarms.", 25, MUTED)
    c.save(directory, "tasker-states")

    c = Canvas("Controlled posting and failure boundary", "Representative sequence; individual legacy handlers and transaction boundaries differ.")
    xs = [195, 590, 1000, 1405]
    titles = ["Staff browser", "Hooks + guards", "Domain service", "SQLite"]
    for x, title in zip(xs, titles):
        c.box(x - 145, 205, 290, 90, title)
        c.draw.line([(x, 300), (x, 770)], fill=BORDER, width=3)
        c.svg.append(f'<line x1="{x}" y1="300" x2="{x}" y2="770" stroke="{BORDER}" stroke-width="3" stroke-dasharray="8 6"/>')
    events = [(0, 1, 360, "Session + CSRF + input"), (1, 2, 435, "Permission / local policy"), (2, 3, 510, "Write boundary; validate source/stock"), (2, 3, 595, "Save source + linked effects"), (3, 2, 680, "Commit OR rollback"), (2, 0, 755, "Safe result + saved reference / error")]
    for a, b, y, label in events:
        c.arrow([(xs[a], y), (xs[b], y)], TEAL if y >= 680 else BLUE)
        c.text(min(xs[a], xs[b]) + 12, y - 34, label, 22, NAVY)
    c.save(directory, "sales-sequence")

    c = Canvas("Selected physical data relationships", "Arrows show referenced parent -> child; legacy client/name associations are not all declared FKs.")
    boxes = {
        "supplier": (60, 210, 275, 105, "Supplier"),
        "grn": (430, 210, 275, 105, "GRN"),
        "lot": (800, 210, 300, 105, "GRN item / lot"),
        "allocation": (1205, 210, 335, 105, "GRN allocation"),
        "sale": (60, 445, 275, 105, "Direct sale"),
        "saleitem": (430, 445, 275, 105, "Sale item"),
        "ballocation": (800, 445, 300, 105, "Booking allocation"),
        "bookingitem": (1205, 445, 335, 105, "Booking item"),
        "booking": (1205, 680, 335, 105, "Booking"),
    }
    for x, y, w, h, title in boxes.values():
        c.box(x, y, w, h, title, accent=TEAL if "allocation" in title.lower() else BLUE)
    c.arrow([(335, 262), (430, 262)])
    c.arrow([(705, 262), (800, 262)])
    c.arrow([(1100, 262), (1205, 262)])
    c.arrow([(335, 497), (430, 497)])
    c.arrow([(705, 497), (800, 497)], TEAL)
    c.arrow([(1205, 497), (1100, 497)], TEAL)
    c.arrow([(1372, 680), (1372, 550)])
    c.arrow([(567, 445), (567, 370), (1372, 370), (1372, 315)], TEAL)
    c.text(75, 655, "98 ORM tables / 1,327 columns", 30, NAVY, True)
    c.text(75, 705, "Full constraints and columns: entities.csv + data-dictionary.csv", 23, MUTED)
    c.text(75, 745, "Diagram is intentionally selected, not a complete ER model.", 23, MUTED)
    c.save(directory, "core-data")

    c = Canvas("Risk-based delivery lifecycle", "Every change carries requirements, validation and recoverability evidence appropriate to its risk.")
    cards = [
        (65, 230, "01  Discover", ["PRD / charter / business rules", "Named owners + constraints"]),
        (570, 230, "02  Specify + design", ["SRS / HLD / LLD / threat model", "Testable acceptance + impact"]),
        (1075, 230, "03  Implement + verify", ["Reviewed change + regressions", "Source / stock / money invariants"]),
        (1075, 550, "04  Validate + release", ["Finance UAT + go/no-go", "Backup / rollback / staging"]),
        (570, 550, "05  Operate + maintain", ["Monitoring / support / recovery", "Incidents / retention / drills"]),
        (65, 550, "06  Learn + improve", ["Root cause / risk / ADR update", "Refresh tests + documentation"]),
    ]
    for x, y, title, lines in cards:
        c.box(x, y, 455, 170, title, lines, TEAL if title.startswith(("04", "05")) else BLUE)
    c.arrow([(520, 315), (570, 315)])
    c.arrow([(1025, 315), (1075, 315)])
    c.arrow([(1302, 400), (1302, 550)], TEAL)
    c.arrow([(1075, 635), (1025, 635)], TEAL)
    c.arrow([(570, 635), (520, 635)], TEAL)
    c.arrow([(292, 550), (292, 400)], AMBER)
    c.text(85, 770, "Gates are proposed governance; no team approval, service SLA or production go-live is implied.", 24, MUTED)
    c.save(directory, "sdlc-flow")


if __name__ == "__main__":
    build_diagrams(Path(__file__).resolve().parents[1] / "docs" / "diagrams")

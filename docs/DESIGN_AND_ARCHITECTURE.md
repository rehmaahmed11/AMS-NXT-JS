# Design & System Architecture

## 1. Architectural Overview
- **Pattern:** Next.js 14 App Router with Server Components for data fetching and Server Actions (`actions.ts`) for mutations.
- **Database:** SQLite (`prisma/ams.db`) managed via Prisma ORM (`prisma/schema.prisma`).
- **Authentication:** Session-based auth with `bcryptjs` password hashing; first-run `/setup` flow creates the `ROOT` administrator.

---

## 2. Core Accounting & Inventory Engine

### FIFO Cost Layers
Every receipt (GRN, customer return, inventory adjustment, cement conversion) creates a **cost layer** with:
- `quantity` (integer micro-units, 6 decimal places)
- `unit` (Bags, KG, Tons, Pieces — never summed across dimensions)
- `landedUnitCost` (integer paisa)

Every issue consumes layers **oldest-first (FIFO)**.
- **Cement Conversion (Bags ↔ KG):** When a layer's unit differs from the issue unit, the engine consumes a proportional slice of the layer and costs it from the layer's total value, conserving cost without rounding drift.
- **Shortfalls:** If stock is insufficient, the engine reports a shortfall and never silently invents a zero cost. P&L explicitly discloses any line issued without a recorded cost.

### Voiding & Corrections
- Corrections **never delete** posted financial or inventory records.
- Voiding preserves identity and reverses effects **exactly once**.

---

## 3. UI/UX & Design Research Standards
- **Layout:** Clean, high-contrast operational ERP layout built with Tailwind CSS.
- **Bilingual Support:** Printable bills and public QR documents support both **English** and **Urdu**.
- **QR Public Disclosure:** Public QR links expose live bill details and live client ledgers without requiring login, strictly scoped by token/ID.

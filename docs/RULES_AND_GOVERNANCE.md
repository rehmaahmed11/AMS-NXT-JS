# Engineering Rules & Governance (AMS v6 — Next.js)

> **Mandatory Pre-Work Checklist:** Before any feature, bugfix, or refactor is started or merged, all contributors and agents must read and adhere to these rules.

---

## 1. Core Domain & Accounting Invariants (Non-Negotiable)

Breaking any of these 10 rules is a critical bug:

1. **A GRN receives goods; it never pays anyone.** Supplier money leaves exclusively from Accounts.
2. **Supplier credit = quantity × supplier rate + the charges the supplier billed.** It is not automatically the inventory cost.
3. **Capitalised charges enter stock cost; expensed charges hit P&L once at receipt.** Paying the supplier later is not a second expense.
4. **Creating a booking is not revenue.** The advance is cash and a liability; stock does not move.
5. **Services are billed and booked but are never stock.** They are never received, counted, or converted.
6. **A return is not a cash refund.** Return credit, actual refund, and waive-off are three different effects and are recorded separately.
7. **Tasker, a kept promise, and a follow-up note post nothing.** They are tracking, not accounting.
8. **Units are never summed together.** Bags, KG, tons, and pieces stay separate dimensions.
9. **A QR client ledger is a live disclosure** to anyone holding the link.
10. **Corrections preserve identity and reverse effects exactly once.** Void, don't delete.

### Precision & Arithmetic
- **Money:** Stored as integer **paisa**; parsing and rounding are half-up to 2 decimals at the edge.
- **Quantities:** Stored as integer **micro-units** (6 decimals).
- **Arithmetic:** All calculations use integer / `BigInt` — never floating-point arithmetic for totals or ledgers.

---

## 2. Research & Compatibility Mandates (Always On)

Before implementing any change:
- **PRD Research:** Verify how the feature maps to the Product Requirements Document (`docs/PRD_AND_RESEARCH.md`) and whether it introduces new edge cases.
- **Compatibility Research:** Check Next.js 14 App Router, React 18, Prisma 5 + SQLite, and Tailwind CSS compatibility. Ensure no breaking schema migrations without a documented migration/backup plan.
- **Design Research:** Follow the established UI/UX patterns, responsive layouts, bilingual (English + Urdu) print support, and accessibility standards (`docs/DESIGN_AND_ARCHITECTURE.md`).

---

## 3. Agile & SDLC Merge Gate

We operate on **Agile methodology** with strict **SDLC** applied to every branch and merge:
1. **Plan & Spec:** Reference the sprint task / PRD section.
2. **Implement:** Write clean, typed TypeScript with Server Actions / App Router conventions.
3. **Test & Verify:** Run typecheck (`npx tsc --noEmit`), build (`npm run build`), and accounting invariant checks.
4. **Audit & Document:** Update `CHANGELOG.md`, `docs/`, and complete the SDLC Audit Checklist (`docs/SDLC_AND_TESTING_AUDIT.md`) before merging.

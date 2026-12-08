# SDLC, Testing & Audit Documentation

## 1. Agile Development Lifecycle (Per Merge)
Every branch and pull request follows this 5-phase Agile SDLC:

1. **Phase 1 — Discovery & PRD Alignment:** Confirm requirements against `docs/PRD_AND_RESEARCH.md` and `docs/RULES_AND_GOVERNANCE.md`.
2. **Phase 2 — Design & Compatibility Check:** Verify schema, UI/UX, and Next.js/Prisma compatibility (`docs/DESIGN_AND_ARCHITECTURE.md`).
3. **Phase 3 — Implementation:** Build modular, type-safe code using integer/BigInt arithmetic for money and quantities.
4. **Phase 4 — Testing & Verification:** Execute all build, typecheck, and domain invariant checks.
5. **Phase 5 — Audit & Release:** Update `CHANGELOG.md`, complete the Merge Audit Checklist below, and merge.

---

## 2. Testing Strategy
- **Type Safety:** `npx tsc --noEmit`
- **Production Build:** `npm run build`
- **Database Integrity:** `npx prisma db push` (verify schema sync) and `npx tsx prisma/seed.ts` (verify seed data).
- **Accounting Invariant Verification:**
  - Verify GRN does not create cash outflow.
  - Verify Booking advance creates liability, not revenue or stock movement.
  - Verify Voiding reverses ledger & stock effects exactly once.
  - Verify no floating-point arithmetic is used in financial totals.

---

## 3. Merge Audit Checklist (Copy into PR Description)

- [ ] **Rules & Invariants:** All 10 core AMS v6 rules respected.
- [ ] **PRD & Compatibility:** Checked against `docs/PRD_AND_RESEARCH.md`.
- [ ] **Typecheck & Build:** `tsc --noEmit` and `npm run build` pass.
- [ ] **Documentation:** `docs/` and `CHANGELOG.md` updated for any new feature, schema change, or bugfix.
- [ ] **Backup / Migration Safety:** SQLite migration/backup impact reviewed.

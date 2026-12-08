# Product Requirements Document (PRD) & Compatibility Research

## 1. Product Overview
**AMS v6 (Fazal Building Materials)** is a single-store building-materials trading ERP built with **Next.js 14 (App Router)**, **React 18**, **Prisma 5**, **SQLite**, and **Tailwind CSS**. It is designed to run locally on one machine with zero external cloud dependencies.

---

## 2. Functional Modules & Requirements

| Phase / Module | Sub-Sections | Key Requirements |
|---|---|---|
| **Overview** | Dashboard | Cash, receivables, payables, stock summary, payment promises, Tasker board |
| **Directories** | Clients, Suppliers, Materials & Services, Delivery Persons | Client full ledger, categories, unit definitions, driver profiles |
| **Purchases** | GRN Receiving, Purchase Payables, Supplier Payments | Landed vs. expensed charge split, FIFO cost layer creation |
| **Sales** | Register, New Sale (5 categories), Bill Detail, Returns, Deliveries | Driver rent, return credit vs. refund vs. waive-off |
| **Bookings** | Advance Bookings, Delivery Progress | Advances as liability, per-material delivery tracking, revenue recognition |
| **Money** | Accounts, Account Ledger, Transfers, Receipts & Payments, Cash Flow, Loans, Daily Close | Double-entry/ledger consistency, daily close reconciliation |
| **Inventory** | Stock Summary, Movement Ledger, Adjustments, Cement Conversion | Bag ↔ KG proportional cost-layer conversion, shortfall disclosure |
| **Collections** | Receivables Ageing, Payment Promises, Private Follow-up | Ageing buckets, non-accounting promise/follow-up tracking |
| **Tasker** | Workflow Board | `NEW → NOTED → LOADED → DISPATCHED → DELIVERED` |
| **Reports** | P&L, Party Ledgers, Unified Register, Transaction Explorer | Cost-basis disclosure (shortfall lines), auditability |
| **Documents** | Printable Bills, QR Public Links | English + Urdu printable bills, QR public bill & live client ledger |
| **Admin** | Users & Permissions, Company Settings, Lookup Lists, Data Lab, Audit & Backups | Role-based access (`ROOT`, `USER`), SQLite snapshot backups |

---

## 3. Compatibility & Enhancement Research (Always On)

### Current Stack Compatibility
- **Runtime:** Node.js 20+
- **Framework:** Next.js `14.2.18` (App Router, Server Actions)
- **ORM / DB:** Prisma `^5.22.0` + SQLite (`prisma/ams.db`)
- **UI:** React `18.3.1`, Tailwind CSS `3.4.15`
- **Auth & Utilities:** `bcryptjs`, `qrcode`

### Research & Enhancement Backlog
1. **Security Patching:** Track Next.js 14.2.x security advisories and plan tested minor/patch upgrades.
2. **Offline / Local-First Resilience:** Ensure Prisma engine binaries are cached or vendored for air-gapped/sandboxed environments.
3. **Automated Accounting Regression Suite:** Add automated tests verifying the 10 core accounting invariants on every PR.
4. **Print & RTL Polish:** Continuous improvement of Urdu RTL typography on thermal/A4 bill prints.

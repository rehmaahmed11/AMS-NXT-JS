# 08 · UX/UI design specification

**Type:** As-is interaction/information architecture plus clearly marked improvement criteria. No new application UI was implemented by this documentation task.

## 1. Experience model

The application is a dense, desktop-oriented trading workspace built with Jinja, locally bundled Bootstrap 5.3.0, Bootstrap Icons 1.10.0, Flatpickr 4.6.13, custom CSS and plain JavaScript. Navigation is permission-aware and user-configurable; most modules combine filter cards, KPI/summary cards, tables, action menus and modal/side-sheet forms.

Source: `templates/layout.html`, `static/theme.css`, `static/ui.css`, `static/ui.js`, `app/services/sidebar_nav.py`. Full template/block/form/script inventory: [templates.csv](appendices/templates.csv).

## 2. Information architecture and screen catalog

| Area / screen | Purpose and primary interaction | Principal template(s) |
|---|---|---|
| Login / no-access | Authenticate; explain missing permission without a redirect loop | `login.html`; no-access inline template in hooks |
| Dashboard | Stock by material, trading cash/other receipts, delivered due, undelivered value, net client outstanding and gross bills | `index.html` |
| Clients/suppliers/materials/services | Directory search/filter; add/edit/activate; controlled history actions | `clients.html`, `suppliers.html`, `materials.html`, `services.html` |
| Sales | Paginated/date-filtered transactions; New Sale side-sheet; drafts; lazy edit and bill actions | `direct_sales.html`, `_direct_sale_edit_modal.html` |
| Bookings | Order lines/discount/advance, edit preserving links, supply/cancel context | `bookings.html`, `_booking_edit_modal.html` |
| Receiving / GRN | Multi-step goods/charges/costing/obligation workflow and history | `grn_wizard.html`, `grn_costs_tab.html`, `grn.html` |
| Stock / Lost Ledger | Per-material movement/value and physical discrepancies/adjustments | `stock_summary.html`, `lost_ledger.html` |
| Cement conversion | Select linked bagged source/destination; quantity/weight preview; history/detail/reverse | `cement_conversion.html`, `cement_conversion_detail.html` |
| Dispatch/history | Yard movements, source bill and material/client tracking | `dispatching.html`, `tracking.html`, `daily_transactions.html` |
| Payments/unpaid | Receipts/refunds and outstanding bills with source context | `payments.html`, `pending_bills.html`, `unpaid_transactions.html` |
| Client ledger | Chronological financial blocks, material history, opening/credit/undelivered detail and QR | `client_ledger.html`, `financial_ledger.html` |
| Supplier/driver/party ledger | Obligations, settlement and print/export | `supplier_ledger.html`, `delivery_persons.html`, account/ledger templates |
| Decision Ledger | Category/unit buckets, client as-of balances and range movement | `decision_ledger.html` |
| Accounts | Dashboard, hierarchy-led account form, payments/transfers/expenses/receipts/loans | `accounts/*.html` |
| All Entries Register | Source/party/posting/projection role, exceptions, deleted audit, canonical money totals | `accounts/register.html` |
| Cash flow / daily close | Source-aware flows, master-data panel, physical counts, counter differences and locks | `cash_flow.html`, `daily_reconciliation*.html` |
| Profit & Loss | Filters, summary/explorer/details, cost-confidence warnings, Excel/PDF | `profit_reports.html`, `partials/profit_loss_results.html` |
| Bills/print/QR | Saved source document, Urdu terms choice, compact/duplicate print/PDF and public verification | `view_bill.html`, `_urdu_receipt_sheet.html`, `bill_verify.html`, public ledger templates |
| Notifications | Credit collection, risk/contact/reminder workflow | `notifications*.html` |
| Tasker | Pending/completed delivery cards, stage buttons, timers, plan/actual, admin cleanup and Open in Sale | `tasker.html` |
| Payment Promises | Pending/completed tracker, supplier/party balance picker and overdue alert | `payment_promises.html` |
| Client Follow Up | Private tabs, pending/completed notes, missed analysis, new-note target-tab selection, snooze/done blocker | `client_followup.html` |
| Import/Export / legacy migration / Data Lab | Distinct data-movement/review workflows with reports/progress/validation | `import_export_new.html`, `legacy_migration*.html`, `data_lab.html` |
| Settings/logs | Users/permissions/company/terms/theme/sidebar/daily backup; filtered activity and technical logs | `settings.html`, `sidebar_settings.html`, `daily_backup_settings.html`, `logs/*.html` |

Sidebar defaults/custom persisted placement come from the registry; not every screen is guaranteed to be at the same menu position. Root/tenant templates may remain in source while routes are disabled.

## 3. Design tokens (observed)

| Token | Dark / default | Light |
|---|---|---|
| `--surface-0` | `#0f172a` | `#f4f7fb` |
| `--surface-1` | `#1e293b` | `#ffffff` |
| `--text-primary` | `#f8fafc` | `#0f172a` |
| `--text-muted` | `#94a3b8` | `#475569` |
| `--accent` | `#fbbf24` | `#d97706` |
| UI v2 surface | `#161e33` | `#ffffff` |
| UI v2 success / warning / danger / info | `#10b981` / `#f59e0b` / `#f43f5e` / `#06b6d4` | Shared semantic variables with light overrides where defined |
| UI v2 radius / large radius | 10px / 16px | Same |
| UI v2 field height / small | 40px / 34px | Same |
| UI v2 page gutter | 24px | Responsive rules may adjust |

Legacy theme field heights are 38/32px before the later UI v2 overrides. CSS load order matters; v2 is opt-in via `.ui-v2`, not a claim that all templates were migrated.

Theme resolution: valid browser `localStorage.ams_theme` → valid server preference → system preference. `AMSTheme` applies `data-theme`/color scheme, updates controls and persists via `/api/ui/theme`. A database theme label such as old `dark_navy` is not automatically the same vocabulary as browser `light|dark`.

## 4. Interaction contracts

### Forms and saves

- Enter line identity through a validated master picker; typed text alone must not silently select a different item.
- Show recomputed totals, discount allocation, selected payment account and posting date before final save.
- Distinguish Save, Hold Draft, Resume, Void, Delete, Suspend, Cancel and Reverse in labels and confirmation.
- Shared submit protection must preserve the clicked action button's value; disabling it too early previously dropped Cash Flow actions.
- Failed/contended sale saves should preserve entered data/draft rather than forcing re-entry.
- A redirect or disappearing modal is not sufficient success feedback; show the saved reference/result.

### Lazy modals / side sheets

`static/lazy_modal_loader.js` and page-specific fragments reduce heavy list renders. Edit/view fragments use no-store cache policy. UI v2 exposes `AMSUI.openSheet/closeSheet` and data attributes; backdrop/Escape close ordinary sheets. Confirm focus restoration and dirty-form behavior during UAT — formal focus accessibility was not validated here.

### Tables and reports

- Chronological ordering occurs before pagination; opening rows precede transaction blocks.
- Keep filters on page navigation/export/action return links.
- Show currency and quantity units, signed balance meaning and “as of” date.
- Keep supporting/projection rows visible without counting them as additional money.
- Empty states must distinguish “no results for filters” from “database is unexpectedly empty.”
- P&L cost confidence is content, not decoration: never visually bury unresolved/estimated warnings.

### Import progress

The full-DB dialog owns submission; the shared generic form handler must not send a duplicate request. Show real upload bytes/speed separately from server verification. Never invent a percent ticker or auto-close at a fixed timeout. A completed upload is not a successful import. Current jsdom regression checks cover the relevant DOM behavior, not a real network/browser.

## 5. Alarms and independent boards

- Tasker displays stage and note/delivery deadline state; admin reset is explicit and audited.
- Plan-versus-actual timing divides the administrator's window into derived intermediate stages; it does not alter financial posting dates.
- Payment Promises alarms are tracker reminders, never evidence a payment failed or posted.
- Private follow-up overdue state uses a full-screen blocking dialog and looping siren until snoozed/done; missed-client flag is independent.
- Shared siren ownership prevents one board stopping another board's active audio request.

**Accessibility/operational concern:** browser gesture/autoplay policy, muted devices, background tabs and app closure can prevent audio. A blocking visual/audio workflow requires keyboard/focus/screen-reader review and a non-audio operational fallback. No OS notification/push guarantee exists.

## 6. Document and public-link UX

English and Urdu output are distinct language/layout paths with browser and generated-PDF fallback. Urdu uses bundled Jameel Noori shaping/mapped glyph support. Inline PDFs are used for precise Urdu printing; explicit browser mode remains available when dependencies fail. Test single/duplicate sheets, cut lines, terms overflow, font embedding, digits/RTL and physical printer margins.

Client QR reprint should preserve a working current token. Explicit rotation/revocation changes recipient access; an undisplayable token after key change may be replaced automatically on staff dialog open. Public client ledger is standalone, no-store and free of app controls. Sharing permission must be explained before giving a QR to a customer.

## 7. Required states for every new screen (proposed)

Normal; empty; filtered-empty; loading; save-in-progress; success with reference; validation error; permission denied; read-only; stale/revision conflict; contention/retry-safe; unexpected error with reference; expired session/CSRF; upload too large; optional dependency unavailable; printed/exported output. Add destructive confirmation and restoration/undo explanation where applicable.

## 8. Design acceptance backlog

No complete browser/device, visual-regression, contrast, keyboard or WCAG assessment was performed. Proposed acceptance matrix: current Chromium/Firefox, intended Windows print path, one Android QR browser, 1366px desktop and narrow viewport; keyboard-only all key forms; 200% zoom; both themes; Urdu/English fonts; offline asset behavior; audible/visual alarms and overlapping modals. Obtain user approval before claiming accessibility or device support.

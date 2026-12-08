"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

type NavItem = { href: string; label: string; perm?: string };
type NavGroup = { key: string; label: string; items: NavItem[] };

export const NAV: NavGroup[] = [
  {
    key: "home",
    label: "Overview",
    items: [{ href: "/", label: "Dashboard" }],
  },
  {
    key: "directories",
    label: "Directories",
    items: [
      { href: "/clients", label: "Clients" },
      { href: "/suppliers", label: "Suppliers" },
      { href: "/materials", label: "Materials & Services" },
      { href: "/delivery-persons", label: "Delivery People" },
    ],
  },
  {
    key: "purchase",
    label: "Purchases",
    items: [
      { href: "/grn", label: "GRN / Receiving" },
      { href: "/grn/payables", label: "Purchase Payables" },
    ],
  },
  {
    key: "sales",
    label: "Sales",
    items: [
      { href: "/sales", label: "Sales Register" },
      { href: "/sales/new", label: "New Sale" },
      { href: "/bookings", label: "Bookings" },
      { href: "/returns", label: "Returns" },
      { href: "/deliveries", label: "Deliveries & Rent" },
      { href: "/bills", label: "Bills & Print" },
    ],
  },
  {
    key: "money",
    label: "Money",
    items: [
      { href: "/accounts", label: "Accounts" },
      { href: "/accounts/payments", label: "Receipts & Payments" },
      { href: "/accounts/cashflow", label: "Cash Flow" },
      { href: "/accounts/daily-close", label: "Daily Close" },
      { href: "/accounts/loans", label: "Loans" },
      { href: "/accounts/transfers", label: "Transfers" },
    ],
  },
  {
    key: "stock",
    label: "Inventory",
    items: [
      { href: "/stock", label: "Stock Summary" },
      { href: "/stock/movements", label: "Movement Ledger" },
      { href: "/stock/adjustments", label: "Adjustments" },
      { href: "/stock/conversion", label: "Cement Conversion" },
    ],
  },
  {
    key: "collections",
    label: "Collections",
    items: [
      { href: "/collections/receivables", label: "Receivables" },
      { href: "/collections/promises", label: "Payment Promises" },
      { href: "/collections/followup", label: "Client Follow Up" },
      { href: "/tasker", label: "Tasker Board" },
    ],
  },
  {
    key: "reports",
    label: "Reports",
    items: [
      { href: "/reports/pnl", label: "Profit & Loss" },
      { href: "/reports/ledgers", label: "Party Ledgers" },
      { href: "/reports/register", label: "Unified Register" },
      { href: "/reports/explorer", label: "Transaction Explorer" },
    ],
  },
  {
    key: "admin",
    label: "Administration",
    items: [
      { href: "/admin/users", label: "Users & Permissions" },
      { href: "/admin/settings", label: "Company Settings" },
      { href: "/admin/masters", label: "Lists & Categories" },
      { href: "/admin/data", label: "Data Lab" },
      { href: "/admin/governance", label: "Audit & Backups" },
    ],
  },
];

export default function Shell({
  children,
  user,
  company,
}: {
  children: React.ReactNode;
  user: { username: string; fullName: string; role: string; isReadOnly: boolean };
  company: string;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");

  return (
    <div className="flex min-h-screen">
      {/* sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-60 shrink-0 overflow-y-auto border-r border-[#e5e2db] bg-white transition-transform lg:static lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center gap-2.5 border-b border-[#e5e2db] px-4 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#bf4726] text-sm font-black text-white">
            FB
          </div>
          <div className="min-w-0">
            <div className="truncate text-[13px] font-bold leading-tight">{company}</div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[#8a857d]">
              AMS v6
            </div>
          </div>
        </div>

        <nav className="p-2 pb-24">
          {NAV.map((g) => (
            <div key={g.key} className="mb-3">
              <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#a8a29a]">
                {g.label}
              </div>
              {g.items.map((it) => (
                <Link
                  key={it.href}
                  href={it.href}
                  onClick={() => setOpen(false)}
                  className={`block rounded-md px-2.5 py-1.5 text-[13px] font-medium transition ${
                    isActive(it.href)
                      ? "bg-[#fbe4da] text-[#8f3620]"
                      : "text-[#4a453f] hover:bg-[#f4f2ee]"
                  }`}
                >
                  {it.label}
                </Link>
              ))}
            </div>
          ))}
        </nav>
      </aside>

      {open ? (
        <div className="fixed inset-0 z-30 bg-black/30 lg:hidden" onClick={() => setOpen(false)} />
      ) : null}

      {/* main */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-[#e5e2db] bg-white/95 px-4 py-2.5 backdrop-blur">
          <button
            className="btn-ghost btn-sm lg:hidden"
            onClick={() => setOpen((v) => !v)}
            aria-label="Menu"
          >
            ☰
          </button>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-semibold text-[#1c1a17]">
              {titleFor(pathname)}
            </div>
          </div>
          {user.isReadOnly ? (
            <span className="badge-amber">Read-only</span>
          ) : null}
          <div className="hidden text-right sm:block">
            <div className="text-[12px] font-semibold leading-tight">{user.fullName}</div>
            <div className="text-[10px] uppercase tracking-wider text-[#8a857d]">{user.role}</div>
          </div>
          <form action="/api/logout" method="post">
            <button className="btn-ghost btn-sm" type="submit">
              Sign out
            </button>
          </form>
        </header>
        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}

function titleFor(path: string): string {
  for (const g of NAV)
    for (const it of g.items) {
      if (it.href === "/" ? path === "/" : path === it.href || path.startsWith(it.href + "/"))
        return it.label;
    }
  return "AMS v6";
}

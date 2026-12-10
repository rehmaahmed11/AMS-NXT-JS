"use client";

import Link from "next/link";
import CsrfInput from "@/components/CsrfInput";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  ArrowDownToLine, ArrowLeftRight, ArrowUpRight, BarChart3, BookOpen,
  Boxes, Building2, CalendarClock, CheckSquare, ChevronLeft, ChevronRight,
  CircleDollarSign, ClipboardList, Command, ContactRound, FileText,
  LayoutDashboard, LogOut, Menu, MoreHorizontal, Package, Plus, Search,
  Settings2, ShieldCheck, ShoppingCart, Truck, Wallet, X,
  type LucideIcon,
} from "lucide-react";

type NavItem = { href: string; label: string; perm?: string; icon: LucideIcon; description?: string };
type NavGroup = { key: string; label: string; items: NavItem[] };

export const NAV: NavGroup[] = [
  { key: "home", label: "Workspace", items: [{ href: "/", label: "Dashboard", icon: LayoutDashboard }] },
  {
    key: "directories", label: "Directories",
    items: [
      { href: "/clients", label: "Clients", icon: ContactRound },
      { href: "/suppliers", label: "Suppliers", icon: Building2 },
      { href: "/materials", label: "Materials & Services", icon: Package },
      { href: "/delivery-persons", label: "Delivery People", icon: Truck },
    ],
  },
  {
    key: "purchase", label: "Purchasing",
    items: [
      { href: "/grn", label: "GRN / Receiving", icon: ArrowDownToLine },
      { href: "/grn/payables", label: "Purchase Payables", icon: Wallet },
    ],
  },
  {
    key: "sales", label: "Sales",
    items: [
      { href: "/sales", label: "Sales Register", icon: ShoppingCart },
      { href: "/sales/new", label: "New Sale", icon: Plus },
      { href: "/bookings", label: "Bookings", icon: CalendarClock },
      { href: "/returns", label: "Returns", icon: ArrowLeftRight },
      { href: "/deliveries", label: "Deliveries & Rent", icon: Truck },
      { href: "/bills", label: "Bills & Print", icon: FileText },
    ],
  },
  {
    key: "money", label: "Finance",
    items: [
      { href: "/accounts", label: "Accounts", icon: Wallet },
      { href: "/accounts/payments", label: "Receipts & Payments", icon: CircleDollarSign },
      { href: "/accounts/cashflow", label: "Cash Flow", icon: BarChart3 },
      { href: "/accounts/daily-close", label: "Daily Close", icon: ClipboardList },
      { href: "/accounts/loans", label: "Loans", icon: BookOpen },
      { href: "/accounts/transfers", label: "Transfers", icon: ArrowLeftRight },
    ],
  },
  {
    key: "stock", label: "Inventory",
    items: [
      { href: "/stock", label: "Stock Summary", icon: Boxes },
      { href: "/stock/movements", label: "Movement Ledger", icon: ClipboardList },
      { href: "/stock/adjustments", label: "Adjustments", icon: Settings2 },
      { href: "/stock/conversion", label: "Cement Conversion", icon: ArrowLeftRight },
    ],
  },
  {
    key: "collections", label: "Collections",
    items: [
      { href: "/collections/receivables", label: "Receivables", icon: CircleDollarSign },
      { href: "/collections/promises", label: "Payment Promises", icon: CalendarClock },
      { href: "/collections/followup", label: "Client Follow Up", icon: ContactRound },
      { href: "/tasker", label: "Tasker Board", icon: CheckSquare },
    ],
  },
  {
    key: "reports", label: "Reports",
    items: [
      { href: "/reports/pnl", label: "Profit & Loss", icon: BarChart3 },
      { href: "/reports/ledgers", label: "Party Ledgers", icon: BookOpen },
      { href: "/reports/register", label: "Unified Register", icon: ClipboardList },
      { href: "/reports/explorer", label: "Transaction Explorer", icon: Search },
    ],
  },
  {
    key: "admin", label: "Administration",
    items: [
      { href: "/admin/users", label: "Users & Permissions", icon: ShieldCheck },
      { href: "/admin/settings", label: "Company Settings", icon: Settings2 },
      { href: "/admin/masters", label: "Lists & Categories", icon: ClipboardList },
      { href: "/admin/data", label: "Data Lab", icon: Boxes },
      { href: "/admin/governance", label: "Audit & Backups", icon: ShieldCheck },
    ],
  },
];

const allItems = NAV.flatMap((group) => group.items);

function BrandMark({ small = false }: { small?: boolean }) {
  return (
    <span className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-[10px] bg-[#d9b777] font-bold text-[#18231f] ${small ? "h-8 w-8 text-[11px]" : "h-9 w-9 text-[12px]"}`}>
      <span className="absolute -right-2 -top-2 h-6 w-6 rotate-45 border border-[#18231f]/15" />
      AMS
    </span>
  );
}

function initials(name: string) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "FB";
}

export default function Shell({
  children, user, company,
}: {
  children: React.ReactNode;
  user: { username: string; fullName: string; role: string; isReadOnly: boolean };
  company: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [userOpen, setUserOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setCollapsed(window.localStorage.getItem("ams-nav-collapsed") === "1");
  }, []);

  useEffect(() => {
    setOpen(false);
    setUserOpen(false);
  }, [pathname]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((value) => !value);
      }
      if (e.key === "Escape") {
        setCommandOpen(false);
        setOpen(false);
        setUserOpen(false);
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (commandOpen) {
      setQuery("");
      window.setTimeout(() => searchRef.current?.focus(), 20);
    }
  }, [commandOpen]);

  useEffect(() => {
    document.body.style.overflow = open || commandOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open, commandOpen]);

  function toggleCollapsed() {
    const next = !collapsed;
    setCollapsed(next);
    window.localStorage.setItem("ams-nav-collapsed", next ? "1" : "0");
  }

  const isActive = (href: string) => href === "/"
    ? pathname === "/"
    : pathname === href || pathname.startsWith(href + "/");
  const results = allItems.filter((item) => `${item.label} ${item.description ?? ""}`.toLowerCase().includes(query.toLowerCase())).slice(0, 9);

  return (
    <div className="flex min-h-screen bg-[var(--canvas)]">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold">
        Skip to content
      </a>

      {open ? <button className="fixed inset-0 z-40 bg-[#0b1512]/50 backdrop-blur-[2px] lg:hidden" aria-label="Close navigation" onClick={() => setOpen(false)} /> : null}

      <aside className={`fixed inset-y-0 left-0 z-50 flex shrink-0 flex-col bg-[var(--sidebar)] text-[#d5dfda] transition-[width,transform] duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 ${collapsed ? "lg:w-[76px]" : "lg:w-[264px]"} w-[276px] ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className={`flex h-16 shrink-0 items-center gap-3 border-b border-white/[.07] ${collapsed ? "lg:justify-center lg:px-2" : "px-4"}`}>
          <BrandMark />
          <div className={`min-w-0 ${collapsed ? "lg:hidden" : ""}`}>
            <div className="truncate text-[13px] font-semibold text-white">{company}</div>
            <div className="mt-0.5 text-[10px] font-medium uppercase tracking-[.14em] text-[#7f958c]">Operations suite</div>
          </div>
          <button className="ml-auto rounded-md p-1.5 text-[#8fa39a] hover:bg-white/10 hover:text-white lg:hidden" onClick={() => setOpen(false)} aria-label="Close navigation"><X size={18} /></button>
        </div>

        <nav aria-label="Main navigation" className="nav-scroll flex-1 overflow-y-auto px-3 pb-5 pt-4">
          {NAV.map((group) => (
            <div key={group.key} className="mb-4 last:mb-0">
              <div className={`mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[.12em] text-[#71877e] ${collapsed ? "lg:hidden" : ""}`}>{group.label}</div>
              {collapsed ? <div className="mx-auto mb-2 hidden w-5 border-t border-white/[.08] lg:block" /> : null}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      title={collapsed ? item.label : undefined}
                      aria-current={active ? "page" : undefined}
                      onClick={() => setOpen(false)}
                      className={`group relative flex min-h-[36px] items-center gap-2.5 rounded-lg px-2.5 text-[12.5px] font-medium transition-colors ${active ? "bg-[#25483d] text-white" : "text-[#a5b6ae] hover:bg-white/[.055] hover:text-white"} ${collapsed ? "lg:justify-center lg:px-0" : ""}`}
                    >
                      {active ? <span className="absolute -left-3 h-5 w-[3px] rounded-r-full bg-[#d9b777] lg:-left-3" /> : null}
                      <Icon size={17} strokeWidth={active ? 2 : 1.7} className={`shrink-0 ${active ? "text-[#e4c98f]" : "text-[#7f958c] group-hover:text-[#b8c8c0]"}`} />
                      <span className={collapsed ? "lg:hidden" : ""}>{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className={`shrink-0 border-t border-white/[.07] p-3 ${collapsed ? "lg:p-2" : ""}`}>
          <button onClick={toggleCollapsed} className={`hidden w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[12px] font-medium text-[#8fa39a] hover:bg-white/[.06] hover:text-white lg:flex ${collapsed ? "justify-center" : ""}`} aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}>
            {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
            <span className={collapsed ? "lg:hidden" : ""}>Collapse navigation</span>
          </button>
          <div className={`mt-1 flex items-center gap-2.5 rounded-lg bg-white/[.045] px-2.5 py-2 ${collapsed ? "lg:justify-center lg:px-0" : ""}`} title={collapsed ? user.fullName : undefined}>
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#d7e3dd] text-[10px] font-bold text-[#26463b]">{initials(user.fullName)}</span>
            <div className={`min-w-0 ${collapsed ? "lg:hidden" : ""}`}>
              <div className="truncate text-[11px] font-semibold text-white">{user.fullName}</div>
              <div className="text-[10px] capitalize text-[#80978d]">{user.role.toLowerCase()}</div>
            </div>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-3 border-b border-[var(--line)] bg-white/95 px-4 backdrop-blur-md sm:px-6">
          <button className="btn-ghost btn-sm lg:hidden" onClick={() => setOpen(true)} aria-label="Open navigation"><Menu size={17} /></button>
          <div className="hidden min-w-0 items-center gap-2 text-[12px] sm:flex">
            <span className="text-[var(--faint)]">Workspace</span>
            <ChevronRight size={13} className="text-[#aeb8b1]" />
            <span className="truncate font-semibold text-[var(--ink)]">{titleFor(pathname)}</span>
          </div>
          <div className="min-w-0 flex-1 sm:hidden"><span className="truncate text-[13px] font-semibold">{titleFor(pathname)}</span></div>

          <button onClick={() => setCommandOpen(true)} className="hidden h-9 w-full max-w-[280px] items-center gap-2 rounded-lg border border-[var(--line)] bg-[var(--surface-subtle)] px-3 text-[12px] text-[var(--muted)] transition-colors hover:border-[var(--line-strong)] hover:bg-white md:flex" aria-label="Search navigation">
            <Search size={15} />
            <span className="flex-1 text-left">Jump to…</span>
            <kbd className="rounded border border-[var(--line)] bg-white px-1.5 py-0.5 font-sans text-[10px] text-[var(--faint)]">⌘ K</kbd>
          </button>
          <button onClick={() => setCommandOpen(true)} className="btn-ghost btn-sm md:hidden" aria-label="Search navigation"><Search size={16} /></button>
          {user.isReadOnly ? <span className="badge badge-amber">Read-only</span> : (
            <Link href="/sales/new" className="btn-primary btn-sm hidden sm:inline-flex"><Plus size={15} /> New sale</Link>
          )}

          <div className="relative">
            <button onClick={() => setUserOpen((value) => !value)} className="flex items-center gap-2 rounded-lg p-1 hover:bg-[var(--surface-subtle)]" aria-label="Open account menu" aria-expanded={userOpen}>
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--brand-soft)] text-[11px] font-bold text-[var(--brand)]">{initials(user.fullName)}</span>
              <ChevronRight size={13} className="hidden rotate-90 text-[var(--muted)] sm:block" />
            </button>
            {userOpen ? (
              <>
                <button className="fixed inset-0 z-10 cursor-default" aria-label="Close account menu" onClick={() => setUserOpen(false)} />
                <div className="absolute right-0 top-11 z-20 w-60 rounded-xl border border-[var(--line)] bg-white p-2 shadow-xl shadow-[#17211e]/10">
                  <div className="border-b border-[var(--line)] px-2.5 pb-3 pt-1.5">
                    <div className="truncate text-[13px] font-semibold">{user.fullName}</div>
                    <div className="mt-0.5 text-[11px] capitalize text-[var(--muted)]">{user.role.toLowerCase()} · @{user.username}</div>
                  </div>
                  <Link href="/admin/settings" className="mt-1 flex items-center gap-2 rounded-lg px-2.5 py-2 text-[12px] font-medium hover:bg-[var(--surface-subtle)]"><Settings2 size={15} /> Company settings</Link>
                  <form action="/api/logout" method="post">
                    <CsrfInput />
                    <button className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[12px] font-medium text-[var(--danger)] hover:bg-[var(--danger-soft)]"><LogOut size={15} /> Sign out</button>
                  </form>
                </div>
              </>
            ) : null}
          </div>
        </header>

        <main id="main-content" className="mx-auto w-full max-w-[1600px] flex-1 p-4 pb-24 sm:p-6 lg:pb-8 lg:px-7">{children}</main>
      </div>

      <nav aria-label="Mobile quick navigation" className="no-print fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-[var(--line)] bg-white/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden">
        {[
          { href: "/", label: "Home", icon: LayoutDashboard },
          { href: "/sales", label: "Sales", icon: ShoppingCart },
          ...(!user.isReadOnly ? [{ href: "/grn/new", label: "Receive", icon: ArrowDownToLine }] : []),
        ].map((item) => (
          <Link key={item.href} href={item.href} className={`flex min-w-[64px] flex-col items-center gap-1 px-3 py-2.5 text-[10px] font-medium ${isActive(item.href) ? "text-[var(--brand)]" : "text-[var(--muted)]"}`}>
            <item.icon size={19} strokeWidth={isActive(item.href) ? 2.2 : 1.7} />{item.label}
          </Link>
        ))}
        <button onClick={() => setCommandOpen(true)} className="flex min-w-[64px] flex-col items-center gap-1 px-3 py-2.5 text-[10px] font-medium text-[var(--muted)]"><MoreHorizontal size={19} /> More</button>
      </nav>

      {commandOpen ? (
        <div className="fixed inset-0 z-[60] flex items-start justify-center bg-[#0b1512]/50 px-4 pt-[12vh] backdrop-blur-[2px]" onMouseDown={() => setCommandOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Navigate AMS"
            className="w-full max-w-xl overflow-hidden rounded-2xl border border-[var(--line)] bg-white shadow-2xl"
            onMouseDown={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key !== "Tab") return;
              const focusable = event.currentTarget.querySelectorAll<HTMLElement>('input, button:not(:disabled), a[href]');
              const first = focusable[0];
              const last = focusable[focusable.length - 1];
              if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
              else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
            }}
          >
            <div className="flex items-center gap-3 border-b border-[var(--line)] px-4">
              <Search size={18} className="text-[var(--muted)]" />
              <input ref={searchRef} value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && results[0]) { router.push(results[0].href); setCommandOpen(false); } }} className="h-14 min-w-0 flex-1 border-0 bg-transparent text-sm outline-none placeholder:text-[var(--faint)]" placeholder="Search pages, registers and reports…" aria-label="Search pages" />
              <button onClick={() => setCommandOpen(false)} className="rounded border border-[var(--line)] px-2 py-1 text-[10px] text-[var(--muted)]">ESC</button>
            </div>
            <div className="max-h-[55vh] overflow-y-auto p-2">
              <div className="px-2.5 py-2 text-[10px] font-semibold uppercase tracking-wider text-[var(--faint)]">Go to</div>
              {results.map((item) => (
                <button key={item.href} onClick={() => { router.push(item.href); setCommandOpen(false); }} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-[var(--brand-soft)]">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--line)] bg-white text-[var(--muted)]"><item.icon size={16} /></span>
                  <span className="flex-1 text-[13px] font-medium">{item.label}</span>
                  <ArrowUpRight size={14} className="text-[var(--faint)]" />
                </button>
              ))}
              {results.length === 0 ? <div className="px-3 py-8 text-center text-[13px] text-[var(--muted)]">No pages match “{query}”.</div> : null}
            </div>
            <div className="flex items-center gap-4 border-t border-[var(--line)] bg-[var(--surface-subtle)] px-4 py-2.5 text-[10px] text-[var(--muted)]">
              <span className="flex items-center gap-1"><Command size={11} /> K to open</span><span>↵ to select</span><span className="ml-auto">AMS navigation</span>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function titleFor(path: string): string {
  // Specific entry pages precede their parent register.
  const matches = allItems.filter((item) => item.href === "/" ? path === "/" : path === item.href || path.startsWith(item.href + "/"));
  return (matches.find((item) => path === item.href) ?? matches[0])?.label ?? "Workspace";
}

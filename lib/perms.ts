// Module permissions. Every module is one of: none | read | write.
// ADMIN and ROOT implicitly have write on everything.

export const MODULES = [
  { key: "dashboard", label: "Dashboard" },
  { key: "clients", label: "Clients" },
  { key: "suppliers", label: "Suppliers" },
  { key: "materials", label: "Materials" },
  { key: "delivery_persons", label: "Delivery People" },
  { key: "grn", label: "Purchase / GRN" },
  { key: "sales", label: "Sales" },
  { key: "bookings", label: "Bookings" },
  { key: "returns", label: "Returns" },
  { key: "stock", label: "Inventory" },
  { key: "accounts", label: "Accounts" },
  { key: "payments", label: "Payments" },
  { key: "cashflow", label: "Cash Flow" },
  { key: "loans", label: "Loans" },
  { key: "reports", label: "Reports" },
  { key: "bills", label: "Bills" },
  { key: "collections", label: "Collections" },
  { key: "tasker", label: "Tasker" },
  { key: "data", label: "Data Admin" },
  { key: "governance", label: "Governance" },
] as const;

export type PermLevel = "none" | "read" | "write";
export type Perms = Record<string, PermLevel>;

export const READ_ONLY_ACTIONS = new Set(["GET", "HEAD", "OPTIONS"]);

export function parsePerms(json: string | null | undefined): Perms {
  try {
    const o = JSON.parse(json || "{}");
    return typeof o === "object" && o ? o : {};
  } catch {
    return {};
  }
}

export function levelFor(
  role: string,
  perms: Perms,
  isReadOnly: boolean,
  module: string
): PermLevel {
  const base: PermLevel =
    role === "ADMIN" || role === "ROOT" ? "write" : perms[module] ?? "none";
  if (isReadOnly && base === "write") return "read";
  return base;
}

export function canView(level: PermLevel) {
  return level === "read" || level === "write";
}
export function canEdit(level: PermLevel) {
  return level === "write";
}

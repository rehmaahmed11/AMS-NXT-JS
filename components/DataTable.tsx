"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

export type Col<T> = {
  key: string;
  label: string;
  num?: boolean;
  render?: (row: T) => React.ReactNode;
  value?: (row: T) => string | number;
  hideOnMobile?: boolean;
};

export function DataTable<T extends { id?: number }>({
  rows,
  cols,
  empty = "Nothing here yet",
  searchable = true,
  searchPlaceholder = "Search…",
  perPage = 25,
  rowHref,
}: {
  rows: T[];
  cols: Col<T>[];
  empty?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  perPage?: number;
  rowHref?: (row: T) => string;
}) {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    if (!q.trim()) return rows;
    const needle = q.trim().toLowerCase();
    return rows.filter((r) =>
      cols.some((c) => {
        const raw = c.value ? c.value(r) : (r as Record<string, unknown>)[c.key];
        return String(raw ?? "").toLowerCase().includes(needle);
      })
    );
  }, [rows, q, cols]);

  const pages = Math.max(1, Math.ceil(filtered.length / perPage));
  const p = Math.min(page, pages);
  const view = filtered.slice((p - 1) * perPage, p * perPage);

  return (
    <div>
      {searchable ? (
        <div className="mb-3 flex items-center gap-2">
          <div className="relative max-w-xs flex-1">
            <input
              className="input pl-8"
              value={q}
              placeholder={searchPlaceholder}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
            />
            <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[#a8a29a]">
              ⌕
            </span>
          </div>
          <span className="text-[12px] text-[#8a857d]">
            {filtered.length} row{filtered.length === 1 ? "" : "s"}
          </span>
        </div>
      ) : null}

      <div className="scroll-x">
        <table className="table">
          <thead>
            <tr>
              {cols.map((c) => (
                <th key={c.key} className={`${c.num ? "num" : ""} ${c.hideOnMobile ? "hidden sm:table-cell" : ""}`}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {view.map((row, i) => (
              <tr key={row.id ?? i}>
                {cols.map((c) => {
                  const content = c.render
                    ? c.render(row)
                    : String((row as Record<string, unknown>)[c.key] ?? "");
                  return (
                    <td
                      key={c.key}
                      className={`${c.num ? "num" : ""} ${c.hideOnMobile ? "hidden sm:table-cell" : ""}`}
                    >
                      {rowHref && c === cols[0] ? (
                        <Link href={rowHref(row)} className="link">
                          {content}
                        </Link>
                      ) : (
                        content
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
            {view.length === 0 ? (
              <tr>
                <td colSpan={cols.length}>
                  <div className="empty">{empty}</div>
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {pages > 1 ? (
        <div className="mt-3 flex items-center justify-between text-[12px] text-[#6f6a62]">
          <span>
            Page {p} of {pages}
          </span>
          <div className="flex gap-1">
            <button
              className="btn-ghost btn-sm"
              disabled={p <= 1}
              onClick={() => setPage(p - 1)}
            >
              Prev
            </button>
            <button
              className="btn-ghost btn-sm"
              disabled={p >= pages}
              onClick={() => setPage(p + 1)}
            >
              Next
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

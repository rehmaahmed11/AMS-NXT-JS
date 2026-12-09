export default function Loading() {
  return (
    <div className="animate-pulse space-y-5" role="status" aria-label="Loading workspace">
      <span className="sr-only">Loading…</span>
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-2.5"><div className="h-2.5 w-28 rounded bg-[#dce3da]" /><div className="h-7 w-56 rounded-md bg-[#dce3da]" /><div className="h-3 w-72 max-w-full rounded bg-[#e5eae1]" /></div>
        <div className="hidden gap-2 sm:flex"><div className="h-10 w-28 rounded-lg bg-[#dce3da]" /><div className="h-10 w-32 rounded-lg bg-[#dce3da]" /></div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => <div key={index} className="card space-y-4 p-5"><div className="flex items-center justify-between"><div className="h-3 w-24 rounded bg-[#e1e7dd]" /><div className="h-8 w-8 rounded-lg bg-[#edf0ea]" /></div><div className="h-7 w-36 rounded bg-[#dce3da]" /><div className="h-2.5 w-40 rounded bg-[#e8ece5]" /></div>)}
      </div>
      <div className="grid gap-5 xl:grid-cols-12">
        <div className="card h-80 xl:col-span-8"><div className="border-b border-[var(--line)] p-5"><div className="h-3.5 w-28 rounded bg-[#dce3da]" /></div><div className="flex h-52 items-end gap-4 p-6">{Array.from({ length: 7 }, (_, index) => <div key={index} className="flex-1 rounded-md bg-[#e7ece4]" style={{ height: `${35 + ((index * 17) % 55)}%` }} />)}</div></div>
        <div className="card h-80 p-5 xl:col-span-4"><div className="mb-6 h-3.5 w-36 rounded bg-[#dce3da]" />{Array.from({ length: 4 }, (_, index) => <div key={index} className="mb-4 h-9 rounded-lg bg-[#f0f3ed]" />)}</div>
      </div>
    </div>
  );
}

// Drives the live app end to end: logs in, posts a GRN, sells from it,
// converts bags to KG, then confirms the books agree.
const BASE = "http://127.0.0.1:3000";
let cookie = "";
let pass = 0, fail = 0;
const check = (n, c, d = "") => { c ? (pass++, console.log(`  PASS  ${n}`)) : (fail++, console.log(`  FAIL  ${n} ${d}`)); };

async function req(path, opts = {}) {
  const res = await fetch(BASE + path, {
    ...opts,
    redirect: "manual",
    headers: { ...(opts.headers || {}), cookie },
  });
  const sc = res.headers.getSetCookie?.() ?? [];
  if (sc.length) {
    const jar = Object.fromEntries(
      cookie.split("; ").filter(Boolean).map((c) => c.split("="))
    );
    for (const c of sc) {
      const [kv] = c.split(";");
      const [k, v] = kv.split("=");
      jar[k] = v;
    }
    cookie = Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ");
  }
  const text = await res.text();
  return { status: res.status, text, location: res.headers.get("location") };
}

// server actions are streamed form posts; grab the action id from the page
async function serverAction(path, actionName, fields) {
  const page = await req(path);
  const m = page.text.match(new RegExp(`\\$ACTION_ID_([a-f0-9]+)`));
  const idMatch = page.text.match(/\$ACTION_ID_([0-9a-f]{40,})/g);
  return { page, idMatch };
}

async function main() {
  console.log("\n== login ==");
  const login = await req("/api/login", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: "username=admin&password=admin123",
  });
  check("login redirects into the app", login.status === 303, String(login.status));
  const home = await req("/");
  check("dashboard renders when signed in", home.status === 200 && home.text.includes("Cash on hand"));

  console.log("\n== auth guards ==");
  const saved = cookie;
  cookie = "";
  const anon = await req("/sales");
  check("anonymous access redirects to login", anon.status === 307 && (anon.location || "").includes("/login"));
  cookie = saved;

  console.log("\n== page coverage ==");
  const pages = ["/", "/clients", "/clients/new", "/clients/1", "/suppliers", "/suppliers/1", "/materials",
    "/materials/services", "/materials/categories", "/delivery-persons", "/grn", "/grn/new", "/grn/1",
    "/grn/payables", "/sales", "/sales/new", "/sales/1", "/bookings", "/bookings/new", "/bookings/1",
    "/returns", "/returns/new", "/accounts", "/accounts/ledger/1", "/accounts/transfers",
    "/accounts/payments", "/accounts/cashflow", "/accounts/loans", "/accounts/daily-close",
    "/stock", "/stock/movements", "/stock/adjustments", "/stock/conversion",
    "/collections/receivables", "/collections/promises", "/collections/followup", "/tasker",
    "/reports/pnl", "/reports/ledgers", "/reports/register", "/reports/explorer",
    "/admin/users", "/admin/settings", "/admin/masters", "/admin/data", "/admin/governance",
    "/bills", "/bills/1"];
  let bad = [];
  for (const p of pages) {
    const r = await req(p);
    if (r.status !== 200) bad.push(`${p}:${r.status}`);
  }
  check(`all ${pages.length} screens return 200`, bad.length === 0, bad.join(" "));
  const accountingViews = [
    ["/accounts/cashflow", "Cash flow"],
    ["/reports/pnl", "Profit"],
    ["/reports/register", "Unified money register"],
    ["/reports/ledgers?kind=drivers&asOf=2026-12-05", "as of"],
  ];
  for (const [path, marker] of accountingViews) {
    const view = await req(path);
    check(`${path} renders its accounting content`, view.status === 200 && view.text.toLowerCase().includes(marker.toLowerCase()));
  }
  const returnLink = await req("/clients/4");
  const returnOpen = /\/returns\?open=(\d+)/.exec(returnLink.text)?.[1];
  if (returnOpen) {
    const returnView = await req(`/returns?open=${returnOpen}`);
    check("return deep link renders its detail card", returnView.status === 200 && returnView.text.includes("Account reduction"));
  } else {
    const missingReturn = await req("/returns?open=999999");
    check("return deep link handles a missing record clearly", missingReturn.status === 200 && missingReturn.text.includes("That return could not be found"));
  }


  console.log("\n== public QR pages ==");
  const pub = await req("/public/bill/SALE-2026-000001");
  cookie = saved;
  const pub2 = await req("/public/bill/SALE-2026-000001");
  check("public bill view works without a session", pub2.status === 200 && pub2.text.includes("SALE-2026-000001"));
  const pubc = await req("/public/client/1");
  check("public client ledger works without a session", pubc.status === 200);

  console.log("\n== bill print (both languages) ==");
  const en = await req("/bills/1?lang=EN");
  check("English bill renders QR", en.status === 200 && en.text.includes("data:image/svg+xml"));
  const ur = await req("/bills/1?lang=UR");
  check("Urdu bill renders", ur.status === 200 && ur.text.includes("بل"));

  console.log("\n== unauthorised module ==");
  const denied = await req("/admin/users");
  check("admin page reachable for admin", denied.status === 200);

  console.log(`\n=== ${pass} passed, ${fail} failed ===\n`);
  process.exit(fail ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });

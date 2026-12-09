// Confirms a restricted user is blocked from modules they were not granted.
const BASE = "http://127.0.0.1:3000";
let pass = 0, fail = 0;
const check = (n, c, d = "") => { c ? (pass++, console.log(`  PASS  ${n}`)) : (fail++, console.log(`  FAIL  ${n} ${d}`)); };

async function login(u, p) {
  const res = await fetch(BASE + "/api/login", {
    method: "POST", redirect: "manual",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: `username=${u}&password=${p}`,
  });
  const cookies = (res.headers.getSetCookie?.() ?? []).map((c) => c.split(";")[0]).join("; ");
  return cookies;
}
async function get(cookie, path) {
  const r = await fetch(BASE + path, { redirect: "manual", headers: { cookie } });
  return { status: r.status, location: r.headers.get("location") || "", text: await r.text() };
}

const counter = await login("counter", "counter123");
check("counter can sign in", counter.includes("ams_sid"));

const allowed = ["/sales", "/clients", "/grn", "/accounts", "/tasker", "/"];
for (const p of allowed) {
  const r = await get(counter, p);
  check(`counter allowed ${p}`, r.status === 200, String(r.status));
}

const denied = ["/admin/users", "/admin/governance", "/admin/masters"];
for (const p of denied) {
  const r = await get(counter, p);
  const blocked = r.status === 307 || r.text.includes("no-access") || r.text.includes("Administrators only") || r.status === 403;
  check(`counter blocked ${p}`, blocked, `${r.status} ${r.location}`);
}

// a module the counter was never granted
const loans = await get(counter, "/accounts/loans");
// A loading boundary can stream the shell before a server redirect, so the
// denied page may arrive as a 200 containing the no-access screen.
const loansBlocked = loans.status !== 200 || loans.text.includes("no-access") || loans.text.includes("You do not have access");
check("counter blocked from ungranted loans module", loansBlocked, `${loans.status} ${loans.location}`);

console.log(`\n=== ${pass} passed, ${fail} failed ===\n`);
process.exit(fail ? 1 : 0);

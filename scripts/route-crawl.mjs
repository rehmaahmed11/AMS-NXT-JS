// Route crawl gate — fails if any reachable page 404s or 500s.
// Usage: DATABASE_URL=file:./prisma/ams.db node scripts/route-crawl.mjs
// Requires a dev server on :3000 (npm run dev) and seeded demo logins.

const BASE = process.env.BASE_URL || "http://localhost:3000";
const MAX_PATHS = 250;

async function loginWithFetch() {
  const r = await fetch(`${BASE}/api/login`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: "username=admin&password=admin123",
    redirect: "manual",
  });
  const cookies = (r.headers.getSetCookie?.() ?? (r.headers.get("set-cookie") ? [r.headers.get("set-cookie")] : []))
    .filter(Boolean)
    .map((c) => c.split(";")[0]);
  if (!cookies.length) throw new Error(`login failed (status ${r.status})`);
  return cookies.join("; ");
}

async function main() {
  const cookie = await loginWithFetch();
  const seen = new Set(["/login", "/setup"]);
  const queue = ["/"];
  const problems = [];

  while (queue.length && seen.size < MAX_PATHS) {
    const path = queue.shift();
    if (seen.has(path)) continue;
    seen.add(path);

    let res;
    let html = "";
    try {
      res = await fetch(BASE + path, { headers: { cookie }, redirect: "manual" });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get("location");
        problems.push({ path, status: res.status, note: `unexpected redirect → ${loc}` });
        continue;
      }
      html = await res.text();
    } catch (e) {
      problems.push({ path, status: "ERR", note: String(e).slice(0, 100) });
      continue;
    }

    // Status is the only reliable signal — the not-found component's text is
    // inlined into every page's client payload and would false-positive.
    if (res.status !== 200) {
      problems.push({
        path,
        status: res.status,
        note: res.status === 404 ? "MISSING PAGE" : res.status >= 500 ? "SERVER ERROR" : "",
      });
    }

    for (const m of html.matchAll(/href="(\/[^"]*)"/g)) {
      const href = m[1].split("#")[0];
      if (!href || href.startsWith("/public/")) continue; // needs ids; spot-check manually
      const base = href.split("?")[0];
      if (!base || seen.has(base) || queue.includes(base)) continue;
      if (/^\/(api|_next|login|setup)/.test(base)) continue;
      if (base.includes("$") || base.includes("{")) continue; // templated/unfinished
      queue.push(base);
    }
  }

  console.log(`crawled ${seen.size} paths, ${problems.length} problems`);
  for (const p of problems) console.log(`  ${p.status}\t${p.path}\t${p.note || ""}`);
  process.exit(problems.length ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

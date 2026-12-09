# Changelog

All notable changes to **AMS v6 (Next.js)** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to Agile SDLC governance defined in `docs/RULES_AND_GOVERNANCE.md`.

---

## [Unreleased]

### Fixed
- Regenerated `package-lock.json` so Cloudflare's clean install matches `package.json`.
- Overrode OpenNext's unavailable `pkg.pr.new` AWS preview with the stable registry release `@opennextjs/aws@3.4.0`.
- Replaced the unsupported `defineCloudflareConfig` import with the explicit OpenNext Cloudflare configuration.
- Made `npm run build` produce the OpenNext Worker bundle expected by Cloudflare, with `build:next` retaining the plain Next.js build.
- Kept first-run setup dynamic so production builds do not query a local SQLite database during prerendering.
- Pinned esbuild to the OpenNext-compatible release so Worker bundling does not receive an incompatible hoisted version.

## [6.0.2] - 2026-12-08

### Added
- Cloudflare Workers deployment configuration via `@opennextjs/cloudflare` and `wrangler`:
  - `wrangler.toml` with `nodejs_compat`, `.open-next/worker.js` entrypoint, static assets binding, and D1 database binding template.
  - `open-next.config.ts` for OpenNext Cloudflare adapter.
  - `package.json` scripts: `preview:cf`, `deploy:cf`, and `cf-typegen`.
- Updated `.gitignore` to exclude `.open-next/` and `.wrangler/`.

## [6.0.1] - 2026-12-08

### Added
- Extracted `AMS NXTJS.zip` into the repository root for clean, standard Next.js project structure.
- Added `.gitignore` covering `node_modules`, `.next`, SQLite database files (`prisma/*.db`), `backups/`, and build artifacts.
- Created `docs/RULES_AND_GOVERNANCE.md` with the 10 core accounting invariants, research mandates, and Agile merge gates.
- Created `docs/PRD_AND_RESEARCH.md` with module specifications and compatibility/enhancement research.
- Created `docs/DESIGN_AND_ARCHITECTURE.md` covering FIFO cost layers, integer/BigInt precision, and bilingual print/QR design.
- Created `docs/SDLC_AND_TESTING_AUDIT.md` with the 5-phase Agile SDLC workflow, testing strategy, and PR audit checklist.
- Added `CHANGELOG.md` for ongoing release tracking.

## [6.0.0] - 2026-12-08

### Added
- Initial AMS v6 Next.js 14 + Prisma + SQLite application codebase.

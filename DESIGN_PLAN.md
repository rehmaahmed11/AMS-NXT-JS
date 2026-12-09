# AMS Premium Design Plan

## Objective

Create a premium, high-trust operations interface for a daily building-materials ERP without changing its accounting rules or workflows. The design must make the primary action obvious, keep dense financial data readable, and remain calm during long working sessions.

## Research direction

The plan draws on current dashboard research and product patterns:

- **Decision-first hierarchy:** show what needs attention, what changed, and what the user can do next; avoid giving every metric equal weight. [SaaS Dashboard Design](https://brightinstudio.agency/blog/saas-dashboard-design)
- **Sidebar + metric strip + content grid:** a 240–280px navigation rail, 4–6 primary KPIs, and a flexible 12-column grid is the most durable dashboard structure. [Modern Dashboard Design Patterns](https://artofstyleframe.com/blog/dashboard-design-patterns-web-apps/)
- **Quiet chrome and semantic color:** use neutral surfaces, hairline borders, one interaction accent, and reserve saturated color for status and action. [SaaS Dashboard Design Trends](https://thekitbase.app/blog/saas-dashboard-design-trends-2026)
- **Typography carries hierarchy:** Inter, tabular numerals, a tight 12–32px scale, right-aligned financial columns, and no tiny low-contrast labels. [Best Fonts for Dashboards](https://app.newform.community/blog/best-fonts-for-dashboards)
- **Progressive disclosure:** summary first, evidence second, action third; use drawers, tabs, and detail pages instead of placing every control on the dashboard. [Dashboard UI Design Trends](https://uxmagic.ai/blog/dashboard-ui-trends-2026)
- **Accessible states:** visible focus, keyboard access, text-plus-color status, reduced-motion support, and useful empty states are part of the visual system, not polish added later. [Dashboard UI Design](https://uxmagic.ai/blog/dashboard-ui-design)

## Design direction: Forest & Stone

A warm, architectural palette that feels credible for a building-materials business:

| Role | Token | Value |
|---|---|---|
| Canvas | `--canvas` | `#f4f5f1` |
| Surface | `--surface` | `#ffffff` |
| Sidebar | `--sidebar` | `#101917` |
| Sidebar raised | `--sidebar-raised` | `#182420` |
| Primary text | `--ink` | `#17211e` |
| Secondary text | `--muted` | `#68746f` |
| Brand accent | `--brand` | `#1f6f5c` |
| Brand hover | `--brand-hover` | `#185a4b` |
| Success | `--success` | `#2f7d5b` |
| Warning | `--warning` | `#a86f1b` |
| Danger | `--danger` | `#b44343` |
| Info | `--info` | `#3b6f9c` |
| Border | `--line` | `#e2e6df` |

The accent is spent on primary actions, active navigation, focus, links, and selected states. Financial values remain in ink; color communicates status rather than decorating every number.

## Layout system

- **Desktop sidebar:** 264px expanded, 76px collapsed, dark surface, icon + label navigation, grouped by task, persisted collapse state.
- **Mobile:** slide-over drawer plus a compact bottom action bar for Dashboard, Sales, GRN, and More.
- **Top bar:** 64px, sticky, solid surface, current location, command search, primary quick action, user menu.
- **Content:** maximum 1600px, 24–32px page padding, 12-column-style responsive grids with 20–24px gutters.
- **Cards:** 14px radius, 1px hairline border, very soft single-direction shadow, 20–24px padding.
- **Controls:** 9px radius, 40px default height, clear focus ring, quiet hover states.
- **Tables:** 44–48px rows, sticky header, stronger header contrast, muted dividers, right-aligned numerals, status chips with text and dot.
- **Motion:** 140–180ms functional transitions only; disabled under `prefers-reduced-motion`.

## Dashboard hierarchy

1. **Header:** greeting, business date, New Sale and Receive GRN actions.
2. **Primary metric strip:** Cash on hand, Receivables, Payables, Sales this month.
3. **Sales pulse:** seven-day sales bar chart with billed, cost, and gross-profit context.
4. **Operations:** stock on hand, recent sales, tasker, promises, and attention items.
5. **Receiving:** recent GRNs in a compact table.

Secondary metrics move into the sales pulse or supporting text instead of competing as eight equal cards.

## Component plan

- Global tokens and primitives in `app/globals.css`.
- Bundled Inter variable font for consistent local rendering.
- Lucide icons for navigation, actions, metrics, and empty states.
- Reusable brand mark, page header, panel header, metric card, status badge, command palette, and user menu.
- Split-screen authentication and first-run setup with an architectural brand panel.
- Responsive navigation with keyboard and screen-reader labels.

## Acceptance criteria

- Existing routes, server actions, permissions, and print views continue to work.
- All 48 existing authenticated screens still render successfully; the production build generates all 51 routes, including the new access-restricted state.
- Domain, FIFO, permission, and full-chain suites remain green.
- TypeScript and production build pass.
- Desktop, tablet, and mobile layouts have no horizontal page overflow.
- Keyboard focus is visible; icon-only controls have accessible names.
- Status is communicated with text and color, never color alone.
- No external font or image request is required at runtime.

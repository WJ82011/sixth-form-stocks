# Market Desk — backlog

- [x] Remove 206 redundant desk CSS overrides after checking Standard, Professional and legacy layouts. Track the remaining 290 in the redesign tests.
- [x] Scope mode states to buttons, fix footer and date contrast and expose chart status descriptions.
- [x] Replace full-size industry JPEGs with WebP and defer News photography outside the active view.
- [x] Consolidate superseded workstation CSS and provide compact image candidates on Company Desk and News.
- [x] Add a keyboard shortcut link to company content and exercise both desk themes at nine widths in Chromium CI.
- [x] Save the resolved workspace company before enabling navigation. Test Back and Forward when the first News transition is interrupted.
- [x] Guard delayed workspace navigation, move mobile rail destinations into More and check touch targets and overflow in both themes.
- [x] Serve small WebP images in portfolio rows. Keep original photography and attribution for full-size views.
- [x] Restore News reading position on browser history navigation and test the BRK.B briefing → desk → workspace route.
- [x] Compact mobile snapshot labels and improve workspace form contrast, focus indicators and touch targets in both themes.
- [x] Shorten workspace transitions, remove the duplicate entrance and respect reduced motion for menus and desk charts.
- [x] Add compact mobile workspace navigation and preserve sections and companies through browser history.
- [x] Give Full Workspace news a lead photograph, searchable stories and dated publisher links with source filters.
- [x] Present recorded portfolio values, holdings, sector weights, interactive gains and saved balances in Full Workspace.
- [x] Add closing high, low and last shortcuts, keyboard endpoints and a wider workspace chart.
- [x] Keep Full Workspace and the selected company when returning from Compare performance.
- [x] Carry the briefing masthead into Full Workspace with direct research navigation and a return link to the selected company.
- [x] Add locally hosted, credited company and industry photography for all 316 research desk listings.
- [x] Prototype the company desk with the briefing masthead, shared search and saved price history.
- [x] Repair narrow research layouts, company selection and empty chart labels across workspace changes.
- [x] Keep recorded crypto and quote dates, and return no chart history when only an undated price pair is available. Serverless `/api/quotes` snapshot fallback now stamps the recorded screener/snapshot time rather than the request clock, and `/api/candles` returns no history when dated bars are missing.
- [x] Front-page `?company=` links for tickers outside the USD snapshot, such as BF.B, keep the saved briefing and say the company is not in the snapshot. Desk `?company=BF.B` still opens BF.B with blank fundamentals and no chart history.
- [x] Preserve screener timestamps and missing fundamentals, clarify demo stats, and handle unavailable comparisons and saved selections.
- [x] Public desk comparison on shared trading dates, with shareable selections and saved-close CSV export.
- [x] Public market briefing, ticker search, company links and adaptive workstation design.

Living checklist for Cursor / Codex agents. **Update this file when you complete work** (move items to Done, or strike through with the PR link).

This repo has no separate issue board required for day-to-day agent work. Current practice:

| Source | Role |
|--------|------|
| **This file** | Short, agent-maintained open / done list |
| `DEVELOPMENT-ROADMAP.txt` | Historical release roadmap (delivered eras) |
| Cursor Project tracker | Active multi-agent tasks (MLS-*) when a Project is running |
| `AGENTS.md` | Coding rules, honesty, stack — not a task list |

Constraints (do not backlog paid work): free-tier Finnhub + Massive only; honesty labels; no invented ticks; docs/CI PRs must not change website features.

---

## Open

- [x] **Overhaul Phase 1** — execute Active Task in root `HANDOFF.md` (symbol parity, honesty fixes, view-loader wiring, offline runner trust, inventory). Do not start Phase 2 until Phase 1 is accepted.
- [x] **Overhaul Phase 2 (shipped scope)** — merged PR #106 (`ec47204`): shared crypto catalog + Node symbol helpers, brace-glob Vercel `includeFiles`, `docs/PHASE2-ROUTE-CACHE-MAP.md`, `/api/news` fresh/stale/missing offline tests, JS runner awaits exported promises. **Deferred / not complete:** `cloud-host` route extraction, `server.py`/`lab3` registry split, release-driven cache-bust unification, snapshot packaging split, hosted preview smoke beyond local bundles.
- [x] **Overhaul Phase 3 (shipped walkthrough)** — merged PR #107 (`84ee5e0` / `bd433cb`): public guided demo Overview → Heatmap → Stock Browser → Forecast Lab; Settings restart; Forecast Lab withholding; mobile Restart clears sticky look43 search. **Still open:** broader Phase 3 chrome calm-down / competing headers beyond the walkthrough slice.
- [x] **Overhaul Phase 4 (shipped boot trim)** — Slice 1 merged (#108 / `d4f00d6`). Slice 2 merged (#109 / `92e6352`): defer `stock-directory.json` + `listings-index.json` until Search / Stock Browser; shared in-flight; search-before-ready; Retry UI; 503 listings retry; Look43 Escape; empty-`[]` load state. **Optional / deferred:** snapshot preload strategy (keep out of Phase 5 slice 1).
- [x] **Overhaul Phase 5 slice 1 (reliability tests)** — merged PR #110 (`84ea97b`): offline honesty regressions for quote freshness labels, public DEMO REPLAY vs Mac tape pathway, Forecast Lab withheld UI + Overview `loadChart` learned→withheld. Snapshot preload deferral still out of scope.
- [x] **Overhaul Phase 5 slice 2 (B13 — offline suites in CI)** — merged PR #111 (`c3992f5`): CI runs `node tests/run_javascript.cjs` + `PLAYWRIGHT=0 python3 tests/run_all.py`.
- [x] **Overhaul Phase 5 slice 3 (Chromium browser smoke in CI)** — merged PR #112 (`bbb0632`): separate Ubuntu Chromium smoke job; Learning loads `stock-directory` on first open (no smoke preload); Retry recovers after one 503; index bumps `view-loader.js` so 7-day-cached loaders cannot pin old Workbench; cold Overview still skips directory. Snapshot preload deferral / renames still out of scope.
- [x] **23/5 Overnight session honesty** — merged PR #114 (`9317654`): schedule + Christmas Eve + Mac Live Tape regular-hours AAPL size&gt;0. Overnight live prints still unverified. Ordinary Safari empty / private OK remains **observed**, not a confirmed cache bug.
- [x] **Live Horizons · slice 1 — Live Tape status clarity** — merged PR #115 (`52f563a`): Mac-only session/feed/last-trade stack; shared `tapeFreshLiveTrade` LIVE gate; public Tape unchanged. Mac Safari refresh + overnight still unverified.
- [x] **Live Horizons · slice 2 — Mac AAPL Overview chart (1D/1M/1Y)** — merged PR #116 (`547bad4` / `bf24ce1`): Mac-only source/freshness panel, honest 1D free-feed messaging, Mac Price·Time tip; Safari verification + CI green before merge.
- [x] **Live Horizons · 1W chart window** — merged PR #117 (`2b7a521` / `cf610cc`): EOD-anchored daily Overview windows; Safari chart verification + CI green before merge.
- [x] **Market Desk Intelligence roadmap** — approved A–F; merged #119 (`docs/MARKET-DESK-INTELLIGENCE-ROADMAP.md`). Baseline after #118/#119: `main` @ `8c0d35c`.
- [ ] **MDI Stage A — Intelligence Hub** — company brief packet + Ask48 honesty parity + evidence rail (this PR). Merged current `main` (`41ad7b1`, public briefing #123) while keeping Stage A: BRK.B / missing symbols stay themselves with Unavailable fields, and an unavailable EOD carries no snapshot date. Briefing `?company=` now loads the selected company’s recorded quote even when that symbol is not on the default watchlist, and evidence-row titles stay readable on the light theme. Light-theme Intelligence helper lines are darker on the paper background, including recorded-window card body text. The status line shows request check time separately from the recorded data date; an unavailable close stays undated. Do not start Stage B until William reviews Stage A.
- [ ] **MDI Stages B–F** — deferred until Stage A accepted (see roadmap).
- [x] **Desk page redesign** — merged PR #125 (`d66e22e`). Front page files unchanged. Stage B stays on hold.
- [x] **Company view design pass** — merged PR #126 (`58076b3`). Front page unchanged. Stage B stays on hold.
- [ ] **Chart date and history span** — keep the last plotted close date on the short Company chart source line (`Cached closes · 24 Dec 2026` / demo series date). When 10Y coverage is shorter than the selected range, show the actual date span beside the chart. Front page unchanged. Do not merge until William reviews. Stage B stays on hold.
- [ ] Prefer honesty / live-wiring / accessibility fixes over unrelated side projects.
- [ ] When adding UI that uses a framework, CSS toolkit, or chart library, query Context7 first; verify pages/charts with Playwright MCP when practical.

---

## Done (recent governance)

- [x] Chart graph fixes: UTC en-GB axis dates, compare-% dual tooltip, mobile tooltip wrap, short-frame volume pad, tape 5.5.1 sync (MLS-148).
- [x] Chart honesty follow-ups: DEMO no live-quote splice; short history tape-only; Ichimoku labelTo; candle OHLC tip snap; Pro forecast legend; Annotate once; 1D colour vs % caption (MLS-149).
- [x] Practice portfolio P&L story: day vs total, deposits / realised / unrealised, honest % only when marked history supports it, DEMO/HYPOTHETICAL badges (MLS-147).
- [x] Root `AGENTS.md` with Context7, free-tier APIs, formatting, backlog rules (this PR).
- [x] `.cursor/mcp.json` with Context7 + Playwright MCP.
- [x] PR CI in `.github/workflows/ci.yml` (Node `--check`, Python `py_compile`, production package gates — no npm invent). Phase 5 slice 2 extends this to run the offline JS/Python suites (B13).

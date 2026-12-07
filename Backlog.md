# Market Desk — backlog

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
- [ ] **Overhaul Phase 3** — admissions walkthrough / chrome calm-down (`HANDOFF.md`). Slice 1: public guided demo launches Overview → Heatmap → Stock Browser → Forecast Lab directly (no Settings detour); stop/restart; Forecast Lab withholding copy. Do not start Phase 4 until Phase 3 is accepted.
- [ ] Prefer honesty / live-wiring / accessibility fixes over unrelated side projects.
- [ ] When adding UI that uses a framework, CSS toolkit, or chart library, query Context7 first; verify pages/charts with Playwright MCP when practical.

---

## Done (recent governance)

- [x] Chart graph fixes: UTC en-GB axis dates, compare-% dual tooltip, mobile tooltip wrap, short-frame volume pad, tape 5.5.1 sync (MLS-148).
- [x] Chart honesty follow-ups: DEMO no live-quote splice; short history tape-only; Ichimoku labelTo; candle OHLC tip snap; Pro forecast legend; Annotate once; 1D colour vs % caption (MLS-149).
- [x] Practice portfolio P&L story: day vs total, deposits / realised / unrealised, honest % only when marked history supports it, DEMO/HYPOTHETICAL badges (MLS-147).
- [x] Root `AGENTS.md` with Context7, free-tier APIs, formatting, backlog rules (this PR).
- [x] `.cursor/mcp.json` with Context7 + Playwright MCP.
- [x] PR CI in `.github/workflows/ci.yml` (Node `--check`, Python `py_compile`, production package gates — no npm invent).

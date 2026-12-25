# Market Desk — agent notes (Cursor + Codex)

Audience: coding agents working on [wj82011/sixth-form-stocks](https://github.com/wj82011/sixth-form-stocks).
Prefer **Composer** (already-included Cursor models). Keep costs low; do not add paid third-party API subscriptions.

This desk is a **UK sixth-form admissions portfolio**: reliable, fast, broad stocks/options coverage, professional polish. Prefer fixing honesty, live wiring, and accessibility over unrelated side projects.

---

## Agent rules (Cursor + Codex)

1. **Context7 before library work.** Always query **Context7 MCP** for up-to-date documentation before writing or refactoring code that uses a frontend framework, styling library, or charting library. Do not rely on training-data APIs for those surfaces. Project MCP config: `.cursor/mcp.json` (`context7` + `playwright`). Prefer Playwright MCP for headless visual checks of pages/charts when verifying UI.
2. **No paid third-party APIs.** Never introduce paid third-party APIs or services that require paid API keys. Use only **free-tier** or **key-free** sources with **server-side caching**. Keep existing **Finnhub** + **Massive** free-tier wiring and honesty labels (`LIVE · CACHED`, `SNAPSHOT`, `DEMO`, `DEMO REPLAY`). No Yahoo scrape; no invented ticks.
3. **Consistent market formatting.** Format stock prices, percentages, market caps, and timestamps consistently via the helpers in `site/app.js` (`fmtPrice`, `fmtUnit`, `fmtPct`, `fmtNum`, `en-GB` clocks). Missing/null market data → `—` / `Unavailable` / blank — **never invent** a tick, close, market cap, or fundamental.
4. **Keep `Backlog.md` current.** When you complete a tracked task, update root `Backlog.md` (mark done / move notes). Do not leave the backlog stale relative to what shipped.

---

## Tech stack (as actually used)

There is **no root `package.json`**, no npm dependency tree, and no TypeScript / bundler toolchain. Do not invent one.

| Layer | What it is |
|-------|------------|
| **Public host** | Vercel static site from `site/` (`vercel.json` → `outputDirectory: "site"`, `buildCommand: null`) plus thin Node serverless routes under `api/` that `require` helpers in `lib/`. Production: https://sixth-form-stocks.vercel.app |
| **Mac workstation** | `server.py` (Python 3 standard library HTTP server on `localhost:8765`) serves `site/` and the full local API surface. Start via `Start Market Desk.command` |
| **Browser UI** | Vanilla JS/CSS/HTML under `site/` (`app.js`, `cloud-host.js`, `index.html`, view modules). Standard vs Professional editions via `site/pro.js` (`data-edition` = `signal` → Standard, `professional` → denser dashboard) |
| **Market data** | Free **Finnhub** (quotes, news, company, search, tape on Mac) + free **Massive** Stocks Basic (US daily OHLC / movers). Also public Coinbase (crypto), SEC company facts, FRED / World Bank where wired. **No Yahoo scrape.** |
| **Honesty chrome** | Badges such as `LIVE · CACHED`, `LIVE QUOTES (CACHED)`, `SNAPSHOT · YYYY-MM-DD`, `SNAPSHOT · DEMO DATA`, `DEMO`, `DEMO REPLAY` — never invent ticks or present snapshot/demo as a live tape |
| **Local data (Mac)** | `~/.marketdesk-reborn/` (`finnhub_key`, `massive_key`, `observations.sqlite3`, `workspace.json`) |
| **Public demo bundle** | `site/demo/snapshot.json` (+ `lib/demo-quotes-fallback.json` for serverless) |
| **Tests** | Offline Python: `python3 tests/run_all.py`. Node (stdlib only): `node tests/run_javascript.cjs`. Reliability wrapper: `python3 tests/run_reliability.py` / `Run Reliability Tests.command` |
| **CI / deploy** | `.github/workflows/ci.yml` (PR quality gates), `refresh-demo-snapshot.yml` (Finnhub+Massive snapshot export). Production deploys come from the Vercel Git integration on merges to `main`; manual redeploy is the Vercel dashboard |

Hybrid production path: **public Vercel desk** (serverless quotes + snapshot fallback) **plus** full Mac `server.py` workstation. Do not rely on `*.tmp.now` for admissions demos.

UI direction to preserve: soft curved corners (`--radius` / card radii) and green/red up-down shading (`--green` / `--red` in `site/styles.css`).

---

## Folder structure

```
.
├── AGENTS.md              # This file — Cursor/Codex rules, stack, honesty
├── Backlog.md             # Living task checklist (update when work ships)
├── server.py              # Mac workstation HTTP API + static site/
├── *.py                   # Feature modules imported by server.py (desk, lab3, tape helpers, …)
├── api/                   # Vercel serverless entrypoints (thin wrappers)
├── lib/                   # Shared Node helpers for those routes + demo snapshot loader
├── site/                  # Static UI (index.html, app.js, cloud-host.js, css, demo/)
│   └── demo/snapshot.json # Labelled public portfolio snapshot
├── tests/                 # Offline Python + Node regression (no provider keys required)
├── tools/                 # Snapshot export, catalog/listings helpers, verify servers
├── docs/                  # Deploy notes (DEPLOY-VERCEL.md)
├── .cursor/mcp.json       # Context7 + Playwright MCP for local Cursor agents
├── .github/workflows/     # ci.yml, refresh-demo-snapshot.yml
└── vercel.json            # Static output + function includeFiles + rewrites/headers
```

Release stamp: `site/release.js` / `server.py` `VERSION` (keep in sync).

---

## Stock data APIs / endpoints

### Public Vercel (`api/` → `lib/`)

Server-only env: `FINNHUB_API_KEY`, `MASSIVE_API_KEY` (same names on Cursor Dashboard Secrets, GitHub Actions, and Vercel project env). Never `NEXT_PUBLIC_` / `VITE_` / browser keys.

| Route | Helper | Role |
|-------|--------|------|
| `GET /api/quote` | `lib/quotes-api.js` | Single-symbol Finnhub quote; snapshot fallback |
| `GET /api/quotes?symbols=` | `lib/quotes-api.js` | Batch quotes (allowlisted / watch caps); short cache |
| `GET /api/candles` | `lib/candles-api.js` | Daily history: Finnhub candle if entitled, else Massive EOD, else snapshot `dailyBars` |
| `GET /api/saved-daily` | `lib/candles-api.js` | Saved/bundled daily path used by public charts |
| `GET /api/movers` | `lib/movers-api.js` | LIVE·CACHED Massive grouped dailies, else labelled SNAPSHOT |
| `GET /api/news` | `lib/news-api.js` | Finnhub news; snapshot headlines fallback |
| `GET /api/ask48` (+ rewrite `/api/v3/ask48`) | `lib/ask48-api.js` | Public Ask answers over bundle + cached quotes |
| `GET /api/intelligence` | `lib/intelligence-api.js` | Public intelligence packet from snapshot |
| `GET /api/crypto-quote` | `lib/crypto-api.js` | Coinbase / snapshot crypto quote (`/api/v3/crypto-quote` rewrite) |
| `GET /api/crypto-chart` | `lib/crypto-api.js` | Crypto chart series |
| `GET /api/crypto-board` | `lib/crypto-api.js` | Crypto board |

`site/cloud-host.js` + `site/public-host-mode.js` intercept browser `/api/*` on public hosts: LIVE·CACHED when the serverless proxy is healthy, otherwise honest SNAPSHOT / DEMO / DEMO REPLAY. Tape on the public host is **DEMO REPLAY**, not a Finnhub socket.

### Mac `server.py` (localhost:8765)

Broader surface than Vercel, including (non-exhaustive): `/api/quote`, `/api/quotes`, `/api/candles`, `/api/news`, `/api/tape`, `/api/search`, `/api/company`, `/api/saved-daily`, `/api/saved-quotes`, `/api/saved-news`, `/api/history`, `/api/workspace`, `/api/status`, `/api/session`, `/api/desk`, `/api/screener`, `/api/macro`, `/api/financials`, `/api/alerts`, `/api/intelligence`, `/api/collector`, `/api/selftest`, `/api/diagnose`, `/api/massive-diagnose`, `/api/ai/*`, and `/api/v3/*` (via `lab3`). Live tape / WebSocket-style trade marks need this Mac path.

Refresh public snapshot (CI or machine with keys):  
`python3 tools/check-demo-provider-keys.py` then `python3 tools/export-demo-snapshot.py`.

---

## Number / currency formatting

Canonical helpers live in `site/app.js`:

- **`fmtPrice(x)`** — `Number(...).toLocaleString('en-US', { minimumFractionDigits, maximumFractionDigits })` for the numeric body of a price (fixed decimals).
- **`fmtUnit(sym, p)`** — currency-aware display from directory/profile currency:
  - `USD` (or default US watch symbols) → `$` + `fmtPrice`
  - `GBP` → `£` + `fmtPrice`
  - `GBX` → `fmtPrice` + `p`
  - `EUR` → `€` + `fmtPrice`
  - else `fmtPrice` + currency code
- **`fmtPct`** — signed `+x.xx%` / `—`
- **`fmtNum`** — `en-US` compact numbers
- **Dates / clocks** — prefer **`en-GB`** (`toLocaleString('en-GB', …)`, `toLocaleDateString('en-GB', …)`), often with explicit UTC where the series is daily EOD
- **Missing data** — show `—` / `Unavailable` / leave blank; **never invent** a tick, close, or fundamental

Other views reuse the same patterns (`Intl.NumberFormat('en-GB'|currency)`, `en-GB` timestamps). Crypto boards may format USD with `en-US` currency style — keep that local to crypto, not stock quotes.

---

## Strict coding standards

1. **No Yahoo Finance scraping** (or any undocumented scrape). Use Finnhub, Massive, Coinbase, SEC, FRED as already wired — free-tier / key-free only; never add paid providers.
2. **No invented ticks, closes, fundamentals, or forecast fills.** Missing stays missing (`—`); forecasts stay labelled research scenarios.
3. **Honesty labels are mandatory** on public and mixed modes:
   - `LIVE · CACHED` / `LIVE QUOTES (CACHED)` — serverless/REST last print with cache, **not** a tick tape
   - `SNAPSHOT` / `SNAPSHOT · DEMO DATA` / `SNAPSHOT · YYYY-MM-DD` — bundled or dated snapshot
   - `DEMO` — labelled sample / bundle fields
   - `DEMO REPLAY` — remapped sample tape prints, not live Finnhub executions
4. **Preserve soft curves and green/red up-down shading** (Standard simpler; Professional denser). Do not flatten the desk into a generic card grid unless fixing a real bug.
5. **Prefer Composer** for implementation; avoid paid model/API sprawl. Query Context7 before framework / CSS / chart library changes.
6. **Secrets only via Cursor Dashboard / Vercel / GitHub Actions secret stores.** Never paste key values into chat, commits, `site/`, client JS, or `.cursor/mcp.json`. Boolean presence checks only (`tools/check-demo-provider-keys.py`). Optional local Context7 auth: set `CONTEXT7_API_KEY` in the agent environment (not in git).
7. **Do not change website features** when the task is docs/CI-only. Keep PRs scoped.
8. **Symbol validation** — stick to existing regex intent (`^[A-Z0-9][A-Z0-9.\-:_]{0,…}$`); reject path-like input.
9. **Public vs Mac** — public host auto-demo on `*.vercel.app` / `sixth-form-stocks` hosts; Mac `8765` stays live workstation. Do not break that split.
10. **Backlog hygiene** — update `Backlog.md` when completing work; cross-check `DEVELOPMENT-ROADMAP.txt` / Project tracker notes when relevant.

### Local quality gates (existing runners)

```bash
# Offline Python regression (stdlib only; patches out live network)
python3 tests/run_all.py

# Offline Node assertions (no npm packages)
node tests/run_javascript.cjs

# Production package sanity used by PR CI (no install step — no package.json)
node --check api/*.js lib/*.js
python3 -m py_compile server.py
# plus critical site/ asset presence — see .github/workflows/ci.yml
```

### Deploy / secrets checklist

See `docs/DEPLOY-VERCEL.md`. Production is published by the Vercel Git integration; manual redeploy is Vercel → Deployments → Redeploy. Secret names only: `FINNHUB_API_KEY`, `MASSIVE_API_KEY`.

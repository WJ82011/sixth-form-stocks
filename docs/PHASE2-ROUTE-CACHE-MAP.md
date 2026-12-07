# Phase 2 — Route cache, fallback ownership, and honesty labels

Document-only map for Phase 2. Caps stay **Mac 12 / public 16**. Candle resolutions stay **Mac D/W/M+1/5/15/30/60** vs **public D/W/M**. Public tape stays **DEMO REPLAY** (no `api/tape.js`). Browser `site/cloud-host.js` fallback is **kept** until parity fixtures authorize extraction.

HTTP caching has **two layers** that can differ:

1. **`vercel.json` `headers`** — edge/CDN defaults for matching paths.
2. **Handler `res.setHeader('Cache-Control', …)`** — response headers set by `lib/*-api.js` (what clients often see from the function itself).

Where they disagree, both are listed. Prefer aligning them in a later packaging pass; do not invent ticks or weaken honesty labels to “fix” cache skew.

## Public Vercel (`api/` → `lib/`)

| Route | In-process TTL | `vercel.json` Cache-Control | Handler Cache-Control | Live owner | Fallback owner | Labels |
|-------|----------------|----------------------------|----------------------|------------|----------------|--------|
| `/api/quote`, `/api/quotes` | 60s (`quotes-api`) | max-age=30, s-maxage=60 | max-age=30, s-maxage=60 (matches TTL) | Finnhub REST quote | Snapshot / embedded `lib/demo-quotes-fallback.json` | `LIVE QUOTES (CACHED)` / `SNAPSHOT` / `DEMO` |
| `/api/news` | 600s (`news-api`) | max-age=60, s-maxage=600 | max-age=60, s-maxage=600 | Finnhub news | Snapshot `news` / `newsBySymbol` | `LIVE` vs `DEMO DATA` |
| `/api/candles`, `/api/saved-daily` | 15m Finnhub / ~6h Massive | max-age=30, s-maxage=900 | max-age=30, s-maxage=**900 if live else 120** (`candles-api` uses Finnhub TTL seconds when live) | Finnhub → Massive EOD | Snapshot `dailyBars` | `LIVE · CACHED` vs `SNAPSHOT · DEMO DATA` |
| `/api/movers` | ~6h Massive (`CACHE_TTL_MS=21600000`) | max-age=30, s-maxage=**900** | max-age=30, s-maxage=**21600 if live else 120** | Massive grouped dailies | Snapshot movers | `LIVE · CACHED` vs `SNAPSHOT` |
| `/api/ask48` | short | max-age=10, s-maxage=30 | max-age=10, s-maxage=30 | Bundle + cached quotes | Snapshot packet | DEMO / SNAPSHOT |
| `/api/intelligence` | short | max-age=**10**, s-maxage=**30** (shared with ask48) | max-age=**30**, s-maxage=**60** | Snapshot narrative; optional Massive day | Snapshot | `DEMO / SNAPSHOT`; day may cite `LIVE · CACHED` Massive |
| `/api/crypto-quote` | 15s | max-age=10, s-maxage=15 (all crypto paths) | max-age=10, s-maxage=15 | Coinbase → Finnhub | Snapshot + `lib/crypto-catalog.json` | Live vs `Bundled DEMO DATA…` |
| `/api/crypto-chart` | 60s | max-age=10, s-maxage=15 | max-age=**30**, s-maxage=**60** (non-quote branch) | Coinbase candles | Snapshot candles | same honesty as quote |
| `/api/crypto-board` | 30s | max-age=10, s-maxage=15 | max-age=**30**, s-maxage=**60** (same non-quote branch as chart) | Coinbase/Finnhub marks | Snapshot board | Live vs `Bundled DEMO DATA` |
| Tape | — | — | — | **Not on public host** | Browser DEMO REPLAY | `DEMO REPLAY` |

### Noted mismatches (especially)

- **Crypto board (and chart):** edge config advertises `10/15`; the Node handler emits `30/60` for every non-`quote` mode.
- **Movers:** edge config advertises `s-maxage=900`; the handler emits `s-maxage=21600` on live Massive responses (or `120` on snapshot/demo).

Snapshot file load uses `lib/demo-snapshot.js` (≈5 min in-memory TTL) with multi-path candidates for Vercel `includeFiles` layouts.

## Mac `server.py` (localhost:8765)

| Surface | Cache / storage | Live owner | Fallback | Labels |
|---------|-----------------|------------|----------|--------|
| `/api/quotes` | Mac session / provider budget | Finnhub (batch ≤12) | Saved workspace / local stores | Live workstation chrome; missing stays missing |
| `/api/candles` | Local / Massive / Finnhub | Finnhub + Massive; minutes allowed | Saved daily / imported history | Recorded closes; not invented |
| `/api/news` | Local | Finnhub | Saved news | Live vs saved |
| `/api/tape` | Local collector / WS | Finnhub trade marks | Recorded tape events | Locally recorded Finnhub WebSocket (not DEMO REPLAY) |
| `/api/v3/ask48`, `/api/intelligence` | Local observations | Mac AI / desk modules | Offline saved inputs | Local-observation provenance |
| Crypto (`crypto38.py`) | Local SQLite / Coinbase | Coinbase Exchange | — | Coinbase UTC candles; catalog from `lib/crypto-catalog.json` |

Mac distribution is the repo tree launched by `Start Market Desk.command` → `python3 server.py` (no separate package). `lib/crypto-catalog.json` must remain at repo `lib/` next to `crypto38.py`.

## Browser public fallback (`site/cloud-host.js`)

Owns DEMO/SNAPSHOT shapes when serverless is unhealthy or for Mac-only surfaces on the public host (workspace, live tape → DEMO REPLAY). Prefer serverless `/api/*` when healthy (`LIVE · CACHED` / `LIVE QUOTES (CACHED)`). Do not remove this layer in Phase 2 until contract parity is proven.

## Packaging notes

- Vercel `includeFiles` is a **glob** (node-glob). Prefer brace form `{a,b}` for multiple files. A bare comma-separated string is **not** a reliable multi-file glob.
- `lib/crypto-catalog.json` is also pulled in by static `require('./crypto-catalog.json')` in `lib/crypto-api.js` (file tracing). Snapshot JSON is loaded via `fs` path candidates, so `includeFiles` remains required for `site/demo/snapshot.json`.
- **Independent review (local build):** all three crypto function bundles (`crypto-quote`, `crypto-chart`, `crypto-board`) contain the demo snapshot and shared catalogue and return labelled DEMO data offline. Hosted production FS dump still not required for that claim.

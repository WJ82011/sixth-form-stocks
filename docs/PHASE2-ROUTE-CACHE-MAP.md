# Phase 2 — Route cache, fallback ownership, and honesty labels

Document-only map for Phase 2 slice 2. Caps stay **Mac 12 / public 16**. Candle resolutions stay **Mac D/W/M+1/5/15/30/60** vs **public D/W/M**. Public tape stays **DEMO REPLAY** (no `api/tape.js`). Browser `site/cloud-host.js` fallback is **kept** until parity fixtures authorize extraction.

## Public Vercel (`api/` → `lib/`)

| Route | In-process TTL | HTTP Cache-Control | Live owner | Fallback owner | Labels |
|-------|----------------|--------------------|------------|----------------|--------|
| `/api/quote`, `/api/quotes` | 60s (`lib/quotes-api.js`) | max-age=30, s-maxage=60 | Finnhub REST quote | Snapshot / embedded `lib/demo-quotes-fallback.json` | `LIVE QUOTES (CACHED)` when live; `SNAPSHOT` / `DEMO` when fallback |
| `/api/news` | 600s (`lib/news-api.js`) | max-age=60, s-maxage=600 | Finnhub company/general news | Snapshot `news` / `newsBySymbol` | `LIVE` vs `DEMO DATA` |
| `/api/candles`, `/api/saved-daily` | 15m Finnhub / ~6h Massive | max-age=30, s-maxage=900 | Finnhub candle (if entitled) → Massive EOD | Snapshot `dailyBars` | `LIVE · CACHED` vs `SNAPSHOT · DEMO DATA` |
| `/api/movers` | ~6h Massive grouped | max-age=30, s-maxage=900 | Massive grouped dailies | Snapshot movers | `LIVE · CACHED` vs `SNAPSHOT` |
| `/api/ask48` | short (CDN 10/30s) | max-age=10, s-maxage=30 | Bundle + cached quotes | Snapshot packet | DEMO / SNAPSHOT provenance on answers |
| `/api/intelligence` | short (CDN 30/60s) | max-age=30, s-maxage=60 | Snapshot narrative; optional Massive day window | Snapshot only | `DEMO / SNAPSHOT`; day may say `LIVE · CACHED` Massive close |
| `/api/crypto-quote` | 15s | max-age=10, s-maxage=15 | Coinbase REST → Finnhub crypto | Snapshot crypto + `lib/crypto-catalog.json` | Live Coinbase/Finnhub vs `Bundled DEMO DATA…` |
| `/api/crypto-chart` | 60s | max-age=30, s-maxage=60 (handler) | Coinbase candles | Snapshot candles | same honesty as quote |
| `/api/crypto-board` | 30s | max-age=10, s-maxage=15 | Coinbase/Finnhub marks | Snapshot board | Live vs `Bundled DEMO DATA` |
| Tape | — | — | **Not on public host** | Browser DEMO REPLAY from snapshot | `DEMO REPLAY` |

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

## Packaging notes (verified offline)

- Vercel `includeFiles` is a **glob** (node-glob). Prefer brace form `{a,b}` for multiple files. A bare comma-separated string is **not** a reliable multi-file glob.
- `lib/crypto-catalog.json` is also pulled in by static `require('./crypto-catalog.json')` in `lib/crypto-api.js` (file tracing). Snapshot JSON is loaded via `fs` path candidates, so `includeFiles` remains required for `site/demo/snapshot.json`.
- Hosted Vercel function **bundle contents** after deploy were **not** inspected in this slice (no production function FS dump). Offline checks: config globs resolve on-disk files; handlers `require` successfully; Mac `crypto38` loads the shared catalog.

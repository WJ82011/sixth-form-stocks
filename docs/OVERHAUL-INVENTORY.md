# Market Desk — Overhaul Inventory (Phase 1)

Generated for Phase 1. **Do not delete** live paths listed below without a later-phase inventory review.

## Boot scripts (Do not delete)
- `site/navigation.js`
- `site/market-hours.js`
- `site/chart-research.js`
- `site/ta-overlays.js`
- `site/shell43.js`
- `site/look43.js`
- `site/design.js`
- `site/desk68.js`
- `site/signal.js`
- `site/pro.js`
- `site/terminal.js`
- `site/pro-dashboard.js`
- `site/movers.js`
- `site/desk.js`
- `site/home-market-overview.js`
- `site/v3.js`
- `site/desk50.js`
- `site/overview60.js`
- `site/workspace60.js`
- `site/annotate60.js`
- `site/chart43.js`
- `site/ta-desk.js`
- `site/move44.js`
- `site/replay43.js`
- `site/practice67.js`
- `site/events42.js`
- `site/v43.js`
- `site/evidence69.js`

## Boot styles (Do not delete)
- `site/desk.css`
- `site/design.css`
- `site/v3.css`
- `site/v43.css`
- `site/pro-dashboard.css`
- `site/ta-desk.css`
- `site/evidence69.css`

## View-loader bundles (Do not delete)
Bundle keys: heatmap, screener, crypto, tape, home, intelligence, alerts, learning, company, comparison, 'forecast-lab', reports, macro, research, settings, markets, smoke
VIEW_BUNDLES keys: home, calendar, sources, overview, learning, heatmap, crypto, screener, intelligence, alerts, markets, tape, company, comparison, macro, accuracy, indicators, valuation, portfolio, forecast, news, research, reports, settings

## server.py direct imports (Do not delete without shim)
- `collector40.py`
- `coverage41.py`
- `desk.py`
- `financials.py`
- `intelligence.py`
- `journal49.py`
- `lab3.py`
- `price_alerts.py`
- `research_ai.py`
- `screening.py`
- `sec_accounts.py`
- `statements3.py`
- `workspace3.py`

## Public Vercel api → lib (Do not delete)
- `api/ask48.js`
- `api/candles.js`
- `api/crypto-board.js`
- `api/crypto-chart.js`
- `api/crypto-quote.js`
- `api/intelligence.js`
- `api/movers.js`
- `api/news.js`
- `api/quote.js`
- `api/quotes.js`
- `api/saved-daily.js`
- `lib/ask48-api.js`
- `lib/candles-api.js`
- `lib/crypto-api.js`
- `lib/intelligence-api.js`
- `lib/movers-api.js`
- `lib/news-api.js`
- `lib/quotes-api.js`

## Public vs Mac limits (document only — Phase 1 does not change caps)
| Concern | Mac `server.py` | Public `lib/*-api.js` |
|---------|-----------------|------------------------|
| Symbol regex trailing length | `{0,23}` | `{0,23}` after Phase 1 (was `{0,11}`) |
| Quote batch max | 12 | 16 (`MAX_SYMBOLS`) |
| Candle resolutions | D,W,M + intraday minutes | D,W,M only |

## Inventory-only suspects (not authorized for deletion)
- `login40.py` — Mac-only; confirm callers before any later-phase move.
- `practice67.py` — root module not imported by other root py; JS twin `site/practice67.js` is live in boot.


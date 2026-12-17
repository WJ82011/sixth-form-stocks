# Market Desk Intelligence — next major phase (proposal)

**Status:** **Approved** (William, 2026-12-17 Europe/London) — implement **Stage A only** next; Stages B–F wait for Stage A review.  
**Baseline:** `main` @ `8c0d35c` (#119 roadmap after #118 docs; Live Horizons closed at #117 / `2b7a521`: #115 Tape status, #116 Mac Overview 1D/1M/1Y, #117 1W EOD window).  
**Constraints (non-negotiable):** free-tier Finnhub + Massive Basic (+ Coinbase / SEC / FRED / World Bank already wired); honesty labels; **no invented ticks/closes**; **no Yahoo scrape**; **no paid third-party APIs**; preserve verified Live Horizons behaviour on Mac and public DEMO REPLAY.

---

## 1. Vision

Turn **Market Desk Intelligence** from a capable but fragmented research surface into an admissions-grade **institutional desk**: one coherent workflow where live (or honestly cached) market data, professional charts, withheld forecasts, company evidence, macro context, and local research tools reinforce each other — with tutor-facing honesty at every step.

**North-star demo path (extends Phase 3 walkthrough):**  
Overview (honest chart) → Heatmap → Stock Browser → Intelligence brief → Forecast Lab (withhold when earned) → Sources & health.

---

## 2. Audit snapshot (current state @ baseline)

| Area | What already works | Main free-tier / honesty limits |
|------|--------------------|----------------------------------|
| **Live data** | Mac Finnhub WS tape + REST quotes; Massive EOD; serverless `LIVE · CACHED` quotes/candles/movers/news; honesty badges; Live Horizons Tape status (#115) | Free Finnhub: no reliable US live OHLC candles; Massive Basic: EOD not tick tape; public host tape = **DEMO REPLAY**; overnight live delivery still unverified |
| **Charting** | Overview + Look43 ranges; Mac 1D session minutes / honest empty (#116); EOD-anchored 1W (#117); gaps left empty; TA overlays; compare %; UTC en-GB axes | Short intraday remains local/session-limited; candle OHLC needs entitlement or Massive/saved; Pro chrome denser but still canvas-based |
| **Forecasting** | Forecast Lab withhold when thin/unbeaten; chart purple scenario; journal / accuracy; walk-forward in `chart-research.js` | Scenarios are research labels, not tips; free history depth ~2y Massive; news must not invent prices |
| **Company intelligence** | `site/intelligence.js` + `/api/intelligence`; Ask48 (`lib/ask48-api.js`); SEC financial health; company profile/metric; events/calendar | Public packet largely snapshot-backed; Mac AI is local-only; evidence can feel split across Company / Intelligence / Research |
| **Macro** | World Bank annual UK/US (`site/macro.js` → `/api/macro`); FRED series via `/api/v3/macro` on Mac/v3 | Annual WDI lags; FRED needs Mac/v3 path; Economy view is two parallel UIs (classic + v3 card) |
| **Research tools** | Screener, heatmap, valuation, indicators, practice portfolio, reports, projects, local AI ask | Many lab3/v3 modules; admissions polish uneven; boot deferral (Phase 4) good but snapshot preload still deferred |
| **Performance / UX** | `view-loader` critical path; directory deferral; Pro vs Signal editions; soft curves + green/red | Competing headers (Phase 3 leftover); cache-bust sprawl; Professional denser but not yet “one intelligence brief” |

**Preserve explicitly:** Mac Tape session/feed/last-trade stack; Mac chart status + 1D honesty; EOD-anchored daily windows; public DEMO / DEMO REPLAY labels; no REST quote fills into empty 1D paths.

### Audit addenda (read-only inventory)

Corroborating detail from a full-surface audit (no code changed for the audit itself):

| Finding | Implication for stages |
|---------|-------------------------|
| First-paint JS ≈ **947 KB** (`tools/measure_boot_payload.py`); directory/listings already deferred (Phase 4) | Stage **F**: optional second boot tier only with contract + Playwright locks — high risk, do late |
| Edge vs handler **Cache-Control** mismatches on some crypto/movers routes (`docs/PHASE2-ROUTE-CACHE-MAP.md`) | Stage **B**: unify headers without changing honesty label semantics |
| Two forecast tracks: Overview purple = **`forecast61`/`learning40`**; Indicators exploratory = **`chart-research.js` model** | Stage **D**: one provenance object on every forecast packet; do not let exploratory model silently replace withheld/learned |
| Public Intelligence can **realign day window to Massive** while narrative stays DEMO (`lib/intelligence-api.js`) | Stage **A**: keep that split labelled; never promote DEMO narrative to LIVE |
| `cloud-host.js` remains the public fallback monolith (~2.7k lines) | Extraction stays deferred; Intelligence stages consume its contracts, do not rewrite the host |

---

## 3. Design principles for this phase

1. **Authentic data only** — missing stays `—` / withheld / empty gap.  
2. **One honesty vocabulary** — `LIVE · CACHED`, `SNAPSHOT`, `DEMO`, `DEMO REPLAY`, `SAVED`, dated as-of.  
3. **Intelligence as hub** — Company, chart, news, SEC, macro, and Ask answers should share one brief model, not five disconnected panels.  
4. **Mac workstation vs public portfolio** — deepen Mac; public stays honest demo with serverless free-tier cache.  
5. **Stageable PRs** — each stage shippable, tested offline, Safari-verifiable on Mac without breaking Live Horizons.

---

## 4. Staged roadmap

### Stage A — Intelligence Hub (company brief + Ask)

**Goal:** Make **Market Desk Intelligence** the single place to read a company with cited, dated evidence.

| Deliverable | Primary files | Acceptance criteria |
|-------------|---------------|---------------------|
| A1. Unified company brief packet | `lib/intelligence-api.js`, `server.py` intelligence path, `site/intelligence.js` | One response includes: quote honesty + as-of, last EOD close (Massive/Finnhub), profile/metric (or Unavailable), next calendar event if saved, SEC source links when present — **no invented fundamentals** |
| A2. Ask48 + MDI assistant parity | `lib/ask48-api.js`, `site/ask48.js`, `site/intelligence.js` | Same question on Intelligence and Ask48 yields the same kind/label/honesty; outside-saved-calculations stays labelled |
| A3. Evidence rail UX | `site/intelligence.js`, `site/index.html`, CSS | Fixed evidence rail: Sources · News · SEC · Chart window summary; tutor can see as-of on every block |
| A4. Regressions | `tests/test_*intelligence*`, Ask48 offline tests | Offline fixtures cover LIVE·CACHED vs SNAPSHOT vs DEMO; Live Horizons chart/tape tests still green |

**Out of scope for A:** new forecast models; new paid data; redesigning Live Tape.

---

### Stage B — Live data reliability & honesty chrome

**Goal:** Institutional confidence in what is live, cached, or missing — especially on Mac during US hours.

| Deliverable | Primary files | Acceptance criteria |
|-------------|---------------|---------------------|
| B1. Quote freshness strip on Intelligence + Overview | `site/app.js`, `site/intelligence.js`, quotes helpers | Shows provider, cache age, and `LIVE · CACHED` vs stale; never presents REST as tick tape |
| B1b. Cache-Control alignment | `vercel.json`, movers/crypto serverless helpers, `docs/PHASE2-ROUTE-CACHE-MAP.md` | Edge and handler TTLs agree; labels unchanged |
| B2. Mac collector / status clarity | `server.py`, Settings / Sources | Single Sources matrix row for Finnhub WS, Finnhub REST, Massive EOD with last success time (boolean key presence only) |
| B3. Tape ↔ Intelligence handoff | `site/tape.js`, `site/intelligence.js` | From Tape, “Open in Intelligence” carries symbol; last trade print shown as evidence with original timestamp when size &gt; 0 |
| B4. Overnight / session labels (docs + UI only if safe) | `site/market-hours.js`, HANDOFF | Session badge matches verified 23/5 + Christmas Eve rules; overnight live delivery remains labelled unverified until William confirms |

**Preserve:** #115 Tape status stack; public DEMO REPLAY unchanged.

---

### Stage C — Professional charting depth (free-tier honest)

**Goal:** Charting that feels institutional without fake density.

| Deliverable | Primary files | Acceptance criteria |
|-------------|---------------|---------------------|
| C1. Intelligence chart strip | Overview canvas reuse or shared helper | Intelligence shows the same plotted closes as Overview for the active range (1W–1Y), with identical source string and gap policy |
| C2. Multi-horizon spark / range chips | `site/intelligence.js`, chart helpers | Chips 1W / 1M / 1Y / YTD switch without inventing bars; empty → honest notice |
| C3. Compare % in Intelligence (optional watch peer) | compare path in `app.js` | Peer % overlay uses overlapping authentic closes only |
| C4. Candle mode honesty | `site/look43.js` | If OHLC unavailable, stay on line + clear “candles need daily OHLC entitlement / Massive / import” — no synthetic OHLC |

**Preserve:** #116 Mac 1D path; #117 EOD-anchored windows; no quote splice into empty 1D.

---

### Stage D — Forecasting & accuracy (research-grade)

**Goal:** Forecast Lab and Intelligence share one withheld/learned vocabulary tutors can trust.

| Deliverable | Primary files | Acceptance criteria |
|-------------|---------------|---------------------|
| D1. Intelligence forecast card | Forecast61 / journal APIs, `intelligence.js` | Shows learned path **or** explicit withhold reason (thin history / does not beat unchanged); never a decorative purple line; packet always carries method / observations / anchorDate / status / notice |
| D1b. Provenance lock vs exploratory model | `forecast61` / `learning40` vs `chart-research.js` | Indicators exploratory model must not override Forecast Lab / Overview withheld-or-learned status |
| D2. Cross-link Forecast Lab ↔ Intelligence | `site` forecast + intelligence | Same symbol; journal “last scored” summary visible on Intelligence when rows exist |
| D3. Accuracy view polish | `site/macro.js` accuracy bits / accuracy view | Clear: model error vs unchanged baseline; sample count; “not trading advice” |
| D4. News-gated language only | `chart-research.js` headlineSignal | Headlines may annotate narrative; **must not** move scenario prices (already enforced — keep locked in tests) |

---

### Stage E — Macro & cross-asset context

**Goal:** Economy context that sits beside a company brief without pretending to be live policy rates.

| Deliverable | Primary files | Acceptance criteria |
|-------------|---------------|---------------------|
| E1. Unify Economy entry | `site/macro.js`, `site/v3.js` macro card | One Economy view with clear sections: World Bank annual (UK/US) + FRED (Mac) / bundled DEMO on public |
| E2. Intelligence “macro strip” | intelligence packet | 2–4 dated series (e.g. CPI, unemployment, policy proxy) with source URL + observation date; missing → blank |
| E3. Honesty copy | UI strings | Explicit: annual/monthly observations ≠ live tick; not BoE/Fed live rate unless series is that rate |

**Free sources only:** FRED (key-free public API where already used), World Bank WDI — no paid macro terminal.

---

### Stage F — Research workspace & institutional UX

**Goal:** Admissions polish — calm chrome, fast boot, Professional density that still reads as Market Desk.

| Deliverable | Primary files | Acceptance criteria |
|-------------|---------------|---------------------|
| F1. Phase 3 chrome calm-down | look43 / shell / competing headers | First viewport of Intelligence and Overview: one composition, brand-consistent, no duplicate hero headers |
| F2. Guided demo step: Intelligence | tutor walkthrough in `app.js` | Walkthrough inserts Intelligence between Browser and Forecast with honest DEMO copy |
| F3. Performance | `view-loader.js`, optional snapshot strategy | Intelligence first open &lt; budget to be measured; no cold Overview directory fetch regression |
| F4. Evidence pack export | existing evidence export paths | One-page Intelligence brief HTML/CSV with honesty header for admissions |
| F5. Accessibility | focus, aria on new rails | Keyboard path through Ask + evidence; motion-safe |

---

## 5. Suggested delivery order

```
A (Hub) → B (Live honesty) → C (Charts in Intelligence) → D (Forecast card)
        ↘ E (Macro strip) can parallel C after A
        ↘ F (UX/demo) continuous polish, hard gate before admissions showcase
```

Each stage = **one PR series** (or stacked PRs), Safari checklist on Mac, offline JS/Python green, Live Horizons browser smoke still green.

---

## 6. Explicit non-goals

- Paid market-data upgrades or new vendor SDKs  
- Yahoo / undocumented scrapes  
- Invented intraday candles or forecast fills  
- Replacing Live Horizons Tape / chart honesty with “always looks full” charts  
- Bundler / React rewrite (stay vanilla `site/` + `server.py` + Vercel `api/`/`lib/`)

---

## 7. Success metrics (admissions-facing)

1. Tutor can open Intelligence on AAPL and explain **what is live vs saved vs demo** in under a minute.  
2. Chart ranges 1D / 1W / 1M / 1Y remain consistent with verified Live Horizons behaviour.  
3. Forecast card either shows a withheld reason or a dated learned path — never a silent fake.  
4. Public Vercel desk never claims Mac WS tape; DEMO REPLAY stays labelled.  
5. Offline suites + Chromium smoke stay green on every stage PR.

---

## 8. Approval checklist

- [x] William approves overall vision and stage order (A→F)  
- [x] Overnight live proof stays docs-only until separately verified  
- [x] Public vs Mac emphasis: Mac-deepen first, public honesty parity each stage  
- [x] Stage A implementation branch: `cursor/mdi-stage-a-hub-e9c8` (draft PR — **do not merge until William reviews**; do not begin Stage B)

**Stage A ships for review; later stages stay gated.**

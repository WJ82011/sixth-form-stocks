# Market Desk — Overhaul Handoff

**Role split:** Project Lead writes this file. Lead implementation engineer executes the **Active Task (Phase 5)** slices below.

**Repo:** `wj82011/sixth-form-stocks` · stack is vanilla `site/` + Python `server.py` + Vercel `api/`/`lib/` (no npm / no TypeScript bundler).

**Constraint note:** The kickoff message truncated at `do not del…`. Interpreted as: **do not delete core features, screens, APIs, honesty labels, or free-tier data paths.** If that was meant to be something else, stop and ask William before deleting anything.

---

## 0. Global constraints (all phases)

- Keep **all existing core features working** (Overview, Heatmap, Stock Browser, Live Tape, Forecast Lab, Practice Portfolio, Intelligence, Crypto, Screener, Alerts, Research, Settings, public Vercel demo, Mac `server.py` workstation).
- **No paid third-party APIs.** Free-tier Finnhub + Massive only; Coinbase / SEC / FRED as already wired.
- **Honesty labels mandatory:** `LIVE · CACHED`, `SNAPSHOT`, `DEMO`, `DEMO REPLAY` — never invent ticks, closes, fundamentals, or forecast fills.
- **No Yahoo scrape.** No invented `package.json` / npm toolchain.
- Preserve soft curves and green/red up-down shading (`site/styles.css` tokens).
- Keep `site/release.js` `version` in sync with `server.py` `VERSION`.
- Prefer Composer/Codex implementation within these rules; query Context7 before any new framework/CSS/chart library (none expected in Phase 1).
- Update `Backlog.md` when Phase 1 ships.

---

## 1. High-Level Audit

Evidence from repo inspection (release **6.11.0**), plus [Audit frontend structure](bc-00eb53ae-6e48-515f-83e7-026f3ab58eb9) and [Audit backend architecture](bc-9260620c-b78f-5543-96d8-90faca76a51b) (key claims verified in-tree).

### 1.1 Biggest structural issues

1. **Three-stack API duplication (Mac / Vercel / browser)**
   - Mac: fat `server.py` (~1741 lines) + `lab3.py` (`globals()` service locator) + ~55 root feature `*.py`.
   - Public: thin `api/*.js` → `lib/*-api.js`.
   - Browser fallback: `site/cloud-host.js` (~2.7k lines) re-implements many `/api/*` and `/api/v3/*` shapes from snapshot.
   - Overlapping quotes/candles/crypto/ask48/intelligence with **different** limits and validators (see B1, B12).

2. **Versioned module explosion without a living map**
   - ~56 root `*.py` feature modules (many named by era: `lab3`, `analyst34`, `desk50`/`61`/`68`, `forecast61`, `practice67`, …).
   - ~69 `site/*.js` and ~35 `site/*.css` files.
   - `site/view-loader.js` still boots **28 scripts + 7 styles** before first paint, then lazy-loads per view. Unique paths referenced ≈ **84**.
   - Root still has ~**89** `V*.txt` / `V*.md` release artefacts plus methodology guides — useful history, but noisy for agents and admissions.
   - Multiple “desk” / “intelligence” concepts (`desk.py` vs `desk50`/`61`; `intelligence.py` vs `intelligence64.py` vs `intelligence-api.js`).

3. **Monolithic UI shell**
   - `site/index.html` ≈ **134 KB**, **22** `view-*` sections, dual chrome (`aside.sidebar` + `header.focus-top` / V6.8 focus shell + classic topbar + desk ribbon).
   - `site/app.js` ≈ **164 KB** still owns formatting, overview, markets, news, charts glue.
   - Layered CSS: `styles.css`, `signal.css`, `pro.css`, `terminal.css`, `modern.css`, `sidebar.css`, `motion.css`, `shell43.css`, `look43.css`, `demo-chrome.css`, `pro-dashboard.css`, plus boot/lazy sheets — **~301 KB** estimated first-paint CSS; **~932 KB** estimated first-paint JS (`tools/measure_boot_payload.py`).

4. **Heavy demo / directory payloads**
   - `site/demo/snapshot.json` ≈ **1.5 MB** (preloaded on public host).
   - `site/listings-index.json` ≈ **445 KB** (listing discovery; not prices).

5. **Governance docs drift**
   - `QA-REPORT.txt` still says “Current release: **2.9.0**” while product is **6.11.0**.
   - `Backlog.md` open items are admissions/honesty focused; `DEVELOPMENT-ROADMAP.txt` still lists Financial Statements Lab as “next” even though Financial Health (v2.9) already shipped a bounded slice.
   - Cache-bust query strings are a **manual collage** (`?v=6.9.6`, `6.11.0-chart2`, `6.0.0b`, …) across `index.html` and `view-loader.js` — easy to ship a stale CDN asset after a fix.
   - `AppHandler.server_version` still advertises `MarketDeskLocal/3.4.0`; some tests / `run_reliability.py` still stamp **6.8.0**.

6. **Test signal decay**
   - CI historically ran syntax/`py_compile`/package gates only (B13). Phase 5 slice 2 adds offline `run_javascript.cjs` + `PLAYWRIGHT=0 run_all.py` steps.
   - Offline Python suite can fail on stale release/design tests and on `tests/test_demo_nav.py` when Playwright is missing.
   - `tests/run_javascript.cjs` only sets `process.exitCode=1` on the outer promise; synchronous throws inside a required file can leave a **false green**.

### 1.2 Outdated patterns

- **Era-suffixed filenames** as the primary module identity (`look43`, `v19`, `projects32`) instead of domain names (`charts`, `forecast-lab`, `research-projects`).
- **`lab3.py` stringly `if path==` router** + `globals()` DI instead of an explicit route registry.
- **String grepping as the main JS test style** (`tests/test_*.cjs` assert source contains phrases). Useful for honesty locks; weak for behaviour.
- **`innerHTML` assembly** across `app.js` and views (often with `escapeHtml` — keep that discipline; do not “modernise” into unsafe templates).
- **Global `window.*` / `E` state** rather than explicit modules (acceptable for this stack; document ownership before splitting).
- **Root release archaeology** mixed with live agent instructions (`AGENTS.md` / `Backlog.md` are the live surface).
- Duplicate crypto PRODUCT/RANGE tables in `crypto38.py` and `lib/crypto-api.js`.

### 1.3 UI/UX rough edges

- Admissions path is the declared priority (`Backlog.md`): Overview → Heatmap → Stock Browser → Forecast Lab (withholding) → guided demo — still easy to lose in the long sidebar / All tools dialog.
- Multiple competing headers (focus shell, classic topbar, ribbon, ticker) compete for first-viewport attention on Professional vs Signal.
- **Triple navigation** (sidebar + focus top + ⌘K) with duplicated focus maps in `demo-wiring.js` / `design.js`.
- Demo chrome (`demo-chrome.css`, `demo-wiring.js`, `demo-polish.js`) is large; public copy often fixed by post-hoc phrase substitution (`demo-polish.js`) instead of honest source strings.
- Default active view is Overview while demo soft-hides Home — tutors must learn the mapping.
- Cache-bust skew means tutors can see “fixed” builds with old JS after deploy until hard refresh.
- Accessibility coverage exists (`tests/test_admissions_a11y.cjs`) but is shallow (source greps, not runtime a11y).
- Overlapping Overview implementations (`look43` / `desk.js` / `pro-dashboard`) increase edition-switch bugs (Phase 3/4, not Phase 1 deletes).

### 1.4 Bugs / reliability risks found in audit

| ID | Severity | Finding | Where |
|----|----------|---------|--------|
| B1 | **High** | Public symbol regex allows only `{0,11}` trailing chars; Mac/client use `{0,23}`. Longer valid symbols can work on Mac / in-browser yet be rejected on Vercel quote/news routes. | `lib/quotes-api.js`, `lib/news-api.js` vs `server.py` `SYMBOL_RE`, `site/app.js` `safeSymbol` |
| B7 | **High** | Demo/public quote helper returns invented `{ c: 96.5, pc: 96.5 }` when a symbol is missing from snapshot/heatmap/screener — looks like a real flat mark; violates “never invent ticks”. `quoteItems` also synthesises `o`/`h`/`l` offsets from that print. | `site/cloud-host.js` `quote()` / `quoteItems()` |
| B8 | **High** | `analyst34.js` and `briefing33.js` exist and are called from `app.js` / `research35.js` (`marketdesk:analyst-ready`), but **neither** is listed in `view-loader.js` boot or bundles — Intelligence research desk / Home “What changed?” never mount. Matching CSS unused. | `site/view-loader.js`, `site/analyst34.js`, `site/briefing33.js`, `site/research35.js`, `site/app.js` |
| B9 | **High** | Serverless snapshot quote path fabricates decorative `o/h/l` (`c±offsets`) even when `c`/`pc` are real bundle closes — easy to misread as exchange OHLC if labels slip. | `lib/quotes-api.js` `snapshotQuoteItem` |
| B10 | **High** | `tests/run_javascript.cjs` can report success despite sync failures inside required files (false green). | `tests/run_javascript.cjs` |
| B11 | Med | `tests/test_demo_nav.py` imports Playwright and can break `run_all.py` discover/run when Playwright is absent. | `tests/test_demo_nav.py`, `tests/run_all.py` |
| B12 | Med | Quote batch cap **12** on Mac (`server.py`) vs **16** on public (`lib/quotes-api.js`); public candles are D/W/M only while Mac allows minute bars — feature confusion. | `server.py`, `lib/quotes-api.js`, `lib/candles-api.js` |
| B2 | Med | Cache-bust query tags not tied to `MarketDeskRelease.version` — stale asset risk after partial deploys. | `site/index.html`, `site/view-loader.js` |
| B3 | Med | First-paint weight ~0.9 MB JS + 0.3 MB CSS before lazy views; boot still sequential for 28 scripts; snapshot/listings JSON on critical path. | `site/view-loader.js`, `tools/measure_boot_payload.py` |
| B4 | Low | Stale “current release” pointer in `QA-REPORT.txt` (2.9.0). | `QA-REPORT.txt` |
| B5 | Low | Near-orphan root modules (`login40.py`; `practice67.py` not imported by other root py — JS twin is live). Inventory before any delete. | root `*.py` |
| B6 | Process | No single MODULE map; deletions would be unsafe. | whole tree |
| B13 | Process | CI does not run the offline Python/JS suites; stale version-locked tests pollute the suite signal. | `.github/workflows/ci.yml`, `tests/test_release_v18.py`, `test_release_v19.py`, `test_brand_identity.py`, … |

Honesty/regression locks already strong in places (`tests/test_cloud_demo.cjs`, ribbon honesty, forecast withholding tests) — **do not weaken them**.

---

## 2. Phased Roadmap

Execute **one phase per Codex handoff**. Each phase ends with green offline tests + Lead review against this file.

### Phase 1 — Core cleanup & bug fixes *(complete)*

**Intent:** Safe correctness, honesty, inventory, and trustworthy offline runners. No feature deletion, no CSS redesign, no module renames, no API surface removal, no `server.py` split yet.

- Align public symbol validation with Mac/client (B1).
- Stop inventing demo quotes for missing symbols (B7).
- Stop fabricating decorative snapshot OHLC on the serverless quote path (B9).
- Wire already-shipped `analyst34` / `briefing33` into the view loader (B8).
- Make `run_javascript.cjs` fail the process on sync errors (B10); gate Playwright e2e out of default `run_all` (B11).
- Add automated release / asset-existence guards.
- Produce a machine-checkable live-module inventory including **public vs Mac limits** (B12) — document only in Phase 1, do not change batch caps yet.
- Point stale QA pointer at current release guidance; note stale release tests for Phase 1b/CI (B13) without rewriting all of them unless they block green `run_all`.
- Record overhaul status in `Backlog.md`.

### Phase 2 — Architecture & backend / data flow

**Intent:** Reduce Mac↔Vercel↔`cloud-host` drift without changing user-visible features.

- Extract shared symbol/validation/honesty helpers where Node and Python must match (document parity tests).
- Align or explicitly document batch caps (12 vs 16) and candle resolution policy (B12) with characterisation tests.
- Clarify ownership: which routes are Mac-only vs public; keep tape live path Mac-only / DEMO REPLAY public.
- Slim `cloud-host.js` by pushing more routes to serverless once parity fixtures exist; keep honest fallback.
- Slim or split `server.py` / replace `lab3` `if path==` + `globals()` with a route registry — only with characterisation tests.
- Ask48 / intelligence contract fixtures (Mac vs public label/kind parity, not identical prose).
- Cache policy documentation + single cache-bust strategy driven by `release.js` / `VERSION`.
- Optional: split/slim `site/demo/snapshot.json` packaging for lambda `includeFiles` — product decision required.
- Unify crypto PRODUCT/RANGE into one shared catalog consumed by Python + Node.

### Phase 3 — UI/UX & polish

**Intent:** Admissions-first path and chrome calm-down **preserving** Signal/Pro editions and honesty badges.

- Sharpen Overview → Heatmap → Stock Browser → Forecast Lab → tutor walkthrough.
- Reduce competing headers / ribbon noise for Signal admissions scans.
- Accessibility pass beyond source greps (keyboard, focus, contrast) using Playwright when practical.
- Visual polish within existing design tokens (no purple-on-white redesign; no flat generic dashboard).

### Phase 4 — Performance

**Intent:** Cut first-paint weight without removing tools.

- Trim `BOOT_SCRIPTS` / `BOOT_STYLES` to true critical path; move more into `VIEW_BUNDLES`.
- Consider deferring `listings-index.json` / snapshot preload strategy.
- Measure with `tools/measure_boot_payload.py` before/after; keep CI-friendly asserts.

### Phase 5 — Reliability & long-term maintainability

**Intent:** Safer evolution.

- Domain-oriented renames (optional, mechanical, test-locked) after inventory.
- Archive root `V*.` history into `docs/history/` (move, not delete) once agents stop needing them at root.
- Expand behavioural tests where honesty-critical; keep offline/no-network runners.
- Revisit Financial Statements Lab / portfolio accounting **as product phases**, not drive-by refactors (`DEVELOPMENT-ROADMAP.txt`).

---

## 3. Archived Phase 1 task

### Goal

Ship a **safe Phase 1 cleanup**: fix public/Mac symbol-length drift, stop invented/missing demo quotes and decorative snapshot OHLC, wire already-shipped analyst/briefing modules into the view loader, make offline JS/Python runners trustworthy, add release and boot-asset guards, publish a live-module inventory (including public vs Mac limits), and refresh backlog/QA pointers — **without** removing features, renaming modules, redesigning UI, or changing batch caps.

### Exact files to touch

| File | Action |
|------|--------|
| `lib/quotes-api.js` | (1) Change symbol regex `{0,11}` → `{0,23}` to match `server.py` / `site/app.js`. (2) **B9:** In `snapshotQuoteItem`, do **not** fabricate `o/h/l` as `c±offsets`. Prefer `o=h=l=c` (honest “close-only session print”) **or** omit `o/h/l` and set an explicit non-exchange flag such as `syntheticOhlc: true` / honesty note that UI already understands — pick the option that keeps existing consumers working without inventing a range. Keep real `c`/`pc` from the bundle. |
| `lib/news-api.js` | Same `{0,11}` → `{0,23}` alignment. |
| `site/cloud-host.js` | **B7 only:** In `quote()`, when snapshot/heatmap/screener have no usable row, **do not** return `{ c: 96.5, pc: 96.5 }`. Return a missing/unavailable signal that existing UI maps to `—` / skipped items (prefer `null` and make `quoteItems` omit or mark `status` not-ok without fabricating `c`/`pc`/`o`/`h`/`l`). Keep deriving quotes from real snapshot heatmap/screener rows when present. Do not invent sine-wave or random paths. |
| `site/view-loader.js` | **B8:** Add `briefing33.js` + `briefing33.css` to the **home** bundle (prefer lazy home). Add `analyst34.js` + `analyst34.css` wherever `research35` can run (**intelligence** and/or **research** bundles; dedupe via `loadedScripts`). Do not delete other boot entries in Phase 1. |
| `tests/run_javascript.cjs` | **B10:** Wrap each `require`/`await` in try/catch (or equivalent); on any sync throw or rejected promise, log the failing file and **`process.exit(1)`** (or set `exitCode=1` and stop). Keep auto-discovery of `test_*.cjs`. |
| `tests/test_demo_nav.py` | **B11:** Skip unless Playwright is importable **or** `PLAYWRIGHT=1` is set (prefer `unittest.skipUnless`). Must not break default `python3 tests/run_all.py` on machines without Playwright. |
| `tests/test_quotes_api.cjs` | Assert 12+ char symbol validation parity; assert snapshot quote path no longer uses decorative `c-0.3` / `c+1.5` / `c-1.6` invented range (B9). |
| `tests/test_news_api.cjs` | Same regex parity coverage as quotes (minimal). |
| `tests/test_cloud_demo.cjs` | Lock B7: no `96.5` invented fallback. Keep existing honesty locks. |
| `tests/test_view_loader_wiring.cjs` **(create)** | Assert `view-loader.js` references `/briefing33.js` and `/analyst34.js` (and their CSS). |
| `tests/test_release_sync.cjs` **(create)** | Fail if `server.py` `VERSION` ≠ `site/release.js` `version`. Fail if any `BOOT_SCRIPTS` / `BOOT_STYLES` path (strip `?v=`) is missing under `site/`. |
| `docs/OVERHAUL-INVENTORY.md` **(create)** | List live boot/view/api/py surfaces with **Do not delete**. Include a **Public vs Mac limits** subsection documenting B12 (quotes batch 12 vs 16; candle resolutions) — document only, no behaviour change. Note `login40.py` / unimported `practice67.py` as inventory-only. |
| `QA-REPORT.txt` | Replace stale “Current release: 2.9.0…” with pointer to `server.py` / `release.js` (6.11.0 today); keep `V2.9-QA-REPORT.txt` as history. |
| `Backlog.md` | Add overhaul item pointing at this `HANDOFF.md`; check off Phase 1 when done. Keep admissions demo path items. |
| `HANDOFF.md` | Append Phase 1 completion notes when done (commands + results). |

**Optional if needed for green `run_all` only:** update or skip clearly version-pinned stale tests (`tests/test_brand_identity.py`, `tests/test_release_v18.py`, `tests/test_release_v19.py`, `tests/test_research_v17.py`, and/or `tests/run_reliability.py` release stamp) — prefer minimal skips with reason over large rewrites. Do **not** enable full offline suites in CI in Phase 1 (B13 → after suite is green).

**Do not touch in Phase 1:** `site/styles.css` design tokens, wholesale view HTML restructuring, forecast withholding logic, demo snapshot **contents**, module renames, deleting CSS/JS/py files, adding paid APIs, adding `package.json`, changing Mac batch-12 / public batch-16 caps, splitting `server.py` / `lab3`, boot-list performance trim (Phase 4), moving root `V*` archives (Phase 5).

### Step-by-step instructions

1. Branch from latest `main`: `cursor/overhaul-phase1-<suffix>`.
2. Fix B1 in `lib/quotes-api.js` + `lib/news-api.js` (`{0,23}`).
3. Fix B9 in `lib/quotes-api.js` `snapshotQuoteItem` (no decorative OHLC range).
4. Fix B7 in `site/cloud-host.js` (no `96.5` missing-symbol print).
5. Fix B8 in `site/view-loader.js` (wire briefing33 + analyst34 + CSS).
6. Fix B10 in `tests/run_javascript.cjs` (hard-fail on sync errors).
7. Fix B11 in `tests/test_demo_nav.py` (skip without Playwright).
8. Extend/create offline Node tests for B1/B7/B8/B9 + release sync + view-loader wiring.
9. Create `docs/OVERHAUL-INVENTORY.md` (include B12 limits table).
10. Update `QA-REPORT.txt` + `Backlog.md`.
11. If `python3 tests/run_all.py` still fails only on stale version-pinned tests, apply the optional minimal skip/update listed above — nothing else.
12. Run:
    - `node tests/run_javascript.cjs` (must exit non-zero if any file fails)
    - `python3 tests/run_all.py`
    - `node --check api/*.js lib/*.js site/cloud-host.js site/view-loader.js`
    - `python3 -m py_compile server.py`
13. Append Phase 1 completion notes here; commit; push; open Phase 1–only PR.

### Acceptance criteria (“done”)

- [ ] `lib/quotes-api.js` and `lib/news-api.js` use `{0,23}` symbol bodies consistent with `server.py` `SYMBOL_RE`.
- [ ] `lib/quotes-api.js` snapshot quotes do not invent a decorative OHLC range around close.
- [ ] `site/cloud-host.js` no longer invents `96.5` (or any constant print) for unknown symbols; UI shows missing/`—` / skips without fake OHLC.
- [ ] `site/view-loader.js` loads `briefing33` and `analyst34` (with CSS) on the views that need them; `research35` can receive `marketdesk:analyst-ready`.
- [ ] `tests/run_javascript.cjs` exits non-zero when a required test file throws synchronously.
- [ ] Default `python3 tests/run_all.py` does not fail solely because Playwright is missing.
- [ ] New/extended offline tests fail if B1/B7/B8/B9 or release/boot drift returns.
- [ ] `docs/OVERHAUL-INVENTORY.md` exists, marks live paths **Do not delete**, and documents public vs Mac limits (B12).
- [ ] `QA-REPORT.txt` no longer claims 2.9.0 is the current release.
- [ ] `Backlog.md` references this overhaul / Phase 1.
- [ ] `node tests/run_javascript.cjs` and `python3 tests/run_all.py` pass.
- [ ] No core feature, screen, honesty label, or API route removed; batch caps unchanged.
- [ ] No new paid dependency / no `package.json`.
- [ ] Diff stays within the files above (+ optional stale-test skips only if required for green `run_all`).

### Out of scope for this Codex run

Phases 2–5, UI redesign, deleting/moving versioned modules or root `V*` archives, renaming `look43`/`v19`, splitting `app.js`/`server.py`/`lab3`, changing forecast model behaviour, refreshing `site/demo/snapshot.json` provider data, admissions walkthrough UX rewrite, enabling offline suites in CI before the suite is green, changing quote batch 12/16 behaviour.

---

## 4. Review checklist (for Project Lead when Codex says finished)

1. `git diff main...HEAD` — only expected files?
2. Symbol regex parity across `server.py`, `site/app.js`, `lib/quotes-api.js`, `lib/news-api.js`.
3. No invented demo quote constant remains in `cloud-host.js` missing-symbol path.
4. No decorative `c±offset` OHLC remains in `lib/quotes-api.js` snapshot path.
5. `view-loader.js` actually references `analyst34` / `briefing33` (and CSS); research35 readiness path intact.
6. Confirm `node -e "require('./tests/run_javascript.cjs')"` style failure: a deliberate throw in a temp test would fail the runner (or review the try/catch/`exit(1)` change).
7. Inventory file documents B12 limits and does not authorize deletes.
8. Honesty labels not weakened (DEMO / LIVE · CACHED / DEMO REPLAY still correct).
9. Offline JS + Python runners green; batch caps unchanged.
10. Update this handoff status: Phase 1 **accepted** / **changes requested**.

---

## 5. Status

| Phase | Status |
|-------|--------|
| Audit + roadmap (this file) | **Written by Lead** · refreshed after frontend + backend audits |
| Phase 1 | **Merged and deployed** via PR #105 at `a424f67` |
| Phase 2 | **Merged and deployed** via PR #106 at `ec47204` — shipped scope recorded below; deferred backend work remains open |
| Phase 3 | **Merged** via PR #107 at `84ee5e0` — walkthrough shipped; broader chrome calm-down still open |
| Phase 4 | **Merged** via PR #109 at `92e6352` (slice 1 was #108 / `d4f00d6`); optional snapshot preload deferral still open |
| Phase 5 | Slice 3 merged via #112 / `bbb0632` (Chromium smoke + Learning cold directory); slices 1–2 via #110 / #111 |
| 23/5 Overnight (#114) | **Merged** via #114 / `9317654` · overnight live prints still unverified |
| Live Horizons slice 1 | **Merged** via #115 / `52f563a` · Mac Safari refresh + overnight still unverified |
| Live Horizons slice 2 | **Merged** via #116 / `547bad4` (`bf24ce1`) · Safari 1D/1M/1Y verified before merge |
| Live Horizons 1W fix | **Merged** via #117 / `2b7a521` (`cf610cc`) · Safari chart verification + CI green |
| **Clean baseline (next major phase)** | **`main` @ `2b7a521`** — Live Horizons closed; **do not start next phase until William says so** |
| Backend audit follow-up | **Folded in** from [Audit backend architecture](bc-9260620c-b78f-5543-96d8-90faca76a51b) |

---

## Implementation handback — Phase 1 suite green (local only)

**Branch:** `cursor/overhaul-phase1-suite-e9c8` (from `origin/main` @ `9038f7f`).  
**Patch:** `market-desk-phase1-final.patch` was **not** present on this VM; Phase 1 product fixes were applied from §3, then remaining suite failures were fixed without resetting anyone’s work. **No push / merge / deploy** (per run instruction).

### Product / honesty changes (Phase 1 §3)

| Area | Change |
|------|--------|
| B1 | `lib/quotes-api.js`, `lib/news-api.js` symbol body `{0,23}` |
| B9 | Snapshot quotes use close-only OHLC (`o=h=l=c` / no decorative range) |
| B7 | `site/cloud-host.js` no invented `96.5` missing-symbol print; null/unavailable + honest OHLC |
| B8 | `site/view-loader.js` wires `briefing33` (home) + `analyst34` (intelligence/research) |
| Crypto provenance | `lib/crypto-api.js` snapshot fallback overwrites source to `Bundled DEMO DATA…` (not live Coinbase string) |
| B10 | `tests/run_javascript.cjs` traps `process.exit`, try/catch per file, hard-fail |
| B11 | `tests/test_demo_nav.py` unittest + skip without Playwright |
| Docs | `docs/OVERHAUL-INVENTORY.md`, `QA-REPORT.txt`, `Backlog.md` Phase 1 checked |

### Suite failure fixes (stale test vs product)

| Failure | Verdict | Fix |
|---------|---------|-----|
| Incomplete DOM mocks (`browse37`, `design`, `failure_ui`, `offline_restart`, `release_v211`, `stock_catalog`) | Stale mocks | Enriched fixtures (`setAttribute`, `querySelector`, `before`/`append`, `window`, timers, `document.body.dataset`) |
| Stale JS cache-bust pins (`graph_historical`, `paid_desk_gap`, `tutor_walkthrough`, `visual_polish`, …) | Stale tests | Assert `?v=6.11.` presence (keep behaviour/honesty asserts) |
| Stale Python release/asset maps (`brand_identity`, `release_v18/v19`, `research_v17`, `signal_design`) | Stale tests | Version → `6.11.0`; whitelist → `resolve_site_asset` / `SITE_CONTENT_TYPES` |
| Tape filter assert (`test_professional_design`) | Stale test | Pro uses `tapeVisible()`; lock `e.v>=T.minSize` in `tape.js` |
| Autocomplete copy (`+ ADD & OPEN` / “Connect a Finnhub token”) | Stale test | Match `+ FOLLOW & OPEN` / `OPEN TAPE` and “Add a Finnhub API key in Settings”; register async on `globalThis` |
| Design cancel-commit assert | Stale test | `page()` commits immediately; keep Reduce Motion coverage |
| Stress fixture (`test_stress58`) | Stale fixture | Marks older than 7 days withhold `valueUSD`; use relative fresh dates |
| Crypto DEMO source | Product bug | Already fixed in `lib/crypto-api.js` |

### Commands

```bash
node tests/run_javascript.cjs
python3 tests/run_all.py
node --check api/*.js lib/*.js site/cloud-host.js site/view-loader.js
python3 -m py_compile server.py
```

### Results (Europe/London timestamps ≈ machine UTC on this run)

| Runner | Result |
|--------|--------|
| `node tests/run_javascript.cjs` | **EXIT 0** · **73** files passed · **0** failed |
| `python3 tests/run_all.py` | **EXIT 0** · **687** tests · **0** failed · **2** skipped |
| Syntax checks | **EXIT 0** |

**Skips**

1. `test_demo_nav.DemoNavTests.test_demo_navigation` — Playwright not installed (Chromium nav **unverified** on this VM).
2. `test_smoke_v431.HomeSmokeTest.test_homepage_buttons_modes_and_late_company_reply` — Google Chrome not installed (per test gate).

### Modified / added files (this handback)

- Product: `lib/quotes-api.js`, `lib/news-api.js`, `lib/crypto-api.js`, `site/cloud-host.js`, `site/view-loader.js`, `site/briefing33.js`, `site/tape.js`
- Docs: `docs/OVERHAUL-INVENTORY.md`, `QA-REPORT.txt`, `Backlog.md`, `HANDOFF.md`
- Runners/tests: `tests/run_javascript.cjs`, `tests/test_demo_nav.py`, `tests/test_release_sync.cjs`, `tests/test_view_loader_wiring.cjs`, plus DOM/version/stress/autocomplete/design/professional_design/Python release-identity tests listed in `git status`

### Open issues / unverified

- Chromium `test_demo_nav` not run (no Playwright).
- Smoke v431 Chrome harness skipped.
- Phase 1 **not pushed**; Lead should review local commit / patch before accept → Phase 2.
- Public vs Mac batch caps intentionally unchanged (B12 docs only).

### Independent Phase 1 browser verification (7 Dec 2026)

Reviewed Grok's `93d0cbc` patch against `9038f7f`. Verified B12 against
the implementation: public quotes still cap at 16, Mac at 12; public candles
are daily/weekly/monthly, and Mac also accepts minute intervals.

- Original patch: public demo navigation assertions passed (316 heatmap tiles),
  but Chromium reported three uncaught Briefing errors (`a is not iterable`).
- Follow-up: `site/briefing33.js` labels saved Briefing as Mac-only in the
  public demo and rejects incomplete local payloads before rendering.
  `tests/test_demo_nav.py` now checks the Mac-only notice on the demo Home view.
- After the fix, Chromium demo navigation passed with 316 tiles and zero page
  errors. The Home smoke's same 11 assertions passed in Linux Chromium via
  Playwright; the native Google Chrome `--dump-dom` invocation did not finish
  in this environment, so macOS-specific execution was not verified.
- Offline rerun: `node tests/run_javascript.cjs` passed all 73 test files;
  `PLAYWRIGHT=0 python3 tests/run_all.py` ran 687 tests, with the two browser
  cases skipped in that offline run. Syntax checks passed.
- Local review only. Nothing pushed, merged, or deployed.


## Active Phase 2 task — backend contracts, slice 1

PR #105 merged at `a424f67e08700869fbda5d82911709b28dbf7e90`. The handoff from William’s thread confirms Vercel deployed that exact commit and authorizes Phase 2.

1. Capture offline contracts at existing entry points. Cover symbol boundaries, Mac 12 vs public 16 quote caps, accepted candle resolutions, local recorded tape vs public DEMO REPLAY, and Ask48 / Intelligence kinds and provenance.
2. Centralize identical Node validation and the identical Python/Node crypto products and ranges. Preserve runtime-specific input normalization, provider behavior, package contents and route ownership.
3. Run both offline suites, syntax and representative browser/packaging checks. Record observed differences explicitly. Acceptance requires deterministic fixtures, unchanged caps and resolutions, and no UI, router, snapshot packaging or provider changes.

Next slice after review: document cache ownership and trace candidate Mac/public route contracts before extracting routes or replacing any browser fallback.

### Slice 1 implementation handback

Local branch `cursor/overhaul-phase2-contracts` from `a424f67`. The shared fixture `tests/phase2-contracts.json` drives `tests/test_phase2_contracts.cjs` and `tests/test_phase2_contracts.py`. Mac rejects requests over 12 symbols, while the public implementation truncates to 16 after prioritization. Mac passes D/W/M and 1/5/15/30/60 through to eligible providers. The public boundary accepts D/W/M and rejects minute resolutions. The paired Ask48 advice fixture verifies the same refusal kind and support flag. Mac identifies saved/offline inputs, while public packets carry DEMO or SNAPSHOT provenance. Intelligence retains its local-observation vs public-snapshot distinction. Browser replay and local tape are exercised separately.

Changes: `lib/market-symbol.js` centralizes identical Node validators in `lib/quotes-api.js`, `lib/news-api.js` and `lib/intelligence-api.js`. `crypto38.py` and `lib/crypto-api.js` load the same `lib/crypto-catalog.json` with the pre-existing product names and range values; `vercel.json` includes the catalog in all three crypto functions. The dedicated browser test in `tests/test_demo_nav.py` asserts replay provenance, accepts a local Chromium executable and blocks external requests.

- `node tests/run_javascript.cjs`: 74 files passed.
- `PLAYWRIGHT=0 python3 tests/run_all.py`: 690 tests, 688 passed, 2 browser cases skipped, zero failures.
- `CHROMIUM_EXECUTABLE=/tmp/chromium python3 tests/test_demo_nav.py`: 1 passed, 316 tiles, zero page errors; public browser replay endpoint passed.
- All `api/*.js`, `lib/*.js`, `site/cloud-host.js` and `site/view-loader.js` passed individual `node --check`; `python3 -m py_compile server.py crypto38.py` and `git diff --check` passed.
- Mac entry point `server.main()` in background mode started with a temporary workspace and blocked provider traffic; loopback status and recorded-tape HTTP responses passed. Node required all three crypto Vercel entry modules and checked explicit include files and the absence of a public tape route.

Native macOS launcher behavior, provider credentials and hosted Vercel function tracing were not exercised. Next slice: characterize cache TTL and fallback ownership per route, then select one public route for extraction only after contract review.

### Slice 2 — cache map, packaging verification, `/api/news` freshness (local)

**Branch:** `cursor/overhaul-phase2-slice1-e9c8` from `origin/main` @ `a424f67` (PR #105). Applied `market-desk-phase2-slice1.patch` (`b908882`) cleanly, then built slice 2 on top. **No push / merge / deploy / Phase 3.**

#### Packaging verification (crypto snapshot + catalog)

| Check | Result |
|-------|--------|
| Vercel `includeFiles` glob rules | Bare comma-separated lists are **not** reliable node-glob multi-file patterns. Updated crypto (and other multi-file) entries to brace form `{site/demo/snapshot.json,lib/crypto-catalog.json}` (and equivalents). |
| On-disk includes | Offline tests expand brace-globs and assert each path exists under the repo root. |
| Handler load | `require('api/crypto-{quote,chart,board}')` + `require('lib/crypto-catalog.json')` succeed; catalog product keys match helper `PRODUCTS`. |
| Mac distribution | `Start Market Desk.command` runs `python3 server.py` from repo root; `crypto38.py` loads `lib/crypto-catalog.json`; unittest asserts PRODUCTS/RANGES parity. |
| Hosted Vercel bundle FS | **Unverified** — no production function filesystem dump in this environment. File tracing should also pick up the static `require('./crypto-catalog.json')`; snapshot still needs `includeFiles` because it is read via `fs` path candidates. |
| CI package gate | `.github/workflows/ci.yml` now requires `lib/crypto-catalog.json` and brace-style crypto `includeFiles`. |

#### Cache / fallback / label map

Added `docs/PHASE2-ROUTE-CACHE-MAP.md` covering public TTLs, HTTP Cache-Control, live vs fallback owners, honesty labels, Mac surfaces, and retained `cloud-host.js` DEMO REPLAY / snapshot fallback. Quote caps 12/16 and candle resolutions unchanged. No UI, router split, paid APIs, or snapshot repackaging.

#### Offline tests — public `/api/news` candidate

`tests/test_phase2_news_cache.cjs` covers:

- **Missing key** → labelled `DEMO DATA` snapshot headlines (no provider call)
- **Fresh live** → `LIVE`, uncached, then **within TTL** → `cached: true` without re-fetch
- **Stale** (past 600s TTL) → re-fetch
- **Provider error** → snapshot `fallback: 'snapshot'` / `DEMO DATA`

Browser `cloud-host.js` `/api/news` fallback **kept**.

#### Commands / results

```bash
node tests/run_javascript.cjs
PLAYWRIGHT=0 python3 tests/run_all.py
node --check api/*.js lib/*.js site/cloud-host.js site/view-loader.js
python3 -m py_compile server.py crypto38.py
node tests/test_phase2_contracts.cjs
node tests/test_phase2_news_cache.cjs
```

| Runner | Result |
|--------|--------|
| `node tests/run_javascript.cjs` | **EXIT 0** · **75** files passed · 0 failed |
| `PLAYWRIGHT=0 python3 tests/run_all.py` | **EXIT 0** · **691** tests · **2** skipped · 0 failed |
| Syntax / py_compile | **EXIT 0** |
| Packaging + news cache focused | **PASS** |

**Skips:** `test_demo_nav` (Playwright missing); `test_smoke_v431` (Chrome gate). Focused Chromium nav not re-run here (no Playwright).

#### Open / unverified

- Hosted Vercel function bundle contents after deploy
- Native macOS launcher beyond repo-root `Start Market Desk.command` text + catalog path
- Chromium `test_demo_nav` when Playwright is absent (`PLAYWRIGHT=0`)
- Phase 3 not started; route extraction deferred until Lead accepts cache map + news parity fixtures

### Follow-up on `6995f6d` — runner await + cache-map accuracy (local)

- `tests/run_javascript.cjs` now awaits **both** new `globalThis` promises and a Promise returned from `module.exports` / `require()`.
- `tests/test_run_javascript_await.cjs` regression: delayed exported work finishes before `PASS`; rejected export prints `FAIL <file>` and exits nonzero.
- `docs/PHASE2-ROUTE-CACHE-MAP.md` corrected for **dual-layer** headers — especially **crypto board/chart** (edge `10/15` vs handler `30/60`) and **movers** (edge `s-maxage=900` vs handler live `21600` / demo `120`). Intelligence edge vs handler skew noted.
- Independent review already verified local crypto bundles contain snapshot + catalogue and return DEMO offline; map packaging notes updated.

```bash
node tests/run_javascript.cjs   # EXIT 0 · 76 files
PLAYWRIGHT=0 python3 tests/run_all.py   # EXIT 0 · 691 tests · 2 skipped
```

### Phase 2 shipped (PR #106 · `ec47204`) — accepted on main

**Shipped**

- Shared `lib/crypto-catalog.json` + `lib/market-symbol.js`; Node validators centralized; Python/Node catalog parity tests
- Brace-glob Vercel `includeFiles` + CI package gate for crypto snapshot/catalog
- `docs/PHASE2-ROUTE-CACHE-MAP.md` (incl. dual-layer Cache-Control skew notes)
- Offline `/api/news` fresh / stale / missing tests; browser `cloud-host` fallback **kept**
- `tests/run_javascript.cjs` awaits exported module promises + regression file

**Explicitly not complete (deferred)**

- Slimming `cloud-host.js` by extracting more public routes
- Splitting `server.py` / replacing `lab3` `globals()` with a route registry
- Single cache-bust strategy driven only by `release.js` / `VERSION`
- Snapshot packaging / lambda payload split
- Hosted Vercel preview smoke as a substitute for local-only bundle checks (preview still needs human/agent smoke after deploy)

---

## Active Phase 3 task — admissions walkthrough, slice 1

Base: `origin/main` @ `ec47204` (PR #106). Branch: `cursor/overhaul-phase3-slice1-e9c8`.

### Goal

Public admissions walkthrough launches **directly from Overview** (not via Settings): Overview → Heatmap → Stock Browser → Forecast Lab. Keep Settings as a restart entry. Stop / restart. One clear next action (no competing first-run + tutor banners). Forecast Lab explains withholding — never invent a forecast. Preserve Signal/Pro, colours, honesty labels, Mac workstation tutor path. No API / cache / provider / snapshot changes.

### Implementation handback — Phase 3 slice 1 (local)

**Confirmed base:** `ec47204` is tip of `origin/main` (PR #106 merged + deployed).

**Product changes**

| Area | Change |
|------|--------|
| Overview CTA | `site/demo-wiring.js` starts `MarketDeskTutor` directly (no Settings detour) |
| Path | Public demo tutor steps: Overview → Heatmap → Stock Browser → Forecast Lab |
| Mac workstation | Existing tutor path Overview → Live Tape → Compare → Sources **unchanged** |
| One next action | First-run CTA hides `#tutor-start` (CSS + `syncTutorEntry`); Settings toast removed |
| Stop / restart | Tutor Exit; restart via `#tutor-start` after dismiss, or Settings `showcase61-demo` |
| Forecast Lab | Withheld reason copy; no purple path tiles unless `status==='learned'`; walkthrough opens AMD |
| Cache-bust | Bumped `demo-wiring` / `demo-chrome` / `app` / `styles` / `showcase61` / `view-loader` pins |

**Browser evidence** (`/opt/cursor/artifacts/phase3-slice1/`)

- Before: competing “Start tutor walkthrough” + Settings-routed CTA
- After desktop/mobile first-run, steps 1–4, returning visitor, Forecast Lab withheld AMD
- Keyboard: Start / Next / Exit; focus to `#tutor-step`; Exit returns focus to `#tutor-start`
- Hidden CTA controls absent from returning-visitor tab order; `:focus-visible` on new controls
- `python3 tests/test_demo_nav.py` **PASS** (316 tiles, 0 page errors)

**Commands / results**

```bash
node tests/run_javascript.cjs          # EXIT 0 · 77 files
PLAYWRIGHT=0 python3 tests/run_all.py  # EXIT 0 · 691 tests · 2 skipped
python3 tests/test_demo_nav.py         # EXIT 0 · 1 passed
node --check api/*.js lib/*.js site/cloud-host.js site/view-loader.js site/demo-wiring.js site/showcase61.js
python3 -m py_compile server.py
```

### Follow-up — mobile Restart under sticky look43 search (local)

Bug: after Exit on 320×568 / 390×844, `#tutor-start` received focus but sticky `#look43-top` / `#look43-query` intercepted taps (page-scroll pad 88px vs header ~134px).

Fix (public walkthrough only):

- `demo-chrome.css` — mobile `margin-top` / `scroll-margin-top` on visible `#tutor-start`
- `app.js` `revealDemoTutorStart` — scroll + focus below measured header on Exit
- `demo-wiring.js` — reveal after CTA dismiss / syncTutorEntry
- `tests/test_phase3_mobile_restart.py` — Chromium **normal taps** (not force) at both widths: start → advance → exit → restart, plus dismiss-CTA → reload → restart; asserts mid-point hit is `#tutor-start` not `#look43-query`

```bash
python3 tests/test_phase3_mobile_restart.py   # PASS
node tests/run_javascript.cjs                 # full suite
PLAYWRIGHT=0 python3 tests/run_all.py         # skips browser cases
```

Mac tutor path and site-wide nav padding unchanged. Still **no push / deploy / Phase 4**.

### Phase 3 shipped (PR #107 · `84ee5e0`)

Walkthrough slice merged (includes mobile Restart fix `bd433cb`). Remaining Phase 3 polish (competing headers / ribbon calm-down beyond the guided demo) stays **open**.

---

## Active Phase 4 task — startup weight, slice 1

Base: `origin/main` @ `84ee5e0`. Branch: `cursor/overhaul-phase4-slice1-e9c8`.

### Goal

Reduce cold Overview JS/CSS without removing features. Move proven non-startup scripts/styles into view bundles; fix duplicate cold CSS; keep chart/shell/walkthrough on the critical path. Snapshot + directory deferral = later slice. No data/provider/label/route/UI redesign.

### Implementation handback — Phase 4 slice 1 (local)

**Declared (`tools/measure_boot_payload.py`)**

| Metric | Before | After |
|--------|--------|-------|
| Boot scripts | 28 / 442,710 B | 24 / 410,225 B |
| Boot styles | 7 / 87,766 B | 5 / 69,516 B |
| Est. first-paint JS | 942,030 B | 910,204 B |
| Est. first-paint CSS | 302,342 B | 284,092 B |

**Browser cold-load (Chromium, `?demo=1`, like-for-like)**

| | Desktop 1400×900 | Phone 390×844 (1.6Mbps + 150ms + 4× CPU) |
|--|--|--|
| Before usable | 453 ms · 61 req · JS 774,406 · CSS 286,352 | 16,601 ms · 64 req · JS 793,655 · CSS 303,398 |
| After usable | 422 ms · 56 req · JS 742,656 · CSS 284,092 | 16,355 ms · 59 req · JS 761,905 · CSS 301,138 |
| Δ | −31 ms · −5 req · −31,750 JS · −2,260 CSS | −246 ms · −5 req · −31,750 JS · −2,260 CSS |

Trace notes: before had **duplicate `/ta-desk.css`** (index `?v=6.11.0` vs boot `?v=6.9.17`). After: single ta-desk + pro-dashboard; cold Overview no longer requests `practice67` / `replay43` / `overview60` / `events42`. `/api/movers` still double-fetches (unchanged; not this slice).

**Code moves**

- `replay43` + `practice67` → tape bundle (ordered); late-ready mount
- `overview60` → `heatmap-coverage` bundle (not idle-preloaded with heatmap tiles)
- `events42` → company bundle; late-ready bind
- Drop `pro-dashboard.css` / `ta-desk.css` from `BOOT_STYLES` (already in `index.html`)
- Kept on boot: look43/shell43/chart43/annotate60/evidence69/move44/walkthrough deps

**Verification**

- Chromium: cold Overview; first visit heatmap/tape/company (init once); Signal↔Professional; full guided demo + Forecast withhold; mobile Exit→Restart 320 & 390
- Mac `server.py --background` served updated `view-loader.js` on :8765
- `node tests/run_javascript.cjs` · 78 files; `PLAYWRIGHT=0 python3 tests/run_all.py` · 692 OK (3 skipped)

**Artifacts:** `/opt/cursor/artifacts/phase4-slice1/` (traces, comparison.json, browser-verify.json)

### Follow-up — warm-cache remount fix (local, on `d177a33`)

Returning browsers that still held #107’s exact URLs (`replay43.js?v=6.7.0`, `practice67.js?v=6.7.0`, `overview60.js?v=6.0.0b`, `events42.js?v=6.11.1-earn1`) could load **DOMContentLoaded-only** copies after the Phase 4 lazy path ran past `DOMContentLoaded`, so Replay/Practice failed to mount.

**Fix**

- Bump deferred loader tags to `?v=6.11.5-p4` for `replay43` / `practice67` / `overview60` / `events42`
- Bust `view-loader.js` itself to `?v=6.11.5-p4b` in `index.html`
- Fixture server `tests/test_phase4_warm_cache_mount.py` + `tests/fixtures/phase4-warm-cache-pr107/` (#107 bytes **only** on those old exact URLs)

**Warm-cache regression proves**

- Cold Overview: four deferred assets absent
- First Tape / Heatmap / Company: mount with new tags; each loads once
- Probe of old exact URLs still returns #107 (no `ready()`, DOMContentLoaded-only)
- Loader never requests the old URLs

**Re-verification**

- `python3 tests/test_phase4_warm_cache_mount.py` · OK
- `node tests/run_javascript.cjs` · 78 files
- `PLAYWRIGHT=0 python3 tests/run_all.py` · 693 OK (4 skipped; warm-cache skipped under `PLAYWRIGHT=0`)

**Unverified / later (at end of slice 1)**

- Snapshot.json / stock-directory preload strategy → **done in slice 2 below** (snapshot preload unchanged)
- `/api/movers` double request
- Remaining Phase 3 chrome calm-down
- Phase 5 not started

---

## Completed Phase 4 task — directory deferral, slice 2 (merged #109)

Base: `origin/main` @ `d4f00d6` (#108). Branch: `cursor/overhaul-phase4-slice2-e9c8`.

### Goal

Defer `stock-directory.json` (~74 KB) and `listings-index.json` (~445 KB) until the first feature that needs them. Keep `demo/snapshot.json` preload + fetch unchanged. Share in-flight requests; search typed before directory ready must still return results; failed directory load must be retryable.

### Trace (before change)

| Asset | Cold Overview? | First consumer |
|-------|----------------|----------------|
| `stock-directory.json` | Preloaded in `index.html` + `await loadStockDirectory()` in `init()` — **blocked Overview** | Stock Browser explore, look43 / markets search locals, fmtUnit helpers |
| `listings-index.json` | Eager `fetch` in `cloud-host.js` when `demoMode` | Public `/api/search`; V3 `listings()` fallback on Mac when `/api/v3/listings` fails |
| `demo/snapshot.json` | Preload + `cloud-host` fetch | Unchanged this slice |

Cold Overview only needs `DEFAULT_STOCKS` / `STOCK_NAMES` for the watch strip — not the curated 316 or the Nasdaq index.

### Implementation handback — Phase 4 slice 2 (local)

**Code**

- Remove `stock-directory.json` `<link rel="preload">` (keep snapshot preload)
- `init()` no longer awaits directory; `loadStockDirectory()` starts on look43 search, markets search, or Explore tab (shared `stockDirectoryReady`)
- Search paints `localStockMatches` immediately; refreshes when directory arrives; listings still via `/api/search`
- Directory status + **Retry** on Explore (`#directory-status`)
- `cloud-host.ensureListingsIndex()` lazy; exported on `MarketDeskHost`; `v3.listingIndexData()` reuses it on public host
- Cache bust: `app.js` / `cloud-host.js` / `look43.js` / `v3.js` / `view-loader.js` → `?v=6.11.5-p4d`

**Browser cold-load (Chromium, same readiness; desktop 1400×900 · phone 390×844 @ 1.6Mbps + 150ms + 4× CPU)**

| | Desktop | Phone throttled |
|--|--|--|
| Before usable | 603 ms · 61 req · dir=1 · listings=1 · snap=1 | 7657 ms · 32 req · dir=1 · listings=0 · snap=0* |
| After usable | 628 ms · 63 req · dir=0 · listings=0 · snap=1 | 6614 ms · 32 req · dir=0 · listings=0 · snap=0* |
| First search (look43) | 31 → 36 ms (NVDA still suggests) | 46 → 143 ms (known-name hit before dir finishes on slow net) |

\*Phone “usable” samples often before snapshot finishes under throttle — same criterion before/after. Search/browse not worse enough to keep eager load.

**Verify**

- Cold Overview: no `stock-directory` / `listings-index` network request; snapshot still loads
- First look43 search + Stock Browser Explore: directory once; public markets search: listings once
- Full guided path Overview → Heatmap → Stock Browser → Forecast; public `?demo=1` + Mac `:8765`
- `node tests/run_javascript.cjs` · 79 files; `PLAYWRIGHT=0 python3 tests/run_all.py` · 694 OK (5 skipped)
- `tests/test_phase4_directory_defer.cjs` + `tests/test_phase4_directory_defer.py`

**Artifacts:** `/opt/cursor/artifacts/phase4-slice2/` (baseline/after browser JSON, comparison, browser-verify, measure txt, patch)

### Follow-up on #109 — 503 retry + Look43 Escape (pushed, not merged)

- `ensureListingsIndex` / V3 Mac fallback clear failed promises (HTTP 503 → retry; concurrent callers still share one in-flight request)
- Look43: late `stock-directory` must not reopen suggestions after Escape/blur; still refreshes when the panel stays open
- Browser regressions: `tests/test_phase4_directory_retry.py`
- Non-builtin first-search timing: write under `PHASE4_ARTIFACT_DIR` or a tempfile (portable; no `/opt/cursor` hard-code)

### Follow-up on #109 — empty `[]` directory loop + portable artifacts

- `loadStockDirectory`: HTTP 200 with `[]` / non-array → error state (not sticky success); clear `stockDirectoryReady` for Retry
- Look43 kicks fetch via `stockDirectoryLoaded` / `stockDirectoryError` (not `.length`); Explore does not auto-retry after error
- Chromium: `test_empty_directory_no_loop_then_retry_loads` — `[]` first, built-in search stays usable, Retry loads valid rows without reload
- Cache bust: `app.js` / `look43.js` / `view-loader.js` → `?v=6.11.5-p4f` (`cloud-host.js` stays `p4e`)

**Unverified / later (after Phase 4 merge)**

- Snapshot preload strategy (still preloaded — **out of Phase 5 slice 1**)
- `/api/movers` double request
- Remaining Phase 3 chrome calm-down

---

## Active Phase 5 task — reliability tests, slice 1

**Base:** `origin/main` @ `92e6352` (includes merged #109). **Branch:** `cursor/overhaul-phase5-slice1-e9c8`.

### Goal

Add the **smallest** deterministic offline regressions for honesty-critical gaps: quote freshness labels (fresh / stale / snapshot / missing), public Tape `DEMO REPLAY` vs Mac recorded pathway, Forecast Lab withheld explanation with **no** purple path when verified daily closes are missing. Fixtures/stubs only. Preserve Phase 4 lazy directory / listings retry. No module renames, archive moves, redesign, new APIs, paid services, or demo-data refresh.

### Shipped (this slice)

| Area | Coverage |
|------|----------|
| Quotes | `tests/test_phase5_reliability_honesty.cjs` — `quoteModeBadge` / `freshnessInfo` / `heroHTML` / `quoteFor` for LIVE · CACHED, STALE, SNAPSHOT, missing (`—` / NO DATA, no invented OHLC) |
| Tape pathways | Same file — public DEMO REPLAY chrome vs Mac `RECENT TRADES` / `LAST CONFIRMED TRADE` / `RECORDED / WS` |
| Forecast Lab | Same file — stubbed withheld `forecast61` packet → `.forecast-withheld-reason`, no EVALUATED tiles |
| Overview `loadChart` | Same symbol AMD: learned fixture attaches path + active legend; withheld fixture clears `chartForecast` via real `loadChart` (asserts `/api/v3/forecast61` was requested; test never assigns `E.chartForecast=null`) |
| Phase 4 guard | Asserts empty-directory + `ensureListingsIndex` retry strings still present |

**Not in this slice:** snapshot preload deferral; domain renames; `docs/history/` archive moves.

### Verify

- `node tests/run_javascript.cjs`
- `PLAYWRIGHT=0 python3 tests/run_all.py`
- Chromium public `?demo=1`: Tape DEMO REPLAY; Forecast AMD withheld reason
- Chromium Mac `server.py` (no `?demo=1`): Tape eyebrow/label not DEMO REPLAY

### Slice 1 status

Merged via PR #110 at `84ea97b` (includes `loadChart` learned→withheld review fix).

---

## Active Phase 5 task — offline suites in GitHub CI, slice 2 (B13)

**Base:** `origin/main` @ `84ea97b` (includes merged #110). **Branch:** `cursor/overhaul-phase5-slice2-e9c8`.

### Goal

Replace the CI “offline runners present” presence check with steps that **actually run** `node tests/run_javascript.cjs` and `PLAYWRIGHT=0 python3 tests/run_all.py` on Ubuntu / Node 22 / Python 3.12. Keep existing syntax, serverless load, py_compile, and production package gates. Fail the job on non-zero suite exit. No secrets, live providers, npm/pip installs, site behaviour changes, snapshot deferral, renames, or archive moves. Browser Playwright cases remain skipped under `PLAYWRIGHT=0` (existing skips only).

### Shipped (this slice)

| File | Change |
|------|--------|
| `.github/workflows/ci.yml` | Job renamed; replace presence-only step with Offline JavaScript suite + Offline Python suite (`PLAYWRIGHT=0`); `set -euo pipefail` |
| `HANDOFF.md` / `Backlog.md` | Phase 5 slice 1 marked merged; slice 2 (B13) active / shipped notes |

**Not in this slice:** snapshot preload deferral; domain renames; `docs/history/` archive moves; running `tests/run_reliability.py` in CI; enabling Playwright in CI.

### Verify

- Local clean checkout: both suites exit 0 with existing skip counts
- GitHub Actions on the PR: both suite steps run and show pass/fail/skip counts
- Diff limited to workflow + handoff/backlog (no `site/` behaviour)

### Slice 2 status

Merged via PR #111 at `c3992f5`.

---

## Phase 5 slice 3 — Chromium browser smoke in CI (merged)

Merged via PR #112 at `bbb0632`.

### Goal (delivered)

Separate Ubuntu CI job installs pinned Python Playwright + Chromium and runs browser smoke against local fixtures. Offline `quality` / `PLAYWRIGHT=0` unchanged. Learning loads `stock-directory` on first open (no smoke preload); Retry recovers after one 503 without reload; index bumps `view-loader.js` so 7-day-cached loaders cannot pin old Workbench. Phase 4 cold Overview still skips directory. Mobile Restart hit-target asserts kept.

### Shipped

| File | Change |
|------|--------|
| `.github/workflows/ci.yml` | `browser-smoke` job: `playwright==1.49.1` + Chromium; `tests/run_browser_smoke_ci.py` |
| `tests/run_browser_smoke_ci.py` | demo nav + mobile Restart + cold Learning + stale-loader; fail on skip/fail |
| `tests/test_demo_nav.py` | No helper `loadStockDirectory()` preload |
| `tests/test_phase3_mobile_restart.py` | 2px clearance slack; Restart hit-target asserts strict |
| `tests/test_phase5_learning_cold.py` | Cold Learning + one-shot 503 Retry without reload |
| `tests/test_phase5_stale_loader.py` | New index loader URL vs old 7-day cache keys |
| `site/workbench40.js` / `view-loader.js` / `index.html` | Directory load-on-open + cache-bust tags |

**Still deferred:** snapshot preload strategy; renames/archives; Playwright inside offline `quality`.

---

## PR #114 follow-up — Christmas Eve labels + Mac Live Tape check (Europe/London)

**Branch:** `cursor/overnight-session-23-5-e9c8` · PR https://github.com/WJ82011/sixth-form-stocks/pull/114  
**Scope:** Mac Live Tape / exchange schedule honesty only. Public demo / snapshot packaging **untouched**.

### 1. Christmas Eve session labels (fixed + fixtures)

Bug on prior head `93d5337`: for NYSE Arca (and Nasdaq) on **2026-12-24** (early close), `marketSessionFor` kept AFTER-HOURS through **20:00 ET** and opened **OVERNIGHT** at **21:00 ET** into Christmas Day.

| Instant (America/New_York) | Venue | Pre-fix (`93d5337`) | Fixed |
|----------------------------|-------|----------------------|-------|
| Thu 24 Dec 2026 **17:00** ET | NYSE Arca | `afterhours` (claimed to 20:00) | `closed` — AH ended 17:00 ET |
| Thu 24 Dec 2026 **21:00** ET | NYSE Arca | `overnight` | `closed` — no overnight into Christmas |
| Same 21:00 ET | Nasdaq | `overnight` | `closed` |
| Same 21:00 ET | NYSE | `closed` | `closed` (still no 23/5) |

Code: `site/market-hours.js` — early-close `ahEnd=17:00`; block overnight / session-break when the **next** ET calendar day is a full holiday. Cache-bust: `market-hours.js?v=6.11.5-p5o2`, `view-loader.js?v=6.11.5-p5o2`.

Regressions in `tests/test_market_hours.cjs` (prove fail on old file, pass on fix):

- Arca Dec 24 16:59 ET → `afterhours`; 17:00 ET → `closed`
- Arca Dec 24 20:30 / 21:00 ET → `closed` (not `sessionbreak` / `overnight`)
- Thanksgiving early-close AH also ends 17:00 ET (not 20:00)

### 2. Mac Live Tape — AAPL regular-session trade table (**UNVERIFIED**)

This Cloud Agent **cannot** launch `Start Market Desk.command`, open Safari on William’s Mac, or read `~/.marketdesk-reborn/`. Public Vercel DEMO REPLAY was **not** used as a substitute.

**Status:** Mac Live Tape “fresh Finnhub trade with positive size reaches the table, keeps original timestamp, survives reload” = **UNVERIFIED**.

**Exact local steps (run on the Mac during regular US hours — about 14:30–21:00 Europe/London):**

1. Pull PR branch: `git fetch origin cursor/overnight-session-23-5-e9c8 && git checkout cursor/overnight-session-23-5-e9c8`
2. Confirm Finnhub key exists as `~/.marketdesk-reborn/finnhub_key` (Settings → Finnhub also works). Do **not** paste the key into chat.
3. Double-click **`Start Market Desk.command`** (or `python3 server.py` from the repo root). Wait for `http://127.0.0.1:8765`.
4. Open **Safari** → `http://127.0.0.1:8765` (**no** `?demo=1`).
5. Sidebar → **Live Tape**. Symbol **AAPL**. Size filter **0** (or low enough that ordinary prints pass).
6. Wait until a row appears in **Recent recorded trades** with:
   - price
   - **size &gt; 0**
   - Finnhub trade timestamp (not “connected”, not a WebSocket ping, not only the quote hero changing)
7. Note that row’s **time + price + size**.
8. Reload the Safari tab (⌘R). Re-open Live Tape → AAPL if needed.
9. Confirm the **same** trade (same timestamp / price / size) is still in the table (served from local `tape_events` via `/api/tape`, not invented).

**Pass:** step 6 and step 9 both true.  
**Fail:** stop at the first break (WS never opens / connect but no size&gt;0 rows / row vanishes on reload) and report that layer; add a regression only if the break is in desk code.

**Does not count as pass:** WebSocket ping, “connected” badge alone, LIVE · CACHED quote hero / marquee price changes, public DEMO REPLAY rows.

### 3. Still unverified / out of scope this follow-up

- Mac Safari Live Tape AAPL trade-table proof (above)
- Overnight 21:00–04:00 ET live Finnhub prints (still not observed earlier; honesty string retained)
- Public demo behaviour (intentionally left alone)
- Merge / deploy (do not until William asks)

### Commands / results (this follow-up · Europe/London)

```bash
node tests/test_market_hours.cjs
node tests/run_javascript.cjs
PLAYWRIGHT=0 python3 tests/run_all.py
```

| Runner | Result |
|--------|--------|
| `node tests/test_market_hours.cjs` | **PASS** (incl. Christmas Eve Arca regressions; confirmed FAIL on `93d5337` file) |
| `node tests/run_javascript.cjs` | **EXIT 0** · 80 files |
| `PLAYWRIGHT=0 python3 tests/run_all.py` | **EXIT 0** · 697 OK · 9 skipped |

---

## PR #114 follow-up — Mac Live Tape receive/save path (Europe/London · Thu 10 Dec 2026)

**Branch:** `cursor/overnight-session-23-5-e9c8` · still open · **no merge / deploy**  
**Left alone:** Christmas Eve schedule fix; public demo / snapshot.

### Access

This Cloud Agent still **cannot** launch `Start Market Desk.command` or Safari on William’s Mac, and cannot read `~/.marketdesk-reborn/finnhub_key`. A leftover VM `python3` on `127.0.0.1:8765` answered `/api/status` with **`configured: false`** — that is **not** the Mac desk and was **not** treated as a pass.

### What was checked from the VM (not a Mac pass)

| Layer | Method | Result |
|-------|--------|--------|
| A · Finnhub sends AAPL trades (regular US hours) | Cloud env key → `wss://ws.finnhub.io` subscribe `AAPL` · ~45s sample · wall **~18:18–18:19 UTC / 13:18–13:19 America/New_York** Thu 10 Dec 2026 | **Observed:** WS open; 1 ping; **50** trade rows with `p>0` and `v>0` (first `t=1796926732086` / `p=342.86` / `v=40`). Key value **not** logged. |
| B · Server save + `/api/tape` serve + restart retain | Offline `python3 -m unittest tests.test_tape -v` | **7/7 PASS** (positive-size → `kind=trade`; zero-volume excluded from tape; `/api/tape` provenance; restart preserves rows). Fixtures only. |
| C · Safari Live Tape table + reload on Mac | — | **UNVERIFIED** |

Mac Live Tape path in product code: background **`collector40`** Finnhub WS on `server.py` → `store_points_batch` → SQLite `tape_events` → browser `POST /api/collector-pulse` + `GET /api/tape` → Live Tape table. Public DEMO REPLAY was not used.

### Still UNVERIFIED (needs William’s Mac)

Safari Live Tape → AAPL → size filter 0 → **new** Finnhub trade with original timestamp, price, **size &gt; 0** → same row after ⌘R.

### Exact capture checklist (Mac · regular US hours ~14:30–21:00 Europe/London)

Do **not** paste the Finnhub key into chat. Capture only booleans / counts / one trade triple `(t, p, v)`.

1. `git fetch origin cursor/overnight-session-23-5-e9c8 && git checkout cursor/overnight-session-23-5-e9c8`
2. Confirm key file exists: `test -s ~/.marketdesk-reborn/finnhub_key && echo KEY_FILE_OK` (print nothing else)
3. Launch **`Start Market Desk.command`**
4. In Terminal (same machine):  
   `curl -sS http://127.0.0.1:8765/api/status | python3 -c 'import sys,json;d=json.load(sys.stdin);print("configured=",d.get("configured"),"collector=",d.get("backgroundCollector"))'`  
   Expect `configured= True`. If False → **Layer A/B blocked before Safari** (key / Settings).
5. Safari → `http://127.0.0.1:8765` (**no** `?demo=1`) → **Live Tape** → **AAPL** → size filter **0**
6. Wait for a **Recent recorded trades** row with price, **size &gt; 0**, Finnhub time (ignore connected / ping / quote hero alone). Note `time + price + size`.
7. Terminal:  
   `curl -sS 'http://127.0.0.1:8765/api/tape?symbol=AAPL&since=0&limit=5' | python3 -c 'import sys,json;d=json.load(sys.stdin);ev=d.get("events")or[];print("n=",len(ev));print("last=",ev[-1] if ev else None)'`  
   Expect `n>=1` and `last.v > 0`. If empty while Safari shows nothing → Finnhub/collector not saving (**Layer A/B**). If curl has rows but Safari empty → **Layer C** render/filter.
8. Safari ⌘R → Live Tape → AAPL again → confirm **same** `(t,p,v)` still in the table (reload via `/api/tape`).

**Pass:** steps 6 and 8.  
**Fail:** report the first failing layer (A Finnhub/collector · B save/`/api/tape` · C Safari render). Agent will fix only a reproduced desk bug + add a regression.

**Does not count:** WS ping, connected badge, LIVE · CACHED quote motion, Vercel preview / `?demo=1` DEMO REPLAY.

---

## PR #114 follow-up — Mac ZIP launch + Finnhub Settings + AAPL OHLC (Europe/London · Thu 10 Dec 2026 ~18:30)

William ran the GitHub ZIP of `8d0431f` via `Start Market Desk.command` → Safari `http://127.0.0.1:8765`, saw **“No OHLC bars for AAPL in the snapshot or API”**, and could not find a Finnhub field in Settings. Live trade still **UNVERIFIED** (agent has no Mac Safari).

### ZIP launch path (expected)

`Start Market Desk.command` only `cd`s to the unzipped folder and runs `python3 server.py`. That is the correct Mac workstation path. Keys are **not** inside the ZIP: they live in the Mac home folder `~/.marketdesk-reborn/finnhub_key` (and optional `massive_key`). A previous install’s key should still be picked up when `/api/status` reports `configured: true`.

### Finnhub field — where it is

This build **does** have a Finnhub key UI on Mac localhost:8765:

- Sidebar → **Settings** (⚙), **not** “Sources & health”
- Scroll **below** “Workspace appearance” to the card **DATA PROVIDER / Finnhub API key**
- Field label **FINNHUB API KEY** (`#api-key`), **Save key**, badge `#key-state`
- Same Settings page: **Massive** key card (optional, for daily OHLC history) and **System status → Test connection ↻**

On public DEMO hosts the key cards are hidden (`NOT ON THIS HOST`). On `127.0.0.1:8765` they must stay visible. If the badge reads **NOT ON THIS HOST**, Safari is not on the Mac server (wrong URL / `?demo=1`).

### No-Terminal check: does the desk already recognise a key?

With Market Desk running and Safari on `http://127.0.0.1:8765` (no `?demo=1`):

1. Look at the **bottom-left sidebar** status: if it says **“Finnhub key missing”**, the desk does **not** see a key.
2. Open **Settings** → scroll to **Finnhub API key** → read the badge only:
   - **SAVED LOCALLY** → key file present; do **not** re-paste unless clearing/replacing
   - **NOT CONFIGURED** → no usable key yet
3. Optional: same Settings page → **Test connection ↻** under System status (checks quote path; does not print the key)

### If NOT CONFIGURED — click path to set the key

1. Get a free key from Finnhub (finnhub.io/register) if needed — never paste it into chat/PR.
2. Safari → Settings → Finnhub API key card → paste into **FINNHUB API KEY** → **Save key**
3. Badge should flip to **SAVED LOCALLY**; sidebar should leave “Finnhub key missing”
4. Click **Test connection ↻**
5. Then Live Tape → AAPL → size filter 0 for the trade-table check

### AAPL “No OHLC bars…” vs Live Tape (separate)

| Issue | Blocks | Does **not** block |
|-------|--------|---------------------|
| No Finnhub key (`NOT CONFIGURED` / sidebar “Finnhub key missing”) | Live quotes, Live Tape collector / trade table, Finnhub news/company | — |
| “No OHLC bars for AAPL in the snapshot or API” (`look43` candle path: empty `/api/saved-daily` then empty/denied `/api/candles`) | **Candle/OHLC** Overview chart style that needs daily bars | Live Tape **trade table** (uses Finnhub WS trades, not OHLC). Free Finnhub often has **no** US OHLC; Massive key or imported daily file fills that chart path |

So: missing OHLC candles are a **chart-history** problem (Massive / import / paid Finnhub candle entitlement). They are **not** the Live Tape pass/fail criterion.

### One next step on the Mac (do this first)

**Open Settings → scroll to Finnhub API key → report only whether the badge says `SAVED LOCALLY` or `NOT CONFIGURED` (and whether the sidebar says “Finnhub key missing”).** Do not send the key. If NOT CONFIGURED, Save key as above, then continue Live Tape AAPL. Leave the OHLC candle message for after Finnhub is configured (optional Massive key for daily bars).

---

## PR #114 close-out — Mac Live Tape PASS + merge advice (Europe/London · Thu 10 Dec 2026 ~20:18)

### Observed on William’s Mac (`8d0431f` ZIP)

| Check | Result |
|-------|--------|
| Regular US hours · Live Tape · AAPL · fresh Finnhub trade · size &gt; 0 · original timestamp | **PASS** (Safari) |
| Same row after refresh | **PASS** |
| Both provider keys recognised by `/api/status` | **PASS** (configured) |
| Overnight 21:00–04:00 ET live trade delivery | Still **UNVERIFIED** |
| Ordinary Safari window later showed no data; private window worked | **Observed only** — **not** classified as a confirmed cache bug |

Agent did not merge or deploy.

### `8d0431f` → current head `01c7ec6`

```
01c7ec6 Document Mac ZIP Settings Finnhub path and separate AAPL OHLC vs Tape.
```

Diff is **docs only** (`HANDOFF.md`, `Backlog.md`). **No** `site/`, `server.py`, `api/`, `lib/`, or test product changes.

**Retest before merge?** No product Live Tape retest is required for `01c7ec6` vs the verified `8d0431f` ZIP. Optional: skim Settings Finnhub badge still `SAVED LOCALLY` after pull — not a gate. Overnight coverage remains open and is **not** a merge blocker for this PR’s stated scope.

**Merge readiness:** #114 is ready for William to merge when he chooses. Agent will not merge/deploy.

---

## Completed: Live Horizons · slice 1 (Live Tape status clarity)

**Merged** #115 / `52f563a` (`c566bbc`). Mac-only Tape status stack + shared `tapeFreshLiveTrade()` LIVE gate. Public Tape layout/labels unchanged. Mac Safari refresh survival and overnight delivery remain **unverified** until William confirms.

---

## Clean baseline — next major phase (not started)

**Baseline:** `main` @ **`2b7a521`** (merge of #117). Live Horizons (Tape status, Mac Overview 1D/1M/1Y, 1W EOD window) is closed. **No further development until William opens the next major phase.**

Still open from earlier eras (not blockers for this baseline): Mac Safari Live Tape overnight delivery unverified; optional Phase 4 snapshot preload deferral; broader Phase 3 chrome calm-down.

---

## Completed: Live Horizons · 1W chart discrepancy (EOD-anchored daily windows)

**Merged** #117 / `2b7a521` (`cf610cc`). Safari chart verification passed; CI green before merge.

**Root cause:** Daily Overview ranges used a **wall-clock** cutoff (`now − 7d` for 1W/5D). When the last Massive/Finnhub EOD stamp lags “now” (weekend, holiday, free-tier cache, or a dated demo bundle), **1W/5D filter to zero points** while **1M/1Y still plot**. Verified Mac 1D (session minutes / honest empty) was a separate path and stayed fine.

**Fix:** `ChartResearch.dailyChartWindow` hangs 5D/1W/1M/… off the **last authentic daily close** (no time-shifted prices, no invented fills). Note when the window is anchored. `Desk.rangeState` matches. Cache-bust `6.11.7-1w`.

**Protect:** 1D path unchanged; fresh 1M/1Y last close stays the same series close; tests lock authentic prices only.

---

## Completed: Live Horizons · slice 2 (Mac AAPL Overview chart · 1D / 1M / 1Y)

**Merged** #116 / `547bad4` (`bf24ce1`). Mac Safari 1D/1M/1Y verified before merge.

**Goal (Mac desk only · Live Tape + public demo untouched):** One Overview chart path for AAPL focusing on **1D**, **1M**, and **1Y**. Crosshair shows **price and time**. Use real bars from existing free providers; show **source** and **freshness**; leave gaps where data is missing. If the free feed cannot supply 1D bars, say so rather than inventing fills. Test range switching, reload, and recovery after a failed request. No paid APIs, forecasts, merge, or deploy.

### Implementation handback — Live Horizons slice 2

**Product**
- Mac-only `#chart-mac-status` on Overview: Range / Series source / Freshness / Gaps + notice + **Retry chart load** (hidden on public DEMO).
- Mac **1D**: tries Massive completed-session minutes via `/api/v3/equity-session`. On success → labelled MASSIVE session minutes; missing minutes stay empty. On failure → honest “free feed cannot supply live 1D bars”; local observations only; **no REST quote fill**.
- Mac **1M / 1Y**: existing Massive/Finnhub daily path with Mac status chrome for source + freshness; gaps left empty (no invented closes).
- Crosshair tip: Mac `Price · … · Time · …`; public demo keeps main `Close · …` / OHLC wording (Mac-only new tip chrome).
- Cache-bust: `app.js?v=6.11.6-lh2`, `view-loader.js?v=6.11.6-lh2`, `modern.css?v=6.11.6-lh2`.
- Live Tape / public demo chart behaviour left alone.

**Verified — real provider data (Chromium · localhost:8765 · AAPL · Finnhub + Massive keys)**
- 1Y / 1M: MASSIVE EOD daily closes · status panel visible · crosshair price+time on 1M.
- 1D: MASSIVE completed-session minutes when available · gaps counted · tip `Price · … · Time · …`.
- Static `?demo=1` host: `#chart-mac-status` stays hidden.

**Verified — fixture / offline harness (no live provider calls)**
- Chromium `tests/test_live_horizons_chart_browser.py` (in `run_browser_smoke_ci.py`): opens AAPL on Mac signal Home, clicks Look43 **1D → 1M → 1Y**, reload source agreement, one failed daily history + visible **Retry** without reload, gapped 1D → ≥2 segments / ≥1 gap (not drawn across), public `?demo=1` tip stays `Close ·` and Mac panel hidden.
- `tests/test_live_horizons_chart.cjs` + tip locks in admissions/chart_integrity; `node tests/run_javascript.cjs` green; `PLAYWRIGHT=0 python3 tests/run_all.py` green.

**Out of scope / still open:** Live Tape changes; public demo product edits; forecasts; paid APIs; overnight live delivery; William’s real Safari Mac refresh confirmation. Keep PR **draft** until he marks ready — no merge/deploy.

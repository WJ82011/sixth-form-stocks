# Market Desk — Overhaul Handoff

**Role split:** Project Lead writes this file. Codex implements only the **Active Task (Phase 1)** below. Do not start Phase 2+ until Phase 1 is reviewed and accepted.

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

Evidence from repo inspection (release **6.11.0**). Ranked by risk / cost.

### 1.1 Biggest structural issues

1. **Versioned module explosion without a living map**
   - ~56 root `*.py` feature modules (many named by era: `lab3`, `analyst34`, `desk50`/`61`/`68`, `forecast61`, `practice67`, …).
   - ~69 `site/*.js` and ~35 `site/*.css` files.
   - `site/view-loader.js` still boots **28 scripts + 7 styles** before first paint, then lazy-loads per view. Unique paths referenced ≈ **84**.
   - Root still has ~**89** `V*.txt` / `V*.md` release artefacts plus methodology guides — useful history, but noisy for agents and admissions.

2. **Dual host architecture is correct but duplicated**
   - Mac: fat `server.py` (~1741 lines) + root Python modules.
   - Public: thin `api/*.js` → `lib/*-api.js` + `site/cloud-host.js` (~108 KB) / `public-host-mode.js` / demo wiring.
   - Quote/candle/news/honesty logic exists in both worlds; drift is inevitable (already visible — see bugs).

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

### 1.2 Outdated patterns

- **Era-suffixed filenames** as the primary module identity (`look43`, `v19`, `projects32`) instead of domain names (`charts`, `forecast-lab`, `research-projects`).
- **String grepping as the main JS test style** (`tests/test_*.cjs` assert source contains phrases). Useful for honesty locks; weak for behaviour.
- **`innerHTML` assembly** across `app.js` and views (often with `escapeHtml` — keep that discipline; do not “modernise” into unsafe templates).
- **Global `window.*` / `E` state** rather than explicit modules (acceptable for this stack; document ownership before splitting).
- **Root release archaeology** mixed with live agent instructions (`AGENTS.md` / `Backlog.md` are the live surface).

### 1.3 UI/UX rough edges

- Admissions path is the declared priority (`Backlog.md`): Overview → Heatmap → Stock Browser → Forecast Lab (withholding) → guided demo — still easy to lose in the long sidebar / All tools dialog.
- Multiple competing headers (focus shell, classic topbar, ribbon, ticker) compete for first-viewport attention on Professional vs Signal.
- Demo chrome (`demo-chrome.css`, `demo-wiring.js`, `demo-polish.js`) is large and edition-specific; polish debt concentrates there.
- Cache-bust skew means tutors can see “fixed” builds with old JS after deploy until hard refresh.
- Accessibility coverage exists (`tests/test_admissions_a11y.cjs`) but is shallow (source greps, not runtime a11y).

### 1.4 Bugs / reliability risks found in audit

| ID | Severity | Finding | Where |
|----|----------|---------|--------|
| B1 | **High** | Public symbol regex allows only `{0,11}` trailing chars; Mac/client use `{0,23}`. Longer valid symbols can work on Mac / in-browser yet be rejected on Vercel quote/news routes. | `lib/quotes-api.js`, `lib/news-api.js` vs `server.py` `SYMBOL_RE`, `site/app.js` `safeSymbol` |
| B2 | Med | Cache-bust query tags not tied to `MarketDeskRelease.version` — stale asset risk after partial deploys. | `site/index.html`, `site/view-loader.js` |
| B3 | Med | First-paint weight ~0.9 MB JS + 0.3 MB CSS before lazy views; boot still sequential for 28 scripts. | `site/view-loader.js`, `tools/measure_boot_payload.py` |
| B4 | Low | Stale “current release” pointer in `QA-REPORT.txt` (2.9.0). | `QA-REPORT.txt` |
| B5 | Low | Near-orphan root modules (`login40.py`; `practice67.py` not imported by other root py — JS twin is live). Inventory before any delete. | root `*.py` |
| B6 | Process | No single MODULE map; deletions would be unsafe. | whole tree |

Honesty/regression locks already strong in places (`tests/test_cloud_demo.cjs`, ribbon honesty, forecast withholding tests) — **do not weaken them**.

---

## 2. Phased Roadmap

Execute **one phase per Codex handoff**. Each phase ends with green offline tests + Lead review against this file.

### Phase 1 — Core cleanup & bug fixes *(ACTIVE)*

**Intent:** Safe correctness and inventory. No feature deletion, no CSS redesign, no module renames, no API surface removal.

- Align public symbol validation with Mac/client.
- Add automated release / asset-existence guards.
- Produce a machine-checkable live-module inventory (no deletions yet).
- Point stale QA pointer at current release guidance.
- Record overhaul status in `Backlog.md`.

### Phase 2 — Architecture & backend / data flow

**Intent:** Reduce Mac↔Vercel drift without changing user-visible features.

- Extract shared symbol/validation/honesty helpers where Node and Python must match (document parity tests).
- Clarify ownership: which routes are Mac-only vs public; keep tape live path Mac-only / DEMO REPLAY public.
- Slim or split `server.py` dispatch only with characterisation tests.
- Cache policy documentation + single cache-bust strategy driven by `release.js` / `VERSION`.
- Optional: shrink demo snapshot shipping strategy without inventing ticks (e.g. clearer preload vs on-demand) — product decision required.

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

## 3. Active Task — Phase 1 Only (Codex execute now)

### Goal

Ship a **safe Phase 1 cleanup**: fix public/Mac symbol-length drift, add release and boot-asset guards, publish a live-module inventory, and refresh backlog/QA pointers — **without** removing features, renaming modules, or redesigning UI.

### Exact files to touch

| File | Action |
|------|--------|
| `lib/quotes-api.js` | Change symbol regex trailing quantifier from `{0,11}` to `{0,23}` to match `server.py` / `site/app.js`. Keep path-like rejection behaviour. |
| `lib/news-api.js` | Same `{0,11}` → `{0,23}` alignment. |
| `tests/test_quotes_api.cjs` | Add/extend assertion that a 12+ character symbol matching `[A-Z0-9][A-Z0-9.\-:_]{0,23}` is accepted by validation (and invalid/path-like still rejected). Prefer testing the exported/valid helper if present; otherwise assert source regex + a small unit path already used in this file. |
| `tests/test_news_api.cjs` | Same regex parity coverage as quotes (minimal). |
| `tests/test_release_sync.cjs` **(create)** | Fail if `server.py` `VERSION = '…'` ≠ `site/release.js` `version = '…'`. Fail if any path in `view-loader.js` `BOOT_SCRIPTS` / `BOOT_STYLES` (strip `?v=`) is missing under `site/`. Fail if `index.html` brand/title still hardcodes a version string different from `release.js` *after* noting `release.js` stamps DOM at runtime — at minimum assert `release.js` constant matches `server.py`. |
| `tests/run_javascript.cjs` | Ensure the new test file is included the same way other `test_*.cjs` files are (follow existing runner pattern; do not invent npm). |
| `docs/OVERHAUL-INVENTORY.md` **(create)** | Generate from code: list (1) every `BOOT_SCRIPTS` / `BOOT_STYLES` entry, (2) every `BUNDLES` / `VIEW_BUNDLES` entry, (3) root `*.py` imported by `server.py` (direct), (4) `api/*.js` → `lib/*` map. Mark **Do not delete** on all live paths. Note suspects `login40.py` / unimported `practice67.py` as **inventory only**. |
| `QA-REPORT.txt` | Replace stale “Current release: 2.9.0…” with a short pointer: current product release is whatever `server.py` / `release.js` say (6.11.0 today); historical v2.9 QA remains in `V2.9-QA-REPORT.txt`. Do not rewrite old QA narratives. |
| `Backlog.md` | Add an Open item for the overhaul pointing at this `HANDOFF.md`; check off Phase 1 when done. Do not remove admissions demo path items. |
| `HANDOFF.md` | When Phase 1 is complete, add a short **Phase 1 completion notes** subsection under §3 (what changed, test commands run). Lead may edit this after review; Codex should append factual completion notes only. |

**Do not touch in Phase 1:** `site/styles.css` design tokens, view HTML structure, `cloud-host.js` behaviour, forecast withholding logic, demo snapshot contents, module renames, deleting CSS/JS/py files, adding paid APIs, adding `package.json`.

### Step-by-step instructions

1. Branch from latest `main` (Lead/Codex workflow): `cursor/overhaul-phase1-<suffix>`.
2. Fix `lib/quotes-api.js` and `lib/news-api.js` symbol regex to `{0,23}`.
3. Extend offline Node tests for quotes/news validation parity.
4. Create `tests/test_release_sync.cjs` as specified; wire into `tests/run_javascript.cjs` if the runner does not auto-discover it (match existing style).
5. Create `docs/OVERHAUL-INVENTORY.md` from the live loader/server/api surfaces (no deletions).
6. Update `QA-REPORT.txt` pointer and `Backlog.md` overhaul entry.
7. Run:
   - `node tests/run_javascript.cjs`
   - `python3 tests/run_all.py` (must stay green; Phase 1 should not require Python logic changes)
   - `node --check api/*.js lib/*.js`
   - `python3 -m py_compile server.py`
8. Append Phase 1 completion notes to this file (commands + results summary).
9. Commit with a clear message; push; open PR describing Phase 1 only.

### Acceptance criteria (“done”)

- [ ] `lib/quotes-api.js` and `lib/news-api.js` use `{0,23}` symbol bodies consistent with `server.py` `SYMBOL_RE`.
- [ ] New/extended offline tests fail if that drift returns.
- [ ] `tests/test_release_sync.cjs` fails if `server.py` VERSION and `site/release.js` version diverge, or if a boot asset path is missing on disk.
- [ ] `docs/OVERHAUL-INVENTORY.md` exists and lists live boot/view/api/py surfaces with **Do not delete** on live paths.
- [ ] `QA-REPORT.txt` no longer claims 2.9.0 is the current release.
- [ ] `Backlog.md` references this overhaul / Phase 1.
- [ ] `node tests/run_javascript.cjs` and `python3 tests/run_all.py` pass.
- [ ] No core feature, screen, honesty label, or API route removed.
- [ ] No new paid dependency / no `package.json`.
- [ ] Diff is reviewable and limited to the files in the table above (plus lockstep test runner include if required).

### Out of scope for this Codex run

Phases 2–5, UI redesign, deleting versioned modules, renaming `look43`/`v19`, splitting `app.js`, changing forecast model behaviour, refreshing `site/demo/snapshot.json` provider data, admissions walkthrough UX rewrite.

---

## 4. Review checklist (for Project Lead when Codex says finished)

1. `git diff main...HEAD` — only expected files?
2. Symbol regex parity across `server.py`, `site/app.js`, `lib/quotes-api.js`, `lib/news-api.js`.
3. Inventory file does not authorize deletes.
4. Honesty strings untouched unless a test required a trivial adjacent edit (should be none).
5. Offline JS + Python runners green.
6. Update this handoff status: Phase 1 **accepted** / **changes requested**.

---

## 5. Status

| Phase | Status |
|-------|--------|
| Audit + roadmap (this file) | **Written by Lead** |
| Phase 1 Active Task | **Ready for Codex** |
| Phase 2+ | Blocked until Phase 1 accepted |

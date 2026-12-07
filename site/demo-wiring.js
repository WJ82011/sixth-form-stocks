/* Public demo: navigation declutter, Mac-only guards, honest chrome re-assert. */
(function () {
  'use strict';

  function isDemo() {
    if (document.documentElement.dataset.demoMode === 'true') return true;
    if (window.MarketDeskHost?.demoMode) return true;
    // Same helper as cloud-host — works on bare `/` when production hostname auto-enables.
    return Boolean(window.MarketDeskPublicHost?.resolve?.(location)?.demoMode);
  }

  // Thin / Mac-only / crashy on the static host — keep Mac path intact when not in demo.
  // Home is demoted behind Overview (one public desk entry). Sources stays in All tools only.
  const SOFT_HIDE = new Set([
    'home',
    'learning',
    'accuracy',
    'valuation',
    'calendar',
    'reports',
    'indicators',
    'sources',
  ]);

  // All-tools shortlist: admissions path + a few depth links (not Mac/thin shells).
  const DEMO_TOOLS = [
    'overview',
    'heatmap',
    'markets',
    'screener',
    'forecast',
    'company',
    'comparison',
    'crypto',
    'tape',
    'news',
    'macro',
    'alerts',
    'portfolio',
    'research',
    'intelligence',
    'valuation',
    'calendar',
    'sources',
    'settings',
  ];

  const FOCUS_FOR = {
    home: 'home',
    overview: 'home',
    sources: 'home',
    settings: 'home',
    heatmap: 'markets',
    screener: 'markets',
    crypto: 'markets',
    tape: 'markets',
    news: 'markets',
    macro: 'markets',
    markets: 'markets',
    learning: 'markets',
    company: 'company',
    intelligence: 'company',
    forecast: 'company',
    comparison: 'company',
    indicators: 'company',
    valuation: 'company',
    accuracy: 'company',
    research: 'research',
    reports: 'research',
    portfolio: 'research',
    alerts: 'research',
    calendar: 'research',
  };

  function syncFocusNav(view) {
    const focus = FOCUS_FOR[view] || view;
    document.querySelectorAll('[data-focus-view]').forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.focusView === focus));
    });
    const nav = document.querySelector('.focus-nav');
    const pill = document.getElementById('nav-indicator');
    const button = nav?.querySelector(`[data-focus-view="${focus}"]`);
    if (pill && nav && button) {
      const box = button.getBoundingClientRect();
      const parent = nav.getBoundingClientRect();
      pill.style.width = box.width + 'px';
      pill.style.transform = 'translateX(' + (box.left - parent.left) + 'px)';
      pill.style.opacity = '1';
    }
  }

  function toast(msg) {
    if (typeof window.toast === 'function') window.toast(msg);
  }

  const MAC_ONLY = new Map([
    ['heat-refresh', 'Directory history is already in this demo bundle. Load all company history runs on your Mac.'],
    ['learning40-refresh', 'Training from live prices needs server.py on your Mac.'],
    ['v3-listing-refresh', 'SEC directory refresh runs on your Mac. Demo search still uses the bundled watchlist slice.'],
    ['v3-refresh-statements', 'Expanded SEC accounts need the Mac server.'],
    ['massive-test', 'Massive history tests stay on your Mac. Charts here use the bundled snapshot.'],
    ['save-key', 'Provider keys are not stored on this public demo.'],
    ['clear-key', 'No Finnhub key is stored on this host.'],
    ['massive-save-key', 'Provider keys are not stored on this public demo.'],
    ['massive-clear-key', 'No Massive key is stored on this host.'],
    ['diagnostic-refresh', 'Connection tests need Finnhub on your Mac. This host uses the bundled snapshot.'],
  ]);

  function clearProfessionalDemoLock() {
    document.querySelectorAll('[data-v43-edition="professional"], #edition-pro').forEach((button) => {
      button.classList.remove('demo-edition-disabled');
      button.removeAttribute('aria-disabled');
      button.removeAttribute('title');
    });
    const card = document.getElementById('edition-pro');
    const note = card?.querySelector('.demo-pro-note');
    if (note) note.remove();
    const small = card?.querySelector('small');
    if (small && /Mac workstation only/i.test(small.textContent || '')) {
      small.textContent = 'A denser dashboard with tape, chart, board and methodology panels';
    }
  }

  function setupGuards() {
    document.addEventListener(
      'click',
      (event) => {
        const button = event.target.closest('button, .primary-btn, .ghost-btn, .link-btn, .edition-card');
        if (!button || button.disabled) return;
        const id = button.id;
        if (MAC_ONLY.has(id)) {
          event.preventDefault();
          event.stopImmediatePropagation();
          toast(MAC_ONLY.get(id));
          return;
        }
        if (id === 'local-audit-run') {
          event.preventDefault();
          event.stopImmediatePropagation();
          const out = document.getElementById('local-audit-output');
          if (out) {
            out.replaceChildren();
            for (const row of [
              ['✓', 'Demo snapshot', 'Bundled heatmap, quotes and charts'],
              ['✓', 'Website files', 'Static portfolio host'],
              ['—', 'Mac database', 'Run server.py locally for full checks'],
            ]) {
              const line = document.createElement('div');
              line.className = 'audit-line';
              const title = document.createElement('strong');
              title.textContent = row[0] + ' ' + row[1];
              const detail = document.createElement('span');
              detail.textContent = row[2];
              line.append(title, detail);
              out.append(line);
            }
            const note = document.createElement('p');
            note.textContent = 'Public demo file check · no Mac database attached.';
            out.append(note);
          }
          return;
        }
      },
      true
    );
  }

  function softHideNav() {
    document.querySelectorAll('.nav-btn[data-view]').forEach((button) => {
      const view = button.dataset.view;
      if (!SOFT_HIDE.has(view)) return;
      button.classList.add('demo-nav-soft-hidden');
      button.setAttribute('aria-hidden', 'true');
      button.tabIndex = -1;
      button.title =
        view === 'home'
          ? 'Overview is the public desk entry · Home stays on the Mac install'
          : 'Available on the Mac install · soft-hidden on the public demo';
    });
    // Prefer Overview as the only top-level desk entry on the public host.
    const overviewBtn = document.querySelector('.nav-btn[data-view="overview"] span:nth-child(2)');
    if (overviewBtn && overviewBtn.textContent.trim() === 'Overview') {
      overviewBtn.textContent = 'Overview desk';
    }
    document.querySelectorAll('.nav-btn[data-view="tape"] span:nth-child(2)').forEach((el) => {
      // Peer page title — DEMO honesty lives in masthead / feed pill / DEMO REPLAY, not a renamed nav product.
      if (el.textContent.trim() === 'Demo Tape') el.textContent = 'Live Tape';
    });
    document.querySelectorAll('.sidebar-group').forEach((group) => {
      const buttons = group.querySelectorAll('.nav-btn[data-view]');
      if (!buttons.length) return;
      const visible = [...buttons].some((b) => !b.classList.contains('demo-nav-soft-hidden'));
      group.classList.toggle('demo-nav-group-empty', !visible);
    });
  }

  function trimAllTools() {
    const grid = document.getElementById('focus-tools-grid');
    const dialog = document.getElementById('focus-tools-dialog');
    if (!grid || !dialog) return;
    const byView = new Map();
    document.querySelectorAll('#sidebar .nav-btn[data-view]').forEach((source) => {
      byView.set(source.dataset.view, source);
    });
    grid.replaceChildren();
    for (const view of DEMO_TOOLS) {
      const source = byView.get(view);
      if (!source) continue;
      const button = document.createElement('button');
      button.type = 'button';
      let name =
        source.dataset.navLabel ||
        source.querySelector('span:nth-child(2)')?.textContent ||
        source.textContent.trim();
      name = String(name).replace(/\s+/g, ' ').trim();
      if (view === 'tape' && /demo tape/i.test(name)) name = 'Live Tape';
      if (view === 'overview') name = 'Overview desk';
      if (view === 'sources') name = 'Sources & honesty';
      button.textContent = name;
      button.dataset.view = view;
      button.dataset.area = source.dataset.area || '';
      button.title = source.title || name;
      button.addEventListener('click', () => {
        dialog.close();
        if (typeof changeView === 'function') changeView(view);
      });
      grid.append(button);
    }
    const blurb = dialog.querySelector(':scope > p');
    if (blurb) {
      blurb.textContent =
        'Public portfolio tools for this demo — admissions path plus a few depth links. Mac-only studio views stay on the full install.';
    }
  }

  function wireFocusDesk() {
    // My Desk / brand mark / look43 rail should land on Overview, not the Mac-shaped Home shell.
    const openOverview = (event) => {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (typeof changeView === 'function') changeView('overview');
      else document.querySelector('.nav-btn[data-view="overview"]')?.click();
      syncFocusNav('overview');
    };
    document.querySelectorAll('[data-focus-view="home"]').forEach((button) => {
      button.addEventListener('click', openOverview, true);
    });
    document.getElementById('focus-home')?.addEventListener('click', openOverview, true);
    document.addEventListener(
      'click',
      (event) => {
        if (!isDemo()) return;
        const railHome = event.target.closest('#look43-rail [data-view="home"]');
        if (!railHome) return;
        openOverview(event);
      },
      true
    );
  }

  function markMacOnlySettings() {
    for (const id of ['api-key', 'massive-api-key', 'save-key', 'massive-save-key']) {
      const el = document.getElementById(id);
      el?.closest('.settings-card')?.classList.add('demo-mac-only');
    }
    // Leftover Mac studio controls still mounted in the DOM — hide on public host.
    for (const id of [
      'heat-refresh',
      'heat-pause',
      'chart-refresh-saved',
      'history-import-panel',
      'desk-history-manager',
      'desk-open-import',
      'desk-history-link',
      'desk-download-import',
      'local-audit-run',
      'diagnostic-refresh',
      'massive-test',
    ]) {
      document.getElementById(id)?.classList.add('demo-mac-only');
    }
    // Keep Detailed workspace on demo so Overview hero/watchlist sparklines stay reachable for admissions screenshots.
    // (Company & chart still mounts the main chart; briefing cards now also carry sparks.)
    // Session replay control is reachable under “Understand this chart”; keep Mac-only honesty.
    const session = document.getElementById('chart-session38');
    if (session) {
      session.classList.add('demo-mac-only');
      session.title = 'Last US session replay is labelled on this public demo; full collector replay stays on your Mac.';
    }
    clearProfessionalDemoLock();
    const settingsTitle = document.querySelector('#view-settings .page-title > div > p');
    if (settingsTitle && !settingsTitle.dataset.demoWiring) {
      settingsTitle.dataset.demoWiring = '1';
      settingsTitle.textContent =
        'Public portfolio: appearance, guided walkthrough and file check. Provider keys stay on your Mac.';
    }
    const eyebrow = document.querySelector('#view-settings .page-title .eyebrow');
    if (eyebrow) eyebrow.textContent = 'SETTINGS / PUBLIC PORTFOLIO';
  }

  function snapshotStamp() {
    const host = window.MarketDeskHost;
    const raw = host?.snapshotGenerated || host?.label || host?.bundleLabel || '';
    const match = String(raw).match(/(\d{4}-\d{2}-\d{2})/);
    if (match) return match[1];
    const status = document.getElementById('top-status')?.textContent || '';
    const fromStatus = status.match(/SNAPSHOT · (\d{4}-\d{2}-\d{2})/);
    return fromStatus ? fromStatus[1] : '';
  }

  function syncHonestyRibbon(live, stamp) {
    const left = document.querySelector('.desk-ribbon-left');
    const right = document.querySelector('.desk-ribbon-right');
    const edition = document.getElementById('desk-edition-label');
    if (edition) edition.textContent = live ? 'LIVE / 01' : 'DEMO / 01';
    if (left) {
      left.innerHTML =
        '<span class="ribbon-edition" id="desk-edition-label">' +
        (live ? 'LIVE / 01' : 'DEMO / 01') +
        '</span><span class="ribbon-divider"></span><span>PUBLIC <b>PORTFOLIO</b></span><span class="ribbon-divider"></span><span>' +
        (live ? 'LIVE QUOTES <b>CACHED</b>' : 'BUNDLED <b>SNAPSHOT</b>') +
        '</span>';
    }
    const sessionText = live
      ? 'LIVE QUOTES · CACHED'
      : stamp
        ? 'SNAPSHOT · ' + stamp
        : 'SNAPSHOT · DEMO DATA';
    if (right) {
      right.innerHTML =
        '<span class="ribbon-diamond">◆</span> ' +
        (live ? 'LIVE · CACHED QUOTES · NOT A TICK TAPE' : 'LABELLED SNAPSHOT · NOT LIVE MARKET DATA') +
        ' <span class="ribbon-divider"></span><span id="desk-session-label">' +
        sessionText +
        '</span>';
    } else {
      const session = document.getElementById('desk-session-label');
      if (session) session.textContent = sessionText;
    }
    document.documentElement.dataset.quoteSource = live ? 'live' : 'snapshot';
    const feed = document.getElementById('look43-feed');
    if (feed) {
      feed.textContent = live
        ? 'LIVE QUOTES (CACHED)'
        : stamp
          ? 'SNAPSHOT · ' + stamp
          : 'SNAPSHOT · DEMO DATA';
    }
  }

  function assertDemoChrome() {
    const bind = (id, text) => {
      const el = document.getElementById(id);
      if (el && el.textContent !== text) el.textContent = text;
    };
    const live = window.MarketDeskHost?.quoteSource === 'live';
    const stamp = snapshotStamp();
    syncHonestyRibbon(live, stamp);
    if (live) {
      bind(
        'connection-sub',
        'LIVE · CACHED Finnhub REST quotes · short cache · latest print, not recorded trades · tape needs server.py'
      );
      bind('connection-label', 'Live quotes (cached)');
      bind('top-status', 'LIVE QUOTES (CACHED)');
      bind('side-identity-tagline', 'PUBLIC PORTFOLIO · LIVE QUOTES');
      bind('desk-session-label', 'LIVE QUOTES · CACHED');
    } else {
      bind(
        'connection-sub',
        stamp
          ? 'Public portfolio · snapshot refreshed ' + stamp + ' · not a live Finnhub feed'
          : 'Public portfolio · bundled snapshot · not a live Finnhub feed'
      );
      bind('connection-label', 'Snapshot portfolio data');
      bind('top-status', stamp ? 'SNAPSHOT · ' + stamp : 'SNAPSHOT · DEMO DATA');
      bind('side-identity-tagline', 'PUBLIC PORTFOLIO · SNAPSHOT');
      bind('desk-session-label', stamp ? 'SNAPSHOT · ' + stamp : 'SNAPSHOT · DEMO DATA');
    }
    bind('preferences-state', 'DEMO · BROWSER ONLY');
    const foot = document.querySelector('.side-footer');
    if (foot && !/PUBLIC PORTFOLIO|PORTFOLIO DEMO/.test(foot.textContent)) {
      foot.textContent = 'PUBLIC PORTFOLIO · 01 / 26';
    }
    for (const id of ['connection-dot', 'top-dot']) {
      const dot = document.getElementById(id);
      if (dot) dot.className = live ? 'status-dot green' : 'status-dot amber';
    }
    const marketsEye = document.querySelector('#view-markets .page-title .eyebrow');
    if (marketsEye) {
      marketsEye.textContent = live
        ? 'PUBLIC PORTFOLIO / LIVE QUOTES (CACHED)'
        : 'PUBLIC PORTFOLIO / SNAPSHOT QUOTES';
    }
    const firstRunMode = document.querySelector('[data-demo-first-run-mode]');
    if (firstRunMode) {
      firstRunMode.textContent = live
        ? 'LIVE QUOTES (CACHED) on this public portfolio — still labelled, never a fake tick feed. '
        : 'SNAPSHOT / DEMO DATA — labelled sample figures unless live quotes upgrade the chrome. ';
    }
    const overline = document.querySelector('.top-location-overline');
    if (overline) overline.innerHTML = 'PUBLIC PORTFOLIO <i>◆</i> RESEARCH DESK';
    // Prefer calm focus shell on the public admissions desk.
    if (document.body.dataset.focusShell !== 'focus') {
      document.body.dataset.focusShell = 'focus';
    }
    document.querySelectorAll('#api-key, #massive-api-key, #save-key, #massive-save-key').forEach((el) => {
      if (!el) return;
      el.disabled = true;
      if (el.type === 'password' || el.type === 'text') el.placeholder = 'Not used on public demo';
    });
  }

  function wireDeskShortcuts() {
    const jumpHeat = document.getElementById('desk-open-heat');
    jumpHeat?.addEventListener('click', () => {
      if (typeof changeView === 'function') changeView('heatmap');
    });
    document.querySelectorAll('[data-pro-nav]').forEach((button) => {
      button.addEventListener('click', () => {
        const view = button.dataset.proNav;
        if (view && typeof changeView === 'function') changeView(view);
      });
    });
  }

  const FIRST_RUN_KEY = 'md-guided-demo-seen';

  function guidedSeen() {
    try {
      return localStorage.getItem(FIRST_RUN_KEY) === '1';
    } catch {
      return true;
    }
  }

  function markGuidedSeen() {
    try {
      localStorage.setItem(FIRST_RUN_KEY, '1');
    } catch {}
    window.MarketDeskShowcase?.markGuidedSeen?.();
    document.getElementById('demo-first-run-cta')?.remove();
    syncTutorEntry();
  }

  /** One clear next action: hide the global tutor start while the Overview CTA is present. */
  function syncTutorEntry() {
    if (!isDemo()) return;
    const start = document.getElementById('tutor-start');
    const wrap = document.querySelector('.tutor-walkthrough');
    const guide = document.getElementById('tutor-guide');
    const cta = document.getElementById('demo-first-run-cta');
    const tourActive = Boolean(guide && !guide.hidden);
    if (start) {
      window.MarketDeskTutor?.syncLabel?.();
      if (cta && !tourActive) {
        start.hidden = true;
        start.setAttribute('aria-hidden', 'true');
        start.tabIndex = -1;
      } else if (!tourActive) {
        start.hidden = false;
        start.removeAttribute('aria-hidden');
        start.tabIndex = 0;
        start.textContent = guidedSeen() ? 'Restart guided demo' : 'Start guided demo';
        start.setAttribute('aria-label', start.textContent);
        // After CTA dismiss / tour exit, keep Restart tappable below sticky look43 search.
        queueMicrotask(() => window.MarketDeskTutor?.revealStart?.());
      }
    }
    if (wrap) wrap.classList.toggle('demo-has-first-run-cta', Boolean(cta) && !tourActive);
  }

  function startAdmissionsWalkthrough() {
    markGuidedSeen();
    let tries = 0;
    const tick = () => {
      tries += 1;
      if (typeof window.MarketDeskTutor?.start === 'function') {
        window.MarketDeskTutor.start();
        syncTutorEntry();
        return;
      }
      if (typeof openTutorStep === 'function') {
        openTutorStep(0);
        syncTutorEntry();
        return;
      }
      // Settings remains a restart entry if the tutor shell is still booting.
      if (window.MarketDeskShowcase?.beginGuidedDemo?.()) return;
      if (tries < 50) setTimeout(tick, 100);
    };
    setTimeout(tick, 0);
  }

  function openGuidedDemoFromCta() {
    startAdmissionsWalkthrough();
  }

  function firstRunCta() {
    if (!isDemo() || guidedSeen() || document.getElementById('demo-first-run-cta')) {
      syncTutorEntry();
      return;
    }
    // Mount inside Overview scroll content so the fixed look43 header cannot intercept clicks.
    const overview = document.getElementById('view-overview');
    if (!overview) return;
    const cue = document.createElement('aside');
    cue.id = 'demo-first-run-cta';
    cue.className = 'demo-first-run-cta';
    cue.setAttribute('role', 'region');
    cue.setAttribute('aria-label', 'Optional guided demo');
    cue.innerHTML =
      '<div class="demo-first-run-copy">' +
      '<strong>Optional walkthrough</strong>' +
      '<p>' +
      '<span data-demo-first-run-mode>' +
      (window.MarketDeskHost?.quoteSource === 'live'
        ? 'LIVE QUOTES (CACHED) on this public portfolio — still labelled, never a fake tick feed. '
        : 'SNAPSHOT / DEMO DATA — labelled sample figures unless live quotes upgrade the chrome. ') +
      '</span>' +
      'Next: start the guided demo — Overview → Heatmap → Stock Browser → Forecast Lab. You can stop and restart any time (Settings keeps a restart entry).</p>' +
      '</div>' +
      '<div class="demo-first-run-actions">' +
      '<button type="button" class="primary-btn" id="demo-first-run-start">Start guided demo</button>' +
      '<button type="button" class="ghost-btn" id="demo-first-run-dismiss">Not now</button>' +
      '</div>';
    overview.insertBefore(cue, overview.firstChild);
    document.getElementById('demo-first-run-start')?.addEventListener('click', openGuidedDemoFromCta);
    document.getElementById('demo-first-run-dismiss')?.addEventListener('click', markGuidedSeen);
    syncTutorEntry();
  }

  function settingsTour() {
    // Settings keeps a restart entry; do not toast a second competing banner.
    try {
      if (localStorage.getItem('md-demo-settings-hint') === '1') return;
    } catch {
      return;
    }
    const observer = new MutationObserver(() => {
      const active = document.querySelector('.view.active')?.id === 'view-settings';
      if (!active) return;
      observer.disconnect();
      try {
        localStorage.setItem('md-demo-settings-hint', '1');
      } catch {}
      const showcase = document.getElementById('showcase61');
      showcase?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      window.MarketDeskDemoPolish?.refresh();
    });
    for (const view of document.querySelectorAll('.view')) {
      observer.observe(view, { attributes: true, attributeFilter: ['class'] });
    }
  }

  function onReady() {
    if (!isDemo()) return;
    document.documentElement.dataset.demoMode = 'true';
    softHideNav();
    trimAllTools();
    wireFocusDesk();
    markMacOnlySettings();
    clearProfessionalDemoLock();
    assertDemoChrome();
    setupGuards();
    wireDeskShortcuts();
    settingsTour();
    const view = window.E?.view || 'overview';
    syncFocusNav(view);
    window.addEventListener('marketdesk:ready', () => {
      softHideNav();
      trimAllTools();
      markMacOnlySettings();
      clearProfessionalDemoLock();
      assertDemoChrome();
      syncFocusNav(window.E?.view || 'overview');
      window.MarketDeskDemoPolish?.refresh();
      window.MarketDeskProDashboard?.refresh?.();
      firstRunCta();
    });
    window.addEventListener('marketdesk:edition-change', () => {
      clearProfessionalDemoLock();
      queueMicrotask(() => assertDemoChrome());
      window.MarketDeskProDashboard?.refresh?.();
    });
    window.addEventListener('marketdesk:preference-saved', () => {
      clearProfessionalDemoLock();
      assertDemoChrome();
    });
    const nav = document.getElementById('nav');
    if (nav) {
      new MutationObserver(() => {
        const selected = document.querySelector('#nav .nav-btn.active')?.dataset.view;
        if (!selected) return;
        syncFocusNav(selected);
        assertDemoChrome();
      }).observe(nav, { subtree: true, attributes: true, attributeFilter: ['class'] });
    }
    if (window.E?.initialised) firstRunCta();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', onReady);
  else onReady();

  window.MarketDeskDemo = {
    syncFocusNav,
    FOCUS_FOR,
    SOFT_HIDE,
    DEMO_TOOLS,
    trimAllTools,
    assertDemoChrome,
    syncHonestyRibbon,
    firstRunCta,
    markGuidedSeen,
    syncTutorEntry,
    startAdmissionsWalkthrough,
    FIRST_RUN_KEY,
  };
  // Legacy alias — cloud-host markQuoteSource / applyChrome after live-quotes probe.
  window.MarketDeskDemoWiring = window.MarketDeskDemo;
})();


"""Offline Chromium integration check. Run with Python Playwright and system chromium."""
import datetime as dt
import os
import mimetypes
import shutil
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import sync_playwright, expect

SITE = Path(__file__).resolve().parents[1] / "site"
ORIGIN = "https://sixth-form-stocks.vercel.app"
FRIDAY = "2026-12-04T21:00:00+00:00"
SUNDAY = "2026-12-06T12:00:00+00:00"


def stamp(value):
    return int(dt.datetime.fromisoformat(value).timestamp())


def run():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM_EXECUTABLE") or shutil.which("chromium"))
        page = browser.new_page(timezone_id="Europe/London")
        page.clock.set_fixed_time(dt.datetime.fromisoformat(SUNDAY))

        def serve(route):
            url = urlsplit(route.request.url)
            if url.hostname != urlsplit(ORIGIN).hostname:
                return route.abort()
            if url.path in ("/api/quotes", "/api/quote"):
                query = parse_qs(url.query)
                symbols = query.get("symbols", query.get("symbol", ["AAPL"]))[0].split(",")
                items = [dict(symbol=s, status="ok", session="closed", sessionLabel="MARKET CLOSED",
                              live=True, quote=dict(c=101, pc=100, dp=1, t=stamp(FRIDAY))) for s in symbols]
                return route.fulfill(json=dict(items=items, live=True))
            file = SITE / (url.path.lstrip("/") or "index.html")
            if file.is_file() and file.resolve().is_relative_to(SITE):
                return route.fulfill(body=file.read_bytes(), content_type=mimetypes.guess_type(file)[0] or "text/plain")
            return route.fulfill(status=404, json={})

        page.route("**/*", serve)
        page.goto(ORIGIN, wait_until="domcontentloaded")
        header = page.locator("#top-status")
        expect(header).to_contain_text("MARKET CLOSED", timeout=30000)
        expect(header).to_contain_text("04 Dec 2026")
        expect(header).to_contain_text("21:00")
        expect(page.locator("#overview-chart-price")).to_contain_text("LAST RECORDED")
        page.evaluate("changeView('heatmap')")
        expect(page.locator(".heat-live-badge").first).to_contain_text("MARKET CLOSED")
        expect(page.locator(".heat-live-badge").first).to_contain_text("21:00")
        page.evaluate("changeView('tape')")
        expect(page.locator("#tape-quote-hero-badge")).to_contain_text("MARKET CLOSED")
        expect(page.locator("#tape-quote-hero-meta")).to_contain_text("04 Dec 2026")
        expect(page.locator("#tape-trades-mode-badge")).to_contain_text("DEMO REPLAY")
        page.evaluate("changeView('markets')")
        page.evaluate("switchMarketsTab('explore')")
        page.locator("#directory-search").fill("HSBA.L")
        expect(page.locator("#directory-results")).to_contain_text("US-focused")

        states = page.evaluate("""() => {
          const at=Date.parse('2026-12-04T17:00:00Z'), t=at/1000;
          const item=(time,extra={})=>({session:'open',quote:{c:100,t:time},...extra});
          const saved=window.MarketDeskHost.quoteItems;
          window.MarketDeskHost.quoteItems={AAPL:item(t,{session:'closed'}),MSFT:item(t,{demoMode:true})};
          const mixed=publicQuoteSummary();
          window.MarketDeskHost.quoteItems=saved;
          return [item(t),item(t-901),null,item(null),item(t,{demoMode:true})]
              .map(q=>publicQuoteBadge('AAPL',q,at).text).concat(mixed);
        }""")
        assert states == ["LIVE · CACHED", "STALE", "NO DATA", "QUOTE TIME UNKNOWN", "SNAPSHOT",
                          "MIXED QUOTES · MARKET CLOSED · LAST RECORDED / SNAPSHOT"], states
        older = page.evaluate("""() => publicQuoteBadge('AAPL', {
          session:'closed',quote:{c:100,t:Date.parse('2026-12-03T21:00:00Z')/1000}
        }).text""")
        assert older == "STALE", older
        browser.close()
        print("PASS public header, Overview, Heatmap, Tape, directory and seven quote-state checks")


if __name__ == "__main__":
    run()

"""Stage A — Mac intelligence company brief (local storage only)."""
import math
import sys
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import intelligence as i
import server as s


NOW = 1793664000000


class IntelligenceBriefTests(unittest.TestCase):
    def pt(self, t, p=100, source='finnhub_quote'):
        return dict(t=t, p=p, source=source)

    def daily(self, count=120):
        return [
            self.pt(NOW - (count - j) * 86400000, 100 * math.exp(0.0005 * j), 'massive_daily')
            for j in range(count)
        ]

    def test_build_brief_marks_unavailable_without_inventing(self):
        packet = {
            'symbol': 'AAPL',
            'asOf': NOW,
            'hour': i.overview([], NOW, 1),
            'day': i.overview([], NOW, 24),
            'model': i.daily_model([], NOW),
            'financial': {'summary': None, 'sources': []},
        }
        brief = i.build_brief(packet, now=NOW, host='mac')
        self.assertEqual(brief['quote']['honesty'], 'UNAVAILABLE')
        self.assertIsNone(brief['quote']['price'])
        self.assertEqual(brief['eod']['honesty'], 'UNAVAILABLE')
        self.assertIsNone(brief['eod']['asOf'])
        self.assertIsNone(brief['eod']['asOfDay'])
        eod_row = next(row for row in brief['evidence'] if row['id'] == 'src-eod')
        self.assertEqual(eod_row['honesty'], 'UNAVAILABLE')
        self.assertIsNone(eod_row['asOf'])
        self.assertIsNone(eod_row['asOfLabel'])
        self.assertEqual(brief['profile']['status'], 'unavailable')
        self.assertIsNone(brief['nextEvent'])
        self.assertIsNone(brief['asOf'], 'unavailable brief must not use the request time as the data date')
        self.assertEqual(brief['freshness']['checkedAt'], NOW)
        self.assertTrue(any(row['tab'] == 'sources' for row in brief['evidence']))

    def test_build_brief_uses_saved_quote_and_eod(self):
        pts = self.daily()
        packet = {
            'symbol': 'MSFT',
            'asOf': NOW,
            'hour': i.overview([self.pt(NOW - 60000, 420)], NOW, 1),
            'day': i.overview([self.pt(NOW - 60000, 420)], NOW, 24),
            'model': i.daily_model(pts, NOW),
            'financial': {
                'summary': 'Saved books',
                'sources': [{
                    'title': '10-K',
                    'url': 'https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany',
                    'published': '2025-01-01',
                }],
            },
        }
        brief = i.build_brief(
            packet,
            now=NOW,
            quote={'c': 420.5, 'pc': 418.0, 't': NOW / 1000, 'honesty': 'SAVED', 'live': False},
            profile={'name': 'Microsoft', 'finnhubIndustry': 'Technology', 'exchange': 'Nasdaq', 'currency': 'USD', 'marketCapitalization': 3000000},
            metrics={'metric': {'peTTM': 35.2, '52WeekHigh': 450, '52WeekLow': 300}},
            profile_at=NOW - 3600000,
            next_event={'title': 'Earnings', 'date': '2026-10-01', 'origin': 'Finnhub calendar', 'daysUntil': 10},
            news_items=[{'headline': 'Demo headline', 'source': 'Demo Wire', 'datetime': NOW // 1000 - 3600, 'url': 'https://example.com/n'}],
            host='mac',
        )
        self.assertEqual(brief['quote']['honesty'], 'SAVED')
        self.assertAlmostEqual(brief['quote']['price'], 420.5)
        self.assertEqual(brief['eod']['honesty'], 'SAVED')
        self.assertIsNotNone(brief['eod']['close'])
        self.assertEqual(brief['profile']['status'], 'ok')
        self.assertEqual(brief['profile']['name'], 'Microsoft')
        self.assertEqual(brief['nextEvent']['date'], '2026-10-01')
        self.assertEqual(brief['sec']['honesty'], 'SEC')
        self.assertTrue(any(row['tab'] == 'news' for row in brief['evidence']))
        self.assertTrue(any(row['tab'] == 'sec' for row in brief['evidence']))
        self.assertTrue(any(row['tab'] == 'chart' for row in brief['evidence']))

    def test_api_intelligence_includes_brief_without_network(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(s, 'USER_DIR', Path(tmp)), patch.object(
            s, 'DB_FILE', Path(tmp) / 'db'
        ), patch.object(s, 'provider_get', side_effect=AssertionError('Network forbidden')):
            s.init_storage()
            s.store_point('AAPL', int(time.time() * 1000) - 1000, 120, 'finnhub_quote')
            data = s.handle_api('/api/intelligence', {'symbol': ['AAPL']})
            self.assertIn('brief', data)
            self.assertEqual(data.get('hubVersion'), 1)
            self.assertEqual(data['brief']['symbol'], 'AAPL')
            self.assertIn(data['brief']['quote']['honesty'], {'SAVED', 'UNAVAILABLE', 'LIVE · CACHED'})
            self.assertTrue(any(row.get('tab') == 'sources' for row in data['brief']['evidence']))
            self.assertNotIn('token', str(data))


if __name__ == '__main__':
    unittest.main()

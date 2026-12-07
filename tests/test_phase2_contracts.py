"""Mac route contracts paired with the public Node fixtures."""
import json
from pathlib import Path
import unittest
from unittest.mock import patch

import crypto38
import test_v3_api as fixture

s = fixture.s
ROOT = Path(__file__).resolve().parents[1]
CONTRACT = json.loads(Path(__file__).with_name('phase2-contracts.json').read_text())
CATALOG = json.loads((ROOT / 'lib' / 'crypto-catalog.json').read_text())


class MacContracts(unittest.TestCase):
    setUp = fixture.V3APITests.setUp

    def test_symbols_and_quote_batch(self):
        for raw, expected in CONTRACT['symbols'].items():
            with self.subTest(raw=raw):
                if expected:
                    self.assertEqual(s.valid_symbol(raw), expected)
                else:
                    with self.assertRaises(ValueError):
                        s.valid_symbol(raw)
        limit = CONTRACT['quoteLimits']['mac']
        symbols = [f'X{i}' for i in range(limit)]
        with patch.object(s, 'provider_get', return_value=({}, False)) as provider:
            self.assertEqual([row['symbol'] for row in s.handle_api('/api/quotes', {
                'symbols': [','.join(symbols)],
            })['items']], symbols)
            self.assertEqual(provider.call_count, limit)
            with self.assertRaisesRegex(ValueError, '1–12'):
                s.handle_api('/api/quotes', {'symbols': [','.join([*symbols, 'EXTRA'])]})
            self.assertEqual(provider.call_count, limit)

    def test_candle_resolution_reaches_provider(self):
        with patch.object(s, 'get_massive_key', return_value=None),              patch.object(s, 'provider_get', return_value=({}, False)) as provider:
            for resolution in CONTRACT['resolutions']['mac']:
                with self.subTest(resolution=resolution):
                    reply = s.handle_api('/api/candles', {
                        'symbol': ['AAPL'], 'from': ['1764547200'], 'to': ['1764633600'],
                        'resolution': [resolution],
                    })
                    self.assertEqual(reply['status'], 'no_data')
                    self.assertEqual(provider.call_args.args[1]['resolution'], resolution)
            with self.assertRaisesRegex(ValueError, 'Unsupported chart resolution'):
                s.handle_api('/api/candles', {'symbol': ['AAPL'], 'resolution': ['2']})

    def test_tape_and_ai_provenance(self):
        events = [{'t': 1764547200000, 'p': 123, 'v': 4}]
        with patch.object(s, 'get_tape_events', return_value=events):
            tape = s.handle_api('/api/tape', {'symbol': ['AAPL']})
        self.assertEqual(tape['events'], events)
        self.assertIn('Locally recorded Finnhub WebSocket', tape['source'])
        self.assertFalse(tape['complete_market_tape'])
        ask = CONTRACT['ask']
        reply = s.handle_api('/api/v3/ask48', {'question': [ask['question']], 'symbol': ['AAPL']})
        self.assertEqual(reply['kind'], ask['kind'])
        self.assertIs(reply['supported'], ask['supported'])
        self.assertIs(reply['offline'], True)
        intel = s.handle_api('/api/intelligence', {'symbol': ['AAPL']})
        self.assertEqual(intel['symbol'], 'AAPL')
        self.assertTrue({'hour', 'day', 'model', 'financial'} <= intel.keys())
        self.assertIn('local observations', intel['retention'])
        self.assertFalse(intel.get('demoMode', False))

    def test_mac_distribution_includes_shared_crypto_catalog(self):
        """Start Market Desk.command runs server.py from the repo root — lib/ must travel with it."""
        catalog_path = ROOT / 'lib' / 'crypto-catalog.json'
        launcher = ROOT / 'Start Market Desk.command'
        self.assertTrue(catalog_path.is_file())
        self.assertTrue(launcher.is_file())
        self.assertIn('python3 server.py', launcher.read_text())
        self.assertEqual(crypto38.PRODUCTS, CATALOG['products'])
        self.assertEqual(
            {name: tuple(values) for name, values in CATALOG['ranges'].items()},
            crypto38.RANGES,
        )

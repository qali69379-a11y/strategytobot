"""Checks the maths with fixed prices, no internet needed: python3 -m unittest"""
import unittest

import scanner
from scanner import Quote

FEES = {name: 0.1 for name in scanner.EXCHANGES}


class CrossTest(unittest.TestCase):
    def setUp(self):
        self.books = {
            'binance': {('BTC', 'USDT'): Quote(99.0, 2, 100.0, 3, None), ('XYZ', 'USDT'): Quote(1.0, 9, 1.1, 9, None)},
            'okx': {('BTC', 'USDT'): Quote(101.0, 1, 102.0, 5, 1e6), ('XYZ', 'USDT'): Quote(9.0, 9, 9.1, 9, 1e6)},
        }

    def test_net_is_gap_minus_both_fees(self):
        best = scanner.cross_gaps(self.books, FEES)[0]
        self.assertEqual((best.coin, best.buy_at, best.sell_at), ('BTC', 'binance', 'okx'))
        self.assertAlmostEqual(best.gross, 1.0)
        self.assertAlmostEqual(best.net, (1.01 * 0.999 * 0.999 - 1) * 100)
        self.assertAlmostEqual(best.size, 100.0)      # 1 BTC wanted at the bid, bought at 100

    def test_same_name_different_coin_is_skipped(self):
        self.assertNotIn('XYZ', [g.coin for g in scanner.cross_gaps(self.books, FEES)])

    def test_low_volume_and_coin_filter(self):
        self.assertEqual(scanner.cross_gaps(self.books, FEES, min_volume=2e6), [])
        self.assertEqual(scanner.cross_gaps(self.books, FEES, coins={'ETH'}), [])

    def test_equal_prices_lose_the_fees(self):
        same = Quote(100.0, 1, 100.0, 1, 1e6)
        books = {'okx': {('BTC', 'USDT'): same}, 'gate': {('BTC', 'USDT'): same}}
        for gap in scanner.cross_gaps(books, FEES):
            self.assertAlmostEqual(gap.gross, 0)
            self.assertLess(gap.net, -0.19)


class TriangularTest(unittest.TestCase):
    def test_both_directions(self):
        book = {('BTC', 'USDT'): Quote(100.0, 5, 100.0, 5, 1e6), ('ETH', 'USDT'): Quote(10.0, 50, 10.0, 50, 1e6),
                ('ETH', 'BTC'): Quote(0.101, 40, 0.101, 40, 1e6)}
        loops = {l.path: l for l in scanner.triangular_loops(book, 0.1)}
        good = loops['USDT > ETH > BTC > USDT']
        self.assertAlmostEqual(good.gross, 1.0)
        self.assertAlmostEqual(good.net, (1.01 * 0.999 ** 3 - 1) * 100)
        self.assertAlmostEqual(good.size, 400.0)
        self.assertLess(loops['USDT > BTC > ETH > USDT'].gross, 0)


class ReaderTest(unittest.TestCase):
    def test_symbols(self):
        self.assertEqual(scanner.split('ETHBTC'), ('ETH', 'BTC'))
        self.assertEqual(scanner.split('BTCFDUSD'), ('BTC', 'FDUSD'))
        self.assertIsNone(scanner.split('USDT'))
        self.assertEqual(scanner.pair('SOL-USDT', '-'), ('SOL', 'USDT'))

    def test_empty_prices_are_not_used(self):
        self.assertFalse(scanner.usable(Quote(0, 0, 1, 1, 1)))
        self.assertFalse(scanner.usable(Quote(2, 1, 1, 1, 1)))
        self.assertEqual(scanner.number(None), 0.0)

    def test_fees(self):
        self.assertEqual(scanner.read_fees('binance=0.075')['binance'], 0.075)
        self.assertEqual(scanner.read_fees('')['okx'], scanner.DEFAULT_FEE)
        for wrong in ('nope=1', 'okx=abc', 'okx=50'):
            with self.assertRaises(SystemExit):
                scanner.read_fees(wrong)


if __name__ == '__main__':
    unittest.main()

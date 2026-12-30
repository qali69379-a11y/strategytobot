#!/usr/bin/env python3
"""Crypto arbitrage scanner: shows price gaps between exchanges, after fees.

Read-only. It uses public prices, needs no API key and cannot place an order.
Python 3.8 or newer, no packages to install.

    python3 scanner.py                     one scan across all exchanges
    python3 scanner.py --watch 10          scan again every 10 seconds
    python3 scanner.py --triangular okx    three-step loops on one exchange

By Botrada, https://www.botrada.com   Licence: MIT
"""
import argparse
import csv
import json
import sys
import time
import urllib.request
from collections import namedtuple
from concurrent.futures import ThreadPoolExecutor

Quote = namedtuple('Quote', 'bid bid_size ask ask_size volume')   # volume: 24 hours, in the quote coin
Gap = namedtuple('Gap', 'coin buy_at sell_at buy sell gross net size')
Loop = namedtuple('Loop', 'path gross net size')

DEFAULT_FEE = 0.10          # percent per trade; a common starting level, check your own account
HUBS = ('BTC', 'ETH', 'BNB', 'USDC', 'EUR', 'TRY')
QUOTES = ('FDUSD', 'USDT', 'USDC', 'BTC', 'ETH', 'BNB', 'EUR', 'TRY', 'BRL', 'USD')
SAME_VALUE = {'USDT', 'USDC', 'FDUSD', 'TUSD', 'USD', 'DAI', 'USDP', 'USD1', 'USDE'}


def number(value):
    try:
        return float(value)
    except (TypeError, ValueError):
        return 0.0


def split(symbol):
    """BTCUSDT -> (BTC, USDT). None when the quote coin is not known."""
    for quote in QUOTES:
        if symbol.endswith(quote) and len(symbol) > len(quote):
            return symbol[:-len(quote)], quote
    return None


def pair(symbol, separator):
    parts = symbol.split(separator)
    return (parts[0], parts[1]) if len(parts) == 2 else None


def read_binance(data):
    # bookTicker has no volume, so the volume filter is not applied to Binance
    return {split(d['symbol']): Quote(number(d['bidPrice']), number(d['bidQty']), number(d['askPrice']),
                                      number(d['askQty']), None) for d in data if split(d['symbol'])}


def read_okx(data):
    return {pair(d['instId'], '-'): Quote(number(d['bidPx']), number(d['bidSz']), number(d['askPx']),
                                          number(d['askSz']), number(d['volCcy24h'])) for d in data['data']}


def read_kucoin(data):
    return {pair(d['symbol'], '-'): Quote(number(d['buy']), number(d.get('bestBidSize')), number(d['sell']),
                                          number(d.get('bestAskSize')), number(d['volValue']))
            for d in data['data']['ticker']}


def read_gate(data):
    return {pair(d['currency_pair'], '_'): Quote(number(d['highest_bid']), number(d.get('highest_size')),
                                                 number(d['lowest_ask']), number(d.get('lowest_size')),
                                                 number(d['quote_volume'])) for d in data}


def read_bitget(data):
    return {split(d['symbol']): Quote(number(d['bidPr']), number(d['bidSz']), number(d['askPr']), number(d['askSz']),
                                      number(d['quoteVolume'])) for d in data['data'] if split(d['symbol'])}


EXCHANGES = {
    'binance': ('https://data-api.binance.vision/api/v3/ticker/bookTicker', read_binance),
    'okx': ('https://www.okx.com/api/v5/market/tickers?instType=SPOT', read_okx),
    'kucoin': ('https://api.kucoin.com/api/v1/market/allTickers', read_kucoin),
    'gate': ('https://api.gateio.ws/api/v4/spot/tickers', read_gate),
    'bitget': ('https://api.bitget.com/api/v2/spot/market/tickers', read_bitget),
}


# One pair, straight from the live order book. The bulk lists above can be a few seconds old.
LIVE = {
    'binance': ('https://data-api.binance.vision/api/v3/depth?limit=5&symbol={0}{1}', lambda d: (d['bids'][0], d['asks'][0])),
    'okx': ('https://www.okx.com/api/v5/market/books?sz=1&instId={0}-{1}', lambda d: (d['data'][0]['bids'][0], d['data'][0]['asks'][0])),
    'kucoin': ('https://api.kucoin.com/api/v1/market/orderbook/level2_20?symbol={0}-{1}', lambda d: (d['data']['bids'][0], d['data']['asks'][0])),
    'gate': ('https://api.gateio.ws/api/v4/spot/order_book?limit=1&currency_pair={0}_{1}', lambda d: (d['bids'][0], d['asks'][0])),
    'bitget': ('https://api.bitget.com/api/v2/spot/market/orderbook?limit=1&symbol={0}{1}', lambda d: (d['data']['bids'][0], d['data']['asks'][0])),
}


def usable(quote):
    return quote.bid > 0 and quote.ask > 0 and quote.ask >= quote.bid


def get(url, timeout=10):
    request = urllib.request.Request(url, headers={'User-Agent': 'crypto-arbitrage-scanner'})
    with urllib.request.urlopen(request, timeout=timeout) as answer:
        return json.load(answer)


def fetch(name):
    """All spot prices of one exchange: {(coin, quote coin): Quote}, and the seconds it took."""
    url, reader = EXCHANGES[name]
    start = time.monotonic()
    data = get(url)
    book = {key: quote for key, quote in reader(data).items() if key and usable(quote)}
    return book, time.monotonic() - start


def fetch_all(names):
    """Asks every exchange at the same moment, so the prices are close in time."""
    books, notes = {}, []
    with ThreadPoolExecutor(len(names)) as pool:
        for name, job in [(n, pool.submit(fetch, n)) for n in names]:
            try:
                books[name], seconds = job.result()
                notes.append('%s %d pairs in %.1fs' % (name, len(books[name]), seconds))
            except (OSError, ValueError, KeyError, TypeError) as error:
                notes.append('%s not available (%s)' % (name, str(error)[:60] or type(error).__name__))
    return books, notes


def live(name, key):
    """Best bid and ask of one pair right now, or None."""
    url, read = LIVE[name]
    try:
        bid, ask = read(get(url.format(*key), 6))
        quote = Quote(number(bid[0]), number(bid[1]), number(ask[0]), number(ask[1]), None)
        return quote if usable(quote) else None
    except (OSError, ValueError, KeyError, IndexError, TypeError):
        return None


def live_books(wanted):
    """wanted: set of (exchange, pair). Returns the same shape as fetch_all."""
    books, wanted = {}, sorted(wanted)
    if wanted:
        with ThreadPoolExecutor(min(12, len(wanted))) as pool:
            for (name, key), quote in zip(wanted, pool.map(lambda w: live(*w), wanted)):
                if quote:
                    books.setdefault(name, {})[key] = quote
    return books


def cross_gaps(books, fees, coins=None, min_volume=100000, max_gap=5.0, quote_coin='USDT'):
    """Buy at the ask on one exchange, sell at the bid on another. Best net result first."""
    gaps = []
    names = list(books)
    every_coin = {base for book in books.values() for base, quote in book if quote == quote_coin}
    for coin in every_coin - SAME_VALUE:
        if coins and coin not in coins:
            continue
        for buy_at in names:
            buy = books[buy_at].get((coin, quote_coin))
            if not buy or (buy.volume is not None and buy.volume < min_volume):
                continue
            for sell_at in names:
                sell = books[sell_at].get((coin, quote_coin))
                if sell_at == buy_at or not sell or (sell.volume is not None and sell.volume < min_volume):
                    continue
                gross = (sell.bid / buy.ask - 1) * 100
                if abs(gross) > max_gap:
                    continue        # nearly always two different coins with one name, or a closed market
                kept = (1 - fees[buy_at] / 100) * (1 - fees[sell_at] / 100)
                net = (sell.bid / buy.ask * kept - 1) * 100
                size = min(buy.ask_size, sell.bid_size) * buy.ask
                gaps.append(Gap(coin, buy_at, sell_at, buy.ask, sell.bid, gross, net, size))
    return sorted(gaps, key=lambda g: g.net, reverse=True)


def triangular_loops(book, fee, start='USDT', max_gap=5.0, min_volume=100000):
    """start -> coin -> hub -> start, and the other way round, on one exchange."""
    loops = []
    kept = (1 - fee / 100) ** 3
    for hub in HUBS:
        hub_quote = book.get((hub, start))
        if hub == start or not hub_quote:
            continue
        for (coin, quote), cross in book.items():
            coin_quote = book.get((coin, start))
            if quote != hub or coin in (start, hub) or not coin_quote:
                continue
            if coin_quote.volume is not None and coin_quote.volume < min_volume:
                continue
            ways = (
                ('%s > %s > %s > %s' % (start, coin, hub, start),
                 1 / coin_quote.ask * cross.bid * hub_quote.bid,
                 min(coin_quote.ask_size, cross.bid_size) * coin_quote.ask, hub_quote.bid_size * hub_quote.bid),
                ('%s > %s > %s > %s' % (start, hub, coin, start),
                 1 / hub_quote.ask / cross.ask * coin_quote.bid,
                 min(coin_quote.bid_size, cross.ask_size) * coin_quote.bid, hub_quote.ask_size * hub_quote.ask),
            )
            for path, rate, coin_size, hub_size in ways:
                gross = (rate - 1) * 100
                if abs(gross) <= max_gap:
                    loops.append(Loop(path, gross, (rate * kept - 1) * 100, min(coin_size, hub_size)))
    return sorted(loops, key=lambda l: l.net, reverse=True)


def price(value):
    return '%.2f' % value if value >= 100 else '%.6g' % value


def show_cross(gaps, top):
    print('%-10s %-9s %-9s %12s %12s %8s %8s %11s' % ('coin', 'buy at', 'sell at', 'buy', 'sell', 'gap %', 'net %', 'size USDT'))
    for g in gaps[:top]:
        print('%-10s %-9s %-9s %12s %12s %8.3f %8.3f %11.0f'
              % (g.coin, g.buy_at, g.sell_at, price(g.buy), price(g.sell), g.gross, g.net, g.size))


def show_loops(loops, top):
    print('%-32s %8s %8s %11s' % ('loop', 'gap %', 'net %', 'size USDT'))
    for l in loops[:top]:
        print('%-32s %8.3f %8.3f %11.0f' % (l.path, l.gross, l.net, l.size))


def save(path, rows):
    stamp = time.strftime('%Y-%m-%d %H:%M:%S')
    with open(path, 'a', newline='', encoding='utf-8') as f:
        out = csv.writer(f)
        if f.tell() == 0 and rows:
            out.writerow(('time',) + rows[0]._fields)
        out.writerows((stamp,) + tuple(row) for row in rows)


def read_fees(text):
    fees = {name: DEFAULT_FEE for name in EXCHANGES}
    for item in filter(None, (text or '').split(',')):
        name, _, value = item.partition('=')
        name = name.strip().lower()
        if name not in EXCHANGES:
            raise SystemExit('Unknown exchange in --fees: %s' % name)
        try:
            fees[name] = float(value)
        except ValueError:
            raise SystemExit('Write a fee like binance=0.075')
        if not 0 <= fees[name] < 5:
            raise SystemExit('A fee is a percent per trade between 0 and 5, for example binance=0.075')
    return fees


def confirm(args, fees, rows):
    if args.triangular:
        keys = set()
        for row in rows:
            _, a, b, start = row.path.split(' > ')
            coin, hub = (a, b) if b in HUBS and (a not in HUBS or HUBS.index(b) < HUBS.index(a)) else (b, a)
            keys |= {(args.triangular, k) for k in ((coin, start), (hub, start), (coin, hub), (hub, coin))}
        book = live_books(keys).get(args.triangular, {})
        again = {l.path: l for l in triangular_loops(book, fees[args.triangular], max_gap=args.max_gap)}
        return sorted((again[r.path] for r in rows if r.path in again), key=lambda l: l.net, reverse=True)
    books = live_books({(name, (g.coin, 'USDT')) for g in rows for name in (g.buy_at, g.sell_at)})
    wanted = {(g.coin, g.buy_at, g.sell_at) for g in rows}
    return [g for g in cross_gaps(books, fees, max_gap=args.max_gap) if (g.coin, g.buy_at, g.sell_at) in wanted]


def scan(args, fees, names, coins):
    print(time.strftime('\n%Y-%m-%d %H:%M:%S'))
    books, notes = fetch_all(names)
    print('  ' + ', '.join(notes))
    if args.triangular:
        found = triangular_loops(books.get(args.triangular, {}), fees[args.triangular], max_gap=args.max_gap,
                                 min_volume=args.min_volume)
        show = show_loops
    else:
        found = cross_gaps(books, fees, coins, args.min_volume, args.max_gap)
        show = show_cross
    if not found:
        print('Nothing to compare. Check the connection, the coin names or lower --min-volume.')
        return
    # second look: ask for the live order book of the best rows and work them out again
    first = [row for row in found if row.net > 0]
    rows = confirm(args, fees, (first or found)[:max(args.top, 20)])
    good = [row for row in rows if row.net > 0 and row.size >= args.min_size]
    show(good or rows, args.top)
    if first:
        print('First look: %d above fees. Checked again on the live order book: %d of the best %d are still there.'
              % (len(first), len(good), min(len(first), max(args.top, 20))))
    if good:
        print('Not counted: slippage beyond the size shown, transfer cost, delay, and closed deposits or withdrawals.')
    else:
        print('Nothing beats the fees right now. That is the normal result.')
    if args.csv:
        save(args.csv, (good or rows)[:args.top])


def main(argv=None):
    p = argparse.ArgumentParser(description='Shows crypto price gaps after fees. Read-only: no keys, no orders.')
    p.add_argument('--exchanges', help='for example binance,okx (default: all of %s)' % ', '.join(EXCHANGES))
    p.add_argument('--coins', help='only these coins, for example BTC,ETH,SOL')
    p.add_argument('--triangular', choices=list(EXCHANGES), help='look for three-step loops on one exchange')
    p.add_argument('--fees', help='your fee in percent per trade, for example binance=0.075,okx=0.1')
    p.add_argument('--min-volume', type=float, default=100000, help='skip pairs below this 24h volume in USDT (default 100000)')
    p.add_argument('--min-size', type=float, default=20, help='skip gaps worth less than this many USDT at the best price (default 20)')
    p.add_argument('--max-gap', type=float, default=5.0, help='skip gaps above this percent, usually two different coins with one name (default 5)')
    p.add_argument('--top', type=int, default=15, help='rows to show (default 15)')
    p.add_argument('--watch', type=float, metavar='SECONDS', help='scan again every so many seconds (5 or more)')
    p.add_argument('--csv', metavar='FILE', help='add every shown row to a CSV file')
    args = p.parse_args(argv)

    fees = read_fees(args.fees)
    names = [n.strip().lower() for n in (args.exchanges or ','.join(EXCHANGES)).split(',') if n.strip()]
    unknown = [n for n in names if n not in EXCHANGES]
    if unknown:
        p.error('unknown exchange: %s' % ', '.join(unknown))
    if args.triangular:
        names = [args.triangular]
    elif len(set(names)) < 2:
        p.error('two or more exchanges are needed to compare prices')
    if args.watch is not None and args.watch < 5:
        p.error('--watch must be 5 seconds or more, to stay inside the exchanges\' limits')
    coins = {c.strip().upper() for c in args.coins.split(',') if c.strip()} if args.coins else None

    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(line_buffering=True)     # rows appear at once, also in a log file
    try:
        while True:
            scan(args, fees, names, coins)
            if not args.watch:
                return 0
            time.sleep(args.watch)
    except KeyboardInterrupt:
        print('\nStopped.')
        return 0


if __name__ == '__main__':
    sys.exit(main())

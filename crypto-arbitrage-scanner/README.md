# Crypto arbitrage scanner

Shows the price gaps between **Binance, OKX, KuCoin, Gate and Bitget** after trading fees, and three-step (triangular) loops on one exchange.

It only reads public prices. No API key, no account, no orders. Python 3.8 or newer, nothing to install.

```
python3 scanner.py                              all exchanges, one scan
python3 scanner.py --coins BTC,ETH,SOL          only these coins
python3 scanner.py --watch 10 --csv gaps.csv    every 10 seconds, saved to a file
python3 scanner.py --triangular okx             loops such as USDT > BTC > ETH > USDT
python3 scanner.py --fees binance=0.075,okx=0.08   your own fee level, in percent
```

On Windows, type `py` in place of `python3`.

## Example

A real scan from 30 December 2026, shortened:

```
coin       buy at    sell at            buy         sell    gap %    net %   size USDT
TAO        binance   kucoin          163.60       166.20    1.589    1.386        2876
AKT        kucoin    gate            0.3526       0.3566    1.134    0.932          32
ZEC        kucoin    okx             940.49       945.26    0.508    0.307          24
First look: 59 above fees. Checked again on the live order book: 11 of the best 20 are still there.
```

- **gap %** is the difference between the buy price on one exchange and the sell price on the other.
- **net %** is what is left after one trading fee on each side. The default fee is 0.10% per trade, so set your own with `--fees`.
- **size USDT** is how much you could trade at that price.

## Read this before you get excited

- A gap that stays open for minutes often means deposits or withdrawals of that coin are closed.
- The scanner assumes you already hold funds on both exchanges. Moving coins costs more and takes time.
- Slippage beyond the shown size and the delay of your own orders are not counted.
- Two different coins can share one name. Gaps above 5% are skipped for that reason (`--max-gap`).
- On the big coins, the normal result is that nothing beats the fees.

This is a tool for learning and checking, not financial advice. It does not promise a profit.

## How it works

1. Asks all exchanges for their full price list at the same moment.
2. Works out every pair of exchanges for every USDT coin, after fees.
3. Asks for the live order book of the best results and works them out again, because price lists can be a few seconds old.

The maths has tests that need no internet: `python3 -m unittest`

## Want a bot that trades the gaps?

I build custom arbitrage and trading bots with testnet mode, a kill switch, a daily loss limit and full source code.

- [Arbitrage bots and prices](https://www.botrada.com/crypto-arbitrage-bot)
- [Arbitrage calculator: what a gap is worth after costs](https://www.botrada.com/crypto-arbitrage-calculator)
- [Ask a question](https://www.botrada.com/contact)

Found a mistake in the scanner? Open an issue here.

## Licence

MIT, see [LICENSE](LICENSE).

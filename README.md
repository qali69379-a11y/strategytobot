# Botrada (earlier StrategyToBot)

**Live site: https://www.botrada.com/**

Free trading tools for MT5 and TradingView traders:

- [Pine Script to MT5 converter check](https://www.botrada.com/pine-script-to-mt5)
- [XAUUSD gold lot size calculator](https://www.botrada.com/xauusd-lot-size-calculator)
- [Forex lot size calculator](https://www.botrada.com/forex-lot-size-calculator)
- [Pip value calculator](https://www.botrada.com/pip-value-calculator)
- [XAUUSDm contract size](https://www.botrada.com/xauusdm-contract-size)
- [Telegram signal copier tester for MT5](https://www.botrada.com/telegram-signal-copier-mt5)
- [TradingView alerts to MT5 webhook builder](https://www.botrada.com/tradingview-alerts-to-mt5)
- [MT5 EA kaise banwayein (Roman Urdu guide)](https://www.botrada.com/mt5-ea-kaise-banwayein)

Site files are in `docs/`. Every push to the `botrada` branch updates the live site by itself: Cloudflare runs `npx wrangler deploy` with `wrangler.jsonc`. The assistant in the corner is `worker/index.js` (rules) and `src/facts.txt` (what it knows). The old GitHub Pages address (branch `main`) forwards to www.botrada.com. Page sources are in `src/`; rebuild with `cd src && python3 build.py` (SITE_URL defaults to https://www.botrada.com).

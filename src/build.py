#!/usr/bin/env python3
"""Builds the static site into ../site from the page bodies in this folder."""
import json, os, random, html, re

SITE = os.environ.get('SITE_URL', 'https://www.botrada.com')
BRAND = 'Botrada'
FIVERR_EA = 'https://www.fiverr.com/qadirali77/develop-a-custom-mt5-expert-advisor-trading-bot-from-your-rules-1f8a'
FIVERR_ARB = 'https://www.fiverr.com/qadirali77/develop-a-professional-hft-crypto-arbitrage-bot-and-dark-pool-system'
FIVERR = 'https://www.fiverr.com/qadirali77'
UPWORK = 'https://www.upwork.com/freelancers/~0171de03e2a18777f2'
GITHUB = 'https://github.com/qali69379-a11y/crypto-arbitrage-scanner'
CONTRA = 'https://contra.com/qadir_ali_wvzbukrk/work'
YOUTUBE = 'https://www.youtube.com/@StrategyToBot'
TIKTOK = 'https://www.tiktok.com/@strategytobot.dev'
EMAIL = os.environ.get('ORDER_EMAIL', 'orders@botrada.com')   # must exist before the site goes live (Cloudflare Email Routing)
DIRECT_OFF = 10   # percent off the marketplace price for a direct order
MQL = 'https://www.mql5.com/en/market/product/'
# order key, marketplace price, text key or name, English name for the message, where, link, monthly rent on MQL5
BUILDS = [('ea', 120, 's2', 'MT5 bot from my rules or Pine Script', 'Fiverr', FIVERR_EA, ''), ('ea2', 250, 's3', 'Advanced MT5 bot', 'Fiverr', FIVERR_EA, ''),
          ('fix', 50, 's1', 'Fix or small change to an MT5 bot', 'Fiverr', FIVERR_EA, ''), ('tri', 100, 'b_o1', 'Triangular arbitrage bot, one exchange', 'Fiverr', FIVERR_ARB, ''),
          ('cross', 300, 'b_o2', 'Arbitrage bot, two exchanges', 'Fiverr', FIVERR_ARB, ''), ('full', 700, 'b_o3', 'Full arbitrage system, up to three exchanges', 'Fiverr', FIVERR_ARB, ''),
          ('own', 0, 'b_o4', 'Crypto bot for my own strategy', 'Fiverr', FIVERR_ARB, '')]
BOTS = [('trend', 500, 'TrendBreak Gold', 'TrendBreak Gold (MT5)', 'MQL5', MQL + '216817', '$49'), ('stride', 500, 'GoldStride Intraday', 'GoldStride Intraday (MT5)', 'MQL5', MQL + '216824', '$59'),
        ('triad', 1000, 'Gold Triad Fast', 'Gold Triad Fast (MT5)', 'MQL5', MQL + '217744', '$100')]
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'docs')

NAV = [   # the five that matter; every other page is linked from the home page and the footer
    ('index.html#bots', 'Gold bots'),
    ('custom-crypto-trading-bot.html', 'Crypto bots'),
    ('index.html#tools', 'Free tools'),
    ('index.html#hire', 'Prices'),
    ('contact.html', 'Contact'),
]

# ---- money settings: fill these in to switch each one on. Empty = hidden. ----
ADSENSE_CLIENT = os.environ.get('ADSENSE_CLIENT', '')      # e.g. ca-pub-1234567890123456
EXNESS_LINK = os.environ.get('EXNESS_LINK', 'https://one.toexness.com/a/wpzfpj1h5m')            # Exness partner (affiliate) link
TRADINGVIEW_LINK = os.environ.get('TRADINGVIEW_LINK', '')  # TradingView partner link
GOATCOUNTER = os.environ.get('GOATCOUNTER', 'strategytobot')  # GoatCounter account name (visitor counter)

AFF_NOTE = '<p class="small" style="margin:8px 0 0">Affiliate link: we may earn a commission if you sign up. It costs you nothing extra. Trading involves risk.</p>'
AFF = {
    '{AFF_EXNESS}': ('<div class="panel" style="margin-bottom:18px"><h3>Practice on a free demo account first</h3>'
                     '<p>Try these numbers on an Exness demo account before risking real money.</p>'
                     '<a class="btn" href="%s" rel="sponsored noopener">Open a free Exness account</a>' + AFF_NOTE + '</div>') if EXNESS_LINK else '',
    '{AFF_TV}': ('<div class="panel" style="margin-top:18px"><h3>Webhooks need a paid TradingView plan</h3>'
                 '<p>Essential or higher, with two-factor authentication turned on.</p>'
                 '<a class="btn" href="%s" rel="sponsored noopener">See TradingView plans</a>' + AFF_NOTE + '</div>') if TRADINGVIEW_LINK else '',
}
if EXNESS_LINK: AFF['{AFF_EXNESS}'] = AFF['{AFF_EXNESS}'] % html.escape(EXNESS_LINK)
if TRADINGVIEW_LINK: AFF['{AFF_TV}'] = AFF['{AFF_TV}'] % html.escape(TRADINGVIEW_LINK)

# ---- languages: code -> folder. Each has the three pages in LOC_PAGES, translated in i18n/<code>.txt ----
LANGS = ['es', 'pt', 'ar', 'tr', 'id', 'fr', 'de']
LOC_PAGES = ['index.html', 'order.html', 'contact.html', 'custom-crypto-trading-bot.html', 'crypto-arbitrage-calculator.html']


def words(code):
    with open(os.path.join(HERE, 'i18n', code + '.txt'), encoding='utf-8') as f:
        return {k: v.strip() for k, v in (l.rstrip('\n').split(':', 1) for l in f if ':' in l)}


W = {c: words(c) for c in ['en'] + LANGS}


def direct(n): return round(n * (100 - DIRECT_OFF) / 100)


def options(items, w):
    return '\n'.join('<option value="%s" data-list="%d" data-direct="%d" data-en="%s" data-at="%s" data-url="%s" data-rent="%s">%s</option>' % (
        k, n, direct(n), html.escape(en), at, url, rent, w.get(name, name)) for k, n, name, en, at, url, rent in items)


def tpl(text, code):
    """Fills [[key]] and [[key|price|rent]] from the language file."""
    w = W[code]

    def put(m):
        k, *args = m.group(1).split('|')
        if k == 'arrow': return '&larr;' if code == 'ar' else '&rarr;'
        v = w[k]
        for name, val in zip(('{p}', '{r}'), args): v = v.replace(name, val)
        return v
    return re.sub(r'\[\[(.+?)\]\]', put, text.replace('{BUILD_OPTIONS}', options(BUILDS, w)).replace('{BOT_OPTIONS}', options(BOTS, w)))


def fill(out):
    """Last step for every page: direct prices such as {D300}, and the order email."""
    return clean(re.sub(r'\{D(\d+)\}', lambda m: '${:,}'.format(direct(int(m.group(1)))), out).replace('{EMAIL}', EMAIL))


CLEAN = os.environ.get('CLEAN_URLS', '1') == '1'   # Cloudflare Pages serves order.html as /order, so links and canonicals say /order


def clean(out):
    if not CLEAN: return out
    out = re.sub(r'href="((?:\.\./|[a-z]{2}/)*)index\.html', lambda m: 'href="' + (m.group(1) or './'), out)
    out = re.sub(r'href="(?!https?:|mailto:)([^"#?]*?)\.html', r'href="\1', out)
    return re.sub('(' + re.escape(SITE) + r'/[^"<\s?#]*?)\.html', r'\1', out)


def full(code, slug):
    return SITE + '/' + ('' if code == 'en' else code + '/') + ('' if slug == 'index.html' else slug)


def alternates(slug):
    if slug not in LOC_PAGES: return ''
    rows = [('en', 'en')] + [(c, c) for c in LANGS] + [('x-default', 'en')]
    return ''.join('<link rel="alternate" hreflang="%s" href="%s">\n' % (h, full(c, slug)) for h, c in rows)


def switcher(code, slug):
    to = slug if slug in LOC_PAGES else 'index.html'
    up = '' if code == 'en' else '../'
    li = ''.join('<li><a href="{}{}{}" data-lang="{}" hreflang="{}" lang="{}" dir="{}" data-bar="{}" data-go="{}"{}>{}</a></li>'.format(
        up, '' if c == 'en' else c + '/', to, c, c, c, 'rtl' if c == 'ar' else 'ltr', html.escape(W[c]['bar']), html.escape(W[c]['go']),
        ' aria-current="true"' if c == code else '', W[c]['name']) for c in ['en'] + LANGS)
    return '<details class="lang"><summary>%s</summary><ul id="langs"%s>%s</ul></details>' % (W[code]['name'], '' if slug in LOC_PAGES else ' data-off', li)


HEAD = '''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<meta name="description" content="{desc}">
<link rel="canonical" href="{url}">
{alts}<meta property="og:type" content="website">
<meta property="og:site_name" content="{brand}">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="%s/assets/sky/share.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#10174a">
<meta name="google-site-verification" content="8qqaK3TCgr9NzYvJz9P9WUsTXbviXWaueoZxMj81qQY" />
<link rel="icon" href="assets/favicon.svg" type="image/svg+xml">
<link rel="preload" href="assets/fonts/gabarito-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="assets/style.css">
{adsense}{extra_head}
<script type="application/ld+json">{ld}</script>
</head>
<body>
<header class="top{over}"><div class="wrap">
<a class="brand" href="index.html">Bot<span>rada</span></a>
<nav class="nav" aria-label="Main">{nav}</nav>{lang}
<details class="more"><summary>{menu}</summary><nav>{nav}</nav></details>
</div></header>
<main>
'''.replace('%s/assets', SITE + '/assets', 1)
ARABIC = '<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;600;700&display=swap" rel="stylesheet">\n'
HOME_CSS = '<link rel="stylesheet" href="assets/home.css">\n'

CTA = '''<section class="band cta" id="order"><div class="wrap">
<div><h2>{h}</h2><p class="lead">{p}</p></div>
<div class="btns"><a class="btn" href="order.html">Order direct</a><a class="btn alt" href="{fiverr}" rel="noopener">Order on Fiverr</a><a class="btn alt" href="{upwork}" rel="noopener">Hire on Upwork</a></div>
</div></section>
'''

FOOT = '''</main>
<footer class="band foot"><div class="wrap">
<div><p><b class="brand">Bot<span>rada</span></b></p>
<p>Free tools for traders who want their rules to run as a bot on MT5 or a crypto exchange, and custom bot builds. Order direct, or through Fiverr or Upwork.</p>
<p>Trading carries risk. These tools are for planning and education, not financial advice. No bot or strategy can promise a profit; test on a demo account first.</p></div>
<div><p><b>Tools</b></p><ul>
<li><a href="crypto-arbitrage-calculator.html">Crypto arbitrage calculator</a></li>
<li><a href="crypto-arbitrage-bot.html">Free arbitrage scanner</a></li>
<li><a href="custom-crypto-trading-bot.html">Custom crypto bot</a></li>
<li><a href="pine-script-to-mt5.html">Pine Script to MT5 check</a></li>
<li><a href="telegram-signal-copier-mt5.html">Telegram signal tester</a></li>
<li><a href="xauusd-lot-size-calculator.html">XAUUSD lot size calculator</a></li>
<li><a href="tradingview-alerts-to-mt5.html">TradingView alerts to MT5</a></li>
<li><a href="forex-lot-size-calculator.html">Forex lot size calculator</a></li>
<li><a href="pip-value-calculator.html">Pip value calculator</a></li>
<li><a href="xauusdm-contract-size.html">XAUUSDm contract size</a></li>
<li><a href="mt5-ea-guide.html">MT5 EA guide</a></li>
<li><a href="mt5-ea-kaise-banwayein.html">MT5 EA guide (Roman Urdu)</a></li></ul></div>
<div><p><b>Site</b></p><ul>
<li><a href="order.html">Order a bot</a></li>
<li><a href="contact.html">Contact</a></li>
<li><a href="trendbreak-gold.html">TrendBreak Gold</a></li>
<li><a href="goldstride-intraday.html">GoldStride Intraday</a></li>
<li><a href="gold-triad-fast.html">Gold Triad Fast</a></li>
<li><a href="about.html">About the developer</a></li>
<li><a href="privacy.html">Privacy policy</a></li>
<li><a href="{fiverr}" rel="noopener">Fiverr profile</a></li>
<li><a href="{upwork}" rel="noopener">Upwork profile</a></li>
<li><a href="{contra}" rel="noopener">Contra portfolio</a></li>
<li><a href="{youtube}" rel="noopener">YouTube videos</a></li>
<li><a href="{tiktok}" rel="noopener">TikTok videos</a></li></ul>
<p>&copy; <span id="yr">2026</span> {brand}</p></div>
</div></footer>
{ask}<script>{{var y=document.getElementById('yr');if(y)y.textContent=new Date().getFullYear();}}</script>
{scripts}
<script src="assets/lang.js"></script>
{counter}</body>
</html>
'''


def ask(code, slug):
    """The corner button of every page. It opens the chat with Qadir; without scripts it leads to the contact page."""
    words = {k[2:]: v for k, v in W[code].items() if k.startswith('c_')}
    return '<a class="btn ask" id="ask" href="contact.html">%s</a>\n<script>window.BC = %s;</script>\n<script src="assets/chat.js" defer></script>\n' % (
        W[code]['q_btn'], json.dumps(words, ensure_ascii=False).replace('</', '<\\/'))


def facts():
    """What the assistant may say (worker/index.js). Written from the same prices as the pages."""
    usd = lambda n: '${:,}'.format(n)
    out = [read('facts.txt').strip(), '', 'PRICES OF CUSTOM WORK (starting prices, December 2026)']
    for k, n, _, en, at, url, _r in BUILDS:
        out.append('%s: %s' % (en, 'direct %s, on %s %s' % (usd(direct(n)), at, usd(n)) if n else 'quoted by Qadir after he reads the rules') + '. Order page: %s/order?i=%s' % (SITE, k))
    out += ['', 'READY-MADE GOLD BOTS FOR MT5']
    data = {b['key']: b for b in json.loads(read('bots.json'))}
    for k, n, name, en, at, url, rent in BOTS:
        d = data[k]
        text = re.sub(r'<[^>]+>', '', html.unescape(' '.join([d['lead']] + d['intro'] + d['how'] + d['before'])))
        tests = ' '.join('%s (%s): %s.' % (t['name'], t['setup'], ', '.join('%s %s' % tuple(r) for r in t['rows'])) for t in d['tests'])
        out += ['%s: direct %s, or on MQL5 %s or %s a month to rent. Free demo on MQL5: %s. Page: %s/%s' % (name, usd(direct(n)), usd(n), rent, url, SITE, d['slug'][:-5]),
                '%s Backtest, not a promise of future results: %s' % (text, re.sub(r'<[^>]+>', '', html.unescape(tests))), '']
    with open(os.path.join(HERE, '..', 'worker', 'facts.js'), 'w', encoding='utf-8') as f:
        f.write('// written by src/build.py, do not edit\nexport const FACTS = %s;\n' % json.dumps('\n'.join(out).strip(), ensure_ascii=False))


def faq_ld(faqs):
    return {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
        {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faqs]}


def faq_html(faqs):
    return '\n'.join('<details><summary>{}</summary><p>{}</p></details>'.format(html.escape(q), html.escape(a)) for q, a in faqs)


def page(slug, title, desc, body, faqs=None, cta=None, scripts='', extra_head='', ld=None, gig=None):
    url = SITE + '/' + ('' if slug == 'index.html' else slug)
    nav = ''.join('<a href="{}"{}>{}</a>'.format(h, ' aria-current="page"' if h == slug else '', t) for h, t in NAV)
    data = ld or (faq_ld(faqs) if faqs else {"@context": "https://schema.org", "@type": "WebPage", "name": title})
    ads = ('<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=%s" crossorigin="anonymous"></script>\n' % ADSENSE_CLIENT) if ADSENSE_CLIENT else ''
    out = HEAD.format(title=html.escape(title), desc=html.escape(desc), url=url, brand=BRAND, nav=nav, alts=alternates(slug), lang=switcher('en', slug), menu='Menu', over=' over' if slug == 'index.html' else '',
                      adsense=ads, extra_head=extra_head + (HOME_CSS if slug == 'index.html' else ''), ld=json.dumps(data, ensure_ascii=False))
    b = body.replace('{FIVERR_EA}', FIVERR_EA).replace('{FIVERR_ARB}', FIVERR_ARB).replace('{FIVERR}', FIVERR).replace('{UPWORK}', UPWORK).replace('{CONTRA}', CONTRA).replace('{YOUTUBE}', YOUTUBE).replace('{TIKTOK}', TIKTOK).replace('{GITHUB}', GITHUB)
    for k, v in AFF.items():
        b = b.replace(k, v)
    if faqs:
        b = b.replace('{FAQ}', faq_html(faqs))
    out += b
    if cta:
        out += CTA.format(h=cta[0], p=cta[1], fiverr=FIVERR_ARB if gig == 'arb' else FIVERR_EA, upwork=UPWORK)
    counter = ('<script data-goatcounter="https://%s.goatcounter.com/count" async src="https://gc.zgo.at/count.js"></script>\n' % GOATCOUNTER) if GOATCOUNTER else ''
    out += FOOT.format(fiverr=FIVERR, upwork=UPWORK, contra=CONTRA, youtube=YOUTUBE, tiktok=TIKTOK, brand=BRAND, scripts=scripts, counter=counter, ask=ask('en', slug))
    with open(os.path.join(OUT, slug), 'w') as f:
        f.write(fill(out))
    return url


LOC_FOOT = '''</main>
<footer class="band foot"><div class="wrap">
<div><p><b class="brand">Bot<span>rada</span></b></p><p>[[f1]]</p><p>[[f2]]</p></div>
<div><ul>
<li><a href="crypto-arbitrage-calculator.html">[[n_calc]]</a></li>
<li><a href="custom-crypto-trading-bot.html">[[n_bot]]</a></li>
<li><a href="index.html#bots">[[n_gold]]</a></li>
<li><a href="contact.html">[[q_n]]</a></li>
<li><a href="../index.html" hreflang="en">[[f3]]</a></li>
<li><a href="../about.html" hreflang="en">[[f_about]]</a></li>
<li><a href="../privacy.html" hreflang="en">[[f_priv]]</a></li></ul></div>
<div><ul>
<li><a href="{FIVERR}" rel="noopener">Fiverr</a></li>
<li><a href="{UPWORK}" rel="noopener">Upwork</a></li>
<li><a href="{CONTRA}" rel="noopener">Contra</a></li>
<li><a href="{YOUTUBE}" rel="noopener">YouTube</a></li>
<li><a href="{TIKTOK}" rel="noopener">TikTok</a></li></ul>
<p>&copy; 2026 Botrada</p></div>
</div></footer>
'''


def loc_page(code, slug):
    w = W[code]
    src, js, t, faq, gig = {'contact.html': ('contact.html', 'contact.js', 'q', [], FIVERR), 'order.html': ('order.html', 'order.js', 'd', [('dq%d' % i, 'da%d' % i) for i in (1, 2, 3)], FIVERR),
                            'index.html': ('home.html', 'home.js', 'h', [('bq%d' % i, 'ba%d' % i) for i in (1, 5, 3)], FIVERR),
                            'custom-crypto-trading-bot.html': ('cryptobot.html', 'cryptobot.js', 'b', [('bq%d' % i, 'ba%d' % i) for i in range(1, 6)], FIVERR_ARB),
                            'crypto-arbitrage-calculator.html': ('arb.html', 'arb.js', 'a', [('aq%d' % i, 'aa%d' % i) for i in range(1, 6)], FIVERR_ARB)}[slug]
    faqs = [(w[q], w[a]) for q, a in faq]
    nav = ''.join('<a href="%s"%s>%s</a>' % (h, ' aria-current="page"' if h == slug else '', w[k]) for h, k in (
        ('custom-crypto-trading-bot.html', 'n_bot'), ('crypto-arbitrage-calculator.html', 'n_calc'), ('index.html#bots', 'n_gold'), ('order.html', 'd_h1'), ('contact.html', 'q_n')))
    head = HEAD.format(title=html.escape(w[t + '_t']), desc=html.escape(w[t + '_d']), url=full(code, slug), brand=BRAND, nav=nav, alts=alternates(slug),
                       lang=switcher(code, slug), menu=w['menu'], over=' over' if slug == 'index.html' else '', adsense='', extra_head=(ARABIC if code == 'ar' else '') + (HOME_CSS if slug == 'index.html' else ''), ld=json.dumps(faq_ld(faqs) if faqs and slug != 'index.html' else
                       {"@context": "https://schema.org", "@type": "ContactPage" if slug == 'contact.html' else "WebPage", "name": w[t + '_t'], "inLanguage": code}, ensure_ascii=False))
    head = head.replace('<html lang="en">', '<html lang="%s"%s>' % (code, ' dir="rtl"' if code == 'ar' else ''), 1)
    cta = CTA.format(h='[[x_h]]', p='[[x_p]]', fiverr=gig, upwork=UPWORK).replace('Order direct', '[[o_d]]').replace('Order on Fiverr', '[[o_f]]').replace('Hire on Upwork', '[[o_u]]')
    out = read('i18n/' + src).replace('{FAQ}', faq_html(faqs)) + ('' if slug in ('order.html', 'contact.html') else cta) + LOC_FOOT + ask(code, slug)
    out = tpl(out, code)
    for k, v in (('{FIVERR_EA}', FIVERR_EA), ('{FIVERR_ARB}', FIVERR_ARB), ('{FIVERR}', FIVERR), ('{UPWORK}', UPWORK), ('{CONTRA}', CONTRA), ('{YOUTUBE}', YOUTUBE), ('{TIKTOK}', TIKTOK)):
        out = out.replace(k, v)
    strings = {k: v for k, v in w.items() if k.startswith('j_') or k in ('b_i1', 'b_i2', 'b_i3', 'b_i4', 'b_q', 'b_ok', 'b_sel', 'b_oth', 'p_on', 'd_save', 'd_buy', 's_mo')}
    out += '<script>window.L = %s;</script>\n' % json.dumps(strings, ensure_ascii=False).replace('</', '<\\/')
    out += read(js) + '\n<script src="assets/lang.js"></script>\n'
    if GOATCOUNTER: out += '<script data-goatcounter="https://%s.goatcounter.com/count" async src="https://gc.zgo.at/count.js"></script>\n' % GOATCOUNTER
    out = (head + out + '</body>\n</html>\n').replace('href="assets/', 'href="../assets/').replace('src="assets/', 'src="../assets/').replace('srcset="assets/', 'srcset="../assets/')
    os.makedirs(os.path.join(OUT, code), exist_ok=True)
    with open(os.path.join(OUT, code, slug), 'w', encoding='utf-8') as f:
        f.write(fill(out))
    return full(code, slug)


def bot_page(b):
    """One ready-made bot: what it does, the full test and both prices."""
    key, price, name, en, at, url, rent = next(x for x in BOTS if x[0] == b['key'])
    usd = '${:,}'.format(price)
    tests = ''
    for t in b['tests']:
        tests += '<div class="panel"><h3>%s</h3><p class="small">%s</p><table>%s</table></div>' % (t['name'], t['setup'], ''.join(
            '<tr><td>%s</td><td class="n">%s</td></tr>' % tuple(r) for r in t['rows']))
    body = '''<section class="band"><div class="wrap cols">
<div class="prose"><h1>%s</h1><p class="lead">%s</p>%s</div>
<div class="with-bot"><img src="assets/sky/bot-%s.webp" width="620" height="1080" alt=""><div class="result"><div class="prices"><div><div class="k">Direct</div><div class="fig-num">{D%d}</div><p class="k">You save $%s</p></div>
<div class="alt-price"><div class="k">On MQL5</div><div class="fig-num">%s</div><p class="k">%s</p></div></div>
<div class="btns" style="margin-top:0"><a class="btn" href="order.html?i=%s">Order direct</a><a class="btn alt" href="%s" rel="noopener">Free demo on MQL5</a></div>
<p class="small k" style="margin:0">Run the free demo in your own strategy tester before you buy. A direct order is a licence for one MT5 account number.</p></div></div>
</div></section>
<section class="band zone"><div class="wrap"><h2>The backtest, good and bad years</h2><div class="grid2" style="margin-top:18px">%s</div>
<p class="small" style="margin-top:14px">%s Past results do not guarantee future results.</p></div></section>
<section class="band"><div class="wrap cols"><div class="prose"><h2>How it trades</h2><ul>%s</ul></div><div class="prose"><h2>Before you buy</h2><ul>%s</ul></div></div></section>
<section class="band zone"><div class="wrap prose"><h2>Questions about %s</h2>{FAQ}
<p class="small" style="margin-top:18px">%s</p></div></section>''' % (b['h1'], b['lead'], ''.join('<p>%s</p>' % x for x in b['intro']), key, price, '{:,}'.format(price - direct(price)), usd,
        ('or %s a month' % rent) if rent else 'one-time price', key, url, tests, b['note'], ''.join('<li>%s</li>' % x for x in b['how']), ''.join('<li>%s</li>' % x for x in b['before']), name,
        ' &middot; '.join('<a href="%s">%s</a>' % x for x in [('trendbreak-gold.html', 'TrendBreak Gold'), ('goldstride-intraday.html', 'GoldStride Intraday'), ('gold-triad-fast.html', 'Gold Triad Fast'), ('xauusd-lot-size-calculator.html', 'XAUUSD lot size calculator')] if x[1] != name))
    faqs = [tuple(x) for x in b['faqs']]
    ld = {"@context": "https://schema.org", "@graph": [
        {"@type": "SoftwareApplication", "name": name, "applicationCategory": "FinanceApplication", "operatingSystem": "Windows, MetaTrader 5", "description": b['desc'],
         "offers": [{"@type": "Offer", "price": str(direct(price)), "priceCurrency": "USD", "url": SITE + '/' + b['slug']}, {"@type": "Offer", "price": str(price), "priceCurrency": "USD", "url": url}]},
        {k: v for k, v in faq_ld(faqs).items() if k != '@context'}]}
    return page(b['slug'], b['title'], b['desc'], body, faqs, None, ld=ld)


def read(name):
    with open(os.path.join(HERE, name)) as f:
        return f.read()


def build():
    pages = json.loads(read('pages.json'))
    urls = []
    for p in pages:
        body = read(p['body'])
        scripts = read(p['scripts']) if p.get('scripts') else ''
        for k, v in (('{FIVERR_EA}', FIVERR_EA), ('{FIVERR_ARB}', FIVERR_ARB), ('{FIVERR}', FIVERR), ('{UPWORK}', UPWORK)):
            scripts = scripts.replace(k, v)
        urls.append((page(p['slug'], p['title'], p['desc'], body, [tuple(x) for x in p.get('faqs', [])] or None,
                          tuple(p['cta']) if p.get('cta') else None, scripts, p.get('extra_head', ''), gig=p.get('gig')), p.get('prio', '0.8')))
    w = W['en']
    urls.append((page('order.html', w['d_t'], w['d_d'], tpl(read('i18n/order.html'), 'en'), [(w['dq%d' % i], w['da%d' % i]) for i in (1, 2, 3)], None, read('order.js')), '0.9'))
    urls.append((page('contact.html', w['q_t'], w['q_d'], tpl(read('i18n/contact.html'), 'en'), None, None, read('contact.js'),
                      ld={"@context": "https://schema.org", "@type": "ContactPage", "name": w['q_t']}), '0.7'))
    for b in json.loads(read('bots.json')):
        urls.append((bot_page(b), '0.9'))
    for c in LANGS:
        for slug in LOC_PAGES:
            urls.append((loc_page(c, slug), '0.8'))
    sm = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for u, pr in urls:
        sm.append('  <url><loc>{}</loc><changefreq>weekly</changefreq><priority>{}</priority></url>'.format(u, pr))
    sm.append('</urlset>')
    open(os.path.join(OUT, 'sitemap.xml'), 'w').write(clean('\n'.join(sm) + '\n'))
    ads_txt = os.path.join(OUT, 'ads.txt')
    if ADSENSE_CLIENT:
        open(ads_txt, 'w').write('google.com, %s, DIRECT, f08c47fec0942fa0\n' % ADSENSE_CLIENT.replace('ca-', ''))
    elif os.path.exists(ads_txt):
        os.remove(ads_txt)
    open(os.path.join(OUT, 'robots.txt'), 'w').write('User-agent: *\nAllow: /\n\nSitemap: {}/sitemap.xml\n'.format(SITE))
    with open(os.path.join(OUT, 'inbox.html'), 'w', encoding='utf-8') as f:   # Qadir's side of the chat; not in the sitemap
        f.write(read('inbox.html'))
    facts()
    print('built', len(urls), 'pages for', SITE)


if __name__ == '__main__':
    build()

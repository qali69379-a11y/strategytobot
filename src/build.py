#!/usr/bin/env python3
"""Builds the static site into ../site from the page bodies in this folder."""
import json, os, random, html

SITE = os.environ.get('SITE_URL', 'https://YOURDOMAIN.com')
BRAND = 'StrategyToBot'
FIVERR_EA = 'https://www.fiverr.com/qadirali77/develop-a-custom-mt5-expert-advisor-trading-bot-from-your-rules-1f8a'
FIVERR_ARB = 'https://www.fiverr.com/qadirali77/develop-a-professional-hft-crypto-arbitrage-bot-and-dark-pool-system'
FIVERR = 'https://www.fiverr.com/qadirali77'
UPWORK = 'https://www.upwork.com/freelancers/~0171de03e2a18777f2'
CONTRA = 'https://contra.com/qadir_ali_wvzbukrk/work'
YOUTUBE = 'https://www.youtube.com/@StrategyToBot'
TIKTOK = 'https://www.tiktok.com/@strategytobot.dev'
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'docs')

NAV = [
    ('pine-script-to-mt5.html', 'Pine to MT5'),
    ('xauusd-lot-size-calculator.html', 'Gold lot size'),
    ('forex-lot-size-calculator.html', 'Forex lot size'),
    ('pip-value-calculator.html', 'Pip value'),
    ('telegram-signal-copier-mt5.html', 'Signal copier'),
    ('tradingview-alerts-to-mt5.html', 'Alerts to MT5'),
    ('mt5-ea-guide.html', 'EA guide'),
    ('mt5-ea-kaise-banwayein.html', 'Urdu'),
    ('index.html#hire', 'Hire'),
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

HEAD = '''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<meta name="description" content="{desc}">
<link rel="canonical" href="{url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="{brand}">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{desc}">
<meta property="og:url" content="{url}">
<meta name="twitter:card" content="summary">
<meta name="theme-color" content="#1240e0">
<meta name="google-site-verification" content="8qqaK3TCgr9NzYvJz9P9WUsTXbviXWaueoZxMj81qQY" />
<link rel="icon" href="assets/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Space+Grotesk:wght@600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="assets/style.css">
{adsense}{extra_head}
<script type="application/ld+json">{ld}</script>
</head>
<body>
<header class="top"><div class="wrap">
<a class="brand" href="index.html">Strategy<span>To</span>Bot</a>
<nav class="nav" aria-label="Main">{nav}</nav>
</div></header>
<main>
'''

CTA = '''<section class="band cta" id="order"><div class="wrap">
<div><h2>{h}</h2><p class="lead">{p}</p></div>
<div class="btns"><a class="btn" href="{fiverr}" rel="noopener">Order on Fiverr</a><a class="btn alt" href="{upwork}" rel="noopener">Hire on Upwork</a></div>
</div></section>
'''

FOOT = '''</main>
<footer class="band foot"><div class="wrap">
<div><p><b class="brand">Strategy<span>To</span>Bot</b></p>
<p>Free tools for traders who want their rules to run as a bot on MT5, and custom bot builds ordered through Fiverr or Upwork.</p>
<p>Trading carries risk. These tools are for planning and education, not financial advice. No bot or strategy can promise a profit; test on a demo account first.</p></div>
<div><p><b>Tools</b></p><ul>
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
<li><a href="about.html">About the developer</a></li>
<li><a href="privacy.html">Privacy policy</a></li>
<li><a href="{fiverr}" rel="noopener">Fiverr profile</a></li>
<li><a href="{upwork}" rel="noopener">Upwork profile</a></li>
<li><a href="{contra}" rel="noopener">Contra portfolio</a></li>
<li><a href="{youtube}" rel="noopener">YouTube videos</a></li>
<li><a href="{tiktok}" rel="noopener">TikTok videos</a></li></ul>
<p>&copy; <span id="yr">2026</span> {brand}</p></div>
</div></footer>
<script>{{var y=document.getElementById('yr');if(y)y.textContent=new Date().getFullYear();}}</script>
{scripts}
{counter}</body>
</html>
'''


def faq_ld(faqs):
    return {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
        {"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in faqs]}


def faq_html(faqs):
    return '\n'.join('<details><summary>{}</summary><p>{}</p></details>'.format(html.escape(q), html.escape(a)) for q, a in faqs)


def page(slug, title, desc, body, faqs=None, cta=None, scripts='', extra_head='', ld=None):
    url = SITE + '/' + ('' if slug == 'index.html' else slug)
    nav = ''.join('<a href="{}"{}>{}</a>'.format(h, ' aria-current="page"' if h == slug else '', t) for h, t in NAV)
    data = ld or (faq_ld(faqs) if faqs else {"@context": "https://schema.org", "@type": "WebPage", "name": title})
    ads = ('<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=%s" crossorigin="anonymous"></script>\n' % ADSENSE_CLIENT) if ADSENSE_CLIENT else ''
    out = HEAD.format(title=html.escape(title), desc=html.escape(desc), url=url, brand=BRAND, nav=nav,
                      adsense=ads, extra_head=extra_head, ld=json.dumps(data, ensure_ascii=False))
    b = body.replace('{FIVERR_EA}', FIVERR_EA).replace('{FIVERR_ARB}', FIVERR_ARB).replace('{FIVERR}', FIVERR).replace('{UPWORK}', UPWORK).replace('{CONTRA}', CONTRA).replace('{YOUTUBE}', YOUTUBE).replace('{TIKTOK}', TIKTOK)
    for k, v in AFF.items():
        b = b.replace(k, v)
    if faqs:
        b = b.replace('{FAQ}', faq_html(faqs))
    out += b
    if cta:
        out += CTA.format(h=cta[0], p=cta[1], fiverr=FIVERR_EA, upwork=UPWORK)
    counter = ('<script data-goatcounter="https://%s.goatcounter.com/count" async src="https://gc.zgo.at/count.js"></script>\n' % GOATCOUNTER) if GOATCOUNTER else ''
    out += FOOT.format(fiverr=FIVERR, upwork=UPWORK, contra=CONTRA, youtube=YOUTUBE, tiktok=TIKTOK, brand=BRAND, scripts=scripts, counter=counter)
    with open(os.path.join(OUT, slug), 'w') as f:
        f.write(out)
    return url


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
                          tuple(p['cta']) if p.get('cta') else None, scripts, p.get('extra_head', '')), p.get('prio', '0.8')))
    sm = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for u, pr in urls:
        sm.append('  <url><loc>{}</loc><changefreq>weekly</changefreq><priority>{}</priority></url>'.format(u, pr))
    sm.append('</urlset>')
    open(os.path.join(OUT, 'sitemap.xml'), 'w').write('\n'.join(sm) + '\n')
    ads_txt = os.path.join(OUT, 'ads.txt')
    if ADSENSE_CLIENT:
        open(ads_txt, 'w').write('google.com, %s, DIRECT, f08c47fec0942fa0\n' % ADSENSE_CLIENT.replace('ca-', ''))
    elif os.path.exists(ads_txt):
        os.remove(ads_txt)
    open(os.path.join(OUT, 'robots.txt'), 'w').write('User-agent: *\nAllow: /\n\nSitemap: {}/sitemap.xml\n'.format(SITE))
    print('built', len(urls), 'pages for', SITE)


if __name__ == '__main__':
    build()

#!/usr/bin/env python3
"""Checks that www.botrada.com is up, unchanged and protected: python3 tools/guard.py
Compares every live file with this repository. Prints OK or PROBLEM lines; exit code 1 when something is wrong."""
import json, os, re, ssl, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

SITE, HOST = 'https://www.botrada.com', 'www.botrada.com'
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
DOCS = os.path.join(ROOT, 'docs')
problems = []


def say(ok, text):
    print(('OK       ' if ok else 'PROBLEM  ') + text)
    if not ok: problems.append(text)


def curl(url, *more):
    """status, headers + body as bytes; three tries, because one lost connection is not a problem"""
    for wait in (0, 4, 10):
        time.sleep(wait)
        r = subprocess.run(['curl', '-s', '-m', '30', '-w', '\n%{http_code}', *more, url], capture_output=True)
        body, _, code = r.stdout.rpartition(b'\n')
        if code not in (b'000', b'502', b'503', b'520', b'522', b'524'): break
    return code.decode(), body


def address(path):
    if path == 'index.html': return '/'
    if path.endswith('/index.html'): return '/' + path[:-10]
    return '/' + (path[:-5] if path.endswith('.html') else path)


def files():
    names = [os.path.relpath(os.path.join(d, f), DOCS) for d, _, fs in os.walk(DOCS) for f in fs if f not in ('_headers', 'CNAME')]
    def same(name):
        code, body = curl(SITE + address(name))
        with open(os.path.join(DOCS, name), 'rb') as f: return name, code, body == f.read()
    with ThreadPoolExecutor(8) as pool: rows = list(pool.map(same, names))
    bad = ['%s (%s)' % (n, c if c != '200' else 'content differs') for n, c, ok in rows if c != '200' or not ok]
    say(not bad, '%d files are the same as in the repository' % len(rows) if not bad else 'live files that do not match: ' + ', '.join(bad[:10]))


def protections():
    _, head = curl(SITE + '/', '-I')
    low = head.decode('latin1').lower()
    gone = [h for h in ('strict-transport-security', 'content-security-policy', 'x-content-type-options', 'x-frame-options') if h not in low]
    say(not gone, 'security headers' + (' missing: ' + ', '.join(gone) if gone else ''))
    code, to = curl('https://botrada.com/order', '-o', '/dev/null', '-w', '%{http_code} %{redirect_url}\n')
    say(b'301 https://www.botrada.com/order' in to or code.startswith('301 https://www.botrada.com/order'), 'botrada.com leads to www.botrada.com')


def dns(name, kind):
    _, body = curl('https://cloudflare-dns.com/dns-query?name=%s&type=%s' % (name, kind), '-H', 'accept: application/dns-json')
    return [a['data'] for a in json.loads(body).get('Answer', [])]


def domain():
    ns = sorted(n.rstrip('.') for n in dns('botrada.com', 'NS'))
    say(ns == ['chris.ns.cloudflare.com', 'kate.ns.cloudflare.com'], 'name servers: ' + ', '.join(ns))
    mx = dns('botrada.com', 'MX')
    say(len(mx) == 3 and all('mx.cloudflare.net' in m for m in mx), 'email goes to Cloudflare routing')
    say(any('p=reject' in t for t in dns('_dmarc.botrada.com', 'TXT')), 'fake emails are rejected (DMARC)')
    _, body = curl('https://rdap.verisign.com/com/v1/domain/botrada.com')
    d = json.loads(body)
    end = next(e['eventDate'] for e in d['events'] if e['eventAction'] == 'expiration')
    left = (datetime.fromisoformat(end.replace('Z', '+00:00')) - datetime.now(timezone.utc)).days
    say(left > 25, 'domain is paid until %s (%d days)' % (end[:10], left))
    say('client transfer prohibited' in d.get('status', []), 'transfer lock')


def certificate():
    r = subprocess.run(['curl', '-sv', '-o', '/dev/null', '-m', '30', SITE + '/'], capture_output=True, text=True).stderr
    m = re.search(r'expire date: (.+)', r)
    if not m: return say(False, 'certificate could not be read')
    left = int((ssl.cert_time_to_seconds(m.group(1).strip()) - time.time()) / 86400)
    say(left > 10, 'certificate valid for %d more days' % left)


def assistant():
    code, body = curl(SITE + '/api/chat', '-H', 'origin: ' + SITE, '-H', 'content-type: application/json',
                      '-d', json.dumps({'messages': [{'role': 'user', 'content': 'What does an MT5 bot cost?'}]}))
    text = body.decode('utf8', 'ignore')
    say(code == '200' and '$108' in text, 'assistant answers with the right price' if code == '200' and '$108' in text else 'assistant: %s %s' % (code, text[:200]))


def inbox():
    code, body = curl(SITE + '/api/inbox')
    say(code == '401', "Qadir's inbox asks for the password" if code == '401' else 'inbox is OPEN or broken: %s %s' % (code, body[:120]))
    code, body = curl(SITE + '/api/talk')
    d = json.loads(body)
    say(code == '200' and d['list'] == [] and d['conv'] is None and 'online' in d, 'the chat answers, and a stranger sees no conversation')


def contacts():
    """What a thief would change first. The values are printed so that they can be compared with the owner's own."""
    build = open(os.path.join(ROOT, 'src', 'build.py'), encoding='utf-8').read()
    email = re.search(r"'ORDER_EMAIL', '([^']+)'", build).group(1)
    page = curl(SITE + '/contact')[1].decode('utf8', 'ignore')
    say(email in page, 'contact page uses the email address of the repository')
    print('INFO     email %s, Fiverr %s' % (', '.join(sorted(set(re.findall(r'[\w.]+@[\w-]+\.[a-z]+', page)))),
                                                               ', '.join(sorted(set(re.findall(r'https://www\.fiverr\.com/[\w-]+', page))))))
    log = subprocess.run(['git', '-C', ROOT, 'log', '--since=26 hours ago', '--format=%h %an: %s'], capture_output=True, text=True).stdout.strip()
    print('INFO     changes in the last day: ' + (log.replace('\n', ' | ') or 'none'))


if __name__ == '__main__':
    for check in (files, protections, domain, certificate, assistant, inbox, contacts):
        try: check()
        except Exception as e: say(False, '%s could not be checked: %s: %s' % (check.__name__, type(e).__name__, e))
    print('RESULT   ' + ('all good' if not problems else '%d problem(s)' % len(problems)))
    sys.exit(1 if problems else 0)

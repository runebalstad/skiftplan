#!/usr/bin/env python3
"""Calendar relay for the Skiftplan web app.

Browsers may not read calendar feeds that lack CORS headers (Google Calendar,
Outlook). The web app then asks this relay: GET /kalender?url=https://...
It only passes on real calendars (BEGIN:VCALENDAR) from public https servers,
never anything on private or local networks, with size and rate limits.
Runs behind Caddy on 127.0.0.1:8787. Python standard library only.
"""
import ipaddress
import socket
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import defaultdict, deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

MAX_BYTES = 25 * 1024 * 1024
TIMEOUT = 15
RATE = (30, 600)  # requests per window (seconds) per client
ORIGIN = 'https://skiftplan.runeball.no'
UA = 'Skiftplan-kalender/1.0 (+https://skiftplan.runeball.no)'
hits = defaultdict(deque)


def public_https(url):
    u = urllib.parse.urlsplit(url)
    if u.scheme != 'https' or not u.hostname or (u.port not in (None, 443)) or u.username or u.password:
        return False
    try:
        infos = socket.getaddrinfo(u.hostname, 443, proto=socket.IPPROTO_TCP)
    except socket.gaierror:
        return False
    return bool(infos) and all(ipaddress.ip_address(i[4][0]).is_global for i in infos)


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


opener = urllib.request.build_opener(NoRedirect)


def fetch(url):
    for _ in range(4):  # follow up to 3 redirects, checking each target
        if not public_https(url):
            return 400, b'Bare offentlige https-adresser er tillatt.'
        req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': 'text/calendar, */*'})
        try:
            with opener.open(req, timeout=TIMEOUT) as r:
                body = r.read(MAX_BYTES + 1)
        except urllib.error.HTTPError as e:
            if e.code in (301, 302, 303, 307, 308) and e.headers.get('Location'):
                url = urllib.parse.urljoin(url, e.headers['Location'])
                continue
            return e.code, b''
        except (urllib.error.URLError, TimeoutError, OSError):
            return 502, b'Fikk ikke kontakt med kalenderen.'
        if len(body) > MAX_BYTES:
            return 413, b'Kalenderen er for stor.'
        if b'BEGIN:VCALENDAR' not in body[:4096].upper():
            return 422, b'Adressen ga ikke en kalender.'
        return 200, body
    return 508, b'For mange videresendinger.'


class Handler(BaseHTTPRequestHandler):
    server_version = 'kalender-relay'

    def do_GET(self):
        u = urllib.parse.urlsplit(self.path)
        if u.path != '/kalender':
            return self.reply(404, b'')
        client = self.headers.get('X-Forwarded-For', self.client_address[0]).split(',')[0].strip()
        now = time.time()
        q = hits[client]
        while q and now - q[0] > RATE[1]:
            q.popleft()
        if len(q) >= RATE[0]:
            return self.reply(429, b'For mange forsoek, prov igjen om litt.')
        q.append(now)
        url = urllib.parse.parse_qs(u.query).get('url', [''])[0]
        code, body = fetch(url)
        self.reply(code, body, 'text/calendar; charset=utf-8' if code == 200 else 'text/plain; charset=utf-8')

    def reply(self, code, body, ctype='text/plain; charset=utf-8'):
        self.send_response(code)
        self.send_header('Content-Type', ctype)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Access-Control-Allow-Origin', ORIGIN)
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, fmt, *args):
        pass  # no access log: calendar URLs can be secret


if __name__ == '__main__':
    ThreadingHTTPServer(('127.0.0.1', 8787), Handler).serve_forever()

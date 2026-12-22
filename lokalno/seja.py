"""Prijava v Supabase z uporabnikovim računom (koda na e-mail) in klici v njegovem imenu.

Na računalniku ni skrivnega ključa: shranjen je le osvežilni žeton prijave v ~/.zgradimo/seja.json,
zato velja ista zaščita (RLS) kot v brskalniku.
"""

from __future__ import annotations

import html
import json
import os
import re
import secrets
import threading
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, quote

import httpx

NASTAVITVE_JS = Path(__file__).resolve().parent.parent / "js" / "nastavitve.js"
DATOTEKA = Path(os.environ.get("ZGRADIMO_MAPA", Path.home() / ".zgradimo")) / "seja.json"


class NiPrijave(Exception):
    pass


class NapakaSupabase(Exception):
    pass


def javne_nastavitve() -> tuple[str, str]:
    """URL in javni ključ, isti kot jih uporablja stran."""
    js = NASTAVITVE_JS.read_text(encoding="utf-8")
    return tuple(re.search(rf'{k}:\s*"([^"]+)"', js).group(1).rstrip("/") for k in ("supabaseUrl", "supabaseKljuc"))


class Seja:
    def __init__(self, url: str | None = None, kljuc: str | None = None):
        u, k = (url, kljuc) if url and kljuc else javne_nastavitve()
        self.url, self.kljuc = u, k
        self.http = httpx.Client(transport=httpx.HTTPTransport(retries=3), timeout=60)
        self._zaklep = threading.Lock()
        self._zeton, self._velja_do = "", 0.0

    # ---------------------------------------------------------------- prijava
    def _auth(self, pot: str, telo: dict) -> dict:
        r = self.http.post(f"{self.url}/auth/v1/{pot}", json=telo, headers={"apikey": self.kljuc})
        d = r.json() if r.content else {}
        if r.status_code >= 400:
            raise NapakaSupabase(str(d.get("msg") or d.get("error_description") or d.get("message") or r.status_code))
        return d

    def poslji_kodo(self, email: str) -> None:
        self._auth("otp", {"email": email, "create_user": False})

    def potrdi_kodo(self, email: str, koda: str) -> None:
        self._shrani(self._auth("verify", {"type": "email", "email": email, "token": re.sub(r"\D", "", koda)}))

    def _shrani(self, d: dict) -> None:
        self._zeton, self._velja_do = d["access_token"], time.time() + int(d.get("expires_in", 3600))
        DATOTEKA.parent.mkdir(parents=True, exist_ok=True)
        zacasna = DATOTEKA.with_suffix(".tmp")
        zacasna.touch(mode=0o600)
        zacasna.write_text(json.dumps({"url": self.url, "refresh_token": d["refresh_token"]}))
        zacasna.replace(DATOTEKA)

    def zeton(self) -> str:
        with self._zaklep:
            if self._velja_do - time.time() > 120:
                return self._zeton
            try:
                s = json.loads(DATOTEKA.read_text())
            except (OSError, ValueError):
                raise NiPrijave from None
            if s.get("url") != self.url:
                raise NiPrijave
            r = self.http.post(f"{self.url}/auth/v1/token?grant_type=refresh_token", headers={"apikey": self.kljuc},
                               json={"refresh_token": s["refresh_token"]})
            if r.status_code in (400, 401, 403):
                raise NiPrijave
            if r.status_code >= 400:
                raise NapakaSupabase(f"osvežitev prijave: {r.status_code}")
            self._shrani(r.json())
            return self._zeton

    # ---------------------------------------------------------------- klici
    def _glave(self) -> dict:
        return {"apikey": self.kljuc, "Authorization": f"Bearer {self.zeton()}"}

    def rpc(self, ime: str, **telo):
        r = self.http.post(f"{self.url}/rest/v1/rpc/{ime}", json=telo, headers=self._glave())
        if r.status_code >= 400:
            try:
                n = r.json().get("message") or r.text
            except ValueError:
                n = r.text
            raise NapakaSupabase(f"{ime}: {n[:300]}")
        return r.json() if r.content else None

    def nalozi(self, pot: str, vsebina: bytes, mime: str) -> None:
        r = self.http.post(f"{self.url}/storage/v1/object/rezultati/{quote(pot)}", content=vsebina, timeout=180,
                           headers=self._glave() | {"Content-Type": mime})
        if r.status_code >= 400:
            raise NapakaSupabase(f"nalaganje {pot.rsplit('/', 1)[-1]}: {r.status_code} {r.text[:200]}")


STRAN = """<!doctype html><html lang="sl"><meta charset="utf-8"><title>Prijava računalnika</title>
<style>body{{font:17px/1.5 system-ui;max-width:420px;margin:12vh auto;padding:0 20px}}input,button{{font:inherit;padding:10px;width:100%;
box-sizing:border-box;margin:8px 0}}.n{{color:#b42318}}</style><h1 style="font-size:24px">Prijava za lokalno gradnjo</h1>{telo}</html>"""


def prijava_v_brskalniku(seja: Seja, cas_s: int = 900, odpri=webbrowser.open) -> bool:
    """Obrazec na 127.0.0.1 za e-mail in kodo, da koda ne gre skozi pogovor s Claude."""
    skrivnost, stanje = secrets.token_urlsafe(24), {"email": "", "ok": False}

    class H(BaseHTTPRequestHandler):
        timeout = 5  # Chrome odpre tudi prazno povezavo; ta naj ne visi

        def log_message(self, *_):
            pass

        def _v_redu(self) -> bool:
            if self.path == f"/{skrivnost}" and self.headers.get("Host", "").startswith("127.0.0.1:"):
                return True
            self.send_error(404)
            return False

        def _stran(self, napaka=""):
            if stanje["ok"]:
                t = "<p>✓ Prijava uspešna. To okno lahko zaprete in se vrnete v Claude Code.</p>"
            elif stanje["email"]:
                t = (f"<p>Kodo smo poslali na {html.escape(stanje['email'])}.</p><form method=post>"
                     "<input name=koda inputmode=numeric autocomplete=one-time-code placeholder='Koda iz e-maila' required autofocus>"
                     "<button>Prijava</button></form>")
            else:
                t = ("<p>Vpišite e-mail računa, s katerim se prijavljate na novogradnja.fotra.net.</p><form method=post>"
                     "<input name=email type=email autocomplete=email required autofocus><button>Pošlji kodo</button></form>")
            b = STRAN.format(telo=(f"<p class=n>{html.escape(napaka)}</p>" if napaka else "") + t).encode()
            self.send_response(200)
            for k, v in (("Content-Type", "text/html; charset=utf-8"), ("Content-Length", str(len(b))),
                         ("Cache-Control", "no-store"), ("Referrer-Policy", "no-referrer")):
                self.send_header(k, v)
            self.end_headers()
            self.wfile.write(b)

        def do_GET(self):
            if self._v_redu():
                self._stran()

        def do_POST(self):
            if not self._v_redu():
                return
            q = parse_qs(self.rfile.read(min(int(self.headers.get("Content-Length") or 0), 4000)).decode())
            napaka = ""
            try:
                if "koda" in q and stanje["email"]:
                    seja.potrdi_kodo(stanje["email"], q["koda"][0])
                    stanje["ok"] = True
                elif "email" in q:
                    seja.poslji_kodo(q["email"][0].strip())
                    stanje["email"] = q["email"][0].strip()
            except (NapakaSupabase, httpx.HTTPError) as e:
                napaka = f"Ni uspelo: {e}"
            self._stran(napaka)

    s = ThreadingHTTPServer(("127.0.0.1", 0), H)
    s.daemon_threads = False  # server_close počaka, da brskalnik dobi zadnjo stran
    s.timeout = 1
    naslov = f"http://127.0.0.1:{s.server_port}/{skrivnost}"
    print(f"Prijava v brskalniku: {naslov}", flush=True)
    odpri(naslov)
    konec = time.time() + cas_s
    while not stanje["ok"] and time.time() < konec:
        s.handle_request()
    s.server_close()
    return stanje["ok"]

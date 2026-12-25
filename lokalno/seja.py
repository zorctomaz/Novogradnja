"""Dostop do Supabase s skrivnim ključem, shranjenim samo na tem računalniku.

Ključ uporabnik enkrat prilepi v obrazec na 127.0.0.1 (ukaz »kljuc«); shrani se v
~/.zgradimo/seja.json, izven repozitorija. Skrivni ključ obide RLS, zato ne sme v git ali pogovor.
"""

from __future__ import annotations

import html
import json
import os
import re
import secrets
import time
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, quote

import httpx

NASTAVITVE_JS = Path(__file__).resolve().parent.parent / "js" / "nastavitve.js"
DATOTEKA = Path(os.environ.get("ZGRADIMO_MAPA", Path.home() / ".zgradimo")) / "seja.json"


class NiKljuca(Exception):
    pass


class NapakaSupabase(Exception):
    pass


def naslov_supabase() -> str:
    """Isti projekt kot ga uporablja stran."""
    return re.search(r'supabaseUrl:\s*"([^"]+)"', NASTAVITVE_JS.read_text(encoding="utf-8")).group(1).rstrip("/")


class Seja:
    def __init__(self, url: str | None = None):
        self.url = url or naslov_supabase()
        self.http = httpx.Client(transport=httpx.HTTPTransport(retries=3), timeout=60)
        self._kljuc = ""

    def _glave(self, kljuc: str = "") -> dict:
        if not (kljuc or self._kljuc):
            try:
                s = json.loads(DATOTEKA.read_text(encoding="utf-8"))
            except (OSError, ValueError):
                raise NiKljuca from None
            if s.get("url") != self.url or not s.get("skrivni_kljuc"):
                raise NiKljuca
            self._kljuc = s["skrivni_kljuc"]
        k = kljuc or self._kljuc
        # novi ključi (sb_secret_…) niso JWT: samo glava apikey; starejši service_role tudi v Authorization
        return {"apikey": k} if k.startswith("sb_") else {"apikey": k, "Authorization": f"Bearer {k}"}

    def shrani_kljuc(self, kljuc: str) -> None:
        """Preveri ključ z enim branjem (ničesar ne spremeni) in ga shrani le, če deluje."""
        kljuc = kljuc.strip()
        if kljuc.startswith("sb_publishable_"):
            raise NapakaSupabase("to je javni ključ; potreben je skrivni (sb_secret_…)")
        if not re.fullmatch(r"sb_secret_[\w-]+|eyJ[\w-]+\.[\w-]+\.[\w-]+", kljuc):
            raise NapakaSupabase("to ni skrivni ključ Supabase (začne se s sb_secret_)")
        # tabele dovoljeni_generatorji ne more brati nihče razen service_role, tudi z javnim ključem anon ne
        r = self.http.get(f"{self.url}/rest/v1/dovoljeni_generatorji?select=email&limit=1", headers=self._glave(kljuc))
        if r.status_code >= 400:
            raise NapakaSupabase(f"Supabase je ključ zavrnil ({r.status_code})")
        DATOTEKA.parent.mkdir(parents=True, exist_ok=True)
        zacasna = DATOTEKA.with_suffix(".tmp")
        zacasna.unlink(missing_ok=True)
        zacasna.touch(mode=0o600)
        zacasna.write_text(json.dumps({"url": self.url, "skrivni_kljuc": kljuc}), encoding="utf-8")
        zacasna.replace(DATOTEKA)
        self._kljuc = kljuc

    # ---------------------------------------------------------------- klici
    def rpc(self, ime: str, **telo):
        r = self.http.post(f"{self.url}/rest/v1/rpc/{ime}", json=telo, headers=self._glave())
        if r.status_code == 401:
            raise NiKljuca
        if r.status_code >= 400:
            try:
                n = r.json().get("message") or r.text
            except ValueError:
                n = r.text
            raise NapakaSupabase(f"{ime}: {n[:300]}")
        return r.json() if r.content else None

    def koncane(self, projekt_id: str) -> list[dict]:
        """Končane obdelave projekta, najnovejša prva; brez rezultatov, ker so veliki."""
        return self.beri("obdelave?select=id,vrsta,vhod,datoteke,konec&stanje=eq.koncano&vrsta=in.(opn,zgradi,sadovnjak)"
                          f"&projekt_id=eq.{quote(projekt_id)}&order=konec.desc&limit=200")

    def rezultat(self, obdelava_id: str) -> dict:
        return self.beri(f"obdelave?select=rezultat&id=eq.{quote(obdelava_id)}")[0]["rezultat"] or {}

    def beri(self, pot: str):
        r = self.http.get(f"{self.url}/rest/v1/{pot}", headers=self._glave())
        if r.status_code == 401:
            raise NiKljuca
        if r.status_code >= 400:
            raise NapakaSupabase(f"branje iz baze: {r.status_code} {r.text[:200]}")
        return r.json()

    def uporabniki(self) -> list[dict]:
        """Vsi računi strani (Supabase Auth); dovoljeno le s skrivnim ključem."""
        v: list[dict] = []
        while True:
            r = self.http.get(f"{self.url}/auth/v1/admin/users?per_page=200&page={len(v) // 200 + 1}", headers=self._glave())
            if r.status_code >= 400:
                raise NapakaSupabase(f"branje uporabnikov: {r.status_code} {r.text[:200]}")
            d = r.json()["users"]
            v += d
            if len(d) < 200:
                return v

    def prenesi(self, pot: str, vedro: str = "rezultati") -> bytes:
        r = self.http.get(f"{self.url}/storage/v1/object/{vedro}/{quote(pot)}", headers=self._glave(), timeout=180)
        if r.status_code >= 400:
            raise NapakaSupabase(f"prenos {pot.rsplit('/', 1)[-1]}: {r.status_code} {r.text[:200]}")
        return r.content

    def nalozi(self, pot: str, vsebina: bytes, mime: str) -> None:
        r = self.http.post(f"{self.url}/storage/v1/object/rezultati/{quote(pot)}", content=vsebina, timeout=180,
                           headers=self._glave() | {"Content-Type": mime})
        if r.status_code >= 400:
            raise NapakaSupabase(f"nalaganje {pot.rsplit('/', 1)[-1]}: {r.status_code} {r.text[:200]}")


STRAN = """<!doctype html><html lang="sl"><meta charset="utf-8"><title>Ključ za lokalno gradnjo</title>
<style>body{{font:17px/1.5 system-ui;max-width:520px;margin:10vh auto;padding:0 20px}}input,button{{font:inherit;padding:10px;width:100%;
box-sizing:border-box;margin:8px 0}}.n{{color:#b42318}}</style><h1 style="font-size:24px">Ključ za lokalno gradnjo</h1>{telo}</html>"""


def vnos_kljuca(seja: Seja, cas_s: int = 1500, odpri=webbrowser.open) -> bool:
    """Obrazec na 127.0.0.1, da ključ ne gre skozi pogovor s Claude ali ukazno vrstico."""
    skrivnost, stanje = secrets.token_urlsafe(24), {"ok": False}
    ref = seja.url.split("//")[-1].split(".")[0]
    obrazec = (
        f'<ol><li>Odprite <a href="https://supabase.com/dashboard/project/{html.escape(ref)}/settings/api-keys" '
        'target="_blank" rel="noopener noreferrer">Supabase → API Keys</a>.</li>'
        "<li>Pri »Secret keys« ustvarite nov ključ z imenom <b>lokalna_gradnja</b> in ga kopirajte.</li>"
        "<li>Prilepite ga sem. Ostane samo na tem računalniku.</li></ol>"
        "<form method=post><input name=kljuc type=password autocomplete=off placeholder='sb_secret_…' required autofocus>"
        "<button>Shrani</button></form>")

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
            t = "<p>✓ Ključ deluje in je shranjen. To okno lahko zaprete.</p>" if stanje["ok"] else obrazec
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
            q = parse_qs(self.rfile.read(min(int(self.headers.get("Content-Length") or 0), 8000)).decode())
            napaka = ""
            try:
                seja.shrani_kljuc(q.get("kljuc", [""])[0])
                stanje["ok"] = True
            except (NapakaSupabase, httpx.HTTPError) as e:
                napaka = f"Ni uspelo: {e}"
            self._stran(napaka)

    s = ThreadingHTTPServer(("127.0.0.1", 0), H)
    s.daemon_threads = False  # server_close počaka, da brskalnik dobi zadnjo stran
    s.timeout = 1
    naslov = f"http://127.0.0.1:{s.server_port}/{skrivnost}"
    print(f"Vnos ključa v brskalniku: {naslov}", flush=True)
    odpri(naslov)
    konec = time.time() + cas_s
    while not stanje["ok"] and time.time() < konec:
        s.handle_request()
    s.server_close()
    return stanje["ok"]

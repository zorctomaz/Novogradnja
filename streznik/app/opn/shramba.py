"""Predpomnilnik OPN v Supabase (tabeli opn_viri, opn_pogoji in vedro opn).

Do njih ima dostop samo strežnik (skrivni ključ); uporabnik vidi le povzetek v svoji obdelavi.
Obdelava teče v ločeni niti, zato je tu sinhroni odjemalec. Brez nastavljenega Supabase
(lokalni preizkus) deluje predpomnilnik v pomnilniku.
"""

from __future__ import annotations

from typing import Any, Protocol
from urllib.parse import quote

import httpx


class Shramba(Protocol):
    def viri(self, obcina_sifra: int) -> dict | None: ...
    def shrani_vire(self, zapis: dict) -> None: ...
    def pogoji(self, kljuc: str) -> dict | None: ...
    def shrani_pogoje(self, zapis: dict) -> None: ...
    def besedilo(self, pot: str) -> str | None: ...
    def shrani_besedilo(self, pot: str, besedilo: str) -> None: ...


class PomnilniskaShramba:
    def __init__(self) -> None:
        self._viri: dict[int, dict] = {}
        self._pogoji: dict[str, dict] = {}
        self._besedila: dict[str, str] = {}

    def viri(self, obcina_sifra):
        return self._viri.get(obcina_sifra)

    def shrani_vire(self, zapis):
        self._viri[zapis["obcina_sifra"]] = zapis

    def pogoji(self, kljuc):
        return self._pogoji.get(kljuc)

    def shrani_pogoje(self, zapis):
        self._pogoji[zapis["kljuc"]] = zapis

    def besedilo(self, pot):
        return self._besedila.get(pot)

    def shrani_besedilo(self, pot, besedilo):
        self._besedila[pot] = besedilo


class SupabaseShramba:
    VEDRO = "opn"

    def __init__(self, url: str, skrivni_kljuc: str, http: httpx.Client):
        self.url = url.rstrip("/")
        # novi skrivni ključi (sb_secret_…) niso JWT: samo glava apikey
        self.h = {"apikey": skrivni_kljuc}
        if not skrivni_kljuc.startswith("sb_"):
            self.h["Authorization"] = f"Bearer {skrivni_kljuc}"
        self.http = http

    def _rest(self, metoda: str, pot: str, telo: Any = None, glave: dict | None = None) -> Any:
        r = self.http.request(metoda, f"{self.url}/rest/v1/{pot}", json=telo, timeout=20,
                              headers=self.h | {"Content-Type": "application/json"} | (glave or {}))
        if r.status_code >= 400:
            raise RuntimeError(f"Supabase {metoda} {pot.split('?')[0]}: {r.status_code} {r.text[:200]}")
        return r.json() if r.content else None

    def viri(self, obcina_sifra):
        v = self._rest("GET", f"opn_viri?obcina_sifra=eq.{int(obcina_sifra)}&select=*")
        return v[0] if v else None

    def shrani_vire(self, zapis):
        self._rest("POST", "opn_viri?on_conflict=obcina_sifra", zapis,
                   {"Prefer": "resolution=merge-duplicates,return=minimal"})

    def pogoji(self, kljuc):
        v = self._rest("GET", f"opn_pogoji?kljuc=eq.{quote(kljuc)}&select=*")
        return v[0] if v else None

    def shrani_pogoje(self, zapis):
        self._rest("POST", "opn_pogoji?on_conflict=kljuc", zapis,
                   {"Prefer": "resolution=merge-duplicates,return=minimal"})

    def besedilo(self, pot):
        r = self.http.get(f"{self.url}/storage/v1/object/{self.VEDRO}/{quote(pot)}", headers=self.h, timeout=60)
        if r.status_code in (400, 404):
            return None
        r.raise_for_status()
        return r.content.decode("utf-8")

    def shrani_besedilo(self, pot, besedilo):
        r = self.http.post(f"{self.url}/storage/v1/object/{self.VEDRO}/{quote(pot)}", content=besedilo.encode(),
                           timeout=60, headers=self.h | {"Content-Type": "text/plain; charset=utf-8", "x-upsert": "true"})
        if r.status_code >= 400:
            raise RuntimeError(f"Supabase storage: {r.status_code} {r.text[:200]}")

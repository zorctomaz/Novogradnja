"""Dostop do Supabase (PostgREST in Storage) brez dodatnih knjižnic.

Dva načina klica:
  - v imenu uporabnika (njegov žeton + javni ključ): velja RLS, zato vidi le svoje projekte;
  - strežniško (skrivni ključ): zapis opravil in rezultatov.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any
from urllib.parse import quote

import httpx

from .nastavitve import Nastavitve

AKTIVNA = ("cakajoce", "v_teku")


class NapakaBaze(Exception):
    pass


class SupabaseBaza:
    def __init__(self, n: Nastavitve, odjemalec: httpx.AsyncClient):
        self.n = n
        self.http = odjemalec

    # ------------------------------------------------------------ pomožno
    def _glave(self, zeton: str | None) -> dict[str, str]:
        if zeton:
            return {"apikey": self.n.supabase_javni_kljuc, "Authorization": f"Bearer {zeton}"}
        k = self.n.supabase_skrivni_kljuc
        # novi skrivni ključi (sb_secret_…) niso JWT: gredo samo v glavo apikey;
        # starejši service_role JWT pa tudi v Authorization
        if k.startswith("sb_"):
            return {"apikey": k}
        return {"apikey": k, "Authorization": f"Bearer {k}"}

    async def _rest(self, metoda: str, pot: str, *, zeton: str | None = None, telo: Any = None,
                    glave: dict[str, str] | None = None) -> Any:
        h = self._glave(zeton) | {"Content-Type": "application/json", "Prefer": "return=representation"}
        if glave:
            h |= glave
        r = await self.http.request(metoda, f"{self.n.supabase_url}/rest/v1/{pot}", headers=h,
                                    json=telo, timeout=20)
        if r.status_code >= 400:
            kljuc = "uporabnik" if zeton else "skrivni ključ"
            raise NapakaBaze(f"{metoda} {pot.split('?')[0]} {r.status_code} ({kljuc}): {r.text[:300]}")
        return r.json() if r.content else None

    # ------------------------------------------------------------ projekti
    async def projekt_uporabnika(self, projekt_id: str, zeton: str) -> dict | None:
        """Projekt, če ga uporabnik sme brati (RLS: samo lastnik)."""
        v = await self._rest("GET", f"projekti?id=eq.{quote(projekt_id)}&select=*",
                             zeton=zeton)
        return v[0] if v else None

    async def sme_generirati(self, zeton: str) -> bool:
        """Ali je uporabnik na seznamu dovoljenih računov (public.dovoljeni_generatorji)?
        Napaka ali manjkajoča funkcija pomeni »ne« (zaprto, ker obdelave stanejo)."""
        try:
            return await self._rest("POST", "rpc/smem_generirati", zeton=zeton, telo={}) is True
        except (NapakaBaze, httpx.HTTPError):
            return False

    # ------------------------------------------------------------ obdelave
    async def stevilo_obdelav(self, projekt_id: str) -> tuple[int, int, dict[str, int]]:
        """(aktivne, ustvarjene v zadnji uri, ustvarjene v zadnjih 24 urah po vrstah) za projekt."""
        zdaj = datetime.now(timezone.utc)
        pred_dnem = (zdaj - timedelta(hours=24)).isoformat()
        v = await self._rest(
            "GET",
            f"obdelave?projekt_id=eq.{quote(projekt_id)}&ustvarjeno=gte.{quote(pred_dnem)}"
            f"&select=stanje,vrsta,ustvarjeno&limit=2000",
        )
        vse = await self._rest(
            "GET", f"obdelave?projekt_id=eq.{quote(projekt_id)}&stanje=in.({','.join(AKTIVNA)})&select=id"
        )
        pred_uro = zdaj - timedelta(hours=1)
        na_uro, na_dan = 0, {}
        for o in v:
            try:
                t = datetime.fromisoformat(str(o.get("ustvarjeno", "")).replace("Z", "+00:00"))
            except ValueError:
                t = zdaj
            if t >= pred_uro:
                na_uro += 1
            na_dan[o.get("vrsta", "")] = na_dan.get(o.get("vrsta", ""), 0) + 1
        return len(vse), na_uro, na_dan

    async def preveri_dostop(self) -> None:
        """En lahek klic s skrivnim ključem; NapakaBaze, če ključ ne deluje."""
        await self._rest("GET", "obdelave?select=id&limit=1")

    async def porabljene(self, projekt_id: str, vrsta: str) -> int:
        """Obdelave vrste za projekt, ki niso končale z napako (čakajoče, v teku, končane)."""
        v = await self._rest(
            "GET", f"obdelave?projekt_id=eq.{quote(projekt_id)}&vrsta=eq.{quote(vrsta)}"
                   f"&stanje=neq.napaka&select=id&limit=1000")
        return len(v)

    async def ustvari_obdelavo(self, projekt_id: str, lastnik: str, vrsta: str, vhod: dict) -> dict:
        v = await self._rest("POST", "obdelave", telo={
            "projekt_id": projekt_id, "lastnik": lastnik, "vrsta": vrsta, "vhod": vhod,
        })
        return v[0]

    async def obdelava_uporabnika(self, obdelava_id: str, zeton: str) -> dict | None:
        v = await self._rest("GET", f"obdelave?id=eq.{quote(obdelava_id)}&select=*", zeton=zeton)
        return v[0] if v else None

    async def prevzemi(self, delavec: str) -> dict | None:
        """Atomarno prevzame najstarejše čakajoče (ali zapuščeno) opravilo."""
        v = await self._rest("POST", "rpc/prevzemi_obdelavo", telo={
            "p_delavec": delavec, "p_zakup_s": self.n.zakup_s, "p_najvec_poskusov": self.n.najvec_poskusov,
        })
        if isinstance(v, list):
            v = v[0] if v else None
        return v if v and v.get("id") else None

    async def zakljuci(self, obdelava_id: str, delavec: str, *, rezultat: dict | None = None,
                       datoteke: list[str] | None = None, napaka: str | None = None) -> None:
        telo: dict[str, Any] = {
            "stanje": "napaka" if napaka else "koncano",
            "konec": datetime.now(timezone.utc).isoformat(),
            "zakup_do": None,
        }
        if napaka:
            telo["napaka"] = napaka[:2000]
        else:
            telo["rezultat"] = rezultat or {}
            telo["datoteke"] = datoteke or []
        # le delavec, ki ima zakup, sme zapisati rezultat
        await self._rest("PATCH", f"obdelave?id=eq.{quote(obdelava_id)}&delavec=eq.{quote(delavec)}",
                         telo=telo, glave={"Prefer": "return=minimal"})

    # ------------------------------------------------------------ storage
    async def shrani_datoteko(self, pot: str, vsebina: bytes, vrsta: str) -> None:
        url = f"{self.n.supabase_url}/storage/v1/object/{self.n.vedro_rezultatov}/{quote(pot)}"
        r = await self.http.post(url, content=vsebina, timeout=60, headers=self._glave(None) | {
            "Content-Type": vrsta, "x-upsert": "true",
        })
        if r.status_code >= 400:
            raise NapakaBaze(f"storage {r.status_code}: {r.text[:300]}")

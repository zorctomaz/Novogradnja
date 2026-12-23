"""Opravilo »opn«: pogoji OPN za parcelo in skladnost izbranega objekta.

Vhod: parcela (k. o., številka) in objekt iz nastavitev projekta. Rezultat: podatki iz PIS,
uporabljeni viri, pogoji s členi, tabela skladnosti in strošek klica Claude.
Pogoji za isto EUP, rabo in vrsto objekta so predpomnjeni, zato drugi klic Claude ne stane nič.
"""

from __future__ import annotations

import hashlib
import json
import os
from datetime import datetime, timezone
from functools import lru_cache

import httpx
from pydantic import BaseModel, Field

from ..omrezje import odjemalec
from ..nastavitve import Nastavitve
from ..opn import branje, izvlecek, skladnost, viri
from ..opn.branje import Pogoji
from ..opn.pis import podatki_parcele
from ..opn.shramba import PomnilniskaShramba, SupabaseShramba

# poveča se ob spremembi navodil ali sheme, da se stari predpomnjeni pogoji ne uporabijo
VERZIJA_BRANJA = "1"

OPOZORILO = ("Informativni izpis iz neuradnih prečiščenih besedil OPN in podatkov PIS. Ni lokacijska "
             "informacija in ne nadomešča projektanta. Uradne pogoje za parcelo da lokacijska informacija občine.")


class Objekt(BaseModel):
    vrsta: str = Field("enodružinska hiša", max_length=60)
    dolzina: float | None = Field(None, ge=1, le=100)
    sirina: float | None = Field(None, ge=1, le=100)
    etaze: str | None = Field(None, max_length=20)
    naklon: float | None = Field(None, ge=0, le=75)
    streha: str | None = Field(None, max_length=40)
    kritina: str | None = Field(None, max_length=40)
    sleme: str | None = Field(None, max_length=60)


class Vhod(BaseModel):
    ko: str = Field(min_length=1, max_length=60)
    st: str = Field(min_length=1, max_length=20, pattern=r"^\*?[0-9]+(/[0-9]+)?$")
    objekt: Objekt = Field(default_factory=Objekt)


@lru_cache(maxsize=1)
def _pomnilnik() -> PomnilniskaShramba:
    return PomnilniskaShramba()


def _shramba(n: Nastavitve, http: httpx.Client):
    if n.supabase_url and n.supabase_skrivni_kljuc:
        return SupabaseShramba(n.supabase_url, n.supabase_skrivni_kljuc, http)
    return _pomnilnik()


def _claude(n: Nastavitve):
    if not n.anthropic_kljuc:
        return None
    import anthropic

    return anthropic.Anthropic(api_key=n.anthropic_kljuc, max_retries=3, timeout=600)


def kljuc_pogojev(zapis_virov: dict, eupi: list[str], rabe: list[str], vrsta: str, model: str) -> str:
    vir = json.dumps([(d["url"], d.get("datum", "")) for d in zapis_virov["dokumenti"]], sort_keys=True)
    s = "|".join([str(zapis_virov["obcina_sifra"]), vir, ",".join(eupi), ",".join(rabe), vrsta.lower(), model,
                  VERZIJA_BRANJA])
    return hashlib.sha256(s.encode()).hexdigest()


def obdelaj(vhod: Vhod, *, nastavitve: Nastavitve | None = None, claude=None, shramba=None):
    from . import Rezultat

    n = nastavitve or Nastavitve.iz_okolja()
    with odjemalec() as http:
        shramba = shramba or _shramba(n, http)
        claude = claude if claude is not None else _claude(n)
        model = n.opn_model

        parcela = podatki_parcele(http, vhod.ko, vhod.st)
        zapis, dokumenti, poraba_iskanja = viri.dokumenti_obcine(http, shramba, parcela, claude=claude, model=model)

        rabe = sorted({d.raba_podrobna for d in parcela.deli})
        kljuc = kljuc_pogojev(zapis, parcela.eup, rabe, vhod.objekt.vrsta, model)
        shranjeno = shramba.pogoji(kljuc)
        if shranjeno:
            pogoji = Pogoji.model_validate(shranjeno["pogoji"])
            izsek_info, poraba_branja, iz_predpomnilnika = shranjeno.get("izsek", {}), {}, True
        else:
            if claude is None:
                raise ValueError("Branje odloka ni nastavljeno (manjka ANTHROPIC_API_KEY na strežniku).")
            izsek = izvlecek.izberi(dokumenti, parcela, vhod.objekt.vrsta)
            pogoji, poraba_branja = branje.preberi(claude, parcela, vhod.objekt.vrsta, izsek, model=model,
                                                   napor=n.opn_napor)
            izsek_info = {"clenov": izsek.clenov, "znakov": izsek.znakov} | izsek.kljucne
            shramba.shrani_pogoje({
                "kljuc": kljuc, "obcina_sifra": parcela.obcina_sifra, "eup": ",".join(parcela.eup),
                "rabe": ",".join(rabe), "vrsta_objekta": vhod.objekt.vrsta.lower(),
                "pogoji": pogoji.model_dump(), "izsek": izsek_info, "poraba": poraba_branja,
                "strosek_usd": branje.strosek_usd(poraba_branja.get("model", model), poraba_branja),
                "ustvarjeno": datetime.now(timezone.utc).isoformat(),
            })
            iz_predpomnilnika = False

    objekt = vhod.objekt.model_dump()
    sklad = skladnost.preveri(pogoji, parcela, objekt)
    viri_izpis = [{"st": i + 1, "naslov": d.naslov, "vrsta": d.vrsta, "datum": d.datum, "url": d.url}
                  for i, d in enumerate(dokumenti)]
    for v in sklad["vrstice"]:
        if v.get("dokument") and 0 < v["dokument"] <= len(dokumenti):
            v["url"] = dokumenti[v["dokument"] - 1].url
    stroski = {
        "iskanje_virov_usd": branje.strosek_usd(model, poraba_iskanja) if poraba_iskanja else 0.0,
        "branje_usd": branje.strosek_usd(poraba_branja.get("model", model), poraba_branja) if poraba_branja else 0.0,
        "poraba_branja": poraba_branja, "poraba_iskanja": poraba_iskanja,
        "pogoji_iz_predpomnilnika": iz_predpomnilnika,
    }
    stroski["skupaj_usd"] = round(stroski["iskanje_virov_usd"] + stroski["branje_usd"], 4)
    if os.environ.get("OPN_LOG_STROSKA"):
        print(json.dumps(stroski))

    p = parcela.v_slovar()
    povzetek = {
        "parcela": {k: p[k] for k in ("ko", "st", "povrsina_m2", "obcina", "obcina_sifra", "deli", "akti")},
        "viri": viri_izpis, "viri_opomba": zapis.get("opomba", ""), "viri_napake": zapis.get("napake_prenosa", []),
        "pogoji": pogoji.model_dump(), "skladnost": sklad, "izsek": izsek_info, "stroski": stroski,
        "opozorilo": OPOZORILO, "priporocilo": f"Za uradne pogoje zaprosite Občino {parcela.obcina} za lokacijsko informacijo.",
        "model": model, "verzija": VERZIJA_BRANJA,
    }
    return Rezultat(povzetek, {"meja.geojson": (json.dumps(parcela.meja).encode(), "application/geo+json")})

"""Opravilo »zgradi«: 3D predstavitev objekta na parceli stranke, kot jo da postopek /zgradi1.

Koda pripravi teren (vrsta parcela) in pogoje OPN (vrsta opn, predpomnjeni), Claude iz želja
zasnuje objekt in napiše stran, koda vanjo vstavi teren in zapiše strošek izdelave.
Rezultat: model.html (stran) in teren.json; povzetek ima strošek in čas.
"""

from __future__ import annotations

import json
import logging

from pydantic import BaseModel, Field

from ..omrezje import odjemalec
from ..gis.teren import teren_parcele
from ..nastavitve import Nastavitve
from ..napake import NapakaObdelave
from ..opn.pis import NapakaPIS
from .. import zgradi
from . import opn

log = logging.getLogger(__name__)


class Vhod(BaseModel):
    ko: str = Field(min_length=1, max_length=60)
    st: str = Field(min_length=1, max_length=20, pattern=r"^\*?[0-9]+(/[0-9]+)?$")
    objekt: opn.Objekt = Field(default_factory=opn.Objekt)
    zelje: list[str] = Field(default_factory=list, max_length=40)
    # dodatni podatki projekta (npr. razdelki obrazca), le za Claude
    projekt: dict = Field(default_factory=dict)
    # slike primera v vedru »vzori« (<projekt>/<ime>); prenese jih delavec, ker pozna projekt opravila
    vzori: list[str] = Field(default_factory=list, max_length=3)


def _opn_za_claude(vhod: Vhod, n: Nastavitve, claude) -> tuple[dict | None, float, str]:
    """Pogoji OPN (strnjeno) in njihov strošek. Napaka OPN ne ustavi izdelave strani."""
    try:
        r = opn.obdelaj(opn.Vhod(ko=vhod.ko, st=vhod.st, objekt=vhod.objekt), nastavitve=n, claude=claude).povzetek
    except Exception as e:  # noqa: BLE001
        log.warning("OPN za zgradi ni uspel: %s", e)
        return None, 0.0, str(e)[:300]
    pg = r.get("pogoji", {})
    strnjeno = {
        "povzetek": pg.get("povzetek"),
        "pogoji": [{k: p.get(k) for k in ("parameter", "opis", "min", "max", "enota", "vrednosti", "clen")}
                   for p in pg.get("pogoji", [])],
        "posebni_pogoji_parcele": pg.get("posebni_pogoji_parcele", []),
        "skladnost_vnesenega_objekta": [{k: v.get(k) for k in ("oznaka", "objekt", "zahteva", "clen", "ocena")}
                                        for v in r.get("skladnost", {}).get("vrstice", [])],
    }
    return strnjeno, float(r.get("stroski", {}).get("skupaj_usd", 0.0)), ""


def obdelaj(vhod: Vhod, *, nastavitve: Nastavitve | None = None, claude=None, slike: list[bytes] | None = None):
    from . import Rezultat

    n = nastavitve or Nastavitve.iz_okolja()
    claude = claude if claude is not None else opn._claude(n)
    if claude is None:
        raise NapakaObdelave("Izdelava 3D strani ni nastavljena (manjka ključ Claude API na strežniku).")
    try:
        with odjemalec() as http:
            T = teren_parcele(http, vhod.ko, vhod.st)
    except NapakaPIS as e:
        raise NapakaObdelave(str(e)) from e

    pogoji, opn_usd, opn_napaka = _opn_za_claude(vhod, n, claude)
    projekt = {"objekt": vhod.objekt.model_dump(exclude_none=True), "zelje": vhod.zelje} | (
        {"drugo": vhod.projekt} if vhod.projekt else {})
    html, strosek = zgradi.napisi(claude, T, pogoji, projekt, model=n.zgradi_model, napor=n.zgradi_napor,
                                   slike=slike)
    strosek["opn_usd"] = round(opn_usd, 4)
    strosek["izdelava_usd"] = strosek["skupaj_usd"]
    strosek["skupaj_usd"] = round(strosek["skupaj_usd"] + opn_usd, 4)
    html = zgradi.vstavi(html, T, strosek)

    povzetek = {
        "parcela": {k: T[k] for k in ("ko", "st", "area", "naklon", "az", "zone_m2", "raba")},
        "opn": bool(pogoji), "opn_napaka": opn_napaka,
        "stroski": {k: strosek[k] for k in ("model", "vhod", "izhod", "izdelava_usd", "opn_usd", "skupaj_usd", "cas_s")}
        | {"poraba": strosek["poraba"]},
        "velikost_kb": round(len(html.encode()) / 1024),
    }
    log.info("zgradi %s/%s: %s", vhod.ko, vhod.st, json.dumps(povzetek["stroski"]))
    return Rezultat(povzetek, {
        "model.html": (html.encode(), "text/html; charset=utf-8"),
        "teren.json": (json.dumps(T, separators=(",", ":")).encode(), "application/json"),
    })

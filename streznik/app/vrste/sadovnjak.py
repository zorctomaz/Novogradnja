"""Opravilo »sadovnjak«: zasnova gozdnega vrta na parceli stranke po postopku /zasaditev.

Koda pripravi teren (kot vrsta parcela), Claude izbere vrste po višinskih pasovih (kratek JSON),
koda razporedi rastline in napiše 3D stran iz predloge. Rezultat: sadovnjak.html in plan.json.
"""

from __future__ import annotations

import json
import logging

from pydantic import BaseModel, Field

from ..omrezje import odjemalec
from .. import sadovnjak
from ..gis.teren import teren_parcele
from ..nastavitve import Nastavitve
from ..napake import NapakaObdelave
from ..opn.pis import NapakaPIS
from . import opn

log = logging.getLogger(__name__)


class Vhod(BaseModel):
    ko: str = Field(min_length=1, max_length=60)
    st: str = Field(min_length=1, max_length=20, pattern=r"^\*?[0-9]+(/[0-9]+)?$")
    zelje: list[str] = Field(default_factory=list, max_length=40)
    projekt: dict = Field(default_factory=dict)
    vrt: sadovnjak.NastavitveVrta | None = None  # plošča »Vrt« v konfiguratorju


def obdelaj(vhod: Vhod, *, nastavitve: Nastavitve | None = None, claude=None):
    from . import Rezultat

    n = nastavitve or Nastavitve.iz_okolja()
    claude = claude if claude is not None else opn._claude(n)
    if claude is None:
        raise NapakaObdelave("Zasnova gozdnega vrta ni nastavljena (manjka ključ Claude API na strežniku).")
    try:
        with odjemalec() as http:
            osnova = teren_parcele(http, vhod.ko, vhod.st, vrt=True)
    except NapakaPIS as e:
        raise NapakaObdelave(str(e)) from e
    povsod = bool(vhod.vrt and vhod.vrt.zazidljivo)
    # mere objekta pridejo v podatkih projekta, tako kot pri 3D modelu
    T = sadovnjak.zemljisce(osnova, vhod.projekt.get("objekt"), povsod)
    if T.get("area", 0) > sadovnjak.NAJVEC_M2:
        raise NapakaObdelave(f"Parcela je prevelika za samodejno zasnovo (največ {sadovnjak.NAJVEC_M2:,} m²).".replace(",", "."))

    stats = sadovnjak.statistika(T)
    sadovnjak.preveri_prostor(T, stats, vhod.vrt)  # pred klicem Claude, da žetoni ne gredo v nič
    navodilo = vhod.vrt.navodilo() if vhod.vrt else ""
    izbor, strosek = sadovnjak.izberi(claude, T, stats, [*vhod.zelje, *([navodilo] if navodilo else [])], vhod.projekt,
                                      model=n.sadovnjak_model, napor=n.sadovnjak_napor)
    nas = vhod.vrt
    if nas:
        izbor, izklopljeni = sadovnjak.uporabi(izbor, nas)
        nas = nas.model_copy(update={"izklopljeni": sorted(izklopljeni)})
    if osnova.get("vrt"):
        kje = (f"Vrt je na gradbeni parceli {vhod.st} in na okoliški parceli {osnova['vrt']['st']}." if povsod
               else f"Vrt je na okoliški parceli {osnova['vrt']['st']}, ker na gradbeni parceli {vhod.st} zanj ni prostora.")
        izbor.opombe = [f"{kje} "
                        "Preverite, da je parcela vaša.", *(o for o in izbor.opombe if "okoliški parceli" not in o)][:5]
    if T.get("okoli_hise"):
        prosto = "mesto za hišo in dovoz" if T["dovoz"] else "le mesto za hišo, ker ceste ob parceli nismo našli; dovoz določite sami"
        zakaj = "Vrt je okoli hiše, tudi na zazidljivem delu parcele." if povsod else "Vrt je okoli hiše, ker je parcela zazidljiva."
        izbor.opombe = [f"{zakaj} Prosto je ostalo {prosto}.",
                        *(o for o in izbor.opombe if "Vrt je okoli hiše" not in o)][:5]
    plan = sadovnjak.razporedi(T, izbor, stats, nas)
    brez_mesta = sorted(set(nas.dodaj) - set(nas.odstrani) - {s.partition("/")[2] for s in nas.skrito} - {p["sp"] for p in plan["plants"]}) if nas else []
    izbor.opombe = [*([f"Za te dodane vrste ni bilo mesta: {', '.join(brez_mesta)}."] if brez_mesta else []),
                    *(o for o in izbor.opombe if "ni bilo mesta" not in o)][:5]
    zeleno = plan.get("cvetje")
    izbor.opombe = [*([sadovnjak.cvetje.opomba(zeleno)] if zeleno else []), *(o for o in izbor.opombe if not o.startswith("Vrt brez košnje"))][:5]
    izbor.opombe = [*(o for o in izbor.opombe if not o.startswith("Pas ob hiši")), *([sadovnjak.cvetje.opomba_pasu()] if plan["pas"] else [])]
    if len(izbor.opombe) > 5:
        izbor.opombe = [*izbor.opombe[:4], izbor.opombe[-1]]
    if osnova.get("vrt"):
        plan["vrt"] = osnova["vrt"]["st"]
    html = sadovnjak.stran(T, plan, izbor)

    povzetek = {
        "parcela": {k: osnova.get(k) for k in ("ko", "st", "area", "naklon", "az", "zone_m2", "raba")},
        "vrt": {k: osnova["vrt"][k] for k in ("st", "area")} if osnova.get("vrt") else None,
        "razporeditev": sadovnjak.RAZPOREDITEV,
        "stevilo": plan["stats"]["count"] | {"gilde": plan["stats"]["guild"], "jarki": plan["stats"]["swales"]},
        "izbor": izbor.model_dump(),
        "nastavitve": nas.model_dump() if nas else None,
        "stroski": {k: strosek[k] for k in ("model", "vhod", "izhod", "skupaj_usd", "cas_s")} | {"poraba": strosek["poraba"]},
        "velikost_kb": round(len(html.encode()) / 1024),
    }
    log.info("sadovnjak %s/%s: %s", vhod.ko, vhod.st, json.dumps(povzetek["stroski"]))
    return Rezultat(povzetek, {
        "sadovnjak.html": (html.encode(), "text/html; charset=utf-8"),
        "plan.json": (json.dumps(plan, ensure_ascii=False, separators=(",", ":")).encode(), "application/json"),
    })

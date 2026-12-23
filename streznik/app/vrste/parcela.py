"""Opravilo »parcela«: meja, teren (mreža 1 m iz plastnic GURS), okoliške stavbe in
zazidljivi del za katerokoli parcelo. Rezultat `teren.json` bere 3D pogled (model.html,
sadovnjak.html) v enaki obliki, kot jo ima vzorec 861.
"""

from __future__ import annotations

import json

from pydantic import BaseModel, Field

from ..omrezje import odjemalec
from ..gis.teren import teren_parcele
from ..opn.pis import NapakaPIS


class Vhod(BaseModel):
    ko: str = Field(min_length=1, max_length=60)
    st: str = Field(min_length=1, max_length=20, pattern=r"^\*?[0-9]+(/[0-9]+)?$")


def obdelaj(vhod: Vhod):
    from . import Rezultat

    try:
        with odjemalec() as http:
            d = teren_parcele(http, vhod.ko, vhod.st)
    except NapakaPIS as e:
        raise ValueError(str(e)) from e
    povzetek = {k: d[k] for k in ("ko", "st", "o", "area", "naklon", "az", "zone_m2", "raba", "hmin", "hmax",
                                  "plastnic")}
    povzetek["stavb_v_okolici"] = len(d["bld"])
    return Rezultat(povzetek, {"teren.json": (json.dumps(d, separators=(",", ":")).encode(), "application/json")})

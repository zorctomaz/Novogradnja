"""Preizkusno opravilo: preveri celotno pot (prijava → opravilo → numpy/scipy → zapis).

Skozi dane točke (x, y, z) položi ravnino in vrne naklon in smer padanja, kot bo to
kasneje delal izračun terena iz plastnic. Zapiše tudi majhno datoteko v Storage.
"""

from __future__ import annotations

import json
import math

import numpy as np
from pydantic import BaseModel, Field
from scipy import linalg


class Vhod(BaseModel):
    tocke: list[tuple[float, float, float]] = Field(min_length=3, max_length=10_000)


def obdelaj(vhod: Vhod):
    from . import Rezultat

    t = np.asarray(vhod.tocke, dtype=float)
    x, y, z = t[:, 0] - t[:, 0].mean(), t[:, 1] - t[:, 1].mean(), t[:, 2]
    A = np.column_stack([x, y, np.ones_like(x)])
    (a, b, c), *_ = linalg.lstsq(A, z)
    naklon = math.hypot(a, b)
    # azimut padanja: smer, kamor teren pada (0° = sever, v smeri urinega kazalca)
    azimut = (math.degrees(math.atan2(-a, -b)) + 360) % 360 if naklon > 0 else None
    povzetek = {
        "tock": len(t),
        "naklon_odstotki": round(naklon * 100, 2),
        "naklon_stopinje": round(math.degrees(math.atan(naklon)), 2),
        "azimut_padanja": None if azimut is None else round(azimut, 1) % 360,
        "visina_min": float(z.min()),
        "visina_max": float(z.max()),
    }
    return Rezultat(povzetek, {"ravnina.json": (json.dumps({"a": a, "b": b, "c": c}).encode(), "application/json")})

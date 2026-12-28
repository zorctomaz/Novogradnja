"""Lega objekta: koda (ne Claude) poišče, kam na zazidljivi del gre tloris.

Za več velikosti ovoja (tloris z balkonom in napušči) in štiri smeri poišče lego, ki je v celoti v
zazidljivem delu in dovolj daleč od meje parcele. Če ob obstoječih stavbah na parceli ni prostora, vrne lego,
za katero je treba odstraniti čim manj stavb, in jih našteje, da stran nanje opozori.
"""

from __future__ import annotations

import math

import numpy as np
import shapely
from shapely.geometry import Polygon
from shapely.validation import make_valid

ODMIK_M = 4.0          # od meje parcele, če OPN ne pove drugače
ODMIK_STAVBE_M = 2.0   # od obstoječe stavbe, ki ostane
KORAK_M = 0.5
POSKUSOV_DOVOZA = 14   # toliko leg iste velikosti in smeri preizkusi, preden odneha z iskanjem dovoza
# (dolžina, širina) ovoja v metrih
OVOJI = [(20, 14), (18, 12), (16, 12), (14, 12), (14, 10), (13, 11), (13, 9), (12, 10), (12, 8), (11, 9),
         (10, 8), (9, 7), (8, 6), (6, 5)]


def _smeri(az: float) -> dict[str, tuple[float, bool]]:
    """ime -> (rotation.y v stopinjah, ali daljša stranica teče po lokalni osi z). Lokalna +z gleda proti dolini."""
    a = math.radians(az)
    dol = math.degrees(math.atan2(math.sin(a), -math.cos(a)))
    return {
        "daljša stranica vzdolž plastnic": (dol, False),
        "daljša stranica po pobočju navzdol": (dol, True),
        "daljša stranica vzhod–zahod": (0.0 if math.cos(a) <= 0 else 180.0, False),
        "daljša stranica sever–jug": (90.0 if math.sin(a) >= 0 else -90.0, False),
    }


def _odmik(opn: dict | None) -> float:
    v = [p.get("min") for p in (opn or {}).get("pogoji", []) if p.get("parameter") == "odmik_meja"]
    v = [float(x) for x in v if isinstance(x, (int, float)) and x > 0]
    return max(v) if v else ODMIK_M


def _z_dovozom(vrsta, opis, xs, zs, podrto, dovoz):
    """Prva lega po vrsti, do katere pride avto; preizkusi med seboj oddaljene lege z enako malo rušenja."""
    preizkusene: list[tuple[float, float]] = []
    for n in vrsta:
        if podrto[n] > podrto[vrsta[0]] + 0.1 or len(preizkusene) >= POSKUSOV_DOVOZA:
            break
        if any(math.hypot(xs[n] - x, zs[n] - z) < 3 for x, z in preizkusene):
            continue
        preizkusene.append((xs[n], zs[n]))
        lega = opis(n)
        lega["dovoz"] = dovoz(lega)
        if lega["dovoz"]:
            return lega
    return None


def najdi_lege(T: dict, opn: dict | None = None, *, ovoji=OVOJI, dovoz=None) -> dict | None:
    """Možne lege po smereh in velikostih; None, če zazidljivega dela ni.

    dovoz(lega) → pot za avto ali None: z njim ima prednost lega, do katere avto pride, vsaka lega pa dobi ključ »dovoz«.
    """
    if len(T.get("zone") or []) < 3 or len(T.get("parcel") or []) < 3:
        return None
    odmik = _odmik(opn)
    zona = make_valid(Polygon(T["zone"]))
    prostor = zona.intersection(make_valid(Polygon(T["parcel"])).buffer(-odmik))
    if prostor.is_empty:
        return {"odmik_od_meje_m": odmik, "lege": []}
    stavbe = [(i, b, make_valid(Polygon(b["p"]))) for i, b in enumerate(T.get("bld") or []) if len(b["p"]) >= 3]
    # stavbe sosedov niso naše, zato se jim lega vedno izogne
    tuje = [g for _, b, g in stavbe if not b.get("na_parceli")]
    if tuje:
        prostor = prostor.difference(shapely.union_all(tuje).buffer(ODMIK_STAVBE_M))
    svoje = [(i, g) for i, b, g in stavbe if b.get("na_parceli") and g.intersects(zona.buffer(ODMIK_STAVBE_M))]
    if prostor.is_empty:
        return {"odmik_od_meje_m": odmik, "lege": []}
    shapely.prepare(prostor)
    x0, y0, x1, y1 = prostor.bounds
    X, Z = (m.ravel() for m in np.meshgrid(np.arange(x0, x1 + KORAK_M, KORAK_M), np.arange(y0, y1 + KORAK_M, KORAK_M)))
    sred = zona.centroid

    lege = []
    for ime, (rot, po_z) in _smeri(float(T["az"])).items():
        c, s = math.cos(math.radians(rot)), math.sin(math.radians(rot))
        for dolzina, sirina in ovoji:
            lx, lz = (sirina, dolzina) if po_z else (dolzina, sirina)
            vogali = np.array([[-lx, -lz], [lx, -lz], [lx, lz], [-lx, lz]]) / 2
            wx = vogali[:, 0] * c + vogali[:, 1] * s   # enako kot three.js rotation.y
            wz = -vogali[:, 0] * s + vogali[:, 1] * c
            obrisi = shapely.polygons(np.stack([X[:, None] + wx, Z[:, None] + wz], axis=-1))
            ok = shapely.covers(prostor, obrisi)
            if not ok.any():
                continue
            obrisi, xs, zs = obrisi[ok], X[ok], Z[ok]
            zadete = np.zeros((len(svoje), len(obrisi)), bool)
            for k, (_, g) in enumerate(svoje):
                zadete[k] = shapely.distance(obrisi, g) < ODMIK_STAVBE_M
            podrto = sum((zadete[k] * g.area for k, (_, g) in enumerate(svoje)), np.zeros(len(obrisi)))
            vrsta = np.lexsort((np.hypot(xs - sred.x, zs - sred.y), podrto.round(1)))

            def opis(n):
                return {
                    "smer": ime, "ovoj_m": [dolzina, sirina], "lokalna_x_m": lx, "lokalna_z_m": lz,
                    "x": round(float(xs[n]), 2), "z": round(float(zs[n]), 2), "rotation_y_stopinj": round(rot, 1),
                    "odstraniti_stavbe": [{"bld": i, "m2": round(g.area)} for k, (i, g) in enumerate(svoje) if zadete[k, n]],
                }

            if dovoz:
                lege.append(_z_dovozom(vrsta, opis, xs, zs, podrto, dovoz) or opis(vrsta[0]) | {"dovoz": None})
            else:
                lege.append(opis(vrsta[0]))
    return {"odmik_od_meje_m": odmik, "lege": lege}

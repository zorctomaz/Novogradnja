"""Teren in okolica parcele iz javnih podatkov GURS in PIS.

Iz k. o. in številke parcele zgradi enak opis, kot ga 3D pogled model.html bere za
parcelo 861 (objekt »D«): mreža višin 1 m, meja, sosednje stavbe, zazidljivi del,
naklon in smer padanja. Vse koordinate so lokalne v metrih okoli izhodišča `o`
(x = vzhod, z = jug), višine v mreži v cm nad `floor`.

Viri (javni, brez ključa; ipi.eprostor.gov.si zahteva brskalniški User-Agent):
  - meja: pis-common-api select2
  - plastnice 5 m in višinske točke: WMS SI.GURS.DTM GetFeatureInfo (WFS za DTM ni)
  - stavbe: WFS SI.GURS.KN:STAVBE_OBRIS
  - ceste (osi s širino SIRCES): WMS SI.GURS.DTM:TN_CESTE_L GetFeatureInfo
  - namenska raba: WFS SI.MNVP.PA:NRP_OPN
Interpolacija: scipy RBF thin-plate (enako kot ročni izračun za 861).
"""

from __future__ import annotations

import math

import httpx
import numpy as np
from scipy.interpolate import RBFInterpolator
from shapely.geometry import LineString, Point, Polygon, box, shape
from shapely.ops import unary_union
from shapely.validation import make_valid

from ..opn.pis import UA, WFS_PA, NapakaPIS, _wfs, ko_sifra, meja_parcele

WMS_DTM = "https://ipi.eprostor.gov.si/wms-si-gurs-dtm/wms"
WFS_KN = "https://ipi.eprostor.gov.si/wfs-si-gurs-kn/ows"
ROB_M = 60          # okolica okoli parcele (sosednje stavbe in ceste za merilo)
PLOSCICA_M = 200    # en klic GetFeatureInfo pokrije največ toliko
GRADBENA_M2 = 300       # na manjši parceli ob objektu ni prostora za gozdni vrt
NAJMANJSI_VRT_M2 = 100
NAJVEC_CELIC = 400_000  # zaščita pred ogromnimi parcelami (npr. 600 × 600 m)

# osnovne oznake namenske rabe, ki NISO stavbna zemljišča
NESTAVBNE = ("K", "G", "V", "L", "N", "f", "OO")


def _plastnice(http: httpx.Client, bbox) -> tuple[list[tuple[list, float]], list[tuple[float, float, float]]]:
    """(plastnice [(točke, z)], višinske točke [(x, y, z)]) v bbox, po ploščicah."""
    x0, y0, x1, y1 = bbox
    crte, tocke, videne = [], [], set()
    for tx in np.arange(x0, x1, PLOSCICA_M):
        for ty in np.arange(y0, y1, PLOSCICA_M):
            b = (tx, ty, min(tx + PLOSCICA_M, x1), min(ty + PLOSCICA_M, y1))
            w, h = max(2, int(b[2] - b[0])), max(2, int(b[3] - b[1]))
            for sloj in ("SI.GURS.DTM:EL_PLASTNICE_L", "SI.GURS.DTM:EL_VISINSKE_TOCKE_P"):
                p = {"service": "WMS", "version": "1.3.0", "request": "GetFeatureInfo", "layers": sloj,
                     "query_layers": sloj, "crs": "EPSG:3794", "bbox": ",".join(f"{v:.2f}" for v in b),
                     "width": w, "height": h, "i": w // 2, "j": h // 2, "info_format": "application/json",
                     "feature_count": 5000, "buffer": max(w, h)}
                r = http.get(WMS_DTM, params=p, headers=UA, timeout=60)
                if r.status_code != 200 or not r.headers.get("content-type", "").startswith("application/json"):
                    if sloj.endswith("_P"):
                        continue  # višinske točke niso obvezne
                    raise NapakaPIS(f"Plastnice niso dosegljive ({r.status_code}).")
                for f in r.json().get("features", []):
                    g, pr = f.get("geometry") or {}, f.get("properties") or {}
                    kljuc = (f.get("id"), sloj)
                    if kljuc in videne:
                        continue
                    videne.add(kljuc)
                    if sloj.endswith("_L") and pr.get("Z_PLAS") is not None:
                        deli = g["coordinates"] if g.get("type") == "MultiLineString" else [g.get("coordinates", [])]
                        for d in deli:
                            if len(d) >= 2:
                                crte.append(([c[:2] for c in d], float(pr["Z_PLAS"])))
                    elif g.get("type") == "Point":
                        z = pr.get("Z") or pr.get("VISINA") or pr.get("Z_TOCKE")
                        if z is not None:
                            tocke.append((g["coordinates"][0], g["coordinates"][1], float(z)))
    return crte, tocke


def _ceste(http: httpx.Client, bbox) -> list[tuple[LineString, float]]:
    """Osi cest (GURS DTM TN_CESTE_L) v bbox s širino v m; ceste niso obvezne, ob napaki []."""
    okvir = box(*bbox)
    ceste, videne = [], set()
    x0, y0, x1, y1 = bbox
    for tx in np.arange(x0, x1, PLOSCICA_M):
        for ty in np.arange(y0, y1, PLOSCICA_M):
            b = (tx, ty, min(tx + PLOSCICA_M, x1), min(ty + PLOSCICA_M, y1))
            w, h = max(2, int(b[2] - b[0])), max(2, int(b[3] - b[1]))
            p = {"service": "WMS", "version": "1.3.0", "request": "GetFeatureInfo",
                 "layers": "SI.GURS.DTM:TN_CESTE_L", "query_layers": "SI.GURS.DTM:TN_CESTE_L",
                 "crs": "EPSG:3794", "bbox": ",".join(f"{v:.2f}" for v in b), "width": w, "height": h,
                 "i": w // 2, "j": h // 2, "info_format": "application/json", "feature_count": 500,
                 "buffer": max(w, h)}
            try:
                r = http.get(WMS_DTM, params=p, headers=UA, timeout=60)
                vse = r.json().get("features", []) if r.status_code == 200 else []
            except Exception:  # noqa: BLE001
                continue
            for f in vse:
                if f.get("id") in videne:
                    continue
                videne.add(f.get("id"))
                try:
                    g = shape(f["geometry"]).intersection(okvir)
                except Exception:  # noqa: BLE001
                    continue
                sir = float((f.get("properties") or {}).get("SIRCES") or 3) or 3.0
                for d in getattr(g, "geoms", [g]):
                    if isinstance(d, LineString) and d.length > 1:
                        ceste.append((d, min(max(sir, 2.0), 20.0)))
    return ceste


def _mreza(crte, tocke, x0, y0, nx, ny) -> np.ndarray:
    """Višine na mreži 1 m (vrstica j = sever y0+j, stolpec i = vzhod x0+i)."""
    pts, z = [], []
    for crta, zz in crte:
        for (ax, ay), (bx, by) in zip(crta, crta[1:]):
            n = max(1, int(math.dist((ax, ay), (bx, by)) / 2))
            for k in range(n):
                t = k / n
                pts.append((ax + (bx - ax) * t, ay + (by - ay) * t))
                z.append(zz)
        pts.append(tuple(crta[-1]))
        z.append(zz)
    for x, y, zz in tocke:
        pts.append((x, y))
        z.append(zz)
    if len(pts) < 20 or len(set(z)) < 2:
        raise NapakaPIS("Za parcelo ni dovolj podatkov o terenu (plastnic).")
    P, Z = np.array(pts), np.array(z)
    # odstranimo podvojene točke (RBF jih ne mara)
    P, idx = np.unique(np.round(P, 2), axis=0, return_index=True)
    Z = Z[idx]
    rbf = RBFInterpolator(P, Z, kernel="thin_plate_spline", neighbors=min(60, len(P)), smoothing=2.0)
    gx, gy = np.meshgrid(np.arange(nx) + x0, np.arange(ny) + y0)
    return rbf(np.c_[gx.ravel(), gy.ravel()]).reshape(ny, nx)


def _ravnina(H: np.ndarray, maska: np.ndarray) -> tuple[float, float]:
    """(naklon v %, azimut padanja v °) ravnine skozi višine pod masko."""
    jj, ii = np.nonzero(maska)
    if len(ii) < 3:
        jj, ii = np.nonzero(np.ones_like(H, bool))
    z = H[jj, ii]
    A = np.c_[ii - ii.mean(), jj - jj.mean(), np.ones_like(ii, float)]
    (a, b, _), *_ = np.linalg.lstsq(A, z, rcond=None)
    naklon = math.hypot(a, b)
    return naklon * 100, (math.degrees(math.atan2(-a, -b)) + 360) % 360


def okoliska_parcela(http: httpx.Client, pol, st: str):
    """(številka, poligon) sosednje parcele z najdaljšo skupno mejo, ki ni cesta; None, če je ni.

    Gradbena parcela (npr. *224/5) pogosto meri le toliko kot stavba, vrt pa leži na parceli okoli nje.
    """
    x0, y0, x1, y1 = pol.bounds
    kandidati = []
    for f in _wfs(http, WFS_KN, "SI.GURS.KN:PARCELE", (x0 - 2, y0 - 2, x1 + 2, y1 + 2)):
        st_p = str((f.get("properties") or {}).get("ST_PARCELE") or "")
        g = make_valid(shape(f["geometry"]))
        skupna = pol.boundary.intersection(g.buffer(0.1)).length
        if st_p != str(st) and g.area >= NAJMANJSI_VRT_M2 and skupna >= 0.25 * pol.length:
            kandidati.append((skupna, st_p, g))
    for _, st_p, g in sorted(kandidati, key=lambda k: -k[0]):
        ceste = sum(g.intersection(make_valid(shape(f["geometry"]))).area
                    for f in _wfs(http, WFS_PA, "SI.MNVP.PA:NRP_OPN", g.bounds)
                    if str(f["properties"].get("NRP_OZN") or "").startswith("P"))
        if ceste < 0.5 * g.area:
            return st_p, g.difference(pol.buffer(0.01, join_style="mitre")).simplify(0.03)
    return None


def teren_parcele(http: httpx.Client, ko: str | int, st: str, *, vrt: bool = False) -> dict:
    """Z vrt=True dobi premajhna gradbena parcela še »vrt«: parcelo okoli nje, ki jo teren v celoti pokrije."""
    sifra = ko_sifra(http, ko)
    pol = make_valid(shape(meja_parcele(http, sifra, st)))
    if pol.is_empty or pol.area < 1:
        raise NapakaPIS("Meja parcele je prazna.")
    okoli = okoliska_parcela(http, pol, st) if vrt and pol.area < GRADBENA_M2 else None
    px0, py0, px1, py1 = pol.union(okoli[1]).bounds if okoli else pol.bounds
    x0, y0 = math.floor(px0 - ROB_M), math.floor(py0 - ROB_M)
    x1, y1 = math.ceil(px1 + ROB_M), math.ceil(py1 + ROB_M)
    nx, ny = x1 - x0 + 1, y1 - y0 + 1
    if nx * ny > NAJVEC_CELIC:
        raise NapakaPIS("Parcela je prevelika za samodejni izračun terena.")

    crte, tocke = _plastnice(http, (x0 - 20, y0 - 20, x1 + 20, y1 + 20))
    H = _mreza(crte, tocke, x0, y0, nx, ny)

    # stavbe v okolici (obrisi; višine ocenimo iz terena)
    stavbe = []
    for f in _wfs(http, WFS_KN, "SI.GURS.KN:STAVBE_OBRIS", (x0, y0, x1, y1)):
        try:
            s = make_valid(shape(f["geometry"]))
        except Exception:  # noqa: BLE001
            continue
        for g in getattr(s, "geoms", [s]):
            if isinstance(g, Polygon) and g.area > 4:
                stavbe.append(g)

    ceste = _ceste(http, (x0, y0, x1, y1))

    # zazidljivi del: presek parcele s stavbnimi zemljišči po OPN
    stavbna = []
    raba_deli = []
    for f in _wfs(http, WFS_PA, "SI.MNVP.PA:NRP_OPN", pol.bounds):
        p = f["properties"]
        g = pol.intersection(make_valid(shape(f["geometry"])))
        if g.area < 2:
            continue
        oz = str(p.get("NRP_OZN") or "")
        raba_deli.append({"raba": oz, "eup": str(p.get("EUP_OZN") or ""), "m2": round(g.area, 1)})
        if oz and not oz.startswith(NESTAVBNE):
            stavbna.append(g)
    zona = unary_union(stavbna) if stavbna else None

    # izhodišče: središče zazidljivega dela, sicer parcele
    sred = (zona if zona is not None and not zona.is_empty else pol).representative_point()
    ox, oy = sred.x, sred.y

    def h(x, y):
        fx, fy = x - x0, y - y0
        i, j = min(max(int(fx), 0), nx - 2), min(max(int(fy), 0), ny - 2)
        tx, ty = fx - i, fy - j
        return float(H[j, i] * (1 - tx) * (1 - ty) + H[j, i + 1] * tx * (1 - ty)
                     + H[j + 1, i] * (1 - tx) * ty + H[j + 1, i + 1] * tx * ty)

    def lok(x, y):
        return [round(x - ox, 2), round(-(y - oy), 2)]

    gx, gy = np.meshgrid(np.arange(nx) + x0, np.arange(ny) + y0)
    from shapely import contains_xy
    maska = contains_xy(pol, gx, gy)
    naklon, azimut = _ravnina(H, maska)
    floor = round(h(ox, oy), 2)

    def obris(g):
        g = g.buffer(0)
        if g.geom_type == "MultiPolygon":
            g = max(g.geoms, key=lambda q: q.area)
        return [lok(x, y) for x, y in list(g.exterior.coords)[:-1]]

    bld = []
    for s in stavbe:
        if s.intersection(pol).area > 0.5 * s.area:
            stara = True
        else:
            stara = False
        c = s.centroid
        t = h(c.x, c.y)
        bld.append({"p": obris(s), "tem": round(t - floor, 2), "kap": round(t + 5.5 - floor, 2),
                    "slem": round(t + 8.5 - floor, 2), "na_parceli": stara})

    return {
        "verzija": 1,
        "ko": sifra, "st": str(st),
        "o": [round(ox, 2), round(oy, 2)],  # izhodišče v D96/TM
        "floor": floor,
        "az": round(azimut, 1), "vaz": round(azimut, 1),
        "area": round(pol.area, 1),
        "naklon": round(naklon, 1),
        "grid": {"x0": round(x0 - ox, 2), "z0": round(-(y0 - oy), 2), "nx": nx, "ny": ny,
                 "h": [int(round((v - floor) * 100)) for v in H.ravel()]},
        "parcel": obris(pol),
        "zone": obris(zona) if zona is not None and not zona.is_empty else [],
        "zone_m2": round(zona.area, 1) if zona is not None else 0.0,
        "bld": bld,
        "roads": [{"p": [lok(x, y) for x, y, *_ in c.coords], "w": round(w, 1)} for c, w in ceste],
        "raba": raba_deli,
        **({"vrt": {"st": okoli[0], "area": round(okoli[1].area, 1), "parcel": obris(okoli[1])}} if okoli else {}),
        "hmin": round(float(H.min()), 1), "hmax": round(float(H.max()), 1),
        "plastnic": len(crte),
    }

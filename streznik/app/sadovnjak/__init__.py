"""Vrsta »sadovnjak«: zasnova gozdnega vrta na parceli stranke po postopku /zasaditev.

Claude izbere le vrste in sorte po višinskih pasovih (kratek strukturiran odgovor), koda
razporedi rastline po pravilih gozdnega vrta (sloji, gilde, jarki, začimbnice) na terenu
parcele in jih vstavi v preverjeno 3D predlogo (predloga.html, izpeljana iz src/sadovnjak.src.html).
"""

from __future__ import annotations

import json
import logging
import math
import time
from collections import Counter
from pathlib import Path
from typing import Annotated

import numpy as np
from shapely import union_all
from shapely.affinity import rotate
from shapely.geometry import LineString, Polygon, box
from shapely.ops import nearest_points
from shapely.validation import make_valid
from pydantic import BaseModel, BeforeValidator, Field

from ..napake import NapakaObdelave
from ..opn.branje import strosek_usd
from ..opn.viri import sestej_porabo
from ..gis.teren import GRADBENA_M2, NAJMANJSI_VRT_M2
from ..zgradi.lega import najdi_lege
from . import cvetje
from .nastavitve import IME_SLOJA, NAJVEC_VRST, NastavitveVrta, razredci, uporabi

log = logging.getLogger(__name__)
MAPA = Path(__file__).parent
MESTO = "/*DATA*/null"
NAJVEC_M2 = 20_000
# ob spremembi pravil razporeditve povečaj: popravek starejšega vrta ga razporedi znova tudi z istimi vrstami
RAZPOREDITEV = 6
# ovoj hiše (z napušči), kadar mer ni; dovoz pustimo prost, če je cesta ob parceli
OVOJ_HISE = (12, 10)
POT_M = 1.2  # širina poti skozi vrt
DOVOZ_M, CESTA_OB_PARCELI_M = 3.0, 15.0


class NapakaSadovnjaka(NapakaObdelave):
    pass


# ---------------------------------------------------------------- izbor vrst (Claude)

class Pas(BaseModel):
    visoka: list[str] = Field(min_length=1, max_length=NAJVEC_VRST, description="visoka drevesa (vrsta in sorta), običajno 3–5")
    nizka: list[str] = Field(min_length=1, max_length=NAJVEC_VRST, description="nizka drevesa in dušikovci, običajno 3–4")
    razlog: str = Field(max_length=240, description="zakaj te vrste v tem pasu (ena poved)")


class Izbor(BaseModel):
    povzetek: str = Field(max_length=600, description="2–3 povedi za stranko: lega, kaj to pomeni za zasaditev")
    pasovi: list[Pas] = Field(min_length=3, max_length=3, description="spodaj, sredina, zgoraj")
    dusikovci: list[str] = Field(max_length=4, description="tisti iz 'nizka', ki vežejo dušik")
    grmovnice_senca: list[str] = Field(min_length=1, max_length=NAJVEC_VRST, description="običajno 3–5")
    grmovnice_sonce: list[str] = Field(min_length=1, max_length=NAJVEC_VRST, description="običajno 2–4")
    ziva_meja: list[str] = Field(min_length=1, max_length=NAJVEC_VRST, description="običajno 4–6")
    zacimbe_vlazne: list[str] = Field(min_length=1, max_length=NAJVEC_VRST, description="nad jarki, običajno 4–6")
    zacimbe_suhe: list[str] = Field(min_length=1, max_length=NAJVEC_VRST, description="suhe sončne vrzeli, običajno 4–6")
    # preveč opomb ni razlog, da bi zavrnili že plačan izbor: odvečne izpustimo
    opombe: Annotated[list[str], BeforeValidator(lambda v: v[:5] if isinstance(v, list) else v)] = Field(
        default_factory=list, max_length=5, description="predpostavke, kaj preveriti")


PRIVZETO = Izbor(
    povzetek="Zasnova po privzetih pravilih gozdnega vrta.",
    pasovi=[
        Pas(visoka=["Jablana bobovec", "Jablana kanadka", "Jablana carjevič", "Češplja", "Kutina"],
            nizka=["Kutina", "Češplja", "Sibirska akacija", "Goumi"],
            razlog="Spodnji pas: hladen zrak se steka navzdol, zato pozno cvetoče sorte."),
        Pas(visoka=["Hruška tepka", "Hruška viljamovka", "Jablana krivopecelj", "Jablana jonatan", "Renkloda"],
            nizka=["Mušmula", "Kovačnik", "Sibirska akacija", "Goumi"],
            razlog="Srednji pas: zavetje in dovolj toplote za hruške."),
        Pas(visoka=["Češnja", "Češnja", "Češplja", "Kutina"],
            nizka=["Kovačnik", "Kutina", "Sibirska akacija", "Goumi"],
            razlog="Zgornji pas: najtopleje in odcedno, primerno za češnje."),
    ],
    dusikovci=["Sibirska akacija", "Goumi"],
    grmovnice_senca=["Črni ribez", "Rdeči ribez", "Josta", "Kosmulja"],
    grmovnice_sonce=["Aronija", "Malina"],
    ziva_meja=["Leska", "Dren", "Šipek", "Črni bezeg", "Rakitovec"],
    zacimbe_vlazne=["Drobnjak", "Melisa", "Peteršilj", "Luštrek", "Koper", "Meta (v koritu)"],
    zacimbe_suhe=["Sivka", "Žajbelj", "Timijan", "Origano", "Šetraj", "Rožmarin"],
)

# vrste, ki jih 3D predloga nariše z lastno obliko; druge dobijo splošno obliko sloja
ZNANE = sorted({*(s for p in PRIVZETO.pasovi for s in p.visoka + p.nizka), "Vinogradniška breskev",
                "Jablana boskop", *PRIVZETO.grmovnice_senca, *PRIVZETO.grmovnice_sonce, *PRIVZETO.ziva_meja,
                *PRIVZETO.zacimbe_vlazne, *PRIVZETO.zacimbe_suhe})

SISTEM = f"""Si strokovnjak za gozdne vrtove (permakultura) v Sloveniji. Za parcelo stranke izbereš
vrste in sorte rastlin po višinskih pasovih. Razporeditev (razmiki, gilde, jarki po plastnicah,
gredice) naredi koda po pravilih gozdnega vrta, zato daš SAMO izbor.

Pravila:
- Trije pasovi po nadmorski višini parcele: spodaj (hladen zrak se steka navzdol, pozeba: pozno
  cvetoče sorte, brez breskev), sredina, zgoraj (najtopleje in odcedno). Upoštevaj nadmorsko višino,
  naklon in lego (smer padanja); na severni legi ali nad ~600 m izberi odpornejše sorte.
- Visoka drevesa: 3–5 na pas, lahko s ponovitvijo za večji delež. Nizka: 3–4, vključi dušikovce
  (npr. sibirska akacija, goumi) in jih naštej še v 'dusikovci'.
- Grmovnice za polsenco (ob drevesih) in za sonce, živa meja (ne sadi leske med sadno drevje),
  začimbnice za vlažne gredice nad jarki in za suhe sončne vrzeli.
- Upoštevaj želje stranke, kjer so smiselne; česar ne pove, izberi sam in to zapiši v 'opombe'.
- Imena v slovenščini, kratka (»Jablana bobovec«, »Češnja«). Kjer ustreza, uporabi ta imena, ker jih
  3D prikaz nariše z lastno obliko: {", ".join(ZNANE)}. Druga imena so dovoljena.
- 'povzetek' in 'razlog' sta za stranko: preprosto, brez strokovnih kratic. Vse v slovenščini."""


def sporocilo(T: dict, stats: dict, zelje: list[str], projekt: dict) -> str:
    parcela = {"ko": T.get("ko"), "st": T.get("st"), "povrsina_m2": stats["area"], "visine_m_nm": [stats["hmin"], stats["hmax"]],
               "meje_pasov_m_nm": [stats["t1"], stats["t2"]], "naklon_odstotki": stats["slope"],
               "smer_padanja_azimut": stats["az"], "raba": T.get("raba"), "stavbni_del_m2": T.get("zone_m2")}
    return ("## Parcela\n" + json.dumps(parcela, ensure_ascii=False)
            + "\n\n## Želje stranke\n" + (json.dumps(zelje, ensure_ascii=False) if zelje else "(brez)")
            + ("\n\n## Projekt\n" + json.dumps(projekt, ensure_ascii=False)[:4000] if projekt else ""))


def izberi(claude, T: dict, stats: dict, zelje: list[str], projekt: dict, *, model: str, napor: str,
           max_tokens: int = 8000) -> tuple[Izbor, dict]:
    """Claude izbere vrste. Vrne (izbor, strošek). Ob nepopolnem odgovoru napaka; razdelitev žetonov gre v dnevnik."""
    zacetek = time.monotonic()
    odg = claude.beta.messages.parse(
        model=model,
        max_tokens=max_tokens,
        system=SISTEM,
        messages=[{"role": "user", "content": sporocilo(T, stats, zelje, projekt)}],
        output_format=Izbor,
        thinking={"type": "adaptive"},
        output_config={"effort": napor},
        betas=["server-side-fallback-2026-07-01"],
        fallbacks="default",
    )
    poraba = sestej_porabo({}, odg.usage) | {"model": getattr(odg, "model", model)}
    strosek = {
        "model": poraba["model"],
        "vhod": poraba.get("input_tokens", 0) + poraba.get("cache_creation_input_tokens", 0)
        + poraba.get("cache_read_input_tokens", 0),
        "izhod": poraba.get("output_tokens", 0),
        "poraba": poraba,
        "skupaj_usd": strosek_usd(poraba["model"], poraba),
        "cas_s": round(time.monotonic() - zacetek, 1),
    }
    if odg.stop_reason == "refusal":
        raise NapakaSadovnjaka("Izbor rastlin je bil zavrnjen.")
    if odg.stop_reason == "max_tokens" or getattr(odg, "parsed_output", None) is None:
        besedilo = "".join(getattr(b, "text", "") for b in odg.content if getattr(b, "type", "") == "text")
        odgovor_z = round(len(besedilo) / 3.5)
        log.warning("izbor ni popoln (%s): %s izhodnih žetonov, od tega odgovor ≈ %s; %.2f USD",
                    odg.stop_reason, strosek["izhod"], odgovor_z, strosek["skupaj_usd"])
        raise NapakaSadovnjaka("Izbor rastlin ni bil popoln.")
    return odg.parsed_output, strosek


# ---------------------------------------------------------------- razporeditev (koda, po src/plan.py)

def _inside(x, z, poly):
    c = False
    n = len(poly)
    for k in range(n):
        (xa, za), (xb, zb) = poly[k], poly[(k + 1) % n]
        if (za > z) != (zb > z) and x < (xb - xa) * (z - za) / (zb - za) + xa:
            c = not c
    return c


def _segd(px, pz, a, b):
    ax, az = a
    bx, bz = b
    dx, dz = bx - ax, bz - az
    L = dx * dx + dz * dz
    t = 0 if L == 0 else max(0, min(1, ((px - ax) * dx + (pz - az) * dz) / L))
    return math.hypot(px - ax - t * dx, pz - az - t * dz)


def _bd(x, z, poly):
    return min(_segd(x, z, poly[k], poly[(k + 1) % len(poly)]) for k in range(len(poly)))


class _Mreza:
    """Hiter test bližine: točke v celicah."""

    def __init__(self, cel=6.5):
        self.c, self.t = cel, {}

    def dodaj(self, x, z):
        self.t.setdefault((int(x // self.c), int(z // self.c)), []).append((x, z))

    def blizu(self, x, z, d):
        i, j = int(x // self.c), int(z // self.c)
        r = int(d // self.c) + 1
        for a in range(i - r, i + r + 1):
            for b in range(j - r, j + r + 1):
                for q in self.t.get((a, b), ()):
                    if math.hypot(x - q[0], z - q[1]) < d:
                        return True
        return False

    def tocke(self):
        return [q for v in self.t.values() for q in v]


def zemljisce_vrta(T: dict) -> dict:
    """Teren za zasnovo: če ima gradbena parcela okoliško (»vrt«), je vrt na njej, gradbena pa ostane prosta za objekt."""
    v = T.get("vrt")
    if not v:
        return T
    return T | {"st": f"{v['st']} (ob {T['st']})", "area": v["area"], "parcel": v["parcel"], "zone": T["parcel"],
                "zone_m2": 0.0, "raba": []}


def okoli_hise(T: dict, objekt: dict | None = None, povsod: bool = False) -> dict:
    """Teren za vrt okoli hiše, kadar je (skoraj) vsa parcela zazidljiva: namesto cele cone ostane prosto le mesto za hišo in dovoz.

    Vrt in 3D model nastajata hkrati, zato je mesto hiše izračunano z isto kodo kot lege za 3D model (lega.py). Smer hiše
    izbere šele Claude, zato zajame vse. povsod: tako želi stranka, čeprav je prostor tudi drugje. Rastline, ki bi vseeno stale v hiši ali na terasi, izpusti prikaz (js/vrt-v-prizoru.js).
    """
    brez_cone = len(T.get("zone") or []) < 3
    if brez_cone and not (povsod and T.get("vrt")) or not povsod and (T.get("vrt") or T.get("area", 0) < GRADBENA_M2):
        return T
    parcela = make_valid(Polygon(T["parcel"]))
    cona = parcela if brez_cone else make_valid(Polygon(T["zone"]))
    if not povsod and parcela.difference(cona.buffer(3)).area >= NAJMANJSI_VRT_M2:
        return T  # zunaj zazidljivega dela je prostora dovolj
    o = objekt or {}
    d, s = sorted((float(o.get(k) or 0) + 1 if o.get(k) else v for k, v in zip(("dolzina", "sirina"), OVOJ_HISE)), reverse=True)
    smeri: dict[str, list[dict]] = {}
    for x in (najdi_lege(T) or {}).get("lege", []):
        smeri.setdefault(x["smer"], []).append(x)
    hise = []
    for lege in smeri.values():
        # lege so od največje do najmanjše: najmanjša, v katero gre hiša, sicer največja
        x = next((x for x in reversed(lege) if x["ovoj_m"][0] >= d and x["ovoj_m"][1] >= s), lege[0])
        a, b = x["lokalna_x_m"] / 2, x["lokalna_z_m"] / 2
        # z kaže proti jugu, zato je rotation.y v tej ravnini zasuk v nasprotno smer
        hise.append(rotate(box(x["x"] - a, x["z"] - b, x["x"] + a, x["z"] + b), -x["rotation_y_stopinj"], origin=(x["x"], x["z"])))
    if not hise:  # odmikov ni mogoče izpolniti: najmanjša hiša v sredini cone
        c = cona.centroid
        hise = [box(c.x - 4, c.y - 3, c.x + 4, c.y + 3)]
    hisa = union_all(hise).convex_hull
    ceste = [LineString(c["p"]) for c in T.get("roads", []) if len(c["p"]) >= 2]
    cesta = min(ceste, key=parcela.distance, default=None)
    dovoz = []
    if cesta is not None and parcela.distance(cesta) <= CESTA_OB_PARCELI_M:
        a, b = nearest_points(hisa, cesta)
        dovoz = [{"p": [[round(q.x, 2), round(q.y, 2)] for q in (a, b)], "w": DOVOZ_M}]
    return T | {"zone": [[round(x, 2), round(z, 2)] for x, z in list(hisa.exterior.coords)[:-1]],
                "roads": [*T.get("roads", []), *dovoz], "okoli_hise": True, "dovoz": bool(dovoz)}


def zemljisce(osnova: dict, objekt: dict | None = None, povsod: bool = False) -> dict:
    """Teren za zasnovo vrta. povsod (nastavitev »zazidljivo«): tudi na zazidljivem delu oziroma na sami gradbeni parceli."""
    if not povsod:
        return okoli_hise(zemljisce_vrta(osnova), objekt)
    T, v = okoli_hise(osnova, objekt, povsod=True), osnova.get("vrt")
    if not v:
        return T
    # gradbena in okoliška parcela skupaj; med njima je zaradi zaokroževanja lahko ozka reža
    oboje = union_all([make_valid(Polygon(p)).buffer(0.1, join_style="mitre") for p in (osnova["parcel"], v["parcel"])]).buffer(-0.1, join_style="mitre")
    oboje = max(getattr(oboje, "geoms", [oboje]), key=lambda g: g.area)
    return T | {"st": f"{osnova['st']} in {v['st']}", "area": round(oboje.area, 1), "raba": [],
                "parcel": [[round(x, 2), round(z, 2)] for x, z in list(oboje.exterior.coords)[:-1]]}


def preveri_prostor(T: dict, stats: dict, nastavitve: NastavitveVrta | None = None) -> None:
    """Napaka, če na parceli ni prostora za nobeno rastlino. Lega rastlin ni odvisna od vrst, zato pred klicem Claude."""
    if nastavitve:  # skrite vrste se nanašajo na pravi izbor, tu pa je privzeti
        nastavitve = nastavitve.model_copy(update={"skrito": []})
    razporedi(T, PRIVZETO, stats, nastavitve)


def statistika(T: dict) -> dict:
    G = T["grid"]
    nx, ny, x0, z0, H, FL = G["nx"], G["ny"], G["x0"], G["z0"], G["h"], T["floor"]
    P = T["parcel"]
    pts = [(x0 + i, z0 - j) for i in range(nx) for j in range(ny) if _inside(x0 + i, z0 - j, P)]
    if len(pts) < 4:
        raise NapakaSadovnjaka("Parcela je premajhna za zasnovo gozdnega vrta.")
    hs = [H[j * nx + i] / 100 + FL for i in range(nx) for j in range(ny) if _inside(x0 + i, z0 - j, P)]
    hmin, hmax = min(hs), max(hs)
    area = 0.5 * abs(sum(P[k][0] * P[(k + 1) % len(P)][1] - P[(k + 1) % len(P)][0] * P[k][1] for k in range(len(P))))
    A = np.array([[x, z, 1] for x, z in pts])
    c = np.linalg.lstsq(A, np.array(hs), rcond=None)[0]
    slope = math.hypot(c[0], c[1])
    azd = (math.degrees(math.atan2(-c[0], c[1])) + 360) % 360
    t1, t2 = hmin + (hmax - hmin) / 3, hmin + 2 * (hmax - hmin) / 3
    return dict(area=round(area), hmin=round(hmin, 1), hmax=round(hmax, 1), slope=round(slope * 100),
                deg=round(math.degrees(math.atan(slope))), az=round(azd), t1=round(t1), t2=round(t2),
                _t1=t1, _t2=t2, _pts=pts)


def _poti(T: dict, xz, uv, prosto) -> list[list[tuple[float, float]]]:
    """Poti skozi sredino vrta: ena po pobočju navzdol, ena po plastnici; prekinjene, kjer ni prostora."""
    P = T["parcel"]
    c = Polygon(P).representative_point()
    u0, v0 = uv(c.x, c.y)
    d = max(math.hypot(x - c.x, z - c.y) for x, z in P)
    n = int(d) + 1
    poti = []
    for smer in ((0, 1), (1, 0)):
        kos = []
        for k in [*range(-n, n + 1), None]:
            q = None if k is None else xz(u0 + smer[0] * k, v0 + smer[1] * k)
            if q and _inside(*q, P) and _bd(*q, P) >= POT_M / 2 and prosto(*q):
                kos.append(q)
                continue
            if len(kos) >= 5:  # krajši odseki niso pot
                poti.append(kos)
            kos = []
    return poti


def razporedi(T: dict, izbor: Izbor, stats: dict | None = None, nastavitve: NastavitveVrta | None = None) -> dict:
    """Plan zasaditve {stats, plants, guild, swales, paths} v koordinatah scene (kot src/plan.py).

    nastavitve: sloji, gostota, jarki in poti; vrste so takrat že v izboru (nastavitve.uporabi).
    """
    nas = nastavitve or NastavitveVrta()
    brez = set(nas.izklopljeni)
    if len(brez) == len(IME_SLOJA) and not nas.cvetje:
        raise NapakaSadovnjaka("V nastavitvah vrta so izklopljeni vsi sloji. Vklopite vsaj enega.")
    stats = stats or statistika(T)
    G = T["grid"]
    nx, ny, x0, z0, H, FL = G["nx"], G["ny"], G["x0"], G["z0"], G["h"], T["floor"]
    P, Z = T["parcel"], T.get("zone") or []

    def hg(i, j):
        return H[j * nx + i] / 100

    def h(x, z):
        fx, fy = x - x0, z0 - z
        i = min(max(int(math.floor(fx)), 0), nx - 2)
        j = min(max(int(math.floor(fy)), 0), ny - 2)
        tx, ty = fx - i, fy - j
        return hg(i, j) * (1 - tx) * (1 - ty) + hg(i + 1, j) * tx * (1 - ty) + hg(i, j + 1) * (1 - tx) * ty + hg(i + 1, j + 1) * tx * ty

    a = math.radians(T.get("vaz", T.get("az", 0)))
    dv = (math.sin(a), -math.cos(a))
    du = (-dv[1], dv[0])

    def uv(x, z):
        return (x * du[0] + z * du[1], x * dv[0] + z * dv[1])

    def xz(u, v):
        return (u * du[0] + v * dv[0], u * du[1] + v * dv[1])

    okoli = bool(T.get("okoli_hise"))

    def izven_cone(x, z, m=3.0):
        return not Z or (not _inside(x, z, Z) and _bd(x, z, Z) >= m)

    stavbe = [b["p"] for b in T.get("bld", []) if len(b["p"]) >= 3]
    ceste = [(c["w"] / 2 + 1, c["p"]) for c in T.get("roads", [])]

    def prosto(x, z, m=1.5):
        """Zunaj obstoječih stavb in cest."""
        return (not any(_inside(x, z, b) or _bd(x, z, b) < m for b in stavbe)
                and not any(_segd(x, z, a_, b_) < s for s, p in ceste for a_, b_ in zip(p, p[1:])))

    poti = _poti(T, xz, uv, lambda x, z: izven_cone(x, z, 0.5) and prosto(x, z, 1.0)) if nas.poti else []
    ceste += [(POT_M / 2 + 0.6, p) for p in poti]
    hisa = Polygon(Z).representative_point() if len(Z) >= 3 else Polygon(P).representative_point()
    igrisce = None
    if nas.cvetje and nas.igrisce:
        igrisce = cvetje.mesto_igrisca(stats["_pts"], lambda x, z, m: _inside(x, z, P) and _bd(x, z, P) >= m and izven_cone(x, z, m) and prosto(x, z, m),
                                       h, (hisa.x, hisa.y))

    def izven_igrisca(x, z, m):
        return not igrisce or math.hypot(x - igrisce[0], z - igrisce[1]) >= cvetje.IGRISCE_R + m

    def okb(x, z, m):
        return _inside(x, z, P) and _bd(x, z, P) >= m and izven_cone(x, z, max(m, 1.5) if okoli else 3.0) and prosto(x, z) and izven_igrisca(x, z, m)

    t1, t2 = stats["_t1"], stats["_t2"]

    def band(y):
        return 0 if y < t1 else (1 if y < t2 else 2)

    pasovi = izbor.pasovi
    dus = set(izbor.dusikovci)
    plants = []

    def add(k, sp, x, z, why, b=None):
        y = h(x, z)
        plants.append(dict(k=k, sp=sp, p=[round(x, 2), round(y, 2), round(z, 2)], z=round(y + FL, 1), b=b, w=why))

    def redko(tocke):
        """Ob redkejši zasaditvi ostane enakomerno razporejen delež točk sloja; vrste dobijo šele te."""
        return [tocke[i] for i in razredci([q[:2] for q in tocke], nas.zasaditev / 100)]

    pts = stats["_pts"]
    us = [uv(x, z)[0] for x, z in pts]
    vs = [uv(x, z)[1] for x, z in pts]
    canopy = []
    cm = _Mreza(10.5)
    r, v = 0, min(vs) + 4
    while v < max(vs):
        u = min(us) + (5.25 if r % 2 else 0)
        while u < max(us):
            x, z = xz(u, v)
            ok = okb(x, z, 4.0)
            if ok and not cm.blizu(x, z, 10.5):
                canopy.append((x, z, r))
                cm.dodaj(x, z)
            u += 10.5 if ok else 1.0
        v += 10.5
        r += 1
    bi = [0, 0, 0]
    rows: dict[int, list[float]] = {}
    if "canopy" in brez:  # vrstice dreves določajo lego jarkov, prostor pod njimi pa dobijo drugi sloji
        for x, z, rr in canopy:
            rows.setdefault(rr, []).append(h(x, z) + FL)
        canopy, cm = [], _Mreza(10.5)
    for x, z, rr in canopy:
        rows.setdefault(rr, []).append(h(x, z) + FL)
    posajena = [(x, z) for x, z, _ in redko(canopy)]
    for x, z in posajena:
        B = band(h(x, z) + FL)
        s = pasovi[B].visoka[bi[B] % len(pasovi[B].visoka)]
        bi[B] += 1
        add("canopy", s, x, z, pasovi[B].razlog, B)
    cxz = [(c[0], c[1]) for c in canopy]

    cand = [(x0 + i * 0.5, z0 - j * 0.5) for i in range(2 * nx) for j in range(2 * ny)]
    cand = [c for c in cand if _inside(c[0], c[1], P)]

    hedge = _Mreza(3.0)
    for k in range(len(P) if "hedge" not in brez else 0):
        (xa, za), (xb, zb) = P[k], P[(k + 1) % len(P)]
        L = math.hypot(xb - xa, zb - za)
        if L < 1e-6:
            continue
        n = int(L / 2.2)
        nxo, nzo = (zb - za) / L, -(xb - xa) / L
        for s in range(1, n):
            x, z = xa + (xb - xa) * s / n, za + (zb - za) * s / n
            for sg in (1, -1):
                px, pz = x + sg * nxo * 1.2, z + sg * nzo * 1.2
                if _inside(px, pz, P):
                    break
            y = h(px, pz) + FL
            west = (sg * nxo) > 0.5
            if (y > t2 - 3 or west) and izven_cone(px, pz) and prosto(px, pz) and izven_igrisca(px, pz, 1.0) and not cm.blizu(px, pz, 3.5) and not hedge.blizu(px, pz, 2.0):
                hedge.dodaj(px, pz)
    hl = hedge.tocke()
    for i, (x, z) in enumerate(hl):
        add("hedge", izbor.ziva_meja[i % len(izbor.ziva_meja)], x, z,
            "Živa meja na zgornjem in zahodnem robu: zavetje pred vetrom, hrana za ptice in opraševalce.", band(h(x, z) + FL))

    low = _Mreza(6.0)
    li, nizka = [0, 0, 0], []
    for x, z in cand if "low" not in brez else ():
        if okb(x, z, 3.0) and not cm.blizu(x, z, 6.5) and not low.blizu(x, z, 6.0) and not hedge.blizu(x, z, 3.0):
            low.dodaj(x, z)
            nizka.append((x, z))
    for x, z in redko(nizka):
        B = band(h(x, z) + FL)
        s = pasovi[B].nizka[li[B] % len(pasovi[B].nizka)]
        li[B] += 1
        add("low", s, x, z, "Dušikovec: veže dušik iz zraka in gnoji sosednja drevesa." if s in dus
            else "Nizko drevo v vrzeli med krošnjami visokih dreves.", B)

    shr = _Mreza(4.0)
    si, grmi = [0, 0], []
    for x, z in cand if "shrub" not in brez else ():
        if okb(x, z, 1.6) and not cm.blizu(x, z, 4.6) and not low.blizu(x, z, 3.2) and not shr.blizu(x, z, 2.6) and not hedge.blizu(x, z, 2.4):
            shr.dodaj(x, z)
            grmi.append((x, z))
    for x, z in redko(grmi):
        senca = cm.blizu(x, z, 4.9) or any(math.hypot(x - q[0], z - q[1]) < 6.5 and z < q[1] for q in cxz)
        if senca:
            L = izbor.grmovnice_senca
            s, why = L[si[0] % len(L)], "Polsenca ob drevesu ali severno od njega."
            si[0] += 1
        else:
            L = izbor.grmovnice_sonce
            s, why = L[si[1] % len(L)], "Sončna vrzel med drevesi."
            si[1] += 1
        add("shrub", s, x, z, why, band(h(x, z) + FL))

    def ms(L):
        segs = []
        for j in range(ny - 1):
            for i in range(nx - 1):
                vv = [hg(i, j) + FL, hg(i + 1, j) + FL, hg(i + 1, j + 1) + FL, hg(i, j + 1) + FL]
                Q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
                pp = []
                for e in range(4):
                    p, q = vv[e], vv[(e + 1) % 4]
                    if (p < L) != (q < L):
                        t = (L - p) / (q - p)
                        gi = Q[e][0] + (Q[(e + 1) % 4][0] - Q[e][0]) * t
                        gj = Q[e][1] + (Q[(e + 1) % 4][1] - Q[e][1]) * t
                        pp.append((x0 + gi, z0 - gj))
                if len(pp) >= 2:
                    segs.append((pp[0], pp[1]))
        return segs

    sw = []
    if stats["slope"] >= 15 and nas.jarki:
        for _, ys in sorted(rows.items()):
            L = sum(ys) / len(ys) + 1.2
            segs = []
            for a_, b_ in ms(L):
                mx, mz = (a_[0] + b_[0]) / 2, (a_[1] + b_[1]) / 2
                if _inside(mx, mz, P) and _bd(mx, mz, P) > 1.2 and izven_cone(mx, mz) and prosto(mx, mz) and not cm.blizu(mx, mz, 1.5):
                    yy = round(L - FL + 0.05, 2)
                    segs.append([[round(a_[0], 2), yy, round(a_[1], 2)], [round(b_[0], 2), yy, round(b_[1], 2)]])
            if segs:
                sw.append(dict(L=round(L, 1), s=segs))

    herbs = _Mreza(2.0)
    W, D_ = izbor.zacimbe_vlazne, izbor.zacimbe_suhe
    vlazne, suhe = [], []
    for s_ in sw if "herb" not in brez else ():
        for k, (A_, B_) in enumerate(s_["s"]):
            if k % 6:
                continue
            mx, mz = (A_[0] + B_[0]) / 2, (A_[2] + B_[2]) / 2
            px, pz = mx - dv[0] * 1.2, mz - dv[1] * 1.2
            if okb(px, pz, 1.0) and not herbs.blizu(px, pz, 1.5) and not shr.blizu(px, pz, 1.0):
                herbs.dodaj(px, pz)
                vlazne.append((px, pz))
    for i, (x, z) in enumerate(redko(vlazne)):
        add("herb", W[i % len(W)], x, z, "Vlažna gredica tik nad jarkom, kjer se zadržuje voda.", band(h(x, z) + FL))
    for i in range(0, 2 * nx, 3) if "herb" not in brez else ():
        for j in range(0, 2 * ny, 3):
            x, z = x0 + i * 0.5 + 0.3, z0 - j * 0.5
            if (i // 3 + j // 3) % 2:
                continue
            if (okb(x, z, 1.0) and not cm.blizu(x, z, 4.2) and not low.blizu(x, z, 2.4) and not shr.blizu(x, z, 1.4)
                    and not hedge.blizu(x, z, 1.6) and not herbs.blizu(x, z, 1.6)):
                herbs.dodaj(x, z)
                suhe.append((x, z))
    for i, (x, z) in enumerate(redko(suhe)):
        add("herb", D_[i % len(D_)], x, z, "Suha sončna vrzel: sredozemske in druge suholjubne začimbnice.", band(h(x, z) + FL))

    guild = []
    for x, z in posajena:
        for k in range(4):
            an = k * math.pi / 2 + 0.4
            guild.append(["Gabez", x + 1.8 * math.cos(an), z + 1.8 * math.sin(an)])
        for k in range(10):
            an = k * 2 * math.pi / 10
            guild.append(["Narcise" if k % 2 else "Česen", x + 3.8 * math.cos(an), z + 3.8 * math.sin(an)])
        for k, nm in enumerate(["Bela detelja", "Rman", "Boraga"]):
            an = math.pi / 2 + (k - 1) * 0.6
            guild.append([nm, x + 2.8 * math.cos(an), z + 2.8 * math.sin(an)])
    gd = [[g[0], round(g[1], 2), round(h(g[1], g[2]), 2), round(g[2], 2)] for g in guild
          if _inside(g[1], g[2], P) and _bd(g[1], g[2], P) > 0.6 and prosto(g[1], g[2], 0.5)]

    zeleno = None
    if nas.cvetje:
        stoji = _Mreza(2.0)
        for g in gd:
            stoji.dodaj(g[1], g[3])
        ODMIK = {"canopy": 0.7, "low": 0.7, "shrub": 0.95, "hedge": 1.0, "herb": 0.75}
        SENCA = {"canopy": 4.2, "low": 2.4, "hedge": 1.6}
        po_sloju = {k: _Mreza(3.0) for k in ODMIK}
        for p in plants:
            po_sloju[p["k"]].dodaj(p["p"][0], p["p"][2])
        trata = not okoli or nas.trata and not nas.pas  # ob pasu rož se vrt okoli hiše začne takoj za njim
        od_hise = cvetje.TRATA_M if trata else 1.0

        def za_cvetje(x, z):
            return (_inside(x, z, P) and _bd(x, z, P) >= 0.5 and izven_cone(x, z, od_hise) and prosto(x, z, 1.0) and izven_igrisca(x, z, 0.4)
                    and not stoji.blizu(x, z, 0.5) and not any(po_sloju[k].blizu(x, z, m) for k, m in ODMIK.items()))

        def v_senci(x, z):
            return any(po_sloju[k].blizu(x, z, m) for k, m in SENCA.items())

        krpe, razmik, zeleno = cvetje.zasadi((min(q[0] for q in P), max(q[0] for q in P), min(q[1] for q in P), max(q[1] for q in P)),
                                             za_cvetje, v_senci, cvetje.vrste(nas), (hisa.x, hisa.y), nas.zasaditev / 100)
        for k, sp, x, z in krpe:
            y = h(x, z)
            # nagib tal: pokrovne rastline ležijo na pobočju
            plants.append(dict(k=k, sp=sp, p=[round(x, 2), round(y, 2), round(z, 2)], n=[round(h(x + 0.5, z) - h(x - 0.5, z), 2), round(h(x, z + 0.5) - h(x, z - 0.5), 2)],
                               r=round(razmik * 0.62, 2)))
        zeleno |= {"poti": bool(poti), "trata": trata, "igrisce": bool(igrisce), "igrisce_brez_mesta": nas.igrisce and not igrisce}

    if not plants:
        raise NapakaSadovnjaka("Na parceli ob objektu ni prostora za gozdni vrt, zato vrt ni bil zasnovan.")
    # skrite rastline izpustimo šele iz končnega razporeda, da ostane vse drugo, kakor ga je uporabnik videl v 3D
    skrito = set(nas.skrito)
    plants = [p for p in plants if f"{p['k']}/{p['sp']}" not in skrito]
    gd = [g for g in gd if f"guild/{g[0]}" not in skrito]
    if not plants:
        raise NapakaSadovnjaka("Na plošči »Vrt« so skrite vse rastline. Prikažite vsaj eno vrsto.")
    C = Counter((p["k"], p["sp"]) for p in plants)
    st = {k: v for k, v in stats.items() if not k.startswith("_")}
    st |= dict(guild=len(gd), swales=len(sw),
               count={k: sum(v for (kk, _), v in C.items() if kk == k) for k in ["canopy", "low", "shrub", "hedge", "herb", *(cvetje.SLOJI if zeleno else ())]})
    return dict(stats=st, plants=plants, guild=gd, swales=sw, obmocje=P, **({"skrito": sorted(skrito)} if skrito else {}), **({"okoli_hise": True} if okoli else {}),
                **({"cvetje": zeleno} if zeleno else {}),
                # pas rož ob hiši razporedi js/vrt-v-prizoru.js; meje: parcele, na katerih sme stati
                pas={"m": cvetje.PAS_M, "brez": sorted(set(nas.cvetje_brez)), "meje": [P, *([Z] if T.get("vrt") else [])]} if nas.pas else None,
                **({"igrisce": {"p": [round(igrisce[0], 2), round(h(*igrisce), 2), round(igrisce[1], 2)], "r": cvetje.IGRISCE_R}} if igrisce else {}),
                **({"paths": [{"w": POT_M, "p": [[round(x, 2), round(h(x, z), 2), round(z, 2)] for x, z in p]} for p in poti]} if poti else {}))


# ---------------------------------------------------------------- stran

def predloga() -> str:
    return (MAPA / "predloga.html").read_text(encoding="utf-8")


def stran(T: dict, plan: dict, izbor: Izbor) -> str:
    st = plan["stats"]
    D = dict(ko=T.get("ko"), st=T.get("st"), bld=T.get("bld", []), roads=T.get("roads", []), grid=T["grid"],
             parcel=T["parcel"], zone=T.get("zone") or [], floor=T["floor"], az=T.get("az", 0), vaz=T.get("vaz", T.get("az", 0)),
             hmin=st["hmin"], hmax=st["hmax"], plan=plan,
             izbor={"povzetek": izbor.povzetek, "opombe": izbor.opombe})
    s = predloga()
    if s.count(MESTO) != 1:
        raise NapakaSadovnjaka("Predloga strani je poškodovana.")
    # </script> v podatkih bi zaprl skripto
    podatki = json.dumps(D, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
    return s.replace(MESTO, podatki, 1)

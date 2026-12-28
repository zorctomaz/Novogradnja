"""Rože, trave in pokrovne rastline med drevjem, da košnja ni potrebna (dodatek h gozdnemu vrtu, brez Claude).

Pravila po načelih permakulture (viri in razlaga: docs/vrt-brez-kosnje.md):
- osnova (≈ 70 %) so pokrovne rastline in trave, ki sklenejo tla namesto trate, ≈ 30 % so cvetoče trajnice in čebulice;
- vrste po svetlobi: polsenca pod krošnjami in ob živi meji, sonce v vrzelih;
- ista vrsta stoji v skupinah (»pasovih«), ker se tako lažje zaraste, opraševalci pa jo lažje najdejo;
- kosi se le na izbranih mestih: poti, trata ob hiši in po želji igrišče.
"""

from __future__ import annotations

import math
from typing import Callable

from .nastavitve import KATALOG, NAJVEC_VRST, NastavitveVrta

SLOJI = ("flower", "grass", "cover")
# (sloj, svetloba) -> polje v ceniku in privzete vrste; stranka jih na plošči »Vrt« lahko izključi (cvetje_brez)
POLJA = {
    ("flower", "sonce"): "roze_sonce", ("flower", "senca"): "roze_senca",
    ("grass", "sonce"): "trave_sonce", ("grass", "senca"): "trave_senca",
    ("cover", "sonce"): "pokrovne_sonce", ("cover", "senca"): "pokrovne_senca",
}
RAZMIK_M, NAJVECJI_RAZMIK_M = 1.05, 1.5
REDKEJE = 0.75  # pri najredkejši zasaditvi se razmik poveča največ za ta delež
NAJVEC = 1400  # več rastlin bi 3D pogled na telefonu preveč upočasnilo
TRATA_M = 3.0  # košen pas ob hiši
PAS_M = 3.0  # širina pasu rož ob hiši
IGRISCE_R = 4.0  # polmer košenega igrišča (≈ 50 m²)
SKUPINA_M = 3.2
KONEC_ZIME = "konec februarja"


def _h(i: int, j: int, s: int = 0) -> float:
    """Ponovljivo »naključno« število 0–1 za celico: ista parcela dobi vedno enako zasaditev."""
    v = math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453
    return v - math.floor(v)


def vrste(n: NastavitveVrta) -> dict[tuple[str, str], list[str]]:
    """Vrste po sloju in svetlobi: vse iz cenika brez odstranjenih. Prazen seznam: mesta dobi drug sloj."""
    proc = set(n.cvetje_brez)
    return {k: [v for v, p in KATALOG.items() if p == polje and v not in proc][:NAJVEC_VRST] for k, polje in POLJA.items()}


def mesto_igrisca(kandidati: list[tuple[float, float]], prosto: Callable[[float, float, float], bool],
                  h: Callable[[float, float], float], blizu: tuple[float, float]) -> tuple[float, float] | None:
    """Čim bolj ravno mesto za igrišče, pri enakem naklonu bližje hiši."""
    naj, izbor = 1e9, None
    for x, z in kandidati:
        if not prosto(x, z, IGRISCE_R + 0.5):
            continue
        v = [h(x + IGRISCE_R * math.cos(a), z + IGRISCE_R * math.sin(a)) for a in (0, math.pi / 2, math.pi, 1.5 * math.pi)]
        ocena = (max(v) - min(v)) * 10 + math.hypot(x - blizu[0], z - blizu[1]) * 0.3
        if ocena < naj:
            naj, izbor = ocena, (x, z)
    return izbor


def zasadi(meje: tuple[float, float, float, float], prosto: Callable[[float, float], bool], senca: Callable[[float, float], bool],
           izbor: dict[tuple[str, str], list[str]], blizu: tuple[float, float], gostota: float = 1.0) -> tuple[list[tuple[str, str, float, float]], float, dict]:
    """Rastline (sloj, vrsta, x, z), razmik in površini {m2, travnik_m2}.

    gostota (0–1): redkejša zasaditev ima večji razmik in večje krpe, zato je rastlin manj, tla pa se vseeno zarastejo.
    Na veliki parceli se razmik poveča, če še to ni dovolj, se zasadi del, ki je najbližje hiši; ostalo ostane travnik.
    """
    def mreza(d: float) -> list[tuple[float, float]]:
        x0, x1, z0, z1 = meje
        t = []
        for j in range(int((z1 - z0) / (d * 0.866)) + 1):
            for i in range(int((x1 - x0) / d) + 2):
                x = x0 + (i - (0.5 if j % 2 else 0)) * d + (_h(i, j, 1) - 0.5) * d * 0.35
                z = z0 + j * d * 0.866 + (_h(i, j, 2) - 0.5) * d * 0.35
                if prosto(x, z):
                    t.append((x, z))
        return t

    d = RAZMIK_M * (1 + (1 - gostota) * REDKEJE)
    tocke = mreza(d)
    if len(tocke) > NAJVEC:
        d = min(max(d, NAJVECJI_RAZMIK_M), d * math.sqrt(len(tocke) / NAJVEC) * 1.01)
        tocke = mreza(d)
    vseh = len(tocke)
    if vseh > NAJVEC:
        tocke = sorted(tocke, key=lambda q: math.hypot(q[0] - blizu[0], q[1] - blizu[1]))[:NAJVEC]

    zadnja: dict[tuple[str, str], int] = {}
    skupine: dict[tuple, str] = {}

    def vrsta(k: str, svetloba: str, skupina: tuple[int, int]) -> str | None:
        seznam = izbor.get((k, svetloba)) or izbor.get((k, "sonce" if svetloba == "senca" else "senca"))
        if not seznam:
            return None
        kljuc = (k, svetloba, skupina)
        if kljuc not in skupine:  # skupine dobijo vrste po vrsti, da pridejo na vrsto vse tudi na majhni parceli
            zadnja[k, svetloba] = i = zadnja.get((k, svetloba), -1) + 1
            skupine[kljuc] = seznam[i % len(seznam)]
        return skupine[kljuc]

    rastline = []
    for x, z in tocke:
        a, b = math.floor(x / SKUPINA_M), math.floor(z / SKUPINA_M)
        skupina = min(((i, j) for i in range(a - 1, a + 2) for j in range(b - 1, b + 2)),
                      key=lambda c: math.hypot((c[0] + _h(*c, 3)) * SKUPINA_M - x, (c[1] + _h(*c, 4)) * SKUPINA_M - z))
        u = _h(round(x * 50), round(z * 50), 5)
        red = ("flower", "cover", "grass") if u < 0.3 else ("grass", "cover", "flower") if u < 0.5 else ("cover", "grass", "flower")
        s = "senca" if senca(x, z) else "sonce"
        for k in red:  # kadar je sloj brez vrst, mesto dobi naslednji
            sp = vrsta(k, s, skupina)
            if sp:
                rastline.append((k, sp, x, z))
                break
    m2 = d * d * 0.866
    return rastline, d, {"m2": round(len(rastline) * m2), "travnik_m2": round((vseh - len(tocke)) * m2)}


def opomba_pasu() -> str:
    return (f"Pas ob hiši: {PAS_M:.0f} m rož in nizkih rastlin, v katerem vsak mesec prevladuje druga cvetoča vrsta. Prost ostane dostop do vrat. "
            f"Suha stebla porežite {KONEC_ZIME}.")


def opomba(p: dict) -> str:
    """Kratko navodilo za stranko o vzdrževanju."""
    kos = [*(["poti"] if p["poti"] else []), *(["trato ob hiši"] if p["trata"] else []), *(["igrišče"] if p["igrisce"] else [])]
    s = (f"Vrt brez košnje: rože, trave in pokrovne rastline na približno {p['m2']} m². Kosite le {' in '.join([', '.join(kos[:-1]), kos[-1]]) if len(kos) > 1 else kos[0]}. " if kos
         else f"Vrt brez košnje: rože, trave in pokrovne rastline na približno {p['m2']} m². ")
    s += f"Suha stebla porežite enkrat na leto, {KONEC_ZIME}. Prvi dve leti plevite in zalivajte, potem se tla sklenejo."
    if p["travnik_m2"]:
        s += f" Oddaljenih {p['travnik_m2']} m² ostane cvetoč travnik, ki ga kosite enkrat do dvakrat na leto in seno odstranite."
    if p.get("igrisce_brez_mesta"):
        s += " Za igrišče ni bilo mesta."
    return s

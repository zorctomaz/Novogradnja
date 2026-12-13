"""Podatki o parceli iz PIS in GURS: meja, občina, namenska raba po delih, EUP, OPPN, akt.

Viri (javni, brez ključa; ipi.eprostor.gov.si zahteva brskalniški User-Agent):
  - meja parcele: pis-common-api select2 (poligon v D96/TM, EPSG:3794)
  - namenska raba in EUP: WFS SI.MNVP.PA:NRP_OPN (en poligon = ena raba v eni EUP, z ID akta)
  - občina: WFS SI.GURS.RPE:OBCINE
"""

from __future__ import annotations

from dataclasses import asdict, dataclass, field

import httpx
from shapely.geometry import shape
from shapely.validation import make_valid

UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36"}
PIS = "https://pis.eprostor.gov.si/pis-common-api/featurelists/select2"
WFS_PA = "https://ipi.eprostor.gov.si/wfs-si-mnvp-pa/ows"
WFS_RPE = "https://ipi.eprostor.gov.si/wfs-si-gurs-rpe/ows"

# delov rabe, manjših od tega, ne štejemo (drobci ob meji zaradi nenatančnih poligonov)
NAJMANJSI_DEL_M2 = 2.0


class NapakaPIS(Exception):
    pass


@dataclass
class DelRabe:
    eup: str
    peup: str
    raba: str          # osnovna oznaka, npr. A, K2, SSe
    raba_podrobna: str  # oznaka + dodatna (NRP_DOZN), npr. Av
    opis: str
    povrsina_m2: float
    oppn: bool
    # prostorski izvedbeni pogoji iz grafičnega dela, če jih občina vodi v PIS (FZ, FI, višine)
    pip_graficni: dict = field(default_factory=dict)


@dataclass
class Akt:
    id_pa: int
    naziv: str
    vrsta_postopka: str
    datum_objave: str
    datum_veljavnosti: str


@dataclass
class Parcela:
    ko: int
    st: str
    povrsina_m2: float
    obcina_sifra: int
    obcina: str
    deli: list[DelRabe]
    akti: list[Akt]
    meja: dict  # GeoJSON poligon v EPSG:3794

    def v_slovar(self) -> dict:
        return asdict(self)

    @property
    def eup(self) -> list[str]:
        return sorted({d.eup for d in self.deli if d.eup})


def _str(v) -> str:
    return (str(v).strip() if v is not None else "")


def _wfs(http: httpx.Client, url: str, tip: str, bbox: tuple[float, float, float, float], **dodatno) -> list[dict]:
    p = {
        "service": "WFS", "version": "2.0.0", "request": "GetFeature", "typeNames": tip,
        "outputFormat": "application/json", "srsName": "EPSG:3794",
        "bbox": ",".join(f"{x:.2f}" for x in bbox) + ",EPSG:3794", "count": "500",
    } | dodatno
    r = http.get(url, params=p, headers=UA, timeout=30)
    if r.status_code != 200 or not r.headers.get("content-type", "").startswith("application/json"):
        raise NapakaPIS(f"WFS {tip}: {r.status_code} {r.text[:200]}")
    return r.json().get("features", [])


def ko_sifra(http: httpx.Client, ko: str | int) -> int:
    """'1432', '1432 Korita' ali 'Korita' -> 1432. Dvoumno ime je napaka (ista imena k. o. v več občinah)."""
    s = _str(ko)
    if s.split(" ")[0].isdigit():
        return int(s.split(" ")[0])
    r = http.get(f"{PIS}/municipalities", params={"term": s}, headers=UA, timeout=20)
    r.raise_for_status()
    zad = r.json().get("results", [])
    tocni = [z for z in zad if _str(z.get("text")).split(" ", 1)[-1].lower() == s.lower()]
    izbor = tocni or zad
    if len(izbor) != 1:
        imena = ", ".join(_str(z.get("text")) for z in zad[:8]) or "ni zadetkov"
        raise NapakaPIS(f"Katastrska občina »{s}« ni enolična ({imena}). Vpišite šifro k. o.")
    return int(izbor[0]["id"])


def meja_parcele(http: httpx.Client, ko: int, st: str) -> dict:
    r = http.get(f"{PIS}/municipalities/{ko}/parcel", params={"term": st}, headers=UA, timeout=20)
    r.raise_for_status()
    for z in r.json().get("results", []):
        if _str(z.get("id")) == _str(st) or _str(z.get("text")) == _str(st):
            return z["geometry"]
    raise NapakaPIS(f"Parcele {st} v k. o. {ko} ni v katastru.")


def _pip(p: dict) -> dict:
    """Grafični PIP iz NRP_OPN (večina občin jih ne vodi; prazne vrednosti izpustimo)."""
    imena = {"FZ_MAX": "fz_max", "FZ_MIN": "fz_min", "FI_MAX": "fi_max", "FI_MIN": "fi_min",
             "FZP_MIN": "fzp_min", "VS": "visina_slemena", "VK": "visina_kapi", "VF": "visina_fasade",
             "E": "etaznost", "STR": "streha", "GP_MIN": "gradbena_parcela_min", "GP_MAX": "gradbena_parcela_max"}
    out = {}
    for k, ime in imena.items():
        v = _str(p.get(k))
        # FZ_MAX=0 in FZP_MIN=0 sta v PIS privzeti vrednosti, ki pomenita »ni določeno«
        if v and v not in ("0", "0.0"):
            out[ime] = v
    return out


def podatki_parcele(http: httpx.Client, ko: str | int, st: str) -> Parcela:
    sifra = ko_sifra(http, ko)
    meja = meja_parcele(http, sifra, st)
    pol = make_valid(shape(meja))
    bbox = pol.bounds

    deli: dict[tuple, DelRabe] = {}
    akti: dict[int, Akt] = {}
    for f in _wfs(http, WFS_PA, "SI.MNVP.PA:NRP_OPN", bbox):
        p = f["properties"]
        presek = pol.intersection(make_valid(shape(f["geometry"]))).area
        if presek < NAJMANJSI_DEL_M2:
            continue
        raba, dozn = _str(p.get("NRP_OZN")), _str(p.get("NRP_DOZN"))
        kljuc = (_str(p.get("EUP_OZN")), _str(p.get("PEUP_OZN")), raba, dozn)
        if kljuc in deli:
            deli[kljuc].povrsina_m2 += presek
        else:
            deli[kljuc] = DelRabe(
                eup=kljuc[0], peup=kljuc[1], raba=raba, raba_podrobna=raba + dozn,
                opis=_str(p.get("NRP_OPIS")), povrsina_m2=presek, oppn=_str(p.get("OPPN_P")).upper() == "DA",
                pip_graficni=_pip(p),
            )
        if p.get("ID_PA"):
            akti[int(p["ID_PA"])] = Akt(
                id_pa=int(p["ID_PA"]), naziv=_str(p.get("NAZIV_PA")), vrsta_postopka=_str(p.get("VRSTAPO_OP")),
                datum_objave=_str(p.get("DATUM_OBJ"))[:10], datum_veljavnosti=_str(p.get("DATUM_VEL"))[:10],
            )
    if not deli:
        raise NapakaPIS("Za parcelo v PIS ni podatkov o namenski rabi (OPN). Morda občina še nima OPN v PIS.")

    c = pol.representative_point()
    ob = _wfs(http, WFS_RPE, "SI.GURS.RPE:OBCINE", (c.x - 0.5, c.y - 0.5, c.x + 0.5, c.y + 0.5))
    if not ob:
        raise NapakaPIS("Občine za parcelo ni bilo mogoče določiti.")
    op = ob[0]["properties"]

    for d in deli.values():
        d.povrsina_m2 = round(d.povrsina_m2, 1)
    return Parcela(
        ko=sifra, st=_str(st), povrsina_m2=round(pol.area, 1),
        obcina_sifra=int(op.get("SIFRA") or op.get("EID_OBCINA") or 0), obcina=_str(op.get("NAZIV")).title(),
        deli=sorted(deli.values(), key=lambda d: -d.povrsina_m2),
        akti=sorted(akti.values(), key=lambda a: a.datum_veljavnosti),
        meja=meja,
    )


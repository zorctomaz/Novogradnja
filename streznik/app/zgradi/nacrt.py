"""Načrt objekta in preverba njegove logike PRED izdelavo 3D modela.

Claude najprej napiše le načrt (etaže, prostori, vrata, okna, stopnice, streha, zunanje površine) s številkami. Koda preveri, ali
bi objekt v resnici deloval, napake vrne v popravek, 3D stran pa se piše šele po preverjenem načrtu. Načrt ostane v strani
(<script id="nacrt">), zato se enako preveri tudi vsak poznejši popravek, še preden se odda.
"""

from __future__ import annotations

import json
import logging
import math
import re
from typing import Annotated, Literal

from pydantic import BaseModel, Field, ValidationError
from shapely import union_all
from shapely.geometry import MultiPoint, Point, Polygon, box

from .dostop import GARAZA, Dostop

log = logging.getLogger(__name__)
POSKUSOV = 3          # prvi načrt in največ dva popravka
ZUNAJ = "zunaj"
STENA = 0.35          # toliko sme biti točka vrat ali okna oddaljena od roba prostora (debelina stene)
NAJVEC_PREVIS = 2.4   # enako kot lokalno/preverba.js
NAJVEC_VKOP = 3.0     # dve stopnji škarpe po 1,5 m
KLET = re.compile(r"klet|vkopan|podzemn", re.I)

Tip = Literal["dnevna", "kuhinja", "jedilnica", "spalnica", "soba", "kabinet", "kopalnica", "wc", "hodnik", "stopnisce", "garderoba",
              "shramba", "tehnika", "garaza", "klet", "delovni", "odprto", "drugo"]
# seznami in ne terke: shema terke (prefixItems) v strukturiranih odgovorih API ni podprta
Pravokotnik = Annotated[list[float], Field(min_length=4, max_length=4)]
Tocka = Annotated[list[float], Field(min_length=2, max_length=2)]


class Prostor(BaseModel):
    ime: str = Field(max_length=60, description="Ime, enolično v etaži; isto ime dobi prostor v 3D modelu. Garaža ima ime »Garaža«.")
    tip: Tip = Field(description="odprto = odprtina v tleh ali galerija nad nižjim prostorom, brez tal")
    p: Pravokotnik = Field(description="[x0, z0, x1, z1] do osi sten; sosednja prostora imata skupen rob")


class Etaza(BaseModel):
    ime: str = Field(max_length=40)
    tla: float = Field(description="Kota tal v m glede na tla pritličja (pritličje = 0).")
    visina: float = Field(description="Svetla višina v m; v mansardi pod slemenom.")
    vkopana: bool = Field(description="Klet ali etaža, ki je namerno v zemlji.")
    obris: list[Pravokotnik] = Field(min_length=1, description="Zunanji obris kot eden ali več pravokotnikov, ki se stikajo.")
    prostori: list[Prostor] = Field(min_length=1)


class Vrata(BaseModel):
    etaza: int = Field(description="Indeks etaže v seznamu etaze.")
    med: list[str] = Field(min_length=2, max_length=2, description="Imeni prostorov na obeh straneh; »zunaj« za zunanjo stran.")
    x: float
    z: float
    sirina: float
    vrsta: Literal["vhod", "notranja", "prehod", "steklena", "garazna"] = Field(
        description="prehod = odprtina brez krila; steklena = na teraso ali balkon")


class Okno(BaseModel):
    etaza: int
    prostor: str
    x: float
    z: float
    sirina: float
    vrsta: Literal["stensko", "stresno", "frcada"]


class Stopnice(BaseModel):
    iz: int = Field(description="Indeks spodnje etaže.")
    v: int = Field(description="Indeks zgornje etaže.")
    p: Pravokotnik = Field(description="Tloris stopnic; v zgornji etaži je tu odprtina.")
    oblika: Literal["ravne", "l", "dvoramne", "zavite"]
    stopnic: int = Field(description="Število višin.")
    spodaj: Tocka = Field(description="Točka v spodnjem prostoru, 0,5 m pred prvo stopnico.")
    zgoraj: Tocka = Field(description="Točka v zgornjem prostoru, 0,5 m za zadnjo stopnico.")


class Zunanja(BaseModel):
    ime: str = Field(max_length=60)
    vrsta: Literal["terasa", "balkon", "podest", "loza"]
    p: Pravokotnik
    tla: float = Field(description="Kota tal v m glede na tla pritličja.")


class Streha(BaseModel):
    oblika: str = Field(max_length=60)
    naklon: float
    kap: float = Field(description="Kota kapi glede na tla pritličja.")
    sleme: float = Field(description="Kota najvišje točke glede na tla pritličja.")


class Nacrt(BaseModel):
    lega: int | None = Field(description="Indeks izbrane lege v seznamu »Možne lege« (prva je 0); null, če seznama ni.")
    pritlicje_m_nm: float = Field(description="Nadmorska višina tal pritličja.")
    etaze: list[Etaza] = Field(min_length=1, max_length=6, description="Od najnižje do najvišje.")
    vrata: list[Vrata]
    okna: list[Okno]
    stopnice: list[Stopnice]
    podpore: list[Tocka] = Field(description="Nosilni stebri [x, z] zunaj obrisa spodnje etaže.")
    zunanje: list[Zunanja]
    streha: Streha
    dostop_po_stranki: bool = Field(description="true le, če stranka v željah sama opiše dostop z avtom, ki ga podatki ne poznajo.")
    razlog_vkopa: str = Field(max_length=300, description="Želja stranke ali člen OPN, ki zahteva vkopano etažo; sicer prazno.")
    zasnova: str = Field(max_length=600, description="Glavna poteza objekta, materiali in izbrana smer zasnove, ena do tri povedi.")


NAVODILA = """Si arhitekt storitve »Zgradimo«. Preden se izdela 3D model, napišeš NAČRT objekta s številkami. Načrt preveri koda, 3D model pa ga
nato prepiše natanko tako, kot je. Objekt mora biti logičen in uporaben, kot bi ga zgradili v resnici.

Vrstni red odločanja: pogoji OPN, želje in slika primera stranke, nato smer zasnove iz sporočila. Prostorov, ki jih stranka ni
želela in jih raba ne potrebuje, ne dodajaj. Lego izberi iz seznama »Možne lege«: smer po željah stranke, najmanjši zadosten ovoj, prednost
ima lega z »dovoz« (obvezno, če stranka želi garažo) in lega s praznim `odstraniti_stavbe`.

Koordinate: metri v lokalnih oseh izbrane lege, središče ovoja je (0, 0), x vzdolž `lokalna_x_m`, z vzdolž `lokalna_z_m`, +z gleda v dolino.
Obrisi etaž in balkoni ostanejo v ovoju, terase smejo čezenj, a v zone. Kote so glede na tla pritličja (0).

Kaj mora veljati:
- Prostori zapolnijo obris etaže, se ne prekrivajo in imajo uporabne mere (spalnica vsaj 2,4 m široka in 8 m², kopalnica 1,5 m in 3 m²,
  WC 0,8 m, hodnik 0,9 m, dnevna 3 m, svetla višina bivalnih prostorov vsaj 2,4 m, v mansardi pod slemenom).
- Od glavnega vhoda je po vratih in stopnicah dosegljiv vsak prostor, ne da bi šel skozi spalnico, kopalnico, WC, shrambo ali garažo.
  Kopalnica in garderoba smeta biti dostopni iz spalnice, vsaj ena kopalnica ali WC pa tudi iz skupnih prostorov.
- Vrata ležijo na skupni steni obeh prostorov (zunanja na zunanji steni), stena je širša od vrat. Glavni vhod vodi v predprostor, hodnik ali dnevni del.
- Vsak bivalni prostor (dnevna, spalnica, soba, kabinet) ima okno ali steklena vrata na ZUNANJI steni; kuhinja in jedilnica lahko svetlobo dobita skozi prehod.
- Stopnice povezujejo vse etaže, stopnica je visoka 15 do 20 cm in globoka vsaj 23 cm, širina rame vsaj 0,8 m, začnejo in končajo se na prostih tleh.
- Zgornja etaža stoji na spodnji: brez stebrov (`podpore`) sega čeznjo največ 2 m.
- Zunanja vrata vodijo na teren, teraso, balkon ali podest v isti višini. V nadstropju je pred njimi balkon, loža ali terasa iz seznama `zunanje`.
- Hiša ni vkopana: klet ali vkopana etaža le na izrecno željo stranke ali po OPN (`razlog_vkopa`). Pritličje postavi blizu terena; padec reši s platojem
  in škarpo do 1,5 m, zamikom etaž ali dvignjenim dolinskim delom.
- Garaža le, če »Dostop z avtom« pravi `garaza_dovoljena: true`, na navedeni strani, s tlemi v višini zadnje točke `os`, vsaj 3,0 × 5,5 m, vrata vsaj 2,5 m,
  njihovo središče v `vrata_vzdolz_strani_m`. Vrata so na robu ovoja, od koder pride dovoz. Ločena garaža (`locena_garaza`) ni del tega načrta.
- Naklon strehe, kap, sleme in višina najvišje etaže se računsko ujemajo; naklon, višina in površina ustrezajo OPN.
- Hiša ima kuhinjo, dnevni prostor, spalnico in kopalnico."""

ZA_STRAN = """## Preverjen načrt objekta (obvezen)
Koda je preverila, da je ta načrt logičen. 3D model ga prevzame natanko: lega, obrisi etaž, kote, prostori z istimi imeni, vrata, okna, stopnice, stebri,
zunanje površine in streha. Koordinate so v lokalnih oseh lege, `p` je [x0, z0, x1, z1] do osi sten. Dodaš izgled, opremo, okolico in vse drugo iz navodil,
razporeda pa ne spreminjaj in novih prostorov ne dodajaj. Načrta v stran ne vpisuj, to naredi koda.
"""

ZA_POPRAVEK = """

Stran ima v `<script type="application/json" id="nacrt">` načrt objekta, vsak element v svoji vrstici (mere v lokalnih oseh objekta, kote glede na tla
pritličja, `p` = [x0, z0, x1, z1]). Če sprememba zadeva lego, etaže, prostore, vrata, okna, stopnice, stebre, terase ali streho, z zamenjavami popravi tudi načrt, da se
ujema z modelom. Koda ga preveri pred oddajo: vsak prostor mora biti dosegljiv od vhoda brez poti skozi spalnico ali kopalnico, vrata in okna ležijo
na pravih stenah, bivalni prostori imajo okno, stopnice povezujejo etaže, zgornja etaža ne visi, zunanja vrata ne vodijo v prazno."""


# ---------------------------------------------------------------- preverba

BIVALNI = {"dnevna", "spalnica", "soba", "kabinet"}
# (najmanjša širina, najmanjša površina)
MERE = {"dnevna": (2.8, 10), "kuhinja": (1.6, 4), "jedilnica": (2.0, 5), "spalnica": (2.3, 7.5), "soba": (2.2, 6.5), "kabinet": (1.8, 4),
        "kopalnica": (1.4, 2.6), "wc": (0.8, 1.0), "hodnik": (0.9, 1.0), "garaza": (3.0, 16)}
SKOZI = {"dnevna", "kuhinja", "jedilnica", "kabinet", "hodnik", "stopnisce", "klet", "delovni", "drugo"}
# prostori, skozi katere se sme priti le do naštetih
LE_DO = {"spalnica": {"kopalnica", "wc", "garderoba"}, "soba": {"kopalnica", "wc", "garderoba"}, "garderoba": {"kopalnica", "wc"},
         "garaza": {"shramba", "tehnika"}, "shramba": {"shramba", "tehnika"}, "tehnika": {"shramba", "tehnika"}}


def f(x: float) -> str:
    return f"{x:.1f}".replace(".", ",")


def _p(q) -> Polygon:
    return box(min(q[0], q[2]), min(q[1], q[3]), max(q[0], q[2]), max(q[1], q[3]))


def _mere(q) -> tuple[float, float]:
    return tuple(sorted((abs(q[2] - q[0]), abs(q[3] - q[1]))))


def _svet(lega: dict, x: float, z: float) -> tuple[float, float]:
    r = math.radians(lega["rotation_y_stopinj"])
    return lega["x"] + x * math.cos(r) + z * math.sin(r), lega["z"] - x * math.sin(r) + z * math.cos(r)


def _stena_za_vrata(a: Polygon, b: Polygon, x: float, z: float) -> float:
    """Dolžina skupnega roba prostorov ob točki (x, z)."""
    skupno = a.buffer(0.15, join_style="mitre").intersection(b.buffer(0.15, join_style="mitre"))
    deli = [g for g in getattr(skupno, "geoms", [skupno]) if g.distance(Point(x, z)) <= STENA and not g.is_empty]
    return max((max(g.bounds[2] - g.bounds[0], g.bounds[3] - g.bounds[1]) - 0.3 for g in deli), default=0)


def _opn_meja(opn: dict | None, parameter: str, kaj: str, enote: tuple[str, ...]) -> float | None:
    v = [p.get(kaj) for p in (opn or {}).get("pogoji") or [] if p.get("parameter") == parameter and p.get("enota") in enote]
    v = [float(x) for x in v if isinstance(x, (int, float)) and x > 0]
    return (max(v) if kaj == "max" else min(v)) if v else None


def preveri(n: Nacrt, T: dict | None = None, *, lega: dict | None = None, dostop: dict | None = None, opn: dict | None = None,
            vhod: dict | None = None) -> list[str]:
    """Logične napake načrta (prazen seznam = objekt je logičen). Brez terena in lege preveri le objekt sam."""
    N = len(n.etaze)
    slabi = [v for v in n.vrata if not 0 <= v.etaza < N] + [o for o in n.okna if not 0 <= o.etaza < N] + [
        s for s in n.stopnice if not (0 <= s.iz < N and 0 <= s.v < N and s.iz != s.v)]
    if slabi:
        return ["Vrata, okna ali stopnice navajajo etažo, ki je ni; indeksi gredo od 0."]
    obrisi = [union_all([_p(q) for q in e.obris]).buffer(0.05, join_style="mitre").buffer(-0.05, join_style="mitre") for e in n.etaze]
    P = {(i, p.ime): p for i, e in enumerate(n.etaze) for p in e.prostori}
    napake = _prostori(n, obrisi)
    zunanja, povezave, n1 = _vrata(n, obrisi, P)
    n2 = _stopnice(n, obrisi, P, povezave)
    napake += n1 + n2
    if not n2 and not any("navajajo prostor" in x or "glavnega vhoda" in x for x in n1):  # sicer bi bila nedosegljivost le posledica
        napake += _dosegljivost(n, P, zunanja, povezave)
    napake += _okna(n, obrisi, P, zunanja, povezave) + _konstrukcija(n, obrisi) + _program(n, vhod)
    napake += _garaza(n, zunanja, lega, dostop) + _opn(n, obrisi, opn)
    napake += _teren(n, obrisi, zunanja, T, lega, opn, vhod)
    return list(dict.fromkeys(napake))


def _prostori(n: Nacrt, obrisi) -> list[str]:
    napake = []
    for e, obris in zip(n.etaze, obrisi):
        if obris.geom_type != "Polygon":
            napake.append(f"{e.ime}: deli obrisa se ne stikajo.")
        imena = [p.ime for p in e.prostori]
        for ime in {i for i in imena if imena.count(i) > 1 or i == ZUNAJ}:
            napake.append(f"{e.ime}: ime prostora »{ime}« ni enolično.")
        for k, p in enumerate(e.prostori):
            q, (sirina, dolzina) = _p(p.p), _mere(p.p)
            if q.difference(obris.buffer(0.1, join_style="mitre")).area > 0.2:
                napake.append(f"{e.ime}: {p.ime} sega čez zunanji obris etaže.")
            for r in e.prostori[k + 1:]:
                if (a := q.intersection(_p(r.p)).area) > 0.3:
                    napake.append(f"{e.ime}: {p.ime} in {r.ime} se prekrivata ({f(a)} m²).")
            ms, mp = MERE.get(p.tip, (0.6, 0.5))
            if sirina < ms - 0.01 or sirina * dolzina < mp - 0.01:
                napake.append(f"{e.ime}: {p.ime} ({f(sirina)} × {f(dolzina)} m) je premajhen; najmanj {f(ms)} m širine in {f(mp)} m².")
        prazno = obris.area - union_all([_p(p.p) for p in e.prostori]).area
        if prazno > max(2.0, 0.12 * obris.area):
            napake.append(f"{e.ime}: {f(prazno)} m² tlorisa ni v nobenem prostoru.")
        meja = 2.4 if any(p.tip in BIVALNI | {"kuhinja"} for p in e.prostori) else 2.1
        if e.visina < meja - 0.01:
            napake.append(f"{e.ime}: svetla višina {f(e.visina)} m je premajhna, najmanj {f(meja)} m.")
    return napake


def _vrata(n: Nacrt, obrisi, P):
    zunanja, povezave, napake = [], {}, []
    for v in n.vrata:
        e, ime = n.etaze[v.etaza], f"vrata {v.med[0]}–{v.med[1]}"
        notri = [x for x in v.med if x != ZUNAJ]
        manjka = [x for x in notri if (v.etaza, x) not in P]
        if manjka or not notri or v.med[0] == v.med[1]:
            napake.append(f"{e.ime}: {ime} navajajo prostor, ki ga v etaži ni.")
            continue
        najmanj = {"garazna": 2.4, "vhod": 0.85}.get(v.vrsta, 0.65)
        if v.sirina < najmanj:
            napake.append(f"{e.ime}: {ime} so široka {f(v.sirina)} m, najmanj {str(najmanj).replace(".", ",")} m.")
        a, t = _p(P[v.etaza, notri[0]].p), Point(v.x, v.z)
        if len(notri) == 2:
            dolzina = _stena_za_vrata(a, _p(P[v.etaza, notri[1]].p), v.x, v.z)
            for x, y in (notri, notri[::-1]):
                povezave.setdefault((v.etaza, x), []).append(((v.etaza, y), v))
        else:
            rob = obrisi[v.etaza].boundary.intersection(a.buffer(STENA, join_style="mitre"))
            deli = [g for g in getattr(rob, "geoms", [rob]) if not g.is_empty and g.distance(t) <= STENA]
            dolzina = max((max(g.bounds[2] - g.bounds[0], g.bounds[3] - g.bounds[1]) for g in deli), default=0)
            zunanja.append(v)
        if dolzina <= 0:
            napake.append(f"{e.ime}: {ime} pri ({f(v.x)}, {f(v.z)}) niso na {'skupni steni teh prostorov' if len(notri) == 2 else 'zunanji steni prostora'}.")
        elif dolzina < v.sirina - 0.05:
            napake.append(f"{e.ime}: {ime} so širša ({f(v.sirina)} m) od stene ({f(dolzina)} m).")
    if not any(v.vrsta == "vhod" for v in zunanja):
        napake.append("Objekt nima glavnega vhoda od zunaj (vrsta »vhod«).")
    for v in zunanja:
        p = P[v.etaza, next(x for x in v.med if x != ZUNAJ)]
        if v.vrsta == "vhod" and p.tip in {"spalnica", "soba", "kopalnica", "wc", "garderoba"}:
            napake.append(f"Glavni vhod vodi naravnost v prostor {p.ime}.")
    return zunanja, povezave, napake


def _stopnice(n: Nacrt, obrisi, P, povezave) -> list[str]:
    napake = []
    for s in n.stopnice:
        a, b = n.etaze[s.iz], n.etaze[s.v]
        ime, h, (sirina, dolzina) = f"Stopnice {a.ime}–{b.ime}", b.tla - a.tla, _mere(s.p)
        if h <= 0:
            napake.append(f"{ime}: zgornja etaža ni višja od spodnje.")
            continue
        visina = h / max(s.stopnic, 1)
        if not 0.14 <= visina <= 0.205:
            napake.append(f"{ime}: stopnica bi bila visoka {visina * 100:.0f} cm; za {f(h)} m je potrebnih {math.ceil(h / 0.19)} do {math.floor(h / 0.15)} stopnic.")
        rama = sirina if s.oblika == "ravne" else sirina / 2 if s.oblika in ("dvoramne", "zavite") else 0.8
        hod = {"ravne": dolzina, "l": dolzina + sirina - 0.8, "dvoramne": 2 * (dolzina - sirina / 2) + 0.25, "zavite": math.pi * sirina * 0.5 + 2 * (dolzina - sirina)}[s.oblika]
        treba = (s.stopnic - 1) * (0.20 if s.oblika == "zavite" else 0.23)
        if rama < 0.75:
            napake.append(f"{ime}: rama je široka le {f(rama)} m, najmanj 0,8 m.")
        elif hod < treba - 0.1:
            napake.append(f"{ime}: v {f(dolzina)} × {f(sirina)} m ni prostora za {s.stopnic} stopnic (hod {f(hod)} m, potrebno {f(treba)} m); povečaj jih ali izberi drugo obliko.")
        konca = []
        for i, t, kje in ((s.iz, s.spodaj, "začetek"), (s.v, s.zgoraj, "konec")):
            if _p(s.p).difference(obrisi[i].buffer(0.1, join_style="mitre")).area > 0.2:
                napake.append(f"{ime}: segajo čez obris etaže {n.etaze[i].ime}.")
            if (d := _p(s.p).distance(Point(t))) > 1.5:
                napake.append(f"{ime}: {kje} je {f(d)} m od stopnic.")
            elif _p(s.p).buffer(-0.1).contains(Point(t)):
                napake.append(f"{ime}: {kje} mora biti pred stopnicami, ne na njih.")
            k = next(((i, p.ime) for p in n.etaze[i].prostori if p.tip != "odprto" and _p(p.p).buffer(0.05).contains(Point(t))), None)
            if not k:
                napake.append(f"{ime}: {kje} ({f(t[0])}, {f(t[1])}) ni v nobenem prostoru etaže {n.etaze[i].ime}.")
            konca.append(k)
        if all(konca):
            for x, y in (konca, konca[::-1]):
                povezave.setdefault(x, []).append((y, None))
    return napake


def _dosegljivost(n: Nacrt, P, zunanja, povezave) -> list[str]:
    zacetki = {(v.etaza, next(x for x in v.med if x != ZUNAJ)) for v in zunanja if v.vrsta == "vhod"}

    def obisci(omejeno: bool) -> set:
        videno, vrsta = set(zacetki), list(zacetki)
        while vrsta:
            k = vrsta.pop()
            for c, _ in povezave.get(k, []):
                if c in videno or omejeno and P[k].tip not in SKOZI and P[c].tip not in LE_DO.get(P[k].tip, ()):
                    continue
                videno.add(c)
                vrsta.append(c)
        return videno

    vse, prosto, napake = obisci(False), obisci(True), []
    for k, p in P.items():
        if p.tip == "odprto" or k in prosto:
            continue
        # samostojen prostor z lastnim vhodom od zunaj (garaža, klet, shramba za orodje) sme biti brez notranje povezave
        if any(v.etaza == k[0] and p.ime in v.med for v in zunanja) and p.tip in {"garaza", "klet", "shramba", "tehnika", "delovni"}:
            continue
        napake.append(f"{n.etaze[k[0]].ime}: do prostora {p.ime} " + (
            "se pride le skozi spalnico, kopalnico, shrambo ali garažo; dodaj vrata iz hodnika ali dnevnega dela." if k in vse else
            "od vhoda ni poti (manjkajo vrata, prehod ali stopnice)."))
    sanitarije = [k for k, p in P.items() if p.tip in {"kopalnica", "wc"}]
    skupne = [k for k in sanitarije if any(P[c].tip in SKOZI for c, _ in povezave.get(k, []))]
    if sanitarije and not skupne:
        napake.append("Nobena kopalnica ali WC ni dostopna iz skupnih prostorov, le iz spalnice.")
    return napake


def _okna(n: Nacrt, obrisi, P, zunanja, povezave) -> list[str]:
    napake, svetli = [], {(v.etaza, next(x for x in v.med if x != ZUNAJ)) for v in zunanja if v.vrsta == "steklena"}
    for o in n.okna:
        e, t = n.etaze[o.etaza], Point(o.x, o.z)
        p = P.get((o.etaza, o.prostor))
        if not p:
            napake.append(f"{e.ime}: okno navaja prostor »{o.prostor}«, ki ga v etaži ni.")
            continue
        if _p(p.p).distance(t) > STENA:
            napake.append(f"{e.ime}: okno pri ({f(o.x)}, {f(o.z)}) ni ob prostoru {p.ime}.")
        elif o.vrsta == "stensko" and obrisi[o.etaza].boundary.distance(t) > STENA:
            napake.append(f"{e.ime}: okno prostora {p.ime} pri ({f(o.x)}, {f(o.z)}) ni na zunanji steni.")
        elif o.vrsta != "stensko" and o.etaza != len(n.etaze) - 1 and obrisi[o.etaza + 1].buffer(-0.3).contains(t):
            napake.append(f"{e.ime}: strešno okno ali frčada prostora {p.ime} je pod zgornjo etažo, ne pod streho.")
        else:
            svetli.add((o.etaza, o.prostor))
            if o.vrsta == "stensko":
                for v in zunanja:
                    if v.etaza == o.etaza and math.hypot(v.x - o.x, v.z - o.z) < (v.sirina + o.sirina) / 2 - 0.05 and min(abs(v.x - o.x), abs(v.z - o.z)) < 0.2:
                        napake.append(f"{e.ime}: okno in vrata pri ({f(o.x)}, {f(o.z)}) se prekrivata.")
    for k, p in P.items():
        if k in svetli or n.etaze[k[0]].vkopana:
            continue
        if p.tip in BIVALNI:
            napake.append(f"{n.etaze[k[0]].ime}: {p.ime} nima okna.")
        elif p.tip in {"kuhinja", "jedilnica"} and not any(c in svetli and v and v.vrsta == "prehod" for c, v in povezave.get(k, [])):
            napake.append(f"{n.etaze[k[0]].ime}: {p.ime} nima okna niti prehoda v prostor z oknom.")
    return napake


def _konstrukcija(n: Nacrt, obrisi) -> list[str]:
    napake = []
    for i in range(1, len(n.etaze)):
        a, b = n.etaze[i - 1], n.etaze[i]
        if b.tla < a.tla:
            napake.append(f"Etaže niso naštete od najnižje do najvišje ({a.ime}, {b.ime}).")
            continue
        if obrisi[i].intersection(obrisi[i - 1]).area > 0.5 and b.tla - a.tla < a.visina + 0.15:
            napake.append(f"{b.ime}: tla so {f(b.tla - a.tla)} m nad etažo {a.ime}, ta pa je s stropom visoka vsaj {f(a.visina + 0.2)} m.")
        # del, pod katerim ni nobene nižje etaže; v nivoju terena sme stati na tleh, to preveri _teren
        nosi = [o for o in obrisi[:i]] + ([MultiPoint(n.podpore).buffer(0.1)] if n.podpore else [])
        visi = obrisi[i].difference(union_all(nosi).buffer(NAJVEC_PREVIS))
        if visi.area > 0.3 and b.tla - n.etaze[0].tla > 1.5 and not _na_tleh(n, i):
            napake.append(f"{b.ime}: {f(visi.area)} m² visi več kot 2 m čez spodnjo etažo brez stebrov ali stene.")
    s, vrh = n.streha, max(n.etaze, key=lambda e: e.tla)
    if s.sleme < s.kap - 0.01:
        napake.append("Sleme je nižje od kapi.")
    if s.sleme < vrh.tla + vrh.visina:
        napake.append(f"Streha: najvišja točka ({f(s.sleme)} m) je nižja od stropa etaže {vrh.ime} ({f(vrh.tla + vrh.visina)} m).")
    if s.naklon > 5 and re.search(r"dvokap", s.oblika, re.I):
        x0, z0, x1, z1 = obrisi[n.etaze.index(vrh)].bounds
        kratka, dvig = min(x1 - x0, z1 - z0), math.tan(math.radians(s.naklon))
        if not dvig * kratka / 2 * 0.6 - 0.6 <= s.sleme - s.kap <= dvig * max(kratka, 1) + 0.6:
            napake.append(f"Streha: pri naklonu {f(s.naklon)}° in širini {f(kratka)} m je sleme približno {f(dvig * kratka / 2)} m nad kapjo, v načrtu pa {f(s.sleme - s.kap)} m.")
    return napake


def _na_tleh(n: Nacrt, i: int) -> bool:
    """Etaža ima vrata naravnost na teren ali teraso, torej na zgornji strani pobočja stoji na tleh."""
    return any(v.etaza == i and ZUNAJ in v.med and v.vrsta in ("vhod", "garazna") for v in n.vrata)


def _program(n: Nacrt, vhod: dict | None) -> list[str]:
    if vhod is None:
        return []
    from . import vrsta_rabe

    if vrsta_rabe(vhod) != "hiša":
        return []
    tipi, manjka = {p.tip for e in n.etaze for p in e.prostori}, []
    for ime, kateri in (("kuhinje", {"kuhinja"}), ("dnevnega prostora", {"dnevna"}), ("spalnice", {"spalnica", "soba"}), ("kopalnice", {"kopalnica"})):
        # kuhinja je lahko del dnevnega prostora, spalnica majhne hiše pa niša v njem
        v_imenu = any(re.search({"kuhinje": "kuhinj", "spalnice": "spal"}.get(ime, "$^"), p.ime, re.I) for e in n.etaze for p in e.prostori)
        if not tipi & kateri and not v_imenu:
            manjka.append(ime)
    return ["Hiša nima: " + ", ".join(manjka) + "."] if manjka else []


def _garaza(n: Nacrt, zunanja, lega: dict | None, dostop: dict | None) -> list[str]:
    garaze = [(i, p) for i, e in enumerate(n.etaze) for p in e.prostori if p.tip == "garaza" or GARAZA.search(p.ime)]
    if not garaze:
        return []
    napake = []
    if dostop and dostop.get("garaza_dovoljena") is False and not n.dostop_po_stranki:
        return [f"Garaže ne sme biti: {dostop.get('razlog', 'avto do nje ne pride.')} Odstrani jo ali prostoru spremeni namen."]
    if dostop and dostop.get("locena_garaza") and not n.dostop_po_stranki:
        return ["Garaža v hiši ni mogoča, ker avto do hiše ne pride; dovoljena je le ločena garaža ob dovozu."]
    dovoz = (lega or {}).get("dovoz") or (dostop or {}).get("dovoz")
    if lega and dostop and not dovoz and not n.dostop_po_stranki:
        napake.append("Izbrana lega nima dovoza, zato avto do garaže ne pride; izberi lego z »dovoz« ali garažo odstrani.")
    for i, p in garaze:
        sirina, dolzina = _mere(p.p)
        if dolzina < 5.5:
            napake.append(f"{p.ime} ({f(sirina)} × {f(dolzina)} m) je prekratka za avto, najmanj 5,5 m.")
        v = next((v for v in zunanja if v.etaza == i and v.vrsta == "garazna" and p.ime in v.med), None)
        if not v:
            napake.append(f"{p.ime} nima garažnih vrat od zunaj.")
            continue
        x0, z0, x1, z1 = _p(p.p).bounds
        globina = x1 - x0 if min(abs(v.x - x0), abs(v.x - x1)) < min(abs(v.z - z0), abs(v.z - z1)) else z1 - z0
        if globina < 5.0:
            napake.append(f"{p.ime}: za vrati je le {f(globina)} m, avto potrebuje 5 m; vrata prestavi na krajšo stranico.")
        if dovoz and lega and not n.dostop_po_stranki:
            x, z, y = dovoz["os"][-1]
            tla = n.pritlicje_m_nm + n.etaze[i].tla
            if abs(tla - y) > 0.25:
                napake.append(f"{p.ime}: tla so na {tla:.2f} m n. m., dovoz pa se konča na {y:.2f} m n. m.; višini morata biti enaki.")
            vx, vz = _svet(lega, v.x, v.z)
            if (d := math.hypot(vx - x, vz - z)) > 1.5:
                napake.append(f"{p.ime}: vrata so {f(d)} m od konca dovoza (stran {dovoz.get('stran_objekta')}, {dovoz.get('vrata_vzdolz_strani_m')} m od sredine strani).")
    return napake


def _opn(n: Nacrt, obrisi, opn: dict | None) -> list[str]:
    napake, s = [], n.streha
    lo, hi = _opn_meja(opn, "streha_naklon", "min", ("stopinje", "°", None)), _opn_meja(opn, "streha_naklon", "max", ("stopinje", "°", None))
    # ravni deli in druge oblike strehe imajo lahko svoj pogoj, zato le poševne
    if s.naklon > 5 and (lo and s.naklon < lo - 0.5 or hi and s.naklon > hi + 0.5):
        napake.append(f"Naklon strehe {f(s.naklon)}° ni v mejah OPN ({'–'.join(f(x) for x in (lo, hi) if x)}°).")
    najvec = _opn_meja(opn, "tloris_povrsina", "max", ("m2", "m²", None))
    if najvec and (a := union_all(obrisi).area) > najvec * 1.02:
        napake.append(f"Tloris {f(a)} m² presega {f(najvec)} m² po OPN.")
    return napake


def _teren(n: Nacrt, obrisi, zunanja, T, lega, opn, vhod) -> list[str]:
    """Lega na parceli in v zemlji: ovoj, vkop, vrata nad terenom."""
    napake = []
    if any(e.vkopana for e in n.etaze):
        zelje = json.dumps([(vhod or {}).get("zelje"), ((vhod or {}).get("objekt") or {}).get("etaze")], ensure_ascii=False)
        zeli = KLET.search(zelje) or re.search(r"\bK\b", str(((vhod or {}).get("objekt") or {}).get("etaze") or ""))
        if vhod is not None and not zeli and not (opn and n.razlog_vkopa.strip()):
            napake.append("Hiša ne sme biti vkopana: stranka kleti ni želela in OPN je ne zahteva.")
    y = lambda e: n.pritlicje_m_nm + e.tla  # noqa: E731

    def zunanja_pri(v):
        t = Point(v.x, v.z)
        return [q for q in n.zunanje if _p(q.p).distance(t) <= 0.6 and abs(q.tla - n.etaze[v.etaza].tla) <= 0.2]

    d = None
    if T and lega:
        ovoj = box(-lega["lokalna_x_m"] / 2, -lega["lokalna_z_m"] / 2, lega["lokalna_x_m"] / 2, lega["lokalna_z_m"] / 2).buffer(0.15, join_style="mitre")
        for ime, g in [(e.ime, o) for e, o in zip(n.etaze, obrisi)] + [(q.ime, _p(q.p)) for q in n.zunanje if q.vrsta == "balkon"]:
            if g.difference(ovoj).area > 0.3:
                napake.append(f"{ime} sega čez ovoj izbrane lege ({f(lega['lokalna_x_m'])} × {f(lega['lokalna_z_m'])} m); zmanjšaj ali izberi večji ovoj.")
        if len(T.get("zone") or []) >= 3:
            zona = Polygon(T["zone"]).buffer(0.3)
            for q in n.zunanje:
                if q.vrsta == "terasa" and Polygon([_svet(lega, *t) for t in _p(q.p).exterior.coords]).difference(zona).area > 0.5:
                    napake.append(f"{q.ime} sega iz zazidljivega dela parcele.")
        d = Dostop(T)

        def teren(x, z):
            return T["floor"] + float(d.visina(*_svet(lega, x, z)))

        nizja = min(range(len(n.etaze)), key=lambda i: n.etaze[i].tla)
        for i, (e, o) in enumerate(zip(n.etaze, obrisi)):
            if e.vkopana:
                continue
            tocke = [teren(*o.exterior.interpolate(k / 24, normalized=True).coords[0]) for k in range(24)] if o.geom_type == "Polygon" else []
            if not tocke:
                continue
            if max(tocke) - y(e) > NAJVEC_VKOP:
                napake.append(f"{e.ime}: teren ob steni je do {f(max(tocke) - y(e))} m nad tlemi, torej je etaža vkopana. Dvigni jo, zamakni etaže ali izberi drugo lego.")
            if i == nizja and y(e) - min(tocke) > NAJVEC_VKOP and y(e) - max(tocke) > 0.5:
                napake.append(f"{e.ime}: tla so {f(y(e) - max(tocke))} do {f(y(e) - min(tocke))} m nad terenom; objekt lebdi. Spusti ga ali dodaj spodnjo etažo.")
    for v in zunanja:
        e = n.etaze[v.etaza]
        if zunanja_pri(v):
            continue
        kje = f"{e.ime}: zunanja vrata prostora {next(x for x in v.med if x != ZUNAJ)}"
        if v.vrsta == "garazna":
            continue
        if d:
            razlika = y(e) - teren(v.x, v.z)
            if razlika > 1.6:
                napake.append(f"{kje} so {f(razlika)} m nad terenom in vodijo v prazno; dodaj balkon, teraso ali podest v isti višini.")
            elif razlika < -NAJVEC_VKOP:
                napake.append(f"{kje} so {f(-razlika)} m pod terenom in se ne odprejo.")
        elif v.etaza and v.vrsta == "steklena" and e.tla > 1.6:
            napake.append(f"{kje} vodijo v prazno; dodaj balkon ali teraso v isti višini.")
    return napake


# ---------------------------------------------------------------- izdelava načrta

def naredi(claude, sporocilo: str | list[dict], lege: list[dict], T: dict, dostop: dict, opn: dict | None, vhod: dict, *,
           model: str, napor: str) -> tuple[Nacrt | None, list[str], dict]:
    """(načrt, preostale napake, poraba žetonov). Najdene napake gredo Claude v popravek; obvelja načrt z najmanj napakami."""
    from ..opn.viri import sestej_porabo

    sporocila, poraba, naj, naj_napake = [{"role": "user", "content": sporocilo}], {}, None, ["načrt ni bil narejen"]
    dodatek = None
    for poskus in range(1, POSKUSOV + 1):
        try:
            odg = claude.beta.messages.parse(
                model=model, max_tokens=24_000, system=NAVODILA, messages=sporocila + ([dodatek] if dodatek else []), output_format=Nacrt,
                thinking={"type": "adaptive"}, output_config={"effort": napor}, betas=["server-side-fallback-2026-07-01"], fallbacks="default")
        except ValidationError as e:  # tako odjemalec API javi odgovor, ki shemi ne ustreza; claude_cli vrne parsed_output=None
            log.warning("načrt objekta ne ustreza shemi (poskus %s): %s", poskus, str(e)[:300])
            continue
        poraba = sestej_porabo(poraba, odg.usage)
        n = odg.parsed_output
        if n is None:
            log.warning("načrt objekta ni uporaben (poskus %s, %s)", poskus, odg.stop_reason)
            continue
        if lege and (n.lega is None or not 0 <= n.lega < len(lege)):
            napake = [f"Lega mora biti indeks od 0 do {len(lege) - 1} iz seznama »Možne lege«."]
        else:
            napake = preveri(n, T, lega=lege[n.lega] if lege else None, dostop=dostop, opn=opn, vhod=vhod)
        if naj is None or len(napake) < len(naj_napake):
            naj, naj_napake = n, napake
        if not napake:
            break
        log.warning("načrt objekta, poskus %s: %s", poskus, " | ".join(napake)[:800])
        dodatek = {"role": "user", "content": "## Prejšnji načrt\n" + n.model_dump_json() + "\n\n## Logične napake, ki jih je našla koda\n"
                   + "\n".join(f"- {x}" for x in napake) + "\n\nOdpravi vse in vrni celoten popravljen načrt; drugega ne spreminjaj."}
    if naj is not None and naj_napake and lege and (naj.lega is None or not 0 <= naj.lega < len(lege)):
        naj = None
    return naj, naj_napake, poraba


def za_stran(n: Nacrt, napake: list[str], lega: dict | None) -> str:
    """Razdelek sporočila, po katerem Claude napiše 3D stran."""
    s = ZA_STRAN + zapis(n)
    if lega:
        s += "\nIzbrana lega: " + json.dumps(lega, ensure_ascii=False)
    if napake:
        s += "\n\nV načrtu so ostale napake, ki jih pri izdelavi odpravi z najmanjšo spremembo:\n" + "\n".join(f"- {x}" for x in napake)
    return s


# ---------------------------------------------------------------- načrt v strani

OZNAKA = re.compile(r'<script type="application/json" id="nacrt">\n?(.*?)\n?</script>\n?', re.S)


def zapis(n: Nacrt) -> str:
    """JSON z enim elementom na vrstico, da ga popravek lahko spremeni s kratko zamenjavo."""
    j = lambda x: json.dumps(x, ensure_ascii=False)  # noqa: E731
    d, vrstice = n.model_dump(), []
    for k, v in d.items():
        if k == "etaze":
            e = [j({a: b for a, b in x.items() if a != "prostori"})[:-1] + ', "prostori": [\n  ' + ",\n  ".join(map(j, x["prostori"])) + "]}" for x in v]
            vrstice.append('"etaze": [\n ' + ",\n ".join(e) + "]")
        elif isinstance(v, list) and v:
            vrstice.append(f'"{k}": [\n ' + ",\n ".join(map(j, v)) + "]")
        else:
            vrstice.append(f'"{k}": {j(v)}')
    return ("{" + ",\n".join(vrstice) + "}").replace("</", "<\\/")


def vpisi(html: str, n: Nacrt) -> str:
    """Načrt vpiše pred prvo skripto strani (tam ne moti kode, ki išče konec modula)."""
    html = OZNAKA.sub("", html)
    i = html.find("<script")
    return html if i < 0 else html[:i] + f'<script type="application/json" id="nacrt">\n{zapis(n)}\n</script>\n' + html[i:]


def preberi(html: str) -> Nacrt | None:
    """Načrt iz strani; None, če ga stran (izdelana pred 28. 12. 2026) nima. Neveljaven zapis sproži ValueError."""
    m = OZNAKA.search(html)
    if not m:
        return None
    try:
        return Nacrt.model_validate_json(m[1])
    except ValidationError as e:
        raise ValueError(str(e)[:400]) from e


def nove_napake(stara: str, nova: str, dostop: dict | None = None) -> list[str]:
    """Logične napake, ki jih je v načrt strani vnesel popravek; stare napake popravka ne ustavijo."""
    try:
        prej = preberi(stara)
    except ValueError:
        return []
    if prej is None:
        return []
    try:
        zdaj = preberi(nova)
    except ValueError as e:
        return [f"načrt v <script id=\"nacrt\"> ni veljaven: {e}"]
    if zdaj is None:
        return ["načrt v <script id=\"nacrt\"> je izginil iz strani"]
    znane = set(preveri(prej, dostop=dostop))
    return [x for x in preveri(zdaj, dostop=dostop) if x not in znane]


def napake_strani(html: str) -> list[str]:
    """Vse logične napake načrta v strani, tudi stare; brez terena in lege."""
    try:
        n = preberi(html)
    except ValueError as e:
        return [f"načrt v strani ni veljaven: {e}"]
    return preveri(n) if n else []


def manjkajoci(html: str, n: Nacrt) -> list[str]:
    """Prostori iz načrta, ki jih v kodi modela ni."""
    koda = OZNAKA.sub("", html).lower()
    return [f"{e.ime}: {p.ime}" for e in n.etaze for p in e.prostori if p.tip != "odprto" and p.ime.lower() not in koda]

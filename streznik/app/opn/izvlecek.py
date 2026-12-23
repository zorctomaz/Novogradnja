"""Izbor delov odloka, ki veljajo za parcelo in objekt, da Claude ne bere celega odloka.

Odlok razreže na člene in jih oceni:
  - člen omenja EUP parcele                         -> vedno zraven
  - omenja podrobnejšo rabo parcele, npr. (Av), (K2) ali ureditveno enoto iz tabele EUP -> zelo pomemben
  - omenja vrsto objekta (zidanica, stanovanjska ...)  -> pomemben
  - splošni PIP (odmiki, višine, FZ, strehe ...)       -> po številu zadetkov, do omejitve velikosti
Iz tabel EUP vzame vrstice okoli oznake EUP. Spremembe, objavljene po NPB, gredo zraven cele,
če so kratke, sicer le členi z zadetki.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

from .pis import Parcela
from .viri import Dokument

# omejitev izseka: ~100 tisoč znakov ≈ 30 tisoč žetonov
NAJVEC_ZNAKOV = 100_000
CELA_SPREMEMBA_DO = 12_000

VRSTE_OBJEKTOV: dict[str, list[str]] = {
    "zidanica": ["zidanic", "vinsk", "vinograd", "trajn"],
    "enodružinska hiša": ["stanovanjsk", "enostanovanj", "enodružin", "11100", "1110"],
    "počitniška hiša": ["počitnišk", "vikend", "11100"],
    "industrijski objekt": ["industrijsk", "proizvodn", "skladišč", "gospodarsk"],
    "pomožni objekt": ["nezahtevn", "enostavn", "pomožn"],
    "drugo": [],
}

SPLOSNI_PIP = [
    "odmik", "višin", "etažnost", "etaž", "faktor zazidanosti", "faktor izrabe", r"\bFZ\b", r"\bFI\b", r"\bFZP\b",
    "streh", "naklon", "sleme", "kritin", "fasad", "tloris", "gabarit", "gradbena parcela", "gradbene parcele",
    "parkirn", "ograj", "oporn", "škarp", "nasip", "vkop", "teras", "napušč", "kolenčn", "dopustne dejavnosti",
    "dopustni objekti", "dopustne vrste", "regulacijsk", "gradbena linija",
]

GLAVA_CLENA = re.compile(r"(?m)^[ \t]*(\d+[ \t]?[a-z]?)[ \t]*\.[ \t]*člen[ \t]*$")
# naslov izvedbenega dela (pred njim je strateški del, ki ne določa pogojev za gradnjo)
IZVEDBENI = re.compile(r"(?m)^[ \t]*(?:\d+\.|[IVX]+\.)?[ \t]*IZVEDBENI DEL")


def zacetek_izvedbenega(besedilo: str) -> int:
    """Položaj naslova izvedbenega dela, ki mu v kratkem sledi člen (ne kazalo); 0, če ga ni."""
    for m in IZVEDBENI.finditer(besedilo):
        if GLAVA_CLENA.search(besedilo, m.end(), m.end() + 1500):
            return m.start()
    return 0


@dataclass
class Clen:
    dokument: int
    stevilka: str
    besedilo: str
    tocke: float = 0.0
    razlog: str = ""


@dataclass
class Izsek:
    besedilo: str
    clenov: int
    znakov: int
    kljucne: dict


def razrezi(dok_i: int, besedilo: str) -> list[Clen]:
    glave = list(GLAVA_CLENA.finditer(besedilo))
    if not glave:
        return [Clen(dok_i, "", besedilo)]
    out = []
    if glave[0].start() > 0:
        out.append(Clen(dok_i, "uvod", besedilo[: glave[0].start()]))
    for i, m in enumerate(glave):
        konec = glave[i + 1].start() if i + 1 < len(glave) else len(besedilo)
        out.append(Clen(dok_i, m.group(1).replace(" ", ""), besedilo[m.start():konec].strip()))
    return out


def _izrazi(seznam: list[str]) -> re.Pattern:
    return re.compile("|".join(x if x.startswith("\\") else re.escape(x) for x in seznam), re.I)


def kode_iz_tabel(dokumenti: list[Dokument], eupi: list[str]) -> tuple[set[str], list[str]]:
    """Iz tabel EUP vzame vrstice za EUP parcele in kratke oznake v njih (npr. vz, vv, Av, K2)."""
    kode, vrstice = set(), []
    for d in dokumenti:
        for eup in eupi:
            for m in re.finditer(rf"(?<![A-Z0-9]){re.escape(eup)}(?![0-9])", d.besedilo):
                # vrstica tabele: od oznake do naslednje oznake EUP (dve veliki črki + številke)
                konec = re.search(r"\n\s*(?:[A-ZČŠŽ][a-zčšž][\w ]{0,40}\n\s*)?[A-Z]{2}\d{2,4}\b", d.besedilo[m.end():])
                kos = d.besedilo[m.start(): m.end() + (konec.start() if konec else 400)][:600]
                zacetek = max(0, d.besedilo.rfind("\n", 0, max(0, m.start() - 120)))
                vrstice.append(f"[{d.naslov}]\n…{d.besedilo[zacetek:m.start()].strip()} {kos.strip()}…")
                for k in re.findall(r"(?<![\w(])([a-zčšž]{1,3}|[A-Z][A-Za-z]{0,3}\d?)(?![\w)])", kos[len(eup):]):
                    if k not in ("in", "ali", "v", "z", "na", "za", "do", "od", "se", "je", "ni"):
                        kode.add(k)
    return kode, vrstice


def izberi(dokumenti: list[Dokument], parcela: Parcela, vrsta_objekta: str,
           najvec_znakov: int = NAJVEC_ZNAKOV) -> Izsek:
    eupi = parcela.eup
    rabe = sorted({d.raba_podrobna for d in parcela.deli} | {d.raba for d in parcela.deli})
    kode, vrstice_tabel = kode_iz_tabel([d for d in dokumenti if d.vrsta == "tabela"], eupi)
    kode |= set(rabe)

    re_eup = re.compile("|".join(rf"(?<![A-Z0-9]){re.escape(e)}(?![0-9])" for e in eupi)) if eupi else None
    # oznake v oklepajih, npr. (Av) ali (vz), ali na začetku naslova »UREDITVENA ENOTA ZIDANICE (vz)«
    re_koda = re.compile("|".join(rf"\({re.escape(k)}\)" for k in sorted(kode))) if kode else None
    re_obj = _izrazi(VRSTE_OBJEKTOV.get(vrsta_objekta, [])) if VRSTE_OBJEKTOV.get(vrsta_objekta) else None
    re_pip = _izrazi(SPLOSNI_PIP)

    vsi: list[Clen] = []
    for i, d in enumerate(dokumenti):
        if d.vrsta == "tabela":
            continue
        cleni = razrezi(i, d.besedilo)
        izvedbeni = zacetek_izvedbenega(d.besedilo)
        polozaj = 0
        cela = d.vrsta == "sprememba" and len(d.besedilo) <= CELA_SPREMEMBA_DO
        for c in cleni:
            t, razlog = 0.0, []
            if cela:
                t += 500; razlog.append("sprememba po NPB")
            if re_eup and re_eup.search(c.besedilo):
                t += 1000; razlog.append("EUP")
            if re_koda:
                n = len(re_koda.findall(c.besedilo))
                if n:
                    t += 200 + 20 * min(n, 10); razlog.append("raba/enota")
            if re_obj:
                n = len(re_obj.findall(c.besedilo))
                if n:
                    t += 60 + 10 * min(n, 10); razlog.append("objekt")
            n = len(re_pip.findall(c.besedilo))
            # gostota splošnih zadetkov, da dolgi členi ne prevladajo; strateški del le malo
            strateski = d.besedilo.find(c.besedilo[:200], polozaj) < izvedbeni
            polozaj = max(polozaj, d.besedilo.find(c.besedilo[:200], polozaj))
            utez = 0.2 if strateski else 1.0
            t += min(n, 25) * 4 * min(1.0, 3000 / max(len(c.besedilo), 1)) * utez
            if strateski and t < 500:
                t *= 0.2
            c.tocke, c.razlog = t, ", ".join(razlog) or "splošni PIP"
            vsi.append(c)

    izbrani, n = [], sum(len(v) for v in vrstice_tabel)
    for c in sorted(vsi, key=lambda c: -c.tocke):
        if c.tocke <= 0:
            break
        if n + len(c.besedilo) > najvec_znakov:
            if c.tocke >= 500:  # nujni členi gredo zraven skrajšani
                c.besedilo = c.besedilo[: max(2000, najvec_znakov - n)]
            else:
                continue
        izbrani.append(c)
        n += len(c.besedilo)
        if n >= najvec_znakov:
            break

    # izpis v vrstnem redu dokumentov in členov, da Claude vidi zgradbo odloka
    izbrani.sort(key=lambda c: (c.dokument, vsi.index(c)))
    deli = []
    if vrstice_tabel:
        deli.append("=== Izsek iz tabel enot urejanja prostora ===\n" + "\n\n".join(vrstice_tabel))
    trenutni = None
    for c in izbrani:
        if c.dokument != trenutni:
            d = dokumenti[c.dokument]
            deli.append(f"=== DOKUMENT {c.dokument + 1}: {d.naslov} (vrsta: {d.vrsta}, velja od: {d.datum or '?'}, "
                        f"vir: {d.url}) ===")
            trenutni = c.dokument
        deli.append(c.besedilo)
    besedilo = "\n\n".join(deli)
    return Izsek(besedilo, len(izbrani), len(besedilo),
                 {"eup": eupi, "rabe": rabe, "kode_iz_tabel": sorted(kode - set(rabe)), "vrsta_objekta": vrsta_objekta})

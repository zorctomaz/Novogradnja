"""Vrste opravil. Vsaka vrsta je ena datoteka s funkcijo `obdelaj(vhod) -> Rezultat`.

Nova vrsta (npr. v fazi 1.2 `parcela`):
  1. ustvari app/vrste/parcela.py z razredom Vhod (pydantic) in funkcijo obdelaj;
  2. dodaj jo v VRSTE spodaj z imenom funkcije projekta, ki jo mora imeti naročilo.
Funkcija obdelaj teče v ločeni niti, zato sme biti počasna in uporabljati numpy/scipy.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Callable

from pydantic import BaseModel

from . import opn, parcela, preizkus, sadovnjak, zgradi


@dataclass
class Rezultat:
    # kratek povzetek v JSON (shrani se v obdelave.rezultat, do ~100 kB)
    povzetek: dict
    # večje datoteke: ime -> (vsebina, MIME), shranijo se v Storage pod <projekt>/<obdelava>/<ime>
    datoteke: dict[str, tuple[bytes, str]] = field(default_factory=dict)


@dataclass(frozen=True)
class Vrsta:
    vhod: type[BaseModel]
    obdelaj: Callable[[BaseModel], Rezultat]
    # funkcija iz projekti.funkcije, ki jo naročilo mora vsebovati (None = katerikoli projekt)
    funkcija: str | None
    # največ zagonov v 24 urah na projekt (None = brez omejitve); za drage vrste s Claude API
    najvec_na_dan: int | None = None
    # stolpec v projekti z dovoljenim številom zagonov (privzeto 1); naslednjega odobri skrbnik
    dovoljenje: str | None = None
    # najdaljše trajanje te vrste v sekundah (None = splošna casovna_omejitev_s); mora biti
    # krajše od zakup_s, sicer bi opravilo med tekom prevzela še druga instanca
    casovna_omejitev_s: int | None = None


VRSTE: dict[str, Vrsta] = {
    "preizkus": Vrsta(preizkus.Vhod, preizkus.obdelaj, None),
    "opn": Vrsta(opn.Vhod, opn.obdelaj, "opn"),
    "parcela": Vrsta(parcela.Vhod, parcela.obdelaj, "parcela"),
    "zgradi": Vrsta(zgradi.Vhod, zgradi.obdelaj, "model3d", dovoljenje="izgradnje_3d",
                    # Claude piše celo stran (~90 kB): Opus za to rabi 15–25 min
                    casovna_omejitev_s=1800),
    # Claude izbere le vrste (kratek JSON), razporeditev in stran naredi koda: ~0,10 USD, < 2 min
    "sadovnjak": Vrsta(sadovnjak.Vhod, sadovnjak.obdelaj, "sadovnjak", dovoljenje="zasnove_vrta"),
}

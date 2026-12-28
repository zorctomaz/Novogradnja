"""Nastavitve vrta, ki jih uporabnik določi sam na plošči »Vrt« (js/vrt-nastavitve.js).

Vrste, sloje, gostoto, jarke in poti uveljavi koda, zato sprememba nastavitev obstoječega vrta ne porabi žetonov.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Annotated, Literal

import numpy as np
from pydantic import BaseModel, Field

Sloj = Literal["canopy", "low", "shrub", "hedge", "herb"]
IME_SLOJA = {"canopy": "visoka drevesa", "low": "nizka drevesa", "shrub": "grmovnice", "hedge": "živa meja", "herb": "začimbnice"}
# polja izbora po slojih; visoka in nizka drevesa so v vsakem višinskem pasu posebej
POLJA = {"shrub": ("grmovnice_senca", "grmovnice_sonce"), "hedge": ("ziva_meja",), "herb": ("zacimbe_vlazne", "zacimbe_suhe")}
PASOVNA = {"canopy": "visoka", "low": "nizka"}
DUSIKOVCI = {"Goumi", "Sibirska akacija"}
OBCUTLJIVE = {"Vinogradniška breskev", "Marelica"}  # ne v spodnji pas, kjer zastaja hladen zrak
NAJVEC_VRST = 16

_CENIK = json.loads((Path(__file__).parent / "cenik.json").read_text(encoding="utf-8"))["vrste"]
KATALOG = {ime: v[3] for ime, v in _CENIK.items() if len(v) > 3}  # vrsta -> polje izbora

Ime = Annotated[str, Field(min_length=1, max_length=80)]


class NastavitveVrta(BaseModel):
    zasaditev: int = Field(default=100, ge=10, le=100, description="gostota zasaditve v odstotkih polnega gozdnega vrta")
    zazidljivo: bool = Field(default=False, description="vrt in rože tudi na zazidljivem delu parcele; prosto ostane le mesto za hišo in dovoz")
    izklopljeni: list[Sloj] = Field(default_factory=list, max_length=5)
    jarki: bool = True
    poti: bool = False
    cvetje: bool = Field(default=False, description="rože, trave in pokrovne rastline namesto trate (cvetje.py); plošča »Vrt« ga privzeto vklopi")
    cvetje_brez: list[Ime] = Field(default_factory=list, max_length=80, description="vrste rož, trav in pokrovnih rastlin, ki jih stranka ne želi")
    trata: bool = Field(default=True, description="košen pas ob hiši, kadar je vklopljeno cvetje in ni pasu rož")
    pas: bool = Field(default=True, description="pas rož in nizkih rastlin tik ob hiši; razporedi ga 3D pogled, ker šele ta pozna pravo lego hiše")
    igrisce: bool = Field(default=False, description="košeno igrišče, kadar je vklopljeno cvetje")
    dodaj: list[Ime] = Field(default_factory=list, max_length=80)
    odstrani: list[Ime] = Field(default_factory=list, max_length=80)
    skrito: list[Ime] = Field(default_factory=list, max_length=200, description="»sloj/vrsta« (tudi sloj guild), skrito v 3D pogledu: "
                              "mesta teh rastlin ostanejo prazna, druge vrste jih ne zasedejo")

    def navodilo(self) -> str:
        """Za Claude pri novem vrtu: vrste izbere v okviru nastavitev, koda jih nato še uveljavi."""
        v = []
        if self.dodaj:
            v.append("stranka želi te vrste: " + ", ".join(self.dodaj))
        if self.odstrani:
            v.append("teh vrst ne sme biti: " + ", ".join(self.odstrani))
        if self.izklopljeni:
            v.append("teh slojev ne bo: " + ", ".join(IME_SLOJA[s] for s in self.izklopljeni))
        return "; ".join(v)


def uporabi(izbor, n: NastavitveVrta):
    """Izbor z dodanimi in brez odstranjenih vrst. Vrne (izbor, izklopljeni sloji).

    Sloj, v katerem ne ostane nobena vrsta, je izklopljen, njegov seznam v izboru pa ostane, da je izbor veljaven.
    """
    izbor = izbor.model_copy(deep=True)
    izklopljeni, proc = set(n.izklopljeni), set(n.odstrani)
    dodaj = [v for v in dict.fromkeys(n.dodaj) if v not in proc and v in KATALOG]

    def nov(seznam: list[str], polje: str, spodaj: bool = False) -> list[str]:
        # dodane naprej: vrste se sadijo po vrsti, zato pridejo na vrsto tudi na majhni parceli
        s = [v for v in dodaj if KATALOG[v] == polje and v not in seznam and not (spodaj and v in OBCUTLJIVE)]
        return (s + [v for v in seznam if v not in proc])[:NAJVEC_VRST]

    def zapisi(sloj: str, deli: list[tuple[object, str]], novi: list[list[str]]) -> None:
        vsi = list(dict.fromkeys(v for s in novi for v in s))
        if not vsi:
            izklopljeni.add(sloj)
            return
        for (kje, polje), s in zip(deli, novi):
            setattr(kje, polje, s or vsi[:NAJVEC_VRST])

    for sloj, polje in PASOVNA.items():
        zapisi(sloj, [(p, polje) for p in izbor.pasovi], [nov(getattr(p, polje), polje, i == 0) for i, p in enumerate(izbor.pasovi)])
    for sloj, polja in POLJA.items():
        zapisi(sloj, [(izbor, p) for p in polja], [nov(getattr(izbor, p), p) for p in polja])
    izbor.dusikovci = list(dict.fromkeys([v for v in izbor.dusikovci if v not in proc] + [v for v in dodaj if v in DUSIKOVCI]))
    return izbor, izklopljeni


def razredci(tocke: list, delez: float) -> list[int]:
    """Indeksi enakomerno razporejenega deleža točk (x, z). Manjši delež je vedno podmnožica večjega."""
    if delez >= 1 or not tocke:
        return list(range(len(tocke)))
    T = np.array(tocke, dtype=float)
    koliko = max(1, round(delez * len(T)))
    izbrane = [int(np.argmin(((T - T.mean(axis=0)) ** 2).sum(axis=1)))]
    d = ((T - T[izbrane[0]]) ** 2).sum(axis=1)
    while len(izbrane) < koliko:  # vsaka naslednja je najbolj oddaljena od že izbranih
        i = int(np.argmax(d))
        izbrane.append(i)
        d = np.minimum(d, ((T - T[i]) ** 2).sum(axis=1))
    return sorted(izbrane)

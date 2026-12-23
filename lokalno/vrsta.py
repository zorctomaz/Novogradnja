"""Vrsta objekta za prikaz; ista pravila za besedilo kot js/namembnost.js (izZelja, prikazana).

Do 23. 12. 2026 je stran ob prazni izbiri zapisala »enodružinska hiša«. Izbrana je le vrsta, ki je tudi med podatki
projekta (vhod.projekt.objekt.vrsta); sicer velja omemba v popravku ali željah, brez nje je ne prikažemo.
"""

from __future__ import annotations

import re

PRIVZETA = "enodružinska hiša"
_I = re.IGNORECASE
OMEMBE = [
    ("zidanica", re.compile(r"\bzidanic\w*", _I)),
    (PRIVZETA, re.compile(r"\b(eno)?(družinsk|stanovanjsk)\w*\s+(hiš|objekt|stavb)\w*", _I)),
    ("počitniška hiša", re.compile(r"\b(počitnišk\w*\s+(hiš|objekt)|vikend\s+hiš|vikendic)\w*", _I)),
    ("industrijski objekt", re.compile(r"\b((industrijsk|proizvodn|skladiščn)\w*\s+(objekt|stavb|hal)|tovarn)\w*", _I)),
]
NI_ZELJA = re.compile(r"(sosed\w*|\b(ne|ni|nočem|brez|namesto))(\s+\w+)?\s*$", _I)


def iz_zelja(zelje: list[str]) -> str:
    """Vrsta, ki jo želje izrecno navajajo (velja zadnja), ali ""."""
    for z in reversed(zelje or []):
        najdene = [(m.start(), v) for v, r in OMEMBE for m in r.finditer(str(z)) if not NI_ZELJA.search(str(z)[:m.start()])]
        if najdene:
            return min(najdene)[1]
    return ""


def prikazana(vhod: dict) -> str:
    vrsta = (vhod.get("objekt") or {}).get("vrsta") or ""
    izbrana = ((vhod.get("projekt") or {}).get("objekt") or {}).get("vrsta")
    if izbrana or vrsta != PRIVZETA or "zelje" not in vhod:
        return vrsta
    return iz_zelja(vhod["zelje"])

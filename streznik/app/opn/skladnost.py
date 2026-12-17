"""Primerjava izbranega objekta s pogoji OPN (navadna koda, brez Claude).

Ocena vsake vrstice: »ok« (skladno), »krsi« (v nasprotju s pogojem), »preveri« (nejasno ali
manjka podatek, npr. lega objekta za odmike, ki jo določi generator v fazi 3).
"""

from __future__ import annotations

import re

from .branje import Pogoj, Pogoji
from .pis import Parcela

# osnovne namenske rabe, ki niso stavbna zemljišča: kmetijska (K), gozdna (G), vodna (V), druga (L, N, f)
NESTAVBNE = ("K", "G", "V", "L", "N", "f")

OZNAKE = {
    "dopustnost_objekta": "Vrsta objekta", "pogoj_za_gradnjo": "Pogoj za gradnjo", "visina": "Višina",
    "etaznost": "Etažnost", "fz": "Faktor zazidanosti (FZ)", "fi": "Faktor izrabe (FI)",
    "fzp": "Faktor zelenih površin (FZP)", "tloris_povrsina": "Zazidana površina", "tloris_razmerje": "Razmerje stranic",
    "tloris_dolzina": "Dolžina tlorisa", "tloris_sirina": "Širina tlorisa", "odmik_meja": "Odmik od meje",
    "odmik_cesta": "Odmik od ceste", "odmik_drugo": "Odmik", "streha_oblika": "Oblika strehe",
    "streha_naklon": "Naklon strehe", "sleme_smer": "Smer slemena", "kritina": "Kritina", "napusc": "Napušč",
    "fasada": "Fasada", "kolencni_zid": "Kolenčni zid", "kota_pritlicja": "Kota pritličja",
    "stevilo_objektov": "Število objektov", "gradbena_parcela": "Gradbena parcela", "parkirna_mesta": "Parkiranje",
    "ograja": "Ograja", "oporni_zid": "Oporni zidovi", "raba_objekta": "Raba objekta", "drugo": "Drugo",
}


def stavbni_del_m2(parcela: Parcela) -> float:
    return round(sum(d.povrsina_m2 for d in parcela.deli if not d.raba.startswith(NESTAVBNE)), 1)


def _st(v) -> float | None:
    try:
        return float(str(v).replace(",", "."))
    except (TypeError, ValueError):
        return None


ENOTE = {"m2": " m²", "m²": " m²", "m": " m", "stopinje": "°", "°": "°", "etaze": " etaž"}


def _sl(x: float) -> str:
    """Število v slovenskem zapisu: 1.25 -> 1,25, 2179.1 -> 2179,1."""
    return f"{x:g}".replace(".", ",")


def _meje(p: Pogoj) -> str:
    if p.enota == "razmerje":
        f = lambda x: f"1 : {_sl(x)}"  # noqa: E731
        e = ""
    else:
        f, e = _sl, ENOTE.get((p.enota or "").lower(), f" {p.enota}" if p.enota and p.enota != "delez" else "")
    if p.min is not None and p.max is not None:
        return f"{f(p.min)}–{f(p.max)}{e}"
    if p.max is not None:
        return f"največ {f(p.max)}{e}"
    if p.min is not None:
        return f"najmanj {f(p.min)}{e}"
    return ""


def _v_mejah(x: float, p: Pogoj) -> bool:
    return (p.min is None or x >= p.min - 1e-9) and (p.max is None or x <= p.max + 1e-9)


def _etaze_nad_terenom(e: str) -> int:
    """K+P+M -> 2 (P in M), P+1 -> 2; klet se ne šteje."""
    deli = [d.strip().upper() for d in e.replace(" ", "").split("+") if d.strip()]
    n = 0
    for d in deli:
        if d in ("K", "PK"):
            continue
        n += int(d) if d.isdigit() else 1
    return n


def _norm(s: str) -> str:
    return re.sub(r"[^a-zčšž0-9+]", "", s.lower())


def oceni_pogoj(p: Pogoj, objekt: dict) -> tuple[str, str, str]:
    """(vrednost objekta, ocena, opomba) za en pogoj."""
    d, s = _st(objekt.get("dolzina")), _st(objekt.get("sirina"))
    dolga, kratka = (max(d, s), min(d, s)) if d and s else (None, None)
    nejasno = " (pogoj je v odloku nejasen)" if p.jasnost == "nejasno" else ""

    def stevilo(x, enota=""):
        if x is None:
            return "–", "preveri", "V zasnovi ni podatka."
        ok = _v_mejah(x, p)
        return f"{_sl(x)}{enota}", ("ok" if ok else "krsi") if not nejasno else "preveri", nejasno.strip(" ()")

    par = p.parameter
    if par == "tloris_povrsina":
        return stevilo(round(d * s, 1) if d and s else None, " m²")
    if par == "tloris_razmerje":
        x = round(dolga / kratka, 2) if dolga else None
        v, o, op = stevilo(x)
        return (f"1 : {_sl(x)}" if x else v), o, op
    if par == "tloris_dolzina":
        return stevilo(dolga, " m")
    if par == "tloris_sirina":
        return stevilo(kratka, " m")
    if par == "streha_naklon":
        return stevilo(_st(objekt.get("naklon")), "°")
    if par in ("streha_oblika", "kritina") and p.vrednosti:
        v = str(objekt.get("streha" if par == "streha_oblika" else "kritina") or "")
        if not v:
            return "–", "preveri", "V zasnovi ni podatka."
        ok = any(_norm(v)[:6] in _norm(x) or _norm(x)[:6] in _norm(v) for x in p.vrednosti)
        return v, ("ok" if ok else "krsi") if not nejasno else "preveri", nejasno.strip(" ()")
    if par == "etaznost" and p.vrednosti:
        v = str(objekt.get("etaze") or "")
        if not v:
            return "–", "preveri", "V zasnovi ni podatka."
        if any(_norm(v) == _norm(x) for x in p.vrednosti):
            return v, "ok", ""
        dovoljeno = max((_etaze_nad_terenom(x) for x in p.vrednosti), default=0)
        if dovoljeno and _etaze_nad_terenom(v) > dovoljeno:
            return v, "krsi", "Več etaž nad terenom, kot jih dovoli OPN."
        return v, "preveri", "Etažnost ni med naštetimi; preveri pri projektantu."
    if par in ("odmik_meja", "odmik_cesta", "odmik_drugo"):
        return "–", "preveri", "Odmike preverimo, ko je objekt postavljen na parcelo (generator objekta)."
    if par == "visina":
        return "–", "preveri", "Višino izračunamo iz 3D modela objekta."
    if par == "sleme_smer":
        return str(objekt.get("sleme") or "–"), "preveri", "Smer slemena preverimo pri postavitvi objekta."
    return "–", "preveri", "Preveri ročno ali pri projektantu."


def preveri(pogoji: Pogoji, parcela: Parcela, objekt: dict) -> dict:
    vrstice = []
    vrsta = objekt.get("vrsta") or "–"
    ocena_dop = {"da": "ok", "ne": "krsi"}.get(pogoji.dopustno, "preveri")
    vrstice.append({"parameter": "dopustnost_objekta", "oznaka": OZNAKE["dopustnost_objekta"], "objekt": vrsta,
                    "zahteva": {"da": "dopustna", "ne": "ni dopustna", "pogojno": "dopustna s pogoji"}.get(
                        pogoji.dopustno, "nejasno"),
                    "clen": next((p.clen for p in pogoji.pogoji if p.parameter == "dopustnost_objekta"), ""),
                    "dokument": None, "ocena": ocena_dop, "opomba": ""})

    stavbni = stavbni_del_m2(parcela)
    d, s = _st(objekt.get("dolzina")), _st(objekt.get("sirina"))
    if d and s:
        tloris = round(d * s, 1)
        vrstice.append({
            "parameter": "stavbni_del", "oznaka": "Zazidljivi del parcele", "objekt": f"{_sl(tloris)} m²",
            "zahteva": f"stavbna namenska raba na {_sl(stavbni)} m² od {_sl(parcela.povrsina_m2)} m²",
            "clen": "PIS – namenska raba", "dokument": None,
            "ocena": "krsi" if tloris > stavbni else "preveri",
            "opomba": ("Tloris je večji od zazidljivega dela parcele." if tloris > stavbni else
                       "Objekt mora v celoti stati na delu s stavbno rabo; preverimo pri postavitvi."),
        })

    for p in pogoji.pogoji:
        if p.parameter == "dopustnost_objekta":
            continue
        if p.parameter == "fz" and d and s and stavbni:
            fz = round(d * s / stavbni, 2)
            ok = _v_mejah(fz, p)
            vr, oc, op = f"{_sl(fz)} (na zazidljivem delu)", "ok" if ok else "preveri", (
                "" if ok else "Ocena glede na zazidljivi del; FZ se računa na gradbeno parcelo.")
        else:
            vr, oc, op = oceni_pogoj(p, objekt)
        meje = _meje(p)
        zahteva = f"{meje} – {p.opis}" if meje and p.parameter not in ("pogoj_za_gradnjo", "stevilo_objektov") else p.opis
        if p.vrednosti and p.parameter in ("etaznost", "streha_oblika", "kritina"):
            zahteva = f"{', '.join(p.vrednosti)} – {p.opis}"
        vrstice.append({"parameter": p.parameter, "oznaka": OZNAKE.get(p.parameter, p.parameter), "objekt": vr,
                        "zahteva": zahteva, "velja_za": p.velja_za, "clen": p.clen, "dokument": p.dokument,
                        "ocena": oc, "opomba": op})

    red = {"krsi": 0, "preveri": 1, "ok": 2}
    vrstice.sort(key=lambda v: red[v["ocena"]])
    if any(v["ocena"] == "krsi" for v in vrstice):
        skupno = "ni skladno"
    elif any(v["ocena"] == "preveri" for v in vrstice):
        skupno = "skladno s pridržki"
    else:
        skupno = "skladno"
    return {"skupna_ocena": skupno, "stavbni_del_m2": stavbni, "vrstice": vrstice,
            "stevilo": {k: sum(v["ocena"] == k for v in vrstice) for k in red}}

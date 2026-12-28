"""Claude prebere izsek odloka in vrne pogoje v enotni strukturi, z navedbo člena za vsak pogoj.

To je edini del faze 2, ki potrebuje presojo. Vse ostalo (iskanje EUP, izbor členov,
primerjava z objektom) je navadna koda.
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

from .pis import Parcela
from .izvlecek import Izsek

MODEL = "claude-sonnet-5-6"

# USD za milijon žetonov in za 1000 spletnih iskanj (platform.claude.com/docs/en/about-claude/pricing, 18. 12. 2026;
# Sonnet 5.6 dodan 28. 12. 2026, cena enaka kot 5.5).
# cache_zapis = 5-minutni predpomnilnik (1,25 × vhod); branje: Opus 5.5 ter Sonnet 5.5 in 5.6 0,05 ×, starejši 0,1 ×.
# Poleg izbranih modelov so v ceniku tudi nadomestni modeli (fallbacks="default"), ki lahko odgovorijo ob zavrnitvi.
CENIK = {
    "claude-sonnet-5-6": {"vhod": 2.0, "izhod": 10.0, "cache_zapis": 2.5, "cache_branje": 0.10},
    "claude-opus-5-5": {"vhod": 4.0, "izhod": 20.0, "cache_zapis": 5.0, "cache_branje": 0.20},
    "claude-sonnet-5-5": {"vhod": 2.0, "izhod": 10.0, "cache_zapis": 2.5, "cache_branje": 0.10},
    "claude-sonnet-5": {"vhod": 2.0, "izhod": 10.0, "cache_zapis": 2.5, "cache_branje": 0.20},
    "claude-opus-5": {"vhod": 5.0, "izhod": 25.0, "cache_zapis": 6.25, "cache_branje": 0.50},
    "claude-opus-4-8": {"vhod": 5.0, "izhod": 25.0, "cache_zapis": 6.25, "cache_branje": 0.50},
}
ISKANJE_USD_NA_1000 = 10.0

Parameter = Literal[
    "dopustnost_objekta", "pogoj_za_gradnjo", "visina", "etaznost", "fz", "fi", "fzp",
    "tloris_povrsina", "tloris_razmerje", "tloris_dolzina", "tloris_sirina", "odmik_meja", "odmik_cesta",
    "odmik_drugo", "streha_oblika", "streha_naklon", "sleme_smer", "kritina", "napusc", "fasada",
    "kolencni_zid", "kota_pritlicja", "stevilo_objektov", "gradbena_parcela", "parkirna_mesta", "ograja",
    "oporni_zid", "raba_objekta", "drugo",
]


class Pogoj(BaseModel):
    parameter: Parameter
    opis: str = Field(description="Pogoj z lastnimi besedami, en stavek.")
    min: float | None = Field(description="Spodnja meja v enoti 'enota' ali null.")
    max: float | None = Field(description="Zgornja meja v enoti 'enota' ali null.")
    enota: str | None = Field(description="m, m2, stopinje, delez (0-1), razmerje (daljša:krajša), etaze ali null.")
    vrednosti: list[str] = Field(description="Dovoljene vrednosti, npr. ['dvokapnica'] ali ['K+P+M','K+M']; lahko prazno.")
    velja_za: str = Field(description="Za kaj velja: npr. 'zidanica na Av', 'vsi objekti v EUP SM015'.")
    clen: str = Field(description="Člen in odstavek ali alineja, npr. '108. člen, 4. alineja'.")
    dokument: int = Field(description="Številka dokumenta iz glave izseka (DOKUMENT n).")
    jasnost: Literal["jasno", "nejasno"]


class Pogoji(BaseModel):
    dopustno: Literal["da", "ne", "pogojno", "nejasno"] = Field(
        description="Ali je vrsta objekta na tej namenski rabi v tej EUP dopustna.")
    povzetek: str = Field(description="Dva do štirje stavki v slovenščini za investitorja.")
    tip_naselja_ali_enota: str | None = Field(description="Ureditvena enota ali tip zazidave, npr. 'vz – zidanice'.")
    pogoji: list[Pogoj]
    posebni_pogoji_parcele: list[str] = Field(
        description="Pogoji, ki zahtevajo podatke izven odloka (npr. velikost vinograda, soglasje soseda).")
    manjka: list[str] = Field(description="Kaj v izseku ni določeno ali ni bilo najdeno.")


SISTEM = """Si strokovnjak za slovenske občinske prostorske načrte (OPN). Iz izseka odloka izpišeš \
prostorske izvedbene pogoje (PIP), ki veljajo za dano parcelo in vrsto objekta.

Pravila:
- Upoštevaj samo besedilo izseka. Ničesar ne dodajaj iz splošnega znanja ali drugih občin.
- Posebni PIP za EUP ali ureditveno enoto imajo prednost pred splošnimi. Kasnejši dokument (sprememba) \
ima prednost pred prejšnjim (NPB ali osnovni odlok).
- Za vsak pogoj navedi člen (in odstavek ali alinejo) ter številko dokumenta. Brez vira pogoja ne navajaj.
- Če pogoj velja le za del parcele ali za določeno namensko rabo, to zapiši v 'velja_za'.
- Števila pretvori v enote: m, m2, stopinje, delež 0–1 (FZ 40 % = 0.4), razmerje stranic kot \
daljša:krajša (1:1,25 → min 1.25).
- Če je pogoj nejasen ali se izseka ne da povezati s parcelo, ga označi kot 'nejasno'.
- 'dopustno' presodi za navedeno vrsto objekta na delu parcele s stavbno namensko rabo.
- Piši v slovenščini, kratko in natančno."""


def vprasanje(parcela: Parcela, vrsta_objekta: str, izsek: Izsek) -> str:
    deli = "\n".join(
        f"- {d.raba_podrobna} ({d.opis}) v EUP {d.eup}{'/' + d.peup if d.peup else ''}: {d.povrsina_m2:.0f} m²"
        + (" – urejeno z OPPN" if d.oppn else "")
        + (f"; grafični PIP iz PIS: {d.pip_graficni}" if d.pip_graficni else "")
        for d in parcela.deli
    )
    return (
        f"Parcela {parcela.st}, k. o. {parcela.ko}, Občina {parcela.obcina}, {parcela.povrsina_m2:.0f} m².\n"
        f"Namenska raba po PIS:\n{deli}\n"
        f"Ureditvene enote in oznake iz tabel EUP: {', '.join(izsek.kljucne.get('kode_iz_tabel', [])) or 'ni podatka'}\n"
        f"Vrsta objekta: {vrsta_objekta}\n\n"
        f"Izsek odloka (izbrani členi, ne celoten odlok):\n\n{izsek.besedilo}"
    )


def strosek_usd(model: str, poraba: dict) -> float:
    c = CENIK.get(model, CENIK[MODEL])
    usd = (poraba.get("input_tokens", 0) * c["vhod"] + poraba.get("output_tokens", 0) * c["izhod"]
           + poraba.get("cache_creation_input_tokens", 0) * c["cache_zapis"]
           + poraba.get("cache_read_input_tokens", 0) * c["cache_branje"]) / 1e6
    usd += poraba.get("web_search_requests", 0) * ISKANJE_USD_NA_1000 / 1000
    return round(usd, 4)


class NapakaBranja(Exception):
    pass


def preberi(claude, parcela: Parcela, vrsta_objekta: str, izsek: Izsek, *, model: str = MODEL,
            napor: str = "medium") -> tuple[Pogoji, dict]:
    """Vrne (pogoji, poraba). Poraba vsebuje žetone in model, ki je dejansko odgovoril."""
    from .viri import sestej_porabo

    odg = claude.beta.messages.parse(
        model=model,
        max_tokens=32000,
        system=SISTEM,
        messages=[{"role": "user", "content": vprasanje(parcela, vrsta_objekta, izsek)}],
        output_format=Pogoji,
        output_config={"effort": napor},
        # ob zavrnitvi (varnostni filter) API sam ponovi zahtevo na nadomestnem modelu
        betas=["server-side-fallback-2026-07-01"],
        fallbacks="default",
    )
    if odg.stop_reason == "refusal":
        raise NapakaBranja("Branje odloka je bilo zavrnjeno.")
    if odg.stop_reason == "max_tokens" or odg.parsed_output is None:
        raise NapakaBranja("Odgovor pri branju odloka ni bil popoln.")
    poraba = sestej_porabo({}, odg.usage) | {"model": getattr(odg, "model", model)}
    return odg.parsed_output, poraba

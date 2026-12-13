"""Besedila OPN za občino: kje jih najdemo, prenos, pretvorba v besedilo in predpomnilnik.

Vrstni red virov:
  1. opn_viri v Supabase (ročno vpisani ali prej najdeni seznam dokumentov za občino);
  2. ZNANI_VIRI v kodi (preverjeni seznami, npr. Trebnje);
  3. Claude s spletnim iskanjem poišče povezave na uradne dokumente (enkrat na občino).
Dokumente nato prenese koda sama (PDF ali HTML), jih pretvori v besedilo in shrani v
vedro `opn`, da jih naslednjič ne prenaša znova.

Seznam velja, dokler PIS ne pokaže novejšega akta za parcelo ali ne mine NAJVEC_DNI.
"""

from __future__ import annotations

import hashlib
import io
import json
import re
from dataclasses import dataclass
from datetime import date, datetime, timezone
from urllib.parse import urlparse

import httpx
from bs4 import BeautifulSoup
from pypdf import PdfReader

from .pis import UA, Parcela
from .shramba import Shramba

NAJVEC_DNI = 30
NAJVEC_BAJTOV = 40 * 1024 * 1024
# s teh domen prenašamo besedila (uradni viri); občinske strani so *.si
UPANE_DOMENE = ("pisrs.si", "uradni-list.si", "eprostor.gov.si", "gov.si")

# Preverjeni viri: NPB občine (do 44/25) + kasnejše spremembe + tabele EUP.
ZNANI_VIRI: dict[int, list[dict]] = {
    130: [  # Trebnje
        {"naslov": "Odlok o OPN Občine Trebnje – neuradno prečiščeno besedilo (do Uradni list RS, št. 44/25)",
         "vrsta": "npb", "datum": "2025-07-05",
         "url": "https://trebnje.si/media/uploads/2025_JAVNE%20OBJAVE%20IN%20RAZPISI/OUP/npb.pdf"},
        {"naslov": "Priloga: Tabele 1-1 do 1-3d – enote urejanja prostora (NPB)", "vrsta": "tabela",
         "datum": "2025-07-05",
         "url": "https://trebnje.si/media/uploads/2025_JAVNE%20OBJAVE%20IN%20RAZPISI/OUP/enote%20urejanja%20prostora.pdf"},
        {"naslov": "Priloga: Tabela 3 – nezahtevni objekti (NPB)", "vrsta": "tabela", "datum": "2025-07-05",
         "url": "https://trebnje.si/media/uploads/2025_JAVNE%20OBJAVE%20IN%20RAZPISI/OUP/npb_priloga_tabela3.pdf"},
        {"naslov": "Priloga: Tabela 4 – enostavni objekti (NPB)", "vrsta": "tabela", "datum": "2025-07-05",
         "url": "https://trebnje.si/media/uploads/2025_JAVNE%20OBJAVE%20IN%20RAZPISI/OUP/npb_priloga_tabela4.pdf"},
        {"naslov": "Odlok o šestih spremembah in dopolnitvah OPN Občine Trebnje (SD OPN 6), Uradni list RS, št. 76/25",
         "vrsta": "sprememba", "datum": "2025-10-11",
         "url": "https://pisrs.si/api/datoteke/integracije/609836651"},
        {"naslov": "Odlok o osmih spremembah in dopolnitvah OPN Občine Trebnje – kratek postopek (SD OPN 8), "
                   "Uradni list RS, št. 357/26", "vrsta": "sprememba", "datum": "2026-04-29",
         "url": "https://pisrs.si/api/uradni-list/objava/u20260357.pdf"},
    ],
}


class NapakaVirov(Exception):
    pass


@dataclass
class Dokument:
    naslov: str
    vrsta: str   # npb | odlok | sprememba | tabela
    datum: str   # začetek veljavnosti (YYYY-MM-DD) ali ""
    url: str
    besedilo: str


# --------------------------------------------------------------------------- pretvorba
def _html_v_besedilo(html: str) -> str:
    s = BeautifulSoup(html, "html.parser")
    for t in s(["script", "style", "nav", "header", "footer"]):
        t.decompose()
    # vrstice tabel ohranimo skupaj (tabele EUP: oznaka | raba | ureditvena enota)
    for tr in s.find_all("tr"):
        celice = [c.get_text(" ", strip=True) for c in tr.find_all(["td", "th"])]
        tr.replace_with(s.new_string("\n" + " | ".join(c for c in celice if c) + "\n"))
    t = s.get_text("\n")
    t = re.sub(r"[ \t\xa0]+", " ", t)
    return re.sub(r"\n\s*\n+", "\n\n", t).strip()


def _pdf_v_besedilo(vsebina: bytes) -> str:
    r = PdfReader(io.BytesIO(vsebina))
    t = "\n".join((p.extract_text() or "") for p in r.pages)
    t = re.sub(r"[ \t\xa0]+", " ", t)
    return re.sub(r"\n\s*\n+", "\n\n", t).strip()


def dovoljen_url(url: str) -> bool:
    u = urlparse(url)
    if u.scheme != "https" or not u.hostname:
        return False
    h = u.hostname.lower()
    return h.endswith(".si") or any(h == d or h.endswith("." + d) for d in UPANE_DOMENE)


def prenesi_besedilo(http: httpx.Client, url: str) -> str:
    if not dovoljen_url(url):
        raise NapakaVirov(f"Vir ni z uradne slovenske domene: {url}")
    with http.stream("GET", url, headers=UA, timeout=90, follow_redirects=True) as r:
        if r.status_code != 200:
            raise NapakaVirov(f"Prenos {url}: {r.status_code}")
        deli, n = [], 0
        for kos in r.iter_bytes():
            n += len(kos)
            if n > NAJVEC_BAJTOV:
                raise NapakaVirov(f"Dokument je prevelik: {url}")
            deli.append(kos)
        vsebina, tip = b"".join(deli), r.headers.get("content-type", "")
    if vsebina[:5] == b"%PDF-" or "pdf" in tip:
        t = _pdf_v_besedilo(vsebina)
    else:
        t = _html_v_besedilo(vsebina.decode(r.encoding or "utf-8", errors="replace"))
    if len(t) < 200:
        raise NapakaVirov(f"Dokument nima berljivega besedila (morda skeniran): {url}")
    return t


# --------------------------------------------------------------------------- iskanje s Claude
ISKANJE_SISTEM = """Si pomočnik za iskanje uradnih prostorskih aktov v Sloveniji. Najdi besedila, \
ki skupaj tvorijo VELJAVNI odlok o občinskem prostorskem načrtu (OPN) dane občine, z vsemi spremembami.

Iščeš (po prednosti):
1. zadnje neuradno prečiščeno besedilo (NPB) odloka o OPN: na spletni strani občine (rubrika prostorski akti) \
ali na pisrs.si (povezave https://pisrs.si/api/datoteke/integracije/...);
2. vse spremembe in dopolnitve, tehnične popravke in obvezne razlage, objavljene PO datumu, do katerega sega NPB \
(besedilo na pisrs.si, uradni-list.si ali PDF Uradnega lista https://pisrs.si/api/uradni-list/objava/...);
3. priloge s tabelami enot urejanja prostora (EUP), če niso v besedilu odloka.
Če NPB ni, vrni osnovni odlok in vse spremembe po vrsti.

Vrni SAMO povezave do dokumentov (PDF ali HTML z besedilom), ne do iskalnikov ali kazal. \
Ne izmišljuj povezav: navedi le tiste, ki si jih videl v rezultatih iskanja ali na prebranih straneh.

Na koncu odgovori z enim blokom ```json``` oblike:
{"dokumenti": [{"naslov": "...", "vrsta": "npb|odlok|sprememba|tabela", "datum": "YYYY-MM-DD ali prazno", "url": "https://..."}],
 "opomba": "kratko, kaj manjka ali je negotovo"}"""


def _json_iz_odgovora(besedilo: str) -> dict:
    m = re.findall(r"```json\s*(\{.*?\})\s*```", besedilo, re.S)
    if not m:
        m = re.findall(r"(\{\s*\"dokumenti\".*\})", besedilo, re.S)
    if not m:
        raise NapakaVirov("Iskanje virov ni vrnilo seznama dokumentov.")
    return json.loads(m[-1])


def poisci_s_claude(claude, model: str, parcela: Parcela) -> tuple[list[dict], str, dict]:
    """Claude s spletnim iskanjem vrne seznam dokumentov. Vrne (dokumenti, opomba, poraba)."""
    akti = "; ".join(f"{a.naziv} (velja od {a.datum_veljavnosti})" for a in parcela.akti) or "ni podatka"
    vprasanje = (f"Občina: {parcela.obcina}.\nNajnovejši akt, ki ga PIS kaže za parcelo: {akti}.\n"
                 f"Poišči dokumente za veljavni Odlok o občinskem prostorskem načrtu Občine {parcela.obcina}.")
    sporocila = [{"role": "user", "content": vprasanje}]
    orodja = [
        {"type": "web_search_20260318", "name": "web_search", "max_uses": 6, "user_location": {
            "type": "approximate", "country": "SI"}},
        {"type": "web_fetch_20260318", "name": "web_fetch", "max_uses": 6, "max_content_tokens": 20000},
    ]
    poraba: dict = {}
    for _ in range(4):  # pause_turn: strežniška orodja lahko zahtevajo nadaljevanje
        odg = claude.messages.create(model=model, max_tokens=8000, system=ISKANJE_SISTEM, messages=sporocila,
                                     tools=orodja, output_config={"effort": "low"})
        poraba = sestej_porabo(poraba, odg.usage)
        if odg.stop_reason != "pause_turn":
            break
        sporocila = sporocila[:1] + [{"role": "assistant", "content": odg.content}]
    if odg.stop_reason == "refusal":
        raise NapakaVirov("Iskanje virov je bilo zavrnjeno.")
    besedilo = "\n".join(b.text for b in odg.content if getattr(b, "type", "") == "text")
    j = _json_iz_odgovora(besedilo)
    dok = [d for d in j.get("dokumenti", []) if isinstance(d, dict) and dovoljen_url(str(d.get("url", "")))]
    if not dok:
        raise NapakaVirov(f"Za Občino {parcela.obcina} nisem našel besedila OPN. {j.get('opomba', '')}".strip())
    return dok, str(j.get("opomba", "")), poraba


def sestej_porabo(a: dict, usage) -> dict:
    """Sešteje porabo (žetoni, iskanja) iz več klicev."""
    if usage is None:
        return a
    b = dict(a)
    for k in ("input_tokens", "output_tokens", "cache_creation_input_tokens", "cache_read_input_tokens"):
        b[k] = b.get(k, 0) + int(getattr(usage, k, 0) or 0)
    st = getattr(usage, "server_tool_use", None)
    if st is not None:
        b["web_search_requests"] = b.get("web_search_requests", 0) + int(getattr(st, "web_search_requests", 0) or 0)
        b["web_fetch_requests"] = b.get("web_fetch_requests", 0) + int(getattr(st, "web_fetch_requests", 0) or 0)
    return b


# --------------------------------------------------------------------------- glavna funkcija
def _zastarelo(zapis: dict, parcela: Parcela) -> bool:
    if zapis.get("vir") == "rocno":
        return False
    najnovejsi = max((a.datum_veljavnosti for a in parcela.akti), default="")
    if najnovejsi and najnovejsi > (zapis.get("najnovejsi_akt") or ""):
        return True
    try:
        pregledano = datetime.fromisoformat(zapis["pregledano"]).date()
    except (KeyError, TypeError, ValueError):
        return True
    return (date.today() - pregledano).days > NAJVEC_DNI


def pot_besedila(obcina_sifra: int, url: str) -> str:
    return f"{obcina_sifra}/{hashlib.sha256(url.encode()).hexdigest()[:20]}.txt"


def dokumenti_obcine(http: httpx.Client, shramba: Shramba, parcela: Parcela, *, claude=None,
                     model: str = "") -> tuple[dict, list[Dokument], dict]:
    """Vrne (zapis virov, dokumenti z besedilom, poraba za iskanje)."""
    zapis = shramba.viri(parcela.obcina_sifra)
    poraba: dict = {}
    if zapis is None or _zastarelo(zapis, parcela):
        znani = ZNANI_VIRI.get(parcela.obcina_sifra)
        najnovejsi = max((a.datum_veljavnosti for a in parcela.akti), default="")
        if znani and (claude is None or max(d["datum"] for d in znani) >= najnovejsi):
            seznam, vir, opomba = znani, "znani", ""
        elif claude is not None:
            seznam, opomba, poraba = poisci_s_claude(claude, model, parcela)
            vir = "claude_iskanje"
        elif zapis is not None:
            seznam, vir, opomba = zapis["dokumenti"], zapis.get("vir", ""), zapis.get("opomba", "")
        else:
            raise NapakaVirov(f"Za Občino {parcela.obcina} še nimamo virov OPN, iskanje pa ni nastavljeno "
                              "(manjka ANTHROPIC_API_KEY).")
        zapis = {
            "obcina_sifra": parcela.obcina_sifra, "obcina": parcela.obcina, "vir": vir,
            "dokumenti": sorted(seznam, key=lambda d: (d.get("vrsta") != "npb", d.get("datum") or "")),
            "opomba": opomba,
            "najnovejsi_akt": max((a.datum_veljavnosti for a in parcela.akti), default=""),
            "pregledano": datetime.now(timezone.utc).isoformat(),
        }
        shramba.shrani_vire(zapis)

    dokumenti, napake = [], []
    for d in zapis["dokumenti"]:
        pot = pot_besedila(parcela.obcina_sifra, d["url"])
        t = shramba.besedilo(pot)
        if t is None:
            try:
                t = prenesi_besedilo(http, d["url"])
            except (NapakaVirov, httpx.HTTPError) as e:
                napake.append(f"{d.get('naslov', d['url'])}: {e}")
                continue
            shramba.shrani_besedilo(pot, t)
        dokumenti.append(Dokument(d.get("naslov", ""), d.get("vrsta", ""), d.get("datum", ""), d["url"], t))
    if not any(x.vrsta in ("npb", "odlok") for x in dokumenti):
        raise NapakaVirov("Besedila odloka o OPN ni bilo mogoče prenesti. " + "; ".join(napake))
    if napake:
        zapis = zapis | {"napake_prenosa": napake}
    return zapis, dokumenti, poraba

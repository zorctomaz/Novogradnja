"""Vrsta »zgradi«: Claude po postopku /zgradi1 napiše 3D predstavitev objekta na parceli stranke.

Koda pripravi podatke (teren, OPN), Claude zasnuje objekt in napiše stran, koda preveri stran
in vstavi teren.
"""

from __future__ import annotations

import base64
import json
import logging
import random
import re
import time
from pathlib import Path

from ..napake import NapakaObdelave
from ..opn.branje import strosek_usd
from ..opn.viri import sestej_porabo
from . import nacrt as nc
from .dostop import lege_z_dostopom

log = logging.getLogger(__name__)
MAPA = Path(__file__).parent
MESTO = "/*TEREN*/null"


class NapakaZgradi(NapakaObdelave):
    pass


def navodila() -> str:
    return (MAPA / "navodila.md").read_text(encoding="utf-8")


def primer() -> str:
    return (MAPA / "primer.html").read_text(encoding="utf-8")


def dodaj_gradnike(html: str, imena: tuple[str, ...] = ("frcada", "steber")) -> str:
    """V starejšo stran doda gradnike, ki jih še nima (z odvisnostmi). Funkcije v modulu veljajo povsod, zato gredo na konec."""
    vir = (MAPA / "gradniki.js").read_text(encoding="utf-8")
    funkcije = {m[1]: m[0].rstrip() for m in re.finditer(r"^function (\w+)\(.*?(?=^(?:function|//|const|let) |\Z)", vir, re.S | re.M)}
    opisi = {k: re.search(rf"((?:^//[^\n]*\n)+)function {k}\(", vir, re.M) for k in imena}
    dodaj, vrsta = [], list(imena)
    while vrsta:
        k = vrsta.pop()
        if k in dodaj or re.search(rf"\bfunction {k}\(|\b(?:const|let|var) {k}\s*=", html):
            continue
        dodaj.append(k)
        vrsta += [x for x in funkcije if x != k and re.search(rf"\b{x}\(", funkcije[k])]
    i, j = html.find('<script type="module">'), html.rfind("</script>")
    if not dodaj or i < 0 or j < i:
        return html
    koda = "".join((opisi[k][1] if opisi.get(k) else "") + funkcije[k] + "\n" for k in funkcije if k in dodaj)
    return html[:j].rstrip() + "\n" + koda + html[j:]


def vrsta_rabe(vhod: dict) -> str:
    v = str((vhod.get("objekt") or {}).get("vrsta") or "").lower()
    if re.search(r"zidanic|vinsk", v + " " + " ".join(vhod.get("zelje") or []).lower()):
        return "zidanica"
    return "industrijski" if re.search(r"industr|poslov|hala|sklad|proizvod|delavnic", v) else "hiša"


def smeri_zasnove(vhod: dict, n: int = 4, izbor=random) -> list[dict]:
    """Nekaj naključnih smeri zasnove za to rabo. Brez naključja Claude ob podobnih podatkih vedno izbere isto
    obliko; vsaj dve sta z dvokapnico, ker jo OPN pogosto zahteva."""
    vse = [z for z in json.loads((MAPA / "zasnove.json").read_text(encoding="utf-8")) if vrsta_rabe(vhod) in z["raba"]]
    dvo = [z for z in vse if z["streha"].startswith("dvokapnica")]
    izbrane = izbor.sample(dvo, min(2, len(dvo)))
    ostale = [z for z in vse if z not in izbrane]
    izbrane += izbor.sample(ostale, min(n - len(izbrane), len(ostale)))
    izbor.shuffle(izbrane)
    return [{k: v for k, v in z.items() if k != "raba"} for z in izbrane]


def vrsta_slike(b: bytes) -> str | None:
    """Vrsta slike po vsebini; None, če to ni slika, ki jo Claude zna brati."""
    if b.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if b.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    return "image/webp" if b[:4] == b"RIFF" and b[8:12] == b"WEBP" else None


def vsebina(besedilo: str, slike: list[bytes]) -> str | list[dict]:
    """Vsebina uporabniškega sporočila: slike primera pred besedilom."""
    bloki = []
    for i, b in enumerate(slike, 1):
        mime = vrsta_slike(b)
        if not mime:
            raise NapakaZgradi(f"Slika primera {i} ni v obliki JPEG, PNG ali WebP.")
        bloki += [{"type": "text", "text": f"Slika primera {i}:"},
                  {"type": "image", "source": {"type": "base64", "media_type": mime, "data": base64.b64encode(b).decode()}}]
    return [*bloki, {"type": "text", "text": besedilo}] if bloki else besedilo


def _vzorec_visin(T: dict, korak: float = 4.0, rob: float = 12.0) -> dict:
    """Groba mreža naravnih višin (m n. m.) okoli zazidljivega dela, da Claude oceni padec čez tloris."""
    G = T["grid"]
    h, nx, ny = G["h"], G["nx"], G["ny"]

    def hn(x, z):
        fx, fy = x - G["x0"], G["z0"] - z
        i = min(max(int(fx // 1), 0), nx - 2)
        j = min(max(int(fy // 1), 0), ny - 2)
        tx, ty = fx - i, fy - j
        v = (h[j * nx + i] * (1 - tx) * (1 - ty) + h[j * nx + i + 1] * tx * (1 - ty)
             + h[(j + 1) * nx + i] * (1 - tx) * ty + h[(j + 1) * nx + i + 1] * tx * ty)
        return round(T["floor"] + v / 100, 2)

    obris = T.get("zone") or T.get("parcel") or [[0, 0]]
    xs = [p[0] for p in obris]
    zs = [p[1] for p in obris]
    x0, x1 = min(xs) - rob, max(xs) + rob
    z0, z1 = min(zs) - rob, max(zs) + rob
    xi = [round(x0 + k * korak, 1) for k in range(int((x1 - x0) / korak) + 1)]
    zi = [round(z0 + k * korak, 1) for k in range(int((z1 - z0) / korak) + 1)]
    return {"x": xi, "z": zi, "visine_m_nm": [[hn(x, z) for x in xi] for z in zi]}


def sporocilo(T: dict, opn: dict | None, vhod: dict, st_slik: int = 0, lege_dostop: tuple | None = None) -> str:
    """Podatki naloge za Claude (za načrt in za stran): vse razen mreže terena. lege_dostop: že izračunan izid lege_z_dostopom."""
    parcela = {k: T.get(k) for k in ("ko", "st", "area", "naklon", "az", "floor", "zone_m2", "raba", "hmin", "hmax")}
    parcela["parcel"] = T.get("parcel")
    parcela["zone"] = T.get("zone")
    parcela["okoliske_stavbe"] = [{"p": b["p"], "tem": b["tem"], "slem": b["slem"],
                                   "na_parceli": bool(b.get("na_parceli"))} for b in T.get("bld", [])][:40]
    parcela["ceste"] = T.get("roads", [])
    deli = [
        "## Parcela (s strežnika)\n" + json.dumps(parcela, ensure_ascii=False),
        "## Naravni teren, vzorec na 4 m (za oceno padca; celoten teren vstavi strežnik)\n"
        + json.dumps(_vzorec_visin(T), ensure_ascii=False),
    ]
    lege, dostop = lege_dostop or lege_z_dostopom(T, opn)
    if lege:
        deli.append("## Možne lege (izračunala koda; ovoj je v celoti v zazidljivem delu)\n"
                    + json.dumps(lege, ensure_ascii=False))
    deli.append("## Dostop z avtom (izračunala koda; naklon do 15 %, škarpa do 1,5 m, zavoji za osebni avto; os: [x, z, kota m n. m.])\n"
                + json.dumps(dostop, ensure_ascii=False))
    if opn:
        deli.append("## Pogoji OPN (strežnik, s členi)\n" + json.dumps(opn, ensure_ascii=False))
    else:
        deli.append("## Pogoji OPN\nNi podatkov (strežnik pogojev ni našel). Uporabi zmerne privzete "
                    "vrednosti in v legendi napiši, da je treba pogoje OPN še preveriti.")
    deli.append("## Projekt stranke\n" + json.dumps(vhod, ensure_ascii=False))
    if st_slik:
        deli.append(f"## Primer objekta\nStranka je priložila slike primera ({st_slik}). Zunanji izgled naj jim bo dokaj podoben "
                    "(glej Arhitektura, vrstni red odločanja).")
    deli.append("## Smeri zasnove za to gradnjo (izberi eno; zgled in želje stranke imajo prednost)\n"
                + json.dumps(smeri_zasnove(vhod), ensure_ascii=False))
    return "\n\n".join(deli)


def _izlusci_html(besedilo: str) -> str:
    s = besedilo.strip()
    m = re.search(r"```(?:html)?\s*\n(.*?)```", s, re.S)
    if m and "<html" in m.group(1).lower():
        s = m.group(1).strip()
    i = s.lower().find("<!doctype html")
    if i < 0:
        i = s.lower().find("<html")
    if i < 0:
        raise NapakaZgradi("Odgovor ne vsebuje HTML dokumenta.")
    j = s.lower().rfind("</html>")
    if j >= 0:
        return s[i:j + 7]
    # </html> in </body> sta v HTML neobvezna (primer ju nima); stran pa mora končati skripto
    k = s.lower().rfind("</script>")
    if k < 0 or s[k + 9:].strip():
        raise NapakaZgradi("HTML dokument ni zaključen.")
    return s[i:k + 9]


def preveri_stran(html: str) -> list[str]:
    """Hitre strukturne preverbe; vrne seznam težav (prazen = v redu)."""
    tezave = []
    if html.count(MESTO) != 1:
        tezave.append(f"mesto za teren {MESTO} se pojavi {html.count(MESTO)}-krat (pričakovano 1)")
    if "three@0.160.0" not in html:
        tezave.append("ni uvoza three@0.160.0")
    if '<script type="module">' not in html:
        tezave.append("ni modula s kodo")
    if html.count("<script") != html.count("</script>"):
        tezave.append("neuravnotežene oznake <script>")
    return tezave


def vstavi(html: str, T: dict) -> str:
    return html.replace(MESTO, json.dumps(T, ensure_ascii=False, separators=(",", ":")), 1)


def napisi(claude, T: dict, opn: dict | None, vhod: dict, *, model: str, napor: str,
           max_tokens: int = 100_000, slike: list[bytes] | None = None) -> tuple[str, dict, dict]:
    """Claude napiše načrt, koda preveri njegovo logiko, nato Claude po njem napiše stran.
    Vrne (html brez terena, strošek, izid preverbe načrta)."""
    zacetek = time.monotonic()
    lege, dostop = lege_z_dostopom(T, opn)
    podatki = sporocilo(T, opn, vhod, len(slike or []), (lege, dostop))
    seznam = (lege or {}).get("lege") or []
    nacrt, napake, poraba_nacrta = nc.naredi(claude, vsebina(podatki + "\n\nNapiši načrt objekta.", slike or []), seznam, T, dostop, opn, vhod,
                                             model=model, napor=napor)
    izid = {"narejen": nacrt is not None, "napake": napake}
    if nacrt:
        podatki += "\n\n" + nc.za_stran(nacrt, napake, seznam[nacrt.lega] if seznam else None)
    podatki += "\n\nNapiši celotno stran zdaj. Odgovor je samo HTML dokument."
    sistem = [
        {"type": "text", "text": navodila()},
        {"type": "text", "text": "# Primer strani (zidanica na parceli 861; teren izpuščen)\n\n" + primer(),
         "cache_control": {"type": "ephemeral"}},
    ]
    with claude.beta.messages.stream(
        model=model,
        max_tokens=max_tokens,
        system=sistem,
        messages=[{"role": "user", "content": vsebina(podatki, slike or [])}],
        thinking={"type": "adaptive"},
        output_config={"effort": napor},
        # ob zavrnitvi (varnostni filter) API sam ponovi zahtevo na nadomestnem modelu
        betas=["server-side-fallback-2026-07-01"],
        fallbacks="default",
    ) as tok:
        odg = tok.get_final_message()
    poraba = sestej_porabo(poraba_nacrta, odg.usage) | {"model": getattr(odg, "model", model)}
    strosek = {
        "model": poraba["model"],
        "vhod": poraba.get("input_tokens", 0) + poraba.get("cache_creation_input_tokens", 0)
        + poraba.get("cache_read_input_tokens", 0),
        "izhod": poraba.get("output_tokens", 0),
        "poraba": poraba,
        "skupaj_usd": strosek_usd(poraba["model"], poraba),
        "cas_s": round(time.monotonic() - zacetek, 1),
    }
    if odg.stop_reason == "refusal":
        raise NapakaZgradi("Izdelava strani je bila zavrnjena.")
    besedilo = "".join(b.text for b in odg.content if getattr(b, "type", "") == "text")
    if odg.stop_reason == "max_tokens" and "</html>" not in besedilo.lower():
        # koliko izhoda je šlo za stran (≈ 3,5 znaka na žeton); ostalo je porabilo razmišljanje
        stran_z = round(len(besedilo) / 3.5)
        # številke gredo le v dnevnik: besedilo napake vidi uporabnik na strani
        log.warning("stran ni dokončana: %s izhodnih žetonov, od tega stran ≈ %s; %.2f USD",
                    strosek["izhod"], stran_z, strosek["skupaj_usd"])
        raise NapakaZgradi("Stran ni bila dokončana, ker je bil odgovor predolg.")
    html = _izlusci_html(besedilo)
    tezave = preveri_stran(html)
    if tezave:
        log.warning("stran ni prestala preverbe: %.2f USD", strosek["skupaj_usd"])
        raise NapakaZgradi("Stran ni prestala preverbe: " + "; ".join(tezave))
    if nacrt:
        izid["manjka"] = nc.manjkajoci(html, nacrt)
        html = nc.vpisi(html, nacrt)
    return html, strosek, izid

"""Popravek obstoječe gradnje iste parcele: Claude spremeni le zahtevano, ostalo ostane.

Nacrt za vsak del opravila pove, ali gre za polno gradnjo, popravek ali prenos brez sprememb.
Izhodišče je zadnja končana obdelava iste vrste za isto parcelo v istem projektu ali tista, ki jo
opravilo izrecno navede: vhod["popravek"] = {"osnova": "<id obdelave>", "popravki": ["…"]}.
Spremembe s plošče »Vrt« (vhod["vrt"], v popravkih zapisane s predpono NASTAVITVE_VRTA) uveljavi koda brez Claude.
vhod["znova"] = true zahteva polno gradnjo.
"""

from __future__ import annotations

import json
import re
import time
from dataclasses import dataclass, field
from datetime import datetime
from types import SimpleNamespace as NS
from typing import Annotated

from pydantic import BaseModel, Field, create_model

from app import sadovnjak, zgradi
from app.zgradi import dostop
from app.zgradi import nacrt as nc
from app.napake import NapakaObdelave
from app.opn.branje import strosek_usd
from app.opn.viri import sestej_porabo
from app.vrste import VRSTE, Rezultat

POLNA, POPRAVEK, PRENOS = "polna", "popravek", "prenos"
NASTAVITVE_VRTA = "Nastavitve vrta: "  # ista predpona je v js/vrt-nastavitve.js
NAJVEC_ZELJA = 40  # moj.html pošlje zadnjih 40 želja; starejše niso odstranjene, le izpuščene


class BrezSprememb(Exception):
    """Zahtevana sprememba tega dela ne zadeva; ostane prejšnja različica."""

    def __init__(self, zetoni: int, porocilo: dict | None = None):
        super().__init__("brez sprememb")
        self.zetoni, self.porocilo = zetoni, porocilo


@dataclass
class Nacrt:
    nacin: str
    osnova: dict | None = None  # {id, vrsta, vhod, datoteke}
    spremembe: list[str] = field(default_factory=list)
    izrecno: bool = False  # del je izbral uporabnik, zato presoja, ali ga zadeva, ni potrebna

    @property
    def nastavitve_vrta(self) -> bool:
        return any(s.startswith(NASTAVITVE_VRTA) for s in self.spremembe)

    @property
    def za_claude(self) -> list[str]:
        return [s for s in self.spremembe if not s.startswith(NASTAVITVE_VRTA)]


# ---------------------------------------------------------------- zaznava

def parcela(vhod: dict) -> tuple[str, str]:
    """»1432 Korita« in »1432« sta ista k. o."""
    ko = str(vhod.get("ko") or "").strip().lower()
    m = re.search(r"\d{3,4}", ko)
    return (m.group(0) if m else ko, str(vhod.get("st") or "").strip())


def _razlike(staro, novo, pot: str) -> list[str]:
    if staro == novo:
        return []
    if isinstance(staro, dict) and isinstance(novo, dict):
        return [r for k in {**staro, **novo} for r in _razlike(staro.get(k), novo.get(k), f"{pot}.{k}")]
    return [f"{pot}: {json.dumps(staro, ensure_ascii=False)} → {json.dumps(novo, ensure_ascii=False)}"]


def spremembe(vrsta: str, staro: dict, novo: dict) -> list[str]:
    """Kaj se je v podatkih projekta spremenilo od izhodišča (prazno = nič)."""
    a, b = (VRSTE[vrsta].vhod.model_validate(x).model_dump() for x in (staro, novo))
    for x in (a, b):  # nastavitve vrta 3D modela ne zadevajo, pri vrtu pa jih je zamenjal ključ »vrt«
        projekt = x.get("projekt") or {}
        if vrsta == "zgradi":
            projekt.pop("sadovnjak", None)
        elif b.get("vrt") and isinstance(projekt.get("sadovnjak"), dict):
            projekt["sadovnjak"] = {k: v for k, v in projekt["sadovnjak"].items() if k not in ("delez", "jarki", "meja")} or None
            projekt = {k: v for k, v in projekt.items() if v is not None}
            x["projekt"] = projekt
    za, zb = a.get("zelje", []), b.get("zelje", [])
    s = [f"nova želja: {z}" for z in zb if z not in za]
    if len(zb) < NAJVEC_ZELJA:
        s += [f"umaknjena želja (naj ne velja več): {z}" for z in za if z not in zb]
    for k in ("objekt", "projekt"):
        s += _razlike(a.get(k), b.get(k), k)
    if vrsta == "sadovnjak" and b.get("vrt") and a.get("vrt") != b["vrt"]:
        s.append(NASTAVITVE_VRTA + "spremenjene")
    return s


def _zadnji_popravek(osnova: dict, iste: list[dict], poslano: str | None) -> dict:
    """Če je bil prejšnji popravek iste različice končan šele po oddaji tega, se gradi na njem, da se ne izgubi."""
    while poslano:
        nov = next((o for o in iste if (o["vhod"].get("popravek") or {}).get("osnova") == osnova["id"] and o.get("konec")
                    and datetime.fromisoformat(o["konec"]) > datetime.fromisoformat(poslano)), None)
        if not nov:
            break
        osnova = nov
    return osnova


def nacrtuj(vhodi: dict, prejsnje: list[dict], poslano: str | None = None) -> dict[str, Nacrt]:
    """prejsnje: končane obdelave projekta, najnovejša prva; poslano: kdaj je uporabnik oddal opravilo."""
    nacrti = {}
    for vrsta, vhod in vhodi.items():
        iste = [o for o in prejsnje if o["vrsta"] == vrsta and parcela(o["vhod"]) == parcela(vhod)]
        izrecni = vhod.get("popravek")
        if izrecni:
            osnova = next((o for o in iste if o["id"] == izrecni.get("osnova")), None)
            besedila = [str(x).strip() for x in izrecni.get("popravki") or [] if str(x).strip()]
            if not osnova or not besedila:
                raise NapakaObdelave("Različice, ki naj se popravi, za to parcelo ni več ali pa popravek nima besedila.")
            nacrti[vrsta] = Nacrt(POPRAVEK, _zadnji_popravek(osnova, iste, poslano), besedila, izrecno=True)
            continue
        if vhod.get("znova") or not iste:
            nacrti[vrsta] = Nacrt(POLNA)
            continue
        s = spremembe(vrsta, iste[0]["vhod"], vhod)
        # pogoje OPN bere predpomnilnik; nova slika primera in druga vrsta objekta sta nova zasnova in ne popravek
        nov_zgled = set(vhod.get("vzori") or []) - set(iste[0]["vhod"].get("vzori") or [])
        if vrsta == "zgradi" and nov_zgled:
            nacrti[vrsta] = Nacrt(POLNA)
        elif s and (vrsta == "opn" or any(x.startswith("objekt.vrsta:") for x in s)):
            nacrti[vrsta] = Nacrt(POLNA)
        else:
            nacrti[vrsta] = Nacrt(POPRAVEK if s else PRENOS, iste[0], s)
    return nacrti


class Zadeva(BaseModel):
    zgradi: bool = Field(description="sprememba vpliva na 3D model objekta, notranjost, teren ali okolico; "
                                     "sadovnjak, gozdni vrt in sajenje rastlin niso del tega modela")
    sadovnjak: bool = Field(description="sprememba vpliva na sadovnjak ali gozdni vrt: izbor ali postavitev rastlin")


def izloci_nezadete(claude, nacrti: dict[str, Nacrt], *, model: str) -> None:
    """Kratko vprašanje, katerega dela se spremembe tičejo, da se cel 3D model ne bere zaradi želje o vrtu."""
    odprti = {k: n for k, n in nacrti.items() if n.nacin == POPRAVEK and not n.izrecno and not n.nastavitve_vrta
              and not any(s.startswith("objekt.") for s in n.spremembe)}
    if not odprti:
        return
    try:
        odg = claude.beta.messages.parse(
            model=model, max_tokens=1000, output_format=Zadeva, output_config={"effort": "low"},
            system="Projekt ima dva dela: »zgradi« (3D model objekta na parceli) in »sadovnjak« (gozdni vrt: izbor "
                   "rastlin in njihova postavitev na parceli). Presodi, na katera dela vplivajo naštete spremembe. V dvomu odgovori true.",
            messages=[{"role": "user", "content": json.dumps({k: n.spremembe for k, n in odprti.items()}, ensure_ascii=False)}])
        z = odg.parsed_output
    except NapakaObdelave:
        return
    for k, n in odprti.items():
        if z and not getattr(z, k):
            n.nacin = PRENOS


# ---------------------------------------------------------------- 3D model

NAVODILA_ZGRADI = """Si razvijalec interaktivne 3D predstavitve objekta (ena HTML stran s Three.js, v slovenščini).
Dobiš obstoječo, delujočo stran in seznam zahtevanih sprememb. Spremeni SAMO, kar je zahtevano, in tisto, kar je od
tega neposredno odvisno (mere, površine, napisi, legenda, tabela skladnosti z OPN). Vse drugo pusti natanko tako, kot je.
Če bi sprememba kršila pogoje OPN iz tabele na strani, naredi najbližjo skladno različico in to napiši v legendi.
Če sprememba premakne ali zasuka objekt, zasukaj celo hišo in ne le strehe, cel tloris z balkonom in teraso pa mora
ostati v zazidljivem delu (zone). Obstoječo stavbo, ki bi bila napoti, odstrani in na to opozori na 3D modelu in v legendi.
Oprema ne sme zapirati vrat, prehodov in oken: pred vrati ostane na obeh straneh vsaj 0,9 m prostora.
Vsak dodan ali spremenjen del naredi tako, kot bi ga zgradili v resnici, in pravilno od zunaj in od znotraj:
- frčada prebije streho: `frcada(...)` za klicem `streha(...)`, nikoli škatla na strešnikih. Čelo je v ravnini fasade ali do 0,5 m za njo,
  spodnji rob okna 0,9 do 1,3 m nad tlemi mansarde (`tla`), za njo je odprt prostor brez predelne stene, stropa ali omare. Če stran strehe ne
  naredi s `streha`, podaj S={visina:(x,z)=>spodnji rob strehe, sleme, deb}. Staro napačno frčado v celoti odstrani;
- strešno okno leži v odprtini, ki jo naredi `izreziStreho(...)`;
- steber (`steber(...)`) stoji na tleh, temelju ali vezni gredi in sega do grede ali strehe, greda je podprta na obeh koncih,
  previs brez stebrov sega največ 2 m, nič ne visi v zraku;
- vsaka zunanja vrata se odpirajo na tla, teraso ali podest v isti višini, ne v prazno in ne v zemljo;
- hiše ne vkopavaj, razen če stranka izrecno želi klet: razliko v terenu reši s škarpo (brežina ali oporni zid do 1,5 m).
Garaža sme biti v modelu samo, če razdelek »Dostop z avtom« pravi `garaza_dovoljena: true`. Takrat so garažna vrata (`garaznaVrata`, vsaj
2,5 × 2,1 m, za njimi 5 m prostora) na koncu poti `dovoz.os` ([x, z, kota m n. m.] v svetovnih oseh), tla garaže v višini zadnje točke, dovoz pa
narediš z `const DOVOZ=pripraviDovoz({os:...},D.floor)` pred terenom, `poDovozu(y,x,z,DOVOZ)` v `hMod` pred znižanjem pod objektom in
`narisiDovoz(scene,DOVOZ,hMod,material)` po definiciji materialov. Če ni dovoljena, garažo z vrati in napisi odstrani ali prostoru spremeni
namen (shramba, delavnica; vrata zamenjaj z oknom ali navadnimi vrati), v legendi povej razlog in ponudi `parkirisce`, če je navedeno. Izjema: če
stranka sama opiše dostop, ki ga podatki ne poznajo, dovoz izpelji od tam (naklon do 15 %, polmer zavojev 5 m) in dodaj `poStranki:true`.
Mesto `/*TEREN*/null` pusti pri miru: tja koda vstavi teren.

Odgovori samo z zamenjavami in poročilom, brez druge razlage in brez oznak ```. Vsaka ima natanko to obliko:
<<<<<<< ISCI
vrstice, dobesedno prepisane iz strani
=======
nove vrstice
>>>>>>> ZAMENJAJ

Pri daljšem opisu pojdi skozi vse zahteve po vrsti. Sprememba napisa ali legende ni izvedba zahteve: šteje le, kar se vidi v modelu.
Za zamenjavami dodaj poročilo za stranko, vsako zahtevo v svojo vrstico, s kratkimi vsakdanjimi besedami:
IZVEDENO: kaj je v modelu zdaj drugače
NI IZVEDENO: katera zahteva ni uresničena ali je le delno, in zakaj (npr. zahteva nov tloris, krši OPN, velja za drugo parcelo)
Zahtev, ki jih je izpolnjevala že prejšnja stran, ne naštevaj.

Besedilo za ISCI se mora v strani pojaviti natanko enkrat; naj bo čim krajše, a enolično. Zamenjave se izvedejo po
vrsti in se ne smejo prekrivati. Nove spremenljivke definiraj pred uporabo. Če nobena sprememba te strani ne zadeva,
namesto zamenjav napiši: BREZ SPREMEMB
in pod to vrstice NI IZVEDENO.
Gozdnega vrta (drevja, grmov in zelišč ob objektu) ne riši in ne popravljaj: zasnuje ga ločen del s seznamom rastlin."""

# pri teh spremembah dobi stran gradnike za frčado in steber, če jih še nima
KONSTRUKCIJA = re.compile(r"fr[cč]ad|streh|stre[sš]n|mansard|podstre[sš]|steb|nosil|gred|okn|balkon|previs|nadstre[sš]|teras|v zraku", re.I)

BLOK = re.compile(r"^<{7} ISCI\n(.*?)\n={7}\n(.*?)\n?^>{7} ZAMENJAJ\s*$", re.S | re.M)


POROCILO = re.compile(r"^[ \t*-]*(NI )?IZVEDENO:[ \t*]*(\S.*)$", re.M)


def porocilo(odgovor: str) -> dict:
    """Kaj je Claude po svojih besedah spremenil in česa ni mogel; stranka to vidi ob koncu popravka."""
    vrstice = POROCILO.findall(BLOK.sub("", odgovor.replace("\r\n", "\n")))
    return {"izvedeno": [b.strip()[:300] for ni, b in vrstice if not ni][:40],
            "neizvedeno": [b.strip()[:300] for ni, b in vrstice if ni][:40]}


def izlusci_teren(html: str) -> tuple[str, dict]:
    """Iz končane strani odstrani teren in (v starejših straneh) oznako stroška; vrne (stran z mestom za teren, teren)."""
    m = re.search(r"\bTEREN\s*=\s*(?=\{)", html)
    if not m:
        raise NapakaObdelave("v prejšnji strani ni podatkov o terenu")
    T, konec = json.JSONDecoder().raw_decode(html, m.end())
    html = html[:m.end()] + zgradi.MESTO + html[konec:]
    return re.sub(r'<div id="ng-cena".*?</div>', "", html, flags=re.S), T


def uporabi(html: str, odgovor: str) -> tuple[str, list[str]]:
    """Izvede zamenjave; vrne (stran, težave). Ob težavah stran ni uporabna."""
    bloki = BLOK.findall(odgovor.replace("\r\n", "\n"))
    if not bloki or len(bloki) != odgovor.count("<<<<<<< ISCI"):
        return html, ["odgovor nima pravilno zapisanih zamenjav"]
    tezave = []
    for isci, novo in bloki:
        n = html.count(isci)
        if n == 1:
            html = html.replace(isci, novo, 1)
        else:
            tezave.append(f"besedilo ISCI se pojavi {n}-krat namesto enkrat: {isci[:200]}")
    return html, tezave or zgradi.preveri_stran(html)


# prostor z imenom »Garaža …« v seznamu prostorov; enako išče lokalno/preverba.js
PROSTOR_GARAZA = re.compile(r"""\b(?:n|ime|name|naziv)\s*:\s*(['"`])(?!brez )[^'"`\n]*?(?:gara[zž]|carport|nadstrešek za avt)[^'"`\n]*\1""", re.I)


def zadeva_garazo(html: str, seznam: list[str]) -> bool:
    """Garažo omenja popravek ali jo model že ima."""
    return any(dostop.GARAZA.search(s) for s in seznam) or bool(PROSTOR_GARAZA.search(html))


def popravi_zgradi(claude, stara: str, povzetek: dict, seznam: list[str], *, model: str, napor: str,
                   tloris: dict | None = None) -> Rezultat:
    """tloris: izmerjen obris objekta (preverba.Izid.tloris), od katerega koda poišče dovoz za garažo."""
    zacetek = time.monotonic()
    osnova, T = izlusci_teren(stara.replace("\r\n", "\n"))
    if any(KONSTRUKCIJA.search(s) for s in seznam):
        osnova = zgradi.dodaj_gradnike(osnova)
    dovoz, opis_dostopa = "", None
    if zadeva_garazo(osnova, seznam):
        osnova = zgradi.dodaj_gradnike(osnova, ("pripraviDovoz", "poDovozu", "narisiDovoz", "garaznaVrata"))
        dovoz = "\n\n## Dostop z avtom (izračunala koda)\n" + json.dumps(opis_dostopa := dostop.do_obstojecega(T, tloris), ensure_ascii=False)
    vprasanje = "## Zahtevane spremembe\n" + "\n".join(f"- {s}" for s in seznam) + dovoz + "\n\n## Obstoječa stran\n" + osnova
    poraba, tezave, nelogicno, rezerva = {}, [], [], None
    navodila = NAVODILA_ZGRADI + (nc.ZA_POPRAVEK if nc.OZNAKA.search(osnova) else "")
    for _ in range(2):
        dodatek = "\n\n## Prejšnji poskus ni uspel\n" + "\n".join(tezave) + "\nNapiši vse zamenjave znova." if tezave else ""
        with claude.beta.messages.stream(
            model=model, max_tokens=60_000, system=navodila,
            messages=[{"role": "user", "content": vprasanje + dodatek}], output_config={"effort": napor},
        ) as tok:
            odg = tok.get_final_message()
        poraba = sestej_porabo(poraba, odg.usage)
        besedilo = "".join(b.text for b in odg.content if getattr(b, "type", "") == "text").strip()
        if odg.stop_reason == "end_turn" and besedilo.startswith("BREZ SPREMEMB"):
            if rezerva:
                break
            raise BrezSprememb(_zetoni(poraba), porocilo(besedilo))
        html, tezave = uporabi(osnova, besedilo) if odg.stop_reason == "end_turn" else (osnova, ["odgovor ni bil dokončan"])
        if tezave:
            continue
        nelogicno = nc.nove_napake(osnova, html, opis_dostopa)
        if rezerva is None or len(nelogicno) < len(rezerva[1]):
            rezerva = html, nelogicno, besedilo
        if not nelogicno:
            break
        tezave = ["Po popravku objekt ne bi bil logičen; popravi načrt IN model:", *nelogicno]
    if rezerva:  # logična napaka, ki ostane tudi po drugem poskusu, gre v izpis kot opozorilo
        html, nelogicno, besedilo = rezerva
    else:
        raise NapakaObdelave("Popravka ni bilo mogoče vnesti v obstoječo stran (" + "; ".join(tezave)[:300]
                             + "). Prejšnja različica je ostala. Popravek opišite drugače ali označite »Zgradi vse znova«.")
    usd = strosek_usd(model, poraba)
    s = {"model": model, "vhod": _zetoni(poraba) - poraba.get("output_tokens", 0), "izhod": poraba.get("output_tokens", 0),
         "poraba": poraba | {"model": model}, "izdelava_usd": usd, "opn_usd": 0.0, "skupaj_usd": usd,
         "cas_s": round(time.monotonic() - zacetek, 1)}
    html = zgradi.vstavi(html, T)
    if nc.OZNAKA.search(osnova):
        povzetek = povzetek | {"nacrt": {"narejen": True, "napake": list(dict.fromkeys(nelogicno + nc.napake_strani(html)))}}
    return Rezultat(povzetek | {"stroski": s, "velikost_kb": round(len(html.encode()) / 1024),
                                "porocilo": porocilo(besedilo)}, {
        "model.html": (html.encode(), "text/html; charset=utf-8"),
        "teren.json": (json.dumps(T, separators=(",", ":")).encode(), "application/json"),
    })


def _zetoni(poraba: dict) -> int:
    return sum(poraba.get(k, 0) for k in
               ("input_tokens", "output_tokens", "cache_creation_input_tokens", "cache_read_input_tokens"))


# ---------------------------------------------------------------- gozdni vrt

# ista polja in omejitve kot Izbor, vsa neobvezna: odgovor vsebuje le spremenjena. Omejitve morajo biti že tu, da jih
# Claude vidi in da se napačen odgovor ponovi, ne pa zavrne šele ob združitvi s prejšnjim izborom.
PopravekIzbora = create_model("PopravekIzbora", **{
    k: (Annotated[f.annotation, *f.metadata, Field(description=f.description)] | None, None) for k, f in sadovnjak.Izbor.model_fields.items()})


class ClaudeZaVrt:
    """Odjemalec za VRSTE["sadovnjak"], ki namesto novega izbora popravi prejšnjega; razporeditev in stran naredi ista koda."""

    def __init__(self, claude, izbor: dict, seznam: list[str], znova: bool = False):
        # znova: prejšnji vrt je razporejen po starih pravilih, zato ga postavimo znova tudi z nespremenjenim izborom
        self._claude, self._izbor, self._seznam, self._znova = claude, izbor, seznam, znova
        self.beta = NS(messages=NS(parse=self._parse))

    def _parse(self, *, system, messages, output_format, **kw):
        odg = self._claude.beta.messages.parse(
            system=system + "\n\nTokrat popravljaš obstoječi izbor. Vrni SAMO polja, ki se zaradi zahtevanih sprememb "
                            "spremenijo (vsako v celoti), vsa druga naj bodo null. Vrst, ki jih sprememba ne zadeva, ne menjaj.",
            messages=messages + [{"role": "user", "content": "## Obstoječi izbor\n" + json.dumps(self._izbor, ensure_ascii=False)
                                  + "\n\n## Zahtevane spremembe\n" + "\n".join(f"- {s}" for s in self._seznam)}],
            output_format=PopravekIzbora, **kw)
        if odg.parsed_output is not None:
            novo = odg.parsed_output.model_dump(exclude_none=True)
            novo = {k: v for k, v in novo.items() if v != self._izbor.get(k)}
            if not novo and not self._znova:
                raise BrezSprememb(_zetoni(vars(odg.usage)))
            odg.parsed_output = output_format.model_validate(self._izbor | novo)
        return odg


class IzborOstane:
    """Odjemalec za VRSTE["sadovnjak"], kadar se spremenijo le nastavitve vrta: vrne prejšnji izbor, žetonov ne porabi."""

    def __init__(self, izbor: dict):
        self._izbor = izbor
        self.beta = NS(messages=NS(parse=self._parse))

    def _parse(self, *, model, output_format, **_):
        return NS(stop_reason="end_turn", model=model, content=[], parsed_output=output_format.model_validate(self._izbor),
                  usage=NS(input_tokens=0, output_tokens=0, cache_creation_input_tokens=0, cache_read_input_tokens=0, server_tool_use=None))

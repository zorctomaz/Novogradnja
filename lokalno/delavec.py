"""Lokalni delavec: prevzame čakajoča opravila iz Supabase (več hkrati), jih zgradi z isto kodo kot strežnik
(streznik/app) in s Claude Code namesto Claude API ter rezultate vrne na stran.

Zažene ga lokalno/zgradi_web.py. Izhodne kode: 0 končano, 1 napaka, 2 potreben ključ, 3 ni opravila,
4 ustavljeno. Pri ukazu »cakaj« zadnja vrstica »NADALJUJ: da/ne« pove, ali naj se čakanje zažene znova.
"""

from __future__ import annotations

import argparse
import logging
import os
import re
import subprocess
import sys
import threading
import time
import uuid
from concurrent.futures import FIRST_COMPLETED, ThreadPoolExecutor, wait
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "streznik"))

import httpx  # noqa: E402

import omejitev as om  # noqa: E402
import popravek as pp  # noqa: E402
import preverba as pv  # noqa: E402
import seja as sj  # noqa: E402
from app.napake import NapakaObdelave, opis_napake  # noqa: E402
from app.nastavitve import Nastavitve  # noqa: E402
from app.vrste import VRSTE, opn  # noqa: E402
from claude_cli import ClaudeCLI, najdi_claude, okolje_narocnine  # noqa: E402
from shramba import DiskShramba  # noqa: E402

IME = {"opn": "Pogoji OPN", "zgradi": "3D model", "sadovnjak": "Gozdni vrt"}
STRAN = "https://novogradnja.fotra.net/moj.html"
OPIS_NACINA = {"polna": "polna gradnja", "popravek": "popravek obstoječe gradnje",
               "brez_sprememb": "brez sprememb od zadnje gradnje (za novo označite »Zgradi vse znova«)"}
NASTAVITVE = Nastavitve("", "", "")
UTRIP_S = 45
# hkratna opravila; ista meja velja za vse procese `claude -p` skupaj, ker vsi porabljajo isto naročnino
HKRATI, NAJVEC_HKRATI = 3, 6
PREVERI_S = 10  # kako pogosto pogleda, ali je kdo kliknil »Obdelaj«
KODA_S = 60  # tako pogosto med čakanjem preveri, ali je objavljena nova koda
# najdaljše čakanje oziroma prevzemanje novih opravil; s 30 min gradnje ostane pod 2 h, kolikor sme teči ukaz v ozadju Claude Code
CAKANJE_S = 80 * 60


def st(n: int) -> str:
    return f"{n:,}".replace(",", ".")


def lokalni_strosek(povzetek: dict) -> dict:
    """Žetoni gredo v naročnino Claude Code, zato je strošek 0 USD; vrednost po ceniku ostane za primerjavo."""
    s = povzetek.get("stroski") or {}
    vhod = s.get("vhod")
    if vhod is None:  # opn hrani porabo ločeno po korakih
        p = [s.get("poraba_branja") or {}, s.get("poraba_iskanja") or {}]
        vhod = sum(x.get(k, 0) for x in p for k in ("input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens"))
        izhod = sum(x.get("output_tokens", 0) for x in p)
    else:
        izhod = s.get("izhod", 0)
    povzetek["stroski"] = s | {k: 0 for k in s if k.endswith("_usd")} | {
        "lokalno": True, "zetoni": vhod + izhod, "po_ceniku_usd": s.get("skupaj_usd", 0)}
    return povzetek


NAPAKA_PREVERBE = "odpravi napako, ki jo je našla preverba konstrukcije: "


def _sestej_stroske(a: dict, b: dict) -> dict:
    """Prva izdelava in samodejni popravek po preverbi skupaj; model in ostale oznake ostanejo od prve izdelave."""
    s = a | {k: a.get(k, 0) + b.get(k, 0) for k in ("vhod", "izhod", "izdelava_usd", "skupaj_usd", "cas_s")}
    pa, pb = a.get("poraba") or {}, b.get("poraba") or {}
    return s | {"poraba": pa | {k: pa.get(k, 0) + v for k, v in pb.items() if isinstance(v, (int, float))}}


class Gradnja:
    # OPN bere le eno opravilo naenkrat: naslednje v isti občini dobi odlok iz predpomnilnika
    _zaklep_opn = threading.Lock()

    def __init__(self, seja, opravilo: dict, claude, pisi=print):
        self.seja, self.o, self.claude, self.pisi = seja, opravilo, claude, pisi
        self.teka: dict[str, str] = {}
        self.napake: dict[str, str] = {}
        self.koncano: dict[str, dict] = {}
        self.nacrti: dict[str, pp.Nacrt] = {}
        self.objekt: dict | None = None  # mere hiše, da ji vrt pusti prostor
        self._osnova_html = ""  # model, ki ga popravek spreminja
        self.porocilo: dict | None = None  # kaj je popravek 3D modela izvedel in česa ne
        self.preneseni: list[str] = []  # deli, ki jih opravilo ne omenja, a sodijo v prikaz celote
        self._stoj, self._javlja = threading.Event(), None
        merilec = getattr(claude, "merilec", None)
        self._meritev = merilec and merilec.zacni()
        self.omejitev: dict | None = None  # poraba naročnine v odstotkih, znana po izmeri_omejitev()

    def nacrtaj(self) -> str:
        """Določi, kaj se gradi v celoti, kaj popravi in kaj prenese; vrne način opravila za izpis."""
        self._zacni_javljati()  # tudi načrt lahko čaka na prost proces Claude
        vhodi, prejsnje = self.o["vhod"], self.seja.koncane(self.o["projekt_id"])
        self.nacrti = pp.nacrtuj(vhodi, prejsnje, self.o.get("ustvarjeno"))
        pp.izloci_nezadete(self.claude, self.nacrti, model=NASTAVITVE.zgradi_model)
        # vrt zna zadnji objekt parcele tudi, ko opravilo gradi samo vrt
        self.objekt = next((v["zgradi"].get("objekt") for v in [vhodi, *({"zgradi": o["vhod"]} for o in prejsnje if o["vrsta"] == "zgradi"
                            and "sadovnjak" in vhodi and pp.parcela(o["vhod"]) == pp.parcela(vhodi["sadovnjak"]))] if "zgradi" in v), None)
        # »Zasnuj hišo na novo« (gumb »Posodobi«) pošlje le objekt: pogoji OPN in vrt ostanejo iz zadnje verzije
        if self.nacin == "popravek" or "zgradi" not in vhodi or "opn" not in vhodi:
            par = pp.parcela(next(iter(vhodi.values())))
            zadnje = {o["vrsta"]: o["id"] for o in reversed(prejsnje) if pp.parcela(o["vhod"]) == par}
            self.preneseni = [i for k, i in zadnje.items() if k not in vhodi]
        return self.nacin

    @property
    def nacin(self) -> str:
        n = {x.nacin for x in self.nacrti.values()}
        return "popravek" if pp.POPRAVEK in n else "polna" if pp.POLNA in n else "brez_sprememb"

    def _popravi(self, vrsta: str, n: pp.Nacrt):
        prej = self.seja.rezultat(n.osnova["id"])
        prej = {k: v for k, v in prej.items() if k != "popravek"}
        if vrsta == "zgradi":
            pot = next((d for d in n.osnova["datoteke"] or [] if d.endswith("/model.html")), None)
            if not pot:
                raise NapakaObdelave("prejšnja različica nima datoteke model.html; označite »Zgradi vse znova«")
            self._osnova_html = self.seja.prenesi(pot).decode("utf-8")
            tloris = pv.preveri(self._osnova_html).tloris if pp.zadeva_garazo(self._osnova_html, n.spremembe) else None
            rez = pp.popravi_zgradi(self.claude, self._osnova_html, prej, n.spremembe, tloris=tloris,
                                    model=NASTAVITVE.zgradi_model, napor=NASTAVITVE.zgradi_napor)
        else:
            if not prej.get("izbor"):
                raise NapakaObdelave("prejšnja različica nima shranjenega izbora rastlin; označite »Zgradi vse znova«")
            znova = n.nastavitve_vrta or prej.get("razporeditev", 1) < pp.sadovnjak.RAZPOREDITEV
            rez = self._polna(vrsta, pp.ClaudeZaVrt(self.claude, prej["izbor"], n.za_claude, znova=znova) if n.za_claude
                              else pp.IzborOstane(prej["izbor"]), vrste_vrta=n.nastavitve_vrta)
        self.porocilo = rez.povzetek.pop("porocilo", None)
        rez.povzetek["stroski"]["popravek"] = True
        rez.povzetek["popravek"] = {"osnova": n.osnova["id"], "spremembe": n.spremembe} | (self.porocilo or {})
        for z in (self.porocilo or {}).get("neizvedeno", []):
            self.pisi(f"  Ni izvedeno: {z}")
        return rez

    def _polna(self, vrsta: str, claude, vrste_vrta: bool = True):
        """vrste_vrta=False: opisan popravek vrta ima prednost pred prej dodanimi in odstranjenimi vrstami (te so že v izboru)."""
        v = VRSTE[vrsta]
        vhod = v.vhod.model_validate(self.o["vhod"][vrsta])
        if vrsta == "sadovnjak" and (objekt := self.objekt or (self.o["vhod"].get("zgradi") or {}).get("objekt")):
            vhod.projekt = vhod.projekt | {"objekt": objekt}
        if not vrste_vrta and getattr(vhod, "vrt", None):
            vhod.vrt = vhod.vrt.model_copy(update={"dodaj": [], "odstrani": []})
        slike = {"slike": self._vzori(vhod.vzori)} if getattr(vhod, "vzori", None) else {}
        return v.obdelaj(vhod, nastavitve=NASTAVITVE, claude=claude, **slike)

    def _vzori(self, poti: list[str]) -> list[bytes]:
        """Slike primera. Skrivni ključ obide RLS, zato sme pot kazati le v mapo projekta tega opravila."""
        for p in poti:
            if not re.fullmatch(re.escape(str(self.o["projekt_id"])) + r"/[\w-]+\.(jpg|png|webp)", p):
                raise NapakaObdelave("slika primera ne pripada temu projektu")
        return [self.seja.prenesi(p, "vzori") for p in poti]

    def _izpisi_nacrt(self, n: dict | None) -> None:
        """Izid preverbe logike objekta, narejene pred izdelavo modela; starejši modeli načrta nimajo."""
        if not n:
            return
        if not n["narejen"]:
            self.pisi("  OPOZORILO: načrta objekta ni bilo, zato logika pred izdelavo 3D modela ni bila preverjena.")
        elif n["napake"]:
            self.pisi("  OPOZORILO: v načrtu objekta so ostale logične napake: " + " | ".join(n["napake"])[:600])
        else:
            self.pisi("  Preverba načrta pred izdelavo: objekt je logičen")
        if n.get("manjka"):
            self.pisi("  OPOZORILO: v modelu ni prostorov iz načrta: " + ", ".join(n["manjka"])[:300])

    def _preveri_model(self, rez, osnova: str | None):
        """Geometrijska preverba v brskalniku. Najdene napake Claude enkrat popravi. Popravek, ki ima nato več napak kot prejšnja
        različica (osnova), se ne odda; polna gradnja se odda z opozorilom, ker je za parcelo morda edina."""
        izid = self._preveri_html(rez, "")
        if izid.napake:
            self.pisi(f"  Preverba je našla napake ({len(izid.napake)}), popravljam: " + " | ".join(izid.napake)[:600])
            self.teka["zgradi"] = "popravljam napake iz preverbe"
            prvi, prej = rez, izid
            try:
                rez = pp.popravi_zgradi(self.claude, prvi.datoteke["model.html"][0].decode("utf-8"), prvi.povzetek,
                                        [NAPAKA_PREVERBE + n for n in izid.napake[:12]], tloris=izid.tloris, model=NASTAVITVE.zgradi_model, napor=NASTAVITVE.zgradi_napor)
                rez.povzetek.pop("porocilo", None)  # o napakah preverbe; stranko zanima poročilo o njenih zahtevah
                if n := prvi.povzetek.get("nacrt"):  # popravek preveri le načrt sam, napake lege in terena pozna prva izdelava
                    rez.povzetek["nacrt"] = n | {"napake": list(dict.fromkeys(n["napake"] + (rez.povzetek.get("nacrt") or {}).get("napake", [])))}
                rez.povzetek["stroski"] = _sestej_stroske(prvi.povzetek["stroski"], rez.povzetek["stroski"])
                izid = self._preveri_html(rez, "po-popravku-")
                if izid.neizvedeno or len(izid.napake) > len(prej.napake):
                    rez, izid = prvi, prej
            except (NapakaObdelave, pp.BrezSprememb) as e:
                self.pisi(f"  Napak iz preverbe ni bilo mogoče popraviti: {e}")
                rez, izid = prvi, prej
        if izid.napake and osnova is not None and len(izid.napake) > len(pv.preveri(osnova).napake):
            raise NapakaObdelave("popravek ni prestal preverbe konstrukcije, prejšnja različica je ostala: " + " | ".join(izid.napake)[:400])
        if izid.napake:
            self.pisi("  OPOZORILO: v modelu so ostale napake: " + " | ".join(izid.napake)[:600])
        rez.povzetek["preverba"] = {"napake": izid.napake, "frcade": izid.frcade} | ({"neizvedeno": izid.neizvedeno} if izid.neizvedeno else {})
        return rez

    def _preveri_html(self, rez, predpona: str) -> pv.Izid:
        self.teka["zgradi"] = "preverjam model"
        izid = pv.preveri(rez.datoteke["model.html"][0].decode("utf-8"))
        if izid.neizvedeno:
            self.pisi(f"  OPOZORILO: preverba modela ni bila izvedena ({izid.neizvedeno}).")
        elif not izid.napake:
            self.pisi("  Preverba modela: v redu" + (f", frčad: {izid.frcade}" if izid.frcade else ""))
        if izid.slike:
            poti = pv.shrani_slike(pv.Izid(slike={predpona + k: v for k, v in izid.slike.items()}), sj.DATOTEKA.parent / "opravila" / f"slike_{str(self.o['id'])[:8]}")
            self.pisi("  Slike preverbe: " + ", ".join(map(str, poti)))
        return izid

    def _prenesi(self, vrsta: str, zetoni: int, t0: float) -> None:
        self.seja.rpc("prenesi_lokalno", p_id=self.o["id"], p_obdelava=self.nacrti[vrsta].osnova["id"])
        self.koncano[vrsta] = {"zetoni": zetoni, "cas": round(time.monotonic() - t0)}
        self.teka[vrsta] = "brez sprememb"
        self.pisi(f"✓ {IME[vrsta]}: brez sprememb, {st(zetoni)} žetonov")

    def javi(self) -> None:
        deli = [f"{IME[k]}: {v}" for k, v in self.teka.items()]
        try:
            self.seja.rpc("napredek_lokalno", p_id=self.o["id"], p_besedilo=" · ".join(deli) or "Priprava …")
        except (sj.NapakaSupabase, httpx.HTTPError) as e:
            self.pisi(f"  (napredka ni bilo mogoče zapisati: {e})")

    def _zacni_javljati(self) -> None:
        if not self._javlja:
            self._javlja = threading.Thread(target=self._utrip, daemon=True)
            self._javlja.start()

    def koncaj_javljati(self) -> None:
        self._stoj.set()

    def _utrip(self) -> None:
        while not self._stoj.wait(UTRIP_S):
            self.javi()

    def del_opravila(self, vrsta: str) -> None:
        zacetek, t0 = datetime.now(timezone.utc).isoformat(), time.monotonic()
        self.teka[vrsta] = "v delu"
        self.javi()
        nacrt = self.nacrti.get(vrsta) or pp.Nacrt(pp.POLNA)
        popravek = nacrt.nacin == pp.POPRAVEK
        try:
            if nacrt.nacin == pp.PRENOS:
                return self._prenesi(vrsta, 0, t0)
            self.pisi(f"… {IME[vrsta]}: začenjam" + (" popravek" if popravek else ""))
            rez = self._popravi(vrsta, nacrt) if popravek else self._polna(vrsta, self.claude)
            if vrsta == "zgradi" and "model.html" in rez.datoteke:
                self._izpisi_nacrt(rez.povzetek.get("nacrt"))
                rez = self._preveri_model(rez, self._osnova_html if popravek else None)
            oid, poti = str(uuid.uuid4()), []
            for ime, (vsebina, mime) in rez.datoteke.items():
                pot = f"{self.o['projekt_id']}/{oid}/{ime}"
                self.seja.nalozi(pot, vsebina, mime)
                poti.append(pot)
            povzetek = lokalni_strosek(rez.povzetek)
            self.seja.rpc("zapisi_lokalno", p_id=self.o["id"], p_obdelava=oid, p_vrsta=vrsta, p_rezultat=povzetek,
                          p_datoteke=poti, p_zacetek=zacetek)
            self.koncano[vrsta] = povzetek["stroski"] | {"cas": round(time.monotonic() - t0)}
            self.teka[vrsta] = "končano"
            self.pisi(f"✓ {IME[vrsta]}: {'popravek, ' if popravek else ''}{self.koncano[vrsta]['cas']} s, {st(povzetek['stroski']['zetoni'])} žetonov")
        except pp.BrezSprememb as e:
            self.porocilo = e.porocilo or self.porocilo
            self._prenesi(vrsta, e.zetoni, t0)
        except Exception as e:  # noqa: BLE001 — ena faza ne sme ustaviti ostalih
            logging.getLogger("delavec").debug("%s", vrsta, exc_info=True)
            self.napake[vrsta] = str(e) if isinstance(e, (NapakaObdelave, sj.NapakaSupabase, ValueError)) else opis_napake(e)
            self.teka[vrsta] = "ni uspelo"
            self.pisi(f"✗ {IME[vrsta]}: {self.napake[vrsta]}")
        self.javi()

    def zazeni(self) -> bool:
        self._zacni_javljati()
        vrste = [k for k in IME if k in self.o["vhod"]]
        try:
            for i in self.preneseni:
                self.seja.rpc("prenesi_lokalno", p_id=self.o["id"], p_obdelava=i)
            # najprej OPN: pogoji ostanejo v predpomnilniku in jih 3D model ne bere še enkrat
            if "opn" in vrste:
                with self._zaklep_opn:
                    self.del_opravila("opn")
            with ThreadPoolExecutor(2) as bazen:
                list(bazen.map(self.del_opravila, [k for k in vrste if k != "opn"]))
        finally:
            self.koncaj_javljati()
            nedokoncane = [k for k in vrste if k not in self.koncano]
            napaka = "; ".join(f"{IME[k]}: {self.napake.get(k, 'prekinjeno')}" for k in nedokoncane) or None
            self.seja.rpc("zakljuci_lokalno", p_id=self.o["id"], p_poraba=self.poraba(), p_napaka=napaka)
        return napaka is None

    def izmeri_omejitev(self) -> None:
        if self._meritev:
            self.omejitev, self._meritev = self.claude.merilec.koncaj(self._meritev), None

    def poraba(self) -> dict:
        self.izmeri_omejitev()
        c = self.claude
        return c.poraba | {"skupaj": c.zetoni, "klici": c.klici, "po_ceniku_usd": round(c.usd, 4), "nacin": self.nacin} | (
            {"omejitev": self.omejitev} if self.omejitev else {}) | ({"porocilo": self.porocilo} if self.porocilo else {})

    def izpisi(self) -> None:
        c, p = self.claude, self.claude.poraba
        self.pisi("\nPORABA ŽETONOV" + (" (popravek)" if self.nacin == "popravek" else ""))
        for k, s in self.koncano.items():
            self.pisi(f"  {IME[k]:<12} {st(s['zetoni']):>10}   {s['cas']} s")
        self.pisi(f"  {'Skupaj':<12} {st(c.zetoni):>10}   (vhod {st(p['input_tokens'])}, predpomnilnik "
              f"{st(p['cache_creation_input_tokens'] + p['cache_read_input_tokens'])}, izhod {st(p['output_tokens'])}; {c.klici} klicev)")
        self.pisi(f"  Po ceniku API bi bilo {c.usd:.2f} USD; poraba gre v naročnino Claude Code.")
        for v in om.vrstice(self.omejitev):
            self.pisi("  " + v)
        if self.omejitev and self.omejitev["hkrati"]:
            self.pisi("  V odstotkih je tudi poraba opravil, ki so tekla hkrati.")


def zahtevaj_ustavitev() -> None:
    pot = sj.DATOTEKA.parent / "ustavi"
    pot.parent.mkdir(parents=True, exist_ok=True)
    pot.write_text(str(time.time()), encoding="utf-8")


def ustavljeno(od: float) -> bool:
    """Ali je kdo po času »od« poklical ukaz »ustavi«; starejša zahteva novega zagona ne ustavi."""
    try:
        return float((sj.DATOTEKA.parent / "ustavi").read_text(encoding="utf-8")) >= od
    except (OSError, ValueError):
        return False


def nova_koda() -> bool:
    """Ali je na GitHubu novejša koda od te, ki teče (samo veja main); brez omrežja ali gita False."""
    def git(*a):
        return subprocess.run(["git", "-C", str(Path(__file__).resolve().parents[1]), *a], capture_output=True, text=True, timeout=30, check=True).stdout.strip()
    try:
        if git("branch", "--show-current") != "main":
            return False
        git("fetch", "-q", "origin", "main")
        return git("rev-list", "--count", "HEAD..FETCH_HEAD") != "0"
    except (OSError, subprocess.SubprocessError):
        return False


def pocakaj_opravilo(seja, cas_s: float = CAKANJE_S, ustavi=lambda: False) -> dict | None:
    """Preverja bazo, dokler ne pride opravilo; izpad omrežja čakanja ne ustavi, enkratno preverjanje pa javi napako."""
    konec, obvesceno, izpad, koda = time.monotonic() + cas_s, False, False, time.monotonic() + KODA_S
    while not ustavi():
        if cas_s and time.monotonic() > koda:  # pred prevzemom, da opravila ne zgradi stara koda
            if nova_koda():
                print("Na voljo je nova koda; čakanje se začne znova z njo.")
                return None
            koda = time.monotonic() + KODA_S
        try:
            v = seja.rpc("prevzemi_lokalno")
            if izpad:
                print("(Supabase se spet odziva.)")
            izpad = False
            if v:
                return v[0]
        except (sj.NapakaSupabase, httpx.HTTPError) as e:
            if not cas_s:
                raise
            if not izpad:
                print(f"(Supabase se ne odziva: {e or type(e).__name__}; poskušam naprej)")
            izpad = True
        if time.monotonic() + PREVERI_S > konec:
            return None
        if not obvesceno:
            print(f"Čakam na klik »Obdelaj«, bazo preverim vsakih {PREVERI_S} sekund …")
            obvesceno = True
        time.sleep(PREVERI_S)
    return None


class Izpis:
    """Vrstice opravila: na zaslon z oznako »[n] «, ker se opravila prepletajo, in v dnevnik v mapi opravila."""
    _zaklep = threading.Lock()

    def __init__(self, st_opravila: int, mapa: Path):
        self.oznaka, self.mapa = f"[{st_opravila}] ", mapa
        mapa.mkdir(parents=True, exist_ok=True)

    def __call__(self, besedilo: str) -> None:
        with self._zaklep, (self.mapa / "dnevnik.txt").open("a", encoding="utf-8") as f:
            for v in filter(str.strip, besedilo.split("\n")):
                print(self.oznaka + v, flush=True)
                f.write(f"{datetime.now():%H:%M:%S} {v}\n")


def obdelaj(seja, o: dict, claude, pisi) -> bool:
    """Eno opravilo od načrta do izpisa porabe. Napaka ostane pri tem opravilu, druga tečejo naprej."""
    g = Gradnja(seja, o, claude, pisi)
    try:
        vhod = next(iter(o["vhod"].values()))
        kdaj = datetime.fromisoformat(o["ustvarjeno"]).astimezone()
        nacin = g.nacrtaj()
        pisi(f"Opravilo z dne {kdaj:%d. %m. %Y %H:%M}: parcela {vhod.get('st')}, k. o. {vhod.get('ko')}, {OPIS_NACINA[nacin]}")
        for k, n in g.nacrti.items():
            if n.nacin == pp.POPRAVEK:
                pisi(f"  {IME[k]}: " + " ".join("; ".join(n.spremembe).split())[:500])
    except Exception as e:  # noqa: BLE001
        g.koncaj_javljati()
        opis = str(e) if isinstance(e, (NapakaObdelave, sj.NapakaSupabase)) else opis_napake(e)
        vhod = next(iter(o["vhod"].values()), {})
        pisi(f"NAPAKA: parcela {vhod.get('st')}, k. o. {vhod.get('ko')}, {opis}")
        try:
            seja.rpc("zakljuci_lokalno", p_id=o["id"], p_poraba=g.poraba(), p_napaka=opis)
        except (sj.NiKljuca, sj.NapakaSupabase, httpx.HTTPError) as e2:
            claude.nezakljuceno = True
            pisi(f"NAPAKA: opravila ni bilo mogoče zaključiti v Supabase ({e2 or 'ključ ne velja več'}).")
        return False
    try:
        ok = g.zazeni()
    except (sj.NiKljuca, sj.NapakaSupabase, httpx.HTTPError) as e:
        claude.nezakljuceno = True
        g.izpisi()
        pisi(f"NAPAKA: rezultata ni bilo mogoče zaključiti v Supabase ({e or 'ključ ne velja več'}).")
        return False
    g.izpisi()
    pisi("KONČANO" if ok else "KONČANO Z NAPAKAMI")
    return ok


def obdelaj_vse(seja, prvo: dict, nov_claude, hkrati: int, konec: float | None = None,
                ustavi=lambda: False) -> list[tuple[bool, ClaudeCLI]]:
    """Prevzema opravila, dokler je prosto mesto in kaj čaka; vmes ujame tudi nova. Vrne (uspeh, poraba) po opravilih."""
    videna, tece, izidi, prevzemam = set(), {}, [], True
    konec = konec or time.monotonic() + CAKANJE_S
    with ThreadPoolExecutor(hkrati) as bazen:
        o = prvo
        while True:
            while prevzemam and len(tece) < hkrati:
                if o is None:
                    try:
                        o = next(iter(seja.rpc("prevzemi_lokalno") or []), None)
                    except (sj.NiKljuca, sj.NapakaSupabase, httpx.HTTPError) as e:
                        print(f"(Novih opravil ni bilo mogoče preveriti: {e or type(e).__name__})")
                if o is None:
                    break
                if o["id"] in videna:  # konca ni bilo mogoče zapisati; ponovna gradnja bi žetone porabila dvakrat
                    prevzemam = False
                    break
                videna.add(o["id"])
                claude = nov_claude()
                pisi = Izpis(len(videna), sj.DATOTEKA.parent / "opravila" / f"{datetime.now():%Y-%m-%d}_{o['id'][:8]}")
                tece[bazen.submit(obdelaj, seja, o, claude, pisi)] = claude
                o = None
            if not tece:
                return izidi
            for f in wait(tece, timeout=PREVERI_S, return_when=FIRST_COMPLETED).done:
                claude = tece.pop(f)
                izidi.append((f.result(), claude))
            if prevzemam and any(c.omejitev for c in [*tece.values(), *(c for _, c in izidi)]):
                prevzemam = False
                print("OMEJITEV NAROČNINE: Claude Code je dosegel omejitev, zato novih opravil ne prevzemam. Čakajoča ostanejo v vrsti.")
            prevzemam = prevzemam and time.monotonic() < konec and not ustavi()


class Argumenti(argparse.ArgumentParser):
    def error(self, message):  # privzeta koda 2 tu pomeni »potreben ključ«
        self.exit(1, f"NAPAKA: {message}\n")


def argumenti(arg: list[str] | None = None) -> argparse.Namespace:
    a = Argumenti(prog="zgradi_web.py", description="Lokalna gradnja za novogradnja.fotra.net")
    a.add_argument("ukaz", nargs="?", default="zgradi", choices=("zgradi", "cakaj", "ustavi", "kljuc", "izbrisi-kljuc"))
    a.add_argument("--hkrati", type=int, default=os.environ.get("ZGRADIMO_HKRATI") or HKRATI, metavar="N",
                   help=f"največ hkratnih opravil in procesov claude, 1 do {NAJVEC_HKRATI} (privzeto {HKRATI})")
    n = a.parse_args(arg)
    if not 1 <= n.hkrati <= NAJVEC_HKRATI:
        a.error(f"število hkratnih mora biti od 1 do {NAJVEC_HKRATI}")
    return n


def main() -> int:
    logging.basicConfig(level=logging.WARNING, format="%(levelname)s %(name)s: %(message)s")
    arg = argumenti()
    if arg.ukaz == "izbrisi-kljuc":
        sj.DATOTEKA.unlink(missing_ok=True)
        print("Ključ na tem računalniku je izbrisan.")
        return 0
    if arg.ukaz == "ustavi":
        zahtevaj_ustavitev()
        print("Čakanje se bo ustavilo v nekaj sekundah; začete gradnje se prej dokončajo.")
        return 0
    seja = sj.Seja()
    if arg.ukaz == "kljuc":
        ok = sj.vnos_kljuca(seja)
        print("KLJUČ SHRANJEN" if ok else "Ključ ni bil vnesen.")
        return 0 if ok else 1
    cakaj, zacetek, konec = arg.ukaz == "cakaj", time.time(), time.monotonic() + CAKANJE_S

    def ustavi() -> bool:
        return cakaj and ustavljeno(zacetek)

    try:
        exe = najdi_claude()  # pred prevzemom, da manjkajoči Claude Code ne porabi opravila
        o = pocakaj_opravilo(seja, CAKANJE_S if cakaj else 0, ustavi)
    except KeyboardInterrupt:
        print("USTAVLJENO\nNADALJUJ: ne")
        return 4
    except sj.NiKljuca:
        print("POTREBEN KLJUČ: zaženite »kljuc«.")
        return 2
    except (NapakaObdelave, sj.NapakaSupabase, httpx.HTTPError) as e:
        print(f"NAPAKA: {e}")
        return 1
    if not o and cakaj:
        stoj = ustavi()
        print("USTAVLJENO\nNADALJUJ: ne" if stoj else "V tem času ni bilo novega opravila.\nNADALJUJ: da")
        return 4 if stoj else 3
    if not o:
        print("NI OPRAVILA: na strani Moj projekt kliknite »Obdelaj«.")
        return 3
    disk = DiskShramba(sj.DATOTEKA.parent / "opn.json")
    opn._pomnilnik = lambda: disk
    prehod = threading.BoundedSemaphore(arg.hkrati)
    merilec = om.Merilec(lambda: om.preberi(exe, okolje_narocnine()))
    izidi = obdelaj_vse(seja, o, lambda: ClaudeCLI(exe, prehod, merilec), arg.hkrati, konec, ustavi)
    uspelo = sum(ok for ok, _ in izidi)
    print(f"\nVSA OPRAVILA: {len(izidi)}, uspelo {uspelo}, skupaj {st(sum(c.zetoni for _, c in izidi))} žetonov iz naročnine.")
    if len(izidi) > 1:
        for v in om.vrstice(merilec.skupaj()):
            print("SKUPAJ " + v)
    print(f"Na {STRAN} odprite konfigurator, novi model se pokaže sam.")
    if cakaj:
        # po omejitvi naročnine bi novo opravilo le padlo, nezaključeno pa bi se zgradilo in porabilo žetone še enkrat
        ovira = ustavi() or any(c.omejitev or c.nezakljuceno for _, c in izidi)
        print("NADALJUJ: " + ("ne" if ovira else "da"))
    return 0 if uspelo == len(izidi) else 1


if __name__ == "__main__":
    sys.exit(main())

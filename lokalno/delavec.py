"""Lokalni delavec: prevzame zadnje opravilo iz Supabase, ga zgradi z isto kodo kot strežnik
(streznik/app) in s Claude Code namesto Claude API ter rezultat vrne na stran.

Zažene ga lokalno/zgradi_web.py. Izhodne kode: 0 končano, 1 napaka, 2 potreben ključ, 3 ni opravila.
"""

from __future__ import annotations

import logging
import re
import sys
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "streznik"))

import httpx  # noqa: E402

import seja as sj  # noqa: E402
from app.napake import NapakaObdelave, opis_napake  # noqa: E402
from app.nastavitve import Nastavitve  # noqa: E402
from app.vrste import VRSTE, opn  # noqa: E402
from claude_cli import ClaudeCLI  # noqa: E402
from shramba import DiskShramba  # noqa: E402

IME = {"opn": "Pogoji OPN", "zgradi": "3D model", "sadovnjak": "Gozdni vrt"}
STRAN = "https://novogradnja.fotra.net/moj.html"
UTRIP_S = 45
PREVERI_S = 15  # kako pogosto pogleda, ali je kdo kliknil »Pošlji lokalno«
# najdaljše čakanje; s 30 min gradnje ostane pod 2 h, kolikor sme teči ukaz v ozadju Claude Code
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


def oznaci_lokalno(vsebina: bytes) -> bytes:
    """Napis na strani »… 0.52 USD · …« zamenja z oznako lokalne gradnje."""
    t = vsebina.decode("utf-8")
    return re.sub(r"(Izdelava strani|Zasnova): [\d.,]+ USD", r"\1: lokalno (naročnina)", t).encode()


class Gradnja:
    def __init__(self, seja, opravilo: dict, claude):
        self.seja, self.o, self.claude = seja, opravilo, claude
        self.teka: dict[str, str] = {}
        self.napake: dict[str, str] = {}
        self.koncano: dict[str, dict] = {}
        self._stoj = threading.Event()

    def javi(self) -> None:
        deli = [f"{IME[k]}: {v}" for k, v in self.teka.items()]
        try:
            self.seja.rpc("napredek_lokalno", p_id=self.o["id"], p_besedilo=" · ".join(deli) or "Priprava …")
        except (sj.NapakaSupabase, httpx.HTTPError) as e:
            print(f"  (napredka ni bilo mogoče zapisati: {e})")

    def _utrip(self) -> None:
        while not self._stoj.wait(UTRIP_S):
            self.javi()

    def del_opravila(self, vrsta: str) -> None:
        zacetek, t0 = datetime.now(timezone.utc).isoformat(), time.monotonic()
        self.teka[vrsta] = "v delu"
        self.javi()
        print(f"… {IME[vrsta]}: začenjam")
        try:
            v = VRSTE[vrsta]
            rez = v.obdelaj(v.vhod.model_validate(self.o["vhod"][vrsta]), nastavitve=Nastavitve("", "", ""), claude=self.claude)
            oid, poti = str(uuid.uuid4()), []
            for ime, (vsebina, mime) in rez.datoteke.items():
                pot = f"{self.o['projekt_id']}/{oid}/{ime}"
                self.seja.nalozi(pot, oznaci_lokalno(vsebina) if ime.endswith(".html") else vsebina, mime)
                poti.append(pot)
            povzetek = lokalni_strosek(rez.povzetek)
            self.seja.rpc("zapisi_lokalno", p_id=self.o["id"], p_obdelava=oid, p_vrsta=vrsta, p_rezultat=povzetek,
                          p_datoteke=poti, p_zacetek=zacetek)
            self.koncano[vrsta] = povzetek["stroski"] | {"cas": round(time.monotonic() - t0)}
            self.teka[vrsta] = "končano"
            print(f"✓ {IME[vrsta]}: {self.koncano[vrsta]['cas']} s, {st(povzetek['stroski']['zetoni'])} žetonov")
        except Exception as e:  # noqa: BLE001 — ena faza ne sme ustaviti ostalih
            logging.getLogger("delavec").debug("%s", vrsta, exc_info=True)
            self.napake[vrsta] = str(e) if isinstance(e, (NapakaObdelave, sj.NapakaSupabase, ValueError)) else opis_napake(e)
            self.teka[vrsta] = "ni uspelo"
            print(f"✗ {IME[vrsta]}: {self.napake[vrsta]}")
        self.javi()

    def zazeni(self) -> bool:
        threading.Thread(target=self._utrip, daemon=True).start()
        vrste = [k for k in IME if k in self.o["vhod"]]
        try:
            # najprej OPN: pogoji ostanejo v predpomnilniku in jih 3D model ne bere še enkrat
            if "opn" in vrste:
                self.del_opravila("opn")
            with ThreadPoolExecutor(2) as bazen:
                list(bazen.map(self.del_opravila, [k for k in vrste if k != "opn"]))
        finally:
            self._stoj.set()
            c = self.claude
            poraba = c.poraba | {"skupaj": c.zetoni, "klici": c.klici, "po_ceniku_usd": round(c.usd, 4)}
            nedokoncane = [k for k in vrste if k not in self.koncano]
            napaka = "; ".join(f"{IME[k]}: {self.napake.get(k, 'prekinjeno')}" for k in nedokoncane) or None
            self.seja.rpc("zakljuci_lokalno", p_id=self.o["id"], p_poraba=poraba, p_napaka=napaka)
        return napaka is None

    def izpisi(self) -> None:
        c, p = self.claude, self.claude.poraba
        print("\nPORABA ŽETONOV")
        for k, s in self.koncano.items():
            print(f"  {IME[k]:<12} {st(s['zetoni']):>10}   {s['cas']} s")
        print(f"  {'Skupaj':<12} {st(c.zetoni):>10}   (vhod {st(p['input_tokens'])}, predpomnilnik "
              f"{st(p['cache_creation_input_tokens'] + p['cache_read_input_tokens'])}, izhod {st(p['output_tokens'])}; {c.klici} klicev)")
        print(f"  Po ceniku API bi bilo {c.usd:.2f} USD; poraba gre v naročnino Claude Code.")


def pocakaj_opravilo(seja, cas_s: float = CAKANJE_S) -> dict | None:
    """Preverja bazo, dokler ne pride opravilo; kratek izpad omrežja čakanja ne ustavi."""
    konec, obvesceno, napak = time.monotonic() + cas_s, False, 0
    while True:
        try:
            v = seja.rpc("prevzemi_lokalno")
            napak = 0
            if v:
                return v[0]
        except (sj.NapakaSupabase, httpx.HTTPError) as e:
            napak += 1
            if napak >= 20:
                raise
            print(f"(Supabase se ne odziva: {type(e).__name__}; poskušam naprej)")
        if time.monotonic() + PREVERI_S > konec:
            return None
        if not obvesceno:
            print("Čakam na klik »Pošlji lokalno« …")
            obvesceno = True
        time.sleep(PREVERI_S)


def main() -> int:
    logging.basicConfig(level=logging.WARNING, format="%(levelname)s %(name)s: %(message)s")
    ukaz = sys.argv[1] if len(sys.argv) > 1 else "zgradi"
    if ukaz == "izbrisi-kljuc":
        sj.DATOTEKA.unlink(missing_ok=True)
        print("Ključ na tem računalniku je izbrisan.")
        return 0
    seja = sj.Seja()
    if ukaz == "kljuc":
        ok = sj.vnos_kljuca(seja)
        print("KLJUČ SHRANJEN" if ok else "Ključ ni bil vnesen.")
        return 0 if ok else 1
    if ukaz not in ("zgradi", "cakaj"):
        print(__doc__)
        return 1
    try:
        claude = ClaudeCLI()  # pred prevzemom, da manjkajoči Claude Code ne porabi opravila
        o = pocakaj_opravilo(seja, CAKANJE_S if ukaz == "cakaj" else 0)
    except sj.NiKljuca:
        print("POTREBEN KLJUČ: zaženite »kljuc«.")
        return 2
    except (NapakaObdelave, sj.NapakaSupabase, httpx.HTTPError) as e:
        print(f"NAPAKA: {e}")
        return 1
    if not o:
        print("NI OPRAVILA: na strani Moj projekt kliknite »Pošlji lokalno«.")
        return 3
    vhod = next(iter(o["vhod"].values()))
    kdaj = datetime.fromisoformat(o["ustvarjeno"]).astimezone()
    print(f"Opravilo z dne {kdaj:%d. %m. %Y %H:%M}: parcela {vhod.get('st')}, k. o. {vhod.get('ko')}")
    disk = DiskShramba(sj.DATOTEKA.parent / "opn.json")
    opn._pomnilnik = lambda: disk
    g = Gradnja(seja, o, claude)
    try:
        ok = g.zazeni()
    except (sj.NiKljuca, sj.NapakaSupabase, httpx.HTTPError) as e:
        g.izpisi()
        print(f"\nNAPAKA: rezultata ni bilo mogoče zaključiti v Supabase ({e or 'ključ ne velja več'}).")
        return 1
    g.izpisi()
    print(f"\n{'KONČANO' if ok else 'KONČANO Z NAPAKAMI'}. Na {STRAN} kliknite »Prikaži lokalno«.")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())

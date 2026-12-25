"""Pregled za administratorja (lokalno/admin.py) z lažnimi podatki, brez omrežja."""

import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import httpx
import respx

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import admin  # noqa: E402
import seja as sj  # noqa: E402
import seznam  # noqa: E402

ZDAJ = datetime(2026, 12, 25, 12, tzinfo=timezone.utc)


def cas(dni=0.0):
    return (ZDAJ - timedelta(days=dni)).isoformat()


def narocilo(i, dni, **k):
    return {"id": str(i), "email": "a@x.si", "izdelek": "paket", "znesek_centi": 2999, "valuta": "eur", "stanje": "placano", "nacin": "stripe",
            "stripe_seja": "cs_live_1", "ustvarjeno": cas(dni), "placano": cas(dni), "izdelki": {"naziv": "Paket"},
            "aktivacijske_kode": {"poslano": cas(dni), "napaka_posiljanja": None, "porabljeno": None}} | k


def lokalno(i, lastnik, stanje, dni, **k):
    return {"id": str(i), "lastnik": lastnik, "stanje": stanje, "poraba": None, "ustvarjeno": cas(dni), "osvezeno": None, "konec": None} | k


class Seja:
    tabele = {
        "projekti": [{"id": "p", "lastnik": "a", "ustvarjeno": cas(90), "spremenjeno": cas(2)}],
        "narocila": [narocilo(1, 3), narocilo(2, 2, stripe_seja="cs_test_1"), narocilo(3, 1, nacin="simulacija", stripe_seja=None),
                     narocilo(4, 0, stanje="odprto", placano=None, aktivacijske_kode=None),
                     narocilo(5, 4, aktivacijske_kode={"poslano": None, "napaka_posiljanja": "x", "porabljeno": None})],
        "dovoljeni_generatorji": [{"email": "a@x.si"}],
        "lokalna_opravila": [
            lokalno(1, "a", "koncano", 1, konec=cas(1), poraba={"skupaj": 1000, "po_ceniku_usd": 0.5, "omejitev": {
                "okno": {"pred": 1, "po": 14, "poraba": 13}, "teden": {"pred": 1, "po": 16, "poraba": 15}}}),
            lokalno(2, "a", "v_teku", 0.1, osvezeno=cas(0.05)), lokalno(3, "a", "cakajoce", 0.2)],
        "obdelave": [{"id": "s", "lastnik": "b", "stanje": "napaka", "ustvarjeno": cas(50), "konec": cas(50), "usd": None},
                     {"id": "t", "lastnik": "b", "stanje": "koncano", "ustvarjeno": cas(51), "konec": cas(51), "usd": 1.5}]}

    def uporabniki(self):
        return [{"id": "b", "email": "b@x.si", "created_at": cas(99), "last_sign_in_at": cas(60)},
                {"id": "a", "email": "A@x.si", "created_at": cas(99), "last_sign_in_at": cas(60), "app_metadata": {"provider": "google"}},
                {"id": "c", "email": "c@x.si", "created_at": cas(98), "last_sign_in_at": None}]

    def rpc(self, ime):
        assert ime == "dnevna_poraba"
        return [{"projekti": 2, "popravki": 5, "najvec_projektov": 10, "najvec_popravkov": 100}]

    def beri(self, pot):
        return self.tabele[pot.split("?")[0]]


def test_pregled():
    r = admin.pregled(Seja(), ZDAJ)
    a, b, c = r["uporabniki"]
    # stara prijava, a nedavna obdelava: aktiven
    assert (a["email"], a["aktiven"], a["generira"], a["projekti"]) == ("a@x.si", True, True, 1)
    assert (b["email"], b["aktiven"], b["generira"]) == ("b@x.si", False, False)
    assert c["zadnja"] is None and not c["aktiven"] and r["aktivnih"] == 1
    assert (a["obdelave"]["skupaj"], a["obdelave"]["zetoni"], b["obdelave"]["usd_api"]) == (3, 1000, 1.5)
    assert r["obdelave"] == {"skupaj": 5, "uspelo": 2, "napaka": 1, "dela": 1, "caka": 1, "zetoni": 1000, "usd_api": 1.5, "usd_cenik": 0.5}
    assert r["prihodek"] == {"stripe": 5998, "preizkus": 2999, "simulacija": 2999}  # odprto naročilo ni prihodek
    assert [p["koda"] for p in r["placila"]] == ["", "poslana", "poslana", "poslana", "ni poslana"] and r["kode_neposlane"] == 1
    assert r["vrsta"] == {"caka": 1, "dela": 1, "najstarejse": cas(0.2), "prekinjeno": 1}
    assert r["omejitev"] == {"cas": cas(1), "okno": 14, "teden": 16} and r["napak_7_dni"] == 0
    assert r["danes"]["projekti"] == 2 and r["danes"]["najvec_popravkov"] == 100


def test_prazna_baza():
    class Prazna(Seja):
        tabele = dict.fromkeys(Seja.tabele, [])

        def uporabniki(self):
            return []

    r = admin.pregled(Prazna(), ZDAJ)
    assert r["obdelave"]["skupaj"] == 0 and r["omejitev"] is None and r["zadnja_obdelava"] is None


def test_strani_po_1000_vrstic():
    class Velika:
        poti = []

        def beri(self, pot):
            self.poti.append(pot)
            return [{}] * (1000 if pot.endswith("offset=0") else 5)

    assert len(admin._vse(Velika(), "projekti?select=id")) == 1005 and Velika.poti[1].endswith("offset=1000")


def test_napaka_ne_skrije_seznama():
    class Pokvarjena(Seja):
        def uporabniki(self):
            raise sj.NapakaSupabase("branje uporabnikov: 403")

    assert seznam.za_administratorja(Pokvarjena()) == {"napaka": "branje uporabnikov: 403"}


@respx.mock
def test_uporabniki_po_straneh():
    s = sj.Seja("https://x.supabase.co")
    s._kljuc = "sb_secret_a"
    pot = respx.get("https://x.supabase.co/auth/v1/admin/users").mock(side_effect=[
        httpx.Response(200, json={"users": [{}] * 200}), httpx.Response(200, json={"users": [{}]})])
    assert len(s.uporabniki()) == 201 and pot.calls[1].request.url.params["page"] == "2"

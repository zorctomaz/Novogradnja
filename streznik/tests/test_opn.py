"""Faza 2 (pogoji OPN): PIS, viri, izbor členov, skladnost in celotno opravilo, brez omrežja in brez Claude."""

from __future__ import annotations

import json
from types import SimpleNamespace as NS

import httpx
import pytest
import respx

from app.nastavitve import Nastavitve
from app.opn import izvlecek, skladnost, viri
from app.opn.branje import Pogoj, Pogoji, strosek_usd
from app.opn.pis import DelRabe, Parcela, podatki_parcele
from app.opn.shramba import PomnilniskaShramba
from app.vrste import VRSTE, opn

KVADRAT = {"type": "Polygon", "coordinates": [[[0, 0], [40, 0], [40, 50], [0, 50], [0, 0]]]}  # 2000 m²


def _nrp(x0, x1, raba, dozn="", eup="SM015", id_pa=6157):
    return {"type": "Feature", "geometry": {"type": "Polygon", "coordinates": [[[x0, -10], [x1, -10], [x1, 60], [x0, 60], [x0, -10]]]},
            "properties": {"NRP_OZN": raba, "NRP_DOZN": dozn, "EUP_OZN": eup, "PEUP_OZN": " ", "NRP_OPIS": f"opis {raba}",
                           "OPPN_P": "NE", "FZ_MAX": "0", "FZP_MIN": "0", "VS": " ", "ID_PA": id_pa,
                           "NAZIV_PA": "SD OPN 6", "VRSTAPO_OP": "kratek postopek", "DATUM_OBJ": "2025-10-03T00:00:00Z",
                           "DATUM_VEL": "2025-10-11T00:00:00Z"}}


def _wfs(request):
    tip = request.url.params["typeNames"]
    if tip == "SI.MNVP.PA:NRP_OPN":
        feats = [_nrp(-5, 4, "A", "v"), _nrp(4, 45, "K2"), _nrp(100, 120, "G", eup="OJ02")]
    else:
        feats = [{"type": "Feature", "geometry": None, "properties": {"SIFRA": 130, "NAZIV": "TREBNJE"}}]
    return httpx.Response(200, json={"features": feats}, headers={"content-type": "application/json;charset=UTF-8"})


@pytest.fixture
def gis():
    with respx.mock(assert_all_called=False) as m:
        m.get(url__regex=r".*/select2/municipalities/1432/parcel.*").respond(
            json={"results": [{"id": "861", "text": "861", "geometry": KVADRAT}]})
        m.get(url__regex=r".*/select2/municipalities\?.*").respond(json={"results": [{"id": "1432", "text": "1432 KORITA"}]})
        m.get(url__regex=r"https://ipi\.eprostor\.gov\.si/wfs-.*").mock(side_effect=_wfs)
        yield m


ODLOK = """O D L O K
o občinskem prostorskem načrtu Občine Primer

1. člen
Strateški del govori o razvoju poselitve, odmikih in višinah na splošno.

III. IZVEDBENI DEL
2. člen
(odmiki)
Odmik stavb od meje parcele je najmanj 4 m. Višina ograje do 1,2 m.

3. člen
UREDITVENA ENOTA ZIDANICE (vz)
Zidanica: zazidana površina največ 60 m2, razmerje stranic najmanj 1:1,25, streha dvokapnica 30 do 45°.

4. člen
Za enoto SM015 velja posebni pogoj: vinograd nad 1000 m2.

5. člen
Ribištvo in gozdarstvo nista predmet tega odloka.
"""
TABELA = "Tabela 1-3d: vinogradniška območja\nŠmaver SM015\nvz A Av\n K K2\nSM016 K K1\n"


def _dokumenti():
    return [viri.Dokument("NPB", "npb", "2025-07-05", "https://primer.si/npb.pdf", ODLOK),
            viri.Dokument("Tabele EUP", "tabela", "2025-07-05", "https://primer.si/eup.pdf", TABELA)]


def _parcela(av=115.0):
    return Parcela(ko=1432, st="861", povrsina_m2=2179.0, obcina_sifra=130, obcina="Trebnje",
                   deli=[DelRabe("SM015", "", "K2", "K2", "kmetijska", 2064.0, False),
                         DelRabe("SM015", "", "A", "Av", "razpršena", av, False)], akti=[], meja=KVADRAT)


def _P(**k):
    return Pogoj(**({"min": None, "max": None, "enota": None, "vrednosti": [], "velja_za": "zidanica",
                     "dokument": 1, "jasnost": "jasno", "opis": "x", "clen": "3. člen"} | k))


POGOJI = Pogoji(dopustno="pogojno", povzetek="Zidanica je dopustna ob vinogradu.", tip_naselja_ali_enota="vz",
                pogoji=[_P(parameter="tloris_povrsina", max=60, enota="m2"),
                        _P(parameter="tloris_razmerje", min=1.25, enota="razmerje"),
                        _P(parameter="streha_naklon", min=30, max=45, enota="stopinje"),
                        _P(parameter="streha_oblika", vrednosti=["dvokapnica"]),
                        _P(parameter="etaznost", vrednosti=["K+P+M", "K+M"]),
                        _P(parameter="odmik_meja", min=2.5, enota="m"),
                        _P(parameter="pogoj_za_gradnjo", opis="vinograd nad 1000 m2", clen="4. člen")],
                posebni_pogoji_parcele=["vinograd nad 1000 m2"], manjka=[])


class LazniClaude:
    def __init__(self):
        self.klici = []
        self.beta = NS(messages=self)

    def parse(self, **k):
        self.klici.append(k)
        return NS(stop_reason="end_turn", parsed_output=POGOJI, model=k["model"],
                  usage=NS(input_tokens=30000, output_tokens=5000, cache_creation_input_tokens=0,
                           cache_read_input_tokens=0, server_tool_use=None))


# ------------------------------------------------------------------ PIS
def test_podatki_parcele(gis):
    with httpx.Client() as h:
        p = podatki_parcele(h, "Korita", "861")
    assert p.ko == 1432 and p.obcina == "Trebnje" and p.obcina_sifra == 130
    assert p.povrsina_m2 == 2000.0
    rabe = {d.raba_podrobna: d.povrsina_m2 for d in p.deli}
    assert rabe == {"Av": 200.0, "K2": 1800.0}  # G izven parcele ni zraven
    assert p.eup == ["SM015"] and p.akti[0].id_pa == 6157
    assert p.deli[0].pip_graficni == {}  # FZ_MAX=0 pomeni »ni določeno«


# ------------------------------------------------------------------ viri
def test_dovoljen_url():
    assert viri.dovoljen_url("https://pisrs.si/api/datoteke/integracije/1")
    assert viri.dovoljen_url("https://trebnje.si/npb.pdf")
    assert not viri.dovoljen_url("http://trebnje.si/npb.pdf")
    assert not viri.dovoljen_url("https://example.com/odlok.pdf")


def test_viri_iz_predpomnilnika_in_prenos():
    s = PomnilniskaShramba()
    p = _parcela()
    seznam = [{"naslov": "NPB", "vrsta": "npb", "datum": "2025-07-05", "url": "https://primer.si/npb"}]
    with respx.mock() as m, httpx.Client() as h:
        r = m.get("https://primer.si/npb").respond(200, html=f"<html><body><p>{ODLOK}</p></body></html>")
        viri.ZNANI_VIRI[999] = seznam
        try:
            p.obcina_sifra = 999
            zapis, dok, _ = viri.dokumenti_obcine(h, s, p)
            zapis2, dok2, _ = viri.dokumenti_obcine(h, s, p)
        finally:
            del viri.ZNANI_VIRI[999]
    assert r.call_count == 1  # drugič iz shrambe
    assert zapis["vir"] == "znani" and "108" not in dok[0].besedilo and "3. člen" in dok2[0].besedilo


def test_viri_brez_ključa_za_neznano_občino():
    p = _parcela()
    p.obcina_sifra = 998
    with httpx.Client() as h, pytest.raises(viri.NapakaVirov, match="ANTHROPIC_API_KEY"):
        viri.dokumenti_obcine(h, PomnilniskaShramba(), p)


def test_iskanje_virov_s_claude():
    odg = ('Našel sem.\n```json\n{"dokumenti": [{"naslov": "NPB", "vrsta": "npb", "datum": "2026-01-01", '
           '"url": "https://pisrs.si/api/datoteke/integracije/5"}, {"naslov": "zlo", "vrsta": "npb", '
           '"url": "https://evil.example.com/x"}], "opomba": "ok"}\n```')
    klici = []

    class Sporocila:
        def create(self, **k):
            klici.append(k)
            if len(klici) == 1:
                return NS(stop_reason="pause_turn", content=[], usage=None)
            return NS(stop_reason="end_turn", content=[NS(type="text", text=odg)],
                      usage=NS(input_tokens=5000, output_tokens=500, server_tool_use=NS(web_search_requests=2,
                                                                                         web_fetch_requests=1)))

    dok, opomba, poraba = viri.poisci_s_claude(NS(messages=Sporocila()), "claude-opus-5-5", _parcela())
    assert [d["url"] for d in dok] == ["https://pisrs.si/api/datoteke/integracije/5"]
    assert len(klici) == 2 and poraba["web_search_requests"] == 2
    assert strosek_usd("claude-opus-5-5", poraba) == round((5000 * 4 + 500 * 20) / 1e6 + 0.02, 4)


# ------------------------------------------------------------------ izbor členov
def test_razrez_in_izbor():
    cleni = izvlecek.razrezi(0, ODLOK)
    assert [c.stevilka for c in cleni] == ["uvod", "1", "2", "3", "4", "5"]
    kode, vrstice = izvlecek.kode_iz_tabel([_dokumenti()[1]], ["SM015"])
    assert {"vz", "Av", "K2"} <= kode and "SM016" not in vrstice[0]
    iz = izvlecek.izberi(_dokumenti(), _parcela(), "zidanica")
    assert "4. člen" in iz.besedilo and "UREDITVENA ENOTA ZIDANICE (vz)" in iz.besedilo
    assert "Ribištvo" not in iz.besedilo  # brez zadetkov ne gre zraven
    assert iz.besedilo.index("3. člen") < iz.besedilo.index("4. člen")  # vrstni red odloka


def test_izbor_upošteva_omejitev():
    dolg = ODLOK + "".join(f"\n{n}. člen\n" + "odmik višina streha naklon " * 200 for n in range(6, 80))
    iz = izvlecek.izberi([viri.Dokument("NPB", "npb", "", "https://primer.si/x", dolg)], _parcela(), "zidanica",
                         najvec_znakov=20_000)
    assert iz.znakov < 25_000 and "4. člen" in iz.besedilo


# ------------------------------------------------------------------ skladnost
def test_skladnost_zidanica_v_redu():
    r = skladnost.preveri(POGOJI, _parcela(), {"vrsta": "zidanica", "dolzina": 8, "sirina": 6, "etaze": "K+P+M",
                                               "naklon": 40, "streha": "dvokapnica"})
    po = {v["parameter"]: v for v in r["vrstice"]}
    assert po["tloris_povrsina"]["ocena"] == "ok" and po["tloris_povrsina"]["objekt"] == "48 m²"
    assert po["tloris_razmerje"]["ocena"] == "ok"
    assert po["streha_oblika"]["ocena"] == "ok" and po["etaznost"]["ocena"] == "ok"
    assert po["odmik_meja"]["ocena"] == "preveri"
    assert r["skupna_ocena"] == "skladno s pridržki" and r["stavbni_del_m2"] == 115.0


def test_skladnost_krsitve():
    r = skladnost.preveri(POGOJI, _parcela(av=50), {"vrsta": "zidanica", "dolzina": 9, "sirina": 8,
                                                     "etaze": "P+1+M", "naklon": 25, "streha": "ravna"})
    po = {v["parameter"]: v for v in r["vrstice"]}
    for k in ("tloris_povrsina", "tloris_razmerje", "streha_naklon", "streha_oblika", "etaznost", "stavbni_del"):
        assert po[k]["ocena"] == "krsi", k
    assert r["skupna_ocena"] == "ni skladno" and r["vrstice"][0]["ocena"] == "krsi"


def test_etaze_nad_terenom():
    assert skladnost._etaze_nad_terenom("K+P+M") == 2
    assert skladnost._etaze_nad_terenom("P+1+M") == 3
    assert skladnost._etaze_nad_terenom("P+2") == 3


# ------------------------------------------------------------------ opravilo
def test_opravilo_predpomni_pogoje(gis, monkeypatch):
    monkeypatch.setitem(viri.ZNANI_VIRI, 130, [
        {"naslov": "NPB", "vrsta": "npb", "datum": "2025-12-01", "url": "https://primer.si/npb"},
        {"naslov": "EUP", "vrsta": "tabela", "datum": "2025-12-01", "url": "https://primer.si/eup"}])
    gis.get("https://primer.si/npb").respond(200, text=ODLOK, headers={"content-type": "text/plain"})
    gis.get("https://primer.si/eup").respond(200, text=TABELA, headers={"content-type": "text/plain"})
    n = Nastavitve(supabase_url="", supabase_javni_kljuc="", supabase_skrivni_kljuc="")
    claude, s = LazniClaude(), PomnilniskaShramba()
    v = opn.Vhod(ko="1432", st="861", objekt={"vrsta": "zidanica", "dolzina": 8, "sirina": 6, "naklon": 40})
    r1 = opn.obdelaj(v, nastavitve=n, claude=claude, shramba=s)
    r2 = opn.obdelaj(v, nastavitve=n, claude=claude, shramba=s)
    assert len(claude.klici) == 1  # drugič iz predpomnilnika
    k = claude.klici[0]
    assert k["model"] == "claude-sonnet-5-6" and k["output_format"] is Pogoji and k["fallbacks"] == "default"
    assert "SM015" in k["messages"][0]["content"] and "Av" in k["messages"][0]["content"]
    assert r1.povzetek["stroski"]["branje_usd"] == 0.11 and r2.povzetek["stroski"]["skupaj_usd"] == 0.0
    assert r2.povzetek["stroski"]["pogoji_iz_predpomnilnika"] is True
    assert r1.povzetek["parcela"]["obcina"] == "Trebnje" and "lokacijsko informacijo" in r1.povzetek["priporocilo"]
    assert r1.povzetek["viri"][0]["url"] == "https://primer.si/npb"
    json.dumps(r1.povzetek)  # mora biti JSON
    assert "meja.geojson" in r1.datoteke


def test_vrsta_opn_registrirana():
    assert VRSTE["opn"].funkcija == "opn"
    with pytest.raises(ValueError):
        opn.Vhod(ko="1432", st="861; drop")


def test_cenik_sonnet_in_nadomestni():
    p = {"input_tokens": 10_000, "output_tokens": 4_000, "cache_read_input_tokens": 100_000}
    assert strosek_usd("claude-sonnet-5-5", p) == round((10_000 * 2 + 4_000 * 10 + 100_000 * 0.10) / 1e6, 4)
    assert strosek_usd("claude-opus-4-8", p) == round((10_000 * 5 + 4_000 * 25 + 100_000 * 0.50) / 1e6, 4)


def test_privzeti_modeli(monkeypatch):
    from app.nastavitve import Nastavitve
    for k in ("OPN_MODEL", "ZGRADI_MODEL", "SADOVNJAK_MODEL"):
        monkeypatch.delenv(k, raising=False)
    n = Nastavitve.iz_okolja()
    assert (n.opn_model, n.zgradi_model, n.sadovnjak_model) == ("claude-sonnet-5-6", "claude-sonnet-5-6", "claude-sonnet-5-6")
    monkeypatch.setenv("ZGRADI_MODEL", "claude-opus-5-5")
    assert Nastavitve.iz_okolja().zgradi_model == "claude-opus-5-5"

"""Vrsta »zgradi«: priprava sporočila, preverba strani, vstavljanje terena in stroška (brez pravega klica)."""

import random
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest

from app import zgradi
from app.vrste import VRSTE
from app.vrste import zgradi as vrsta

T = {
    "ko": 1432, "st": "861", "area": 2179.1, "naklon": 44.5, "az": 149.8, "floor": 369.7, "zone_m2": 115.1,
    "raba": [{"raba": "A", "eup": "SM015", "m2": 115.1}], "hmin": 342.3, "hmax": 414.2,
    "grid": {"x0": -10, "z0": 10, "nx": 21, "ny": 21, "h": [(10 - j) * 50 for j in range(21) for _ in range(21)]},
    "parcel": [[-8, -8], [8, -8], [8, 8], [-8, 8]], "zone": [[-3, -3], [3, -3], [3, 3], [-3, 3]],
    "bld": [], "roads": [],
}

STRAN = """<!DOCTYPE html><html><head><title>Hiša</title>
<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js"}}</script>
</head><body><canvas></canvas><script type="module">
const TEREN=/*TEREN*/null; console.log(TEREN.st);
</script></body></html>"""


class LazniTok:
    def __init__(self, odg):
        self.odg = odg

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False

    def get_final_message(self):
        return self.odg


class LazniClaude:
    def __init__(self, besedilo, stop="end_turn"):
        self.klici = []
        odg = SimpleNamespace(
            stop_reason=stop, model="claude-opus-5-5",
            content=[SimpleNamespace(type="thinking", thinking=""), SimpleNamespace(type="text", text=besedilo)],
            usage=SimpleNamespace(input_tokens=1000, output_tokens=40000, cache_creation_input_tokens=30000,
                                  cache_read_input_tokens=0, server_tool_use=None),
        )
        brez = SimpleNamespace(parsed_output=None, stop_reason="end_turn", usage=None)  # načrt preizkuša test_nacrt.py
        self.beta = SimpleNamespace(messages=SimpleNamespace(parse=lambda **kw: brez, stream=lambda **kw: (self.klici.append(kw), LazniTok(odg))[1]))


def test_vrsta_je_registrirana():
    assert VRSTE["zgradi"].funkcija == "model3d"


def test_sporocilo_brez_mreze_terena():
    s = zgradi.sporocilo(T, None, {"zelje": ["vinska klet"]})
    assert '"h"' not in s and "vinska klet" in s and "visine_m_nm" in s


def test_napisi_vstavi_teren_in_strosek():
    c = LazniClaude("Tukaj je stran:\n```html\n" + STRAN + "\n```")
    html, s, _ = zgradi.napisi(c, T, None, {"zelje": []}, model="claude-opus-5-5", napor="medium")
    # 1000*4 + 40000*20 + 30000*5 = 954000 / 1e6
    assert s["skupaj_usd"] == pytest.approx(0.954)
    assert s["vhod"] == 31000 and s["izhod"] == 40000
    kw = c.klici[0]
    assert kw["system"][1]["cache_control"] == {"type": "ephemeral"} and "TEREN" in kw["system"][0]["text"]
    koncna = zgradi.vstavi(html, T)
    assert zgradi.MESTO not in koncna and '"st":"861"' in koncna
    assert "USD" not in koncna and "ng-cena" not in koncna


@pytest.mark.parametrize("besedilo,napaka", [
    ("ni html", "ne vsebuje"),
    (STRAN.replace("/*TEREN*/null", "null"), "mesto za teren"),
    (STRAN.split("</script></body>")[0], "ni zaključen"),
])
def test_slaba_stran(besedilo, napaka):
    with pytest.raises(zgradi.NapakaZgradi, match=napaka):
        zgradi.napisi(LazniClaude(besedilo), T, None, {}, model="claude-opus-5-5", napor="medium")


def test_stran_brez_zakljucnih_oznak():
    stran = STRAN.replace("</body></html>", "")
    html, *_ = zgradi.napisi(LazniClaude(stran), T, None, {}, model="claude-opus-5-5", napor="medium")
    assert html.endswith("</script>") and '"st":"861"' in zgradi.vstavi(html, T)


def test_nedokoncana_stran_strosek_le_v_dnevniku(caplog):
    with pytest.raises(zgradi.NapakaZgradi, match="ni bila dokončana") as e:
        zgradi.napisi(LazniClaude(STRAN[: len(STRAN) // 2], stop="max_tokens"), T, None, {},
                      model="claude-opus-5-5", napor="medium")
    assert "USD" not in str(e.value) and "USD" in caplog.text


def test_cela_stran_ob_max_tokens_obvelja():
    html, *_ = zgradi.napisi(LazniClaude(STRAN, stop="max_tokens"), T, None, {}, model="claude-opus-5-5", napor="medium")
    assert "</html>" in html.lower()


def test_obdelaj(monkeypatch):
    monkeypatch.setattr(vrsta, "teren_parcele", lambda http, ko, st: dict(T))
    monkeypatch.setattr(vrsta, "_opn_za_claude", lambda v, n, c: ({"povzetek": "A: dovoljena zidanica"}, 0.25, ""))
    from app.nastavitve import Nastavitve
    n = Nastavitve(supabase_url="", supabase_javni_kljuc="", supabase_skrivni_kljuc="", anthropic_kljuc="x")
    r = vrsta.obdelaj(vrsta.Vhod(ko="1432", st="861", zelje=["klet za vino"]), nastavitve=n, claude=LazniClaude(STRAN))
    assert set(r.datoteke) == {"model.html", "teren.json"}
    assert r.povzetek["stroski"]["skupaj_usd"] == pytest.approx(0.954 + 0.25)
    assert b"USD" not in r.datoteke["model.html"][0]


@pytest.mark.parametrize("ime", ["opn", "parcela", "sadovnjak", "zgradi"])
def test_stevilka_stavbne_parcele_z_zvezdico(ime):
    """*224/5 in 224/5 sta v katastru različni parceli; zvezdica mora priti do iskanja nespremenjena."""
    from pydantic import ValidationError

    vhod = {"ko": "1452", "objekt": {}, "zelje": ["klet"]}
    for st in ("*224/5", "*12", "224/5"):
        assert VRSTE[ime].vhod.model_validate(vhod | {"st": st}).st == st
    for st in ("**224/5", "224/*5", "*", "224/5*"):
        with pytest.raises(ValidationError, match="pattern"):
            VRSTE[ime].vhod.model_validate(vhod | {"st": st})


def test_smeri_zasnove_so_raznolike_in_ustrezajo_rabi():
    zid = {"objekt": {"vrsta": "zidanica"}}
    for i in range(30):
        s = zgradi.smeri_zasnove(zid, izbor=random.Random(i))
        assert len({z["ime"] for z in s}) == 4 and all(z["streha"].startswith("dvokapnica") for z in s)
        h = zgradi.smeri_zasnove({"objekt": {"vrsta": "enodružinska hiša"}}, izbor=random.Random(i))
        assert sum(z["streha"].startswith("dvokapnica") for z in h) >= 2
    assert len({zgradi.smeri_zasnove(zid, izbor=random.Random(i))[0]["ime"] for i in range(30)}) > 4
    assert zgradi.vrsta_rabe({"objekt": {}, "zelje": ["Zidanica s teraso"]}) == "zidanica"
    assert zgradi.smeri_zasnove({"objekt": {"vrsta": "industrijski objekt"}})


def test_slike_primera_gredo_v_sporocilo():
    c = LazniClaude(STRAN)
    zgradi.napisi(c, T, None, {}, model="m", napor="low", slike=[b"\xff\xd8\xff123"])
    v = c.klici[0]["messages"][0]["content"]
    assert [b["type"] for b in v] == ["text", "image", "text"] and v[1]["source"]["media_type"] == "image/jpeg"
    assert "## Primer objekta" in v[2]["text"] and "## Smeri zasnove" in v[2]["text"]
    with pytest.raises(zgradi.NapakaZgradi, match="Slika primera 1"):
        zgradi.vsebina("x", [b"<html>"])


def test_primer_je_usklajen_z_gradniki():
    koren = Path(__file__).resolve().parents[2]
    sys.path.insert(0, str(koren / "streznik/orodja"))
    from primer_zgradi import sestavi
    html = sestavi((koren / "model.html").read_text(encoding="utf-8"), (zgradi.MAPA / "gradniki.js").read_text(encoding="utf-8"))
    assert html == zgradi.primer(), "poženi python3 streznik/orodja/primer_zgradi.py"
    # po teh oznakah js/oprema.js najde opremo, vrata in prehode
    assert "userData.furn=true" in html and "userData.door=true" in html and html.count("window.__odprtine") == 2
    assert 'src="js/' not in html and "np-cta" not in html

"""Vrsta »sadovnjak«: razporeditev, stran in obravnava odgovora (brez pravega klica Claude API)."""

from types import SimpleNamespace

import pytest

from app import sadovnjak
from app.vrste import VRSTE

# pobočje 60 × 40 m, pada proti jugu (z narašča navzdol), 30 % naklona
NX, NY = 61, 41
T = {
    "ko": 1432, "st": "861", "area": 2400.0, "naklon": 30.0, "az": 180.0, "vaz": 180.0, "floor": 360.0,
    "grid": {"x0": -30, "z0": 20, "nx": NX, "ny": NY, "h": [int(j * 30) for j in range(NY) for _ in range(NX)]},
    "parcel": [[-28, -18], [28, -18], [28, 18], [-28, 18]], "zone": [[-3, -3], [3, -3], [3, 3], [-3, 3]],
    "zone_m2": 36.0, "bld": [], "roads": [], "raba": [{"raba": "K2", "eup": "SM015", "m2": 2364}],
}


class LazniClaude:
    def __init__(self, izbor, stop="end_turn"):
        self.klici = []
        odg = SimpleNamespace(
            stop_reason=stop, model="claude-opus-5-5", parsed_output=izbor,
            content=[SimpleNamespace(type="text", text='{"povzetek": "')],
            usage=SimpleNamespace(input_tokens=5000, output_tokens=3000, cache_creation_input_tokens=0,
                                  cache_read_input_tokens=0, server_tool_use=None),
        )
        self.beta = SimpleNamespace(messages=SimpleNamespace(parse=lambda **kw: (self.klici.append(kw), odg)[1]))


def test_vrsta_je_registrirana():
    v = VRSTE["sadovnjak"]
    assert v.funkcija == "sadovnjak"


def test_razporeditev_po_pravilih():
    st = sadovnjak.statistika(T)
    assert st["slope"] == 30 and st["az"] == 180
    plan = sadovnjak.razporedi(T, sadovnjak.PRIVZETO, st)
    c = plan["stats"]["count"]
    assert c["canopy"] >= 6 and c["low"] > 0 and c["shrub"] > 0 and c["hedge"] > 0 and c["herb"] > 0
    assert plan["swales"] and plan["guild"]
    visoka = [p for p in plan["plants"] if p["k"] == "canopy"]
    for i, a in enumerate(visoka):
        for b in visoka[i + 1:]:
            assert ((a["p"][0] - b["p"][0]) ** 2 + (a["p"][2] - b["p"][2]) ** 2) ** 0.5 >= 10.5 - 1e-6
    # nič v stavbnem delu parcele
    assert all(not (-3 <= p["p"][0] <= 3 and -3 <= p["p"][2] <= 3) for p in plan["plants"])


def test_brez_stavbnega_dela():
    plan = sadovnjak.razporedi(T | {"zone": []}, sadovnjak.PRIVZETO)
    assert plan["stats"]["count"]["canopy"] > 0


def test_izberi_in_stran():
    c = LazniClaude(sadovnjak.PRIVZETO.model_copy(update={"povzetek": "Pobočje </script> proti jugu."}))
    st = sadovnjak.statistika(T)
    izbor, s = sadovnjak.izberi(c, T, st, ["več češenj"], {}, model="claude-opus-5-5", napor="low")
    assert s["skupaj_usd"] == pytest.approx(0.08)  # 5000*4 + 3000*20 = 80000 / 1e6
    kw = c.klici[0]
    assert kw["max_tokens"] == 8000 and kw["output_config"] == {"effort": "low"} and "več češenj" in kw["messages"][0]["content"]
    html = sadovnjak.stran(T, sadovnjak.razporedi(T, izbor, st), izbor)
    assert sadovnjak.MESTO not in html and '"st":"861"' in html and "USD" not in html
    assert "<\\/script>" in html and html.count("</script>") == html.count("<script")
    assert "zidanica.gltf" not in html


def test_nedokoncan_odgovor_zetoni_le_v_dnevniku(caplog):
    c = LazniClaude(None, stop="max_tokens")
    with pytest.raises(sadovnjak.NapakaSadovnjaka, match="ni bil popoln") as e:
        sadovnjak.izberi(c, T, sadovnjak.statistika(T), [], {}, model="claude-opus-5-5", napor="low")
    assert "žeton" not in str(e.value) and "izhodnih žetonov" in caplog.text


def test_vrt_na_okoliski_parceli():
    """Gradbena parcela brez prostora: vrt gre na parcelo okoli nje, zunaj gradbene, stavb in cest."""
    gradbena = [[-5, -4], [5, -4], [5, 4], [-5, 4]]
    osnova = T | {"st": "*224/5", "area": 80.0, "parcel": gradbena, "zone": gradbena}
    with pytest.raises(sadovnjak.NapakaSadovnjaka, match="ni prostora"):  # prej: tiho prazen vrt
        sadovnjak.razporedi(sadovnjak.zemljisce_vrta(osnova), sadovnjak.PRIVZETO)
    osnova |= {"vrt": {"st": "1980", "area": 2016.0, "parcel": T["parcel"]},
               "bld": [{"p": [[15, -10], [22, -10], [22, -4], [15, -4]]}], "roads": [{"p": [[-28, 14], [28, 14]], "w": 3.0}]}
    Z = sadovnjak.zemljisce_vrta(osnova)
    plan = sadovnjak.razporedi(Z, sadovnjak.PRIVZETO)
    assert Z["st"] == "1980 (ob *224/5)" and plan["stats"]["count"]["canopy"] >= 3
    for p in plan["plants"]:
        x, _, z = p["p"]
        assert not (-5 <= x <= 5 and -4 <= z <= 4) and not (15 <= x <= 22 and -10 <= z <= -4) and abs(z - 14) >= 2.5


def _zazidljiva(**kw):
    """Parcela 27 × 27 m, v celoti stavbno zemljišče (kot 3061, k. o. 1451)."""
    p = [[-13.5, -13.5], [13.5, -13.5], [13.5, 13.5], [-13.5, 13.5]]
    return T | {"area": 729.0, "parcel": p, "zone": p, "zone_m2": 729.0} | kw


def test_vrt_okoli_hise_na_zazidljivi_parceli():
    osnova = _zazidljiva(roads=[{"p": [[-30, 17], [30, 17]], "w": 4.0}])
    with pytest.raises(sadovnjak.NapakaSadovnjaka, match="ni prostora"):
        sadovnjak.razporedi(osnova, sadovnjak.PRIVZETO)
    Z = sadovnjak.okoli_hise(osnova, {"dolzina": 10, "sirina": 8})
    plan = sadovnjak.razporedi(Z, sadovnjak.PRIVZETO)
    c = plan["stats"]["count"]
    assert plan["okoli_hise"] and Z["dovoz"] and c["low"] + c["canopy"] >= 3 and c["shrub"] and c["hedge"]
    for p in plan["plants"]:
        x, _, z = p["p"]
        assert not (abs(x) < 5 and abs(z) < 5) and max(abs(x), abs(z)) < 13.5
        assert not (abs(x) < 2 and z > 5) or not Z["dovoz"] or abs(x - Z["roads"][-1]["p"][0][0]) >= 2.4


def test_okoli_hise_le_kadar_drugje_ni_prostora():
    assert sadovnjak.okoli_hise(T) is T and "okoli_hise" not in sadovnjak.razporedi(T, sadovnjak.PRIVZETO)
    majhna = _zazidljiva(area=80.0)
    assert sadovnjak.okoli_hise(majhna) is majhna
    assert not sadovnjak.okoli_hise(_zazidljiva())["dovoz"]


def test_brez_prostora_ne_klice_claude(monkeypatch):
    from app.vrste import sadovnjak as vrsta
    p = [[-5, -4], [5, -4], [5, 4], [-5, 4]]
    monkeypatch.setattr(vrsta, "teren_parcele", lambda *a, **k: T | {"area": 80.0, "parcel": p, "zone": p})
    c, n = LazniClaude(sadovnjak.PRIVZETO), SimpleNamespace(sadovnjak_model="claude-opus-5-5", sadovnjak_napor="low")
    with pytest.raises(sadovnjak.NapakaSadovnjaka, match="ni prostora"):
        vrsta.obdelaj(vrsta.Vhod(ko="1", st="1"), nastavitve=n, claude=c)
    assert not c.klici
    monkeypatch.setattr(vrsta, "teren_parcele", lambda *a, **k: _zazidljiva())
    r = vrsta.obdelaj(vrsta.Vhod(ko="1", st="1", projekt={"objekt": {"dolzina": 9}}), nastavitve=n, claude=c)
    assert len(c.klici) == 1 and r.povzetek["stevilo"]["hedge"] and "okoli hiše" in r.povzetek["izbor"]["opombe"][0]


def _vrste(plan, k=None):
    return {p["sp"] for p in plan["plants"] if k in (None, p["k"])}


def test_nastavitve_vrste():
    n = sadovnjak.NastavitveVrta(dodaj=["Marelica", "Robida brez trnov", "Neznana"], odstrani=["Češnja", "Leska", "Kutina"])
    izbor, brez = sadovnjak.uporabi(sadovnjak.PRIVZETO, n)
    plan = sadovnjak.razporedi(T, izbor, nastavitve=n)
    assert not brez and not _vrste(plan) & {"Češnja", "Leska", "Kutina", "Neznana"} and {"Marelica", "Robida brez trnov"} <= _vrste(plan)
    assert "Marelica" not in izbor.pasovi[0].visoka  # spodaj zastaja hladen zrak
    assert "Češnja" in sadovnjak.PRIVZETO.pasovi[2].visoka
    sadovnjak.Izbor.model_validate(izbor.model_dump())
    # brez vseh vrst sloja je sloj izklopljen, izbor pa ostane veljaven
    izbor, brez = sadovnjak.uporabi(sadovnjak.PRIVZETO, sadovnjak.NastavitveVrta(odstrani=sadovnjak.PRIVZETO.ziva_meja))
    assert brez == {"hedge"} and izbor.ziva_meja


def test_nastavitve_gostota_je_podmnozica():
    def plan(z):
        return sadovnjak.razporedi(T, sadovnjak.PRIVZETO, nastavitve=sadovnjak.NastavitveVrta(zasaditev=z))
    poln, pol, malo = plan(100), plan(50), plan(20)
    assert poln == sadovnjak.razporedi(T, sadovnjak.PRIVZETO)
    a, b, c = (x["stats"]["count"] for x in (poln, pol, malo))
    for k in ("canopy", "low", "shrub", "herb"):
        assert abs(b[k] - a[k] / 2) <= 1 and c[k] < b[k]
    assert a["hedge"] == b["hedge"]
    mesta = [{(p["k"], *p["p"]) for p in x["plants"]} for x in (poln, pol, malo)]
    assert mesta[2] < mesta[1] < mesta[0] and len(pol["guild"]) < len(poln["guild"])


def test_nastavitve_sloji_jarki_poti():
    n = sadovnjak.NastavitveVrta(izklopljeni=["canopy", "hedge"], jarki=False, poti=True)
    plan = sadovnjak.razporedi(T, sadovnjak.PRIVZETO, nastavitve=n)
    c = plan["stats"]["count"]
    assert not c["canopy"] and not c["hedge"] and c["low"] and not plan["swales"] and not plan["guild"] and plan["paths"]
    for pot in plan["paths"]:
        for x, _, z in pot["p"]:
            assert not (-3 <= x <= 3 and -3 <= z <= 3)
            assert all((p["p"][0] - x) ** 2 + (p["p"][2] - z) ** 2 >= 1.2 ** 2 - 0.05 for p in plan["plants"])
    assert sadovnjak.razporedi(T, sadovnjak.PRIVZETO, nastavitve=sadovnjak.NastavitveVrta(izklopljeni=["canopy"]))["swales"]


def test_skrite_rastline_pustijo_druge_na_mestu():
    poln = sadovnjak.razporedi(T, sadovnjak.PRIVZETO)
    sp = next(p["sp"] for p in poln["plants"] if p["k"] == "shrub")
    plan = sadovnjak.razporedi(T, sadovnjak.PRIVZETO, nastavitve=sadovnjak.NastavitveVrta(skrito=["shrub/" + sp, "guild/Gabez"]))
    assert plan["plants"] == [p for p in poln["plants"] if (p["k"], p["sp"]) != ("shrub", sp)]
    assert plan["guild"] == [g for g in poln["guild"] if g[0] != "Gabez"] and plan["stats"]["guild"] == len(plan["guild"])
    assert plan["stats"]["count"]["shrub"] < poln["stats"]["count"]["shrub"] and plan["skrito"] == ["guild/Gabez", "shrub/" + sp]
    with pytest.raises(sadovnjak.NapakaSadovnjaka, match="skrite vse"):
        sadovnjak.razporedi(T, sadovnjak.PRIVZETO, nastavitve=sadovnjak.NastavitveVrta(skrito=sorted({f"{p['k']}/{p['sp']}" for p in poln["plants"]})))


def test_vsi_sloji_izklopljeni_ne_klice_claude(monkeypatch):
    from app.vrste import sadovnjak as vrsta
    monkeypatch.setattr(vrsta, "teren_parcele", lambda *a, **k: T)
    c, n = LazniClaude(sadovnjak.PRIVZETO), SimpleNamespace(sadovnjak_model="claude-opus-5-5", sadovnjak_napor="low")
    vsi = {"izklopljeni": ["canopy", "low", "shrub", "hedge", "herb"]}
    with pytest.raises(sadovnjak.NapakaSadovnjaka, match="vsi sloji"):
        vrsta.obdelaj(vrsta.Vhod(ko="1", st="1", vrt=vsi), nastavitve=n, claude=c)
    assert not c.klici
    r = vrsta.obdelaj(vrsta.Vhod(ko="1", st="1", vrt={"odstrani": ["Češnja"]}), nastavitve=n, claude=c)
    assert "teh vrst ne sme biti: Češnja" in c.klici[0]["messages"][0]["content"]
    assert "Češnja" not in str(r.povzetek["izbor"]["pasovi"]) and r.povzetek["nastavitve"]["odstrani"] == ["Češnja"]

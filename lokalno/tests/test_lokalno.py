"""Lokalni delavec brez omrežja: odjemalec Claude Code (lažni ukaz), strošek in potek opravila."""

import json
import stat
import sys
from pathlib import Path

import pytest
from pydantic import BaseModel

sys.path[:0] = [str(Path(__file__).resolve().parents[1]), str(Path(__file__).resolve().parents[2] / "streznik")]

import claude_cli  # noqa: E402
import delavec  # noqa: E402
from app.vrste import Rezultat  # noqa: E402
from claude_cli import ClaudeCLI, NapakaClaude  # noqa: E402
from shramba import DiskShramba  # noqa: E402


@pytest.fixture(autouse=True)
def brez_brskalnika(monkeypatch):
    """Preverbo modela v brskalniku preizkuša test_preverba.py; tu vrača »v redu«."""
    monkeypatch.setattr(delavec.pv, "preveri", lambda html: delavec.pv.Izid())


class Shema(BaseModel):
    ime: str
    st: int


@pytest.fixture
def lazni(tmp_path):
    """Lažni »claude«: vrača odgovore po vrsti in zapisuje argumente, vhod in okolje."""
    def naredi(*odgovori):
        (tmp_path / "odg.json").write_text(json.dumps(odgovori))
        exe = tmp_path / "claude"
        exe.write_text(f"""#!{sys.executable}
import json, os, sys, pathlib
m = pathlib.Path({str(tmp_path)!r}); o = json.loads((m / "odg.json").read_text())
(m / "odg.json").write_text(json.dumps(o[1:]))
sis = open(sys.argv[sys.argv.index("--system-prompt-file") + 1], encoding="utf-8").read()
with open(m / "klici.jsonl", "a") as f:
    f.write(json.dumps({{"arg": sys.argv[1:], "vhod": sys.stdin.read(), "sistem": sis, "kljuc": os.environ.get("ANTHROPIC_API_KEY")}}) + "\\n")
print(json.dumps({{"type": "result", "is_error": False, "result": "", "stop_reason": "end_turn", "total_cost_usd": 0.1,
  "usage": {{"input_tokens": 10, "output_tokens": 5, "cache_read_input_tokens": 100}}}} | o[0]))
""")
        exe.chmod(exe.stat().st_mode | stat.S_IEXEC)
        return ClaudeCLI(str(exe)), lambda: [json.loads(v) for v in (tmp_path / "klici.jsonl").read_text().splitlines()]
    return naredi


KW = dict(model="claude-opus-5-5", max_tokens=100, system="Navodila č", messages=[{"role": "user", "content": "Živjo"}],
          output_config={"effort": "low"}, betas=["x"], fallbacks="default")


def test_stream_brez_kljuca_api_in_orodij(lazni, monkeypatch):
    monkeypatch.setenv("ANTHROPIC_API_KEY", "sk-placljiv")
    c, klici = lazni({"result": "<html>š</html>"})
    with c.beta.messages.stream(thinking={"type": "adaptive"}, **KW) as t:
        o = t.get_final_message()
    k = klici()[0]
    assert o.content[0].text == "<html>š</html>" and o.stop_reason == "end_turn"
    assert k["kljuc"] is None and k["vhod"] == "Živjo" and k["sistem"] == "Navodila č"
    assert k["arg"][k["arg"].index("--tools") + 1] == ""
    assert c.zetoni == 115 and c.klici == 1


def test_odgovor_daljsi_od_meje_zetonov_se_sestavi():
    """Dogodki, kot jih izpiše claude 2.1.358, ko odgovor dvakrat doseže mejo; »result« ima le zadnji kos."""
    from claude_cli import _izid

    def claude(i, *t):
        return {"type": "assistant", "message": {"id": i, "content": [{"type": "text", "text": x} for x in t]}}

    naprej = {"type": "user", "isSynthetic": True, "message": {"role": "user", "content": [
        {"type": "text", "text": "Output token limit hit. Resume directly — no apology, no recap of what you were doing."}]}}
    premislek = {"type": "assistant", "message": {"id": "m1", "content": [{"type": "thinking", "thinking": "hm"}]}}
    konec = {"type": "result", "is_error": False, "result": "3</html>"}
    izpis = [{"type": "system"}, premislek, claude("m1", "<html>1"), naprej, claude("m2", "2"), naprej, claude("m3", "3</html>"), konec]
    assert _izid("\n".join(map(json.dumps, izpis)))["result"] == "<html>123</html>"
    # brez nadaljevanja velja končni odgovor, npr. pri iskanju po spletu, kjer so vmes še druga sporočila
    izpis = [claude("m1", "Iščem …"), claude("m2", "3</html>"), konec]
    assert _izid("\n".join(map(json.dumps, izpis)))["result"] == "3</html>"


def test_parse_ponovi_ob_napacni_shemi_in_sesteje(lazni):
    c, klici = lazni({"result": '{"ime": "a"}'}, {"result": '```json\n{"ime": "a", "st": 2}\n```'})
    o = c.beta.messages.parse(output_format=Shema, **KW)
    assert o.parsed_output == Shema(ime="a", st=2) and o.usage.output_tokens == 10
    assert "ni ustrezal shemi" in klici()[1]["vhod"] and '"st"' in klici()[0]["sistem"]


def test_iskanje_dovoli_le_splet(lazni):
    c, klici = lazni({"result": "{}"})
    c.messages.create(tools=[{"name": "web_search"}], **KW)
    a = klici()[0]["arg"]
    assert a[a.index("--tools") + 1] == a[a.index("--allowedTools") + 1] == "WebSearch,WebFetch"


def test_napaka_claude(lazni):
    c, _ = lazni({"is_error": True, "result": "Usage limit reached"})
    with pytest.raises(NapakaClaude, match="Usage limit"):
        c.messages.create(**KW)


def test_strosek():
    p = delavec.lokalni_strosek({"stroski": {"vhod": 100, "izhod": 20, "skupaj_usd": 0.5, "izdelava_usd": 0.5}})["stroski"]
    assert p["zetoni"] == 120 and p["skupaj_usd"] == 0 and p["izdelava_usd"] == 0 and p["po_ceniku_usd"] == 0.5
    q = delavec.lokalni_strosek({"stroski": {"poraba_branja": {"input_tokens": 3, "output_tokens": 4}, "skupaj_usd": 1}})["stroski"]
    assert q["zetoni"] == 7


def test_disk_shramba(tmp_path):
    d = DiskShramba(tmp_path / "x" / "opn.json")
    d.shrani_vire({"obcina_sifra": 130})
    d.shrani_pogoje({"kljuc": "k", "pogoji": {}})
    e = DiskShramba(tmp_path / "x" / "opn.json")
    assert e.viri(130) and e.pogoji("k")


class LaznaSeja:
    def __init__(self):
        self.klici, self.datoteke = [], {}

    def rpc(self, ime, **t):
        self.klici.append((ime, t))

    def nalozi(self, pot, vsebina, mime):
        self.datoteke[pot] = vsebina


def test_en_del_pade_drugi_se_zapise(monkeypatch, lazni):
    c, _ = lazni()
    s = LaznaSeja()

    def obdelaj(vhod, **_):
        if vhod.st == "2":
            raise delavec.NapakaObdelave("ni terena")
        return Rezultat(
            {"stroski": {"vhod": 1, "izhod": 1}}, {"model.html": (b"<html>", "text/html")})

    v = delavec.VRSTE["zgradi"]
    lazna = type(v)(v.vhod, obdelaj, None)
    monkeypatch.setattr(delavec, "VRSTE", {"zgradi": lazna, "sadovnjak": lazna, "opn": v})
    g = delavec.Gradnja(s, {"id": "o", "projekt_id": "p", "vhod": {"zgradi": {"ko": "K", "st": "1"}, "sadovnjak": {"ko": "K", "st": "2"}}}, c)
    assert g.zazeni() is False
    zapisi = [t for i, t in s.klici if i == "zapisi_lokalno"]
    assert len(zapisi) == 1 and zapisi[0]["p_datoteke"][0] in s.datoteke
    konec = s.klici[-1]
    assert konec[0] == "zakljuci_lokalno" and konec[1]["p_napaka"] == "Gozdni vrt: ni terena"


def test_kljuc_se_shrani_le_ce_deluje(tmp_path, monkeypatch):
    import httpx
    import seja

    monkeypatch.setattr(seja, "DATOTEKA", tmp_path / "d" / "seja.json")
    s = seja.Seja("https://x.supabase.co")
    s.http = httpx.Client(transport=httpx.MockTransport(
        lambda r: httpx.Response(200 if r.headers["apikey"] == "sb_secret_dober" and "authorization" not in r.headers else 401, json=[])))
    for slab in ("sb_publishable_x", "geslo", "sb_secret_slab"):
        with pytest.raises(seja.NapakaSupabase):
            s.shrani_kljuc(slab)
    with pytest.raises(seja.NiKljuca):
        s.rpc("prevzemi_lokalno")
    s.shrani_kljuc(" sb_secret_dober\n")
    assert seja.DATOTEKA.exists() and s.rpc("prevzemi_lokalno") == []


def test_cakanje_ujame_klik_in_prezivi_izpad(monkeypatch):
    import httpx

    monkeypatch.setattr(delavec.time, "sleep", lambda _: None)
    odg = iter([[], httpx.ConnectError("x"), [], [{"id": "o"}]])

    class S:
        def rpc(self, ime):
            o = next(odg)
            if isinstance(o, Exception):
                raise o
            return o
    assert delavec.pocakaj_opravilo(S()) == {"id": "o"}
    odg = iter([[]])
    assert delavec.pocakaj_opravilo(S(), 0) is None
    odg = iter([httpx.ConnectError("x")])
    with pytest.raises(httpx.ConnectError):  # enkratno preverjanje izpada ne sme razglasiti za »ni opravila«
        delavec.pocakaj_opravilo(S(), 0)


def test_ustavi_velja_le_za_tekoci_zagon(monkeypatch, tmp_path):
    monkeypatch.setattr(delavec.sj, "DATOTEKA", tmp_path / "z" / "seja.json")
    prej = delavec.time.time()
    assert not delavec.ustavljeno(prej)
    delavec.zahtevaj_ustavitev()
    assert delavec.ustavljeno(prej) and not delavec.ustavljeno(delavec.time.time() + 1)
    assert delavec.pocakaj_opravilo(None, 60, lambda: True) is None


def test_prazna_povezava_ne_zablokira_vnosa_kljuca():
    """Chrome odpre dodatno povezavo, po kateri nič ne pošlje; stran se mora vseeno naložiti."""
    import socket
    import threading
    from urllib.parse import urlsplit

    import httpx
    import seja

    class S:
        url = "https://x.supabase.co"

        def shrani_kljuc(self, k):
            assert k == "sb_secret_a"

    odg, niti = [], []

    def brskalnik(naslov):
        u = urlsplit(naslov)
        prazna = socket.create_connection((u.hostname, u.port))

        def teci():
            with prazna, httpx.Client(timeout=3, trust_env=False) as c:
                odg.append(c.get(naslov).text)
                odg.append(c.post(naslov, data={"kljuc": "sb_secret_a"}).text)

        niti.append(threading.Thread(target=teci))
        niti[0].start()

    assert seja.vnos_kljuca(S(), cas_s=8, odpri=brskalnik)
    niti[0].join()
    assert "lokalna_gradnja" in odg[0] and "Ključ deluje" in odg[1]


# ---------------------------------------------------------------- popravek iste parcele
import popravek as pp  # noqa: E402

TEREN = {"ko": "1432", "st": "1", "raba": [{"raba": "SK; };"}], "parcel": [[0, 0], [9, 0], [9, 9], [0, 9]],
         "floor": 300, "grid": {"x0": 0, "z0": 9, "nx": 2, "ny": 2, "h": [1, 2, 1, 2]}}
STRAN = ('<html><script type="module">import "three@0.160.0";\nconst TEREN=/*TEREN*/null;\nconst naklon=30;\n'
         'const kritina="siva";\n</script><body></body></html>')
MENJAVA = "<<<<<<< ISCI\nconst naklon=30;\n=======\nconst naklon=35;\n>>>>>>> ZAMENJAJ"


def _stara():
    oznaka = '<div id="ng-cena">Izdelava strani: lokalno (naročnina) · 1 + 1 žetonov</div>'  # imajo jo strani pred 28. 12. 2026
    return pp.zgradi.vstavi(STRAN, TEREN).replace("</body>", oznaka + "</body>")


def _obd(i, vrsta, **vhod):
    return {"id": i, "vrsta": vrsta, "vhod": {"ko": "1432 Korita", "st": "1"} | vhod, "datoteke": [f"p/{i}/model.html"]}


def test_nacrt_po_delih():
    prej = [_obd("m2", "zgradi", zelje=["a"], objekt={"naklon": 30}), _obd("m1", "zgradi"),
            _obd("v1", "sadovnjak", zelje=["a"]), _obd("o1", "opn")]
    v = {"ko": "1432", "st": "1"}
    n = pp.nacrtuj({"opn": v, "zgradi": v | {"zelje": ["a", "b"], "objekt": {"naklon": 35}}, "sadovnjak": v | {"zelje": ["a"]}}, prej)
    assert (n["opn"].nacin, n["sadovnjak"].nacin) == ("prenos", "prenos")
    assert n["zgradi"].nacin == "popravek" and n["zgradi"].osnova["id"] == "m2"
    assert n["zgradi"].spremembe == ["nova želja: b", "objekt.naklon: 30.0 → 35.0"]
    for novo in ({"st": "2"}, {"znova": True}, {"objekt": {"vrsta": "zidanica"}}):
        assert pp.nacrtuj({"zgradi": v | novo}, prej)["zgradi"].nacin == "polna"


def test_izrecni_popravek_le_iste_parcele():
    v = {"ko": "1432", "st": "1", "popravek": {"osnova": "m1", "popravki": ["rdeča streha"]}}
    n = pp.nacrtuj({"zgradi": v}, [_obd("m2", "zgradi"), _obd("m1", "zgradi")])["zgradi"]
    assert (n.nacin, n.osnova["id"], n.spremembe) == ("popravek", "m1", ["rdeča streha"])
    with pytest.raises(delavec.NapakaObdelave):
        pp.nacrtuj({"zgradi": v | {"st": "2"}}, [_obd("m1", "zgradi")])


def test_popravek_strani_ohrani_teren_in_ostalo(lazni):
    c, klici = lazni({"result": MENJAVA.replace("naklon=30", "naklon=31")}, {"result": MENJAVA})
    r = pp.popravi_zgradi(c, _stara(), {"opn": True}, ["naklon 35"], model="claude-opus-5-5", napor="low")
    html = r.datoteke["model.html"][0].decode()
    assert "naklon=35" in html and 'kritina="siva"' in html and "ng-cena" not in html
    assert pp.izlusci_teren(html)[1] == TEREN and r.povzetek["opn"] is True
    k = klici()
    assert len(k) == 2 and '"grid"' not in k[0]["vhod"] and "0-krat" in k[1]["vhod"]
    assert r.povzetek["stroski"]["vhod"] == 220


def test_popravek_strani_dvakrat_neuspesen_ali_brez(lazni):
    c, _ = lazni({"result": "x"}, {"result": "x"})
    with pytest.raises(delavec.NapakaObdelave, match="Zgradi vse znova"):
        pp.popravi_zgradi(c, _stara(), {}, ["x"], model="claude-opus-5-5", napor="low")
    c, _ = lazni({"result": "BREZ SPREMEMB"})
    with pytest.raises(pp.BrezSprememb):
        pp.popravi_zgradi(c, _stara(), {}, ["x"], model="claude-opus-5-5", napor="low")


def test_popravek_vrta_spremeni_le_vrnjena_polja(lazni):
    izbor = pp.sadovnjak.PRIVZETO.model_dump()
    kw = KW | {"output_format": pp.sadovnjak.Izbor}
    c, _ = lazni({"result": '{"ziva_meja": ["Gaber"]}'}, {"result": json.dumps({"ziva_meja": izbor["ziva_meja"]})})
    vrt = pp.ClaudeZaVrt(c, izbor, ["živa meja iz gabra"])
    assert vrt.beta.messages.parse(**kw).parsed_output.model_dump() == izbor | {"ziva_meja": ["Gaber"]}
    with pytest.raises(pp.BrezSprememb):
        vrt.beta.messages.parse(**kw)
    # vrt po starih pravilih razporeditve se postavi znova tudi z istimi vrstami
    c, _ = lazni({"result": "{}"})
    assert pp.ClaudeZaVrt(c, izbor, ["vrt okoli parcele"], znova=True).beta.messages.parse(**kw).parsed_output.model_dump() == izbor


def test_popravek_vrta_prevec_opomb_ali_rastlin(lazni):
    """Odvečne opombe se izpustijo, preveč rastlin pa se vpraša še enkrat; gradnja zaradi tega ne pade."""
    izbor = pp.sadovnjak.PRIVZETO.model_dump()
    kw = KW | {"output_format": pp.sadovnjak.Izbor}
    c, _ = lazni({"result": json.dumps({"opombe": [f"o{i}" for i in range(7)]})})
    nov = pp.ClaudeZaVrt(c, izbor, ["vrt okoli hiše"]).beta.messages.parse(**kw).parsed_output
    assert nov.opombe == ["o0", "o1", "o2", "o3", "o4"]
    c, _ = lazni({"result": json.dumps({"ziva_meja": list("abcdefghijklmnopq")})}, {"result": '{"ziva_meja": ["Gaber"]}'})
    nov = pp.ClaudeZaVrt(c, izbor, ["živa meja"]).beta.messages.parse(**kw).parsed_output
    assert nov.ziva_meja == ["Gaber"]
    assert '"maxItems": 16' in json.dumps(pp.PopravekIzbora.model_json_schema())


def _teren_vrta():
    n = 41
    return {"ko": 1432, "st": "1", "area": 1600.0, "vaz": 180.0, "floor": 300.0, "zone": [], "bld": [], "roads": [],
            "grid": {"x0": -20, "z0": 20, "nx": n, "ny": n, "h": [j * 30 for j in range(n) for _ in range(n)]},
            "parcel": [[-19, -19], [19, -19], [19, 19], [-19, 19]]}


def test_nastavitve_vrta_brez_claude(lazni, monkeypatch):
    """Plošča »Vrt«: hiša ostane, vrt dobi nove nastavitve brez klica Claude; opisan popravek ga še vedno pokliče."""
    from app.vrste import sadovnjak as vrsta
    monkeypatch.setattr(vrsta, "teren_parcele", lambda *a, **k: _teren_vrta())

    class S(LaznaSeja):
        def koncane(self, _):
            return [_obd("v", "sadovnjak"), _obd("m", "zgradi")]

        def rezultat(self, _):
            return {"izbor": pp.sadovnjak.PRIVZETO.model_dump(), "razporeditev": pp.sadovnjak.RAZPOREDITEV}

    def gradi(c, popravki, vrt):
        s = S()
        g = delavec.Gradnja(s, {"id": "o", "projekt_id": "p", "vhod": {"sadovnjak": {
            "ko": "1432", "st": "1", "vrt": vrt, "popravek": {"osnova": "v", "popravki": popravki}}}}, c)
        assert g.nacrtaj() == "popravek" and g.zazeni() is True, g.napake
        assert [t["p_obdelava"] for i, t in s.klici if i == "prenesi_lokalno"] == ["m"]
        return next(t["p_rezultat"] for i, t in s.klici if i == "zapisi_lokalno")
    c, _ = lazni()
    vrt = {"dodaj": ["Marelica"], "odstrani": ["Leska"], "zasaditev": 50}
    r = gradi(c, [pp.NASTAVITVE_VRTA + "gostota 50 %"], vrt)
    assert c.klici == 0 and r["stroski"]["zetoni"] == 0 and r["nastavitve"]["zasaditev"] == 50
    assert "Leska" not in r["izbor"]["ziva_meja"] and "Marelica" in r["izbor"]["pasovi"][2]["visoka"]
    # opis vrne odstranjeno vrsto: velja opis, ne stara nastavitev
    c, klici = lazni({"result": '{"ziva_meja": ["Leska"]}'})
    r = gradi(c, ["dodaj nazaj lesko"], vrt)
    assert c.klici == 1 and r["izbor"]["ziva_meja"] == ["Leska"]
    # oboje skupaj: Claude dobi le opis
    c, klici = lazni({"result": "{}"})
    r = gradi(c, ["več sivke", pp.NASTAVITVE_VRTA + "brez jarkov"], {"jarki": False})
    assert "brez jarkov" not in klici()[0]["vhod"] and r["stevilo"]["jarki"] == 0


def test_nacrt_ob_spremenjenih_nastavitvah_vrta():
    v = {"ko": "1432", "st": "1"}
    prej = [_obd("m", "zgradi"), _obd("v", "sadovnjak")]
    n = pp.nacrtuj({"zgradi": v, "sadovnjak": v | {"vrt": {"poti": True}}}, prej)
    assert n["zgradi"].nacin == "prenos" and n["sadovnjak"].nacin == "popravek"
    assert n["sadovnjak"].nastavitve_vrta and not n["sadovnjak"].za_claude
    pp.izloci_nezadete(None, n, model="x")  # presoja Claude ni potrebna
    # starejši projekt: prejšnja polja sadovnjaka izginejo, 3D model zato ni spremenjen
    star = v | {"projekt": {"sadovnjak": {"delez": 60, "jarki": False}}}
    prej = [_obd("m", "zgradi") | {"vhod": star}, _obd("v", "sadovnjak") | {"vhod": star}]
    n = pp.nacrtuj({"zgradi": v, "sadovnjak": v | {"vrt": {"zasaditev": 60}}}, prej)
    assert n["zgradi"].nacin == "prenos" and not n["sadovnjak"].za_claude and n["sadovnjak"].nastavitve_vrta


def test_opravilo_popravek_v_celoti(lazni, capsys):
    """Želja o strehi: model se popravi, vrt izloči kratko vprašanje, OPN se prenese."""
    class S(LaznaSeja):
        def koncane(self, _):
            return [_obd("m", "zgradi"), _obd("v", "sadovnjak"), _obd("o", "opn")]

        def rezultat(self, _):
            return {"opn": True, "stroski": {"skupaj_usd": 0}}

        def prenesi(self, pot):
            assert pot == "p/m/model.html"
            return _stara().encode()
    c, _ = lazni({"result": '{"zgradi": true, "sadovnjak": false}'}, {"result": MENJAVA})
    v = {"ko": "1432", "st": "1"}
    s = S()
    g = delavec.Gradnja(s, {"id": "o", "projekt_id": "p", "vhod": {"opn": v, "zgradi": v | {"zelje": ["b"]}, "sadovnjak": v | {"zelje": ["b"]}}}, c)
    assert g.nacrtaj() == "popravek" and g.zazeni() is True
    assert {t["p_obdelava"] for i, t in s.klici if i == "prenesi_lokalno"} == {"o", "v"}
    z = [t for i, t in s.klici if i == "zapisi_lokalno"]
    assert len(z) == 1 and z[0]["p_rezultat"]["stroski"]["popravek"] and z[0]["p_rezultat"]["popravek"]["osnova"] == "m"
    assert b"ng-cena" not in next(x for k, x in s.datoteke.items() if k.endswith("model.html"))
    assert s.klici[-1][1]["p_poraba"]["nacin"] == "popravek" and s.klici[-1][1]["p_napaka"] is None
    izpis = capsys.readouterr().out
    assert "✓ Gozdni vrt: brez sprememb, 0 žetonov" in izpis and "✓ 3D model: popravek, " in izpis


def test_popravek_pove_kaj_je_in_kaj_ni_izvedel(lazni):
    vrstice = "\nIZVEDENO: strmejša streha\n- NI IZVEDENO: garaža za dva avta, zahteva nov tloris\n"
    c, _ = lazni({"result": MENJAVA + vrstice})
    r = pp.popravi_zgradi(c, _stara(), {}, ["naklon 35, garaža"], model="claude-opus-5-5", napor="low")
    pricakovano = {"izvedeno": ["strmejša streha"], "neizvedeno": ["garaža za dva avta, zahteva nov tloris"]}
    assert r.povzetek["porocilo"] == pricakovano and b"IZVEDENO" not in r.datoteke["model.html"][0]
    s = SPopravkom()
    c, _ = lazni({"result": "BREZ SPREMEMB\nNI IZVEDENO: garaža"})
    g = delavec.Gradnja(s, {"id": "o", "projekt_id": "p", "vhod": {"zgradi": {
        "ko": "1432", "st": "1", "popravek": {"osnova": "m", "popravki": ["garaža"]}}}}, c)
    g.nacrtaj()
    assert g.zazeni() is True
    assert s.klici[-1][1]["p_poraba"]["porocilo"] == {"izvedeno": [], "neizvedeno": ["garaža"]}


def test_nova_zasnova_samo_hise_prenese_opn_in_vrt(lazni):
    class S(LaznaSeja):
        def koncane(self, _):
            return [_obd("m", "zgradi"), _obd("v", "sadovnjak"), _obd("o", "opn")]
    c, _ = lazni()
    g = delavec.Gradnja(S(), {"id": "o", "projekt_id": "p", "vhod": {"zgradi": {"ko": "1432", "st": "1", "zelje": ["nov tloris"], "znova": True}}}, c)
    assert g.nacrtaj() == "polna" and sorted(g.preneseni) == ["o", "v"]
    g.koncaj_javljati()


class SPopravkom(LaznaSeja):
    def koncane(self, _):
        return [_obd("m", "zgradi")]

    def rezultat(self, _):
        return {"stroski": {"skupaj_usd": 0}}

    def prenesi(self, pot):
        return _stara().encode()


@pytest.mark.parametrize("po, stara_napak, uspeh", [([], 0, True), (["B"], 0, False), (["B"], 1, True)])
def test_preverba_popravi_napake_in_slabsega_ne_odda(lazni, monkeypatch, tmp_path, po, stara_napak, uspeh):
    """Najdena napaka gre enkrat v popravek; slabša različica od prejšnje se ne odda, stara napaka pa popravka ne ustavi."""
    pv = delavec.pv
    monkeypatch.setattr(delavec.sj, "DATOTEKA", tmp_path / "seja.json")
    izidi = [pv.Izid(["Steber visi"], {"objekt": b"jpg"}), pv.Izid(po), pv.Izid(["stara"] * stara_napak)]
    monkeypatch.setattr(pv, "preveri", lambda html: izidi.pop(0))
    c, klici = lazni({"result": MENJAVA}, {"result": MENJAVA.replace("naklon=30", "naklon=35").replace("naklon=35;\n>", "naklon=36;\n>")})
    s = SPopravkom()
    vhod = {"zgradi": {"ko": "1432", "st": "1", "popravek": {"osnova": "m", "popravki": ["dodaj frčado"]}}}
    g = delavec.Gradnja(s, {"id": "o", "projekt_id": "p", "vhod": vhod}, c)
    g.nacrtaj()
    assert g.zazeni() is uspeh
    k = klici()
    assert "function frcada(" in k[0]["vhod"] and "Steber visi" in k[1]["vhod"] and c.klici == 2
    assert (tmp_path / "opravila/slike_o/objekt.jpg").read_bytes() == b"jpg"
    z = [t for i, t in s.klici if i == "zapisi_lokalno"]
    if uspeh:
        assert z[0]["p_rezultat"]["preverba"]["napake"] == po and z[0]["p_rezultat"]["stroski"]["vhod"] == 220
        assert b"naklon=36" in next(x for n, x in s.datoteke.items() if n.endswith("model.html"))
    else:
        assert not z and "ni prestal preverbe" in s.klici[-1][1]["p_napaka"]


def test_gradniki_se_dodajo_enkrat_z_odvisnostmi():
    z = pp.zgradi
    stran = '<html><script type="module">\nfunction plosca(){}\n</script></html>'
    nova = z.dodaj_gradnike(stran)
    for f in ("frcada", "steber", "izreziStreho", "stenaPod", "steklo", "mreza"):
        assert nova.count(f"function {f}(") == 1
    assert nova.count("function plosca(") == 1 and nova.rstrip().endswith("</script></html>")
    assert z.dodaj_gradnike(nova) == nova and z.dodaj_gradnike(z.primer()) == z.primer()


def test_opravilo_z_enim_delom_prenese_ostale(lazni):
    class S(LaznaSeja):
        def koncane(self, _):
            return [_obd("v2", "sadovnjak"), _obd("v1", "sadovnjak"), _obd("m", "zgradi"), _obd("x", "opn", st="9")]
    c, _ = lazni()
    vhod = {"zgradi": {"ko": "1432", "st": "1", "popravek": {"osnova": "m", "popravki": ["b"]}}}
    g = delavec.Gradnja(S(), {"id": "o", "projekt_id": "p", "vhod": vhod}, c)
    assert g.nacrtaj() == "popravek" and g.preneseni == ["v2"] and c.klici == 0


def test_nov_vrt_ob_obstojecem_modelu(lazni, monkeypatch):
    """Opravilo samo za vrt: model se prenese v prikaz, vrt pa dobi mere objekta iz zadnjega modela iste parcele."""
    dobil = []

    def obdelaj(vhod, **_):
        dobil.append(vhod.projekt)
        return Rezultat({"stroski": {"vhod": 1, "izhod": 1}}, {"plan.json": (b"{}", "application/json")})

    class S(LaznaSeja):
        def koncane(self, _):
            return [_obd("x", "zgradi", st="9", objekt={"dolzina": 30}), _obd("m", "zgradi", objekt={"dolzina": 11})]
    v = delavec.VRSTE["sadovnjak"]
    monkeypatch.setitem(delavec.VRSTE, "sadovnjak", type(v)(v.vhod, obdelaj, None))
    c, _ = lazni()
    s = S()
    g = delavec.Gradnja(s, {"id": "o", "projekt_id": "p", "vhod": {"sadovnjak": {"ko": "1432", "st": "1"}}}, c)
    assert g.nacrtaj() == "polna" and g.zazeni() is True
    assert dobil == [{"objekt": {"dolzina": 11}}] and [t["p_obdelava"] for i, t in s.klici if i == "prenesi_lokalno"] == ["m"]


# ---------------------------------------------------------------- več opravil hkrati
def _vrsta(monkeypatch, tmp_path, obdelaj):
    v = delavec.VRSTE["zgradi"]
    monkeypatch.setattr(delavec, "VRSTE", {"zgradi": type(v)(v.vhod, obdelaj, None)})
    monkeypatch.setattr(delavec, "PREVERI_S", 0.02)
    monkeypatch.setattr(delavec.sj, "DATOTEKA", tmp_path / "z" / "seja.json")


class Vrsta(LaznaSeja):
    """Kot baza: ista parcela ni na voljo, dokler je v teku."""
    def __init__(self, *parcele):
        import threading
        super().__init__()
        self.z, self.teko, self.zakljuceno = threading.Lock(), {}, {}
        self.caka = [{"id": f"{i}" * 8, "projekt_id": "p", "ustvarjeno": "2026-12-22T15:00:00+00:00",
                      "vhod": {"zgradi": {"ko": "1432", "st": st}}} for i, st in enumerate(parcele, 1)]

    def koncane(self, _):
        return []

    def rpc(self, ime, **t):
        with self.z:
            super().rpc(ime, **t)
            if ime == "prevzemi_lokalno":
                o = next((o for o in self.caka if o["vhod"]["zgradi"]["st"] not in self.teko.values()), None)
                if o:
                    self.caka.remove(o)
                    self.teko[o["id"]] = o["vhod"]["zgradi"]["st"]
                return [o] if o else []
            if ime == "zakljuci_lokalno":
                self.teko.pop(t["p_id"])
                self.zakljuceno[t["p_id"]] = t


def test_vec_opravil_hkrati_in_napaka_enega(monkeypatch, tmp_path, lazni, capsys):
    import threading
    import time
    zdaj, najvec, z = [], [], threading.Lock()

    def obdelaj(vhod, claude, **_):
        with z:
            zdaj.append(vhod.st)
            najvec.append(list(zdaj))
        time.sleep(0.15)
        with z:
            zdaj.remove(vhod.st)
        claude.poraba["input_tokens"] += int(vhod.st)
        if vhod.st == "2":
            raise delavec.NapakaObdelave("ni terena")
        return Rezultat({"stroski": {"vhod": int(vhod.st), "izhod": 0}}, {})

    _vrsta(monkeypatch, tmp_path, obdelaj)
    exe = lazni()[0].exe
    s = Vrsta("1", "1", "2", "3", "4")
    izidi = delavec.obdelaj_vse(s, s.rpc("prevzemi_lokalno")[0], lambda: ClaudeCLI(exe), 3)
    assert max(map(len, najvec)) == 3 and all(len(x) == len(set(x)) for x in najvec)
    assert sorted(ok for ok, _ in izidi) == [False, True, True, True, True] and not s.caka
    assert {i[0]: t["p_poraba"]["skupaj"] for i, t in s.zakljuceno.items()} == {"1": 1, "2": 1, "3": 2, "4": 3, "5": 4}
    assert [i[0] for i, t in s.zakljuceno.items() if t["p_napaka"]] == ["3"]
    izpis = capsys.readouterr().out
    assert "[1] ✓ 3D model" in izpis and "ni terena" in izpis
    dnevniki = [p.read_text(encoding="utf-8") for p in (tmp_path / "z" / "opravila").glob("*/dnevnik.txt")]
    assert len(dnevniki) == 5 and sum("ni terena" in d for d in dnevniki) == 1


def test_omejitev_narocnine_ustavi_prevzem(monkeypatch, tmp_path, lazni):
    c, _ = lazni({"is_error": True, "result": "You've hit your session limit · resets 3pm"})

    def obdelaj(vhod, claude, **_):
        claude.messages.create(**KW)

    _vrsta(monkeypatch, tmp_path, obdelaj)
    s = Vrsta("1", "2")
    izidi = delavec.obdelaj_vse(s, s.rpc("prevzemi_lokalno")[0], lambda: ClaudeCLI(c.exe), 1)
    assert [ok for ok, _ in izidi] == [False] and len(s.caka) == 1


def test_ne_ponovi_opravila_brez_zapisanega_konca(monkeypatch, tmp_path, lazni):
    _vrsta(monkeypatch, tmp_path, lambda vhod, **_: Rezultat({"stroski": {"vhod": 1, "izhod": 0}}, {}))
    s = Vrsta("1")
    o = s.rpc("prevzemi_lokalno")[0]
    s.caka, s.teko = [o], {}
    zakljuci = s.rpc
    s.rpc = lambda ime, **t: (_ for _ in ()).throw(delavec.sj.NapakaSupabase("x")) if ime == "zakljuci_lokalno" else zakljuci(ime, **t)
    exe, nov = lazni()[0].exe, []
    assert [ok for ok, _ in delavec.obdelaj_vse(s, o, lambda: nov.append(ClaudeCLI(exe)) or nov[-1], 1)] == [False]
    assert nov[0].nezakljuceno


def test_popravek_poslan_med_popravkom_gradi_na_novem():
    v = {"ko": "1432", "st": "1"}
    prej = [_obd("m2", "zgradi", popravek={"osnova": "m1", "popravki": ["a"]}) | {"konec": "2026-12-22T15:10:00+00:00"}, _obd("m1", "zgradi")]
    vhod = {"zgradi": v | {"popravek": {"osnova": "m1", "popravki": ["b"]}}}
    assert pp.nacrtuj(vhod, prej, "2026-12-22T15:05:00+00:00")["zgradi"].osnova["id"] == "m2"
    assert pp.nacrtuj(vhod, prej, "2026-12-22T15:15:00+00:00")["zgradi"].osnova["id"] == "m1"


def test_stevilo_hkratnih(monkeypatch):
    assert delavec.argumenti([]).hkrati == 3 and delavec.argumenti(["cakaj", "--hkrati", "5"]).hkrati == 5
    monkeypatch.setenv("ZGRADIMO_HKRATI", "2")
    assert delavec.argumenti([]).hkrati == 2
    with pytest.raises(SystemExit) as e:
        delavec.argumenti(["--hkrati", "9"])
    assert e.value.code == 1


def test_shramba_dveh_zagonov_se_zdruzi(tmp_path):
    a, b = DiskShramba(tmp_path / "opn.json"), DiskShramba(tmp_path / "opn.json")
    a.shrani_pogoje({"kljuc": "a"})
    b.shrani_pogoje({"kljuc": "b"})
    assert DiskShramba(tmp_path / "opn.json").pogoji("a")


def test_seznam_za_aplikacijo():
    import seznam as sz
    from datetime import datetime, timedelta, timezone
    zdaj = datetime.now(timezone.utc)
    cas = lambda m: (zdaj - timedelta(minutes=m)).isoformat()  # noqa: E731
    vhod = {k: {"ko": "1432 Korita", "st": "856/1", "zelje": ["več oken"]} for k in ("opn", "zgradi", "sadovnjak")}
    vhod["zgradi"]["objekt"] = {"vrsta": "hiša", "dolzina": 9.5, "sirina": 7}
    osnova = {"vhod": vhod, "projekti": {"naziv": "Projekt 1"}, "poraba": None, "napaka": None, "obvesceno": None, "konec": None,
              "napredek": None, "rezultati": {}, "zacetek": None, "osvezeno": None, "ustvarjeno": cas(60)}
    odprta = [
        osnova | {"id": "a", "stanje": "v_teku", "zacetek": cas(5), "osvezeno": cas(0), "napredek": "Pogoji OPN: končano · 3D model: v delu",
                  "rezultati": {"opn": {"id": "b1"}, "sadovnjak": {"id": "b0"}}},
        osnova | {"id": "b", "stanje": "v_teku", "zacetek": cas(50), "osvezeno": cas(30)},
        osnova | {"id": "c", "stanje": "cakajoce"}]
    zaprta = [osnova | {"id": "d", "stanje": "koncano", "zacetek": cas(30), "konec": cas(20), "obvesceno": cas(20),
                        "poraba": {"skupaj": 173627, "po_ceniku_usd": 0.9, "omejitev": {"okno": {"pred": 1, "po": 2, "poraba": 1}}},
                        "rezultati": {"zgradi": {"id": "x", "datoteke": ["p/x/model.html"]}, "sadovnjak": {"id": "y", "datoteke": ["p/y/plan.json"]}}}]
    stara = [{"id": "s", "vrsta": "sadovnjak", "stanje": "napaka", "vhod": vhod["sadovnjak"], "napaka": "x", "datoteke": None, "stroski": None,
              "projekti": None, "ustvarjeno": cas(9), "zacetek": None, "konec": cas(8)}]
    # b0 je prenesena starejša različica, zato se njeni žetoni ne štejejo
    dela = [{"id": "b1", "zacetek": cas(4), "stroski": {"zetoni": 1000}}, {"id": "b0", "zacetek": cas(900), "stroski": {"zetoni": 7}}]

    class Seja:
        def beri(self, pot):
            return dela if "id=in." in pot else stara if pot.startswith("obdelave") else odprta if "cakajoce" in pot else zaprta

    r = sz.seznam(Seja())
    a, b, c = r["aktivni"]
    assert [x["stanje"] for x in (a, b, c)] == ["dela", "prekinjeno", "caka"] and a["zetoni"] == 1000
    assert [f["stanje"] for f in a["faze"]] == ["končano", "v delu", "končano"]
    assert a["opis"] == "hiša · 9,5 × 7 m · »več oken«" and a["st"] == "856/1"
    s, d = r["zgodovina"]
    assert s["id"] == "s" and not s["povezava"] and not s["lokalno"]
    assert d["povezava"].endswith("?pot=p%2Fx%2Fmodel.html&vrt=p%2Fy%2Fplan.json") and d["email"] and d["zetoni"] == 173627
    assert d["omejitev"]["okno"]["poraba"] == 1


@pytest.mark.parametrize("ovira,koda,zadnja", [
    (None, 0, "NADALJUJ: da"), ("omejitev", 0, "NADALJUJ: ne"), ("nezakljuceno", 0, "NADALJUJ: ne"),
    ("ustavi", 4, "NADALJUJ: ne"), ("cas", 3, "NADALJUJ: da"), ("prekini", 4, "NADALJUJ: ne")])
def test_cakaj_pove_ali_naj_se_zazene_znova(monkeypatch, tmp_path, lazni, capsys, ovira, koda, zadnja):
    def pocakaj(seja, cas_s, ustavi):
        if ovira == "prekini":
            raise KeyboardInterrupt
        if ovira == "ustavi":
            delavec.zahtevaj_ustavitev()
        return None if ovira in ("ustavi", "cas") else {"id": "o"}

    def obdelaj_vse(seja, o, nov, hkrati, konec, ustavi):
        c = nov()
        if ovira:
            setattr(c, ovira, True)
        return [(True, c)]

    exe = lazni()[0].exe
    monkeypatch.setattr(delavec.sj, "DATOTEKA", tmp_path / "z" / "seja.json")
    monkeypatch.setattr(delavec, "najdi_claude", lambda: exe)
    monkeypatch.setattr(delavec, "pocakaj_opravilo", pocakaj)
    monkeypatch.setattr(delavec, "obdelaj_vse", obdelaj_vse)
    monkeypatch.setattr(delavec.opn, "_pomnilnik", None)
    monkeypatch.setattr(delavec.sys, "argv", ["delavec.py", "cakaj"])
    assert delavec.main() == koda
    assert capsys.readouterr().out.strip().endswith(zadnja)


def _usage(okno, teden, reset="Dec 23, 2:50am"):
    return (f"You are currently using your subscription\n\nCurrent session: {okno}% used · 15m of 5h · resets {reset} (Europe/Ljubljana)\n"
            f"Current week (all models): {teden}% used · day 5 of 7 · resets Dec 25, 11am (Europe/Ljubljana)\n\nLast 24h\n  55%  Turn off")


def test_omejitev_razlika_in_ponastavitev():
    import omejitev as om
    r = lambda a, b: om.vrstice(om.razlika(om.razcleni(a), om.razcleni(b)))  # noqa: E731
    assert r(_usage(11, 8), _usage(19, 8, "Dec 23, 2:49am")) == [
        "Okno 5 ur: Pred: 11 % / Po: 19 % (poraba 8 %)", "Teden: Pred: 8 % / Po: 8 % (poraba pod 1 %)"]
    assert "ponastavilo" in r(_usage(11, 8), _usage(12, 9, "Dec 23, 7:50am"))[0]
    assert "ponastavilo" in r(_usage(90, 8), _usage(3, 9))[0]
    assert om.razcleni("Usage: 0 input, 0 output") is None and om.vrstice(om.razlika(None, om.razcleni(_usage(1, 1)))) == []


def test_omejitev_preberi(tmp_path):
    import omejitev as om
    exe = tmp_path / "claude"
    exe.write_text(f"#!{sys.executable}\nimport json, sys\nassert sys.argv[1:3] == ['-p', '/usage']\n"
                   f"print(json.dumps({{'type': 'result', 'result': {_usage(11, 8)!r}}}))\n")
    exe.chmod(0o755)
    assert om.preberi(str(exe), {})["okno"][0] == 11
    exe.write_text(f"#!{sys.executable}\nprint('napaka')\n")
    assert om.preberi(str(exe), {}) is None and om.preberi(str(tmp_path / "ni"), {}) is None


@pytest.mark.parametrize("parcele,hkrati", [(("1",), False), (("1", "2"), True)])
def test_omejitev_v_porabi_opravila(monkeypatch, tmp_path, lazni, capsys, parcele, hkrati):
    import threading
    import omejitev as om
    skupaj, stanje, z = threading.Barrier(len(parcele)), [10], threading.Lock()

    def obdelaj(vhod, **_):
        skupaj.wait(5)
        with z:
            stanje[0] += 4
        skupaj.wait(5)
        return Rezultat({"stroski": {"vhod": 1, "izhod": 0}}, {})

    _vrsta(monkeypatch, tmp_path, obdelaj)
    exe, s = lazni()[0].exe, Vrsta(*parcele)
    merilec = om.Merilec(lambda: om.razcleni(_usage(stanje[0], 8)))
    delavec.obdelaj_vse(s, s.rpc("prevzemi_lokalno")[0], lambda: ClaudeCLI(exe, merilec=merilec), 3)
    po = 10 + 4 * len(parcele)
    for t in s.zakljuceno.values():
        assert t["p_poraba"]["omejitev"] == {"okno": {"pred": 10, "po": po, "poraba": po - 10},
                                             "teden": {"pred": 8, "po": 8, "poraba": 0}, "hkrati": hkrati}
    assert merilec.skupaj()["okno"]["poraba"] == po - 10
    izpis = capsys.readouterr().out
    assert f"Okno 5 ur: Pred: 10 % / Po: {po} %" in izpis and ("tekla hkrati" in izpis) == hkrati


def test_slika_gre_v_claude_kot_stream_json(lazni):
    c, klici = lazni({"result": "ok"})
    slika = {"type": "image", "source": {"type": "base64", "media_type": "image/jpeg", "data": "AAAA"}}
    with c.beta.messages.stream(**KW | {"messages": [{"role": "user", "content": [slika, {"type": "text", "text": "č"}]}]}) as t:
        assert t.get_final_message().content[0].text == "ok"
    k = klici()[0]
    assert k["arg"][k["arg"].index("--input-format") + 1] == "stream-json" and "--verbose" in k["arg"]
    assert json.loads(k["vhod"])["message"]["content"][0] == slika
    assert claude_cli._izid('{"type":"system"}\n{"type":"result","result":"x"}\n')["result"] == "x"


def test_vzori_le_iz_mape_projekta_in_nova_slika_je_polna_gradnja():
    class S:
        def prenesi(self, pot, vedro):
            return f"{vedro}:{pot}".encode()
    g = delavec.Gradnja(S(), {"projekt_id": "p1", "vhod": {}}, None)
    assert g._vzori(["p1/a-1.jpg"]) == [b"vzori:p1/a-1.jpg"]
    for pot in ("p2/a.jpg", "p1/../p2/a.jpg", "p1/a.html"):
        with pytest.raises(delavec.NapakaObdelave):
            g._vzori([pot])
    staro = [_obd("s", "zgradi", vzori=["p1/a.jpg"])]

    def nacin(**v):
        return pp.nacrtuj({"zgradi": staro[0]["vhod"] | v}, staro)["zgradi"].nacin
    assert nacin(vzori=["p1/a.jpg", "p1/b.jpg"]) == pp.POLNA
    assert nacin(vzori=[]) == nacin() == pp.PRENOS


def test_cakanje_se_ob_novi_kodi_konca_pred_prevzemom(monkeypatch):
    monkeypatch.setattr(delavec, "KODA_S", -1)
    monkeypatch.setattr(delavec, "nova_koda", lambda: True)
    assert delavec.pocakaj_opravilo(None) is None  # seje ne pokliče, opravilo ostane v vrsti


def test_nova_koda_primerja_z_githubom(monkeypatch, tmp_path):
    import subprocess as sp
    git = lambda m, *a: sp.run(["git", "-C", str(m), "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", *a], check=True, capture_output=True)  # noqa: E731
    vir, kopija = tmp_path / "vir", tmp_path / "kopija"
    sp.run(["git", "init", "-q", "-b", "main", str(vir)], check=True)
    git(vir, "commit", "-q", "--allow-empty", "-m", "a")
    sp.run(["git", "clone", "-q", str(vir), str(kopija)], check=True)
    monkeypatch.setattr(delavec, "__file__", str(kopija / "lokalno" / "delavec.py"))
    assert delavec.nova_koda() is False
    git(vir, "commit", "-q", "--allow-empty", "-m", "b")
    assert delavec.nova_koda() is True


def test_popravek_z_nelogicnim_nacrtom_se_ponovi(lazni):
    """Stran z načrtom: popravek, po katerem do sobe ni vrat, gre še enkrat k Claude; odda se logičen."""
    from tests.test_nacrt import hisa
    stara = pp.nc.vpisi(_stara(), hisa())
    vrata = next(v for v in stara.splitlines() if '"Podest", "Soba"' in v)
    slab = MENJAVA + f"\n<<<<<<< ISCI\n{vrata}\n=======\n>>>>>>> ZAMENJAJ"
    c, klici = lazni({"result": slab}, {"result": MENJAVA})
    r = pp.popravi_zgradi(c, stara, {}, ["naklon 35"], model="claude-opus-5-5", napor="low")
    k = klici()
    assert len(k) == 2 and 'id="nacrt"' in k[0]["sistem"] and "ne bi bil logičen" in k[1]["vhod"] and "Soba" in k[1]["vhod"]
    assert r.povzetek["nacrt"] == {"narejen": True, "napake": []} and b"naklon=35" in r.datoteke["model.html"][0]
    c, _ = lazni({"result": slab}, {"result": slab})
    r = pp.popravi_zgradi(c, stara, {}, ["naklon 35"], model="claude-opus-5-5", napor="low")
    assert "Soba" in r.povzetek["nacrt"]["napake"][0]

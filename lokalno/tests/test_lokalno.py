"""Lokalni delavec brez omrežja: odjemalec Claude Code (lažni ukaz), strošek in potek opravila."""

import json
import stat
import sys
from pathlib import Path

import pytest
from pydantic import BaseModel

sys.path[:0] = [str(Path(__file__).resolve().parents[1]), str(Path(__file__).resolve().parents[2] / "streznik")]

import delavec  # noqa: E402
from app.vrste import Rezultat  # noqa: E402
from claude_cli import ClaudeCLI, NapakaClaude  # noqa: E402
from shramba import DiskShramba  # noqa: E402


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


def test_strosek_in_oznaka():
    p = delavec.lokalni_strosek({"stroski": {"vhod": 100, "izhod": 20, "skupaj_usd": 0.5, "izdelava_usd": 0.5}})["stroski"]
    assert p["zetoni"] == 120 and p["skupaj_usd"] == 0 and p["izdelava_usd"] == 0 and p["po_ceniku_usd"] == 0.5
    q = delavec.lokalni_strosek({"stroski": {"poraba_branja": {"input_tokens": 3, "output_tokens": 4}, "skupaj_usd": 1}})["stroski"]
    assert q["zetoni"] == 7
    assert "lokalno (naročnina) · 1" in delavec.oznaci_lokalno("Izdelava strani: 0.52 USD · 1".encode()).decode()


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

import time
import uuid

P1 = str(uuid.uuid4())
TOCKE = [[0, 0, 400], [10, 0, 400], [0, 10, 395], [10, 10, 395]]


def projekt(s, lastnik="u-1", funkcije=("parcela",)):
    s.projekti.append({"id": P1, "lastnik": lastnik, "funkcije": list(funkcije), "stanje": "prejeto"})


def pocakaj(c, oid, z, n=50):
    for _ in range(n):
        r = c.get(f"/opravila/{oid}", headers={"Authorization": f"Bearer {z}"})
        if r.json()["stanje"] in ("koncano", "napaka"):
            return r.json()
        time.sleep(0.05)
    raise AssertionError(r.json())


def test_zdravje(odjemalec):
    r = odjemalec.get("/zdravje")
    assert r.status_code == 200 and r.json()["stanje"] == "ok"


def test_zdravje_s_preverbo_baze(odjemalec, supabase):
    r = odjemalec.get("/zdravje?baza_preveri=1")
    assert r.status_code == 200 and r.json()["baza"] == "ok"


def test_zdravje_brez_nastavitev(supabase):
    from fastapi.testclient import TestClient
    from app.main import ustvari_aplikacijo
    from app.nastavitve import Nastavitve
    with TestClient(ustvari_aplikacijo(Nastavitve("", "", ""))) as c:
        assert c.get("/zdravje").json()["stanje"] == "ni_nastavljeno"
        assert c.post("/opravila", json={"projekt_id": P1, "vrsta": "preizkus"}).status_code == 503


def test_brez_prijave(odjemalec):
    r = odjemalec.post("/opravila", json={"projekt_id": P1, "vrsta": "preizkus", "vhod": {"tocke": TOCKE}})
    assert r.status_code == 401 and "napaka" in r.json()


def test_celoten_tok(odjemalec, supabase, zeton):
    projekt(supabase)
    z = zeton("u-1")
    r = odjemalec.post("/opravila", headers={"Authorization": f"Bearer {z}"},
                       json={"projekt_id": P1, "vrsta": "preizkus", "vhod": {"tocke": TOCKE}})
    assert r.status_code == 202, r.text
    o = pocakaj(odjemalec, r.json()["id"], z)
    assert o["stanje"] == "koncano", o
    assert o["rezultat"]["naklon_odstotki"] == 50.0
    assert o["rezultat"]["azimut_padanja"] == 0.0  # pada proti severu (y narašča, z pada)
    assert o["datoteke"] == [f"{P1}/{o['id']}/ravnina.json"]
    assert o["datoteke"][0] in supabase.datoteke


def test_tuj_projekt(odjemalec, supabase, zeton):
    projekt(supabase, lastnik="drug")
    r = odjemalec.post("/opravila", headers={"Authorization": f"Bearer {zeton('u-1')}"},
                       json={"projekt_id": P1, "vrsta": "preizkus", "vhod": {"tocke": TOCKE}})
    assert r.status_code == 404
    assert supabase.obdelave == []


def test_tuje_opravilo_ni_vidno(odjemalec, supabase, zeton):
    projekt(supabase)
    r = odjemalec.post("/opravila", headers={"Authorization": f"Bearer {zeton('u-1')}"},
                       json={"projekt_id": P1, "vrsta": "preizkus", "vhod": {"tocke": TOCKE}})
    oid = r.json()["id"]
    assert odjemalec.get(f"/opravila/{oid}", headers={"Authorization": f"Bearer {zeton('u-2')}"}).status_code == 404


def test_neznana_vrsta_in_slab_vhod(odjemalec, supabase, zeton):
    projekt(supabase)
    h = {"Authorization": f"Bearer {zeton('u-1')}"}
    assert odjemalec.post("/opravila", headers=h, json={"projekt_id": P1, "vrsta": "nic"}).status_code == 400
    r = odjemalec.post("/opravila", headers=h, json={"projekt_id": P1, "vrsta": "preizkus", "vhod": {"tocke": [[1, 2, 3]]}})
    assert r.status_code == 422
    assert odjemalec.post("/opravila", headers=h, json={"projekt_id": "x", "vrsta": "preizkus"}).status_code == 422


def test_dolg_opis_je_sprejet(odjemalec, supabase, zeton, monkeypatch):
    from dataclasses import replace
    from app import vrste
    from app.vrste import Rezultat
    monkeypatch.setitem(vrste.VRSTE, "sadovnjak", replace(vrste.VRSTE["sadovnjak"], obdelaj=lambda *a, **k: Rezultat({})))
    projekt(supabase, funkcije=("sadovnjak",))
    h = {"Authorization": f"Bearer {zeton('u-1')}"}
    telo = lambda zelja: {"projekt_id": P1, "vrsta": "sadovnjak", "vhod": {"ko": "1432", "st": "861", "zelje": [zelja]}}
    opis = "več češenj " * 9000
    assert odjemalec.post("/opravila", headers=h, json=telo(opis)).status_code == 202
    assert supabase.obdelave[0]["vhod"]["zelje"] == [opis]
    assert odjemalec.post("/opravila", headers=h, json=telo("č" * 800_000)).status_code == 413


def test_funkcija_ni_v_narocilu(odjemalec, supabase, zeton, monkeypatch):
    from app import vrste
    monkeypatch.setitem(vrste.VRSTE, "samo_opn", vrste.Vrsta(vrste.preizkus.Vhod, vrste.preizkus.obdelaj, "opn"))
    projekt(supabase, funkcije=["iskalnik"])
    r = odjemalec.post("/opravila", headers={"Authorization": f"Bearer {zeton('u-1')}"},
                       json={"projekt_id": P1, "vrsta": "samo_opn", "vhod": {"tocke": TOCKE}})
    assert r.status_code == 403


def test_omejitev_hkratnih(odjemalec, supabase, zeton):
    projekt(supabase)
    for i in range(2):
        supabase.obdelave.append({"id": str(uuid.uuid4()), "projekt_id": P1, "lastnik": "u-1", "vrsta": "preizkus",
                                  "stanje": "v_teku", "poskusi": 1, "ustvarjeno": "2099-01-01T00:00:00+00:00"})
    r = odjemalec.post("/opravila", headers={"Authorization": f"Bearer {zeton('u-1')}"},
                       json={"projekt_id": P1, "vrsta": "preizkus", "vhod": {"tocke": TOCKE}})
    assert r.status_code == 429


def test_napaka_v_obdelavi(odjemalec, supabase, zeton, monkeypatch):
    from app import vrste

    def pokvarjeno(_):
        raise RuntimeError("ups")
    monkeypatch.setitem(vrste.VRSTE, "preizkus", vrste.Vrsta(vrste.preizkus.Vhod, pokvarjeno, None))
    projekt(supabase)
    z = zeton("u-1")
    r = odjemalec.post("/opravila", headers={"Authorization": f"Bearer {z}"},
                       json={"projekt_id": P1, "vrsta": "preizkus", "vhod": {"tocke": TOCKE}})
    o = pocakaj(odjemalec, r.json()["id"], z)
    assert o["stanje"] == "napaka" and "RuntimeError" in o["napaka"]


def test_cors(odjemalec):
    r = odjemalec.options("/opravila", headers={"Origin": "https://novogradnja.fotra.net",
                                                "Access-Control-Request-Method": "POST",
                                                "Access-Control-Request-Headers": "authorization,content-type"})
    assert r.headers["access-control-allow-origin"] == "https://novogradnja.fotra.net"
    r = odjemalec.options("/opravila", headers={"Origin": "https://zlobno.si", "Access-Control-Request-Method": "POST"})
    assert "access-control-allow-origin" not in r.headers


def test_preizkus_smer_padanja():
    from app.vrste import preizkus
    # teren pada proti jugovzhodu (x = vzhod raste, y = sever pada -> višina pada)
    t = [(x, y, 400 - 0.3 * x + 0.3 * y) for x in range(0, 30, 5) for y in range(0, 30, 5)]
    r = preizkus.obdelaj(preizkus.Vhod(tocke=t)).povzetek
    assert r["azimut_padanja"] == 135.0
    assert abs(r["naklon_odstotki"] - 42.43) < 0.01


def test_glave_skrivnega_kljuca(nastavitve):
    from dataclasses import replace
    from app.baza import SupabaseBaza
    assert SupabaseBaza(nastavitve, None)._glave(None) == {"apikey": "sb_secret_x"}
    star = replace(nastavitve, supabase_skrivni_kljuc="eyJ.legacy.jwt")
    assert SupabaseBaza(star, None)._glave(None)["Authorization"] == "Bearer eyJ.legacy.jwt"


def test_izgradnje_nimajo_kvote(odjemalec, supabase, zeton, monkeypatch):
    # stara stolpca izgradnje_3d in zasnove_vrta ne omejujeta več; varuje seznam dovoljenih računov
    from dataclasses import replace
    from app import vrste
    for k in ("zgradi", "sadovnjak"):
        monkeypatch.setitem(vrste.VRSTE, k, replace(vrste.VRSTE[k], vhod=vrste.preizkus.Vhod,
                                                    obdelaj=vrste.preizkus.obdelaj))
    projekt(supabase, funkcije=("model3d", "sadovnjak"))
    supabase.projekti[0] |= {"izgradnje_3d": 0, "zasnove_vrta": 0}
    z = zeton("u-1")
    for k in ("zgradi", "zgradi", "sadovnjak", "sadovnjak"):
        r = odjemalec.post("/opravila", headers={"Authorization": f"Bearer {z}"},
                           json={"projekt_id": P1, "vrsta": k, "vhod": {"tocke": TOCKE}})
        assert r.status_code == 202
        pocakaj(odjemalec, r.json()["id"], z)


def test_generiranje_le_dovoljenim_racunom(odjemalec, supabase, zeton):
    projekt(supabase)
    supabase.dovoljeni = {"testni@primer.si"}
    telo = {"projekt_id": P1, "vrsta": "preizkus", "vhod": {"tocke": TOCKE}}
    r = odjemalec.post("/opravila", headers={"Authorization": f"Bearer {zeton('u-1')}"}, json=telo)
    assert r.status_code == 403 and r.json()["koda"] == "ni_dovoljeno"
    assert "testnemu računu" in r.json()["napaka"] and supabase.obdelave == []
    z = zeton("u-1", email="Testni@primer.si")
    assert odjemalec.post("/opravila", headers={"Authorization": f"Bearer {z}"}, json=telo).status_code == 202


def test_generiranje_zaprto_ce_preverba_ne_uspe(odjemalec, supabase, zeton):
    projekt(supabase)
    supabase.dovoljeni = None  # funkcija v bazi še ni nameščena -> 404
    r = odjemalec.post("/opravila", headers={"Authorization": f"Bearer {zeton('u-1')}"},
                       json={"projekt_id": P1, "vrsta": "preizkus", "vhod": {"tocke": TOCKE}})
    assert r.status_code == 403

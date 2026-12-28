"""Načrt objekta se preveri pred izdelavo 3D modela: logičen gre naprej, nelogičen v popravek."""

import copy
from types import SimpleNamespace as NS

import pytest

from app import zgradi
from app.zgradi import dostop, nacrt as nc
from tests.test_dostop import teren
from tests.test_zgradi import STRAN, LazniTok


def pr(ime, tip, *p):
    return {"ime": ime, "tip": tip, "p": p}


def vr(e, a, b, x, z, s=0.8, vrsta="notranja"):
    return {"etaza": e, "med": (a, b), "x": x, "z": z, "sirina": s, "vrsta": vrsta}


def ok(e, prostor, x, z, vrsta="stensko"):
    return {"etaza": e, "prostor": prostor, "x": x, "z": z, "sirina": 1.2, "vrsta": vrsta}


# hiša 10 × 8 m, pritličje in mansarda; +z je dolina
HISA = {
    "lega": 0, "pritlicje_m_nm": 300.0,
    "etaze": [
        {"ime": "Pritličje", "tla": 0, "visina": 2.6, "vkopana": False, "obris": [(-5, -4, 5, 4)], "prostori": [
            pr("Dnevni prostor", "dnevna", -5, 0, 1, 4), pr("Kuhinja", "kuhinja", 1, 0, 5, 4), pr("Hodnik", "hodnik", -2, -4, 2, 0),
            pr("Kopalnica", "kopalnica", 2, -4, 5, 0), pr("Kabinet", "kabinet", -5, -4, -2, 0)]},
        {"ime": "Mansarda", "tla": 2.9, "visina": 2.8, "vkopana": False, "obris": [(-5, -4, 5, 4)], "prostori": [
            pr("Podest", "hodnik", -2, -4, 2, 0), pr("Spalnica", "spalnica", -5, 0, 1, 4), pr("Soba", "soba", 1, 0, 5, 4),
            pr("Kopalnica", "kopalnica", 2, -4, 5, 0), pr("Garderoba", "garderoba", -5, -4, -2, 0)]}],
    "vrata": [vr(0, "zunaj", "Hodnik", -1.3, -4, 1.0, "vhod"), vr(0, "Hodnik", "Dnevni prostor", -1.4, 0, 0.9), vr(0, "Dnevni prostor", "Kuhinja", 1, 2, 2, "prehod"),
              vr(0, "Hodnik", "Kopalnica", 2, -0.6), vr(0, "Hodnik", "Kabinet", -2, -0.6), vr(0, "zunaj", "Dnevni prostor", -2, 4, 2.4, "steklena"),
              vr(1, "Podest", "Spalnica", -1.4, 0), vr(1, "Podest", "Soba", 1.5, 0), vr(1, "Podest", "Kopalnica", 2, -0.6), vr(1, "Spalnica", "Garderoba", -3.5, 0)],
    "okna": [ok(0, "Kabinet", -5, -2), ok(0, "Kuhinja", 3, 4), ok(1, "Spalnica", -5, 2), ok(1, "Soba", 5, 2), ok(1, "Kopalnica", 3.5, -2, "stresno")],
    "stopnice": [{"iz": 0, "v": 1, "p": (-0.4, -3.6, 1.6, -0.9), "oblika": "dvoramne", "stopnic": 16, "spodaj": (0, -0.4), "zgoraj": (1.2, -0.4)}],
    "podpore": [], "zunanje": [{"ime": "Terasa", "vrsta": "terasa", "p": (-5, 4, 1, 7), "tla": 0}],
    "streha": {"oblika": "dvokapnica", "naklon": 40, "kap": 3.7, "sleme": 7.0}, "dostop_po_stranki": False, "razlog_vkopa": "", "zasnova": "Lesena hiša."}
LEGA = {"x": 0, "z": 0, "rotation_y_stopinj": 0, "lokalna_x_m": 12, "lokalna_z_m": 10, "ovoj_m": [12, 10], "odstraniti_stavbe": []}


def hisa(sprememba=None) -> nc.Nacrt:
    d = copy.deepcopy(HISA)
    if sprememba:
        sprememba(d)
    return nc.Nacrt.model_validate(d)


def preveri(sprememba=None, naklon=0.0, lega=None, dost=None, zelje=("hiša",), opn=None):
    return nc.preveri(hisa(sprememba), teren(naklon), lega=LEGA | (lega or {}), dostop=dost or {"garaza_dovoljena": False, "razlog": "Ni ceste."},
                      opn=opn, vhod={"objekt": {"vrsta": "enodružinska hiša"}, "zelje": list(zelje)})


@pytest.mark.parametrize("naklon", [0, 0.1, 0.2])
def test_logicna_hisa_nima_napak(naklon):
    assert preveri(naklon=naklon) == []
    assert nc.preveri(hisa()) == []


def _brez(kljuc, i):
    return lambda d: d[kljuc].pop(i)


def _klet(d):
    d["etaze"][0]["vkopana"] = True


def _garaza(d):
    d["etaze"][0]["prostori"][4] = pr("Garaža", "garaza", -5, -4, -2, 0)
    d["vrata"][4]["med"] = ("Hodnik", "Garaža")
    d["okna"].pop(0)


NAPAKE = {
    "soba brez vrat": (_brez("vrata", 7), "do prostora Soba od vhoda ni poti"),
    "brez vhoda": (_brez("vrata", 0), "nima glavnega vhoda"),
    "brez stopnic": (_brez("stopnice", 0), "Mansarda: do prostora Spalnica od vhoda ni poti"),
    "skozi spalnico": (lambda d: d["vrata"].__setitem__(7, vr(1, "Spalnica", "Soba", 1, 2)), "Soba se pride le skozi spalnico"),
    "vrata niso na steni": (lambda d: d["vrata"][3].update(x=4), "niso na skupni steni"),
    "zunanja vrata v notranji steni": (lambda d: d["vrata"][0].update(z=-1), "niso na zunanji steni"),
    "preširoka vrata": (lambda d: d["vrata"][2].update(sirina=4.6), "so širša"),
    "ozka vrata": (lambda d: d["vrata"][3].update(sirina=0.5), "široka 0,5 m, najmanj 0,65 m"),
    "spalnica brez okna": (_brez("okna", 2), "Spalnica nima okna"),
    "okno v notranji steni": (lambda d: d["okna"][2].update(x=1), "ni na zunanji steni"),
    "prekrivanje": (lambda d: d["etaze"][0]["prostori"][4].update(p=(-5, -4, 0, 0)), "se prekrivata"),
    "luknja v tlorisu": (lambda d: (d["etaze"][0]["prostori"].pop(4), d["vrata"].pop(4), d["okna"].pop(0)), "ni v nobenem prostoru"),
    "nizka etaža": (lambda d: d["etaze"][0].update(visina=2.1), "svetla višina"),
    "strme stopnice": (lambda d: d["stopnice"][0].update(stopnic=10), "visoka 29 cm"),
    "stopnice brez prostora": (lambda d: d["stopnice"][0].update(oblika="ravne"), "ni prostora za 16 stopnic"),
    "stopnice v prazno": (lambda d: d["stopnice"][0].update(zgoraj=(9, 9)), "od stopnic"),
    "previs": (lambda d: (d["etaze"][1].update(obris=[(-5, -4, 9, 4)]), d["etaze"][1]["prostori"][2].update(p=(1, 0, 9, 4))), "visi več kot 2 m"),
    "vrata v prazno": (lambda d: d["vrata"].append(vr(1, "zunaj", "Soba", 3, 4, 0.9, "steklena")), "vodijo v prazno"),
    "streha pod stropom": (lambda d: d["streha"].update(sleme=5), "nižja od stropa"),
    "naklon se ne ujema": (lambda d: d["streha"].update(naklon=15), "pri naklonu 15,0°"),
    "klet brez želje": (_klet, "ne sme biti vkopana"),
    "garaža brez dostopa": (_garaza, "Garaže ne sme biti: Ni ceste."),
    "lebdi": (lambda d: d.update(pritlicje_m_nm=304), "objekt lebdi"),
    "zasuta": (lambda d: d.update(pritlicje_m_nm=296), "vkopana"),
    "brez kuhinje": (lambda d: d["etaze"][0]["prostori"][1].update(ime="Jedilnica", tip="jedilnica") or d["vrata"][2].update(med=("Dnevni prostor", "Jedilnica"))
                     or d["okna"][1].update(prostor="Jedilnica"), "Hiša nima: kuhinje"),
    "čez ovoj": (lambda d: d["etaze"][0]["obris"].append((5, -4, 8, 4)), "sega čez ovoj"),
}


@pytest.mark.parametrize("ime", NAPAKE)
def test_nelogicen_objekt_je_zavrnjen(ime):
    sprememba, napaka = NAPAKE[ime]
    napake = preveri(sprememba)
    assert any(napaka in x for x in napake), napake


def test_zelena_klet_in_balkon_sta_v_redu():
    assert preveri(_klet, zelje=("hiša s kletjo",)) == []

    def balkon(d):
        d["vrata"].append(vr(1, "zunaj", "Soba", 3, 4, 0.9, "steklena"))
        d["zunanje"].append({"ime": "Balkon", "vrsta": "balkon", "p": (1, 4, 5, 5), "tla": 2.9})
    assert preveri(balkon) == []


def test_druge_logicne_oblike_nimajo_napak():
    """Zidanica s kletjo na strmini in pritlična hiša v obliki črke L z ravno streho: preverba ne sme javljati po krivem."""
    zidanica = {
        "lega": 0, "pritlicje_m_nm": 301.0, "podpore": [], "dostop_po_stranki": False, "razlog_vkopa": "želja: vinska klet", "zasnova": "",
        "etaze": [{"ime": "Klet", "tla": -2.8, "visina": 2.4, "vkopana": True, "obris": [(-4.5, -3, 4.5, 3)], "prostori": [
            pr("Vinska klet", "klet", -4.5, -3, 1.5, 3), pr("Predprostor", "hodnik", 1.5, -3, 4.5, 3)]},
            {"ime": "Pritličje", "tla": 0, "visina": 2.6, "vkopana": False, "obris": [(-4.5, -3, 4.5, 3)], "prostori": [
                pr("Bivalni prostor s kuhinjo", "dnevna", -4.5, -3, 1.5, 3), pr("Stopnišče", "stopnisce", 1.5, -1, 4.5, 3), pr("WC", "wc", 1.5, -3, 4.5, -1)]}],
        "vrata": [vr(0, "zunaj", "Vinska klet", -2, 3, 1.4, "vhod"), vr(0, "Vinska klet", "Predprostor", 1.5, 2.3, 0.9), vr(1, "zunaj", "Stopnišče", 4.5, 2.2, 1, "vhod"),
                  vr(1, "Stopnišče", "Bivalni prostor s kuhinjo", 1.5, 2.3, 0.9), vr(1, "Stopnišče", "WC", 2, -1), vr(1, "zunaj", "Bivalni prostor s kuhinjo", -2, 3, 3, "steklena")],
        "okna": [ok(1, "Bivalni prostor s kuhinjo", -4.5, 0)],
        "stopnice": [{"iz": 0, "v": 1, "p": (2.4, -0.9, 4.4, 1.7), "oblika": "dvoramne", "stopnic": 15, "spodaj": (3, 2.2), "zgoraj": (4, 2.2)}],
        "zunanje": [{"ime": "Balkon", "vrsta": "balkon", "p": (-4.5, 3, 1.5, 4.5), "tla": 0}, {"ime": "Vhodni podest", "vrsta": "podest", "p": (4.5, 1, 6, 3), "tla": 0}],
        "streha": {"oblika": "Dvokapnica", "naklon": 40, "kap": 2.6, "sleme": 5.3}}
    vhod = {"objekt": {"vrsta": "zidanica", "etaze": "K+P"}, "zelje": ["vinska klet, balkon proti dolini"]}
    assert nc.preveri(nc.Nacrt.model_validate(zidanica), teren(0.35), lega=LEGA, dostop={"garaza_dovoljena": False}, vhod=vhod) == []
    pritlicna = {
        "lega": 0, "pritlicje_m_nm": 300.2, "podpore": [], "dostop_po_stranki": False, "razlog_vkopa": "", "zasnova": "", "stopnice": [],
        "etaze": [{"ime": "Pritličje", "tla": 0, "visina": 2.7, "vkopana": False, "obris": [(-6, -5, 6, 0), (-6, 0, 0, 5)], "prostori": [
            pr("Bivalni prostor s kuhinjo", "dnevna", -6, 0, 0, 5), pr("Predprostor", "hodnik", -1.5, -5, 0.5, -1.5), pr("Hodnik", "hodnik", -1.5, -1.5, 6, 0),
            pr("Kopalnica", "kopalnica", -4, -5, -1.5, -2), pr("Shramba", "tehnika", -6, -5, -4, 0), pr("Garderoba", "garderoba", -4, -2, -1.5, 0),
            pr("Spalnica", "spalnica", 0.5, -5, 3.5, -1.5), pr("Otroška soba", "soba", 3.5, -5, 6, -1.5)]}],
        "vrata": [vr(0, "zunaj", "Predprostor", -0.5, -5, 1.1, "vhod"), vr(0, "Predprostor", "Hodnik", -0.5, -1.5, 1, "prehod"), vr(0, "Predprostor", "Kopalnica", -1.5, -3.5),
                  vr(0, "Hodnik", "Garderoba", -1.5, -0.6), vr(0, "Hodnik", "Bivalni prostor s kuhinjo", -0.8, 0, 0.9), vr(0, "Bivalni prostor s kuhinjo", "Shramba", -5, 0),
                  vr(0, "Hodnik", "Spalnica", 2, -1.5), vr(0, "Hodnik", "Otroška soba", 4.5, -1.5), vr(0, "zunaj", "Bivalni prostor s kuhinjo", 0, 2.5, 3, "steklena")],
        "okna": [ok(0, "Spalnica", 2, -5), ok(0, "Otroška soba", 6, -3)],
        "zunanje": [{"ime": "Terasa", "vrsta": "terasa", "p": (0, 0, 6, 5), "tla": 0}], "streha": {"oblika": "ravna", "naklon": 2, "kap": 3.2, "sleme": 3.4}}
    assert nc.preveri(nc.Nacrt.model_validate(pritlicna), teren(0.05), lega=LEGA | {"lokalna_x_m": 14, "lokalna_z_m": 12}, dostop={"garaza_dovoljena": False},
                      vhod={"objekt": {}, "zelje": []}) == []


def test_naklon_strehe_po_opn():
    opn = {"pogoji": [{"parameter": "streha_naklon", "min": 30, "max": 35, "enota": "stopinje"}]}
    assert any("mejah OPN" in x for x in preveri(opn=opn))


def test_garaza_na_koncu_dovoza():
    T = teren(0.1)
    lege, opis = dostop.lege_z_dostopom(T, None)
    lega = next(l for l in lege["lege"] if l["dovoz"] and l["dovoz"]["stran_objekta"].startswith("x") and l["ovoj_m"] == [20, 14])
    dv, znak = lega["dovoz"], 1 if lega["dovoz"]["stran_objekta"] == "x+" else -1
    t, rob = dv["vrata_vzdolz_strani_m"], znak * lega["lokalna_x_m"] / 2

    def garaza(tla):
        n = hisa(lambda d: d.update(etaze=[{"ime": "Pritličje", "tla": 0, "visina": 2.6, "vkopana": False, "obris": [(rob - znak * 6, t - 2, rob, t + 2)],
                                            "prostori": [pr("Garaža", "garaza", rob - znak * 6, t - 2, rob, t + 2)]}],
                                    vrata=[vr(0, "zunaj", "Garaža", rob, t, 2.6, "garazna")], pritlicje_m_nm=tla))
        return nc._garaza(n, [n.vrata[0]], lega, opis)
    assert garaza(dv["os"][-1][2]) == []
    assert "višini morata biti enaki" in garaza(dv["os"][-1][2] + 1)[0]
    assert "nima dovoza" in nc._garaza(hisa(_garaza), [], lega | {"dovoz": None}, opis)[0]


class Claude:
    """Vrača načrte po vrsti in nato stran."""

    def __init__(self, *nacrti):
        self.nacrti, self.klici = list(nacrti), []
        u = NS(input_tokens=10, output_tokens=5, cache_creation_input_tokens=0, cache_read_input_tokens=0, server_tool_use=None)
        odg = NS(stop_reason="end_turn", model="claude-opus-5-5", content=[NS(type="text", text=STRAN)], usage=u)
        self.beta = NS(messages=NS(
            parse=lambda **kw: (self.klici.append(kw), NS(parsed_output=self.nacrti.pop(0), usage=u, stop_reason="end_turn"))[1],
            stream=lambda **kw: (self.klici.append(kw), LazniTok(odg))[1]))


def _napisi(c):
    return zgradi.napisi(c, teren(0), None, {"objekt": {}, "zelje": []}, model="claude-opus-5-5", napor="low")


def _prva_lega(d):
    lege = dostop.lege_z_dostopom(teren(0), None)[0]["lege"]
    d["lega"] = next(i for i, l in enumerate(lege) if (l["lokalna_x_m"], l["lokalna_z_m"]) == (12, 10))


def test_model_se_pise_sele_po_popravljenem_nacrtu():
    dober, slab = hisa(_prva_lega), hisa(lambda d: (_prva_lega(d), d["vrata"].pop(7)))
    c = Claude(slab, dober)
    html, s, izid = _napisi(c)
    assert len(c.klici) == 3 and "do prostora Soba" in c.klici[1]["messages"][-1]["content"]
    assert "Preverjen načrt objekta" in c.klici[2]["messages"][0]["content"] and "ostale napake" not in c.klici[2]["messages"][0]["content"]
    # ista naključna izbira smeri zasnove za načrt in stran
    assert c.klici[2]["messages"][0]["content"].startswith(c.klici[0]["messages"][0]["content"].split("\n\nNapiši načrt")[0])
    assert izid["narejen"] and izid["napake"] == [] and "Pritličje: Kuhinja" in izid["manjka"]
    assert s["vhod"] == 30 and s["izhod"] == 15
    assert nc.preberi(html) == dober and zgradi.preveri_stran(html) == []


def test_po_treh_poskusih_obvelja_najboljsi_nacrt_z_opozorilom():
    slab = hisa(lambda d: (_prva_lega(d), d["vrata"].pop(7)))
    slabsi = hisa(lambda d: (_prva_lega(d), d["vrata"].pop(7), d["okna"].pop(2)))
    c = Claude(slabsi, slab, slabsi)
    html, _, izid = _napisi(c)
    assert len(c.klici) == 4 and len(izid["napake"]) == 1 and "ostale napake" in c.klici[3]["messages"][0]["content"]
    c = Claude(None, None, None)
    html, _, izid = _napisi(c)
    assert izid["narejen"] is False and nc.preberi(html) is None


def test_popravek_strani_ne_sme_pokvariti_logike():
    stara = nc.vpisi(STRAN, hisa())
    vrstica = next(v for v in stara.splitlines() if '"Podest", "Soba"' in v)
    assert nc.nove_napake(stara, stara) == [] and nc.nove_napake(STRAN, STRAN) == []
    assert "Soba" in nc.nove_napake(stara, stara.replace(vrstica + "\n", ""))[0]
    assert "ni veljaven" in nc.nove_napake(stara, stara.replace(vrstica, "{"))[0]
    # stara napaka popravka ne ustavi
    slaba = nc.vpisi(STRAN, hisa(_brez("vrata", 7)))
    assert nc.nove_napake(slaba, slaba.replace("Lesena", "Zidana")) == [] and nc.napake_strani(slaba)

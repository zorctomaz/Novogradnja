"""Dostop z avtom: garaža je dovoljena le tam, kamor pelje prevozna pot od ceste."""

import math

import pytest
from shapely.geometry import LineString, Polygon

from app import zgradi
from app.zgradi import dostop

PARCELA = [[-18, -20], [18, -20], [18, 22], [-18, 22]]


def teren(naklon, ceste=({"p": [[-40, 27], [40, 27]], "w": 5},), bld=()):
    """Pobočje, ki enakomerno pada proti jugu; ob spodnjem robu parcele je cesta."""
    n = 81
    return {"ko": "1", "st": "1", "az": 180.0, "floor": 300.0, "parcel": PARCELA, "zone": PARCELA, "bld": list(bld), "roads": list(ceste),
            "grid": {"x0": -40, "z0": 40, "nx": n, "ny": n, "h": [round((j - 40) * naklon * 100) for j in range(n) for _ in range(n)]}}


@pytest.mark.parametrize("naklon", [0, 0.1, 0.2, 0.3])
def test_dovoz_je_prevozen(naklon):
    T = teren(naklon)
    d = dostop.Dostop(T)
    lege, opis = dostop.lege_z_dostopom(T, None)
    assert opis["garaza_dovoljena"] is True
    z_potjo = [l for l in lege["lege"] if l["dovoz"]]
    assert z_potjo
    for l in z_potjo[::7]:
        os_ = l["dovoz"]["os"]
        assert LineString([[-40, 27], [40, 27]]).distance(LineString([p[:2] for p in os_[:2]])) < 3
        for a, b in zip(os_, os_[1:]):
            assert abs(b[2] - a[2]) <= 0.16 * math.dist(a[:2], b[:2]) + 0.02
        assert all(abs(y - 300 - float(d.visina(x, z))) <= 1.55 for x, z, y in os_)
        assert LineString([p[:2] for p in os_[:-1]]).distance(dostop._ovoj(l)) > 1.5  # pot ne gre skozi hišo


def test_na_strmini_garaze_ni():
    lege, opis = dostop.lege_z_dostopom(teren(0.7), None)
    assert opis["garaza_dovoljena"] is False and "naklonom" in opis["razlog"]
    assert lege["lege"] and all(l["dovoz"] is None for l in lege["lege"])


@pytest.mark.parametrize("ceste, stanje", [((), "ni_podatka"), (({"p": [[-40, 38], [40, 38]], "w": 4},), "ni_dostopa")])
def test_brez_ceste_garaze_ni(ceste, stanje):
    _, opis = dostop.lege_z_dostopom(teren(0, ceste), None)
    assert opis["stanje"] == stanje and opis["garaza_dovoljena"] is False and opis["razlog"]


def test_pot_se_izogne_stavbi():
    hisa = {"p": [[-10, 14], [10, 14], [10, 19], [-10, 19]], "na_parceli": False}
    r = dostop.do_obstojecega(teren(0, bld=[hisa]), {"x": 0, "z": -5, "lx": 10, "lz": 8, "rot": 0})
    assert LineString([p[:2] for p in r["dovoz"]["os"]]).distance(Polygon(hisa["p"])) > 1.5


def test_sporocilo_pove_dostop_in_ceste():
    s = zgradi.sporocilo(teren(0.7), None, {"zelje": ["garaža"]})
    assert '"garaza_dovoljena": false' in s and '"ceste": [{' in s

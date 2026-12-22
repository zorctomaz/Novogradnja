"""Lega objekta v zazidljivem delu; 720/1 je primer, pri katerem je hiša nekoč segla na kmetijsko zemljišče."""

import math

import pytest
from shapely.geometry import Polygon

from app import zgradi
from app.zgradi.lega import najdi_lege

P720 = {
    "az": 122.1,
    "zone": [[-8.92, 9.44], [-0.41, -9.45], [1.52, -12.52], [10.96, 25.08], [-1.81, 24.74], [-5.96, 25.5],
             [-12.82, 24.33], [-11.33, 14.87]],
    "parcel": [[-8.92, 9.44], [-0.41, -9.45], [9.28, -24.88], [20.08, -34.01], [22.26, -19.37], [28.81, 25.55],
               [-1.81, 24.74], [-5.96, 25.5], [-12.82, 24.33], [-11.33, 14.87]],
}


def stavba(x, z, a, b, na_parceli=True):
    return {"p": [[x, z], [x + a, z], [x + a, z + b], [x, z + b]], "na_parceli": na_parceli}


def ovoj(l):
    r = math.radians(l["rotation_y_stopinj"])
    c, s, a, b = math.cos(r), math.sin(r), l["lokalna_x_m"] / 2, l["lokalna_z_m"] / 2
    return Polygon([(l["x"] + x * c + z * s, l["z"] - x * s + z * c) for x, z in ((-a, -b), (a, -b), (a, b), (-a, b))])


def test_vse_lege_so_v_zazidljivem_delu():
    r = najdi_lege(P720 | {"bld": []})
    zona, parcela = Polygon(P720["zone"]), Polygon(P720["parcel"])
    assert {l["smer"] for l in r["lege"]} >= {"daljša stranica vzdolž plastnic", "daljša stranica vzhod–zahod"}
    for l in r["lege"]:
        o = ovoj(l)
        assert o.difference(zona).area < 0.1 and o.distance(parcela.exterior) > 3.9
        assert l["odstraniti_stavbe"] == []


def test_stavba_ostane_ce_je_prostor_sicer_se_odstrani():
    mala = stavba(-1, -8, 4, 4)
    r = najdi_lege(P720 | {"bld": [mala]})
    assert any(l["ovoj_m"] == [12, 8] and not l["odstraniti_stavbe"] for l in r["lege"])
    velika = stavba(-9, 7, 18, 16)
    r = najdi_lege(P720 | {"bld": [mala, velika]})
    l = next(l for l in r["lege"] if l["ovoj_m"] == [12, 8])
    assert l["odstraniti_stavbe"] == [{"bld": 1, "m2": 288}]


def test_sosedove_stavbe_se_ne_odstrani():
    r = najdi_lege(P720 | {"bld": [stavba(-20, -20, 60, 60, na_parceli=False)]})
    assert r["lege"] == []


def test_vzhod_zahod_in_odmik_iz_opn():
    r = najdi_lege(P720 | {"bld": []}, {"pogoji": [{"parameter": "odmik_meja", "min": 2.5}]})
    assert r["odmik_od_meje_m"] == 2.5
    l = next(l for l in r["lege"] if l["smer"] == "daljša stranica vzhod–zahod")
    x0, y0, x1, y1 = ovoj(l).bounds
    assert x1 - x0 == pytest.approx(l["ovoj_m"][0]) and y1 - y0 == pytest.approx(l["ovoj_m"][1])


def test_brez_zazidljivega_dela():
    assert najdi_lege(P720 | {"zone": [], "bld": []}) is None


def test_sporocilo_ima_lege():
    T = P720 | {"bld": [], "floor": 380.0, "grid": {"x0": -40, "z0": 40, "nx": 81, "ny": 81, "h": [0] * 6561}}
    assert "Možne lege" in zgradi.sporocilo(T, None, {})

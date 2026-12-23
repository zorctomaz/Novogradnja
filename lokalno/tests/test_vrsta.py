"""Vrsta objekta v seznamu za aplikacijo (lokalno/vrsta.py, ista pravila kot js/namembnost.js)."""

import sys
from pathlib import Path

import pytest

sys.path[:0] = [str(Path(__file__).resolve().parents[1]), str(Path(__file__).resolve().parents[2] / "streznik")]

import seznam  # noqa: E402
import vrsta as vr  # noqa: E402

HISA = {"vrsta": vr.PRIVZETA}


@pytest.mark.parametrize(("zelje", "vrsta"), [
    (["ZGRADI NOVO ZIDANICO POPOLNOMA IZ NULE"], "zidanica"),
    (["zidanica s kletjo", "obrni hišo proti jugu"], "zidanica"),
    (["odmik od sosednje zidanice"], ""),
    (["ne enodružinska hiša, ampak zidanica"], "zidanica"),
    (["zidanica", "raje stanovanjsko hišo"], "enodružinska hiša"),
    (["Industrijska hala 20 x 40"], "industrijski objekt"),
])
def test_iz_zelja(zelje, vrsta):
    assert vr.iz_zelja(zelje) == vrsta


def test_opis_popravka_z_napacno_privzeto_vrsto():
    z = "ZGRADI NOVO ZIDANICO POPOLNOMA IZ NULE"
    vhod = {"zgradi": {"ko": "Hmeljčič", "st": "*224/5", "objekt": HISA, "zelje": [z], "popravek": {"osnova": "m1", "popravki": [z]}}}
    assert seznam.opis(vhod) == f"zidanica · popravek: {z}"


def test_privzeta_hisa_se_ne_prikaze_izbrana_pa():
    assert seznam.opis({"zgradi": {"objekt": HISA, "zelje": []}}) == ""
    izbrana = {"objekt": HISA, "zelje": ["zidanica"], "projekt": {"objekt": HISA}}
    assert seznam.opis({"zgradi": izbrana}).startswith("enodružinska hiša")

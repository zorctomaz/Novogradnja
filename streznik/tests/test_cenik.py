"""Cenik rastlin: vse vrste, ki jih zasnova lahko uporabi, imajo ceno, kopije v straneh so enake viru."""
import json
import pathlib
import re

from app import sadovnjak

KOREN = pathlib.Path(__file__).resolve().parents[2]
CENIK = json.loads((KOREN / "streznik/app/sadovnjak/cenik.json").read_text(encoding="utf-8"))


def test_znane_vrste_in_gilde_imajo_ceno():
    manjka = [s for s in [*sadovnjak.ZNANE, "Gabez", "Česen", "Narcise", "Bela detelja", "Rman", "Boraga"]
              if s not in CENIK["vrste"]]
    assert not manjka, manjka
    assert set(CENIK["sloj"]) == {"canopy", "low", "shrub", "hedge", "herb", "guild"}
    for ime, (lat, cena, enota) in CENIK["vrste"].items():
        assert lat and enota and cena > 0, ime


def test_kopije_cenika_so_enake_viru():
    for c in ["src/sadovnjak.src.html", "sadovnjak.html", "streznik/app/sadovnjak/predloga.html", "js/vrt-v-prizoru.js", "js/izvoz.js"]:
        s = (KOREN / c).read_text(encoding="utf-8")
        m = re.findall(r"/\*CENIK\*/(.*?)/\*KONEC\*/", s, re.S)
        assert len(m) == 1 and json.loads(m[0]) == CENIK, f"{c}: zaženi python3 src/cenik.py"

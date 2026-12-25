"""Človek za merilo: kopije v straneh so enake viru src/clovek.js, kapsule ni več."""
import pathlib
import re

KOREN = pathlib.Path(__file__).resolve().parents[2]
STRANI = ["model.html", "src/sadovnjak.src.html", "sadovnjak.html", "streznik/app/sadovnjak/predloga.html"]


def test_kopije_cloveka_so_enake_viru():
    vir = (KOREN / "src/clovek.js").read_text(encoding="utf-8")
    for c in [*STRANI, "streznik/app/zgradi/primer.html", "js/clovek.js"]:
        s = (KOREN / c).read_text(encoding="utf-8")
        assert re.findall(r"/\*CLOVEK\*/\n(.*?)/\*KONEC CLOVEK\*/", s, re.S) == [vir], f"{c}: zaženi python3 src/clovek.py"
        assert c == "js/clovek.js" or "CapsuleGeometry" not in s

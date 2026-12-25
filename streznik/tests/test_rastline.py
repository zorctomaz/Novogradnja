"""Izris rastlin: kopije v straneh so enake viru src/rastline.js."""
import pathlib
import re

KOREN = pathlib.Path(__file__).resolve().parents[2]


def test_kopije_izrisa_rastlin_so_enake_viru():
    vir = (KOREN / "src/rastline.js").read_text(encoding="utf-8")
    for c in ["src/sadovnjak.src.html", "sadovnjak.html", "streznik/app/sadovnjak/predloga.html", "js/vrt-v-prizoru.js"]:
        m = re.findall(r"/\*RASTLINE\*/\n(.*?)/\*KONEC RASTLINE\*/", (KOREN / c).read_text(encoding="utf-8"), re.S)
        assert m == [vir], f"{c}: zaženi python3 src/rastline.py"

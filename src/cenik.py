"""Kopira cenik rastlin (streznik/app/sadovnjak/cenik.json) v strani, ki ga prikazujejo.

Zaženi iz korena: python3 src/cenik.py
Strani so samostojne (tudi v izoliranem okvirju brez dostopa do strežnika), zato je cenik
vstavljen med oznaki /*CENIK*/ … /*KONEC*/. Test streznik/tests/test_cenik.py preveri, da so kopije enake.
"""
import json
import pathlib
import re

KOREN = pathlib.Path(__file__).resolve().parent.parent
VIR = KOREN / "streznik/app/sadovnjak/cenik.json"
CILJI = ["src/sadovnjak.src.html", "sadovnjak.html", "streznik/app/sadovnjak/predloga.html", "js/vrt-v-prizoru.js", "js/izvoz.js", "js/vrt-nastavitve.js"]
OZN = re.compile(r"/\*CENIK\*/.*?/\*KONEC\*/", re.S)


def kompakten() -> str:
    return json.dumps(json.loads(VIR.read_text(encoding="utf-8")), ensure_ascii=False, separators=(",", ":"))


def main() -> None:
    nov = "/*CENIK*/" + kompakten() + "/*KONEC*/"
    for c in CILJI:
        p = KOREN / c
        s = p.read_text(encoding="utf-8")
        assert len(OZN.findall(s)) == 1, f"{c}: oznaka /*CENIK*/ ni natanko enkrat"
        p.write_text(OZN.sub(lambda _: nov, s), encoding="utf-8")
        print("posodobljeno", c)


if __name__ == "__main__":
    main()

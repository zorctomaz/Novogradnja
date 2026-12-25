"""Vstavi človeško podobo za merilo (src/clovek.js) v strani s 3D prizorom.

Zaženi iz korena: python3 src/clovek.py, nato python3 streznik/orodja/primer_zgradi.py
Strani so samostojne, zato je koda vstavljena med oznaki /*CLOVEK*/ … /*KONEC CLOVEK*/.
Test streznik/tests/test_clovek.py preveri, da so kopije enake.
"""
import pathlib
import re

KOREN = pathlib.Path(__file__).resolve().parent.parent
VIR = KOREN / "src/clovek.js"
CILJI = ["model.html", "src/sadovnjak.src.html", "sadovnjak.html", "streznik/app/sadovnjak/predloga.html", "js/clovek.js"]
OZN = re.compile(r"/\*CLOVEK\*/.*?/\*KONEC CLOVEK\*/", re.S)


def main() -> None:
    nov = "/*CLOVEK*/\n" + VIR.read_text(encoding="utf-8") + "/*KONEC CLOVEK*/"
    for c in CILJI:
        p = KOREN / c
        s = p.read_text(encoding="utf-8")
        assert len(OZN.findall(s)) == 1, f"{c}: oznaka /*CLOVEK*/ ni natanko enkrat"
        p.write_text(OZN.sub(lambda _: nov, s), encoding="utf-8")
        print("posodobljeno", c)


if __name__ == "__main__":
    main()

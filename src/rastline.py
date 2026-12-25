"""Vstavi izris rastlin (src/rastline.js) v strani, ki rišejo gozdni vrt.

Zaženi iz korena: python3 src/rastline.py
Strani so samostojne (tudi v izoliranem okvirju), zato je koda vstavljena med oznaki
/*RASTLINE*/ … /*KONEC RASTLINE*/. Test streznik/tests/test_rastline.py preveri, da so kopije enake.
"""
import pathlib
import re

KOREN = pathlib.Path(__file__).resolve().parent.parent
VIR = KOREN / "src/rastline.js"
CILJI = ["src/sadovnjak.src.html", "sadovnjak.html", "streznik/app/sadovnjak/predloga.html", "js/vrt-v-prizoru.js"]
OZN = re.compile(r"/\*RASTLINE\*/.*?/\*KONEC RASTLINE\*/", re.S)


def main() -> None:
    nov = "/*RASTLINE*/\n" + VIR.read_text(encoding="utf-8") + "/*KONEC RASTLINE*/"
    for c in CILJI:
        p = KOREN / c
        s = p.read_text(encoding="utf-8")
        assert len(OZN.findall(s)) == 1, f"{c}: oznaka /*RASTLINE*/ ni natanko enkrat"
        p.write_text(OZN.sub(lambda _: nov, s), encoding="utf-8")
        print("posodobljeno", c)


if __name__ == "__main__":
    main()

"""Zgradi js/katastrske-obcine-seznam.js: seznam vseh slovenskih katastrskih občin za izbiro v moj.html.

Vir: GURS, javni WFS (kataster nepremičnin KATASTRSKE_OBCINE, register prostorskih enot OBCINE in NASELJA).
Zagon ob spremembi uradnega seznama:  python src/katastrske_obcine.py
Vrstica seznama: [šifra, ime, kraj, enolicno]. Kraj je občina, v kateri leži k. o.; če se ime v isti občini
ponovi, je dodano še najbližje naselje. `enolicno` je 0, kadar ima isto ime več k. o. (takrat stran kraj pokaže v oklepaju).
"""
import json
import urllib.parse
import urllib.request
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

CILJ = Path(__file__).resolve().parent.parent / "js" / "katastrske-obcine-seznam.js"
WFS = "https://ipi.eprostor.gov.si/{}/ows"
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36"}


def prenesi(storitev: str, sloj: str) -> list[dict]:
    p = {"service": "WFS", "version": "2.0.0", "request": "GetFeature", "typeNames": sloj,
         "outputFormat": "application/json", "srsName": "EPSG:3794"}
    z = urllib.request.Request(WFS.format(storitev) + "?" + urllib.parse.urlencode(p), headers=UA)
    with urllib.request.urlopen(z, timeout=300) as r:
        return json.load(r)["features"]


def poligoni(g: dict) -> list:
    return g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]


def vsebuje(poligon: list, x: float, y: float) -> bool:
    da = False
    for obroc in poligon:
        for (x1, y1, *_), (x2, y2, *_) in zip(obroc, obroc[1:]):
            if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
                da = not da
    return da


def notranja_tocka(g: dict) -> tuple[float, float]:
    """Sredina najširšega odseka po vodoravnici skozi sredino največjega poligona: vedno leži v območju."""
    def visina(p):
        ys = [t[1] for t in p[0]]
        return max(ys) - min(ys)
    p = max(poligoni(g), key=visina)
    ys = [t[1] for t in p[0]]
    y = (min(ys) + max(ys)) / 2 + 0.0137
    xs = sorted((x2 - x1) * (y - y1) / (y2 - y1) + x1
                for o in p for (x1, y1, *_), (x2, y2, *_) in zip(o, o[1:]) if (y1 > y) != (y2 > y))
    a, b = max(zip(xs[::2], xs[1::2]), key=lambda d: d[1] - d[0])
    return (a + b) / 2, y


def z_okvirom(znacilnosti: list[dict]) -> list[tuple]:
    v = []
    for f in znacilnosti:
        P = poligoni(f["geometry"])
        xs = [t[0] for p in P for t in p[0]]
        ys = [t[1] for p in P for t in p[0]]
        v.append((min(xs), min(ys), max(xs), max(ys), P, f["properties"]["NAZIV"].strip()))
    return v


def kje(obmocja: list[tuple], x: float, y: float) -> str:
    for x0, y0, x1, y1, P, ime in obmocja:
        if x0 <= x <= x1 and y0 <= y <= y1 and any(vsebuje(p, x, y) for p in P):
            return ime
    # točka na morju: najbližje območje
    return min(obmocja, key=lambda o: min((t[0] - x) ** 2 + (t[1] - y) ** 2 for p in o[4] for t in p[0]))[5]


def zapis_imen(naselja: list[str]):
    """Uradna imena k. o. so v velikih črkah. Zapis vzamemo iz imen naselij (»NOVA VAS« -> »Nova vas«)."""
    znana = {n.upper(): n for n in naselja}
    male = {b for n in naselja for b in n.replace("-", " ").split()[1:] if b[0].islower()}

    def beseda(b: str, prva: bool) -> str:
        if set(b) <= set("IVX"):  # rimska številka: »Vrhe II«
            return b
        m = b.lower()
        if not prva and m in male:
            return m
        return "-".join(d[:1].upper() + d[1:] for d in m.split("-"))

    def zapis(ime: str) -> str:
        ime = " ".join(ime.split())
        return znana.get(ime.upper()) or " ".join(beseda(b, i == 0) for i, b in enumerate(ime.split(" ")))
    return zapis


def main() -> None:
    with ThreadPoolExecutor() as ex:
        ko, obcine, naselja = ex.map(prenesi, ["wfs-si-gurs-kn", "wfs-si-gurs-rpe", "wfs-si-gurs-rpe"],
                                     ["SI.GURS.KN:KATASTRSKE_OBCINE", "SI.GURS.RPE:OBCINE", "SI.GURS.RPE:NASELJA"])
    obcine, naselja = z_okvirom(obcine), z_okvirom(naselja)
    zapis = zapis_imen([n[5] for n in naselja])

    vrste = []
    for f in ko:
        x, y = notranja_tocka(f["geometry"])
        vrste.append({"s": int(f["properties"]["SIFKO"]), "ime": zapis(f["properties"]["NAZIV"]), "kraj": kje(obcine, x, y), "t": (x, y)})
    stevilo = Counter(v["ime"].lower() for v in vrste)
    skupine = defaultdict(list)
    for v in vrste:
        skupine[v["ime"].lower(), v["kraj"]].append(v)
    for (_, kraj), sk in skupine.items():
        if len(sk) > 1:
            for v in sk:
                v["kraj"] = f"{kraj}, {kje(naselja, *v['t'])}"
    vrste.sort(key=lambda v: v["s"])
    if len({v["s"] for v in vrste}) != len(vrste) or len({(v["ime"].lower(), v["kraj"]) for v in vrste}) != len(vrste):
        raise SystemExit("Šifra ali ime s krajem se ponovi.")

    podatki = ",\n".join(json.dumps([v["s"], v["ime"], v["kraj"], int(stevilo[v["ime"].lower()] == 1)],
                                    ensure_ascii=False, separators=(",", ":")) for v in vrste)
    CILJ.write_text("// Samodejno zgrajeno s src/katastrske_obcine.py (vir: GURS, kataster nepremičnin in RPE). Ne urejajte ročno.\n"
                    "// [šifra, ime, kraj, ime je enolično]\n"
                    f"window.NG_KO_SEZNAM = [\n{podatki}\n];\n", encoding="utf-8")
    print(f"{len(vrste)} katastrskih občin, {sum(1 for v in vrste if stevilo[v['ime'].lower()] > 1)} s ponovljenim imenom -> {CILJ}")


if __name__ == "__main__":
    main()

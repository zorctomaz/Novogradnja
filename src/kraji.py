"""Zgradi js/kraji.json: imena slovenskih krajev z lego za napise na zemljevidu iskalnika parcel (js/iskalnik.js).

Vir: OpenStreetMap (licenca ODbL, navedba vira je pod zemljevidom) prek javne zbirke Overture Maps, tema divisions.
Zagon ob osvežitvi:  pip install pyarrow pyproj && python src/kraji.py [izdaja, npr. 2026-12-16.0]
Kraj: [ime, x/10, y/10, red] v EPSG:3794; red 0 mesto, 1 manjše mesto, 2 večja vas, 3 vas, 4 zaselek.
Seznam je urejen po pomembnosti: prvi kraj dobi prostor za napis.
"""
import json
import re
import struct
import sys
from pathlib import Path

import pyarrow.compute as pc
import pyarrow.dataset as ds
import pyarrow.fs as fs
from pyproj import Transformer

CILJ = Path(__file__).resolve().parent.parent / "js" / "kraji.json"
RED = {"city": 0, "town": 1, "village": 3, "hamlet": 4}
VECJA_VAS = 1000   # prebivalcev
ISTI_KRAJ = 1500   # m; isto ime v tej razdalji je podvojen zapis


def main() -> None:
    izdaja = sys.argv[1] if len(sys.argv) > 1 else "2026-12-16.0"
    zbirka = ds.dataset(f"overturemaps-us-west-2/release/{izdaja}/theme=divisions/type=division/",
                        filesystem=fs.S3FileSystem(anonymous=True, region="us-west-2"), format="parquet")
    b = lambda k: pc.field("bbox", k)
    vrste = zbirka.to_table(columns=["class", "population", "names", "geometry"], filter=(
        (b("xmin") > 13.3) & (b("xmax") < 16.7) & (b("ymin") > 45.4) & (b("ymax") < 46.9)
        & (pc.field("country") == "SI") & (pc.field("subtype") == "locality"))).to_pylist()
    v_metre = Transformer.from_crs("EPSG:4326", "EPSG:3794", always_xy=True)

    kraji = []
    for v in vrste:
        ime = re.sub(r"\s*\(naselje\)$", "", v["names"]["primary"]).strip()
        x, y = v_metre.transform(*struct.unpack("<dd", v["geometry"][5:21]))  # WKB točka
        preb = v["population"] or 0
        red = RED.get(v["class"], 3)
        kraji.append((2 if red == 3 and preb >= VECJA_VAS else red, -preb, ime, x, y))
    kraji.sort()

    izbrani, po_imenu = [], {}
    for red, _, ime, x, y in kraji:
        isti = po_imenu.setdefault(ime, [])
        if any((x - a) ** 2 + (y - c) ** 2 < ISTI_KRAJ ** 2 for a, c in isti):
            continue
        isti.append((x, y))
        izbrani.append([ime, round(x / 10), round(y / 10), red])
    if len(izbrani) < 6000:
        raise SystemExit(f"Premalo krajev: {len(izbrani)}")
    CILJ.write_text("[" + ",\n".join(json.dumps(k, ensure_ascii=False, separators=(",", ":")) for k in izbrani) + "]\n", encoding="utf-8")
    print(f"{len(izbrani)} krajev -> {CILJ}")


if __name__ == "__main__":
    main()
